package org.cychat.user.dto;

import jakarta.validation.constraints.NotNull;
import org.cychat.user.model.Role;

public record RoleUpdateRequest(
        @NotNull(message = "role must not be null")
        Role role
) {
}
