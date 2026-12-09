import { useMemo, useState } from 'react';
import Alert from '../../../shared/components/Alert.jsx';
import Badge from '../../../shared/components/Badge.jsx';
import Card from '../../../shared/components/Card.jsx';
import PageHeader from '../../../shared/components/PageHeader.jsx';
import { useGetPermissionsQuery, useGetRolesQuery } from '../api/accessApi.js';
import styles from './RolesPage.module.scss';

/**
 * Roles and permissions (P1-02): read-only, like "What each role can open" in the prototype's User Accounts screen.
 * Roles are fixed; changing one is a reviewed database migration.
 */
export default function RolesPage() {
  const roles = useGetRolesQuery();
  const perms = useGetPermissionsQuery();
  const [filter, setFilter] = useState('');

  const groups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = (perms.data || []).filter((p) => !q || p.code.includes(q) || (p.description || '').toLowerCase().includes(q));
    const byModule = new Map();
    list.forEach((p) => byModule.set(p.module, [...(byModule.get(p.module) || []), p]));
    return [...byModule.entries()];
  }, [perms.data, filter]);

  const error = roles.error || perms.error;
  if (error) {
    return (
      <>
        <PageHeader title="Roles and permissions" />
        <Alert tone="danger" requestId={error.requestId}>{error.message}</Alert>
      </>
    );
  }
  if (!roles.data || !perms.data) return <p className="muted">Loading roles…</p>;

  return (
    <>
      <PageHeader
        title="Roles and permissions"
        subtitle={`${roles.data.length} roles, ${perms.data.length} permission codes. The server checks these on every request.`}
      />

      <Card title="Roles">
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr><th>Role</th><th>What they do</th><th className={styles.num}>Permissions</th><th className={styles.num}>Active users</th></tr>
            </thead>
            <tbody>
              {roles.data.map((r) => (
                <tr key={r.code}>
                  <td><strong>{r.name}</strong><div className={styles.code}>{r.code}</div></td>
                  <td>{r.description}</td>
                  <td className={styles.num}>{r.permissions.length}</td>
                  <td className={styles.num}>{r.activeUsers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className={styles.gap} />

      <Card
        title="What each role can do"
        actions={(
          <input
            className={styles.search}
            type="search"
            placeholder="Find a permission"
            aria-label="Find a permission"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        )}
      >
        <div className={styles.scroll}>
          <table className={`${styles.table} ${styles.matrix}`}>
            <thead>
              <tr>
                <th>Permission</th>
                {roles.data.map((r) => <th key={r.code} className={styles.role} title={r.name}>{r.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {groups.map(([module, list]) => [
                <tr key={`m-${module}`} className={styles.group}><td colSpan={roles.data.length + 1}>{module}</td></tr>,
                ...list.map((p) => (
                  <tr key={p.code}>
                    <td>
                      <span className={styles.code}>{p.code}</span>
                      {p.description && <div className={styles.desc}>{p.description}</div>}
                    </td>
                    {roles.data.map((r) => (
                      <td key={r.code} className={styles.cell}>
                        {p.roles.includes(r.code)
                          ? <Badge tone="success"><span aria-label={`${r.name}: yes`}>Yes</span></Badge>
                          : <span className={styles.no} aria-label={`${r.name}: no`}>—</span>}
                      </td>
                    ))}
                  </tr>
                )),
              ])}
              {groups.length === 0 && (
                <tr><td colSpan={roles.data.length + 1} className="muted">No permission matches “{filter}”.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
