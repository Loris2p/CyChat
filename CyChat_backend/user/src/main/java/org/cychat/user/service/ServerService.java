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
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.List;
import java.util.UUID;

@Service
public class ServerService {

    private static final String DEFAULT_CHANNEL_NAME = "general";
    private static final String INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    private static final int INVITE_CODE_LENGTH = 10;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserService userService;
    private final ServerRepository serverRepository;
    private final ChannelRepository channelRepository;
    private final MemberRepository memberRepository;
    private final ApplicationEventPublisher eventPublisher;

    public ServerService(
            UserService userService,
            ServerRepository serverRepository,
            ChannelRepository channelRepository,
            MemberRepository memberRepository,
            ApplicationEventPublisher eventPublisher
    ) {
        this.userService = userService;
        this.serverRepository = serverRepository;
        this.channelRepository = channelRepository;
        this.memberRepository = memberRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public List<ServerResponse> listMyServers(Jwt jwt) {
        User currentUser = userService.getOrCreateUser(jwt);
        return memberRepository.findByIdUserId(currentUser.getId()).stream()
                .map(member -> ServerResponse.from(member.getServer(), member.getRole()))
                .toList();
    }

    @Transactional
    public ServerResponse createServer(Jwt jwt, String name) {
        User currentUser = userService.getOrCreateUser(jwt);
        Server server = serverRepository.save(new Server(name.trim(), generateUniqueInviteCode()));
        memberRepository.save(new Member(server, currentUser, Role.ADMIN));
        channelRepository.save(new Channel(server, DEFAULT_CHANNEL_NAME));
        return ServerResponse.from(server, Role.ADMIN);
    }

    @Transactional
    public ServerResponse joinServer(Jwt jwt, String inviteCode) {
        User currentUser = userService.getOrCreateUser(jwt);
        Server server = serverRepository.findByInviteCode(inviteCode.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Invalid invite code"));

        Member member = memberRepository.findByIdServerIdAndIdUserId(server.getId(), currentUser.getId())
                .orElseGet(() -> {
                    Member created = memberRepository.save(new Member(server, currentUser, Role.MEMBER));
                    eventPublisher.publishEvent(DomainEvent.memberJoined(server.getId(), currentUser.getId()));
                    return created;
                });

        return ServerResponse.from(server, member.getRole());
    }

    @Transactional
    public ServerResponse getServer(Jwt jwt, UUID serverId) {
        User currentUser = userService.getOrCreateUser(jwt);
        Server server = findServerOrThrow(serverId);
        Member member = requireMember(serverId, currentUser.getId());
        return ServerResponse.from(server, member.getRole());
    }

    @Transactional
    public void leaveServer(Jwt jwt, UUID serverId) {
        User currentUser = userService.getOrCreateUser(jwt);
        findServerOrThrow(serverId);

        Member member = memberRepository.findByIdServerIdAndIdUserId(serverId, currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Membership not found for server " + serverId));

        if (member.getRole() == Role.ADMIN
                && memberRepository.countByIdServerIdAndRole(serverId, Role.ADMIN) <= 1) {
            throw new ConflictException("Last administrator cannot leave without designating a successor");
        }

        memberRepository.delete(member);
        eventPublisher.publishEvent(DomainEvent.memberLeft(serverId, currentUser.getId()));
    }

    @Transactional
    public InviteResponse getInvite(Jwt jwt, UUID serverId) {
        User currentUser = userService.getOrCreateUser(jwt);
        Server server = findServerOrThrow(serverId);
        requireAdmin(serverId, currentUser.getId());
        return new InviteResponse(server.getInviteCode());
    }

    @Transactional
    public InviteResponse regenerateInvite(Jwt jwt, UUID serverId) {
        User currentUser = userService.getOrCreateUser(jwt);
        Server server = findServerOrThrow(serverId);
        requireAdmin(serverId, currentUser.getId());

        server.setInviteCode(generateUniqueInviteCode());
        serverRepository.save(server);
        return new InviteResponse(server.getInviteCode());
    }

    Server findServerOrThrow(UUID serverId) {
        return serverRepository.findById(serverId)
                .orElseThrow(() -> new ResourceNotFoundException("Server not found: " + serverId));
    }

    Member requireMember(UUID serverId, UUID userId) {
        return memberRepository.findByIdServerIdAndIdUserId(serverId, userId)
                .orElseThrow(() -> new ForbiddenException("You are not a member of this server"));
    }

    Member requireAdmin(UUID serverId, UUID userId) {
        Member member = requireMember(serverId, userId);
        if (member.getRole() != Role.ADMIN) {
            throw new ForbiddenException("Administrator role is required");
        }
        return member;
    }

    private String generateUniqueInviteCode() {
        for (int attempt = 0; attempt < 10; attempt++) {
            String code = randomCode(INVITE_CODE_LENGTH);
            if (!serverRepository.existsByInviteCode(code)) {
                return code;
            }
        }
        return randomCode(16);
    }

    private String randomCode(int length) {
        StringBuilder sb = new StringBuilder(length);
        for (int i = 0; i < length; i++) {
            sb.append(INVITE_ALPHABET.charAt(RANDOM.nextInt(INVITE_ALPHABET.length())));
        }
        return sb.toString();
    }
}
