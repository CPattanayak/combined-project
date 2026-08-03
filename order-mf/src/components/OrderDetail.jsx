import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams, useNavigate, Link } from "react-router-dom";
import { fetchOrderById, clearSelected } from "../store/orderSlice";

export default function OrderDetail() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { selected, selectedStatus } = useSelector((s) => s.orders);

  useEffect(() => {
    dispatch(fetchOrderById(id));
    return () => dispatch(clearSelected());
  }, [dispatch, id]);

  if (selectedStatus === "loading" || selectedStatus === "idle") return <p>Loading…</p>;
  if (selectedStatus === "failed" || !selected) return <p>Order not found.</p>;

  return (
    <div>
      <button onClick={() => navigate("/orders")} style={backBtn}>← Back to list</button>
      <h2>Order #{selected.id}</h2>
      <p><strong>Product:</strong> {selected.productName}</p>
      <p><strong>Quantity:</strong> {selected.quantity}</p>
      <p><strong>Total:</strong> ${selected.totalPrice?.toFixed(2)}</p>
      <p><strong>Status:</strong> {selected.status}</p>
      <Link to={`/orders/${id}/edit`} style={{ color: "#2563eb", fontWeight: 600 }}>Edit this order →</Link>
    </div>
  );
}

const backBtn = { background: "none", border: "none", color: "#2563eb", cursor: "pointer", padding: 0, marginBottom: 16, fontSize: 14 };
