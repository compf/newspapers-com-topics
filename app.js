"use strict";

const G = window.Generator;
const $ = (id) => document.getElementById(id);
const now = new Date();
const TODAY = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
const THIS_YEAR = now.getFullYear();
const REGIONS = {
  US: "United States", UK: "Great Britain", IE: "Ireland", CA: "Canada", AU: "Australia",
  NZ: "New Zealand", ZA: "South Africa", WORLD: "Worldwide",
};
const FILES = ["0-9", ..."abcdefghijklmnopqrstuvwxyz"].map((c) => `${c}.json`);
const SETTINGS_KEY = "newspaper-topic-finder";

let topics = [];
let results = [];

function el(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

/* ---------- loading ---------- */

async function load() {
  const files = await Promise.all(FILES.map(async (name) => {
    try {
      const response = await fetch(`topics/${name}`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      return { name, text: await response.text() };
    } catch {
      return { name };
    }
  }));
  if (files.every((f) => f.text === undefined)) askForFiles();
  else useFiles(files);
}

// Browsers don't let a page opened straight from disk read other files, so offer a file picker.
function askForFiles() {
  $("status").textContent = "The topics could not be loaded.";
  const picker = el("input", { type: "file", accept: ".json", multiple: true });
  picker.setAttribute("aria-label", "Choose the files in the topics folder");
  picker.onchange = async () => {
    if (!picker.files.length) return;
    useFiles(await Promise.all([...picker.files].map(async (f) => ({ name: f.name, text: await f.text() }))));
  };
  showNotice("Run start.sh in the project folder and open the address it prints, or select all files in the topics folder here:", [], picker);
}

// A mistake in one file is reported and the other files still load.
function useFiles(files) {
  topics = [];
  const problems = [];
  for (const { name, text } of files) {
    if (text === undefined) {
      problems.push(`${name}: file could not be loaded`);
      continue;
    }
    try {
      const list = JSON.parse(text);
      if (!Array.isArray(list)) throw new Error("expected a list in [ ]");
      const read = G.readTopics(list, TODAY);
      for (const t of read.topics) topics.push(t);
      problems.push(...read.problems.map((p) => `${name}: ${p}`));
    } catch (e) {
      problems.push(`${name}: whole file skipped, ${e.message}. A missing or extra comma is the usual cause.`);
    }
  }
  $("problems").hidden = true;
  if (problems.length) showNotice("Some topics were skipped:", problems);
  $("status").textContent = `${topics.length.toLocaleString("en")} topics, ${G.FIRST_YEAR} to ${THIS_YEAR}`;
  buildControls();
  $("controls").hidden = false;
  restore();
  refresh();
  roll();
}

function showNotice(message, items = [], extra) {
  const box = $("problems");
  box.replaceChildren(el("p", { textContent: message }));
  if (items.length) box.append(el("ul", {}, ...items.map((t) => el("li", { textContent: t }))));
  if (extra) box.append(extra);
  box.hidden = false;
}

/* ---------- controls ---------- */

function buildControls() {
  for (const id of ["from", "to"]) Object.assign($(id), { min: G.FIRST_YEAR, max: THIS_YEAR });
  $("from").value = G.FIRST_YEAR;
  $("to").value = THIS_YEAR;

  const decadeButton = (label, from, to) => {
    const b = el("button", { type: "button", textContent: label });
    Object.assign(b.dataset, { from, to });
    b.onclick = () => {
      $("from").value = from;
      $("to").value = to;
      refresh();
      roll();
    };
    return b;
  };
  $("decades").replaceChildren(decadeButton("All years", G.FIRST_YEAR, THIS_YEAR));
  for (let y = G.FIRST_YEAR; y <= THIS_YEAR; y += 10)
    $("decades").append(decadeButton(`${y}s`, y, Math.min(y + 9, THIS_YEAR)));

  const present = new Set(topics.map((t) => t.region));
  $("region").replaceChildren(
    el("option", { value: "", textContent: "All" }),
    ...[...new Set([...Object.keys(REGIONS), ...present])]
      .filter((r) => present.has(r))
      .map((r) => el("option", { value: r, textContent: REGIONS[r] || r }))
  );

  const categories = [...new Set(topics.map((t) => t.category))].sort();
  $("categories").replaceChildren(
    ...categories.map((c) => el("label", {}, el("input", { type: "checkbox", value: c, checked: true }), c))
  );
}

const boxes = () => [...$("categories").querySelectorAll("input")];

function options() {
  let from = +$("from").value;
  let to = +$("to").value;
  if (from > to) [from, to] = [to, from];
  return {
    from: Date.UTC(from, 0, 1),
    to: Math.min(Date.UTC(to, 11, 31), TODAY),
    today: TODAY,
    maxDays: +$("maxDays").value,
    region: $("region").value,
    text: $("text").value,
    count: +$("count").value,
    categories: new Set(boxes().filter((b) => b.checked).map((b) => b.value)),
  };
}

function refresh() {
  const valid = $("controls").checkValidity();
  $("matching").textContent = valid
    ? `${G.eligible(topics, options()).length.toLocaleString("en")} topics match`
    : `Years must be ${G.FIRST_YEAR} to ${THIS_YEAR}, links 1 to 200`;
  for (const b of $("decades").children)
    b.setAttribute("aria-pressed", b.dataset.from === $("from").value && b.dataset.to === $("to").value);
  $("toggleAll").textContent = boxes().some((b) => b.checked) ? "Clear all" : "Select all";
  if (valid) save();
}

function save() {
  const s = { off: boxes().filter((b) => !b.checked).map((b) => b.value) };
  for (const id of ["from", "to", "maxDays", "region", "text", "count"]) s[id] = $(id).value;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch {}
}

function restore() {
  let s;
  try { s = JSON.parse(localStorage.getItem(SETTINGS_KEY)); } catch {}
  if (!s) return;
  for (const id of ["from", "to", "maxDays", "region", "text", "count"]) {
    const before = $(id).value;
    if (s[id] !== undefined) $(id).value = s[id];
    if (!$(id).checkValidity() || $(id).selectedIndex === -1) $(id).value = before;
  }
  for (const b of boxes()) b.checked = !(s.off || []).includes(b.value);
}

/* ---------- results ---------- */

function roll() {
  if (!$("controls").reportValidity()) return;
  results = G.generate(topics, options());
  render();
}

function render() {
  if (!results.length) {
    $("results").replaceChildren(el("li", { className: "empty", textContent: "No topics match. Widen the years or tick more categories." }));
    return;
  }
  $("results").replaceChildren(...results.map(row));
}

function row(result) {
  const { topic } = result;
  const first = G.yearOf(topic.start);
  const last = G.yearOf(topic.end);
  const active = topic.open ? `since ${first}` : first === last ? `${first}` : `${first}–${last}`;
  const again = el("button", { type: "button", textContent: "New dates" });
  again.setAttribute("aria-label", `New dates for ${topic.term}`);
  const li = el("li", {},
    el("span", { className: "when", textContent: `${month.format(result.start)} – ${month.format(result.end)}`,
      title: `${G.iso(result.start)} to ${G.iso(result.end)}` }),
    el("span", {},
      el("a", { href: result.url, target: "_blank", rel: "noopener", textContent: topic.term }),
      el("span", { className: "about", textContent: `${topic.category}, ${REGIONS[topic.region] || topic.region}, in the news ${active}` })),
    again);
  again.onclick = () => {
    // The period may have been changed since the list was made; then use the topic's whole range.
    let opts = options();
    if (topic.start > opts.to || topic.end < opts.from) opts = { ...opts, from: topic.start, to: topic.end };
    const next = G.redate(topic, opts);
    results[results.indexOf(result)] = next;
    const fresh = row(next);
    li.replaceWith(fresh);
    fresh.querySelector("button").focus();
  };
  return li;
}

$("controls").onsubmit = (e) => { e.preventDefault(); roll(); };
$("controls").oninput = refresh;
$("toggleAll").onclick = () => {
  const on = !boxes().some((b) => b.checked);
  for (const b of boxes()) b.checked = on;
  refresh();
};
$("copy").onclick = async () => {
  let label = "Copied";
  try { await navigator.clipboard.writeText(results.map((r) => r.url).join("\n")); } catch { label = "Copy failed"; }
  $("copy").textContent = label;
  setTimeout(() => ($("copy").textContent = "Copy links"), 1500);
};

load();
