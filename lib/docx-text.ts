import JSZip from 'jszip';
import { XMLParser, XMLBuilder } from 'fast-xml-parser';

// Lecture / réécriture des textes (w:t) d'un .docx.
// Isomorphe : utilisable dans le navigateur comme côté serveur.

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

function isChildKey(key: string): boolean {
  return !(key.startsWith('@_') || key === '#text' || key === ':@');
}

export function extractTextsFromXml(nodes: unknown[]): string[] {
  const results: string[] = [];

  function walk(nodeList: unknown[]) {
    if (!Array.isArray(nodeList)) return;
    for (const raw of nodeList) {
      const node = raw as Record<string, unknown>;
      if (!node || typeof node !== 'object') continue;

      if ('w:t' in node) {
        const wtContent = node['w:t'] as unknown[];
        if (Array.isArray(wtContent)) {
          for (const textNode of wtContent) {
            const tn = textNode as Record<string, unknown>;
            if (tn && '#text' in tn) {
              const text = String(tn['#text']);
              if (text.trim()) results.push(text);
            }
          }
        }
      }

      for (const key of Object.keys(node)) {
        if (!isChildKey(key)) continue;
        const children = node[key];
        if (Array.isArray(children)) walk(children);
      }
    }
  }

  walk(nodes);
  return results;
}

export function replaceTextsInXml(nodes: unknown[], translations: Map<string, string>): void {
  if (!Array.isArray(nodes)) return;
  for (const raw of nodes) {
    const n = raw as Record<string, unknown>;
    if (!n || typeof n !== 'object') continue;

    if ('w:t' in n) {
      const wtContent = n['w:t'] as unknown[];
      if (Array.isArray(wtContent)) {
        for (const textNode of wtContent) {
          const tn = textNode as Record<string, unknown>;
          if (tn && '#text' in tn) {
            const translated = translations.get(String(tn['#text']));
            if (translated) tn['#text'] = translated;
          }
        }
      }
    }

    for (const key of Object.keys(n)) {
      if (!isChildKey(key)) continue;
      const children = n[key];
      if (Array.isArray(children)) replaceTextsInXml(children, translations);
    }
  }
}

export interface LoadedDocx {
  zip: JSZip;
  parsed: unknown[];
  uniqueTexts: string[];
}

export async function loadDocx(data: ArrayBuffer): Promise<LoadedDocx> {
  const zip = await JSZip.loadAsync(data);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Fichier document.xml introuvable dans le .docx');
  }
  const xmlContent = await docFile.async('string');
  const parsed = new XMLParser(parserOptions).parse(xmlContent) as unknown[];
  const uniqueTexts = Array.from(new Set(extractTextsFromXml(parsed)));
  return { zip, parsed, uniqueTexts };
}

export async function buildTranslatedDocx(
  doc: LoadedDocx,
  translations: Map<string, string>
): Promise<Blob> {
  replaceTextsInXml(doc.parsed, translations);
  const newXml = new XMLBuilder(builderOptions).build(doc.parsed);
  doc.zip.file('word/document.xml', newXml);
  return doc.zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
