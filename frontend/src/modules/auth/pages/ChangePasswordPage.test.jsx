import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HEALTH_UP, OWNER, mockApi, renderApp } from '../../../../test/utils.jsx';

const fill = async (current, next, confirm) => {
  if (current) await userEvent.type(screen.getByLabelText('Current password'), current);
  if (next) await userEvent.type(screen.getByLabelText('New password'), next);
  if (confirm) await userEvent.type(screen.getByLabelText('Confirm new password'), confirm);
  await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
};

describe('Change password (P1-01)', () => {
  it('checks the rules in the browser before calling the server', async () => {
    const calls = mockApi({});
    renderApp('/account/password', { user: OWNER });
    await fill('demo1234', 'short', 'other');
    expect(await screen.findByText('Use 8 to 64 characters')).toBeInTheDocument();
    expect(screen.getByText('The new passwords do not match')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('New password'));
    await fill(null, 'owner2026x', null);
    expect(await screen.findByText('Do not include your username')).toBeInTheDocument();
    expect(calls.filter((c) => c.key.startsWith('POST'))).toHaveLength(0);
  });

  it('shows a wrong current password next to that field', async () => {
    mockApi({ 'POST /auth/change-password': [409, { error: { code: 'PASSWORD_WRONG', message: 'Your current password is not correct.' } }] });
    renderApp('/account/password', { user: OWNER });
    await fill('wrong', 'NewPass2026', 'NewPass2026');
    expect(await screen.findByText('Your current password is not correct.')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
  });

  it('confirms a successful change', async () => {
    const calls = mockApi({ 'POST /auth/change-password': [200, { data: OWNER }] });
    renderApp('/account/password', { user: OWNER });
    await fill('demo1234', 'NewPass2026', 'NewPass2026');
    expect(await screen.findByText('Password changed.')).toBeInTheDocument();
    const sent = await calls.find((c) => c.key === 'POST /auth/change-password').request.clone().json();
    expect(sent).toEqual({ currentPassword: 'demo1234', newPassword: 'NewPass2026' }); // confirm stays in the browser
  });

  it('after a first-time change goes on to the start page', async () => {
    mockApi({ 'POST /auth/change-password': [200, { data: OWNER }], 'GET /health': [200, HEALTH_UP] });
    renderApp('/account/password', { user: { ...OWNER, permissions: [], mustChangePassword: true } });
    await fill('Temp-pass-1', 'NewPass2026', 'NewPass2026');
    expect(await screen.findByRole('heading', { name: 'System status' })).toBeInTheDocument();
  });
});
