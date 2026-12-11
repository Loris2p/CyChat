package org.cychat.messaging.client;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class UserServiceClientTest {

    private static final String USER_URL = "http://user.example";

    private final UUID channelId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();
    private final String accessUrl = USER_URL + "/internal/channels/" + channelId + "/members/" + userId;
    private final UserServiceClient client = new UserServiceClient(USER_URL);
    private MockRestServiceServer server;

    @BeforeEach
    void setUp() {
        var builder = RestClient.builder().baseUrl(USER_URL);
        server = MockRestServiceServer.bindTo(builder).build();
        ReflectionTestUtils.setField(client, "restClient", builder.build());
    }

    @Test
    void absentChannelIsReportedAsNotFound() {
        server.expect(requestTo(accessUrl)).andRespond(withStatus(HttpStatus.NOT_FOUND));

        assertThatThrownBy(() -> client.checkChannelAccess(channelId, userId))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
        server.verify();
    }

    @Test
    void existingChannelCanReturnDeniedAccess() {
        server.expect(requestTo(accessUrl))
                .andRespond(withSuccess("{\"allowed\":false}", MediaType.APPLICATION_JSON));

        assertThat(client.checkChannelAccess(channelId, userId).allowed()).isFalse();
        server.verify();
    }
}
