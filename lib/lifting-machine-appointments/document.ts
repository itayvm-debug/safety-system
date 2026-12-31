/** מינוי מפעיל מכונת הרמה כמסמך PDF, בעמוד אחד גם עם כמה כלים — בדפדפן בלבד. */
import { POWER_TYPE_LABELS, type AppointmentMachine, type PowerType } from '@/types';
import { IllustratedDoc, illustratedPdf, loadImage } from '@/lib/documents/illustrated-doc';
import { formatDateIL } from '@/lib/utils/date';
import { appointerDeclaration, FORM_SOURCE, operatorDeclaration } from './form';

export interface SignedAppointment {
  logoUrl: string | null;
  date: string;
  appointer: { name: string; role: string; phone: string; address: string; zip: string };
  machines: readonly AppointmentMachine[];
  operator: { name: string; idLabel: string; id: string; fatherName: string; birthYear: string; profession: string; address: string };
  appointerSignature: string;
  operatorSignature: string;
}

const INK = '#111827', MUTED = '#6b7280', LINE = '#d8dee8', SOFT = '#f6f8fb', ACCENT = '#ea580c';
const GAP = 6;
type Cell = readonly [label: string, value: string];

class AppointmentDoc extends IllustratedDoc {
  part(letter: string, title: string, keep: number): void {
    this.ensure(28 + keep);
    this.y += 8;
    this.block(`(${letter})`, 0, this.y, 22, { size: 12, bold: true, color: ACCENT });
    this.block(title, 22, this.y, this.width - 22, { size: 12, bold: true, color: INK });
    this.y += 20;
  }

  /** Label over value, three equal columns; a row with a single cell takes the full width. */
  cells(rows: ReadonlyArray<readonly Cell[]>): void {
    const value = { size: 11.5, bold: true, color: INK };
    for (const row of rows) {
      const w = row.length === 1 ? this.width : (this.width - 2 * GAP) / 3;
      const h = 23 + Math.max(...row.map(([, v]) => this.measure(v || '—', w - 18, value)));
      this.ensure(h);
      row.forEach(([label, v], i) => {
        const x = i * (w + GAP);
        this.panel(x, this.y, w, h, SOFT, LINE, 5);
        this.block(label, x + 9, this.y + 4, w - 18, { size: 9, color: MUTED });
        this.block(v || '—', x + 9, this.y + 17, w - 18, value);
      });
      this.y += h + GAP;
    }
  }

  /** The two declarations side by side, each with its own signature, name and date. */
  declarations(all: ReadonlyArray<{ letter: string; title: string; text: string; signature: HTMLImageElement; who: string; date: string }>): void {
    const w = (this.width - 10) / 2, inner = w - 24, body = { size: 10.5, color: INK };
    const textH = Math.max(...all.map((d) => this.measure(d.text, inner, body)));
    const nameH = Math.max(...all.map((d) => this.measure(d.who, inner, { size: 11, bold: true })));
    const h = 32 + textH + 10 + 70 + 8 + nameH + 24;
    this.ensure(h + 10);
    this.y += 10;
    all.forEach((d, i) => {
      const x = i * (w + 10);
      this.panel(x, this.y, w, h, '#ffffff', LINE, 7);
      this.block(`(${d.letter})`, x + 12, this.y + 9, 22, { size: 12, bold: true, color: ACCENT });
      this.block(d.title, x + 34, this.y + 9, inner - 22, { size: 12, bold: true, color: INK });
      this.block(d.text, x + 12, this.y + 32, inner, body);
      let y = this.y + 32 + textH + 10;
      this.panel(x + 12, y, inner, 70, SOFT, '#94a3b8', 4);
      this.image(d.signature, x + 20, y + 5, inner - 16, 60);
      y += 78;
      this.block(d.who, x + 12, y, inner, { size: 11, bold: true });
      this.block(`תאריך: ${d.date}`, x + 12, y + nameH + 1, inner, { size: 10, color: MUTED });
    });
    this.y += h;
  }
}

export async function generateAppointmentPdf(a: SignedAppointment): Promise<Blob> {
  const [logo, appointerSig, operatorSig] = await Promise.all([
    a.logoUrl ? loadImage(a.logoUrl).catch(() => null) : null,
    loadImage(a.appointerSignature), loadImage(a.operatorSignature),
  ]);
  const title = 'מינוי מפעיל מכונת הרמה';
  const many = a.machines.length > 1;
  const doc = new AppointmentDoc(true);

  const textW = doc.width - (logo ? 110 : 0);
  if (logo) doc.image(logo, doc.width - 96, 34, 96, 58);
  const titleH = doc.block(title, 0, 38, textW, { size: 21, bold: true, color: INK });
  let y = 40 + titleH;
  for (const line of FORM_SOURCE) y += doc.block(line, 0, y, textW, { size: 9, color: MUTED });
  doc.y = Math.max(96, y + 4);

  const { appointer, operator } = a;
  doc.part('א', 'הממנה', 80);
  doc.cells([
    [['שם', appointer.name], ['תפקיד', appointer.role], ['טלפון', appointer.phone]],
    [['כתובת', [appointer.address, appointer.zip && `מיקוד ${appointer.zip}`].filter(Boolean).join(', ')]],
  ]);

  doc.part('ב', many ? `מכונות ההרמה (${a.machines.length})` : 'מכונת ההרמה', 50);
  doc.table(
    a.machines.map((m, i) => [
      many ? `${i + 1}. ${m.machine_name}` : m.machine_name, m.manufacturer || '—', m.machine_identifier || '—',
      m.safe_working_load || '—', m.power_type ? POWER_TYPE_LABELS[m.power_type as PowerType] ?? m.power_type : '—',
    ]),
    [0.32, 0.17, 0.17, 0.17, 0.17],
    ['שם המכונה', 'יצרן', "מס' מזהה", 'עומס עבודה בטוח', 'מופעלת ע"י'],
  );

  doc.part('ג', 'המפעיל', 80);
  doc.cells([
    [['שם', operator.name], [operator.idLabel, operator.id], ['שם האב', operator.fatherName]],
    [['שנת לידה', operator.birthYear], ['מקצוע', operator.profession], ['כתובת', operator.address]],
  ]);

  const date = formatDateIL(a.date);
  doc.declarations([
    { letter: 'ד', title: 'הצהרת הממנה', text: appointerDeclaration(a.machines.length), signature: appointerSig, who: appointer.name, date },
    { letter: 'ה', title: 'הצהרת המפעיל', text: operatorDeclaration(a.machines.length), signature: operatorSig, who: operator.name, date },
  ]);
  return illustratedPdf([doc.finish()], title, () => { throw new Error('no pictures'); });
}
