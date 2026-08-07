import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";

// FIX: was hardcoded to "http://localhost:8083/api/orders". Now read from
// window.__APP_CONFIG__ at RUNTIME — see the identical fix + full
// explanation in product-mf/src/store/productSlice.js and
// docs/RUNTIME_URL_FIX.md.
const API_BASE =
  (typeof window !== "undefined" && window.__APP_CONFIG__?.ORDER_API_URL) ||
  "http://localhost:8083/api/orders";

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
          // standalone mode — no shell to redirect through
        }
      }
      return Promise.reject(error);
    }
  );

  return client;
}

export const fetchOrders = createAsyncThunk(
  "orders/fetchAll",
  async (_, { getState, rejectWithValue }) => {
    try {
      const { token } = getState().auth;
      // See product-mf/src/store/productSlice.js's fetchProducts comment —
      // same "" vs '/' trailing-slash fix, same reason (Spring Boot 3
      // doesn't match trailing-slash URLs to the mapped path by default).
      const res = await authClient(token).get("");
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

export const fetchOrderById = createAsyncThunk(
  "orders/fetchOne",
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

export const placeOrder = createAsyncThunk(
  "orders/place",
  async (orderPayload, { getState, rejectWithValue }) => {
    try {
      const { token } = getState().auth;
      const res = await authClient(token).post("", orderPayload);
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

export const updateOrder = createAsyncThunk(
  "orders/update",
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

const orderSlice = createSlice({
  name: "orders",
  initialState: {
    items: [],
    status: "idle",
    error: null,
    placeStatus: "idle",
    updateStatus: "idle",
    selected: null,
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
      .addCase(fetchOrders.pending, (state) => { state.status = "loading"; })
      .addCase(fetchOrders.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.items = action.payload;
      })
      .addCase(fetchOrders.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload;
      })
      .addCase(fetchOrderById.pending, (state) => { state.selectedStatus = "loading"; })
      .addCase(fetchOrderById.fulfilled, (state, action) => {
        state.selectedStatus = "succeeded";
        state.selected = action.payload;
      })
      .addCase(fetchOrderById.rejected, (state, action) => {
        state.selectedStatus = "failed";
        state.error = action.payload;
      })
      .addCase(placeOrder.pending, (state) => { state.placeStatus = "loading"; })
      .addCase(placeOrder.fulfilled, (state, action) => {
        state.placeStatus = "succeeded";
        state.items.push(action.payload);
      })
      .addCase(placeOrder.rejected, (state, action) => {
        state.placeStatus = "failed";
        state.error = action.payload;
      })
      .addCase(updateOrder.pending, (state) => { state.updateStatus = "loading"; })
      .addCase(updateOrder.fulfilled, (state, action) => {
        state.updateStatus = "succeeded";
        state.selected = action.payload;
        const idx = state.items.findIndex((o) => o.id === action.payload.id);
        if (idx !== -1) state.items[idx] = action.payload;
      })
      .addCase(updateOrder.rejected, (state, action) => {
        state.updateStatus = "failed";
        state.error = action.payload;
      });
  },
});

export const { clearSelected } = orderSlice.actions;
export default orderSlice.reducer;
