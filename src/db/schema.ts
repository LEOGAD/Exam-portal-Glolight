import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  ClassGroup,
  GradeRule,
  SchoolHeadSettings,
  SchoolInfo,
  ScoreComponentConfig,
  StaffPortalSettings,
  StudentBehaviourRecord,
  StudentResultSetting,
  StudentScoreEntry,
  TermName,
} from '../types/portal.ts';

// Firebase Auth user linkage table (per Cloud SQL setup)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// Singleton portal configuration & admin auth hash
export const portalConfig = pgTable('portal_config', {
  id: text('id').primaryKey(), // 'main'
  adminUsername: text('admin_username').notNull(),
  adminPasswordHash: text('admin_password_hash').notNull(),
  smsUnits: integer('sms_units').notNull().default(500),
  schoolInfo: jsonb('school_info').$type<SchoolInfo>().notNull(),
  scoreSettings: jsonb('score_settings').$type<Record<ClassGroup, ScoreComponentConfig[]>>().notNull(),
  gradeSettings: jsonb('grade_settings').$type<Record<ClassGroup, GradeRule[]>>().notNull(),
  staffSettings: jsonb('staff_settings').$type<StaffPortalSettings>().notNull(),
  headSettings: jsonb('head_settings').$type<SchoolHeadSettings>().notNull(),
  metaUpdatedAt: doublePrecision('meta_updated_at').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const classesTable = pgTable('classes', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  groupName: text('group_name').$type<ClassGroup>().notNull(),
  promotionalAverage: doublePrecision('promotional_average').notNull().default(50),
  enabledTerms: jsonb('enabled_terms').$type<TermName[]>().notNull(),
  subclasses: jsonb('subclasses').$type<string[]>().notNull(),
  subjectIds: jsonb('subject_ids').$type<string[]>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const subjectsTable = pgTable('subjects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  shortForm: text('short_form').notNull(),
  groupName: text('group_name').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const parentsTable = pgTable('parents', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  fullName: text('full_name').notNull(),
  relationship: text('relationship').$type<'Father' | 'Mother' | 'Guardian'>().notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  occupation: text('occupation').notNull(),
  address: text('address').notNull(),
  portalPin: text('portal_pin').notNull(),
  mode: text('mode').$type<'Active' | 'Inactive'>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const staffTable = pgTable('staff', {
  id: text('id').primaryKey(),
  staffCode: text('staff_code').notNull(),
  fullName: text('full_name').notNull(),
  username: text('username').notNull(),
  displayPassword: text('display_password').notNull(),
  passwordHash: text('password_hash').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  status: text('status').$type<'ACADEMIC STAFF' | 'NON-ACADEMIC STAFF'>().notNull(),
  groupName: text('group_name').$type<'NURSERY' | 'PRIMARY' | 'SECONDARY' | 'BOTH'>().notNull(),
  gender: text('gender').$type<'MALE' | 'FEMALE'>().notNull(),
  dateOfBirth: text('date_of_birth').notNull(),
  qualification: text('qualification').notNull(),
  mode: text('mode').$type<'Active' | 'Inactive'>().notNull(),
  employedAt: text('employed_at').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const studentsTable = pgTable('students', {
  id: text('id').primaryKey(),
  serialNumber: text('serial_number').notNull(),
  lastName: text('last_name').notNull(),
  firstName: text('first_name').notNull(),
  otherName: text('other_name').notNull(),
  classId: text('class_id').notNull(),
  subclass: text('subclass').notNull(),
  email: text('email').notNull(),
  gender: text('gender').$type<'MALE' | 'FEMALE'>().notNull(),
  religion: text('religion').$type<'CHRISTIANITY' | 'ISLAM' | 'OTHER'>().notNull(),
  dateOfBirth: text('date_of_birth').notNull(),
  type: text('type').$type<'NEW' | 'OLD'>().notNull(),
  passportUrl: text('passport_url').notNull(),
  medicalInfo: text('medical_info').notNull(),
  parentId: text('parent_id'),
  subjectIds: jsonb('subject_ids').$type<string[]>().notNull(),
  excludedSubjectIds: jsonb('excluded_subject_ids').$type<string[]>().notNull(),
  mode: text('mode').$type<'Active' | 'Suspended'>().notNull(),
  resultSetting: jsonb('result_setting').$type<StudentResultSetting>().notNull(),
  admittedAt: text('admitted_at').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const subjectAllocationsTable = pgTable('subject_allocations', {
  id: text('id').primaryKey(),
  classId: text('class_id').notNull(),
  subjectId: text('subject_id').notNull(),
  staffId: text('staff_id').notNull(),
});

export const classTeacherAllocationsTable = pgTable('class_teacher_allocations', {
  id: text('id').primaryKey(),
  classId: text('class_id').notNull(),
  subclass: text('subclass').notNull(),
  staffId: text('staff_id').notNull(),
});

export const scoreSheetsTable = pgTable('score_sheets', {
  key: text('key').primaryKey(),
  session: text('session').notNull(),
  term: text('term').$type<TermName>().notNull(),
  classId: text('class_id').notNull(),
  subjectId: text('subject_id').notNull(),
  status: text('status').$type<'Not Submitted' | 'Draft' | 'Submitted'>().notNull(),
  updatedBy: text('updated_by').notNull(),
  updatedAt: text('updated_at').notNull(),
  scores: jsonb('scores').$type<Record<string, StudentScoreEntry>>().notNull(),
});

export const extraSheetsTable = pgTable('extra_sheets', {
  key: text('key').primaryKey(),
  session: text('session').notNull(),
  term: text('term').$type<TermName>().notNull(),
  classId: text('class_id').notNull(),
  subjectId: text('subject_id').notNull(),
  title: text('title').notNull(),
  maxScore: doublePrecision('max_score').notNull(),
  scores: jsonb('scores').$type<Record<string, number>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const behavioursTable = pgTable('behaviours', {
  key: text('key').primaryKey(),
  daysOpened: integer('days_opened').notNull(),
  daysPresent: integer('days_present').notNull(),
  traits: jsonb('traits').$type<StudentBehaviourRecord['traits']>(),
  affective: jsonb('affective').$type<StudentBehaviourRecord['affective']>().notNull(),
  psychomotor: jsonb('psychomotor').$type<StudentBehaviourRecord['psychomotor']>().notNull(),
});

export const remarksTable = pgTable('remarks', {
  key: text('key').primaryKey(),
  classTeacherRemark: text('class_teacher_remark').notNull(),
  headTeacherRemark: text('head_teacher_remark').notNull(),
});

export const generatedResultsTable = pgTable('generated_results', {
  key: text('key').primaryKey(),
  session: text('session').notNull(),
  term: text('term').$type<TermName>().notNull(),
  classId: text('class_id').notNull(),
  status: text('status').$type<'Not Ready' | 'Ready'>().notNull(),
  generatedAt: text('generated_at').notNull(),
  generatedBy: text('generated_by').notNull(),
});

export const postsTable = pgTable('posts', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  audience: text('audience').$type<'All' | 'Parents' | 'Staff'>().notNull(),
  author: text('author').notNull(),
  createdAt: text('created_at').notNull(),
  likes: integer('likes').notNull().default(0),
});

export const smsLogsTable = pgTable('sms_logs', {
  id: text('id').primaryKey(),
  recipientGroup: text('recipient_group').notNull(),
  recipientCount: integer('recipient_count').notNull(),
  message: text('message').notNull(),
  unitsUsed: integer('units_used').notNull(),
  sentAt: text('sent_at').notNull(),
});

export const admissionInquiriesTable = pgTable('admission_inquiries', {
  id: text('id').primaryKey(),
  applicantName: text('applicant_name').notNull(),
  desiredClassId: text('desired_class_id').notNull(),
  gender: text('gender').$type<'MALE' | 'FEMALE'>().notNull(),
  dateOfBirth: text('date_of_birth').notNull(),
  parentName: text('parent_name').notNull(),
  parentPhone: text('parent_phone').notNull(),
  parentEmail: text('parent_email').notNull(),
  status: text('status').$type<'Pending' | 'Approved' | 'Declined'>().notNull(),
  submittedAt: text('submitted_at').notNull(),
});

export const cbtAssessmentsTable = pgTable('cbt_assessments', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  classId: text('class_id').notNull(),
  subjectId: text('subject_id').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  status: text('status').$type<'Draft' | 'Published'>().notNull(),
  questions: jsonb('questions')
    .$type<
      {
        id: string;
        prompt: string;
        options: string[];
        correctIndex: number;
      }[]
    >()
    .notNull(),
});

export const notificationsTable = pgTable('notifications', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  detail: text('detail').notNull(),
  time: text('time').notNull(),
  read: boolean('read').notNull().default(false),
  targetPage: text('target_page'),
});
