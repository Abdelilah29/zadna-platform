import { create } from 'zustand';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title: string;
  requestId?: string | null;
}

interface ToastStore {
  items: ToastItem[];
  push: (toast: Omit<ToastItem, 'id'>) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  items: [],
  push: (toast) => {
    const id = crypto.randomUUID();
    set((s) => ({ items: [...s.items.slice(-4), { ...toast, id }] }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((s) => ({ items: s.items.filter((item) => item.id !== id) }));
      }, 4500);
    }
  },
  dismiss: (id) => set((s) => ({ items: s.items.filter((item) => item.id !== id) })),
}));
