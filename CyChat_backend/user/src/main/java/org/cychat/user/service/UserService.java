package org.cychat.user.service;

import org.cychat.user.dto.UserUpdateRequest;
import org.cychat.user.exception.BadRequestException;
import org.cychat.user.exception.ConflictException;
import org.cychat.user.model.User;
import org.cychat.user.repository.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.security.SecureRandom;
import java.util.List;
import java.util.UUID;

@Service
public class UserService {

    private static final int MAX_BATCH_IDS = 50;
    private static final int MIN_PSEUDO_LENGTH = 3;
    private static final int MAX_PSEUDO_BASE_LENGTH = 24;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional
    public User getOrCreateUser(Jwt jwt) {
        String firebaseUid = jwt.getSubject();
        return userRepository.findByFirebaseUid(firebaseUid)
                .orElseGet(() -> provisionUser(firebaseUid, jwt));
    }

    @Transactional
    public User updateProfile(Jwt jwt, UserUpdateRequest request) {
        User user = getOrCreateUser(jwt);

        if (request.pseudo() != null && !request.pseudo().equals(user.getPseudo())) {
            if (userRepository.existsByPseudo(request.pseudo())) {
                throw new ConflictException("Pseudo is already taken: " + request.pseudo());
            }
            user.setPseudo(request.pseudo());
        }

        if (request.avatarUrl() != null) {
            if (request.avatarUrl().isBlank()) {
                user.setAvatarUrl(null);
            } else {
                validateAvatarUri(request.avatarUrl());
                user.setAvatarUrl(request.avatarUrl());
            }
        }

        return userRepository.save(user);
    }

    @Transactional(readOnly = true)
    public List<User> findByIds(List<UUID> ids) {
        if (ids == null || ids.isEmpty()) {
            throw new BadRequestException("At least one user id must be provided");
        }
        if (ids.size() > MAX_BATCH_IDS) {
            throw new BadRequestException("At most " + MAX_BATCH_IDS + " user ids can be requested at once");
        }
        return userRepository.findAllById(ids);
    }

    private User provisionUser(String firebaseUid, Jwt jwt) {
        String basePseudo = deriveBasePseudo(jwt);
        String uniquePseudo = ensureUniquePseudo(basePseudo);
        String avatarUrl = jwt.getClaimAsString("picture");

        try {
            return userRepository.saveAndFlush(new User(firebaseUid, uniquePseudo, avatarUrl));
        } catch (DataIntegrityViolationException ex) {
            // Concurrent first request for the same Firebase UID
            return userRepository.findByFirebaseUid(firebaseUid)
                    .orElseThrow(() -> ex);
        }
    }

    private String deriveBasePseudo(Jwt jwt) {
        String candidate = jwt.getClaimAsString("name");
        if (candidate == null || candidate.isBlank()) {
            String email = jwt.getClaimAsString("email");
            if (email != null && email.contains("@")) {
                candidate = email.substring(0, email.indexOf('@'));
            }
        }
        if (candidate == null) {
            candidate = "";
        }

        String sanitized = candidate.replaceAll("[^A-Za-z0-9_.-]", "");
        if (sanitized.length() > MAX_PSEUDO_BASE_LENGTH) {
            sanitized = sanitized.substring(0, MAX_PSEUDO_BASE_LENGTH);
        }
        if (sanitized.length() < MIN_PSEUDO_LENGTH) {
            sanitized = "user_" + randomHex(4);
        }
        return sanitized;
    }

    private String ensureUniquePseudo(String basePseudo) {
        if (!userRepository.existsByPseudo(basePseudo)) {
            return basePseudo;
        }
        for (int attempt = 0; attempt < 10; attempt++) {
            String candidate = basePseudo + "_" + randomHex(4);
            if (!userRepository.existsByPseudo(candidate)) {
                return candidate;
            }
        }
        return "user_" + randomHex(8);
    }

    private void validateAvatarUri(String avatarUrl) {
        try {
            URI uri = URI.create(avatarUrl);
            String scheme = uri.getScheme();
            if (scheme == null || (!scheme.equalsIgnoreCase("http") && !scheme.equalsIgnoreCase("https"))) {
                throw new BadRequestException("avatarUrl must be a valid http or https URI");
            }
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("avatarUrl is not a valid URI");
        }
    }

    private String randomHex(int length) {
        StringBuilder sb = new StringBuilder(length);
        for (int i = 0; i < length; i++) {
            sb.append(Integer.toHexString(RANDOM.nextInt(16)));
        }
        return sb.toString();
    }
}
