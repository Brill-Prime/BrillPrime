import { handleRequest } from './index.ts';

Deno.test('OPTIONS requests return the CORS preflight response', async () => {
  const response = await handleRequest(
    new Request('https://example.test/complete-signup', { method: 'OPTIONS' }),
  );

  if (response.status !== 200) {
    throw new Error(`Expected status 200, got ${response.status}`);
  }
  if (response.headers.get('Access-Control-Allow-Methods') !== 'POST, OPTIONS') {
    throw new Error('Expected the supported CORS methods to be returned.');
  }
});

Deno.test('rejects methods other than POST', async () => {
  const response = await handleRequest(
    new Request('https://example.test/complete-signup', { method: 'GET' }),
  );

  if (response.status !== 405) {
    throw new Error(`Expected status 405, got ${response.status}`);
  }
});

Deno.test('requires an authenticated bearer token', async () => {
  const response = await handleRequest(
    new Request('https://example.test/complete-signup', {
      method: 'POST',
      body: JSON.stringify({ role: 'consumer' }),
    }),
  );

  if (response.status !== 401) {
    throw new Error(`Expected status 401, got ${response.status}`);
  }
});

Deno.test('rejects malformed JSON', async () => {
  const response = await handleRequest(
    new Request('https://example.test/complete-signup', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token' },
      body: '{',
    }),
  );

  if (response.status !== 400) {
    throw new Error(`Expected status 400, got ${response.status}`);
  }
});

Deno.test('rejects unsupported roles', async () => {
  const response = await handleRequest(
    new Request('https://example.test/complete-signup', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token' },
      body: JSON.stringify({ role: 'admin' }),
    }),
  );

  if (response.status !== 400) {
    throw new Error(`Expected status 400, got ${response.status}`);
  }
});
