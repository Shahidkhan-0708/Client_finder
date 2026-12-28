const mongoose = require("mongoose");

async function connectMongoose(url) {
  if (!url) {
    console.warn("MONGO_URI is not set; continuing without database (search logging disabled)");
    return false;
  }
  try {
    await mongoose.connect(url, { serverSelectionTimeoutMS: 5000 });
    console.log("MongoDB connected");
    return true;
  } catch (err) {
    // Do not exit: search/analyze do not need the database to serve requests.
    console.error("MongoDB connection failed:", err.message);
    return false;
  }
}

module.exports = { connectMongoose };
