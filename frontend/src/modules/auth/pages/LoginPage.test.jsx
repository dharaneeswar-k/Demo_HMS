import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HEALTH_UP, OWNER, mockApi, renderApp } from '../../../../test/utils.jsx';
import { TOKEN_KEY } from '../authSlice.js';

const signIn = async (username, password) => {
  if (username) await userEvent.type(screen.getByLabelText('Username'), username);
  if (password) await userEvent.type(screen.getByLabelText('Password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
};

describe('Sign-in page (P1-01)', () => {
  it('sends a signed-out visitor to sign-in, then back to the page they asked for', async () => {
    const calls = mockApi({
      'POST /auth/login': [200, { data: { token: 'tok-123', user: OWNER } }],
      'GET /access/roles': [200, { data: [] }],
      'GET /access/permissions': [200, { data: [] }],
    });
    const { store } = renderApp('/access/roles');
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();

    await signIn(' owner ', 'demo1234');

    expect(await screen.findByRole('heading', { name: 'Roles and permissions' })).toBeInTheDocument();
    const login = calls.find((c) => c.key === 'POST /auth/login');
    expect(await login.request.clone().json()).toEqual({ username: 'owner', password: 'demo1234' });
    const roles = calls.find((c) => c.key === 'GET /access/roles');
    expect(roles.request.headers.get('Authorization')).toBe('Bearer tok-123');
    expect(store.getState().auth.user.username).toBe('owner');
    expect(sessionStorage.getItem(TOKEN_KEY)).toBe('tok-123');
  });

  it('checks the fields before calling the server', async () => {
    const calls = mockApi({});
    renderApp('/login');
    await signIn('', '');
    expect(await screen.findByText('Username is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('shows the server message for a wrong password and stays on the page', async () => {
    mockApi({
      'POST /auth/login': [401, { error: { code: 'LOGIN_FAILED', message: 'Wrong username or password.' } }],
    });
    const { store } = renderApp('/login');
    await signIn('owner', 'nope');
    expect(await screen.findByText('Wrong username or password.')).toBeInTheDocument();
    expect(store.getState().auth.token).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('explains a locked account', async () => {
    mockApi({
      'POST /auth/login': [401, { error: { code: 'ACCOUNT_LOCKED', message: 'Too many wrong passwords. This account is locked until 4:15 PM. Ask the administrator if you need it sooner.' } }],
    });
    renderApp('/login');
    await signIn('owner', 'nope');
    expect(await screen.findByText(/locked until 4:15 PM/)).toBeInTheDocument();
  });

  it('says so when the server cannot be reached', async () => {
    const { vi } = await import('vitest');
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    renderApp('/login');
    await signIn('owner', 'demo1234');
    expect(await screen.findByText(/Cannot reach the server/)).toBeInTheDocument();
  });

  it('a signed-in user who opens /login goes to the start page', async () => {
    mockApi({ 'GET /health': [200, HEALTH_UP] });
    renderApp('/login', { user: OWNER });
    expect(await screen.findByRole('heading', { name: 'System status' })).toBeInTheDocument();
  });
});
