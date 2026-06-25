import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { SparseVector } from '../types';

interface CorpusStats {
  docCount: number;
  totalLength: number;
  df: Record<number, number>; // hashed-term -> document frequency
}

const STOPWORDS = new Set(
  'a an the and or but if then of to in on for with as at by from is are was were be been being this that these those it its do does did have has had not no can will would should could'.split(
    ' '
  )
);

const K1 = 1.5;
const B = 0.75;

/**
 * Lexical (sparse) encoder implementing BM25 weighting over hashed terms.
 * Document-frequency statistics are accumulated during ingestion and persisted
 * to disk so IDF survives restarts. Queries and documents share the same hash
 * space, which is what lets Qdrant match them as sparse vectors.
 */
@Injectable()
export class SparseEncoderService implements OnModuleInit {
  private readonly logger = new Logger(SparseEncoderService.name);
  private readonly statsPath = join(process.cwd(), '.rag-data', 'sparse-stats.json');
  private stats: CorpusStats = { docCount: 0, totalLength: 0, df: {} };

  onModuleInit() {
    if (existsSync(this.statsPath)) {
      try {
        this.stats = JSON.parse(readFileSync(this.statsPath, 'utf-8'));
        this.logger.log(`Loaded BM25 stats for ${this.stats.docCount} chunks.`);
      } catch {
        this.logger.warn('Could not parse BM25 stats; starting fresh.');
      }
    }
  }

  private persist() {
    mkdirSync(dirname(this.statsPath), { recursive: true });
    writeFileSync(this.statsPath, JSON.stringify(this.stats));
  }

  private tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 1 && !STOPWORDS.has(t));
  }

  /** Stable 31-bit hash so the same term always maps to the same index. */
  private hash(term: string): number {
    let h = 2166136261;
    for (let i = 0; i < term.length; i++) {
      h ^= term.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 1) % 2_000_000_000;
  }

  private get avgLength(): number {
    return this.stats.docCount > 0 ? this.stats.totalLength / this.stats.docCount : 1;
  }

  private idf(termIndex: number): number {
    const df = this.stats.df[termIndex] ?? 0.5;
    const n = this.stats.docCount || 1;
    return Math.log(1 + (n - df + 0.5) / (df + 0.5));
  }

  /** Record term statistics for a batch of documents, then persist. */
  fit(documents: string[]): void {
    for (const doc of documents) {
      const tokens = this.tokenize(doc);
      this.stats.docCount += 1;
      this.stats.totalLength += tokens.length;
      const seen = new Set<number>();
      for (const token of tokens) {
        const idx = this.hash(token);
        if (!seen.has(idx)) {
          seen.add(idx);
          this.stats.df[idx] = (this.stats.df[idx] ?? 0) + 1;
        }
      }
    }
    this.persist();
  }

  /** BM25-weighted sparse vector for a stored document. */
  encodeDocument(text: string): SparseVector {
    const tokens = this.tokenize(text);
    const counts = new Map<number, number>();
    for (const token of tokens) {
      const idx = this.hash(token);
      counts.set(idx, (counts.get(idx) ?? 0) + 1);
    }
    const dl = tokens.length || 1;
    const norm = K1 * (1 - B + (B * dl) / this.avgLength);
    const indices: number[] = [];
    const values: number[] = [];
    for (const [idx, tf] of counts) {
      const weight = this.idf(idx) * ((tf * (K1 + 1)) / (tf + norm));
      if (weight > 0) {
        indices.push(idx);
        values.push(weight);
      }
    }
    return { indices, values };
  }

  /** IDF-weighted sparse vector for a query (term presence, not frequency). */
  encodeQuery(text: string): SparseVector {
    const tokens = new Set(this.tokenize(text));
    const indices: number[] = [];
    const values: number[] = [];
    for (const token of tokens) {
      const idx = this.hash(token);
      indices.push(idx);
      values.push(this.idf(idx));
    }
    return { indices, values };
  }
}
