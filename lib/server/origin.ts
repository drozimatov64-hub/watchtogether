/**
 * Public origin of the site as the browser sees it. Behind Railway's proxy `request.url` holds the
 * internal address (e.g. localhost:8080), so prefer the forwarded headers.
 */
export function publicOrigin(request: Request): string {
  const h = request.headers;
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  if (host) {
    const proto = (h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)/.test(host) ? "http" : "https")).split(",")[0].trim();
    return `${proto}://${host}`;
  }
  return new URL(request.url).origin;
}
