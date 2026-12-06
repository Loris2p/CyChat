package org.cychat.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChannelCreateRequest(
        @NotBlank(message = "name must not be blank")
        @Size(min = 1, max = 50, message = "name must be between 1 and 50 characters")
        String name
) {
}
