const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface AuthResponse {
  user: {
    id: string;
    email: string;
    default_currency: string;
  };
  access_token: string;
  refresh_token: string;
}

async function postJson<T>(path: string, body: unknown, accessToken?: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error ?? `Request failed (${res.status})`);
    }
    return data as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function apiRegister(
  email: string,
  password: string,
  defaultCurrency: string
): Promise<AuthResponse> {
  return postJson<AuthResponse>('/api/v1/auth/register', {
    email,
    password,
    default_currency: defaultCurrency,
  });
}

export async function apiLogin(email: string, password: string): Promise<AuthResponse> {
  return postJson<AuthResponse>('/api/v1/auth/login', { email, password });
}

export async function apiOAuthExchange(payload: {
  provider: 'google' | 'apple';
  id_token: string;
  email: string;
  default_currency: string;
}): Promise<AuthResponse> {
  return postJson<AuthResponse>('/api/v1/auth/oauth', payload);
}

export async function apiRefreshToken(
  refreshToken: string
): Promise<{ access_token: string; refresh_token: string }> {
  return postJson('/api/v1/auth/refresh', { refresh_token: refreshToken });
}

export async function apiSyncPush(
  accessToken: string,
  payload: unknown
): Promise<{ synced_at: string }> {
  return postJson('/api/v1/sync/push', payload, accessToken);
}
