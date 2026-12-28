const AppError = require("../utils/AppError");

const ALLOWED_BUSINESS_TYPES = new Set([
  "restaurant", "cafe", "hotel", "gym", "salon", "dentist",
  "clinic", "pharmacy", "bakery", "spa", "hospital",
]);

function validateSearchInput(city, businessType) {
  const cleanCity = String(city || "").trim();
  const cleanType = String(businessType || "").trim().toLowerCase();
  const hasForbiddenChar = [...cleanCity].some((ch) => '"\\;{}[]<>\n\r'.includes(ch));
  if (cleanCity.length < 2 || cleanCity.length > 80 || hasForbiddenChar) {
    throw new AppError("Invalid city", 400);
  }
  if (!ALLOWED_BUSINESS_TYPES.has(cleanType)) {
    throw new AppError("Unsupported business type", 400);
  }
  return { city: cleanCity, businessType: cleanType };
}

async function fetchFromOverPass({ city, businessType }) {
  const input = validateSearchInput(city, businessType);
  const overpassQuery = `[out:json][timeout:25];\narea[name="${input.city}"]->.a;\nnode(area.a)["amenity"="${input.businessType}"];\nout body;`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let res;
  try {
    res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "ClientFinder/1.0",
      },
      body: new URLSearchParams({ data: overpassQuery }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === "AbortError") throw new AppError("Business search timed out, try again", 504);
    throw new AppError("Business search service unavailable", 502);
  } finally {
    clearTimeout(timeout);
  }

  const text = await res.text();
  if (!res.ok) throw new AppError("Business search service unavailable", 502);

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AppError("Business search returned an invalid response", 502);
  }

  if (!Array.isArray(data.elements) || data.elements.length === 0) return [];
  return data.elements
    .filter((ele) => ele.tags?.name)
    .map((ele) => ({
      name: ele.tags?.name || null,
      phone: ele.tags?.phone || null,
      website: ele.tags?.website || null,
      email: ele.tags?.email || null,
      lat: ele.lat,
      lon: ele.lon,
    }));
}

module.exports = { fetchFromOverPass, validateSearchInput };
