import { useMemo, type ReactNode } from 'react';
import { Activity, CalendarDays, ChartPie, Crown, Plus, Receipt, Sigma, TrendingUp, Trophy, Users, Wallet } from 'lucide-react';
import { useAppData } from '../lib/store';
import { shareOf, sumAmounts } from '../lib/ledger';
import { CATEGORY_COLORS, CATEGORY_ICONS } from '../lib/categories';
import { formatDate, formatMoney, formatShortDate, plural } from '../lib/format';
import { stagger } from '../lib/motion';
import { href } from '../hooks/useHashRoute';
import { CATEGORIES, type Group } from '../lib/types';
import { PageBody, PageHero } from '../components/PageHero';
import { ButtonLink } from '../components/Button';
import { Avatar, Card, CardHeader, EmptyState, StatCard, readableOn } from '../components/Display';
import { ComparisonChart, DonutChart, TrendChart } from '../components/Charts';

export function AnalyticsView({ group }: { group?: Group }) {
  const { groups, expenses: allExpenses } = useAppData();

  const expenses = useMemo(
    () => (group ? allExpenses.filter((e) => e.groupId === group.id) : allExpenses),
    [allExpenses, group]
  );
  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);

  const stats = useMemo(() => {
    const total = sumAmounts(expenses);
    const days = new Set(expenses.map((e) => e.date));

    const byCategory = CATEGORIES.map((name) => ({
      name,
      value: sumAmounts(expenses.filter((e) => e.category === name)),
      color: CATEGORY_COLORS[name],
    }))
      .filter((c) => c.value > 0)
      .sort((a, b) => b.value - a.value);

    const sortedDays = [...days].sort();
    const spansYears = sortedDays.length > 0 && sortedDays[0].slice(0, 4) !== sortedDays[sortedDays.length - 1].slice(0, 4);
    const byDay = sortedDays.map((date) => ({
      label: formatShortDate(date, spansYears),
      amount: sumAmounts(expenses.filter((e) => e.date === date)),
    }));

    const members = group
      ? group.members.map((member) => ({
          name: member,
          paid: sumAmounts(expenses.filter((e) => e.paidBy === member)),
          share: sumAmounts(expenses.map((e) => ({ amount: shareOf(e, member) }))),
        }))
      : [];

    const byGroup = group
      ? []
      : groups
          .map((g) => ({ name: g.name, amount: sumAmounts(expenses.filter((e) => e.groupId === g.id)) }))
          .filter((g) => g.amount > 0)
          .sort((a, b) => b.amount - a.amount);

    const topContributor = members.reduce<(typeof members)[number] | null>(
      (best, m) => (m.paid > 0 && (!best || m.paid > best.paid) ? m : best),
      null
    );
    const largest = expenses.reduce<(typeof expenses)[number] | null>((max, e) => (!max || e.amount > max.amount ? e : max), null);
    const recent = [...expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 5);

    return {
      total,
      activeDays: days.size,
      dailyAverage: days.size ? total / days.size : 0,
      averageExpense: expenses.length ? total / expenses.length : 0,
      byCategory,
      byDay,
      members,
      byGroup,
      topContributor,
      largest,
      recent,
    };
  }, [expenses, group, groups]);

  return (
    <>
      <PageHero
        eyebrow="Insights"
        breadcrumbs={
          group
            ? [
                { label: 'Groups', href: href({ name: 'dashboard' }) },
                { label: group.name, href: href({ name: 'group', groupId: group.id }) },
                { label: 'Analytics' },
              ]
            : undefined
        }
        title={group ? `${group.name} analytics` : 'Analytics'}
        subtitle={group ? `Where the money goes in ${group.name}.` : 'Spending patterns across all of your groups.'}
      />

      <PageBody>
        {expenses.length === 0 ? (
          <Card className="reveal">
            <EmptyState
              icon={ChartPie}
              title="No spending to analyse yet"
              action={
                group ? (
                  <ButtonLink icon={Plus} href={href({ name: 'group', groupId: group.id })}>
                    Add an expense
                  </ButtonLink>
                ) : (
                  <ButtonLink href={href({ name: 'dashboard' })}>Go to your groups</ButtonLink>
                )
              }
            >
              Charts and insights appear here once expenses are recorded.
            </EmptyState>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
              {[
                { icon: Wallet, label: 'Total spent', value: stats.total, format: formatMoney },
                { icon: Receipt, label: 'Expenses', value: expenses.length, format: (n: number) => String(Math.round(n)) },
                {
                  icon: Activity,
                  label: 'Daily average',
                  value: stats.dailyAverage,
                  format: formatMoney,
                  hint: `Over ${plural(stats.activeDays, 'active day')}`,
                },
                { icon: Sigma, label: 'Average expense', value: stats.averageExpense, format: formatMoney },
              ].map((stat) => (
                <div key={stat.label} className="reveal">
                  <StatCard {...stat} />
                </div>
              ))}
            </div>

            <Card className="mt-6 p-5 reveal sm:p-6 lg:mt-8">
              <CardHeader title="Spending by category" icon={ChartPie} />
              <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                <DonutChart data={stats.byCategory} total={stats.total} />
                <ul className="space-y-4">
                  {stats.byCategory.map((category, index) => {
                    const Icon = CATEGORY_ICONS[category.name];
                    const percent = stats.total ? (category.value / stats.total) * 100 : 0;
                    return (
                      <li key={category.name}>
                        <div className="flex items-center gap-3">
                          <span
                            className="flex size-9 shrink-0 items-center justify-center rounded-lg shadow-[inset_0_-2px_0_rgb(0_0_0/0.12)]"
                            style={{ background: category.color, color: readableOn(category.color) }}
                          >
                            <Icon size={16} aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1 truncate font-semibold">{category.name}</span>
                          <span className="shrink-0 whitespace-nowrap font-bold tabular-nums">{formatMoney(category.value)}</span>
                          <span className="w-11 shrink-0 text-right text-sm font-semibold tabular-nums text-ink-muted">{percent.toFixed(0)}%</span>
                        </div>
                        <div className="ml-12 mt-2 h-2 overflow-hidden rounded-full bg-[#ebe8df]" aria-hidden>
                          <div
                            className="h-full rounded-full grow-on-reveal"
                            style={{ ...stagger(index), width: `${percent}%`, background: category.color }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </Card>

            <Card className="mt-6 p-5 reveal sm:p-6">
              <CardHeader title="Spending over time" icon={TrendingUp} />
              <TrendChart data={stats.byDay} />
            </Card>

            {group ? (
              <Card className="mt-6 p-5 reveal sm:p-6">
                <CardHeader title="Paid vs. fair share" icon={Users} />
                <p className="-mt-2 mb-4 text-[0.95rem] text-ink-muted">
                  What each member paid compared with their share of the expenses.
                </p>
                <ComparisonChart
                  data={stats.members}
                  xKey="name"
                  bars={[
                    { key: 'paid', name: 'Paid', color: '#16352f' },
                    { key: 'share', name: 'Fair share', color: '#c3975a' },
                  ]}
                />
              </Card>
            ) : (
              stats.byGroup.length > 0 && (
                <Card className="mt-6 p-5 reveal sm:p-6">
                  <CardHeader title="Spending by group" icon={Users} />
                  <ComparisonChart data={stats.byGroup} xKey="name" bars={[{ key: 'amount', name: 'Spent', color: '#16352f' }]} />
                </Card>
              )
            )}

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="p-5 reveal sm:p-6">
                <CardHeader title="Recent expenses" icon={CalendarDays} />
                <ul className="divide-y divide-line">
                  {stats.recent.map((expense) => (
                    <li key={expense.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{expense.title}</p>
                        <p className="truncate text-sm text-ink-muted">
                          {expense.paidBy} · {formatDate(expense.date)}
                          {!group && <> · {groupName.get(expense.groupId)}</>}
                        </p>
                      </div>
                      <span className="shrink-0 font-bold tabular-nums">{formatMoney(expense.amount)}</span>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="p-5 reveal sm:p-6">
                <CardHeader title="Highlights" icon={Trophy} />
                <dl className="space-y-3">
                  {stats.topContributor && (
                    <Highlight label="Top contributor">
                      <span className="flex items-center gap-2.5">
                        <Avatar name={stats.topContributor.name} size="sm" />
                        <span className="truncate font-semibold">{stats.topContributor.name}</span>
                        <Crown size={15} className="shrink-0 text-brass" aria-hidden />
                      </span>
                      <span className="font-bold tabular-nums">{formatMoney(stats.topContributor.paid)}</span>
                    </Highlight>
                  )}
                  {stats.largest && (
                    <Highlight label="Largest expense">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{stats.largest.title}</span>
                        <span className="block text-[0.8rem] text-ink-muted">{stats.largest.category}</span>
                      </span>
                      <span className="font-bold tabular-nums">{formatMoney(stats.largest.amount)}</span>
                    </Highlight>
                  )}
                  <Highlight label="Active days">
                    <span className="text-ink-muted">Days with spending</span>
                    <span className="font-bold tabular-nums">{stats.activeDays}</span>
                  </Highlight>
                  {group ? (
                    <Highlight label="Per member">
                      <span className="text-ink-muted">Average spend per person</span>
                      <span className="font-bold tabular-nums">{formatMoney(stats.total / group.members.length)}</span>
                    </Highlight>
                  ) : (
                    <Highlight label="Groups">
                      <span className="text-ink-muted">Groups with spending</span>
                      <span className="font-bold tabular-nums">
                        {stats.byGroup.length} of {groups.length}
                      </span>
                    </Highlight>
                  )}
                </dl>
              </Card>
            </div>
          </>
        )}
      </PageBody>
    </>
  );
}

function Highlight({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-ivory/60 px-4 py-3">
      <dt className="eyebrow mb-1.5 text-brass-ink">{label}</dt>
      {/* The figure never squeezes the detail: when both can't fit, it moves to its own line. */}
      <dd className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 [&>:first-child]:min-w-0 [&>:last-child]:shrink-0 [&>:last-child]:whitespace-nowrap">{children}</dd>
    </div>
  );
}
