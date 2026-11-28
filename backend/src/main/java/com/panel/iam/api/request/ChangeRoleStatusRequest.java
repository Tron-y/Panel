package com.panel.iam.api.request;

import jakarta.validation.constraints.NotNull;

/** 启用或停用一个角色。 */
public record ChangeRoleStatusRequest(@NotNull Boolean active) {
}
