const MAX_PDF_BYTES = 100 * 1024 * 1024;

/** Returns a message to show the student, or null when the file is a usable PDF. */
export async function validatePdf(file: File): Promise<string | null> {
  if (!file.name.toLowerCase().endsWith('.pdf')) return 'Only PDF files can be added for now.';
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_PDF_BYTES) return 'This PDF is larger than 100 MB. Try a smaller file.';
  // The PDF header may sit anywhere in the first 1024 bytes.
  const start = await file.slice(0, 1024).text();
  return start.includes('%PDF-') ? null : 'This file is not a valid PDF.';
}
