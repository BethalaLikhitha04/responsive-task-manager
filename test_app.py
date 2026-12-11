from datetime import date, timedelta
import tempfile
import unittest
from pathlib import Path

from app import app
from models import initialize_database


class TaskApiTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temporary_directory.name) / "test.db"
        app.config["DATABASE"] = str(self.database_path)
        initialize_database(self.database_path)
        self.client = app.test_client()

    def tearDown(self):
        self.temporary_directory.cleanup()

    def create_task(self, **overrides):
        payload = {
            "title": "Plan the week",
            "description": "Set priorities",
            "due_date": date.today().isoformat(),
        }
        payload.update(overrides)
        return self.client.post("/api/tasks", json=payload)

    def test_create_and_filter_tasks(self):
        created = self.create_task()
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.json["status"], "pending")
        self.assertEqual(self.client.get("/api/tasks?status=pending").json, [created.json])
        self.assertEqual(self.client.get("/api/tasks?status=completed").json, [])

    def test_create_rejects_empty_title_and_invalid_date(self):
        self.assertEqual(self.create_task(title="  ").status_code, 400)
        self.assertEqual(self.create_task(due_date="2025-02-30").status_code, 400)
        self.assertEqual(self.create_task(status=[]).status_code, 400)

    def test_update_validates_and_returns_not_found(self):
        task = self.create_task().json
        updated = self.client.put(
            f"/api/tasks/{task['id']}", json={"status": "completed", "title": "Done"}
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json["status"], "completed")
        self.assertEqual(self.client.put(f"/api/tasks/{task['id']}", json={"status": "done"}).status_code, 400)
        self.assertEqual(self.client.put(f"/api/tasks/{task['id']}", json={"status": []}).status_code, 400)
        self.assertEqual(self.client.put("/api/tasks/999", json={"title": "Missing"}).status_code, 404)

    def test_homepage_renders(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"All tasks", response.data)

    def test_reminders_include_only_due_pending_tasks(self):
        self.create_task(title="Due now")
        self.create_task(title="Overdue", due_date=(date.today() - timedelta(days=1)).isoformat())
        self.create_task(title="Later", due_date=(date.today() + timedelta(days=1)).isoformat())
        completed = self.create_task(title="Already done")
        self.client.put(f"/api/tasks/{completed.json['id']}", json={"status": "completed"})

        reminders = self.client.get("/api/reminders").json
        self.assertEqual([task["title"] for task in reminders], ["Overdue", "Due now"])

    def test_delete_returns_not_found_for_missing_task(self):
        task = self.create_task().json
        self.assertEqual(self.client.delete(f"/api/tasks/{task['id']}").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/tasks/{task['id']}").status_code, 404)


if __name__ == "__main__":
    unittest.main()
