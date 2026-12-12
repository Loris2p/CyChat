package org.cychat.sse.service;

import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

@Service
public class UserCommunityClient {

    private final WebClient webClient;

    public UserCommunityClient(
            WebClient.Builder webClientBuilder,
            @Value("${USER_SERVICE_URL:http://localhost:8081}") String userServiceUrl) {
        this.webClient = webClientBuilder.baseUrl(userServiceUrl).build();
    }

    public Mono<UUID> findCurrentUserId(String authorizationHeader) {
        return webClient.get()
                .uri("/api/v1/users/me")
                .header(HttpHeaders.AUTHORIZATION, authorizationHeader)
                .retrieve()
                .bodyToMono(CurrentUserResponse.class)
                .map(CurrentUserResponse::id);
    }

    public Mono<Set<UUID>> findServerIds(UUID userId) {
        return webClient.get()
                .uri("/internal/users/{userId}/servers", userId)
                .retrieve()
                .bodyToMono(new ParameterizedTypeReference<Set<UUID>>() {});
    }

    private record CurrentUserResponse(UUID id) {}
}
