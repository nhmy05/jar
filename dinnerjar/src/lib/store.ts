import { createHash, randomBytes, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Dish } from "@/lib/dishes";
import { DEFAULT_JAR_NAME, type LinkRole, type OwnJar, type SharedJar } from "@/lib/jars";

type NewDish = { name: string; recipeUrl: string | null; photoUrl: string | null };
/** photoUrl undefined = keep the photo the dish already has */
type DishChanges = { name: string; recipeUrl: string | null; photoUrl: string | null | undefined };

export type { LinkRole };

export type GoogleProfile = { googleId: string; email: string; name: string | null; picture: string | null };

export interface DishStore {
  /** The one shared jar: the oldest jar, created the first time it is needed. */
  sharedJarId(): Promise<string>;
  list(jarId: string): Promise<Dish[]>;
  count(jarId: string): Promise<number>;
  add(jarId: string, dish: NewDish): Promise<Dish>;
  remove(jarId: string, dishId: string): Promise<boolean>;
  update(jarId: string, dishId: string, dish: DishChanges): Promise<Dish | null>;
  pick(jarId: string, exceptId: string | null): Promise<Dish | null>;
  /** Save or refresh a person who signed in with Google. */
  upsertUser(profile: GoogleProfile): Promise<{ id: string }>;
  /** Make `userId` the owner of the shared jar, but only if nobody owns it yet. True when it became theirs. */
  claimSharedJar(userId: string): Promise<boolean>;
  /** True when `userId` owns this jar. */
  ownsJar(jarId: string, userId: string): Promise<boolean>;
  /** The jar this person owns (their first one), or null. */
  ownedJarId(userId: string): Promise<string | null>;
  /** Make a new jar for this person. No name means the default title. */
  createJar(userId: string, name: string | null): Promise<string>;
  /** A jar's title and owner, or null if there is no such jar. */
  jarInfo(jarId: string): Promise<{ ownerId: string | null; name: string } | null>;
  /** The jars this person owns (oldest first) and the ones shared with them. */
  listJars(userId: string): Promise<{ own: OwnJar[]; shared: SharedJar[] }>;
  /** Delete a jar with its dishes, links and members. */
  deleteJar(jarId: string): Promise<void>;
  /** The role a remembered member has on this jar, or null. */
  memberRole(jarId: string, userId: string): Promise<LinkRole | null>;
  /** Take a shared jar off this person's list. The jar itself is untouched. */
  removeMember(jarId: string, userId: string): Promise<void>;
  /** Photos stored outside the home jar: by whoever owns `jarId`, and by everyone together. */
  photoUsage(jarId: string): Promise<{ byOwner: number; byOthers: number }>;
  /** True when this dish is in this jar and already has a photo. */
  hasPhoto(jarId: string, dishId: string): Promise<boolean>;
  /** The jar and role a share link key opens, or null if the key is unknown or reset. */
  jarForKey(key: string): Promise<{ jarId: string; role: LinkRole } | null>;
  /** The jar's two share links, created the first time they're asked for. */
  ensureLinks(jarId: string): Promise<{ view: string; edit: string }>;
  /** Replace one share link with a new key. The old key stops working. */
  resetLink(jarId: string, role: LinkRole): Promise<string>;
  /** Remember that a signed-in person opened this jar through a link (keeps the higher role). */
  addMember(jarId: string, userId: string, role: LinkRole): Promise<void>;
  /** The photo itself (a data: URL), or null if the dish has none. Only the photo route asks for this. */
  photo(dishId: string): Promise<string | null>;
  /** Count one more try in this bucket and return the total in its current time window. */
  countHit(bucket: string, windowMs: number): Promise<number>;
}

/** Small fingerprint of a photo. The photo address changes when the photo does, so browsers never show an old one. */
export const photoVersion = (data: string) => createHash("md5").update(data).digest("hex").slice(0, 8);

/** A long random key for a share link. */
const newKey = () => randomBytes(24).toString("base64url");

const photoAddress = (id: string, version: string | null) => (version ? `/api/dishes/${id}/photo?v=${version}` : null);

/** `version` is the photo's fingerprint, or null when the dish has no photo. The photo data is never part of a Dish. */
const toDish = (row: { id: string; name: string; recipeUrl: string | null }, version: string | null): Dish => ({
  id: row.id,
  name: row.name,
  photoUrl: photoAddress(row.id, version),
  recipeUrl: row.recipeUrl,
});

/* ---------- Postgres (used whenever DATABASE_URL is set, e.g. Neon in production) ---------- */

async function postgresStore(): Promise<DishStore> {
  const { db } = await import("@/db");
  const { jars, dishes, users, jarLinks, jarMembers, rateLimits } = await import("@/db/schema");
  const { and, asc, count, eq, isNotNull, isNull, lt, ne, sql } = await import("drizzle-orm");

  /* everything but the photo; the photo's fingerprint is worked out inside the database, so no photo data is sent */
  const light = {
    id: dishes.id,
    name: dishes.name,
    recipeUrl: dishes.recipeUrl,
    version: sql<string | null>`left(md5(${dishes.photoUrl}), 8)`,
  };

  const store: DishStore = {
    async sharedJarId() {
      const [oldest] = await db.select({ id: jars.id }).from(jars).orderBy(asc(jars.createdAt)).limit(1);
      if (oldest) return oldest.id;
      const [jar] = await db.insert(jars).values({}).returning({ id: jars.id });
      return jar.id;
    },
    async list(jarId) {
      const rows = await db.select(light).from(dishes).where(eq(dishes.jarId, jarId)).orderBy(asc(dishes.createdAt));
      return rows.map((row) => toDish(row, row.version));
    },
    async count(jarId) {
      const [row] = await db.select({ value: count() }).from(dishes).where(eq(dishes.jarId, jarId));
      return Number(row?.value ?? 0);
    },
    async add(jarId, input) {
      const [row] = await db.insert(dishes).values({ ...input, jarId }).returning(light);
      return toDish(row, row.version);
    },
    async remove(jarId, dishId) {
      const rows = await db.delete(dishes).where(and(eq(dishes.id, dishId), eq(dishes.jarId, jarId))).returning({ id: dishes.id });
      return rows.length > 0;
    },
    async update(jarId, dishId, input) {
      /* photoUrl undefined: drizzle leaves the column alone, so the photo stays */
      const [row] = await db.update(dishes).set(input).where(and(eq(dishes.id, dishId), eq(dishes.jarId, jarId))).returning(light);
      return row ? toDish(row, row.version) : null;
    },
    async pick(jarId, exceptId) {
      let [row] = await db
        .select(light)
        .from(dishes)
        .where(and(eq(dishes.jarId, jarId), exceptId ? ne(dishes.id, exceptId) : undefined))
        .orderBy(sql`random()`)
        .limit(1);
      if (!row && exceptId) [row] = await db.select(light).from(dishes).where(eq(dishes.jarId, jarId)).limit(1);
      if (!row) return null;
      await db.update(dishes).set({ lastPickedAt: new Date() }).where(eq(dishes.id, row.id));
      return toDish(row, row.version);
    },
    async upsertUser(profile) {
      const values = { googleId: profile.googleId, email: profile.email, name: profile.name, picture: profile.picture };
      const [row] = await db
        .insert(users)
        .values(values)
        .onConflictDoUpdate({ target: users.googleId, set: { email: values.email, name: values.name, picture: values.picture } })
        .returning({ id: users.id });
      return row;
    },
    async claimSharedJar(userId) {
      const [oldest] = await db.select({ id: jars.id, ownerId: jars.ownerId }).from(jars).orderBy(asc(jars.createdAt)).limit(1);
      if (!oldest || oldest.ownerId) return false;
      /* the extra isNull check means two sign-ins at once can't both win */
      const rows = await db.update(jars).set({ ownerId: userId }).where(and(eq(jars.id, oldest.id), isNull(jars.ownerId))).returning({ id: jars.id });
      return rows.length > 0;
    },
    async ownsJar(jarId, userId) {
      const [row] = await db.select({ ownerId: jars.ownerId }).from(jars).where(eq(jars.id, jarId));
      return row?.ownerId === userId;
    },
    async ownedJarId(userId) {
      const [row] = await db.select({ id: jars.id }).from(jars).where(eq(jars.ownerId, userId)).orderBy(asc(jars.createdAt)).limit(1);
      return row?.id ?? null;
    },
    async createJar(userId, name) {
      /* the home jar must exist first, so a new person's jar can never become the oldest one */
      await store.sharedJarId();
      const [jar] = await db.insert(jars).values({ ownerId: userId, name }).returning({ id: jars.id });
      return jar.id;
    },
    async jarInfo(jarId) {
      const [row] = await db.select({ ownerId: jars.ownerId, name: jars.name }).from(jars).where(eq(jars.id, jarId));
      return row ? { ownerId: row.ownerId, name: row.name ?? DEFAULT_JAR_NAME } : null;
    },
    async listJars(userId) {
      const own = await db
        .select({ id: jars.id, name: jars.name, count: count(dishes.id) })
        .from(jars)
        .leftJoin(dishes, eq(dishes.jarId, jars.id))
        .where(eq(jars.ownerId, userId))
        .groupBy(jars.id)
        .orderBy(asc(jars.createdAt));
      const shared = await db
        .select({ id: jars.id, name: jars.name, role: jarMembers.role, ownerId: jars.ownerId })
        .from(jarMembers)
        .innerJoin(jars, eq(jarMembers.jarId, jars.id))
        .where(eq(jarMembers.userId, userId))
        .orderBy(asc(jarMembers.createdAt));
      return {
        own: own.map((jar) => ({ id: jar.id, name: jar.name ?? DEFAULT_JAR_NAME, count: Number(jar.count) })),
        shared: shared.filter((jar) => jar.ownerId !== userId).map((jar) => ({ id: jar.id, name: jar.name ?? DEFAULT_JAR_NAME, role: jar.role })),
      };
    },
    async deleteJar(jarId) {
      /* dishes, links and members go with it (the database cascades) */
      await db.delete(jars).where(eq(jars.id, jarId));
    },
    async memberRole(jarId, userId) {
      const [row] = await db.select({ role: jarMembers.role }).from(jarMembers).where(and(eq(jarMembers.jarId, jarId), eq(jarMembers.userId, userId)));
      return row?.role ?? null;
    },
    async removeMember(jarId, userId) {
      await db.delete(jarMembers).where(and(eq(jarMembers.jarId, jarId), eq(jarMembers.userId, userId)));
    },
    async photoUsage(jarId) {
      const home = await store.sharedJarId();
      const [jar] = await db.select({ ownerId: jars.ownerId }).from(jars).where(eq(jars.id, jarId));
      const siteOwner = (await store.jarInfo(home))?.ownerId ?? null;
      const [row] = await db
        .select({
          byOwner: sql<number>`count(*) filter (where ${jars.ownerId} = ${jar?.ownerId ?? null})`.mapWith(Number),
          byOthers: count(),
        })
        .from(dishes)
        .innerJoin(jars, eq(dishes.jarId, jars.id))
        .where(and(ne(jars.id, home), siteOwner ? sql`${jars.ownerId} is distinct from ${siteOwner}` : undefined, isNotNull(dishes.photoUrl)));
      return { byOwner: row?.byOwner ?? 0, byOthers: Number(row?.byOthers ?? 0) };
    },
    async hasPhoto(jarId, dishId) {
      const [row] = await db.select({ id: dishes.id }).from(dishes).where(and(eq(dishes.id, dishId), eq(dishes.jarId, jarId), isNotNull(dishes.photoUrl)));
      return !!row;
    },
    async jarForKey(key) {
      const [row] = await db
        .select({ jarId: jarLinks.jarId, role: jarLinks.role })
        .from(jarLinks)
        .where(and(eq(jarLinks.key, key), isNull(jarLinks.revokedAt)));
      return row ?? null;
    },
    async ensureLinks(jarId) {
      const live = await db.select({ role: jarLinks.role, key: jarLinks.key }).from(jarLinks).where(and(eq(jarLinks.jarId, jarId), isNull(jarLinks.revokedAt)));
      const out: Partial<Record<LinkRole, string>> = {};
      for (const row of live) out[row.role] ??= row.key;
      for (const role of ["view", "edit"] as const) {
        if (!out[role]) {
          out[role] = newKey();
          await db.insert(jarLinks).values({ jarId, role, key: out[role] });
        }
      }
      return { view: out.view!, edit: out.edit! };
    },
    async resetLink(jarId, role) {
      await db.update(jarLinks).set({ revokedAt: new Date() }).where(and(eq(jarLinks.jarId, jarId), eq(jarLinks.role, role), isNull(jarLinks.revokedAt)));
      /* people remembered through the old link lose the jar from their list too */
      await db.delete(jarMembers).where(and(eq(jarMembers.jarId, jarId), eq(jarMembers.role, role)));
      const key = newKey();
      await db.insert(jarLinks).values({ jarId, role, key });
      return key;
    },
    async addMember(jarId, userId, role) {
      await db
        .insert(jarMembers)
        .values({ jarId, userId, role })
        .onConflictDoUpdate({
          target: [jarMembers.jarId, jarMembers.userId],
          /* an edit link keeps edit even if the same person later opens the view link */
          set: { role: sql`case when ${jarMembers.role} = 'edit' then 'edit' else ${role} end` },
        });
    },
    async photo(dishId) {
      const [row] = await db.select({ photoUrl: dishes.photoUrl }).from(dishes).where(eq(dishes.id, dishId));
      return row?.photoUrl ?? null;
    },
    async countHit(bucket, windowMs) {
      /* one statement, so tries arriving at the same moment are all counted. The database's clock decides. */
      const end = sql`now() + ${windowMs}::int * interval '1 millisecond'`;
      const over = sql`${rateLimits.resetAt} <= now()`;
      const [row] = await db
        .insert(rateLimits)
        .values({ bucket, hits: 1, resetAt: end })
        .onConflictDoUpdate({
          target: rateLimits.bucket,
          set: {
            hits: sql`case when ${over} then 1 else ${rateLimits.hits} + 1 end`,
            resetAt: sql`case when ${over} then ${end} else ${rateLimits.resetAt} end`,
          },
        })
        .returning({ hits: rateLimits.hits });
      /* now and then, forget windows that ended long ago */
      if (row.hits === 1) await db.delete(rateLimits).where(lt(rateLimits.resetAt, sql`now() - interval '1 day'`));
      return row.hits;
    },
  };
  return store;
}

/* ---------- Local file store (dev without a database; data lives in .data/jars.json) ---------- */

/** what the local file keeps: the dish plus its photo data */
type StoredDish = { id: string; name: string; recipeUrl: string | null; photoUrl: string | null };
type FileData = Record<string, StoredDish[]>;
const show = (d: StoredDish) => toDish(d, d.photoUrl ? photoVersion(d.photoUrl) : null);
const FILE = path.join(process.cwd(), ".data", "jars.json");
const globalForFile = globalThis as typeof globalThis & { __dinnerJarFile?: FileData };

async function readFile(): Promise<FileData> {
  if (globalForFile.__dinnerJarFile) return globalForFile.__dinnerJarFile;
  try {
    globalForFile.__dinnerJarFile = JSON.parse(await fs.readFile(FILE, "utf8")) as FileData;
  } catch {
    globalForFile.__dinnerJarFile = {};
  }
  return globalForFile.__dinnerJarFile;
}

async function writeFile(data: FileData) {
  globalForFile.__dinnerJarFile = data;
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data));
}

/** Local stand-in for the users and ownership tables, kept beside the dishes in .data/ */
type AccountsFile = {
  users: (GoogleProfile & { id: string })[];
  owners: Record<string, string>;
  names: Record<string, string>;
  links: { jarId: string; role: LinkRole; key: string; revoked?: boolean }[];
  members: { jarId: string; userId: string; role: LinkRole }[];
};
const ACCOUNTS_FILE = path.join(process.cwd(), ".data", "accounts.json");

async function readAccounts(): Promise<AccountsFile> {
  try {
    const data = JSON.parse(await fs.readFile(ACCOUNTS_FILE, "utf8")) as Partial<AccountsFile>;
    return { users: data.users ?? [], owners: data.owners ?? {}, names: data.names ?? {}, links: data.links ?? [], members: data.members ?? [] };
  } catch (error) {
    /* only a missing file means "empty": any other problem must not end with the records being overwritten */
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { users: [], owners: {}, names: {}, links: [], members: [] };
  }
}

async function writeAccounts(data: AccountsFile) {
  await fs.mkdir(path.dirname(ACCOUNTS_FILE), { recursive: true });
  /* write beside it, then swap in one step, so a reader never sees a half-written file */
  const temp = `${ACCOUNTS_FILE}.${randomUUID()}.tmp`;
  await fs.writeFile(temp, JSON.stringify(data));
  await fs.rename(temp, ACCOUNTS_FILE);
}

function fileStore(): DishStore {
  /* local dev runs as one server, so memory is enough here */
  const hits = new Map<string, { count: number; resetAt: number }>();
  const store: DishStore = {
    async sharedJarId() {
      const data = await readFile();
      const [first] = Object.keys(data);
      if (first) return first;
      const newId = randomUUID();
      data[newId] = [];
      await writeFile(data);
      return newId;
    },
    async list(jarId) {
      return ((await readFile())[jarId] ?? []).map(show);
    },
    async count(jarId) {
      return ((await readFile())[jarId] ?? []).length;
    },
    async add(jarId, input) {
      const data = await readFile();
      const dish: StoredDish = { id: randomUUID(), ...input };
      data[jarId] = [...(data[jarId] ?? []), dish];
      await writeFile(data);
      return show(dish);
    },
    async remove(jarId, dishId) {
      const data = await readFile();
      const before = data[jarId] ?? [];
      data[jarId] = before.filter((dish) => dish.id !== dishId);
      await writeFile(data);
      return data[jarId].length !== before.length;
    },
    async update(jarId, dishId, input) {
      const data = await readFile();
      const list = data[jarId] ?? [];
      const index = list.findIndex((dish) => dish.id === dishId);
      if (index < 0) return null;
      const old = list[index];
      const dish: StoredDish = { ...old, name: input.name, recipeUrl: input.recipeUrl, photoUrl: input.photoUrl === undefined ? old.photoUrl : input.photoUrl };
      data[jarId] = list.map((item, i) => (i === index ? dish : item));
      await writeFile(data);
      return show(dish);
    },
    async pick(jarId, exceptId) {
      const all = (await readFile())[jarId] ?? [];
      const pool = all.length > 1 && exceptId ? all.filter((dish) => dish.id !== exceptId) : all;
      const dish = pool[Math.floor(Math.random() * pool.length)];
      return dish ? show(dish) : null;
    },
    async upsertUser(profile) {
      const data = await readAccounts();
      const found = data.users.find((user) => user.googleId === profile.googleId);
      if (found) Object.assign(found, profile);
      const user = found ?? { id: randomUUID(), ...profile };
      if (!found) data.users.push(user);
      await writeAccounts(data);
      return { id: user.id };
    },
    async claimSharedJar(userId) {
      const [first] = Object.keys(await readFile());
      if (!first) return false;
      const data = await readAccounts();
      if (data.owners[first]) return false;
      data.owners[first] = userId;
      await writeAccounts(data);
      return true;
    },
    async ownsJar(jarId, userId) {
      return (await readAccounts()).owners[jarId] === userId;
    },
    async ownedJarId(userId) {
      const { owners } = await readAccounts();
      return Object.keys(await readFile()).find((jarId) => owners[jarId] === userId) ?? null;
    },
    async createJar(userId, name) {
      await store.sharedJarId();
      const data = await readFile();
      const jarId = randomUUID();
      data[jarId] = [];
      await writeFile(data);
      const accounts = await readAccounts();
      accounts.owners[jarId] = userId;
      if (name) accounts.names[jarId] = name;
      await writeAccounts(accounts);
      return jarId;
    },
    async jarInfo(jarId) {
      if (!(jarId in (await readFile()))) return null;
      const { owners, names } = await readAccounts();
      return { ownerId: owners[jarId] ?? null, name: names[jarId] ?? DEFAULT_JAR_NAME };
    },
    async listJars(userId) {
      const data = await readFile();
      const { owners, names, members } = await readAccounts();
      const title = (id: string) => names[id] ?? DEFAULT_JAR_NAME;
      return {
        own: Object.keys(data).filter((id) => owners[id] === userId).map((id) => ({ id, name: title(id), count: data[id].length })),
        shared: members
          .filter((item) => item.userId === userId && item.jarId in data && owners[item.jarId] !== userId)
          .map((item) => ({ id: item.jarId, name: title(item.jarId), role: item.role })),
      };
    },
    async deleteJar(jarId) {
      const data = await readFile();
      delete data[jarId];
      await writeFile(data);
      const accounts = await readAccounts();
      delete accounts.owners[jarId];
      delete accounts.names[jarId];
      accounts.links = accounts.links.filter((item) => item.jarId !== jarId);
      accounts.members = accounts.members.filter((item) => item.jarId !== jarId);
      await writeAccounts(accounts);
    },
    async memberRole(jarId, userId) {
      return (await readAccounts()).members.find((item) => item.jarId === jarId && item.userId === userId)?.role ?? null;
    },
    async removeMember(jarId, userId) {
      const data = await readAccounts();
      data.members = data.members.filter((item) => item.jarId !== jarId || item.userId !== userId);
      await writeAccounts(data);
    },
    async photoUsage(jarId) {
      const home = await store.sharedJarId();
      const { owners } = await readAccounts();
      const siteOwner = owners[home];
      let byOwner = 0, byOthers = 0;
      for (const [id, list] of Object.entries(await readFile())) {
        if (id === home || (siteOwner && owners[id] === siteOwner)) continue;
        const photos = list.filter((dish) => dish.photoUrl).length;
        byOthers += photos;
        if (owners[id] === owners[jarId]) byOwner += photos;
      }
      return { byOwner, byOthers };
    },
    async hasPhoto(jarId, dishId) {
      return !!(await readFile())[jarId]?.some((dish) => dish.id === dishId && dish.photoUrl);
    },
    async jarForKey(key) {
      const link = (await readAccounts()).links.find((item) => item.key === key && !item.revoked);
      return link ? { jarId: link.jarId, role: link.role } : null;
    },
    async ensureLinks(jarId) {
      const data = await readAccounts();
      for (const role of ["view", "edit"] as const) {
        if (!data.links.some((item) => item.jarId === jarId && item.role === role && !item.revoked)) data.links.push({ jarId, role, key: newKey() });
      }
      await writeAccounts(data);
      const find = (role: LinkRole) => data.links.find((item) => item.jarId === jarId && item.role === role && !item.revoked)!.key;
      return { view: find("view"), edit: find("edit") };
    },
    async resetLink(jarId, role) {
      const data = await readAccounts();
      for (const item of data.links) if (item.jarId === jarId && item.role === role) item.revoked = true;
      data.members = data.members.filter((item) => item.jarId !== jarId || item.role !== role);
      const key = newKey();
      data.links.push({ jarId, role, key });
      await writeAccounts(data);
      return key;
    },
    async addMember(jarId, userId, role) {
      const data = await readAccounts();
      const found = data.members.find((item) => item.jarId === jarId && item.userId === userId);
      if (!found) data.members.push({ jarId, userId, role });
      else if (found.role !== "edit") found.role = role;
      await writeAccounts(data);
    },
    async photo(dishId) {
      for (const list of Object.values(await readFile())) {
        const dish = list.find((item) => item.id === dishId);
        if (dish) return dish.photoUrl;
      }
      return null;
    },
    async countHit(bucket, windowMs) {
      const found = hits.get(bucket);
      const entry = found && found.resetAt > Date.now() ? found : { count: 0, resetAt: Date.now() + windowMs };
      entry.count += 1;
      hits.set(bucket, entry);
      return entry.count;
    },
  };
  return store;
}

let storePromise: Promise<DishStore> | null = null;

export function getStore(): Promise<DishStore> {
  storePromise ??= process.env.DATABASE_URL ? postgresStore() : Promise.resolve(fileStore());
  return storePromise;
}
