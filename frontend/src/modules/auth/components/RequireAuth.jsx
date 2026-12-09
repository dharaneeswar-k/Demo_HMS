import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Alert from '../../../shared/components/Alert.jsx';
import Button from '../../../shared/components/Button.jsx';
import { selectAuthNotice, selectCurrentUser, selectToken } from '../authSlice.js';
import { useMeQuery } from '../api/authApi.js';
import { useIdleSignOut } from '../hooks/useIdleSignOut.js';
import styles from './RequireAuth.module.scss';

const CHANGE_PASSWORD = '/account/password';

/**
 * Every screen except sign-in sits under this guard:
 *  - no session      -> sign-in page. A fresh visit (e.g. a link) returns to the page asked for after sign-in; after a
 *                       sign-out or ended session it does not, because the next person at a shared counter may
 *                       have a different role.
 *  - after a reload   -> asks the server who is signed in (/auth/me) before showing anything
 *  - new password due -> only the change-password page opens
 * It also runs the idle sign-out timer.
 */
export default function RequireAuth() {
  const token = useSelector(selectToken);
  const user = useSelector(selectCurrentUser);
  const notice = useSelector(selectAuthNotice);
  const location = useLocation();
  const { error, refetch, isFetching } = useMeQuery(undefined, { skip: !token || Boolean(user) });
  useIdleSignOut(user?.idleTimeoutSeconds);

  if (!token) {
    const from = notice ? undefined : { from: location.pathname + location.search };
    return <Navigate to="/login" replace state={from} />;
  }
  if (!user) {
    return (
      <div className={styles.wait}>
        {error ? (
          <Alert tone="danger" title="Cannot check your session" requestId={error.requestId}>
            {error.message}{' '}
            <Button onClick={refetch} disabled={isFetching}>Try again</Button>
          </Alert>
        ) : (
          <p className="muted">Checking your session…</p>
        )}
      </div>
    );
  }
  if (user.mustChangePassword && location.pathname !== CHANGE_PASSWORD) {
    return <Navigate to={CHANGE_PASSWORD} replace />;
  }
  return <Outlet />;
}
