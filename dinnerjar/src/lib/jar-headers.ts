/** Tells the server which jar a request is about. Neither one means the home page's jar. */
export function jarHeaders(jarKey?: string, jarId?: string): Record<string, string> {
  if (jarKey) return { "x-jar-key": jarKey };
  return jarId ? { "x-jar-id": jarId } : {};
}
