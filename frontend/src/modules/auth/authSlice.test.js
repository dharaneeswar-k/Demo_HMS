import { describe, expect, it } from 'vitest';
import { makeStore } from '../../app/store.js';
import { TOKEN_KEY, hasPermission, selectCan, signedIn, signedOut } from './authSlice.js';

describe('auth slice', () => {
  it('hasPermission works like the prototype can(): one code or any of a list', () => {
    const user = { permissions: ['patient.view', 'op.register'] };
    expect(hasPermission(user, 'patient.view')).toBe(true);
    expect(hasPermission(user, 'users.manage')).toBe(false);
    expect(hasPermission(user, ['users.manage', 'op.register'])).toBe(true);
    expect(hasPermission(null, 'patient.view')).toBe(false);
    expect(hasPermission(null, undefined)).toBe(true);
  });

  it('keeps the token in sessionStorage in step with sign-in and sign-out', () => {
    const store = makeStore();
    store.dispatch(signedIn({ token: 'tok-1', user: { permissions: ['users.manage'] } }));
    expect(sessionStorage.getItem(TOKEN_KEY)).toBe('tok-1');
    expect(selectCan('users.manage')(store.getState())).toBe(true);
    store.dispatch(signedOut({ notice: 'You have signed out.' }));
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(store.getState().auth).toEqual({ token: null, user: null, notice: 'You have signed out.' });
  });

  it('a new store picks the token up after a reload', () => {
    sessionStorage.setItem(TOKEN_KEY, 'tok-saved');
    expect(makeStore().getState().auth.token).toBe('tok-saved');
  });
});
