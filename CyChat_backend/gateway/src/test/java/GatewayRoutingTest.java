package org.cychat.gateway;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Mono;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "cychat.firebase.project-id=test-project",
                "cychat.cors.allowed-origins=http://localhost:4200",
                "spring.data.redis.port=1",
                "management.health.redis.enabled=false"
        })
class GatewayRoutingTest {

    private static final HttpServer USER = stub("user");
    private static final HttpServer MESSAGING = stub("messaging");
    private static final HttpServer REALTIME = stub("realtime");

    @DynamicPropertySource
    static void services(DynamicPropertyRegistry registry) {
        registry.add("cychat.services.user-url", () -> url(USER));
        registry.add("cychat.services.messaging-url", () -> url(MESSAGING));
        registry.add("cychat.services.sse-url", () -> url(REALTIME));
    }

    @AfterAll
    static void stopStubs() {
        USER.stop(0);
        MESSAGING.stop(0);
        REALTIME.stop(0);
    }

    @Value("${local.server.port}")
    private int port;

    private WebTestClient client;

    @BeforeEach
    void setUp() {
        client = WebTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
    }

    // ---------- Santé et sécurité ----------

    @Test
    @DisplayName("La santé est publique")
    void healthIsPublic() {
        client.get().uri("/actuator/health").exchange().expectStatus().isOk();
    }

    @Test
    @DisplayName("Sans jeton : 401 en problem+json")
    void missingTokenIsRejected() {
        client.get().uri("/api/v1/users/me").exchange()
                .expectStatus().isUnauthorized()
                .expectHeader().contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody(String.class).value(body -> assertThat(body).contains("\"status\":401"));
    }

    @Test
    @DisplayName("Jeton invalide : 401")
    void invalidTokenIsRejected() {
        client.get().uri("/api/v1/users/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer nimportequoi")
                .exchange()
                .expectStatus().isUnauthorized()
                .expectHeader().contentType(MediaType.APPLICATION_PROBLEM_JSON);
    }

    @Test
    @DisplayName("Le jeton est transmis tel quel au service")
    void tokenIsForwarded() {
        get("/api/v1/users/me")
                .expectStatus().isOk()
                .expectHeader().valueEquals("X-Seen-Authorization", "Bearer valid-token");
    }

    // ---------- Routage ----------

    @Test
    @DisplayName("Users et servers vont vers User & Community")
    void routesToUserCommunity() {
        assertBody(get("/api/v1/users/me"), "user /api/v1/users/me");
        assertBody(get("/api/v1/servers"), "user /api/v1/servers");
        assertBody(get("/api/v1/servers/abc/members"), "user /api/v1/servers/abc/members");
    }

    @Test
    @DisplayName("/channels/{id} va vers User & Community")
    void channelGoesToUserCommunity() {
        assertBody(get("/api/v1/channels/42"), "user /api/v1/channels/42");
    }

    @Test
    @DisplayName("Les routes de lecture et d’écriture des messages vont vers Messaging")
    void messagesGoToMessaging() {
        assertBody(get("/api/v1/channels/42/messages"), "messaging /api/v1/channels/42/messages");

        assertBody(client.post().uri("/api/v1/channels/42/messages")
                .header(HttpHeaders.AUTHORIZATION, "Bearer valid-token")
                .bodyValue("{\"content\":\"salut\"}")
                .exchange(), "messaging /api/v1/channels/42/messages");

        assertBody(client.patch().uri("/api/v1/messages/abc")
                .header(HttpHeaders.AUTHORIZATION, "Bearer valid-token")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue("{\"content\":\"salut corrigé\"}")
                .exchange(), "messaging /api/v1/messages/abc");

        assertBody(client.delete().uri("/api/v1/messages/abc")
                .header(HttpHeaders.AUTHORIZATION, "Bearer valid-token")
                .exchange(), "messaging /api/v1/messages/abc");
    }

    @Test
    @DisplayName("Flux et présence vont vers Real-Time")
    void streamGoesToRealtime() {
        assertBody(get("/api/v1/stream/events"), "realtime /api/v1/stream/events");
        assertBody(get("/api/v1/presence/servers/abc"), "realtime /api/v1/presence/servers/abc");
    }

    @Test
    @DisplayName("Les routes internes ne sont pas exposées")
    void internalRoutesAreNotExposed() {
        client.get().uri("/internal/channels/1/members/2").exchange().expectStatus().isNotFound();

        get("/api/v1/internal/channels/1/members/2").expectStatus().isNotFound();
        get("/internal/users/1/servers").expectStatus().isNotFound();
    }

    @Test
    @DisplayName("Route inconnue : 404 en problem+json")
    void unknownRouteIsNotFound() {
        get("/api/v1/inconnu")
                .expectStatus().isNotFound()
                .expectHeader().contentType(MediaType.APPLICATION_PROBLEM_JSON);
    }

    // ---------- CORS ----------

    @Test
    @DisplayName("Pré-vérification CORS acceptée pour une origine autorisée, sans jeton")
    void preflightAllowedOrigin() {
        client.options().uri("/api/v1/servers")
                .header(HttpHeaders.ORIGIN, "http://localhost:4200")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:4200");
    }

    @Test
    @DisplayName("Pré-vérification CORS refusée pour une origine inconnue")
    void preflightForbiddenOrigin() {
        client.options().uri("/api/v1/servers")
                .header(HttpHeaders.ORIGIN, "http://evil.example")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
                .exchange()
                .expectStatus().isForbidden();
    }

    // ---------- Outils ----------

    private WebTestClient.ResponseSpec get(String path) {
        return client.get().uri(path)
                .header(HttpHeaders.AUTHORIZATION, "Bearer valid-token")
                .exchange();
    }

    private static void assertBody(WebTestClient.ResponseSpec response, String expected) {
        response.expectStatus().isOk().expectBody(String.class).isEqualTo(expected);
    }

    private static String url(HttpServer server) {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    private static HttpServer stub(String name) {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/", exchange -> {
                byte[] body = (name + " " + exchange.getRequestURI().getPath()).getBytes(StandardCharsets.UTF_8);
                String authorization = exchange.getRequestHeaders().getFirst("Authorization");
                if (authorization != null) {
                    exchange.getResponseHeaders().add("X-Seen-Authorization", authorization);
                }
                exchange.getResponseHeaders().add("Content-Type", "text/plain; charset=utf-8");
                exchange.sendResponseHeaders(200, body.length);
                try (var out = exchange.getResponseBody()) {
                    out.write(body);
                }
            });
            server.start();
            return server;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @TestConfiguration
    static class TestSecurityConfig {

        @Bean
        @Primary
        ReactiveJwtDecoder testJwtDecoder() {
            return token -> "valid-token".equals(token)
                    ? Mono.just(Jwt.withTokenValue(token)
                            .header("alg", "none")
                            .subject("user-123")
                            .issuedAt(Instant.now())
                            .expiresAt(Instant.now().plusSeconds(60))
                            .build())
                    : Mono.error(new BadJwtException("jeton invalide"));
        }
    }
}
