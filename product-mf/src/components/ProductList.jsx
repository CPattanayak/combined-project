import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { fetchProducts, deleteProduct } from "../store/productSlice";

/** The "list page" — GET all products, links out to Detail/Edit, admin-only Delete. */
export default function ProductList() {
  const dispatch = useDispatch();
  const { items, status, error } = useSelector((state) => state.products);
  const { roles } = useSelector((state) => state.auth || { roles: [] });
  const isAdmin = roles?.includes("ADMIN");

  useEffect(() => {
    dispatch(fetchProducts());
  }, [dispatch]);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2>Products</h2>
        <Link to="new" style={btnStyle}>+ New Product</Link>
      </div>

      {status === "loading" && <p>Loading products…</p>}
      {status === "failed" && <p style={{ color: "crimson" }}>Error: {String(error)}</p>}
      {status === "succeeded" && items.length === 0 && <p>No products yet — add one above.</p>}

      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 20 }}>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "2px solid #e2e8f0" }}>
            <th style={{ padding: 8 }}>Name</th>
            <th style={{ padding: 8 }}>Price</th>
            <th style={{ padding: 8 }}>Qty</th>
            <th style={{ padding: 8 }}></th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
              <td style={{ padding: 8 }}>
                <Link to={`${p.id}`}>{p.name}</Link>
              </td>
              <td style={{ padding: 8 }}>${p.price?.toFixed(2)}</td>
              <td style={{ padding: 8 }}>{p.quantity}</td>
              <td style={{ padding: 8, display: "flex", gap: 12 }}>
                <Link to={`${p.id}/edit`}>Edit</Link>
                {isAdmin && (
                  <button
                    onClick={() => dispatch(deleteProduct(p.id))}
                    style={{ color: "crimson", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                  >
                    Delete
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const btnStyle = {
  background: "#2563eb", color: "#fff", padding: "8px 14px",
  borderRadius: 6, textDecoration: "none", fontWeight: 600, fontSize: 14,
};
