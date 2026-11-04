/** Only local artifact identifiers can open the inspector; unrelated/external links keep normal navigation. */
export function artifactIdFromHref(href: string | undefined, origin: string): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, origin);
    if (url.origin !== origin) return null;
    const id = /^#artifact=([A-Za-z0-9_-]{1,128})$/.exec(url.hash)?.[1]
      ?? /^\/api\/artifacts\/([A-Za-z0-9_-]{1,128})\/(?:download|preview)$/.exec(url.pathname)?.[1]
      ?? /^\/artifacts\/([A-Za-z0-9_-]{1,128})$/.exec(url.pathname)?.[1];
    return id ?? null;
  } catch { return null; }
}
