import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams, useNavigate } from "react-router-dom";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { fetchProductById, updateProduct, clearSelected } from "../store/productSlice";

const ProductSchema = Yup.object().shape({
  name: Yup.string().trim().min(2).max(80).required("Name is required"),
  description: Yup.string().max(500),
  price: Yup.number().typeError("Price must be a number").positive().required("Price is required"),
  quantity: Yup.number().typeError("Quantity must be a whole number").integer().positive().required("Quantity is required"),
});

/** The "update page" — loads existing data by :id, pre-fills the Formik form, PUTs on submit. */
export default function ProductUpdate() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { selected, selectedStatus } = useSelector((s) => s.products);

  useEffect(() => {
    dispatch(fetchProductById(id));
    return () => dispatch(clearSelected());
  }, [dispatch, id]);

  const handleSubmit = async (values, { setSubmitting, setStatus }) => {
    const resultAction = await dispatch(updateProduct({
      id,
      name: values.name.trim(),
      description: values.description.trim(),
      price: Number(values.price),
      quantity: Number(values.quantity),
    }));
    setSubmitting(false);
    if (updateProduct.fulfilled.match(resultAction)) {
      navigate(`/products/${id}`);
    } else {
      setStatus({ error: resultAction.payload || "Update failed." });
    }
  };

  if (selectedStatus === "loading" || selectedStatus === "idle" || !selected) return <p>Loading…</p>;

  return (
    <div>
      <h2>Edit Product</h2>
      <Formik
        // enableReinitialize is what lets Formik re-fill the form once
        // "selected" arrives from the API (it loads AFTER the initial render).
        enableReinitialize
        initialValues={{
          name: selected.name || "",
          description: selected.description || "",
          price: selected.price ?? "",
          quantity: selected.quantity ?? "",
        }}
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
              {isSubmitting ? "Updating…" : "Update Product"}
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
