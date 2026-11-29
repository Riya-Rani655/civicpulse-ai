const fs = require("fs");
const path = require("path");

const input = path.join(__dirname, "..", "..", "datasets", "raw", "boundaries", "jharkhand.geojson");
const output = path.join(__dirname, "..", "..", "datasets", "processed", "jharkhand_pilot.geojson");

const KEEP = ["Ranchi", "Gumla", "Dumka", "Pakur", "Godda"];

// Round coordinates to 4 decimals (about 10 m) to keep the file small
const round = (c) =>
  Array.isArray(c[0]) ? c.map(round) : c.map((n) => Number(n.toFixed(4)));

const data = JSON.parse(fs.readFileSync(input, "utf8"));

const features = data.features
  .filter((f) => KEEP.includes(f.properties.district))
  .map((f) => ({
    type: "Feature",
    properties: { district: f.properties.district, state: f.properties.st_nm },
    geometry: { type: f.geometry.type, coordinates: round(f.geometry.coordinates) },
  }));

if (features.length !== KEEP.length) {
  console.error(`Expected ${KEEP.length} districts, found ${features.length}. Nothing written.`);
  process.exit(1);
}

fs.writeFileSync(output, JSON.stringify({ type: "FeatureCollection", features }), "utf8");
console.log(`Wrote ${features.length} districts to ${output}`);
console.log(`Size: ${(fs.statSync(output).size / 1024).toFixed(0)} KB`);