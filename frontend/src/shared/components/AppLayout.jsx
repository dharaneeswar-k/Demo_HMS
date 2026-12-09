import { Link, NavLink, Outlet, useMatches } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { toggleTheme } from '../../app/uiSlice.js';
import { env } from '../../config/env.js';
import { useThemeShortcut } from '../hooks/useThemeShortcut.js';
import { hasPermission, selectCurrentUser } from '../../modules/auth/authSlice.js';
import { useLogoutMutation } from '../../modules/auth/api/authApi.js';
import ForbiddenPage from '../../pages/ForbiddenPage.jsx';
import styles from './AppLayout.module.scss';

/** Top-bar links, each shown only to roles with its permission. The full role-based sidebar is P1-09. */
const NAV = [
  { to: '/system/status', label: 'System status' },
  { to: '/access/roles', label: 'Roles', perm: 'users.manage' },
];

/**
 * App shell for signed-in pages: top bar (links, user, sign out, theme) + page area.
 * A route's handle.perm is checked here: without it the page area shows "Not allowed".
 */
export default function AppLayout() {
  const theme = useThemeShortcut();
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);
  const [logout, { isLoading: signingOut }] = useLogoutMutation();
  const needed = useMatches().map((m) => m.handle?.perm).filter(Boolean);
  const allowed = needed.every((perm) => hasPermission(user, perm));

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <Link to="/" className={styles.brand}>
          <img src="/favicon.svg" alt="" width="22" height="22" />
          <span className={styles.brandName}>{env.appName}</span>
        </Link>
        <nav className={styles.nav} aria-label="Main">
          {NAV.filter((n) => hasPermission(user, n.perm)).map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `${styles.link} ${isActive ? styles.active : ''}`}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.right}>
          {user && (
            <Link to="/account/password" className={styles.user} title="Change password">
              <span className={styles.userName}>{user.fullName}</span>
              <span className={styles.userRole}>{user.roleName}</span>
            </Link>
          )}
          <button
            type="button"
            className={styles.btn}
            onClick={() => dispatch(toggleTheme())}
            title="Switch light / dark (Alt+T)"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            className={styles.btn}
            disabled={signingOut}
            onClick={() => logout({ notice: 'You have signed out.' })}
          >
            Sign out
          </button>
        </div>
      </header>
      <main className={styles.main}>
        {allowed ? <Outlet /> : <ForbiddenPage />}
      </main>
    </div>
  );
}
