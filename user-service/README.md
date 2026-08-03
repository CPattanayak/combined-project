# user-service — User Profile Backend

**Port:** 8081 · **Database:** `userdb` (Postgres, port 5433 on your machine) ·
**Framework:** Spring Boot 3, Java 17

## What this service does

This service is intentionally the **simplest** of the three — it's a good
place to start reading the backend code if `product-service` and
`order-service` feel like a lot at once.

Its job: store extra profile information (full name, phone number) *about*
each Keycloak user — things Keycloak itself doesn't store, but your
application needs.

## The key idea: linking a database row to a Keycloak identity

Keycloak knows your username, email, and password. It does NOT know your
phone number or any other business-specific profile data. So this service
keeps its own `user_profiles` table, and links each row to a person using
their **Keycloak `sub` claim** — a unique ID string inside every JWT that
never changes for a given user, even if they change their email or username
later.

```java
@GetMapping("/me")
public ResponseEntity<UserProfile> me(@AuthenticationPrincipal Jwt jwt) {
    String keycloakId = jwt.getSubject();      // the unique, stable ID
    String email = jwt.getClaimAsString("email");
    return ResponseEntity.ok(service.getOrCreate(keycloakId, email));
}
```

Notice there's no `userId` in the URL — it's always **"me"**, the currently
logged-in person, determined entirely from their JWT. This is a common and
safer pattern than `/users/{id}`, since it makes it structurally impossible
to accidentally view or edit someone else's profile.

## File-by-file guide

- `model/UserProfile.java` — the Entity. `keycloakId` has `unique = true` —
  the database itself enforces that each Keycloak user has at most one profile row.
- `repository/UserProfileRepository.java` — adds one custom method,
  `findByKeycloakId(...)`, on top of the standard JpaRepository methods.
  Spring Data JPA automatically writes the SQL for this just from the method name.
- `service/UserProfileService.java` — `getOrCreate()` is the interesting
  method: if this is someone's very first time hitting `/me` and no profile
  row exists yet, it creates one automatically rather than returning a 404.
  This is a common and friendly pattern for profile data.
- `controller/UserProfileController.java` — `GET /me` and `PUT /me`.

## Endpoints

| Method | Path | Auth required? | Purpose |
|---|---|---|---|
| GET | `/api/users/health` | No | Health check |
| GET | `/api/users/me` | Yes | Get (or auto-create) my profile |
| PUT | `/api/users/me` | Yes | Update my profile |

## Note

This project's frontend doesn't currently have a dedicated Profile
micro-frontend wired up (the focus is on the Products/Orders CRUD example),
but this backend is fully functional and ready — you could build a
`profile-mf` following the exact same pattern as `product-mf` (a List-less,
Detail/Update-only micro-frontend) and it would work against this service
with zero backend changes.
