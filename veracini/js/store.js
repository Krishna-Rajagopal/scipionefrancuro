// Data access layer: corpus documents, translations, manifest, glossary.
const cache = new Map();
const DATA_V = "4";

async function getJSON(path, optional = false) {
  if (cache.has(path)) return cache.get(path);
  const res = await fetch(`${path}?v=${DATA_V}`);
  if (!res.ok) {
    if (optional) { cache.set(path, null); return null; }
    throw new Error(`fetch ${path}: ${res.status}`);
  }
  const data = await res.json();
  cache.set(path, data);
  return data;
}

export const getManifest = () => getJSON("../data/manifest.json");
export const getDoc = (id) => getJSON(`../data/corpus/${id}.json`);
export const getTranslation = (id) => getJSON(`../data/translations/${id}.json`, true);
export const getGlossary = () => getJSON("../data/glossary.json", true);
export const getIndex = (name) => getJSON(`../data/indices/${name}.json`);
export const getPageMap = () => getJSON("../data/indices/page-map.json");
export const getContemporaries = () => getJSON("../data/contemporaries.json");
export const getTimeline = () => getJSON("../data/timeline.json");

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
