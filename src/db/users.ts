const memoryUsers = new Map<string, { id: number; uid: string; email: string; createdAt: Date }>();
let nextMemUserId = 1;

export async function getOrCreateUser(uid: string, email: string) {
  const existing = memoryUsers.get(uid);
  if (existing) {
    existing.email = email;
    return existing;
  }
  const created = { id: nextMemUserId++, uid, email, createdAt: new Date() };
  memoryUsers.set(uid, created);
  return created;
}

export async function getUsers() {
  return Array.from(memoryUsers.values());
}
