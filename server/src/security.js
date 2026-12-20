import crypto from 'node:crypto';
import * as store from './store.js';

// ---------- Вход оператора ----------
// Пароль задаётся переменной окружения OPERATOR_PASSWORD. В пилоте здесь вход через учётные записи МВД (OneID / ЭЦП).
const PASSWORD = process.env.OPERATOR_PASSWORD || 'dispetcher2026';
// Токен подписан HMAC и хранит срок действия: переживает перезапуск и «сон» бесплатного сервера
const SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update(`${PASSWORD}|${process.env.ANTHROPIC_API_KEY || ''}|dispetcher`).digest();
const sign = (exp) => `${exp}.${crypto.createHmac('sha256', SECRET).update(String(exp)).digest('base64url')}`;
const TTL = 12 * 60 * 60 * 1000;

export function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
}
const maskIp = (ip) => ip.replace(/(\d+)\.(\d+)$/, '*.*').replace(/:[0-9a-f]*:[0-9a-f]*$/i, ':*:*');

function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

// Ограничитель частоты: не больше `limit` событий за `windowMs` на ключ
function limiter(limit, windowMs) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    arr.push(now);
    hits.set(key, arr);
    return arr.length <= limit;
  };
}

const loginLimit = limiter(5, 60_000);
export function login(req, password) {
  const ip = clientIp(req);
  if (!loginLimit(ip)) {
    store.securityEvent('high', 'Подбор пароля оператора', `Слишком много попыток входа с ${maskIp(ip)}. Вход с этого адреса временно заблокирован.`,
      { title: 'Operator parolini tanlash', details: `${maskIp(ip)} manzilidan juda ko‘p kirish urinishlari. Bu manzildan kirish vaqtincha bloklandi.` });
    store.audit('auth', 'login.blocked', { ip: maskIp(ip) });
    return { ok: false, error: 'Слишком много попыток. Подождите минуту.' };
  }
  if (!safeEqual(password || '', PASSWORD)) {
    store.audit('auth', 'login.failed', { ip: maskIp(ip) });
    return { ok: false, error: 'Неверный пароль' };
  }
  const token = sign(Date.now() + TTL);
  store.audit('auth', 'login.success', { ip: maskIp(ip) });
  return { ok: true, token };
}

export function validToken(token) {
  if (!token || typeof token !== 'string') return false;
  const exp = Number(token.split('.')[0]);
  if (!exp || exp < Date.now()) return false;
  const good = sign(exp);
  return good.length === token.length && crypto.timingSafeEqual(Buffer.from(good), Buffer.from(token));
}

export function requireOperator(req, res, next) {
  const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
  if (!validToken(token)) return res.status(401).json({ error: 'Нужен вход оператора' });
  next();
}

// ---------- TDoS-фильтр: защита линии от заваливания звонками ----------
// Не больше 10 звонков в минуту с одного адреса (на площадке все сидят в одном Wi-Fi) и не больше 25 одновременных звонков.
const PER_IP = Number(process.env.CALLS_PER_IP_MINUTE || 10);
const callLimit = limiter(PER_IP, 60_000);
const reported = new Map();
let active = 0;
export function admitCall(req) {
  const ip = clientIp(req);
  if (active >= Number(process.env.MAX_CONCURRENT_CALLS || 25)) {
    report(ip, 'Перегрузка линии', `Одновременно ${active} звонков. Новые звонки ставятся в очередь, чтобы операторы не захлебнулись.`,
      { title: 'Liniya haddan tashqari yuklangan', details: `Bir vaqtda ${active} ta qo‘ng‘iroq. Yangilari navbatga qo‘yiladi.` });
    return false;
  }
  if (!callLimit(ip)) {
    report(ip, 'TDoS-фильтр: частые звонки с одного адреса', `Адрес ${maskIp(ip)} сделал больше ${PER_IP} звонков за минуту. Звонки с него временно отклоняются, операторы их не получают.`,
      { title: 'TDoS-filtr: bitta manzildan tez-tez qo‘ng‘iroqlar', details: `${maskIp(ip)} manzili bir daqiqada ${PER_IP} tadan ortiq qo‘ng‘iroq qildi. Undan kelgan qo‘ng‘iroqlar vaqtincha rad etiladi.` });
    return false;
  }
  active++;
  return true;
}
export function releaseCall() { active = Math.max(0, active - 1); }

function report(ip, title, details, uz) {
  const last = reported.get(ip + title) || 0;
  if (Date.now() - last < 60_000) return;
  reported.set(ip + title, Date.now());
  store.securityEvent('critical', title, details, uz);
  store.audit('tdos-guard', 'call.rejected', { ip: maskIp(ip) });
}
