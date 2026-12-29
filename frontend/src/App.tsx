import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AppShell } from '@/components/layout/AppShell';
import { HomePage } from '@/pages/HomePage';
import { NotebooksPage } from '@/pages/NotebooksPage';
import { NotebookWorkspacePage } from '@/pages/NotebookWorkspacePage';
import { PdfReaderPage } from '@/pages/PdfReaderPage';
import { VisualLabPage } from '@/pages/VisualLabPage';
import { LiveReadingPage } from '@/pages/LiveReadingPage';
import { ProgressPage } from '@/pages/ProgressPage';
import { ToastProviderComponent } from '@/components/ui/toaster';

export default function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <ToastProviderComponent>
          <AppShell>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/notebooks" element={<NotebooksPage />} />
              <Route path="/notebooks/:id" element={<NotebookWorkspacePage />} />
              <Route path="/notebooks/:id/sources/:sourceId" element={<PdfReaderPage />} />
              <Route path="/notebooks/:id/visual-lab" element={<VisualLabPage />} />
              <Route path="/live-reading" element={<LiveReadingPage />} />
              <Route path="/progress" element={<ProgressPage />} />
            </Routes>
          </AppShell>
        </ToastProviderComponent>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
