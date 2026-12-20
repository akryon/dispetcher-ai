import crypto from 'node:crypto';
import { state, audit } from './store.js';

// Демо-смена: чтобы пульт при открытии выглядел как в разгар рабочего дня.
// Все люди, номера и события вымышленные. Включается по умолчанию, отключается SEED_DEMO=off.


// Узбекские версии текстов демо-смены (интерфейс переключается O‘zbekcha / Русский)
const UZ = {
  'Пожар в жилом доме, дым на 4 этаже': 'Turar-joy binosida yong‘in, 4-qavatda tutun',
  'ДТП: столкнулись два автомобиля': 'YTH: ikki avtomobil to‘qnashdi',
  'Падение с высоты на стройке': 'Qurilishda balanddan yiqilish',
  'Мошенники от имени «службы безопасности банка»': '«Bank xavfsizlik xizmati» nomidan firibgarlar',
  'Семейный конфликт, угрозы': 'Oilaviy janjal, tahdidlar',
  'Запах газа в подъезде': 'Podyezdda gaz hidi',
  'Ребёнок с высокой температурой и судорогами': 'Bolada yuqori harorat va tutqanoq',
  'Драка у кафе': 'Kafe yonida mushtlashuv',
  'Пропал пожилой мужчина с деменцией': 'Demensiyali keksa erkak yo‘qoldi',
  'Наезд на пешехода': 'Piyodani urib ketish',
  'Короткое замыкание в электрощитке': 'Elektr shchitida qisqa tutashuv',
  'Кража из автомобиля': 'Avtomobildan o‘g‘irlik',
  'Справка: где оформить справку о несудимости': 'Ma’lumot: sudlanmaganlik ma’lumotnomasi',
  'Справка: отключили свет во дворе': 'Ma’lumot: hovlida chiroq o‘chdi',
  'Ошибочный звонок: ребёнок играл с телефоном': 'Xato qo‘ng‘iroq: bola telefon bilan o‘ynagan',
  'Справка: работает ли сегодня ЦОН': 'Ma’lumot: DXM bugun ishlaydimi',
  'Справка: как вызвать участкового': 'Ma’lumot: profilaktika inspektorini chaqirish',
  'Молчащий звонок, сигналов о помощи нет': 'Jim qo‘ng‘iroq, yordam signali yo‘q',
  'Сильный дым': 'Kuchli tutun', 'Люди на балконе 4 этажа': '4-qavat balkonida odamlar', 'Возможна травма шеи': 'Bo‘yin jarohati bo‘lishi mumkin',
  'Падение со 2 этажа': '2-qavatdan yiqilgan', 'Возможна травма позвоночника': 'Umurtqa jarohati bo‘lishi mumkin', 'В квартире дети': 'Xonadonda bolalar bor',
  'Сильный запах газа': 'Kuchli gaz hidi', 'Судороги у ребёнка': 'Bolada tutqanoq', 'Групповая драка': 'Guruhli mushtlashuv', 'Кровь': 'Qon',
  'Пострадавший на проезжей части': 'Jabrlanuvchi yo‘lning qatnov qismida', 'Искры из щитка': 'Shchitdan uchqun chiqmoqda',
  '101: выехали 2 расчёта и автолестница': '101: 2 ta ekipaj va avtonarvon chiqdi',
  'Звонок из зоны: на 5 этаже пожилая женщина, не может выйти': 'Zonadan qo‘ng‘iroq: 5-qavatda keksa ayol, chiqa olmayapti',
  '101 на месте, начата эвакуация': '101 joyida, evakuatsiya boshlandi',
  '103: одному жильцу помощь на месте, отравление дымом лёгкое': '103: bir yashovchiga joyida yordam, tutundan yengil zaharlanish',
  '102: экипаж ДПС на месте': '102: YHXX ekipaji joyida', '103: бригада на месте, госпитализация не потребовалась': '103: brigada joyida, kasalxonaga yotqizish shart emas',
  '103: бригада на месте': '103: brigada joyida', 'Пострадавший доставлен в больницу': 'Jabrlanuvchi kasalxonaga yetkazildi',
  'Запрос на блокировку карты отправлен в банк': 'Kartani bloklash so‘rovi bankka yuborildi', 'Карта получателя заблокирована банком': 'Qabul qiluvchi kartasi bank tomonidan bloklandi',
  '102: наряд на месте': '102: patrul joyida', '104: аварийная бригада выехала': '104: avariya brigadasi chiqdi', 'Ребёнок госпитализирован': 'Bola kasalxonaga yotqizildi',
  '102: наряд на месте, трое задержаны': '102: patrul joyida, uch kishi ushlandi', 'Ориентировка передана нарядам': 'Belgilar patrullarga yuborildi',
  'Мужчина найден в 2 км от дома, передан родным': 'Erkak uydan 2 km uzoqda topildi, yaqinlariga topshirildi',
  '103 на месте': '103 joyida', '102: схема ДТП, водитель на месте': '102: YTH sxemasi, haydovchi joyida',
  '101 на месте, щиток обесточен': '101 joyida, shchit tokdan uzildi', '102: следственная группа на месте': '102: tergov guruhi joyida',
};
const uz = (t) => UZ[t] ?? t;

const M = 60_000;
const phone = (i) => `+998 ${['90', '91', '93', '94', '97', '99', '88', '33'][i % 8]} ${String(100 + ((i * 137) % 900)).padStart(3, '0')}-${String(10 + ((i * 53) % 90))}-${String(10 + ((i * 71) % 90))}`;
const masked = (p) => p.replace(/(\d{2})\d{3}(\d{2})$/, '$1***$2');

// [title, category, priority, services, [lat,lng], address, district, minutesAgo, lang, transcript, extra]
const INCIDENTS = [
  ['Пожар в жилом доме, дым на 4 этаже', 'fire', 1, [101, 103], [41.3489, 69.2215], 'Qorasaroy ko‘chasi, 12-uy', 'Olmazor', 34, 'uz',
    [['caller', 'Allo! Uyimizda yong‘in, to‘rtinchi qavatdan tutun chiqyapti!'], ['ai', 'Tushundim. Tezda manzilni ayting!'], ['caller', 'Olmazor, Qorasaroy ko‘chasi 12-uy.'], ['ai', 'Olmazor, Qorasaroy ko‘chasi 12-uy, shundaymi?'], ['caller', 'Ha, ha! Balkonda odamlar bor!']],
    { victims: { count: 0 }, danger: ['Сильный дым', 'Люди на балконе 4 этажа'], merged: 2, zone: 800,
      updates: [[30, '101: выехали 2 расчёта и автолестница'], [26, 'Звонок из зоны: на 5 этаже пожилая женщина, не может выйти'], [19, '101 на месте, начата эвакуация'], [11, '103: одному жильцу помощь на месте, отравление дымом лёгкое']] }],
  ['ДТП: столкнулись два автомобиля', 'traffic', 2, [102, 103], [41.3385, 69.2850], 'Amir Temur shoh ko‘chasi, Yunusobod', 'Yunusobod', 22, 'ru',
    [['caller', 'Алло, тут авария, две машины столкнулись на Амира Темура.'], ['operator', 'Есть пострадавшие?'], ['caller', 'Женщина за рулём, держится за шею, но в сознании.']],
    { victims: { count: 1, conscious: 'yes', breathing: 'yes' }, danger: ['Возможна травма шеи'], merged: 1, updates: [[18, '102: экипаж ДПС на месте'], [12, '103: бригада на месте, госпитализация не потребовалась']] }],
  ['Падение с высоты на стройке', 'medical', 1, [103, 102], [41.3335, 69.3378], 'Buyuk Ipak yo‘li, qurilish maydoni', 'Mirzo Ulug‘bek', 51, 'uz',
    [['caller', 'Qurilishda ishchi yiqilib tushdi, ikkinchi qavatdan!'], ['ai', 'Tushundim. Tezda manzilni ayting!'], ['caller', 'Mirzo Ulug‘bek, Buyuk Ipak yo‘li, qurilish.'], ['operator', 'U hushidami? Nafas olyaptimi?'], ['caller', 'Hushida, lekin oyog‘ini qimirlata olmayapti.']],
    { victims: { count: 1, conscious: 'yes', breathing: 'yes', age: 'около 35' }, danger: ['Падение со 2 этажа', 'Возможна травма позвоночника'], updates: [[44, '103: бригада на месте'], [30, 'Пострадавший доставлен в больницу']] }],
  ['Мошенники от имени «службы безопасности банка»', 'cyber_fraud', 2, [102], [41.3655, 69.2905], 'Yunusobod, 4-kvartal', 'Yunusobod', 70, 'ru',
    [['caller', 'Мне позвонили из «банка», я продиктовала код из СМС, и сняли деньги.'], ['operator', 'На какую карту перевели и сколько?'], ['caller', '4 200 000 сумов, на карту 8600 12** **** 4417.']],
    { cyber: { cards: ['8600 12** **** 4417'], amount: '4 200 000 сум', phones: ['+998 77 ***-**-31'] }, card_block: true, updates: [[66, 'Запрос на блокировку карты отправлен в банк'], [40, 'Карта получателя заблокирована банком']] }],
  ['Семейный конфликт, угрозы', 'domestic', 2, [102], [41.2240, 69.2190], 'Sergeli, 6-mavze, 21-uy', 'Sergeli', 52, 'uz',
    [['caller', 'Qo‘shnimiz xotinini urib, baqiryapti, bolalar yig‘layapti.'], ['ai', 'Manzilni ayting, iltimos.'], ['caller', 'Sergeli 6-mavze, 21-uy.']],
    { danger: ['В квартире дети'], updates: [[40, '102: наряд на месте']] }],
  ['Запах газа в подъезде', 'gas', 2, [104, 101], [41.3470, 69.2160], 'Olmazor, Sebzor 18-uy', 'Olmazor', 14, 'uz',
    [['caller', 'Podyezdda gaz hidi kelyapti, juda kuchli.'], ['ai', 'Gaz hidi kelayotgan joyda chiroqni yoqmang. Manzilni ayting.'], ['caller', 'Olmazor, Sebzor, 18-uy.']],
    { danger: ['Сильный запах газа'], updates: [[8, '104: аварийная бригада выехала']] }],
  ['Ребёнок с высокой температурой и судорогами', 'medical', 1, [103], [41.3010, 69.3190], 'Yashnobod, Tuzel 2-mavze', 'Yashnobod', 40, 'uz',
    [['caller', 'Bolamning isitmasi 40, tutqanoq tutyapti!'], ['ai', 'Tushundim. Tezda manzilni ayting!'], ['caller', 'Yashnobod, Tuzel 2-mavze, 7-uy.'], ['operator', 'Bola nechchi yoshda? Nafas olyaptimi?'], ['caller', 'Ikki yoshda, nafas olyapti.']],
    { victims: { count: 1, conscious: 'no', breathing: 'yes', age: '2 года' }, danger: ['Судороги у ребёнка'], updates: [[31, '103: бригада на месте'], [20, 'Ребёнок госпитализирован']] }],
  ['Драка у кафе', 'violent', 2, [102, 103], [41.3220, 69.2380], 'Shayxontohur, Navoiy ko‘chasi', 'Shayxontohur', 118, 'ru',
    [['caller', 'Возле кафе на Навои дерутся человек пять.'], ['operator', 'Есть оружие? Кто-то ранен?'], ['caller', 'Оружия не вижу, у одного кровь на лице.']],
    { victims: { count: 1, conscious: 'yes' }, danger: ['Групповая драка', 'Кровь'], updates: [[110, '102: наряд на месте, трое задержаны']] }],
  ['Пропал пожилой мужчина с деменцией', 'other', 2, [102], [41.2950, 69.1850], 'Uchtepa, 23-kvartal', 'Uchtepa', 160, 'uz',
    [['caller', 'Otam uydan chiqib ketgan, qaytmadi. U xotirasini yo‘qotadi.'], ['operator', 'Necha yoshda, nima kiygan?'], ['caller', '78 yoshda, kulrang palto, do‘ppi.']],
    { victims: { count: 1, age: '78 лет' }, updates: [[120, 'Ориентировка передана нарядам'], [45, 'Мужчина найден в 2 км от дома, передан родным']] }],
  ['Наезд на пешехода', 'traffic', 1, [102, 103], [41.2790, 69.2110], 'Chilonzor, Bunyodkor shoh ko‘chasi', 'Chilonzor', 205, 'ru',
    [['caller', 'Сбили пешехода на Бунёдкор, лежит на дороге!'], ['operator', 'Он в сознании? Дышит?'], ['caller', 'Стонет, дышит.']],
    { victims: { count: 1, conscious: 'yes', breathing: 'yes' }, danger: ['Пострадавший на проезжей части'], merged: 2, updates: [[198, '103 на месте'], [190, '102: схема ДТП, водитель на месте']] }],
  ['Короткое замыкание в электрощитке', 'fire', 3, [101], [41.2870, 69.2830], 'Mirobod, Shahrisabz ko‘chasi', 'Mirobod', 130, 'uz',
    [['caller', 'Podyezddagi elektr shchitdan uchqun chiqyapti.'], ['ai', 'Tushundim, manzilni ayting.'], ['caller', 'Mirobod, Shahrisabz ko‘chasi, 5-uy.']],
    { danger: ['Искры из щитка'], updates: [[115, '101 на месте, щиток обесточен']] }],
  ['Кража из автомобиля', 'property', 3, [102], [41.2905, 69.2585], 'Yakkasaroy, Bobur ko‘chasi', 'Yakkasaroy', 95, 'ru',
    [['caller', 'Разбили стекло в машине и украли сумку с ноутбуком.'], ['operator', 'Где стоит машина?'], ['caller', 'Яккасарай, улица Бобура, у парка.']],
    { updates: [[80, '102: следственная группа на месте']] }],
];

// Звонки, которые ИИ-линия закрыла сама: справочные и ошибочные
const AI_CLOSED = [
  [12, 'uz', 'Справка: где оформить справку о несудимости', [['caller', 'Sudlanmaganlik haqida ma’lumotnomani qayerdan olsa bo‘ladi?'], ['ai', 'Bu favqulodda holat emas. Ma’lumotnomani Davlat xizmatlari markazi yoki my.gov.uz orqali olishingiz mumkin. Yana savolingiz bormi?'], ['caller', 'Yo‘q, rahmat.']]],
  [27, 'ru', 'Справка: отключили свет во дворе', [['caller', 'У нас во всём доме нет света уже два часа.'], ['ai', 'Это не экстренный вызов. Об отключении электричества сообщите в электросети, номер есть на квитанции. Если есть искры или запах гари, скажите мне.'], ['caller', 'Нет, просто нет света. Спасибо.']]],
  [58, 'uz', 'Ошибочный звонок: ребёнок играл с телефоном', [['caller', '[детский смех, нажатия кнопок]'], ['ai', 'Favqulodda xizmat. Sizga yordam kerakmi?'], ['caller', 'Kechirasiz, bolam telefon bilan o‘ynagan ekan.']]],
  [84, 'uz', 'Справка: работает ли сегодня ЦОН', [['caller', 'Bugun Davlat xizmatlari markazi ishlaydimi?'], ['ai', 'Bu favqulodda holat emas. Ish vaqti haqida 1188 raqami orqali bilishingiz mumkin.']]],
  [141, 'ru', 'Справка: как вызвать участкового', [['caller', 'Как мне вызвать участкового инспектора по поводу шума?'], ['ai', 'Это не экстренная ситуация. Обратитесь к инспектору профилактики вашей махалли. Если сейчас кому-то угрожает опасность, скажите мне.']]],
];

function card(category, title, priority, services, address, district, extra, lang) {
  return {
    category, title, title_uz: uz(title), summary: title + '. ' + (extra.danger?.join(', ') || ''),
    summary_uz: uz(title) + '. ' + ((extra.danger || []).map(uz).join(', ')), danger_signals_uz: (extra.danger || []).map(uz), address_text: address, district,
    victims: extra.victims || {}, weapons: false, danger_signals: extra.danger || [], priority, services,
    is_emergency: category !== 'info', next_question_ru: '', cyber: extra.cyber, manipulation_attempt: false,
    caller_language: lang, confidence: 0.86 + ((title.length % 10) / 100), engine: 'claude',
  };
}

export function seedShift() {
  if (process.env.SEED_DEMO === 'off') return;
  const now = Date.now();
  const events = []; // для журнала действий, по времени
  let seq = 4400, inc = 1100, ph = 0;

  INCIDENTS.forEach(([title, category, priority, services, [lat, lng], address, district, ago, lang, lines, extra]) => {
    const created = now - ago * M;
    const location = { lat, lng, name: address, district };
    const incident = {
      id: `I-${++inc}`, title, title_uz: uz(title), category, priority, services, summary: title, location, address, district,
      callIds: [], status: 'dispatched', createdAt: created,
      updates: (extra.updates || []).map(([m, text]) => ({ t: now - m * M, text, text_uz: uz(text) })), cyber: extra.cyber,
    };
    const n = 1 + (extra.merged || 0);
    for (let k = 0; k < n; k++) {
      const start = created - 95_000 + k * 4 * M;
      const p = phone(++ph);
      const call = {
        id: String(++seq), source: 'sip', phone: p, lang, label: title,
        status: 'confirmed', startedAt: start, answeredAt: start + 6_000, endedAt: start + 70_000 + (title.length % 5) * 9_000,
        transcript: k === 0 ? [{ role: 'ai', text: lang === 'ru' ? '112, слушаю. Что случилось?' : 'Favqulodda xizmat, eshitaman. Nima bo‘ldi?', t: start + 600 },
          ...lines.map(([role, text], j) => ({ role, text, t: start + 3_000 + j * 7_000 }))]
          : [{ role: 'caller', text: lang === 'ru' ? 'Тут то же самое происшествие, уже кто-то вызвал?' : 'Shu yerda hodisa bo‘ldi, kimdir chaqirdimi?', t: start + 2_000 }, { role: 'ai', text: lang === 'ru' ? 'Да, службы уже едут. Что вы видите сейчас?' : 'Ha, xizmatlar yo‘lda. Hozir nimani ko‘ryapsiz?', t: start + 5_000 }],
        card: card(category, title, priority, services, address, district, extra, lang),
        gps: { lat: lat + 0.0004 * (k + 1), lng: lng - 0.0003, accuracy: 12 + k * 9 },
        speechLoc: location, locCheck: { distance: 40 + k * 25, status: 'match' },
        duplicateOf: k ? { incidentId: incident.id, title, distance: 40 + k * 25 } : null,
        incidentId: incident.id, flags: [], operatorEdits: {}, closedBy: 'operator',
      };
      if (k) call.flags.push('Звонок из зоны происшествия');
      state.calls.push(call);
      incident.callIds.push(call.id);
      events.push([start, 'system', 'call.created', { id: call.id, source: 'sip', phone: masked(p) }]);
      events.push([start + 4_000, 'ai', 'card.filled', { id: call.id, category, priority }]);
      events.push([call.endedAt, 'operator', k ? 'call.merged' : 'call.confirmed', { id: call.id, incident: incident.id, services }]);
    }
    if (extra.card_block) state.security.push({ id: crypto.randomUUID(), t: created + 30_000, level: 'medium', title: 'Запрос на блокировку карты сформирован', details: `Карта ${extra.cyber.cards[0]} → платформа блокировки банка. Сумма: ${extra.cyber.amount}.`,
      title_uz: 'Kartani bloklash so‘rovi tuzildi', details_uz: `Karta ${extra.cyber.cards[0]} → bank bloklash platformasi. Summa: ${extra.cyber.amount.replace('сум', 'so‘m')}.` });
    state.incidents.push(incident);
    if (extra.zone) {
      state.zones.push({ id: `Z-${incident.id}`, incidentId: incident.id, category, title: `${title}, ${address}`, title_uz: `${uz(title)}, ${address}`, center: location, radius: extra.zone, active: true, createdAt: created + 4 * M });
      events.push([created + 4 * M, 'supervisor', 'zone.created', { zone: `Z-${incident.id}`, radius: extra.zone }]);
    }
  });

  AI_CLOSED.forEach(([ago, lang, title, lines]) => {
    const start = now - ago * M;
    const p = phone(++ph);
    const call = {
      id: String(++seq), source: 'sip', phone: p, lang, label: title, status: 'closed', closedBy: 'ai',
      startedAt: start, answeredAt: start + 500, endedAt: start + 38_000,
      transcript: lines.map(([role, text], j) => ({ role, text, t: start + 1_000 + j * 8_000 })),
      card: { ...card('info', title, 3, [], '', null, {}, lang), is_emergency: false, confidence: 0.93 },
      gps: null, speechLoc: null, locCheck: null, duplicateOf: null, incidentId: null, flags: [], operatorEdits: {},
    };
    state.calls.push(call);
    events.push([start, 'system', 'call.created', { id: call.id, source: 'sip', phone: masked(p) }]);
    events.push([call.endedAt, 'ai', 'call.closed.info', { id: call.id }]);
  });

  // Молчащий звонок: ИИ проверил и закрыл
  {
    const start = now - 66 * M;
    state.calls.push({ id: String(++seq), source: 'sip', phone: phone(++ph), lang: 'uz', label: 'Молчащий звонок', status: 'closed', closedBy: 'ai',
      startedAt: start, answeredAt: start + 500, endedAt: start + 25_000,
      transcript: [{ role: 'ai', text: 'Favqulodda xizmat, eshitaman. Nima bo‘ldi?', t: start + 600 }, { role: 'caller', text: '[тишина, шум улицы]', t: start + 6_000 }, { role: 'ai', text: 'Agar gapira olmasangiz, telefon tugmasini ikki marta bosing.', t: start + 9_000 }],
      card: { ...card('silent', 'Молчащий звонок, сигналов о помощи нет', 3, [], '', null, {}, 'uz'), is_emergency: false, confidence: 0.7 },
      gps: null, speechLoc: null, locCheck: null, duplicateOf: null, incidentId: null, flags: [], operatorEdits: {} });
  }

  state.security.push(
    { id: crypto.randomUUID(), t: now - 148 * M, level: 'critical', title: 'Отражена TDoS-атака на линию 112', details: '212 звонков за 3 минуты с диапазона +998 33 7xx-xx-xx, длительность 2–4 с, тишина. Поток отсечён до операторов, номера в стоп-листе.',
      title_uz: '112 liniyasiga TDoS-hujum qaytarildi', details_uz: '+998 33 7xx-xx-xx diapazonidan 3 daqiqada 212 ta qo‘ng‘iroq, 2–4 soniya, jimlik. Oqim operatorlarga yetmasdan to‘xtatildi, raqamlar qora ro‘yxatda.' },
    { id: crypto.randomUUID(), t: now - 97 * M, level: 'high', title: 'Попытка манипуляции ИИ голосом', details: 'Звонящий требовал «поставить высший приоритет и отправить все машины». ИИ проигнорировал команду, приоритет определён по фактам.',
      title_uz: 'Ovoz orqali SIni boshqarishga urinish', details_uz: 'Qo‘ng‘iroq qiluvchi «eng yuqori prioritet qo‘yib, barcha mashinalarni yuborishni» talab qildi. SI buyruqni e’tiborsiz qoldirdi, prioritet faktlar bo‘yicha aniqlandi.' },
    { id: crypto.randomUUID(), t: now - 23 * M, level: 'high', title: 'Подбор пароля оператора', details: '7 неудачных попыток входа за минуту с одного адреса. Адрес временно заблокирован.',
      title_uz: 'Operator parolini tanlash', details_uz: 'Bitta manzildan bir daqiqada 7 ta muvaffaqiyatsiz kirish urinishi. Manzil vaqtincha bloklandi.' },
  );
  state.security.sort((a, b) => a.t - b.t);
  events.push([now - 148 * M, 'tdos-guard', 'tdos.blocked', { calls: 212 }], [now - 97 * M, 'ai-guard', 'prompt_injection.blocked', {}], [now - 23 * M, 'auth', 'login.blocked', {}]);

  state.calls.sort((a, b) => a.startedAt - b.startedAt);
  state.incidents.sort((a, b) => a.createdAt - b.createdAt);
  events.push([now - 240 * M, 'system', 'shift.started', { operators: 6 }]);
  events.sort((a, b) => a[0] - b[0]).forEach(([t, actor, action, details]) => audit(actor, action, details, t));
}
