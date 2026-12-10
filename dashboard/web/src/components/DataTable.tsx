import { useMemo, useState, type ReactNode } from "react";

export interface Column<T> {
  key: string;
  label: string;
  help?: string;
  num?: boolean;
  /** The value sorted on; also shown when there's no render. */
  value: (row: T) => number | string | null;
  render?: (row: T) => ReactNode;
}

/** A table whose columns sort on click (again to reverse), with a sticky header inside a scroll box. */
export function DataTable<T>({ rows, columns, rowKey, maxHeight, initialSort, empty = "No 4th downs match." }: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  maxHeight?: number;
  initialSort?: { key: string; desc: boolean };
  empty?: string;
}) {
  const [sort, setSort] = useState(initialSort ?? null);

  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    const dir = sort.desc ? -1 : 1;
    return [...rows].sort((a, b) => {
      const x = col.value(a), y = col.value(b);
      if (x == null) return y == null ? 0 : 1;             // blanks last either way
      if (y == null) return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * dir;
    });
  }, [rows, columns, sort]);

  const click = (c: Column<T>) =>
    setSort((s) => (s?.key === c.key ? { key: c.key, desc: !s.desc } : { key: c.key, desc: !!c.num }));

  return (
    <div className="table-scroll" style={maxHeight ? { maxHeight } : undefined}>
      <table className="table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.num ? "num" : undefined} title={c.help}
                aria-sort={sort?.key === c.key ? (sort.desc ? "descending" : "ascending") : undefined}>
                <button className="sort-btn" onClick={() => click(c)}>
                  {c.label}
                  {c.help && <span className="help-dot" aria-hidden>?</span>}
                  <span className="sort-arrow" aria-hidden>{sort?.key === c.key ? (sort.desc ? "▼" : "▲") : ""}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={rowKey(r)}>
              {columns.map((c) => (
                <td key={c.key} className={c.num ? "num" : undefined}>
                  {c.render ? c.render(r) : (c.value(r) ?? "–")}
                </td>
              ))}
            </tr>
          ))}
          {!sorted.length && (
            <tr>
              <td colSpan={columns.length} className="muted">{empty}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
