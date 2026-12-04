"""Flask API and static app server for TEAMSPACE availability tracking."""

from contextlib import closing
import logging
import os
import sqlite3

from flask import Flask, jsonify, request, send_from_directory

from database import get_connection, initialize_database, member_to_dict


ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")

app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")
app.json.sort_keys = False
logging.basicConfig(level=logging.INFO)


def summary_from_connection(connection):
    row = connection.execute(
        """SELECT COUNT(*) AS total,
                  COALESCE(SUM(is_available), 0) AS available
           FROM team_members"""
    ).fetchone()
    total = row["total"]
    available = row["available"]
    return {"total": total, "available": available, "unavailable": total - available}


@app.errorhandler(sqlite3.Error)
def handle_database_error(error):
    app.logger.exception("SQLite operation failed: %s", error)
    return jsonify({"error": "The team directory is temporarily unavailable. Please try again."}), 500


@app.get("/")
def index():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.get("/api/members")
def list_members():
    with closing(get_connection()) as connection:
        rows = connection.execute(
            """SELECT id, full_name, job_role, department, is_available,
                      avatar_initials, created_at, updated_at
               FROM team_members ORDER BY id"""
        ).fetchall()
    return jsonify({"members": [member_to_dict(row) for row in rows]})


@app.get("/api/summary")
def get_summary():
    with closing(get_connection()) as connection:
        summary = summary_from_connection(connection)
    return jsonify(summary)


@app.patch("/api/members/<int:member_id>/availability")
def update_availability(member_id):
    if not request.is_json:
        return jsonify({"error": "Send availability as a JSON object."}), 415
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "The request body must be a valid JSON object."}), 400
    is_available = payload.get("is_available")
    if type(is_available) is not bool:
        return jsonify({"error": "is_available must be a boolean."}), 400

    with closing(get_connection()) as connection:
        cursor = connection.execute(
            """UPDATE team_members
               SET is_available = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
               WHERE id = ?""",
            (int(is_available), member_id),
        )
        if cursor.rowcount == 0:
            return jsonify({"error": "That team member could not be found."}), 404
        connection.commit()
        row = connection.execute(
            """SELECT id, full_name, job_role, department, is_available,
                      avatar_initials, created_at, updated_at
               FROM team_members WHERE id = ?""",
            (member_id,),
        ).fetchone()
        summary = summary_from_connection(connection)

    return jsonify({"success": True, "member": member_to_dict(row), "summary": summary})


initialize_database()


if __name__ == "__main__":
    app.run(debug=False, port=int(os.environ.get("PORT", "5000")))
