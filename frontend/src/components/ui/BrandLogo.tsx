import { cn } from '@/lib/cn';

type BrandLogoVariant = 'mark' | 'wordmark' | 'inverted';

const BRAND_ASSETS: Record<BrandLogoVariant, string> = {
  mark: '/icons/App-icon-and-standalone-brand-symbol.jpeg',
  wordmark: '/icons/Horizontal-logo-variation-for-ZADNA.jpeg',
  inverted: '/icons/Inverted-dark-background-logo-variation.jpeg',
};

export function BrandLogo({
  variant = 'mark',
  className,
  alt = 'ZADNA | زادنا',
}: {
  variant?: BrandLogoVariant;
  className?: string;
  alt?: string;
}) {
  return (
    <img
      src={BRAND_ASSETS[variant]}
      width={variant === 'wordmark' ? 1344 : 1024}
      height={variant === 'wordmark' ? 756 : 1024}
      alt={alt}
      decoding="async"
      className={cn('object-contain', className)}
    />
  );
}
