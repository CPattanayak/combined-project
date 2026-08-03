import Keycloak from "keycloak-js";

/**
 * Single Keycloak instance owned by the shell (host).
 * Remotes never talk to Keycloak directly — they receive the
 * access token via Redux state, injected by the shell.
 */
const keycloak = new Keycloak({
  url: "http://localhost:8080",
  realm: "microapp",
  clientId: "microapp-frontend",
});

export default keycloak;
