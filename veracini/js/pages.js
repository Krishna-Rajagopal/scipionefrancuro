import { getManifest, getTranslation, getGlossary } from "./store.js";

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function renderGlossary(main) {
  const gloss = await getGlossary();
  if (!gloss) {
    main.innerHTML = `<div class="page"><h2>Glossary</h2>
      <p>The glossary has not been generated yet.</p></div>`;
    return;
  }
  main.innerHTML = `<div class="page"><h2>Glossary of period terms</h2>
    <input class="searchbox" type="search" placeholder="Filter terms…">
    <dl id="gl">${gloss.terms.map((t) => `
      <div class="gloss-entry" data-k="${esc((t.it + " " + t.en).toLowerCase())}">
        <dt>${esc(t.it)} <span class="ren">→ ${esc(t.en)}</span></dt>
        <dd>${esc(t.gloss)}${t.keep_italian ? " <em>(retained in Italian in the translation)</em>" : ""}</dd>
      </div>`).join("")}</dl></div>`;
  const box = main.querySelector(".searchbox");
  box.addEventListener("input", () => {
    const q = box.value.toLowerCase();
    main.querySelectorAll(".gloss-entry").forEach((el) =>
      (el.style.display = el.dataset.k.includes(q) ? "" : "none"));
  });
}

export async function renderProgress(main) {
  const manifest = await getManifest();
  const rows = await Promise.all(manifest.map(async (m) => {
    const tr = await getTranslation(m.id);
    const done = tr ? Object.keys(tr.units ?? {}).length : 0;
    return { ...m, done };
  }));
  const totUnits = rows.reduce((a, r) => a + r.units, 0);
  const totDone = rows.reduce((a, r) => a + Math.min(r.done, r.units), 0);
  main.innerHTML = `<div class="page"><h2>Translation progress</h2>
    <p class="lead">${totDone} of ${totUnits} units translated
      (${Math.round((100 * totDone) / totUnits)}%).</p>
    <table class="progress-table">
      <tr><th>Section</th><th>Units</th><th>Notes (ed.)</th><th>Progress</th></tr>
      ${rows.map((r) => `<tr>
        <td><a href="#/read/${r.id}">${esc(r.title)}</a></td>
        <td>${r.done}/${r.units}</td><td>${r.footnotes}</td>
        <td><span class="bar"><i style="width:${Math.round((100 * Math.min(r.done, r.units)) / r.units)}%"></i></span></td>
      </tr>`).join("")}
    </table></div>`;
}

export async function renderAbout(main) {
  main.innerHTML = `<div class="page">
    <h2>Il Trionfo della Pratica Musicale</h2>
    <p class="lead"><em>Il trionfo della pratica musicale, o sia Il maestro dell'arte
    scientifica</em> is the music treatise that the Florentine violinist and composer
    <strong>Francesco Maria Veracini</strong> (1690–1768) wrote in his last Florentine
    years, probably between 1758 and 1762, and designated "Opera III" in his own canon
    — after the violin sonatas of 1721 and the <em>Sonate accademiche</em> of 1744. An
    earlier treatise, licensed for publication in London in 1744, went down with all
    his effects in the Channel shipwreck of 1745; the present work grew from what he
    salvaged in memory. It survives in a single manuscript — a fair copy in two
    volumes (text and musical examples) prepared for the press but never printed,
    now in the Biblioteca del Conservatorio "Luigi Cherubini," Florence, and
    rediscovered only in 1938. It is presented here in a complete annotated English
    translation, alongside the Italian text of Alberto Zanotelli's critical
    edition (2020).</p>

    <h3>The work</h3>
    <p>The treatise is at once a practical composition manual and a polemic: a defense
    of <em>pratica</em> — the living craft of the working musician — as the soul of
    the "scientific art." Its thesis is that in music, which is art and science
    together, practice must always triumph over speculative theory: <em>chi è più
    teorico che pratico è facile a morir di fame</em> — "he who is more theorist than
    practitioner easily dies of hunger." The first part unfolds in ten chapters, the
    first nine each presided over by a Muse and the tenth by Apollo, moving from
    rudiments and intervals (Clio, Melpomene) through counterpoint (Talia), the good
    order of composition (Euterpe), the true fugue (Tersicore), canon (Calliope), and
    the modes (Urania), to two hundred aphorisms and worldly counsels for composers,
    singers, and impresarios (Polinnia, Apollo). Chapter six (Erato) dissects, bar by
    bar, the "monstrous fugue" of <em>Sgranfione Miniacci</em> — an anagrammatic mask
    for Francesco Geminiani, whose Op. VII fugue is the victim. The second part,
    under Minerva, is a <em>Cronichetta</em>: a historical profile of music from
    antiquity onward, with a satirical classification of contemporary composers into
    eight species, in the spirit of Marcello's <em>Teatro alla moda</em>. The front
    matter includes a mock-encomium by one "Marco Serafino Riccanave" — an anagram of
    Francesco Maria Veracini.</p>

    <h3>This edition</h3>
    <p>The English translation and the typed commentary notes (linguistic, musical,
    historical, aesthetic–esoteric) are generated with AI assistance, grounded in a
    project knowledge base built from John Walter Hill's <em>The Life and Works of
    Francesco Maria Veracini</em>, Zanotelli's editorial apparatus, and period sources.
    Editorial footnotes shown in gray are Zanotelli's. The facsimile view shows the
    pages of the 2020 edition, including its musical examples.</p>

    <h3>Reading</h3>
    <p>Choose a section in the sidebar. Use the toolbar to switch between facing-page,
    single-language, and facsimile views, and to filter note types. Click superscript
    letters for commentary notes, numbers for editorial footnotes. Page numbers of the
    printed edition are marked in the margin; clicking one opens the facsimile.</p>

    <p>The top bar opens the treatise; Zanotelli’s indices (subjects, names, and figures, the last
    toggleable among mythological, biblical, and literary personae); a dossier of contemporary
    witnesses (Burney and earlier); and a Hill chronology with period views of the cities. The ☰
    button shows or hides the chapter list.</p>

    <p><a href="#/read/front-01-frontespizio">Begin at the frontispiece →</a></p>
  </div>`;
}
