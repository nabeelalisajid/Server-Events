'use client';

import { useEffect, useRef, useState } from 'react';
import { getStats, streamChat, uploadDocument } from '../lib/api';
import { ChatMessage, Citation } from '../lib/types';

export function Chat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [chunkCount, setChunkCount] = useState(0);
  const [uploads, setUploads] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const refreshStats = () => getStats().then((s) => setChunkCount(s.chunks));
  useEffect(() => {
    refreshStats();
  }, []);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, status]);

  async function handleUpload(files: FileList | null) {
    if (!files?.length) return;
    setUploadError('');
    for (const file of Array.from(files)) {
      try {
        const res = await uploadDocument(file);
        setUploads((u) => [`${res.documentName} (${res.chunks} chunks)`, ...u]);
      } catch (err) {
        setUploadError((err as Error).message);
      }
    }
    refreshStats();
  }

  async function handleSend() {
    const message = input.trim();
    if (!message || busy) return;

    const history = messages;
    const userMsg: ChatMessage = { role: 'user', content: message };
    const assistantMsg: ChatMessage = { role: 'assistant', content: '' };
    setMessages([...history, userMsg, assistantMsg]);
    setInput('');
    setBusy(true);
    setStatus('starting…');

    const patchAssistant = (patch: Partial<ChatMessage>) =>
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        next[next.length - 1] = { ...last, ...patch };
        return next;
      });

    let answer = '';
    let citations: Citation[] = [];

    try {
      await streamChat(message, history, (event) => {
        switch (event.type) {
          case 'status':
            setStatus(event.detail ? `${event.stage} · ${event.detail}` : event.stage);
            break;
          case 'rewritten_query':
            patchAssistant({ rewrittenQuery: event.query });
            break;
          case 'citations':
            citations = event.citations;
            patchAssistant({ citations });
            break;
          case 'token':
            answer += event.text;
            patchAssistant({ content: answer });
            break;
          case 'usage':
            patchAssistant({
              usage: {
                inputTokens: event.inputTokens,
                outputTokens: event.outputTokens,
              },
            });
            break;
          case 'error':
            answer += `\n\n⚠️ ${event.message}`;
            patchAssistant({ content: answer });
            break;
        }
      });
    } catch (err) {
      patchAssistant({ content: answer + `\n\n⚠️ ${(err as Error).message}` });
    } finally {
      setBusy(false);
      setStatus('');
    }
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <h2>Knowledge base</h2>
        <p className="muted">{chunkCount} chunks indexed</p>

        <label className="upload">
          <input
            type="file"
            multiple
            accept=".pdf,.txt,.md,.markdown,.csv,.json,.html"
            onChange={(e) => handleUpload(e.target.files)}
          />
          <span>+ Upload documents</span>
        </label>
        {uploadError && <p className="error">{uploadError}</p>}

        <ul className="uploads">
          {uploads.map((u, i) => (
            <li key={i}>{u}</li>
          ))}
        </ul>

        <div className="pipeline">
          <h3>Pipeline</h3>
          <ol>
            <li>Query rewriting</li>
            <li>Hybrid search (dense + BM25)</li>
            <li>Cross-encoder rerank</li>
            <li>Streaming cited answer</li>
          </ol>
        </div>
      </aside>

      <main className="chat">
        <div className="messages" ref={scrollRef}>
          {messages.length === 0 && (
            <div className="empty">
              <h1>Advanced RAG</h1>
              <p className="muted">
                Upload documents, then ask a question. Answers are grounded in your
                sources with inline citations.
              </p>
            </div>
          )}

          {messages.map((m, i) => (
            <MessageBubble key={i} message={m} />
          ))}

          {busy && status && <div className="status">⏳ {status}</div>}
        </div>

        <div className="composer">
          <textarea
            value={input}
            placeholder="Ask a question about your documents…"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            rows={2}
          />
          <button onClick={handleSend} disabled={busy || !input.trim()}>
            {busy ? '…' : 'Send'}
          </button>
        </div>
      </main>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  return (
    <div className={`bubble ${isUser ? 'user' : 'assistant'}`}>
      {!isUser && message.rewrittenQuery && (
        <div className="rewrite">🔍 searched: “{message.rewrittenQuery}”</div>
      )}
      <div className="content">{message.content || (isUser ? '' : '▌')}</div>

      {!isUser && message.citations && message.citations.length > 0 && (
        <div className="citations">
          <h4>Sources</h4>
          {message.citations.map((c, i) => (
            <details key={c.id} className="citation">
              <summary>
                <span className="cite-num">[{i + 1}]</span> {c.documentName}
                <span className="cite-score">· {c.score.toFixed(3)}</span>
              </summary>
              <p>{c.text}</p>
            </details>
          ))}
        </div>
      )}

      {!isUser && message.usage && (
        <div className="usage">
          {message.usage.inputTokens} in / {message.usage.outputTokens} out tokens
        </div>
      )}
    </div>
  );
}
