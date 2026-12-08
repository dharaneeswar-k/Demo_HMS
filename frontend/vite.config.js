import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The browser calls /api/... on the Vite server, which forwards it to Spring Boot. Same origin in development,
// so no CORS is needed. VITE_API_PROXY_TARGET changes where the backend runs (default http://localhost:8080).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_API_PROXY_TARGET || 'http://localhost:8080';
  const proxy = { '/api': { target, changeOrigin: false } };
  return {
    plugins: [react()],
    server: { port: 5173, strictPort: true, proxy },
    preview: { port: 4173, strictPort: true, proxy },
    css: { modules: { localsConvention: 'camelCaseOnly' } },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./test/setup.js'],
      css: true,
      include: ['src/**/*.test.{js,jsx}'],
    },
  };
});
