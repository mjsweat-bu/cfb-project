import { useEffect, useState } from "react";
import { getJSON, type WhatIfResult } from "../api";
import { LABELS, TOSS_UP, situation } from "../data";
import { pct, signed } from "../format";
import { Metric, Metrics } from "./Metric";

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(x) ? Math.round(x) : lo));

/** Keeps what's typed (so the field can be cleared and retyped); sends values in range, and clamps on blur. */
function NumberField({ label, value, min, max, onChange }: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" min={min} max={max} value={text}
        onChange={(e) => {
          setText(e.target.value);
          const v = Number(e.target.value);
          if (e.target.value !== "" && Number.isInteger(v) && v >= min && v <= max) onChange(v);
        }}
        onBlur={() => { const v = clamp(Number(text === "" ? value : text), min, max); setText(String(v)); onChange(v); }} />
    </label>
  );
}

export function WhatIfPage({ season, team, onTeam }: { season: number; team: string; onTeam: (team: string) => void }) {
  const [teams, setTeams] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quarter, setQuarter] = useState(2);
  const [mins, setMins] = useState(8);
  const [secs, setSecs] = useState(0);
  const [ownSide, setOwnSide] = useState(false);
  const [yardLine, setYardLine] = useState(35);
  const [toGo, setToGo] = useState(3);
  const [margin, setMargin] = useState(0);
  const [result, setResult] = useState<WhatIfResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    setTeams(null);
    setError(null);
    getJSON<string[]>(`/api/whatif/teams?season=${season}`, ctl.signal)
      .then(setTeams)
      .catch((e) => e.name !== "AbortError" && setError(e.message));
    return () => ctl.abort();
  }, [season]);

  const current = teams?.includes(team) ? team : teams?.includes("Auburn") ? "Auburn" : teams?.[0];
  const ytg = ownSide ? 100 - yardLine : yardLine;
  const distance = Math.min(toGo, ytg);                          // past the goal line = 4th & goal
  const clock = Math.min(mins * 60 + secs, 900);

  useEffect(() => {
    if (!current) return;
    const ctl = new AbortController();
    const q = new URLSearchParams({ season: String(season), team: current, quarter: String(quarter), clock: String(clock),
      yards_to_goal: String(ytg), distance: String(distance), margin: String(margin) });
    const timer = setTimeout(() => {                             // wait for typing/sliding to settle
      setBusy(true);
      getJSON<WhatIfResult>(`/api/whatif?${q}`, ctl.signal)
        .then((r) => { setResult(r); setError(null); })
        .catch((e) => { if (e.name !== "AbortError") { setResult(null); setError(e.message); } })
        .finally(() => !ctl.signal.aborted && setBusy(false));
    }, 250);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [season, current, quarter, clock, ytg, distance, margin]);

  const lead = margin === 0 ? "tied" : margin > 0 ? `up ${margin}` : `down ${-margin}`;

  return (
    <>
      <h1>What would the model do?</h1>
      <p className="muted">Uses the team's strength, kicker and opponent from its most recent 4th down this season; you set the situation.</p>
      {error && <div className="card error">{error}</div>}
      {!teams && !error && (
        <div className="card loading"><div className="spinner" /> Loading this season's 4th downs (about 20 seconds the first time)…</div>
      )}

      {teams && !teams.length && <div className="card muted">No teams with a 4th down in {season}.</div>}
      {teams && current && (
        <>
          <section className="card whatif-form">
            <div className="whatif-col">
              <label className="field">
                <span>Team</span>
                <select value={current} onChange={(e) => onTeam(e.target.value)}>
                  {teams.map((n) => <option key={n}>{n}</option>)}
                </select>
              </label>
              <div className="field">
                <span>Quarter</span>
                <div className="seg">
                  {[1, 2, 3, 4].map((q) => (
                    <button key={q} className={q === quarter ? "on" : undefined} aria-pressed={q === quarter} onClick={() => setQuarter(q)}>Q{q}</button>
                  ))}
                </div>
              </div>
              <div className="field-row">
                <NumberField label="Minutes left in the quarter" value={mins} min={0} max={15} onChange={setMins} />
                <NumberField label="Seconds" value={secs} min={0} max={59} onChange={setSecs} />
              </div>
            </div>
            <div className="whatif-col">
              <div className="field">
                <span>Ball on</span>
                <div className="seg">
                  <button className={ownSide ? "on" : undefined} aria-pressed={ownSide} onClick={() => setOwnSide(true)}>Own side</button>
                  <button className={!ownSide ? "on" : undefined} aria-pressed={!ownSide} onClick={() => setOwnSide(false)}>Opponent's side</button>
                </div>
              </div>
              <div className="field-row">
                <NumberField label="Yard line" value={yardLine} min={1} max={50} onChange={setYardLine} />
                <NumberField label="Yards to go" value={toGo} min={1} max={99} onChange={setToGo} />
              </div>
              <label className="range">
                <span>Score (your team's lead): <b>{signed(margin)}</b></span>
                <input type="range" min={-35} max={35} value={margin} onChange={(e) => setMargin(+e.target.value)} />
              </label>
            </div>
          </section>

          <h2 className={`whatif-head${busy ? " stale" : ""}`}>
            {situation(distance, ytg)}, Q{quarter} {mins}:{String(secs).padStart(2, "0")}, {lead}
          </h2>
          {result && (
            <div className={busy ? "stale" : undefined}>
              <Metrics>
                <Metric label="Go for it" value={`${signed(result.ev_go, 2)} pts`} sub={`Converts ${pct(result.p_convert)} of the time`} />
                {result.ev_fg == null
                  ? <Metric label="Field goal" value="Out of range" sub={`${ytg + 17}-yard attempt`} />
                  : <Metric label="Field goal" value={`${signed(result.ev_fg, 2)} pts`}
                      sub={`${ytg + 17}-yard attempt, good ${pct(result.p_make)} of the time`} />}
                <Metric label="Punt" value={`${signed(result.ev_punt, 2)} pts`}
                  sub={`Opponent starts at about their own ${Math.round(100 - result.pred_opp_start)}`} />
              </Metrics>
              {result.margin < TOSS_UP
                ? <div className="callout info">Toss-up: {LABELS[result.recommend]} by only {result.margin.toFixed(2)} expected points.</div>
                : <div className="callout good">Recommendation: <b>{LABELS[result.recommend]}</b>, by {result.margin.toFixed(2)} expected points over the next best option.</div>}
            </div>
          )}
          <p className="muted small">
            Expected points = the average points this possession is worth, counting the next score in the half either way.
            It values points, not wins, so late in a lopsided game trust it less.
          </p>
        </>
      )}
    </>
  );
}
