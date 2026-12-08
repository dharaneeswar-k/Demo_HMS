import { useEffect } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { applyTheme, selectTheme, toggleTheme } from '../../app/uiSlice.js';
import { env } from '../../config/env.js';
import styles from './AppLayout.module.scss';

/**
 * App shell: top bar + page area. The role-based sidebar is a Phase 1 task (Day 3+, "Sidebar shows only the role's
 * menus"); it slots in beside <main>.
 */
export default function AppLayout() {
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

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <Link to="/" className={styles.brand}>
          <img src="/favicon.svg" alt="" width="22" height="22" />
          <span>{env.appName}</span>
        </Link>
        <button
          type="button"
          className={styles.themeBtn}
          onClick={() => dispatch(toggleTheme())}
          title="Switch light / dark (Alt+T)"
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
