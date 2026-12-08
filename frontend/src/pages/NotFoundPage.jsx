import { Link } from 'react-router-dom';
import PageHeader from '../shared/components/PageHeader.jsx';

export default function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" subtitle="This address does not exist." />
      <Link to="/">Go to the start page</Link>
    </>
  );
}
