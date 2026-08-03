import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { placeOrder } from "../store/orderSlice";

const OrderSchema = Yup.object().shape({
  productId: Yup.number().typeError("Product ID must be a number").integer().positive().required("Product ID is required"),
  quantity: Yup.number().typeError("Quantity must be a number").integer().positive().max(1000, "Max 1000 per order").required("Quantity is required"),
});

export default function OrderCreate() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const error = useSelector((s) => s.orders.error);

  const handleSubmit = async (values, { setSubmitting, setStatus }) => {
    const resultAction = await dispatch(placeOrder({
      productId: Number(values.productId),
      quantity: Number(values.quantity),
    }));
    setSubmitting(false);
    if (placeOrder.fulfilled.match(resultAction)) {
      navigate(`/orders/${resultAction.payload.id}`);
    } else {
      setStatus({ error: resultAction.payload || "Order failed." });
    }
  };

  return (
    <div>
      <h2>Place Order</h2>
      <Formik initialValues={{ productId: "", quantity: "" }} validationSchema={OrderSchema} onSubmit={handleSubmit}>
        {({ isSubmitting, status }) => (
          <Form style={formStyle}>
            <div>
              <label htmlFor="productId">Product ID</label>
              <Field id="productId" name="productId" type="number" style={inputStyle} />
              <ErrorMessage name="productId" component="div" render={renderError} />
            </div>
            <div>
              <label htmlFor="quantity">Quantity</label>
              <Field id="quantity" name="quantity" type="number" style={inputStyle} />
              <ErrorMessage name="quantity" component="div" render={renderError} />
            </div>
            <button type="submit" disabled={isSubmitting} style={submitStyle}>
              {isSubmitting ? "Placing…" : "Place Order"}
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
