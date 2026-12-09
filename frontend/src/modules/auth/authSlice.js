import { createSlice } from '@reduxjs/toolkit';

// Who is signed in. The token is the server session's key (Authorization: Bearer <token>); the server's
// user_sessions table decides whether it is still valid. Kept in sessionStorage: it survives a page reload but
// not closing the tab, which suits shared hospital counters.
export const TOKEN_KEY = 'nallam_hms_token';

export function savedToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function persistToken(token) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage blocked: the session lasts until reload */
  }
}

const authSlice = createSlice({
  name: 'auth',
  // user = the /auth/me profile: { id, username, fullName, roleCode, roleName, permissions, mustChangePassword,
  //        sessionExpiresAt, idleTimeoutSeconds }
  // notice = a message for the sign-in screen ("You were signed out after 15 minutes without activity.")
  initialState: () => ({ token: savedToken(), user: null, notice: null }),
  reducers: {
    signedIn(state, action) {
      state.token = action.payload.token;
      state.user = action.payload.user;
      state.notice = null;
    },
    profileLoaded(state, action) {
      state.user = action.payload;
    },
    signedOut(state, action) {
      state.token = null;
      state.user = null;
      state.notice = action.payload?.notice || null;
    },
  },
});

export const { signedIn, profileLoaded, signedOut } = authSlice.actions;
export default authSlice.reducer;

export const selectToken = (state) => state.auth.token;
export const selectCurrentUser = (state) => state.auth.user;
export const selectAuthNotice = (state) => state.auth.notice;

/**
 * True when the signed-in user has the permission (or any of a list) - the same idea as the prototype's can().
 * Only decides what to show; the server checks again on every call.
 */
export function hasPermission(user, perm) {
  if (!perm) return true;
  const mine = user?.permissions || [];
  return Array.isArray(perm) ? perm.some((p) => mine.includes(p)) : mine.includes(perm);
}

export const selectCan = (perm) => (state) => hasPermission(state.auth.user, perm);
