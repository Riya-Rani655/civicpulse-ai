const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const Complaint = require("../models/Complaint");
const { analyseComplaint } = require("../services/llm.service");

const file = path.join(
  __dirname, "..", "..", "datasets", "processed", "synthetic_complaints.json"
);

// Optional: node scripts/importComplaints.js 10  -> only import 10 new ones
const limit = Number(process.argv[2]) || Infinity;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  const items = JSON.parse(fs.readFileSync(file, "utf8"));

  let saved = 0, skipped = 0, failed = 0, attempted = 0;

  for (const item of items) {
    if (attempted >= limit) break;

    const exists = await Complaint.exists({
      text: item.text,
      district: item.district,
    });
    if (exists) { skipped++; continue; }

    attempted++;
    try {
      const a = await analyseComplaint(item.text);
      await Complaint.create({
        text: item.text,
        district: item.district,
        isSynthetic: true,
        intendedCategory: item.intendedCategory,
        intendedLanguage: item.intendedLanguage,
        category: a.category,
        severity: a.severity,
        language: a.language,
        translatedText: a.translatedText,
        summary: a.summary,
      });
      saved++;
    } catch (err) {
      failed++;
      console.error("FAILED:", item.district, "-", err.message);
    }

    console.log(`saved ${saved} | skipped ${skipped} | failed ${failed}`);
    await sleep(2500);
  }

  await mongoose.disconnect();
  console.log(`Done. saved ${saved}, skipped ${skipped}, failed ${failed}`);
}

main().catch((err) => {
  console.error("Import failed:", err.message);
  process.exit(1);
});