/** Builds the summary for a set of occupations in one language — the screen and the PDF use the same model. */
import type { BriefingLanguage } from '@/types';
import { BASE_PPE, OCCUPATIONS, TOPIC_LINES } from './catalog';

export interface SummaryUi {
  title: string; basis: string; intro: string; name: string; id: string; occupations: string; date: string;
  instructor: string; company: string; trade_risks: string; hazard: string; control: string; ppe: string;
  more: string; danger: string; dont: string; stop: string; ack_title: string; ack: string;
  signature: string; copy: string; page: string;
  before: string; wrong: string; right: string; legend: string; emergency_title: string; emergency: string;
  ambulance: string; police: string; fire: string; duties_title: string; rights_title: string;
}
export interface SummaryContent {
  ui: SummaryUi;
  ppe: Record<string, string>;
  trades: Record<string, { t: string; r: string[][] }>;
  duties: string[];
  rights: string[];
  checks: Record<string, string>;
}
export interface SummaryRow { hazard: string; control: string; scene: string }
export interface BriefingContent {
  page_sign: string;
  fields: { expiry: string };
  topics: Array<{ key: string; title: string; risks: string; do: string[]; dont: string[] }>;
}
export interface SummaryModel {
  language: BriefingLanguage;
  ui: SummaryUi;
  /** "I have read this page. Worker's signature:" and "Valid until", as in the general briefing. */
  pageSign: string;
  expiry: string;
  trades: Array<{ code: string; title: string; rows: SummaryRow[]; ppe: Array<{ key: string; label: string }>; checks: string[] }>;
  topics: Array<{ key: string; title: string; risks: string; do: string[]; dont: string[]; scene: string }>;
  duties: string[];
  rights: string[];
}

/** Pictures of the summary: static files, the same for every language. */
export const pictureUrl = (name: string) => `/info-summary/${name}.png`;

export const SUMMARY_LOCALE: Record<BriefingLanguage, string> = {
  hebrew: 'he', arabic: 'ar', english: 'en', russian: 'ru', thai: 'th', sinhala: 'si', nepali: 'ne',
};
export const isRtlLanguage = (l: BriefingLanguage) => l === 'hebrew' || l === 'arabic';

export function buildSummaryModel(
  language: BriefingLanguage, content: SummaryContent, briefing: BriefingContent, occupations: readonly string[],
): SummaryModel {
  const chosen = OCCUPATIONS.filter((o) => occupations.includes(o.code));
  const topicKeys = [...new Set(chosen.flatMap((o) => o.topics))];
  return {
    language,
    ui: content.ui,
    pageSign: briefing.page_sign,
    expiry: briefing.fields.expiry,
    trades: chosen.map((o) => {
      const t = content.trades[o.code];
      return {
        code: o.code, title: t.t,
        rows: t.r.map(([hazard, control], i) => ({ hazard, control, scene: o.scenes[i] })),
        // Work boots replace the safety shoes
        ppe: [...BASE_PPE.filter((p) => p !== 'shoes' || !o.ppe.includes('boots')), ...o.ppe].map((key) => ({ key, label: content.ppe[key] })),
        checks: o.checks.map((c) => content.checks[c]),
      };
    }),
    topics: topicKeys.map((key) => {
      const t = briefing.topics.find((x) => x.key === key)!;
      const pick = TOPIC_LINES[key];
      return { key, title: t.title, risks: t.risks, do: pick.do.map((i) => t.do[i]), dont: pick.dont.map((i) => t.dont[i]), scene: pick.scene };
    }),
    duties: content.duties,
    rights: content.rights,
  };
}

type Loader = () => Promise<{ default: unknown }>;
const SUMMARY: Record<BriefingLanguage, Loader> = {
  hebrew: () => import('./hebrew.json'), arabic: () => import('./arabic.json'), english: () => import('./english.json'),
  russian: () => import('./russian.json'), thai: () => import('./thai.json'), sinhala: () => import('./sinhala.json'),
  nepali: () => import('./nepali.json'),
};
const BRIEFING: Record<BriefingLanguage, Loader> = {
  hebrew: () => import('@/scripts/briefing-docs/content/hebrew.json'), arabic: () => import('@/scripts/briefing-docs/content/arabic.json'),
  english: () => import('@/scripts/briefing-docs/content/english.json'), russian: () => import('@/scripts/briefing-docs/content/russian.json'),
  thai: () => import('@/scripts/briefing-docs/content/thai.json'), sinhala: () => import('@/scripts/briefing-docs/content/sinhala.json'),
  nepali: () => import('@/scripts/briefing-docs/content/nepali.json'),
};

export async function loadSummaryModel(language: BriefingLanguage, occupations: readonly string[]): Promise<SummaryModel> {
  try {
    const [c, b] = await Promise.all([SUMMARY[language](), BRIEFING[language]()]);
    return buildSummaryModel(language, c.default as SummaryContent, b.default as BriefingContent, occupations);
  } catch (e) {
    console.error('[info-summary] content load failed:', e);
    throw new Error('טעינת תמצית המידע נכשלה — בדוק את החיבור ונסה שוב.');
  }
}
