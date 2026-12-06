package org.cychat.user.repository;

import org.cychat.user.model.Server;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface ServerRepository extends JpaRepository<Server, UUID> {

    Optional<Server> findByInviteCode(String inviteCode);

    boolean existsByInviteCode(String inviteCode);
}
