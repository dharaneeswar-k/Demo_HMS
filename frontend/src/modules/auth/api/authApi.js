import { baseApi } from '../../../api/baseApi.js';
import { profileLoaded, signedIn, signedOut } from '../authSlice.js';

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    login: build.mutation({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(signedIn({ token: data.token, user: data.user }));
        } catch {
          /* the form shows the error */
        }
      },
    }),
    /** Ends the session on the server, then forgets it here even if the server cannot be reached. */
    logout: build.mutation({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
      async onQueryStarted(arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } catch {
          /* already ended on the server, or offline: sign out here anyway */
        } finally {
          dispatch(signedOut({ notice: arg?.notice }));
          dispatch(baseApi.util.resetApiState());
        }
      },
    }),
    me: build.query({
      query: () => '/auth/me',
      keepUnusedDataFor: 0,
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(profileLoaded(data));
        } catch {
          /* 401 is handled in baseQuery */
        }
      },
    }),
    changePassword: build.mutation({
      query: (body) => ({ url: '/auth/change-password', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(profileLoaded(data));
        } catch {
          /* the form shows the error */
        }
      },
    }),
  }),
});

export const { useLoginMutation, useLogoutMutation, useMeQuery, useChangePasswordMutation } = authApi;
