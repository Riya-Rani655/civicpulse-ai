const Groq = require("groq-sdk");

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const STT_MODEL = process.env.GROQ_STT_MODEL || "whisper-large-v3";

async function transcribeAudio({ buffer, filename, mimetype, language }) {
  const file = new File([buffer], filename, { type: mimetype });

  const params = {
    file,
    model: STT_MODEL,
    response_format: "json",
    temperature: 0,
  };
  if (language) params.language = language;

  const result = await groq.audio.transcriptions.create(params);
  return (result.text || "").trim();
}

module.exports = { transcribeAudio };