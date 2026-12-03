/**
 * Activity log types for SupplyFlow Step 9.
 */

export interface ActivityLogItem {
  id: number;
  user_id: number | null;
  user_name?: string | null;
  user_email?: string | null;
  user_role?: string | null;
  action: string;
  action_label?: string;
  subject_type: string;
  subject_name?: string;
  subject_id?: number | null;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at?: string;
  created_at_human?: string;
}
