import { useMemo } from "react";
import { headline, type Play } from "../data";
import { fixed, pct } from "../format";
import { CallsTable } from "./CallsTable";
import { Metric, Metrics } from "./Metric";

/** week is "1".."N" for the regular season or "post"; anything else picks the latest regular week. */
export function WeekPage({ season, plays, week, onWeek }: {
  season: number; plays: Play[]; week: string; onWeek: (week: string) => void;
}) {
  const regular = useMemo(
    () => [...new Set(plays.filter((p) => p.season_type === "regular").map((p) => p.week))].sort((a, b) => a - b),
    [plays]);
  const hasPost = plays.some((p) => p.season_type === "postseason");
  const options = [...regular.map(String), ...(hasPost ? ["post"] : [])];
  const current = options.includes(week) ? week : regular.length ? String(regular[regular.length - 1]) : options[0];
  const label = current === "post" ? "Postseason" : `Week ${current}`;

  const w = useMemo(() => plays.filter((p) =>
    current === "post" ? p.season_type === "postseason" : p.season_type === "regular" && String(p.week) === current),
  [plays, current]);
  const h = headline(w);
  const costliest = useMemo(() => [...w].sort((a, b) => b.ep_lost - a.ep_lost).slice(0, 10), [w]);
  const best = useMemo(() => w.filter((p) => p.coach_decision === "go" && p.recommend === "go")
    .sort((a, b) => b.margin - a.margin).slice(0, 10), [w]);

  if (!options.length) return <p className="muted">No 4th downs match these filters.</p>;

  return (
    <>
      <div className="title-row">
        <h1>{season} {label}: 4th-down decisions</h1>
        <label className="team-pick">
          <span className="muted">Week</span>
          <select value={current} onChange={(e) => onWeek(e.target.value)}>
            {options.map((o) => <option key={o} value={o}>{o === "post" ? "Postseason" : `Week ${o}`}</option>)}
          </select>
        </label>
      </div>
      <Metrics>
        <Metric label="4th downs" value={h.n} />
        <Metric label="Coaches agreed with the model" value={pct(h.agree)} />
        <Metric label="Expected points lost" value={fixed(h.epLostTotal, 1)} />
      </Metrics>

      <section className="card">
        <div className="card-head"><h2>Costliest calls</h2></div>
        <CallsTable plays={costliest} />
      </section>
      <section className="card">
        <div className="card-head">
          <h2>Best go-for-it calls</h2>
          <span className="muted">The coach went for it and the model agreed, clearest calls first.</span>
        </div>
        <CallsTable plays={best} />
      </section>
    </>
  );
}
