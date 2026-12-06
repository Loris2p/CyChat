package org.cychat.user.dto;

import jakarta.validation.constraints.NotBlank;

public record JoinRequest(
        @NotBlank(message = "inviteCode must not be blank")
        String inviteCode
) {
}
