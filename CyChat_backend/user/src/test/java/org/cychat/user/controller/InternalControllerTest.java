package org.cychat.user.controller;

import org.cychat.user.dto.ChannelAccessResponse;
import org.cychat.user.exception.ResourceNotFoundException;
import org.cychat.user.model.Channel;
import org.cychat.user.model.Member;
import org.cychat.user.model.Role;
import org.cychat.user.model.Server;
import org.cychat.user.model.User;
import org.cychat.user.repository.ChannelRepository;
import org.cychat.user.repository.MemberRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InternalControllerTest {

    @Mock
    private ChannelRepository channelRepository;
    @Mock
    private MemberRepository memberRepository;

    private InternalController internalController;

    @BeforeEach
    void setUp() {
        internalController = new InternalController(channelRepository, memberRepository);
    }

    @Test
    void checkChannelAccess_grantsWhenUserIsMember() {
        Server server = new Server("Team", "CODE");
        Channel channel = new Channel(server, "general");
        User alice = new User("fb-alice", "alice", null);
        Member member = new Member(server, alice, Role.ADMIN);

        when(channelRepository.findById(channel.getId())).thenReturn(Optional.of(channel));
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), alice.getId())).thenReturn(Optional.of(member));

        ChannelAccessResponse response = internalController.checkChannelAccess(channel.getId(), alice.getId());

        assertThat(response.allowed()).isTrue();
        assertThat(response.role()).isEqualTo(Role.ADMIN);
        assertThat(response.serverId()).isEqualTo(server.getId());
    }

    @Test
    void checkChannelAccess_returnsNotFoundWhenChannelIsUnknown() {
        UUID channelId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        when(channelRepository.findById(channelId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> internalController.checkChannelAccess(channelId, userId))
                .isInstanceOf(ResourceNotFoundException.class);
        verifyNoInteractions(memberRepository);
    }

    @Test
    void checkChannelAccess_deniesWhenUserIsNotMember() {
        var server = new Server("Team", "CODE");
        var channel = new Channel(server, "general");
        UUID userId = UUID.randomUUID();
        when(channelRepository.findById(channel.getId())).thenReturn(Optional.of(channel));
        when(memberRepository.findByIdServerIdAndIdUserId(server.getId(), userId)).thenReturn(Optional.empty());

        ChannelAccessResponse response = internalController.checkChannelAccess(channel.getId(), userId);

        assertThat(response.allowed()).isFalse();
        assertThat(response.role()).isNull();
        assertThat(response.serverId()).isNull();
    }

    @Test
    void listUserServerIds_returnsServerIds() {
        Server s1 = new Server("S1", "C1");
        Server s2 = new Server("S2", "C2");
        User alice = new User("fb-alice", "alice", null);
        when(memberRepository.findByIdUserId(alice.getId()))
                .thenReturn(List.of(new Member(s1, alice, Role.ADMIN), new Member(s2, alice, Role.MEMBER)));

        List<UUID> serverIds = internalController.listUserServerIds(alice.getId());

        assertThat(serverIds).containsExactly(s1.getId(), s2.getId());
    }
}
