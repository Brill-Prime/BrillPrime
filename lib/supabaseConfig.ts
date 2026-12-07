export function normalizeSupabaseUrl(value: string | undefined): string | null {
  const normalized = value
    ?.trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .trim()
    .replace(/\/+$/, '');

  if (!normalized) {
    return null;
  }

  try {
    const url = new URL(normalized);
    const isLocalHttp =
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1');

    if (url.protocol !== 'https:' && !isLocalHttp) {
      return null;
    }

    return url.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function normalizeSupabaseAnonKey(value: string | undefined): string | null {
  const normalized = value?.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  return normalized || null;
}
