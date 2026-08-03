import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { configureStore } from "@reduxjs/toolkit";
import productReducer from "./store/productSlice";
import authReducer from "./store/devAuthSlice";
import ProductApp from "./bootstrap/ProductApp";

// Standalone dev store — ONLY used when running product-mf by itself
// (npm start on :3001 directly, no shell). Includes a fake "auth" slice
// with a dummy token so API calls don't crash while testing this
// micro-frontend in total isolation. When federated into the shell,
// this file is never loaded — ProductApp.jsx injects into the shell's
// REAL store instead, which has the REAL Keycloak token.
const devStore = configureStore({
  reducer: { products: productReducer, auth: authReducer },
});
devStore.injectReducer = (key) => key; // no-op stub so ProductApp's call doesn't throw standalone

createRoot(document.getElementById("root")).render(
  <Provider store={devStore}>
    <BrowserRouter>
      <ProductApp />
    </BrowserRouter>
  </Provider>
);
