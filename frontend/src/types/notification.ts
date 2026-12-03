/**
 * Notification types for SupplyFlow Step 9.
 */

export type NotificationType = 'INFO' | 'SUCCESS' | 'WARNING' | 'DANGER';

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: NotificationType;
  action_url?: string | null;
  is_read: boolean;
  created_at?: string;
  created_at_human?: string;
  updated_at?: string;
}
