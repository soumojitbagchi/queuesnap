/** Only existing, same-origin public outlet detail URLs are navigable. */
export function outletPathFromQr(payload: string, origin: string): string | null {
  const text = payload.trim();
  if (!text || text.length > 2048 || /[\u0000-\u001f\u007f]/.test(text)) return null;
  try {
    const url = new URL(text, origin);
    if (url.origin !== origin || url.username || url.password || url.search || url.hash) return null;
    const match = /^\/customer\/outlet\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|sample-[a-z0-9-]{1,64})\/?$/i.exec(url.pathname);
    return match ? `/customer/outlet/${match[1]}` : null;
  } catch { return null; }
}
