import { cn } from '@/lib/cn';

export type HeritageMotif =
  'zellij' | 'olive-branch' | 'date-branch' | 'tajine' | 'couscous' | 'fennec';

export interface HeritageBackgroundProps {
  motif?: HeritageMotif;
  className?: string;
}

/**
 * Monochrome Algerian heritage line-art at 4–8% opacity.
 * Only for heroes, sidebar footers, headers, and empty states — never behind text/forms/tables.
 */
export function HeritageBackground({ motif = 'zellij', className }: HeritageBackgroundProps) {
  return (
    <img
      src={`/heritage/${motif}.svg`}
      alt=""
      aria-hidden="true"
      className={cn('heritage-layer heritage-mirror pointer-events-none select-none', className)}
    />
  );
}
