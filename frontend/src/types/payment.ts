/**
 * Payment types for SupplyFlow Step 8.
 */

export type PaymentStatus = 'UNPAID' | 'PENDING_VERIFICATION' | 'PAID' | 'REJECTED';

export type PaymentMethod = 'BANK_TRANSFER' | 'CASH' | 'E_WALLET';

export interface PaymentProof {
  id: number;
  payment_id: number;
  file_name: string;
  mime_type?: string;
  file_size?: number;
  uploaded_at: string;
  download_url: string;
}

export interface Payment {
  id: number;
  payment_number: string;
  purchase_order_id: number;
  po_number?: string;
  po_status?: string;
  restaurant_id?: number;
  restaurant_name?: string;
  supplier_id?: number;
  supplier_name?: string;
  supplier_bank_name?: string;
  supplier_bank_account_number?: string;
  supplier_bank_account_holder?: string;
  payment_method: PaymentMethod;
  amount_paid: number;
  payment_date: string;
  reference_number?: string | null;
  status: PaymentStatus;
  verified_by_user_id?: number | null;
  verified_by_user_name?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
  notes?: string | null;
  proofs?: PaymentProof[];
  created_at?: string;
  updated_at?: string;
}

export interface UnpaidOrder {
  id: number;
  po_number: string;
  order_date: string;
  po_status: string;
  supplier_id: number;
  supplier_name: string;
  supplier_bank_name?: string;
  supplier_bank_account_number?: string;
  supplier_bank_account_holder?: string;
  total_payable: number;
  total_paid: number;
  total_pending: number;
  remaining_payable: number;
  has_pending_payment: boolean;
}
