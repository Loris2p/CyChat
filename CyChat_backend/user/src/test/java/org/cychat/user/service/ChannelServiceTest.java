package org.cychat.user.service;

import org.cychat.user.dto.ChannelResponse;
import org.cychat.user.event.DomainEvent;
import org.cychat.user.exception.ConflictException;
import org.cychat.user.exception.ForbiddenException;
import org.cychat.user.model.Channel;
import org.cychat.user.model.Member;
import org.cychat.user.model.Role;
import org.cychat.user.model.Server;
import org.cychat.user.model.User;
import org.cychat.user.repository.ChannelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.oauth2.jwt.Jwt;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ChannelServiceTest {

    @Mock
    private UserService userService;
    @Mock
    private ServerService serverService;
    @Mock
    private ChannelRepository channelRepository;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private ChannelService channelService;
    private Jwt jwt;
    private User alice;
    private Server server;

    @BeforeEach
    void setUp() {
        channelService = new ChannelService(userService, serverService, channelRepository, eventPublisher);
        jwt = new Jwt("token", Instant.now(), Instant.now().plusSeconds(3600), Map.of("alg", "RS256"), Map.of("sub", "fb-alice"));
        alice = new User("fb-alice", "alice", null);
        server = new Server("Team", "CODE");
        when(userService.getOrCreateUser(jwt)).thenReturn(alice);
    }

    @Test
    void createChannel_savesAndPublishesEvent() {
        when(serverService.findServerOrThrow(server.getId())).thenReturn(server);
        when(serverService.requireAdmin(server.getId(), alice.getId())).thenReturn(new Member(server, alice, Role.ADMIN));
        when(channelRepository.existsByServerIdAndName(server.getId(), "announcements")).thenReturn(false);
        when(channelRepository.save(any(Channel.class))).thenAnswer(inv -> inv.getArgument(0));

        ChannelResponse response = channelService.createChannel(jwt, server.getId(), "announcements");

        assertThat(response.name()).isEqualTo("announcements");
        assertThat(response.serverId()).isEqualTo(server.getId());

        ArgumentCaptor<DomainEvent> captor = ArgumentCaptor.forClass(DomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().event()).isEqualTo("channel.created");
    }

    @Test
    void createChannel_throwsConflictOnDuplicateName() {
        when(serverService.findServerOrThrow(server.getId())).thenReturn(server);
        when(serverService.requireAdmin(server.getId(), alice.getId())).thenReturn(new Member(server, alice, Role.ADMIN));
        when(channelRepository.existsByServerIdAndName(server.getId(), "general")).thenReturn(true);

        assertThatThrownBy(() -> channelService.createChannel(jwt, server.getId(), "general"))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void createChannel_throwsForbiddenForNonAdmin() {
        when(serverService.findServerOrThrow(server.getId())).thenReturn(server);
        doThrow(new ForbiddenException("Admin required")).when(serverService).requireAdmin(server.getId(), alice.getId());

        assertThatThrownBy(() -> channelService.createChannel(jwt, server.getId(), "random"))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    void renameChannel_updatesNameAndPublishesEvent() {
        Channel channel = new Channel(server, "old");
        when(channelRepository.findById(channel.getId())).thenReturn(Optional.of(channel));
        when(serverService.requireAdmin(server.getId(), alice.getId())).thenReturn(new Member(server, alice, Role.ADMIN));
        when(channelRepository.existsByServerIdAndName(server.getId(), "new-name")).thenReturn(false);
        when(channelRepository.save(any(Channel.class))).thenAnswer(inv -> inv.getArgument(0));

        ChannelResponse response = channelService.renameChannel(jwt, channel.getId(), "new-name");

        assertThat(response.name()).isEqualTo("new-name");
        ArgumentCaptor<DomainEvent> captor = ArgumentCaptor.forClass(DomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().event()).isEqualTo("channel.updated");
    }

    @Test
    void deleteChannel_deletesAndPublishesEvent() {
        Channel channel = new Channel(server, "temp");
        when(channelRepository.findById(channel.getId())).thenReturn(Optional.of(channel));
        when(serverService.requireAdmin(server.getId(), alice.getId())).thenReturn(new Member(server, alice, Role.ADMIN));

        channelService.deleteChannel(jwt, channel.getId());

        verify(channelRepository).delete(channel);
        ArgumentCaptor<DomainEvent> captor = ArgumentCaptor.forClass(DomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().event()).isEqualTo("channel.deleted");
    }
}
