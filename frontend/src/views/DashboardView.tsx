import { useMemo, useState } from 'react';
import { ArrowRight, Plus, Ticket, Users } from 'lucide-react';
import { useAppData } from '../lib/store';
import { computeBalances, suggestTransfers, sumAmounts } from '../lib/ledger';
import { firstName, formatMoney, greeting, plural } from '../lib/format';
import { href, type Route } from '../hooks/useHashRoute';
import { PageBody, PageHero } from '../components/PageHero';
import { Button } from '../components/Button';
import { AnimatedNumber, AvatarStack, Card, EmptyState, Pill } from '../components/Display';
import { GroupFormModal } from '../components/GroupFormModal';
import { JoinCodeModal } from '../components/JoinCodeModal';

export function DashboardView({ navigate }: { navigate: (route: Route) => void }) {
  const { user, groups, expenses, settlements } = useAppData();
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);

  const summaries = useMemo(() => {
    const result = new Map<string, { total: number; count: number; outstanding: number }>();
    for (const group of groups) {
      const groupExpenses = expenses.filter((e) => e.groupId === group.id);
      const balances = computeBalances(
        group.members,
        groupExpenses,
        settlements.filter((s) => s.groupId === group.id)
      );
      result.set(group.id, {
        total: sumAmounts(groupExpenses),
        count: groupExpenses.length,
        outstanding: sumAmounts(suggestTransfers(balances)),
      });
    }
    return result;
  }, [groups, expenses, settlements]);

  const sortedGroups = useMemo(() => [...groups].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [groups]);

  return (
    <>
      <PageHero
        eyebrow="Your financial workspace"
        title={`${greeting()}, ${firstName(user.name)}`}
        subtitle="A clear view of what is shared and what is settled."
        navTitle="Your groups"
        actions={[
          { label: 'Join group', icon: Ticket, onClick: () => setJoining(true), iconMotion: 'lift' },
          // Phones and tablets create groups from the "+" in the bottom tab bar.
          { label: 'New group', icon: Plus, onClick: () => setCreating(true), primary: true, iconMotion: 'rotate', hideBelowLg: true },
        ]}
      />

      <PageBody>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3 reveal">
          <div>
            <p className="eyebrow mb-2 text-brass-ink">Overview</p>
            <h2 className="heading text-[2rem] text-ink">Your groups</h2>
            <p className="mt-1.5 text-[0.95rem] text-ink-muted">Shared spaces for every trip, home and team.</p>
          </div>
          {groups.length > 0 && (
            <p className="rounded-full border border-line bg-paper px-3 py-1 text-sm font-semibold text-ink-muted">
              {plural(groups.length, 'group')}
            </p>
          )}
        </div>

        {groups.length === 0 ? (
          <Card className="reveal">
            <EmptyState
              icon={Users}
              title="No groups yet"
              action={
                <Button icon={Plus} iconMotion="rotate" onClick={() => setCreating(true)}>
                  Create your first group
                </Button>
              }
            >
              Create a group for your hostel room, a trip or office lunches, then start adding what everyone spends.
            </EmptyState>
          </Card>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
            {sortedGroups.map((group) => {
              const summary = summaries.get(group.id)!;
              return (
                <li key={group.id} className="reveal">
                  <a
                    href={href({ name: 'group', groupId: group.id })}
                    className={
                      'group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-paper p-5 shadow-card sm:p-6 ' +
                      'transition-[translate,scale,box-shadow,border-color] duration-300 hover:-translate-y-1.5 hover:border-brass/60 hover:shadow-lift ' +
                      'active:translate-y-0 active:scale-[0.985] active:duration-100 ' +
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass'
                    }
                  >
                    <span
                      aria-hidden
                      className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-brass to-brass-light transition-transform duration-500 group-hover:scale-x-100"
                    />
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex size-12 items-center justify-center rounded-xl bg-forest text-paper shadow-[inset_0_-3px_0_rgb(0_0_0/0.18)] transition-transform duration-500 group-hover:-rotate-6">
                        <Users size={22} aria-hidden />
                      </span>
                      <span
                        aria-hidden
                        className="flex size-9 items-center justify-center rounded-full bg-ivory text-ink-muted transition-[background-color,color,translate] duration-300 group-hover:translate-x-1 group-hover:bg-brass group-hover:text-forest"
                      >
                        <ArrowRight size={17} />
                      </span>
                    </div>
                    <h3 className="heading mt-5 line-clamp-2 break-words text-[1.5rem] text-ink">{group.name}</h3>
                    <div className="mb-5 mt-3 flex items-center gap-2.5 text-sm text-ink-muted">
                      <AvatarStack names={group.members} />
                      <span>{plural(group.members.length, 'member')}</span>
                      {group.role === 'member' ? (
                        <Pill tone="neutral" className="ml-auto">Joined</Pill>
                      ) : (
                        group.people.length > 1 && (
                          <Pill tone="neutral" className="ml-auto">
                            <Users size={12} aria-hidden /> Shared
                          </Pill>
                        )
                      )}
                    </div>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
                      <span className="text-sm text-ink-muted">
                        <span className="font-bold text-ink">
                          <AnimatedNumber value={summary.total} format={formatMoney} />
                        </span>{' '}
                        · {plural(summary.count, 'expense')}
                      </span>
                      {summary.outstanding > 0 ? (
                        <Pill tone="brass">{formatMoney(summary.outstanding)} to settle</Pill>
                      ) : summary.count > 0 ? (
                        <Pill tone="positive">Settled up</Pill>
                      ) : null}
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </PageBody>

      {joining && <JoinCodeModal onClose={() => setJoining(false)} onCode={(code) => navigate({ name: 'join', code })} />}
      {creating && (
        <GroupFormModal
          onClose={() => setCreating(false)}
          onCreated={(group) => navigate({ name: 'group', groupId: group.id })}
        />
      )}
    </>
  );
}
