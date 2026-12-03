/**
 * DashboardPage — SupplyFlow Real Data Dashboard (Step 3).
 *
 * Integrates directly with GET /api/dashboard/stats.
 * Role-aware data rendering for ADMIN, SUPPLIER, and RESTAURANT.
 * Clean, high-density enterprise B2B procurement interface.
 */
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import AdminDashboard from '../components/dashboard/AdminDashboard';
import DashboardHeader from '../components/dashboard/DashboardHeader';
import DashboardSkeleton from '../components/dashboard/DashboardSkeleton';
import RestaurantDashboard from '../components/dashboard/RestaurantDashboard';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../lib/apiClient';
import type {
  AdminDashboardData,
  RawDashboardResponse,
  RestaurantDashboardData,
} from '../types/dashboard';

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<
    RestaurantDashboardData | AdminDashboardData | null
  >(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchDashboardStats = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    }
    setError(null);

    try {
      const response = await apiClient.get<RawDashboardResponse>('/api/dashboard/stats');
      if (response.data.success) {
        setData(response.data.data);
        setLastUpdated(new Date());
      } else {
        throw new Error('Respon API menandakan kegagalan pengambilan data.');
      }
    } catch (err: unknown) {
      const errorMessage =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err as Error)?.message ||
        'Terjadi kendala saat menghubungi server untuk memuat statistik dashboard.';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    apiClient
      .get<RawDashboardResponse>('/api/dashboard/stats')
      .then((res) => {
        if (!ignore && res.data.success) {
          setData(res.data.data);
          setLastUpdated(new Date());
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          const errorMessage =
            (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
            (err as Error)?.message ||
            'Terjadi kendala saat menghubungi server untuk memuat statistik dashboard.';
          setError(errorMessage);
        }
      })
      .finally(() => {
        if (!ignore) {
          setIsLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, []);

  if (!user) {
    return null;
  }

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="sf-page">
      <DashboardHeader
        user={user}
        lastUpdated={lastUpdated}
        onRefresh={() => fetchDashboardStats(true)}
        isRefreshing={isRefreshing}
      />

      {/* ── Error State ────────────────────────────────────────────────── */}
      {error && (
        <div className="sf-alert-card sf-alert-card--error" role="alert">
          <AlertTriangle size={18} className="sf-alert-card__icon" aria-hidden="true" />
          <div className="sf-alert-card__content">
            <div className="sf-alert-card__title">Gagal Memuat Data Statistik</div>
            <p className="sf-alert-card__message">{error}</p>
            <div className="sf-alert-card__actions">
              <button
                type="button"
                className="sf-btn sf-btn--secondary sf-btn--sm"
                onClick={() => fetchDashboardStats(true)}
              >
                <RefreshCw size={12} aria-hidden="true" />
                <span>Coba Lagi</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Role-specific Real Data View ───────────────────────────────── */}
      {!error && data && (
        <>
          {user.role === 'RESTAURANT' && (
            <RestaurantDashboard data={data as RestaurantDashboardData} />
          )}

          {user.role === 'ADMIN' && (
            <AdminDashboard data={data as AdminDashboardData} />
          )}
        </>
      )}
    </div>
  );
}
