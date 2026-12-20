// Справочник ориентиров Ташкента для геопривязки адресов из речи.
// В пилоте заменяется на национальную ГИС (как в постановлении о 112).
export const PLACES = [
  { keys: ['chilonzor 9', '9-kvartal', '9 kvartal', '9 квартал', 'девятый квартал'], name: 'Чиланзар, 9 квартал', district: 'Chilonzor', lat: 41.2847, lng: 69.2036 },
  { keys: ['chilonzor', 'чиланзар'], name: 'Чиланзарский район', district: 'Chilonzor', lat: 41.2756, lng: 69.2034 },
  { keys: ['chorsu', 'чорсу'], name: 'Базар Чорсу', district: 'Shayxontohur', lat: 41.3264, lng: 69.2345 },
  { keys: ['yunusobod', 'юнусабад'], name: 'Юнусабадский район', district: 'Yunusobod', lat: 41.3646, lng: 69.2867 },
  { keys: ['amir temur', 'амир темур', 'skver', 'сквер'], name: 'Сквер Амира Темура', district: 'Yunusobod', lat: 41.3111, lng: 69.2797 },
  { keys: ['sergeli', 'сергели'], name: 'Сергелийский район', district: 'Sergeli', lat: 41.2240, lng: 69.2190 },
  { keys: ['olmazor', 'алмазар'], name: 'Алмазарский район', district: 'Olmazor', lat: 41.3470, lng: 69.2160 },
  { keys: ['mirzo ulug', 'мирзо улугбек', 'улугбек'], name: 'Мирзо-Улугбекский район', district: 'Mirzo Ulugʻbek', lat: 41.3380, lng: 69.3340 },
  { keys: ['yakkasaroy', 'яккасарай'], name: 'Яккасарайский район', district: 'Yakkasaroy', lat: 41.2900, lng: 69.2590 },
  { keys: ['yashnobod', 'яшнабад'], name: 'Яшнабадский район', district: 'Yashnobod', lat: 41.2950, lng: 69.3340 },
  { keys: ['uchtepa', 'учтепа'], name: 'Учтепинский район', district: 'Uchtepa', lat: 41.3000, lng: 69.1700 },
  { keys: ['mirobod', 'мирабад'], name: 'Мирабадский район', district: 'Mirobod', lat: 41.2960, lng: 69.2830 },
  { keys: ['bektemir', 'бектемир'], name: 'Бектемирский район', district: 'Bektemir', lat: 41.2090, lng: 69.3340 },
  { keys: ['shayxontohur', 'шайхантахур'], name: 'Шайхантахурский район', district: 'Shayxontohur', lat: 41.3260, lng: 69.2400 },
  { keys: ['yangihayot', 'янгихаёт'], name: 'Янгихаётский район', district: 'Yangihayot', lat: 41.2050, lng: 69.2500 },
  { keys: ['tashkent city', 'ташкент сити'], name: 'Tashkent City', district: 'Shayxontohur', lat: 41.3150, lng: 69.2480 },
  { keys: ['olay bozor', 'алай'], name: 'Алайский базар', district: 'Yunusobod', lat: 41.3170, lng: 69.2860 },
];

export function geocode(text) {
  if (!text) return null;
  const t = text.toLowerCase();
  // Сначала более точные ориентиры (длинные ключи)
  const sorted = [...PLACES].sort((a, b) => Math.max(...b.keys.map((k) => k.length)) - Math.max(...a.keys.map((k) => k.length)));
  for (const p of sorted) {
    if (p.keys.some((k) => t.includes(k))) {
      return { lat: p.lat, lng: p.lng, name: p.name, district: p.district, source: 'speech' };
    }
  }
  return null;
}

export function distanceM(a, b) {
  if (!a || !b) return Infinity;
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function districtOf(point) {
  if (!point) return null;
  let best = null;
  for (const p of PLACES.filter((x) => x.name.includes('район'))) {
    const d = distanceM(point, p);
    if (!best || d < best.d) best = { d, district: p.district };
  }
  return best?.district ?? null;
}
