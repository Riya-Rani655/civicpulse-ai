const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const Complaint = require("../models/Complaint");

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);

  const items = await Complaint.find({
    isSynthetic: true,
    intendedCategory: { $exists: true },
  }).lean();

  let match = 0;
  const confusion = {};
  const byCategory = {};
  const severity = { Low: 0, Medium: 0, High: 0 };
  const mismatches = [];

  for (const c of items) {
    const ok = c.category === c.intendedCategory;
    if (ok) match++;
    else mismatches.push(c);

    byCategory[c.intendedCategory] = byCategory[c.intendedCategory] || { total: 0, match: 0 };
    byCategory[c.intendedCategory].total++;
    if (ok) byCategory[c.intendedCategory].match++;

    const key = `${c.intendedCategory} -> ${c.category}`;
    confusion[key] = (confusion[key] || 0) + 1;

    if (severity[c.severity] !== undefined) severity[c.severity]++;
  }

  console.log(`\nTotal analysed: ${items.length}`);
  console.log(`Agreement: ${match}/${items.length} = ${((match / items.length) * 100).toFixed(1)}%\n`);

  console.log("Per intended category:");
  for (const [cat, v] of Object.entries(byCategory)) {
    console.log(`  ${cat}: ${v.match}/${v.total}`);
  }

  console.log("\nPairs (intended -> predicted):");
  for (const [k, v] of Object.entries(confusion).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${k}: ${v}`);
  }

  console.log("\nSeverity spread:", severity);

  console.log("\nFirst 8 mismatches:");
  mismatches.slice(0, 8).forEach((m) =>
    console.log(`  [${m.intendedCategory} -> ${m.category}] ${m.text}`)
  );

  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});