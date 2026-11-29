const mongoose = require("mongoose");

const districtSchema = new mongoose.Schema(
  {
    district: { type: String, required: true, unique: true },
    state: { type: String, default: "Jharkhand" },
    population: { type: Number, default: null },
    households: { type: Number, default: null },
    tapCoveragePct: { type: Number, default: null },
    unconnectedHabitations: { type: Number, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("District", districtSchema);