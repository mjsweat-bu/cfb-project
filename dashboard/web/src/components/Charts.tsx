import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import type { TeamRow } from "../data";
import { fixed, pct } from "../format";

const axisProps = { tickLine: false, tick: { className: "tick" } } as const;

/** One dot per team: how often the coach went for it (x) against expected points lost per 4th down (y). */
export function AggressionScatter({ teams }: { teams: TeamRow[] }) {
  if (!teams.length) return <p className="muted">No teams match.</p>;
  return (
    <div className="chart-box" style={{ height: 420 }}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 10, right: 16, bottom: 28, left: 8 }}>
          <CartesianGrid className="grid" />
          <XAxis type="number" dataKey="coach_go" {...axisProps} axisLine={{ className: "axis" }}
            tickFormatter={(v: number) => pct(v)} domain={[0, "auto"]}
            label={{ value: "Coach go-for-it rate", position: "insideBottom", offset: -16, className: "axis-label" }} />
          <YAxis type="number" dataKey="ep_lost_per" {...axisProps} axisLine={false} width={56}
            tickFormatter={(v: number) => fixed(v, 2)} domain={[0, "auto"]}
            label={{ value: "EP lost per 4th down", angle: -90, position: "insideLeft", offset: 4, className: "axis-label",
              style: { textAnchor: "middle" } }} />
          <Tooltip isAnimationActive={false} cursor={false}
            content={({ active, payload }) => {
              const t = active && (payload?.[0]?.payload as TeamRow | undefined);
              if (!t) return null;
              return (
                <div className="tip">
                  <div className="tip-head">{t.offense} <span className="muted">· #{t.rank}</span></div>
                  <TipRow label="Coach go rate" value={pct(t.coach_go)} />
                  <TipRow label="Model go rate" value={pct(t.model_go)} />
                  <TipRow label="EP lost per 4th" value={fixed(t.ep_lost_per, 3)} />
                  <TipRow label="4th downs" value={String(t.fourth_downs)} />
                </div>
              );
            }} />
          <Scatter data={teams} isAnimationActive={false} className="dot" shape={<Dot />} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

function Dot(props: { cx?: number; cy?: number }) {
  if (props.cx == null || props.cy == null) return null;
  return <circle cx={props.cx} cy={props.cy} r={5} className="scatter-dot" />;
}

/** Expected points lost per week, one bar each. */
export function WeekBars({ data }: { data: { week: string; ep_lost: number; n: number }[] }) {
  if (!data.length) return <p className="muted">No 4th downs.</p>;
  return (
    <div className="chart-box" style={{ height: 280 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 8, bottom: 20, left: 8 }} barCategoryGap={2}>
          <CartesianGrid className="grid" vertical={false} />
          <XAxis dataKey="week" {...axisProps} axisLine={{ className: "axis" }} interval={0}
            label={{ value: "Week", position: "insideBottom", offset: -10, className: "axis-label" }} />
          <YAxis {...axisProps} axisLine={false} width={40} tickFormatter={(v: number) => fixed(v, 0)} />
          <Tooltip isAnimationActive={false} cursor={{ className: "cursor" }}
            content={({ active, payload }) => {
              const d = active && (payload?.[0]?.payload as { week: string; ep_lost: number; n: number } | undefined);
              if (!d) return null;
              return (
                <div className="tip">
                  <div className="tip-head">{d.week === "Post" ? "Postseason" : `Week ${d.week}`}</div>
                  <TipRow label="Expected points lost" value={fixed(d.ep_lost, 2)} />
                  <TipRow label="4th downs" value={String(d.n)} />
                </div>
              );
            }} />
          <Bar dataKey="ep_lost" className="bar-series" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const TipRow = ({ label, value }: { label: string; value: string }) => (
  <div className="tip-row"><span className="muted">{label}</span><span className="num tip-val">{value}</span></div>
);
