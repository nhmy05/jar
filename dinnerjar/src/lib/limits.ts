import { getJarId } from "@/lib/bowl";
import { MAX_DISHES, OTHER_MAX_DISHES, OTHER_PHOTOS_PER_PERSON, OTHER_PHOTOS_TOTAL } from "@/lib/dishes";
import { getStore } from "@/lib/store";

/** The home jar is the site owner's. It keeps the large cap and has no photo limit. */
export const isHomeJar = async (jarId: string) => jarId === (await getJarId());

/** How many dishes this jar can hold. Never shown to people. */
export const dishCap = async (jarId: string) => ((await isHomeJar(jarId)) ? MAX_DISHES : OTHER_MAX_DISHES);

export const NO_MORE_PHOTOS = "This jar can’t hold more photos. You can still save the dish without one.";

/** True when one more photo may not be added to this jar. */
export async function photosFull(jarId: string) {
  if (await isHomeJar(jarId)) return false;
  const { byOwner, byOthers } = await (await getStore()).photoUsage(jarId);
  return byOwner >= OTHER_PHOTOS_PER_PERSON || byOthers >= OTHER_PHOTOS_TOTAL;
}
