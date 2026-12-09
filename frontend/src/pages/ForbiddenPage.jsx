import { Link } from 'react-router-dom';
import PageHeader from '../shared/components/PageHeader.jsx';

/** Shown when the signed-in role does not have the page's permission (the server refuses the data anyway). */
export default function ForbiddenPage() {
  return (
    <>
      <PageHeader title="Not allowed" subtitle="Your role does not include this screen. Ask the administrator if you need it." />
      <Link to="/">Go to the start page</Link>
    </>
  );
}
