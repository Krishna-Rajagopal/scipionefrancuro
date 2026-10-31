import { getManifest } from "./store.js";

const STORE_KEY = "veracini-my-notes-v1";
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function loadNotes() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || "[]"); }
  catch { return []; }
}
function saveNotes(notes) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(notes)); }
  catch { /* private mode */ }
}

function uid() {
  return "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function unitShort(id) {
  return (id || "").split(".").pop() || id;
}

function textNodes(root) {
  const out = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  while (w.nextNode()) out.push(w.currentNode);
  return out;
}

function textOffset(root, node, offset) {
  if (node.nodeType !== 3) {
    const first = node.childNodes[offset];
    if (first) return textOffset(root, first, 0);
    return root.textContent.length;
  }
  let n = 0;
  for (const t of textNodes(root)) {
    if (t === node) return n + offset;
    n += t.data.length;
  }
  return n;
}

function wrapOffsets(root, start, end, id, extraClass) {
  if (end <= start) return false;
  const nodes = textNodes(root);
  let pos = 0;
  const hits = [];
  for (const node of nodes) {
    const a = pos;
    const b = pos + node.data.length;
    const from = Math.max(start, a);
    const to = Math.min(end, b);
    if (from < to) hits.push({ node, from: from - a, to: to - a });
    pos = b;
  }
  if (!hits.length) return false;
  for (let i = hits.length - 1; i >= 0; i -= 1) {
    const { node, from, to } = hits[i];
    const mid = node.splitText(from);
    mid.splitText(to - from);
    const mark = document.createElement("mark");
    mark.className = extraClass ? `mine ${extraClass}` : "mine";
    mark.dataset.ann = id;
    mid.parentNode.replaceChild(mark, mid);
    mark.appendChild(mid);
  }
  return true;
}

function unwrapMarks(root, selector) {
  root.querySelectorAll(selector).forEach((m) => {
    const parent = m.parentNode;
    if (!parent) return;
    while (m.firstChild) parent.insertBefore(m.firstChild, m);
    parent.removeChild(m);
    parent.normalize();
  });
}

function applyDraftHighlight(info) {
  clearDraftHighlight();
  const reader = document.querySelector(".reader");
  if (!reader || info.start == null || info.end == null) return;
  const unit = reader.querySelector(`.unit[data-unit=${JSON.stringify(info.unit)}]`);
  const col = unit?.querySelector(info.side === "it" ? ".it" : ".en");
  if (!col) return;
  wrapOffsets(col, info.start, info.end, "draft", "draft");
}

function clearDraftHighlight() {
  const reader = document.querySelector(".reader");
  if (reader) unwrapMarks(reader, "mark.mine.draft");
}

function selectionInColumn() {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const startEl = range.startContainer.nodeType === 1
    ? range.startContainer : range.startContainer.parentElement;
  const col = startEl?.closest(".it, .en");
  const unit = col?.closest(".unit");
  if (!col || !unit) return null;
  if (!col.contains(range.endContainer)) return null;
  if (startEl.closest(".ann-pop, button, a, .ann-nub")) return null;
  const start = textOffset(col, range.startContainer, range.startOffset);
  const end = textOffset(col, range.endContainer, range.endOffset);
  if (end - start < 2) return null;
  return {
    unit: unit.dataset.unit,
    side: col.classList.contains("it") ? "it" : "en",
    start,
    end,
    quote: (range.toString() || col.textContent.slice(start, end)).replace(/\s+/g, " ").trim(),
  };
}

let pop = null;
function ensurePop() {
  if (pop) return pop;
  pop = document.createElement("div");
  pop.className = "ann-pop";
  pop.hidden = true;
  pop.innerHTML = `
    <p class="ann-where"></p>
    <blockquote class="ann-quote"></blockquote>
    <textarea class="ann-body" rows="5" placeholder="Your note"></textarea>
    <div class="ann-actions">
      <button type="button" class="ann-save">Save</button>
      <button type="button" class="ann-cancel">Cancel</button>
      <button type="button" class="ann-del" hidden>Delete</button>
    </div>`;
  document.body.appendChild(pop);
  pop.querySelector(".ann-cancel").addEventListener("click", hidePop);
  pop.querySelector(".ann-save").addEventListener("click", commitPop);
  pop.querySelector(".ann-del").addEventListener("click", deletePop);
  document.addEventListener("pointerdown", (e) => {
    if (!pop || pop.hidden) return;
    if (pop.contains(e.target)) return;
    hidePop();
  }, true);
  return pop;
}

let draft = null;
function hidePop() {
  const dropDraft = draft && !draft.id;
  if (pop) pop.hidden = true;
  draft = null;
  window.getSelection()?.removeAllRanges();
  if (dropDraft) clearDraftHighlight();
}

function placePop(clientX, clientY) {
  const box = ensurePop();
  box.hidden = false;
  const x = Math.min(clientX, window.innerWidth - 340);
  const y = Math.min(clientY + 8, window.innerHeight - 260);
  box.style.left = Math.max(8, x) + "px";
  box.style.top = Math.max(8, y) + "px";
}

function openPop(info, ev) {
  const box = ensurePop();
  draft = { ...info };
  const existing = info.id && loadNotes().some((n) => n.id === info.id);
  const pg = info.edition_page != null ? `ed. p. ${info.edition_page}` : "ed. p. —";
  box.querySelector(".ann-where").textContent =
    `${pg} · ${unitShort(info.unit)} · ${info.side === "it" ? "Italian" : "English"}`;
  box.querySelector(".ann-quote").textContent = info.quote || "";
  box.querySelector(".ann-body").value = info.text || "";
  box.querySelector(".ann-del").hidden = !existing;
  window.getSelection()?.removeAllRanges();
  if (!existing) applyDraftHighlight(info);
  placePop(ev?.clientX ?? 24, ev?.clientY ?? 80);
  box.querySelector(".ann-body").focus();
}

function commitPop() {
  if (!draft) return;
  const text = ensurePop().querySelector(".ann-body").value.trim();
  if (!text) return;
  const notes = loadNotes();
  const now = new Date().toISOString();
  if (draft.id) {
    const i = notes.findIndex((n) => n.id === draft.id);
    if (i >= 0) notes[i] = { ...notes[i], text, updated: now };
  } else {
    notes.push({
      id: uid(),
      doc: draft.doc,
      title: draft.title,
      unit: draft.unit,
      edition_page: draft.edition_page ?? null,
      pdf_page: draft.pdf_page ?? null,
      side: draft.side,
      start: draft.start,
      end: draft.end,
      quote: draft.quote,
      text,
      created: now,
      updated: now,
    });
  }
  const docId = draft.doc;
  saveNotes(notes);
  hidePop();
  const reader = document.querySelector(".reader");
  if (reader) paintHighlights(reader, docId);
}

function deletePop() {
  if (!draft?.id) return;
  saveNotes(loadNotes().filter((n) => n.id !== draft.id));
  const doc = draft.doc;
  hidePop();
  const reader = document.querySelector(".reader");
  if (reader) paintHighlights(reader, doc);
}

function paintHighlights(root, docId) {
  unwrapMarks(root, "mark.mine");
  root.querySelectorAll(".ann-nub").forEach((n) => n.remove());
  const mine = loadNotes().filter((n) => n.doc === docId);
  mine.forEach((n, i) => {
    const unit = root.querySelector(`.unit[data-unit=${JSON.stringify(n.unit)}]`);
    if (!unit) return;
    const col = unit.querySelector(n.side === "it" ? ".it" : ".en");
    if (col && n.start != null && n.end != null) wrapOffsets(col, n.start, n.end, n.id);
    const nub = document.createElement("button");
    nub.type = "button";
    nub.className = "ann-nub";
    nub.dataset.ann = n.id;
    nub.title = n.text;
    nub.textContent = String(i + 1);
    unit.appendChild(nub);
  });
}

let liveDoc = null;
let liveById = {};

export function wireReaderAnnotations(main, doc) {
  liveDoc = doc;
  liveById = Object.fromEntries(doc.units.map((u) => [u.id, u]));
  const reader = main.querySelector(".reader");
  if (!reader) return;
  paintHighlights(reader, doc.id);

  const focus = new URLSearchParams(location.hash.split("?")[1] || "").get("ann");
  if (focus) {
    const mark = reader.querySelector(`mark.mine[data-ann=${JSON.stringify(focus)}]`);
    if (mark) {
      mark.classList.add("ann-focus");
      mark.scrollIntoView({ block: "center" });
    }
  }

  if (main.dataset.annWired) return;
  main.dataset.annWired = "1";
  main.addEventListener("mouseup", (e) => {
    if (!liveDoc) return;
    if (e.target.closest(".ann-pop, .ann-nub, mark.mine, button, a, sup")) return;
    const sel = selectionInColumn();
    if (!sel) return;
    const u = liveById[sel.unit];
    openPop({
      ...sel,
      doc: liveDoc.id,
      title: liveDoc.title,
      edition_page: u?.edition_page ?? null,
      pdf_page: u?.pdf_page ?? null,
    }, e);
  });
  main.addEventListener("click", (e) => {
    const hit = e.target.closest("mark.mine, .ann-nub");
    if (!hit) return;
    e.preventDefault();
    const note = loadNotes().find((n) => n.id === hit.dataset.ann);
    if (note) openPop(note, e);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hidePop();
  });
}

function downloadNotes() {
  const blob = new Blob([JSON.stringify(loadNotes(), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "veracini-notes.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function importNotes(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const incoming = JSON.parse(reader.result);
      if (!Array.isArray(incoming)) throw new Error("not a list");
      const have = new Map(loadNotes().map((n) => [n.id, n]));
      for (const n of incoming) {
        if (n && n.id && n.unit && n.text) have.set(n.id, n);
      }
      saveNotes([...have.values()]);
      const main = document.getElementById("main");
      if (main && location.hash.startsWith("#/notes")) renderNotes(main);
      else location.hash = "#/notes";
    } catch {
      alert("Could not read that file.");
    }
  };
  reader.readAsText(file);
}

export async function renderNotes(main) {
  const manifest = await getManifest();
  const titles = Object.fromEntries(manifest.map((d) => [d.id, d.title]));
  const notes = loadNotes().slice().sort((a, b) => {
    const pa = a.edition_page ?? 9999;
    const pb = b.edition_page ?? 9999;
    if (pa !== pb) return pa - pb;
    return (a.unit || "").localeCompare(b.unit || "");
  });
  const groups = new Map();
  for (const n of notes) {
    const key = n.doc;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(n);
  }
  let body = "";
  for (const [doc, list] of groups) {
    body += `<h3>${esc(titles[doc] || list[0].title || doc)}</h3>`;
    body += list.map((n) => {
      const pg = n.edition_page != null ? `ed. p. ${n.edition_page}` : "ed. p. —";
      const href = `#/read/${n.doc}?u=${encodeURIComponent(n.unit)}&ann=${encodeURIComponent(n.id)}`;
      return `<article class="ann-card">
        <p class="ann-meta"><a href="${href}">${pg} · ${esc(unitShort(n.unit))} · ${n.side === "it" ? "Italian" : "English"}</a></p>
        <blockquote>${esc(n.quote)}</blockquote>
        <p class="ann-text">${esc(n.text)}</p>
      </article>`;
    }).join("");
  }
  if (!notes.length) {
    body = `<p class="lead">No notes yet. Open the treatise, select a stretch of Italian or English, and write in the box that appears.</p>`;
  }
  main.innerHTML = `<div class="page wide">
    <h2>Notes</h2>
    <p class="lead">Private to this browser. Export a copy if you want a file you can keep or open on another machine.</p>
    <div class="ann-toolbar">
      <button type="button" class="ann-export">Export JSON</button>
      <label class="ann-import">Import JSON<input type="file" accept="application/json"></label>
      <span class="ann-count">${notes.length} note${notes.length === 1 ? "" : "s"}</span>
    </div>
    ${body}
  </div>`;
  main.querySelector(".ann-export").addEventListener("click", downloadNotes);
  main.querySelector(".ann-import input").addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    if (f) importNotes(f);
  });
}
