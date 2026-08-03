import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { fetchOrders } from "../store/orderSlice";

export default function OrderList() {
  const dispatch = useDispatch();
  const { items, status, error } = useSelector((state) => state.orders);

  useEffect(() => {
    dispatch(fetchOrders());
  }, [dispatch]);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2>Orders</h2>
        <Link to="new" style={btnStyle}>+ Place Order</Link>
      </div>

      {status === "loading" && <p>Loading orders…</p>}
      {status === "failed" && <p style={{ color: "crimson" }}>Error: {String(error)}</p>}
      {status === "succeeded" && items.length === 0 && <p>No orders yet.</p>}

      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 20 }}>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "2px solid #e2e8f0" }}>
            <th style={{ padding: 8 }}>Order #</th>
            <th style={{ padding: 8 }}>Product</th>
            <th style={{ padding: 8 }}>Qty</th>
            <th style={{ padding: 8 }}>Total</th>
            <th style={{ padding: 8 }}>Status</th>
            <th style={{ padding: 8 }}></th>
          </tr>
        </thead>
        <tbody>
          {items.map((o) => (
            <tr key={o.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
              <td style={{ padding: 8 }}><Link to={`${o.id}`}>#{o.id}</Link></td>
              <td style={{ padding: 8 }}>{o.productName}</td>
              <td style={{ padding: 8 }}>{o.quantity}</td>
              <td style={{ padding: 8 }}>${o.totalPrice?.toFixed(2)}</td>
              <td style={{ padding: 8 }}>{o.status}</td>
              <td style={{ padding: 8 }}><Link to={`${o.id}/edit`}>Edit</Link></td>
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
