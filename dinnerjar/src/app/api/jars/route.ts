import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/access";
import { MAX_JARS, type JarList } from "@/lib/jars";
import { isSiteOwnerJar } from "@/lib/limits";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

/** The signed-in person's jars, for the title dropdown. Guests get an empty list. */
export async function GET() {
  try {
    const uid = await currentUserId();
    if (!uid) return NextResponse.json({ own: [], shared: [], homeId: null, canCreate: false } satisfies JarList, { headers });
    const { own, shared } = await (await getStore()).listJars(uid);
    const homeId = own[0]?.id ?? null;
    const canCreate = !homeId || own.length < MAX_JARS || (await isSiteOwnerJar(homeId));
    return NextResponse.json({ own, shared, homeId, canCreate } satisfies JarList, { headers });
  } catch (error) {
    console.error("Could not list jars:", error);
    return NextResponse.json({ error: "Couldn’t load your jars." }, { status: 500 });
  }
}
