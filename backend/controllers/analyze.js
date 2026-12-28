const { Groq } = require("groq-sdk");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

let groqClient = null;
function getGroqClient() {
  if (!process.env.GROQ_API_KEY) return null;
  if (!groqClient) {
    groqClient = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
  return groqClient;
}

function detectGaps(business) {
  const gaps = [];
  if (!business.website) gaps.push("No website");
  if (!business.phone) gaps.push("No phone number listed");
  if (!business.email) gaps.push("No email address");
  if (!business.name) gaps.push("Business name missing");
  return gaps;
}

function fallbackAnalysis(gaps) {
  const priority = gaps.length >= 3 ? "high" : gaps.length === 2 ? "medium" : "low";
  return {
    gaps,
    pitch_angle:
      gaps.length > 0
        ? `Help them fix their online presence: ${gaps.join(", ").toLowerCase()}.`
        : "This business has a complete presence.",
    priority,
    // Presence score: 100 = complete presence, lower = more gaps.
    score: Math.max(0, 100 - gaps.length * 25),
  };
}

function parseModelJson(rawText, gaps) {
  try {
    const cleaned = String(rawText || "")
      .replace(/```json|```/g, "")
      .trim();
    const parsed = JSON.parse(cleaned);
    const priority = ["high", "medium", "low"].includes(parsed.priority)
      ? parsed.priority
      : fallbackAnalysis(gaps).priority;
    const score = Number(parsed.score);
    return {
      gaps: Array.isArray(parsed.gaps)
        ? parsed.gaps.filter((g) => typeof g === "string")
        : gaps,
      pitch_angle:
        typeof parsed.pitch_angle === "string" && parsed.pitch_angle.trim()
          ? parsed.pitch_angle
          : fallbackAnalysis(gaps).pitch_angle,
      priority,
      score: Number.isFinite(score)
        ? Math.min(100, Math.max(0, Math.round(score)))
        : fallbackAnalysis(gaps).score,
    };
  } catch {
    return fallbackAnalysis(gaps);
  }
}

const analyzeGaps = asyncHandler(async (req, res) => {
  const { name, phone, website, email } = req.body || {};
  const gaps = detectGaps({ name, phone, website, email });

  if (gaps.length === 0) {
    const analysis = fallbackAnalysis(gaps);
    return sendSuccess(res, 200, "Business analysis completed", {
      ...analysis,
      pitchAngle: analysis.pitch_angle,
      score: 100,
    });
  }

  const groq = getGroqClient();
  if (!groq) {
    const analysis = fallbackAnalysis(gaps);
    return sendSuccess(res, 200, "Business analysis completed", {
      ...analysis,
      pitchAngle: analysis.pitch_angle,
    });
  }

  const prompt = `You are a B2B sales assistant identifying digital marketing opportunities.
Business Info:
Name: ${name || "Unknown"}
Phone: ${phone || "Not listed"}
Website: ${website || "Not listed"}
Email: ${email || "Not listed"}
Identified Gaps: ${gaps.join(", ")}

Respond ONLY in this exact JSON format (no markdown, no extra text):
{
  "gaps": ["gap1", "gap2"],
  "pitch_angle": "One sentence pitch to sell them your service",
  "priority": "high | medium | low",
  "score": <number 0-100, where 100 means complete online presence>
}`;

  let analysis;
  try {
    const result = await groq.chat.completions.create(
      {
        model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
      },
      { timeout: 15000 }
    );
    analysis = parseModelJson(result.choices?.[0]?.message?.content, gaps);
  } catch (err) {
    console.error("Groq analysis failed, using fallback:", err.message);
    analysis = fallbackAnalysis(gaps);
  }

  return sendSuccess(res, 200, "Business analysis completed", {
    ...analysis,
    pitchAngle: analysis.pitch_angle,
  });
});

module.exports = { analyzeGaps, detectGaps, parseModelJson };
