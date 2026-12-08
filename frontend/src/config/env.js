// Settings read at build time from VITE_* variables (see .env.example). Nothing secret may live here.
export const env = Object.freeze({
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  appName: 'Nallam HMS',
  hospitalTimeZone: 'Asia/Kolkata',
});
