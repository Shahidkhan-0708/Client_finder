require("dotenv").config();
const express = require("express");
const cors = require("cors");

const { connectMongoose } = require("./connections/m");
const logger = require("./middleware/logger");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const SearchStatic = require("./routes/search");
const AnalyzeStatic = require("./routes/analyze");

const app = express();
const port = Number(process.env.PORT) || 5000;

// Comma-separated list, e.g. CORS_ORIGINS=https://client-finder.vercel.app
// Defaults to local dev origins only; set the real frontend origin in production.
const corsOrigins = (process.env.CORS_ORIGINS ||
  "http://localhost:3000,http://localhost:3001")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || corsOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Origin not allowed by CORS"));
    },
  })
);
app.use(logger);
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));

// Basic per-IP rate limit for the API (in-memory; use a shared store if scaled out).
const rateLimitWindowMs = 60 * 1000;
const rateLimitMax = Number(process.env.RATE_LIMIT_PER_MINUTE) || 120;
const rateLimitHits = new Map();
app.use("/api", (req, res, next) => {
  const now = Date.now();
  const key = req.ip || "unknown";
  const hits = (rateLimitHits.get(key) || []).filter((t) => now - t < rateLimitWindowMs);
  if (hits.length >= rateLimitMax) {
    return res.status(429).json({ success: false, error: "Too many requests, try again shortly" });
  }
  hits.push(now);
  rateLimitHits.set(key, hits);
  return next();
});

app.get("/health", (req, res) => res.status(200).json({ success: true, status: "ok" }));
app.get("/api/health", (req, res) => res.status(200).json({ success: true, status: "ok" }));

app.use("/api", SearchStatic);
app.use("/api/analyze", AnalyzeStatic);
app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  // Database only logs searches; the API must stay up without it.
  connectMongoose(process.env.MONGO_URI).catch((err) =>
    console.error("MongoDB connection failed:", err.message)
  );
  app.listen(port, () => console.log(`Server listening on port ${port}`));
}

module.exports = app;
