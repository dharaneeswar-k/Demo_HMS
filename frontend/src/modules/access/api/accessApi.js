import { baseApi } from '../../../api/baseApi.js';

export const accessApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getRoles: build.query({ query: () => '/access/roles', providesTags: ['Access'] }),
    getPermissions: build.query({ query: () => '/access/permissions', providesTags: ['Access'] }),
  }),
});

export const { useGetRolesQuery, useGetPermissionsQuery } = accessApi;
