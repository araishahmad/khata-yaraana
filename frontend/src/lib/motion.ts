import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Inline style that staggers a mount-time `rise-in` entrance (used in the page header). */
export const stagger = (index: number, offset = 0): CSSProperties => ({ '--i': Math.min(index, 6) + offset }) as CSSProperties;

/**
 * Keeps an element mounted for `exitMs` after `open` turns false so it can play
 * an exit animation. `state` drives the data-state attribute used by the CSS.
 */
export function usePresence(open: boolean, exitMs: number) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), prefersReducedMotion() ? 0 : exitMs);
    return () => window.clearTimeout(timer);
  }, [open, exitMs]);
  return { mounted: open || mounted, state: open ? ('open' as const) : ('closed' as const) };
}

/** True once the element has scrolled into view (and stays true). */
export function useInView<T extends Element>(rootMargin = '0px 0px -12% 0px'): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || inView) return;
    if (!('IntersectionObserver' in window)) {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [inView, rootMargin]);
  return [ref, inView];
}

const REVEAL_STEP_MS = 70;
const REVEAL_MAX_STEPS = 6;

/**
 * Scroll-triggered reveals. Any element with the `reveal` class starts hidden and
 * animates in the first time it is about to scroll into view. Elements that enter together
 * (a row of cards, the first screen of a page) are staggered in document order,
 * so later items never wait on a long fixed delay. Install once near the root.
 */
export function useScrollReveal() {
  useEffect(() => {
    const revealNow = (el: HTMLElement) => el.setAttribute('data-revealed', '');

    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      const revealAll = () => document.querySelectorAll<HTMLElement>('.reveal:not([data-revealed])').forEach(revealNow);
      revealAll();
      const watcher = new MutationObserver(revealAll);
      watcher.observe(document.body, { childList: true, subtree: true });
      return () => watcher.disconnect();
    }

    // Already above the screen (Back returned you half-way down, or a very fast
    // scroll skipped it): it must simply be there when you scroll up to it.
    const showInstantly = (el: HTMLElement) => {
      el.style.transition = 'none';
      revealNow(el);
      observer.unobserve(el);
      requestAnimationFrame(() => requestAnimationFrame(() => (el.style.transition = '')));
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entering = entries
          .filter((entry) => {
            if (!entry.isIntersecting) return false;
            if (entry.boundingClientRect.bottom > 0) return true;
            showInstantly(entry.target as HTMLElement);
            return false;
          })
          .map((entry) => entry.target as HTMLElement)
          .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
        entering.forEach((el, index) => {
          const delay = Math.min(index, REVEAL_MAX_STEPS) * REVEAL_STEP_MS;
          el.style.transitionDelay = `${delay}ms`;
          revealNow(el);
          observer.unobserve(el);
          // Clear the delay afterwards so later style changes aren't held back.
          window.setTimeout(() => (el.style.transitionDelay = ''), delay + 1000);
        });
      },
      // Starts a little before the element enters the screen, so scrolling doesn't run into
      // blank space, and everything above the screen counts as seen (the huge top margin).
      // threshold 0 (any pixel past the margin): a percentage threshold would never be
      // reached by elements taller than the screen, such as a very long expense list.
      { rootMargin: '1000000px 0px 10% 0px', threshold: 0 }
    );

    const observeNew = (root: ParentNode) => {
      root.querySelectorAll<HTMLElement>('.reveal:not([data-revealed])').forEach((el) => observer.observe(el));
    };
    observeNew(document);
    const watcher = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        mutation.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches('.reveal:not([data-revealed])')) observer.observe(node);
          observeNew(node);
        });
      }
    });
    watcher.observe(document.body, { childList: true, subtree: true });

    return () => {
      watcher.disconnect();
      observer.disconnect();
    };
  }, []);
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/**
 * Smoothly counts from the previous value (0 at first) to `target`. While
 * `enabled` is false it holds still, so numbers only start counting once seen.
 */
export function useCountUp(target: number, enabled = true, duration = 900) {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0));
  const current = useRef(value);

  useEffect(() => {
    if (!enabled) return;
    const from = current.current;
    if (prefersReducedMotion() || from === target) {
      current.current = target;
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const next = from + (target - from) * easeOutCubic(progress);
      current.current = next;
      setValue(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, enabled, duration]);

  return value;
}
