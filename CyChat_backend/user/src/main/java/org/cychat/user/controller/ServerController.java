package org.cychat.user.controller;

import jakarta.validation.Valid;
import org.cychat.user.dto.InviteResponse;
import org.cychat.user.dto.JoinRequest;
import org.cychat.user.dto.ServerCreateRequest;
import org.cychat.user.dto.ServerResponse;
import org.cychat.user.service.ServerService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/servers")
public class ServerController {

    private final ServerService serverService;

    public ServerController(ServerService serverService) {
        this.serverService = serverService;
    }

    @GetMapping
    public List<ServerResponse> listMyServers(@AuthenticationPrincipal Jwt jwt) {
        return serverService.listMyServers(jwt);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ServerResponse createServer(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ServerCreateRequest request
    ) {
        return serverService.createServer(jwt, request.name());
    }

    @PostMapping("/join")
    public ServerResponse joinServer(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody JoinRequest request
    ) {
        return serverService.joinServer(jwt, request.inviteCode());
    }

    @GetMapping("/{serverId}")
    public ServerResponse getServer(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID serverId
    ) {
        return serverService.getServer(jwt, serverId);
    }

    @PostMapping("/{serverId}/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leaveServer(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID serverId
    ) {
        serverService.leaveServer(jwt, serverId);
    }

    @GetMapping("/{serverId}/invite")
    public InviteResponse getInvite(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID serverId
    ) {
        return serverService.getInvite(jwt, serverId);
    }

    @PostMapping("/{serverId}/invite")
    public InviteResponse regenerateInvite(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID serverId
    ) {
        return serverService.regenerateInvite(jwt, serverId);
    }
}
