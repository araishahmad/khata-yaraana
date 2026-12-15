import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';
import { cx } from '../lib/format';
import { prefersReducedMotion } from '../lib/motion';
import { Button, IconButton } from './Button';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const EXIT_MS = 230;

// Open dialogs, innermost last: Escape and focus trapping only act on the top one.
const dialogStack: number[] = [];
let nextDialogId = 1;

/**
 * Open/close state for a dialog that animates out. Call `close()` to start the
 * exit animation; `onClose` runs once it has finished (pass it as `onExited`).
 */
export function useDialogState(onClose: () => void) {
  const [open, setOpen] = useState(true);
  const close = useCallback(() => setOpen(false), []);
  return { open, close, onExited: onClose };
}

/**
 * Keeps the dialog layer over the part of the screen you can actually see. When a
 * phone's keyboard opens, the browser shrinks (and on iOS also shifts) the visible
 * area but not the page, so a sheet pinned to the page's bottom ends up behind the
 * keyboard and the browser drags the whole view around to show the focused field.
 * Sizing the layer to the visible area keeps the sheet just above the keyboard,
 * with its own content scrolling instead. Left alone while pinch-zoomed.
 */
function useFitVisibleArea(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    const viewport = window.visualViewport;
    const layer = ref.current;
    if (!viewport || !layer) return;
    let frame = 0;
    const apply = () => {
      frame = 0;
      if (viewport.scale > 1.01) {
        layer.style.top = '';
        layer.style.height = '';
        return;
      }
      layer.style.top = `${viewport.offsetTop}px`;
      layer.style.height = `${viewport.height}px`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    apply();
    viewport.addEventListener('resize', schedule);
    viewport.addEventListener('scroll', schedule);
    return () => {
      viewport.removeEventListener('resize', schedule);
      viewport.removeEventListener('scroll', schedule);
      cancelAnimationFrame(frame);
    };
  }, [ref]);
}

interface DialogProps {
  open: boolean;
  /** Escape, backdrop click or the close button. */
  onRequestClose: () => void;
  /** Called after the exit animation; the owner should unmount the dialog here. */
  onExited: () => void;
  labelledBy: string;
  describedBy?: string;
  role?: 'dialog' | 'alertdialog';
  className?: string;
  children: ReactNode;
}

export function Dialog({ open, onRequestClose, onExited, labelledBy, describedBy, role = 'dialog', className, children }: DialogProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const requestCloseRef = useRef(onRequestClose);
  requestCloseRef.current = onRequestClose;
  const exitedRef = useRef(onExited);
  exitedRef.current = onExited;
  const openRef = useRef(open);
  openRef.current = open;
  const pressStartedOnBackdrop = useRef(false);
  useScrollLock();
  useFitVisibleArea(layerRef);

  useEffect(() => {
    if (open) return;
    const timer = window.setTimeout(() => exitedRef.current(), prefersReducedMotion() ? 0 : EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Phones: drag the sheet down by its [data-sheet-handle] (the header) to dismiss.
  // The drag uses the `translate` property so it composes with the CSS open/close
  // animations (which use `transform`) instead of fighting them.
  useEffect(() => {
    const panel = panelRef.current!;
    const handle = panel.querySelector<HTMLElement>('[data-sheet-handle]');
    if (!handle) return;
    const phone = window.matchMedia('(max-width: 639px)');
    let pointerId: number | null = null;
    let startY = 0;
    let lastY = 0;
    let lastTime = 0;
    let velocity = 0;

    const settle = (to: string) => {
      panel.style.transition = 'translate 320ms cubic-bezier(0.22, 1, 0.36, 1)';
      panel.style.translate = to;
      window.setTimeout(() => (panel.style.transition = ''), 340);
    };
    const onDown = (event: PointerEvent) => {
      if (!phone.matches || !openRef.current || pointerId !== null) return;
      if ((event.target as HTMLElement).closest('button, a, input, select, textarea')) return;
      pointerId = event.pointerId;
      startY = lastY = event.clientY;
      lastTime = event.timeStamp;
      velocity = 0;
      panel.style.transition = 'none';
      handle.setPointerCapture(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const delta = event.clientY - startY;
      // Free movement downwards, heavy resistance upwards.
      const offset = delta > 0 ? delta : delta / 6;
      velocity = (event.clientY - lastY) / Math.max(1, event.timeStamp - lastTime);
      lastY = event.clientY;
      lastTime = event.timeStamp;
      panel.style.translate = `0 ${offset}px`;
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      pointerId = null;
      const dragged = lastY - startY;
      if (dragged > Math.min(140, panel.offsetHeight * 0.25) || (dragged > 24 && velocity > 0.55)) {
        requestCloseRef.current();
        // The owner may refuse to close (e.g. while saving); then spring back.
        requestAnimationFrame(() => {
          if (openRef.current) settle('0 0');
        });
      } else {
        settle('0 0');
      }
    };

    handle.addEventListener('pointerdown', onDown);
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
    return () => {
      handle.removeEventListener('pointerdown', onDown);
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
    };
  }, []);

  useEffect(() => {
    const id = nextDialogId++;
    dialogStack.push(id);
    const panel = panelRef.current!;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const initial = panel.querySelector<HTMLElement>('[data-autofocus]') ?? panel;
    initial.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== id || !openRef.current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        requestCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!panel.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      dialogStack.splice(dialogStack.indexOf(id), 1);
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);

  const state = open ? 'open' : 'closed';

  return createPortal(
    <div
      ref={layerRef}
      data-state={state}
      className={cx(
        // Top and height follow the visible area (useFitVisibleArea); h-dvh is the fallback.
        'fixed inset-x-0 top-0 z-50 flex h-dvh items-end justify-center overscroll-none bg-[rgb(8_23_19/0.68)] backdrop-blur-[3px] sm:items-center sm:p-6',
        // The same shade beyond the layer, so the page never flashes while the keyboard slides.
        'shadow-[0_0_0_100vmax_rgb(8_23_19/0.68)]',
        'animate-fade-in data-[state=closed]:pointer-events-none data-[state=closed]:animate-fade-out'
      )}
      // Close only when the whole click happened on the backdrop, so dragging a
      // text selection out of the dialog doesn't dismiss it.
      onMouseDown={(event) => {
        pressStartedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (openRef.current && pressStartedOnBackdrop.current && event.target === event.currentTarget) {
          requestCloseRef.current();
        }
        pressStartedOnBackdrop.current = false;
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        data-state={state}
        className={cx(
          // Heights are a share of the layer, i.e. of what is visible above the keyboard.
          'surface-edge relative flex max-h-[94%] w-full flex-col overflow-hidden rounded-t-3xl shadow-modal outline-none sm:max-h-[min(880px,100%)] sm:rounded-2xl',
          'animate-sheet-in data-[state=closed]:animate-sheet-out sm:animate-dialog-in sm:data-[state=closed]:animate-dialog-out',
          className
        )}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}

interface ModalProps {
  open: boolean;
  onRequestClose: () => void;
  onExited: () => void;
  title: string;
  description?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  size?: 'md' | 'lg';
}

/** Form-style dialog: forest header, scrolling body, and a footer that stays visible. */
export function Modal({ open, onRequestClose, onExited, title, description, footer, children, size = 'lg' }: ModalProps) {
  const titleId = useId();
  return (
    <Dialog
      open={open}
      onRequestClose={onRequestClose}
      onExited={onExited}
      labelledBy={titleId}
      className={size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg'}
    >
      {/* Compact on phones, where every pixel above the keyboard counts. */}
      <header
        data-sheet-handle
        className="relative isolate shrink-0 cursor-grab touch-none overflow-hidden border-b border-brass/40 bg-forest px-5 pb-4 pt-2.5 text-paper active:cursor-grabbing sm:cursor-auto sm:touch-auto sm:px-8 sm:py-6"
      >
        <div aria-hidden className="grain pointer-events-none absolute inset-0 -z-10 opacity-[0.07] mix-blend-overlay" />
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 -z-10 size-56 rounded-full bg-[radial-gradient(circle,rgb(195_151_90/0.28),transparent_65%)]" />
        <span aria-hidden className="mx-auto mb-2.5 block h-1.5 w-12 rounded-full bg-paper/35 sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="heading text-[1.5rem] sm:text-[1.7rem]">
              {title}
            </h2>
            {description && <p className="mt-1 truncate text-sm text-paper/80">{description}</p>}
          </div>
          <IconButton label="Close dialog" icon={X} tone="onDark" onClick={onRequestClose} className="-mr-2 -mt-1" />
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-paper px-5 py-5 sm:px-8 sm:py-7">{children}</div>
      {footer && (
        // Phones: buttons side by side in two equal columns (Cancel left, the main
        // action right); a third button, like "Delete group", takes its own row. The
        // narrowest phones stack them instead, main action (the last one) on top.
        <footer
          className={cx(
            'grid shrink-0 grid-cols-2 gap-2.5 border-t border-line bg-[linear-gradient(to_bottom,var(--color-paper),var(--color-ivory))] px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3',
            'max-sm:[&>*]:px-3 max-[359px]:grid-cols-1 max-[359px]:[&>*:last-child]:order-first',
            'sm:flex sm:items-center sm:justify-end sm:px-8 sm:py-4'
          )}
        >
          {footer}
        </footer>
      )}
    </Dialog>
  );
}

interface ConfirmDialogProps {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  icon?: LucideIcon;
  onConfirm: () => Promise<unknown> | unknown;
  onClose: () => void;
}

/** Yes/no confirmation. Stays open (and re-enables) if `onConfirm` throws. */
export function ConfirmDialog({ title, children, confirmLabel, tone = 'danger', icon: Icon = TriangleAlert, onConfirm, onClose }: ConfirmDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  const [busy, setBusy] = useState(false);
  const { open, close, onExited } = useDialogState(onClose);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm();
      close();
    } catch {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      role="alertdialog"
      labelledBy={titleId}
      describedBy={bodyId}
      onRequestClose={busy ? () => {} : close}
      onExited={onExited}
      className="sm:max-w-md"
    >
      <div className="bg-paper px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-8 text-center sm:px-8 sm:pb-7">
        <span
          className={cx(
            'mx-auto mb-5 flex size-16 items-center justify-center rounded-full animate-pop [animation-delay:90ms]',
            tone === 'danger' ? 'bg-danger-soft text-danger ring-8 ring-danger-soft/50' : 'bg-brass-soft text-forest ring-8 ring-brass-soft/60'
          )}
        >
          <Icon size={28} aria-hidden />
        </span>
        <h2 id={titleId} className="heading text-[1.75rem] text-ink">
          {title}
        </h2>
        <div id={bodyId} className="mt-3 text-[0.95rem] leading-relaxed text-ink-muted">
          {children}
        </div>
        <div className="mt-7 flex flex-col-reverse gap-2.5 sm:flex-row">
          <Button variant="secondary" size="lg" className="sm:flex-1" onClick={close} disabled={busy} data-autofocus>
            Cancel
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} size="lg" className="sm:flex-1" onClick={confirm} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
