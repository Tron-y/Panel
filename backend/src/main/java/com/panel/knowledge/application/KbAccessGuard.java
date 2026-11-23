package com.panel.knowledge.application;

import com.panel.iam.domain.model.RoleCode;
import com.panel.knowledge.domain.model.KbVisibility;
import com.panel.knowledge.domain.model.KnowledgeBase;
import com.panel.shared.error.BusinessException;
import com.panel.shared.error.ErrorCode;
import com.panel.shared.security.CurrentActor;
import com.panel.shared.security.CurrentActorProvider;
import org.springframework.stereotype.Component;

import java.util.EnumSet;
import java.util.Set;

/**
 * 可见性闸门：{@code kb_base.visibility} 不再是摆设。
 *
 * <p>规则：{@code PUBLIC} 谁都能读；{@code INTERNAL} 只对平台管理员 / 管理员 / 面试官开放。
 * 列表接口必须用 {@link #canRead} 过滤，单个读接口用 {@link #ensureReadable} 拦住，
 * 否则候选人能靠猜 id 直接读到内部题库。</p>
 */
@Component
public class KbAccessGuard {

    private static final Set<RoleCode> INTERNAL_ROLES =
            EnumSet.of(RoleCode.PLATFORM_ADMIN, RoleCode.ADMIN, RoleCode.INTERVIEWER);

    private final CurrentActorProvider actors;

    public KbAccessGuard(CurrentActorProvider actors) {
        this.actors = actors;
    }

    public boolean canRead(KnowledgeBase base) {
        if (base == null || base.visibility() == KbVisibility.PUBLIC) {
            return true;
        }
        CurrentActor actor = actors.current().orElse(null);
        return actor != null && actor.roles().stream().anyMatch(INTERNAL_ROLES::contains);
    }

    public void ensureReadable(KnowledgeBase base) {
        if (!canRead(base)) {
            throw new BusinessException(ErrorCode.FORBIDDEN,
                    "这个知识库仅内部可见：" + (base == null ? "" : base.name()));
        }
    }

    /**
     * 写闸门：改、删知识库之前必须过这一道。
     *
     * <p>原来 {@code update} / {@code delete} 只做 {@code findById}，任何拿着
     * {@code knowledge:write} 的人都能改任意知识库——包括删掉别人的库，
     * 而删除会级联清文档、切片、MinIO 对象和 ES/Milvus 数据，不可逆。</p>
     *
     * <p>规则：平台管理员放行；内置库只有平台管理员能动；其余必须是自己建的
     * （{@code owner_user_id} 等于自己）。归属为空的是平台运营建的历史库，
     * 归平台维护，租户侧一律改不动——这样存量数据不需要迁移。</p>
     *
     * <p>越权抛 {@code RESOURCE_NOT_FOUND} 而不是 {@code FORBIDDEN}：
     * 和简历侧保持一致，不把"这个 id 真实存在"告诉对方。</p>
     */
    public void ensureWritable(KnowledgeBase base) {
        if (base == null) {
            throw new BusinessException(ErrorCode.RESOURCE_NOT_FOUND);
        }
        CurrentActor actor = actors.current().orElse(null);
        if (actor == null) {
            throw new BusinessException(ErrorCode.UNAUTHENTICATED);
        }
        if (actor.isPlatformAdmin()) {
            return;
        }
        if (base.isBuiltin()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "内置知识库只能由平台管理员修改");
        }
        Long owner = base.ownerUserId();
        if (owner != null && owner.equals(actor.userId())) {
            return;
        }
        throw new BusinessException(ErrorCode.RESOURCE_NOT_FOUND);
    }
}
