// Words that appear *inside* the homepage's illustrative product mock-ups: the
// sample salon, its staff, clients and services, the overnight activity feed.
// None of this is real data — it is set dressing for the hero dashboard and the
// "24 hours" feature cards. Real page copy (headings, buttons, labels) lives in
// LanguageContext like everywhere else.

type Lang = "mk" | "en" | "sq";

export interface HomeMockCopy {
  biz: string;
  staff: [string, string, string];
  /** [name, duration, price] */
  services: [string, string, string][];
  clients: string[];
  /** Monday-first short day names */
  days: string[];
  dateLong: string;
  day: string;
  week: string;
  newAppt: string;
  newBooking: string;
  isNew: string;
  viaSms: string;
  deposit: string;
  paidVia: string;
  protectedSlot: string;
  policyTitle: string;
  /** [window, outcome] */
  policy: [string, string][];
  sms: string;
  delivered: string;
  auto24: string;
  onlyOwn: string;
  appts: string;
  noShows: string;
  deposits: string;
  toAccount: string;
  service: string;
  when: string;
  withStaff: string;
  pickService: string;
  book: string;
  currency: string;
  /** Sample amounts, pre-formatted for the locale */
  depositAmount: string;
  dayTotal: string;
  streamLabel: string;
  /** [time, title, detail] */
  stream: [string, string, string][];
  /** Typed into the search box placeholder — things the search can match (it looks at business name and city) */
  searchExamples: string[];
}

export const HOME_MOCK_COPY: Record<Lang, HomeMockCopy> = {
  mk: {
    biz: "Студио Лина",
    staff: ["Лина", "Марко", "Ема"],
    services: [["Шишање", "30 мин", "400 ден."], ["Фарбање", "90 мин", "1.800 ден."], ["Маникир", "45 мин", "700 ден."], ["Брада", "20 мин", "250 ден."]],
    clients: ["Ана К.", "Иван П.", "Елена С.", "Дарко М.", "Сара Т.", "Билјана Н.", "Петар Р.", "Мила Ј."],
    days: ["Пон", "Вто", "Сре", "Чет", "Пет", "Саб", "Нед"],
    dateLong: "Сабота, 17 октомври",
    day: "Ден",
    week: "Недела",
    newAppt: "Нов термин",
    newBooking: "Нова резервација",
    isNew: "НОВО",
    viaSms: "Потврдено со SMS код",
    deposit: "Депозит",
    paidVia: "Платено преку Casys",
    protectedSlot: "Терминот е заштитен",
    policyTitle: "Правила за откажување",
    policy: [["> 24 ч", "Бесплатно"], ["12–24 ч", "Казна"], ["< 12 ч", "Целосен износ"]],
    sms: "Здраво Ана! Потсетник: утре во 11:00 имате термин за Фарбање кај Студио Лина.",
    delivered: "Испорачано",
    auto24: "Испратено автоматски 24 ч пред терминот",
    onlyOwn: "Секој гледа само свои термини",
    appts: "термини",
    noShows: "непојавувања",
    deposits: "депозити",
    toAccount: "На вашата сметка",
    service: "Услуга",
    when: "Кога",
    withStaff: "Кај",
    pickService: "Изберете услуга",
    book: "Резервирај",
    currency: "ден.",
    depositAmount: "500",
    dayTotal: "3.500",
    streamLabel: "Синоќа, додека спиевте",
    stream: [
      ["02:14", "Нова резервација", "Ана К. · Фарбање · Саб 11:00"],
      ["02:15", "SMS кодот е потврден", "Ана К. · +389 70 ••• 214"],
      ["03:47", "Депозит платен", "Иван П. · 500 ден. · Casys"],
      ["06:58", "Нова резервација", "Елена С. · Маникир · Саб 13:00"],
      ["07:20", "Нова резервација", "Дарко М. · Шишање · Саб 09:30"],
    ],
    searchExamples: ["Скопје", "Тетово", "Охрид", "Битола"],
  },
  en: {
    biz: "Studio Lina",
    staff: ["Lina", "Marko", "Ema"],
    services: [["Haircut", "30 min", "400 MKD"], ["Coloring", "90 min", "1,800 MKD"], ["Manicure", "45 min", "700 MKD"], ["Beard trim", "20 min", "250 MKD"]],
    clients: ["Ana K.", "Ivan P.", "Elena S.", "Darko M.", "Sara T.", "Biljana N.", "Petar R.", "Mila J."],
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    dateLong: "Saturday, 17 October",
    day: "Day",
    week: "Week",
    newAppt: "New appointment",
    newBooking: "New booking",
    isNew: "NEW",
    viaSms: "Confirmed with SMS code",
    deposit: "Deposit",
    paidVia: "Paid via Casys",
    protectedSlot: "Slot protected",
    policyTitle: "Cancellation rules",
    policy: [["> 24 h", "Free"], ["12–24 h", "Penalty"], ["< 12 h", "Full amount"]],
    sms: "Hi Ana! Reminder: tomorrow at 11:00 you have a Coloring appointment at Studio Lina.",
    delivered: "Delivered",
    auto24: "Sent automatically 24 h before the appointment",
    onlyOwn: "Everyone sees only their own appointments",
    appts: "appointments",
    noShows: "no-shows",
    deposits: "deposits",
    toAccount: "To your account",
    service: "Service",
    when: "When",
    withStaff: "With",
    pickService: "Choose a service",
    book: "Book",
    currency: "MKD",
    depositAmount: "500",
    dayTotal: "3,500",
    streamLabel: "Last night, while you slept",
    stream: [
      ["02:14", "New booking", "Ana K. · Coloring · Sat 11:00"],
      ["02:15", "SMS code confirmed", "Ana K. · +389 70 ••• 214"],
      ["03:47", "Deposit paid", "Ivan P. · 500 MKD · Casys"],
      ["06:58", "New booking", "Elena S. · Manicure · Sat 13:00"],
      ["07:20", "New booking", "Darko M. · Haircut · Sat 09:30"],
    ],
    searchExamples: ["Skopje", "Tetovo", "Ohrid", "Bitola"],
  },
  sq: {
    biz: "Studio Lina",
    staff: ["Lina", "Marko", "Ema"],
    services: [["Prerje flokësh", "30 min", "400 den."], ["Ngjyrosje", "90 min", "1.800 den."], ["Manikyr", "45 min", "700 den."], ["Rregullim mjekre", "20 min", "250 den."]],
    clients: ["Ana K.", "Ivan P.", "Elena S.", "Darko M.", "Sara T.", "Biljana N.", "Petar R.", "Mila J."],
    days: ["Hën", "Mar", "Mër", "Enj", "Pre", "Sht", "Die"],
    dateLong: "E shtunë, 17 tetor",
    day: "Dita",
    week: "Java",
    newAppt: "Termin i ri",
    newBooking: "Rezervim i ri",
    isNew: "I RI",
    viaSms: "Konfirmuar me kod SMS",
    deposit: "Depozitë",
    paidVia: "Paguar përmes Casys",
    protectedSlot: "Termini i mbrojtur",
    policyTitle: "Rregullat e anulimit",
    policy: [["> 24 orë", "Falas"], ["12–24 orë", "Gjobë"], ["< 12 orë", "Shuma e plotë"]],
    sms: "Përshëndetje Ana! Kujtesë: nesër në 11:00 keni termin për Ngjyrosje te Studio Lina.",
    delivered: "Dërguar",
    auto24: "Dërguar automatikisht 24 orë para terminit",
    onlyOwn: "Secili sheh vetëm terminet e veta",
    appts: "termine",
    noShows: "mosparaqitje",
    deposits: "depozita",
    toAccount: "Në llogarinë tuaj",
    service: "Shërbimi",
    when: "Kur",
    withStaff: "Me",
    pickService: "Zgjidhni shërbimin",
    book: "Rezervo",
    currency: "den.",
    depositAmount: "500",
    dayTotal: "3.500",
    streamLabel: "Mbrëmë, ndërsa flinit",
    stream: [
      ["02:14", "Rezervim i ri", "Ana K. · Ngjyrosje · Sht 11:00"],
      ["02:15", "Kodi SMS u konfirmua", "Ana K. · +389 70 ••• 214"],
      ["03:47", "Depozita u pagua", "Ivan P. · 500 den. · Casys"],
      ["06:58", "Rezervim i ri", "Elena S. · Manikyr · Sht 13:00"],
      ["07:20", "Rezervim i ri", "Darko M. · Prerje · Sht 09:30"],
    ],
    searchExamples: ["Shkup", "Tetovë", "Ohër", "Manastir"],
  },
};

// ── The sample day shown in the hero dashboard and the team card ─────────────
// Each block: [startHour, durationHours, serviceIndex, clientIndex, kind?]
export type MockBlock = [number, number, number, number, ("new" | "deposit")?];

export const MOCK_DAY_START = 9;
export const MOCK_DAY_HOURS = 5;
export const MOCK_NOW = 10 + 20 / 60;

export const MOCK_SCHEDULE: MockBlock[][] = [
  [[9.5, 0.5, 0, 4], [11, 1.5, 1, 0, "new"], [13, 0.5, 0, 7]],
  [[9, 0.5, 0, 6], [9.5, 0.5, 0, 3], [12, 1.5, 1, 1, "deposit"]],
  [[10, 0.75, 2, 5], [13, 0.75, 2, 2]],
];

export const MOCK_AVATARS = [
  "linear-gradient(135deg,#E80819,#7A0410)",
  "linear-gradient(135deg,#6A6162,#2A2425)",
  "linear-gradient(135deg,#C2414C,#561018)",
];

/** 9.5 → "09:30" */
export function formatMockHour(h: number) {
  const hh = Math.floor(h + 1e-6);
  const mm = Math.round((h - hh) * 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
