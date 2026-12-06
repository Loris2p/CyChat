package org.cychat.user.controller;

import jakarta.validation.Valid;
import org.cychat.user.dto.MemberResponse;
import org.cychat.user.dto.RoleUpdateRequest;
import org.cychat.user.service.MemberService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/servers/{serverId}/members")
public class MemberController {

    private final MemberService memberService;

    public MemberController(MemberService memberService) {
        this.memberService = memberService;
    }

    @GetMapping
    public List<MemberResponse> listMembers(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID serverId
    ) {
        return memberService.listMembers(jwt, serverId);
    }

    @PatchMapping("/{userId}")
    public MemberResponse updateMemberRole(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID serverId,
            @PathVariable UUID userId,
            @Valid @RequestBody RoleUpdateRequest request
    ) {
        return memberService.updateMemberRole(jwt, serverId, userId, request.role());
    }

    @DeleteMapping("/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID serverId,
            @PathVariable UUID userId
    ) {
        memberService.removeMember(jwt, serverId, userId);
    }
}
