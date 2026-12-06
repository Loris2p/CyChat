package org.cychat.user.service;

import org.cychat.user.dto.InviteResponse;
import org.cychat.user.dto.ServerResponse;
import org.cychat.user.event.DomainEvent;
import org.cychat.user.exception.ConflictException;
import org.cychat.user.exception.ForbiddenException;
import org.cychat.user.exception.ResourceNotFoundException;
import org.cychat.user.model.Channel;
import org.cychat.user.model.Member;
import org.cychat.user.model.Role;
import org.cychat.user.model.Server;
import org.cychat.user.model.User;
import org.cychat.user.repository.ChannelRepository;
import org.cychat.user.repository.MemberRepository;
import org.cychat.user.repository.ServerRepository;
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
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ServerServiceTest {

    @Mock
    private UserService userService;
    @Mock
    private ServerRepository serverRepository;
    @Mock
    private ChannelRepository channelRepository;
    @Mock
    private MemberRepository memberRepository;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private ServerService serverService;
    private Jwt jwt;
    private User alice;

    @BeforeEach
    void setUp() {
        serverService = new ServerService(userService, serverRepository, channelRepository, memberRepository, eventPublisher);
        jwt = new Jwt("token", Instant.now(), Instant.now().plusSeconds(3600), Map.of("alg", "RS256"), Map.of("sub", "fb-alice"));
        alice = new User("fb-alice", "alice", null);
        when(userService.getOrCreateUser(jwt)).thenReturn(alice);
    }

    @Test
    void createServer_createsServerAdminAndDefaultGeneralChannel() {
        when(serverRepository.existsByInviteCode(any())).thenReturn(false);
        when(serverRepository.save(any(Server.class))).thenAnswer(inv -> inv.getArgument(0));
        when(memberRepository.save(any(Member.class))).thenAnswer(inv -> inv.getArgument(0));
        when(channelRepository.save(any(Channel.class))).thenAnswer(inv -> inv.getArgument(0));

        ServerResponse response = serverService.createServer(jwt, "  CyChat Dev  ");

        assertThat(response.name()).isEqualTo("CyChat Dev");
        assertThat(response.myRole()).isEqualTo(Role.ADMIN);

        ArgumentCaptor<Channel> channelCaptor = ArgumentCaptor.forClass(Channel.class);
        verify(channelRepository).save(channelCaptor.capture());
        assertThat(channelCaptor.getValue().getName()).isEqualTo("general");
    }

    @Test
    void joinServer_addsMemberAndPublishesEvent() {
        Server server = new Server("Team", "INVITE1234");
        when(serverRepository.findByInviteCode("INVITE1234")).thenReturn(Optional.of(server));
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), alice.getId())).thenReturn(Optional.empty());
        when(memberRepository.save(any(Member.class))).thenAnswer(inv -> inv.getArgument(0));

        ServerResponse response = serverService.joinServer(jwt, "INVITE1234");

        assertThat(response.id()).isEqualTo(server.getId());
        assertThat(response.myRole()).isEqualTo(Role.MEMBER);

        ArgumentCaptor<DomainEvent> eventCaptor = ArgumentCaptor.forClass(DomainEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        assertThat(eventCaptor.getValue().event()).isEqualTo("member.joined");
    }

    @Test
    void joinServer_isIdempotentWhenAlreadyMember() {
        Server server = new Server("Team", "INVITE1234");
        Member existing = new Member(server, alice, Role.ADMIN);
        when(serverRepository.findByInviteCode("INVITE1234")).thenReturn(Optional.of(server));
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), alice.getId())).thenReturn(Optional.of(existing));

        ServerResponse response = serverService.joinServer(jwt, "INVITE1234");

        assertThat(response.myRole()).isEqualTo(Role.ADMIN);
        verify(memberRepository, never()).save(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void joinServer_throwsNotFoundOnInvalidCode() {
        when(serverRepository.findByInviteCode("BAD")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> serverService.joinServer(jwt, "BAD"))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void leaveServer_throwsConflictWhenLastAdmin() {
        Server server = new Server("Team", "CODE");
        Member admin = new Member(server, alice, Role.ADMIN);
        when(serverRepository.findById(server.getId())).thenReturn(Optional.of(server));
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), alice.getId())).thenReturn(Optional.of(admin));
        when(memberRepository.countByIdServerIdAndRole(server.getId(), Role.ADMIN)).thenReturn(1L);

        assertThatThrownBy(() -> serverService.leaveServer(jwt, server.getId()))
                .isInstanceOf(ConflictException.class);
        verify(memberRepository, never()).delete(any());
    }

    @Test
    void leaveServer_deletesMemberAndPublishesEvent() {
        Server server = new Server("Team", "CODE");
        Member member = new Member(server, alice, Role.MEMBER);
        when(serverRepository.findById(server.getId())).thenReturn(Optional.of(server));
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), alice.getId())).thenReturn(Optional.of(member));

        serverService.leaveServer(jwt, server.getId());

        verify(memberRepository).delete(member);
        ArgumentCaptor<DomainEvent> eventCaptor = ArgumentCaptor.forClass(DomainEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        assertThat(eventCaptor.getValue().event()).isEqualTo("member.left");
    }

    @Test
    void getInvite_requiresAdminRole() {
        Server server = new Server("Team", "CODE123");
        Member member = new Member(server, alice, Role.MEMBER);
        when(serverRepository.findById(server.getId())).thenReturn(Optional.of(server));
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), alice.getId())).thenReturn(Optional.of(member));

        assertThatThrownBy(() -> serverService.getInvite(jwt, server.getId()))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    void regenerateInvite_updatesCodeForAdmin() {
        Server server = new Server("Team", "OLDCODE");
        Member admin = new Member(server, alice, Role.ADMIN);
        when(serverRepository.findById(server.getId())).thenReturn(Optional.of(server));
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), alice.getId())).thenReturn(Optional.of(admin));
        when(serverRepository.existsByInviteCode(any())).thenReturn(false);

        InviteResponse response = serverService.regenerateInvite(jwt, server.getId());

        assertThat(response.code()).isNotBlank().isNotEqualTo("OLDCODE");
        verify(serverRepository).save(server);
    }
}
