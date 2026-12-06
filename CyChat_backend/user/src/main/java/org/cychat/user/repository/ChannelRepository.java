package org.cychat.user.repository;

import org.cychat.user.model.Channel;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ChannelRepository extends JpaRepository<Channel, UUID> {

    List<Channel> findByServerIdOrderByCreatedAtAsc(UUID serverId);

    boolean existsByServerIdAndName(UUID serverId, String name);
}
