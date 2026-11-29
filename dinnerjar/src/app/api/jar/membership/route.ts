import { NextResponse } from "next/server";
import { accessFromRequest, currentUserId } from "@/lib/access";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Take the open shared jar off your list. Nothing in the jar changes. */
export async function DELETE(request: Request) {
  try {
    const uid = await currentUserId();
    const access = await accessFromRequest(request);
    if (!uid || !access) return NextResponse.json({ error: "That jar isn’t on your list." }, { status: 404 });
    await (await getStore()).removeMember(access.jarId, uid);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not remove a shared jar:", error);
    return NextResponse.json({ error: "Couldn’t remove that jar. Please try again." }, { status: 500 });
  }
}
