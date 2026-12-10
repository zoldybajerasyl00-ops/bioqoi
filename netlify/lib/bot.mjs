// netlify/lib/bot.mjs – Telegram bot features: order, rate calculator, reminders
// Data is kept in Netlify Blobs (store "bioqoi-bot"):
//   state/<chatId>         current dialog step
//   rem/<due>-<chatId>     reminder (due = ms timestamp)
//   order/<ts>-<chatId>    received order
import { getStore } from "@netlify/blobs";

export const store = () => getStore({ name: "bioqoi-bot", consistency: "strong" });

// Same data as the website (index.html): soils with rate kg/ha, regions with delivery zone, zone tariffs.
const SOILS = [
  ["black", { kz: "Қара топырақ", ru: "Чернозём", en: "Chernozem" }, 150],
  ["chestnut", { kz: "Каштан топырақ", ru: "Каштановая", en: "Chestnut soil" }, 200],
  ["sandy", { kz: "Құмды", ru: "Песчаная", en: "Sandy" }, 250, "s"],
  ["clay", { kz: "Ауыр сазды", ru: "Тяжёлая глинистая", en: "Heavy clay" }, 100, "c"],
];
const REG = [["Ақмола","Акмолинская","Akmola",1],["Астана","Астана","Astana",1],["Солтүстік Қазақстан","Северо-Казахстанская","North Kazakhstan",1],["Қарағанды","Карагандинская","Karaganda",1],["Қостанай","Костанайская","Kostanay",1],["Павлодар","Павлодарская","Pavlodar",1],["Ұлытау","Улытауская","Ulytau",2],["Абай","Абайская","Abai",2],["Шығыс Қазақстан","Восточно-Казахстанская","East Kazakhstan",2],["Ақтөбе","Актюбинская","Aktobe",2],["Батыс Қазақстан","Западно-Казахстанская","West Kazakhstan",3],["Атырау","Атырауская","Atyrau",3],["Маңғыстау","Мангистауская","Mangystau",3],["Қызылорда","Кызылординская","Kyzylorda",3],["Түркістан","Туркестанская","Turkistan",3],["Шымкент","Шымкент","Shymkent",3],["Жамбыл","Жамбылская","Zhambyl",3],["Алматы облысы","Алматинская","Almaty region",3],["Алматы","Алматы","Almaty",3],["Жетісу","Жетысуская","Zhetysu",3]];
const ZONE = { 1: [25, 1500], 2: [40, 2500], 3: [60, 3500] }; // sample tariffs: ₸ per kg, minimum ₸
const PRICE = [400, 600]; // indicative ₸/kg
const LI = { kz: 0, ru: 1, en: 2 };

const T = {
  kz: {
    menu: ["🛒 Тапсырыс", "🧮 Калькулятор", "⏰ Еске салғыш"],
    hello: "Сәлем! Мен BioQoi кеңесшісімін. Төмендегі батырмаларды басыңыз немесе тыңайтқыш туралы сұрақ жазыңыз. Өсімдіктің фотосын да жібере аласыз.",
    cancel: "❌ Бас тарту", cancelled: "Тоқтатылды. Мәзірден таңдаңыз.",
    o_qty: "Қанша килограмм керек? Санын жазыңыз (мысалы, 50).",
    o_reg: "Қай облысқа жеткізу керек?",
    o_phone: "Байланыс нөміріңізді жіберіңіз: төмендегі батырманы басыңыз немесе нөмірді жазыңыз.",
    o_phone_btn: "📱 Нөмірімді жіберу",
    o_done: (o) => `Рақмет! Тапсырыс қабылданды:\n• ${o.qty} кг\n• ${o.region}\n• ${o.phone}\nБолжамды баға: ${o.a}–${o.b} ₸ (жеткізу ${o.del} ₸, үлгі тариф). Біз сізге хабарласамыз.`,
    o_noadmin: "Ескерту: тапсырыс сақталды, бірақ иесіне жіберу әлі бапталмаған.",
    c_soil: "Топырақ түрін таңдаңыз:",
    c_area: "Алаңды жазыңыз: м² немесе гектармен (мысалы, «100» немесе «0.5 га»).",
    c_res: (r) => `${r.soil}, ${r.area}: норма ${r.rate} кг/га (${r.rate / 10} г/м²).\nКерек: ≈ ${r.kg} кг.\nБолжамды баға: ${r.a}–${r.b} ₸.\nТүйіршікті топыраққа ~10 см тереңдікке араластырыңыз.${r.note ? "\n" + r.note : ""}`,
    c_clay: "Сазды топырақта артық ылғал жиналуы мүмкін, сондықтан норма төмен алынды.",
    c_sand: "Құмды топырақта түйіршіктің ылғал ұстау қасиеті пайдалы болуы мүмкін.",
    r_ask: "Қанша күннен кейін еске салайын?", r_days: ["7 күн", "14 күн", "30 күн"],
    r_ok: (d, date) => `Жақсы! ${d} күннен кейін (${date}) еске саламын. Барлық еске салғышты өшіру: /stop`,
    r_msg: "⏰ BioQoi еске салғыш: тыңайтқышты қайта беру уақыты келді. Мөлшерді есептеу үшін «🧮 Калькулятор» батырмасын басыңыз.",
    r_stop: (n) => (n ? `Еске салғыштар өшірілді (${n}).` : "Сізде еске салғыш жоқ."),
    bad_num: "Санды дұрыс жазыңыз, мысалы 50.", bad_pick: "Төмендегі батырмалардың бірін таңдаңыз.",
    admin_ok: "✅ Дайын: жаңа тапсырыстар енді осы чатқа келеді.", admin_bad: "Құпия сөз дұрыс емес.",
    new_order: "🛒 Жаңа тапсырыс", myid: (id) => `Бұл чаттың ID нөмірі: ${id}`,
  },
  ru: {
    menu: ["🛒 Заказ", "🧮 Калькулятор", "⏰ Напоминание"],
    hello: "Здравствуйте! Я консультант BioQoi. Нажмите кнопку ниже или задайте вопрос об удобрении. Можно прислать фото растения.",
    cancel: "❌ Отмена", cancelled: "Отменено. Выберите в меню.",
    o_qty: "Сколько килограммов нужно? Напишите число (например, 50).",
    o_reg: "В какую область доставить?",
    o_phone: "Отправьте номер для связи: нажмите кнопку ниже или напишите номер.",
    o_phone_btn: "📱 Отправить мой номер",
    o_done: (o) => `Спасибо! Заказ принят:\n• ${o.qty} кг\n• ${o.region}\n• ${o.phone}\nОриентировочная цена: ${o.a}–${o.b} ₸ (доставка ${o.del} ₸, примерный тариф). Мы с вами свяжемся.`,
    o_noadmin: "Внимание: заказ сохранён, но отправка владельцу ещё не настроена.",
    c_soil: "Выберите тип почвы:",
    c_area: "Напишите площадь в м² или гектарах (например, «100» или «0.5 га»).",
    c_res: (r) => `${r.soil}, ${r.area}: норма ${r.rate} кг/га (${r.rate / 10} г/м²).\nНужно: ≈ ${r.kg} кг.\nОриентировочная цена: ${r.a}–${r.b} ₸.\nЗаделайте гранулы в почву на ~10 см.${r.note ? "\n" + r.note : ""}`,
    c_clay: "В глинистой почве возможен застой влаги, поэтому норма снижена.",
    c_sand: "В песчаной почве влагоудерживающее свойство гранул может быть полезно.",
    r_ask: "Через сколько дней напомнить?", r_days: ["7 дней", "14 дней", "30 дней"],
    r_ok: (d, date) => `Хорошо! Напомню через ${d} дн. (${date}). Отключить все напоминания: /stop`,
    r_msg: "⏰ Напоминание BioQoi: пора повторно внести удобрение. Чтобы рассчитать норму, нажмите «🧮 Калькулятор».",
    r_stop: (n) => (n ? `Напоминания отключены (${n}).` : "У вас нет напоминаний."),
    bad_num: "Напишите число правильно, например 50.", bad_pick: "Выберите одну из кнопок ниже.",
    admin_ok: "✅ Готово: новые заказы теперь приходят в этот чат.", admin_bad: "Неверное секретное слово.",
    new_order: "🛒 Новый заказ", myid: (id) => `ID этого чата: ${id}`,
  },
  en: {
    menu: ["🛒 Order", "🧮 Calculator", "⏰ Reminder"],
    hello: "Hello! I'm the BioQoi advisor. Tap a button below or ask about the wool fertilizer. You can also send a plant photo.",
    cancel: "❌ Cancel", cancelled: "Cancelled. Choose from the menu.",
    o_qty: "How many kilograms do you need? Type a number (e.g. 50).",
    o_reg: "Which region should we deliver to?",
    o_phone: "Send a contact number: tap the button below or type it.",
    o_phone_btn: "📱 Send my number",
    o_done: (o) => `Thank you! Order received:\n• ${o.qty} kg\n• ${o.region}\n• ${o.phone}\nEstimated price: ${o.a}–${o.b} ₸ (delivery ${o.del} ₸, sample tariff). We will contact you.`,
    o_noadmin: "Note: the order was saved, but sending it to the owner is not set up yet.",
    c_soil: "Choose the soil type:",
    c_area: "Type the area in m² or hectares (e.g. \"100\" or \"0.5 ha\").",
    c_res: (r) => `${r.soil}, ${r.area}: rate ${r.rate} kg/ha (${r.rate / 10} g/m²).\nNeeded: ≈ ${r.kg} kg.\nEstimated price: ${r.a}–${r.b} ₸.\nMix the pellets ~10 cm into the soil.${r.note ? "\n" + r.note : ""}`,
    c_clay: "Heavy clay soil can waterlog, so a lower rate is used.",
    c_sand: "In sandy soil the pellets' water-holding may help.",
    r_ask: "Remind you in how many days?", r_days: ["7 days", "14 days", "30 days"],
    r_ok: (d, date) => `OK! I'll remind you in ${d} days (${date}). Turn off all reminders: /stop`,
    r_msg: "⏰ BioQoi reminder: time to apply the fertilizer again. Tap \"🧮 Calculator\" to work out the amount.",
    r_stop: (n) => (n ? `Reminders turned off (${n}).` : "You have no reminders."),
    bad_num: "Please type a valid number, e.g. 50.", bad_pick: "Please choose one of the buttons below.",
    admin_ok: "✅ Done: new orders will now come to this chat.", admin_bad: "Wrong secret word.",
    new_order: "🛒 New order", myid: (id) => `This chat's ID: ${id}`,
  },
};

export async function tg(token, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json();
}

const kb = (rows, extra = {}) => ({ keyboard: rows.map((r) => r.map((b) => (typeof b === "string" ? { text: b } : b))), resize_keyboard: true, ...extra });
const chunk = (a, n) => a.reduce((o, x, i) => (i % n ? o[o.length - 1].push(x) : o.push([x]), o), []);
const fmt = (n) => Math.round(n).toLocaleString("ru-RU").replace(/ /g, " ");
// Loose match so voice transcripts ("Қостанай.", "калькулятор") hit the same buttons as taps.
const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
const same = (a, b) => norm(a) === norm(b) && norm(a) !== "";
const num = (s) => parseFloat(String(s).replace(",", ".").replace(/[^\d.]/g, ""));

export const menuKb = (lang) => kb([T[lang].menu.slice(0, 2), [T[lang].menu[2]]]);
export const helloText = (lang) => T[lang].hello;

function delivery(qty, zone) {
  const [rate, min] = ZONE[zone];
  return qty ? Math.max(min, qty * rate) : 0;
}

// Returns true if the message was handled here (menu, dialog step or command); false lets the AI answer it.
export async function handleBot({ token, msg, lang }) {
  const chatId = msg.chat.id;
  const t = T[lang] || T.kz;
  const text = (msg.text || "").trim();
  const s = store();
  const send = (txt, reply_markup) => tg(token, "sendMessage", { chat_id: chatId, text: txt, ...(reply_markup ? { reply_markup } : {}) });
  const setState = (st) => s.setJSON(`state/${chatId}`, { ...st, lang, at: Date.now() });
  const clear = () => s.delete(`state/${chatId}`);
  const isBtn = (i) => Object.values(T).some((x) => same(x.menu[i], text));

  if (text === "/myid") { await send(t.myid(chatId)); return true; }
  if (text.startsWith("/admin")) {
    // Owner sends "/admin <TELEGRAM_SECRET>" once: new orders then come to this chat.
    const ok = text.split(/\s+/)[1] === Netlify.env.get("TELEGRAM_SECRET");
    if (ok) await s.setJSON("admin", { chatId });
    await send(ok ? t.admin_ok : t.admin_bad);
    return true;
  }
  if (text === "/stop") {
    const { blobs } = await s.list({ prefix: "rem/" });
    const mine = blobs.filter((b) => b.key.endsWith(`-${chatId}`));
    await Promise.all(mine.map((b) => s.delete(b.key)));
    await send(t.r_stop(mine.length), menuKb(lang));
    return true;
  }
  if (Object.values(T).some((x) => same(x.cancel, text)) || text === "/cancel") { await clear(); await send(t.cancelled, menuKb(lang)); return true; }
  if (isBtn(0) || text === "/order" || Object.values(T).some((x) => same(x.new_order, text))) { await setState({ step: "o_qty" }); await send(t.o_qty, kb([[t.cancel]])); return true; }
  if (isBtn(1) || text === "/calc") { await setState({ step: "c_soil" }); await send(t.c_soil, kb([...chunk(SOILS.map((x) => x[1][lang]), 2), [t.cancel]])); return true; }
  if (isBtn(2) || text === "/remind") { await setState({ step: "r_days" }); await send(t.r_ask, kb([t.r_days, [t.cancel]])); return true; }

  const st = await s.get(`state/${chatId}`, { type: "json" });
  if (!st || Date.now() - (st.at || 0) > 24 * 3600e3) return false;

  if (st.step === "o_qty") {
    const q = num(text);
    if (!(q > 0 && q < 1e6)) { await send(t.bad_num); return true; }
    await setState({ ...st, step: "o_reg", qty: q });
    await send(t.o_reg, kb([...chunk(REG.map((r) => r[LI[lang]]), 2), [t.cancel]]));
    return true;
  }
  if (st.step === "o_reg") {
    const r = REG.find((x) => x.slice(0, 3).some((n) => same(n, text)));
    if (!r) { await send(t.bad_pick); return true; }
    await setState({ ...st, step: "o_phone", region: r[LI[lang]], zone: r[3] });
    await send(t.o_phone, kb([[{ text: t.o_phone_btn, request_contact: true }], [t.cancel]]));
    return true;
  }
  if (st.step === "o_phone") {
    const phone = msg.contact?.phone_number || text;
    if ((phone.match(/\d/g) || []).length < 10) { await send(t.o_phone); return true; }
    const del = delivery(st.qty, st.zone);
    const order = { qty: st.qty, region: st.region, phone, del: fmt(del), a: fmt(st.qty * PRICE[0] + del), b: fmt(st.qty * PRICE[1] + del) };
    const who = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ");
    const user = msg.from?.username ? `@${msg.from.username}` : "";
    await s.setJSON(`order/${Date.now()}-${chatId}`, { ...order, chatId, name: who, username: user, lang, at: new Date().toISOString() });
    await clear();
    const admin = Netlify.env.get("TELEGRAM_ADMIN_CHAT_ID") || (await s.get("admin", { type: "json" }))?.chatId;
    let sent = false;
    if (admin) {
      const r = await tg(token, "sendMessage", { chat_id: admin, text: `🛒 Жаңа тапсырыс / Новый заказ\n${who} ${user}\n📱 ${phone}\n📦 ${order.qty} кг → ${order.region}\n💰 ${order.a}–${order.b} ₸ (жеткізу ${order.del} ₸)` }).catch(() => ({}));
      sent = !!r.ok;
    }
    await send(t.o_done(order) + (sent ? "" : "\n\n" + t.o_noadmin), menuKb(lang));
    return true;
  }
  if (st.step === "c_soil") {
    const soil = SOILS.find((x) => Object.values(x[1]).some((n) => same(n, text)));
    if (!soil) { await send(t.bad_pick); return true; }
    await setState({ ...st, step: "c_area", soil: soil[0] });
    await send(t.c_area, kb([[t.cancel]]));
    return true;
  }
  if (st.step === "c_area") {
    const v = num(text);
    if (!(v > 0 && v < 1e9)) { await send(t.bad_num); return true; }
    const isHa = /га|ha|гек|hect/i.test(text);
    const ha = isHa ? v : v / 10000;
    const soil = SOILS.find((x) => x[0] === st.soil) || SOILS[0];
    const kg = ha * soil[2];
    const r = {
      soil: soil[1][lang], area: isHa ? `${v} ${lang === "en" ? "ha" : "га"}` : `${fmt(v)} м²`, rate: soil[2],
      kg: kg < 10 ? Math.round(kg * 10) / 10 : fmt(kg), a: fmt(kg * PRICE[0]), b: fmt(kg * PRICE[1]),
      note: soil[3] === "c" ? t.c_clay : soil[3] === "s" ? t.c_sand : "",
    };
    await clear();
    await send(t.c_res(r), kb([[t.new_order, t.menu[2]], [t.menu[1]]]));
    return true;
  }
  if (st.step === "r_days") {
    const i = t.r_days.findIndex((d) => same(d, text));
    const d = [7, 14, 30][i] || (num(text) > 0 && num(text) <= 365 ? Math.round(num(text)) : 0);
    if (!d) { await send(t.bad_pick); return true; }
    const due = Date.now() + d * 864e5;
    await s.setJSON(`rem/${due}-${chatId}`, { chatId, lang, due });
    await clear();
    const date = new Date(due).toLocaleDateString("ru-RU", { timeZone: "Asia/Almaty" });
    await send(t.r_ok(d, date), menuKb(lang));
    return true;
  }
  return false;
}

// Called by the scheduled function: sends every reminder that is due and deletes it.
export async function sendDueReminders(token) {
  const s = store();
  const { blobs } = await s.list({ prefix: "rem/" });
  const now = Date.now();
  let n = 0;
  for (const b of blobs) {
    const due = Number(b.key.slice(4).split("-")[0]);
    if (!(due <= now)) continue;
    const rem = await s.get(b.key, { type: "json" });
    if (rem) await tg(token, "sendMessage", { chat_id: rem.chatId, text: (T[rem.lang] || T.kz).r_msg, reply_markup: menuKb(rem.lang || "kz") }).catch(() => {});
    await s.delete(b.key);
    n++;
  }
  return n;
}
