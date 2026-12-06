package org.cychat.user.dto;

import org.cychat.user.model.Member;
import org.cychat.user.model.Role;

import java.time.Instant;

public record MemberResponse(
        UserResponse user,
        Role role,
        Instant joinedAt
) {
    public static MemberResponse from(Member member) {
        return new MemberResponse(
                UserResponse.from(member.getUser()),
                member.getRole(),
                member.getJoinedAt()
        );
    }
}
