export interface EmbeddingProvider {
  readonly modelName: string;
  readonly dimensions: number;
  embedBatch(texts: string[]): Promise<number[][]>;
}

function l2Normalize(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return vec;
  return vec.map((v) => v / norm);
}

function fnv1aHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Deterministic zero-key local feature-hashing embedding over word unigrams, bigrams, and char 3-grams.
 */
export class LocalNGramEmbeddingProvider implements EmbeddingProvider {
  readonly modelName = 'local-ngram-256';
  readonly dimensions = 256;

  async embedBatch(texts: string[]): Promise<number[][]> {
    return texts.map((text) => {
      const vec = new Array<number>(this.dimensions).fill(0);
      const cleaned = text.toLowerCase().replace(/[^a-z0-9\u0900-\u0d7f\s.]/g, ' ');
      const tokens = cleaned.split(/\s+/).filter(Boolean);

      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        vec[fnv1aHash(`w:${tok}`) % this.dimensions] += 2.0;

        if (i + 1 < tokens.length) {
          vec[fnv1aHash(`b:${tok}_${tokens[i + 1]}`) % this.dimensions] += 1.5;
        }

        if (tok.length >= 3) {
          for (let j = 0; j <= tok.length - 3; j++) {
            vec[fnv1aHash(`c:${tok.slice(j, j + 3)}`) % this.dimensions] += 0.5;
          }
        }
      }

      return l2Normalize(vec);
    });
  }
}

/**
 * OpenAI text-embedding-3-small provider (1536 dimensions).
 */
export class OpenAIEmbeddingProvider implements EmbeddingProvider {
  readonly modelName = 'text-embedding-3-small';
  readonly dimensions = 1536;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.modelName,
        input: texts,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      throw new Error(`OpenAI embeddings failed (HTTP ${res.status})`);
    }
    const data: any = await res.json();
    const sorted = (data?.data || []).sort((a: any, b: any) => a.index - b.index);
    return sorted.map((item: any) => l2Normalize(item.embedding));
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}
