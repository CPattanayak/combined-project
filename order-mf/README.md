# order-mf — The Orders Micro-Frontend

**Port:** 3002 · **What it is:** an independent React app that owns
everything about Orders, loaded live into `shell-app`.

This folder is structured **identically** to `product-mf` — if you've read
`product-mf/README.md`, everything here will feel familiar. This README
focuses on what's *different* about Orders.

## The 4 pages

| Page | File | URL | What it does |
|---|---|---|---|
| **List** | `OrderList.jsx` | `/orders` | Shows every order in a table |
| **Create** | `OrderCreate.jsx` | `/orders/new` | Formik+Yup form (Product ID + Quantity) → `placeOrder` |
| **Detail** | `OrderDetail.jsx` | `/orders/:id` | Shows one order's full info |
| **Update** | `OrderUpdate.jsx` | `/orders/:id/edit` | Change quantity only → `updateOrder` |

## What's different from product-mf

**Placing an order doesn't just save data — it validates against another
service.** When you submit `OrderCreate.jsx`, the request goes to
`order-service` (port 8083), which then, *on the backend*, makes its own
HTTP call to `product-service` (port 8082) to check:
1. Does this product ID actually exist?
2. Is there enough stock for the quantity requested?
3. What's the current price (so the total is calculated from live data, not
   something the frontend could tamper with)?

This is a realistic example of **service-to-service communication** — see
`order-service/src/main/java/com/app/order/service/OrderService.java` for
the Java side of this.

**Update only allows changing quantity.** `OrderUpdate.jsx`'s Yup schema only
validates a `quantity` field — the product itself is treated as immutable
once ordered (a common real-world business rule: you don't "edit" what
product an existing order was for, you'd cancel and re-order instead).

## File-by-file guide

Same structure as `product-mf`:
- `src/bootstrap/OrderApp.jsx` — nested router + `store.injectReducer("orders", ...)`
- `src/store/orderSlice.js` — `fetchOrders`, `fetchOrderById`, `placeOrder`,
  `updateOrder` thunks, same 401-detection `authClient` pattern
- `src/components/OrderList.jsx`, `OrderDetail.jsx`, `OrderCreate.jsx`,
  `OrderUpdate.jsx` — same Formik/Yup/useDispatch pattern as product-mf

## Standalone mode

Same as `product-mf` — `npm start` here runs a standalone version at
`http://localhost:3002` with a fake dev token (`src/store/devAuthSlice.js`),
useful for isolated frontend development without booting the whole system.
