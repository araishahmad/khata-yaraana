import { createContext, useCallback, useContext, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { cx } from '../lib/format';
import { prefersReducedMotion } from '../lib/motion';

type ToastType = 'success' | 'error' | 'info';
interface ToastState {
  id: number;
  message: string;
  type: ToastType;
  leaving: boolean;
}

const ToastContext = createContext<(message: string, type?: ToastType) => void>(() => {});

export const useToast = () => useContext(ToastContext);

const MAX_VISIBLE = 3;
const LIFETIME: Record<ToastType, number> = { success: 4000, info: 4000, error: 7000 };

const styles: Record<ToastType, { icon: typeof Info; accent: string; bar: string }> = {
  success: { icon: CircleCheck, accent: 'bg-positive-soft text-positive', bar: 'bg-positive' },
  error: { icon: CircleAlert, accent: 'bg-danger-soft text-danger', bar: 'bg-danger' },
  info: { icon: Info, accent: 'bg-brass-soft text-brass-ink', bar: 'bg-brass' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastState[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), prefersReducedMotion() ? 0 : 220);
  }, []);

  const notify = useCallback((message: string, type: ToastType = 'success') => {
    const id = ++counter.current;
    setToasts((list) => [...list.filter((t) => !t.leaving).slice(-(MAX_VISIBLE - 1)), { id, message, type, leaving: false }]);
  }, []);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 top-4 z-[70] flex flex-col items-center gap-2.5 sm:inset-x-auto sm:right-6 sm:top-6 sm:items-end"
      >
        {toasts.map((toast) => {
          const { icon: Icon, accent, bar } = styles[toast.type];
          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={cx(
                'surface-edge group pointer-events-auto relative flex w-full max-w-sm items-start gap-3 overflow-hidden rounded-xl bg-paper/95 py-3.5 pl-3.5 pr-2 text-sm text-ink shadow-lift backdrop-blur sm:w-[23rem]',
                toast.leaving ? 'animate-toast-out' : 'animate-toast-in'
              )}
            >
              <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-full', accent)}>
                <Icon size={18} aria-hidden />
              </span>
              <p className="flex-1 self-center font-semibold leading-snug">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-brass-soft hover:text-ink"
              >
                <X size={16} aria-hidden />
              </button>
              {/* The bar's animation is the toast's timer: hovering or focusing pauses it. */}
              <span
                aria-hidden
                style={{ '--toast-ms': `${LIFETIME[toast.type]}ms` } as CSSProperties}
                onAnimationEnd={() => dismiss(toast.id)}
                className={cx(
                  'toast-timer absolute inset-x-0 bottom-0 h-[3px] opacity-70 group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]',
                  bar
                )}
              />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
