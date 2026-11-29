/** Shared by the server and the page. */
export const DEFAULT_JAR_NAME = "the dinner jar";
export const JAR_NAME_MAX = 24;
/** Hidden cap on jars per person (the site owner has none). Never shown to people. */
export const MAX_JARS = 3;

export type LinkRole = "view" | "edit";
export type OwnJar = { id: string; name: string; count: number };
export type SharedJar = { id: string; name: string; role: LinkRole };
/** What the title dropdown shows. `homeId` is the jar the home page opens for this person. */
export type JarList = { own: OwnJar[]; shared: SharedJar[]; homeId: string | null; canCreate: boolean };
