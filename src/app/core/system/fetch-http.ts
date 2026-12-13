import { AppError } from '../errors/app-error';
import type { HttpPort, HttpResponse } from '../sync/sync';

/** fetch avec délai et ETag. Aucune donnée personnelle n'est envoyée (pas de cookie, pas d'identifiant). */
export class FetchHttp implements HttpPort {
  async getText(url: string, opts: { etag?: string; timeoutMs: number }): Promise<HttpResponse> {
    const res = await this.request(url, opts.timeoutMs, opts.etag ? { 'If-None-Match': opts.etag } : {});
    const etag = res.headers.get('ETag') ?? undefined;
    if (res.status === 304) return { status: 304, body: '', ...(etag ? { etag } : {}) };
    return { status: res.status, body: res.ok ? await res.text() : '', ...(etag ? { etag } : {}) };
  }

  async getBytes(url: string, opts: { timeoutMs: number }): Promise<Uint8Array> {
    const res = await this.request(url, opts.timeoutMs, {});
    if (res.status >= 500) throw new AppError('SERVER', `HTTP ${res.status}`);
    // Une réponse HTTP (même 404) prouve que la connexion fonctionne : ce n'est pas « hors ligne ».
    if (!res.ok) throw new AppError('SERVER', `HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }

  private async request(url: string, timeoutMs: number, headers: Record<string, string>): Promise<Response> {
    try {
      return await fetch(url, {
        headers,
        credentials: 'omit',
        cache: 'no-cache',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      if (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError'))
        throw new AppError('TIMEOUT');
      throw new AppError('NETWORK', e instanceof Error ? e.message : undefined);
    }
  }
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
