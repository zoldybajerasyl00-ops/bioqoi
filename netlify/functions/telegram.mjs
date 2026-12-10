// netlify/functions/telegram.mjs – Telegram bot webhook for the BioQoi advisor
// Env vars: TELEGRAM_BOT_TOKEN, TELEGRAM_SECRET (any random string), GEMINI_API_KEY
import { askGemini, detectLang } from "../lib/gemini.mjs";

const HELLO = {
  kz: "Сәлем! Мен BioQoi кеңесшісімін. Қой жүнінен жасалған тыңайтқыш, мөлшер немесе жоба туралы сұраңыз. Өсімдіктің фотосын да жібере аласыз.",
  ru: "Здравствуйте! Я консультант BioQoi. Спросите об удобрении из овечьей шерсти, дозировке или проекте. Можно прислать фото растения.",
  en: "Hello! I'm the BioQoi advisor. Ask about the wool fertilizer, rates or the project. You can also send a plant photo.",
};
const FAIL = { kz: "Кешіріңіз, қазір жауап бере алмаймын. Кейінірек қайталаңыз.", ru: "Извините, сейчас не могу ответить. Попробуйте позже.", en: "Sorry, I can't answer right now. Please try again later." };

async function tg(token, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json();
}

export default async (req) => {
  const token = Netlify.env.get("TELEGRAM_BOT_TOKEN");
  const secret = Netlify.env.get("TELEGRAM_SECRET");
  if (!token || !secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) return new Response("forbidden", { status: 403 });
  const update = await req.json().catch(() => ({}));
  const msg = update.message;
  if (!msg?.chat?.id) return new Response("ok");
  const chatId = msg.chat.id;
  const text = (msg.text || msg.caption || "").trim();
  const uiLang = { ru: "ru", en: "en" }[msg.from?.language_code] || "kz";
  const lang = text && !text.startsWith("/") ? detectLang(text) : uiLang;
  try {
    if (text.startsWith("/start")) {
      await tg(token, "sendMessage", { chat_id: chatId, text: HELLO[uiLang] });
      return new Response("ok");
    }
    let image;
    if (msg.photo?.length) {
      const file = await tg(token, "getFile", { file_id: msg.photo[msg.photo.length - 1].file_id });
      const r = await fetch(`https://api.telegram.org/file/bot${token}/${file.result.file_path}`);
      const buf = new Uint8Array(await r.arrayBuffer());
      image = { mimeType: "image/jpeg", data: Buffer.from(buf).toString("base64") };
    }
    if (!text && !image) return new Response("ok");
    await tg(token, "sendChatAction", { chat_id: chatId, action: "typing" });
    const q = text || { kz: "Осы өсімдікке не болған? BioQoi көмектесе ме?", ru: "Что с этим растением? Поможет ли BioQoi?", en: "What is wrong with this plant? Can BioQoi help?" }[lang];
    const answer = await askGemini({ messages: [{ role: "user", content: q }], lang, image });
    await tg(token, "sendMessage", { chat_id: chatId, text: answer || FAIL[lang], reply_to_message_id: msg.message_id });
  } catch (e) {
    console.error(e);
    await tg(token, "sendMessage", { chat_id: chatId, text: FAIL[lang] }).catch(() => {});
  }
  return new Response("ok");
};

export const config = { path: "/api/telegram" };
