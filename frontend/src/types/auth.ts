/**
 * Type definitions for SupplyFlow authentication.
 *
 * NOTE: The backend UserResource returns `role` as a flat string
 * (e.g. "ADMIN") and `role_display` as a separate string field.
 * This matches the actual API response from Laravel.
 */

export type RoleName = 'ADMIN' | 'RESTAURANT';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  /** Flat role name string returned by UserResource, e.g. "ADMIN" */
  role: RoleName;
  /** Human-readable label, e.g. "Administrator Sistem" */
  role_display: string;
  phone_number: string | null;
  avatar_url: string | null;
  is_active: boolean;
  restaurant: {
    id: number;
    name: string;
    code: string;
    address: string;
    phone_number: string;
  } | null;
  created_at: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  data: {
    user: AuthUser;
    token: string;
  };
}

export interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (updatedUser: AuthUser) => void;
}

