import { createSlice } from "@reduxjs/toolkit";

/**
 * ONLY used when running product-mf standalone (outside the shell), so
 * the component tree doesn't crash reading `state.auth.token`. Real auth
 * always comes from shell-app/src/store/authSlice.js in the federated app.
 */
const devAuthSlice = createSlice({
  name: "auth",
  initialState: {
    token: "dev-fake-token-for-standalone-testing-only",
    roles: ["ADMIN"],
  },
  reducers: {},
});

export default devAuthSlice.reducer;
