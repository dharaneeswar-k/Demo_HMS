import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { env } from '../config/env.js';
import { normalizeApiError } from './apiError.js';
import { signedOut } from '../modules/auth/authSlice.js';

// One RTK Query API for the whole app. Each module adds its endpoints with baseApi.injectEndpoints(...)
// in its own modules/<name>/api/<name>Api.js file, so modules never edit this file.

// fetch needs an absolute URL in tests (jsdom); in the browser this resolves '/api/v1' against the page address.
const resolveBaseUrl = () => new URL(env.apiBaseUrl, globalThis.location?.origin || 'http://localhost').toString();

const rawBaseQuery = fetchBaseQuery({
  baseUrl: resolveBaseUrl(),
  timeout: 15000,
  prepareHeaders: (headers, { getState }) => {
    headers.set('Accept', 'application/json');
    const token = getState().auth?.token;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return headers;
  },
});

// A 401 on these is the answer itself (wrong password), not a sign that the session ended.
const SIGN_IN_ENDPOINTS = new Set(['login', 'logout']);

/**
 * Unwraps { data } on success and normalises every error (see apiError.js).
 * A 401 while signed in means the server ended the session (idle, signed out elsewhere, password changed): the app
 * signs out and the sign-in screen shows the server's reason.
 */
export const baseQuery = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);
  if (result.error) {
    const error = normalizeApiError(result.error);
    if (error.status === 401 && api.getState().auth?.token && !SIGN_IN_ENDPOINTS.has(api.endpoint)) {
      api.dispatch(signedOut({ notice: error.message }));
      api.dispatch(baseApi.util.resetApiState());
    }
    return { error, meta: result.meta };
  }
  const body = result.data;
  return { data: body && typeof body === 'object' && 'data' in body ? body.data : body, meta: result.meta };
};

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Health', 'Access'],
  endpoints: () => ({}),
});
