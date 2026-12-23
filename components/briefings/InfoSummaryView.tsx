'use client';

/** The information summary on screen, in the worker's language — the same model the signed PDF is drawn from. */
import { useEffect, useState } from 'react';
import type { BriefingLanguage } from '@/types';
import { isRtlLanguage, loadSummaryModel, SUMMARY_LOCALE, type SummaryModel } from '@/lib/briefings/info-summary/content';
import { toUserMessage } from '@/lib/http/user-messages';

function useSummaryModel(language: BriefingLanguage, occupations: readonly string[]) {
  const key = `${language}|${occupations.join(',')}`;
  const [loaded, setLoaded] = useState<{ key: string; model: SummaryModel | null; error: string } | null>(null);
  useEffect(() => {
    let alive = true;
    loadSummaryModel(language, occupations)
      .then((model) => { if (alive) setLoaded({ key, model, error: '' }); })
      .catch((e) => { if (alive) setLoaded({ key, model: null, error: toUserMessage(e, 'טעינת תמצית המידע נכשלה — נסה שוב.') }); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key covers language + occupations
  }, [key]);
  return loaded?.key === key ? loaded : null;
}

export default function InfoSummaryView({ language, occupations, onContinue, onBack }: {
  language: BriefingLanguage;
  occupations: readonly string[];
  onContinue: () => void;
  onBack: () => void;
}) {
  const state = useSummaryModel(language, occupations);
  const m = state?.model;
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-gray-700">תמצית מידע לעובד</p>
      {!state && <p className="text-sm text-gray-500">טוען את תמצית המידע...</p>}
      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {m && (
        <article dir={isRtlLanguage(language) ? 'rtl' : 'ltr'} lang={SUMMARY_LOCALE[language]} tabIndex={0} aria-label="תמצית מידע לעובד"
          className="space-y-4 overflow-auto rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-900"
          style={{ maxHeight: 'min(65vh, 600px)' }}>
          <header>
            <h3 className="text-lg font-bold">{m.ui.title}</h3>
            <p className="mt-1 text-gray-600">{m.ui.intro}</p>
          </header>
          {m.trades.map((t) => (
            <section key={t.code}>
              <h4 className="mb-2 text-base font-bold text-orange-800">{t.title}</h4>
              <ul className="space-y-2">
                {t.rows.map(([hazard, control]) => (
                  <li key={hazard} className="rounded-lg border border-gray-200 p-3">
                    <p className="font-semibold">{hazard}</p>
                    <p className="mt-0.5 text-gray-700">{control}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-2 font-medium">{m.ui.ppe}: {m.ui.ppe_base}{t.ppe && `; ${t.ppe}`}</p>
            </section>
          ))}
          <section>
            <h4 className="mb-2 text-base font-bold text-orange-800">{m.ui.more}</h4>
            {m.topics.map((t) => (
              <div key={t.key} className="mb-3">
                <p className="font-semibold">{t.title}</p>
                <p className="text-red-700">{m.ui.danger} {t.risks}</p>
                <ul className="list-disc ps-5 text-gray-700">{t.do.map((l) => <li key={l}>{l}</li>)}</ul>
                <ul className="ps-1 text-red-700">{t.dont.map((l) => <li key={l}>✕ {l}</li>)}</ul>
              </div>
            ))}
          </section>
          <p className="font-bold">{m.ui.stop}</p>
        </article>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onContinue} disabled={!m}
          className="rounded-lg bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600 disabled:opacity-50">
          קראתי והבנתי — המשך ←
        </button>
        <button type="button" onClick={onBack} className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50">חזרה</button>
      </div>
    </div>
  );
}

/** What the worker confirms about the summary, shown above the signature. */
export function SummaryAcknowledgment({ language, occupations, onReady }: {
  language: BriefingLanguage; occupations: readonly string[]; /** Signing is allowed only while the text is on screen */ onReady: (ready: boolean) => void;
}) {
  const state = useSummaryModel(language, occupations);
  const m = state?.model;
  const ready = !!m;
  useEffect(() => { onReady(ready); }, [ready, onReady]);
  if (state?.error) return <p role="alert" className="text-sm text-red-600">{state.error}</p>;
  if (!m) return <p className="text-sm text-gray-500">טוען את תמצית המידע...</p>;
  return (
    <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-800" dir={isRtlLanguage(language) ? 'rtl' : 'ltr'} lang={SUMMARY_LOCALE[language]}>
      {m.ui.ack} <span className="font-medium">({m.trades.map((t) => t.title).join(' · ')})</span>
    </p>
  );
}
