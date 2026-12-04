"use strict";

const state = { members: [], filter: "all", query: "", busyIds: new Set(), toastTimer: null };
const el = {
  list: document.querySelector("#member-list"), feedback: document.querySelector("#section-feedback"),
  search: document.querySelector("#search-input"), toast: document.querySelector("#toast"),
  memberTotal: document.querySelector("#member-total"), total: document.querySelector("#total-count"),
  available: document.querySelector("#available-count"), unavailable: document.querySelector("#unavailable-count"),
};

async function api(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
    });
  } catch {
    throw new Error("The team directory could not be reached. Check that the server is running.");
  }
  let data;
  try { data = await response.json(); } catch { throw new Error("The server returned an unreadable response."); }
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

function showToast(message, type = "success") {
  window.clearTimeout(state.toastTimer);
  el.toast.textContent = message;
  el.toast.className = `toast is-visible ${type}`;
  state.toastTimer = window.setTimeout(() => { el.toast.className = "toast"; }, 3200);
}

function setSummary(summary) {
  el.total.textContent = String(summary.total);
  el.available.textContent = String(summary.available);
  el.unavailable.textContent = String(summary.unavailable);
  el.memberTotal.textContent = String(summary.total);
}

function filteredMembers() {
  const query = state.query.trim().toLocaleLowerCase();
  return state.members.filter((member) => {
    const isAvailable = member.is_available;
    const matchesFilter = state.filter === "all"
      || (state.filter === "available" && isAvailable)
      || (state.filter === "unavailable" && !isAvailable);
    const searchable = `${member.full_name} ${member.job_role} ${member.department}`.toLocaleLowerCase();
    return matchesFilter && (!query || searchable.includes(query));
  });
}

function createMemberCard(member) {
  const row = document.createElement("article");
  row.className = "member-row";
  row.dataset.memberId = String(member.id);

  const identity = document.createElement("div");
  identity.className = "member-identity";
  const avatar = document.createElement("div");
  avatar.className = `avatar avatar-${member.id % 5}`;
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = member.avatar_initials;
  const copy = document.createElement("div");
  copy.className = "member-copy";
  const name = document.createElement("h3");
  name.className = "member-name";
  name.textContent = member.full_name;
  const role = document.createElement("p");
  role.className = "member-role";
  role.textContent = member.job_role;
  copy.append(name, role);
  identity.append(avatar, copy);

  const department = document.createElement("span");
  department.className = "department-label";
  department.textContent = member.department;

  const availability = document.createElement("div");
  availability.className = "availability-control";
  const status = document.createElement("span");
  status.className = `availability-label ${member.is_available ? "is-available" : "is-unavailable"}`;
  status.textContent = member.is_available ? "Available" : "Unavailable";
  const label = document.createElement("label");
  label.className = "switch";
  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.checked = member.is_available;
  toggle.setAttribute("role", "switch");
  toggle.setAttribute("aria-label", `Set ${member.full_name} ${member.is_available ? "unavailable" : "available"}`);
  toggle.disabled = state.busyIds.has(member.id);
  toggle.addEventListener("change", () => updateAvailability(member, toggle, status));
  const track = document.createElement("span");
  track.className = "switch-track";
  track.setAttribute("aria-hidden", "true");
  label.append(toggle, track);
  availability.append(status, label);

  row.append(identity, department, availability);
  return row;
}

function renderMembers() {
  const members = filteredMembers();
  el.list.replaceChildren();
  if (members.length) {
    const fragment = document.createDocumentFragment();
    members.forEach((member) => fragment.append(createMemberCard(member)));
    el.list.append(fragment);
    return;
  }
  const empty = document.createElement("div");
  empty.className = "empty-state";
  const mark = document.createElement("span");
  mark.className = "empty-mark";
  mark.setAttribute("aria-hidden", "true");
  mark.textContent = "⌕";
  const heading = document.createElement("h3");
  heading.textContent = state.members.length ? "No matching team members" : "No team members yet";
  const message = document.createElement("p");
  message.textContent = state.members.length ? "Try a different search or availability filter." : "The team directory is empty.";
  empty.append(mark, heading, message);
  el.list.append(empty);
}

async function loadDashboard() {
  el.list.setAttribute("aria-busy", "true");
  el.list.innerHTML = '<div class="loading-state"><span class="loader" aria-hidden="true"></span><span>Loading your team…</span></div>';
  el.feedback.textContent = "";
  try {
    const [membersResult, summary] = await Promise.all([api("/api/members"), api("/api/summary")]);
    state.members = membersResult.members;
    setSummary(summary);
    renderMembers();
  } catch (error) {
    el.list.replaceChildren();
    el.feedback.textContent = error.message;
    el.feedback.className = "section-feedback error";
    const retry = document.createElement("button");
    retry.className = "retry-button";
    retry.type = "button";
    retry.textContent = "Try again";
    retry.addEventListener("click", loadDashboard);
    el.list.append(retry);
  } finally {
    el.list.setAttribute("aria-busy", "false");
  }
}

async function updateAvailability(member, toggle, status) {
  if (state.busyIds.has(member.id)) return;
  const previousValue = member.is_available;
  const requestedValue = toggle.checked;
  state.busyIds.add(member.id);
  toggle.disabled = true;
  status.textContent = "Updating…";
  status.className = "availability-label is-updating";
  try {
    const result = await api(`/api/members/${member.id}/availability`, {
      method: "PATCH",
      body: JSON.stringify({ is_available: requestedValue }),
    });
    state.members = state.members.map((current) => current.id === member.id ? result.member : current);
    setSummary(result.summary);
    showToast(`${result.member.full_name} is now ${requestedValue ? "available" : "unavailable"}.`);
  } catch (error) {
    toggle.checked = previousValue;
    status.textContent = previousValue ? "Available" : "Unavailable";
    status.className = `availability-label ${previousValue ? "is-available" : "is-unavailable"}`;
    showToast(error.message, "error");
  } finally {
    state.busyIds.delete(member.id);
    renderMembers();
  }
}

document.querySelector("#current-date").textContent = new Intl.DateTimeFormat(undefined, {
  weekday: "short", month: "short", day: "numeric", year: "numeric",
}).format(new Date());

el.search.addEventListener("input", (event) => {
  state.query = event.target.value;
  renderMembers();
});

document.querySelectorAll(".filter-button").forEach((button) => {
  button.addEventListener("click", () => {
    state.filter = button.dataset.filter;
    document.querySelectorAll(".filter-button").forEach((item) => {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    renderMembers();
  });
});

loadDashboard();
