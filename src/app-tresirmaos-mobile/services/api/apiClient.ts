import { getCache, setCache } from '../cache/cacheService';
import { getNetworkStatus } from '../cache/networkMonitor';
import { enqueue } from '../cache/syncQueue';
import { getSecureItem, removeSecureItem, setSecureItem } from './secureStorage';

const BASE_URL = (process.env.EXPO_PUBLIC_AZURE_API_URL || '').trim().replace(/\/$/, '');
const TOKEN_KEY = 'tresirmaos_token';

let memoryToken: string | null = null;

export const getStoredToken = async (): Promise<string | null> => {
  if (memoryToken) {
    return memoryToken;
  }
  try {
    const token = await getSecureItem(TOKEN_KEY);
    memoryToken = token;
    return token;
  } catch {
    return null;
  }
};

export const storeToken = async (token: string): Promise<void> => {
  memoryToken = token;
  await setSecureItem(TOKEN_KEY, token);
};

export const clearToken = async (): Promise<void> => {
  memoryToken = null;
  await removeSecureItem(TOKEN_KEY);
};

function isNetworkError(error: any): boolean {
  if (!error) return false;
  const msg = error.message?.toLowerCase() || '';
  return (
    error.name === 'AbortError' ||
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('load failed') ||
    msg.includes('aborted') ||
    msg.includes('canceled') ||
    msg.includes('cancelled') ||
    msg.includes('timeout') ||
    !getNetworkStatus()
  );
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: any;
    skipAuth?: boolean;
    timeoutMs?: number;
    cacheKey?: string;
    offlineDescricao?: string;
  } = {}
): Promise<T> {
  const { method = 'GET', body, skipAuth = false, timeoutMs = 15000, cacheKey, offlineDescricao } = options;

  const headers: Record<string, string> = {
    'Accept': 'application/json',
  };

  if (!skipAuth) {
    const token = await getStoredToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  const fetchOptions: RequestInit = {
    method,
    headers,
    signal: controller.signal,
  };

  if (body && method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(body);
  }

  const url = `${BASE_URL}${endpoint}`;

  try {
    const response = await fetch(url, fetchOptions);
    clearTimeout(timeoutId);

    if (!response.ok) {
      if (response.status === 401) {
        await clearToken();
        throw new Error('Sessão expirada. Faça login novamente.');
      }
      if (response.status === 403) {
        throw new Error('Acesso negado. Permissão insuficiente.');
      }

      let errorMessage = `Erro HTTP ${response.status}`;
      try {
        const textBody = await response.text();
        try {
          const errorBody = JSON.parse(textBody);
          if (errorBody.message) errorMessage = errorBody.message;
          if (errorBody.error) errorMessage = errorBody.error;
        } catch {
          if (textBody && textBody.trim() !== '') {
            errorMessage = textBody;
          }
        }
      } catch {
        // Falha ao ler corpo
      }
      throw new Error(errorMessage);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const data = await response.json();

    if (cacheKey && method === 'GET') {
      await setCache(cacheKey, data);
    }

    return data;
  } catch (error: any) {
    clearTimeout(timeoutId);
    console.log('[ERRO API]', { url, name: error?.name, msg: error?.message, online: getNetworkStatus() });

    if (isNetworkError(error)) {
      if (method === 'GET' && cacheKey) {
        const cached = await getCache<T>(cacheKey);
        if (cached.isCached && cached.data !== null) {
          if (cached.isExpired) {
            console.warn(`[Offline] Cache expirado (>3h) para "${cacheKey}", usando mesmo assim.`);
          } else {
            console.log(`[Offline] Usando cache local para "${cacheKey}".`);
          }
          return cached.data;
        }
      }

      if (method !== 'GET' && offlineDescricao) {
        await enqueue(endpoint, method, body, offlineDescricao);
        const offlineError = new Error(`Offline: "${offlineDescricao}" salvo para sincronização.`);
        (offlineError as any).isOfflineQueued = true;
        throw offlineError;
      }

      throw new Error('Sem conexão com o servidor. Verifique sua rede.');
    }

    if (error.name === 'AbortError' || error.message?.includes('aborted') || error.message?.includes('canceled')) {
      throw new Error(`Tempo limite de requisição excedido (${timeoutMs / 1000}s).`);
    }
    throw error;
  }
}