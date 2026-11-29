import { NextResponse } from "next/server";
import { accessFromRequest, canEdit, currentUserId } from "@/lib/access";
import { validateDishInput } from "@/lib/dishes";
import { DEFAULT_JAR_NAME } from "@/lib/jars";
import { NO_MORE_PHOTOS, dishCap, isHomeJar, photosFull } from "@/lib/limits";
import { rateLimit } from "@/lib/rate-limit";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

const NO_JAR = { error: "That link doesn’t open a jar. Ask for a new one." };
const NO_ADD = { error: "This link lets you look and pick, but not add. Ask for the edit link." };

export async function GET(request: Request) {
  try {
    const access = await accessFromRequest(request);
    if (!access) return NextResponse.json(NO_JAR, { status: 404 });
    const dishes = await (await getStore()).list(access.jarId);
    /* a signed-in person looking at the home jar without a jar of their own can start one */
    const uid = await currentUserId();
    const canStart = !!uid && !request.headers.get("x-jar-key") && !request.headers.get("x-jar-id") && access.role !== "owner";
    const info = await (await getStore()).jarInfo(access.jarId);
    const jar = { id: access.jarId, name: info?.name ?? DEFAULT_JAR_NAME, isHome: await isHomeJar(access.jarId) };
    return NextResponse.json({ dishes, role: access.role, max: await dishCap(access.jarId), canStart, jar }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Could not load the jar:", error);
    return NextResponse.json({ error: "We couldn’t open your jar. Please try again in a moment." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const access = await accessFromRequest(request);
    if (!access) return NextResponse.json(NO_JAR, { status: 404 });
    if (!canEdit(access.role)) return NextResponse.json(NO_ADD, { status: 403 });
    if (Number(request.headers.get("content-length") || 0) > 1_600_000) {
      return NextResponse.json({ error: "That photo is a little too large. Please choose a smaller one." }, { status: 413 });
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Please send valid dish details." }, { status: 400 });
    }
    let input;
    try {
      input = validateDishInput(body);
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Please check your dish details." }, { status: 400 });
    }
    const tooFast = await rateLimit(request, access, "add");
    if (tooFast) return tooFast;
    const jarId = access.jarId;
    const store = await getStore();
    if ((await store.count(jarId)) >= (await dishCap(jarId))) {
      return NextResponse.json({ error: "The jar is full. Take a note out to make room." }, { status: 409 });
    }
    if (input.photoUrl && (await photosFull(jarId))) {
      return NextResponse.json({ error: NO_MORE_PHOTOS }, { status: 409 });
    }
    const dish = await store.add(jarId, { ...input, photoUrl: input.photoUrl ?? null });
    return NextResponse.json({ dish }, { status: 201 });
  } catch (error) {
    console.error("Could not save a dish:", error);
    return NextResponse.json({ error: "Your note couldn’t be saved. Please try again." }, { status: 500 });
  }
}
