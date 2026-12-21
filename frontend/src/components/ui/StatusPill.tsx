import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Package,
  PackageCheck,
  Sparkles,
  Truck,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export type StatusPillValue =
  | 'PENDING'
  | 'REQUESTED'
  | 'CONFIRMED'
  | 'APPROVED'
  | 'PREPARING'
  | 'READY'
  | 'OUT_FOR_DELIVERY'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'RECEIVED'
  | 'AVAILABLE'
  | 'LOW_STOCK'
  | 'COMING_SOON'
  | 'REJECTED'
  | 'CANCELLED'
  | 'OUT_OF_STOCK'
  | 'UNAVAILABLE';

interface StatusStyle {
  bg: string;
  iconColor: string;
  icon: ReactNode;
}

const STATUS_MAP: Record<StatusPillValue, StatusStyle> = {
  PENDING: {
    bg: 'bg-amber/15 border-amber/30',
    iconColor: 'text-amber',
    icon: <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  REQUESTED: {
    bg: 'bg-amber/15 border-amber/30',
    iconColor: 'text-amber',
    icon: <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  CONFIRMED: {
    bg: 'bg-olive/12 border-olive/25',
    iconColor: 'text-olive',
    icon: <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  APPROVED: {
    bg: 'bg-olive/12 border-olive/25',
    iconColor: 'text-olive',
    icon: <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  PREPARING: {
    bg: 'bg-amber/15 border-amber/30',
    iconColor: 'text-amber',
    icon: <Package className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  READY: {
    bg: 'bg-green/15 border-green/30',
    iconColor: 'text-green',
    icon: <PackageCheck className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  OUT_FOR_DELIVERY: {
    bg: 'bg-blueslate/15 border-blueslate/30',
    iconColor: 'text-blueslate',
    icon: <Truck className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  IN_TRANSIT: {
    bg: 'bg-blueslate/15 border-blueslate/30',
    iconColor: 'text-blueslate',
    icon: <Truck className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  DELIVERED: {
    bg: 'bg-green/15 border-green/30',
    iconColor: 'text-green',
    icon: <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  RECEIVED: {
    bg: 'bg-green/15 border-green/30',
    iconColor: 'text-green',
    icon: <PackageCheck className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  AVAILABLE: {
    bg: 'bg-green/15 border-green/30',
    iconColor: 'text-green',
    icon: <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  LOW_STOCK: {
    bg: 'bg-amber/15 border-amber/30',
    iconColor: 'text-amber',
    icon: <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  COMING_SOON: {
    bg: 'bg-amber/15 border-amber/30',
    iconColor: 'text-amber',
    icon: <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  REJECTED: {
    bg: 'bg-terracotta/12 border-terracotta/30',
    iconColor: 'text-terracotta',
    icon: <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  CANCELLED: {
    bg: 'bg-terracotta/12 border-terracotta/30',
    iconColor: 'text-terracotta',
    icon: <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  OUT_OF_STOCK: {
    bg: 'bg-terracotta/12 border-terracotta/30',
    iconColor: 'text-terracotta',
    icon: <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
  UNAVAILABLE: {
    bg: 'bg-terracotta/12 border-terracotta/30',
    iconColor: 'text-terracotta',
    icon: <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />,
  },
};

export interface StatusPillProps {
  status: StatusPillValue;
  /** In the delivery app, READY renders as amber "Prêt à récupérer". */
  context?: 'default' | 'delivery';
  className?: string;
}

export function StatusPill({ status, context = 'default', className }: StatusPillProps) {
  const { t } = useTranslation();

  const isDeliveryReady = context === 'delivery' && status === 'READY';
  const style = isDeliveryReady ? STATUS_MAP.PENDING : STATUS_MAP[status];
  const label = isDeliveryReady ? t('delivery.readyForPickup') : t(`common.status.${status}`);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold text-charcoal',
        style.bg,
        className,
      )}
    >
      <span className={cn('shrink-0', style.iconColor)} aria-hidden="true">
        {style.icon}
      </span>
      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
}
