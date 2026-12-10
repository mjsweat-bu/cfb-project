"""Fourth-down decisions dashboard API, for the React front end in dashboard/web.

    .venv/bin/python -m uvicorn app:app --app-dir dashboard/api --port 8001     (from the repo root)

Two data sources, picked automatically:
  * live: marts.fourth_down_decisions in the project database, which
    `python -m cfb.models.fourth_down --season <year>` fills.
  * snapshot: dashboard/snapshot/fourth_down_decisions.parquet, written by
    `python -m cfb.models.fourth_down --export`. Used when the cfb package or the database
    isn't available.

Endpoints (all GET, JSON):
    /api/meta                     data source, seasons, snapshot date, whether the what-if calculator runs
    /api/decisions?season=2025    every scored 4th down that season, as {"columns": [...], "data": [[...], ...]};
                                  the page filters and aggregates in the browser
    /api/whatif/teams?season=     offenses with a 4th down that season (what-if only)
    /api/whatif?season=&team=&quarter=&clock=&yards_to_goal=&distance=&margin=
                                  the four models on one situation (what-if only)

The what-if calculator needs the live database, the saved models in models/ and TensorFlow. The
first call for a season loads its plays (about 20 seconds); both are cached after that.

Reads only. Binds to localhost; with the live source it uses the database credentials in .env, so
don't expose it to a network. If dashboard/web/dist exists (npm run build), it's served at /.
"""
import importlib.util
import threading
import time
from collections import defaultdict
from pathlib import Path
from typing import Annotated

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

DASHBOARD = Path(__file__).resolve().parents[1]
SNAPSHOT = DASHBOARD / "snapshot" / "fourth_down_decisions.parquet"
DIST = DASHBOARD / "web" / "dist"
CACHE_SECONDS = 300

try:                                   # the project package: only installed where the database is
    from cfb import config
    from cfb.models import fourth_down as fd
except ImportError:
    fd = config = None

# what the page needs from each scored 4th down
COLUMNS = ["play_id", "week", "season_type", "offense", "defense", "conf", "division", "period",
           "score_margin", "distance", "yards_to_goal", "coach_decision", "recommend",
           "p_convert", "p_make", "margin", "ep_lost"]

app = FastAPI(title="cfb 4th-down decisions")
app.add_middleware(GZipMiddleware, minimum_size=1000)

_cache: dict = {}
_key_locks: defaultdict = defaultdict(threading.Lock)
_locks_lock = threading.Lock()


def cached(key, fn, ttl=CACHE_SECONDS):
    """fn() once per key per ttl seconds (ttl=None: keep for the life of the process).
    One lock per key, so a slow load (a season's plays, the models) doesn't block the other endpoints."""
    with _locks_lock:
        lock = _key_locks[key]
    with lock:
        hit = _cache.get(key)
        if hit and (ttl is None or time.time() - hit[0] < ttl):
            return hit[1]
        value = fn()
        _cache[key] = (time.time(), value)
        return value


def _load_all():
    """Every scored 4th down, and where it came from: ('live' | 'snapshot' | None, DataFrame)."""
    if fd is not None:
        try:
            return "live", fd.load_scored()
        except Exception:                  # database not running: fall back to the snapshot
            pass
    if SNAPSHOT.exists():
        return "snapshot", pd.read_parquet(SNAPSHOT)
    return None, pd.DataFrame()


def load_all():
    return cached("all", _load_all)


def whatif_available(source):
    """The models need the database, the saved model files and TensorFlow."""
    if source != "live" or fd is None:
        return False
    if any(not (config.MODELS_DIR / f).exists() for f in fd.MODEL_FILES):
        return False
    return importlib.util.find_spec("tensorflow") is not None


def require_whatif(season):
    source, scored = load_all()
    if not whatif_available(source):
        raise HTTPException(503, "The what-if calculator needs the database, the saved models in models/ "
                                 "and TensorFlow.")
    if season not in set(scored["season"].unique()):           # don't load (and cache) seasons with no data
        raise HTTPException(404, f"No scored 4th downs in {season}.")


# ---------- endpoints ----------

@app.get("/api/meta")
def meta():
    source, scored = load_all()
    if source is None or scored.empty:
        return {"source": None, "seasons": [], "scored_at": None, "whatif": False}
    scored_at = pd.to_datetime(scored["scored_at"]).max()
    return {
        "source": source,
        "seasons": sorted((int(s) for s in scored["season"].unique()), reverse=True),
        "scored_at": None if pd.isna(scored_at) else scored_at.isoformat(),
        "whatif": whatif_available(source),
    }


@app.get("/api/decisions")
def decisions(season: int):
    _, scored = load_all()
    if scored.empty:
        raise HTTPException(503, "No scored 4th downs found. Start the database and score a season with "
                                 "`python -m cfb.models.fourth_down --season 2025`, or export a snapshot "
                                 "with `--export`.")
    df = scored.loc[scored["season"] == season, COLUMNS]
    if df.empty:
        raise HTTPException(404, f"No scored 4th downs in {season}.")
    body = df.to_json(orient="split", index=False, double_precision=4)
    return Response(body, media_type="application/json")


def _plays(season):
    return cached(("plays", season), lambda: fd.load_plays(season), ttl=None)


def _models():
    return cached("models", fd.load_models, ttl=None)


@app.get("/api/whatif/teams")
def whatif_teams(season: int):
    require_whatif(season)
    return sorted(_plays(season)["offense"].unique().tolist())


@app.get("/api/whatif")
def whatif(season: int, team: str,
           quarter: Annotated[int, Query(ge=1, le=4)],
           clock: Annotated[int, Query(ge=0, le=900, description="seconds left in the quarter")],
           yards_to_goal: Annotated[int, Query(ge=1, le=99)],
           distance: Annotated[int, Query(ge=1, le=99)],
           margin: Annotated[int, Query(ge=-99, le=99, description="offense's lead")]):
    require_whatif(season)
    plays = _plays(season)
    team_plays = plays[plays["offense"] == team]
    if team_plays.empty:
        raise HTTPException(404, f"{team} has no 4th downs in {season}.")
    distance = min(distance, yards_to_goal)                        # past the goal line = 4th & goal

    base = team_plays.iloc[[-1]]                                   # latest 4th down: current team strength
    row = fd.scenario(base, yards_to_goal, distance)
    row["score_margin"] = margin
    row["period"] = quarter
    row["sec_left_in_half"] = clock + (900 if quarter in (1, 3) else 0)
    row["sec_left_in_game"] = (4 - quarter) * 900 + clock
    r = fd.score(row, _models()).iloc[0]

    def num(x):
        return None if pd.isna(x) else float(x)

    return {
        "distance": distance, "yards_to_goal": yards_to_goal,
        "ev_go": num(r["ev_go"]), "ev_fg": num(r["ev_fg"]), "ev_punt": num(r["ev_punt"]),
        "p_convert": num(r["p_convert"]), "p_make": num(r["p_make"]),
        "pred_opp_start": num(r["pred_opp_start"]),
        "recommend": r["recommend"], "margin": num(r["margin"]) or 0.0,
    }


# ---------- the built front end ----------

app.mount("/assets", StaticFiles(directory=DIST / "assets", check_dir=False), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def spa(path: str):
    """Files from dashboard/web/dist, and index.html for any other page URL. Nothing outside dist:
    the path is resolved first, so '..' (or %2e%2e / ..%2f) can't climb out to .env and the like."""
    if path == "api" or path.startswith("api/"):
        raise HTTPException(404, "No such endpoint.")
    root = DIST.resolve()
    index = root / "index.html"
    if not index.is_file():
        raise HTTPException(404, "The front end isn't built: cd dashboard/web && npm install && npm run build")
    f = (root / path).resolve()
    return FileResponse(f if path and f.is_file() and f.is_relative_to(root) else index)
