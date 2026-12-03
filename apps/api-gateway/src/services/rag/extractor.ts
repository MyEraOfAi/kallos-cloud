import path from 'path';
import zlib from 'zlib';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DECOMPRESSED_BYTES = 15 * 1024 * 1024; // 15 MB zip/stream bomb guard

export class DocumentValidationError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'DocumentValidationError';
  }
}

export interface ExtractedSection {
  title: string;
  pageNumber?: number;
  text: string;
}

export interface ExtractedDocument {
  normalizedFilename: string;
  extension: string;
  sections: ExtractedSection[];
  fullText: string;
}

export function normalizeFilename(filename: string): string {
  const base = path.basename(filename || 'document.txt').replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'document.txt';
}

function cleanText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Minimal bounded ZIP reader to extract word/document.xml from .docx without external deps.
 */
function extractZipEntry(zipBuf: Buffer, targetName: string): Buffer | null {
  let offset = 0;
  let totalDecompressed = 0;

  while (offset + 30 <= zipBuf.length) {
    const sig = zipBuf.readUInt32LE(offset);
    if (sig !== 0x04034b50) break; // Local file header signature

    const compression = zipBuf.readUInt16LE(offset + 8);
    const compressedSize = zipBuf.readUInt32LE(offset + 18);
    const uncompressedSize = zipBuf.readUInt32LE(offset + 22);
    const nameLen = zipBuf.readUInt16LE(offset + 26);
    const extraLen = zipBuf.readUInt16LE(offset + 28);

    const nameStart = offset + 30;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > zipBuf.length) break;

    const entryName = zipBuf.toString('utf8', nameStart, nameEnd);
    const dataStart = nameEnd + extraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBuf.length) break;

    if (uncompressedSize > MAX_DECOMPRESSED_BYTES || totalDecompressed + uncompressedSize > MAX_DECOMPRESSED_BYTES) {
      throw new DocumentValidationError('DOCX archive exceeds safe decompression limit');
    }

    if (entryName === targetName) {
      const payload = zipBuf.subarray(dataStart, dataEnd);
      if (compression === 0) {
        return payload;
      }
      if (compression === 8) {
        const inflated = zlib.inflateRawSync(payload, { maxOutputLength: MAX_DECOMPRESSED_BYTES });
        totalDecompressed += inflated.length;
        return inflated;
      }
      throw new DocumentValidationError(`Unsupported DOCX compression method: ${compression}`);
    }

    offset = dataEnd;
  }

  return null;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractDocxBuffer(buf: Buffer): ExtractedSection[] {
  if (buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) {
    throw new DocumentValidationError('Invalid DOCX file signature');
  }
  const xmlBuf = extractZipEntry(buf, 'word/document.xml');
  if (!xmlBuf) {
    throw new DocumentValidationError('Malformed DOCX: missing word/document.xml');
  }

  const xml = xmlBuf.toString('utf8');
  const paragraphs: string[] = [];
  const pMatches = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [];
  for (const p of pMatches) {
    const tMatches = p.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [];
    const line = tMatches
      .map((t) => decodeXmlEntities(t.replace(/<[^>]+>/g, '')))
      .join('');
    if (line.trim()) paragraphs.push(line.trim());
  }

  const text = cleanText(paragraphs.join('\n\n'));
  if (!text) {
    throw new DocumentValidationError('DOCX contains no extractable text');
  }
  return [{ title: 'Document', text }];
}

function unescapePdfString(s: string): string {
  return s
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function extractTextFromPdfStream(streamText: string): string {
  const parts: string[] = [];
  const btBlocks = streamText.match(/BT[\s\S]*?ET/g) || [];
  for (const block of btBlocks) {
    const tjMatches = block.match(/\((?:\\.|[^\\)])*\)\s*Tj/g) || [];
    for (const m of tjMatches) {
      const inner = m.replace(/\)\s*Tj$/, '').slice(1);
      parts.push(unescapePdfString(inner));
    }
    const tjArrMatches = block.match(/\[[\s\S]*?\]\s*TJ/g) || [];
    for (const arr of tjArrMatches) {
      const innerStrings = arr.match(/\((?:\\.|[^\\)])*\)/g) || [];
      parts.push(innerStrings.map((s) => unescapePdfString(s.slice(1, -1))).join(''));
    }
  }
  return cleanText(parts.join('\n'));
}

function extractPdfBuffer(buf: Buffer): ExtractedSection[] {
  if (buf.length < 5 || buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new DocumentValidationError('Invalid PDF file signature');
  }

  const rawLatin1 = buf.toString('latin1');
  const sections: ExtractedSection[] = [];
  let pageNum = 1;

  // Extract from stream ... endstream blocks (plain or FlateDecode)
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let totalDecompressed = 0;

  while ((match = streamRegex.exec(rawLatin1)) !== null) {
    const rawStream = Buffer.from(match[1], 'latin1');
    let decodedText = '';

    // Check if zlib compressed (0x78)
    if (rawStream.length > 2 && rawStream[0] === 0x78) {
      try {
        const inflated = zlib.inflateSync(rawStream, { maxOutputLength: MAX_DECOMPRESSED_BYTES });
        totalDecompressed += inflated.length;
        if (totalDecompressed > MAX_DECOMPRESSED_BYTES) {
          throw new DocumentValidationError('PDF stream exceeds decompression limit');
        }
        decodedText = inflated.toString('latin1');
      } catch (err) {
        if (err instanceof DocumentValidationError) throw err;
        decodedText = '';
      }
    } else {
      decodedText = match[1];
    }

    if (decodedText.includes('BT') && decodedText.includes('ET')) {
      const extracted = extractTextFromPdfStream(decodedText);
      if (extracted) {
        sections.push({ title: `Page ${pageNum}`, pageNumber: pageNum, text: extracted });
        pageNum += 1;
      }
    }
  }

  if (sections.length === 0) {
    throw new DocumentValidationError('PDF contains no extractable text streams (scanned/encrypted PDFs require OCR)');
  }

  return sections;
}

function extractCsvText(raw: string): ExtractedSection[] {
  const lines = cleanText(raw).split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    throw new DocumentValidationError('CSV file is empty');
  }
  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  const rows: string[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const pairs = headers.map((h, idx) => `${h || `Col${idx + 1}`}: ${cols[idx] ?? ''}`);
    rows.push(pairs.join(' | '));
  }
  const text = rows.length > 0 ? rows.join('\n') : lines.join('\n');
  return [{ title: 'CSV Table', text }];
}

function extractMarkdownSections(raw: string): ExtractedSection[] {
  const cleaned = cleanText(raw);
  if (!cleaned) throw new DocumentValidationError('Document is empty');
  const lines = cleaned.split('\n');
  const sections: ExtractedSection[] = [];
  let currentTitle = 'Overview';
  let currentLines: string[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      if (currentLines.join('\n').trim()) {
        sections.push({ title: currentTitle, text: cleanText(currentLines.join('\n')) });
      }
      currentTitle = headingMatch[2].trim();
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }
  if (currentLines.join('\n').trim()) {
    sections.push({ title: currentTitle, text: cleanText(currentLines.join('\n')) });
  }
  return sections;
}

export function extractHtmlText(html: string, fallbackTitle = 'Web Page'): ExtractedSection[] {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch ? cleanText(decodeXmlEntities(titleMatch[1].replace(/<[^>]+>/g, ''))) : fallbackTitle;

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, '\n')
    .replace(/<style[\s\S]*?<\/style>/gi, '\n')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr|section|article)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const text = cleanText(decodeXmlEntities(stripped));
  if (!text) {
    throw new DocumentValidationError('Web page contains no extractable text');
  }
  return [{ title: pageTitle || fallbackTitle, text }];
}

export function extractDocumentBuffer(
  filename: string,
  mimeType: string | undefined,
  buf: Buffer
): ExtractedDocument {
  if (!buf || buf.length === 0) {
    throw new DocumentValidationError('Uploaded file is empty');
  }
  if (buf.length > MAX_UPLOAD_BYTES) {
    throw new DocumentValidationError(`File exceeds maximum upload limit of ${MAX_UPLOAD_BYTES} bytes`);
  }

  const normalizedFilename = normalizeFilename(filename);
  const ext = path.extname(normalizedFilename).toLowerCase();

  let sections: ExtractedSection[];

  if (ext === '.pdf') {
    if (mimeType && !mimeType.includes('pdf') && mimeType !== 'application/octet-stream') {
      throw new DocumentValidationError('MIME type mismatch for PDF file');
    }
    sections = extractPdfBuffer(buf);
  } else if (ext === '.docx') {
    if (mimeType && !mimeType.includes('wordprocessingml') && !mimeType.includes('zip') && mimeType !== 'application/octet-stream') {
      throw new DocumentValidationError('MIME type mismatch for DOCX file');
    }
    sections = extractDocxBuffer(buf);
  } else if (ext === '.txt' || ext === '.md' || ext === '.csv') {
    // Reject binary files masquerading as text
    if (buf.includes(0x00)) {
      throw new DocumentValidationError('Binary content detected in text file');
    }
    const text = buf.toString('utf8');
    if (!text.trim()) {
      throw new DocumentValidationError('Uploaded text file is empty');
    }
    if (ext === '.csv') sections = extractCsvText(text);
    else if (ext === '.md') sections = extractMarkdownSections(text);
    else sections = [{ title: normalizedFilename, text: cleanText(text) }];
  } else {
    throw new DocumentValidationError(`Unsupported file extension "${ext}". Supported: .pdf, .docx, .txt, .md, .csv`);
  }

  const fullText = sections.map((s) => (s.title ? `# ${s.title}\n${s.text}` : s.text)).join('\n\n');
  return { normalizedFilename, extension: ext, sections, fullText };
}
