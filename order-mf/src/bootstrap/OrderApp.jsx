import React from "react";
import { useStore } from "react-redux";
import { Routes, Route } from "react-router-dom";
import orderReducer from "../store/orderSlice";
import OrderList from "../components/OrderList";
import OrderDetail from "../components/OrderDetail";
import OrderCreate from "../components/OrderCreate";
import OrderUpdate from "../components/OrderUpdate";

/**
 * Exposed via Module Federation as "./OrderApp", mounted by the shell at "/orders/*".
 *   /orders            -> OrderList
 *   /orders/new         -> OrderCreate
 *   /orders/:id         -> OrderDetail
 *   /orders/:id/edit    -> OrderUpdate
 */
export default function OrderApp() {
  const store = useStore();
  store.injectReducer("orders", orderReducer);

  return (
    <Routes>
      <Route index element={<OrderList />} />
      <Route path="new" element={<OrderCreate />} />
      <Route path=":id" element={<OrderDetail />} />
      <Route path=":id/edit" element={<OrderUpdate />} />
    </Routes>
  );
}
