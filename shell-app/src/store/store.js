import { configureStore, combineReducers } from "@reduxjs/toolkit";
import authReducer from "./authSlice";

/**
 * Static reducers owned by the shell.
 * Micro-frontends (product-mf, order-mf) call `injectReducer()` at mount time
 * to add their own slice into this SAME store instance — this is what lets
 * `useDispatch`/`useSelector` inside a remote talk to shell-managed state
 * (e.g. reading the JWT from `auth`) while keeping each domain's slice
 * privately owned and code-split.
 */
const staticReducers = {
  auth: authReducer,
};

function createReducer(asyncReducers = {}) {
  return combineReducers({
    ...staticReducers,
    ...asyncReducers,
  });
}

const store = configureStore({
  reducer: createReducer(),
  middleware: (getDefaultMiddleware) => getDefaultMiddleware(),
});

store.asyncReducers = {};

/**
 * Called by each remote micro-frontend:
 *   store.injectReducer("products", productReducer);
 * Safe to call multiple times (e.g. hot remounts) — it's idempotent.
 */
store.injectReducer = (key, reducer) => {
  if (store.asyncReducers[key]) return;
  store.asyncReducers[key] = reducer;
  store.replaceReducer(createReducer(store.asyncReducers));
};

export default store;
