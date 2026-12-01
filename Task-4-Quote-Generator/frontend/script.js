"use strict";

const state = { current: null, quotes: [], filter: "all", query: "", busy: false };
const elements = {
  card: document.querySelector("#quote-card"), quoteContent: document.querySelector("#quote-content"),
  quoteText: document.querySelector("#quote-text"), quoteAuthor: document.querySelector("#quote-author"),
  quoteSource: document.querySelector("#quote-source"), quoteFeedback: document.querySelector("#quote-feedback"),
  historyFeedback: document.querySelector("#history-feedback"), history: document.querySelector("#history-list"),
  count: document.querySelector("#quote-count"), allCount: document.querySelector("#all-count"),
  newButton: document.querySelector("#new-quote"), saveButton: document.querySelector("#save-quote"),
  copyButton: document.querySelector("#copy-quote"), search: document.querySelector("#search-input"),
};

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
    });
  } catch {
    throw new Error("The journal could not be reached. Check that the Flask server is running.");
  }
  let payload;
  try { payload = await response.json(); } catch { throw new Error("The server returned an unreadable response. Please try again."); }
  if (!response.ok) throw new Error(payload.error || "Something went wrong. Please try again.");
  return payload;
}

function setFeedback(element, message = "", kind = "") {
  element.textContent = message;
  element.className = element === elements.quoteFeedback ? `quote-feedback ${kind}` : `history-feedback ${kind}`;
}

function setQuoteBusy(busy) {
  state.busy = busy;
  elements.card.setAttribute("aria-busy", String(busy));
  elements.newButton.disabled = busy;
  elements.saveButton.disabled = busy || !state.current;
  elements.newButton.classList.toggle("is-loading", busy);
  elements.newButton.querySelector("span:last-child").textContent = busy ? "Finding a thought…" : "New quote";
  elements.card.classList.toggle("is-loading", busy);
}

function renderQuote(quote) {
  state.current = quote;
  elements.quoteContent.classList.remove("quote-enter");
  void elements.quoteContent.offsetWidth;
  elements.quoteText.textContent = quote.quote;
  elements.quoteAuthor.querySelector("span").textContent = "";
  elements.quoteAuthor.lastChild.textContent = ` ${quote.author}`;
  elements.quoteSource.textContent = quote.source || "A THOUGHT TO KEEP";
  elements.quoteContent.classList.add("quote-enter");
  const alreadySaved = state.quotes.some((item) => item.quote_text === quote.quote && item.author === quote.author);
  elements.saveButton.disabled = state.busy || alreadySaved;
  elements.saveButton.querySelector("span:last-child").textContent = alreadySaved ? "In your journal" : "Save quote";
}

async function loadNewQuote() {
  setFeedback(elements.quoteFeedback);
  setQuoteBusy(true);
  try {
    const quote = await api("/api/quote/random");
    renderQuote(quote);
  } catch (error) {
    setFeedback(elements.quoteFeedback, error.message, "error");
  } finally {
    setQuoteBusy(false);
    if (state.current) {
      const saved = state.quotes.some((item) => item.quote_text === state.current.quote && item.author === state.current.author);
      elements.saveButton.disabled = saved;
      elements.saveButton.querySelector("span:last-child").textContent = saved ? "In your journal" : "Save quote";
    }
  }
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Saved just now";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function visibleQuotes() {
  const normalized = state.query.trim().toLocaleLowerCase();
  return state.quotes.filter((quote) => {
    const matchesFilter = state.filter === "all" || quote.is_favorite;
    const matchesText = !normalized || `${quote.quote_text} ${quote.author}`.toLocaleLowerCase().includes(normalized);
    return matchesFilter && matchesText;
  });
}

function createHistoryCard(quote) {
  const card = document.createElement("article");
  card.className = "history-card";
  const top = document.createElement("div");
  top.className = "history-card-top";
  const quoteMark = document.createElement("span");
  quoteMark.className = "history-quote-mark";
  quoteMark.setAttribute("aria-hidden", "true");
  quoteMark.textContent = "“";
  const savedAt = document.createElement("time");
  savedAt.className = "saved-at";
  savedAt.dateTime = quote.saved_at;
  savedAt.textContent = formatDate(quote.saved_at);
  top.append(quoteMark, savedAt);

  const text = document.createElement("p");
  text.className = "history-quote-text";
  text.textContent = quote.quote_text;
  const author = document.createElement("p");
  author.className = "history-author";
  author.textContent = `— ${quote.author}`;

  const actions = document.createElement("div");
  actions.className = "history-actions";
  const favorite = document.createElement("button");
  favorite.className = `history-action favorite-action${quote.is_favorite ? " favorited" : ""}`;
  favorite.type = "button";
  favorite.setAttribute("aria-pressed", String(quote.is_favorite));
  favorite.setAttribute("aria-label", quote.is_favorite ? "Remove from favourites" : "Add to favourites");
  favorite.title = favorite.getAttribute("aria-label");
  favorite.textContent = quote.is_favorite ? "♥" : "♡";
  favorite.addEventListener("click", () => toggleFavorite(quote, favorite));
  const copy = document.createElement("button");
  copy.className = "history-action history-copy-action";
  copy.type = "button";
  copy.setAttribute("aria-label", "Copy saved quote");
  copy.title = "Copy quote";
  copy.textContent = "▢";
  copy.addEventListener("click", () => copySavedQuote(quote));
  const remove = document.createElement("button");
  remove.className = "history-action remove-action";
  remove.type = "button";
  remove.setAttribute("aria-label", "Remove saved quote");
  remove.title = "Remove from journal";
  remove.textContent = "×";
  remove.addEventListener("click", () => removeQuote(quote, remove));
  actions.append(favorite, copy, remove);
  card.append(top, text, author, actions);
  return card;
}

function renderHistory() {
  const items = visibleQuotes();
  elements.history.replaceChildren();
  elements.count.textContent = String(state.quotes.length);
  elements.allCount.textContent = String(state.quotes.length);
  if (items.length) {
    const fragment = document.createDocumentFragment();
    items.forEach((quote) => fragment.append(createHistoryCard(quote)));
    elements.history.append(fragment);
    return;
  }
  const empty = document.createElement("div");
  empty.className = "empty-state";
  const icon = document.createElement("span");
  icon.className = "empty-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = state.query || state.filter === "favorites" ? "⌕" : "✳";
  const heading = document.createElement("h3");
  const description = document.createElement("p");
  if (state.query) {
    heading.textContent = "No matching thoughts";
    description.textContent = "Try another word or author name.";
  } else if (state.filter === "favorites" && state.quotes.length) {
    heading.textContent = "No favourites yet";
    description.textContent = "Tap the heart on a saved thought to keep it close.";
  } else {
    heading.textContent = "Your journal starts here";
    description.textContent = "Save a thought that stays with you.";
  }
  empty.append(icon, heading, description);
  elements.history.append(empty);
}

async function loadHistory() {
  elements.history.setAttribute("aria-busy", "true");
  setFeedback(elements.historyFeedback);
  try {
    const result = await api("/api/quotes");
    state.quotes = result.quotes;
    renderHistory();
    if (state.current) renderQuote(state.current);
  } catch (error) {
    setFeedback(elements.historyFeedback, error.message, "error");
    elements.history.replaceChildren();
    const retry = document.createElement("button");
    retry.className = "retry-button";
    retry.type = "button";
    retry.textContent = "Try again";
    retry.addEventListener("click", loadHistory);
    elements.history.append(retry);
  } finally {
    elements.history.setAttribute("aria-busy", "false");
  }
}

async function saveCurrentQuote() {
  if (!state.current || state.busy) return;
  elements.saveButton.disabled = true;
  elements.saveButton.classList.add("is-loading");
  elements.saveButton.querySelector("span:last-child").textContent = "Saving…";
  setFeedback(elements.quoteFeedback);
  try {
    const result = await api("/api/quotes", {
      method: "POST",
      body: JSON.stringify({ quote: state.current.quote, author: state.current.author, source_id: state.current.source_id }),
    });
    if (!state.quotes.some((item) => item.id === result.quote.id)) state.quotes.unshift(result.quote);
    renderHistory();
    renderQuote(state.current);
    setFeedback(elements.quoteFeedback, result.message, "success");
  } catch (error) {
    setFeedback(elements.quoteFeedback, error.message, "error");
    elements.saveButton.disabled = false;
    elements.saveButton.querySelector("span:last-child").textContent = "Save quote";
  } finally {
    elements.saveButton.classList.remove("is-loading");
  }
}

async function toggleFavorite(quote, button) {
  button.disabled = true;
  try {
    const result = await api(`/api/quotes/${quote.id}/favorite`, {
      method: "PATCH", body: JSON.stringify({ is_favorite: !quote.is_favorite }),
    });
    state.quotes = state.quotes.map((item) => item.id === quote.id ? result.quote : item);
    renderHistory();
    setFeedback(elements.historyFeedback, result.quote.is_favorite ? "Added to your saved favourites." : "Removed from favourites.", "success");
  } catch (error) {
    button.disabled = false;
    setFeedback(elements.historyFeedback, error.message, "error");
  }
}

async function removeQuote(quote, button) {
  if (!window.confirm("Remove this quote from your journal?")) return;
  button.disabled = true;
  try {
    await api(`/api/quotes/${quote.id}`, { method: "DELETE" });
    state.quotes = state.quotes.filter((item) => item.id !== quote.id);
    renderHistory();
    if (state.current) renderQuote(state.current);
    setFeedback(elements.historyFeedback, "Quote removed from your journal.", "success");
  } catch (error) {
    button.disabled = false;
    setFeedback(elements.historyFeedback, error.message, "error");
  }
}

async function copyCurrentQuote() {
  if (!state.current) return;
  await copyText(`“${state.current.quote}” — ${state.current.author}`, elements.quoteFeedback);
}

async function copySavedQuote(quote) {
  await copyText(`“${quote.quote_text}” — ${quote.author}`, elements.historyFeedback);
}

async function copyText(text, feedbackElement) {
  try {
    await navigator.clipboard.writeText(text);
    setFeedback(feedbackElement, "Copied to your clipboard.", "success");
  } catch {
    setFeedback(feedbackElement, "Clipboard access is unavailable in this browser.", "error");
  }
}

elements.newButton.addEventListener("click", loadNewQuote);
elements.saveButton.addEventListener("click", saveCurrentQuote);
elements.copyButton.addEventListener("click", copyCurrentQuote);
elements.search.addEventListener("input", (event) => { state.query = event.target.value; renderHistory(); });
document.querySelectorAll(".filter-button").forEach((button) => {
  button.addEventListener("click", () => {
    state.filter = button.dataset.filter;
    document.querySelectorAll(".filter-button").forEach((filterButton) => {
      const active = filterButton === button;
      filterButton.classList.toggle("active", active);
      filterButton.setAttribute("aria-pressed", String(active));
    });
    renderHistory();
  });
});

loadHistory();
loadNewQuote();
