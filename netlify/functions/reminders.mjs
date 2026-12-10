// netlify/functions/reminders.mjs – sends due Telegram reminders once a day
// 04:00 UTC = 09:00 in Kazakhstan (UTC+5)
import { sendDueReminders } from "../lib/bot.mjs";

export default async () => {
  const token = Netlify.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) return;
  const n = await sendDueReminders(token);
  console.log(`reminders sent: ${n}`);
};

export const config = { schedule: "0 4 * * *" };
