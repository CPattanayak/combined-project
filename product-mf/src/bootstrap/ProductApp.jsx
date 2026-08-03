import React from "react";
import { useStore } from "react-redux";
import { Routes, Route } from "react-router-dom";
import productReducer from "../store/productSlice";
import ProductList from "../components/ProductList";
import ProductDetail from "../components/ProductDetail";
import ProductCreate from "../components/ProductCreate";
import ProductUpdate from "../components/ProductUpdate";

/**
 * Exposed via Module Federation as "./ProductApp".
 * The shell mounts this at path "/products/*" — everything below is
 * RELATIVE to that (no leading "/products" anywhere in this file).
 *
 * Because the shell's single <BrowserRouter> wraps everything (and
 * react-router-dom is a federation "singleton"), these nested <Routes>
 * behave exactly like a normal nested route tree in a monolith app —
 * useNavigate(), useParams(), relative <Link>s all just work.
 *
 * Routes exposed here:
 *   /products            -> ProductList   (the "list page")
 *   /products/new         -> ProductCreate (the "create page")
 *   /products/:id         -> ProductDetail (the "detail page")
 *   /products/:id/edit    -> ProductUpdate (the "update page")
 */
export default function ProductApp() {
  const store = useStore();
  // Idempotent — safe even if this component remounts when navigating
  // away and back (e.g. Products -> Orders -> Products).
  store.injectReducer("products", productReducer);

  return (
    <Routes>
      <Route index element={<ProductList />} />
      <Route path="new" element={<ProductCreate />} />
      <Route path=":id" element={<ProductDetail />} />
      <Route path=":id/edit" element={<ProductUpdate />} />
    </Routes>
  );
}
