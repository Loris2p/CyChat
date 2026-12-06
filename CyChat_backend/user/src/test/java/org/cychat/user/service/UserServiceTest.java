package org.cychat.user.service;

import org.cychat.user.dto.UserUpdateRequest;
import org.cychat.user.exception.BadRequestException;
import org.cychat.user.exception.ConflictException;
import org.cychat.user.model.User;
import org.cychat.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.oauth2.jwt.Jwt;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    private UserService userService;

    @BeforeEach
    void setUp() {
        userService = new UserService(userRepository);
    }

    @Test
    void getOrCreateUser_returnsExistingUser() {
        User existing = new User("fb-123", "alice", "https://example.com/a.png");
        when(userRepository.findByFirebaseUid("fb-123")).thenReturn(Optional.of(existing));

        User result = userService.getOrCreateUser(jwt("fb-123", "Alice", "https://example.com/a.png"));

        assertThat(result).isSameAs(existing);
        verify(userRepository, never()).saveAndFlush(any());
    }

    @Test
    void getOrCreateUser_provisionsNewUserOnFirstCall() {
        when(userRepository.findByFirebaseUid("fb-new")).thenReturn(Optional.empty());
        when(userRepository.existsByPseudo("AliceDupont")).thenReturn(false);
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User created = userService.getOrCreateUser(jwt("fb-new", "Alice Dupont!", "https://example.com/pic.png"));

        assertThat(created.getFirebaseUid()).isEqualTo("fb-new");
        assertThat(created.getPseudo()).isEqualTo("AliceDupont");
        assertThat(created.getAvatarUrl()).isEqualTo("https://example.com/pic.png");
    }

    @Test
    void getOrCreateUser_addsSuffixWhenPseudoAlreadyTaken() {
        when(userRepository.findByFirebaseUid("fb-2")).thenReturn(Optional.empty());
        when(userRepository.existsByPseudo("alice")).thenReturn(true);
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User created = userService.getOrCreateUser(jwt("fb-2", "alice", null));

        assertThat(created.getPseudo()).startsWith("alice_");
        assertThat(created.getPseudo().length()).isLessThanOrEqualTo(32);
    }

    @Test
    void updateProfile_updatesPseudoAndAvatar() {
        User user = new User("fb-1", "old_pseudo", null);
        when(userRepository.findByFirebaseUid("fb-1")).thenReturn(Optional.of(user));
        when(userRepository.existsByPseudo("new_pseudo")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User updated = userService.updateProfile(
                jwt("fb-1", "old", null),
                new UserUpdateRequest("new_pseudo", "https://cdn.example.com/avatar.png")
        );

        assertThat(updated.getPseudo()).isEqualTo("new_pseudo");
        assertThat(updated.getAvatarUrl()).isEqualTo("https://cdn.example.com/avatar.png");
    }

    @Test
    void updateProfile_throwsConflictWhenPseudoTaken() {
        User user = new User("fb-1", "alice", null);
        when(userRepository.findByFirebaseUid("fb-1")).thenReturn(Optional.of(user));
        when(userRepository.existsByPseudo("bob")).thenReturn(true);

        assertThatThrownBy(() -> userService.updateProfile(
                jwt("fb-1", "alice", null),
                new UserUpdateRequest("bob", null)
        )).isInstanceOf(ConflictException.class);
    }

    @Test
    void updateProfile_throwsBadRequestOnInvalidAvatarScheme() {
        User user = new User("fb-1", "alice", null);
        when(userRepository.findByFirebaseUid("fb-1")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.updateProfile(
                jwt("fb-1", "alice", null),
                new UserUpdateRequest(null, "javascript:alert(1)")
        )).isInstanceOf(BadRequestException.class);
    }

    @Test
    void findByIds_rejectsEmptyOrTooManyIds() {
        assertThatThrownBy(() -> userService.findByIds(List.of()))
                .isInstanceOf(BadRequestException.class);

        List<UUID> tooMany = IntStream.range(0, 51).mapToObj(i -> UUID.randomUUID()).toList();
        assertThatThrownBy(() -> userService.findByIds(tooMany))
                .isInstanceOf(BadRequestException.class);
    }

    private Jwt jwt(String sub, String name, String picture) {
        Map<String, Object> claims = new java.util.HashMap<>();
        claims.put("sub", sub);
        if (name != null) {
            claims.put("name", name);
        }
        if (picture != null) {
            claims.put("picture", picture);
        }
        return new Jwt("token", Instant.now(), Instant.now().plusSeconds(3600), Map.of("alg", "RS256"), claims);
    }
}
