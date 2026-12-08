import AppLayout from '../shared/components/AppLayout.jsx';
import SystemStatusPage from '../modules/system/pages/SystemStatusPage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';

// Route table. Each module adds its routes here with the permission it needs, e.g.
//   { path: 'patients', element: <PatientsPage />, handle: { perm: 'patient.view' } }
// The permission guard (Phase 1, "Roles and permissions") reads handle.perm; the server checks again on every call.
export const routes = [
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <SystemStatusPage /> },
      { path: 'system/status', element: <SystemStatusPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
