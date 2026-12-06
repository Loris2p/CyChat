package org.cychat.user.service;

import org.cychat.user.dto.MemberResponse;
import org.cychat.user.event.DomainEvent;
import org.cychat.user.exception.ConflictException;
import org.cychat.user.model.Member;
import org.cychat.user.model.Role;
import org.cychat.user.model.Server;
import org.cychat.user.model.User;
import org.cychat.user.repository.MemberRepository;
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
class MemberServiceTest {

    @Mock
    private UserService userService;
    @Mock
    private ServerService serverService;
    @Mock
    private MemberRepository memberRepository;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private MemberService memberService;
    private Jwt jwt;
    private User adminUser;
    private User bob;
    private Server server;

    @BeforeEach
    void setUp() {
        memberService = new MemberService(userService, serverService, memberRepository, eventPublisher);
        jwt = new Jwt("token", Instant.now(), Instant.now().plusSeconds(3600), Map.of("alg", "RS256"), Map.of("sub", "fb-admin"));
        adminUser = new User("fb-admin", "admin", null);
        bob = new User("fb-bob", "bob", null);
        server = new Server("Team", "CODE");
        when(userService.getOrCreateUser(jwt)).thenReturn(adminUser);
        when(serverService.findServerOrThrow(server.getId())).thenReturn(server);
        when(serverService.requireAdmin(server.getId(), adminUser.getId())).thenReturn(new Member(server, adminUser, Role.ADMIN));
    }

    @Test
    void updateMemberRole_blocksDemotingLastAdmin() {
        Member adminMember = new Member(server, adminUser, Role.ADMIN);
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), adminUser.getId()))
                .thenReturn(Optional.of(adminMember));
        when(memberRepository.countByIdServerIdAndRole(server.getId(), Role.ADMIN)).thenReturn(1L);

        assertThatThrownBy(() -> memberService.updateMemberRole(jwt, server.getId(), adminUser.getId(), Role.MEMBER))
                .isInstanceOf(ConflictException.class);
        verify(memberRepository, never()).save(any());
    }

    @Test
    void updateMemberRole_promotesMemberToAdmin() {
        Member bobMember = new Member(server, bob, Role.MEMBER);
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), bob.getId()))
                .thenReturn(Optional.of(bobMember));
        when(memberRepository.save(any(Member.class))).thenAnswer(inv -> inv.getArgument(0));

        MemberResponse response = memberService.updateMemberRole(jwt, server.getId(), bob.getId(), Role.ADMIN);

        assertThat(response.role()).isEqualTo(Role.ADMIN);
        assertThat(response.user().pseudo()).isEqualTo("bob");
    }

    @Test
    void removeMember_blocksRemovingLastAdmin() {
        Member adminMember = new Member(server, adminUser, Role.ADMIN);
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), adminUser.getId()))
                .thenReturn(Optional.of(adminMember));
        when(memberRepository.countByIdServerIdAndRole(server.getId(), Role.ADMIN)).thenReturn(1L);

        assertThatThrownBy(() -> memberService.removeMember(jwt, server.getId(), adminUser.getId()))
                .isInstanceOf(ConflictException.class);
        verify(memberRepository, never()).delete(any());
    }

    @Test
    void removeMember_deletesMemberAndPublishesLeftEvent() {
        Member bobMember = new Member(server, bob, Role.MEMBER);
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), bob.getId()))
                .thenReturn(Optional.of(bobMember));

        memberService.removeMember(jwt, server.getId(), bob.getId());

        verify(memberRepository).delete(bobMember);
        ArgumentCaptor<DomainEvent> captor = ArgumentCaptor.forClass(DomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().event()).isEqualTo("member.left");
    }
}
