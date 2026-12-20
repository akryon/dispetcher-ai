import { useEffect, useState } from 'react'

// Язык интерфейса пульта: узбекский (по умолчанию) или русский.
// Строки в коде написаны по-русски, tr() возвращает узбекский перевод из словаря.
export type Lang = 'uz' | 'ru'
const KEY = 'dispetcher.lang'
let lang: Lang = (() => { try { return localStorage.getItem(KEY) === 'ru' ? 'ru' : 'uz' } catch { return 'uz' } })()
document.documentElement.lang = lang
const listeners = new Set<(l: Lang) => void>()

export const getLang = () => lang
export function setLang(l: Lang) {
  lang = l
  try { localStorage.setItem(KEY, l) } catch { /* приватный режим */ }
  document.documentElement.lang = l
  listeners.forEach((f) => f(l))
}
export function useLang(): [Lang, (l: Lang) => void] {
  const [l, set] = useState<Lang>(lang)
  useEffect(() => { listeners.add(set); return () => { listeners.delete(set) } }, [])
  return [l, setLang]
}

// tr('Получен GPS, точность ±{n} м', { n: 12 })
export function tr(ru: string, vars?: Record<string, string | number>) {
  let s = lang === 'uz' ? UZ[ru] ?? ru : ru
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
  return s
}
// Поле с узбекской версией от сервера: title / title_uz и т. п.
export function pick<T extends object>(obj: T | null | undefined, field: string): string {
  if (!obj) return ''
  const o = obj as Record<string, unknown>
  return String((lang === 'uz' && o[`${field}_uz`]) || o[field] || '')
}
export function pickList<T extends object>(obj: T | null | undefined, field: string): string[] {
  if (!obj) return []
  const o = obj as Record<string, unknown>
  const uz = o[`${field}_uz`] as string[] | undefined
  return (lang === 'uz' && uz?.length ? uz : (o[field] as string[] | undefined)) ?? []
}

const UZ: Record<string, string> = {
  // Шапка и разделы
  'м': 'm', 'Позвонить с телефона': 'Telefondan qo‘ng‘iroq qilish',
  'Пульт': 'Pult', 'Карта смены': 'Smena xaritasi', 'Прогноз': 'Prognoz', 'Безопасность': 'Xavfsizlik', 'Разделы': 'Bo‘limlar',
  'ждут': 'kutmoqda', 'у ИИ': 'SIda', 'на линии': 'liniyada', 'ИИ-линия': 'SI-liniya', 'Демо': 'Demo', 'Позвонить в 112': '112 ga qo‘ng‘iroq',
  'ИИ отвечает первым, когда операторы заняты': 'Operatorlar band bo‘lganda SI birinchi javob beradi',
  'Запустить демо-вызов': 'Demo-qo‘ng‘iroqni boshlash', 'Цвет оформления': 'Dizayn rangi', 'Цвет шапки и очереди': 'Sarlavha va navbat rangi',
  'Дневная тема': 'Kunduzgi mavzu', 'Ночная тема': 'Tungi mavzu', 'Выйти': 'Chiqish', 'Связь с сервером есть': 'Server bilan aloqa bor', 'Нет связи с сервером': 'Server bilan aloqa yo‘q',
  'Claude недоступен, карточки заполняются по правилам. Проверьте ANTHROPIC_API_KEY.': 'Claude mavjud emas, kartochkalar qoidalar bo‘yicha to‘ldiriladi. ANTHROPIC_API_KEY ni tekshiring.',
  'Связь с сервером потеряна, переподключаемся…': 'Server bilan aloqa uzildi, qayta ulanmoqda…',
  'Очередь вызовов': 'Qo‘ng‘iroqlar navbati', 'Карточка вызова': 'Qo‘ng‘iroq kartochkasi', 'Сейчас нет вызовов': 'Hozir qo‘ng‘iroqlar yo‘q',
  'Покажите систему на демо-вызове или позвоните с телефона по QR-коду.': 'Tizimni demo-qo‘ng‘iroqda ko‘rsating yoki QR-kod orqali telefondan qo‘ng‘iroq qiling.',
  'Демо-вызов': 'Demo-qo‘ng‘iroq', 'QR-код': 'QR-kod', 'Выберите вызов в очереди слева.': 'Chapdagi navbatdan qo‘ng‘iroqni tanlang.',
  'Загружаем смену…': 'Smena yuklanmoqda…', 'Подключаемся к серверу… Бесплатный сервер может просыпаться до минуты.': 'Serverga ulanmoqda… Bepul server bir daqiqagacha uyg‘onishi mumkin.',
  'Демо-звонок': 'Demo-qo‘ng‘iroq', 'Позвоните в 112 с телефона': 'Telefondan 112 ga qo‘ng‘iroq qiling', 'Наведите камеру на код и нажмите кнопку вызова': 'Kamerani kodga qarating va qo‘ng‘iroq tugmasini bosing', 'Закрыть': 'Yopish',
  // Очередь и смена
  'Ждут оператора': 'Operatorni kutmoqda', 'Говорит ИИ': 'SI gaplashmoqda', 'На линии': 'Liniyada', 'Обработаны': 'Ko‘rib chiqildi',
  'Новых вызовов нет': 'Yangi qo‘ng‘iroqlar yo‘q', 'Новый звонок появится здесь': 'Yangi qo‘ng‘iroq shu yerda paydo bo‘ladi', 'Идёт анализ…': 'Tahlil qilinmoqda…',
  'русский': 'ruscha', 'oʻzbekcha': 'oʻzbekcha', 'Смена сегодня': 'Bugungi smena', 'ИИ закрыл': 'SI yopdi', 'звонков': 'qo‘ng‘iroq', 'передано': 'uzatildi', 'сам ИИ': 'SI o‘zi',
  'Ожидаемая нагрузка по часам': 'Soatlar bo‘yicha kutilayotgan yuklama',
  // Разговор
  'Ждёт оператора': 'Operatorni kutmoqda', 'Отвечает ИИ': 'SI javob bermoqda', 'Передан службам': 'Xizmatlarga uzatildi', 'Завершён': 'Tugadi', 'Закрыт ИИ': 'SI yopdi',
  'Вызов': 'Qo‘ng‘iroq', 'Идёт разговор…': 'Suhbat davom etmoqda…', 'Перехватить у ИИ': 'SIdan olish', 'Принять': 'Qabul qilish', 'Завершить': 'Tugatish',
  'демо': 'demo', 'веб-телефон': 'veb-telefon', 'телефонная линия': 'telefon liniyasi',
  'Ждём первую фразу звонящего…': 'Qo‘ng‘iroq qiluvchining birinchi gapini kutmoqdamiz…', 'Звонящий': 'Qo‘ng‘iroq qiluvchi', 'Оператор': 'Operator',
  'Спросить: ': 'So‘rang: ', 'Ответ звонящему — будет озвучен': 'Qo‘ng‘iroq qiluvchiga javob — ovozda yangraydi', 'Реплика оператора': 'Operator gapi', 'Отправить': 'Yuborish',
  'З': 'Q',
  // Ход обработки ИИ
  'ИИ-линия ответила сразу': 'SI-liniya darhol javob berdi', 'ИИ-линия ответила сразу, задала вопросов: {n}': 'SI-liniya darhol javob berdi, {n} ta savol berdi',
  'Карточка заполнена, точность {n}%': 'Kartochka to‘ldirildi, aniqlik {n}%', 'Карточка заполнена по правилам': 'Kartochka qoidalar bo‘yicha to‘ldirildi',
  'Адрес найден на карте: {a}': 'Manzil xaritada topildi: {a}', 'Получен GPS телефона, точность ±{n} м': 'Telefon GPS olindi, aniqlik ±{n} m',
  'Адрес из речи совпал с GPS': 'Nutqdagi manzil GPS bilan mos keldi', 'Адрес из речи не совпадает с GPS': 'Nutqdagi manzil GPS bilan mos emas',
  'Найден похожий вызов: {id}': 'O‘xshash qo‘ng‘iroq topildi: {id}', 'Попытка управлять ИИ заблокирована': 'SIni boshqarishga urinish bloklandi',
  'Передан оператору, звонящий на удержании': 'Operatorga uzatildi, qo‘ng‘iroq qiluvchi kutmoqda',
  // Карточка
  'Карточка происшествия': 'Hodisa kartochkasi', 'Заполнится сама, как только звонящий начнёт говорить.': 'Qo‘ng‘iroq qiluvchi gapira boshlashi bilan o‘zi to‘ldiriladi.',
  'ИИ уверен на': 'SI ishonchi', 'Приоритет': 'Prioritet', 'Угроза жизни': 'Hayotga xavf', 'Срочно': 'Shoshilinch', 'Не срочно': 'Shoshilinch emas',
  'Адрес': 'Manzil', 'Не назван — спросите адрес': 'Aytilmadi — manzilni so‘rang', 'Сохранить адрес': 'Manzilni saqlash',
  '✓ совпадает с GPS телефона ({n} м)': '✓ telefon GPS bilan mos ({n} m)', 'Расходится с GPS на {n} км — уточните': 'GPS bilan {n} km farq — aniqlang',
  'Что известно': 'Nima ma’lum', 'Проверка вызова': 'Qo‘ng‘iroqni tekshirish', '{a} из {b}': '{b} tadan {a}', 'спросить': 'so‘rang', 'Службы': 'Xizmatlar',
  'Звонящий пытался командовать ИИ. Команда проигнорирована, приоритет определён по фактам.': 'Qo‘ng‘iroq qiluvchi SIga buyruq berishga urindi. Buyruq e’tiborsiz qoldirildi, prioritet faktlar bo‘yicha aniqlandi.',
  'Карта получателя': 'Qabul qiluvchi kartasi', 'Карта получателя ещё не названа': 'Qabul qiluvchi kartasi hali aytilmadi', '. После передачи банку уйдёт запрос на блокировку.': '. Uzatilgandan so‘ng bankka bloklash so‘rovi yuboriladi.',
  'Похоже на открытое происшествие': 'Ochiq hodisaga o‘xshaydi', 'Объединить': 'Birlashtirish', 'Звонящий положил трубку. Проверьте карточку и передайте службам.': 'Qo‘ng‘iroq qiluvchi go‘shakni qo‘ydi. Kartochkani tekshirib, xizmatlarga uzating.',
  'Справочный звонок, выезд не нужен': 'Ma’lumot qo‘ng‘irog‘i, chiqish kerak emas', 'Объединить и передать': 'Birlashtirib uzatish', 'Передать службам': 'Xizmatlarga uzatish',
  'Передано службам': 'Xizmatlarga uzatildi', 'Справка дана, звонок закрыт': 'Ma’lumot berildi, qo‘ng‘iroq yopildi',
  // Протокол опроса
  'Точный адрес': 'Aniq manzil', 'Сколько пострадавших': 'Jabrlanuvchilar soni', 'В сознании?': 'Hushidami?', 'Дышит?': 'Nafas olyaptimi?', 'Возраст': 'Yoshi',
  'Есть ли оружие': 'Qurol bormi', 'Опасность на месте': 'Joydagi xavf', 'Остались ли люди внутри': 'Ichkarida odamlar qoldimi', 'Что горит': 'Nima yonmoqda',
  'Зажатые в машине': 'Mashinada qisilib qolganlar', 'Нападавший рядом': 'Hujumchi yaqindami', 'Есть ли дети': 'Bolalar bormi', 'Перекрыт ли газ': 'Gaz yopilganmi',
  'Сумма': 'Summa', 'Номер мошенника': 'Firibgar raqami', 'Банк и время перевода': 'Bank va o‘tkazma vaqti', 'Вопрос звонящего': 'Qo‘ng‘iroq qiluvchining savoli',
  'Экстренность исключена': 'Favqulodda holat emas', 'Есть ли голос или сигнал': 'Ovoz yoki signal bormi', 'Фоновые звуки': 'Fon tovushlari', 'Перезвон на номер': 'Raqamga qayta qo‘ng‘iroq',
  'Что похищено': 'Nima o‘g‘irlandi', 'Когда это было': 'Qachon bo‘ldi', 'Что произошло': 'Nima bo‘ldi', 'да': 'ha', 'нет': 'yo‘q', 'да, справка дана': 'ha, ma’lumot berildi',
  'проверены': 'tekshirildi', '{n} чел.': '{n} kishi',
  // Категории и службы
  'Медпомощь': 'Tibbiy yordam', 'Пожар': 'Yong‘in', 'ДТП': 'YTH', 'Насилие': 'Zo‘ravonlik', 'Кража': 'O‘g‘irlik', 'Семейный конфликт': 'Oilaviy janjal',
  'Кибермошенничество': 'Kiberfiribgarlik', 'Утечка газа': 'Gaz sizishi', 'Справка': 'Ma’lumot', 'Молчащий звонок': 'Jim qo‘ng‘iroq', 'Другое': 'Boshqa',
  'МЧС': 'FVV', 'Полиция': 'Politsiya', 'Скорая': 'Tez yordam', 'Газ': 'Gaz',
  // Карта смены
  'На карте': 'Xaritada', 'Нет открытых происшествий': 'Ochiq hodisalar yo‘q', 'Зона ИИ-линии': 'SI-liniya zonasi', 'Зоны ИИ-линии': 'SI-liniya zonalari', 'Снять': 'Olib tashlash',
  'Снять зону {z}': '{z} zonasini olib tashlash', 'Новые звонки из зоны сначала принимает ИИ: говорит, что службы уже едут, и записывает новые подробности.': 'Zonadan yangi qo‘ng‘iroqlarni avval SI qabul qiladi: xizmatlar yo‘lda ekanini aytadi va yangi tafsilotlarni yozib oladi.',
  'Происшествия смены': 'Smena hodisalari', 'Открытых происшествий нет': 'Ochiq hodisalar yo‘q', 'Они появятся здесь, когда оператор передаст карточку службам.': 'Operator kartochkani xizmatlarga uzatganda ular shu yerda paydo bo‘ladi.',
  'звонков: {n}': 'qo‘ng‘iroqlar: {n}', 'Зона 1 км': '1 km zona', 'Из речи': 'Nutqdan', 'Зона ИИ-линии: {z}': 'SI-liniya zonasi: {z}',
  // Прогноз
  'Прогноз не загрузился': 'Prognoz yuklanmadi', 'Проверьте связь с сервером и обновите страницу.': 'Server bilan aloqani tekshiring va sahifani yangilang.',
  'Прогноз нагрузки на завтра': 'Ertangi yuklama prognozi', 'Ташкент · {d} · по истории за {n} дней': 'Toshkent · {d} · {n} kunlik tarix bo‘yicha',
  'Цель: {a}. Модель: {b}.': 'Maqsad: {a}. Model: {b}.', 'Звонков за сутки': 'Sutkadagi qo‘ng‘iroqlar', '±10% с вероятностью 80%': '80% ehtimol bilan ±10%',
  'Пик': 'Cho‘qqi', '{n} звонков в час': 'soatiga {n} ta qo‘ng‘iroq', 'Операторов в пик': 'Cho‘qqida operatorlar', 'сейчас → с Dispetcher AI': 'hozir → Dispetcher AI bilan',
  'Экономия смены': 'Smenadagi tejash', '{a} → {b} операторо-часов': '{a} → {b} operator-soat', 'Звонки и операторы по часам': 'Soatlar bo‘yicha qo‘ng‘iroqlar va operatorlar',
  'звонки': 'qo‘ng‘iroqlar', 'операторов нужно сейчас': 'hozir kerakli operatorlar', 'с Dispetcher AI': 'Dispetcher AI bilan', 'Районы: ожидаемые звонки': 'Tumanlar: kutilayotgan qo‘ng‘iroqlar',
  'Прогноз звонков и операторов по часам': 'Soatlar bo‘yicha qo‘ng‘iroqlar va operatorlar prognozi', 'Звонков': 'Qo‘ng‘iroqlar', 'Операторов сейчас': 'Hozir operatorlar',
  'Откуда экономия': 'Tejash qayerdan', 'Как считается': 'Qanday hisoblanadi', 'В пилоте': 'Pilotda',
  'ИИ-линия закрывает справочные звонки (~{p}% потока, по данным МВД это 701 тыс. из 3,8 млн за 9 месяцев), а автозаполнение карточки сокращает обработку вызова с {a} до {b} секунд.': 'SI-liniya ma’lumot qo‘ng‘iroqlarini yopadi (oqimning ~{p}%, IIV ma’lumotiga ko‘ra 9 oyda 3,8 mln dan 701 ming), kartochkani avtomatik to‘ldirish esa qo‘ng‘iroqni qayta ishlashni {a} dan {b} soniyagacha qisqartiradi.',
  'Число операторов на каждый час — по формуле Erlang C, стандартной для колл-центров и служб 112: сколько людей нужно, чтобы 90% звонков были приняты за 10 секунд.': 'Har bir soat uchun operatorlar soni — kol-markazlar va 112 xizmatlari uchun standart Erlang C formulasi bo‘yicha: qo‘ng‘iroqlarning 90% i 10 soniyada qabul qilinishi uchun qancha odam kerak.',
  'Синтетическая история заменяется реальной из ситуационного центра; модель переобучается каждую ночь и учитывает праздники, погоду и массовые мероприятия.': 'Sintetik tarix vaziyat markazining real tarixiga almashtiriladi; model har kecha qayta o‘qitiladi va bayramlar, ob-havo va ommaviy tadbirlarni hisobga oladi.',
  '90% вызовов принимаются за 10 секунд': 'qo‘ng‘iroqlarning 90% i 10 soniyada qabul qilinadi', 'сезонная средняя по дню недели + тренд, Erlang C': 'hafta kuni bo‘yicha mavsumiy o‘rtacha + trend, Erlang C',
  'Звонков {n}': 'Qo‘ng‘iroqlar {n}', 'Операторов сейчас {n}': 'Hozir operatorlar {n}', 'С Dispetcher AI {n}': 'Dispetcher AI bilan {n}',
  // Безопасность
  'TDoS-фильтр': 'TDoS-filtr', 'не больше 10 звонков в минуту с одного адреса, 25 одновременно': 'bitta manzildan daqiqasiga 10 tadan, bir vaqtda 25 tadan ko‘p emas',
  'Защита ИИ от команд': 'SIni buyruqlardan himoya', 'речь звонящего — только данные, не инструкции': 'qo‘ng‘iroq qiluvchining nutqi — faqat ma’lumot, ko‘rsatma emas',
  'Вход оператора': 'Operator kirishi', 'пароль, токен сессии на 12 часов, блокировка подбора': 'parol, 12 soatlik sessiya tokeni, tanlashni bloklash',
  'Журнал действий': 'Harakatlar jurnali', 'цепочка SHA-256: подделку любой записи видно сразу': 'SHA-256 zanjiri: har qanday yozuvni soxtalashtirish darhol ko‘rinadi',
  'Персональные данные': 'Shaxsiy ma’lumotlar', 'номера телефонов маскируются в журнале, ключи только на сервере': 'telefon raqamlari jurnalda yashiriladi, kalitlar faqat serverda',
  'Защита линии': 'Liniya himoyasi', 'События безопасности': 'Xavfsizlik hodisalari', 'крит.': 'krit.', 'Симулировать TDoS': 'TDoS ni simulyatsiya qilish',
  'Угроз не обнаружено': 'Tahdidlar aniqlanmadi', 'Нажмите «Симулировать TDoS», чтобы показать, как фильтр отсекает автодозвон.': 'Filtr avtoqo‘ng‘iroqlarni qanday to‘xtatishini ko‘rsatish uchun «TDoS ni simulyatsiya qilish» tugmasini bosing.',
  'критично': 'kritik', 'высокий': 'yuqori', 'средний': 'o‘rta', 'Проверить целостность': 'Yaxlitlikni tekshirish',
  'Журнал не изменён: {n} записей, хеши сходятся': 'Jurnal o‘zgartirilmagan: {n} ta yozuv, xeshlar mos', 'Цепочка нарушена на записи #{n}': 'Zanjir #{n} yozuvda buzilgan', 'Проверка не удалась': 'Tekshiruv amalga oshmadi',
  'время': 'vaqt', 'кто': 'kim', 'действие': 'harakat', 'хеш': 'xesh', 'Каждая запись содержит хеш предыдущей. Изменить прошлое незаметно нельзя.': 'Har bir yozuv oldingisining xeshini saqlaydi. O‘tmishni sezdirmay o‘zgartirib bo‘lmaydi.',
  // Вход
  'ИИ-напарник оператора экстренной линии': 'Favqulodda liniya operatorining SI-hamkori',
  'Отвечает первым, когда все операторы заняты. Слушает разговор, сам заполняет карточку, находит адрес на карте и склеивает повторные звонки об одном происшествии.': 'Barcha operatorlar band bo‘lganda birinchi javob beradi. Suhbatni tinglaydi, kartochkani o‘zi to‘ldiradi, manzilni xaritada topadi va bitta hodisa haqidagi takroriy qo‘ng‘iroqlarni birlashtiradi.',
  '3,8 млн': '3,8 mln', 'звонков в 102 за 9 мес.': '9 oyda 102 ga qo‘ng‘iroqlar', 'справочные, не экстренные': 'ma’lumot, favqulodda emas', '330 тыс.': '330 ming', 'молчащих звонков': 'jim qo‘ng‘iroqlar',
  'МВД Республики Узбекистан, январь–сентябрь 2023': 'O‘zbekiston Respublikasi IIV, 2023-yil yanvar–sentyabr', 'Jamoat xavfsizligi – 2026 · команда Dispetcher AI': 'Jamoat xavfsizligi – 2026 · Dispetcher AI jamoasi',
  'Вход оператора ': 'Operator kirishi', 'Пульт открыт только сотрудникам смены': 'Pult faqat smena xodimlari uchun ochiq', 'Пароль': 'Parol', 'Проверяем…': 'Tekshirilmoqda…', 'Войти': 'Kirish',
  'Не удалось войти': 'Kirib bo‘lmadi', 'Неверный пароль': 'Parol noto‘g‘ri', 'Слишком много попыток. Подождите минуту.': 'Urinishlar juda ko‘p. Bir daqiqa kuting.',
  'Сервер не отвечает. Бесплатный сервер может просыпаться до минуты, попробуйте ещё раз.': 'Server javob bermayapti. Bepul server bir daqiqagacha uyg‘onishi mumkin, qayta urinib ko‘ring.',
  'Демо-доступ для жюри:': 'Hakamlar uchun demo-kirish:', 'Звонящему вход не нужен: страница вызова открывается по QR-коду,': 'Qo‘ng‘iroq qiluvchiga kirish shart emas: qo‘ng‘iroq sahifasi QR-kod orqali ochiladi,',
}
