# ShikshaSetu AI

**AnitaB.org India Hackathon — Problem Statement 2: Accessible Learning**

Make education personal, inclusive, and accessible for learners facing language, ability, or resource barriers.

## Planned Architecture

- **Frontend:** React / Vite PWA (offline-ready, voice-first, accessible UI, Indian languages)
- **Backend:** FastAPI + SQLite (FTS5/BM25 + optional embeddings, structured learner memory)
- **GenAI:** Google Gemini (`Flash` for tutoring with JSON schema output, `Flash-Lite` for grading & rolling summaries)
- **Personalization & Continuity:**
  - 4-layer memory: Course Context (RAG), Session Memory (last turns + rolling summary), Learner Profile (language/script/reading level/a11y), and Mastery/Misconceptions (BKT + `py-fsrs` spaced repetition)
- **Speech & Indic Support:** Sarvam AI / Web Speech API fallback, pre-generated audio & `AI4Bharat/IndicTrans2` for offline chapter packs

## Team Workflow

1. Pull latest `main`: `git pull origin main`
2. Create a feature branch: `git checkout -b feat/<your-feature>`
3. Commit and push your branch, then open a Pull Request into `main`
