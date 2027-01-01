export type UserRole = 'admin' | 'user';

export interface Profile {
  id: string;
  full_name: string;
  username: string | null;
  email: string;
  report_email: string | null;
  role: UserRole;
  job_title: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Subcontractor {
  id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  notes: string | null;
  responsible_worker_id: string | null;
  responsible_worker?: { id: string; full_name: string } | null;
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  created_at: string;
  updated_at: string;
}

export type EntityNoteStatus = 'ok' | 'needs_attention';
export type EntityType = 'worker' | 'vehicle' | 'heavy_equipment' | 'lifting_equipment' | 'subcontractor';

export interface EntityNote {
  id: string;
  company_id: string;
  entity_type: EntityType;
  entity_id: string;
  content: string;
  status: EntityNoteStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type DocumentType =
  | 'id_document'
  | 'height_permit'
  | 'work_visa'
  | 'shabak_permit' // lib/compliance/shabak-permit.ts
  | 'optional_license';

export type DocumentStatus = 'valid' | 'expiring_soon' | 'expired' | 'missing' | 'not_required';

export type BriefingLanguage = 'hebrew' | 'arabic' | 'english' | 'russian' | 'thai' | 'sinhala' | 'nepali';

export interface Worker {
  id: string;
  company_id: string;
  full_name: string;
  is_foreign_worker: boolean;
  national_id: string | null;
  passport_number: string | null;
  id_number: string | null; // backward compat for PDF templates
  phone: string | null;
  notes: string | null;
  photo_url: string | null;
  is_active: boolean;
  is_crane_operator: boolean;
  is_responsible_site_manager: boolean;
  responsible_manager_id: string | null;
  project_name: string | null;
  subcontractor_id: string | null;
  subcontractor?: Pick<Subcontractor, 'id' | 'name'> | null;
  // שדות נוספים למינוי מפעיל מכונת הרמה
  father_name: string | null;
  birth_year: number | null;
  profession: string | null;
  address: string | null;
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  created_at: string;
  updated_at: string;
  /** מספר עובד פנימי של החברה — רשות, ייחודי בחברה, לא תלוי בדרכון (lib/workers/employee-number.ts). */
  employee_number?: string | null;
  /** תאריך כניסה ראשונה לישראל — לעובד זר (תקנה 3א, הוראת שעה). */
  first_entry_date?: string | null;
  /** אזרחות — לעובד זר (נספח פנקס ההדרכה). */
  citizenship?: string | null;
  /** חשוף לרעש: null = לפי המקצוע (lib/compliance/occupational-health.ts); true/false = סימון ידני. */
  noise_exposed?: boolean | null;
}

export interface Document {
  id: string;
  company_id: string;
  worker_id: string;
  doc_type: DocumentType;
  license_name: string | null; // רק עבור optional_license
  file_url: string | null;
  expiry_date: string | null;
  is_required: boolean;
  uploaded_at: string;
  updated_at: string;
}

export interface SafetyBriefing {
  id: string;
  worker_id: string;
  mode: 'system' | 'external';
  language: BriefingLanguage | null;
  conducted_by: string | null;
  /** The declared instructor (בעל מקצוע מתאים); NULL on briefings recorded before 2026-12-08. */
  instructor_id?: string | null;
  signature_url: string | null;
  file_url: string | null;
  briefed_at: string;
  expires_at: string;
  created_at: string;
}

/** בעל מקצוע מתאים — תקנה 3(א3), with the First-Schedule declaration signed in the app. */
export interface BriefingInstructor {
  id: string;
  company_id: string;
  full_name: string;
  id_number: string;
  role: string;
  experience: string;
  training: string;
  other_qualifications: string | null;
  phone: string;
  email: string | null;
  topics: string[];
  other_topics: string | null;
  declaration_pdf_url: string | null;
  signature_url: string | null;
  signed_at: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface HeightRestriction {
  id: string;
  worker_id: string;
  language: BriefingLanguage;
  conducted_by: string | null;
  signature_url: string | null;
  file_url: string | null;
  issued_at: string;
  expires_at: string;
  created_at: string;
}

export interface ProfessionalLicense {
  id: string;
  worker_id: string;
  license_type: string;
  license_number: string | null;
  expiry_date: string | null;
  file_url: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ManagerLicense {
  id: string;
  worker_id: string;
  license_type: string;
  vehicle_number: string | null;
  file_url: string | null;
  expiry_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface Vehicle {
  id: string;
  vehicle_type: string;
  model: string | null;
  vehicle_number: string;
  vehicle_color: string | null;
  image_url: string | null;
  assigned_manager_id: string | null;
  assigned_manager?: { id: string; full_name: string } | null;
  project_name: string | null;
  is_active: boolean;
  notes: string | null;
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  vehicle_licenses?: VehicleLicense[];
  vehicle_insurances?: VehicleInsurance[];
  created_at: string;
  updated_at: string;
}

export interface VehicleLicense {
  id: string;
  vehicle_id: string;
  company_id: string;
  file_url: string | null;
  expiry_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface VehicleInsurance {
  id: string;
  vehicle_id: string;
  company_id: string;
  insurance_type: string;
  file_url: string | null;
  expiry_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface HeavyEquipmentInsurance {
  id: string;
  heavy_equipment_id: string;
  company_id: string;
  insurance_type: string;
  file_url: string | null;
  expiry_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteFeedback {
  id: string;
  full_name: string;
  subject: string;
  content: string;
  is_handled: boolean;
  is_starred: boolean;
  handled_at: string | null;
  created_at: string;
}

export interface WorkerWithDocuments extends Worker {
  documents: Document[];
  safety_briefings: SafetyBriefing[];
  height_restrictions: HeightRestriction[];
  lifting_machine_appointments: LiftingMachineAppointment[];
  professional_licenses?: ProfessionalLicense[];
  manager_licenses?: ManagerLicense[];
  vehicles?: Vehicle[];
  foreign_worker_trainings?: ForeignWorkerTraining[];
  occupational_health_exams?: OccupationalHealthExam[];
  worker_info_summaries?: WorkerInfoSummary[];
  /**
   * Set by the server for every loaded worker (lib/compliance/annotate.ts): the company is temporarily
   * exempt from the 3א foreign-worker training. Missing = not exempt (the issue is shown, never hidden).
   */
  foreign_training_exempt?: boolean;
  foreign_training_exempt_reason?: string | null;
}

/** הדרכה נוספת לעובד זר — 8 שעות לפחות בשפתו, במוסד מוכר (תקנה 3א, הוראת שעה 16.10.2026–15.10.2028). */
export interface ForeignWorkerTraining {
  id: string;
  company_id: string;
  worker_id: string;
  training_date: string;
  institution: string;
  hours: number;
  language: string | null;
  file_url: string;
  created_at: string;
  updated_at: string;
}

/** תמצית מידע לעובד לפי העיסוקים שלו באתר (תקנה 7) — נחתמת יחד עם התדריך הכללי או בנפרד. */
export interface WorkerInfoSummary {
  id: string;
  company_id: string;
  worker_id: string;
  /** התדריך הכללי שנחתם באותה חתימה; null = תמצית שנמסרה לבד */
  briefing_id: string | null;
  mode: 'system' | 'external';
  /** קודים מ-lib/briefings/info-summary/catalog.ts */
  occupations: string[];
  language: BriefingLanguage;
  instructor_id: string | null;
  conducted_by: string | null;
  file_url: string;
  given_at: string;
  created_at: string;
}

/** בדיקת רופא תעסוקתי — עובד מעל 50 החשוף לרעש (מדיניות חברה 2026-12-15). תוקף שנה, מחושב בקוד. */
export interface OccupationalHealthExam {
  id: string;
  company_id: string;
  worker_id: string;
  exam_date: string;
  file_url: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/** אתר עבודה — חובות ברמת האתר (תכנית בטיחות, הודעה 6א, בקר בטיחות, חשמל ארעי…). */
export interface Site {
  id: string;
  company_id: string;
  name: string;
  address: string | null;
  manager_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  site_checks?: SiteCheck[];
  site_items?: SiteItem[];
  manager?: { id: string; full_name: string } | null;
}

/** פריט באתר שיש לו בדיקות משלו: לוח חשמל, חזית פיגום, חפירה (lib/compliance/site-checks.ts). */
export interface SiteItem {
  id: string;
  company_id: string;
  site_id: string;
  kind: string;
  name: string;
  is_active: boolean;
  /** אירוע אחרון שמחייב בדיקה חוזרת */
  recheck_at: string | null;
  recheck_reason: string | null;
  /** שינוי / תיקון אחרון — מחייב גם אישור חדש */
  reapprove_at: string | null;
  /** המצב לפני הדיווח האחרון — לביטול דיווח שנעשה בטעות; null = אין מה לבטל */
  recheck_undo?: Record<string, unknown> | null;
  created_at: string;
}

export interface SiteCheck {
  id: string;
  company_id: string;
  site_id: string;
  check_type: string;
  performed_at: string;
  expiry_date: string | null;
  file_url: string;
  notes: string | null;
  /** null = חובה של האתר כולו */
  item_id?: string | null;
  /** signed = נחתם באפליקציה (הקובץ הוא האישור שהופק); document = מסמך שהועלה */
  method?: 'signed' | 'document';
  signer_name?: string | null;
  signer_role?: string | null;
  signer_license?: string | null;
  /** defect = נבדק ונמצא לא תקין; הליקויים ב-defects */
  result?: 'ok' | 'defect';
  defects?: SiteCheckDefect[] | null;
  /** רשומת תיקון: מה תוקן, ואיזה ליקוי היא סוגרת */
  fix_note?: string | null;
  fixes_id?: string | null;
  photo_urls?: string[];
  /** תעודה / רישיון של החותם (תמונה או PDF) */
  license_file_url?: string | null;
  created_at: string;
}

/** line = הסעיף ברשימת הבדיקה; null = ליקוי שנרשם לפי מסמך */
export interface SiteCheckDefect { line: string | null; note: string }

export type PowerType = 'mechanical' | 'electric' | 'hydraulic' | 'pneumatic';

export const POWER_TYPE_LABELS: Record<PowerType, string> = {
  mechanical: 'כוח מכני',
  electric: 'חשמלי',
  hydraulic: 'הידראולי',
  pneumatic: 'פנאומטי',
};

export interface HeavyEquipment {
  id: string;
  company_id: string;
  description: string;
  license_number: string | null;
  image_url: string | null;
  license_file_url: string | null;
  license_expiry: string | null;
  insurance_file_url: string | null;
  insurance_expiry: string | null;
  inspection_file_url: string | null;
  inspection_expiry: string | null;
  /** סוג לעניין בדיקת בודק מוסמך (lib/compliance/inspection-classes.ts) — קובע את התדירות. */
  inspection_class?: string | null;
  /** סוג הכלי (lib/compliance/equipment-kinds.ts); 'truck' פטור מאישור תנועה. null = לא סווג. */
  equipment_kind?: string | null;
  /** אישור תנועה משטרת ישראל (lib/compliance/police-permit.ts) */
  police_permit_file_url?: string | null;
  police_permit_expiry?: string | null;
  /** ברירת מחדל true; false = סומן ידנית "לא נדרש" (לא מוחק קובץ/תאריך) */
  police_permit_required?: boolean;
  /** ביטוח חובה: ברירת מחדל true; false = "לא נדרש" (מכוסה בביטוח האתר/החברה). רק צמ"ה. */
  mandatory_insurance_required?: boolean;
  subcontractor_id: string | null;
  subcontractor?: Pick<Subcontractor, 'id' | 'name'> | null;
  project_name: string | null;
  is_active: boolean;
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  // שדות לטופס מינוי מפעיל
  manufacturer: string | null;
  machine_identifier: string | null;
  safe_working_load: string | null;
  power_type: PowerType | null;
  heavy_equipment_insurances?: HeavyEquipmentInsurance[];
  created_at: string;
  updated_at: string;
}

export interface AppointmentMachine {
  equipment_id?: string | null;
  machine_name: string;
  manufacturer?: string;
  machine_identifier?: string;
  safe_working_load?: string;
  power_type?: PowerType | '';
}

export interface LiftingMachineAppointment {
  id: string;
  company_id: string;
  worker_id: string;
  equipment_id: string | null;
  machine_name: string;
  manufacturer: string | null;
  machine_identifier: string | null;
  safe_working_load: string | null;
  power_type: PowerType | null;
  appointer_name: string;
  appointer_role: string | null;
  appointer_phone: string | null;
  appointer_address: string | null;
  appointer_zip: string | null;
  appointment_date: string;
  operator_signature_url: string | null;
  appointer_signature_url: string | null;
  pdf_url: string | null;
  machines?: AppointmentMachine[] | null;
  created_at: string;
  updated_at: string;
}

export interface LiftingEquipment {
  id: string;
  company_id: string;
  description: string;
  image_url: string | null;
  inspection_file_url: string | null;
  inspection_expiry: string | null;
  /** סוג לעניין בדיקת בודק מוסמך (lib/compliance/inspection-classes.ts) — קובע את התדירות. */
  inspection_class?: string | null;
  subcontractor_id: string | null;
  subcontractor?: Pick<Subcontractor, 'id' | 'name'> | null;
  project_name: string | null;
  is_active: boolean;
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  created_at: string;
  updated_at: string;
}

export const DOCUMENT_TYPE_LABELS: Record<Exclude<DocumentType, 'optional_license'>, string> = {
  id_document: 'תעודת זהות',
  height_permit: 'אישור עבודה בגובה',
  work_visa: 'אשרת עבודה',
  shabak_permit: 'אישור שב"כ',
};

/**
 * Display name of a worker document. A foreign worker's identity document is a passport —
 * until 2026-11-18 it was shown as "תעודת זהות" next to "מספר דרכון".
 */
export function documentTypeLabel(docType: DocumentType, isForeignWorker: boolean): string {
  if (docType === 'id_document' && isForeignWorker) return 'דרכון';
  return DOCUMENT_TYPE_LABELS[docType as Exclude<DocumentType, 'optional_license'>] ?? docType;
}

export const REQUIRED_DOCUMENT_TYPES: Exclude<DocumentType, 'optional_license'>[] = [
  'id_document',
  'height_permit',
  'work_visa',
];

export const REQUIRED_DOCUMENT_TYPES_FOR_FOREIGN: Exclude<DocumentType, 'optional_license'>[] = [
  'id_document',
  'height_permit',
  'work_visa',
];

export const REQUIRED_DOCUMENT_TYPES_FOR_ISRAELI: Exclude<DocumentType, 'optional_license'>[] = [
  'id_document',
  'height_permit',
];

export const ALL_DOCUMENT_TYPES: Exclude<DocumentType, 'optional_license'>[] = [
  'id_document',
  'height_permit',
  'work_visa',
  'shabak_permit',
];

export const BRIEFING_LANGUAGE_LABELS: Record<BriefingLanguage, string> = {
  hebrew: 'עברית',
  arabic: 'ערבית',
  english: 'אנגלית',
  russian: 'רוסית',
  thai: 'תאילנדית',
  sinhala: 'סינהלית (סרי לנקה)',
  nepali: 'נפאלית',
};

/** Height-ban form templates exist only in these languages (public/height-ban-templates). */
export const HEIGHT_BAN_LANGUAGES: BriefingLanguage[] = ['hebrew', 'arabic', 'english', 'russian', 'thai'];

// נוסח אישור העובד בשפת האם
// ──────────────────────────────────────────────────────────────────
// Multi-Tenant types (Phase 1)
// ──────────────────────────────────────────────────────────────────

export type CompanyRole = 'owner' | 'admin' | 'member';

export interface Company {
  id: string;
  name: string;
  name_en: string | null;
  slug: string | null;
  registration: string | null;
  address: string | null;
  phone: string | null;
  contact_email: string | null;
  safety_email: string | null;
  logo_url: string | null;
  settings: Record<string, unknown>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CompanyMember {
  id: string;
  company_id: string;
  user_id: string;
  role: CompanyRole;
  is_active: boolean;
  joined_at: string;
}

export const BRIEFING_ACKNOWLEDGMENT: Record<BriefingLanguage, string> = {
  hebrew: 'קראתי והבנתי את הוראות הבטיחות. אני מתחייב/ת לפעול לפיהן ולדווח על כל מצב מסוכן.',
  arabic: 'لقد قرأت تعليمات السلامة وفهمتها. أتعهد بالعمل وفقاً لها والإبلاغ عن أي حالة خطر.',
  english: 'I have read and understood the safety instructions. I commit to act accordingly and report any hazardous situation.',
  russian: 'Я прочитал(а) и понял(а) инструкции по технике безопасности. Обязуюсь соблюдать их и сообщать об опасных ситуациях.',
  thai: 'ฉันได้อ่านและเข้าใจคำแนะนำด้านความปลอดภัยแล้ว ฉันให้คำมั่นสัญญาว่าจะปฏิบัติตามและรายงานสถานการณ์อันตรายใดๆ',
  sinhala: 'මම ආරක්ෂක උපදෙස් කියවා තේරුම් ගත්තෙමි. ඒ අනුව ක්‍රියා කිරීමටත් ඕනෑම අනතුරුදායක තත්ත්වයක් දැනුම් දීමටත් මම පොරොන්දු වෙමි.',
  nepali: 'मैले सुरक्षा निर्देशनहरू पढेँ र बुझेँ। म तिनको पालना गर्ने र कुनै पनि खतरनाक अवस्थाको जानकारी दिने वचन दिन्छु।',
};
