'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader as Loader2 } from 'lucide-react';
import { prepareDocx, buildTranslatedDocx } from '@/lib/docx-text';

const BATCH_SIZE = 20;
const CONCURRENCY = 4;

interface TranslationProgressProps {
  sourceLang: string;
  targetLang: string;
  file: File | null;
  useGlossary: boolean;
  progress: number;
  onProgress: (pct: number) => void;
  onComplete: (blob: Blob, filename: string) => void;
  onError: (message: string) => void;
}

export function TranslationProgress({
  sourceLang,
  targetLang,
  file,
  useGlossary,
  progress,
  onProgress,
  onComplete,
  onError,
}: TranslationProgressProps) {
  const startedRef = useRef(false);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (startedRef.current || !file) return;
    startedRef.current = true;

    const doTranslate = async () => {
      try {
        onProgress(2);

        // 1. Lecture du .docx dans le navigateur
        const doc = await prepareDocx(await file.arrayBuffer(), sourceLang, targetLang);
        const texts = doc.uniqueTexts;
        if (texts.length === 0) {
          throw new Error('Aucun texte à traduire dans ce document.');
        }

        const batches: string[][] = [];
        for (let i = 0; i < texts.length; i += BATCH_SIZE) {
          batches.push(texts.slice(i, i + BATCH_SIZE));
        }

        // 2. Traduction lot par lot (requêtes courtes, en parallèle)
        const translationMap = new Map<string, string>();
        let done = 0;
        let next = 0;
        const startedAt = Date.now();
        onProgress(5);

        const worker = async () => {
          while (next < batches.length) {
            const batch = batches[next++];
            const translations = await translateBatchWithRetry(batch);
            batch.forEach((t, j) => translationMap.set(t, translations[j]));
            done++;
            onProgress(5 + Math.round((done / batches.length) * 90));
            const perBatch = (Date.now() - startedAt) / done;
            setEtaSeconds(Math.ceil(((batches.length - done) * perBatch) / CONCURRENCY / 1000));
          }
        };

        const translateBatchWithRetry = async (batch: string[]): Promise<string[]> => {
          let lastError: unknown;
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              const res = await fetch('/api/translate/batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ texts: batch, sourceLang, targetLang, useGlossary }),
              });
              const text = await res.text();
              let data: { translations?: string[]; error?: string } = {};
              try {
                data = JSON.parse(text);
              } catch {
                throw new Error(`Le serveur a renvoyé une réponse invalide (${res.status}).`);
              }
              if (!res.ok || !data.translations) {
                throw new Error(data.error || `Erreur de traduction (${res.status})`);
              }
              return data.translations;
            } catch (err) {
              lastError = err;
              await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
            }
          }
          throw lastError instanceof Error ? lastError : new Error('Erreur de traduction');
        };

        await Promise.all(
          Array.from({ length: Math.min(CONCURRENCY, batches.length) }, () => worker())
        );

        // 3. Reconstruction du .docx traduit
        const blob = await buildTranslatedDocx(doc, translationMap);
        const outputFilename = file.name.replace(/\.docx$/i, `_${targetLang}.docx`);

        onProgress(100);
        setTimeout(() => onComplete(blob, outputFilename), 500);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur de traduction';
        onError(message);
      }
    };

    doTranslate();
  }, [file, sourceLang, targetLang, useGlossary, onProgress, onComplete, onError]);


  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded border border-border bg-white p-8 text-center">
        <Loader2 className="mx-auto h-10 w-10 animate-spin text-jac-red" />
        <h3 className="mt-4 text-lg font-bold text-jac-dark">
          Traduction en cours...
        </h3>
        <p className="mt-1 text-sm text-jac-text-secondary">
          {sourceLang} → {targetLang}
        </p>

        <div className="mt-6 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-jac-text-secondary">Progression</span>
            <span className="font-mono font-medium text-jac-dark">{progress}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-jac-bg-alt">
            <div
              className="h-full rounded-full bg-jac-red transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-xs text-jac-text-secondary">
            {etaSeconds === null
              ? 'Préparation du document...'
              : `Temps restant estimé : ~${etaSeconds}s`}
          </p>
        </div>
      </div>
    </div>
  );
}
