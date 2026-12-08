import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { routes } from '../src/app/routes.jsx';
import { makeStore } from '../src/app/store.js';

/** Renders the real app (routes + store) at a URL, the way a user would open it. */
export function renderApp(url = '/') {
  const store = makeStore();
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  return { store, router, ...render(<Provider store={store}><RouterProvider router={router} /></Provider>) };
}

/** A fetch reply like the backend sends. */
export function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}
