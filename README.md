# Responsive Task Manager

A lightweight task manager built with Flask, SQLite, HTML, CSS, and vanilla JavaScript. Organize tasks by status, set due dates, and keep today's and overdue work visible in reminders.

## Setup

Requires Python 3.9 or newer.

```bash
git clone https://github.com/BethalaLikhitha04/responsive-task-manager.git
cd responsive-task-manager
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Open <http://127.0.0.1:5000>. SQLite creates `tasks.db` automatically when the app starts. Set `TASKS_DATABASE` to use a different database path. Set `FLASK_DEBUG=1` only for local development.

## API

- `GET /api/tasks?status=pending|completed` lists tasks, optionally filtered by status.
- `POST /api/tasks` creates a task. JSON requires a non-empty `title` and valid `due_date` (`YYYY-MM-DD`); `description` is optional.
- `PUT /api/tasks/<id>` updates one or more of `title`, `description`, `due_date`, and `status`.
- `DELETE /api/tasks/<id>` deletes a task.
- `GET /api/reminders` lists pending tasks due today or earlier.

Task status is `pending` or `completed`. Invalid input returns HTTP 400, and requests for missing tasks return HTTP 404.

## GitHub Issues and development notes

Use [GitHub Issues](https://github.com/BethalaLikhitha04/responsive-task-manager/issues) to track bugs, enhancements, and follow-up work. Include steps to reproduce for bugs and a concise acceptance criterion for feature requests. Reference issue numbers in branch names and pull requests (for example, `fix/12-reminder-timezone` and `Fix reminders for issue #12`).

Development notes:

- The Flask routes validate request data; task values are parameterized in SQLite queries.
- The default database is local and ignored by Git. Keep credentials and environment files out of commits.
- Run `python -m unittest` and `python -m py_compile app.py models.py` before submitting changes.