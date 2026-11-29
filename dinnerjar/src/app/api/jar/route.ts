import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/access";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Start your own jar. Signed-in people only. */
export async function POST() {
  try {
    const uid = await currentUserId();
    if (!uid) return NextResponse.json({ error: "Sign in to start your own jar." }, { status: 401 });
    await (await getStore()).createJar(uid);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("Could not start a jar:", error);
    return NextResponse.json({ error: "Couldn’t start your jar. Please try again." }, { status: 500 });
  }
}
