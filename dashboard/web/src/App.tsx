import { useCallback, useEffect, useMemo, useState } from "react";
import { getJSON, readUrl, writeUrl } from "./api";
import { toPlays, type Meta, type Play } from "./data";
import { LeaguePage } from "./components/LeaguePage";
import { TeamPage } from "./components/TeamPage";
import { WeekPage } from "./components/WeekPage";
import { WhatIfPage } from "./components/WhatIfPage";

type Page = "league" | "team" | "week" | "whatif";
const PAGE_LABELS: Record<Page, string> = { league: "League", team: "Team", week: "Week", whatif: "What if" };

export default function App() {
  const url = readUrl();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<Page>((url.get("page") as Page) ?? "league");
  const [season, setSeason] = useState<number | null>(Number(url.get("season")) || null);
  const [team, setTeam] = useState(url.get("team") ?? "Auburn");
  const [week, setWeek] = useState(url.get("week") ?? "");
  const [fbsOnly, setFbsOnly] = useState(url.get("fbs") !== "0");
  const [maxMargin, setMaxMargin] = useState(() => {
    const v = Number(url.get("within") ?? NaN);
    return Number.isFinite(v) ? Math.min(60, Math.max(0, Math.round(v))) : 16;
  });
  const [byseason, setBySeason] = useState<Record<number, Play[]>>({});

  useEffect(() => {
    getJSON<Meta>("/api/meta").then(setMeta).catch((e) => setError(e.message));
  }, []);

  const pages: Page[] = ["league", "team", "week", ...(meta?.whatif ? (["whatif"] as Page[]) : [])];
  const currentPage = pages.includes(page) ? page : "league";
  const currentSeason = meta && (season != null && meta.seasons.includes(season) ? season : meta.seasons[0]);
  const plays = currentSeason != null ? byseason[currentSeason] : undefined;

  useEffect(() => {
    if (currentSeason == null || byseason[currentSeason]) return;
    setError(null);
    const ctl = new AbortController();
    getJSON<{ columns: string[]; data: unknown[][] }>(`/api/decisions?season=${currentSeason}`, ctl.signal)
      .then((t) => setBySeason((m) => ({ ...m, [currentSeason]: toPlays(t) })))
      .catch((e) => e.name !== "AbortError" && setError(e.message));
    return () => ctl.abort();
  }, [currentSeason, byseason]);

  useEffect(() => {
    if (!meta) return;
    writeUrl({ page: currentPage === "league" ? null : currentPage,
      season: currentSeason === meta.seasons[0] ? null : currentSeason,
      team: currentPage === "team" || currentPage === "whatif" ? team : null,
      week: currentPage === "week" ? week : null, fbs: fbsOnly ? null : 0, within: maxMargin === 16 ? null : maxMargin });
  }, [meta, currentPage, currentSeason, team, week, fbsOnly, maxMargin]);

  const filtered = useMemo(
    () => plays?.filter((p) => Math.abs(p.score_margin) <= maxMargin && (!fbsOnly || p.division === "fbs")),
    [plays, maxMargin, fbsOnly]);

  const openTeam = useCallback((t: string) => { setTeam(t); setPage("team"); window.scrollTo(0, 0); }, []);

  if (error && !meta) return <div className="page"><div className="card error">{error}</div></div>;
  if (!meta) return <div className="page"><div className="card loading"><div className="spinner" /> Loading…</div></div>;
  if (!meta.source || !meta.seasons.length) {
    return (
      <div className="page"><div className="card error">
        No scored 4th downs found. Start the database and score a season with{" "}
        <code>python -m cfb.models.fourth_down --season 2025</code>, or export a snapshot with <code>--export</code>.
      </div></div>
    );
  }

  return (
    <div className="page">
      <header className="top">
        <div className="brand">4th Down Decisions</div>
        <nav className="tabs" aria-label="Pages">
          {pages.map((p) => (
            <button key={p} className={p === currentPage ? "on" : undefined} aria-current={p === currentPage ? "page" : undefined}
              onClick={() => setPage(p)}>{PAGE_LABELS[p]}</button>
          ))}
        </nav>
      </header>

      <div className="filters">
        <label className="field inline">
          <span>Season</span>
          <select value={currentSeason ?? ""} onChange={(e) => setSeason(Number(e.target.value))}>
            {meta.seasons.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        {currentPage !== "whatif" && (
          <>
            <label className="check">
              <input type="checkbox" checked={fbsOnly} onChange={(e) => setFbsOnly(e.target.checked)} /> FBS offenses only
            </label>
            <label className="range inline" title="Expected points value points, not wins: a team down 30 should take risks the model calls mistakes. 16 = two scores.">
              <span>Score within <b>{maxMargin}</b> points</span>
              <input type="range" min={0} max={60} value={maxMargin} onChange={(e) => setMaxMargin(+e.target.value)} />
            </label>
          </>
        )}
      </div>

      <main className="stack">
        {error && <div className="card error">{error}</div>}
        {currentPage === "whatif" ? (
          <WhatIfPage season={currentSeason!} team={team} onTeam={setTeam} />
        ) : !filtered ? (error ? null :
          <div className="card loading"><div className="spinner" /> Loading {currentSeason}…</div>
        ) : currentPage === "league" ? (
          <LeaguePage season={currentSeason!} plays={filtered} onTeam={openTeam} />
        ) : currentPage === "team" ? (
          <TeamPage season={currentSeason!} plays={filtered} team={team} onTeam={setTeam} />
        ) : (
          <WeekPage season={currentSeason!} plays={filtered} week={week} onWeek={setWeek} />
        )}
      </main>

      <footer className="foot muted small">
        <p>
          Expected points lost = the model's best option minus the coach's choice. Close games only by default: expected
          points value points, not wins, so a team down 30 should take risks the model calls mistakes.
        </p>
        <p>The go-for-it model runs a few points optimistic on 4th &amp; 2 to 4th &amp; 7, so the model leans toward going for it there.</p>
        {meta.source === "snapshot" && meta.scored_at && (
          <p>
            Data snapshot from {new Date(meta.scored_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}.
            The what-if calculator needs the database and the saved models.
          </p>
        )}
      </footer>
    </div>
  );
}
