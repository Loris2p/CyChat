package org.cychat.user.service;

import org.cychat.user.dto.MemberResponse;
import org.cychat.user.event.DomainEvent;
import org.cychat.user.exception.ConflictException;
import org.cychat.user.exception.ResourceNotFoundException;
import org.cychat.user.model.Member;
import org.cychat.user.model.Role;
import org.cychat.user.model.User;
import org.cychat.user.repository.MemberRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class MemberService {

    private final UserService userService;
    private final ServerService serverService;
    private final MemberRepository memberRepository;
    private final ApplicationEventPublisher eventPublisher;

    public MemberService(
            UserService userService,
            ServerService serverService,
            MemberRepository memberRepository,
            ApplicationEventPublisher eventPublisher
    ) {
        this.userService = userService;
        this.serverService = serverService;
        this.memberRepository = memberRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public List<MemberResponse> listMembers(Jwt jwt, UUID serverId) {
        User currentUser = userService.getOrCreateUser(jwt);
        serverService.findServerOrThrow(serverId);
        serverService.requireMember(serverId, currentUser.getId());

        return memberRepository.findByIdServerId(serverId).stream()
                .map(MemberResponse::from)
                .toList();
    }

    @Transactional
    public MemberResponse updateMemberRole(Jwt jwt, UUID serverId, UUID targetUserId, Role newRole) {
        User currentUser = userService.getOrCreateUser(jwt);
        serverService.findServerOrThrow(serverId);
        serverService.requireAdmin(serverId, currentUser.getId());

        Member target = memberRepository.findByIdServerIdAndIdUserId(serverId, targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Member not found: " + targetUserId));

        if (target.getRole() == Role.ADMIN
                && newRole != Role.ADMIN
                && memberRepository.countByIdServerIdAndRole(serverId, Role.ADMIN) <= 1) {
            throw new ConflictException("Cannot demote the last administrator of the server");
        }

        target.setRole(newRole);
        eventPublisher.publishEvent(DomainEvent.memberRoleChanged(serverId, targetUserId, newRole.name()));
        return MemberResponse.from(memberRepository.save(target));
    }

    @Transactional
    public void removeMember(Jwt jwt, UUID serverId, UUID targetUserId) {
        User currentUser = userService.getOrCreateUser(jwt);
        serverService.findServerOrThrow(serverId);
        serverService.requireAdmin(serverId, currentUser.getId());

        Member target = memberRepository.findByIdServerIdAndIdUserId(serverId, targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Member not found: " + targetUserId));

        if (target.getRole() == Role.ADMIN
                && memberRepository.countByIdServerIdAndRole(serverId, Role.ADMIN) <= 1) {
            throw new ConflictException("Cannot remove the last administrator of the server");
        }

        memberRepository.delete(target);
        eventPublisher.publishEvent(DomainEvent.memberLeft(serverId, targetUserId));
    }
}
