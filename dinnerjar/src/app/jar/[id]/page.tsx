import { notFound } from "next/navigation";
import { DinnerJar } from "@/components/dinner-jar";
import { resolveAccess } from "@/lib/access";

export const dynamic = "force-dynamic";

export const metadata = { robots: { index: false, follow: false } };

/** A jar picked from the title dropdown. Only its owner, or someone it was shared with, gets in. */
export default async function PickedJarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await resolveAccess(null, id))) notFound();
  /* key: switching jars starts the page fresh */
  return <DinnerJar key={id} jarId={id} />;
}
