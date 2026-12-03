/**
 * Report types for SupplyFlow Step 9.
 */

export interface OrdersSummary {
  total_count: number;
  total_amount: number;
  average_amount: number;
  by_status: Record<string, number>;
}

export interface FulfillmentSummary {
  total_shipments: number;
  by_status: {
    PREPARING: number;
    IN_TRANSIT: number;
    ARRIVED: number;
  };
  completed_rate: number;
}

export interface GoodsReceiptSummary {
  total_receipts: number;
  good_condition_count: number;
  issues_condition_count: number;
  total_good_qty: number;
  total_damaged_qty: number;
  total_missing_qty: number;
  good_quality_rate: number;
}

export interface FinancialSummary {
  total_billed_amount: number;
  total_paid_amount: number;
  total_pending_amount: number;
  total_rejected_amount: number;
  outstanding_balance: number;
  settlement_rate: number;
}

export interface ReportSummaryData {
  period: {
    start_date?: string | null;
    end_date?: string | null;
  };
  orders: OrdersSummary;
  fulfillment: FulfillmentSummary;
  goods_receipts: GoodsReceiptSummary;
  financial: FinancialSummary;
}

export interface PartnerOption {
  id: number;
  name: string;
  code: string;
  phone_number?: string;
}

export interface AnalyticsData {
  kpi: {
    total_orders: number;
    total_procurement_value: number;
    total_spend: number;
    total_suppliers: number;
    total_restaurants?: number;
    total_products: number;
    pending_approval_orders: number;
    completed_orders: number;
    cancelled_orders: number;
  };
  trends: Array<{
    date: string;
    display_date: string;
    order_count: number;
    procurement_value: number;
    completed_value: number;
  }>;
  status_distribution: Array<{
    status: string;
    label: string;
    count: number;
    percentage: number;
    color: string;
  }>;
  supplier_performance: Array<{
    id: number;
    name: string;
    code: string;
    po_count: number;
    total_amount: number;
    avg_order_value: number;
  }>;
  inventory_analytics: {
    health: {
      in_stock: number;
      low_stock: number;
      out_of_stock: number;
    };
    top_stock: Array<{
      id: number;
      name: string;
      sku: string;
      category_name: string;
      supplier_name: string;
      available_stock: number;
      unit: string;
    }>;
    critical_stock: Array<{
      id: number;
      name: string;
      sku: string;
      category_name: string;
      supplier_name: string;
      available_stock: number;
      minimum_stock: number;
      unit: string;
      status: 'LOW_STOCK' | 'OUT_OF_STOCK';
    }>;
    category_stock: Array<{
      name: string;
      total_stock: number;
      product_count: number;
    }>;
  };
  commodity_analytics: {
    top_by_quantity: Array<{
      name: string;
      unit: string;
      total_quantity: number;
      total_value: number;
      order_occurrences: number;
    }>;
    top_by_value: Array<{
      name: string;
      unit: string;
      total_quantity: number;
      total_value: number;
      order_occurrences: number;
    }>;
    by_category: Array<{
      category: string;
      quantity: number;
      total_value: number;
    }>;
  };
  recent_orders: Array<{
    id: number;
    po_number: string;
    order_date: string;
    restaurant_name: string;
    supplier_name: string;
    total_amount: number;
    status: string;
    items_count: number;
  }>;
}
