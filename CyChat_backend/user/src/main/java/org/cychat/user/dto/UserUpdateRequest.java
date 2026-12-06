package org.cychat.user.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UserUpdateRequest(
        @Size(min = 3, max = 32, message = "pseudo must be between 3 and 32 characters")
        @Pattern(regexp = "^[A-Za-z0-9_.-]+$", message = "pseudo may only contain letters, digits, '_', '.' and '-'")
        String pseudo,

        @Size(max = 2048, message = "avatarUrl is too long")
        String avatarUrl
) {
}
