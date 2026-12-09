import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Alert from '../../../shared/components/Alert.jsx';
import Button from '../../../shared/components/Button.jsx';
import FormField from '../../../shared/components/FormField.jsx';
import { useThemeShortcut } from '../../../shared/hooks/useThemeShortcut.js';
import { required, rules } from '../../../shared/validation/validators.js';
import { env } from '../../../config/env.js';
import { useLoginMutation } from '../api/authApi.js';
import { selectAuthNotice, selectCurrentUser, selectToken } from '../authSlice.js';
import styles from './LoginPage.module.scss';

/** Sign-in (P1-01). Like the prototype's login screen, it does not list the accounts. */
export default function LoginPage() {
  useThemeShortcut();
  const token = useSelector(selectToken);
  const user = useSelector(selectCurrentUser);
  const notice = useSelector(selectAuthNotice);
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from && location.state.from !== '/login' ? location.state.from : '/';
  const [login, { error, isLoading, reset }] = useLoginMutation();
  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: { username: '', password: '' },
  });

  if (token && user) {
    return <Navigate to={from} replace />;
  }

  const onSubmit = async (values) => {
    reset();
    const result = await login({ username: values.username.trim(), password: values.password });
    if (!result.error) navigate(from, { replace: true });
  };

  return (
    <div className={styles.page}>
      <form className={styles.box} onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className={styles.brand}>
          <img src="/favicon.svg" alt="" width="28" height="28" />
          <div>
            <h1 className={styles.title}>{env.appName}</h1>
            <p className={styles.sub}>Nallam Hospital, Hosur</p>
          </div>
        </div>

        {/* why the last session ended (idle, signed out, password changed); replaced at the next sign-in */}
        {notice && !error && <Alert tone="info">{notice}</Alert>}
        {error && (
          <Alert tone="danger" requestId={error.status >= 500 ? error.requestId : null}>{error.message}</Alert>
        )}

        <FormField
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck="false"
          autoFocus
          error={errors.username}
          {...register('username', { validate: rules(required('Username')) })}
        />
        <FormField
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password}
          {...register('password', { validate: rules(required('Password')) })}
        />
        <Button variant="primary" type="submit" disabled={isLoading} className={styles.submit}>
          {isLoading ? 'Signing in…' : 'Sign in'}
        </Button>
        <p className={styles.help}>Forgot your password? Ask the hospital administrator to reset it.</p>
      </form>
    </div>
  );
}
