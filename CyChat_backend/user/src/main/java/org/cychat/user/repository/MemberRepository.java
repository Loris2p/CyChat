package org.cychat.user.repository;

import org.cychat.user.model.Member;
import org.cychat.user.model.MemberId;
import org.cychat.user.model.Role;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MemberRepository extends JpaRepository<Member, MemberId> {

    List<Member> findByIdUserId(UUID userId);

    List<Member> findByIdServerId(UUID serverId);

    Optional<Member> findByIdServerIdAndIdUserId(UUID serverId, UUID userId);

    boolean existsByIdServerIdAndIdUserId(UUID serverId, UUID userId);

    long countByIdServerIdAndRole(UUID serverId, Role role);
}
