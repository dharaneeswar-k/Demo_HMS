import { useId } from 'react';
import styles from './FormField.module.scss';

/**
 * Label + input + error message, wired to React Hook Form.
 *   <FormField label="Mobile" error={errors.phone} hint="WhatsApp number" {...register('phone', { validate })} />
 * `ref` is forwarded by React 19 as a normal prop, so register()'s ref reaches the input (useRef-free DOM access).
 */
export default function FormField({ label, error, hint, as = 'input', ref, children, ...inputProps }) {
  const id = useId();
  const Input = as;
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>{label}</label>
      <Input
        id={id}
        ref={ref}
        className={`${styles.input} ${error ? styles.invalid : ''}`}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={describedBy}
        {...inputProps}
      >
        {children}
      </Input>
      {error ? (
        <span id={`${id}-err`} className={styles.error}>{error.message}</span>
      ) : hint ? (
        <span id={`${id}-hint`} className={styles.hint}>{hint}</span>
      ) : null}
    </div>
  );
}
