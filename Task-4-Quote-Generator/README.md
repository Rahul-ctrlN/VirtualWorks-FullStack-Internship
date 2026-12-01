# Words Worth Keeping — Quote Generator with History

A quiet, responsive quote journal for discovering thoughts through the DummyJSON public quotes API and saving the ones worth keeping. Flask fetches quotes and serves the app; SQLite stores only quotes the user explicitly saves, along with favourite status and saved time.

## Features

- Fetches real random quotes through the Flask backend.
- Saves selected quotes to persistent SQLite storage (nothing is saved merely by fetching).
- Prevents duplicate quote/author entries.
- Shows a searchable history with live text and author filtering.
- Filters the journal to favourite quotes and toggles favourites.
- Copies the current quote and author to the clipboard.
- Copies any saved history quote and author to the clipboard.
- Removes saved entries, with confirmation.
- Includes loading, empty, retry, success and error states.
- Responsive editorial layout with keyboard focus styles and reduced-motion support.

## Technologies

- Frontend: HTML, CSS and vanilla JavaScript
- Backend: Python 3 and Flask
- Database: SQLite
- External quote source: [DummyJSON Quotes API](https://dummyjson.com/docs/quotes)
- Fonts: DM Sans and Playfair Display, with system/serif fallbacks (Memorix is used as a preferred local heading fallback when available)

## Folder structure

```text
Task-4-Quote-Generator/
├── backend/
│   ├── .gitignore
│   └── app.py
├── frontend/
│   ├── index.html
│   ├── script.js
│   └── style.css
├── README.md
└── requirements.txt
```

`backend/quotes.db` is created automatically on first startup and is intentionally ignored by Git. The app creates the `quotes` table automatically, including an `is_favorite` flag; it does not seed example or fabricated quote records.

## Installation

Use Python 3.9 or newer. From this folder, create and activate a virtual environment, then install dependencies:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

On macOS/Linux, activate with `source .venv/bin/activate` instead.

## Run the application

From the `Task-4-Quote-Generator` directory:

```powershell
python backend/app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000). The backend needs internet access to retrieve new quotes. Saved journal entries remain available from SQLite when the app restarts.

To use a different SQLite file, set `QUOTE_DATABASE_PATH` before starting Flask. The default database is `backend/quotes.db`.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/quote/random` | Fetch a quote from DummyJSON and validate its response |
| `POST` | `/api/quotes` | Save a quote (expects JSON `quote`, `author`, optional `source_id`) |
| `GET` | `/api/quotes` | Retrieve saved quotes, newest first |
| `PATCH` | `/api/quotes/<id>/favorite` | Set JSON boolean `is_favorite` |
| `DELETE` | `/api/quotes/<id>` | Remove a saved quote |

## How the pieces communicate

The browser makes asynchronous requests to same-origin Flask API routes. Flask requests a random quote from DummyJSON, validates the returned quote and author, then sends JSON to the browser. When Save is clicked, the browser posts that quote to Flask; Flask validates the fields and stores them in SQLite using parameterized SQL. History, favourite changes and deletion use their corresponding Flask endpoints and SQLite operations. On refresh, the browser requests the saved history again, so the collection comes from the database rather than frontend sample data. The external API is called only by Flask, keeping upstream handling and timeouts on the server.
