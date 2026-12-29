const PAGE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1';
const JSON_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function send(res, status, body) {
  res.status(status).setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

function requireRoute(req, res) {
  if (req.headers['x-route'] !== '1') {
    send(res, 403, { error: '허용되지 않은 요청이에요.' });
    return false;
  }
  return true;
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('요청 본문을 읽지 못했어요.');
  }
}

async function fetchText(url, { retries = 2, headers = {} } = {}) {
  let lastError;
  for (let i = 1; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: {
          'user-agent': PAGE_UA,
          'accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
          'accept-language': 'ko-KR,ko;q=0.9,en;q=0.8',
          ...headers
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(20000)
      });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return await res.text();
    } catch (err) {
      lastError = err;
      if (err.status && err.status >= 400 && err.status < 500 && err.status !== 429) throw err;
      if (i < retries) await new Promise(resolve => setTimeout(resolve, i * 300));
    }
  }
  throw lastError || new Error('외부 페이지에서 응답을 받지 못했어요.');
}

async function fetchJson(url, { retries = 3, headers = {} } = {}) {
  let lastError;
  for (let i = 1; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: {
          'user-agent': JSON_UA,
          accept: 'application/json',
          ...headers
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(20000)
      });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return await res.json();
    } catch (err) {
      lastError = err;
      if (err.status && err.status >= 400 && err.status < 500 && err.status !== 429) throw err;
      if (i < retries) await new Promise(resolve => setTimeout(resolve, i * 300));
    }
  }
  throw lastError || new Error('외부 서버에서 응답을 받지 못했어요.');
}

module.exports = { send, requireRoute, readJson, fetchText, fetchJson, PAGE_UA, JSON_UA };