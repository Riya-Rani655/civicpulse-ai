const Groq = require("groq-sdk");
const KnowledgeChunk = require("../models/KnowledgeChunk");
const { computePriority } = require("./priority.service");

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

async function retrieve(question, limit = 5) {
  return KnowledgeChunk.find(
    { $text: { $search: question } },
    { score: { $meta: "textScore" }, source: 1, page: 1, pageEnd: 1, text: 1 }
  )
    .sort({ score: { $meta: "textScore" } })
    .limit(limit)
    .lean();
}

const pages = (c) => (c.pageEnd && c.pageEnd !== c.page ? `${c.page}-${c.pageEnd}` : `${c.page}`);

async function answerQuestion({ question, district }) {
  const chunks = await retrieve(question);

  let districtData = null;
  if (district) {
    const rankings = await computePriority({});
    districtData = rankings.find((r) => r.district === district) || null;
  }

  if (chunks.length === 0) {
    return {
      answer: "The loaded documents do not appear to contain anything relevant to this question.",
      citations: [],
      districtData,
    };
  }

  const passages = chunks
    .map((c, i) => `[S${i + 1}] (${c.source}, pages ${pages(c)})\n${c.text}`)
    .join("\n\n");

  const dataBlock = districtData
    ? `District data (verified, from the platform; do not recalculate):\n` +
      `District: ${districtData.district}\n` +
      `Rural households with tap connection: ${districtData.evidence.tapCoveragePct}%\n` +
      `Priority score for water supply: ${districtData.score}\n\n`
    : "";

  const completion = await groq.chat.completions.create({
    model: MODEL,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You help government officials understand rural drinking-water programmes. " +
          "Answer using ONLY the numbered source passages provided, plus the district data block if given. " +
          "Cite passages inline like [S1]. If the passages do not contain the answer, say clearly that the " +
          "provided documents do not cover it; do not fill the gap from general knowledge. " +
          "Do not state eligibility rules, budgets or numbers unless they appear in the passages. " +
          "Do not calculate numbers yourself. Some passages contain text-extraction glitches; read past them. " +
          'Reply with JSON only: {"answer": string, "usedSources": [numbers]}',
      },
      {
        role: "user",
        content: `${dataBlock}Question: ${question}\n\nSource passages:\n${passages}`,
      },
    ],
  });

  const parsed = JSON.parse(completion.choices[0].message.content);

  const ids = Array.isArray(parsed.usedSources) ? parsed.usedSources : [];
  const citations = [...new Set(ids)]
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= chunks.length)
    .map((n) => {
      const c = chunks[n - 1];
      return {
        id: `S${n}`,
        source: c.source,
        pages: pages(c),
        excerpt: c.text.slice(0, 300),
      };
    });

  return { answer: String(parsed.answer || ""), citations, districtData };
}

module.exports = { answerQuestion };