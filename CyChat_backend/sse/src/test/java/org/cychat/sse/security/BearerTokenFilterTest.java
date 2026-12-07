package org.cychat.sse.security;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

class BearerTokenFilterTest {

    private final BearerTokenFilter filter = new BearerTokenFilter();

    @Test
    void shouldRejectRequestWithoutBearerTokenWith401() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/stream/events").build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);
        WebFilterChain chain = ex -> Mono.empty();

        filter.filter(exchange, chain).block();

        assertEquals(HttpStatus.UNAUTHORIZED, exchange.getResponse().getStatusCode());
    }

    @Test
    void shouldAllowRequestWithBearerToken() {
        MockServerHttpRequest request = MockServerHttpRequest.get("/api/v1/stream/events")
                .header(HttpHeaders.AUTHORIZATION, "Bearer test-token")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);
        WebFilterChain chain = ex -> Mono.empty();

        filter.filter(exchange, chain).block();

        assertEquals(null, exchange.getResponse().getStatusCode());
    }
}
