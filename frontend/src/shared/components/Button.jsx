import styles from './Button.module.scss';

/** One primary button per screen area; others are secondary or ghost (design system: Do / don't). */
export default function Button({ variant = 'secondary', type = 'button', className = '', ...props }) {
  return <button type={type} className={`${styles.btn} ${styles[variant] || ''} ${className}`} {...props} />;
}
