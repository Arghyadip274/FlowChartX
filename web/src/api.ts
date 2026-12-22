import type { Project, ProjectSummary } from '@fcx/shared';

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${url}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => undefined);
  if (!res.ok || data === undefined) throw new Error(data?.error ?? `Request failed (${res.status}). Is the server running?`);
  return data as T;
}

export const api = {
  health: () => call<{ hasKey: boolean; model: string }>('GET', '/health'),
  list: () => call<ProjectSummary[]>('GET', '/projects'),
  get: (id: string) => call<Project>('GET', `/projects/${id}`),
  create: (description: string) => call<Project>('POST', '/projects', { description }),
  generate: (id: string, type: string) => call<Project>('POST', `/projects/${id}/diagrams/${type}/generate`),
  save: (id: string, type: string, source: string) => call<Project>('PUT', `/projects/${id}/diagrams/${type}`, { source }),
  preview: (source: string) => call<{ svg: string }>('POST', '/render', { source }),
  instruct: (id: string, instruction: string) => call<Project>('POST', `/projects/${id}/instruct`, { instruction }),
};
