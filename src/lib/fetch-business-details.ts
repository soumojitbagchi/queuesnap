// This helper is exclusively for the owner dashboard's read-only GET request.
// A transient server or connection error gets one retry; authorization failures do not.
export async function fetchBusinessDetails(id: string, signal: AbortSignal, timeoutMs = 12000): Promise<Response> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal.aborted) throw new DOMException("Request cancelled", "AbortError");
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal.addEventListener("abort", cancel, { once: true });
    // Handle an abort that happens between the initial check and listener setup.
    if (signal.aborted) controller.abort();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`/api/businesses/${encodeURIComponent(id)}`, { signal: controller.signal, cache: "no-store" });
      if (![500, 502, 503, 504].includes(response.status) || attempt === 1) return response;
      void response.body?.cancel().catch(() => {});
    } catch (error) {
      if (signal.aborted || attempt === 1) throw error;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    }
  }
  throw new Error("Business details unavailable");
}
