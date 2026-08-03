package com.app.user.service;

import com.app.user.dto.ProfileRequest;
import com.app.user.model.UserProfile;
import com.app.user.repository.UserProfileRepository;
import org.springframework.stereotype.Service;

@Service
public class UserProfileService {

    private final UserProfileRepository repository;

    public UserProfileService(UserProfileRepository repository) {
        this.repository = repository;
    }

    public UserProfile getOrCreate(String keycloakId, String email) {
        return repository.findByKeycloakId(keycloakId)
                .orElseGet(() -> repository.save(new UserProfile(keycloakId, email, "", "")));
    }

    public UserProfile updateProfile(String keycloakId, String email, ProfileRequest req) {
        UserProfile profile = getOrCreate(keycloakId, email);
        profile.setFullName(req.getFullName());
        profile.setPhone(req.getPhone());
        return repository.save(profile);
    }
}
