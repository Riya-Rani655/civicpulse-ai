const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const KnowledgeChunk = require("../models/KnowledgeChunk");

const file = path.join(
  __dirname, "..", "..", "datasets", "processed", "knowledge_chunks.json"
);

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  const chunks = JSON.parse(fs.readFileSync(file, "utf8"));

  await KnowledgeChunk.deleteMany({});
  await KnowledgeChunk.insertMany(chunks);
  await KnowledgeChunk.syncIndexes();

  console.log(`Imported ${chunks.length} chunks.`);
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error("Import failed:", e.message);
  process.exit(1);
});