package org.cychat.user.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.cychat.user.model.Role;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ChannelAccessResponse(
        boolean allowed,
        Role role
) {
    public static ChannelAccessResponse denied() {
        return new ChannelAccessResponse(false, null);
    }

    public static ChannelAccessResponse granted(Role role) {
        return new ChannelAccessResponse(true, role);
    }
}
