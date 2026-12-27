import { getAuthToken } from './firebase';

export class ApiRequestError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Fetches a JSON API endpoint safely:
 * - Always inspects Content-Type before parsing JSON.
 * - Never throws raw "Unexpected token '<'" syntax errors when HTML is returned.
 * - Surfaces clear HTTP and backend error messages.
 */
export async function safeFetchJson<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    includeAuth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, includeAuth = true } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'VEXORA',
  };

  if (includeAuth) {
    try {
      const token = await getAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // Allow HttpOnly session cookie fallback if available
    }
  }

  let serializedBody: string | undefined;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    serializedBody = JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      credentials: 'include',
      body: serializedBody,
    });
  } catch (networkErr) {
    throw new ApiRequestError(
      networkErr instanceof Error
        ? `Network error while contacting server: ${networkErr.message}`
        : 'Unable to reach the server. Please check your connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text();
  const looksLikeHtml = /^\s*<!doctype|^\s*<html/i.test(rawText);

  if (!contentType.includes('application/json') || looksLikeHtml) {
    if (res.status === 401) {
      throw new ApiRequestError('Your session expired. Please unlock VEXORA again.', 401, 'UNAUTHORIZED');
    }
    if (res.status === 404) {
      throw new ApiRequestError(
        `AI API endpoint was not found (${url}). Restart the server or check backend routing.`,
        404,
        'ENDPOINT_NOT_FOUND'
      );
    }
    if (looksLikeHtml) {
      throw new ApiRequestError(
        `Server returned an HTML page instead of JSON (HTTP ${res.status}). The backend API route may be unavailable or restarting.`,
        res.status || 502,
        'HTML_RESPONSE'
      );
    }
    throw new ApiRequestError(
      `Unexpected response format from server (HTTP ${res.status}). Please retry in a moment.`,
      res.status || 502,
      'INVALID_CONTENT_TYPE'
    );
  }

  let parsed: unknown;
  try {
    parsed = rawText ? JSON.parse(rawText) : {};
  } catch {
    throw new ApiRequestError(
      `Received invalid JSON from server (HTTP ${res.status}). Please try again.`,
      res.status || 502,
      'INVALID_JSON'
    );
  }

  if (!res.ok) {
    const errObj = (parsed && typeof parsed === 'object' ? parsed : {}) as {
      error?: string;
      message?: string;
      code?: string;
    };
    const msg =
      errObj.error ||
      errObj.message ||
      `Request failed with status HTTP ${res.status}.`;
    throw new ApiRequestError(msg, res.status, errObj.code);
  }

  return parsed as T;
}
