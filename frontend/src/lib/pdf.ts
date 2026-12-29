import { pdfjs } from 'react-pdf';

const WORKER = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

/** Call this before opening a document. react-pdf resets the address each time one of its parts loads. */
export const setPdfWorker = () => {
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
};

export { pdfjs };
