import { ChatMessage, ChatStreamEvent } from './types';

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333/api';

/**
 * Stream a RAG answer over SSE. The chat endpoint is POST (it carries the
 * message + history), so we read the event stream from the fetch body rather
 * than using the native EventSource (which is GET-only).
 */
export async function streamChat(
  message: string,
  history: ChatMessage[],
  onEvent: (event: ChatStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch(`${API_URL}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      history: history.map((m) => ({ role: m.role, content: m.content })),
    }),
    signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Chat request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sep: number;
    while ((sep = buffer.indexOf('\n\n')) !== -1) {
      const frame = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const dataLine = frame
        .split('\n')
        .find((l) => l.startsWith('data:'));
      if (!dataLine) continue;
      const json = dataLine.slice(5).trim();
      if (json) onEvent(JSON.parse(json) as ChatStreamEvent);
    }
  }
}

export interface IngestResult {
  documentId: string;
  documentName: string;
  chunks: number;
}

export async function uploadDocument(file: File): Promise<IngestResult> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_URL}/documents/upload`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || 'Upload failed');
  }
  return res.json();
}

export async function getStats(): Promise<{ chunks: number }> {
  try {
    const res = await fetch(`${API_URL}/documents/stats`);
    if (!res.ok) return { chunks: 0 };
    return res.json();
  } catch {
    return { chunks: 0 };
  }
}
