const mongoose = require("mongoose");
const { fetchFromOverPass } = require("../overpass/api");
const Search = require("../models/s");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

const handleSearch = asyncHandler(async (req, res) => {
  const { city, type } = req.query;
  const businesses = await fetchFromOverPass({ city, businessType: type });

  // Best-effort logging only; a database outage must not break search.
  if (mongoose.connection.readyState === 1) {
    Search.create({ city, businessType: type }).catch((err) =>
      console.error("Failed to log search:", err.message)
    );
  }

  return sendSuccess(res, 200, "Businesses fetched successfully", { businesses });
});

module.exports = { handleSearch };
