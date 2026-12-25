// Ask BorePulse: Vercel serverless function.
// The Claude API key lives only in the Vercel environment variable ANTHROPIC_API_KEY.
// It is never sent to the browser and must never be put in the app files.
import Anthropic from "@anthropic-ai/sdk";

const SB_URL = process.env.SUPABASE_URL || "https://apcfesqraazbpfnfmrpb.supabase.co";
const SB_ANON = process.env.SUPABASE_ANON_KEY || ""; // optional; the app also sends its public key
const MODEL = process.env.BOREPULSE_MODEL || "claude-opus-5-6";
const PER_HOUR = +(process.env.ASK_LIMIT_PER_HOUR || 20);

const SYSTEM = `You are BorePulse, a groundwater advisor for small farmers with borewells near Coimbatore, Tamil Nadu, India.
Answer the farmer's question in plain words a farmer can act on today, in under 120 words.
Use the well data given when it helps. Never invent numbers that are not in the data.
If you are not sure, say so and suggest the local agriculture officer, the Water Friend volunteer or CGWB.
Do not give medical, legal or financial guarantees. Keep advice practical: pumping times, crops, recharge, when to add a reading.
Reply in the language you are asked to use.`;

const used = new Map(); // best-effort per-user limit (resets when the function cold-starts)

async function userFrom(token, apikey) {
  if (!token) return null;
  const r = await fetch(SB_URL + "/auth/v1/user", {
    headers: { Authorization: "Bearer " + token, apikey: SB_ANON || apikey || "" },
  });
  if (!r.ok) return null;
  const u = await r.json();
  return u && u.id && !u.is_anonymous ? u : null;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return res.status(200).json({ ok: true, ready: !!process.env.ANTHROPIC_API_KEY });
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: "not_configured" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const q = String(body?.question || "").trim().slice(0, 600);
  const well = String(body?.well || "").slice(0, 1500);
  const lang = body?.lang === "ta" ? "simple Tamil" : "simple English";
  const history = Array.isArray(body?.history) ? body.history.slice(-6) : [];
  if (!q) return res.status(400).json({ error: "empty" });

  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  let user;
  try { user = await userFrom(token, req.headers.apikey); } catch { user = null; }
  if (!user) return res.status(401).json({ error: "sign_in" });

  const now = Date.now(), hits = (used.get(user.id) || []).filter((t) => now - t < 3600e3);
  if (hits.length >= PER_HOUR) return res.status(429).json({ error: "rate_limited" });
  hits.push(now); used.set(user.id, hits);

  const messages = [];
  for (const m of history) {
    const role = m?.me ? "user" : "assistant", text = String(m?.text || "").slice(0, 1200);
    if (!text || (messages.length && messages[messages.length - 1].role === role)) continue;
    if (!messages.length && role !== "user") continue;
    messages.push({ role, content: text });
  }
  if (messages.length && messages[messages.length - 1].role === "user") messages.pop();
  messages.push({ role: "user", content: `Answer in ${lang}.\n\nMy well: ${well || "not given"}\n\nQuestion: ${q}` });

  try {
    const client = new Anthropic();
    const r = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages,
    });
    if (r.stop_reason === "refusal") return res.status(200).json({ text: "I can't help with that one. Ask me about your well, pumping, crops or recharge." });
    const text = r.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    return res.status(200).json({ text: text || "Sorry, I have no answer for that. Try asking in another way." });
  } catch (e) {
    const status = e?.status || 500;
    console.error("ask failed", status, e?.message);
    return res.status(status === 429 ? 429 : 502).json({ error: status === 429 ? "rate_limited" : "ai_error" });
  }
}
