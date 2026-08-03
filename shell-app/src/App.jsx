import React, { useEffect, useState, Suspense, lazy } from "react";
import { Provider, useDispatch, useSelector } from "react-redux";
import { BrowserRouter, Routes, Route, Link, Navigate, useLocation } from "react-router-dom";
import store from "./store/store";
import keycloak from "./auth/keycloak";
import { setCredentials, clearCredentials } from "./store/authSlice";

// Remotes are lazy-loaded so the shell doesn't pay their bundle cost until routed to.
const ProductApp = lazy(() => import("productMf/ProductApp"));
const OrderApp = lazy(() => import("orderMf/OrderApp"));

/**
 * Captured ONCE here, at module load — i.e. from the actual URL the
 * browser used to fetch this page (e.g.
 * http://localhost:9000/frontend-cdn/shell-app/local/index.html, or just
 * http://localhost:3000/ in plain dev mode). This is DELIBERATELY not
 * read again later at logout/login time, because React Router's
 * client-side routing changes window.location.pathname as the user
 * navigates (e.g. to /products, /orders/5, etc.) WITHOUT a real page
 * reload — window.location at that point reflects the current ROUTE, not
 * the real served-from path. Using it directly for a Keycloak redirect
 * would send the browser to a URL like http://localhost:9000/products,
 * which MinIO/S3 misinterprets as a request for a bucket named
 * "products" (hence an AccessDenied/BucketName error) rather than
 * reloading the actual app.
 */
const APP_BASE_URL = window.location.origin + window.location.pathname;

/** Reads the token's remaining lifetime from Redux and refreshes it via Keycloak
 *  BEFORE it expires. Runs once at shell level — every remote benefits, since
 *  they all read the same auth slice. */
function syncTokenToStore() {
  store.dispatch(
    setCredentials({
      token: keycloak.token,
      refreshToken: keycloak.refreshToken,
      username: keycloak.tokenParsed?.preferred_username,
      roles: keycloak.tokenParsed?.realm_access?.roles || [],
      expiresIn: keycloak.tokenParsed?.exp - keycloak.tokenParsed?.iat,
    })
  );
}

function Nav() {
  const location = useLocation();
  const dispatch = useDispatch();
  const { username } = useSelector((s) => s.auth);

  const logout = () => {
    dispatch(clearCredentials());
    // Uses the STABLE APP_BASE_URL captured at module load (see top of
    // this file) — NOT window.location read here, which would reflect
    // whatever /products or /orders/5 route the user is currently on
    // client-side, not the real page path. Remember to add every origin
    // this app can be served from (dev server, MinIO, CloudFront, etc.)
    // to keycloak/realm-export.json's redirectUris/webOrigins — Keycloak
    // refuses redirects to origins it wasn't told about, regardless of
    // what this code passes.
    keycloak.logout({ redirectUri: APP_BASE_URL });
  };

  const changePassword = () => {
    // Sends the user to Keycloak's own hosted "update password" page,
    // and explicitly tells it where to send the browser back to
    // afterward — same APP_BASE_URL reasoning as logout() above. Without
    // this explicit redirectUri, keycloak-js falls back to whatever
    // window.location.href currently is, which has the exact same
    // "current client-side route, not the real page" bug that logout had.
    keycloak.login({ action: "UPDATE_PASSWORD", redirectUri: APP_BASE_URL });
  };

  return (
    <nav>
      <Link to="/products" className={location.pathname.startsWith("/products") ? "active" : ""}>Products</Link>
      <Link to="/orders" className={location.pathname.startsWith("/orders") ? "active" : ""}>Orders</Link>
      <div className="spacer" />
      <span style={{ color: "#94a3b8", marginRight: 12 }}>{username}</span>
      <button onClick={changePassword} style={{ marginRight: 8, background: "#475569", color: "#fff", border: "none", padding: "8px 14px", borderRadius: 6, cursor: "pointer" }}>
        Change Password
      </button>
      <button onClick={logout}>Logout</button>
    </nav>
  );
}

function Shell() {
  return (
    <BrowserRouter>
      <Nav />
      <main>
        <Suspense fallback={<p>Loading module…</p>}>
          <Routes>
            {/* Each remote owns everything under its own path prefix ("/products/*").
                The remote's OWN internal <Routes> (List/Detail/Create/Update) takes
                over from here — see product-mf/src/bootstrap/ProductApp.jsx */}
            <Route path="/products/*" element={<ProductApp />} />
            <Route path="/orders/*" element={<OrderApp />} />
            <Route path="*" element={<Navigate to="/products" replace />} />
          </Routes>
        </Suspense>
      </main>
    </BrowserRouter>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let refreshInterval;

    keycloak
      .init({ onLoad: "login-required", pkceMethod: "S256", checkLoginIframe: false })
      .then((success) => {
        setAuthed(success);
        if (!success) return;

        syncTokenToStore();

        // --- PROACTIVE REFRESH ------------------------------------------
        // Every 20 seconds, ask Keycloak: "does the token expire within
        // the next 60 seconds?" If yes, it silently fetches a new one
        // using the refresh token, and we re-sync Redux so every
        // micro-frontend automatically starts using the new token on
        // its NEXT api call — no manual coordination needed.
        refreshInterval = setInterval(() => {
          keycloak
            .updateToken(60)
            .then((refreshed) => {
              if (refreshed) syncTokenToStore();
            })
            .catch(() => {
              // Refresh token itself is expired or invalid (e.g. user was
              // idle for hours) -> there's no way to silently recover.
              // Force a clean re-login.
              store.dispatch(clearCredentials());
              keycloak.login();
            });
        }, 20000);

        // --- REACTIVE SAFETY NET -----------------------------------------
        // keycloak-js also fires this event on its own if it detects
        // expiry between our 20s polls. Belt-and-braces.
        keycloak.onTokenExpired = () => {
          keycloak.updateToken(60).catch(() => {
            store.dispatch(clearCredentials());
            keycloak.login();
          });
        };
      })
      .catch(() => setAuthed(false))
      .finally(() => setChecking(false));

    return () => {
      if (refreshInterval) clearInterval(refreshInterval);
    };
  }, []);

  if (checking) return <p style={{ padding: 40 }}>Checking authentication…</p>;
  if (!authed) return <p style={{ padding: 40 }}>Redirecting to Keycloak login…</p>;

  return (
    <Provider store={store}>
      <Shell />
    </Provider>
  );
}
