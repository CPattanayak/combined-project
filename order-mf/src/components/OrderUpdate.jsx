import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams, useNavigate } from "react-router-dom";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { fetchOrderById, updateOrder, clearSelected } from "../store/orderSlice";

const OrderSchema = Yup.object().shape({
  quantity: Yup.number().typeError("Quantity must be a number").integer().positive().max(1000).required("Quantity is required"),
});

export default function OrderUpdate() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { selected, selectedStatus } = useSelector((s) => s.orders);

  useEffect(() => {
    dispatch(fetchOrderById(id));
    return () => dispatch(clearSelected());
  }, [dispatch, id]);

  const handleSubmit = async (values, { setSubmitting, setStatus }) => {
    const resultAction = await dispatch(updateOrder({ id, quantity: Number(values.quantity) }));
    setSubmitting(false);
    if (updateOrder.fulfilled.match(resultAction)) {
      navigate(`/orders/${id}`);
    } else {
      setStatus({ error: resultAction.payload || "Update failed." });
    }
  };

  if (selectedStatus === "loading" || selectedStatus === "idle" || !selected) return <p>Loading…</p>;

  return (
    <div>
      <h2>Edit Order #{selected.id}</h2>
      <p style={{ color: "#64748b" }}>Product: {selected.productName} (fixed — place a new order to change product)</p>
      <Formik
        enableReinitialize
        initialValues={{ quantity: selected.quantity ?? "" }}
        validationSchema={OrderSchema}
        onSubmit={handleSubmit}
      >
        {({ isSubmitting, status }) => (
          <Form style={formStyle}>
            <div>
              <label htmlFor="quantity">Quantity</label>
              <Field id="quantity" name="quantity" type="number" style={inputStyle} />
              <ErrorMessage name="quantity" component="div" render={renderError} />
            </div>
            <button type="submit" disabled={isSubmitting} style={submitStyle}>
              {isSubmitting ? "Updating…" : "Update Order"}
            </button>
            {status?.error && <p style={{ color: "crimson" }}>{String(status.error)}</p>}
          </Form>
        )}
      </Formik>
    </div>
  );
}

const formStyle = { display: "flex", flexDirection: "column", gap: 14, maxWidth: 420 };
const inputStyle = { width: "100%", padding: "8px 10px", border: "1px solid #cbd5e1", borderRadius: 6, marginTop: 4, boxSizing: "border-box", fontSize: 14 };
const submitStyle = { background: "#2563eb", color: "#fff", border: "none", padding: "10px 18px", borderRadius: 6, cursor: "pointer", fontWeight: 600, width: "fit-content" };
const renderError = (msg) => <div style={{ color: "crimson", fontSize: 12, marginTop: 4 }}>{msg}</div>;
