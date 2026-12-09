import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OWNER, jsonResponse, renderApp } from '../../../../test/utils.jsx';

const UP = {
  data: {
    status: 'UP', application: 'Nallam HMS', version: '0.1.0-SNAPSHOT', serverTime: '2026-12-08T16:54:35Z',
    businessTimeZone: 'Asia/Kolkata', hospitalTime: '2026-12-08T22:24:35',
    database: { status: 'UP', product: 'MySQL', version: '8.0.46', schemaVersion: '1', baseline: 'Project setup (Phase 1, Day 2)' },
  },
};

describe('System status page (RTK Query + router + backend contract)', () => {
  it('shows server and database facts when the API is up', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(200, UP));
    renderApp('/', { user: OWNER });
    expect(await screen.findByText('Working')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('MySQL 8.0.46')).toBeInTheDocument();
    expect(screen.getByText(/08 Dec 2026, 10:24 pm/i)).toBeInTheDocument(); // UTC shown in hospital time
    const called = fetchSpy.mock.calls[0][0];
    expect(String(called.url ?? called)).toMatch(/\/api\/v1\/health$/);
  });

  it('shows "Not connected" when the server is up but MySQL is down (HTTP 503)', async () => {
    const down = { data: { ...UP.data, status: 'DOWN', database: { status: 'DOWN', product: 'MySQL', version: null, schemaVersion: null, baseline: null } } };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(503, down));
    renderApp('/', { user: OWNER });
    expect(await screen.findByText('Not working')).toBeInTheDocument();
    expect(screen.getByText('Not connected')).toBeInTheDocument();
  });

  it('shows the backend error message and its reference on a server fault', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(500, { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on the server. Quote the request id to support.', requestId: 'req-42' } }),
    );
    renderApp('/', { user: OWNER });
    expect(await screen.findByText('Server not reachable')).toBeInTheDocument();
    expect(screen.getByText(/Quote the request id/)).toBeInTheDocument();
    expect(screen.getByText('Reference: req-42')).toBeInTheDocument();
  });

  it('explains a network failure in plain words and can check again', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderApp('/', { user: OWNER });
    expect(await screen.findByText(/Cannot reach the server/)).toBeInTheDocument();
    fetchSpy.mockResolvedValue(jsonResponse(200, UP));
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('Working')).toBeInTheDocument();
  });

  it('unknown addresses show the not-found page', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(200, UP));
    renderApp('/no-such-page', { user: OWNER });
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('Alt+T switches the theme', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(200, UP));
    renderApp('/', { user: OWNER });
    await screen.findByText('Working');
    await userEvent.keyboard('{Alt>}t{/Alt}');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
