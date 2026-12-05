import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts';
import { formatCompact, formatMoney } from '../lib/format';
import { AnimatedNumber } from './Display';
import { useInView } from '../lib/motion';

// Start drawing a chart when it is comfortably on screen, not the moment its edge appears.
const CHART_MARGIN = '0px 0px -18% 0px';

const INK = '#16352f';
const INK_MUTED = '#4b5f59';
const axisTick = { fill: INK_MUTED, fontSize: 12.5, fontFamily: 'Manrope, sans-serif', fontWeight: 500 };
const gridStroke = 'rgb(22 53 47 / 0.09)';

interface TickProps {
  x?: number;
  y?: number;
  width?: number;
  visibleTicksCount?: number;
  payload?: { value?: unknown };
}

/** Category label that shortens itself to its share of the axis, so long names never overlap. */
function FittedTick({ x = 0, y = 0, width, visibleTicksCount, payload }: TickProps) {
  const text = String(payload?.value ?? '');
  const slot = width && visibleTicksCount ? width / visibleTicksCount : 80;
  const maxChars = Math.max(3, Math.floor((slot - 8) / 7));
  const shown = text.length > maxChars ? `${text.slice(0, maxChars - 1).trimEnd()}…` : text;
  return (
    <text x={x} y={y} dy={12} textAnchor="middle" {...axisTick}>
      <title>{text}</title>
      {shown}
    </text>
  );
}
const tooltipMotion = { animationDuration: 250, animationEasing: 'ease-out' as const };

function ChartTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-44 rounded-xl border border-line bg-paper/95 px-3.5 py-2.5 text-sm shadow-lift backdrop-blur">
      {label !== undefined && <p className="mb-1.5 font-bold text-ink">{label}</p>}
      {payload.map((entry) => (
        <p key={String(entry.dataKey ?? entry.name)} className="flex items-center gap-2 py-0.5">
          <span aria-hidden className="size-2.5 rounded-sm" style={{ background: entry.color ?? entry.payload?.fill }} />
          <span className="text-ink-muted">{entry.name}</span>
          <span className="ml-auto pl-3 font-bold tabular-nums text-ink">{formatMoney(Number(entry.value))}</span>
        </p>
      ))}
    </div>
  );
}

export function DonutChart({ data, total }: { data: { name: string; value: number; color: string }[]; total: number }) {
  const [ref, inView] = useInView<HTMLDivElement>(CHART_MARGIN);
  return (
    <div ref={ref} className="relative h-64">
      {inView && (<ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="64%"
            outerRadius="92%"
            paddingAngle={data.length > 1 ? 2 : 0}
            stroke="#fffdf8"
            strokeWidth={3}
            cornerRadius={4}
            animationBegin={150}
            animationDuration={1100}
            animationEasing="ease-out"
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} className="outline-none transition-opacity duration-200 hover:opacity-85" />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} {...tooltipMotion} />
        </PieChart>
      </ResponsiveContainer>)}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="eyebrow text-brass-ink">Total</span>
        <span className="mt-1 text-2xl font-bold text-ink">
          <AnimatedNumber value={total} format={(n) => `Rs ${formatCompact(n)}`} />
        </span>
      </div>
    </div>
  );
}

export function TrendChart({ data }: { data: { label: string; amount: number }[] }) {
  const [ref, inView] = useInView<HTMLDivElement>(CHART_MARGIN);
  return (
    <div ref={ref} className="h-72">
      {inView && (<ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c3975a" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#c3975a" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={gridStroke} />
          <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} minTickGap={18} dy={6} />
          <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} tickFormatter={formatCompact} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#c3975a', strokeDasharray: '4 4' }} {...tooltipMotion} />
          <Area
            type="monotone"
            dataKey="amount"
            name="Spent"
            stroke={INK}
            strokeWidth={2.5}
            fill="url(#trend-fill)"
            dot={{ r: 3.5, fill: INK, stroke: '#fffdf8', strokeWidth: 1.5 }}
            activeDot={{ r: 6, fill: '#c3975a', stroke: '#fffdf8', strokeWidth: 2.5 }}
            animationBegin={150}
            animationDuration={1200}
            animationEasing="ease-out"
          />
        </AreaChart>
      </ResponsiveContainer>)}
    </div>
  );
}

interface BarSpec {
  key: string;
  name: string;
  color: string;
}

export function ComparisonChart<T extends object>({ data, xKey, bars }: { data: T[]; xKey: keyof T & string; bars: BarSpec[] }) {
  const [ref, inView] = useInView<HTMLDivElement>(CHART_MARGIN);
  return (
    <div ref={ref} className="h-72">
      {inView && (<ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={4}>
          <CartesianGrid vertical={false} stroke={gridStroke} />
          <XAxis dataKey={xKey} tick={<FittedTick />} tickLine={false} axisLine={false} interval={0} dy={6} />
          <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} tickFormatter={formatCompact} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgb(195 151 90 / 0.12)', radius: 8 }} {...tooltipMotion} />
          {bars.length > 1 && (
            <Legend
              iconType="circle"
              iconSize={10}
              wrapperStyle={{ paddingTop: 14, fontSize: 13.5, fontFamily: 'Manrope, sans-serif', fontWeight: 600 }}
              // Recharts colours legend text like the series; light brass would be unreadable.
              formatter={(value: string) => <span style={{ color: INK, marginLeft: 2 }}>{value}</span>}
            />
          )}
          {bars.map((bar, index) => (
            <Bar
              key={bar.key}
              dataKey={bar.key}
              name={bar.name}
              fill={bar.color}
              radius={[7, 7, 2, 2]}
              maxBarSize={44}
              animationBegin={150 + index * 120}
              animationDuration={1000}
              animationEasing="ease-out"
            />
          ))}
        </BarChart>
      </ResponsiveContainer>)}
    </div>
  );
}
