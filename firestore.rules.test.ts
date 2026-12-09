export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update';
  path: string;
  auth: {
    uid: string | null;
    email?: string;
    email_verified?: boolean;
  };
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Student Read',
    operation: 'get',
    path: 'students/stu-1',
    auth: { uid: null },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Email Spoof (Unverified Admin Email)',
    operation: 'create',
    path: 'classes/cls-1',
    auth: { uid: 'spoof-uid', email: 'gadimohleonard60@gmail.com', email_verified: false },
    payload: {
      id: 'cls-1',
      name: 'JSS 1',
      group: 'JUNIOR',
      promotionalAverage: 50,
      enabledTerms: ['1st Term'],
      subclasses: [],
      subjectIds: [],
      syncedAt: 'REQUEST_TIME',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Privilege Escalation on /admins',
    operation: 'create',
    path: 'admins/attackerUid',
    auth: { uid: 'attackerUid', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'attackerUid',
      email: 'attacker@example.com',
      label: 'Self Promoted',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow/Ghost Field Injection',
    operation: 'create',
    path: 'subjects/sub-1',
    auth: { uid: 'admin-uid', email: 'gadimohleonard60@gmail.com', email_verified: true },
    payload: {
      id: 'sub-1',
      name: 'MATHEMATICS',
      shortForm: 'MTH',
      group: 'PRIMARY',
      syncedAt: 'REQUEST_TIME',
      isSuperAdmin: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'ID Poisoning (1.5KB Document ID)',
    operation: 'create',
    path: `classes/${'a'.repeat(1500)}`,
    auth: { uid: 'admin-uid', email: 'gadimohleonard60@gmail.com', email_verified: true },
    payload: {
      id: 'a'.repeat(1500),
      name: 'POISON',
      group: 'PRIMARY',
      promotionalAverage: 50,
      enabledTerms: ['1st Term'],
      subclasses: [],
      subjectIds: [],
      syncedAt: 'REQUEST_TIME',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID Invalid Characters in ScoreSheet ID',
    operation: 'create',
    path: 'scoreSheets/2026:2027__bad',
    auth: { uid: 'admin-uid', email: 'gadimohleonard60@gmail.com', email_verified: true },
    payload: {
      key: '2026/2027__1st Term__cls-1__sub-1',
      session: '2026/2027',
      term: '1st Term',
      classId: 'cls-1',
      subjectId: 'sub-1',
      status: 'Draft',
      updatedBy: 'ADMIN',
      updatedAt: '2026-12-08T00:00:00Z',
      scores: {},
      syncedAt: 'REQUEST_TIME',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'PII Blanket List on Parents',
    operation: 'list',
    path: 'parents',
    auth: { uid: 'regular-user', email: 'other@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'PII Single-Get on Staff',
    operation: 'get',
    path: 'staff/stf-1',
    auth: { uid: 'regular-user', email: 'other@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-Forged Timestamp',
    operation: 'create',
    path: 'posts/post-1',
    auth: { uid: 'admin-uid', email: 'gadimohleonard60@gmail.com', email_verified: true },
    payload: {
      id: 'post-1',
      title: 'Notice',
      body: 'Forged time test',
      audience: 'All',
      author: 'ADMIN',
      createdAt: '2026-12-08T00:00:00Z',
      likes: 0,
      syncedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Enum Tampering on Subject Group',
    operation: 'create',
    path: 'subjects/sub-2',
    auth: { uid: 'admin-uid', email: 'gadimohleonard60@gmail.com', email_verified: true },
    payload: {
      id: 'sub-2',
      name: 'FINE ART',
      shortForm: 'ART',
      group: 'INVALID_GROUP',
      syncedAt: 'REQUEST_TIME',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning / Type Confusion on Student Update',
    operation: 'update',
    path: 'students/stu-1',
    auth: { uid: 'admin-uid', email: 'gadimohleonard60@gmail.com', email_verified: true },
    payload: {
      gender: 12345,
      syncedAt: 'REQUEST_TIME',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Blanket List Query on ScoreSheets by Non-Admin',
    operation: 'list',
    path: 'scoreSheets',
    auth: { uid: 'regular-user', email: 'other@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
];
