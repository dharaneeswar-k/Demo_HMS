import { describe, expect, it } from 'vitest';
import { makeStore } from './store.js';
import { applyTheme, selectTheme, toggleTheme, THEME_KEY } from './uiSlice.js';

describe('ui slice (Redux Toolkit)', () => {
  it('starts from the saved theme and toggles', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    const store = makeStore();
    expect(selectTheme(store.getState())).toBe('dark');
    store.dispatch(toggleTheme());
    expect(selectTheme(store.getState())).toBe('light');
  });

  it('applyTheme sets <html data-theme> and remembers it', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });
});
