package com.panel.iam.api;

import com.panel.iam.api.request.ChangeRoleStatusRequest;
import com.panel.iam.api.request.ChangeUserStatusRequest;
import com.panel.iam.api.request.CreateUserRequest;
import com.panel.iam.api.request.ReplaceRolePermissionsRequest;
import com.panel.iam.api.request.ReplaceUserRolesRequest;
import com.panel.iam.api.response.UserResponse;
import com.panel.iam.application.UserAdministrationService;
import com.panel.iam.domain.model.RoleCode;
import com.panel.shared.api.ApiResponse;
import com.panel.shared.api.PageResponse;
import com.panel.shared.error.BusinessException;
import com.panel.shared.error.ErrorCode;
import com.panel.shared.security.CurrentActor;
import com.panel.shared.security.CurrentActorProvider;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 用户与角色管理接口。
 *
 * <p>{@link UserAdministrationService} 之前只有接口没有实现，这条链一直没有入口——
 * 用户只能靠自助注册、邀请或改库来创建。这里把入口补齐。</p>
 *
 * <p><b>路径注意</b>：{@code /api/v1/users/invitations} 已被
 * {@link UserInvitationController} 占用。所以这里故意<b>不提供</b> {@code GET /{id}}，
 * 否则 {@code /roles}、{@code /permissions} 会被当成用户 id 吞掉。</p>
 *
 * <p>作用域收敛（平台管理员跨租户、租户管理员锁本租户、禁止授予 PLATFORM_ADMIN）
 * 全部在 service 里做，controller 只负责鉴权限和转发——避免两个地方各判一套。</p>
 */
@RestController
@RequestMapping("/api/v1/users")
@SecurityRequirement(name = "bearerAuth")
public class UserController {

    /** 单页上限：再大就是导出需求了，不该走分页接口。 */
    private static final int MAX_PAGE_SIZE = 200;

    private final UserAdministrationService service;
    private final CurrentActorProvider actors;

    public UserController(UserAdministrationService service, CurrentActorProvider actors) {
        this.service = service;
        this.actors = actors;
    }

    @GetMapping
    public ApiResponse<PageResponse<UserResponse>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        CurrentActor actor = require("user:read");
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        PageResponse<UserAdministrationService.UserSummary> rows =
                service.list(actor, PageRequest.of(safePage, safeSize));
        List<UserResponse> content = rows.content().stream().map(UserResponse::from).toList();
        return ApiResponse.success(new PageResponse<>(content, rows.page(), rows.size(),
                rows.totalElements(), rows.totalPages()));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UserResponse> create(@Valid @RequestBody CreateUserRequest request) {
        CurrentActor actor = require("user:write");
        return ApiResponse.success(UserResponse.from(service.create(actor, request.toCommand())));
    }

    @PatchMapping("/{id}/status")
    public ApiResponse<Void> changeStatus(@PathVariable Long id,
                                          @Valid @RequestBody ChangeUserStatusRequest request) {
        service.changeStatus(require("user:write"), id, request.status());
        return ApiResponse.success(null);
    }

    @PutMapping("/{id}/roles")
    public ApiResponse<Void> replaceRoles(@PathVariable Long id,
                                          @Valid @RequestBody ReplaceUserRolesRequest request) {
        service.replaceRoles(require("role:assign"), id, request.roles());
        return ApiResponse.success(null);
    }

    @GetMapping("/roles")
    public ApiResponse<List<UserAdministrationService.RoleView>> roles() {
        return ApiResponse.success(service.listRoles(require("role:read")));
    }

    @GetMapping("/permissions")
    public ApiResponse<List<UserAdministrationService.PermissionView>> permissionCatalog() {
        return ApiResponse.success(service.listPermissionCatalog(require("role:permission:read")));
    }

    /** 只开放给平台管理员：{@code sys_role_permission} 是全局表，改一次全平台生效。 */
    @PutMapping("/roles/{code}/permissions")
    public ApiResponse<Void> replaceRolePermissions(@PathVariable RoleCode code,
                                                    @Valid @RequestBody ReplaceRolePermissionsRequest request) {
        service.replaceRolePermissions(require("role:permission:write"), code, request.permissions());
        return ApiResponse.success(null);
    }

    @PatchMapping("/roles/{code}/status")
    public ApiResponse<Void> changeRoleStatus(@PathVariable RoleCode code,
                                              @Valid @RequestBody ChangeRoleStatusRequest request) {
        service.changeRoleStatus(require("role:permission:write"), code, request.active());
        return ApiResponse.success(null);
    }

    private CurrentActor require(String permission) {
        CurrentActor actor = actors.requireCurrent();
        if (!actor.hasPermission(permission)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        return actor;
    }
}
