import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { env } from '../config/env.js';
import { normalizeApiError } from './apiError.js';

// One RTK Query API for the whole app. Each module adds its endpoints with baseApi.injectEndpoints(...)
// in its own modules/<name>/api/<name>Api.js file, so modules never edit this file.

// fetch needs an absolute URL in tests (jsdom); in the browser this resolves '/api/v1' against the page address.
const resolveBaseUrl = () => new URL(env.apiBaseUrl, globalThis.location?.origin || 'http://localhost').toString();

const rawBaseQuery = fetchBaseQuery({
  baseUrl: resolveBaseUrl(),
  timeout: 15000,
  prepareHeaders: (headers) => {
    headers.set('Accept', 'application/json');
    // Login (Phase 1, Day 3) adds: const token = getState().auth.token; headers.set('Authorization', `Bearer ${token}`)
    return headers;
  },
});

/** Unwraps { data } on success and normalises every error (see apiError.js). */
export const baseQuery = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);
  if (result.error) {
    return { error: normalizeApiError(result.error), meta: result.meta };
  }
  const body = result.data;
  return { data: body && typeof body === 'object' && 'data' in body ? body.data : body, meta: result.meta };
};

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Health'],
  endpoints: () => ({}),
});
