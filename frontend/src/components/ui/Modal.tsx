import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Ltr } from '@/components/ui/Ltr';
import { cn } from '@/lib/cn';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'full';
  dangerHeader?: boolean;
  children: ReactNode;
}

const SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  full: 'max-w-5xl',
} as const;

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  footer,
  size = 'md',
  dangerHeader = false,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-charcoal/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={cn(
          'relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-card bg-white shadow-overlay',
          SIZE_CLASSES[size],
        )}
      >
        <div
          className={cn(
            'flex items-start justify-between gap-3 border-b px-6 py-4',
            dangerHeader ? 'border-terracotta/25 bg-terracotta/10' : 'border-olive/10 bg-white',
          )}
        >
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-charcoal">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-charcoal/75">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn text-charcoal/70 hover:bg-cream hover:text-charcoal"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">{children}</div>

        {footer && <div className="border-t border-olive/10 bg-cream/40 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

export interface ConfirmTypedDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  requiredWord: string;
  confirmLabel: string;
  cancelLabel: string;
  loading?: boolean;
}

export function ConfirmTypedDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  requiredWord,
  confirmLabel,
  cancelLabel,
  loading = false,
}: ConfirmTypedDialogProps) {
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!open) setTyped('');
  }, [open]);

  const matches = typed.trim() === requiredWord;

  return (
    <Modal
      open={open}
      onClose={onClose}
      dangerHeader
      size="sm"
      title={
        <span className="inline-flex items-center gap-2 text-terracotta">
          <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={1.75} />
          <span>{title}</span>
        </span>
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button variant="destructive" disabled={!matches} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="text-sm text-charcoal/85">{description}</p>
      <div className="mt-4">
        <label className="block text-xs font-semibold text-charcoal">
          <Ltr>{requiredWord}</Ltr>
        </label>
        <input
          type="text"
          dir="ltr"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={requiredWord}
          className="mt-1.5 block w-full rounded-btn border border-terracotta/30 bg-white px-3.5 py-2 text-sm text-charcoal"
        />
      </div>
    </Modal>
  );
}
