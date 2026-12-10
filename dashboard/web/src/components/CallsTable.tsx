import { LABELS, type Play } from "../data";
import { fixed, signed } from "../format";
import { DataTable, type Column } from "./DataTable";

const COLUMNS: Column<Play>[] = [
  { key: "week", label: "Week", num: true, value: (p) => (p.season_type === "postseason" ? 100 + p.week : p.week),
    render: (p) => (p.season_type === "postseason" ? "Post" : p.week) },
  { key: "offense", label: "Offense", value: (p) => p.offense },
  { key: "defense", label: "Opponent", value: (p) => p.defense },
  { key: "period", label: "Qtr", num: true, value: (p) => p.period },
  { key: "score", label: "Score", num: true, help: "Offense's lead (negative = trailing)",
    value: (p) => p.score_margin, render: (p) => signed(p.score_margin) },
  { key: "situation", label: "Situation", value: (p) => p.yards_to_goal, render: (p) => <span className="nowrap">{p.situation}</span> },
  { key: "coach", label: "Coach", value: (p) => LABELS[p.coach_decision],
    render: (p) => <span className={p.agree ? undefined : "disagree"}>{LABELS[p.coach_decision]}</span> },
  { key: "model", label: "Model", value: (p) => LABELS[p.recommend] },
  { key: "p_convert", label: "P(convert)", num: true, value: (p) => p.p_convert, render: (p) => fixed(p.p_convert, 2) },
  { key: "p_make", label: "P(make)", num: true, value: (p) => p.p_make, render: (p) => fixed(p.p_make, 2) },
  { key: "margin", label: "Margin", num: true, help: "How far the model's choice beats its second choice, in points",
    value: (p) => p.margin, render: (p) => fixed(p.margin, 2) },
  { key: "ep_lost", label: "EP lost", num: true, help: "Model's best option minus the coach's choice, in points",
    value: (p) => p.ep_lost, render: (p) => fixed(p.ep_lost, 2) },
];

/** 4th downs as a readable, sortable table. Rows come in already ordered; the headers re-sort them. */
export function CallsTable({ plays, maxHeight }: { plays: Play[]; maxHeight?: number }) {
  return <DataTable rows={plays} columns={COLUMNS} rowKey={(p) => p.play_id} maxHeight={maxHeight} />;
}
