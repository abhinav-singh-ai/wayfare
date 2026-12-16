import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, cn } from './primitives';

/* ---------- Modal (native <dialog>) ---------- */

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  testId?: string;
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md', testId }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      data-testid={testId}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // backdrop click
      }}
      className={cn(
        'm-auto w-[calc(100%-2rem)] rounded-3xl border border-line bg-card p-0 text-ink shadow-2xl backdrop:bg-ink/40 backdrop:backdrop-blur-[2px] open:animate-[modal-in_180ms_ease-out]',
        size === 'sm' ? 'max-w-sm' : size === 'lg' ? 'max-w-2xl' : 'max-w-lg',
      )}
    >
      {open && (
        <div className="flex max-h-[85vh] flex-col">
          <header className="border-b border-line px-6 pb-4 pt-5">
            <h2 id={titleId} className="font-display text-2xl leading-tight">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </header>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
          {footer && <footer className="flex justify-end gap-2 border-t border-line bg-paper/60 px-6 py-4">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel = 'Confirm',
  danger,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {body && <div className="text-sm text-ink/80">{body}</div>}
    </Modal>
  );
}

/* ---------- Toasts ---------- */

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: 'neutral' | 'success' | 'error';
  /** Optional action, e.g. Undo. */
  action?: { label: string; onClick: () => void };
  durationMs?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
}

const ToastContext = createContext<{ toast: (t: ToastOptions) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);

  const toast = useCallback((t: ToastOptions) => {
    const id = nextId.current++;
    setItems((all) => [...all.slice(-3), { ...t, id }]);
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <ToastView key={t.id} item={t} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Default lifetime: undo toasts stay longer so there is time to act. */
const DEFAULT_MS = { action: 8000, plain: 4000 } as const;

function ToastView({ item: t, onDismiss: dismissById }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const onDismiss = useCallback(() => dismissById(t.id), [dismissById, t.id]);
  const duration = t.durationMs ?? (t.action ? DEFAULT_MS.action : DEFAULT_MS.plain);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;

  // Remaining time survives pauses: the timer is cleared on pause and restarted with what was left on resume.
  const remaining = useRef(duration);
  const startedAt = useRef(0);
  useEffect(() => {
    if (paused) return;
    startedAt.current = Date.now();
    const timer = setTimeout(onDismiss, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt.current;
    };
  }, [paused, onDismiss]);

  return (
    <div
      role="status"
      data-testid="toast"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      className={cn(
        'pointer-events-auto relative flex w-full max-w-md animate-[toast-in_200ms_ease-out] items-center gap-3 overflow-hidden rounded-2xl px-4 py-3 text-sm shadow-xl',
        t.tone === 'error' ? 'bg-danger text-white' : 'bg-ink text-paper',
      )}
    >
      {t.tone === 'success' && <span aria-hidden className="size-2 shrink-0 rounded-full bg-moss-light" />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{t.title}</p>
        {t.description && <p className="text-paper/70">{t.description}</p>}
      </div>
      {t.action && (
        <button
          type="button"
          className="shrink-0 rounded-full px-3 py-1 font-bold text-accent-light hover:bg-white/10"
          onClick={() => {
            t.action!.onClick();
            onDismiss();
          }}
        >
          {t.action.label}
        </button>
      )}
      <button type="button" aria-label="Dismiss" className="shrink-0 text-paper/50 hover:text-paper" onClick={onDismiss}>
        ×
      </button>
      {/* Time left: shrinks over the toast's lifetime and freezes while paused. */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-paper/10">
        <div
          className="h-full origin-left bg-paper/60"
          style={{
            animation: `toast-progress ${duration}ms linear forwards`,
            animationPlayState: paused ? 'paused' : 'running',
          }}
        />
      </div>
    </div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx.toast;
}
