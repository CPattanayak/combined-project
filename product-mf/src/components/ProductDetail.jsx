import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams, useNavigate, Link } from "react-router-dom";
import { fetchProductById, clearSelected } from "../store/productSlice";

/** The "detail page" — GET one product by :id from the URL. */
export default function ProductDetail() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { selected, selectedStatus } = useSelector((s) => s.products);

  useEffect(() => {
    dispatch(fetchProductById(id));
    return () => dispatch(clearSelected());
  }, [dispatch, id]);

  if (selectedStatus === "loading" || selectedStatus === "idle") return <p>Loading…</p>;
  if (selectedStatus === "failed" || !selected) return <p>Product not found.</p>;

  return (
    <div>
      <button onClick={() => navigate("/products")} style={backBtn}>← Back to list</button>
      <h2>{selected.name}</h2>
      <p style={{ color: "#475569" }}>{selected.description || "No description."}</p>
      <p><strong>Price:</strong> ${selected.price?.toFixed(2)}</p>
      <p><strong>Quantity in stock:</strong> {selected.quantity}</p>
      <Link to={`/products/${id}/edit`} style={{ color: "#2563eb", fontWeight: 600 }}>Edit this product →</Link>
    </div>
  );
}

const backBtn = { background: "none", border: "none", color: "#2563eb", cursor: "pointer", padding: 0, marginBottom: 16, fontSize: 14 };
