package org.cychat.gateway.error;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.http.server.reactive.MockServerHttpResponse;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.WebFilterChain;

import static org.assertj.core.api.Assertions.assertThat;

class ProblemJsonWebFilterTest {

    private final ProblemJsonWebFilter filter = new ProblemJsonWebFilter();

    private MockServerWebExchange exchange() {
        return MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/users/me").build());
    }

    @Test
    @DisplayName("Un 429 sans corps (limiteur de débit) devient du problem+json")
    void rateLimitBecomesProblemJson() {
        MockServerWebExchange exchange = exchange();
        WebFilterChain chain = ex -> {
            ex.getResponse().setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
            return ex.getResponse().setComplete();
        };

        filter.filter(exchange, chain).block();

        MockServerHttpResponse response = exchange.getResponse();
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(response.getHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_PROBLEM_JSON);
        assertThat(response.getBodyAsString().block())
                .contains("\"status\":429")
                .contains("\"instance\":\"/api/v1/users/me\"");
    }

    @Test
    @DisplayName("Un 401 sans corps (Spring Security) devient du problem+json")
    void unauthorizedBecomesProblemJson() {
        MockServerWebExchange exchange = exchange();
        WebFilterChain chain = ex -> {
            ex.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return ex.getResponse().setComplete();
        };

        filter.filter(exchange, chain).block();

        assertThat(exchange.getResponse().getBodyAsString().block()).contains("\"status\":401");
    }

    @Test
    @DisplayName("Une réponse réussie n'est pas modifiée")
    void successIsUntouched() {
        MockServerWebExchange exchange = exchange();
        WebFilterChain chain = ex -> {
            ex.getResponse().setStatusCode(HttpStatus.OK);
            return ex.getResponse().setComplete();
        };

        filter.filter(exchange, chain).block();

        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(exchange.getResponse().getHeaders().getContentType()).isNull();
    }
}