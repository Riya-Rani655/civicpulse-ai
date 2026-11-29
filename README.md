# CivicPulse AI

**Where should water supply work start first?** CivicPulse AI ranks five pilot districts of Jharkhand using real tap-connection data and citizen complaints, shows the ranking on a map, and explains every score.

It is a decision-support tool for district officials. It combines three things in one dashboard:

1. **Citizen complaint intake** in Hindi, Hinglish or English, by text or by voice. Each complaint is analysed by an AI model (category, severity, English translation, summary) and saved.
2. **A transparent priority ranking** built from public data. The AI never produces the numbers; the score is an ordinary weighted formula that officials can re-weight with sliders.
3. **A scheme-document assistant** that answers questions only from loaded Jal Jeevan Mission documents, cites the document and page, and says so when the documents do not contain the answer.

The project responds to the problem statement *AI for Digital Public Infrastructure & Governance* (HackQuest: Code for Communities 2.0), and is being extended as a final-year major project.

Add a screenshot after you take one:
![Dashboard](docs/screenshots/dashboard.jpeg)


**Live demo:** _not deployed yet_ (add the link here after deployment)

---

## Scope and limitations

The current version covers a five-district pilot. Please read these notes before relying on any number.

- **The complaints in the ranking are synthetic.** About 300 test complaints (15 per district per category) were generated with an AI model, then analysed by the pipeline. They are spread evenly, so complaint volume does not distinguish districts. The ranking is driven mainly by **real Jal Jeevan Mission tap-coverage data**.
- **Only water supply is scored,** because it is the only category with a real infrastructure indicator in the current data.
- **Scores are relative.** They rank these five districts against each other and are not absolute measures of need. A district scoring 0 on one component is simply the best of the five, not free of problems.
- **Road-connectivity data (PMGSY) was not collected.** The portal did not return district-wise data when it was tried (17 Nov 2026), so the column is left empty rather than invented.
- **Census 2011 is old.** It is used for population only.
- **There is no login.** Access is limited only by rate limits and a restricted CORS setting.
- **Complaint text and recorded audio are sent to Groq's API** for analysis and transcription. Audio is not stored by this application. Do not enter personal information.

---

## Features

| Area | What it does |
|---|---|
| Complaint intake | Type or record a complaint. Speech is transcribed with Whisper (via Groq) and shown in an editable box before saving. |
| AI analysis | Returns category, severity, detected language, English translation and a one-line summary. Output is checked against allowed values before it is saved. |
| Priority ranking | Weighted score per district. Weights are adjustable in the dashboard. |
| Map | District boundaries coloured by score, labelled with name and score. |
| Evidence panel | Shows how each component adds up to the score, the real data behind it, and example complaints with translations. |
| Document assistant | Retrieves passages from loaded PDFs, answers with Groq using only those passages, and shows the source file and pages. |
| Safeguards | Rate limits on AI routes, request size limits, input validation, generic error messages. |

---

## How the priority score works

The current score is for **water supply**. Each component is scaled to 0–100 **across the five pilot districts** (min–max), then combined:

```
score = 0.5 × water supply gap + 0.3 × complaint intensity + 0.2 × district size
```

| Component | Calculation | Default weight |
|---|---|---|
| Water supply gap | 100 − % of rural households with a tap connection (Jal Jeevan Mission) | 50% |
| Complaint intensity | Water-supply complaints per 100,000 people | 30% |
| District size | Population (Census 2011), used as a scale factor | 20% |

The weights are starting assumptions, not validated values. The API accepts them as query parameters (`gap`, `complaints`, `population`), which is what the dashboard sliders use. Only the generated test complaints are counted; complaints submitted through the demo form never change the ranking.

---

## Architecture

```
React dashboard (Vite, react-leaflet)
        |
        v
Express API  ---- rate limiting, validation, CORS
   |        |            |
   |        |            +--> Groq: complaint analysis, Whisper transcription, answer generation
   |        |
   |        +--> MongoDB Atlas: complaints, districts, document chunks (text index)
   |
   +--> Priority service (plain JavaScript, no AI)
```

The AI model **explains and extracts**; the priority service **calculates**. Numbers shown to officials come from the database and the scoring code, never from the model.

---

## Tech stack

- **Frontend:** React 19 with Vite, react-leaflet, plain CSS
- **Backend:** Node.js (v20 or later), Express, Mongoose, express-rate-limit, multer
- **Database:** MongoDB Atlas
- **AI:** Groq API (complaint analysis and answers: `openai/gpt-oss-120b` by default; speech-to-text: `whisper-large-v3` by default). Model names are set in environment variables because providers retire models.
- **Data preparation:** Python 3 (`pypdf`) and Node scripts

---

## Data sources

| Data | Source | Used for | Notes |
|---|---|---|---|
| Population, households | Census of India 2011, Table A-1 (villages, towns, households, population and area) | Population per district | Data is from 2011. |
| Tap-water coverage | Jal Jeevan Mission dashboard (ejalshakti.gov.in/jjmreport), Households view, Jharkhand district-wise table | Water supply gap | Data as on 16 Nov 2026. Percentage is of **rural** households only. |
| District boundaries | GitHub repository `udit-001/india-maps-data`, `geojson/states/jharkhand.geojson` (year tag `2011_c`) | Map | For visualisation only. The repository has no clear licence declaration; original attribution is unverified. |
| Scheme documents | `JJM_booklet_en.pdf` and `WQMS-Framework.pdf` (official Jal Jeevan Mission publications; add title, issuer and year here) | Document assistant | 186 pages extracted, merged to 95 unique pages, split into 416 chunks. |
| Complaints | Generated with an AI model | Pipeline demonstration | Marked `isSynthetic: true`. |

Source details, access dates and caveats are logged in `datasets/raw/SOURCES.txt`.

---

## Evaluation so far

| Test | Result | How to read it |
|---|---|---|
| Category agreement on 300 synthetic complaints | 293 of 300 (97.7%) | Agreement with the category the generator was asked to write about. Most disagreements were complaints that span two topics (for example, a road that blocks ambulances). This is **not** accuracy on real citizen data. |
| Severity | 150 Medium, 150 High, 0 Low | Severity does not separate complaints well, so it is not used in the ranking. |
| Language label | Hinglish is often labelled `hi` | Translations are correct, but do not rely on the language field. |
| Document assistant | Answers a role question with citations; declines a question about a budget the documents do not contain | Tested manually on a few questions. No formal retrieval evaluation yet. |

A human-labelled test set, speech-recognition error rates and retrieval evaluation are planned (see below).

---

## Getting started

### Prerequisites

- Node.js 20 or later
- Python 3 (only for rebuilding the document knowledge base)
- A MongoDB Atlas cluster (the free tier works)
- A Groq API key (console.groq.com)

### 1. Install

```bash
cd backend
npm install

cd ../frontend
npm install
```

### 2. Configure environment variables

Create `backend/.env` (never commit this file):

```
PORT=5000
MONGODB_URI=your_mongodb_connection_string
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
GROQ_STT_MODEL=whisper-large-v3
CLIENT_URL=http://localhost:5173
```

`GROQ_MODEL`, `GROQ_STT_MODEL` and `CLIENT_URL` are optional; the values above are the defaults. For a deployed frontend, create `frontend/.env` with:

```
VITE_API_URL=https://your-backend-address
```

### 3. Load the data

Run from the `backend` folder:

```bash
node scripts/seedDistricts.js          # district data from datasets/processed/districts.csv
node scripts/importComplaints.js       # analyses and imports datasets/processed/synthetic_complaints.json
node scripts/importChunks.js           # loads datasets/processed/knowledge_chunks.json
```

`importComplaints.js` calls the Groq API once per complaint, so the full import takes about 15–25 minutes and can be stopped and resumed (it skips complaints already saved). Add a number to test first: `node scripts/importComplaints.js 10`.

To regenerate the synthetic complaints or rebuild the knowledge base from the PDFs:

```bash
node scripts/generateComplaints.js     # writes datasets/processed/synthetic_complaints.json
pip install pypdf
python scripts/extractPdfs.py          # reads PDFs in knowledge-base/
python scripts/prepareChunks.py        # cleans text and splits it into chunks
node scripts/importChunks.js
node scripts/checkAgreement.js         # prints category agreement on the synthetic set
```

### 4. Run

```bash
# terminal 1
cd backend
npm run dev

# terminal 2
cd frontend
npm run dev
```

Open http://localhost:5173.

---

## API

| Method and path | Purpose |
|---|---|
| `GET /` | Health check |
| `GET /api/priority/rankings` | Ranking. Optional query: `category`, `gap`, `complaints`, `population` (weights) |
| `GET /api/districts` | District data |
| `GET /api/boundaries` | Pilot district boundaries (GeoJSON) |
| `GET /api/complaints` | Latest 50 complaints (short fields only) |
| `GET /api/complaints/sample` | Example synthetic complaints. Query: `district`, `category` |
| `POST /api/complaints` | Analyse and save a complaint. Body: `text`, `district`. Rate limited |
| `POST /api/ai/analyse` | Analyse a complaint without saving. Rate limited |
| `POST /api/ai/transcribe` | Transcribe an audio file (field `audio`, up to 5 MB). Rate limited |
| `POST /api/rag/query` | Ask the scheme documents. Body: `question`, optional `district`. Rate limited |

---

## Project structure

```
CIVICPULSE-AI/
├── backend/
│   ├── config/            database connection
│   ├── data/              pilot district boundaries (GeoJSON)
│   ├── models/            Complaint, District, KnowledgeChunk
│   ├── scripts/           data preparation and checks
│   ├── services/          llm, priority, rag, stt
│   └── server.js
├── frontend/              React dashboard
├── datasets/
│   ├── raw/               source files and SOURCES.txt
│   ├── processed/         cleaned CSV and JSON used by the scripts
│   └── reference/         district master list
├── knowledge-base/        scheme PDFs used by the assistant
└── docs/
```

---

## Security and privacy

- Secrets live only in `.env` files, which are excluded from version control.
- AI-backed routes are rate limited (30 requests per 15 minutes per visitor) and request bodies are size limited.
- Complaint length (1,000 characters), audio size (5 MB) and question length (500 characters) are capped, and districts are validated against the pilot list.
- The assistant builds its citations on the server from the passages it actually retrieved, so a model cannot invent a source.
- **Not yet implemented:** authentication, user roles, audit logs, and removal of personal details before text is sent to the AI provider.

---

## Known limitations

- Synthetic complaints, even spread, and no real complaint data.
- Water supply is the only scored sector; five districts only.
- Document retrieval uses keyword (text) search, which can miss questions phrased very differently from the documents.
- Whisper can produce invented text for silent or noisy recordings, so transcripts are always editable and never submitted automatically.
- Boundary data is for visualisation only and its source licence is unverified.
- No automated tests yet.

## Planned work

- Human-labelled test set of complaints, with precision, recall and F1 per category and language
- Vector search for the document assistant, compared against the current keyword search
- Road, health and education indicators (PMGSY, UDISE+, health data) and all Jharkhand districts
- Sensitivity analysis of the score weights
- Impact tracking: project status with before-and-after indicators
- Authentication and roles; removal of personal details before AI processing
- Speech-recognition evaluation on Hindi recordings
- Automated tests

---

## Credits and licences

- Census of India 2011 and the Jal Jeevan Mission dashboard are government publications; see `datasets/raw/SOURCES.txt` for how each was used.
- Scheme PDFs in `knowledge-base/` are official government documents, included for retrieval and citation.
- Map tiles: © OpenStreetMap contributors.
- District boundaries: see the note in the data sources table.
- **Code licence:** _to be added_ (add a `LICENSE` file before sharing the repository widely).

## Author

[Riya Rani], [B.Tech (CSE), 4th year]
