/**
 * Split text into overlapping chunks. The splitter snaps chunk boundaries to the
 * nearest whitespace so words aren't cut in half, and carries `overlap`
 * characters of context between consecutive chunks to preserve continuity.
 */
export function chunkText(
  text: string,
  chunkSize: number,
  overlap: number
): string[] {
  const clean = text.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (clean.length <= chunkSize) {
    return clean.length > 0 ? [clean] : [];
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(start + chunkSize, clean.length);

    // Snap forward boundary to a nearby whitespace to avoid splitting a word.
    if (end < clean.length) {
      const window = clean.slice(end - 40, end + 40);
      const ws = window.lastIndexOf(' ');
      if (ws !== -1) end = end - 40 + ws;
    }

    const chunk = clean.slice(start, end).trim();
    if (chunk.length > 0) chunks.push(chunk);

    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}
