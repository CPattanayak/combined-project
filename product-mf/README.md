# product-mf — The Products Micro-Frontend

**Port:** 3001 · **What it is:** an independent React app that owns
everything about Products, loaded live into `shell-app`.

## Can I run this by itself?

Yes! `npm start` here opens `http://localhost:3001` with a **standalone
version** — it uses a fake test token (see `src/store/devAuthSlice.js`) so
you can build/test the Products UI without needing Keycloak or the shell
running. This is genuinely useful during development: a frontend developer
working only on Products doesn't need to boot the entire system.

When loaded FOR REAL (inside the shell, at `http://localhost:3000/products`),
none of that standalone code runs — instead `src/bootstrap/ProductApp.jsx`
is used, which plugs into the shell's real Redux store and real Keycloak token.

## The 4 pages (this is the "CRUD" pattern)

| Page | File | URL | What it does |
|---|---|---|---|
| **List** | `ProductList.jsx` | `/products` | Shows every product in a table, links to Detail/Edit |
| **Create** | `ProductCreate.jsx` | `/products/new` | Formik+Yup form → dispatches `createProduct` |
| **Detail** | `ProductDetail.jsx` | `/products/:id` | Shows one product's full info |
| **Update** | `ProductUpdate.jsx` | `/products/:id/edit` | Pre-filled Formik form → dispatches `updateProduct` |

This is a nearly universal pattern in business software — almost every
"thing" an app manages (users, products, orders, invoices...) ends up with
exactly these four screens. Once you understand this folder, you understand
the shape of most CRUD apps you'll ever build.

## File-by-file guide

### `src/bootstrap/ProductApp.jsx`
The component actually exposed to the outside world via Module Federation
(see `webpack.config.js`'s `exposes` block). Two jobs:

1. `store.injectReducer("products", productReducer)` — plugs this
   micro-frontend's Redux slice into whichever store it's currently running
   inside (the shell's real store when federated, or the local dev store
   when running standalone).
2. Defines the **nested router** — `<Route index .../>`, `<Route path="new" .../>`
   etc. These paths are RELATIVE, because the shell already mounted this
   whole component at `/products/*`. So `path="new"` really means
   `/products/new` to the user, without this file ever needing to know that
   `/products` prefix exists.

### `src/store/productSlice.js`
The Redux slice for products. Contains:

- **State**: `items` (the list), `selected` (whichever one Detail/Update is
  looking at), and status flags (`loading`/`succeeded`/`failed`) for each
  kind of operation, so the UI can show spinners/errors correctly.
- **Thunks** (`createAsyncThunk`) — these are the functions you `dispatch()`:
  `fetchProducts`, `fetchProductById`, `createProduct`, `updateProduct`,
  `deleteProduct`. Each one is a small async function that calls
  `product-service` over HTTP with the current JWT attached.
- **`authClient(token)`** — a helper that builds an `axios` instance with the
  JWT already attached as a header, AND with an interceptor: if the backend
  ever responds `401 Unauthorized` (meaning it rejected our token as invalid
  or expired), we dynamically import the shell's `keycloak` instance and
  call `.login()` to force a clean re-authentication, instead of just
  showing a confusing error.

### `src/components/ProductList.jsx`
Dispatches `fetchProducts()` on mount (`useEffect`), reads the result with
`useSelector`. Also reads `state.auth.roles` to decide whether to show the
Delete button — this is how role-based UI (admin-only features) works.

### `src/components/ProductCreate.jsx` and `ProductUpdate.jsx`
**This is the Formik + Yup + useDispatch trifecta** — the most important
pattern in this whole micro-frontend to understand:

```jsx
const ProductSchema = Yup.object().shape({
  name: Yup.string().min(2).required("Name is required"),
  price: Yup.number().positive().required("Price is required"),
  // ...
});

const handleSubmit = async (values, { setSubmitting }) => {
  const resultAction = await dispatch(createProduct(values));
  //     ^ useDispatch()          ^ the Redux Toolkit async thunk

  if (createProduct.fulfilled.match(resultAction)) {
    navigate(`/products/${resultAction.payload.id}`);
  }
};

<Formik
  initialValues={{ name: "", price: "" }}
  validationSchema={ProductSchema}   // <- Yup schema plugged into Formik
  onSubmit={handleSubmit}
>
  {/* form fields */}
</Formik>
```

Read top-to-bottom: Yup describes the *rules*. Formik enforces those rules
in the UI (red text under a field the moment it's invalid) and only calls
`handleSubmit` once every rule passes. Inside `handleSubmit`, we `dispatch()`
a thunk, `await` its result, and branch on success/failure — this `await
dispatch(...)` pattern is how you correctly sequence "save data, THEN
navigate somewhere" in Redux Toolkit.

`ProductUpdate.jsx` adds one more trick: `enableReinitialize` on the
`<Formik>` component, which lets the form's initial values update themselves
once the existing product data has finished loading from the server (it
starts empty, then "reinitializes" once `selected` populates).

## Talking to the backend

All requests go to `http://localhost:8082/api/products` (see
`product-service/README.md` for what happens on the other end). Every single
request carries `Authorization: Bearer <jwt>` — there is no "logged in
frontend but anonymous backend call" possible in this codebase; the backend
would reject it.
