// Data access layer: corpus documents, translations, manifest, glossary.
const cache = new Map();
const DATA_V = "5";
const DATA_DIR = (() => {
  const s = document.querySelector("script[src*='js/app.js']");
  const base = s ? s.src : location.href;
  if (base.includes("/app/js/")) return new URL("../../data/", base).href;
  return new URL("../data/", base).href;
})();

async function getJSON(path, optional = false) {
  const url = `${new URL(path, DATA_DIR).href}?v=${DATA_V}`;
  if (cache.has(url)) return cache.get(url);
  const res = await fetch(url);
  if (!res.ok) {
    if (optional) { cache.set(url, null); return null; }
    throw new Error(`fetch ${path}: ${res.status}`);
  }
  const data = await res.json();
  cache.set(url, data);
  return data;
}

export const getManifest = () => getJSON("manifest.json");
export const getDoc = (id) => getJSON(`corpus/${id}.json`);
export const getTranslation = (id) => getJSON(`translations/${id}.json`, true);
export const getGlossary = () => getJSON("glossary.json", true);
export const getIndex = (name) => getJSON(`indices/${name}.json`);
export const getPageMap = () => getJSON("indices/page-map.json");
export const getContemporaries = () => getJSON("contemporaries.json");
export const getTimeline = () => getJSON("timeline.json");

export async function getMergedDoc(id) {
  const [doc, tr] = await Promise.all([getDoc(id), getTranslation(id)]);
  const units = doc.units.map((u) => ({
    ...u,
    en: tr?.units?.[u.id]?.en ?? null,
    notes: tr?.units?.[u.id]?.notes ?? [],
  }));
  const fnEn = tr?.footnotes ?? {};
  return { ...doc, units, fnEn, translated: !!tr };
}

export async function docStats(id) {
  const m = await getManifest();
  return m.find((d) => d.id === id);
}
