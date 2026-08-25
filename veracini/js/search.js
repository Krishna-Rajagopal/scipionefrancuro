// Dependency-free full-text search over the bilingual corpus.
import { getManifest, getDoc, getTranslation } from "./store.js";

let INDEX = null; // [{doc, docTitle, unit, text, lang}]

const norm = (s) => s.toLowerCase()
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[’']/g, "'");

async function buildIndex() {
  if (INDEX) return INDEX;
  const manifest = await getManifest();
  const rows = [];
  await Promise.all(manifest.map(async (m) => {
    const [doc, tr] = await Promise.all([getDoc(m.id), getTranslation(m.id)]);
    for (const u of doc.units) {
      rows.push({ doc: m.id, docTitle: m.title, unit: u.id, text: u.it, lang: "it" });
      const t = tr?.units?.[u.id];
      if (t?.en) rows.push({ doc: m.id, docTitle: m.title, unit: u.id, text: t.en, lang: "en" });
      (t?.notes ?? []).forEach((n) =>
        rows.push({ doc: m.id, docTitle: m.title, unit: u.id, text: n.text, lang: "note" }));
    }
  }));
  rows.forEach((r) => (r.norm = norm(r.text)));
  INDEX = rows;
  return rows;
}

function snippet(text, terms) {
  const n = norm(text);
  let pos = -1;
  for (const t of terms) { const i = n.indexOf(t); if (i >= 0) { pos = i; break; } }
  const start = Math.max(0, pos - 80);
  let s = (start > 0 ? "…" : "") + text.slice(start, pos + 160) +
    (pos + 160 < text.length ? "…" : "");
  const rx = new RegExp("(" + terms.map((t) =>
    t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "gi");
  return s.replace(/</g, "&lt;").replace(rx, "<mark>$1</mark>");
}

export async function renderSearch(main, q) {
  const query = q.get("q") || "";
  main.innerHTML = `<div class="page"><h2>Search</h2>
    <input class="searchbox" type="search" placeholder="Search Italian, English, and notes… (accents ignored)"
      value="${query.replace(/"/g, "&quot;")}" autofocus>
    <div id="results">${query ? "Searching…" : ""}</div></div>`;
  const box = main.querySelector(".searchbox");
  let timer;
  box.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      history.replaceState(null, "", `#/search?q=${encodeURIComponent(box.value)}`);
      run(box.value);
    }, 250);
  });
  const run = async (text) => {
    const out = main.querySelector("#results");
    const terms = norm(text).split(/\s+/).filter((t) => t.length > 1);
    if (!terms.length) { out.innerHTML = ""; return; }
    const idx = await buildIndex();
    const hits = idx.filter((r) => terms.every((t) => r.norm.includes(t))).slice(0, 120);
    out.innerHTML = hits.length
      ? hits.map((h) => `<div class="result">
          <div class="where">${h.docTitle} · ${h.lang === "it" ? "Italian" : h.lang === "en" ? "English" : "note"}</div>
          <div class="snip"><a href="#/read/${h.doc}?u=${h.unit}">${snippet(h.text, terms)}</a></div>
        </div>`).join("")
      : "<p>No results.</p>";
  };
  if (query) run(query);
}
