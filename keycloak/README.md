# keycloak/ — The Pre-Made Login Configuration

This folder has one file: `realm-export.json`. It's automatically loaded
when the Keycloak container starts (see `../docker/docker-compose.yml`), so
you never have to manually configure anything through Keycloak's admin
screens to get this project running.

## What is a "realm"?

In Keycloak, a **realm** is an isolated space containing its own users,
roles, and login clients — like a separate tenant. This project's realm is
called `microapp`. A single Keycloak server could host many unrelated
realms for many unrelated applications, each fully separate from the others.

## What's inside `realm-export.json`, explained

```json
{
  "realm": "microapp",
  "enabled": true,
```
Creates the realm and turns it on immediately.

```json
  "clients": [
    {
      "clientId": "microapp-frontend",
      "publicClient": true,
      "redirectUris": ["http://localhost:3000/*"],
      "webOrigins": ["http://localhost:3000"],
```
A **client** in Keycloak terms means "an application allowed to use this
realm for login." `microapp-frontend` is the ID our `shell-app` uses when
it initializes `keycloak-js` (see `shell-app/src/auth/keycloak.js`).

- `publicClient: true` means this is a browser-based app that can't safely
  hold a secret password of its own (unlike a backend service) — this is
  the standard, correct setting for a Single Page Application using the
  PKCE login flow (which `shell-app` uses: `pkceMethod: "S256"`).
- `redirectUris`/`webOrigins` restrict WHERE Keycloak is allowed to send
  people back to after login, and which origins can make requests — a
  security measure preventing a malicious site from misusing this login setup.

```json
  "roles": {
    "realm": [
      { "name": "USER" },
      { "name": "ADMIN" }
    ]
  },
```
Defines two roles that can be assigned to users. The frontend checks these
(`roles.includes("ADMIN")` in `ProductList.jsx`) to decide whether to show
admin-only UI like the Delete button. The backend also reads these same
roles out of the JWT (`SecurityConfig.java`'s `extractAuthorities` method)
to enforce permissions server-side too.

```json
  "users": [
    {
      "username": "testuser",
      "credentials": [{ "type": "password", "value": "password123", ... }],
      "realmRoles": ["USER"]
    },
    {
      "username": "admin",
      "credentials": [{ "type": "password", "value": "admin123", ... }],
      "realmRoles": ["USER", "ADMIN"]
    }
  ]
}
```
Two ready-to-use test accounts, so you can log in and try the app
immediately without registering. `testuser` demonstrates the "normal user"
experience (no Delete button); `admin` demonstrates the "elevated
permissions" experience.

## How this connects to the rest of the project

```
realm-export.json defines...          ...which gets used by...
─────────────────────────────         ──────────────────────────
realm: "microapp"               →     shell-app/src/auth/keycloak.js
                                        (realm: "microapp")

clientId: "microapp-frontend"   →     shell-app/src/auth/keycloak.js
                                        (clientId: "microapp-frontend")

roles: USER, ADMIN               →     product-mf's ProductList.jsx
                                        (roles.includes("ADMIN"))
                                        AND every backend SecurityConfig.java
                                        (ROLE_USER, ROLE_ADMIN authorities)

users: testuser, admin           →     what you actually type into the
                                        Keycloak login screen
```

## Adding more test users or changing settings

Easiest path: log into the Keycloak Admin Console (see `../docker/README.md`
for how) and use the UI — changes there persist in the `keycloak-db`
container's volume even after restarts (as long as you don't run
`docker compose down -v`, which wipes volumes).

To make your changes part of this repo permanently (so a fresh
`docker compose up -d` includes them), you'd export the realm again from
the Admin Console (Realm Settings → Action → Partial Export) and replace
this `realm-export.json` file.
