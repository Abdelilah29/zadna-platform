import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type LtrProps = HTMLAttributes<HTMLSpanElement>;

/**
 * Isolates Latin tokens, SKUs, order numbers, delivery codes, phones,
 * plates, and monetary values so they never invert inside RTL Arabic layouts.
 */
export function Ltr({ className, children, ...props }: LtrProps) {
  return (
    <span
      dir="ltr"
      className={cn('ltr-isolate inline-block tabular-figures', className)}
      {...props}
    >
      {children}
    </span>
  );
}
