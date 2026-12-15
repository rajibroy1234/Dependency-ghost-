import { Capacitor } from '@capacitor/core';

export type User = { id: string; name: string; email: string };
export type AuthResponse = { access_token: string; refresh_token: string; user: User };
export type ApiProject = { id: string; name?: string; title?: string; created_at?: string; createdAt?: string; image_count?: number; photo_count?: number; images?: number; status?: string; result_url?: string; warning?: string; [key: string]: unknown };
export type Job = { job_id?: string; status: string; progress?: number; project_id?: string; error?: string; result_url?: string; [key: string]: unknown };
const API_BASE = (((import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL) ?? '').replace(/\/$/, '');
const ACCESS_KEY = 'ghost-studio-access-token';
const REFRESH_KEY = 'ghost-studio-refresh-token';
export const tokenStore = {
  get access() { return localStorage.getItem(ACCESS_KEY); },
  get refresh() { return localStorage.getItem(REFRESH_KEY); },
  save(access: string, refresh: string) { localStorage.setItem(ACCESS_KEY, access); localStorage.setItem(REFRESH_KEY, refresh); },
  clear() { localStorage.removeItem(ACCESS_KEY); localStorage.removeItem(REFRESH_KEY); },
};
export class ApiError extends Error { constructor(message: string, public status?: number) { super(message); this.name = 'ApiError'; } }
function assertApiConfigured() {
  if (Capacitor.isNativePlatform() && !API_BASE) throw new ApiError('This Android build has no API server URL. Rebuild with VITE_API_BASE_URL set to your reachable HTTPS API origin.');
}
async function request<T>(path: string, init: RequestInit = {}, allowRefresh = true): Promise<T> {
  assertApiConfigured();
  const headers = new Headers(init.headers);
  if (tokenStore.access) headers.set('Authorization', `Bearer ${tokenStore.access}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  let response: Response;
  try { response = await fetch(`${API_BASE}/api${path}`, { ...init, headers }); }
  catch { throw new ApiError('The server could not be reached. Check that the API server is running and try again.'); }
  if (response.status === 401 && allowRefresh && tokenStore.refresh && path !== '/auth/refresh') {
    try {
      const refreshed = await request<AuthResponse>('/auth/refresh', { method: 'POST', body: JSON.stringify({ refresh_token: tokenStore.refresh }) }, false);
      tokenStore.save(refreshed.access_token, refreshed.refresh_token);
      return request<T>(path, init, false);
    } catch { tokenStore.clear(); throw new ApiError('Your session expired. Please sign in again.', 401); }
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { detail?: unknown; message?: unknown } | null;
    const message = typeof payload?.detail === 'string' ? payload.detail : typeof payload?.message === 'string' ? payload.message : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
export const api = {
  register: (data: { name: string; email: string; password: string }) => request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(data) }, false),
  login: (data: { email: string; password: string }) => request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(data) }, false),
  me: () => request<User>('/auth/me'),
  projects: () => request<ApiProject[]>('/projects'),
  createProject: (name: string) => request<ApiProject>('/projects', { method: 'POST', body: JSON.stringify({ title: name }) }),
  uploadPhotos: (id: string, files: File[]) => { const data = new FormData(); files.forEach(file => data.append('images', file)); return request<unknown>(`/projects/${encodeURIComponent(id)}/photos`, { method: 'POST', body: data }); },
  reconstruct: (id: string) => request<{ job_id: string }>(`/projects/${encodeURIComponent(id)}/reconstruct`, { method: 'POST', body: '{}' }),
  job: (id: string) => request<Job>(`/jobs/${encodeURIComponent(id)}`),
  downloadResult: (id: string) => download(`${API_BASE}/api/projects/${encodeURIComponent(id)}/result`),
  downloadCalibrationBoard: () => download(`${API_BASE}/api/calibration/aruco-board.pdf`),
  downloadUrl: (url: string) => download(url),
};
export function projectResultUrl(project: ApiProject): string | undefined {
  const value = project.result_url ?? project.download_url ?? project.model_url ?? project.result;
  return typeof value === 'string' ? (value.startsWith('http') ? value : `${API_BASE}${value}`) : undefined;
}

async function download(url: string, retried = false): Promise<Response> {
  assertApiConfigured();
  const headers = new Headers();
  if (tokenStore.access) headers.set('Authorization', `Bearer ${tokenStore.access}`);
  let response: Response;
  try { response = await fetch(url, { headers }); } catch { throw new ApiError('The server could not be reached. Check that the API server is running and try again.'); }
  if (response.status === 401 && !retried && tokenStore.refresh) {
    try { const fresh = await request<AuthResponse>('/auth/refresh', { method: 'POST', body: JSON.stringify({ refresh_token: tokenStore.refresh }) }, false); tokenStore.save(fresh.access_token, fresh.refresh_token); return download(url, true); }
    catch { tokenStore.clear(); throw new ApiError('Your session expired. Please sign in again.', 401); }
  }
  if (!response.ok) throw new ApiError('Result download is unavailable from this server.', response.status);
  return response;
}
