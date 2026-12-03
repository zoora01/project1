import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import AdminInventoryView from '../components/admin/AdminInventoryView';

export default function InventoryPage() {
  const { user } = useAuth();

  const userRoleStr =
    typeof user?.role === 'string'
      ? user.role
      : (user?.role as any)?.name;
  const role = userRoleStr ? userRoleStr.toUpperCase() : '';

  // Inventory page is exclusively restricted to ADMIN role
  if (role === 'ADMIN') {
    return <AdminInventoryView />;
  }

  // Non-admin roles are redirected to their dashboard
  return <Navigate to="/dashboard" replace />;
}

