import styles from './Badge.module.scss';

/** Status in plain words. Colour only adds meaning; the text always says it (design system principle 2). */
export default function Badge({ tone = 'neutral', children }) {
  return <span className={`${styles.badge} ${styles[tone] || styles.neutral}`}>{children}</span>;
}
