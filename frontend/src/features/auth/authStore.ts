import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, UserRole } from '@/api/types';

interface AuthState {
  token: string | null;
  user: User | null;
  setSession: (token: string, user: User) => void;
  setUser: (user: User) => void;
  clearSession: () => void;
}

export const MOBILE_APP_DEMO_EMAIL = 'client.mobile@demo.dz';

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setSession: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      clearSession: () => set({ token: null, user: null }),
    }),
    {
      name: 'zadna.auth.v1',
      partialize: (state) => ({ token: state.token, user: state.user }),
    },
  ),
);

export function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case 'CUSTOMER':
      return '/';
    case 'SUPPLIER':
      return '/supplier';
    case 'LOCAL_MGR':
      return '/warehouse';
    case 'REGIONAL_MGR':
      return '/rdc';
    case 'DELIVERY_AGENT':
      return '/delivery';
    case 'ADMIN':
      return '/admin';
  }
}

export type CustomerNavigationMode = 'mobile-app' | 'web';

export function getCustomerNavigationMode(
  user: Pick<User, 'email' | 'role'> | null,
): CustomerNavigationMode | null {
  if (user?.role !== 'CUSTOMER') return null;
  return user.email.trim().toLowerCase() === MOBILE_APP_DEMO_EMAIL ? 'mobile-app' : 'web';
}
