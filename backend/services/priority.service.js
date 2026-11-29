const Complaint = require("../models/Complaint");
const District = require("../models/District");

const scale = (values) => {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return values.map((v) => (max === min ? 0 : ((v - min) / (max - min)) * 100));
};

async function computePriority({ category = "Water Supply", weights = {} } = {}) {
  const w = { gap: 0.5, complaints: 0.3, population: 0.2, ...weights };
  const sum = w.gap + w.complaints + w.population;
  if (sum <= 0) {
    const err = new Error("At least one weight must be greater than zero");
    err.status = 400;
    throw err;
  }

  const n = { gap: w.gap / sum, complaints: w.complaints / sum, population: w.population / sum };

  const districts = await District.find().lean();
  const counts = await Complaint.aggregate([
    {
      $match: {
        category,
        isSynthetic: true,
        intendedCategory: { $exists: true },
      },
    },
    { $group: { _id: "$district", count: { $sum: 1 } } },
  ]);
  const countMap = Object.fromEntries(counts.map((c) => [c._id, c.count]));

  const rows = districts.map((d) => ({
    district: d.district,
    population: d.population,
    tapCoveragePct: d.tapCoveragePct,
    complaintCount: countMap[d.district] || 0,
    gapRaw: d.tapCoveragePct == null ? 0 : 100 - d.tapCoveragePct,
    intensityRaw: d.population ? ((countMap[d.district] || 0) / d.population) * 100000 : 0,
    popRaw: d.population || 0,
  }));

  const gap = scale(rows.map((r) => r.gapRaw));
  const intensity = scale(rows.map((r) => r.intensityRaw));
  const pop = scale(rows.map((r) => r.popRaw));

  return rows
    .map((r, i) => ({
      district: r.district,
      category,
      score: Number((gap[i] * n.gap + intensity[i] * n.complaints + pop[i] * n.population).toFixed(1)),
      components: {
        infrastructureGap: Number(gap[i].toFixed(1)),
        complaintIntensity: Number(intensity[i].toFixed(1)),
        populationScale: Number(pop[i].toFixed(1)),
      },
      evidence: {
        complaintCount: r.complaintCount,
        tapCoveragePct: r.tapCoveragePct,
        population: r.population,
      },
      weightsUsed: n,
    }))
    .sort((a, b) => b.score - a.score);
}

module.exports = { computePriority };