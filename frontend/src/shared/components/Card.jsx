import styles from './Card.module.scss';

/** Panel with a grey header bar (design system: .card > .card-head > .card-body). */
export default function Card({ title, actions, children }) {
  return (
    <section className={styles.card}>
      {(title || actions) && (
        <div className={styles.head}>
          {title && <h2 className={styles.title}>{title}</h2>}
          {actions}
        </div>
      )}
      <div className={styles.body}>{children}</div>
    </section>
  );
}
