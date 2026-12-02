import JSZip from 'jszip';
import { XMLParser, XMLBuilder } from 'fast-xml-parser';

// Lecture / réécriture des textes (w:t) d'un .docx.
// Isomorphe : utilisable dans le navigateur comme côté serveur.
//
// Deux modes :
// - "inplace"  : document monolingue → tous les textes sont traduits sur place.
// - "section"  : manuel multilingue (une section par langue) → la section de la
//                langue source est dupliquée, traduite, et ajoutée à la fin du
//                document comme nouvelle section. Les autres langues sont intactes.

type XmlNode = Record<string, unknown>;

const parserOptions = {
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  preserveOrder: true,
  trimValues: false,
  cdataPropName: '__cdata',
  commentPropName: '__comment',
};

const builderOptions = {
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  preserveOrder: true,
  suppressEmptyNode: false,
  format: false,
};

// Nom de chaque langue tel qu'il apparaît dans les manuels JAC (repère de page).
export const LANGUAGE_LABELS: Record<string, string[]> = {
  EN: ['English'],
  FR: ['Français', 'Francais'],
  DE: ['Deutsch'],
  NL: ['Nederlands'],
  ES: ['Español', 'Espanol'],
  IT: ['Italiano'],
  RU: ['Русский'],
  PL: ['Polski'],
  AR: ['العربية', 'عربي'],
};

function isChildKey(key: string): boolean {
  return !(key.startsWith('@_') || key === '#text' || key === ':@');
}

function children(node: XmlNode): unknown[][] {
  const out: unknown[][] = [];
  for (const key of Object.keys(node)) {
    if (!isChildKey(key)) continue;
    const c = node[key];
    if (Array.isArray(c)) out.push(c);
  }
  return out;
}

function forEachTextNode(nodes: unknown[], fn: (tn: XmlNode) => void): void {
  if (!Array.isArray(nodes)) return;
  for (const raw of nodes) {
    const node = raw as XmlNode;
    if (!node || typeof node !== 'object') continue;
    if ('w:t' in node && Array.isArray(node['w:t'])) {
      for (const t of node['w:t'] as unknown[]) {
        const tn = t as XmlNode;
        if (tn && '#text' in tn) fn(tn);
      }
    }
    for (const c of children(node)) forEachTextNode(c, fn);
  }
}

export function extractTextsFromXml(nodes: unknown[]): string[] {
  const results: string[] = [];
  forEachTextNode(nodes, (tn) => {
    const text = String(tn['#text']);
    if (text.trim()) results.push(text);
  });
  return results;
}

export function replaceTextsInXml(nodes: unknown[], translations: Map<string, string>): void {
  forEachTextNode(nodes, (tn) => {
    const translated = translations.get(String(tn['#text']));
    if (translated) tn['#text'] = translated;
  });
}

function nodeText(node: unknown): string {
  const parts: string[] = [];
  forEachTextNode([node], (tn) => parts.push(String(tn['#text'])));
  return parts.join('').replace(/\s+/g, ' ').trim();
}

function findBody(parsed: unknown[]): unknown[] {
  for (const raw of parsed) {
    const n = raw as XmlNode;
    if (n && Array.isArray(n['w:document'])) {
      for (const c of n['w:document'] as unknown[]) {
        const cn = c as XmlNode;
        if (cn && Array.isArray(cn['w:body'])) return cn['w:body'] as unknown[];
      }
    }
  }
  throw new Error('Corps du document (w:body) introuvable');
}

// ---------------------------------------------------------------------------
// Détection des sections de langue
// ---------------------------------------------------------------------------

export interface LanguageSection {
  lang: string;
  start: number; // index inclus dans w:body
  end: number; // index inclus dans w:body
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function labelLang(text: string): string | null {
  if (!text) return null;
  for (const [lang, labels] of Object.entries(LANGUAGE_LABELS)) {
    for (const label of labels) {
      const re = new RegExp(`^(?:${escapeRegExp(label)}\\s*)+$`, 'i');
      if (re.test(text)) return lang;
    }
  }
  return null;
}

// Une section commence par le titre du produit, suivi du sommaire dont la
// première entrée est « 1 XXXXX ........ 5 ». Chaque page de la section porte
// le nom de la langue (English, Français, ...).
export function detectLanguageSections(body: unknown[]): LanguageSection[] {
  const texts = body.map(nodeText);
  const tocStarts: number[] = [];
  texts.forEach((t, i) => {
    if (/^1\s+\S.*\.{5,}/.test(t)) tocStarts.push(i);
  });

  const sections: LanguageSection[] = [];
  for (let k = 0; k < tocStarts.length; k++) {
    const start = Math.max(0, tocStarts[k] - 1);
    let end = k + 1 < tocStarts.length ? tocStarts[k + 1] - 2 : body.length - 1;
    // Ne pas embarquer le sectPr final du document
    while (end > start && 'w:sectPr' in (body[end] as XmlNode)) end--;

    const counts: Record<string, number> = {};
    for (let i = start; i <= end; i++) {
      const lang = labelLang(texts[i]);
      if (lang) counts[lang] = (counts[lang] || 0) + 1;
    }
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (best) sections.push({ lang: best[0], start, end });
  }

  // Un manuel multilingue a au moins 2 sections de langues différentes
  const distinct = new Set(sections.map((s) => s.lang));
  return distinct.size >= 2 ? sections : [];
}

// Nettoie une copie de nœuds pour éviter les identifiants en double
// (Word signale sinon un fichier « illisible »).
function sanitizeClone(nodes: unknown[], nextDocPrId: { value: number }): void {
  const walk = (list: unknown[]) => {
    if (!Array.isArray(list)) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const node = list[i] as XmlNode;
      if (!node || typeof node !== 'object') continue;
      if ('w:bookmarkStart' in node || 'w:bookmarkEnd' in node) {
        list.splice(i, 1);
        continue;
      }
      const attrs = node[':@'] as XmlNode | undefined;
      if (attrs) {
        delete attrs['@_w14:paraId'];
        delete attrs['@_w14:textId'];
        if ('wp:docPr' in node) attrs['@_id'] = String(nextDocPrId.value++);
      }
      for (const c of children(node)) walk(c);
    }
  };
  walk(nodes);
}

function maxDocPrId(nodes: unknown[]): number {
  let max = 0;
  const walk = (list: unknown[]) => {
    if (!Array.isArray(list)) return;
    for (const raw of list) {
      const node = raw as XmlNode;
      if (!node || typeof node !== 'object') continue;
      const attrs = node[':@'] as XmlNode | undefined;
      if ('wp:docPr' in node && attrs) max = Math.max(max, Number(attrs['@_id']) || 0);
      for (const c of children(node)) walk(c);
    }
  };
  walk(nodes);
  return max;
}

const PAGE_BREAK: XmlNode = {
  'w:p': [{ 'w:r': [{ 'w:br': [], ':@': { '@_w:type': 'page' } }] }],
};


// Intitulé « Traduction de la notice originale » par langue cible (couverture).
const TRANSLATION_HEADING: Record<string, string> = {
  EN: 'Translation of original user instructions',
  FR: 'Traduction de la notice d’utilisation originale',
  DE: 'Übersetzung der Originalanleitung',
  NL: 'Vertaling van de originele gebruikershandleiding',
  ES: 'Traducción del manual de uso original',
  IT: 'Traduzione delle istruzioni originali',
  RU: 'Перевод оригинального руководства по эксплуатации',
  PL: 'Tłumaczenie oryginalnej instrukcji obsługi',
};

// Lignes de sommaire : « 5.1 Titre ........ 9 5.2 Autre titre ..... 9 ».
// Seuls les titres sont traduits ; numéros, pointillés et pages sont conservés.
const LEADER_RE = /(\s*\.{4,}\s*\d*\s*)/;

interface TocPart {
  prefix: string;
  title: string;
  suffix: string;
}

function parseToc(text: string): TocPart[] | null {
  if (!/\.{4,}/.test(text)) return null;
  const pieces = text.split(LEADER_RE);
  const parts: TocPart[] = [];
  for (let i = 0; i < pieces.length; i += 2) {
    const entry = pieces[i] ?? '';
    const leader = pieces[i + 1] ?? '';
    const m = entry.match(/^(\s*\d+(?:\.\d+)*\.?\s*)?([\s\S]*?)(\s*)$/);
    const prefix = m?.[1] ?? '';
    const title = m?.[2] ?? '';
    parts.push({ prefix, title, suffix: (m?.[3] ?? '') + leader });
  }
  return parts;
}

function hasLetters(t: string): boolean {
  return /\p{L}/u.test(t);
}

// Certains fichiers (conversion PDF → Word) coupent un mot en plusieurs runs :
// « A » + « TTENTION ». On recolle ces fragments dans le premier run pour que
// le mot soit traduit en entier.
function runTextNodes(pChildren: unknown[]): XmlNode[] {
  const out: XmlNode[] = [];
  for (const raw of pChildren) {
    const n = raw as XmlNode;
    if (!n || typeof n !== 'object') continue;
    if (Array.isArray(n['w:r'])) {
      for (const rc of n['w:r'] as unknown[]) {
        const rn = rc as XmlNode;
        if (rn && Array.isArray(rn['w:t'])) {
          for (const t of rn['w:t'] as unknown[]) {
            const tn = t as XmlNode;
            if (tn && '#text' in tn) out.push(tn);
          }
        }
      }
    } else {
      for (const key of ['w:hyperlink', 'w:smartTag', 'w:ins']) {
        if (Array.isArray(n[key])) out.push(...runTextNodes(n[key] as unknown[]));
      }
    }
  }
  return out;
}

function mergeSplitWords(nodes: unknown[]): void {
  const walk = (list: unknown[]) => {
    if (!Array.isArray(list)) return;
    for (const raw of list) {
      const node = raw as XmlNode;
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node['w:p'])) {
        const tns = runTextNodes(node['w:p'] as unknown[]);
        for (let i = tns.length - 1; i > 0; i--) {
          const a = String(tns[i - 1]['#text']);
          const b = String(tns[i]['#text']);
          if (/\p{L}$/u.test(a) && /^\p{L}/u.test(b)) {
            tns[i - 1]['#text'] = a + b;
            tns[i]['#text'] = '';
          }
        }
      }
      for (const c of children(node)) walk(c);
    }
  };
  walk(nodes);
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

export interface PreparedDocx {
  zip: JSZip;
  parsed: unknown[];
  /** Nœuds dont les textes doivent être traduits */
  targets: unknown[];
  /** Textes uniques à traduire (sans espaces de début/fin) */
  uniqueTexts: string[];
  /** Traductions forcées (ex. repère de langue « Français » → « Polski ») */
  fixed: Map<string, string>;
  /** Lignes de sommaire découpées (clé = texte d'origine sans espaces de bord) */
  toc: Map<string, TocPart[]>;
  mode: 'inplace' | 'section';
  sections: LanguageSection[];
}

export async function prepareDocx(
  data: ArrayBuffer,
  sourceLang: string,
  targetLang: string
): Promise<PreparedDocx> {
  const zip = await JSZip.loadAsync(data);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Fichier document.xml introuvable dans le .docx');
  }
  const xmlContent = await docFile.async('string');
  const parsed = new XMLParser(parserOptions).parse(xmlContent) as unknown[];
  const body = findBody(parsed);
  const sections = detectLanguageSections(body);
  const fixed = new Map<string, string>();

  let targets: unknown[];
  let mode: PreparedDocx['mode'];

  if (sections.length === 0) {
    mode = 'inplace';
    targets = body;
  } else {
    mode = 'section';
    const found = sections.map((s) => s.lang).join(', ');
    const source = sections.find((s) => s.lang === sourceLang);
    if (!source) {
      throw new Error(
        `Document multilingue : aucune section ${sourceLang} trouvée (sections détectées : ${found}).`
      );
    }
    if (sections.some((s) => s.lang === targetLang)) {
      throw new Error(
        `Le document contient déjà une section ${targetLang} (sections détectées : ${found}).`
      );
    }

    const clone = JSON.parse(
      JSON.stringify(body.slice(source.start, source.end + 1))
    ) as unknown[];
    sanitizeClone(clone, { value: maxDocPrId(body) + 1 });

    const last = sections[sections.length - 1];
    body.splice(last.end + 1, 0, JSON.parse(JSON.stringify(PAGE_BREAK)), ...clone);
    targets = [...clone];

    // Couverture : ajoute la langue cible dans la liste « EN – FR – … » et
    // une entrée dans le sommaire général (copie de l'entrée de la langue source).
    const preambleEnd = sections[0].start;
    forEachTextNode(body.slice(0, preambleEnd), (tn) => {
      const t = String(tn['#text']);
      if (/^\s*([A-Z]{2}\s*[–-]\s*)+[A-Z]{2}\s*$/.test(t) && !t.includes(targetLang)) {
        tn['#text'] = t.replace(/\s*$/, '') + ` – ${targetLang} `;
      }
    });
    const coverTexts = body.slice(0, preambleEnd).map(nodeText);
    const entryIdx = coverTexts.findIndex((t) => t.startsWith(`${sourceLang}-`));
    const lastTocIdx = coverTexts.reduce((acc, t, i) => (/\.{5,}/.test(t) ? i : acc), -1);
    if (entryIdx >= 0 && lastTocIdx >= entryIdx) {
      const hasTitleLine = !/\.{5,}/.test(coverTexts[entryIdx]) && /\.{5,}/.test(coverTexts[entryIdx + 1] || '');
      const entry = JSON.parse(
        JSON.stringify(body.slice(entryIdx, entryIdx + (hasTitleLine ? 2 : 1)))
      ) as unknown[];
      sanitizeClone(entry, { value: maxDocPrId(body) + 1000 });
      const heading = TRANSLATION_HEADING[targetLang];
      forEachTextNode([entry[0]], (tn) => {
        const t = String(tn['#text']);
        const m = t.match(/^(\s*)[A-Z]{2}-(\s*)([\s\S]*)$/);
        if (m) {
          const rest = m[3].trim() && !/\.{4,}/.test(m[3]) ? (heading ?? m[3]) + ' ' : m[3];
          tn['#text'] = `${m[1]}${targetLang}-${m[2]}${rest}`;
          const done = String(tn['#text']).trim();
          if (!/\.{4,}/.test(done)) fixed.set(done, done);
        } else if (heading && hasLetters(t) && !/\.{4,}/.test(t)) {
          fixed.set(t.trim(), heading);
        }
      });
      body.splice(lastTocIdx + 1, 0, ...entry);
      targets.push(...entry);
    }

    const targetLabel = LANGUAGE_LABELS[targetLang]?.[0];
    if (targetLabel) {
      for (const label of LANGUAGE_LABELS[sourceLang] || []) fixed.set(label, targetLabel);
    }
  }

  mergeSplitWords(targets);
  const toc = new Map<string, TocPart[]>();
  const wanted = new Set<string>();
  for (const raw of extractTextsFromXml(targets)) {
    const core = raw.trim();
    if (!hasLetters(core) || fixed.has(core)) continue;
    const parts = parseToc(core);
    if (parts) {
      toc.set(core, parts);
      for (const p of parts) if (hasLetters(p.title)) wanted.add(p.title.trim());
    } else {
      wanted.add(core);
    }
  }
  const uniqueTexts = Array.from(wanted);

  return { zip, parsed, targets, uniqueTexts, fixed, toc, mode, sections };
}

/**
 * Applique les traductions (clé = texte sans espaces de début/fin) en
 * conservant les espaces d'origine autour de chaque segment.
 */
export async function buildTranslatedDocx(
  doc: PreparedDocx,
  translations: Map<string, string>
): Promise<Blob> {
  const all = new Map<string, string>([...Array.from(translations), ...Array.from(doc.fixed)]);
  forEachTextNode(doc.targets, (tn) => {
    const original = String(tn['#text']);
    const core = original.trim();
    let translated = all.get(core);
    const parts = doc.toc.get(core);
    if (!translated && parts) {
      translated = parts
        .map((p) => p.prefix + (all.get(p.title.trim())?.trim() ?? p.title) + p.suffix)
        .join('');
    }
    if (!core || !translated) return;
    const lead = original.match(/^\s*/)?.[0] ?? '';
    const trail = original.match(/\s*$/)?.[0] ?? '';
    tn['#text'] = lead + translated.trim() + trail;
  });

  const newXml = new XMLBuilder(builderOptions).build(doc.parsed);
  doc.zip.file('word/document.xml', newXml);
  return doc.zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
