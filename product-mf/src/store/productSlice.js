import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";

// FIX: was hardcoded to "http://localhost:8082/api/products", which only
// ever worked when the browser and product-service were both on the same
// machine. Now read from window.__APP_CONFIG__ at RUNTIME (set by
// public/config.js, loaded before this bundle — see index.html), not
// process.env at build time. This means the SAME built bundle works
// across QA/prod; only config.js is swapped at deploy time. See
// docs/RUNTIME_URL_FIX.md and product-mf/public/config.js.
const API_BASE =
  (typeof window !== "undefined" && window.__APP_CONFIG__?.PRODUCT_API_URL) ||
  "http://localhost:8082/api/products";

/**
 * Builds an axios client that:
 *  1. Attaches the current JWT as "Authorization: Bearer <token>"
 *  2. If the BACKEND rejects that token with a 401 (expired/invalid,
 *     e.g. user was idle and even the refresh cycle in the shell missed it),
 *     it forces the user back through Keycloak login rather than showing
 *     a confusing silent failure.
 *
 * We import Keycloak lazily (inside the function) via Module Federation's
 * dynamic import so this file still works if product-mf is ever run
 * standalone without the shell present (the import will just not be hit
 * unless a 401 actually happens).
 */
function authClient(token) {
  const client = axios.create({
    baseURL: API_BASE,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  client.interceptors.response.use(
    (response) => response,
    async (error) => {
      if (error.response?.status === 401) {
        try {
          const { default: keycloak } = await import("shell/keycloak");
          keycloak.login();
        } catch {
          // Running standalone (no shell present) — nothing we can do but surface the error.
        }
      }
      return Promise.reject(error);
    }
  );

  return client;
}

// ---- Thunks (dispatched via useDispatch from components) ----------------

export const fetchProducts = createAsyncThunk(
  "products/fetchAll",
  async (_, { getState, rejectWithValue }) => {
    try {
      const { token } = getState().auth;
      // Empty string, NOT "/" — axios does baseURL + url literally, and
      // API_BASE already IS the full "/api/products" path. Using "/" here
      // would produce ".../api/products/" with a trailing slash, which
      // Spring Boot 3 does NOT match to "/api/products" by default
      // (trailing-slash matching was disabled as a security hardening
      // change in Spring 6 / Boot 3) — resulting in a 404.
      const res = await authClient(token).get("");
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

export const fetchProductById = createAsyncThunk(
  "products/fetchOne",
  async (id, { getState, rejectWithValue }) => {
    try {
      const { token } = getState().auth;
      const res = await authClient(token).get(`/${id}`);
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

export const createProduct = createAsyncThunk(
  "products/create",
  async (productPayload, { getState, rejectWithValue }) => {
    try {
      const { token } = getState().auth;
      // Same reasoning as fetchProducts above — "" not "/".
      const res = await authClient(token).post("", productPayload);
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

export const updateProduct = createAsyncThunk(
  "products/update",
  async ({ id, ...payload }, { getState, rejectWithValue }) => {
    try {
      const { token } = getState().auth;
      const res = await authClient(token).put(`/${id}`, payload);
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

export const deleteProduct = createAsyncThunk(
  "products/delete",
  async (id, { getState, rejectWithValue }) => {
    try {
      const { token } = getState().auth;
      await authClient(token).delete(`/${id}`);
      return id;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

// ---- Slice ----------------------------------------------------------------

const productSlice = createSlice({
  name: "products",
  initialState: {
    items: [],
    status: "idle",        // list fetch status: idle | loading | succeeded | failed
    error: null,
    createStatus: "idle",
    updateStatus: "idle",
    selected: null,         // currently viewed/edited product (Detail & Update pages)
    selectedStatus: "idle",
  },
  reducers: {
    clearSelected: (state) => {
      state.selected = null;
      state.selectedStatus = "idle";
    },
  },
  extraReducers: (builder) => {
    builder
      // list
      .addCase(fetchProducts.pending, (state) => { state.status = "loading"; })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.items = action.payload;
      })
      .addCase(fetchProducts.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      })
      // single fetch (Detail / Update pages)
      .addCase(fetchProductById.pending, (state) => { state.selectedStatus = "loading"; })
      .addCase(fetchProductById.fulfilled, (state, action) => {
        state.selectedStatus = "succeeded";
        state.selected = action.payload;
      })
      .addCase(fetchProductById.rejected, (state, action) => {
        state.selectedStatus = "failed";
        state.error = action.payload;
      })
      // create
      .addCase(createProduct.pending, (state) => { state.createStatus = "loading"; })
      .addCase(createProduct.fulfilled, (state, action) => {
        state.createStatus = "succeeded";
        state.items.push(action.payload);
      })
      .addCase(createProduct.rejected, (state, action) => {
        state.createStatus = "failed";
        state.error = action.payload;
      })
      // update
      .addCase(updateProduct.pending, (state) => { state.updateStatus = "loading"; })
      .addCase(updateProduct.fulfilled, (state, action) => {
        state.updateStatus = "succeeded";
        state.selected = action.payload;
        const idx = state.items.findIndex((p) => p.id === action.payload.id);
        if (idx !== -1) state.items[idx] = action.payload;
      })
      .addCase(updateProduct.rejected, (state, action) => {
        state.updateStatus = "failed";
        state.error = action.payload;
      })
      // delete
      .addCase(deleteProduct.fulfilled, (state, action) => {
        state.items = state.items.filter((p) => p.id !== action.payload);
      });
  },
});

export const { clearSelected } = productSlice.actions;
export default productSlice.reducer;
