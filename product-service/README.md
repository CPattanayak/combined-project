# product-service — Products Backend

**Port:** 8082 · **Database:** `productdb` (Postgres, port 5434 on your machine) ·
**Framework:** Spring Boot 3, Java 17

## What this service does

A small, self-contained REST API that owns the "products" table — nothing
else. It has no idea `order-service` or `user-service` even exist.

## The request lifecycle, explained

Every incoming HTTP request passes through these files, in this order:

```
Request arrives
      │
      ▼
SecurityConfig.java   — Is there a valid JWT? Checks its signature against
                         Keycloak's public key. Rejects with 401 if missing/
                         invalid/expired. Also reads the "realm_access.roles"
                         claim out of the token and turns it into Spring
                         Security roles (ROLE_USER, ROLE_ADMIN).
      │  (only if valid)
      ▼
ProductController.java — Routes the URL+method to a Java method
                          (e.g. POST /api/products -> create()).
                          @Valid triggers automatic validation of the
                          request body against ProductRequest.java's rules.
      │
      ▼
ProductService.java    — The actual business logic. Talks to the repository.
      │
      ▼
ProductRepository.java — A Spring Data JPA interface. You don't write SQL —
                          Spring generates it from the interface's method
                          names / from JpaRepository's built-in methods
                          (save, findAll, findById, deleteById).
      │
      ▼
   PostgreSQL "productdb" database, "products" table
```

## File-by-file guide

### `config/SecurityConfig.java`
This is where "trust the JWT" is configured. Key line:
```java
.oauth2ResourceServer(oauth2 -> oauth2.jwt(...))
```
This single line tells Spring Boot: "this app is an OAuth2 Resource Server —
validate every incoming JWT against the issuer configured in
`application.yml` (`issuer-uri: http://localhost:8080/realms/microapp`)."
Spring automatically fetches Keycloak's public signing key and uses it to
verify the token's signature — this is why nobody can forge a fake token.

Also handles **CORS** here — without this, your browser would block
`product-mf` (running on port 3001) from calling this API (running on port
8082), since browsers block cross-origin requests by default unless the
server explicitly allows it.

### `model/Product.java`
The JPA **Entity** — this Java class IS the database table. Each field
becomes a column. `@Id` + `@GeneratedValue` means the database
auto-generates the `id` for you.

### `dto/ProductRequest.java`
A separate class from `Product.java` on purpose — this is the shape of data
we ACCEPT from the outside world for create/update. Notice the validation
annotations: `@NotBlank`, `@Positive`. These are checked automatically
whenever a controller method has `@Valid` on this type — this is the
**server-side validation** that always runs, regardless of what Yup already
checked on the frontend (never trust the client alone).

### `repository/ProductRepository.java`
```java
public interface ProductRepository extends JpaRepository<Product, Long> {
}
```
This is genuinely the whole file. Extending `JpaRepository` gives you
`save()`, `findAll()`, `findById()`, `deleteById()` for free — Spring Data
JPA generates the implementation (and the SQL) automatically.

### `service/ProductService.java`
The layer between "HTTP stuff" (controller) and "database stuff"
(repository). This is where you'd add real business rules if this were a
production app (e.g. "don't allow negative stock").

### `controller/ProductController.java`
```java
@PostMapping
public ResponseEntity<Product> create(@Valid @RequestBody ProductRequest request,
                                       @AuthenticationPrincipal Jwt jwt) {
    String userId = jwt.getSubject();   // <- pulled straight out of the JWT!
    ...
}
```
Notice `@AuthenticationPrincipal Jwt jwt` — Spring Security automatically
hands you the already-verified, decoded token here. `jwt.getSubject()` gets
the unique Keycloak user ID, letting us record *who* created each product
without the frontend ever having to send that explicitly (it can't be
faked, since it comes from the cryptographically verified token, not from
request data the client controls).

## Endpoints

| Method | Path | Auth required? | Purpose |
|---|---|---|---|
| GET | `/api/products/health` | No | Simple "am I alive" check |
| GET | `/api/products` | Yes | List all (List page) |
| GET | `/api/products/{id}` | Yes | One product (Detail page) |
| POST | `/api/products` | Yes | Create (Create page) |
| PUT | `/api/products/{id}` | Yes | Update (Update page) |
| DELETE | `/api/products/{id}` | Yes | Delete |

## Running it standalone

```bash
./mvnw spring-boot:run
```
Requires Postgres running (via `docker compose up -d` in `../docker`) and
Keycloak running (same command) since it validates tokens against it.

You can manually test with `curl` once you have a token:
```bash
curl http://localhost:8082/api/products/health
# -> "product-service is up"  (no auth needed for this one)
```
