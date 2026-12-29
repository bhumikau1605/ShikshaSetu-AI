# LearnMate Frontend MVP — Implementation Plan

## 1. Current State (Inspection Findings)

**Branch:** `feat/learnmate-frontend` (confirmed)
**Working tree:** clean
**Backend:** untouched (frontend-only work)

### Existing frontend stack
- React 19, Vite 6, Tailwind CSS v4, Lucide React
- react-markdown, mermaid, react-pdf (PDF.js)
- No router, no state management, no TypeScript, no shadcn/ui, no Framer Motion

### Existing source files
| File | Purpose |
|------|---------|
| `src/App.jsx` | Shell with 2-page switcher (chat / pdf) |
| `src/pages/ChatPage.jsx` | Chat page + sidebar + chat window |
| `src/pages/PdfReaderPage.jsx` | PDF reader page + sidebar + viewer |
| `src/components/ChatWindow.jsx` | Chat message list + input |
| `src/components/MessageBubble.jsx` | Single chat message |
| `src/components/MessageContent.jsx` | Markdown + Mermaid rendering |
| `src/components/MessageInput.jsx` | Chat input |
| `src/components/Sidebar.jsx` | Session list sidebar |
| `src/components/SessionItem.jsx` | Editable/deletable session row |
| `src/components/ConfirmModal.jsx` | Delete confirmation dialog |
| `src/components/ErrorBoundary.jsx` | React error boundary |
| `src/components/MermaidBlock.jsx` | Mermaid diagram renderer |
| `src/components/PaceBadge.jsx` | Mastery/pace badge |
| `src/components/pdf/PdfViewer.jsx` | PDF.js viewer, text selection, page nav, zoom |
| `src/components/pdf/PdfSidebar.jsx` | PDF library + upload |
| `src/components/pdf/PdfRagPanel.jsx` | AI chat tied to a PDF |
| `src/hooks/useChatSessions.js` | Chat session state + API calls |
| `src/hooks/usePdfLibrary.js` | PDF library state + API calls |
| `src/services/api.js` | Chat API client |
| `src/services/pdfApi.js` | PDF API client |
| `src/services/http.js` | fetch wrapper + base URL |
| `src/utils/sanitizeMermaid.js` | Mermaid syntax sanitizer |

### Reusable components (preserve as-is or minimally adapted)
1. **ErrorBoundary** — keep as-is
2. **MermaidBlock + sanitizeMermaid** — keep, reuse in Visual Lab + AI Companion
3. **ConfirmModal** — keep, adapt for delete notebook/source
4. **MessageContent** — keep, reuse for AI Companion responses
5. **PdfViewer** — keep, refactor into PdfReaderPage within notebook workspace
6. **PaceBadge** — repurpose as mastery/concept badge
7. **Sidebar layout pattern** — collapsible aside with mobile overlay, reusable

### Components to redesign/replace
1. **App.jsx** → App shell with React Router routes
2. **Sidebar.jsx** → Notebook library sidebar
3. **ChatWindow.jsx** → AI Companion panel (contextual, source-based, difficulty selector)
4. **ChatPage.jsx** → split into HomePage, NotebooksPage, NotebookWorkspacePage
5. **useChatSessions / usePdfLibrary** → replace with Zustand stores (mock data)
6. **Dark indigo theme** → new editorial visual identity

---

## 2. Proposed Folder Structure

```
frontend/src/
  components/
    ui/                 shadcn/ui primitives (button, dialog, input, etc.)
    layout/
      AppShell.tsx        outer shell + top nav + voice assistant
      WorkspaceShell.tsx  notebook workspace shell (sources + main + companion)
      TopNav.tsx          global top navigation
      VoiceAssistant.tsx  lightweight voice mic overlay (prototype)
    home/
      WelcomeCard.tsx
      RecentNotebooks.tsx
      ContinueLearning.tsx
      DailyGoals.tsx
      RecentActivity.tsx
    notebooks/
      NotebookList.tsx
      NotebookCard.tsx
      CreateNotebookDialog.tsx
      UploadZone.tsx
      SourceItem.tsx
    workspace/
      SourcesPanel.tsx
      MainArea.tsx
      CompanionPanel.tsx
      NotesPanel.tsx
      ActivityTabs.tsx
    pdf/
      PdfReader.tsx        refactored from existing PdfViewer
      PageControls.tsx
      SelectionToolbar.tsx
      AnnotationLayer.tsx
      LiveReadingControls.tsx
    companion/
      AiChat.tsx
      DifficultySelector.tsx
      FollowUpSuggestions.tsx
      CitationChip.tsx
    visualLab/
      DiagramCanvas.tsx    (@xyflow/react)
      NodeEditor.tsx
      DiagramTemplate.tsx
      AiExplanationPanel.tsx
    progress/
      ProgressPreview.tsx  lightweight prototype only
  hooks/
    useNotebooks.ts        Zustand store: notebooks CRUD
    useSources.ts          Zustand store: sources + processing state
    useNotes.ts            Zustand store: notes + annotations
    useProgress.ts         Zustand store: lightweight progress preview
    useLiveReading.ts      playback state (play/pause/speed/synthesis)
    useAiCompanion.ts      mock AI service interface
    useVoice.ts            lightweight voice prototype (STT/TTS fallback)
  services/
    mockApi.ts             mock responses + service interface (for future real API)
  stores/
    notebookStore.ts       Zustand
    uiStore.ts             Zustand (active notebook, panel visibility)
  pages/
    HomePage.tsx
    NotebooksPage.tsx
    NotebookWorkspacePage.tsx
    PdfReaderPage.tsx      refactored from existing
    VisualLabPage.tsx
    LiveReadingPage.tsx
    ProgressPage.tsx       lightweight prototype
  lib/
    utils.ts
    mockData.ts
  types/
    index.ts
  App.tsx
  main.tsx
  index.css
```

---

## 3. Routes & Navigation

| Route | Page | Description |
|-------|------|-------------|
| `/` | HomePage | Welcome, recent notebooks, continue learning, daily goals |
| `/notebooks` | NotebooksPage | Notebook library, create/rename, upload sources |
| `/notebooks/:id` | NotebookWorkspacePage | Sources panel + main area + companion + notes |
| `/notebooks/:id/sources/:sourceId` | PdfReaderPage | PDF reader within a notebook |
| `/notebooks/:id/visual-lab` | VisualLabPage | Concept diagrams, flowcharts, mind maps |
| `/live-reading` | LiveReadingPage | Play/pause reading, speed controls, text highlighting |
| `/progress` | ProgressPage | Lightweight prototype preview |

Global Voice Assistant overlay (lightweight prototype) sits on top of all routes. Notebook workspace is the primary desktop layout; mobile uses bottom sheet / drawer navigation.

---

## 4. Design System

- **Background:** warm off-white / paper
- **Primary text:** deep ink / charcoal
- **Accent:** cobalt blue
- **Secondary accent:** muted lime or soft apricot, used sparingly
- **Typography:** editorial serif headings + clean sans-serif body
- **No gradients, no glassmorphism, no excessive borders/shadows**
- **Whitespace:** generous, purposeful
- **Layout:** intentional asymmetry in notebook library and workspace
- **Interactions:** Framer Motion page transitions, hover states, smooth scroll

Build on shadcn/ui primitives with a custom theme. `clsx` + `tailwind-merge` for conditional classes.

---

## 5. Dependencies to Add

| Package | Purpose |
|---------|---------|
| `react-router-dom` | Client-side routing |
| `zustand` | Global state (notebooks, sources, notes, progress, UI) |
| `framer-motion` | Animations & transitions |
| `@xyflow/react` | Visual Lab diagrams (nodes + connections) |
| `clsx`, `tailwind-merge` | shadcn/ui class utilities |
| `@radix-ui/react-dialog`, `@radix-ui/react-popover` | Accessible dialogs/popovers (shadcn/ui deps) |
| `lucide-react` | Already present |

**Not adding:** TanStack Query (skipped for MVP), TypeScript config added for new `.tsx` files; existing `.jsx` converted incrementally as touched.

---

## 6. Screen-by-Screen Implementation Plan (Order)

### Phase 1: Foundation
1. Install dependencies, set up React Router, TypeScript config, Tailwind theme with cobalt blue palette
2. Install & configure shadcn/ui, create custom themed primitives (button, dialog, input)
3. Create Zustand stores (notebooks, sources, notes, progress, UI, voice)
4. Create mock API service layer (mock data + interface for real backend)
5. Refactor App.tsx with router + AppShell + lightweight Voice Assistant overlay

### Phase 2: Home & Notebooks (MVP priority)
6. HomePage (welcome, recent notebooks, continue learning, daily goals)
7. NotebooksPage (notebook library, create/rename/delete, upload sources)
8. NotebookCard + UploadZone + CreateNotebookDialog

### Phase 3: Notebook Workspace (MVP priority)
9. NotebookWorkspacePage shell (SourcesPanel + MainArea + CompanionPanel + NotesPanel)
10. SourcesPanel (list sources, processing states, select source)
11. MainArea (tabbed: reading / notes / visual lab)
12. AiCompanionPanel (chat, difficulty selector, follow-up suggestions, citations)

### Phase 4: PDF Reader (MVP priority)
13. Refactor existing PdfViewer into PdfReaderPage within notebook workspace
14. PageControls, SelectionToolbar, highlight + annotation
15. Save selection as note, Live Reading controls

### Phase 5: Visual Lab (basic, functional)
16. VisualLabPage with @xyflow/react canvas
17. Diagram templates (flowchart, mind map, sequence)
18. Node editor, save visualisation, AI explanation panel

### Phase 6: Live Reading (functional)
19. LiveReadingPage (play/pause, speed, paragraph nav, text highlighting, browser speech synthesis)

### Phase 7: Progress (lightweight prototype only)
20. ProgressPage (lightweight preview: activity, streak, mastery preview)

### Phase 8: Voice Assistant (lightweight prototype only)
21. Global Voice Assistant overlay (mic, listening indicator, STT/TTS fallback, voice nav prototype)

---

## 7. Validation Approach

- Each phase: manual verification that interactions work with local state + mock data
- Create notebook → appears in library
- Upload PDF → file info displayed, processing state shown
- Open notebook → navigate between sources
- Select text → AI explanation popup opens
- Switch difficulty → response changes
- Live Reading → play/pause works with browser speech synthesis
- Notes → create/edit/save
- Diagram → generate, edit nodes, save
- Voice → mic activates, listening indicator shows
- All mock responses clearly labelled as simulated (not real AI)

---

## 8. Decisions Confirmed

| Decision | Resolution |
|----------|------------|
| Component library | shadcn/ui (@radix-ui primitives), custom visual identity |
| TypeScript | New files `.tsx` from day 1; existing `.jsx` converted incrementally |
| TanStack Query | Skipped for MVP |
| Accent colour | Cobalt blue |
| Background | Warm off-white / paper |
| Primary text | Deep ink / charcoal |
| Secondary accent | Muted lime or soft apricot, used sparingly |
| Typography | Editorial serif headings + clean sans-serif body |
| Diagram library | `@xyflow/react` |
| MVP scope | Foundation, Home, Notebooks, Workspace, PDF Reader first |
| Visual Lab | Basic but functional with editable diagrams and templates |
| Live Reading | Functional with browser speech synthesis |
| Voice navigation | Lightweight prototype only |
| Progress dashboard | Lightweight prototype preview only |
| Existing components preserved | PdfViewer, MermaidBlock, MessageContent, ErrorBoundary |
| Data | Frontend-only, mock data, no backend |

No open questions remain. Plan is implementation-ready.
