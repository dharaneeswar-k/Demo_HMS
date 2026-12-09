import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { baseApi } from '../api/baseApi.js';
import uiReducer from './uiSlice.js';
import authReducer, { persistToken } from '../modules/auth/authSlice.js';

/** Builds the Redux store. Tests call it to get a fresh store each time. */
export function makeStore(preloadedState) {
  const store = configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
      ui: uiReducer,
      auth: authReducer,
    },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
    preloadedState,
  });
  setupListeners(store.dispatch); // refetch on window focus / reconnect where an endpoint asks for it

  // Keep the session token in sessionStorage in step with the store (survives reload, not closing the tab).
  let lastToken = store.getState().auth.token;
  store.subscribe(() => {
    const token = store.getState().auth.token;
    if (token !== lastToken) {
      lastToken = token;
      persistToken(token);
    }
  });
  return store;
}
