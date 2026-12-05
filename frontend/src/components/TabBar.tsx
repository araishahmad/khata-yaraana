import { useEffect, useState, type MouseEvent } from 'react';
import { ChartColumn, Plus, Users, type LucideIcon } from 'lucide-react';
import { cx } from '../lib/format';
import { href, sectionOf, type Route, type Section } from '../hooks/useHashRoute';
import { GroupFormModal } from './GroupFormModal';

/** The app's sections. Profile lives behind the avatar in the top bar, not here. */
export const SECTIONS: { key: Section; label: string; icon: LucideIcon; route: Route }[] = [
  { key: 'groups', label: 'Groups', icon: Users, route: { name: 'dashboard' } },
  { key: 'analytics', label: 'Analytics', icon: ChartColumn, route: { name: 'analytics' } },
];

/** Tapping the section you're already on scrolls back to the top, like native apps. */
export function onSectionClick(event: MouseEvent<HTMLAnchorElement>, target: string) {
  if (window.location.hash === target || (target === '#/' && (window.location.hash === '' || window.location.hash === '#'))) {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

/** True while a text field has focus (the on-screen keyboard is up on phones). */
function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (el: EventTarget | null) =>
      el instanceof HTMLElement &&
      (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes((el as HTMLInputElement).type)));
    const onFocusIn = (event: FocusEvent) => setTyping(isField(event.target));
    const onFocusOut = () => setTyping(false);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);
  return typing;
}

function Tab({ section, current }: { section: (typeof SECTIONS)[number]; current: boolean }) {
  const { label, icon: Icon, route } = section;
  const link = href(route);
  return (
    <a
      href={link}
      onClick={(event) => onSectionClick(event, link)}
      aria-current={current ? 'page' : undefined}
      className={cx(
        'relative z-10 flex flex-col items-center justify-center gap-1 rounded-xl pt-0.5 text-xs font-semibold transition-colors duration-300',
        'focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brass',
        current ? 'text-forest' : 'text-ink-muted active:text-forest'
      )}
    >
      <span className="flex h-8 w-16 items-center justify-center">
        <Icon size={21} strokeWidth={current ? 2.3 : 1.9} aria-hidden className="transition-transform duration-300 active:scale-90" />
      </span>
      {label}
    </a>
  );
}

/**
 * Bottom navigation for phones and tablets (desktop has navbar links instead):
 * Groups on the left, Analytics on the right, and a raised "New group" button
 * in the middle, within thumb reach on every page.
 */
export function TabBar({ route, navigate }: { route: Route; navigate: (route: Route) => void }) {
  const active = sectionOf(route);
  const typing = useTyping();
  const [creating, setCreating] = useState(false);
  const [groups, analytics] = SECTIONS;
  // Groups is the first column and Analytics the last; the highlight hides on other pages (Profile).
  const column = active === 'groups' ? 0 : active === 'analytics' ? 2 : -1;

  return (
    <>
      <nav
        aria-label="Sections"
        className={cx(
          'fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/[0.94] pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-18px_rgb(22_53_47/0.35)] backdrop-blur-xl backdrop-saturate-150 lg:hidden',
          'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          // Out of the way while the keyboard is up, so it never covers the field being edited.
          typing ? 'translate-y-full' : 'translate-y-0'
        )}
      >
        <div className="relative mx-auto grid h-16 max-w-md grid-cols-3 px-2">
          {/* The highlight slides between the two tabs (transform only). */}
          <span
            aria-hidden
            className={cx(
              'pointer-events-none absolute inset-y-0 left-2 flex w-[calc((100%-1rem)/3)] items-start justify-center pt-2 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
              column < 0 && 'opacity-0'
            )}
            style={{ transform: `translateX(${Math.max(column, 0) * 100}%)` }}
          >
            <span className="h-8 w-16 rounded-full bg-brass-soft ring-1 ring-brass/30" />
          </span>

          <Tab section={groups} current={active === 'groups'} />

          <button
            type="button"
            onClick={() => setCreating(true)}
            className="group/new relative z-10 flex flex-col items-center gap-1 text-xs font-semibold text-ink-muted outline-none transition-colors active:text-forest"
          >
            {/* Raised above the bar; the paper ring makes it look set into the bar's edge. */}
            <span
              className={cx(
                '-mt-[17px] flex size-14 items-center justify-center rounded-full bg-forest text-paper ring-[5px] ring-paper',
                'shadow-[0_12px_24px_-10px_rgb(22_53_47/0.65),inset_0_1px_0_rgb(255_255_255/0.12)]',
                'transition-[scale,background-color,color] duration-200 group-hover/new:bg-brass group-hover/new:text-forest group-active/new:scale-95',
                'group-focus-visible/new:outline-2 group-focus-visible/new:outline-offset-[5px] group-focus-visible/new:outline-brass'
              )}
            >
              <Plus size={26} strokeWidth={2.4} aria-hidden className="transition-transform duration-300 group-hover/new:rotate-90" />
            </span>
            New group
          </button>

          <Tab section={analytics} current={active === 'analytics'} />
        </div>
      </nav>

      {creating && (
        <GroupFormModal onClose={() => setCreating(false)} onCreated={(group) => navigate({ name: 'group', groupId: group.id })} />
      )}
    </>
  );
}
