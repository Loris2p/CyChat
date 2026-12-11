package org.cychat.sse.controller;

import java.util.List;
import java.util.UUID;
import org.cychat.sse.service.PresenceService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/v1/presence")
public class PresenceController {

    private final PresenceService presenceService;

    public PresenceController(PresenceService presenceService) {
        this.presenceService = presenceService;
    }

    public record PresenceResponse(UUID serverId, List<UUID> onlineUserIds) {}

    @GetMapping(path = "/servers/{serverId}", produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<PresenceResponse> getServerPresence(@PathVariable UUID serverId) {
        return presenceService.findOnlineUsersForServer(serverId)
                .map(onlineIds -> new PresenceResponse(serverId, onlineIds));
    }
}