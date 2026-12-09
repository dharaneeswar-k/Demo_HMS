import { describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HEALTH_UP, OWNER, PHARMACIST, jsonResponse, mockApi, renderApp } from '../../../../test/utils.jsx';
import { TOKEN_KEY } from '../authSlice.js';
import { KEEP_ALIVE_MS, describeDuration } from '../hooks/useIdleSignOut.js';

describe('Session handling (P1-01) and page permissions (P1-02)', () => {
  it('after a reload asks the server who is signed in, then shows the page', async () => {
    const calls = mockApi({ 'GET /auth/me': [200, { data: OWNER }], 'GET /health': [200, HEALTH_UP] });
    renderApp('/', { token: 'tok-reload' });
    expect(screen.getByText('Checking your session…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'System status' })).toBeInTheDocument();
    expect(screen.getByText(OWNER.fullName)).toBeInTheDocument();
    expect(calls[0].key).toBe('GET /auth/me');
    expect(calls[0].request.headers.get('Authorization')).toBe('Bearer tok-reload');
  });

  it('an ended session goes back to sign-in with the server reason, and the token is forgotten', async () => {
    sessionStorage.setItem(TOKEN_KEY, 'tok-old');
    mockApi({
      'GET /auth/me': [401, { error: { code: 'SESSION_EXPIRED', message: 'You were signed out after 15 minutes without activity. Please sign in again.' } }],
    });
    const { store } = renderApp('/', { token: 'tok-old' });
    expect(await screen.findByText(/signed out after 15 minutes without activity/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(store.getState().auth.token).toBeNull();
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('a 401 from any screen signs out (e.g. the password was changed at another counter)', async () => {
    mockApi({ 'GET /health': [401, { error: { code: 'SESSION_EXPIRED', message: 'Your session has ended. Please sign in again.' } }] });
    renderApp('/', { user: OWNER });
    expect(await screen.findByText('Your session has ended. Please sign in again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('Sign out ends the session on the server and returns to sign-in', async () => {
    const calls = mockApi({ 'GET /health': [200, HEALTH_UP], 'POST /auth/logout': [200, { data: { signedOut: true } }] });
    const { store } = renderApp('/', { user: OWNER });
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('You have signed out.')).toBeInTheDocument();
    const logout = calls.find((c) => c.key === 'POST /auth/logout');
    expect(logout.request.headers.get('Authorization')).toBe('Bearer test-token');
    expect(store.getState().auth.token).toBeNull();
  });

  it('signs out here even if the server cannot be reached', async () => {
    mockApi({ 'GET /health': [200, HEALTH_UP], 'POST /auth/logout': () => Promise.reject(new TypeError('Failed to fetch')) });
    const { store } = renderApp('/', { user: OWNER });
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(store.getState().auth.token).toBeNull();
  });

  it('a user who must change the password can open only that page', async () => {
    mockApi({ 'GET /health': [200, HEALTH_UP] });
    renderApp('/access/roles', { user: { ...OWNER, permissions: [], mustChangePassword: true } });
    expect(await screen.findByRole('heading', { name: 'Change password' })).toBeInTheDocument();
    expect(screen.getByText(/temporary password/)).toBeInTheDocument();
  });

  it('a role without the page permission sees "Not allowed" and no menu link', async () => {
    const calls = mockApi({ 'GET /health': [200, HEALTH_UP] });
    renderApp('/access/roles', { user: PHARMACIST });
    expect(await screen.findByRole('heading', { name: 'Not allowed' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).queryByText('Roles')).not.toBeInTheDocument();
    expect(calls.some((c) => c.key.includes('/access/'))).toBe(false); // the page never asked for the data
  });

  it('a role with the permission sees the menu link', async () => {
    mockApi({ 'GET /health': [200, HEALTH_UP] });
    renderApp('/', { user: OWNER });
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getByText('Roles')).toBeInTheDocument();
  });

  it('signs out after the idle time with no mouse or keyboard activity', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const calls = mockApi({ 'GET /health': [200, HEALTH_UP], 'POST /auth/logout': [200, { data: { signedOut: true } }] });
    renderApp('/', { user: { ...OWNER, idleTimeoutSeconds: 60 } });
    expect(await screen.findByRole('heading', { name: 'System status' })).toBeInTheDocument();

    await act(async () => { vi.advanceTimersByTime(50_000); });
    expect(calls.some((c) => c.key === 'POST /auth/logout')).toBe(false);

    await act(async () => { vi.advanceTimersByTime(20_000); });
    expect(await screen.findByText('You were signed out after 1 minute without activity. Please sign in again.')).toBeInTheDocument();
    expect(calls.some((c) => c.key === 'POST /auth/logout')).toBe(true);
  });

  it('activity keeps the screen signed in and tells the server every few minutes', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const calls = mockApi({
      'GET /health': [200, HEALTH_UP],
      'GET /auth/me': () => jsonResponse(200, { data: OWNER }),
      'POST /auth/logout': [200, { data: {} }],
    });
    renderApp('/', { user: { ...OWNER, idleTimeoutSeconds: 300 } });
    expect(await screen.findByRole('heading', { name: 'System status' })).toBeInTheDocument();
    for (let i = 0; i < 6; i++) { // 6 x 50 s = 5 minutes, active throughout
      await act(async () => { vi.advanceTimersByTime(50_000); });
      await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' })); });
    }
    expect(KEEP_ALIVE_MS).toBeLessThan(300_000);
    expect(calls.some((c) => c.key === 'GET /auth/me')).toBe(true);
    expect(calls.some((c) => c.key === 'POST /auth/logout')).toBe(false);
    expect(screen.getByRole('heading', { name: 'System status' })).toBeInTheDocument();
  });

  it('after Sign out the next person starts at the start page, not the last page used', async () => {
    mockApi({
      'GET /access/roles': [200, { data: [] }],
      'GET /access/permissions': [200, { data: [] }],
      'POST /auth/logout': [200, { data: { signedOut: true } }],
      'POST /auth/login': [200, { data: { token: 'tok-ph', user: PHARMACIST } }],
      'GET /health': [200, HEALTH_UP],
    });
    renderApp('/access/roles', { user: OWNER });
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    await userEvent.type(await screen.findByLabelText('Username'), 'pharmacy');
    await userEvent.type(screen.getByLabelText('Password'), 'demo1234');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'System status' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Not allowed' })).not.toBeInTheDocument();
  });

  it('describes the idle time in the same words as the server', () => {
    expect(describeDuration(900)).toBe('15 minutes');
    expect(describeDuration(60)).toBe('1 minute');
    expect(describeDuration(40)).toBe('40 seconds');
  });
});
