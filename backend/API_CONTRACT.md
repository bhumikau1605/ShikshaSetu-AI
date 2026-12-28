# ShikshaSetu AI — Backend API Contract

Base URL (local): `http://localhost:8000`  
Interactive Swagger docs: `http://localhost:8000/docs`

All endpoints default to `learner_id = "default"` unless passed (no heavy auth required for the hackathon demo).

---

## 1. System

### `GET /api/health` ✅ (live)
```json
{
  "status": "ok",
  "service": "shikshasetu-ai-backend",
  "db_tables": 13,
  "gemini_configured": false
}
```

---

## 2. Learner Profile (Preferences & Accessibility)

- `GET /api/learner?learner_id=default`
- `PUT /api/learner`
```json
{
  "learner_id": "default",
  "name": "Aarav",
  "lang": "hi",
  "script": "devanagari",
  "reading_level": "simple",
  "tts_friendly": true,
  "short_sentences": true,
  "no_jargon": true,
  "goal": "Understand Class 8 Science chapter 3"
}
```
- `DELETE /api/learner/data?learner_id=default` — Wipes all PDFs, sessions, mastery, events, and cards for this learner.

---

## 3. PDFs & Accessible Reader

- `POST /api/pdfs/upload` (`multipart/form-data`: `file`, optional `title`, `source_lang`, `learner_id`)
  - Parses text page-by-page (`PyMuPDF`), builds chunks + FTS5 RAG index + initial summary & lesson steps.
- `GET /api/pdfs?learner_id=default` — Lists uploaded PDFs.
- `GET /api/pdfs/{pdf_id}` — PDF metadata + summary + `lesson_steps[]`.
- `GET /api/pdfs/{pdf_id}/pages/{page_num}` — Raw extracted text for one page.
- `DELETE /api/pdfs/{pdf_id}` — Cascade deletes PDF file, chunks, FTS index, cached explanations/translations, and linked sessions.

### Select-to-Explain (Floating Popup)
- `POST /api/pdfs/{pdf_id}/explain`
```json
// Request
{
  "selected_text": "photosynthesis",
  "page_num": 4,
  "lang": "hi",
  "reading_level": "simple"
}

// Response
{
  "meaning": "...",
  "simple_explanation": "...",
  "example": "...",
  "translation": "...",
  "speak_text": "...",
  "cached": true
}
```

### Full-Page Translate & Simplify (Toggle View)
- `POST /api/pdfs/{pdf_id}/pages/{page_num}/transform`
```json
// Request
{ "lang": "hi", "reading_level": "simple" }

// Response
{
  "page_num": 4,
  "lang": "hi",
  "reading_level": "simple",
  "transformed_text": "...",
  "speak_text": "...",
  "cached": false
}
```

---

## 4. Multi-Session Tutor Chat (Isolated Memory + RAG)

- `POST /api/sessions` — Body: `{ "pdf_id": "...", "title": "Ch 3 Doubts", "learner_id": "default" }`
- `GET /api/sessions?learner_id=default&pdf_id=...`
- `GET /api/sessions/{session_id}` — Returns session metadata, `current_step`, `summary_json`, and `messages[]`.
- `PATCH /api/sessions/{session_id}` — Rename session or update `current_step`.
- `DELETE /api/sessions/{session_id}` — Deletes session + all its messages.

### Send Message
- `POST /api/sessions/{session_id}/messages`
```json
// Request
{
  "message": "paudhe dhoop se khana kaise banate hain?",
  "intent": "auto"   // auto | next_step | summarize | example | quiz
}

// Response
{
  "message_id": 12,
  "reply": "...",
  "speak_text": "...",
  "citations": [{ "page": 4, "section": "3.1" }],
  "move": "explain",
  "current_step": 2,
  "pace": "slow",
  "follow_up_question": "..."
}
```

---

## 5. Student Pace, Mastery & Review Cards (FSRS)

- `GET /api/progress?learner_id=default` — Per-topic `mastery` scores, `pace`, weak topics, misconceptions.
- `GET /api/cards/due?learner_id=default` — Due spaced-repetition review cards.
- `POST /api/cards/{card_id}/review` — Body: `{ "rating": 1 | 2 | 3 | 4 }` (Again / Hard / Good / Easy).

---

## 6. Accessibility Audio (TTS)

- `POST /api/tts`
```json
// Request
{ "text": "...", "lang": "hi" }

// Response (when SARVAM_API_KEY is set: audio URL/base64; otherwise clean speak_text for browser speechSynthesis)
{ "speak_text": "...", "audio_base64": null, "mime_type": null, "provider": "browser_fallback" }
```
