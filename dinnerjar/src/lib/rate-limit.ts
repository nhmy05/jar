import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { Access } from "@/lib/access";
import { isSiteOwnerJar } from "@/lib/limits";
import { getStore } from "@/lib/store";

const WINDOW_MS = 10 * 60 * 1000;
const LIMITS = { add: 10, edit: 20 };

/**
 * Speed limit for adding and editing, per visitor and per jar. Only the signed-in site owner skips it, in their own jars.
 * Returns the "slow down" reply when the visitor is over the limit, otherwise null.
 */
export async function rateLimit(request: Request, access: Access, action: keyof typeof LIMITS) {
  if (access.role === "owner" && (await isSiteOwnerJar(access.jarId))) return null;
  /* Vercel fills these in itself, so a visitor can't fake them there */
  const address = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const visitor = createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}:${address}`).digest("base64url");
  try {
    const hits = await (await getStore()).countHit(`${access.jarId}:${action}:${visitor}`, WINDOW_MS);
    if (hits <= LIMITS[action]) return null;
  } catch (error) {
    /* if the counter is broken, let people keep using the jar */
    console.error("Could not check the speed limit:", error);
    return null;
  }
  return NextResponse.json({ error: "Slow down a little. Try again in a few minutes." }, { status: 429 });
}
