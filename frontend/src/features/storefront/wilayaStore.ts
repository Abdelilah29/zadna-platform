import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface WilayaState {
  wilayaCode: number;
  pickerOpen: boolean;
  setWilayaCode: (code: number) => void;
  setPickerOpen: (open: boolean) => void;
}

export const useWilayaStore = create<WilayaState>()(
  persist(
    (set) => ({
      wilayaCode: 16,
      pickerOpen: false,
      setWilayaCode: (wilayaCode) => set({ wilayaCode, pickerOpen: false }),
      setPickerOpen: (pickerOpen) => set({ pickerOpen }),
    }),
    {
      name: 'zadna.wilaya.v1',
      partialize: (state) => ({ wilayaCode: state.wilayaCode }),
    },
  ),
);
