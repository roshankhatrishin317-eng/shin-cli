import { createMemoryRouter, Navigate } from 'react-router-dom';
import App from './App';
import { Login } from '@/components/Login';
import { DebugPage } from '@/components/DebugPage';
import { MetricsDashboard } from '@/components/MetricsDashboard';
import ProtectedRoute from '@/components/ProtectedRoute';
import PublicRoute from '@/components/PublicRoute';

// Check for ?view=metrics in URL to determine initial route
const params = new URLSearchParams(window.location.search);
const viewParam = params.get('view');
const initialRoute = viewParam === 'metrics' ? '/metrics' : '/dashboard';

export const router = createMemoryRouter([
  {
    path: '/',
    element: <Navigate to={initialRoute} replace />,
  },
  {
    path: '/login',
    element: <PublicRoute><Login /></PublicRoute>,
  },
  {
    path: '/dashboard',
    element: <ProtectedRoute><App /></ProtectedRoute>,
  },
  {
    path: '/metrics',
    element: <ProtectedRoute><MetricsDashboard /></ProtectedRoute>,
  },
  {
    path: '/debug',
    element: <ProtectedRoute><DebugPage /></ProtectedRoute>,
  },
], {
  initialEntries: [initialRoute]
});