/**
 * AuthContext — global authentication state for SupplyFlow.
 *
 * Responsibilities:
 * - Persist token and user to localStorage
 * - Restore auth state on page reload via GET /api/auth/me
 * - Expose login / logout actions
 * - Provide isLoading flag so ProtectedRoute can wait before redirecting
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import apiClient from '../lib/apiClient';
import type {
  AuthContextValue,
  AuthUser,
  LoginCredentials,
} from '../types/auth';

const TOKEN_KEY = 'supplyflow_token';
const USER_KEY = 'supplyflow_user';

const AuthContext = createContext<AuthContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true); // true until restore finishes

  // ── Persist helpers ───────────────────────────────────────────────────────
  const persistAuth = useCallback((newToken: string, newUser: AuthUser) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    localStorage.setItem(USER_KEY, JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  }, []);

  const clearAuth = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const updateUser = useCallback((updatedUser: AuthUser) => {
    localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
    setUser(updatedUser);
  }, []);

  // ── Restore auth on mount ─────────────────────────────────────────────────
  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (!storedToken) {
      setIsLoading(false);
      return;
    }

    // Validate the stored token by fetching current user
    apiClient
      .get<{ success: boolean; data: AuthUser }>('/api/auth/me', {
        headers: { Authorization: `Bearer ${storedToken}` },
      })
      .then(({ data }) => {
        if (data.success && data.data) {
          setToken(storedToken);
          setUser(data.data);
          localStorage.setItem(USER_KEY, JSON.stringify(data.data));
        } else {
          clearAuth();
        }
      })
      .catch(() => {
        // Token invalid / expired — clear everything
        clearAuth();
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [clearAuth]);

  // ── login ─────────────────────────────────────────────────────────────────
  const login = useCallback(
    async (credentials: LoginCredentials) => {
      const { data } = await apiClient.post<{
        success: boolean;
        message: string;
        data: { user: AuthUser; token: string };
      }>('/api/auth/login', credentials);

      if (!data.success) {
        throw new Error(data.message || 'Login gagal.');
      }

      persistAuth(data.data.token, data.data.user);
    },
    [persistAuth],
  );

  // ── logout ────────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    try {
      await apiClient.post('/api/auth/logout');
    } catch {
      // Ignore errors — always clear local state
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  // ── Context value ─────────────────────────────────────────────────────────
  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: !!user && !!token,
      isLoading,
      login,
      logout,
      updateUser,
    }),
    [user, token, isLoading, login, logout, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
