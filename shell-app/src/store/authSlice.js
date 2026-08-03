import { createSlice } from "@reduxjs/toolkit";

/**
 * The ONE place the JWT lives. Every micro-frontend reads from here
 * via useSelector((state) => state.auth) — nobody talks to Keycloak
 * directly except the shell (see src/App.jsx and src/auth/keycloak.js).
 */
const authSlice = createSlice({
  name: "auth",
  initialState: {
    isAuthenticated: false,
    token: null,          // the access token (JWT) sent as "Authorization: Bearer <token>"
    refreshToken: null,   // used internally by keycloak-js to silently get a new token
    username: null,
    roles: [],
    tokenExpiresAt: null, // epoch milliseconds — any component can check "is my token stale?"
  },
  reducers: {
    setCredentials: (state, action) => {
      const { token, refreshToken, username, roles, expiresIn } = action.payload;
      state.isAuthenticated = true;
      state.token = token;
      state.refreshToken = refreshToken;
      state.username = username;
      state.roles = roles;
      state.tokenExpiresAt = Date.now() + expiresIn * 1000;
    },
    clearCredentials: (state) => {
      state.isAuthenticated = false;
      state.token = null;
      state.refreshToken = null;
      state.username = null;
      state.roles = [];
      state.tokenExpiresAt = null;
    },
  },
});

export const { setCredentials, clearCredentials } = authSlice.actions;
export default authSlice.reducer;
