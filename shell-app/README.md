# shell-app — The Portal

**Port:** 3000 · **What it is:** the ONE app you actually open in your browser.

## What this app's job is

Think of `shell-app` as the **lobby of a building**. It doesn't do any of the
"real work" itself (it knows nothing about products or orders) — its job is:

1. Show the login screen (by redirecting to Keycloak)
2. Once logged in, hold onto the login badge (JWT) in one shared place
3. Show a navigation bar
4. Based on which nav link you click, **load the right micro-frontend**
   (`product-mf` or `order-mf`) into the middle of the page
5. Keep that login badge fresh automatically, and provide Logout / Change
   Password buttons

## File-by-file guide

### `src/auth/keycloak.js`
Creates ONE JavaScript object representing "our connection to the Keycloak
login server". Every other file that needs to check login status, refresh
the token, or log out imports this same object — so there's exactly one
source of truth for "am I logged in and with what token."

### `src/store/authSlice.js`
A Redux "slice" — a small, self-contained chunk of the global store. This one
holds: `token` (the JWT itself), `username`, `roles` (like `["USER"]` or
`["USER","ADMIN"]`), and `tokenExpiresAt` (so any component can check freshness).

### `src/store/store.js`
The actual Redux store — the single shared "notebook" for the whole
application. The important part is `store.injectReducer(key, reducer)`:
this is the function `product-mf` and `order-mf` call to add their own slice
(`products`, `orders`) into this SAME notebook at runtime, even though they're
built as completely separate applications. Read the comments in this file —
they explain the mechanism in detail.

### `src/App.jsx`
The heart of the shell. Three jobs happen here:

1. **Login gate** — on first load, calls `keycloak.init({ onLoad: "login-required" })`.
   If you're not logged in, Keycloak redirects your browser to its own login
   page. Nothing else in the app renders until this resolves.

2. **Token refresh loop** — every 20 seconds, asks "will my token expire in
   the next 60 seconds?" If yes, silently fetches a new one and updates
   Redux. This is why you're never randomly logged out mid-session.

3. **Routing** — `<Route path="/products/*" element={<ProductApp />} />` —
   note the `/*`. This means "hand over control of everything under
   `/products` to the ProductApp component," which is actually loaded live
   from `product-mf` on port 3001 via Module Federation
   (`const ProductApp = lazy(() => import("productMf/ProductApp"));`).

Also in this file: the **Nav** component, with the Logout button
(`keycloak.logout()` — ends your session on the Keycloak server, not just
locally) and the Change Password button (`keycloak.login({ action:
"UPDATE_PASSWORD" })` — sends you to Keycloak's own secure page; this app
never sees your password).

### `webpack.config.js`
The Module Federation configuration. Two important parts:

- `remotes: { productMf: "...", orderMf: "..." }` — tells webpack where to
  find the other two apps at runtime.
- `exposes: { "./keycloak": "./src/auth/keycloak" }` — the shell ALSO shares
  its `keycloak` instance outward, so `product-mf` and `order-mf` can trigger
  a fresh login if a backend ever rejects their token with a 401 (see the
  `authClient` function in each remote's Redux slice).
- `shared: { react: {...}, "react-redux": {...}, "react-router-dom": {...} }`
  — this is critical. It tells webpack "all three apps must use the exact
  SAME copy of React/Redux/Router" — otherwise you'd get bizarre bugs from
  having two different React instances trying to manage the same page.

## Why this app is dumb on purpose

Notice `shell-app` has zero knowledge of "products" or "orders" as concepts.
It doesn't import any product or order components directly, doesn't know
their internal routes, doesn't know their data shapes. That's the whole
point of a shell: a team could add a THIRD micro-frontend (say, `cart-mf`)
by only adding one `remotes` entry and one `<Route>` line here — the shell
never needs to understand what's inside `cart-mf`.
