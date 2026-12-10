// netlify/functions/advisor.mjs – website AI advisor and farmer planner
import { askGemini } from "../lib/gemini.mjs";

export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "POST only" }, { status: 405 });
  try {
    const { messages = [], lang = "kz", image, mode = "chat" } = await req.json();
    const text = await askGemini({ messages, lang, image, mode: mode === "plan" ? "plan" : "chat" });
    return Response.json({ text });
  } catch (e) {
    return Response.json({ error: String(e?.message || e) }, { status: e?.status || 400 });
  }
};

export const config = { path: "/api/advisor" };
