const ALLOWED_BUSINESS_TYPES = new Set([
  "restaurant", "cafe", "hotel", "gym", "salon", "dentist",
  "clinic", "pharmacy", "bakery", "spa", "hospital",
]);

function error(message, status) {
  return Response.json({ success: false, error: message }, { status });
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const city = String(url.searchParams.get("city") || "").trim();
  const type = String(url.searchParams.get("type") || "").trim().toLowerCase();
  const hasForbiddenChar = [...city].some((ch) => '"\\;{}[]<>\n\r'.includes(ch));
  if (city.length < 2 || city.length > 80 || hasForbiddenChar) {
    return error("Invalid city", 400);
  }
  if (!ALLOWED_BUSINESS_TYPES.has(type)) {
    return error("Unsupported business type", 400);
  }

  const overpassQuery = `[out:json][timeout:25];\narea[name="${city}"]->.a;\nnode(area.a)["amenity"="${type}"];\nout body;`;
  let res;
  try {
    res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "ClientFinder/1.0",
      },
      body: new URLSearchParams({ data: overpassQuery }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return error("Business search timed out, try again", 504);
    }
    return error("Business search service unavailable", 502);
  }
  if (!res.ok) return error("Business search service unavailable", 502);

  let data;
  try {
    data = await res.json();
  } catch {
    return error("Business search returned an invalid response", 502);
  }
  const businesses = Array.isArray(data.elements)
    ? data.elements
        .filter((ele) => ele.tags?.name)
        .map((ele) => ({
          name: ele.tags?.name || null,
          phone: ele.tags?.phone || null,
          website: ele.tags?.website || null,
          email: ele.tags?.email || null,
          lat: ele.lat,
          lon: ele.lon,
        }))
    : [];
  return Response.json({
    success: true,
    message: "Businesses fetched successfully",
    businesses,
  });
}
