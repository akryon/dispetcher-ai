import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uzCyrToLat } from './translit.js';

// Справочник административно-территориального деления Узбекистана (СОАТО):
// 14 регионов, 209 районов и городов, 2641 махалля. Источник и лицензия: data/LICENSE-uz-places.txt
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../data/uz-places.json'), 'utf8'));

const norm = (s) => uzCyrToLat(String(s)).toLowerCase().replace(/[‘’ʻʼ`´']/g, "'").replace(/[^a-z0-9' -]/g, ' ').replace(/\s+/g, ' ').trim();
// Основа названия: без «tumani», «shahri», «viloyati» и т. п.
// Русские прилагательные: «Чустский», «Ферганская», «Кувинский»
const RU_ADJ = /(inskiy|skiy|skaya|skoe|skogo|skom|ckiy)$/;
const stem = (s) => norm(s).replace(/\b(tumani|shahri|viloyati|respublikasi|shahar|tuman|viloyat|rayoni|rayon|oblast'?|gorod|respublika)\b/g, '').replace(RU_ADJ, '').replace(/\s+/g, ' ').trim();

// Узбекские падежные окончания: Quvada, Quvadan, Farg'onaga, Toshkentning, Chilonzordagi
const SUFFIX = /(dagi|dan|da|ga|ka|qa|ning|ni|lik|liq|dek|gacha)$/;

const regions = DB.regions.map((r) => ({ ...r, key: stem(r.uz), keyRu: stem(r.ru) }));
const regionById = new Map(regions.map((r) => [r.id, r]));
const districts = DB.districts.map((d) => ({ ...d, key: stem(d.uz), keyRu: stem(d.ru), region: regionById.get(d.r) }));
const districtById = new Map(districts.map((d) => [d.id, d]));
const quarters = DB.quarters.map((q) => ({ ...q, key: stem(q.uz), district: districtById.get(q.d) }));

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

// Приблизительное совпадение только для слов с большой буквы (так распознаватель пишет названия мест)
// и с той же первой буквой: иначе обычные слова («yuboray») путаются с районами («Muborak»)
function matchWord(word, list, { fuzzy = true } = {}) {
  const variants = [word, word.replace(SUFFIX, ''), word.replace(RU_ADJ, '')].filter((w) => w.length >= 3);
  let best = null;
  for (const item of list) {
    for (const k of [item.key, item.keyRu]) {
      if (!k || k.includes(' ')) continue;
      for (const w of variants) {
        if (w === k) return { item, dist: 0 };
        if (!fuzzy || k.length < 4 || w.length < 4 || w[0] !== k[0]) continue;
        const d = lev(w, k);
        const allowed = k.length >= 9 ? 2 : 1;
        if (d <= allowed && (!best || d < best.dist)) best = { item, dist: d };
      }
    }
  }
  return best;
}

// Находит в тексте регион, район и махаллю, исправляя ошибки распознавания («Quvat» → «Quva tumani»)
export function findPlace(text) {
  const words = norm(text).split(' ').filter(Boolean);
  // Какие слова написаны с большой буквы: только им разрешено приблизительное совпадение
  const caps = new Set(uzCyrToLat(String(text)).replace(/[‘’ʻʼ`´']/g, "'").split(/[^A-Za-z0-9'А-Яа-я-]+/).filter((w) => /^[A-ZА-Я]/.test(w)).map((w) => norm(w)));
  const used = new Set();
  let region = null, district = null, quarter = null;
  const wantCity = /shahr|shahar|город|gorod/.test(norm(text));
  // 1) Регион
  words.forEach((w, i) => { if (!region) { const m = matchWord(w, regions); if (m) { region = m; used.add(i); } } });
  // 2) Район или город: составные названия целиком, затем по словам, не используя слово региона
  const full = ` ${norm(text)} `;
  for (const d of districts) if (d.key.includes(' ') && full.includes(` ${d.key}`)) {
    district = { item: d, dist: 0 };
    const parts = d.key.split(' ');
    words.forEach((w, i) => { if (parts.includes(w)) used.add(i); });
  }
  const pool = region ? districts.filter((d) => d.r === region.item.id) : districts;
  const pick = (list) => {
    let best = null;
    words.forEach((w, i) => {
      if (used.has(i) && !(region && region.item.key === w)) return;
      if (used.has(i)) return;
      const m = matchWord(w, list, { fuzzy: caps.has(w) });
      if (m && (!best || m.dist < best.dist)) best = { ...m, i };
    });
    return best;
  };
  if (!district) {
    district = pick(pool) || (region ? null : pick(districts));
    // Если названо только «Farg'ona» и больше ничего — это может быть сам город/район с именем региона
    if (!district && region && words.length) {
      const same = pool.filter((d) => d.key === region.item.key);
      if (same.length && wantCity) district = { item: same.find((d) => d.t === 'city') || same[0], dist: 0 };
    }
  }
  if (district?.i !== undefined) used.add(district.i);
  // Город vs район с одинаковым названием: «Andijon shahri» → город
  if (district) {
    const twins = districts.filter((d) => d.key === district.item.key && d.r === district.item.r);
    if (twins.length > 1) district = { ...district, item: twins.find((d) => (wantCity ? d.t === 'city' : d.t !== 'city')) || district.item };
  }
  if (district && !region) region = { item: district.item.region, dist: 0 };
  // 3) Махалля: только точно, только внутри района и только по словам, не занятым регионом/районом
  if (district) {
    const inDistrict = quarters.filter((q) => q.d === district.item.id);
    words.forEach((w, i) => { if (!quarter && !used.has(i)) { const m = matchWord(w, inDistrict, { fuzzy: false }); if (m && m.item.key !== district.item.key) quarter = m; } });
  }
  if (!region && !district) return null;
  const parts = [region?.item.uz, district?.item.uz, quarter ? `${quarter.item.uz} mahallasi` : null].filter(Boolean);
  return {
    region: region?.item.uz ?? null, regionRu: region?.item.ru ?? null,
    district: district?.item.uz ?? null, districtRu: district?.item.ru ?? null,
    quarter: quarter?.item.uz ?? null,
    corrected: Boolean(district?.dist || region?.dist),
    label: parts.join(', '),
  };
}

export const placesStats = { regions: regions.length, districts: districts.length, quarters: quarters.length };

// ---------- Координаты через OpenStreetMap Nominatim (с кэшем; не чаще 1 запроса в секунду) ----------
const geoCache = new Map();
let lastCall = 0;
export async function geocodeOnline(query) {
  if (!query) return null;
  if (geoCache.has(query)) return geoCache.get(query);
  const wait = Math.max(0, lastCall + 1100 - Date.now());
  if (wait) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  try {
    const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: query, format: 'json', limit: '1', countrycodes: 'uz', 'accept-language': 'uz,ru' })}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'DispetcherAI-hackathon/1.0 (github.com/akryon)' }, signal: AbortSignal.timeout(4000) });
    const data = res.ok ? await res.json() : [];
    const hit = data[0] ? { lat: +data[0].lat, lng: +data[0].lon, name: data[0].display_name.split(',').slice(0, 3).join(','), source: 'osm' } : null;
    geoCache.set(query, hit);
    return hit;
  } catch { return null; }
}
