const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const rateLimit = require("express-rate-limit");
require("dotenv").config();

const multer = require("multer");
const { transcribeAudio } = require("./services/stt.service");

const connectDB = require("./config/db");
const Complaint = require("./models/Complaint");
const District = require("./models/District");
const { analyseComplaint } = require("./services/llm.service");
const { computePriority } = require("./services/priority.service");
const { answerQuestion } = require("./services/rag.service");

const app = express();

const PILOT_DISTRICTS = ["Ranchi", "Gumla", "Dumka", "Pakur", "Godda"];

// Needed so the rate limiter sees each visitor's real IP once hosted behind Render
app.set("trust proxy", 1);

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173").split(",");
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "20kb" }));

// Limits for the routes that spend Groq quota
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please try again in a few minutes." },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

app.get("/", (req, res) => {
  res.json({ message: "CivicPulse AI backend is running", status: "success" });
});

// ---------- Complaints ----------
app.post("/api/complaints", aiLimiter, async (req, res) => {
  try {
    const { text, district } = req.body;

    if (
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 1000 ||
      typeof district !== "string" ||
      !PILOT_DISTRICTS.includes(district.trim())
    ) {
      return res.status(400).json({
        error: "Valid complaint text (up to 1000 characters) and a pilot district are required",
      });
    }

    let analysis = {};
    try {
      const result = await analyseComplaint(text);
      analysis = {
        category: result.category,
        severity: result.severity,
        language: result.language,
        translatedText: result.translatedText,
        summary: result.summary,
      };
    } catch (err) {
      console.error("AI analysis failed:", err.message);
    }

    // Demo submissions are never marked synthetic and never affect the ranking
    const complaint = await Complaint.create({
      text: text.trim(),
      district: district.trim(),
      isSynthetic: false,
      ...analysis,
    });

    res.status(201).json(complaint);
  } catch (error) {
    console.error("Complaint saving failed:", error.message);
    res.status(500).json({ error: "Unable to save complaint" });
  }
});

app.get("/api/complaints", async (req, res) => {
  try {
    const complaints = await Complaint.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .select("district category severity language summary createdAt");
    res.json(complaints);
  } catch (error) {
    console.error("Complaint list failed:", error.message);
    res.status(500).json({ error: "Unable to load complaints" });
  }
});

app.get("/api/complaints/sample", async (req, res) => {
  try {
    const { district, category } = req.query;
    if (typeof district !== "string" || typeof category !== "string") {
      return res.status(400).json({ error: "district and category are required" });
    }
    const items = await Complaint.find({
      district,
      category,
      isSynthetic: true,
      intendedCategory: { $exists: true },
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .select("text translatedText summary severity language")
      .lean();
    res.json(items);
  } catch (error) {
    console.error("Sample complaints failed:", error.message);
    res.status(500).json({ error: "Unable to load complaints" });
  }
});

// ---------- AI analysis ----------
app.post("/api/ai/analyse", aiLimiter, async (req, res) => {
  try {
    const { text } = req.body;
    if (typeof text !== "string" || !text.trim() || text.length > 1000) {
      return res.status(400).json({ error: "Valid complaint text is required" });
    }
    const result = await analyseComplaint(text);
    res.json(result);
  } catch (error) {
    console.error("AI analysis failed:", error.message);
    res.status(500).json({ error: "Unable to analyse complaint" });
  }
});

app.post("/api/ai/transcribe", aiLimiter, (req, res) => {
  upload.single("audio")(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: "Send one audio file under 5 MB" });
    }
    try {
      const file = req.file;
      if (!file) return res.status(400).json({ error: "An audio file is required" });
      const okType = file.mimetype.startsWith("audio/") || file.mimetype.startsWith("video/webm");
      if (!okType) return res.status(400).json({ error: "Unsupported file type" });

      const lang = ["hi", "en"].includes(req.body.language) ? req.body.language : undefined;

      const text = await transcribeAudio({
        buffer: file.buffer,
        filename: file.originalname || "complaint.webm",
        mimetype: file.mimetype,
        language: lang,
      });

      if (!text) {
        return res.status(422).json({ error: "No speech was detected. Please try again." });
      }
      res.json({ text });
    } catch (error) {
      console.error("Transcription failed:", error.message);
      res.status(500).json({ error: "Unable to transcribe the audio" });
    }
  });
});

// ---------- Districts, priority, boundaries ----------
app.get("/api/districts", async (req, res) => {
  try {
    const districts = await District.find().sort({ district: 1 });
    res.json(districts);
  } catch (err) {
    console.error("Districts failed:", err.message);
    res.status(500).json({ error: "Unable to load districts" });
  }
});

app.get("/api/priority/rankings", async (req, res) => {
  try {
    const { category, gap, complaints, population } = req.query;
    const weights = {};
    for (const [key, val] of Object.entries({ gap, complaints, population })) {
      if (val !== undefined) {
        const num = Number(val);
        if (Number.isNaN(num) || num < 0) {
          return res.status(400).json({ error: `Invalid weight: ${key}` });
        }
        weights[key] = num;
      }
    }
    const result = await computePriority({ category: category || "Water Supply", weights });
    res.json(result);
  } catch (error) {
    console.error("Priority calculation failed:", error.message);
    res.status(error.status || 500).json({
      error: error.status ? error.message : "Unable to calculate priorities",
    });
  }
});

app.get("/api/boundaries", (req, res) => {
  const file = path.join(__dirname, "data", "jharkhand_pilot.geojson");
  fs.readFile(file, "utf8", (err, text) => {
    if (err) {
      console.error("Boundaries failed:", err.message);
      return res.status(500).json({ error: "Unable to load boundaries" });
    }
    res.type("application/json").send(text);
  });
});

// ---------- RAG assistant ----------
app.post("/api/rag/query", aiLimiter, async (req, res) => {
  try {
    const { question, district } = req.body;
    if (typeof question !== "string" || !question.trim() || question.length > 500) {
      return res.status(400).json({ error: "A question of up to 500 characters is required" });
    }
    if (district !== undefined && typeof district !== "string") {
      return res.status(400).json({ error: "district must be text" });
    }
    const result = await answerQuestion({ question: question.trim(), district });
    res.json(result);
  } catch (error) {
    console.error("RAG query failed:", error.message);
    res.status(500).json({ error: "Unable to answer the question" });
  }
});

// ---------- Start ----------
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Unable to start server.");
    process.exit(1);
  }
};

startServer();