import { useEffect } from 'react';

// Reference-counted so stacked dialogs (e.g. a delete confirmation over an edit
// form) never unlock the page while another dialog is still open.
let lockCount = 0;
let saved: { overflow: string; paddingRight: string } | null = null;

export function useScrollLock(active = true) {
  useEffect(() => {
    if (!active) return;
    const body = document.body;
    if (lockCount === 0) {
      // Pad by the scrollbar width so the page behind doesn't jump sideways.
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      saved = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
      body.style.overflow = 'hidden';
      if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
      // Fixed elements (the navbar) read this to avoid the same sideways jump.
      document.documentElement.style.setProperty('--scroll-lock-pad', `${scrollbarWidth}px`);
    }
    lockCount++;
    return () => {
      lockCount--;
      if (lockCount === 0 && saved) {
        body.style.overflow = saved.overflow;
        body.style.paddingRight = saved.paddingRight;
        document.documentElement.style.removeProperty('--scroll-lock-pad');
        saved = null;
      }
    };
  }, [active]);
}
