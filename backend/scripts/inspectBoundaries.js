const fs = require("fs");

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/inspectBoundaries.js <path-to-geojson>");
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(file, "utf8"));

console.log("File type:", data.type);
if (data.type !== "FeatureCollection") {
  console.log("This is not a plain GeoJSON FeatureCollection. Tell me the type shown above.");
  process.exit(0);
}

console.log("Number of features:", data.features.length);
const first = data.features[0];
console.log("Property names:", Object.keys(first.properties));
console.log("First feature geometry type:", first.geometry && first.geometry.type);

const targets = ["ranchi", "gumla", "dumka", "pakur", "pakaur", "pakud", "godda"];
const found = data.features.filter((f) =>
  Object.values(f.properties).some(
    (v) => typeof v === "string" && targets.includes(v.trim().toLowerCase())
  )
);

console.log(`\nFeatures matching your districts: ${found.length}`);
found.forEach((f) => console.log(JSON.stringify(f.properties)));