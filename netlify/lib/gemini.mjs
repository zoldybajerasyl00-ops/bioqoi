// netlify/lib/gemini.mjs – shared BioQoi advisor logic (Google Gemini)
export const FACTS = `BioQoi project facts (only source of truth):
- Organic fertilizer pellets pressed from washed sheep wool, 8-10 mm, moisture <8%. N-P-K 9-0-2. Tested product is pure wool; a biochar + zeolite blend is a planned next stage, composition not yet measured.
- Process: collect and sort waste wool; wash in 0.5% soda solution at 60 C for 40 min; dry at 80 C; grind (6 mm sieve); pelletize at 120 C; package.
- Indicative price 400-600 KZT/kg. Rate 100-300 kg/ha (10-30 g per m2), mixed into soil ~10 cm.
- Kazakhstan: ~40 thousand t wool per year, ~70% unprocessed.
- 2025 school trial, IQanat High School, Burabay (tomato, one season, preliminary): yield equal to commercial fertilizer (6.71 vs 6.73 kg/m2); water-use efficiency 6.4 vs 5.1 kg/m3; +22% yield vs unfertilized plots without rain; soil kept 28-35% more moisture over 21 dry days; ~52% of N released in 90 days; N leaching 7 vs 22 kg/ha vs coated urea; no E. coli or Salmonella; no odor.
- "Absorbs water up to 20x its weight" is a producer claim, not yet measured by the project.
- Limits: heavy clay soils may waterlog; one-season data; no national standard or certificate yet; wool must be washed of veterinary residues.
- No public phone, address or certificate: inquiries go through the site form.`;

const LANG = { kz: "Kazakh (Cyrillic)", ru: "Russian", en: "English" };

export function detectLang(text = "") {
  if (/[әіңғүұқөһӘІҢҒҮҰҚӨҺ]/.test(text)) return "kz";
  if (/[а-яё]/i.test(text)) return "ru";
  return "en";
}

// messages: [{role:"user"|"assistant", content}], image: {mimeType, data(base64)} | undefined
export async function askGemini({ messages, lang = "kz", image, mode = "chat" }) {
  const KEY = Netlify.env.get("GEMINI_API_KEY");
  const MODEL = Netlify.env.get("GEMINI_MODEL") || "gemini-4-argon";
  if (!KEY) throw Object.assign(new Error("GEMINI_API_KEY is not set"), { status: 500 });
  const contents = (messages || []).slice(-8).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content ?? "").slice(0, 2000) }],
  }));
  while (contents.length && contents[0].role !== "user") contents.shift();
  if (!contents.length || contents[contents.length - 1].role !== "user") throw Object.assign(new Error("last message must be from the user"), { status: 400 });
  if (image?.data) {
    if (image.data.length > 5_500_000) throw Object.assign(new Error("image too large"), { status: 413 });
    contents[contents.length - 1].parts.push({ inline_data: { mime_type: image.mimeType || "image/jpeg", data: image.data } });
  }
  const system = `You are the BioQoi advisor. Answer in ${LANG[lang] || LANG.kz}, no markdown. ${mode === "plan" ? "Give a short numbered plan, at most 6 lines." : "Answer in 2-5 short plain sentences."} Use ONLY the facts below. If the answer is not there, say the project has no data and suggest the inquiry form on the website. Never promise guaranteed results or invent contacts, prices or certificates. Trial results are preliminary. A plant photo gets only a visual guess.\n\n${FACTS}`;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { temperature: 0.3, maxOutputTokens: mode === "plan" ? 700 : 400 },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j?.error?.message || `Gemini error ${r.status}`), { status: r.status === 429 ? 429 : 502 });
  return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
}

// Speech to text for Telegram voice messages (OGG/Opus). Returns the plain transcript.
export async function transcribeAudio({ data, mimeType = "audio/ogg" }) {
  const KEY = Netlify.env.get("GEMINI_API_KEY");
  const MODEL = Netlify.env.get("GEMINI_MODEL") || "gemini-4-argon";
  if (!KEY) throw Object.assign(new Error("GEMINI_API_KEY is not set"), { status: 500 });
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [
        { text: "Transcribe this voice message word for word in the language it is spoken (Kazakh, Russian or English). Write numbers as digits. Output only the transcript, nothing else. If there is no speech, output nothing." },
        { inline_data: { mime_type: mimeType, data } },
      ] }],
      generationConfig: { temperature: 0, maxOutputTokens: 400 },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j?.error?.message || `Gemini error ${r.status}`), { status: 502 });
  return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
}
