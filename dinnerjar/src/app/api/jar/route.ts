import { NextResponse } from "next/server";
import { accessFromRequest, currentUserId } from "@/lib/access";
import { JAR_NAME_MAX, MAX_JARS } from "@/lib/jars";
import { isHomeJar, isSiteOwnerJar } from "@/lib/limits";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Make a jar. Signed-in people only.
 * Without a name: "Start your jar", which gives back the jar they already have, if any.
 * With a name: "New jar" from the title dropdown.
 */
export async function POST(request: Request) {
  try {
    const uid = await currentUserId();
    if (!uid) return NextResponse.json({ error: "Sign in to start your own jar." }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    const sent = typeof body?.name === "string" ? body.name.trim().replace(/\s+/g, " ") : null;
    if (sent !== null && (!sent || sent.length > JAR_NAME_MAX)) {
      return NextResponse.json({ error: `Give your jar a name, up to ${JAR_NAME_MAX} characters.` }, { status: 400 });
    }
    const store = await getStore();
    const first = await store.ownedJarId(uid);
    if (sent === null && first) return NextResponse.json({ id: first }, { status: 200 });
    if (first && !(await isSiteOwnerJar(first)) && (await store.listJars(uid)).own.length >= MAX_JARS) {
      return NextResponse.json({ error: "You can’t start another jar right now." }, { status: 409 });
    }
    return NextResponse.json({ id: await store.createJar(uid, sent) }, { status: 201 });
  } catch (error) {
    console.error("Could not start a jar:", error);
    return NextResponse.json({ error: "Couldn’t start your jar. Please try again." }, { status: 500 });
  }
}

/** Delete the open jar for good. Its signed-in owner only, and never the home jar. */
export async function DELETE(request: Request) {
  try {
    const access = await accessFromRequest(request);
    if (access?.role !== "owner") return NextResponse.json({ error: "Only the jar’s owner can delete it." }, { status: 403 });
    /* visitors see the home jar; without it, the next oldest jar would take its place */
    if (await isHomeJar(access.jarId)) return NextResponse.json({ error: "This jar can’t be deleted." }, { status: 403 });
    await (await getStore()).deleteJar(access.jarId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not delete a jar:", error);
    return NextResponse.json({ error: "Couldn’t delete that jar. Please try again." }, { status: 500 });
  }
}
