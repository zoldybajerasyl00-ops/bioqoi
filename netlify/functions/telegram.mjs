// netlify/functions/telegram.mjs – Telegram bot webhook for the BioQoi advisor
// Env vars: TELEGRAM_BOT_TOKEN, TELEGRAM_SECRET (any random string), GEMINI_API_KEY,
// TELEGRAM_ADMIN_CHAT_ID (owner chat id for new orders; send /myid to the bot to see it)
import { askGemini, detectLang, transcribeAudio } from "../lib/gemini.mjs";
import { tg, handleBot, menuKb, helloText } from "../lib/bot.mjs";

const VOICE_FAIL = { kz: "Дауыстық хабарды түсіне алмадым. Қайталап көріңіз немесе жазып жіберіңіз.", ru: "Не удалось разобрать голосовое сообщение. Попробуйте ещё раз или напишите текстом.", en: "I couldn't understand the voice message. Please try again or type it." };
const FAIL = { kz: "Кешіріңіз, қазір жауап бере алмаймын. Кейінірек қайталаңыз.", ru: "Извините, сейчас не могу ответить. Попробуйте позже.", en: "Sorry, I can't answer right now. Please try again later." };


export default async (req) => {
  const token = Netlify.env.get("TELEGRAM_BOT_TOKEN");
  const secret = Netlify.env.get("TELEGRAM_SECRET");
  if (!token || !secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) return new Response("forbidden", { status: 403 });
  const update = await req.json().catch(() => ({}));
  const msg = update.message;
  if (!msg?.chat?.id) return new Response("ok");
  const chatId = msg.chat.id;
  const uiLang = { ru: "ru", en: "en" }[msg.from?.language_code] || "kz";
  const voice = msg.voice || msg.audio;
  if (voice) {
    // Voice message: transcribe it, show the user what was heard, then handle it like typed text.
    try {
      if (voice.file_size > 10_000_000 || voice.duration > 180) throw new Error("voice too long");
      await tg(token, "sendChatAction", { chat_id: chatId, action: "typing" });
      const file = await tg(token, "getFile", { file_id: voice.file_id });
      const r = await fetch(`https://api.telegram.org/file/bot${token}/${file.result.file_path}`);
      const data = Buffer.from(await r.arrayBuffer()).toString("base64");
      const heard = await transcribeAudio({ data, mimeType: voice.mime_type || "audio/ogg" });
      if (!heard) throw new Error("empty transcript");
      await tg(token, "sendMessage", { chat_id: chatId, text: `🎤 «${heard}»`, reply_to_message_id: msg.message_id });
      msg.text = heard;
    } catch (e) {
      console.error(e);
      await tg(token, "sendMessage", { chat_id: chatId, text: VOICE_FAIL[uiLang] }).catch(() => {});
      return new Response("ok");
    }
  }
  const text = (msg.text || msg.caption || "").trim();
  const lang = text && !text.startsWith("/") ? detectLang(text) : uiLang;
  try {
    if (text.startsWith("/start")) {
      await tg(token, "sendMessage", { chat_id: chatId, text: helloText(uiLang), reply_markup: menuKb(uiLang) });
      return new Response("ok");
    }
    if (!msg.photo?.length && (await handleBot({ token, msg, lang: uiLang }))) return new Response("ok");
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
