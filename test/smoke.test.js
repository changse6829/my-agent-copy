const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ODAY_API_KEY = 'test-odsay-key';
process.env.HOME_LAT = '37.5000';
process.env.HOME_LNG = '127.0000';
process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
process.env.SOLAR_API_KEY = 'test-solar-key';

const { getPlaces, getPlace, __internal } = require('../lib/naver');
const { getMinutes } = require('../lib/odsay');
const { explain } = require('../lib/solar');

const originalFetch = global.fetch;

function mockFetch(handler) {
  global.fetch = async (url, options) => handler(String(url), options);
}

test.after(() => {
  global.fetch = originalFetch;
});

test('네이버 공유 링크에서 장소 목록을 읽어요', async () => {
  mockFetch(async (url) => {
    if (url.startsWith('https://naver.me/')) {
      return {
        ok: true,
        headers: { get: (name) => (name.toLowerCase() === 'location' ? 'https://map.naver.com/folder/abcdef0123456789abcdef0123456789' : null) }
      };
    }
    if (url.includes('/bookmarks')) {
      return {
        ok: true,
        json: async () => ({
          bookmarkList: [
            { name: '성수 카페', address: '서울 성동구', px: '127.0', py: '37.0', sid: 'sid-1' },
            { name: '누락', address: '', px: '', py: '' }
          ]
        })
      };
    }
    throw new Error(`unexpected url: ${url}`);
  });

  const places = await getPlaces('https://naver.me/abc');
  assert.equal(places.length, 1);
  assert.equal(places[0].name, '성수 카페');
  assert.equal(places[0].lng, 127);
  assert.equal(places[0].lat, 37);
  assert.equal(places[0].sid, 'sid-1');
});

test('네이버 장소 링크에서 이름·주소·좌표를 읽어요', async () => {
  const html = `
    "PlaceDetailBase:123456789": { "name": "테스트 카페" }
    "roadAddress": "서울시 테스트구 테스트로 1"
    "coordinate": { "x": "127.0", "y": "37.0" }
  `;
  mockFetch(async (url) => {
    if (url.includes('m.place.naver.com/place/123456789/home')) {
      return { ok: true, text: async () => html };
    }
    throw new Error(`unexpected url: ${url}`);
  });

  const place = await getPlace('https://map.naver.com/p/entry/place/123456789');
  assert.equal(place.name, '테스트 카페');
  assert.equal(place.address, '서울시 테스트구 테스트로 1');
  assert.equal(place.lng, 127);
  assert.equal(place.lat, 37);
  assert.equal(place.sid, '123456789');
});

test('영업 요일 정보를 요일별·날짜별로 만들어요', () => {
  const html = '"newBusinessHours": [{"businessHours": ['
    + '{"day":"월","description":"","businessHours":{"start":"09:00","end":"18:00"}},'
    + '{"day":"일","description":"휴무","businessHours":null}]}]';
  const hours = __internal.convertToHours(html);
  assert.equal(hours.state, 'known');
  assert.equal(hours.days[1], 'open');
  assert.equal(hours.days[0], 'closed');
  assert.equal(hours.days[2], null);
});

test('ODsay 시간을 조회하고 사용량을 1회 올려요', async () => {
  mockFetch(async (url) => {
    if (url.includes('/get/')) return { ok: true, json: async () => ({ result: 0 }) };
    if (url.includes('/incr/')) return { ok: true, json: async () => ({ result: 1 }) };
    if (url.includes('/expire/')) return { ok: true, json: async () => ({ result: 1 }) };
    if (url.includes('api.odsay.com')) {
      return {
        ok: true,
        json: async () => ({ result: { path: [{ pathType: 1, info: { totalTime: 18 } }] } })
      };
    }
    throw new Error(`unexpected url: ${url}`);
  });

  const result = await getMinutes(37.1, 127.1);
  assert.equal(result.minutes, 18);
  assert.equal(result.mode, '지하철');
  assert.equal(result.used, 1);
  assert.equal(result.limit, 30);
});

test('Solar 설명으로 2~3문장 텍스트를 받아요', async () => {
  mockFetch(async (url) => {
    if (url.includes('api.upstage.ai')) {
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: '이 동선은 식당과 카페가 가깝고 이동이 편해요.' } }] })
      };
    }
    throw new Error(`unexpected url: ${url}`);
  });

  const result = await explain({
    date: '2026-12-26',
    departure: '집',
    stops: [
      { order: 1, category: '식당', name: '테스트 식당', address: '서울', mode: '버스', minutes: 18, distanceKm: 2.1, rule: '1시간 이내', passed: true, hours: 'unknown' }
    ],
    criteria: [{ name: '첫 구간 1시간 이내', status: '통과', basis: '18분' }]
  });
  assert.equal(result.text, '이 동선은 식당과 카페가 가깝고 이동이 편해요.');
});