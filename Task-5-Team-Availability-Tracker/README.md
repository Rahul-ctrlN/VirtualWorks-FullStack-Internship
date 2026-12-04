# TEAMSPACE — Team Availability Tracker

A responsive team directory for keeping current availability in view. The Flask API serves the interface, reads and updates member records in SQLite, and returns database-backed summary counts. There is no login or signup.

## Features

- Eight realistic team members are inserted only when the database table is empty.
- Summary cards show live total, available and unavailable counts.
- Availability switches persist through the Flask API and SQLite.
- Search matches member name, role and department.
- All, Available and Unavailable filters combine with the search query.
- Failed updates restore the prior toggle and status, then show an error toast.
- Includes initial loading, retry, empty-result, keyboard focus and reduced-motion states.
- Responsive summary cards and member rows for desktop, tablet and mobile.

## Technologies

- Frontend: HTML5, CSS3 and vanilla JavaScript
- Backend: Python 3 and Flask
- Database: SQLite
- Communication: Fetch API with JSON
- Font: DM Sans with system sans-serif fallbacks

## Folder structure

```text
Task-5-Team-Availability-Tracker/
├── backend/
│   ├── .gitignore
│   ├── app.py
│   ├── database.py
│   └── teamspace.db     # created automatically; ignored by Git
├── frontend/
│   ├── index.html
│   ├── script.js
│   └── style.css
├── README.md
└── requirements.txt
```

The database and `team_members` table are created automatically on first startup. The sample team is inserted only if the table contains no members. Set `TEAM_DATABASE_PATH` to use a different database file.

## Install

From the Task 5 folder, create and activate a virtual environment and install Flask:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

On macOS or Linux, activate with `source .venv/bin/activate`.

## Run

From `Task-5-Team-Availability-Tracker`:

```powershell
python backend/app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000).

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/` | Serve the application |
| `GET` | `/api/members` | Retrieve all members from SQLite |
| `GET` | `/api/summary` | Retrieve the current availability totals |
| `PATCH` | `/api/members/<id>/availability` | Update JSON boolean `is_available` |

## How it works

The browser fetches member records and summary totals from Flask when the page loads. A switch sends the member ID and new boolean value to the PATCH endpoint. Flask validates the JSON and ID, updates SQLite using a parameterized statement, and returns the updated record and fresh summary. The browser then refreshes its in-memory member list and summary cards. Search and filters run locally against the fetched database records; refreshing reloads the persisted values from SQLite.
