// Прогноз нагрузки на линию 112/102 и расчёт числа операторов (Erlang C).
// История вызовов синтетическая, но построена на официальных пропорциях:
//  - 102: 3 835 235 звонков за 9 месяцев 2023 г. (≈14 000 в сутки по стране), из них ≈701 тыс. справочных (≈18%),
//    ≈200 тыс. ошибочных, ≈330 тыс. молчащих, ≈112 тыс. оборвавшихся (источник: УзА, 24.10.2023);
//  - суточный профиль с пиком 15:00–21:00 (типичен для служб 102 в регионе).
// В пилоте вместо синтетики подключается реальная история вызовов ситуационного центра.

const DISTRICTS = [
  ['Chilonzor', 0.12], ['Yunusobod', 0.11], ['Sergeli', 0.09], ['Mirzo Ulug‘bek', 0.10], ['Yashnobod', 0.08], ['Olmazor', 0.10],
  ['Shayxontohur', 0.09], ['Uchtepa', 0.08], ['Yakkasaroy', 0.05], ['Mirobod', 0.06], ['Bektemir', 0.03], ['Yangihayot', 0.09],
];
// Доля вызовов по часам суток (сумма = 1)
const HOURLY = [1.6, 1.2, 0.9, 0.7, 0.6, 0.8, 1.6, 2.9, 3.8, 4.3, 4.6, 4.8, 5.0, 5.1, 5.3, 5.8, 6.1, 6.4, 6.7, 6.9, 6.6, 5.6, 4.0, 2.7].map((x, _, a) => x / a.reduce((s, v) => s + v, 0));
const DAILY_TASHKENT = 2900; // вызовов в сутки по Ташкенту (≈20% от республики)
const WEEKDAY = [1.12, 0.95, 0.94, 0.96, 0.98, 1.08, 1.18]; // вс..сб

// Детерминированный шум, чтобы прогноз не прыгал при каждом обновлении
function rand(seed) { const x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); }

function history(days = 28) {
  const rows = [];
  const now = new Date();
  for (let d = days; d >= 1; d--) {
    const day = new Date(now.getTime() - d * 86400000);
    const trend = 1 + (days - d) * 0.002; // рост ~6% в месяц, как у киберобращений
    for (let h = 0; h < 24; h++) {
      const base = DAILY_TASHKENT * WEEKDAY[day.getDay()] * HOURLY[h] * trend;
      rows.push({ day: day.getDay(), date: day.toISOString().slice(0, 10), h, calls: Math.round(base * (0.88 + rand(d * 24 + h) * 0.24)) });
    }
  }
  return rows;
}

// Erlang C: вероятность ожидания при N операторах и нагрузке A эрланг
function erlangC(N, A) {
  let sum = 0, term = 1;
  for (let k = 0; k < N; k++) { if (k > 0) term *= A / k; sum += term; }
  const top = term * (A / N) * (N / (N - A));
  return top / (sum + top);
}
// Минимум операторов, чтобы `target` доля звонков была принята за `T` секунд
export function agentsNeeded(callsPerHour, aht, target = 0.9, T = 10) {
  const A = (callsPerHour * aht) / 3600;
  let N = Math.max(1, Math.ceil(A));
  while (N < 500) {
    if (N > A) {
      const sl = 1 - erlangC(N, A) * Math.exp(-(N - A) * (T / aht));
      if (sl >= target) return N;
    }
    N++;
  }
  return N;
}

export function forecast() {
  const hist = history();
  const tomorrow = new Date(Date.now() + 86400000);
  const dow = tomorrow.getDay();
  const sameDay = hist.filter((r) => r.day === dow);
  const AHT_NOW = 95;       // среднее время обработки вызова сейчас, сек (разговор + ручное заполнение карточки)
  const AHT_AI = 70;        // с автозаполнением карточки и подсказками
  const AI_SHARE = 0.18;    // доля справочных вызовов, которые закрывает ИИ первой линии (≈701 тыс. из 3,8 млн)
  const hours = Array.from({ length: 24 }, (_, h) => {
    const vals = sameDay.filter((r) => r.h === h).map((r) => r.calls);
    const recent = hist.filter((r) => r.h === h).slice(-7).map((r) => r.calls);
    // Сезонная средняя по тому же дню недели + поправка на тренд последней недели
    const seasonal = vals.reduce((s, v) => s + v, 0) / vals.length;
    const trend = (recent.reduce((s, v) => s + v, 0) / recent.length) / (hist.filter((r) => r.h === h).reduce((s, r) => s + r.calls, 0) / 28);
    const calls = Math.round(seasonal * trend * 1.01);
    return {
      h, calls,
      low: Math.round(calls * 0.9), high: Math.round(calls * 1.1),
      agentsNow: agentsNeeded(calls, AHT_NOW),
      agentsAI: agentsNeeded(calls * (1 - AI_SHARE), AHT_AI),
    };
  });
  const total = hours.reduce((s, x) => s + x.calls, 0);
  const peak = hours.reduce((a, b) => (b.calls > a.calls ? b : a));
  const districts = DISTRICTS.map(([name, w], i) => {
    const change = Math.round((rand(i + dow * 13) - 0.4) * 30);
    return { name, calls: Math.round(total * w * (1 + change / 100)), change };
  }).sort((a, b) => b.calls - a.calls);
  const shiftHoursNow = hours.reduce((s, x) => s + x.agentsNow, 0);
  const shiftHoursAI = hours.reduce((s, x) => s + x.agentsAI, 0);
  return {
    date: tomorrow.toISOString().slice(0, 10), total, peak: { h: peak.h, calls: peak.calls, agents: peak.agentsNow, agentsAI: peak.agentsAI },
    hours, districts,
    savings: { operatorHoursNow: shiftHoursNow, operatorHoursAI: shiftHoursAI, percent: Math.round(100 * (1 - shiftHoursAI / shiftHoursNow)) },
    assumptions: { ahtNow: AHT_NOW, ahtAI: AHT_AI, aiShare: AI_SHARE, serviceLevel: '90% вызовов принимаются за 10 секунд', model: 'сезонная средняя по дню недели + тренд, Erlang C' },
    historyDays: 28,
  };
}
