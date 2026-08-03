package com.app.user.controller;

import com.app.user.dto.ProfileRequest;
import com.app.user.model.UserProfile;
import com.app.user.service.UserProfileService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users")
public class UserProfileController {

    private final UserProfileService service;

    public UserProfileController(UserProfileService service) {
        this.service = service;
    }

    @GetMapping("/health")
    public ResponseEntity<String> health() {
        return ResponseEntity.ok("user-service is up");
    }

    @GetMapping("/me")
    public ResponseEntity<UserProfile> me(@AuthenticationPrincipal Jwt jwt) {
        String keycloakId = jwt.getSubject();
        String email = jwt.getClaimAsString("email");
        return ResponseEntity.ok(service.getOrCreate(keycloakId, email));
    }

    @PutMapping("/me")
    public ResponseEntity<UserProfile> updateMe(@Valid @RequestBody ProfileRequest request,
                                                 @AuthenticationPrincipal Jwt jwt) {
        String keycloakId = jwt.getSubject();
        String email = jwt.getClaimAsString("email");
        return ResponseEntity.ok(service.updateProfile(keycloakId, email, request));
    }
}
