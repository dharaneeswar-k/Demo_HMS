import styles from './PageHeader.module.scss';

/** Page title (18 px) with an optional one-line description and actions on the right. */
export default function PageHeader({ title, subtitle, actions }) {
  return (
    <div className={styles.head}>
      <div>
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.sub}>{subtitle}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
