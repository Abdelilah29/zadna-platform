import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import fr from './fr.json';
import ar from './ar.json';
import type { SupportedLang } from '@/lib/format';

const STORAGE_KEY = 'zadna.lang';

export function getInitialLang(): SupportedLang {
  if (typeof window === 'undefined') return 'fr';
  const queryLang = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
  if (queryLang === 'ar' || queryLang === 'fr') return queryLang;
  const stored = window.localStorage?.getItem?.(STORAGE_KEY)?.toLowerCase();
  return stored === 'ar' ? 'ar' : 'fr';
}

export function applyDocumentDirection(lang: SupportedLang): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

export function persistLang(lang: SupportedLang): void {
  if (typeof window === 'undefined') return;
  window.localStorage?.setItem?.(STORAGE_KEY, lang);
}

const initialLang = getInitialLang();
applyDocumentDirection(initialLang);

void i18n.use(initReactI18next).init({
  resources: {
    fr: { translation: fr },
    ar: { translation: ar },
  },
  lng: initialLang,
  fallbackLng: 'fr',
  interpolation: {
    escapeValue: false,
  },
});

i18n.on('languageChanged', (lng) => {
  const normalized: SupportedLang = lng.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  applyDocumentDirection(normalized);
  persistLang(normalized);
});

export default i18n;
