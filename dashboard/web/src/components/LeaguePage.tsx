import { useMemo, useState } from "react";
import { headline, teamTable, type Play, type TeamRow } from "../data";
import { fixed, int, pct } from "../format";
import { AggressionScatter } from "./Charts";
import { DataTable, type Column } from "./DataTable";
import { Metric, Metrics } from "./Metric";

const TEAM_COLUMNS: Column<TeamRow>[] = [
  { key: "rank", label: "Rank", num: true, value: (t) => t.rank },
  { key: "offense", label: "Team", value: (t) => t.offense },
  { key: "conf", label: "Conference", value: (t) => t.conf },
  { key: "fourth_downs", label: "4th downs", num: true, value: (t) => t.fourth_downs },
  { key: "agree", label: "Agreed with model", num: true, value: (t) => t.agree, render: (t) => pct(t.agree) },
  { key: "coach_go", label: "Coach go rate", num: true, value: (t) => t.coach_go, render: (t) => pct(t.coach_go) },
  { key: "model_go", label: "Model go rate", num: true, value: (t) => t.model_go, render: (t) => pct(t.model_go) },
  { key: "ep_lost_per", label: "EP lost per 4th down", num: true, value: (t) => t.ep_lost_per, render: (t) => fixed(t.ep_lost_per, 3) },
  { key: "ep_lost_total", label: "EP lost (total)", num: true, value: (t) => t.ep_lost_total, render: (t) => fixed(t.ep_lost_total, 1) },
];

export function LeaguePage({ season, plays, onTeam }: { season: number; plays: Play[]; onTeam: (team: string) => void }) {
  const [confs, setConfs] = useState<string[]>([]);
  const [minPlays, setMinPlays] = useState(40);

  const h = headline(plays);
  const allConfs = useMemo(() => [...new Set(plays.map((p) => p.conf).filter((c): c is string => !!c))].sort(), [plays]);
  const teams = useMemo(() => {
    const sel = confs.filter((c) => allConfs.includes(c));
    return teamTable(sel.length ? plays.filter((p) => p.conf && sel.includes(p.conf)) : plays, minPlays);
  }, [plays, confs, allConfs, minPlays]);

  const toggle = (c: string) => setConfs((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));
  const columns = useMemo(() => TEAM_COLUMNS.map((c) => c.key !== "offense" ? c : {
    ...c, render: (t: TeamRow) => <button className="linkish" onClick={() => onTeam(t.offense)}>{t.offense}</button>,
  }), [onTeam]);

  return (
    <>
      <h1>{season} 4th-down decisions</h1>
      <Metrics>
        <Metric label="4th downs" value={int(h.n)} />
        <Metric label="Coaches agreed with the model" value={pct(h.agree)} />
        <Metric label="Expected points lost per 4th down" value={fixed(h.epLostPer, 3)} />
        <Metric label="Go-for-it rate: coaches vs model" value={`${pct(h.coachGo)} vs ${pct(h.modelGo)}`} />
      </Metrics>

      <section className="card">
        <div className="card-head">
          <h2>Team rankings</h2>
          <span className="muted">Rank 1 = fewest expected points lost per 4th down. Click a team for its report.</span>
        </div>
        <div className="controls">
          <div className="chips" role="group" aria-label="Conferences">
            <span className="muted small">Conferences{confs.length ? "" : " (all)"}:</span>
            {allConfs.map((c) => (
              <button key={c} className={`chip${confs.includes(c) ? " on" : ""}`} aria-pressed={confs.includes(c)} onClick={() => toggle(c)}>
                {c}
              </button>
            ))}
            {confs.length > 0 && <button className="chip ghost" onClick={() => setConfs([])}>Clear</button>}
          </div>
          <label className="range">
            <span>Minimum 4th downs per team: <b>{minPlays}</b></span>
            <input type="range" min={10} max={100} value={minPlays} onChange={(e) => setMinPlays(+e.target.value)} />
          </label>
        </div>
        <DataTable rows={teams} columns={columns} rowKey={(t) => t.offense} maxHeight={420}
          initialSort={{ key: "rank", desc: false }} empty="No teams have that many 4th downs." />
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Aggressiveness vs expected points lost</h2>
          <span className="muted">One dot per team in the rankings above</span>
        </div>
        <AggressionScatter teams={teams} />
      </section>
    </>
  );
}
