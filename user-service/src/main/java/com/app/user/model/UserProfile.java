package com.app.user.model;

import jakarta.persistence.*;

@Entity
@Table(name = "user_profiles")
public class UserProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Keycloak's `sub` claim — unique per Keycloak user, links profile to identity. */
    @Column(nullable = false, unique = true)
    private String keycloakId;

    @Column(nullable = false)
    private String email;

    private String fullName;
    private String phone;

    public UserProfile() {}

    public UserProfile(String keycloakId, String email, String fullName, String phone) {
        this.keycloakId = keycloakId;
        this.email = email;
        this.fullName = fullName;
        this.phone = phone;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getKeycloakId() { return keycloakId; }
    public void setKeycloakId(String keycloakId) { this.keycloakId = keycloakId; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
}
