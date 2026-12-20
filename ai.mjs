// Configurable OpenAI-compatible AI bridge (pattern: one isolated Hermes profile per app, loopback API).
// Configure via env:
//   HERMES_API_BASE  (e.g. http://127.0.0.1:9173/v1) or OPENAI_API_BASE; fallback 'none' (AI disabled)
//   HERMES_API_KEY   or OPENAI_API_KEY; fallback 'none'
//   HERMES_MODEL     or OPENAI_MODEL (default 'forma-coach')
// Plus local document parsing for PDF/Word/Excel via system unzip & pdftoppm.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rawBase = () => (process.env.HERMES_API_BASE || process.env.OPENAI_API_BASE || 'none').trim();
const rawKey = () => (process.env.HERMES_API_KEY || process.env.OPENAI_API_KEY || 'none').trim();
const modelName = () => (process.env.HERMES_MODEL || process.env.OPENAI_MODEL || 'forma-coach').trim();

export function isConfigured() {
  const b = rawBase();
  const k = rawKey();
  return Boolean(b && b.toLowerCase() !== 'none' && k && k.toLowerCase() !== 'none');
}

function completionsUrl() {
  const b = rawBase().replace(/\/+$/, '');
  return b.endsWith('/chat/completions') ? b : `${b}/chat/completions`;
}

// content: string or array of {type:'text'|'image_url'} parts. Returns assistant text.
export async function ask(system, messages, ms = 150000) {
  if (!isConfigured()) {
    throw new Error('AI provider not configured (HERMES_API_BASE / HERMES_API_KEY)');
  }
  const r = await fetch(completionsUrl(), {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + rawKey(),
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      model: modelName(),
      messages: [{ role: 'system', content: system }, ...messages]
    }),
    signal: AbortSignal.timeout(ms)
  });
  if (!r.ok) throw new Error('AI ' + r.status);
  const j = await r.json();
  return String(j.choices?.[0]?.message?.content || '');
}

// Extract first JSON object from model reply (models sometimes wrap output in ```json fences).
export function json(t) {
  const s = t.indexOf('{'), e = t.lastIndexOf('}');
  if (s < 0 || e < s) return null;
  try { return JSON.parse(t.slice(s, e + 1)); } catch { return null; }
}

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const unzip = (f, inner) => execFileSync('unzip', ['-p', f, inner], { maxBuffer: 8e6, stdio: ['ignore', 'pipe', 'ignore'], timeout: 10000 }).toString('utf8');

// Detect real format from magic bytes (never trust filename extension): img | pdf | docx | xlsx | null
export function kind(buf) {
  if (buf.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
      buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
      (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP')) return 'img';
  if (buf.toString('ascii', 0, 5) === '%PDF-') return 'pdf';
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    const d = tmp(), f = path.join(d, 'f');
    try {
      fs.writeFileSync(f, buf);
      const l = execFileSync('unzip', ['-Z1', f], { maxBuffer: 2e6, stdio: ['ignore', 'pipe', 'ignore'], timeout: 10000 }).toString();
      return l.includes('word/document.xml') ? 'docx' : l.includes('xl/workbook.xml') ? 'xlsx' : null;
    } catch { return null; }
    finally { fs.rmSync(d, { recursive: true, force: true }); }
  }
  return null;
}

export function mime(buf) {
  return buf[0] === 255 ? 'image/jpeg' : buf[0] === 137 ? 'image/png' : 'image/webp';
}

export function text(buf, k) {
  const d = tmp(), f = path.join(d, 'f');
  try {
    fs.writeFileSync(f, buf);
    if (k === 'docx') {
      return dec(
        unzip(f, 'word/document.xml')
          .replace(/<\/w:tc>/g, ' | ')
          .replace(/<\/w:p>/g, '\n')
          .replace(/<w:tab\/>/g, '\t')
          .replace(/<[^>]+>/g, '')
      ).slice(0, 20000);
    }
    const ss = [...unzip(f, 'xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)]
      .map(m => dec([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
    const names = execFileSync('unzip', ['-Z1', f], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString().split('\n').filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).slice(0, 6);
    let out = '';
    for (const n of names) {
      out += '--- foglio ---\n';
      for (const r of unzip(f, n).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
        const cells = [...r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(c => {
          const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] || '')?.[1];
          const is = /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[2] || '')?.[1];
          return /t="s"/.test(c[1]) ? ss[+v] ?? '' : dec(is ?? v ?? '');
        });
        if (cells.some(Boolean)) out += cells.join(' | ') + '\n';
      }
    }
    return out.slice(0, 20000);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
}

// PDF -> up to 4 PNG pages (data URLs)
export function pdfImages(buf) {
  const d = tmp(), f = path.join(d, 'f.pdf');
  try {
    fs.writeFileSync(f, buf);
    const bin = process.env.PDFTOPPM || 'pdftoppm';
    execFileSync(bin, ['-r', '110', '-png', '-f', '1', '-l', '4', f, path.join(d, 'p')], { stdio: 'ignore', timeout: 30000 });
    return fs.readdirSync(d).filter(n => n.endsWith('.png')).sort()
      .map(n => 'data:image/png;base64,' + fs.readFileSync(path.join(d, n)).toString('base64'));
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
}
