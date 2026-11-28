package com.panel.iam.api.request;

import jakarta.validation.constraints.NotNull;

import java.util.Set;

/** 整表替换某个角色的权限清单。 */
public record ReplaceRolePermissionsRequest(@NotNull Set<String> permissions) {
}
