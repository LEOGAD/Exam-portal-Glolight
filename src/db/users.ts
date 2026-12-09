import { db, isPostgresConfigured } from './index.ts';
import { users } from './schema.ts';

const memoryUsers = new Map<string, { id: number; uid: string; email: string; createdAt: Date }>();
let nextMemUserId = 1;

export async function getOrCreateUser(uid: string, email: string) {
  if (!isPostgresConfigured) {
    const existing = memoryUsers.get(uid);
    if (existing) {
      existing.email = email;
      return existing;
    }
    const created = { id: nextMemUserId++, uid, email, createdAt: new Date() };
    memoryUsers.set(uid, created);
    return created;
  }

  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.warn('Postgres user sync unavailable, using in-memory user store:', error);
    const existing = memoryUsers.get(uid);
    if (existing) {
      existing.email = email;
      return existing;
    }
    const created = { id: nextMemUserId++, uid, email, createdAt: new Date() };
    memoryUsers.set(uid, created);
    return created;
  }
}

export async function getUsers() {
  if (!isPostgresConfigured) {
    return Array.from(memoryUsers.values());
  }
  try {
    return await db.select().from(users);
  } catch (error) {
    console.warn('Postgres getUsers unavailable, returning in-memory users:', error);
    return Array.from(memoryUsers.values());
  }
}
