const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const Groq = require("groq-sdk");

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

const DISTRICTS = ["Ranchi", "Gumla", "Dumka", "Pakur", "Godda"];
const CATEGORIES = ["Water Supply", "Roads", "Healthcare", "Education"];
const PER_BATCH = 15;

const outPath = path.join(
  __dirname,
  "..",
  "..",
  "datasets",
  "processed",
  "synthetic_complaints.json"
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function generate(district, category) {
  const completion = await groq.chat.completions.create({
    model: MODEL,
    temperature: 1,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You write realistic, short citizen complaints for testing a software system. " +
          "Reply with valid JSON only.",
      },
      {
        role: "user",
        content:
          `Write ${PER_BATCH} different complaints from rural residents of ${district} district, Jharkhand, about: ${category}. ` +
          "Use this mix: 5 in Hindi (Devanagari script), 5 in Hinglish (Hindi in Roman script), 5 in simple English. " +
          "Vary the length. Make a few vague and a few detailed. You may invent village names, but do not name real officials. " +
          'Return JSON exactly like: {"complaints":[{"text":"...","language":"hi|hinglish|en"}]}',
      },
    ],
  });

  const data = JSON.parse(completion.choices[0].message.content);
  return (data.complaints || []).filter((c) => c.text && c.text.trim());
}

async function main() {
  const all = [];

  for (const district of DISTRICTS) {
    for (const category of CATEGORIES) {
      try {
        const items = await generate(district, category);
        for (const item of items) {
          all.push({
            text: item.text.trim(),
            district,
            intendedCategory: category,
            intendedLanguage: item.language,
            isSynthetic: true,
          });
        }
        console.log(`${district} / ${category}: ${items.length}`);
      } catch (err) {
        console.error(`FAILED ${district} / ${category}:`, err.message);
      }
      await sleep(1500);
    }
  }

  fs.writeFileSync(outPath, JSON.stringify(all, null, 2), "utf8");
  console.log(`Saved ${all.length} complaints to ${outPath}`);
}

main();