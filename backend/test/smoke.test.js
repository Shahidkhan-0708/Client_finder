const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
delete process.env.MONGO_URI;
delete process.env.GROQ_API_KEY;

const app = require("../index");
const { validateSearchInput } = require("../overpass/api");
const { parseModelJson } = require("../controllers/analyze");

let server;
let base;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test("health route responds", async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, "ok");
});

test("search validation rejects injection-shaped input", async () => {
  const res = await fetch(
    `${base}/api/search?city=${encodeURIComponent('x"];out;')}&type=restaurant`
  );
  assert.equal(res.status, 400);
});

test("search validation rejects unsupported type", () => {
  assert.throws(() => validateSearchInput("Madanapalle", "spaceship"), /Unsupported/);
});

test("analyze works without Groq key (fallback)", async () => {
  const res = await fetch(`${base}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Test Cafe" }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.gaps) && body.gaps.length > 0);
  assert.ok(body.pitchAngle);
});

test("model JSON parse guard falls back on garbage", () => {
  const analysis = parseModelJson("not json at all", ["No website"]);
  assert.deepEqual(analysis.gaps, ["No website"]);
  assert.ok(analysis.score >= 0 && analysis.score <= 100);
});
