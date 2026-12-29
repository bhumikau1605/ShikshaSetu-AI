import { lazy, Suspense, useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Routes, Route, useParams } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AppShell } from '@/components/layout/AppShell';
import { ToastProviderComponent } from '@/components/ui/toaster';
import { FlashcardsPage } from '@/pages/FlashcardsPage';
import { HomePage } from '@/pages/HomePage';
import { NotebookOverviewPage } from '@/pages/NotebookOverviewPage';
import { NotebooksPage } from '@/pages/NotebooksPage';
import { NotebookWorkspacePage } from '@/pages/NotebookWorkspacePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PracticePage } from '@/pages/PracticePage';
import { useSettingsStore } from '@/stores/settingsStore';

// Loaded on demand: these bring in the PDF, diagram and editor libraries.
const ExplorePage = lazy(() => import('@/pages/ExplorePage').then((module) => ({ default: module.ExplorePage })));
const PdfReaderPage = lazy(() => import('@/pages/PdfReaderPage').then((m) => ({ default: m.PdfReaderPage })));
const VisualLabPage = lazy(() => import('@/pages/VisualLabPage').then((m) => ({ default: m.VisualLabPage })));
const NotesPage = lazy(() => import('@/pages/NotesPage').then((m) => ({ default: m.NotesPage })));
const LiveReadingPage = lazy(() => import('@/pages/LiveReadingPage').then((m) => ({ default: m.LiveReadingPage })));
const ProgressPage = lazy(() => import('@/pages/ProgressPage').then((m) => ({ default: m.ProgressPage })));
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

/** Keeps old Visual Lab links working. */
function VisualLabRedirect() {
  const { id } = useParams();
  return <Navigate to={`/notebooks/${id}/visualizer`} replace />;
}

const Page = ({ children }: { children: React.ReactNode }) => (
  <Suspense fallback={<p role="status" className="p-8 text-slate-500">Opening…</p>}>{children}</Suspense>
);

export default function App() {
  const reduceMotion = useSettingsStore((state) => state.reduceMotion);
  const largeText = useSettingsStore((state) => state.largeText);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduceMotion);
    document.documentElement.classList.toggle('large-text', largeText);
  }, [largeText, reduceMotion]);

  return (
    <BrowserRouter>
      <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
        <ErrorBoundary>
          <ToastProviderComponent>
            <AppShell>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/notebooks" element={<NotebooksPage />} />
                <Route path="/notebooks/:id" element={<NotebookWorkspacePage />}>
                  <Route index element={<NotebookOverviewPage />} />
                  <Route path="sources/:sourceId" element={<Page><PdfReaderRoute /></Page>} />
                  <Route path="notes" element={<Page><NotesPage /></Page>} />
                  <Route path="flashcards" element={<FlashcardsPage />} />
                  <Route path="practice" element={<PracticePage />} />
                  <Route path="visualizer" element={<Page><VisualLabPage /></Page>} />
                </Route>
                <Route path="/notebooks/:id/visual-lab" element={<VisualLabRedirect />} />
                <Route path="/flashcards" element={<FlashcardsPage />} />
                <Route path="/notes" element={<Page><NotesPage /></Page>} />
                <Route path="/practice" element={<PracticePage />} />
                <Route path="/visualizer" element={<Page><VisualLabPage /></Page>} />
                <Route path="/progress" element={<Page><ProgressPage /></Page>} />
                <Route path="/settings" element={<Page><SettingsPage /></Page>} />
                <Route path="/live-reading" element={<Page><LiveReadingPage /></Page>} />
                <Route path="/explore" element={<Page><ExplorePage /></Page>} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </AppShell>
          </ToastProviderComponent>
        </ErrorBoundary>
      </MotionConfig>
    </BrowserRouter>
  );
}

/** A fresh reader for each document, so nothing carries over from the last one. */
function PdfReaderRoute() {
  const { sourceId } = useParams();
  return <PdfReaderPage key={sourceId} />;
}
