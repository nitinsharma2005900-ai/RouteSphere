export function reportError(message: string) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('routesphere:error', { detail: message }));
}
let refreshing: Promise<Response> | null = null;
export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const request = () => globalThis.fetch(input, { ...init, credentials: 'same-origin' });
  let response = await request();
  if (response.status === 401 && !String(input).includes('/auth/')) {
    refreshing ||= globalThis.fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' }).finally(() => { refreshing = null; });
    const renewed = await refreshing;
    if (renewed.ok) {
      const { token } = await renewed.clone().json();
      localStorage.setItem('routesphere_token', token);
      const headers = new Headers(init.headers); headers.delete('Authorization');
      response = await globalThis.fetch(input, { ...init, headers, credentials: 'same-origin' });
    }
  }
  if (!response.ok) {
    const body = await response.clone().json().catch(() => ({}));
    const message = body.error || `Request failed (${response.status})`;
    if (!String(input).includes('/auth/login')) reportError(message);
    throw new Error(message);
  }
  return response;
}
export async function downloadReport(url: string) {
  try {
    const safe = new URL(url, window.location.origin); safe.searchParams.delete('token');
    const response = await apiFetch(safe.pathname + safe.search);
    const blob = await response.blob();
    if (!/application\/pdf|text\/csv/.test(blob.type)) throw new Error('Unexpected report format');
    const filename = response.headers.get('Content-Disposition')?.match(/filename="?([^";]+)/)?.[1] || (blob.type.includes('pdf') ? 'RouteSphere_Report.pdf' : 'RouteSphere_Export.csv');
    const href = URL.createObjectURL(blob); const anchor = document.createElement('a');
    anchor.href = href; anchor.download = filename; anchor.click(); setTimeout(() => URL.revokeObjectURL(href), 1000);
  } catch (error) { reportError(error instanceof Error ? error.message : 'Download failed'); }
}
