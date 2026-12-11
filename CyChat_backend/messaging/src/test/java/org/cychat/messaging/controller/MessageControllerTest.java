package org.cychat.messaging.controller;

import jakarta.servlet.Filter;
import org.cychat.messaging.dto.MessagePage;
import org.cychat.messaging.dto.MessageResponse;
import org.cychat.messaging.security.SecurityConfig;
import org.cychat.messaging.service.MessageService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class MessageControllerTest {

    @Mock
    private MessageService service;

    private final UUID channelId = UUID.randomUUID();
    private final UUID messageId = UUID.randomUUID();
    private final String historyPath = "/api/v1/channels/" + channelId + "/messages";
    private final String messagePath = "/api/v1/messages/" + messageId;
    private final Jwt caller = Jwt.withTokenValue("test-token").header("alg", "RS256").subject("firebase-user").build();

    @Test
    void unauthenticatedRequestsReturnAProblemResponse() {
        contextRunner().run(context -> {
            var mvc = MockMvcBuilders.webAppContextSetup(context)
                    .addFilters(context.getBean("springSecurityFilterChain", Filter.class))
                    .build();

            mvc.perform(get(historyPath))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
            mvc.perform(get(historyPath).header(HttpHeaders.AUTHORIZATION, "Bearer invalid"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
            verifyNoInteractions(service);
        });
    }

    @Test
    void validRequestsReachTheServiceWithTheAuthenticatedCaller() {
        var message = new MessageResponse(messageId, channelId, UUID.randomUUID(), "Bonjour", Instant.EPOCH);
        var updated = new MessageResponse(messageId, channelId, message.authorId(), "Bonjour corrigé", Instant.EPOCH);
        when(service.listMessages(argThat(this::matchesCaller), eq(channelId), isNull(), eq(50)))
                .thenReturn(new MessagePage(List.of(message), null));
        when(service.getMessage(argThat(this::matchesCaller), eq(messageId))).thenReturn(message);
        when(service.sendMessage(argThat(this::matchesCaller), eq(channelId), eq("Bonjour"), eq("retry-1")))
                .thenReturn(message);
        when(service.updateMessage(argThat(this::matchesCaller), eq(messageId), eq("Bonjour corrigé")))
                .thenReturn(updated);

        contextRunner().run(context -> {
            var mvc = MockMvcBuilders.webAppContextSetup(context)
                    .addFilters(context.getBean("springSecurityFilterChain", Filter.class))
                    .build();

            mvc.perform(get(historyPath).header(HttpHeaders.AUTHORIZATION, "Bearer test-token"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.items[0].id").value(messageId.toString()));
            mvc.perform(get(messagePath).header(HttpHeaders.AUTHORIZATION, "Bearer test-token"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(messageId.toString()));
            mvc.perform(post(historyPath).header(HttpHeaders.AUTHORIZATION, "Bearer test-token")
                            .header("Idempotency-Key", "retry-1").contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"content":"Bonjour"}
                                    """))
                    .andExpect(status().isCreated())
                    .andExpect(header().string(HttpHeaders.LOCATION, messagePath))
                    .andExpect(jsonPath("$.id").value(messageId.toString()));
            mvc.perform(patch(messagePath).header(HttpHeaders.AUTHORIZATION, "Bearer test-token")
                            .contentType(MediaType.APPLICATION_JSON).content("""
                                    {"content":"Bonjour corrigé"}
                                    """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(messageId.toString()))
                    .andExpect(jsonPath("$.content").value("Bonjour corrigé"));
            mvc.perform(delete(messagePath).header(HttpHeaders.AUTHORIZATION, "Bearer test-token"))
                    .andExpect(status().isNoContent());
            verify(service).deleteMessage(argThat(this::matchesCaller), eq(messageId));
        });
    }

    @Test
    void invalidPayloadAndPaginationReturnBadRequest() {
        contextRunner().run(context -> {
            var mvc = MockMvcBuilders.webAppContextSetup(context)
                    .addFilters(context.getBean("springSecurityFilterChain", Filter.class))
                    .build();

            mvc.perform(post(historyPath).header(HttpHeaders.AUTHORIZATION, "Bearer test-token")
                            .contentType(MediaType.APPLICATION_JSON).content("""
                                    {"content":"   "}
                                    """))
                    .andExpect(status().isBadRequest());
            mvc.perform(patch(messagePath).header(HttpHeaders.AUTHORIZATION, "Bearer test-token")
                            .contentType(MediaType.APPLICATION_JSON).content("""
                                    {"content":"   "}
                                    """))
                    .andExpect(status().isBadRequest());
            mvc.perform(get(historyPath).header(HttpHeaders.AUTHORIZATION, "Bearer test-token").param("limit", "101"))
                    .andExpect(status().isBadRequest());
            verifyNoInteractions(service);
        });
    }

    private boolean matchesCaller(Jwt principal) {
        return principal != null && caller.getTokenValue().equals(principal.getTokenValue())
                && caller.getSubject().equals(principal.getSubject());
    }

    private WebApplicationContextRunner contextRunner() {
        return new WebApplicationContextRunner()
                .withUserConfiguration(WebTestConfig.class)
                .withPropertyValues("spring.mvc.problemdetails.enabled=true")
                .withBean(MessageService.class, () -> service)
                .withBean(JwtDecoder.class, () -> token -> {
                    if (!caller.getTokenValue().equals(token)) {
                        throw new BadJwtException("Invalid test token");
                    }
                    return caller;
                });
    }

    @TestConfiguration(proxyBeanMethods = false)
    @EnableAutoConfiguration(exclude = DataSourceAutoConfiguration.class)
    @Import({MessageController.class, SecurityConfig.class})
    static class WebTestConfig {
    }
}
