import { useMemo } from "react";
import { DECISIONS, LABELS, headline, teamTable, type Play } from "../data";
import { fixed, pct } from "../format";
import { CallsTable } from "./CallsTable";
import { WeekBars } from "./Charts";
import { Metric, Metrics } from "./Metric";

export function TeamPage({ season, plays, team, onTeam }: {
  season: number; plays: Play[]; team: string; onTeam: (team: string) => void;
}) {
  const names = useMemo(() => [...new Set(plays.map((p) => p.offense))].sort(), [plays]);
  const current = names.includes(team) ? team : names.includes("Auburn") ? "Auburn" : names[0];
  const t = useMemo(() => plays.filter((p) => p.offense === current), [plays, current]);
  const league = useMemo(() => teamTable(plays, 1), [plays]);
  const rank = league.find((r) => r.offense === current)?.rank;
  const h = headline(t);

  const byWeek = useMemo(() => {
    const m = new Map<string, { week: string; ep_lost: number; n: number; order: number }>();
    for (const p of t) {
      const post = p.season_type === "postseason";
      const k = post ? "Post" : String(p.week);
      const e = m.get(k) ?? { week: k, ep_lost: 0, n: 0, order: post ? 1000 + p.week : p.week };
      e.ep_lost += p.ep_lost;
      e.n += 1;
      m.set(k, e);
    }
    return [...m.values()].sort((a, b) => a.order - b.order);
  }, [t]);

  const costliest = useMemo(() => [...t].sort((a, b) => b.ep_lost - a.ep_lost), [t]);

  if (!names.length) return <p className="muted">No 4th downs match these filters.</p>;

  return (
    <>
      <div className="title-row">
        <h1>{current}: {season} 4th downs</h1>
        <label className="team-pick">
          <span className="muted">Team</span>
          <select value={current} onChange={(e) => onTeam(e.target.value)}>
            {names.map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <Metrics>
        <Metric label="4th downs" value={h.n} />
        <Metric label="Agreed with the model" value={pct(h.agree)} />
        <Metric label="EP lost per 4th down" value={fixed(h.epLostPer, 3)}
          sub={rank != null ? `Rank ${rank} of ${league.length} (1 = fewest lost)` : undefined} />
        <Metric label="Go-for-it rate: coach vs model" value={`${pct(h.coachGo)} vs ${pct(h.modelGo)}`} />
      </Metrics>

      <div className="grid">
        <section className="card">
          <div className="card-head">
            <h2>Coach vs model</h2>
            <span className="muted">Rows: what the coach did. Columns: what the model recommended.</span>
          </div>
          <Crosstab plays={t} />
        </section>
        <section className="card">
          <div className="card-head"><h2>Expected points lost by week</h2></div>
          <WeekBars data={byWeek} />
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Every 4th down, costliest first</h2>
          <span className="muted">Coach calls the model disagreed with are in red</span>
        </div>
        <CallsTable plays={costliest} maxHeight={560} />
      </section>
    </>
  );
}

function Crosstab({ plays }: { plays: Play[] }) {
  const count = (coach?: string, model?: string) =>
    plays.filter((p) => (!coach || p.coach_decision === coach) && (!model || p.recommend === model)).length;
  return (
    <table className="table crosstab">
      <thead>
        <tr>
          <th scope="col"><span className="muted">Coach ↓ / Model →</span></th>
          {DECISIONS.map((d) => <th key={d} scope="col" className="num">{LABELS[d]}</th>)}
          <th scope="col" className="num">Total</th>
        </tr>
      </thead>
      <tbody>
        {DECISIONS.map((c) => (
          <tr key={c}>
            <th scope="row">{LABELS[c]}</th>
            {DECISIONS.map((m) => (
              <td key={m} className={`num${c === m ? " diag" : ""}`}>{count(c, m)}</td>
            ))}
            <td className="num total">{count(c)}</td>
          </tr>
        ))}
        <tr className="total">
          <th scope="row">Total</th>
          {DECISIONS.map((m) => <td key={m} className="num">{count(undefined, m)}</td>)}
          <td className="num">{plays.length}</td>
        </tr>
      </tbody>
    </table>
  );
}
