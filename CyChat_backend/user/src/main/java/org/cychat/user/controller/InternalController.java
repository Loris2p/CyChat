package org.cychat.user.controller;

import org.cychat.user.dto.ChannelAccessResponse;
import org.cychat.user.exception.ResourceNotFoundException;
import org.cychat.user.repository.ChannelRepository;
import org.cychat.user.repository.MemberRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/internal")
public class InternalController {

    private final ChannelRepository channelRepository;
    private final MemberRepository memberRepository;

    public InternalController(
            ChannelRepository channelRepository,
            MemberRepository memberRepository
    ) {
        this.channelRepository = channelRepository;
        this.memberRepository = memberRepository;
    }

    @GetMapping("/channels/{channelId}/members/{userId}")
    @Transactional(readOnly = true)
    public ChannelAccessResponse checkChannelAccess(
            @PathVariable UUID channelId,
            @PathVariable UUID userId
    ) {
        var channel = channelRepository.findById(channelId)
                .orElseThrow(() -> new ResourceNotFoundException("Channel not found: " + channelId));
        return memberRepository.findByIdServerIdAndIdUserId(channel.getServer().getId(), userId)
                .map(member -> ChannelAccessResponse.granted(member.getRole(), channel.getServer().getId()))
                .orElseGet(ChannelAccessResponse::denied);
    }

    @GetMapping("/users/{userId}/servers")
    @Transactional(readOnly = true)
    public List<UUID> listUserServerIds(@PathVariable UUID userId) {
        return memberRepository.findByIdUserId(userId).stream()
                .map(member -> member.getId().getServerId())
                .toList();
    }
}
