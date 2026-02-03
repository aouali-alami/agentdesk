import { readSse } from './sse';
import { storage } from './storage';
import type { AgentEvent } from './types';

const TOKEN_KEY = 'agentdesk.token';
export const UNAUTHORIZED_EVENT = 'agentdesk:unauthorized';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const tokenStore = {
  get: () => storage.get(TOKEN_KEY),
  set: (token: string | null) => storage.set(TOKEN_KEY, token),
};

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const token = tokenStore.get();
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });

  if (!response.ok) {
    if (response.status === 401 && token) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    if (response.status === 429) {
      throw new ApiError(429, 'You are sending messages too quickly. Please wait a moment.');
    }
    const body = await response.json().catch(() => null);
    const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    throw new ApiError(response.status, message ?? response.statusText);
  }
  return response;
}

export const api = {
  async get<T>(path: string): Promise<T> {
    return (await request(path)).json();
  },
  async post<T>(path: string, body: unknown): Promise<T> {
    return (await request(path, { method: 'POST', body: JSON.stringify(body) })).json();
  },
  async delete(path: string): Promise<void> {
    await request(path, { method: 'DELETE' });
  },

  /** POSTs to an agent endpoint and yields the streamed events. */
  async *stream(path: string, body: unknown, signal?: AbortSignal): AsyncGenerator<AgentEvent> {
    const response = await request(path, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { Accept: 'text/event-stream' },
      signal,
    });
    if (!response.body) throw new ApiError(500, 'Streaming is not supported by this browser');

    for await (const message of readSse(response.body)) {
      yield JSON.parse(message.data) as AgentEvent;
    }
  },
};
