/** Scored 4th downs from the API, and the aggregations the pages share. */

export type Decision = "go" | "fg" | "punt";
export const DECISIONS: Decision[] = ["go", "fg", "punt"];
export const LABELS: Record<Decision, string> = { go: "Go for it", fg: "Field goal", punt: "Punt" };
export const TOSS_UP = 0.3; // margins under this many points are close calls

export interface Play {
  play_id: string;
  week: number;
  season_type: "regular" | "postseason";
  offense: string;
  defense: string;
  conf: string | null;
  division: string | null;
  period: number;
  score_margin: number;
  distance: number;
  yards_to_goal: number;
  coach_decision: Decision;
  recommend: Decision;
  p_convert: number | null;
  p_make: number | null;
  margin: number;
  ep_lost: number;
  // added in the browser
  situation: string;
  agree: boolean;
}

export interface Meta {
  source: "live" | "snapshot" | null;
  seasons: number[];
  scored_at: string | null;
  whatif: boolean;
}

/** Yards to goal as a yard line: 'own 25', 'opp 35', 'midfield'. */
export function spot(ytg: number) {
  if (ytg === 50) return "midfield";
  return ytg > 50 ? `own ${100 - ytg}` : `opp ${ytg}`;
}

export const situation = (distance: number, ytg: number) =>
  `4th & ${distance >= ytg ? "goal" : distance} at ${spot(ytg)}`;

/** The API's {columns, data} table as row objects, with the display columns added. */
export function toPlays(t: { columns: string[]; data: unknown[][] }): Play[] {
  return t.data.map((row) => {
    const p = Object.fromEntries(t.columns.map((c, i) => [c, row[i]])) as unknown as Play;
    p.situation = situation(p.distance, p.yards_to_goal);
    p.agree = p.coach_decision === p.recommend;
    return p;
  });
}

export function mean<T>(rows: T[], f: (r: T) => number | boolean): number | null {
  if (!rows.length) return null;
  let s = 0;
  for (const r of rows) s += Number(f(r));
  return s / rows.length;
}

export const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0);

export interface TeamRow {
  rank: number;
  offense: string;
  conf: string | null;
  fourth_downs: number;
  agree: number;
  coach_go: number;
  model_go: number;
  ep_lost_per: number;
  ep_lost_total: number;
}

/** One row per offense, ranked by expected points lost per 4th down (1 = fewest). */
export function teamTable(plays: Play[], minPlays: number): TeamRow[] {
  const groups = new Map<string, Play[]>();
  for (const p of plays) {
    const k = `${p.offense}\u0000${p.conf ?? ""}`;
    const g = groups.get(k);
    if (g) g.push(p);
    else groups.set(k, [p]);
  }
  const rows: Omit<TeamRow, "rank">[] = [];
  for (const g of groups.values()) {
    if (g.length < minPlays) continue;
    rows.push({
      offense: g[0].offense,
      conf: g[0].conf,
      fourth_downs: g.length,
      agree: mean(g, (p) => p.agree)!,
      coach_go: mean(g, (p) => p.coach_decision === "go")!,
      model_go: mean(g, (p) => p.recommend === "go")!,
      ep_lost_per: mean(g, (p) => p.ep_lost)!,
      ep_lost_total: sum(g, (p) => p.ep_lost),
    });
  }
  rows.sort((a, b) => a.ep_lost_per - b.ep_lost_per || a.offense.localeCompare(b.offense));   // ties by name
  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}

/** The four headline numbers every page starts with. */
export function headline(plays: Play[]) {
  return {
    n: plays.length,
    agree: mean(plays, (p) => p.agree),
    epLostPer: mean(plays, (p) => p.ep_lost),
    epLostTotal: sum(plays, (p) => p.ep_lost),
    coachGo: mean(plays, (p) => p.coach_decision === "go"),
    modelGo: mean(plays, (p) => p.recommend === "go"),
  };
}
