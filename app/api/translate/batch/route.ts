import { NextResponse } from 'next/server';
import { getTerms } from '@/lib/glossary-service';
import { translateBatch } from '@/lib/translation-service';

export const runtime = 'nodejs';
export const maxDuration = 26;

const MAX_TEXTS = 20;

// Traduit UN lot de textes. Le navigateur découpe le document et appelle
// cette route plusieurs fois, pour rester sous la limite de durée Netlify.
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const texts: unknown = body?.texts;
    const sourceLang = typeof body?.sourceLang === 'string' ? body.sourceLang : 'FR';
    const targetLang = typeof body?.targetLang === 'string' ? body.targetLang : 'EN';
    const useGlossary = body?.useGlossary !== false;

    if (!Array.isArray(texts) || texts.some((t) => typeof t !== 'string')) {
      return NextResponse.json({ error: 'Paramètre "texts" invalide' }, { status: 400 });
    }
    if (texts.length === 0) {
      return NextResponse.json({ translations: [] });
    }
    if (texts.length > MAX_TEXTS) {
      return NextResponse.json(
        { error: `Maximum ${MAX_TEXTS} textes par lot` },
        { status: 400 }
      );
    }

    const glossaryTerms = useGlossary ? await getTerms(sourceLang, targetLang) : [];

    const translations = await translateBatch({
      texts: texts as string[],
      sourceLang,
      targetLang,
      glossaryTerms,
    });

    return NextResponse.json({ translations });
  } catch (err) {
    console.error('[translate/batch] Erreur:', err);
    const message = err instanceof Error ? err.message : 'Erreur interne';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
