import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute('data-theme');
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* ignore */ }
  vi.useRealTimers();
});
