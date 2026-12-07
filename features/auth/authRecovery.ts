export function isPasswordRecoveryRedirect(url: string): boolean {
  const route = url.split(/[?#]/, 1)[0] ?? '';
  if (!/(?:^|\/)reset-password$/i.test(route)) {
    return false;
  }

  const queryStart = url.indexOf('?');
  const hashStart = url.indexOf('#');
  const query = new URLSearchParams(
    queryStart >= 0
      ? url.slice(queryStart + 1, hashStart >= 0 ? hashStart : undefined)
      : '',
  );
  const fragment = new URLSearchParams(hashStart >= 0 ? url.slice(hashStart + 1) : '');

  return (
    query.has('code') ||
    (query.get('type') === 'recovery' && query.has('token_hash')) ||
    (fragment.get('type') === 'recovery' &&
      fragment.has('access_token') &&
      fragment.has('refresh_token')) ||
    query.has('error') ||
    query.has('error_code') ||
    query.get('flow') === 'password-reset'
  );
}
