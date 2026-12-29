import React, { useEffect, useId, useRef } from 'react';
import { useLocale } from '../i18n';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Accessible native <dialog> modal following Modern Web Guidance:
 * - Uses showModal() for top-layer, inert background, focus return, and Esc handling.
 * - No redundant role="dialog" or aria-modal.
 * - Uses closedby="any" with Safari pointer fallback for click-outside light dismiss.
 */
export const ModalDialog: React.FC<ModalDialogProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-xl',
  children,
}) => {
  const pt = useLocale() === 'pt-BR';
  const ref = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  // Safari fallback for closedby="any" (pointerdown + pointerup outside dialog box)
  useEffect(() => {
    if (!open) return;
    const dlg = ref.current;
    if (!dlg || 'closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let startedOutside = false;
    const onDown = (e: PointerEvent) => {
      startedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (startedOutside && outside(e)) {
        dlg.close();
      }
      startedOutside = false;
    };

    dlg.addEventListener('pointerdown', onDown);
    dlg.addEventListener('pointerup', onUp);
    return () => {
      dlg.removeEventListener('pointerdown', onDown);
      dlg.removeEventListener('pointerup', onUp);
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => {
        if (ref.current) ref.current.returnValue = '';
        onClose();
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
      className={`w-[min(94vw,48rem)] ${maxWidthClass}`}
    >
      <div
        className="surface-card rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[min(88dvh,var(--dialog-safe-height))]"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="flex items-start justify-between gap-3 px-5 py-4 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg sm:text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={pt ? 'Fechar' : 'Close'}
            className="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-lg font-bold transition-colors hover:bg-white/10"
            style={{ color: 'var(--text-secondary)' }}
          >
            ✕
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto">{children}</div>
      </div>
    </dialog>
  );
};
