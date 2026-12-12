package org.cychat.user.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.cychat.user.model.Role;

import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ChannelAccessResponse(
        boolean allowed,
        Role role,
        UUID serverId
) {
    public static ChannelAccessResponse denied() {
        return new ChannelAccessResponse(false, null, null);
    }

    public static ChannelAccessResponse granted(Role role, UUID serverId) {
        return new ChannelAccessResponse(true, role, serverId);
    }
}
