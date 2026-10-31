import { getMergedDoc } from "./store.js";
import { wireReaderAnnotations } from "./annotate.js";

const NOTE_TYPES = ["linguistic", "musical", "historical", "esoteric"];
const NOTE_LABELS = {
  linguistic: "Linguistic", musical: "Musical",
  historical: "Historical", esoteric: "Aesthetic–esoteric",
  editorial: "Editorial (Zanotelli)",
};
function lsGet(key, fallback) {
  try { const v = localStorage.getItem(key); return v == null ? fallback : v; }
  catch { return fallback; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private mode */ }
}

let mode = lsGet("mode", "bi") || "bi";
let hiddenNotes = [];
try { hiddenNotes = JSON.parse(lsGet("hiddenNotes", "[]") || "[]"); } catch { hiddenNotes = []; }
const hidden = new Set(hiddenNotes);

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function fmtText(text, docId) {
  return esc(text).replace(/\[\^(\d+)\]/g,
    `<sup class="fnref" data-doc="${docId}" data-n="$1" title="Editorial note $1">$1</sup>`);
}

function unitRow(u, doc) {
  const cls = { heading: "u-heading", centered: "u-centered", item: "u-item" }[u.type] || "u-para";
  const isSubtitle = u.type === "centered" && /^(Del|Della|Delle|Dei|De’|Degli|Di |Come|Quanto|Notizie|Alcuni|Lodi|Si |Prevenzione|Dimostransi)/.test(u.it);
  const it = `<div class="it">${fmtText(u.it, doc.id)}</div>`;
  let en;
  if (u.type === "heading") {
    en = "";
  } else if (u.en) {
    const refs = u.notes.map((n, i) =>
      `<sup class="noteref t-${n.type}" data-unit="${u.id}" data-i="${i}" title="${NOTE_LABELS[n.type] ?? n.type}">${"abcdefghij"[i] ?? "*"}</sup>`).join("");
    en = `<div class="en">${fmtText(u.en, doc.id)}${refs}</div>`;
  } else {
    en = `<div class="en pending">— not yet translated —</div>`;
  }
  return `<div class="unit ${cls} ${isSubtitle ? "u-subtitle" : ""}" id="${u.id}"
    data-unit="${u.id}">${it}${en}</div>`;
}

function pageMarker(u, prev) {
  if (!u.edition_page || (prev && prev.edition_page === u.edition_page)) return "";
  return `<div class="ed-page-marker"><a href="#/read/${u._doc}?view=fac&p=${u.pdf_page}"
    title="View facsimile">ed. p. ${u.edition_page} · facsimile</a></div>`;
}

function facsimileView(doc, pdfPage) {
  const pages = [...new Set(doc.units.map((u) => u.pdf_page))].sort((a, b) => a - b);
  let p = pdfPage ? Number(pdfPage) : pages[0];
  if (!pages.includes(p)) p = pages[0];
  const i = pages.indexOf(p);
  const ed = doc.units.find((u) => u.pdf_page === p)?.edition_page;
  return `<div class="facsimile">
    <div class="fac-nav">
      <button data-fac="${pages[Math.max(0, i - 1)]}" ${i === 0 ? "disabled" : ""}>&larr; prev</button>
      edition p. ${ed ?? "?"} (PDF ${p})
      <button data-fac="${pages[Math.min(pages.length - 1, i + 1)]}" ${i === pages.length - 1 ? "disabled" : ""}>next &rarr;</button>
      <a href="#/read/${doc.id}">back to text</a>
    </div>
    <img src="facsimile/p${String(p).padStart(3, "0")}.png" alt="Facsimile page ${p}">
  </div>`;
}

function footnoteSection(doc) {
  if (!doc.footnotes.length) return "";
  const rows = doc.footnotes.map((f) => {
    const en = doc.fnEn[f.marker];
    return `<div class="fn" id="fn-${f.marker}"><b>[${f.marker}]</b> ${esc(f.text)}
      ${en ? `<span class="fn-en">${esc(en)}</span>` : ""}</div>`;
  }).join("");
  return `<div class="fnsection"><h4>Editorial notes (Zanotelli)</h4>${rows}</div>`;
}

function toolbar(doc) {
  const modes = [["bi", "Facing"], ["en", "English"], ["it", "Italian"], ["fac", "Facsimile"]];
  const modeBtns = modes.map(([m, label]) =>
    `<button data-mode="${m}" class="${mode === m ? "on" : ""}">${label}</button>`).join("");
  const filterBtns = NOTE_TYPES.map((t) =>
    `<button data-filter="${t}" class="t-${t} ${hidden.has(t) ? "" : "on"}">${NOTE_LABELS[t]}</button>`).join("");
  return `<div class="toolbar">
    <span class="modes">${modeBtns}</span>
    <span class="filters">${filterBtns}</span>
  </div>`;
}

export async function renderReader(main, docId, q) {
  const doc = await getMergedDoc(docId);
  doc.units.forEach((u) => (u._doc = docId));
  const view = q.get("view") || (mode === "fac" ? "fac" : null);

  if (view === "fac") {
    main.innerHTML = toolbar(doc) + facsimileView(doc, q.get("p"));
  } else {
    let body = "";
    let prev = null;
    // skip leading heading units already shown in the doc title banner
    let units = doc.units;
    while (units.length && units[0].type === "heading" &&
           doc.title.includes(units[0].it)) {
      units = units.slice(1);
    }
    for (const u of units) {
      body += pageMarker(u, prev) + unitRow(u, doc);
      prev = u;
    }
    const museMatch = doc.title.match(/^([A-ZÈÀ]+) — (.*)$/);
    const titleHtml = museMatch
      ? `<div class="muse">${museMatch[1]}</div><h2>${museMatch[2]}</h2>`
      : `<h2>${doc.title}</h2>`;
    main.innerHTML = toolbar(doc) +
      `<div class="reader mode-${mode} ${NOTE_TYPES.map((t) => hidden.has(t) ? "hide-" + t : "").join(" ")}">
        <div class="doc-title">${titleHtml}</div>${body}${footnoteSection(doc)}
      </div>`;
  }

  wireToolbar(main, doc, q);
  wireNotes(main, doc);
  if (view !== "fac" && mode !== "fac") wireReaderAnnotations(main, doc);

  const target = q.get("u");
  if (target) {
    const el = document.getElementById(target);
    if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); }
  } else {
    main.scrollTop = 0;
  }
}

function wireToolbar(main, doc, q) {
  main.querySelectorAll("[data-mode]").forEach((b) =>
    b.addEventListener("click", () => {
      mode = b.dataset.mode;
      lsSet("mode", mode);
      if (mode === "fac") location.hash = `#/read/${doc.id}?view=fac`;
      else { location.hash = `#/read/${doc.id}`; renderReader(main, doc.id, new URLSearchParams()); }
    }));
  main.querySelectorAll("[data-filter]").forEach((b) =>
    b.addEventListener("click", () => {
      const t = b.dataset.filter;
      hidden.has(t) ? hidden.delete(t) : hidden.add(t);
      lsSet("hiddenNotes", JSON.stringify([...hidden]));
      renderReader(main, doc.id, q);
    }));
  main.querySelectorAll("[data-fac]").forEach((b) =>
    b.addEventListener("click", () =>
      renderReader(main, doc.id, new URLSearchParams(`view=fac&p=${b.dataset.fac}`))));
}

function wireNotes(main, doc) {
  const panel = document.getElementById("notepanel");
  const byId = Object.fromEntries(doc.units.map((u) => [u.id, u]));
  main.addEventListener("click", (e) => {
    const noteref = e.target.closest("sup.noteref");
    const fnref = e.target.closest("sup.fnref");
    if (noteref) {
      const u = byId[noteref.dataset.unit];
      showNotes(panel, u, doc);
    } else if (fnref) {
      const f = doc.footnotes.find((x) => x.marker === fnref.dataset.n);
      if (f) showEditorial(panel, f, doc);
    }
  });
}

const esc2 = esc;
function showNotes(panel, u, doc) {
  const NOTE_LABELS_ = NOTE_LABELS;
  panel.innerHTML = `<h3>Notes · ${u.id.split(".").pop()}
    <button title="close" onclick="this.closest('#notepanel').hidden=true">&times;</button></h3>` +
    u.notes.map((n) => `<div class="note t-${n.type}">
      <span class="tag">${NOTE_LABELS_[n.type] ?? n.type}</span>${esc2(n.text)}
      ${n.source ? `<span class="src">${esc2(n.source)}</span>` : ""}</div>`).join("");
  panel.hidden = false;
}
function showEditorial(panel, f, doc) {
  const en = doc.fnEn[f.marker];
  panel.innerHTML = `<h3>Editorial note [${f.marker}]
    <button title="close" onclick="this.closest('#notepanel').hidden=true">&times;</button></h3>
    <div class="note t-editorial"><span class="tag">Zanotelli</span>${esc2(f.text)}</div>
    ${en ? `<div class="note t-editorial"><span class="tag">English</span>${esc2(en)}</div>` : ""}`;
  panel.hidden = false;
}
