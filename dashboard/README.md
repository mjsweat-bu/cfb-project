# 4th-down decisions dashboard

How did coaches' 4th-down calls compare with the project's four-model decision tool
(`src/cfb/models/fourth_down.py`)? A React page over a small FastAPI server.

| Page | What it shows |
|---|---|
| League | Headline numbers, team rankings by expected points lost per 4th down (filter by conference and a minimum number of 4th downs; click a team for its report), and coach go-for-it rate against EP lost per team |
| Team | One offense: rank, coach-vs-model table, EP lost by week, every 4th down costliest first |
| Week | One regular-season week or the postseason: the 10 costliest calls and the 10 clearest go-for-it calls |
| What if | Set a situation (team, quarter, clock, spot, distance, score) and see the value of each option. Only shown when the models can run (see below) |

The season, "FBS offenses only" and "Score within N points" filters apply to every page. The page,
season, team and week are kept in the link, so a view can be bookmarked. Every table sorts by clicking
a column header.

## Run it

Needs the project's Python environment and Node 20.19+.

```bash
# once, and after changing the front end
cd dashboard/web && npm install && npm run build && cd ../..

# then, from the repo root
.venv/bin/python -m uvicorn app:app --app-dir dashboard/api --port 8001
```

Open <http://127.0.0.1:8001>. The API serves the built page too, so that's the only process.
(Port 8001, so it can run next to the fantasy-bball dashboard on 8000.)

**Working on the front end:** run the same `uvicorn` command, and in a second terminal
`cd dashboard/web && npm run dev`, then open <http://127.0.0.1:5173> (hot reload; `/api` is proxied to :8001).

## Data

The API picks its source the first time it's asked, and again every 5 minutes:

- **live**: `marts.fourth_down_decisions` in the project database, filled by
  `python -m cfb.models.fourth_down --season <year>`.
- **snapshot**: `dashboard/snapshot/fourth_down_decisions.parquet`, written by
  `python -m cfb.models.fourth_down --export`. Used when the `cfb` package or the database isn't
  available. In that case the API needs only `dashboard/requirements.txt`.

The browser downloads a season's 4th downs once (about 300 KB gzipped) and does the filtering and
aggregation itself, so the sliders respond without a round trip.

The **what-if calculator** needs the live database, the five saved model files in `models/`
(`ep_model.joblib`, `fg_model.joblib`, `punt_model.joblib`, `go_model.keras`, `go_prep.joblib`) and
TensorFlow. If any of those is missing, the tab is hidden. The first request for a season loads its plays
(about 20 seconds); the plays and models stay cached while the server runs.

| Endpoint | Returns |
|---|---|
| `GET /api/meta` | Data source, seasons, when the decisions were scored, whether what-if runs |
| `GET /api/decisions?season=2025` | That season's scored 4th downs, as `{"columns": [...], "data": [[...]]}` |
| `GET /api/whatif/teams?season=2025` | Offenses with a 4th down that season |
| `GET /api/whatif?season=&team=&quarter=&clock=&yards_to_goal=&distance=&margin=` | The value of each option, P(convert), P(make), the opponent's expected start after a punt, and the recommendation |

Everything is read-only. The server binds to localhost; with the live source it uses the database
credentials in `.env`, so don't expose it to a network as-is.
