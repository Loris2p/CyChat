package org.cychat.messaging.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.UUID;

@Component
public class UserServiceClient {

    private final RestClient restClient;

    public UserServiceClient(@Value("${USER_SERVICE_URL:http://localhost:8081}") String userServiceUrl) {
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(Duration.ofSeconds(3));
        this.restClient = RestClient.builder().baseUrl(userServiceUrl).requestFactory(requestFactory).build();
    }

    public UUID getCurrentUserId(String bearerToken) {
        UserIdentity identity = readResponse(restClient.get()
                .uri("/api/v1/users/me")
                .headers(headers -> headers.setBearerAuth(bearerToken))
                .accept(MediaType.APPLICATION_JSON)
                .retrieve()
                .onStatus(status -> status.value() == 401, (request, response) -> {
                    throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User service rejected the bearer token");
                }), UserIdentity.class);
        if (identity.id() == null) {
            throw unavailable("User service did not return a user ID");
        }
        return identity.id();
    }

    public ChannelAccess checkChannelAccess(UUID channelId, UUID userId) {
        ChannelAccess access = readResponse(restClient.get()
                .uri("/internal/channels/{channelId}/members/{userId}", channelId, userId)
                .accept(MediaType.APPLICATION_JSON)
                .retrieve()
                .onStatus(status -> status.value() == 404, (request, response) -> {
                    throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Channel not found");
                }), ChannelAccess.class);
        if (access.allowed() == null) {
            throw unavailable("User service did not return a channel access decision");
        }
        return access;
    }

    private static <T> T readResponse(RestClient.ResponseSpec request, Class<T> responseType) {
        try {
            ResponseEntity<T> response = request.toEntity(responseType);
            if (response.getStatusCode() == HttpStatus.OK && response.getBody() != null) {
                return response.getBody();
            }
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "User service is unavailable", ex);
        }
        throw unavailable("User service returned an unexpected response");
    }

    private static ResponseStatusException unavailable(String detail) {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, detail);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record UserIdentity(UUID id) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ChannelAccess(Boolean allowed, Role role, UUID serverId) {
        public ChannelAccess(Boolean allowed, Role role) {
            this(allowed, role, null);
        }
    }

    public enum Role {
        ADMIN,
        MEMBER
    }
}
