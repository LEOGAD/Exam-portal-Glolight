export type ClassGroup = 'NURSERY' | 'PRIMARY' | 'JUNIOR' | 'SENIOR' | 'SECONDARY';

export type SubjectGroup =
  | 'NURSERY'
  | 'PRIMARY'
  | 'JUNIOR'
  | 'SENIOR'
  | 'SECONDARY'
  | 'NURSERY & PRIMARY'
  | 'PRIMARY & SECONDARY'
  | 'JUNIOR & SENIOR'
  | 'PRIMARY, JUNIOR & SENIOR'
  | 'NURSERY, PRIMARY, JUNIOR & SENIOR'
  | 'NURSERY, PRIMARY & SECONDARY'
  | 'BOTH'
  | 'ALL';

export function doesSubjectMatchClassGroup(subjectGroup: string, classGroup: ClassGroup): boolean {
  const sg = (subjectGroup || 'BOTH').toUpperCase();
  const cg = classGroup.toUpperCase();
  if (sg === 'BOTH' || sg === 'ALL' || sg === 'NURSERY, PRIMARY, JUNIOR & SENIOR' || sg === 'NURSERY, PRIMARY & SECONDARY') return true;
  if (sg === cg) return true;
  if ((cg === 'JUNIOR' || cg === 'SENIOR') && (sg.includes('SECONDARY') || sg === 'JUNIOR & SENIOR')) return true;
  if (cg === 'SECONDARY' && (sg.includes('JUNIOR') || sg.includes('SENIOR'))) return true;
  if (sg.includes(cg)) return true;
  return false;
}

export type TermName = '1st Term' | '2nd Term' | '3rd Term';
export type UserRole = 'admin' | 'staff';

export type PortalPageId =
  | 'dashboard'
  | 'students'
  | 'parents'
  | 'staff'
  | 'classes'
  | 'subjects'
  | 'next-term'
  | 'admission'
  | 'custom-print'
  | 'settings'
  | 'generate-result'
  | 'broadsheet'
  | 'check-result'
  | 'annual-result'
  | 'transcript'
  | 'grade-setting'
  | 'result-summary'
  | 'staff-setting'
  | 'school-head-setting'
  | 'behaviour'
  | 'score-setting'
  | 'extra-result'
  | 'remark-result'
  | 'class-assess'
  | 'subject-assess'
  | 'posts'
  | 'sms'
  | 'cbt'
  | 'inventory'
  | 'finance';

export interface SchoolInfo {
  name: string;
  address: string;
  motto: string;
  phone: string;
  email: string;
  branchName: string;
  activeSession: string;
  activeTerm: TermName;
  availableSessions: string[];
  nextTermBegins: string;
  publishDeadline: string;
  resumptionNote: string;
  logoUrl?: string;
  stampUrl?: string;
}

export interface StudentResultSetting {
  exemptFromPosition: boolean;
  holdResult: boolean;
  specialNote: string;
}

export interface Student {
  id: string;
  serialNumber: string;
  lastName: string;
  firstName: string;
  otherName: string;
  classId: string;
  subclass: string;
  email: string;
  gender: 'MALE' | 'FEMALE';
  religion: 'CHRISTIANITY' | 'ISLAM' | 'OTHER';
  dateOfBirth: string;
  type: 'NEW' | 'OLD';
  passportUrl: string;
  medicalInfo: string;
  parentId: string | null;
  subjectIds: string[];
  excludedSubjectIds?: string[];
  mode: 'Active' | 'Suspended';
  isSpecialStudent?: boolean;
  resultSetting: StudentResultSetting;
  admittedAt: string;
}

export interface Parent {
  id: string;
  title: string;
  fullName: string;
  relationship: 'Father' | 'Mother' | 'Guardian';
  phone: string;
  email: string;
  occupation: string;
  address: string;
  portalPin: string;
  mode: 'Active' | 'Inactive';
}

export interface Staff {
  id: string;
  staffCode: string;
  fullName: string;
  username: string;
  password: string; // Custom password created by Admin and accessible to Admin
  passwordHash?: string; // SHA-256 digest used for secure cross-browser staff invite links
  email: string;
  phone: string;
  status: 'ACADEMIC STAFF' | 'NON-ACADEMIC STAFF';
  group: 'NURSERY' | 'PRIMARY' | 'SECONDARY' | 'BOTH';
  gender: 'MALE' | 'FEMALE';
  dateOfBirth: string;
  qualification: string;
  mode: 'Active' | 'Inactive';
  employedAt: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  group: ClassGroup;
  promotionalAverage: number;
  enabledTerms: TermName[];
  subclasses: string[];
  subjectIds: string[];
}

export interface Subject {
  id: string;
  name: string;
  shortForm: string;
  group: SubjectGroup;
}

export interface SubjectAllocation {
  id: string;
  classId: string;
  subjectId: string;
  staffId: string;
}

export interface ClassTeacherAllocation {
  id: string;
  classId: string;
  subclass: string;
  staffId: string;
}

export interface ScoreComponentConfig {
  key: 'ca1' | 'ca2' | 'ca3' | 'exam';
  label: string;
  max: number;
  enabled: boolean;
}

export interface GroupScoreSetting {
  group: ClassGroup;
  components: ScoreComponentConfig[];
}

export interface GradeRule {
  id: string;
  min: number;
  max: number;
  grade: string;
  remark: string;
  point: number;
}

export interface StudentScoreEntry {
  ca1: number;
  ca2: number;
  ca3: number;
  exam: number;
}

export interface SubjectScoreSheet {
  key: string; // `${session}__${term}__${classId}__${subjectId}`
  session: string;
  term: TermName;
  classId: string;
  subjectId: string;
  status: 'Not Submitted' | 'Draft' | 'Submitted';
  updatedBy: string;
  updatedAt: string;
  scores: Record<string, StudentScoreEntry>; // keyed by studentId
}

export interface ExtraScoreSheet {
  key: string; // `${session}__${term}__${classId}__${subjectId}`
  session: string;
  term: TermName;
  classId: string;
  subjectId: string;
  title: string;
  maxScore: number;
  scores: Record<string, number>;
  updatedAt: string;
}

export interface OfficialBehaviourTraits {
  handwriting: number;
  neatness: number;
  punctuality: number;
  attentiveness: number;
  initiative: number;
  respect: number;
  obedience: number;
  attitude: number;
  honesty: number;
  creativity: number;
}

export interface StudentBehaviourRecord {
  key: string; // `${session}__${term}__${studentId}`
  daysOpened: number;
  daysPresent: number;
  traits?: OfficialBehaviourTraits;
  affective: {
    punctuality: number;
    neatness: number;
    politeness: number;
    honesty: number;
    cooperation: number;
    attentiveness: number;
  };
  psychomotor: {
    handwriting: number;
    verbalFluency: number;
    sports: number;
    crafts: number;
    musicalSkills: number;
  };
}

export interface StudentRemarkRecord {
  key: string; // `${session}__${term}__${studentId}`
  classTeacherRemark: string;
  headTeacherRemark: string;
}

export interface GeneratedClassResult {
  key: string; // `${session}__${term}__${classId}`
  session: string;
  term: TermName;
  classId: string;
  status: 'Not Ready' | 'Ready';
  generatedAt: string;
  generatedBy: string;
  rev?: number;
}

export interface StaffPortalSettings {
  allowStaffEditSubmittedScores: boolean;
  allowStaffViewBroadsheet: boolean;
  allowStaffGenerateClassPreview: boolean;
  allowStaffInputBehaviour: boolean;
  allowStaffInputRemarks: boolean;
  scoreEntryLocked: boolean;
  requireAdminApprovalToPublish: boolean;
}

export interface HeadProfile {
  headName: string;
  headTitle: string;
  signatureText: string;
}

export interface RemarkBracket {
  minAvg: number;
  maxAvg: number;
  remark: string;
}

export interface SchoolHeadSettings {
  nurseryHead: HeadProfile;
  primaryHead: HeadProfile;
  secondaryHead: HeadProfile;
  headName: string;
  headTitle: string;
  signatureText: string;
  autoGenerateHeadRemark: boolean;
  remarkBrackets: RemarkBracket[];
  autoGenerateClassTeacherRemark?: boolean;
  classTeacherRemarkBrackets?: RemarkBracket[];
}

export interface PortalPost {
  id: string;
  title: string;
  body: string;
  audience: 'All' | 'Parents' | 'Staff';
  author: string;
  createdAt: string;
  likes: number;
}

export interface SmsLog {
  id: string;
  recipientGroup: string;
  recipientCount: number;
  message: string;
  unitsUsed: number;
  sentAt: string;
}

export interface AdmissionInquiry {
  id: string;
  applicantName: string;
  desiredClassId: string;
  gender: 'MALE' | 'FEMALE';
  dateOfBirth: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  status: 'Pending' | 'Approved' | 'Declined';
  submittedAt: string;
}

export interface CbtAssessment {
  id: string;
  title: string;
  classId: string;
  subjectId: string;
  durationMinutes: number;
  status: 'Draft' | 'Published';
  questions: {
    id: string;
    prompt: string;
    options: string[];
    correctIndex: number;
  }[];
}

export interface PortalNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  read: boolean;
  targetPage?: PortalPageId;
}

export interface AuthSession {
  role: UserRole;
  staffId?: string;
  displayName: string;
  impersonatedByAdmin?: boolean;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'Books & Stationery' | 'Uniforms & Apparel' | 'Science Lab & Equipment' | 'Sports Gear' | 'General Supplies';
  sku: string;
  unitPrice: number;
  quantity: number;
  minStockLevel: number;
  location: string;
  supplier?: string;
  updatedAt: string;
}

export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'POS / Card' | 'Cheque';

export type FeeCategory =
  | 'Tuition'
  | 'Books & Stationery'
  | 'Uniform'
  | 'Exam Fee'
  | 'Development Levy'
  | 'Transport'
  | 'Other';

export type ExpenseCategory =
  | 'Staff Salaries'
  | 'Utilities & Power'
  | 'Maintenance & Repairs'
  | 'Supplies & Purchases'
  | 'Exam & Printing'
  | 'Events & Welfare'
  | 'Other';

export interface InventoryTransaction {
  id: string;
  itemId: string;
  itemName: string;
  type: 'Restock' | 'Issue to Student' | 'Issue to Staff' | 'Direct Sale';
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  paymentStatus?: 'Paid' | 'Pending' | 'Complimentary';
  paymentMethod?: PaymentMethod;
  recipientName?: string;
  recipientId?: string;
  notes?: string;
  date: string;
  issuedBy: string;
}

export interface FeeStructureItem {
  id: string;
  title: string;
  category: FeeCategory;
  amount: number;
  classId: string; // 'ALL' or specific class id
  session: string;
  term: TermName | 'ALL';
  compulsory: boolean;
  createdAt: string;
}

export interface FeePaymentRecord {
  id: string;
  receiptNo: string;
  studentId: string;
  studentName: string;
  studentSerial: string;
  classId: string;
  className: string;
  session: string;
  term: TermName;
  title: string;
  category: FeeCategory;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  reference?: string;
  notes?: string;
  date: string;
  recordedBy: string;
}

export interface SchoolExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  vendorOrPayee: string;
  paymentMethod: PaymentMethod;
  reference?: string;
  notes?: string;
  date: string;
  recordedBy: string;
}

export interface PortalDatabase {
  metaUpdatedAt?: number;
  adminUsername: string;
  adminPassword: string;
  schoolInfo: SchoolInfo;
  smsUnits: number;
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  parents: Parent[];
  staff: Staff[];
  subjectAllocations: SubjectAllocation[];
  classTeacherAllocations: ClassTeacherAllocation[];
  scoreSettings: Record<ClassGroup, ScoreComponentConfig[]>;
  gradeSettings: Record<ClassGroup, GradeRule[]>;
  specialGradeSettings?: GradeRule[];
  scoreSheets: Record<string, SubjectScoreSheet>;
  extraSheets: Record<string, ExtraScoreSheet>;
  behaviours: Record<string, StudentBehaviourRecord>;
  remarks: Record<string, StudentRemarkRecord>;
  generatedResults: Record<string, GeneratedClassResult>;
  staffSettings: StaffPortalSettings;
  headSettings: SchoolHeadSettings;
  posts: PortalPost[];
  smsLogs: SmsLog[];
  admissionInquiries: AdmissionInquiry[];
  cbtAssessments: CbtAssessment[];
  notifications: PortalNotification[];
  inventory: InventoryItem[];
  inventoryTransactions: InventoryTransaction[];
  feeStructures: FeeStructureItem[];
  feePayments: FeePaymentRecord[];
  expenses: SchoolExpenseRecord[];
}
