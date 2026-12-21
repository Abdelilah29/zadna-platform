import Decimal from 'decimal.js';
import { Minus, Plus } from 'lucide-react';
import type { UnitType } from '@/api/types';
import { Ltr } from '@/components/ui/Ltr';
import { formatQuantity, stepQuantity } from '@/lib/quantity';
import { cn } from '@/lib/cn';

export interface QuantityStepperProps {
  value: string;
  onChange: (nextValue: string) => void;
  unitType: UnitType;
  qtyStep: string;
  minOrderQty: string;
  maxQty: string;
  disabled?: boolean;
  className?: string;
}

export function QuantityStepper({
  value,
  onChange,
  unitType,
  qtyStep,
  minOrderQty,
  maxQty,
  disabled = false,
  className,
}: QuantityStepperProps) {
  const cur = new Decimal(value);
  const min = new Decimal(minOrderQty);
  const max = new Decimal(maxQty);
  const canDecrement = !disabled && cur.gt(min);
  const canIncrement = !disabled && (max.lte(0) || cur.lt(max));

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-btn border border-olive/20 bg-white shadow-rest',
        className,
      )}
    >
      <button
        type="button"
        disabled={!canDecrement}
        onClick={() =>
          onChange(stepQuantity(value, -1, { unitType, qtyStep, minOrderQty, maxQty }))
        }
        aria-label="Decrease quantity"
        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-s-btn text-olive transition hover:bg-cream disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-4 w-4" strokeWidth={1.75} />
      </button>

      <div className="min-w-[68px] px-2 text-center font-sora text-sm font-semibold text-charcoal">
        <Ltr>
          {formatQuantity(value, unitType)} {unitType === 'WEIGHT_KG' ? 'kg' : ''}
        </Ltr>
      </div>

      <button
        type="button"
        disabled={!canIncrement}
        onClick={() => onChange(stepQuantity(value, 1, { unitType, qtyStep, minOrderQty, maxQty }))}
        aria-label="Increase quantity"
        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-e-btn text-olive transition hover:bg-cream disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}
