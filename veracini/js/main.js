import { getManifest } from "./store.js";
import { renderReader } from "./reader.js";
import { renderSearch } from "./search.js";
import { renderGlossary, renderAbout, renderProgress } from "./pages.js";
import { renderIndices, renderContemporaries, renderTimeline } from "./extras.js";
import { renderNotes } from "./annotate.js";

window.__veraciniBooted = true;

const main = document.getElementById("main");
const nav = document.getElementById("nav");
const app = document.getElementById("app");

const PART_LABELS = { front: "Front matter", parte1: "Parte prima", parte2: "Parte seconda" };
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

function navMark(part, n) {
  if (part === "front") return ROMAN[n - 1] ?? String(n);
  return String(n);
}
const CONTENTS_KEY = "veracini-contents-v2";
const navOpen = document.getElementById("nav-open");

function contentsOpen() {
  try { return localStorage.getItem(CONTENTS_KEY) !== "off"; }
  catch { return true; }
}
function applyContents() {
  const on = contentsOpen();
  app.classList.toggle("contents-off", !on);
  if (navOpen) navOpen.checked = on;
  const btn = document.getElementById("toggle-contents");
  if (btn) {
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.setAttribute("aria-label", "Show or hide treatise contents");
  }
}

if (navOpen) {
  navOpen.addEventListener("change", () => {
    try { localStorage.setItem(CONTENTS_KEY, navOpen.checked ? "on" : "off"); } catch { /* private mode */ }
    applyContents();
  });
}
applyContents();

async function buildNav() {
  const manifest = await getManifest();
  let html = "";
  let part = null;
  let n = 0;
  for (const d of manifest) {
    if (d.part !== part) {
      part = d.part;
      n = 0;
      html += `<div class="group">${PART_LABELS[part] ?? part}</div>`;
    }
    n += 1;
    const short = d.title.replace(/ — .*/, "").replace(/\s*\(.*\)/, "");
    html += `<a class="doc" data-id="${d.id}" href="#/read/${d.id}">
      <span class="num" aria-hidden="true">${navMark(part, n)}</span>${short}</a>`;
  }
  nav.innerHTML = html;
}

function markActive(docId) {
  if (!nav) return;
  nav.querySelectorAll("a.doc").forEach((a) =>
    a.classList.toggle("active", a.dataset.id === docId));
}

function markTop(page) {
  const key = page === "progress" ? "about" : (page || "about");
  document.querySelectorAll("#topnav a").forEach((a) =>
    a.classList.toggle("on", a.dataset.nav === key || (key === "read" && a.dataset.nav === "read")));
}

async function route() {
  if (!location.hash) {
    history.replaceState(null, "", "#/about");
  }
  const raw = (location.hash || "#/about").replace(/^#/, "");
  const [path, query] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  const page = parts[0] || "about";
  const rest = parts.slice(1);
  const q = new URLSearchParams(query || "");
  document.getElementById("notepanel").hidden = true;
  markTop(page);
  try {
    if (page === "read") {
      const docId = rest[0].split("?")[0];
      markActive(docId);
      await renderReader(main, docId, q);
    } else if (page.startsWith("search")) {
      markActive(null);
      await renderSearch(main, q);
    } else if (page === "glossary") {
      markActive(null);
      await renderGlossary(main);
    } else if (page === "progress") {
      markActive(null);
      await renderProgress(main);
    } else if (page === "indices") {
      markActive(null);
      await renderIndices(main, q);
    } else if (page === "contemporaries") {
      markActive(null);
      await renderContemporaries(main, q);
    } else if (page === "timeline") {
      markActive(null);
      await renderTimeline(main, q);
    } else if (page === "notes") {
      markActive(null);
      await renderNotes(main);
    } else {
      markActive(null);
      await renderAbout(main);
    }
  } catch (e) {
    main.innerHTML = `<div class="page"><h2>Error</h2><p>${e.message}</p></div>`;
  }
}

window.addEventListener("hashchange", route);
buildNav().catch((e) => {
  if (nav) nav.innerHTML = `<p class="byline">Could not load the chapter list (${e.message}).</p>`;
});
route();
