import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, GeoJSON, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./App.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const CATEGORY = "Water Supply";
const DISTRICT_NAMES = ["Ranchi", "Gumla", "Dumka", "Pakur", "Godda"];
const DEFAULT_WEIGHTS = { gap: 50, complaints: 30, population: 20 };

// Pale sand to deep laterite brick: one ramp used by the map, legend and list
const RAMP = ["#F6E3D3", "#E9B48F", "#CF7A4A", "#A8482A", "#7A2A14"];

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const colourFor = (score) => {
  const t = (Math.max(0, Math.min(100, score)) / 100) * (RAMP.length - 1);
  const i = Math.min(Math.floor(t), RAMP.length - 2);
  const f = t - i;
  const a = hex(RAMP[i]);
  const b = hex(RAMP[i + 1]);
  return (
    "#" +
    a
      .map((v, k) => Math.round(v + (b[k] - v) * f).toString(16).padStart(2, "0"))
      .join("")
  );
};

const SLIDERS = [
  { key: "gap", label: "Water supply gap", hint: "Rural households without a tap connection" },
  { key: "complaints", label: "Complaint intensity", hint: "Complaints per 100,000 people" },
  { key: "population", label: "District size", hint: "Population, Census 2011" },
];

const PARTS = [
  { key: "infrastructureGap", wKey: "gap", label: "Water supply gap" },
  { key: "complaintIntensity", wKey: "complaints", label: "Complaint intensity" },
  { key: "populationScale", wKey: "population", label: "District size" },
];

function FitBounds({ data }) {
  const map = useMap();
  useEffect(() => {
    if (data) map.fitBounds(L.geoJSON(data).getBounds(), { padding: [12, 12] });
  }, [data, map]);
  return null;
}

export default function App() {
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [samples, setSamples] = useState(null);
  const [boundaries, setBoundaries] = useState(null);

  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState(null);
  const [askError, setAskError] = useState("");

  const [formDistrict, setFormDistrict] = useState("Ranchi");
  const [formText, setFormText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(null);
  const [submitError, setSubmitError] = useState("");

  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceLang, setVoiceLang] = useState("hi");
  const [voiceError, setVoiceError] = useState("");
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  // Ranking
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(weights);

    fetch(`${API}/api/priority/rankings?${params}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Request failed");
        return data;
      })
      .then((data) => {
        if (!cancelled) {
          setRows(data);
          setError("");
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });

    return () => {
      cancelled = true;
    };
  }, [weights]);

  // Example complaints for the selected district
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setSamples(null);

    fetch(
      `${API}/api/complaints/sample?district=${encodeURIComponent(selected)}&category=${encodeURIComponent(CATEGORY)}`
    )
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setSamples(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setSamples([]);
      });

    return () => {
      cancelled = true;
    };
  }, [selected]);

  // Map boundaries
  useEffect(() => {
    fetch(`${API}/api/boundaries`)
      .then((res) => res.json())
      .then(setBoundaries)
      .catch(() => setBoundaries(null));
  }, []);

  // ---------- Voice ----------
  const transcribe = async (blob) => {
    setTranscribing(true);
    try {
      const form = new FormData();
      const ext = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "mp4" : "webm";
      form.append("audio", blob, `complaint.${ext}`);
      if (voiceLang !== "auto") form.append("language", voiceLang);

      const res = await fetch(`${API}/api/ai/transcribe`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Transcription failed");

      setFormText((prev) => (prev ? prev + " " : "") + data.text);
    } catch (e) {
      setVoiceError(e.message);
    } finally {
      setTranscribing(false);
    }
  };

  const stopRecording = () => {
    clearTimeout(timerRef.current);
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    setVoiceError("");
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") {
      setVoiceError("This browser does not support audio recording. Try Chrome.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size < 1000) {
          setVoiceError("The recording was too short. Please try again.");
          return;
        }
        await transcribe(blob);
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      timerRef.current = setTimeout(stopRecording, 60000);
    } catch {
      setVoiceError("Microphone access was blocked or is unavailable.");
    }
  };

  // ---------- Complaint form ----------
  const submitComplaint = async () => {
    if (!formText.trim() || submitting) return;
    setSubmitting(true);
    setSubmitError("");
    setSubmitted(null);
    try {
      const res = await fetch(`${API}/api/complaints`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: formText, district: formDistrict }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setSubmitted(data);
      setFormText("");
    } catch (e) {
      setSubmitError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- Document assistant ----------
  const ask = async () => {
    if (!question.trim() || asking) return;
    setAsking(true);
    setAskError("");
    setReply(null);
    try {
      const res = await fetch(`${API}/api/rag/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, district: selected || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setReply(data);
    } catch (e) {
      setAskError(e.message);
    } finally {
      setAsking(false);
    }
  };

  // ---------- Derived values ----------
  const current = rows.find((r) => r.district === selected);
  const rank = current ? rows.findIndex((r) => r.district === current.district) + 1 : 0;
  const coverageRank = current
    ? [...rows]
        .sort((a, b) => a.evidence.tapCoveragePct - b.evidence.tapCoveragePct)
        .findIndex((r) => r.district === current.district) + 1
    : 0;
  const totalWeight = weights.gap + weights.complaints + weights.population;
  const topDistrict = rows[0] || null;
  const lowestTapDistrict =
  rows.length > 0
    ? [...rows].sort((a, b) => a.evidence.tapCoveragePct - b.evidence.tapCoveragePct)[0]
    : null;

  const voiceStatus = recording
    ? "Recording. It stops by itself after 60 seconds."
    : transcribing
    ? "Turning speech into text…"
    : "Speech becomes text you can edit before saving. Audio is not stored.";

  return (
    <>
      <header className="masthead">
        <div className="masthead-inner">
        <span className="eyebrow">Jharkhand Rural Water Governance • Decision Support</span>
          <h1>CivicPulse AI</h1>
          <p className="lede">
            Where should water supply work start first? A ranking of five Jharkhand districts,
            built from tap-connection data and citizen complaints.
          </p>
          <p className="provenance">
            Tap coverage: Jal Jeevan Mission dashboard, 16 Nov 2026. Population: Census 2011.
            Complaints: synthetic test data.
          </p>
        </div>
      </header>

      <main className="main">
        <div className="main-inner">
              {rows.length > 0 && (
              <section className="kpi-strip" aria-label="Key indicators">
                <div className="kpi-card">
                  <span className="kpi-label">Top Priority District</span>
                  <strong className="kpi-val">{topDistrict.district}</strong>
                  <span className="kpi-sub">Relative score: {topDistrict.score}</span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Lowest Tap Coverage</span>
                  <strong className="kpi-val">
                    {lowestTapDistrict.district} ({lowestTapDistrict.evidence.tapCoveragePct}%)
                  </strong>
                  <span className="kpi-sub">Rural households with a tap connection</span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Active Priority Weights</span>
                  <strong className="kpi-val">
                    {weights.gap} / {weights.complaints} / {weights.population}
                  </strong>
                  <span className="kpi-sub">Gap • Complaints • Population</span>
                </div>
              </section>
            )}
          <section className="board">
            <div>
              {boundaries && rows.length > 0 ? (
              <MapContainer className="map" center={[24, 86]} zoom={7} zoomSnap={0.25} scrollWheelZoom={false}>
                <TileLayer
                  attribution="&copy; OpenStreetMap contributors"
                  url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                  <FitBounds data={boundaries} />
                  <GeoJSON
                    key={`${selected}-${rows.map((r) => `${r.district}${r.score}`).join("|")}`}
                    data={boundaries}
                    style={(feature) => {
                      const row = rows.find((r) => r.district === feature.properties.district);
                      const isSelected = feature.properties.district === selected;
                      return {
                        fillColor: row ? colourFor(row.score) : "#cccccc",
                        fillOpacity: 0.88,
                        color: "#0F2E3D",
                        weight: isSelected ? 3.5 : 1,
                      };
                    }}
                    onEachFeature={(feature, layer) => {
                      const name = feature.properties.district;
                      const row = rows.find((r) => r.district === name);
                      layer.bindTooltip(`${name} • ${row ? row.score : ""}`, {
                        permanent: true,
                        direction: "center",
                        className: "map-label",
                      });
                      layer.on({
                        click: () => setSelected(name),
                        mouseover: (e) => {
                          e.target.setStyle({ weight: 3, fillOpacity: 0.96 });
                        },
                        mouseout: (e) => {
                          e.target.setStyle({
                            weight: name === selected ? 3.5 : 1.2,
                            fillOpacity: 0.88,
                          });
                        },
                      });
                    }}
                  />
                </MapContainer>
              ) : (
                <div className="map-loading">{error ? "The map could not load." : "Loading map…"}</div>
              )}
              <div className="legend">
                <span>Lower priority</span>
                <i className="legend-bar" style={{ background: `linear-gradient(90deg, ${RAMP.join(", ")})` }} />
                <span>Higher priority</span>
              </div>
              <p className="legend-note">
                Colours compare these five districts with each other. Boundaries are for
                visualisation only.
              </p>
            </div>

            <aside className="ranking">
              <h2>Priority ranking</h2>
              <p className="note">Water supply. Select a district to see the reasons.</p>
              {error && <div className="error" role="alert">{error}</div>}
              <ol className="ledger">
                {rows.map((r, i) => (
                  <li key={r.district}>
                    <button
                      type="button"
                      className={`row ${r.district === selected ? "is-selected" : ""}`}
                      aria-pressed={r.district === selected}
                      onClick={() => setSelected(r.district)}
                    >
                      <span className="rank">{i + 1}</span>
                      <span className="rname">
                        <span className="swatch" style={{ background: colourFor(r.score) }} />
                        {r.district}
                        <small>{r.evidence.tapCoveragePct}% of rural homes have a tap</small>
                      </span>
                      <span className="rscore">{r.score}</span>
                      <span className="rbar"><i style={{ width: `${r.score}%` }} /></span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="note ranking-note">
                Scores rank these districts against each other. They are not absolute measures of
                need.
              </p>
            </aside>
          </section>

          <section className="tune">
            <div className="tune-head">
              <h2>Tune the ranking</h2>
              <button type="button" className="btn ghost small" onClick={() => setWeights(DEFAULT_WEIGHTS)}>
                Reset weights
              </button>
            </div>
            <div className="tune-grid">
              {SLIDERS.map(({ key, label, hint }) => (
                <div className="weight" key={key}>
                  <label htmlFor={`w-${key}`}>
                    {label}
                    <span>{totalWeight ? Math.round((weights[key] / totalWeight) * 100) : 0}% of the score</span>
                  </label>
                  <input
                    id={`w-${key}`}
                    type="range"
                    min="0"
                    max="100"
                    value={weights[key]}
                    onChange={(e) => setWeights({ ...weights, [key]: Number(e.target.value) })}
                  />
                  <div className="hint">{hint}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="evidence" aria-live="polite">
            {current ? (
              <>
                <h2>Why {current.district} scores {current.score}</h2>
                <p className="sub">Rank {rank} of {rows.length} for water supply</p>

                <div className="evidence-grid">
                  <div>
                    {PARTS.map(({ key, wKey, label }) => {
                      const value = current.components[key];
                      const points = value * current.weightsUsed[wKey];
                      return (
                        <div className="part" key={key}>
                          <span>{label}</span>
                          <div className="bar"><i style={{ width: `${value}%` }} /></div>
                          <span className="calc">
                            {value.toFixed(1)} × {(current.weightsUsed[wKey] * 100).toFixed(0)}% = {points.toFixed(1)}
                          </span>
                        </div>
                      );
                    })}
                    <p className="realdata">
                      <strong>Real data:</strong> {current.evidence.tapCoveragePct}% of rural
                      households have a tap connection (rank {coverageRank} of {rows.length}, where 1
                      is the lowest coverage). Population (Census 2011):{" "}
                      {current.evidence.population.toLocaleString("en-IN")}.
                    </p>
                  </div>

                  <div>
                    <h3>Example complaints</h3>
                    <p className="note">Synthetic test data, latest 5</p>
                    {samples === null && <p className="note">Loading…</p>}
                    {samples && samples.length === 0 && <p className="note">No complaints found.</p>}
                    {samples &&
                      samples.map((c) => (
                        <div className="complaint" key={c._id}>
                          <div>{c.text}</div>
                          <div className="tr">
                            <span className="tag">{c.severity}</span>
                            {c.translatedText !== c.text ? c.translatedText : null}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="empty">
                Select a district on the map or in the ranking to see why it ranks where it does.
              </p>
            )}
          </section>
        </div>
      </main>

      <section className="tools">
        <div className="tools-inner">
          <div className="tool">
            <h2>Submit a complaint</h2>
            <p className="note">
              Type or speak in Hindi, Hinglish or English. Demo submissions are saved but do not
              change the ranking.
            </p>

            <div className="field">
              <label className="sr-only" htmlFor="complaint-district">District</label>
              <select
                id="complaint-district"
                value={formDistrict}
                onChange={(e) => setFormDistrict(e.target.value)}
              >
                {DISTRICT_NAMES.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="sr-only" htmlFor="complaint-text">Complaint</label>
              <textarea
                id="complaint-text"
                value={formText}
                onChange={(e) => setFormText(e.target.value)}
                maxLength={1000}
                placeholder="हमारे गाँव में नल सूखा पड़ा है..."
              />
            </div>

            <div className="voice-row">
              <select
                aria-label="Spoken language"
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value)}
                disabled={recording}
              >
                <option value="hi">Speak in Hindi</option>
                <option value="en">Speak in English</option>
                <option value="auto">Detect language</option>
              </select>
              {!recording ? (
                <button type="button" className="btn ghost" onClick={startRecording} disabled={transcribing}>
                  Record voice
                </button>
              ) : (
                <button type="button" className="btn rec" onClick={stopRecording}>
                  Stop recording
                </button>
              )}
              <span className="note" role="status">{voiceStatus}</span>
            </div>
            {voiceError && <div className="error" role="alert">{voiceError}</div>}

            <button type="button" className="btn submit-btn" onClick={submitComplaint} disabled={submitting}>
              {submitting ? "Analysing…" : "Analyse and save"}
            </button>
            {submitError && <div className="error" role="alert">{submitError}</div>}

            {submitted && (
              <div className="result">
                <strong>Saved and analysed</strong>
                <div>
                  <span className="tag">{submitted.category}</span>
                  <span className="tag">{submitted.severity}</span>
                  <span className="tag">{submitted.district}</span>
                </div>
                {submitted.translatedText && <div>{submitted.translatedText}</div>}
                {submitted.summary && <div className="note">{submitted.summary}</div>}
              </div>
            )}
          </div>

          <div className="tool">
            <h2>Ask the scheme documents</h2>
            <p className="note">
              Answers use only the loaded Jal Jeevan Mission documents
              {selected ? ` and the platform data for ${selected}` : ""}. Select a district first to
              include its data. AI-generated: check the cited source before acting on it.
            </p>

            <div className="ask-row">
              <label className="sr-only" htmlFor="question">Question</label>
              <input
                id="question"
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && ask()}
                maxLength={500}
                placeholder="e.g. How can a district with low tap coverage improve it?"
              />
              <button type="button" className="btn" onClick={ask} disabled={asking}>
                {asking ? "Searching…" : "Ask"}
              </button>
            </div>
            {askError && <div className="error" role="alert">{askError}</div>}

            {reply && (
              <div>
                <p className="answer">{reply.answer}</p>
                {reply.citations.map((c) => (
                  <div className="cite" key={c.id}>
                    <strong>[{c.id}] {c.source}, pages {c.pages}</strong>
                    <div>{c.excerpt}…</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
      <footer className="site-footer">
        <div className="masthead-inner">
          <span>CivicPulse AI — AI-Driven Infrastructure Governance Platform (Jharkhand Pilot)</span>
          <span>Data: Jal Jeevan Mission &amp; Census 2011 • AI: language model and Whisper speech-to-text via Groq</span>
        </div>
      </footer>
    </>
  );
}