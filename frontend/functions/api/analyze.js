function detectGaps(business) {
  const gaps = [];
  if (!business.website) gaps.push("No website");
  if (!business.phone) gaps.push("No phone number listed");
  if (!business.email) gaps.push("No email address");
  if (!business.name) gaps.push("Business name missing");
  return gaps;
}

function fallbackAnalysis(gaps) {
  return {
    gaps,
    pitch_angle:
      gaps.length > 0
        ? `Help them fix their online presence: ${gaps.join(", ").toLowerCase()}.`
        : "This business has a complete presence.",
    priority: gaps.length >= 3 ? "high" : gaps.length === 2 ? "medium" : "low",
    score: Math.max(0, 100 - gaps.length * 25),
  };
}

function parseModelJson(rawText, gaps) {
  try {
    const parsed = JSON.parse(String(rawText || "").replace(/```json|```/g, "").trim());
    const score = Number(parsed.score);
    return {
      gaps: Array.isArray(parsed.gaps) ? parsed.gaps.filter((g) => typeof g === "string") : gaps,
      pitch_angle:
        typeof parsed.pitch_angle === "string" && parsed.pitch_angle.trim()
          ? parsed.pitch_angle
          : fallbackAnalysis(gaps).pitch_angle,
      priority: ["high", "medium", "low"].includes(parsed.priority)
        ? parsed.priority
        : fallbackAnalysis(gaps).priority,
      score: Number.isFinite(score)
        ? Math.min(100, Math.max(0, Math.round(score)))
        : fallbackAnalysis(gaps).score,
    };
  } catch {
    return fallbackAnalysis(gaps);
  }
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }
  const { name, phone, website, email } = body || {};
  if (!name && !phone && !website && !email) {
    return Response.json({ success: false, error: "No business data provided" }, { status: 400 });
  }
  const gaps = detectGaps({ name, phone, website, email });
  let analysis = fallbackAnalysis(gaps);

  if (gaps.length > 0 && env.GROQ_API_KEY) {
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
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.GROQ_MODEL || "llama-3.3-70b-versatile",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.3,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const data = await res.json();
        analysis = parseModelJson(data.choices?.[0]?.message?.content, gaps);
      }
    } catch {
      // Fall through to rule-based analysis.
    }
  }

  return Response.json({
    success: true,
    message: "Business analysis completed",
    ...analysis,
    pitchAngle: analysis.pitch_angle,
  });
}
