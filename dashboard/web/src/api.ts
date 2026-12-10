export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function getJSON<T>(url: string, signal?: AbortSignal): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "Can't reach the API. Is it running? (see dashboard/README.md)");
  }
  if (!r.ok) {
    let msg = r.statusText;
    try {
      const body = await r.json();
      msg = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? body);
    } catch {
      /* not JSON */
    }
    throw new ApiError(r.status, msg || `HTTP ${r.status}`);
  }
  return r.json() as Promise<T>;
}

export interface WhatIfResult {
  distance: number;
  yards_to_goal: number;
  ev_go: number;
  ev_fg: number | null;
  ev_punt: number;
  p_convert: number;
  p_make: number | null;
  pred_opp_start: number;
  recommend: "go" | "fg" | "punt";
  margin: number;
}

/** Page state kept in the URL (?page=team&season=2025&team=Auburn), so a view can be bookmarked. */
export function readUrl() {
  return new URLSearchParams(window.location.search);
}

export function writeUrl(values: Record<string, string | number | null | undefined>) {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(values)) {
    if (v == null || v === "") url.searchParams.delete(k);
    else url.searchParams.set(k, String(v));
  }
  window.history.replaceState(null, "", url);
}
