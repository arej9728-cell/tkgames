import { createHmac } from 'node:crypto';

const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
const SESSION_MS = 60 * 60 * 1000;
const MAX_BODY_BYTES = 8192;
const GAME_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function reply(body, status, headers = {}) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
}

async function readCode(request) {
  if (!request.body) return null;

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let json = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      json += decoder.decode(value, { stream: true });
    }

    const { code } = JSON.parse(json + decoder.decode());
    return typeof code === 'string' && code.trim() ? code : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function login(request) {
  if (request.method !== 'POST') {
    return reply({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  }

  const game = new URL(request.url).searchParams.get('game');
  if (!game || game.length > 64 || !GAME_SLUG.test(game)) {
    return reply({ error: 'invalid_game' }, 400);
  }

  const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    return reply({ error: 'unsupported_content_type' }, 415);
  }

  const code = await readCode(request);
  if (!code) return reply({ error: 'invalid_code' }, 400);

  const prefix = 'TIKTOK_' + game.toUpperCase().replaceAll('-', '_');
  const clientKey = process.env[prefix + '_CLIENT_KEY'];
  const clientSecret = process.env[prefix + '_CLIENT_SECRET'];
  const sessionSecret = process.env[prefix + '_SESSION_SECRET'];

  if (!clientKey || !clientSecret || !sessionSecret || sessionSecret.length < 32) {
    return reply({ error: 'game_unavailable' }, 503);
  }

  let upstream;
  let result;

  try {
    upstream = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Cache-Control': 'no-cache',
      },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        code,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    result = await upstream.json();
  } catch {
    return reply({ error: 'tiktok_unavailable' }, 502);
  }

  if (result?.error === 'invalid_grant') {
    return reply({ error: 'code_rejected' }, 401);
  }
  if (!upstream.ok || result?.error || typeof result?.open_id !== 'string' || !result.open_id.trim()) {
    return reply({ error: 'exchange_failed' }, 502);
  }

  const openId = result.open_id;
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt * 1000 + SESSION_MS;
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    iss: 'tkgames',
    aud: game,
    sub: openId,
    iat: issuedAt,
    exp: expiresAt / 1000,
  })).toString('base64url');
  const unsigned = header + '.' + payload;
  const signature = createHmac('sha256', sessionSecret).update(unsigned).digest('base64url');

  return reply({ open_id: openId, sessionToken: unsigned + '.' + signature, expiresAt }, 200);
}

export default { fetch: login };
