/**
 * ProtectedRoute — guards routes that require authentication.
 *
 * States:
 * - isLoading  → shows a minimal loading indicator (auth restore in progress)
 * - !isAuthenticated → redirects to /login, preserving the intended destination
 * - isAuthenticated  → renders child routes
 */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // Auth state is still being restored (e.g., validating stored token)
  if (isLoading) {
    return (
      <div className="sf-loading-screen" aria-label="Memuat sesi...">
        <div className="sf-loading-spinner" aria-hidden="true" />
        <span>Memverifikasi sesi...</span>
      </div>
    );
  }

  // Not authenticated — send to /login with intended destination in state
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Authenticated — render nested routes
  return <Outlet />;
}
