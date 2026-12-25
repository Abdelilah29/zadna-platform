import { cn } from '@/lib/cn';

export type HeritageMotif =
  | 'zellij'
  | 'olive-branch'
  | 'date-branch'
  | 'tajine'
  | 'couscous'
  | 'fennec'
  | 'arch'
  | 'lantern'
  | 'tea-pot'
  | 'pottery';

export const HERITAGE_ARTWORKS = [
  { name: 'Arche mauresque', src: '/heritage/Arche mauresque.png' },
  { name: 'Fennec', src: '/heritage/Fennec.png' },
  { name: 'Lanterne traditionnelle', src: '/heritage/Lanterne traditionnelle.png' },
  { name: 'Palmier et dunes du Sahara', src: '/heritage/Palmier & dunes du Sahara.png' },
  { name: 'Poterie kabyle', src: '/heritage/Poterie kabyle.png' },
  { name: "Rameau d'olivier", src: "/heritage/Rameau d'olivier.png" },
  { name: 'Rosace géométrique', src: '/heritage/Rosace géométrique.png' },
  { name: 'Théière traditionnelle', src: '/heritage/Théière traditionnelle.png' },
] as const;

const MOTIF_ASSETS: Record<HeritageMotif, string> = {
  zellij: '/heritage/Rosace géométrique.png',
  'olive-branch': "/heritage/Rameau d'olivier.png",
  'date-branch': '/heritage/Palmier & dunes du Sahara.png',
  tajine: '/heritage/Poterie kabyle.png',
  couscous: '/heritage/Théière traditionnelle.png',
  fennec: '/heritage/Fennec.png',
  arch: '/heritage/Arche mauresque.png',
  lantern: '/heritage/Lanterne traditionnelle.png',
  'tea-pot': '/heritage/Théière traditionnelle.png',
  pottery: '/heritage/Poterie kabyle.png',
};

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
      src={MOTIF_ASSETS[motif]}
      width={1024}
      height={1024}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn(
        'heritage-layer heritage-mirror pointer-events-none select-none object-contain',
        className,
      )}
    />
  );
}
