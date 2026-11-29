const Groq = require("groq-sdk");

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const CATEGORIES = ["Water Supply", "Roads", "Healthcare", "Education", "Other"];
const SEVERITIES = ["Low", "Medium", "High"];
const LANGUAGES = ["hi", "en", "hinglish"];

async function analyseComplaint(text) {
  const completion = await groq.chat.completions.create({
    model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "You analyse citizen complaints in Hindi, English or Hinglish. " +
          "Reply with JSON only, with exactly these keys: " +
          '"language" (hi, en or hinglish), ' +
          `"category" (one of: ${CATEGORIES.join(", ")}), ` +
          `"severity" (one of: ${SEVERITIES.join(", ")}), ` +
          '"translatedText" (the complaint in English), ' +
          '"summary" (one short English sentence). ' +
          "Do not invent facts that are not in the complaint.",
      },
      { role: "user", content: text },
    ],
  });

  const rawContent = completion.choices[0]?.message?.content || "";
  const result = JSON.parse(rawContent);

  if (!LANGUAGES.includes(result.language)) result.language = "en";
  if (!CATEGORIES.includes(result.category)) result.category = "Other";
  if (!SEVERITIES.includes(result.severity)) result.severity = "Medium";

  return result;
}

module.exports = { analyseComplaint };