package org.cychat.messaging.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import org.cychat.messaging.dto.MessageCreateRequest;
import org.cychat.messaging.dto.MessagePage;
import org.cychat.messaging.dto.MessageResponse;
import org.cychat.messaging.dto.MessageUpdateRequest;
import org.cychat.messaging.service.MessageService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class MessageController {

    private final ObjectProvider<MessageService> messageService;

    //Constructeur
    public MessageController(ObjectProvider<MessageService> messageService) {
        this.messageService = messageService;
    }

    //Get | Récupération des messages d'un channel
    @GetMapping(
        value = "/channels/{channelId}/messages",
        produces = MediaType.APPLICATION_JSON_VALUE         //application/json
    )
    public MessagePage listMessages(
            @AuthenticationPrincipal Jwt caller,                                //jeteon firebase envoyé dans Authorization
            @PathVariable UUID channelId,                                       
            @RequestParam(required = false) String before,                      //pointeur de pagination
            @RequestParam(defaultValue = "50") @Min(1) @Max(100) int limit      //limit de messages
    ) {
        return requireService().listMessages(caller, channelId, before, limit);
    }

    @GetMapping(value = "/messages/{messageId}", produces = MediaType.APPLICATION_JSON_VALUE)
    public MessageResponse getMessage(@AuthenticationPrincipal Jwt caller, @PathVariable UUID messageId) {
        return requireService().getMessage(caller, messageId);
    }

    //Post | Création d'un message dans un channel
    @PostMapping(
            value = "/channels/{channelId}/messages",
            consumes = MediaType.APPLICATION_JSON_VALUE,    //application/json
            produces = MediaType.APPLICATION_JSON_VALUE     //application/json
    )
    public ResponseEntity<MessageResponse> sendMessage(
            @AuthenticationPrincipal Jwt caller,
            @PathVariable UUID channelId,
            @RequestHeader(name = "Idempotency-Key", required = false) @Size(max = 64) String idempotencyKey,//
            @Valid @RequestBody MessageCreateRequest request //Corps Json 
    ) {
        MessageResponse message = requireService().sendMessage(caller, channelId, request.content(), idempotencyKey);
        URI location = URI.create("/api/v1/messages/" + message.id());
        return ResponseEntity.created(location).body(message);
    }

    @PatchMapping(
            value = "/messages/{messageId}",
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    public MessageResponse updateMessage(
            @AuthenticationPrincipal Jwt caller,
            @PathVariable UUID messageId,
            @Valid @RequestBody MessageUpdateRequest request
    ) {
        return requireService().updateMessage(caller, messageId, request.content());
    }

    //Delete | Suppression d'un message
    @DeleteMapping("/messages/{messageId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMessage(
        @AuthenticationPrincipal Jwt caller,
        @PathVariable UUID messageId
    ) {
        requireService().deleteMessage(caller, messageId);
    }

    //Service de gestion des messages
    private MessageService requireService() {
        MessageService service = messageService.getIfAvailable();
        if (service == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Messaging service is unavailable");
        }
        return service;
    }
}
