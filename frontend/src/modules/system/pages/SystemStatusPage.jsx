import PageHeader from '../../../shared/components/PageHeader.jsx';
import Card from '../../../shared/components/Card.jsx';
import Badge from '../../../shared/components/Badge.jsx';
import Button from '../../../shared/components/Button.jsx';
import Alert from '../../../shared/components/Alert.jsx';
import { formatDateTime } from '../../../shared/utils/format.js';
import { useGetHealthQuery } from '../api/systemApi.js';
import styles from './SystemStatusPage.module.scss';

/**
 * Connection check: proves the browser reaches the Spring Boot API and the API reaches MySQL.
 * Developers open this page after setup (README step "Check it works"). It becomes the sign-in page's
 * "server not reachable" fallback once login exists.
 */
export default function SystemStatusPage() {
  const { data, error, isLoading, isFetching, refetch } = useGetHealthQuery();

  return (
    <>
      <PageHeader
        title="System status"
        subtitle="Checks that this screen can reach the server and the server can reach the database."
        actions={
          <Button variant="primary" onClick={refetch} disabled={isFetching}>
            {isFetching ? 'Checking…' : 'Check again'}
          </Button>
        }
      />

      {isLoading && <p className="muted">Checking the server…</p>}

      {error && (
        <Alert tone="danger" title="Server not reachable" requestId={error.requestId}>
          {error.message}
        </Alert>
      )}

      {data && (
        <div className={styles.grid}>
          <Card title="Server">
            <dl className={styles.facts}>
              <dt>Status</dt>
              <dd><Badge tone={data.status === 'UP' ? 'success' : 'danger'}>{data.status === 'UP' ? 'Working' : 'Not working'}</Badge></dd>
              <dt>Application</dt>
              <dd>{data.application} <span className="muted">v{data.version}</span></dd>
              <dt>Hospital time</dt>
              <dd>{formatDateTime(data.serverTime)} <span className="muted">({data.businessTimeZone})</span></dd>
            </dl>
          </Card>
          <Card title="Database">
            <dl className={styles.facts}>
              <dt>Status</dt>
              <dd><Badge tone={data.database.status === 'UP' ? 'success' : 'danger'}>{data.database.status === 'UP' ? 'Connected' : 'Not connected'}</Badge></dd>
              <dt>Database</dt>
              <dd>{data.database.product} {data.database.version || ''}</dd>
              <dt>Schema version</dt>
              <dd>{data.database.schemaVersion ? <>V{data.database.schemaVersion} <span className="muted">{data.database.baseline}</span></> : '—'}</dd>
            </dl>
          </Card>
        </div>
      )}
    </>
  );
}
