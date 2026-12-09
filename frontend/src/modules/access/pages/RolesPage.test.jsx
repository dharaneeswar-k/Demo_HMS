import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OWNER, mockApi, renderApp } from '../../../../test/utils.jsx';

const ROLES = [
  { code: 'SUPER_ADMIN', name: 'Super Admin', description: 'Full access', activeUsers: 1, permissions: ['patient.view', 'users.manage'] },
  { code: 'RECEPTION', name: 'Reception', description: 'Front office', activeUsers: 2, permissions: ['patient.view'] },
];
const PERMISSIONS = [
  { code: 'patient.view', module: 'patient', description: 'Patients', roles: ['SUPER_ADMIN', 'RECEPTION'] },
  { code: 'users.manage', module: 'users', description: 'User accounts', roles: ['SUPER_ADMIN'] },
];

describe('Roles and permissions page (P1-02)', () => {
  it('shows each role and the matrix of who can do what', async () => {
    mockApi({ 'GET /access/roles': [200, { data: ROLES }], 'GET /access/permissions': [200, { data: PERMISSIONS }] });
    renderApp('/access/roles', { user: OWNER });
    expect(await screen.findByText('2 roles, 2 permission codes. The server checks these on every request.')).toBeInTheDocument();
    expect(screen.getByLabelText('Reception: yes')).toBeInTheDocument(); // patient.view
    expect(screen.getByLabelText('Reception: no')).toBeInTheDocument(); // users.manage
    expect(screen.getAllByLabelText('Super Admin: yes')).toHaveLength(2);
  });

  it('filters the matrix', async () => {
    mockApi({ 'GET /access/roles': [200, { data: ROLES }], 'GET /access/permissions': [200, { data: PERMISSIONS }] });
    renderApp('/access/roles', { user: OWNER });
    await userEvent.type(await screen.findByLabelText('Find a permission'), 'users');
    expect(screen.getByText('users.manage')).toBeInTheDocument();
    expect(screen.queryByText('patient.view')).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Find a permission'), 'zzz');
    expect(screen.getByText(/No permission matches/)).toBeInTheDocument();
  });

  it('shows the server refusal if the role lacks the permission', async () => {
    mockApi({
      'GET /access/roles': [403, { error: { code: 'FORBIDDEN', message: 'You are not allowed to do this.' } }],
      'GET /access/permissions': [403, { error: { code: 'FORBIDDEN', message: 'You are not allowed to do this.' } }],
    });
    renderApp('/access/roles', { user: OWNER });
    expect(await screen.findByText('You are not allowed to do this.')).toBeInTheDocument();
  });
});
