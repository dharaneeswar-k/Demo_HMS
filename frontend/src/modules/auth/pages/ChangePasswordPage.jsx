import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Alert from '../../../shared/components/Alert.jsx';
import Button from '../../../shared/components/Button.jsx';
import Card from '../../../shared/components/Card.jsx';
import FormField from '../../../shared/components/FormField.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import { passwordRules, required, rules, sameAs } from '../../../shared/validation/validators.js';
import { fieldErrors } from '../../../api/apiError.js';
import { useChangePasswordMutation } from '../api/authApi.js';
import { selectCurrentUser } from '../authSlice.js';
import styles from './ChangePasswordPage.module.scss';

/** Change password (P1-01). A new account that must set its own password lands here first. */
export default function ChangePasswordPage() {
  const user = useSelector(selectCurrentUser);
  const navigate = useNavigate();
  const [firstTime] = useState(Boolean(user?.mustChangePassword));
  const [done, setDone] = useState(false);
  const [changePassword, { error, isLoading, reset }] = useChangePasswordMutation();
  const { register, handleSubmit, setError, reset: clearForm, formState: { errors } } = useForm({
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = async ({ currentPassword, newPassword }) => {
    reset();
    setDone(false);
    const result = await changePassword({ currentPassword, newPassword });
    if (result.error) {
      const e = result.error;
      if (e.code === 'PASSWORD_WRONG') setError('currentPassword', { message: e.message });
      else if (e.code === 'PASSWORD_RULES') setError('newPassword', { message: e.message });
      else Object.entries(fieldErrors(e)).forEach(([field, message]) => setError(field, { message }));
      return;
    }
    clearForm();
    if (firstTime) navigate('/', { replace: true });
    else setDone(true);
  };

  const shownError = error && !['PASSWORD_WRONG', 'PASSWORD_RULES', 'VALIDATION_FAILED'].includes(error.code);

  return (
    <>
      <PageHeader
        title="Change password"
        subtitle={firstTime
          ? 'Set your own password before you continue.'
          : 'Your other signed-in counters will be signed out.'}
      />
      <div className={styles.wrap}>
        <Card title="New password">
          <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
            {firstTime && <Alert tone="warning">This account was given a temporary password. Choose a new one.</Alert>}
            {done && <Alert tone="success">Password changed.</Alert>}
            {shownError && <Alert tone="danger" requestId={error.requestId}>{error.message}</Alert>}
            <FormField
              label="Current password"
              type="password"
              autoComplete="current-password"
              error={errors.currentPassword}
              {...register('currentPassword', { validate: rules(required('Current password')) })}
            />
            <FormField
              label="New password"
              type="password"
              autoComplete="new-password"
              hint="8 or more characters, with a letter and a number"
              error={errors.newPassword}
              {...register('newPassword', {
                validate: rules(required('New password'), passwordRules(() => user?.username)),
              })}
            />
            <FormField
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              error={errors.confirmPassword}
              {...register('confirmPassword', {
                validate: rules(required('Confirm new password'), sameAs('newPassword', 'The new passwords do not match')),
              })}
            />
            <div>
              <Button variant="primary" type="submit" disabled={isLoading}>
                {isLoading ? 'Saving…' : 'Change password'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
