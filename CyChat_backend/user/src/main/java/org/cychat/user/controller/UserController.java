package org.cychat.user.controller;

import jakarta.validation.Valid;
import org.cychat.user.dto.UserResponse;
import org.cychat.user.dto.UserUpdateRequest;
import org.cychat.user.service.UserService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/me")
    public UserResponse getMe(@AuthenticationPrincipal Jwt jwt) {
        return UserResponse.from(userService.getOrCreateUser(jwt));
    }

    @PatchMapping("/me")
    public UserResponse updateMe(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UserUpdateRequest request
    ) {
        return UserResponse.from(userService.updateProfile(jwt, request));
    }

    @GetMapping
    public List<UserResponse> getUsersByIds(@RequestParam List<UUID> ids) {
        return userService.findByIds(ids).stream()
                .map(UserResponse::from)
                .toList();
    }
}
