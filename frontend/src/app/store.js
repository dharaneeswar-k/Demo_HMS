import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { baseApi } from '../api/baseApi.js';
import uiReducer from './uiSlice.js';

/** Builds the Redux store. Tests call it to get a fresh store each time. */
export function makeStore(preloadedState) {
  const store = configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
      ui: uiReducer,
      // Phase 1 adds: auth (signed-in user, token, permissions)
    },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
    preloadedState,
  });
  setupListeners(store.dispatch); // refetch on window focus / reconnect where an endpoint asks for it
  return store;
}
