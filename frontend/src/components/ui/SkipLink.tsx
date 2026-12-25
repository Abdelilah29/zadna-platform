import { useTranslation } from 'react-i18next';

export function SkipLink() {
  const { t } = useTranslation();

  return (
    <a
      href="#main-content"
      className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:start-4 focus-visible:top-4 focus-visible:z-[100] focus-visible:rounded-btn focus-visible:bg-olive focus-visible:px-4 focus-visible:py-3 focus-visible:font-semibold focus-visible:text-cream"
    >
      {t('common.skipToContent')}
    </a>
  );
}
