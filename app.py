from datetime import date
import os

from flask import Flask, jsonify, render_template, request

from models import DATABASE_PATH, get_connection, initialize_database


app = Flask(__name__)
app.config["DATABASE"] = os.environ.get("TASKS_DATABASE", str(DATABASE_PATH))
initialize_database(app.config["DATABASE"])

VALID_STATUSES = {"pending", "completed"}
TASK_FIELDS = {"title", "description", "due_date", "status"}


def parse_json_object():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None
    return data


def is_valid_due_date(value):
    if not isinstance(value, str):
        return False
    try:
        return date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def task_to_dict(task):
    return dict(task)


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/tasks")
def list_tasks():
    status = request.args.get("status")
    if status is not None and status not in VALID_STATUSES:
        return jsonify(error="status must be 'pending' or 'completed'"), 400

    with get_connection(app.config["DATABASE"]) as connection:
        if status:
            tasks = connection.execute(
                "SELECT * FROM tasks WHERE status = ? ORDER BY due_date, id",
                (status,),
            ).fetchall()
        else:
            tasks = connection.execute(
                "SELECT * FROM tasks ORDER BY due_date, id"
            ).fetchall()
    return jsonify([task_to_dict(task) for task in tasks])


@app.post("/api/tasks")
def create_task():
    data = parse_json_object()
    if data is None:
        return jsonify(error="Request body must be a JSON object"), 400

    title = data.get("title")
    due_date = data.get("due_date")
    description = data.get("description", "")
    if not isinstance(title, str) or not title.strip():
        return jsonify(error="title must be a non-empty string"), 400
    if not is_valid_due_date(due_date):
        return jsonify(error="due_date must be a valid YYYY-MM-DD date"), 400
    if not isinstance(description, str):
        return jsonify(error="description must be a string"), 400
    if "status" in data and (
        not isinstance(data["status"], str) or data["status"] not in VALID_STATUSES
    ):
        return jsonify(error="status must be 'pending' or 'completed'"), 400

    status = data.get("status", "pending")
    with get_connection(app.config["DATABASE"]) as connection:
        cursor = connection.execute(
            """
            INSERT INTO tasks (title, description, due_date, status)
            VALUES (?, ?, ?, ?)
            """,
            (title.strip(), description.strip(), due_date, status),
        )
        task = connection.execute(
            "SELECT * FROM tasks WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
    return jsonify(task_to_dict(task)), 201


@app.put("/api/tasks/<int:task_id>")
def update_task(task_id):
    data = parse_json_object()
    if data is None:
        return jsonify(error="Request body must be a JSON object"), 400
    if not data or data.keys() - TASK_FIELDS:
        return jsonify(error="Provide one or more valid task fields"), 400

    with get_connection(app.config["DATABASE"]) as connection:
        task = connection.execute(
            "SELECT * FROM tasks WHERE id = ?", (task_id,)
        ).fetchone()
        if task is None:
            return jsonify(error="Task not found"), 404

        updates = {}
        for field, value in data.items():
            if field == "title":
                if not isinstance(value, str) or not value.strip():
                    return jsonify(error="title must be a non-empty string"), 400
                updates[field] = value.strip()
            elif field == "description":
                if not isinstance(value, str):
                    return jsonify(error="description must be a string"), 400
                updates[field] = value.strip()
            elif field == "due_date":
                if not is_valid_due_date(value):
                    return jsonify(error="due_date must be a valid YYYY-MM-DD date"), 400
                updates[field] = value
            elif field == "status":
                if not isinstance(value, str) or value not in VALID_STATUSES:
                    return jsonify(error="status must be 'pending' or 'completed'"), 400
                updates[field] = value

        assignments = ", ".join(f"{field} = ?" for field in updates)
        connection.execute(
            f"UPDATE tasks SET {assignments} WHERE id = ?",
            (*updates.values(), task_id),
        )
        updated_task = connection.execute(
            "SELECT * FROM tasks WHERE id = ?", (task_id,)
        ).fetchone()
    return jsonify(task_to_dict(updated_task))


@app.delete("/api/tasks/<int:task_id>")
def delete_task(task_id):
    with get_connection(app.config["DATABASE"]) as connection:
        cursor = connection.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        if cursor.rowcount == 0:
            return jsonify(error="Task not found"), 404
    return jsonify(message="Task deleted")


@app.get("/api/reminders")
def reminders():
    today = date.today().isoformat()
    with get_connection(app.config["DATABASE"]) as connection:
        tasks = connection.execute(
            """
            SELECT * FROM tasks
            WHERE status != 'completed' AND due_date <= ?
            ORDER BY due_date, id
            """,
            (today,),
        ).fetchall()
    return jsonify([task_to_dict(task) for task in tasks])


if __name__ == "__main__":
    app.run(debug=os.environ.get("FLASK_DEBUG") == "1")
