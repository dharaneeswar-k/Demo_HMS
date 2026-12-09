import { StrictMode } from 'react';
import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { vi } from 'vitest';
import { routes } from '../src/app/routes.jsx';
import { makeStore } from '../src/app/store.js';

/** Profiles like the backend's /auth/me answer. */
export const OWNER = {
  id: 1, username: 'owner', fullName: 'Dr. Meenakshi Sundaram', designation: 'Director', roleCode: 'SUPER_ADMIN',
  roleName: 'Super Admin', permissions: ['patient.view', 'settings.manage', 'users.manage'], mustChangePassword: false,
  sessionExpiresAt: '2026-12-09T20:00:00Z', idleTimeoutSeconds: 900,
};
export const PHARMACIST = {
  ...OWNER, id: 5, username: 'pharmacy', fullName: 'Kavitha Selvam', roleCode: 'PHARMACY_STAFF', roleName: 'Pharmacy',
  permissions: ['pharmacy.bill', 'patient.view'],
};

/**
 * Renders the real app (routes + store) at a URL, the way a user would open it - in StrictMode, like main.jsx,
 * so effects run twice in tests exactly as in development.
 * Pass { user } to start signed in (token 'test-token'), or { token } alone to mimic a page reload.
 */
export function renderApp(url = '/', { user = null, token = user ? 'test-token' : null } = {}) {
  const store = makeStore(token ? { auth: { token, user, notice: null } } : undefined);
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  return { store, router, ...render(<StrictMode><Provider store={store}><RouterProvider router={router} /></Provider></StrictMode>) };
}

/** A fetch reply like the backend sends. */
export function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

/**
 * Fakes the backend by "METHOD /path" (path after /api/v1). A handler is [status, body] or (request) => Response.
 * Returns the list of calls so tests can check what was sent (headers, body).
 */
export function mockApi(handlers) {
  const calls = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const key = `${request.method} ${new URL(request.url).pathname.replace(/^\/api\/v1/, '')}`;
    calls.push({ key, request });
    const handler = handlers[key];
    if (!handler) return jsonResponse(404, { error: { code: 'NOT_FOUND', message: `No mock for ${key}` } });
    if (typeof handler === 'function') return handler(request);
    return jsonResponse(handler[0], handler[1]);
  });
  return calls;
}

export const HEALTH_UP = {
  data: {
    status: 'UP', application: 'Nallam HMS', version: '0.1.0-SNAPSHOT', serverTime: '2026-12-08T16:54:35Z',
    businessTimeZone: 'Asia/Kolkata', hospitalTime: '2026-12-08T22:24:35',
    database: { status: 'UP', product: 'MySQL', version: '8.0.46', schemaVersion: '3', baseline: 'Project setup (Phase 1, Day 2)' },
  },
};
