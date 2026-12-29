const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ODAY_API_KEY = 'test-odsay-key';
process.env.HOME_LAT = '37.5000';
process.env.HOME_LNG = '127.0000';
process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
process.env.SOLAR_API_KEY = 'test-solar-key';
process.env.NAVER_MAP_CLIENT_ID = 'map-test';

const timeHandler = require('../api/time');
const explainHandler = require('../api/explain');
const mapconfigHandler = require('../api/mapconfig');

const originalFetch = global.fetch;

function mockFetch(handler) {
  global.fetch = async (url, options) => handler(String(url), options);
}

function mockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
      return this;
    },
    end(body) {
      this.body = body;
      return this;
    }
  };
  return res;
}

test.after(() => {
  global.fetch = originalFetch;
});

test('/api/time이 ODsay 결과를 돌려줘요', async () => {
  mockFetch(async (url) => {
    if (url.includes('/get/')) return { ok: true, json: async () => ({ result: 0 }) };
    if (url.includes('/incr/')) return { ok: true, json: async () => ({ result: 1 }) };
    if (url.includes('/expire/')) return { ok: true, json: async () => ({ result: 1 }) };
    if (url.includes('api.odsay.com')) {
      return {
        ok: true,
        json: async () => ({ result: { path: [{ pathType: 2, info: { totalTime: 24 } }] } })
      };
    }
    throw new Error(`unexpected url: ${url}`);
  });

  const res = mockRes();
  await timeHandler(
    { method: 'GET', headers: { 'x-route': '1' }, query: { lat: '37.1', lng: '127.1' } },
    res
  );
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.minutes, 24);
  assert.equal(body.mode, '버스');
  assert.equal(body.used, 1);
});

test('/api/explain이 Solar 결과를 돌려줘요', async () => {
  mockFetch(async (url) => {
    if (url.includes('api.upstage.ai')) {
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: '테스트 설명' } }] })
      };
    }
    throw new Error(`unexpected url: ${url}`);
  });

  const res = mockRes();
  await explainHandler(
    {
      method: 'POST',
      headers: { 'x-route': '1' },
      body: {
        date: '2026-12-26',
        departure: '집',
        stops: [
          {
            order: 1,
            category: '식당',
            name: '테스트 식당',
            address: '서울',
            mode: '버스',
            minutes: 18,
            distanceKm: 2.1,
            rule: '1시간 이내',
            passed: true,
            hours: 'unknown'
          }
        ],
        criteria: [{ name: '첫 구간 1시간 이내', status: '통과', basis: '18분' }]
      }
    },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).text, '테스트 설명');
});

test('/api/mapconfig가 Client ID를 돌려줘요', async () => {
  const res = mockRes();
  await mapconfigHandler({ method: 'GET', headers: { 'x-route': '1' }, query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).clientId, 'map-test');
});