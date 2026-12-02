// Registre unique des langues de DocPropag.
// Source des priorités : « JAC Machines — Langues prioritaires du site » (02/12/2026).

export type LanguageGroup =
  | 'Langues actuelles'
  | 'Décidées'
  | 'Priorité 1'
  | 'Priorité 2'
  | 'Priorité 3'
  | 'Non prioritaires';

export interface Language {
  /** Code utilisé dans l'app, le glossaire et les noms de fichiers */
  code: string;
  /** Libellé affiché dans l'interface (en français) */
  label: string;
  /** Nom de la langue dans la langue elle-même (repère de page des notices) */
  native: string;
  /** Description donnée à Claude dans le prompt */
  prompt: string;
  /** Intitulé « Traduction de la notice originale » (couverture des notices) */
  heading: string;
  group: LanguageGroup;
  rtl?: boolean;
}

export const LANGUAGES: Language[] = [
  // Langues actuelles du site
  { code: 'FR', label: 'Français', native: 'Français', prompt: 'français', heading: 'Traduction de la notice d’utilisation originale', group: 'Langues actuelles' },
  { code: 'EN', label: 'Anglais', native: 'English', prompt: 'anglais', heading: 'Translation of original user instructions', group: 'Langues actuelles' },
  { code: 'DE', label: 'Allemand', native: 'Deutsch', prompt: 'allemand', heading: 'Übersetzung der Originalanleitung', group: 'Langues actuelles' },
  { code: 'NL', label: 'Néerlandais', native: 'Nederlands', prompt: 'néerlandais', heading: 'Vertaling van de originele gebruikershandleiding', group: 'Langues actuelles' },
  { code: 'ES', label: 'Espagnol', native: 'Español', prompt: 'espagnol', heading: 'Traducción del manual de uso original', group: 'Langues actuelles' },
  { code: 'IT', label: 'Italien', native: 'Italiano', prompt: 'italien', heading: 'Traduzione delle istruzioni originali', group: 'Langues actuelles' },
  { code: 'RU', label: 'Russe', native: 'Русский', prompt: 'russe', heading: 'Перевод оригинального руководства по эксплуатации', group: 'Langues actuelles' },

  // Décidées
  { code: 'PL', label: 'Polonais', native: 'Polski', prompt: 'polonais', heading: 'Tłumaczenie oryginalnej instrukcji obsługi', group: 'Décidées' },
  { code: 'FR-CA', label: 'Français (Canada)', native: 'Français (Canada)', prompt: 'français du Canada (Québec) : vocabulaire, orthographe et typographie en usage au Québec', heading: 'Traduction de la notice d’utilisation originale', group: 'Décidées' },
  { code: 'PT-PT', label: 'Portugais (Portugal)', native: 'Português', prompt: 'portugais européen (Portugal)', heading: 'Tradução do manual de instruções original', group: 'Décidées' },
  { code: 'PT-BR', label: 'Portugais (Brésil)', native: 'Português (Brasil)', prompt: 'portugais du Brésil', heading: 'Tradução do manual de instruções original', group: 'Décidées' },

  // Priorité 1
  { code: 'JA', label: 'Japonais', native: '日本語', prompt: 'japonais', heading: '取扱説明書原本の翻訳', group: 'Priorité 1' },
  { code: 'KO', label: 'Coréen', native: '한국어', prompt: 'coréen', heading: '원본 사용 설명서 번역', group: 'Priorité 1' },

  // Priorité 2
  { code: 'SV', label: 'Suédois', native: 'Svenska', prompt: 'suédois', heading: 'Översättning av originalbruksanvisningen', group: 'Priorité 2' },
  { code: 'CS', label: 'Tchèque', native: 'Čeština', prompt: 'tchèque', heading: 'Překlad původního návodu k použití', group: 'Priorité 2' },
  { code: 'ZH', label: 'Chinois simplifié', native: '简体中文', prompt: 'chinois simplifié (Chine continentale)', heading: '原始使用说明书的翻译', group: 'Priorité 2' },

  // Priorité 3
  { code: 'DA', label: 'Danois', native: 'Dansk', prompt: 'danois', heading: 'Oversættelse af den originale brugsanvisning', group: 'Priorité 3' },
  { code: 'RO', label: 'Roumain', native: 'Română', prompt: 'roumain', heading: 'Traducerea instrucțiunilor de utilizare originale', group: 'Priorité 3' },
  { code: 'FI', label: 'Finnois', native: 'Suomi', prompt: 'finnois', heading: 'Alkuperäisten käyttöohjeiden käännös', group: 'Priorité 3' },
  { code: 'HU', label: 'Hongrois', native: 'Magyar', prompt: 'hongrois', heading: 'Az eredeti használati utasítás fordítása', group: 'Priorité 3' },
  { code: 'UK', label: 'Ukrainien', native: 'Українська', prompt: 'ukrainien', heading: 'Переклад оригінальної інструкції з експлуатації', group: 'Priorité 3' },
  { code: 'TH', label: 'Thaï', native: 'ไทย', prompt: 'thaï', heading: 'คำแปลของคู่มือการใช้งานต้นฉบับ', group: 'Priorité 3' },
  { code: 'ID', label: 'Indonésien', native: 'Bahasa Indonesia', prompt: 'indonésien', heading: 'Terjemahan petunjuk penggunaan asli', group: 'Priorité 3' },
  { code: 'VI', label: 'Vietnamien', native: 'Tiếng Việt', prompt: 'vietnamien', heading: 'Bản dịch hướng dẫn sử dụng gốc', group: 'Priorité 3' },
  { code: 'NB', label: 'Norvégien', native: 'Norsk', prompt: 'norvégien (bokmål)', heading: 'Oversettelse av original bruksanvisning', group: 'Priorité 3' },

  // Non prioritaires
  { code: 'LT', label: 'Lituanien', native: 'Lietuvių', prompt: 'lituanien', heading: 'Originalios naudojimo instrukcijos vertimas', group: 'Non prioritaires' },
  { code: 'LV', label: 'Letton', native: 'Latviešu', prompt: 'letton', heading: 'Oriģinālās lietošanas instrukcijas tulkojums', group: 'Non prioritaires' },
  { code: 'ET', label: 'Estonien', native: 'Eesti', prompt: 'estonien', heading: 'Originaalkasutusjuhendi tõlge', group: 'Non prioritaires' },
  { code: 'AR', label: 'Arabe', native: 'العربية', prompt: 'arabe (standard moderne)', heading: 'ترجمة دليل الاستخدام الأصلي', group: 'Non prioritaires', rtl: true },
];

/** Langues de référence : le français d'abord, l'anglais ensuite. */
export const SOURCE_LANGUAGES = ['FR', 'EN'];

export const LANGUAGE_GROUPS: LanguageGroup[] = [
  'Langues actuelles',
  'Décidées',
  'Priorité 1',
  'Priorité 2',
  'Priorité 3',
  'Non prioritaires',
];

export function getLanguage(code: string): Language | undefined {
  return LANGUAGES.find((l) => l.code === code);
}

export function promptLanguage(code: string): string {
  const lang = getLanguage(code);
  return lang ? `${lang.prompt} (${code})` : code;
}
