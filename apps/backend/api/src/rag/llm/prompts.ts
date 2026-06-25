import { ChatHistoryMessage } from '../types';

export const REWRITE_SYSTEM = `You rewrite a user's latest message into a single, self-contained search query for a retrieval system.
Rules:
- Resolve pronouns and references using the conversation history.
- Keep it concise and keyword-rich; no preamble, no quotes.
- Output ONLY the rewritten query on one line.`;

export const ANSWER_SYSTEM = `You are a precise assistant that answers questions using ONLY the provided context.
Rules:
- Ground every claim in the context. If the answer is not in the context, say you don't have enough information.
- Cite sources inline using bracketed numbers like [1], [2] that refer to the numbered context passages.
- Be concise and direct. Do not invent sources or facts.`;

export function buildHistoryBlock(history: ChatHistoryMessage[]): string {
  if (history.length === 0) return '';
  return history
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');
}

export function buildAnswerUserPrompt(question: string, context: string): string {
  return `Context passages:
${context}

Question: ${question}

Answer the question using only the passages above, citing them inline as [n].`;
}
