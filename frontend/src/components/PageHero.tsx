import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { ChevronDown, ChevronRight, LogOut, UserRound, type LucideIcon } from 'lucide-react';
import { useAppData } from '../lib/store';
import { cx } from '../lib/format';
import { prefersReducedMotion, stagger, usePresence } from '../lib/motion';
import { href, peekPendingRestore, sectionOf, useCurrentRoute } from '../hooks/useHashRoute';
import { SECTIONS, onSectionClick } from './TabBar';
import { BrandMark } from './Brand';
import { Avatar } from './Display';
import { Button, ButtonLink, type ButtonVariant } from './Button';

/** A page-level call to action. Shown large in the header and compact in the navbar once scrolled. */
export interface HeroAction {
  label: string;
  icon: LucideIcon;
  onClick?: () => void;
  href?: string;
  primary?: boolean;
  iconMotion?: 'rotate' | 'nudge' | 'lift';
  /** Leave out of the compact navbar on phones (still in the header), to keep room for the title. */
  hideInBarOnPhone?: boolean;
  /** Shorter label for tight spots on phones (header tiles, compact navbar). */
  shortLabel?: string;
  /** Hide below the desktop breakpoint, where the bottom tab bar offers the same action. */
  hideBelowLg?: boolean;
}

export interface Crumb {
  label: string;
  href?: string;
}

interface PageHeroProps {
  eyebrow?: string;
  /** Trail shown above the title on nested pages, e.g. Groups / Hostel Room 12. */
  breadcrumbs?: Crumb[];
  title: ReactNode;
  /** Plain-text title for the navbar; defaults to `title` when that is a string. */
  navTitle?: string;
  subtitle?: ReactNode;
  actions?: HeroAction[];
}

/** Forest backdrop shared by every signed-in page: glow, grain and two slow-drifting rings. */
export function HeroBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0">
        <div className="absolute -right-40 -top-56 size-[560px] rounded-full bg-[radial-gradient(circle,rgb(195_151_90/0.22),transparent_62%)]" />
        <div className="absolute -left-32 bottom-[-55%] size-[460px] rounded-full bg-[radial-gradient(circle,rgb(95_125_114/0.25),transparent_65%)]" />
        <div className="absolute -right-32 -top-52 size-[420px] rounded-full border border-brass/30 shadow-[0_0_0_72px_rgb(195_151_90/0.045),0_0_0_144px_rgb(195_151_90/0.03)] animate-float" />
        <div className="absolute -right-10 -top-40 size-[300px] rounded-full border border-paper/10 animate-float-slow" />
      </div>
      <div className="grain absolute inset-0 opacity-[0.06] mix-blend-overlay" />
      <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brass/70 to-transparent" />
    </div>
  );
}

/**
 * The header is shown only at the very top of the page. The slightest scroll
 * down folds it away and the navbar takes over (frosted bar, page title and the
 * same actions); it comes back only once the page is scrolled to the top again.
 */
const COLLAPSE_AFTER_PX = 4;

// One timing for every moving part of the bar and header, so they move as one.
const FOLD_MS = 560;
const FOLD_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

function useHeaderCollapsed() {
  const [collapsed, setCollapsed] = useState(() => (peekPendingRestore() ?? window.scrollY) > COLLAPSE_AFTER_PX);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      // Collapse past a few pixels; expand only when truly back at the top (< 1px,
      // which also covers iOS rubber-band overscroll where scrollY goes negative).
      setCollapsed((previous) => (previous ? y >= 1 : y > COLLAPSE_AFTER_PX));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    return () => {
      window.removeEventListener('scroll', schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  return collapsed;
}

function ActionButton({ action, variant, size, className, iconOnly, short = false }: {
  action: HeroAction;
  variant: ButtonVariant;
  size: 'sm' | 'md';
  className?: string;
  /** 'always' for secondary actions in the bar, 'phone' for the primary one. */
  iconOnly?: 'always' | 'phone';
  /** Use the action's short label on phones (tight spots only). */
  short?: boolean;
}) {
  const shortLabel = short ? action.shortLabel : undefined;
  const common = {
    variant,
    size,
    icon: action.icon,
    iconMotion: action.iconMotion,
    className: cx(
      iconOnly === 'always' && 'size-10! rounded-full px-0!',
      // A primary with a short label keeps it on phones ("+ Expense"); without one it becomes a round icon.
      iconOnly === 'phone' && (shortLabel ? 'max-sm:h-10 max-sm:px-3.5' : 'max-sm:size-10 max-sm:rounded-full max-sm:px-0'),
      className
    ),
    'aria-label': iconOnly || shortLabel ? action.label : undefined,
    title: iconOnly ? action.label : undefined,
  };
  const label =
    iconOnly === 'always' ? null : shortLabel ? (
      <>
        <span className="sm:hidden">{shortLabel}</span>
        <span className="max-sm:hidden">{action.label}</span>
      </>
    ) : iconOnly === 'phone' ? (
      <span className="max-sm:hidden">{action.label}</span>
    ) : (
      action.label
    );
  return action.href ? (
    <ButtonLink href={action.href} {...common}>
      {label}
    </ButtonLink>
  ) : (
    <Button onClick={action.onClick} {...common}>
      {label}
    </Button>
  );
}

/** Shared transition for the navbar's moving parts: transform and opacity only. */
const fade = (shown: boolean, delayMs = 0) => ({
  transitionProperty: 'opacity, translate, scale',
  transitionTimingFunction: FOLD_EASE,
  // In quickly with a gentle stagger; out quickly together.
  transitionDuration: shown ? `${FOLD_MS}ms` : '220ms',
  transitionDelay: shown ? `${delayMs}ms` : '0ms',
});

function SectionLinks() {
  const active = sectionOf(useCurrentRoute());
  return (
    <ul className="row-start-1 hidden items-center gap-1 lg:col-start-2 lg:flex">
      {SECTIONS.filter((s) => s.key !== 'profile').map(({ key, label, route }) => {
        const current = key === active;
        const link = href(route);
        return (
          <li key={key}>
            <a
              href={link}
              onClick={(event) => onSectionClick(event, link)}
              aria-current={current ? 'page' : undefined}
              className={cx(
                'relative block rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-200',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass',
                current ? 'text-paper' : 'text-paper/70 hover:bg-paper/10 hover:text-paper'
              )}
            >
              {label}
              {current && <span aria-hidden className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brass" />}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function Navbar({ navRef, title, actions, collapsed }: {
  navRef: RefObject<HTMLElement>;
  title: string;
  actions: HeroAction[];
  collapsed: boolean;
}) {
  // Secondary actions first, the primary one last (rightmost, nearest the thumb).
  const ordered = [...actions.filter((a) => !a.primary), ...actions.filter((a) => a.primary)];

  return (
    <nav
      ref={navRef}
      aria-label="Main"
      data-scrolled={collapsed || undefined}
      data-compact={collapsed || undefined}
      style={{ right: 'var(--scroll-lock-pad, 0px)' }}
      className="fixed left-0 top-0 z-40 pt-[env(safe-area-inset-top)] text-paper"
    >
      {/* The frosted background is always rendered and only faded in or out:
          animating the blur itself is expensive and stutters on phones. */}
      <div
        aria-hidden
        style={{ transition: `opacity ${collapsed ? FOLD_MS : 300}ms ${FOLD_EASE}` }}
        className={cx(
          'pointer-events-none absolute inset-0 -z-10 bg-forest/[0.94] shadow-[0_14px_34px_-18px_rgb(4_18_15/0.85)] backdrop-blur-xl backdrop-saturate-150',
          collapsed ? 'opacity-100' : 'opacity-0'
        )}
      >
        <span className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brass/55 to-transparent" />
      </div>

      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:h-[4.5rem] sm:gap-3 sm:px-8">
        <a
          href={href({ name: 'dashboard' })}
          aria-label="KhataYaarana home"
          className="group/brand shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brass"
        >
          <BrandMark className="size-8 text-brass-light transition-transform duration-500 group-hover/brand:-rotate-12" />
        </a>

        {/* Wordmark and page title share this slot. On phones they cross-fade in the
            same spot; on wider screens the title appears beside the wordmark (and the
            section links on desktop). Nothing here changes size, so the bar never shifts. */}
        <div className="grid min-w-0 flex-1 grid-cols-1 items-center sm:grid-cols-[auto_auto_minmax(0,1fr)] sm:gap-3 lg:grid-cols-[auto_auto_auto_minmax(0,1fr)]">
          <a
            href={href({ name: 'dashboard' })}
            tabIndex={-1}
            aria-hidden
            style={fade(!collapsed)}
            className={cx(
              'col-start-1 row-start-1 whitespace-nowrap text-base font-bold tracking-[-0.03em] max-sm:will-change-[opacity,translate]',
              collapsed ? 'max-sm:pointer-events-none max-sm:-translate-y-2 max-sm:opacity-0' : 'translate-y-0 opacity-100'
            )}
          >
            Khata<span className="text-brass-light">Yaarana</span>
          </a>
          <SectionLinks />
          <span
            aria-hidden
            style={fade(collapsed, 40)}
            className={cx('row-start-1 hidden h-6 w-px bg-paper/25 sm:col-start-2 sm:block lg:col-start-3', collapsed ? 'opacity-100' : 'opacity-0')}
          />
          <span
            aria-hidden={!collapsed}
            style={fade(collapsed, 60)}
            className={cx(
              'col-start-1 row-start-1 truncate text-[0.95rem] font-semibold tracking-[-0.01em] will-change-[opacity,translate] sm:col-start-3 lg:col-start-4',
              collapsed ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'
            )}
          >
            {title}
          </span>
        </div>

        {ordered.length > 0 && (
          <div
            style={{ transition: `visibility 0ms linear ${collapsed ? 0 : 220}ms` }}
            className={cx('flex shrink-0 items-center gap-1.5 sm:gap-2', collapsed ? 'visible' : 'invisible')}
          >
            {ordered.map((action, index) => (
              <span
                key={action.label}
                style={fade(collapsed, 80 + index * 45)}
                className={cx(
                  'will-change-[opacity,translate]',
                  action.hideInBarOnPhone && 'max-sm:hidden',
                  action.hideBelowLg && 'max-lg:hidden',
                  collapsed ? 'translate-y-0 scale-100 opacity-100' : '-translate-y-1.5 scale-95 opacity-0'
                )}
              >
                <ActionButton
                  action={action}
                  variant={action.primary ? 'heroSolid' : 'heroGhost'}
                  size="sm"
                  iconOnly={action.primary ? 'phone' : 'always'}
                  short
                  className={action.primary ? undefined : 'max-sm:border-transparent max-sm:bg-transparent'}
                />
              </span>
            ))}
          </div>
        )}

        <ProfileMenu />
      </div>
    </nav>
  );
}

// No in-page back buttons: the hash router keeps the browser's own back/forward working.
export function PageHero({ eyebrow, breadcrumbs, title, navTitle, subtitle, actions = [] }: PageHeroProps) {
  const navRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const collapsed = useHeaderCollapsed();
  const [size, setSize] = useState({ nav: 0, panel: 0 });

  // Keep the bar and header heights current (fonts loading, rotation, resizing).
  useLayoutEffect(() => {
    const measure = () => {
      const nav = navRef.current?.offsetHeight ?? 0;
      const panel = panelRef.current?.offsetHeight ?? 0;
      setSize((s) => (s.nav === nav && s.panel === panel ? s : { nav, panel }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (navRef.current) observer.observe(navRef.current);
    if (panelRef.current) observer.observe(panelRef.current);
    return () => observer.disconnect();
  }, []);

  // How far the header travels: everything below the bar's own height.
  const fold = Math.max(0, size.panel - size.nav);
  const foldRef = useRef(fold);
  foldRef.current = fold;

  // Share the fold distance with the page body (see .page-body-min in styles.css):
  // short pages get enough height that folding can never leave the scroll position
  // past the end of the page, which would briefly expose the area below it.
  useEffect(() => {
    document.documentElement.style.setProperty('--hero-fold', `${fold}px`);
    return () => {
      document.documentElement.style.removeProperty('--hero-fold');
    };
  }, [fold]);

  // The page root's colour shows in end-of-page bounces and while a phone's address
  // bar slides away. Green only while the header is open at the top; ivory otherwise.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-header-folded', collapsed);
  }, [collapsed]);
  useEffect(() => () => document.documentElement.removeAttribute('data-header-folded'), []);

  // When the header folds, the page content below it moves up by `fold` in one
  // layout step. Instead of animating layout (which re-flows the page every
  // frame), shift the content back to where it was and glide it to its new
  // place with a transform, in step with the header sliding up. (FLIP)
  const isFirstRender = useRef(true);
  useLayoutEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const content = headerRef.current?.nextElementSibling as HTMLElement | null;
    const distance = foldRef.current;
    if (!content || distance === 0 || prefersReducedMotion()) return;
    // Start from wherever the content currently is, so a reversal mid-way is seamless.
    const current = new DOMMatrixReadOnly(getComputedStyle(content).transform).m42;
    content.style.transition = 'none';
    content.style.transform = `translate3d(0, ${current + (collapsed ? distance : -distance)}px, 0)`;
    content.getBoundingClientRect();
    content.style.transition = `transform ${FOLD_MS}ms ${FOLD_EASE}`;
    content.style.transform = '';
    const cleanUp = (event: TransitionEvent) => {
      if (event.target !== content || event.propertyName !== 'transform') return;
      content.style.transition = '';
      content.removeEventListener('transitionend', cleanUp);
    };
    content.addEventListener('transitionend', cleanUp);
    return () => content.removeEventListener('transitionend', cleanUp);
  }, [collapsed]);

  const secondary = actions.filter((a) => !a.primary);
  const primary = actions.find((a) => a.primary);
  // Phone layout (6-column grid): secondary actions share one row evenly.
  const phoneSecondary = secondary.filter((a) => !a.hideBelowLg);
  const tileSpan = phoneSecondary.length >= 3 ? 'col-span-2' : phoneSecondary.length === 2 ? 'col-span-3' : 'col-span-6';

  return (
    <>
      <Navbar navRef={navRef} title={navTitle ?? (typeof title === 'string' ? title : '')} actions={actions} collapsed={collapsed} />
      {/* The header keeps only the bar's height in the layout when folded; the green
          panel inside slides up behind the bar (transform only, no layout animation). */}
      <header
        ref={headerRef}
        data-collapsed={collapsed || undefined}
        style={{ height: collapsed && size.nav ? size.nav : undefined }}
        className="relative z-0 text-paper"
      >
        <div
          ref={panelRef}
          style={{
            transform: collapsed ? `translate3d(0, ${-fold}px, 0)` : 'translate3d(0, 0, 0)',
            transition: `transform ${FOLD_MS}ms ${FOLD_EASE}`,
          }}
          className="relative isolate overflow-hidden bg-forest will-change-transform"
        >
          <HeroBackdrop />
          <div className="mx-auto max-w-6xl px-5 pt-[calc(4rem+env(safe-area-inset-top))] sm:px-8 sm:pt-[calc(4.5rem+env(safe-area-inset-top))]">
            <div
              // Folded: faded out but still readable by screen readers, so the page keeps
              // its main heading. (The buttons below are hidden outright; the bar has them.)
              style={{
                transition: collapsed ? `opacity 200ms ${FOLD_EASE}` : `opacity ${FOLD_MS}ms ${FOLD_EASE} 120ms`,
              }}
              className={cx('pb-10 pt-4 sm:pb-12 sm:pt-6', collapsed ? 'pointer-events-none opacity-0' : 'opacity-100')}
            >
              <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="min-w-0">
                  {breadcrumbs ? (
                    <nav aria-label="Breadcrumb" className="mb-3 rise-in" style={stagger(0)}>
                      <ol className="eyebrow flex min-w-0 items-center gap-x-1.5 text-brass-light">
                        {breadcrumbs.map((crumb, index) => (
                          <li key={crumb.label + index} className={cx('flex min-w-0 items-center gap-1.5', (index === 0 || (index === breadcrumbs.length - 1 && breadcrumbs.length > 2)) && 'shrink-0')}>
                            {index > 0 && <ChevronRight size={13} strokeWidth={2.5} className="shrink-0 text-paper/45" aria-hidden />}
                            {crumb.href ? (
                              <a
                                href={crumb.href}
                                className="-mx-1.5 -my-3 truncate rounded px-1.5 py-3 underline decoration-brass-light/0 underline-offset-4 transition-colors duration-200 hover:text-paper hover:decoration-brass-light focus-visible:outline-2 focus-visible:outline-brass"
                              >
                                {crumb.label}
                              </a>
                            ) : (
                              <span aria-current="page" className="truncate text-paper/70">
                                {crumb.label}
                              </span>
                            )}
                          </li>
                        ))}
                      </ol>
                    </nav>
                  ) : (
                    eyebrow && (
                      <p className="eyebrow mb-3 text-brass-light rise-in" style={stagger(0)}>
                        {eyebrow}
                      </p>
                    )
                  )}
                  <h1 className="heading break-words text-[2.25rem] rise-in sm:text-5xl" style={stagger(1)}>
                    {title}
                  </h1>
                  {subtitle && (
                    <div className="mt-3 text-base text-paper/80 rise-in" style={stagger(2)}>
                      {subtitle}
                    </div>
                  )}
                </div>
                {actions.length > 0 && (
                  <div
                    className={cx('grid w-full grid-cols-6 gap-2.5 rise-in sm:flex sm:w-auto sm:flex-wrap', collapsed ? 'invisible' : 'visible')}
                    style={{ ...stagger(3), transition: `visibility 0ms linear ${collapsed ? 200 : 0}ms` }}
                  >
                    {secondary.map((action) => (
                      <ActionButton
                        key={action.label}
                        action={action}
                        variant="heroGhost"
                        size="md"
                        short
                        className={cx(
                          tileSpan,
                          action.hideBelowLg && 'max-lg:hidden',
                          // Three or more: compact tiles with the icon above the label.
                          phoneSecondary.length >= 3 && 'max-sm:h-auto max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2.5 max-sm:text-[0.8rem]'
                        )}
                      />
                    ))}
                    {primary && (
                      <ActionButton
                        action={primary}
                        variant="heroSolid"
                        size="md"
                        // On phones the main action comes first, full width.
                        className={cx('col-span-6 max-sm:order-first', primary.hideBelowLg && 'max-lg:hidden')}
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

export function PageBody({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={cx(
        // Above the header in paint order, so the sliding header never covers content.
        'relative z-[1] mx-auto px-5 pt-8 outline-none sm:px-8 sm:pt-12',
        // Room for the bottom tab bar on phones and tablets.
        'pb-[calc(8rem+env(safe-area-inset-bottom))] lg:pb-24',
        // Tall enough that short pages still scroll once the header folds (see styles.css).
        'page-body-min',
        narrow ? 'max-w-3xl' : 'max-w-6xl'
      )}
    >
      {children}
    </main>
  );
}

const menuItem =
  'flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-[0.95rem] font-semibold transition-colors duration-150 outline-none sm:py-2.5 sm:text-sm';

function ProfileMenu() {
  const { user, logout } = useAppData();
  const [open, setOpen] = useState(false);
  const { mounted, state } = usePresence(open, 140);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const items = () => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus({ preventScroll: true });
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [open]);

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      list[(index + step + list.length) % list.length]?.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account menu for ${user.name}`}
        onClick={() => setOpen((value) => !value)}
        className={cx(
          // One fixed shape on every screen (avatar only on phones), so the bar never shifts.
          'flex items-center gap-2.5 rounded-full border py-1 pl-1 pr-1 text-paper transition-[background-color,border-color,scale] duration-300 active:scale-[0.96] sm:pr-3',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass',
          open ? 'border-brass bg-paper/15' : 'border-paper/25 bg-paper/10 hover:border-paper/45 hover:bg-paper/15'
        )}
      >
        <Avatar name={user.name} size="sm" tone="paper" />
        <span className="hidden max-w-[11rem] truncate text-sm font-semibold sm:block">{user.name}</span>
        <ChevronDown
          size={16}
          aria-hidden
          className={cx('hidden transition-transform duration-300 sm:block', open && 'rotate-180')}
        />
      </button>

      {mounted && (
        <div
          data-state={state}
          className="surface-edge absolute right-0 top-full z-40 mt-2.5 w-[min(18rem,calc(100vw-2rem))] origin-top-right overflow-hidden rounded-2xl bg-paper text-ink shadow-modal animate-menu-in data-[state=closed]:pointer-events-none data-[state=closed]:animate-menu-out"
        >
          <div className="flex items-center gap-3 border-b border-line bg-ivory/60 px-4 py-4">
            <Avatar name={user.name} size="md" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-sm text-ink-muted">{user.email}</p>
            </div>
          </div>
          <div ref={menuRef} id={menuId} role="menu" aria-label="Account" onKeyDown={onMenuKeyDown} className="p-1.5">
            <a
              role="menuitem"
              href={href({ name: 'profile' })}
              onClick={() => setOpen(false)}
              className={cx(menuItem, 'group/item text-ink hover:bg-brass-soft focus-visible:bg-brass-soft')}
            >
              <UserRound size={18} className="text-ink-muted transition-colors group-hover/item:text-forest" aria-hidden />
              Profile settings
            </a>
            <button
              role="menuitem"
              type="button"
              onClick={logout}
              className={cx(menuItem, 'text-danger hover:bg-danger-soft focus-visible:bg-danger-soft')}
            >
              <LogOut size={18} aria-hidden />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
