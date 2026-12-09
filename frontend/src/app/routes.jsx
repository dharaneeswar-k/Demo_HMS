import AppLayout from '../shared/components/AppLayout.jsx';
import RequireAuth from '../modules/auth/components/RequireAuth.jsx';
import LoginPage from '../modules/auth/pages/LoginPage.jsx';
import ChangePasswordPage from '../modules/auth/pages/ChangePasswordPage.jsx';
import RolesPage from '../modules/access/pages/RolesPage.jsx';
import SystemStatusPage from '../modules/system/pages/SystemStatusPage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';

// Route table. Everything except /login needs a signed-in user (RequireAuth). A route that needs a permission says
// so in handle.perm - AppLayout shows "Not allowed" without it, and the server refuses the data anyway:
//   { path: 'patients', element: <PatientsPage />, handle: { perm: 'patient.view' } }
export const routes = [
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <SystemStatusPage /> },
          { path: 'system/status', element: <SystemStatusPage /> },
          { path: 'account/password', element: <ChangePasswordPage /> },
          { path: 'access/roles', element: <RolesPage />, handle: { perm: 'users.manage' } },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
