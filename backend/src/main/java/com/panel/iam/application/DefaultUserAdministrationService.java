package com.panel.iam.application;

import com.panel.iam.application.command.CreateUserCommand;
import com.panel.iam.domain.model.Permission;
import com.panel.iam.domain.model.Role;
import com.panel.iam.domain.model.RoleCode;
import com.panel.iam.domain.model.RolePermission;
import com.panel.iam.domain.model.UserAccount;
import com.panel.iam.domain.model.UserRole;
import com.panel.iam.domain.model.UserStatus;
import com.panel.iam.domain.repository.PermissionRepository;
import com.panel.iam.domain.repository.RolePermissionRepository;
import com.panel.iam.domain.repository.RoleRepository;
import com.panel.iam.domain.repository.UserAccountRepository;
import com.panel.iam.domain.repository.UserRoleRepository;
import com.panel.shared.api.PageResponse;
import com.panel.shared.error.BusinessException;
import com.panel.shared.error.ErrorCode;
import com.panel.shared.security.CurrentActor;
import com.panel.tenancy.domain.model.Tenant;
import com.panel.tenancy.domain.repository.TenantRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 用户与角色管理。
 *
 * <p>这个接口原来只有定义、没有实现，也没有对应的 HTTP 端点——用户只能靠自助注册、
 * 邀请或直接改库来创建。补实现时最容易搞错的是<b>作用域</b>：所有方法都必须先回答
 * "当前这个人能管到哪个范围"，再谈具体操作。</p>
 *
 * <p>三条硬规则：</p>
 * <ol>
 *   <li>平台管理员（{@code tenantId == null} + {@code PLATFORM_ADMIN} 角色）跨租户可见可管；</li>
 *   <li>租户管理员被锁死在自己的租户内，入参里的 {@code tenantId} 一律忽略；</li>
 *   <li>除平台管理员外，任何人都不能授予或操作 {@code PLATFORM_ADMIN}——否则
 *       租户管理员可以给自己造一个平台管理员，等于直接越狱。</li>
 * </ol>
 *
 * <p>角色定义本身（权限清单、角色启停）只开放给平台管理员：{@code sys_role_permission}
 * 是全局表，租户管理员改一次会影响所有租户。</p>
 */
@Service
public class DefaultUserAdministrationService implements UserAdministrationService {

    /** 租户侧可以分配的角色：不含 PLATFORM_ADMIN。 */
    private static final Set<RoleCode> TENANT_ASSIGNABLE = EnumSet.of(
            RoleCode.ADMIN, RoleCode.INTERVIEWER, RoleCode.CANDIDATE);

    private final UserAccountRepository users;
    private final UserRoleRepository userRoles;
    private final RoleRepository roles;
    private final PermissionRepository permissions;
    private final RolePermissionRepository rolePermissions;
    private final TenantRepository tenants;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public DefaultUserAdministrationService(UserAccountRepository users,
                                            UserRoleRepository userRoles,
                                            RoleRepository roles,
                                            PermissionRepository permissions,
                                            RolePermissionRepository rolePermissions,
                                            TenantRepository tenants) {
        this.users = users;
        this.userRoles = userRoles;
        this.roles = roles;
        this.permissions = permissions;
        this.rolePermissions = rolePermissions;
        this.tenants = tenants;
    }

    @Override
    @Transactional
    public UserView create(CurrentActor actor, CreateUserCommand command) {
        requireAdminScope(actor);
        if (command == null) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "缺少用户信息");
        }
        RoleCode role = command.role() == null ? RoleCode.CANDIDATE : command.role();
        requireAssignable(actor, role);
        Long tenantId = scopedTenant(actor, command.tenantId(), role);

        String email = command.email() == null ? null : command.email().trim();
        if (email == null || email.isBlank()) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "邮箱不能为空");
        }
        if (users.findByNormalizedEmail(UserAccount.normalizeEmail(email)).isPresent()) {
            throw new BusinessException(ErrorCode.CONFLICT, "这个邮箱已经被注册了");
        }
        String password = command.password();
        if (password == null || password.length() < 8) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "密码至少 8 位");
        }
        String username = command.username() == null || command.username().isBlank()
                ? UserAccount.defaultUsernameFromEmail(email)
                : UserAccount.normalizeUsername(command.username());
        if (users.findByNormalizedUsername(username).isPresent()) {
            throw new BusinessException(ErrorCode.CONFLICT, "这个用户名已经被占用了：" + username);
        }

        String hash = passwordEncoder.encode(password);
        String displayName = command.displayName() == null || command.displayName().isBlank()
                ? username : command.displayName().trim();
        UserAccount saved = users.save(tenantId == null
                ? UserAccount.platformAdmin(email, username, hash, displayName)
                : UserAccount.tenantUser(tenantId, email, username, hash, displayName, command.phone(), role));

        Role entity = roles.findByCode(role)
                .orElseThrow(() -> new BusinessException(ErrorCode.INTERNAL_ERROR, "角色未初始化：" + role));
        userRoles.save(UserRole.assign(saved, entity));
        return view(saved);
    }

    @Override
    public PageResponse<UserSummary> list(CurrentActor actor, Pageable pageable) {
        requireAdminScope(actor);
        Page<UserAccount> page = actor.isPlatformAdmin()
                ? users.findAll(pageable)
                : users.findAllByTenantId(requireTenant(actor), pageable);
        // 分页默认 20 条，逐行查角色是可接受的；要更省可以加一条按 userId 批量取角色的查询。
        Map<Long, String> tenantNames = new HashMap<>();
        List<UserSummary> content = new ArrayList<>(page.getNumberOfElements());
        for (UserAccount user : page.getContent()) {
            content.add(new UserSummary(user.getId(), user.getTenantId(),
                    tenantNames.computeIfAbsent(user.getTenantId(), this::tenantName),
                    // 昵称为空时用用户名兜底：列表里出现空列比显示账号名更糟
                    user.getNormalizedUsername(),
                    user.getNormalizedEmail(),
                    user.getDisplayName() == null || user.getDisplayName().isBlank()
                            ? user.getNormalizedUsername() : user.getDisplayName(),
                    user.getPhone(), user.getStatus(),
                    userRoles.findRoleCodesByUserId(user.getId()),
                    null, null));
        }
        return new PageResponse<>(content, page.getNumber(), page.getSize(),
                page.getTotalElements(), page.getTotalPages());
    }

    @Override
    @Transactional
    public void changeStatus(CurrentActor actor, Long userId, UserStatus status) {
        requireAdminScope(actor);
        if (status == null) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "缺少目标状态");
        }
        UserAccount target = requireManageable(actor, userId);
        if (status == UserStatus.DISABLED) {
            target.disable();
        } else {
            target.activate();
        }
        // 改状态后旧的 token 必须立刻失效，否则被停用的人还能用现有会话继续操作
        target.incrementTokenVersion();
        users.save(target);
    }

    @Override
    @Transactional
    public void replaceRoles(CurrentActor actor, Long userId, Set<RoleCode> nextRoles) {
        requireAdminScope(actor);
        UserAccount target = requireManageable(actor, userId);
        Set<RoleCode> wanted = nextRoles == null ? Set.of() : new HashSet<>(nextRoles);
        if (wanted.isEmpty()) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "至少要保留一个角色");
        }
        for (RoleCode code : wanted) {
            requireAssignable(actor, code);
        }
        userRoles.deleteByUserId(target.getId());
        for (RoleCode code : wanted) {
            Role entity = roles.findByCode(code)
                    .orElseThrow(() -> new BusinessException(ErrorCode.VALIDATION_FAILED, "未知角色：" + code));
            userRoles.save(UserRole.assign(target, entity));
        }
        // 角色变了，权限集就变了：抬权后旧 token 不该继续带着旧权限用
        target.incrementTokenVersion();
        users.save(target);
    }

    @Override
    public List<RoleView> listRoles(CurrentActor actor) {
        requireAdminScope(actor);
        List<RoleView> result = new ArrayList<>();
        for (Role role : roles.findAll()) {
            result.add(new RoleView(role.getId(), role.getCode(), role.getName(),
                    role.getStatus() == null ? "ACTIVE" : role.getStatus().name(),
                    rolePermissions.findPermissionCodesByRoleId(role.getId()).size()));
        }
        return result;
    }

    @Override
    public List<PermissionView> listPermissionCatalog(CurrentActor actor) {
        requireAdminScope(actor);
        // 权限 → 拥有它的角色集合：前端做权限矩阵时不用再逐角色发请求
        Map<String, Set<RoleCode>> byPermission = new HashMap<>();
        for (Role role : roles.findAll()) {
            for (String code : rolePermissions.findPermissionCodesByRoleId(role.getId())) {
                byPermission.computeIfAbsent(code, key -> EnumSet.noneOf(RoleCode.class)).add(role.getCode());
            }
        }
        List<PermissionView> result = new ArrayList<>();
        for (Permission permission : permissions.findAll()) {
            result.add(new PermissionView(permission.getCode(), permission.getName(),
                    byPermission.getOrDefault(permission.getCode(), Set.of())));
        }
        return result;
    }

    /**
     * 改角色权限——只给平台管理员。
     *
     * <p>{@code sys_role_permission} 没有租户维度，租户管理员改一次就是全平台生效。
     * 真要支持"租户自定义角色"，得走已经建好但还没启用的
     * {@code sys_tenant_role_permission}，那是另一件事。</p>
     */
    @Override
    @Transactional
    public void replaceRolePermissions(CurrentActor actor, RoleCode roleCode, Set<String> permissionCodes) {
        requirePlatformAdmin(actor, "只有平台管理员可以修改角色权限");
        Role role = roles.findByCode(roleCode)
                .orElseThrow(() -> new BusinessException(ErrorCode.VALIDATION_FAILED, "未知角色：" + roleCode));
        Set<String> wanted = permissionCodes == null ? Set.of() : new HashSet<>(permissionCodes);
        // 先把权限码全解析出来再删旧关联：中途有个未知码，不该留下半改状态
        List<Permission> resolved = new ArrayList<>();
        for (String code : wanted) {
            resolved.add(permissions.findByCode(code)
                    .orElseThrow(() -> new BusinessException(ErrorCode.VALIDATION_FAILED, "未知权限：" + code)));
        }
        rolePermissions.deleteByRoleId(role.getId());
        for (Permission permission : resolved) {
            rolePermissions.save(RolePermission.link(role, permission));
        }
    }

    @Override
    @Transactional
    public void changeRoleStatus(CurrentActor actor, RoleCode roleCode, boolean active) {
        requirePlatformAdmin(actor, "只有平台管理员可以启停角色");
        Role role = roles.findByCode(roleCode)
                .orElseThrow(() -> new BusinessException(ErrorCode.VALIDATION_FAILED, "未知角色：" + roleCode));
        if (active) {
            role.activate();
        } else {
            role.disable();
        }
        roles.save(role);
    }

    // ---------------------------------------------------------------- 作用域

    private static void requireAdminScope(CurrentActor actor) {
        if (actor == null) {
            throw new BusinessException(ErrorCode.UNAUTHENTICATED);
        }
        if (actor.isPlatformAdmin()) {
            return;
        }
        if (!actor.roles().contains(RoleCode.ADMIN)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
    }

    private static void requirePlatformAdmin(CurrentActor actor, String message) {
        if (actor == null) {
            throw new BusinessException(ErrorCode.UNAUTHENTICATED);
        }
        if (!actor.isPlatformAdmin()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, message);
        }
    }

    private static Long requireTenant(CurrentActor actor) {
        if (actor.tenantId() == null) {
            throw new BusinessException(ErrorCode.TENANT_CONTEXT_REQUIRED);
        }
        return actor.tenantId();
    }

    /**
     * 解析"这个人能建到哪个租户"。
     *
     * <p>平台管理员建租户用户时必须显式给 tenantId；建平台管理员时不能给。
     * 租户管理员传什么都忽略，锁死自己。</p>
     */
    private static Long scopedTenant(CurrentActor actor, Long requested, RoleCode role) {
        if (!actor.isPlatformAdmin()) {
            return requireTenant(actor);
        }
        if (role == RoleCode.PLATFORM_ADMIN) {
            if (requested != null) {
                throw new BusinessException(ErrorCode.VALIDATION_FAILED, "平台管理员不属于任何租户");
            }
            return null;
        }
        if (requested == null) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "请指定用户所属租户");
        }
        return requested;
    }

    /** 非平台管理员不得授予 PLATFORM_ADMIN，也不得授予未定义的角色。 */
    private static void requireAssignable(CurrentActor actor, RoleCode role) {
        if (role == RoleCode.PLATFORM_ADMIN && !actor.isPlatformAdmin()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "只有平台管理员可以授予平台管理员角色");
        }
        if (role != RoleCode.PLATFORM_ADMIN && !TENANT_ASSIGNABLE.contains(role)) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "不支持的角色：" + role);
        }
    }

    /**
     * 取出目标用户并确认在当前操作者的管理范围内。
     *
     * <p>越权一律 404：和简历侧口径一致，不告诉对方"这个 id 真实存在"。</p>
     */
    private UserAccount requireManageable(CurrentActor actor, Long userId) {
        if (userId == null) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED, "缺少用户 id");
        }
        UserAccount target = (actor.isPlatformAdmin()
                ? users.findById(userId)
                : users.findByTenantIdAndId(requireTenant(actor), userId))
                .orElseThrow(() -> new BusinessException(ErrorCode.RESOURCE_NOT_FOUND));
        if (!actor.isPlatformAdmin() && target.getRoleCode() == RoleCode.PLATFORM_ADMIN) {
            throw new BusinessException(ErrorCode.RESOURCE_NOT_FOUND);
        }
        // 不允许停用/降权自己：一个误操作就能把当前唯一的管理员锁在门外
        if (target.getId().equals(actor.userId())) {
            throw new BusinessException(ErrorCode.CONFLICT, "不能修改自己的账号，请让另一个管理员操作");
        }
        return target;
    }

    private String tenantName(Long tenantId) {
        if (tenantId == null) {
            return "平台";
        }
        return tenants.findById(tenantId).map(Tenant::getName).orElse("未知租户");
    }

    private UserView view(UserAccount user) {
        return new UserView(user.getId(), user.getTenantId(), user.getNormalizedUsername(),
                user.getNormalizedEmail(), user.getDisplayName(), user.getPhone(), user.getStatus(),
                userRoles.findRoleCodesByUserId(user.getId()));
    }
}
