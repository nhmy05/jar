import { auth, signInEnabled } from "@/auth";
import { getJarId } from "@/lib/bowl";
import { getStore } from "@/lib/store";

/** view: look and pick. edit: also add and change notes. owner: also remove notes and manage share links. */
export type Role = "view" | "edit" | "owner";
export type Access = { jarId: string; role: Role };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const canEdit = (role: Role) => role === "edit" || role === "owner";

/** The signed-in person's id, or null. */
export async function currentUserId(): Promise<string | null> {
  if (!signInEnabled) return null;
  return (await auth())?.uid ?? null;
}

/**
 * Which jar, and what this visitor may do in it.
 * With a share-link key: that link's jar and role.
 * With a jar id (picked from the title dropdown): only for its owner, or someone it was shared with.
 * With neither: your own jar if you're signed in and have one, otherwise the home jar, view only.
 * Whoever is signed in as the jar's owner is the owner either way.
 * Returns null when nothing may be opened.
 */
export async function resolveAccess(key: string | null | undefined, id?: string | null): Promise<Access | null> {
  const store = await getStore();
  const uid = await currentUserId();
  let jarId: string;
  let role: Role = "view";
  if (key) {
    const link = await store.jarForKey(key);
    if (!link) return null;
    jarId = link.jarId;
    role = link.role;
  } else if (id) {
    if (!uid || !UUID.test(id)) return null;
    jarId = id;
    if (!(await store.ownsJar(jarId, uid))) {
      const shared = await store.memberRole(jarId, uid);
      if (!shared) return null;
      role = shared;
    }
  } else {
    jarId = (uid && (await store.ownedJarId(uid))) || (await getJarId());
  }
  if (uid && (await store.ownsJar(jarId, uid))) role = "owner";
  return { jarId, role };
}

/** For API routes: the share-link key travels in x-jar-key, a jar picked from the dropdown in x-jar-id. */
export function accessFromRequest(request: Request) {
  return resolveAccess(request.headers.get("x-jar-key"), request.headers.get("x-jar-id"));
}
