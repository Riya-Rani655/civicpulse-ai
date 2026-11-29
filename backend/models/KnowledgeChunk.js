const mongoose = require("mongoose");

const knowledgeChunkSchema = new mongoose.Schema({
  source: { type: String, required: true },
  page: Number,
  pageEnd: Number,
  chunkIndex: Number,
  text: { type: String, required: true },
});

knowledgeChunkSchema.index({ text: "text" });

module.exports = mongoose.model("KnowledgeChunk", knowledgeChunkSchema);