import { getIndex, getPageMap, getContemporaries, getTimeline } from "./store.js";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function letterOf(entry) {
  const ch = (entry || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")[0];
  const up = (ch || "").toUpperCase();
  return /[A-Z]/.test(up) ? up : "#";
}

function refLink(ref, pageMap) {
  const start = String(ref).split("-")[0].trim();
  const hit = pageMap[start];
  if (hit) {
    return `<a class="iref" href="#/read/${hit.doc}?u=${encodeURIComponent(hit.unit)}" title="${esc(hit.title)}">${esc(ref)}</a>`;
  }
  return `<span class="iref intro" title="Zanotelli’s introduction (not in the treatise text)">${esc(ref)}</span>`;
}

const INDEX_LEGEND = "Zanotelli’s three back-of-book indices, with page numbers linked to the facing-page reader. Roman numerals point to his introduction (not the treatise text). A fourth list, Works, is compiled from Hill. Italic names in the figures index are Veracini’s invented personae (Sgranfione, Riccanave, Madama la Musica).";
const CONTEMP_LEGEND = "Witnesses who heard Veracini play, or who wrote about his manner and character while he lived or shortly after. Burney’s History (1776–89) is the latest source admitted here. Each quotation is cited to Hill (1979) and to the original.";
const TIMELINE_LEGEND = "A working chronology of Veracini’s life and principal works, constructed from John Walter Hill, The Life and Works of Francesco Maria Veracini (1979), Part One.";

function helpTitle(title, legend) {
  return `<h2 class="with-help">
    <span>${esc(title)}</span>
    <span class="help-wrap">
      <button type="button" class="help" aria-label="About this page" aria-expanded="false">?</button>
      <span class="help-pop">${esc(legend)}</span>
    </span>
  </h2>`;
}

function wireHelp(root) {
  root.querySelectorAll(".help-wrap").forEach((wrap) => {
    const btn = wrap.querySelector(".help");
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const on = !wrap.classList.contains("open");
      wrap.classList.toggle("open", on);
      btn.setAttribute("aria-expanded", on ? "true" : "false");
    });
  });
}

const INDEX_META = {
  analitico: {
    id: "analitico",
    label: "Subjects",
    full: "Analytical index",
    blurb: "Zanotelli’s Indice analitico: topics, technical terms, and musical procedures, with edition-page references.",
  },
  personaggi: {
    id: "personaggi",
    label: "Figures",
    full: "Index of figures",
    blurb: "Zanotelli’s Indice dei personaggi — Muses, gods, scripture, literary heroes, and the treatise’s invented personae.",
  },
  nomi: {
    id: "nomi",
    label: "Names",
    full: "Index of names",
    blurb: "Zanotelli’s Indice dei nomi: historical persons — composers, patrons, theorists, poets.",
  },
  works: {
    id: "works",
    label: "Works",
    full: "Compositions in the Hill chronology",
    blurb: "A working list of dated compositions drawn from Hill’s life chapter (not a Zanotelli index).",
  },
};

const FIGURE_FACETS = {
  all: { label: "All figures", full: "Mythological, biblical & literary figures" },
  mythological: { label: "Mythological", full: "Mythological figures" },
  biblical: { label: "Biblical", full: "Biblical figures" },
  literary: { label: "Literary", full: "Literary & invented figures" },
};

export async function renderIndices(main, q) {
  const kind = INDEX_META[q.get("kind")] ? q.get("kind") : "analitico";
  const facet = FIGURE_FACETS[q.get("facet")] ? q.get("facet") : "all";
  const [pageMap, timeline] = await Promise.all([getPageMap(), getTimeline()]);
  let entries;
  if (kind === "works") {
    entries = (timeline.events || [])
      .filter((e) => e.kind === "composition")
      .map((e) => ({
        entry: e.title,
        sub: `${e.date_label} · ${e.place}`,
        refs: [],
        href: `#/timeline?e=${e.id}`,
        italic: false,
      }));
  } else {
    entries = await getIndex(kind);
    if (kind === "personaggi" && facet !== "all") {
      entries = entries.filter((e) => e.facet === facet);
    }
  }

  const chips = Object.values(INDEX_META).map((m) =>
    `<a class="chip ${m.id === kind ? "on" : ""}" href="#/indices?kind=${m.id}">${esc(m.label)}</a>`).join("");

  const figureChips = kind === "personaggi"
    ? `<div class="chips sort">${Object.entries(FIGURE_FACETS).map(([id, m]) =>
      `<a class="chip ${id === facet ? "on" : ""}" href="#/indices?kind=personaggi&facet=${id}">${esc(m.label)}</a>`
    ).join("")}</div>`
    : "";

  const letters = [...new Set(entries.map((e) => letterOf(e.entry)))].sort();
  const letterNav = letters.map((L) => `<a href="#let-${L}" data-let="let-${L}">${L}</a>`).join(" ");

  let lastL = "";
  const rows = entries.map((e) => {
    const L = letterOf(e.entry);
    const head = L !== lastL ? `<h3 class="let" id="let-${L}">${L}</h3>` : "";
    lastL = L;
    const name = e.italic ? `<em>${esc(e.entry)}</em>` : esc(e.entry);
    const sub = e.sub ? ` <span class="sub">${esc(e.sub)}</span>` : "";
    const refs = (e.refs || []).map((r) => refLink(r, pageMap)).join(", ");
    const workLink = e.href ? ` <a class="iref" href="${e.href}">Hill timeline</a>` : "";
    return `${head}<div class="idx-row"><span class="idx-name">${name}${sub}</span>
      <span class="idx-refs">${refs}${workLink}</span></div>`;
  }).join("");

  const meta = INDEX_META[kind];
  const title = kind === "personaggi" ? FIGURE_FACETS[facet].full : meta.full;
  main.innerHTML = `<div class="page wide">
    ${helpTitle("Indices", INDEX_LEGEND)}
    <div class="chips">${chips}</div>
    ${figureChips}
    <h3 class="idx-title">${esc(title)}</h3>
    <p class="idx-blurb">${entries.length} entries.</p>
    <input class="searchbox" type="search" placeholder="Filter this index…">
    <div class="letter-nav">${letterNav}</div>
    <div id="idx">${rows}</div>
  </div>`;

  wireHelp(main);

  const box = main.querySelector(".searchbox");
  box.addEventListener("input", () => {
    const qv = box.value.toLowerCase();
    main.querySelectorAll(".idx-row").forEach((el) => {
      el.style.display = el.textContent.toLowerCase().includes(qv) ? "" : "none";
    });
  });
  main.querySelectorAll(".letter-nav a").forEach((a) => {
    a.addEventListener("click", (ev) => {
      ev.preventDefault();
      document.getElementById(a.dataset.let)?.scrollIntoView({ block: "start" });
    });
  });
}

export async function renderContemporaries(main, q) {
  const data = await getContemporaries();
  const topic = q.get("topic") || "all";
  const sort = q.get("sort") || "year";
  let quotes = data.quotes.slice();
  if (topic !== "all") quotes = quotes.filter((x) => (x.topics || []).includes(topic));
  const sorters = {
    year: (a, b) => (a.about_year || 0) - (b.about_year || 0),
    author: (a, b) => a.author.localeCompare(b.author) || (a.about_year || 0) - (b.about_year || 0),
    source: (a, b) => String(a.source_date).localeCompare(String(b.source_date)),
  };
  quotes.sort(sorters[sort] || sorters.year);

  const topics = ["all", "playing", "composition", "character", "anecdote"];
  const topicChips = topics.map((t) =>
    `<a class="chip ${t === topic ? "on" : ""}" href="#/contemporaries?topic=${t}&sort=${sort}">${t === "all" ? "All" : t[0].toUpperCase() + t.slice(1)}</a>`).join("");
  const sorts = [["year", "By year heard"], ["author", "By witness"], ["source", "By source date"]];
  const sortChips = sorts.map(([k, lab]) =>
    `<a class="chip ${k === sort ? "on" : ""}" href="#/contemporaries?topic=${topic}&sort=${k}">${lab}</a>`).join("");

  const cards = quotes.map((x) => `<article class="qcard" id="${esc(x.id)}">
    <blockquote>${esc(x.text)}</blockquote>
    <footer>
      <div class="qwho"><strong>${esc(x.author)}</strong>${x.author_dates ? ` <span class="dates">${esc(x.author_dates)}</span>` : ""}
        ${x.place ? ` · ${esc(x.place)}` : ""} · concerning ${esc(x.about_year)}</div>
      <div class="qsrc">${esc(x.source)} (${esc(x.source_date)})</div>
      <div class="qhill">${esc(x.hill)}</div>
      <div class="qtags">${(x.topics || []).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
    </footer>
  </article>`).join("");

  main.innerHTML = `<div class="page wide">
    ${helpTitle("Veracini according to his contemporaries", CONTEMP_LEGEND)}
    <div class="chips">${topicChips}</div>
    <div class="chips sort">${sortChips}</div>
    <input class="searchbox" type="search" placeholder="Filter quotations…">
    <p class="idx-blurb" id="qcount">${quotes.length} quotations.</p>
    <div class="qlist">${cards}</div>
  </div>`;

  wireHelp(main);

  const box = main.querySelector(".searchbox");
  const count = main.querySelector("#qcount");
  box.addEventListener("input", () => {
    const qv = box.value.toLowerCase();
    let n = 0;
    main.querySelectorAll(".qcard").forEach((el) => {
      const show = el.textContent.toLowerCase().includes(qv);
      el.style.display = show ? "" : "none";
      if (show) n += 1;
    });
    count.textContent = `${n} quotations.`;
  });
}

export async function renderTimeline(main, q) {
  const data = await getTimeline();
  const focus = q.get("e");
  const cards = data.events.map((e) => {
    const on = e.id === focus ? " focus" : "";
    return `<article class="tl-card${on}" id="${esc(e.id)}">
      <img class="tl-photo" src="images/timeline/${esc(e.image)}" alt="${esc(e.image_credit)}" width="1280" height="720">
      <div class="tl-shade"></div>
      <div class="tl-meta">
        <span class="tl-date">${esc(e.date_label)}</span>
        <span class="tl-place">${esc(e.place)}</span>
        <span class="tl-kind">${esc(e.kind)}</span>
      </div>
      <h3>${esc(e.title)}</h3>
      <p class="tl-note">${esc(e.commentary)}</p>
      <p class="tl-src">${esc(e.hill)}</p>
      <p class="tl-credit">${esc(e.image_credit)}</p>
    </article>`;
  }).join("");

  main.innerHTML = `<div class="page timeline-page">
    ${helpTitle("Timeline", TIMELINE_LEGEND)}
    <div class="tl-spine">${cards}</div>
  </div>`;
  wireHelp(main);
  if (focus) {
    const el = document.getElementById(focus);
    if (el) el.scrollIntoView({ block: "center" });
  }
}
