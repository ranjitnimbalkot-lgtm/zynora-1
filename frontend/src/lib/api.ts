import type { Me, UserMini, WSEvent } from './types';

// VITE_API_URL lets the Capacitor build talk to a deployed backend; web builds use
// same-origin relative URLs and the Vite dev proxy.
const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) || '').replace(/\/$/, '');
export const API_PREFIX = `${API_BASE}/api/v1`;
const ACCESS_KEY = 'zynora_access_token';
const REFRESH_KEY = 'zynora_refresh_token';

export class ApiError extends Error {
  status: number;
  errors: { field: string; message: string }[];
  constructor(message: string, status: number, errors: { field: string; message: string }[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_KEY);
}
export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}
export function setTokens(access: string, refresh?: string | null): void {
  localStorage.setItem(ACCESS_KEY, access);
  if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  emitAuthChange();
}
export function clearTokens(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  emitAuthChange();
}

const authListeners = new Set<() => void>();
export function onAuthChange(listener: () => void): () => void {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}
function emitAuthChange(): void {
  authListeners.forEach((listener) => listener());
}

export function mediaUrl(url?: string | null): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) return url;
  return `${API_BASE}${url.startsWith('/') ? url : `/${url}`}`;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}

interface ApiOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  auth?: boolean;
}

async function parseError(response: Response): Promise<ApiError> {
  let detail = `Request failed (${response.status})`;
  let errors: { field: string; message: string }[] = [];
  try {
    const payload: unknown = await response.json();
    if (payload && typeof payload === 'object') {
      const obj = payload as Record<string, unknown>;
      if (typeof obj.detail === 'string') detail = obj.detail;
      else if (obj.detail && typeof obj.detail === 'object') detail = JSON.stringify(obj.detail);
      if (Array.isArray(obj.errors)) {
        errors = obj.errors.filter((e): e is { field: string; message: string } =>
          !!e && typeof e === 'object' && typeof (e as Record<string, unknown>).message === 'string'
        ).map((e) => ({ field: String(e.field ?? ''), message: e.message }));
        if (errors.length && detail === `Request failed (${response.status})`) {
          detail = errors.map((e) => `${e.field}: ${e.message}`).join(', ');
        }
      }
    }
  } catch {
    /* response had no JSON body */
  }
  return new ApiError(detail, response.status, errors);
}

async function refreshAccess(): Promise<boolean> {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  try {
    const response = await fetch(`${API_PREFIX}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refresh }),
    });
    if (!response.ok) return false;
    const data = (await response.json()) as { access_token: string; refresh_token: string };
    setTokens(data.access_token, data.refresh_token);
    return true;
  } catch {
    return false;
  }
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {}, signal, auth = true } = options;
  const url = path.startsWith('http') || path.startsWith('/api/') ? path : `${API_PREFIX}${path}`;
  const send = async (): Promise<Response> => {
    const requestHeaders: Record<string, string> = { ...headers };
    const token = auth ? getAccessToken() : null;
    if (token) requestHeaders.Authorization = `Bearer ${token}`;
    let payload: BodyInit | undefined;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined && body !== null) {
      requestHeaders['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    return fetch(url, { method, headers: requestHeaders, body: payload, signal });
  };

  let response = await send();
  if (response.status === 401 && auth && !url.includes('/auth/')) {
    if (await refreshAccess()) response = await send();
  }
  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => apiFetch<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'PUT', body }),
  delete: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'DELETE', body }),
  upload: <T>(path: string, form: FormData, method = 'POST') =>
    apiFetch<T>(path, { method, body: form }),
};

export interface AuthResult {
  user: Me;
}

export async function fetchMe(): Promise<Me> {
  return api.get<Me>('/auth/me');
}

export async function loginRequest(identifier: string, password: string): Promise<Me> {
  const data = await apiFetch<{ access_token: string; refresh_token: string; user: UserMini }>(
    '/auth/login',
    { method: 'POST', body: { identifier, password }, auth: false }
  );
  setTokens(data.access_token, data.refresh_token);
  try {
    return await fetchMe();
  } catch {
    return { ...data.user, bio: null, cover_url: null, is_private: false, followers_count: 0,
      following_count: 0, posts_count: 0, is_following: false, is_me: true, created_at: null,
      email: '', email_verified: false, is_admin: false, is_suspended: false, language: 'en',
      theme: 'dark', show_story_viewers: true } as Me;
  }
}

export async function logoutRequest(): Promise<void> {
  const refresh = getRefreshToken();
  try {
    await apiFetch('/auth/logout', { method: 'POST', body: { refresh_token: refresh || '' }, auth: false });
  } catch {
    /* logout locally even if the network fails */
  }
  clearTokens();
}

export interface SocketHandle {
  close: () => void;
}

export function createSocket(
  token: string,
  onEvent: (event: WSEvent) => void,
  onStatus?: (status: 'connecting' | 'open' | 'closed') => void
): SocketHandle {
  let socket: WebSocket | null = null;
  let stopped = false;
  let attempt = 0;
  let reconnectTimer: number | undefined;
  let pingTimer: number | undefined;

  const connect = () => {
    if (stopped) return;
    onStatus?.('connecting');
    const origin = API_BASE
      ? new URL(API_BASE)
      : { protocol: window.location.protocol, host: window.location.host };
    const protocol = origin.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${origin.host}${API_PREFIX}/ws?token=${encodeURIComponent(token)}`);
    socket = ws;
    ws.onopen = () => {
      attempt = 0;
      onStatus?.('open');
      pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send('ping');
      }, 25000);
    };
    ws.onmessage = (message) => {
      try {
        const event = JSON.parse(String(message.data)) as WSEvent;
        if (event && typeof event.type === 'string') onEvent(event);
      } catch {
        /* ignore malformed frames */
      }
    };
    ws.onerror = () => ws.close();
    ws.onclose = () => {
      window.clearInterval(pingTimer);
      onStatus?.('closed');
      if (stopped) return;
      attempt += 1;
      const delay = Math.min(30000, 800 * 2 ** Math.min(attempt, 5));
      reconnectTimer = window.setTimeout(connect, delay);
    };
  };

  connect();
  return {
    close: () => {
      stopped = true;
      window.clearTimeout(reconnectTimer);
      window.clearInterval(pingTimer);
      socket?.close();
    },
  };
}
