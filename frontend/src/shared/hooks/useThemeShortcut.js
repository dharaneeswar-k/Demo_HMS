import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { applyTheme, selectTheme, toggleTheme } from '../../app/uiSlice.js';

/** Applies the saved theme and listens for Alt+T (design system). Used by every page layout. */
export function useThemeShortcut() {
  const theme = useSelector(selectTheme);
  const dispatch = useDispatch();

  useEffect(() => applyTheme(theme), [theme]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey && (e.key === 't' || e.key === 'T')) {
        e.preventDefault();
        dispatch(toggleTheme());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  return theme;
}
