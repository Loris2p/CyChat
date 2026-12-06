package org.cychat.user.service;

import org.cychat.user.dto.ChannelResponse;
import org.cychat.user.event.DomainEvent;
import org.cychat.user.exception.ConflictException;
import org.cychat.user.exception.ResourceNotFoundException;
import org.cychat.user.model.Channel;
import org.cychat.user.model.Server;
import org.cychat.user.model.User;
import org.cychat.user.repository.ChannelRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class ChannelService {

    private final UserService userService;
    private final ServerService serverService;
    private final ChannelRepository channelRepository;
    private final ApplicationEventPublisher eventPublisher;

    public ChannelService(
            UserService userService,
            ServerService serverService,
            ChannelRepository channelRepository,
            ApplicationEventPublisher eventPublisher
    ) {
        this.userService = userService;
        this.serverService = serverService;
        this.channelRepository = channelRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public List<ChannelResponse> listChannels(Jwt jwt, UUID serverId) {
        User currentUser = userService.getOrCreateUser(jwt);
        serverService.findServerOrThrow(serverId);
        serverService.requireMember(serverId, currentUser.getId());

        return channelRepository.findByServerIdOrderByCreatedAtAsc(serverId).stream()
                .map(ChannelResponse::from)
                .toList();
    }

    @Transactional
    public ChannelResponse createChannel(Jwt jwt, UUID serverId, String name) {
        User currentUser = userService.getOrCreateUser(jwt);
        Server server = serverService.findServerOrThrow(serverId);
        serverService.requireAdmin(serverId, currentUser.getId());

        String normalizedName = name.trim();
        if (channelRepository.existsByServerIdAndName(serverId, normalizedName)) {
            throw new ConflictException("Channel name already exists in this server: " + normalizedName);
        }

        Channel channel = channelRepository.save(new Channel(server, normalizedName));
        eventPublisher.publishEvent(DomainEvent.channelCreated(channel.getId(), serverId, channel.getName()));
        return ChannelResponse.from(channel);
    }

    @Transactional
    public ChannelResponse renameChannel(Jwt jwt, UUID channelId, String newName) {
        User currentUser = userService.getOrCreateUser(jwt);
        Channel channel = channelRepository.findById(channelId)
                .orElseThrow(() -> new ResourceNotFoundException("Channel not found: " + channelId));

        UUID serverId = channel.getServer().getId();
        serverService.requireAdmin(serverId, currentUser.getId());

        String normalizedName = newName.trim();
        if (!normalizedName.equals(channel.getName())
                && channelRepository.existsByServerIdAndName(serverId, normalizedName)) {
            throw new ConflictException("Channel name already exists in this server: " + normalizedName);
        }

        channel.setName(normalizedName);
        Channel saved = channelRepository.save(channel);
        eventPublisher.publishEvent(DomainEvent.channelUpdated(saved.getId(), serverId, saved.getName()));
        return ChannelResponse.from(saved);
    }

    @Transactional
    public void deleteChannel(Jwt jwt, UUID channelId) {
        User currentUser = userService.getOrCreateUser(jwt);
        Channel channel = channelRepository.findById(channelId)
                .orElseThrow(() -> new ResourceNotFoundException("Channel not found: " + channelId));

        UUID serverId = channel.getServer().getId();
        serverService.requireAdmin(serverId, currentUser.getId());
        channelRepository.delete(channel);
        eventPublisher.publishEvent(DomainEvent.channelDeleted(channel.getId(), serverId));
    }
}
