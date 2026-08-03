import { createSlice } from "@reduxjs/toolkit";

/** Only used when running order-mf standalone (outside the shell). */
const devAuthSlice = createSlice({
  name: "auth",
  initialState: { token: "dev-fake-token-for-standalone-testing-only", roles: ["ADMIN"] },
  reducers: {},
});

export default devAuthSlice.reducer;
