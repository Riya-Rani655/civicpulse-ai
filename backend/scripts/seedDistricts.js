const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const District = require("../models/District");

const csvPath = path.join(
  __dirname, "..", "..", "datasets", "processed", "districts.csv"
);

const toNumber = (v) => (v === undefined || v.trim() === "" ? null : Number(v));

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);

  const lines = fs.readFileSync(csvPath, "utf8").trim().split(/\r?\n/);
  const rows = lines.slice(1).map((line) => line.split(","));

  for (const [district, population, households, tap, unconnected] of rows) {
    await District.findOneAndUpdate(
      { district: district.trim() },
      {
        district: district.trim(),
        population: toNumber(population),
        households: toNumber(households),
        tapCoveragePct: toNumber(tap),
        unconnectedHabitations: toNumber(unconnected),
      },
      { upsert: true, new: true }
    );
    console.log("Saved:", district.trim());
  }

  await mongoose.disconnect();
  console.log("Done.");
}

seed().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});