// Узбекская кириллица → официальная латиница. Распознаватель иногда пишет узбекскую речь кириллицей.
const MAP = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '’', ы: 'i',
  ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o‘', қ: 'q', ғ: 'g‘', ҳ: 'h',
};
const VOWELS = 'аеёиоуэюяўАЕЁИОУЭЮЯЎ';

// Узбекская речь иногда записывается турецкой орфографией («Köşede» вместо «Ko‘chada»)
const TR = { ş: 'sh', Ş: 'Sh', ç: 'ch', Ç: 'Ch', ı: 'i', İ: 'I', ö: 'o‘', Ö: 'O‘', ü: 'u', Ü: 'U', ğ: 'g‘', Ğ: 'G‘', â: 'a', û: 'u' };
export function trToUz(text) { return String(text).replace(/[şŞçÇıİöÖüÜğĞâû]/g, (c) => TR[c]); }

export function uzCyrToLat(text) {
  text = trToUz(text);
  if (!/[а-яёўқғҳ]/i.test(text)) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const lower = ch.toLowerCase();
    let lat;
    if (lower === 'е') {
      const prev = text[i - 1];
      lat = !prev || /[\s,.!?"«(-]/.test(prev) || VOWELS.includes(prev) ? 'ye' : 'e';
    } else lat = MAP[lower];
    if (lat === undefined) { out += ch; continue; }
    if (ch !== lower && lat) lat = lat[0].toUpperCase() + lat.slice(1);
    out += lat;
  }
  return out;
}
