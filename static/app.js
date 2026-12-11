const taskList = document.querySelector("#task-list");
const remindersList = document.querySelector("#reminders-list");
const dialog = document.querySelector("#task-dialog");
const form = document.querySelector("#task-form");
const filterSelect = document.querySelector("#task-filter");
const toast = document.querySelector("#toast");

let activeFilter = "all";
let allTasks = [];
let toastTimeout;

const today = new Date();
const todayIso = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, "0"),
  String(today.getDate()).padStart(2, "0"),
].join("-");

document.querySelector("#today-label").textContent = new Intl.DateTimeFormat(
  undefined,
  { weekday: "long", month: "long", day: "numeric" },
).format(today);
document.querySelector("#task-due-date").min = todayIso;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function dueLabel(task) {
  if (task.due_date < todayIso) return { text: `Overdue · ${formatDate(task.due_date)}`, className: "overdue" };
  if (task.due_date === todayIso) return { text: `Due today · ${formatDate(task.due_date)}`, className: "today" };
  return { text: `Due ${formatDate(task.due_date)}`, className: "" };
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Something went wrong. Please try again.");
  return payload;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("visible"), 2600);
}

function renderTasks() {
  const filteredTasks = activeFilter === "all"
    ? allTasks
    : allTasks.filter((task) => task.status === activeFilter);

  document.querySelector("#task-count").textContent = filteredTasks.length;
  document.querySelector("#all-count").textContent = allTasks.length;
  document.querySelector("#pending-count").textContent =
    allTasks.filter((task) => task.status === "pending").length;
  document.querySelector("#tasks-title").firstChild.textContent =
    activeFilter === "all" ? "All tasks " : activeFilter === "pending" ? "In progress " : "Completed ";

  if (!filteredTasks.length) {
    const emptyTitle = activeFilter === "completed" ? "Nothing completed just yet." : "A fresh page.";
    const emptyCopy = activeFilter === "completed"
      ? "Every finished task will find a home here."
      : "Add a task to give your day a little direction.";
    taskList.innerHTML = `<div class="empty-state"><strong>${emptyTitle}</strong>${emptyCopy}</div>`;
    return;
  }

  taskList.innerHTML = filteredTasks.map((task) => {
    const due = dueLabel(task);
    const completed = task.status === "completed";
    return `
      <article class="task-card${completed ? " is-completed" : ""}" data-id="${task.id}">
        <button class="task-check" type="button" aria-label="${completed ? "Mark incomplete" : "Mark complete"}: ${escapeHtml(task.title)}" aria-pressed="${completed}"></button>
        <div class="task-main">
          <h3 class="task-title">${escapeHtml(task.title)}</h3>
          ${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ""}
          <div class="task-meta"><span class="due-chip ${due.className}">◷ ${due.text}</span></div>
        </div>
        <div class="task-actions">
          <button class="icon-button edit" type="button" aria-label="Edit ${escapeHtml(task.title)}">✎</button>
          <button class="icon-button delete" type="button" aria-label="Delete ${escapeHtml(task.title)}">⌫</button>
        </div>
      </article>`;
  }).join("");
}

function renderReminders(tasks) {
  document.querySelector("#reminder-count").textContent = tasks.length;
  if (!tasks.length) {
    remindersList.innerHTML = '<p class="reminder-empty">You’re all caught up. Enjoy the breathing room.</p>';
    return;
  }
  remindersList.innerHTML = tasks.map((task) => {
    const due = dueLabel(task);
    return `<div class="reminder-item">
      <button type="button" data-reminder-id="${task.id}">${escapeHtml(task.title)}</button>
      <time class="${due.className}" datetime="${task.due_date}">${due.text}</time>
    </div>`;
  }).join("");
}

async function refresh() {
  const [tasks, reminders] = await Promise.all([
    api("/api/tasks"),
    api("/api/reminders"),
  ]);
  allTasks = tasks;
  renderTasks();
  renderReminders(reminders);
}

function openCreateDialog() {
  form.reset();
  document.querySelector("#task-id").value = "";
  document.querySelector("#task-dialog h2").textContent = "Create a task";
  document.querySelector("#save-task-button").textContent = "Add task";
  document.querySelector("#task-due-date").min = todayIso;
  document.querySelector("#form-error").textContent = "";
  dialog.showModal();
  document.querySelector("#task-title").focus();
}

function openEditDialog(task) {
  document.querySelector("#task-id").value = task.id;
  document.querySelector("#task-title").value = task.title;
  document.querySelector("#task-description").value = task.description;
  document.querySelector("#task-due-date").value = task.due_date;
  document.querySelector("#task-due-date").min = "";
  document.querySelector("#task-dialog h2").textContent = "Edit your task";
  document.querySelector("#save-task-button").textContent = "Save changes";
  document.querySelector("#form-error").textContent = "";
  dialog.showModal();
  document.querySelector("#task-title").focus();
}

document.querySelector("#new-task-button").addEventListener("click", openCreateDialog);
document.querySelectorAll(".close-dialog").forEach((button) => {
  button.addEventListener("click", () => dialog.close());
});

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    filterSelect.value = activeFilter;
    document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item === button));
    renderTasks();
  });
});

filterSelect.addEventListener("change", () => {
  activeFilter = filterSelect.value;
  document.querySelectorAll(".nav-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.filter === activeFilter);
  });
  renderTasks();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = document.querySelector("#task-id").value;
  const payload = {
    title: document.querySelector("#task-title").value.trim(),
    description: document.querySelector("#task-description").value.trim(),
    due_date: document.querySelector("#task-due-date").value,
  };
  const button = document.querySelector("#save-task-button");
  button.disabled = true;
  document.querySelector("#form-error").textContent = "";
  try {
    await api(id ? `/api/tasks/${id}` : "/api/tasks", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payload),
    });
    dialog.close();
    await refresh();
    showToast(id ? "Your changes are saved." : "Task added to your list.");
  } catch (error) {
    document.querySelector("#form-error").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

taskList.addEventListener("click", async (event) => {
  const card = event.target.closest(".task-card");
  if (!card) return;
  const task = allTasks.find((item) => item.id === Number(card.dataset.id));
  if (!task) return;

  try {
    if (event.target.closest(".task-check")) {
      await api(`/api/tasks/${task.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: task.status === "completed" ? "pending" : "completed" }),
      });
      await refresh();
      showToast(task.status === "completed" ? "Task moved back to your list." : "One more thing done. Nice work!");
    } else if (event.target.closest(".edit")) {
      openEditDialog(task);
    } else if (event.target.closest(".delete")) {
      if (!window.confirm(`Delete "${task.title}"? This can’t be undone.`)) return;
      await api(`/api/tasks/${task.id}`, { method: "DELETE" });
      await refresh();
      showToast("Task deleted.");
    }
  } catch (error) {
    showToast(error.message);
  }
});

remindersList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-reminder-id]");
  if (!button) return;
  const task = allTasks.find((item) => item.id === Number(button.dataset.reminderId));
  if (task) openEditDialog(task);
});

refresh().catch((error) => {
  taskList.innerHTML = `<div class="empty-state"><strong>Couldn't load your tasks.</strong>${escapeHtml(error.message)}</div>`;
  remindersList.innerHTML = '<p class="reminder-empty">Reminders are temporarily unavailable.</p>';
});
