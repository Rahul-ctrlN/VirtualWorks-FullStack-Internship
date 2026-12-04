"""SQLite helpers and first-run data initialization for TEAMSPACE."""

from contextlib import closing
import os
import sqlite3


BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_PATH = os.environ.get(
    "TEAM_DATABASE_PATH", os.path.join(BACKEND_DIR, "teamspace.db")
)

SAMPLE_MEMBERS = (
    ("Alex Morgan", "Software Engineer", "Engineering", 1, "AM"),
    ("Priya Shah", "UI/UX Designer", "Design", 1, "PS"),
    ("Jordan Lee", "Project Manager", "Operations", 0, "JL"),
    ("Maya Patel", "Backend Developer", "Engineering", 1, "MP"),
    ("Noah Williams", "Frontend Developer", "Engineering", 0, "NW"),
    ("Sofia Chen", "QA Engineer", "Quality Assurance", 1, "SC"),
    ("Ethan Brooks", "Data Analyst", "Analytics", 1, "EB"),
    ("Amara Okafor", "Product Designer", "Design", 0, "AO"),
)


def get_connection():
    connection = sqlite3.connect(DATABASE_PATH, timeout=5)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database():
    """Create the schema and seed exactly once when no members exist."""
    with closing(get_connection()) as connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS team_members (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL CHECK(length(trim(full_name)) > 0),
                job_role TEXT NOT NULL CHECK(length(trim(job_role)) > 0),
                department TEXT NOT NULL CHECK(length(trim(department)) > 0),
                is_available INTEGER NOT NULL DEFAULT 0 CHECK(is_available IN (0, 1)),
                avatar_initials TEXT NOT NULL CHECK(length(trim(avatar_initials)) > 0),
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
            )"""
        )
        count = connection.execute("SELECT COUNT(*) FROM team_members").fetchone()[0]
        if count == 0:
            connection.executemany(
                """INSERT INTO team_members
                   (full_name, job_role, department, is_available, avatar_initials)
                   VALUES (?, ?, ?, ?, ?)""",
                SAMPLE_MEMBERS,
            )
        connection.commit()


def member_to_dict(row):
    member = dict(row)
    member["is_available"] = bool(member["is_available"])
    return member
