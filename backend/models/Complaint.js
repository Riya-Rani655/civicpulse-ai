const mongoose = require("mongoose");

const complaintSchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    district: { type: String, required: true },
    category: { type: String, default: "Unclassified" },
    severity: { type: String, default: "Medium" },
    language: { type: String, default: "en" },
    translatedText: { type: String },
    summary: { type: String },
    intendedCategory: { type: String },
    intendedLanguage: { type: String },
    isSynthetic: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Complaint", complaintSchema);