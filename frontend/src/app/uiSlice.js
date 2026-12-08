import { createSlice } from '@reduxjs/toolkit';

// Screen-wide UI state. Server data never goes here - it lives in RTK Query's cache (baseApi).
export const THEME_KEY = 'nallam_hms_theme';

function savedTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

const uiSlice = createSlice({
  name: 'ui',
  initialState: () => ({ theme: savedTheme() }),
  reducers: {
    setTheme(state, action) {
      state.theme = action.payload === 'dark' ? 'dark' : 'light';
    },
    toggleTheme(state) {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
    },
  },
});

export const { setTheme, toggleTheme } = uiSlice.actions;
export const selectTheme = (state) => state.ui.theme;
export default uiSlice.reducer;

/** Applies the theme to <html> and remembers it per browser (design system: Light / dark theme). */
export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* storage blocked: the theme still applies for this visit */
  }
}
