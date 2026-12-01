"""Flask API and SQLite persistence for Words Worth Keeping."""

from contextlib import closing
import json
import logging
import os
import sqlite3
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from flask import Flask, jsonify, request, send_from_directory


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND = os.path.join(ROOT, "frontend")
DATABASE = os.environ.get(
    "QUOTE_DATABASE_PATH", os.path.join(os.path.dirname(os.path.abspath(__file__)), "quotes.db")
)
QUOTE_API_URL = "https://dummyjson.com/quotes/random"
MAX_TEXT_LENGTH = 5000
MAX_AUTHOR_LENGTH = 300

app = Flask(__name__, static_folder=FRONTEND, static_url_path="")
app.json.sort_keys = False
logging.basicConfig(level=logging.INFO)


def connect_db():
    connection = sqlite3.connect(DATABASE, timeout=5)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database():
    """Create the history table on startup without inserting sample content."""
    with closing(connect_db()) as connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS quotes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                quote_text TEXT NOT NULL CHECK(length(trim(quote_text)) > 0),
                author TEXT NOT NULL CHECK(length(trim(author)) > 0),
                source_id TEXT,
                is_favorite INTEGER NOT NULL DEFAULT 0 CHECK(is_favorite IN (0, 1)),
                saved_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                UNIQUE(quote_text, author)
            )"""
        )
        columns = {row[1] for row in connection.execute("PRAGMA table_info(quotes)")}
        # Migrate the earlier local test schema without losing its saved rows.
        if "favorite" in columns and "is_favorite" not in columns:
            connection.execute("ALTER TABLE quotes RENAME COLUMN favorite TO is_favorite")
        connection.commit()


def quote_row(row):
    item = dict(row)
    item["is_favorite"] = bool(item["is_favorite"])
    return item


@app.errorhandler(sqlite3.Error)
def handle_database_error(error):
    app.logger.exception("SQLite operation failed: %s", error)
    return jsonify({"error": "The quote journal is temporarily unavailable. Please try again."}), 500


@app.get("/")
def index():
    return send_from_directory(FRONTEND, "index.html")


@app.get("/api/quote/random")
def random_quote():
    upstream_request = Request(
        QUOTE_API_URL,
        headers={"Accept": "application/json", "User-Agent": "WordsWorthKeeping/1.0"},
    )
    try:
        with urlopen(upstream_request, timeout=6) as response:
            raw = response.read(200_000)
        payload = json.loads(raw.decode("utf-8"))
    except HTTPError as error:
        app.logger.warning("Quote API returned HTTP %s", error.code)
        return jsonify({"error": "The quote service could not provide a quote right now. Try again."}), 502
    except (TimeoutError, URLError) as error:
        reason = getattr(error, "reason", None)
        if isinstance(error, TimeoutError) or isinstance(reason, TimeoutError):
            return jsonify({"error": "The quote service took too long to respond. Try again."}), 504
        app.logger.warning("Quote API connection failed: %s", error)
        return jsonify({"error": "Could not reach the quote service. Check your connection and try again."}), 502
    except (UnicodeDecodeError, json.JSONDecodeError, OSError) as error:
        app.logger.warning("Quote API response could not be read: %s", error)
        return jsonify({"error": "The quote service returned an unreadable response. Try again."}), 502

    if not isinstance(payload, dict):
        return jsonify({"error": "The quote service returned an invalid response. Try again."}), 502
    text = payload.get("quote")
    author = payload.get("author")
    if not isinstance(text, str) or not text.strip() or not isinstance(author, str) or not author.strip():
        return jsonify({"error": "The quote service returned incomplete quote data. Try again."}), 502
    if len(text) > MAX_TEXT_LENGTH or len(author) > MAX_AUTHOR_LENGTH:
        return jsonify({"error": "The quote service returned quote data that is too long. Try again."}), 502

    return jsonify(
        {
            "quote": text.strip(),
            "author": author.strip(),
            "source_id": f"dummyjson:{payload['id']}" if isinstance(payload.get("id"), int) else None,
            "source": "DummyJSON Quotes",
        }
    )


@app.get("/api/quotes")
def list_quotes():
    with closing(connect_db()) as connection:
        rows = connection.execute(
            "SELECT id, quote_text, author, source_id, is_favorite, saved_at "
            "FROM quotes ORDER BY saved_at DESC, id DESC"
        ).fetchall()
    return jsonify({"quotes": [quote_row(row) for row in rows]})


@app.post("/api/quotes")
def save_quote():
    if not request.is_json:
        return jsonify({"error": "Send quote details as JSON."}), 415
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "The request body must be a JSON object."}), 400
    text = payload.get("quote")
    author = payload.get("author")
    source_id = payload.get("source_id")
    if not isinstance(text, str) or not isinstance(author, str):
        return jsonify({"error": "Quote text and author are required."}), 400
    text, author = text.strip(), author.strip()
    if not text or not author:
        return jsonify({"error": "Quote text and author cannot be empty."}), 400
    if len(text) > MAX_TEXT_LENGTH or len(author) > MAX_AUTHOR_LENGTH:
        return jsonify({"error": "Quote text or author exceeds the allowed length."}), 400
    if source_id is not None and (not isinstance(source_id, str) or len(source_id) > 200):
        return jsonify({"error": "Source identifier is invalid."}), 400

    with closing(connect_db()) as connection:
        existing = connection.execute(
            "SELECT id, quote_text, author, source_id, is_favorite, saved_at "
            "FROM quotes WHERE quote_text = ? AND author = ?",
            (text, author),
        ).fetchone()
        if existing:
            return jsonify({"quote": quote_row(existing), "message": "That quote is already in your journal."}), 200
        cursor = connection.execute(
            "INSERT INTO quotes (quote_text, author, source_id) VALUES (?, ?, ?)",
            (text, author, source_id),
        )
        connection.commit()
        saved = connection.execute(
            "SELECT id, quote_text, author, source_id, is_favorite, saved_at FROM quotes WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
    return jsonify({"quote": quote_row(saved), "message": "Saved to your journal."}), 201


@app.patch("/api/quotes/<int:quote_id>/favorite")
def set_favorite(quote_id):
    if not request.is_json:
        return jsonify({"error": "Send the favourite status as JSON."}), 415
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict) or not isinstance(payload.get("is_favorite"), bool):
        return jsonify({"error": "A boolean is_favorite value is required."}), 400
    with closing(connect_db()) as connection:
        cursor = connection.execute(
            "UPDATE quotes SET is_favorite = ? WHERE id = ?",
            (int(payload["is_favorite"]), quote_id),
        )
        if cursor.rowcount == 0:
            return jsonify({"error": "That saved quote was not found."}), 404
        connection.commit()
        row = connection.execute(
            "SELECT id, quote_text, author, source_id, is_favorite, saved_at FROM quotes WHERE id = ?",
            (quote_id,),
        ).fetchone()
    return jsonify({"quote": quote_row(row)})


@app.delete("/api/quotes/<int:quote_id>")
def delete_quote(quote_id):
    with closing(connect_db()) as connection:
        cursor = connection.execute("DELETE FROM quotes WHERE id = ?", (quote_id,))
        if cursor.rowcount == 0:
            return jsonify({"error": "That saved quote was not found."}), 404
        connection.commit()
    return jsonify({"message": "Quote removed from your journal."})


initialize_database()


if __name__ == "__main__":
    app.run(debug=False, port=int(os.environ.get("PORT", "5000")))
