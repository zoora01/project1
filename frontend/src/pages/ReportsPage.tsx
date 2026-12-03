import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  DollarSign,
  FileSpreadsheet,
  Filter,
  Layers,
  Package,
  PieChart as PieChartIcon,
  RefreshCw,
  ShoppingCart,
  Store,
  TrendingUp,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import apiClient from '../lib/apiClient';
import { downloadExportFile } from '../lib/exportUtils';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatQuantity,
  getPaymentMethodLabel,
  getPaymentStatusInfo,
  getPOStatusInfo,
} from '../lib/formatters';
import type { AnalyticsData, PartnerOption, ReportSummaryData } from '../types/report';
import type { PurchaseOrder } from '../types/order';
import type { Payment } from '../types/payment';
import Pagination from '../components/common/Pagination';
import Button from '../components/common/Button';
import StatCard from '../components/common/StatCard';
import { SkeletonCards, SkeletonTable } from '../components/common/Skeleton';
import PageHeader from '../components/common/PageHeader';

interface PaginatedResponse<T> {
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export default function ReportsPage() {
  const { user } = useAuth();
  const { resolvedTheme } = useTheme();
  const isAdmin = user?.role === 'ADMIN';
  const chartGridStroke = resolvedTheme === 'dark' ? '#263429' : '#f1f5f9';
  const chartAxisStroke = resolvedTheme === 'dark' ? '#9fb3a6' : '#94a3b8';

  // Active Tab
  const [activeTab, setActiveTab] = useState<'analytics' | 'orders' | 'payments'>('analytics');

  // Filter State
  const [dateRangePreset, setDateRangePreset] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('');

  // Partner filter options for Admin
  const [restaurants, setRestaurants] = useState<PartnerOption[]>([]);

  // Analytics & Summary State
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null);
  const [summaryData, setSummaryData] = useState<ReportSummaryData | null>(null);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  // Trend Metric View Toggle: 'value' (Rp) or 'count' (PO)
  const [trendMetric, setTrendMetric] = useState<'value' | 'count'>('value');

  // Detailed Orders Tab State
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [ordersLastPage, setOrdersLastPage] = useState(1);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // Detailed Payments Tab State
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [paymentsTotal, setPaymentsTotal] = useState(0);
  const [paymentsLastPage, setPaymentsLastPage] = useState(1);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);

  // Export Loading States
  const [isExportingOrders, setIsExportingOrders] = useState(false);
  const [isExportingPayments, setIsExportingPayments] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Preset Date Range Calculation
  const applyDatePreset = (preset: string) => {
    setDateRangePreset(preset);
    const today = new Date();
    const formatDateStr = (d: Date) => d.toISOString().split('T')[0];

    if (preset === 'today') {
      const todayStr = formatDateStr(today);
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === '7_days') {
      const past = new Date();
      past.setDate(today.getDate() - 7);
      setStartDate(formatDateStr(past));
      setEndDate(formatDateStr(today));
    } else if (preset === '30_days') {
      const past = new Date();
      past.setDate(today.getDate() - 30);
      setStartDate(formatDateStr(past));
      setEndDate(formatDateStr(today));
    } else if (preset === '3_months') {
      const past = new Date();
      past.setMonth(today.getMonth() - 3);
      setStartDate(formatDateStr(past));
      setEndDate(formatDateStr(today));
    } else if (preset === '6_months') {
      const past = new Date();
      past.setMonth(today.getMonth() - 6);
      setStartDate(formatDateStr(past));
      setEndDate(formatDateStr(today));
    } else if (preset === 'this_year') {
      const firstDayOfYear = new Date(today.getFullYear(), 0, 1);
      setStartDate(formatDateStr(firstDayOfYear));
      setEndDate(formatDateStr(today));
    } else if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    }
  };

  useEffect(() => {
    applyDatePreset('all');
  }, []);

  // Fetch partners for Admin filter
  useEffect(() => {
    if (isAdmin) {
      apiClient
        .get('/reports/partners')
        .then((res) => {
          if (res.data.success) {
            setRestaurants(res.data.data.restaurants || []);
          }
        })
        .catch(() => {});
    }
  }, [isAdmin]);

  // Fetch Visual Analytics Data
  const fetchAnalytics = useCallback(async () => {
    setIsLoadingAnalytics(true);
    setAnalyticsError(null);
    try {
      const params: Record<string, string | number> = {};
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      if (isAdmin && selectedRestaurantId) params.restaurant_id = Number(selectedRestaurantId);
      if (isAdmin && selectedSupplierId) params.supplier_id = Number(selectedSupplierId);

      const [analyticsRes, summaryRes] = await Promise.allSettled([
        apiClient.get('/reports/analytics', { params }),
        apiClient.get('/reports/summary', { params }),
      ]);

      if (analyticsRes.status === 'fulfilled' && analyticsRes.value.data?.success) {
        setAnalyticsData(analyticsRes.value.data.data);
      } else if (analyticsRes.status === 'rejected') {
        const reason = analyticsRes.reason as { response?: { data?: { message?: string } }; message?: string };
        setAnalyticsError(
          reason?.response?.data?.message || reason?.message || 'Gagal memuat data analitik laporan.'
        );
      }

      if (summaryRes.status === 'fulfilled' && summaryRes.value.data?.success) {
        setSummaryData(summaryRes.value.data.data);
      } else if (summaryRes.status === 'rejected' && analyticsRes.status === 'fulfilled') {
        const reason = summaryRes.reason as { response?: { data?: { message?: string } }; message?: string };
        setAnalyticsError(
          reason?.response?.data?.message || reason?.message || 'Gagal memuat ringkasan laporan.'
        );
      }
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { message?: string } } };
      setAnalyticsError(
        errObj.response?.data?.message || 'Gagal memuat data analitik laporan.'
      );
    } finally {
      setIsLoadingAnalytics(false);
    }
  }, [startDate, endDate, selectedRestaurantId, selectedSupplierId, isAdmin]);

  // Fetch Orders Report
  const fetchOrders = useCallback(
    async (p = 1) => {
      setLoadingOrders(true);
      setOrdersError(null);
      try {
        const params: Record<string, string | number> = {
          page: p,
          per_page: 15,
        };
        if (startDate) params.start_date = startDate;
        if (endDate) params.end_date = endDate;
        if (orderStatusFilter) params.status = orderStatusFilter;
        if (isAdmin && selectedRestaurantId) params.restaurant_id = Number(selectedRestaurantId);
        if (isAdmin && selectedSupplierId) params.supplier_id = Number(selectedSupplierId);

        const res = await apiClient.get<PaginatedResponse<PurchaseOrder>>('/reports/orders', {
          params,
        });

        setOrders(res.data.data || []);
        setOrdersPage(res.data.meta.current_page);
        setOrdersLastPage(res.data.meta.last_page);
        setOrdersTotal(res.data.meta.total);
      } catch (err: unknown) {
        const errObj = err as { response?: { data?: { message?: string } } };
        setOrdersError(errObj.response?.data?.message || 'Gagal memuat daftar pesanan.');
      } finally {
        setLoadingOrders(false);
      }
    },
    [startDate, endDate, orderStatusFilter, selectedRestaurantId, selectedSupplierId, isAdmin]
  );

  // Fetch Payments Report
  const fetchPayments = useCallback(
    async (p = 1) => {
      setLoadingPayments(true);
      setPaymentsError(null);
      try {
        const params: Record<string, string | number> = {
          page: p,
          per_page: 15,
        };
        if (startDate) params.start_date = startDate;
        if (endDate) params.end_date = endDate;
        if (paymentStatusFilter) params.status = paymentStatusFilter;
        if (isAdmin && selectedRestaurantId) params.restaurant_id = Number(selectedRestaurantId);
        if (isAdmin && selectedSupplierId) params.supplier_id = Number(selectedSupplierId);

        const res = await apiClient.get<PaginatedResponse<Payment>>('/reports/payments', {
          params,
        });

        setPayments(res.data.data || []);
        setPaymentsPage(res.data.meta.current_page);
        setPaymentsLastPage(res.data.meta.last_page);
        setPaymentsTotal(res.data.meta.total);
      } catch (err: unknown) {
        const errObj = err as { response?: { data?: { message?: string } } };
        setPaymentsError(errObj.response?.data?.message || 'Gagal memuat daftar pembayaran.');
      } finally {
        setLoadingPayments(false);
      }
    },
    [startDate, endDate, paymentStatusFilter, selectedRestaurantId, selectedSupplierId, isAdmin]
  );

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    if (activeTab === 'orders') {
      fetchOrders(1);
    } else if (activeTab === 'payments') {
      fetchPayments(1);
    }
  }, [activeTab, fetchOrders, fetchPayments]);

  const handleApplyFilter = () => {
    fetchAnalytics();
    if (activeTab === 'orders') fetchOrders(1);
    if (activeTab === 'payments') fetchPayments(1);
  };

  const handleResetFilter = () => {
    applyDatePreset('all');
    setSelectedRestaurantId('');
    setSelectedSupplierId('');
    setOrderStatusFilter('');
    setPaymentStatusFilter('');
  };

  const handleExportOrdersExcel = async () => {
    try {
      setIsExportingOrders(true);
      setExportError(null);
      const params: Record<string, string | number> = {};
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      if (orderStatusFilter) params.status = orderStatusFilter;
      if (isAdmin && selectedRestaurantId) params.restaurant_id = Number(selectedRestaurantId);
      if (isAdmin && selectedSupplierId) params.supplier_id = Number(selectedSupplierId);

      await downloadExportFile(
        '/reports/orders/excel',
        `Laporan_Pesanan_${new Date().toISOString().slice(0, 10)}.xlsx`,
        params
      );
    } catch (err: any) {
      setExportError(err.response?.data?.message || 'Gagal mengekspor laporan pesanan ke Excel.');
    } finally {
      setIsExportingOrders(false);
    }
  };

  const handleExportPaymentsExcel = async () => {
    try {
      setIsExportingPayments(true);
      setExportError(null);
      const params: Record<string, string | number> = {};
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      if (paymentStatusFilter) params.status = paymentStatusFilter;
      if (isAdmin && selectedRestaurantId) params.restaurant_id = Number(selectedRestaurantId);
      if (isAdmin && selectedSupplierId) params.supplier_id = Number(selectedSupplierId);

      await downloadExportFile(
        '/reports/payments/excel',
        `Laporan_Pembayaran_${new Date().toISOString().slice(0, 10)}.xlsx`,
        params
      );
    } catch (err: any) {
      setExportError(err.response?.data?.message || 'Gagal mengekspor laporan pembayaran ke Excel.');
    } finally {
      setIsExportingPayments(false);
    }
  };

  const kpi = analyticsData?.kpi;

  return (
    <div className="sf-page">
      {/* ── Page Header ────────────────────────────────────────── */}
      <PageHeader
        title="Dashboard Laporan & Analitik"
        subtitle="Visualisasi analitik performa pengadaan, tren transaksi komoditas, dan kesehatan keuangan rantai pasok."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={15} className={isLoadingAnalytics ? 'sf-spin' : ''} />}
              loading={isLoadingAnalytics}
              loadingText="Memproses..."
              onClick={handleApplyFilter}
              title="Segarkan data laporan"
            >
              Segarkan
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<FileSpreadsheet size={15} />}
              loading={isExportingOrders}
              loadingText="Memproses..."
              onClick={handleExportOrdersExcel}
              title="Download Laporan Pesanan format Excel"
            >
              Ekspor PO
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<CreditCard size={15} />}
              loading={isExportingPayments}
              loadingText="Memproses..."
              onClick={handleExportPaymentsExcel}
              title="Download Laporan Pembayaran format Excel"
            >
              Ekspor Bayar
            </Button>
          </>
        }
      />

      {/* ── Filter Toolbar ─────────────────────────────────────── */}
      <div className="sf-toolbar" style={{ flexWrap: 'wrap', gap: 12 }}>
        {/* Preset Periode Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--sf-text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <Calendar size={14} /> Periode:
          </span>

          {[
            { id: 'all', label: 'Semua' },
            { id: 'today', label: 'Hari Ini' },
            { id: '7_days', label: '7 Hari' },
            { id: '30_days', label: '30 Hari' },
            { id: '3_months', label: '3 Bulan' },
            { id: 'this_year', label: 'Tahun Ini' },
            { id: 'custom', label: 'Kustom' },
          ].map((preset) => (
            <Button
              key={preset.id}
              variant={dateRangePreset === preset.id ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => applyDatePreset(preset.id)}
            >
              {preset.label}
            </Button>
          ))}
        </div>

        {/* Custom Date Range Picker */}
        {dateRangePreset === 'custom' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="date"
              className="sf-form-input"
              style={{ width: 150, minHeight: 36, height: 36, fontSize: 13 }}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              title="Tanggal Mulai"
            />
            <span style={{ color: 'var(--sf-text-muted)' }}>—</span>
            <input
              type="date"
              className="sf-form-input"
              style={{ width: 150, minHeight: 36, height: 36, fontSize: 13 }}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              title="Tanggal Selesai"
            />
          </div>
        )}

        {/* Partner Filters (Admin only) */}
        {isAdmin && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              className="sf-select"
              style={{ height: 36, fontSize: 13 }}
              value={selectedRestaurantId}
              onChange={(e) => setSelectedRestaurantId(e.target.value)}
              title="Filter Mitra Restoran"
            >
              <option value="">Semua Mitra Pelanggan</option>
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <Button
            variant="primary"
            size="sm"
            icon={<Filter size={13} />}
            loading={isLoadingAnalytics}
            loadingText="Memproses..."
            onClick={handleApplyFilter}
          >
            Terapkan
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleResetFilter}
          >
            Reset
          </Button>
        </div>
      </div>

      {/* ── Main Tab Navigation ────────────────────────────────── */}
      <div className="sf-tabs">
        <button
          type="button"
          className={`sf-tab-btn ${activeTab === 'analytics' ? 'sf-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('analytics')}
        >
          <BarChart3 size={15} />
          <span>Dashboard Analitik &amp; Grafik</span>
        </button>

        <button
          type="button"
          className={`sf-tab-btn ${activeTab === 'orders' ? 'sf-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('orders')}
        >
          <ShoppingCart size={15} />
          <span>Daftar Pesanan ({ordersTotal || kpi?.total_orders || summaryData?.orders?.total_count || 0})</span>
        </button>

        <button
          type="button"
          className={`sf-tab-btn ${activeTab === 'payments' ? 'sf-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('payments')}
        >
          <CreditCard size={15} />
          <span>Daftar Pembayaran</span>
        </button>
      </div>

      {/* Error notification */}
      {(analyticsError || exportError) && (
        <div className="sf-alert-card sf-alert-card--error" role="alert" style={{ marginBottom: 20 }}>
          <div className="sf-alert-card__content">
            <div className="sf-alert-card__title">Perhatian</div>
            <div className="sf-alert-card__message">{analyticsError || exportError}</div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          TAB 1: DASHBOARD ANALITIK & GRAFIK INTERAKTIF
         ══════════════════════════════════════════════════════════ */}
      {activeTab === 'analytics' && (
        <>
          {isLoadingAnalytics && !analyticsData ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <SkeletonCards cards={4} />
              <SkeletonTable rows={5} />
            </div>
          ) : (
            <>
              {/* ── 1. Dashboard Ringkasan: 8 Kartu Statistik (StatCard) ──────── */}
              <div className="sf-analytics-grid-4">
                <StatCard
                  variant="emerald"
                  label="Total Purchase Order"
                  value={kpi ? kpi.total_orders : 0}
                  pill="Tercatat"
                  caption="Transaksi pengadaan tercatat"
                  icon={<ShoppingCart size={18} />}
                />

                <StatCard
                  variant="hero"
                  label="Total Nilai Pengadaan"
                  value={kpi ? formatCompactCurrency(kpi.total_procurement_value) : 'Rp 0'}
                  pill="Nilai PO"
                  caption={kpi ? formatCurrency(kpi.total_procurement_value) : 'Rp 0'}
                  icon={<TrendingUp size={18} />}
                />

                <StatCard
                  variant="emerald"
                  label="Total Pengeluaran"
                  value={kpi ? formatCompactCurrency(kpi.total_spend) : 'Rp 0'}
                  pill="Lunas"
                  caption="Pembayaran berstatus Lunas"
                  icon={<DollarSign size={18} />}
                />

                <StatCard
                  variant="orange"
                  label="Total Mitra Pelanggan"
                  value={kpi ? (kpi.total_restaurants ?? restaurants.length ?? 0) : 0}
                  pill="Aktif"
                  caption="Restoran & kafe aktif"
                  icon={<Store size={18} />}
                />

                <StatCard
                  variant="purple"
                  label="Total Produk Katalog"
                  value={kpi ? kpi.total_products : 0}
                  pill="SKU Aktif"
                  caption="Komoditas aktif di platform"
                  icon={<Package size={18} />}
                />

                <StatCard
                  variant="amber"
                  label="Menunggu Persetujuan"
                  value={kpi ? kpi.pending_approval_orders : 0}
                  pill="SUBMITTED"
                  caption="Perlu konfirmasi Admin"
                  icon={<Clock size={18} />}
                />

                <StatCard
                  variant="emerald"
                  label="Jumlah PO Selesai"
                  value={kpi ? kpi.completed_orders : 0}
                  pill="Selesai"
                  caption="Barang diterima & selesai"
                  icon={<CheckCircle2 size={18} />}
                />

                <StatCard
                  variant="rose"
                  label="Jumlah PO Dibatalkan"
                  value={kpi ? kpi.cancelled_orders : 0}
                  pill="Batal/Tolak"
                  caption="Dibatalkan atau ditolak"
                  icon={<XCircle size={18} />}
                />
              </div>

          {/* ── 2 & 3. Row 1 Charts: Tren Pengadaan + Status PO ─── */}
          <div className="sf-analytics-grid-2">
            {/* Grafik 1: Tren Pengadaan */}
            <div className="sf-analytics-card">
              <div className="sf-analytics-card__header">
                <div className="sf-analytics-card__title-group">
                  <h3 className="sf-analytics-card__title">
                    <TrendingUp size={16} color="#1d4f91" />
                    Tren Pengadaan Berdasarkan Periode
                  </h3>
                  <p className="sf-analytics-card__subtitle">
                    Pergerakan nilai transaksi belanja dan penyelesaian pesanan komoditas.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className={`sf-btn sf-btn--sm ${trendMetric === 'value' ? 'sf-btn-primary' : 'sf-btn--secondary'}`}
                    onClick={() => setTrendMetric('value')}
                    style={{ fontSize: 11, padding: '2px 8px' }}
                  >
                    Nilai (Rp)
                  </button>
                  <button
                    type="button"
                    className={`sf-btn sf-btn--sm ${trendMetric === 'count' ? 'sf-btn-primary' : 'sf-btn--secondary'}`}
                    onClick={() => setTrendMetric('count')}
                    style={{ fontSize: 11, padding: '2px 8px' }}
                  >
                    Jumlah PO
                  </button>
                </div>
              </div>

              <div className="sf-analytics-card__body">
                {analyticsData?.trends && analyticsData.trends.length > 0 ? (
                  <ResponsiveContainer width="100%" height={290}>
                    {trendMetric === 'value' ? (
                      <AreaChart data={analyticsData.trends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorProcurement" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#1d4f91" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="#1d4f91" stopOpacity={0.0} />
                          </linearGradient>
                          <linearGradient id="colorCompleted" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                        <XAxis dataKey="display_date" stroke={chartAxisStroke} tick={{ fontSize: 11 }} />
                        <YAxis stroke={chartAxisStroke} tickFormatter={(v) => formatCompactCurrency(v)} tick={{ fontSize: 11 }} />
                        <Tooltip
                          content={({ active, payload, label }) => {
                            if (active && payload && payload.length) {
                              return (
                                <div className="sf-chart-tooltip">
                                  <div className="sf-chart-tooltip__label">Tanggal: {label}</div>
                                  <div className="sf-chart-tooltip__row" style={{ color: '#1d4f91' }}>
                                    <span>Nilai Pengadaan:</span>
                                    <strong>{formatCurrency(payload[0]?.value as number)}</strong>
                                  </div>
                                  <div className="sf-chart-tooltip__row" style={{ color: '#10b981' }}>
                                    <span>Nilai Selesai:</span>
                                    <strong>{formatCurrency(payload[1]?.value as number)}</strong>
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                        <Area type="monotone" dataKey="procurement_value" stroke="#1d4f91" strokeWidth={2} fillOpacity={1} fill="url(#colorProcurement)" name="Nilai Diajukan" />
                        <Area type="monotone" dataKey="completed_value" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorCompleted)" name="Nilai Selesai" />
                      </AreaChart>
                    ) : (
                      <BarChart data={analyticsData.trends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                        <XAxis dataKey="display_date" stroke={chartAxisStroke} tick={{ fontSize: 11 }} />
                        <YAxis stroke={chartAxisStroke} tick={{ fontSize: 11 }} allowDecimals={false} />
                        <Tooltip
                          content={({ active, payload, label }) => {
                            if (active && payload && payload.length) {
                              return (
                                <div className="sf-chart-tooltip">
                                  <div className="sf-chart-tooltip__label">Tanggal: {label}</div>
                                  <div className="sf-chart-tooltip__row" style={{ color: '#1d4f91' }}>
                                    <span>Frekuensi PO:</span>
                                    <strong>{payload[0]?.value} Pesanan</strong>
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Bar dataKey="order_count" fill="#1d4f91" radius={[4, 4, 0, 0]} name="Jumlah Pesanan PO" />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                ) : (
                  <div className="sf-chart-empty">
                    <BarChart3 size={32} opacity={0.3} />
                    <span>Tidak ada data transaksi pada rentang periode ini.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Grafik 2: Distribusi Status PO */}
            <div className="sf-analytics-card">
              <div className="sf-analytics-card__header">
                <div className="sf-analytics-card__title-group">
                  <h3 className="sf-analytics-card__title">
                    <PieChartIcon size={16} color="#d97706" />
                    Distribusi Status Purchase Order
                  </h3>
                  <p className="sf-analytics-card__subtitle">
                    Proporsi status aktual seluruh pesanan yang terdaftar di platform.
                  </p>
                </div>
              </div>

              <div className="sf-analytics-card__body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {analyticsData?.status_distribution && analyticsData.status_distribution.length > 0 ? (
                  <ResponsiveContainer width="100%" height={290}>
                    <PieChart>
                      <Pie
                        data={analyticsData.status_distribution}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={65}
                        outerRadius={95}
                        paddingAngle={3}
                      >
                        {analyticsData.status_distribution.map((entry) => (
                          <Cell key={entry.status} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
                        ))}
                      </Pie>
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div className="sf-chart-tooltip">
                                <div className="sf-chart-tooltip__label" style={{ color: data.color }}>
                                  {data.label}
                                </div>
                                <div className="sf-chart-tooltip__row">
                                  <span>Jumlah PO:</span>
                                  <strong>{data.count}</strong>
                                </div>
                                <div className="sf-chart-tooltip__row">
                                  <span>Persentase:</span>
                                  <strong>{data.percentage}%</strong>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Legend
                        layout="horizontal"
                        verticalAlign="bottom"
                        align="center"
                        wrapperStyle={{ fontSize: 11, paddingTop: 10 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="sf-chart-empty">
                    <PieChartIcon size={32} opacity={0.3} />
                    <span>Tidak ada data status pesanan tersedia.</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── 4 & 5. Row 2 Charts: Performa Supplier + Stok Kategori ─── */}
          <div className="sf-analytics-grid-2">
            {/* Grafik 3: Performa Supplier (Horizontal Bar Chart) */}
            <div className="sf-analytics-card">
              <div className="sf-analytics-card__header">
                <div className="sf-analytics-card__title-group">
                  <h3 className="sf-analytics-card__title">
                    <Truck size={16} color="#0284c7" />
                    Performa Mitra Supplier (Nilai Transaksi)
                  </h3>
                  <p className="sf-analytics-card__subtitle">
                    Peringkat supplier berdasarkan total omset dan frekuensi PO yang ditangani.
                  </p>
                </div>
              </div>

              <div className="sf-analytics-card__body">
                {analyticsData?.supplier_performance && analyticsData.supplier_performance.length > 0 ? (
                  <ResponsiveContainer width="100%" height={290}>
                    <BarChart
                      layout="vertical"
                      data={analyticsData.supplier_performance}
                      margin={{ top: 10, right: 20, left: 20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                      <XAxis type="number" stroke={chartAxisStroke} tickFormatter={(v) => formatCompactCurrency(v)} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="name" stroke="#475569" width={120} tick={{ fontSize: 11 }} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div className="sf-chart-tooltip">
                                <div className="sf-chart-tooltip__label">{data.name} ({data.code})</div>
                                <div className="sf-chart-tooltip__row" style={{ color: '#1d4f91' }}>
                                  <span>Total Transaksi:</span>
                                  <strong>{formatCurrency(data.total_amount)}</strong>
                                </div>
                                <div className="sf-chart-tooltip__row">
                                  <span>Jumlah PO:</span>
                                  <strong>{data.po_count} Transaksi</strong>
                                </div>
                                <div className="sf-chart-tooltip__row">
                                  <span>Rata-rata per PO:</span>
                                  <strong>{formatCurrency(data.avg_order_value)}</strong>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="total_amount" fill="#1d4f91" radius={[0, 4, 4, 0]} name="Nilai Belanja (Rp)" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="sf-chart-empty">
                    <Truck size={32} opacity={0.3} />
                    <span>Tidak ada data transaksi supplier pada filter yang dipilih.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Grafik 4: Distribusi Stok Berdasarkan Kategori */}
            <div className="sf-analytics-card">
              <div className="sf-analytics-card__header">
                <div className="sf-analytics-card__title-group">
                  <h3 className="sf-analytics-card__title">
                    <Layers size={16} color="#059669" />
                    Distribusi Stok Inventori per Kategori
                  </h3>
                  <p className="sf-analytics-card__subtitle">
                    Volume ketersediaan komoditas pangan yang siap dipasok mitra gudang.
                  </p>
                </div>
              </div>

              <div className="sf-analytics-card__body">
                {analyticsData?.inventory_analytics?.category_stock && analyticsData.inventory_analytics.category_stock.length > 0 ? (
                  <ResponsiveContainer width="100%" height={290}>
                    <BarChart
                      data={analyticsData.inventory_analytics.category_stock}
                      margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                      <XAxis dataKey="name" stroke={chartAxisStroke} tick={{ fontSize: 11 }} />
                      <YAxis stroke={chartAxisStroke} tick={{ fontSize: 11 }} />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div className="sf-chart-tooltip">
                                <div className="sf-chart-tooltip__label">Kategori: {label}</div>
                                <div className="sf-chart-tooltip__row" style={{ color: '#0284c7' }}>
                                  <span>Total Stok Fisik:</span>
                                  <strong>{formatQuantity(data.total_stock)} Unit</strong>
                                </div>
                                <div className="sf-chart-tooltip__row">
                                  <span>Jumlah SKU:</span>
                                  <strong>{data.product_count} Produk</strong>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="total_stock" fill="#0284c7" radius={[4, 4, 0, 0]} name="Volume Stok (Unit)" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="sf-chart-empty">
                    <Layers size={32} opacity={0.3} />
                    <span>Tidak ada data stok kategori ditemukan.</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── 6. Row 3 Charts: Komoditas Terbanyak Dipesan (Qty & Nilai) ─── */}
          <div className="sf-analytics-grid-2">
            {/* Grafik 5: Komoditas Terbanyak Dipesan (Kuantitas) */}
            <div className="sf-analytics-card">
              <div className="sf-analytics-card__header">
                <div className="sf-analytics-card__title-group">
                  <h3 className="sf-analytics-card__title">
                    <Package size={16} color="#16a34a" />
                    Komoditas Paling Banyak Dipesan (Volume)
                  </h3>
                  <p className="sf-analytics-card__subtitle">
                    Komoditas dengan kuantitas pesanan tertinggi oleh jaringan restoran.
                  </p>
                </div>
              </div>

              <div className="sf-analytics-card__body">
                {analyticsData?.commodity_analytics?.top_by_quantity && analyticsData.commodity_analytics.top_by_quantity.length > 0 ? (
                  <ResponsiveContainer width="100%" height={290}>
                    <BarChart
                      data={analyticsData.commodity_analytics.top_by_quantity}
                      margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                      <XAxis dataKey="name" stroke={chartAxisStroke} tick={{ fontSize: 11 }} />
                      <YAxis stroke={chartAxisStroke} tick={{ fontSize: 11 }} />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div className="sf-chart-tooltip">
                                <div className="sf-chart-tooltip__label">{label}</div>
                                <div className="sf-chart-tooltip__row" style={{ color: '#16a34a' }}>
                                  <span>Total Dipesan:</span>
                                  <strong>{formatQuantity(data.total_quantity)} {data.unit}</strong>
                                </div>
                                <div className="sf-chart-tooltip__row">
                                  <span>Total Nilai Belanja:</span>
                                  <strong>{formatCurrency(data.total_value)}</strong>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="total_quantity" fill="#16a34a" radius={[4, 4, 0, 0]} name="Kuantitas Dipesan" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="sf-chart-empty">
                    <Package size={32} opacity={0.3} />
                    <span>Tidak ada data pesanan komoditas pada periode ini.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Grafik 6: Komoditas Nilai Pembelian Terbesar (Nominal) */}
            <div className="sf-analytics-card">
              <div className="sf-analytics-card__header">
                <div className="sf-analytics-card__title-group">
                  <h3 className="sf-analytics-card__title">
                    <DollarSign size={16} color="#d97706" />
                    Komoditas dengan Nilai Pembelian Terbesar
                  </h3>
                  <p className="sf-analytics-card__subtitle">
                    Komoditas yang menyerap anggaran belanja pengadaan paling signifikan.
                  </p>
                </div>
              </div>

              <div className="sf-analytics-card__body">
                {analyticsData?.commodity_analytics?.top_by_value && analyticsData.commodity_analytics.top_by_value.length > 0 ? (
                  <ResponsiveContainer width="100%" height={290}>
                    <BarChart
                      data={analyticsData.commodity_analytics.top_by_value}
                      margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                      <XAxis dataKey="name" stroke={chartAxisStroke} tick={{ fontSize: 11 }} />
                      <YAxis stroke={chartAxisStroke} tickFormatter={(v) => formatCompactCurrency(v)} tick={{ fontSize: 11 }} />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div className="sf-chart-tooltip">
                                <div className="sf-chart-tooltip__label">{label}</div>
                                <div className="sf-chart-tooltip__row" style={{ color: '#d97706' }}>
                                  <span>Nilai Pembelian:</span>
                                  <strong>{formatCurrency(data.total_value)}</strong>
                                </div>
                                <div className="sf-chart-tooltip__row">
                                  <span>Kuantitas:</span>
                                  <strong>{formatQuantity(data.total_quantity)} {data.unit}</strong>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="total_value" fill="#d97706" radius={[4, 4, 0, 0]} name="Total Belanja (Rp)" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="sf-chart-empty">
                    <DollarSign size={32} opacity={0.3} />
                    <span>Tidak ada data nilai belanja komoditas pada periode ini.</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── 7. Tabel Pendukung: Transaksi PO Terbaru & Stok Kritis ─── */}
          <div className="sf-analytics-grid-2">
            {/* Tabel 1: Riwayat Transaksi PO Terbaru */}
            <div className="sf-table-card">
              <div className="sf-table-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--sf-border-light)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Riwayat Transaksi PO Terbaru</h3>
                    <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--sf-text-muted)' }}>
                      Pesanan bahan baku yang baru saja dibuat atau diperbarui.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="sf-btn sf-btn--secondary sf-btn--sm"
                    onClick={() => setActiveTab('orders')}
                    style={{ fontSize: 12 }}
                  >
                    <span>Lihat Semua</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>

              <div className="sf-table-wrapper">
                <table className="sf-table">
                  <thead>
                    <tr>
                      <th>Nomor PO</th>
                      <th>Tanggal</th>
                      <th>Supplier</th>
                      <th style={{ textAlign: 'right' }}>Total Nilai</th>
                      <th style={{ textAlign: 'center' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyticsData?.recent_orders && analyticsData.recent_orders.length > 0 ? (
                      analyticsData.recent_orders.map((po) => {
                        const statusInfo = getPOStatusInfo(po.status);
                        return (
                          <tr key={po.id}>
                            <td className="sf-table-sku" style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                              {po.po_number}
                            </td>
                            <td style={{ fontSize: 12 }}>{formatDate(po.order_date)}</td>
                            <td style={{ fontSize: 12 }}>{po.supplier_name}</td>
                            <td className="sf-table-amount" style={{ textAlign: 'right' }}>
                              {formatCurrency(po.total_amount)}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`sf-badge sf-badge--${statusInfo.variant}`}>
                                {statusInfo.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '32px 0', color: 'var(--sf-text-muted)' }}>
                          Belum ada transaksi pesanan terbaru.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tabel 2: Produk Inventori Stok Kritis / Menipis */}
            <div className="sf-table-card">
              <div className="sf-table-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--sf-border-light)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, color: '#dc2626' }}>
                      <AlertTriangle size={16} />
                      Produk Inventori Stok Kritis &amp; Menipis
                    </h3>
                    <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--sf-text-muted)' }}>
                      Komoditas dengan sisa stok di bawah ambang minimum gudang.
                    </p>
                  </div>
                </div>
              </div>

              <div className="sf-table-wrapper">
                <table className="sf-table">
                  <thead>
                    <tr>
                      <th>SKU</th>
                      <th>Komoditas</th>
                      <th>Supplier</th>
                      <th style={{ textAlign: 'right' }}>Stok Tersedia</th>
                      <th style={{ textAlign: 'right' }}>Min. Stok</th>
                      <th style={{ textAlign: 'center' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyticsData?.inventory_analytics?.critical_stock && analyticsData.inventory_analytics.critical_stock.length > 0 ? (
                      analyticsData.inventory_analytics.critical_stock.map((item) => (
                        <tr key={item.id}>
                          <td className="sf-table-sku" style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                            {item.sku}
                          </td>
                          <td style={{ fontWeight: 500, fontSize: 12.5 }}>{item.name}</td>
                          <td style={{ fontSize: 12, color: 'var(--sf-text-secondary)' }}>{item.supplier_name}</td>
                          <td className="sf-table-num" style={{ textAlign: 'right', fontWeight: 700, color: item.status === 'OUT_OF_STOCK' ? '#dc2626' : '#d97706' }}>
                            {formatQuantity(item.available_stock)} {item.unit}
                          </td>
                          <td className="sf-table-num" style={{ textAlign: 'right', color: 'var(--sf-text-muted)' }}>
                            {formatQuantity(item.minimum_stock)} {item.unit}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`sf-badge ${item.status === 'OUT_OF_STOCK' ? 'sf-badge--danger' : 'sf-badge--warning'}`}>
                              {item.status === 'OUT_OF_STOCK' ? 'Habis' : 'Menipis'}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '32px 0', color: '#16a34a' }}>
                          <CheckCircle2 size={18} style={{ display: 'inline', marginRight: 6, verticalAlign: 'text-bottom' }} />
                          Seluruh stok komoditas aman dan berada di atas ambang minimum.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
            </>
          )}
        </>
      )}

      {/* ══════════════════════════════════════════════════════════
          TAB 2: DAFTAR PESANAN PURCHASE ORDER
         ══════════════════════════════════════════════════════════ */}
      {activeTab === 'orders' && (
        <div className="sf-table-card">
          <div className="sf-table-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--sf-border-light)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Daftar Purchase Order Lengkap</h3>
                <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--sf-text-muted)' }}>
                  Total {ordersTotal} pesanan tercatat pada filter saat ini.
                </p>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select
                  className="sf-select"
                  value={orderStatusFilter}
                  onChange={(e) => {
                    setOrderStatusFilter(e.target.value);
                    fetchOrders(1);
                  }}
                  style={{ height: 34, fontSize: 13 }}
                >
                  <option value="">Semua Status PO</option>
                  <option value="DRAFT">Draf</option>
                  <option value="SUBMITTED">Menunggu Persetujuan</option>
                  <option value="CONFIRMED">Disetujui</option>
                  <option value="PROCESSING">Diproses</option>
                  <option value="SHIPPED">Dikirim</option>
                  <option value="RECEIVED">Diterima</option>
                  <option value="COMPLETED">Selesai</option>
                  <option value="CANCELLED">Dibatalkan</option>
                </select>

                <Button
                  variant="primary"
                  size="sm"
                  icon={<FileSpreadsheet size={13} />}
                  loading={isExportingOrders}
                  loadingText="Memproses..."
                  onClick={handleExportOrdersExcel}
                >
                  Ekspor Excel
                </Button>
              </div>
            </div>
          </div>

          {ordersError && (
            <div className="sf-alert-card sf-alert-card--error" role="alert" style={{ margin: 16 }}>
              <div className="sf-alert-card__content">
                <div className="sf-alert-card__title">Gagal Memuat Pesanan</div>
                <div className="sf-alert-card__message">{ordersError}</div>
              </div>
            </div>
          )}

          <div className="sf-table-wrapper">
            <table className="sf-table">
              <thead>
                <tr>
                  <th>Nomor PO</th>
                  <th>Tanggal</th>
                  {isAdmin && <th>Restoran</th>}
                  <th>Supplier</th>
                  <th style={{ textAlign: 'center' }}>Jumlah Item</th>
                  <th style={{ textAlign: 'right' }}>Total Belanja</th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {loadingOrders ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '48px 0' }}>
                      <div className="sf-loading-spinner" style={{ margin: '0 auto 10px' }} />
                      <span>Memuat data laporan pesanan...</span>
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '48px 0', color: 'var(--sf-text-muted)' }}>
                      Tidak ada data pesanan pada kriteria filter ini.
                    </td>
                  </tr>
                ) : (
                  orders.map((po) => {
                    const statusInfo = getPOStatusInfo(po.status);
                    return (
                      <tr key={po.id}>
                        <td className="sf-table-sku" style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                          {po.po_number}
                        </td>
                        <td style={{ fontSize: 12 }}>{formatDate(po.order_date)}</td>
                        {isAdmin && (
                          <td style={{ fontSize: 12, fontWeight: 500 }}>
                            {po.restaurant_name || (po as any).restaurant?.name || '—'}
                          </td>
                        )}
                        <td style={{ fontSize: 12 }}>
                          {po.supplier_name || (po as any).supplier?.name || '—'}
                        </td>
                        <td style={{ textAlign: 'center', fontSize: 12 }}>
                          {po.items?.length || 0} item
                        </td>
                        <td className="sf-table-amount" style={{ textAlign: 'right', fontWeight: 600 }}>
                          {formatCurrency(po.total_amount)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`sf-badge sf-badge--${statusInfo.variant}`}>
                            {statusInfo.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {ordersLastPage > 1 && (
            <div style={{ padding: '12px 16px', borderTop: '1px solid var(--sf-border-light)' }}>
              <Pagination
                meta={{
                  current_page: ordersPage,
                  last_page: ordersLastPage,
                  per_page: 15,
                  total: ordersTotal,
                }}
                onPageChange={(p) => fetchOrders(p)}
                isLoading={loadingOrders}
              />
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          TAB 3: DAFTAR PEMBAYARAN & FINANSIAL
         ══════════════════════════════════════════════════════════ */}
      {activeTab === 'payments' && (
        <div className="sf-table-card">
          <div className="sf-table-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--sf-border-light)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Laporan Pembayaran &amp; Rekonsiliasi</h3>
                <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--sf-text-muted)' }}>
                  Total {paymentsTotal} transaksi pembayaran tercatat.
                </p>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select
                  className="sf-select"
                  value={paymentStatusFilter}
                  onChange={(e) => {
                    setPaymentStatusFilter(e.target.value);
                    fetchPayments(1);
                  }}
                  style={{ height: 34, fontSize: 13 }}
                >
                  <option value="">Semua Status Bayar</option>
                  <option value="PAID">Lunas</option>
                  <option value="PENDING_VERIFICATION">Menunggu Verifikasi</option>
                  <option value="REJECTED">Ditolak</option>
                </select>

                <Button
                  variant="primary"
                  size="sm"
                  icon={<FileSpreadsheet size={13} />}
                  loading={isExportingPayments}
                  loadingText="Memproses..."
                  onClick={handleExportPaymentsExcel}
                >
                  Ekspor Excel
                </Button>
              </div>
            </div>
          </div>

          {paymentsError && (
            <div className="sf-alert-card sf-alert-card--error" role="alert" style={{ margin: 16 }}>
              <div className="sf-alert-card__content">
                <div className="sf-alert-card__title">Gagal Memuat Pembayaran</div>
                <div className="sf-alert-card__message">{paymentsError}</div>
              </div>
            </div>
          )}

          <div className="sf-table-wrapper">
            <table className="sf-table">
              <thead>
                <tr>
                  <th>Nomor Pembayaran</th>
                  <th>Nomor PO</th>
                  <th>Tanggal Bayar</th>
                  <th>Metode</th>
                  <th style={{ textAlign: 'right' }}>Nominal Dibayar</th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {loadingPayments ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '48px 0' }}>
                      <div className="sf-loading-spinner" style={{ margin: '0 auto 10px' }} />
                      <span>Memuat data laporan pembayaran...</span>
                    </td>
                  </tr>
                ) : payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '48px 0', color: 'var(--sf-text-muted)' }}>
                      Tidak ada catatan pembayaran pada kriteria filter ini.
                    </td>
                  </tr>
                ) : (
                  payments.map((pmt) => {
                    const statusInfo = getPaymentStatusInfo(pmt.status);
                    return (
                      <tr key={pmt.id}>
                        <td className="sf-table-sku" style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                          {pmt.payment_number}
                        </td>
                        <td style={{ fontSize: 12, fontFamily: 'monospace' }}>
                          {pmt.po_number || (pmt as any).purchase_order?.po_number || '—'}
                        </td>
                        <td style={{ fontSize: 12 }}>{formatDate(pmt.payment_date)}</td>
                        <td style={{ fontSize: 12 }}>
                          {getPaymentMethodLabel(pmt.payment_method)}
                        </td>
                        <td className="sf-table-amount" style={{ textAlign: 'right', fontWeight: 600 }}>
                          {formatCurrency(pmt.amount_paid)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`sf-badge sf-badge--${statusInfo.variant}`}>
                            {statusInfo.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {paymentsLastPage > 1 && (
            <div style={{ padding: '12px 16px', borderTop: '1px solid var(--sf-border-light)' }}>
              <Pagination
                meta={{
                  current_page: paymentsPage,
                  last_page: paymentsLastPage,
                  per_page: 15,
                  total: paymentsTotal,
                }}
                onPageChange={(p) => fetchPayments(p)}
                isLoading={loadingPayments}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
