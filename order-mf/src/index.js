import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { configureStore } from "@reduxjs/toolkit";
import orderReducer from "./store/orderSlice";
import authReducer from "./store/devAuthSlice";
import OrderApp from "./bootstrap/OrderApp";

// Standalone dev entry — see product-mf/src/index.js for the full explanation.
const devStore = configureStore({ reducer: { orders: orderReducer, auth: authReducer } });
devStore.injectReducer = (key) => key;

createRoot(document.getElementById("root")).render(
  <Provider store={devStore}>
    <BrowserRouter>
      <OrderApp />
    </BrowserRouter>
  </Provider>
);
