import { baseApi } from '../../../api/baseApi.js';

// Module pattern: each module injects its own endpoints into the one baseApi.
export const systemApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getHealth: build.query({
      // 503 still carries the facts (database DOWN), so it is read as data, not as an error.
      query: () => ({ url: '/health', validateStatus: (res) => res.status === 200 || res.status === 503 }),
      providesTags: ['Health'],
      keepUnusedDataFor: 0,
    }),
  }),
});

export const { useGetHealthQuery } = systemApi;
