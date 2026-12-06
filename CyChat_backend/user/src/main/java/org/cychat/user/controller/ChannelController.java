package org.cychat.user.controller;

import jakarta.validation.Valid;
import org.cychat.user.dto.ChannelCreateRequest;
import org.cychat.user.dto.ChannelResponse;
import org.cychat.user.service.ChannelService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class ChannelController {

    private final ChannelService channelService;

    public ChannelController(ChannelService channelService) {
        this.channelService = channelService;
    }

    @GetMapping("/servers/{serverId}/channels")
    public List<ChannelResponse> listChannels(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID serverId
    ) {
        return channelService.listChannels(jwt, serverId);
    }

    @PostMapping("/servers/{serverId}/channels")
    @ResponseStatus(HttpStatus.CREATED)
    public ChannelResponse createChannel(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID serverId,
            @Valid @RequestBody ChannelCreateRequest request
    ) {
        return channelService.createChannel(jwt, serverId, request.name());
    }

    @PatchMapping("/channels/{channelId}")
    public ChannelResponse renameChannel(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID channelId,
            @Valid @RequestBody ChannelCreateRequest request
    ) {
        return channelService.renameChannel(jwt, channelId, request.name());
    }

    @DeleteMapping("/channels/{channelId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteChannel(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID channelId
    ) {
        channelService.deleteChannel(jwt, channelId);
    }
}
