import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { createProduct } from "../store/productSlice";

// Yup = the RULES for what counts as valid input. Formik uses this schema
// to show inline errors AS the user types/blurs, before anything is sent
// to the backend (the backend ALSO validates — see ProductRequest.java —
// this is "defense in depth": friendly client-side + authoritative server-side).
const ProductSchema = Yup.object().shape({
  name: Yup.string().trim().min(2, "Name must be at least 2 characters").max(80).required("Name is required"),
  description: Yup.string().max(500, "Keep it under 500 characters"),
  price: Yup.number().typeError("Price must be a number").positive("Price must be greater than 0").required("Price is required"),
  quantity: Yup.number().typeError("Quantity must be a whole number").integer().positive("Quantity must be greater than 0").required("Quantity is required"),
});

/** The "create page" — Formik form, dispatches createProduct(), then navigates to the new Detail page. */
export default function ProductCreate() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const error = useSelector((s) => s.products.error);

  const handleSubmit = async (values, { setSubmitting, setStatus }) => {
    // dispatch() with a createAsyncThunk RETURNS A PROMISE. Awaiting it lets
    // us know definitively whether the API call succeeded or failed, right
    // here inside the form's own submit handler — this is the core
    // useDispatch <-> Redux Toolkit thunk <-> Formik pattern.
    const resultAction = await dispatch(createProduct({
      name: values.name.trim(),
      description: values.description.trim(),
      price: Number(values.price),
      quantity: Number(values.quantity),
    }));

    setSubmitting(false);

    if (createProduct.fulfilled.match(resultAction)) {
      // Success -> go look at the thing we just created.
      navigate(`/products/${resultAction.payload.id}`);
    } else {
      setStatus({ error: resultAction.payload || "Something went wrong." });
    }
  };

  return (
    <div>
      <h2>New Product</h2>
      <Formik
        initialValues={{ name: "", description: "", price: "", quantity: "" }}
        validationSchema={ProductSchema}
        onSubmit={handleSubmit}
      >
        {({ isSubmitting, status }) => (
          <Form style={formStyle}>
            <div>
              <label htmlFor="name">Name</label>
              <Field id="name" name="name" style={inputStyle} />
              <ErrorMessage name="name" component="div" render={renderError} />
            </div>
            <div>
              <label htmlFor="description">Description</label>
              <Field id="description" name="description" as="textarea" rows={3} style={inputStyle} />
              <ErrorMessage name="description" component="div" render={renderError} />
            </div>
            <div style={{ display: "flex", gap: 16 }}>
              <div style={{ flex: 1 }}>
                <label htmlFor="price">Price</label>
                <Field id="price" name="price" type="number" step="0.01" style={inputStyle} />
                <ErrorMessage name="price" component="div" render={renderError} />
              </div>
              <div style={{ flex: 1 }}>
                <label htmlFor="quantity">Quantity</label>
                <Field id="quantity" name="quantity" type="number" style={inputStyle} />
                <ErrorMessage name="quantity" component="div" render={renderError} />
              </div>
            </div>
            <button type="submit" disabled={isSubmitting} style={submitStyle}>
              {isSubmitting ? "Saving…" : "Create Product"}
            </button>
            {status?.error && <p style={{ color: "crimson" }}>{String(status.error)}</p>}
          </Form>
        )}
      </Formik>
    </div>
  );
}

const formStyle = { display: "flex", flexDirection: "column", gap: 14, maxWidth: 480 };
const inputStyle = { width: "100%", padding: "8px 10px", border: "1px solid #cbd5e1", borderRadius: 6, marginTop: 4, boxSizing: "border-box", fontSize: 14 };
const submitStyle = { background: "#2563eb", color: "#fff", border: "none", padding: "10px 18px", borderRadius: 6, cursor: "pointer", fontWeight: 600, width: "fit-content" };
const renderError = (msg) => <div style={{ color: "crimson", fontSize: 12, marginTop: 4 }}>{msg}</div>;
