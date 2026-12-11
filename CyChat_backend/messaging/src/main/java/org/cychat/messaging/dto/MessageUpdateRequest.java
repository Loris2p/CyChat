package org.cychat.messaging.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record MessageUpdateRequest(
        @NotBlank(message = "content must not be blank")
        @Size(min = 1, max = 2000)
        String content
) {
}
