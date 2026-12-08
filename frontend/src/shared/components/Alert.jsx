import styles from './Alert.module.scss';

/** Inline message (design system: .alert-*). For an API error pass the normalised error: its request id is shown. */
export default function Alert({ tone = 'info', title, children, requestId }) {
  return (
    <div className={`${styles.alert} ${styles[tone] || ''}`} role={tone === 'danger' ? 'alert' : 'status'}>
      {title && <strong className={styles.title}>{title}</strong>}
      <div>{children}</div>
      {requestId && <div className={styles.ref}>Reference: {requestId}</div>}
    </div>
  );
}
