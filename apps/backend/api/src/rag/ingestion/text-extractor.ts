import { extname } from 'path';

/** Extract plain text from an uploaded file buffer based on its extension. */
export async function extractText(
  filename: string,
  buffer: Buffer
): Promise<string> {
  const ext = extname(filename).toLowerCase();

  if (ext === '.pdf') {
    // pdf-parse is CommonJS; load it lazily to keep the bundle lean.
    const pdfParse = (await import('pdf-parse')).default;
    const data = await pdfParse(buffer);
    return data.text;
  }

  if (['.txt', '.md', '.markdown', '.csv', '.json', '.html', ''].includes(ext)) {
    return buffer.toString('utf-8');
  }

  // Best effort for unknown types — treat as UTF-8 text.
  return buffer.toString('utf-8');
}
