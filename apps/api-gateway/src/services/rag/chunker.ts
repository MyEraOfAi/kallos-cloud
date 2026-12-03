import crypto from 'crypto';
import type { ExtractedSection } from './extractor.js';

export interface ChunkingOptions {
  chunkSize?: number;
  overlap?: number;
  minLength?: number;
}

export interface DocumentChunkItem {
  chunkIndex: number;
  sectionTitle: string;
  pageNumber?: number;
  content: string;
  contentHash: string;
  tokenCount: number;
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/**
 * Heading-aware recursive splitter that preserves paragraphs, tables, and FAQ pairs.
 */
export function chunkSections(
  sections: ExtractedSection[],
  options: ChunkingOptions = {}
): DocumentChunkItem[] {
  const chunkSize = Math.min(Math.max(options.chunkSize ?? 800, 150), 4000);
  const overlap = Math.min(Math.max(options.overlap ?? 120, 0), Math.floor(chunkSize / 2));
  const minLength = Math.max(options.minLength ?? 15, 1);

  const chunks: DocumentChunkItem[] = [];
  let chunkIndex = 0;

  for (const section of sections) {
    const raw = (section.text || '').trim();
    if (raw.length < minLength) continue;

    // Split by paragraph boundaries first so FAQ pairs / table rows stay together when possible
    const paragraphs = raw.split(/\n{2,}/);
    let current = '';

    const pushChunk = (text: string) => {
      const trimmed = text.trim();
      if (trimmed.length < minLength) return;
      chunks.push({
        chunkIndex,
        sectionTitle: section.title || 'General',
        pageNumber: section.pageNumber,
        content: trimmed,
        contentHash: crypto.createHash('sha256').update(trimmed).digest('hex'),
        tokenCount: estimateTokens(trimmed),
      });
      chunkIndex += 1;
    };

    for (const para of paragraphs) {
      const p = para.trim();
      if (!p) continue;

      if (p.length > chunkSize) {
        if (current) {
          pushChunk(current);
          current = '';
        }
        // Sliding window over oversized paragraph
        let start = 0;
        while (start < p.length) {
          const end = Math.min(start + chunkSize, p.length);
          pushChunk(p.slice(start, end));
          if (end >= p.length) break;
          start = Math.max(start + 1, end - overlap);
        }
        continue;
      }

      if ((current ? current.length + 2 + p.length : p.length) <= chunkSize) {
        current = current ? `${current}\n\n${p}` : p;
      } else {
        pushChunk(current);
        const tail = overlap > 0 && current.length > overlap ? current.slice(-overlap) : '';
        current = tail ? `${tail}\n\n${p}` : p;
      }
    }

    if (current) {
      pushChunk(current);
    }
  }

  return chunks;
}
