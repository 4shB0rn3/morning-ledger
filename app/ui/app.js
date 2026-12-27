"use strict";
const LIB = window.LIBRARY, MODEL = Object.fromEntries(LIB.models.map(m => [m.id, m])), LESSON = Object.fromEntries(LIB.lessons.map(l => [l.id, l]));
const DEFAULT_REPO = "4shB0rn3/morning-ledger";
const store = {
  get(k, d) { try { const v = localStorage.getItem("ml." + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("ml." + k, JSON.stringify(v)); return true; } catch { return false; } }
};
const page = document.getElementById("page");
let data = pickNewest(store.get("latest", null), window.STARTER), shown = data, view = { tab: "today" }, stack = [], open = new Set(), status = "";
let answers = store.get("answers", {}), guesses = store.get("guesses", {}), read = store.get("read", []), pending = {};

function pickNewest(a, b) { return a && a.date >= b.date ? a : b; }
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
const p = (t, c) => el("p", { class: c }, t), h2 = t => el("h2", null, t);
const block = (t, x) => el("div", null, el("h3", null, t), p(x));
const day = (iso, long) => new Date(iso + "T12:00:00").toLocaleDateString("en-IN", long ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "short" });
const todayIso = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const num = v => v.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: v < 1000 ? 2 : 0 });
const signed = (v, u) => v === null || v === undefined ? "" : (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(2) + u;
const dir = v => v > 0 ? "up" : v < 0 ? "down" : "";

function go(v) { stack.push({ view, y: scrollY }); view = v; render(); scrollTo(0, 0); }
window.goBack = () => { const s = stack.pop(); if (!s) return false; view = s.view; render(); scrollTo(0, s.y); return true; };
function tab(t) { stack = t === "today" ? [] : [{ view: { tab: "today" }, y: 0 }]; view = { tab: t }; if (t === "today") shown = data; render(); scrollTo(0, 0); }
const back = () => el("button", { class: "link", onclick: goBack }, "Back");

/* ---------- today ---------- */
function today() {
  const d = shown, late = d === data && d.date < todayIso();
  return [
    el("header", null, el("span", null, day(d.date, true)), el("button", { onclick: () => go({ tab: "settings" }) }, "Settings")),
    status && el("p", { class: "msg small", role: "status" }, status),
    !status && late && p("Today's brief is not ready yet. This is the latest one.", "msg small"),
    el("h1", null, d.headline),
    p(d.thread, "soft"),
    el("div", { style: "margin-top:20px" }, d.stories.map((s, i) => story(d, s, i))),
    h2("Mental models in today's stories"),
    d.stories.map((s, i) => el("div", { class: "row" }, el("span", { class: "num" }, String(i + 1)),
      el("button", { onclick: () => go({ tab: "model", id: s.model.id }) }, el("span", { class: "t" }, MODEL[s.model.id].name), el("span", { class: "s" }, s.model.why)))),
    (data.days || []).length > 1 && [h2("Earlier briefs"), data.days.filter(x => x !== d.date).slice(0, 14).map(x => el("button", { class: "link", style: "margin-right:18px", onclick: () => loadDay(x) }, day(x)))]
  ];
}
function story(d, s, i) {
  const key = d.date + "#" + i, isOpen = open.has(key);
  const box = el("div", { class: "row" + (answers[key] ? " done" : "") });
  box.append(el("span", { class: "num", "aria-hidden": "true" }, String(i + 1)),
    el("button", { "aria-expanded": String(isOpen), onclick: () => { isOpen ? open.delete(key) : open.add(key); const n = story(d, s, i); box.replaceWith(n); n.querySelector("button").focus({ preventScroll: true }); if (isOpen) n.scrollIntoView({ block: "nearest" }); } },
      el("span", { class: "t" }, s.title), !isOpen && el("span", { class: "s" }, s.what.split(/(?<=[a-z%)]\.)\s/)[0])));
  if (isOpen) {
    const m = MODEL[s.model.id], a = answers[key];
    const ta = el("textarea", { id: "a" + i, placeholder: "Write what you think, then say why" }); ta.value = a ? a.text : "";
    const note = el("p", { class: "soft small", role: "status" }, a ? "Saved on this phone." : "");
    box.append(el("div", { class: "body" }, p(s.what), block("Why it happened", s.why),
      block("Who gains", s.gains), block("Who loses", s.loses),
      block("What it means for you", s.for_you), block("How to look at it", s.perspective),
      el("div", { class: "sheet" }, el("h3", null, "Mental model: " + m.name), p(s.model.why), p(s.model.apply),
        el("button", { class: "link", onclick: () => go({ tab: "model", id: m.id }) }, "Learn this model")),
      el("h3", null, el("label", { for: "a" + i }, s.question)), ta,
      el("button", { class: "btn", onclick: () => { const t = ta.value.trim(); if (!t) { note.textContent = "Write something first."; return; } answers[key] = { text: t, q: s.question, title: s.title, date: d.date }; note.textContent = store.set("answers", answers) ? "Saved on this phone." : "This phone would not save it. Free some storage and try again."; box.classList.add("done"); } }, "Save answer"), note,
      el("p", { class: "small", style: "margin-top:12px" }, el("button", { class: "link", onclick: () => go({ tab: "lesson", id: s.lesson }) }, "Lesson: " + LESSON[s.lesson].title)),
      el("p", { class: "small" }, el("a", { class: "link", href: /^https:\/\//.test(s.source.url) ? s.source.url : null, target: "_blank", rel: "noopener" }, "Read the full story at " + s.source.name), " ", el("span", { class: "soft" }, day(s.source.date)))));
  }
  return box;
}

/* ---------- markets ---------- */
function markets() {
  return [el("header", null, el("span", null, day(data.date, true))), el("h1", null, "What changed in the markets"),
    [["india", "India"], ["world", "World"]].map(([k, name]) => { const m = data.markets[k]; return [h2(name), p(m.summary), prices(data.prices[k]),
      block("What made the difference", m.difference), el("h3", null, "Likely and possible causes"),
      m.drivers.map(x => el("p", null, el("strong", null, x.cause + ". "), x.effect + " ", el("span", { class: "soft" }, x.certainty === "likely" ? "Linked in the news." : "Possible, not confirmed."))),
      el("h3", null, "Watch next"), m.watch.map(x => p(x))]; }),
    p("Causes are the news writers' and the AI's best explanation. Several things usually happen at once, and nobody can prove which one moved prices.", "note soft small")];
}
function prices(rows) {
  if (!rows.length) return p("No prices came in today.", "soft");
  return el("table", { style: "margin-top:12px" }, el("thead", null, el("tr", null, ["", "Last", "1 day", "1 month"].map(x => el("th", { scope: "col" }, x)))),
    el("tbody", null, rows.map(r => el("tr", null, el("td", null, r.name, el("div", { class: "soft", style: "font-size:14px" }, day(r.asof))), el("td", null, num(r.value) + r.unit),
      [r.day, r.month].map(v => el("td", { class: dir(v) }, v === null ? "\u2013" : signed(v, r.unit ? "" : "%")))))));
}

/* ---------- outlook ---------- */
const NAMES = { up: "Up", flat: "Flat", down: "Down" }, SURE = [["45", "Slightly"], ["60", "Fairly"], ["80", "Very"]];
const meaning = f => ({ up: `up more than ${f.band_pct}%`, flat: `within ${f.band_pct}% either way`, down: `down more than ${f.band_pct}%` });
const span = h => h === 14 ? "2 weeks" : h + " days";
function score(odds, outcome) { let s = 0; for (const k of ["up", "flat", "down"]) s += (odds[k] / 100 - (k === outcome ? 1 : 0)) ** 2; return Math.round(100 * (1 - s / 2)); }
function myOdds(g) { const rest = (100 - g.sure) / 2, o = { up: rest, flat: rest, down: rest }; o[g.pick] = +g.sure; return o; }
const aiOdds = f => ({ up: f.scenarios.up.odds, flat: f.scenarios.flat.odds, down: f.scenarios.down.odds });
function outlook() {
  const all = data.forecasts || [], live = all.filter(f => !f.result);
  const recent = m => { const l = live.filter(f => f.market === m), last = l.map(f => f.made_on).sort().pop(); return l.filter(f => f.made_on === last); };
  const waiting = live.filter(f => guesses[f.id] && !recent(f.market).includes(f));
  return [el("header", null, el("span", null, "New questions every week")), el("h1", null, "Where could prices go next?"),
    p("Make your guess first. Then you see the AI's odds and reasons. Nobody can predict this reliably, so treat it as practice and not as advice.", "soft"),
    scorecard(all),
    [["india", "India"], ["world", "World"]].map(([k, n]) => { const l = recent(k); return l.length > 0 && [h2(n), p(`${l[0].metric_name} was at ${num(l[0].base)} on ${day(l[0].base_date)}.`, "soft small"), el("div", { style: "margin-top:10px" }, l.map(forecast))]; }),
    waiting.length > 0 && [h2("Waiting for a result"), waiting.map(f => el("div", { class: "row" }, el("div", { style: "padding:12px 0" }, `${f.metric_name}, ${span(f.horizon)}. You said ${NAMES[guesses[f.id].pick].toLowerCase()}. Result after ${day(f.due_on)}.`)))]];
}
function forecast(f) {
  const g = guesses[f.id], mean = meaning(f), box = el("div", { class: "row" }), closed = !g && todayIso() > f.guess_by;
  const again = () => box.replaceWith(forecast(f));
  const body = el("div", { style: "padding:14px 0 18px" }, el("span", { class: "t" }, `In ${span(f.horizon)}, by ${day(f.due_on)}`)); box.append(body);
  if (!g && !closed) {
    const q = pending[f.id] || (pending[f.id] = {});
    body.append(el("div", { class: "choices", role: "group", "aria-label": "Your guess" }, ["up", "flat", "down"].map(k => el("button", { "aria-pressed": String(q.pick === k), onclick: () => { q.pick = k; again(); } }, NAMES[k], el("br"), el("span", { style: "font-size:14px;font-weight:400" }, k === "flat" ? `within ${f.band_pct}%` : `more than ${f.band_pct}%`)))));
    if (q.pick) body.append(el("h3", null, "How sure are you?"), el("div", { class: "choices", role: "group", "aria-label": "How sure" }, SURE.map(([v, n]) => el("button", { "aria-pressed": String(q.sure === v), onclick: () => { q.sure = v; again(); } }, n, el("br"), el("span", { style: "font-size:14px;font-weight:400" }, v + "%")))),
      el("button", { class: "btn", disabled: q.sure ? null : "", onclick: () => { guesses[f.id] = { pick: q.pick, sure: q.sure, on: todayIso() }; store.set("guesses", guesses); again(); } }, "Lock in my guess"));
    return box;
  }
  body.append(p(g ? `You said ${mean[g.pick]}, ${g.sure}% sure.` : "Guessing has closed for this one. New questions come every week.", "soft"));
  for (const k of ["up", "flat", "down"]) { const s = f.scenarios[k];
    body.append(el("div", { class: "bar" }, el("strong", null, NAMES[k]), el("i", { "aria-hidden": "true" }, el("b", { style: `width:${+s.odds}%` })), el("span", null, `AI: ${s.odds}%`)), p(s.story, "small"), el("p", { class: "small soft", style: "margin-top:2px" }, "This is failing if: " + s.wrong_if)); }
  return box;
}
function scorecard(all) {
  const done = all.filter(f => f.result && f.result.outcome !== "void" && guesses[f.id]);
  const saved = store.get("scores", {}); done.forEach(f => saved[f.id] = { name: f.metric_name, h: f.horizon, due: f.due_on, pick: guesses[f.id].pick, out: f.result.outcome, ch: f.result.change_pct, me: score(myOdds(guesses[f.id]), f.result.outcome), ai: score(aiOdds(f), f.result.outcome) });
  if (done.length) store.set("scores", saved);
  const rows = Object.values(saved).sort((a, b) => b.due.localeCompare(a.due)); if (!rows.length) return null;
  const avg = k => Math.round(rows.reduce((t, r) => t + r[k], 0) / rows.length);
  return el("div", { class: "sheet" }, el("h3", null, `You ${avg("me")}, AI ${avg("ai")}`), p(`Average points from ${rows.length} finished ${rows.length === 1 ? "guess" : "guesses"}. Pure luck earns about 67, and 100 is perfect.${rows.length < 20 ? " Wait for at least 20 before reading much into it." : ""}`, "small"),
    rows.slice(0, 6).map(r => p(`${r.name}, ${span(r.h)}: you said ${NAMES[r.pick].toLowerCase()}, it went ${r.out} (${signed(r.ch, "%")}). You ${r.me}, AI ${r.ai}.`, "small soft")));
}

/* ---------- learn ---------- */
function learn() {
  const next = LIB.lessons.find(l => !read.includes(l.id)), groups = [...new Set(LIB.lessons.map(l => l.group))], people = [...new Set(LIB.models.map(m => m.who.split(",")[0]))];
  const mine = Object.entries(answers).sort((a, b) => b[0].localeCompare(a[0]));
  return [el("header", null, el("span", null, `${read.length} of ${LIB.lessons.length} lessons read`)), el("h1", null, next ? "Today's lesson: " + next.title : "You have read every lesson"),
    next ? el("button", { class: "btn", onclick: () => go({ tab: "lesson", id: next.id }) }, "Read the lesson") : p("Go back to any lesson when a story brings it up."),
    el("p", null, el("button", { class: "link", onclick: () => document.getElementById("models").scrollIntoView() }, "Go to mental models")),
    groups.map(g => [h2(g), LIB.lessons.filter(l => l.group === g).map(l => el("div", { class: "row" + (read.includes(l.id) ? " done" : "") }, read.includes(l.id) && el("span", { class: "num", "aria-label": "Read" }, "\u2713"), el("button", { onclick: () => go({ tab: "lesson", id: l.id }) }, el("span", { class: "t" }, l.title))))]),
    el("h2", { id: "models" }, "Mental models"),
    people.map(w => [el("h3", null, w), LIB.models.filter(m => m.who.split(",")[0] === w).map(m => el("button", { class: "link", style: "margin-right:18px", onclick: () => go({ tab: "model", id: m.id }) }, m.name))]),
    mine.length > 0 && [h2("Your answers"), mine.slice(0, 30).map(([, a]) => el("div", { class: "row" }, el("div", { style: "padding:12px 0" }, el("p", { class: "soft small" }, day(a.date) + ": " + a.q), p(a.text))))]];
}
function lesson() {
  const l = LESSON[view.id], done = read.includes(l.id);
  return [back(), el("h1", null, l.title), p(l.body), block("Try this", l.practice), el("p", null, el("button", { class: "link", onclick: () => go({ tab: "model", id: l.model }) }, "Goes with: " + MODEL[l.model].name)),
    el("button", { class: "btn", disabled: done ? "" : null, onclick: () => { read.push(l.id); store.set("read", read); render(); } }, done ? "Read" : "Mark as read")];
}
function model() {
  const m = MODEL[view.id], used = shown.stories.filter(s => s.model.id === m.id);
  return [back(), el("h1", null, m.name), p("Associated with " + m.who, "soft"), el("p", { style: "margin-top:10px" }, m.idea), block("How to use it", m.use), block("Where it goes wrong", m.trap),
    used.map(s => el("div", { class: "sheet" }, el("h3", null, "In the news: " + s.title), p(s.model.apply)))];
}

/* ---------- settings and loading ---------- */
function settings() {
  const inp = el("input", { type: "text", id: "repo", autocapitalize: "off", autocomplete: "off", spellcheck: "false" }); inp.value = store.get("repo", DEFAULT_REPO);
  const out = el("p", { class: "small", role: "status" }), dark = document.documentElement.dataset.theme === "dark";
  return [back(), el("h1", null, "Settings"), el("h3", null, el("label", { for: "repo" }, "Where your briefs come from")), p("Your GitHub name, a slash, then the project name.", "soft small"), inp,
    el("button", { class: "btn", onclick: async () => { const v = inp.value.trim(); if (!/^[\w.-]+\/[\w.-]+$/.test(v)) { out.textContent = "Use the form name/project, for example " + DEFAULT_REPO; return; } store.set("repo", v); out.textContent = "Checking..."; out.textContent = await refresh() ? "Connected. The latest brief is loaded." : status; } }, "Save and check"), out,
    el("h3", null, "Look"), el("button", { class: "link", onclick: () => { const t = dark ? "light" : "dark"; store.set("theme", t); theme(); render(); } }, dark ? "Use light pages" : "Use dark pages"),
    h2("Today's sources"), p("Written by " + data.writer + ".", "small"), Object.entries(data.health || {}).map(([k, v]) => p(k + ": " + v, "small soft")),
    p("Your answers and guesses stay on this phone. This app explains news and helps you learn. It does not give financial advice, and AI can make mistakes, so check the full story before you act on anything.", "note soft small")];
}
const url = f => `https://raw.githubusercontent.com/${store.get("repo", DEFAULT_REPO)}/main/data/${f}`;
async function fetchJson(f) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
  try { const r = await fetch(url(f) + "?t=" + Math.floor(Date.now() / 300000), { signal: c.signal, cache: "no-store" }); if (!r.ok) throw Object.assign(new Error(), { code: r.status }); const j = await r.json(); if (j.version !== 1 || !Array.isArray(j.stories)) throw new Error(); if (j.stories.some(s => !MODEL[s.model.id] || !LESSON[s.lesson])) throw new Error(); return j; } finally { clearTimeout(t); }
}
async function refresh() {
  let ok = false;
  try { const j = await fetchJson("latest.json"); if (shown === data) shown = j; data = j; store.set("latest", j); status = ""; ok = true; }
  catch (e) { status = e.code === 404 ? "No briefs found at your GitHub address yet. Check it in Settings." : navigator.onLine === false ? "You are offline. This is the last saved brief." : "Could not load a new brief. This is the last saved one."; }
  const typing = document.activeElement && /TEXTAREA|INPUT/.test(document.activeElement.tagName);
  if (view.tab !== "settings" && !typing) render(); return ok;
}
async function loadDay(d) { try { shown = await fetchJson(`days/${d}.json`); stack.push({ view: { tab: "today" }, y: 0 }); status = ""; } catch { status = "Could not load that day. Check your connection."; } render(); scrollTo(0, 0); }
function theme() { const t = store.get("theme", null) || (matchMedia("(prefers-color-scheme: dark)").matches || location.hash === "#night" ? "dark" : "light"); document.documentElement.dataset.theme = t; if (window.Phone) Phone.setBars(t === "dark"); }
function render() {
  const f = { today, markets, outlook, learn, lesson, model, settings }[view.tab];
  page.replaceChildren(...f().flat(9).filter(Boolean));
  const cur = { lesson: "learn", model: "learn", settings: "today" }[view.tab] || view.tab;
  document.querySelectorAll("nav button").forEach(b => b.dataset.tab === cur ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
}
document.querySelectorAll("nav button").forEach(b => b.addEventListener("click", () => tab(b.dataset.tab)));
let last = Date.now(); document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - last > 1800000) { last = Date.now(); refresh(); } });
theme(); render(); refresh();
