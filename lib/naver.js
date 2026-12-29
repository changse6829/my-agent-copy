const { fetchJson, fetchText, PAGE_UA } = require('./http');

const NAVER_SHORT = 'https://naver.me/';
const NAVER_API = 'https://pages.map.naver.com/save-pages/api/maps-bookmark/v3/shares';

function jsonBlock(text, start) {
  const open = text[start];
  if (open !== '[' && open !== '{') return null;
  let depth = 0;
  let inString = false;
  let skip = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (skip) skip = false;
      else if (c === '\\') skip = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function jsonStringAfter(text, key, start = 0) {
  const keyAt = text.indexOf(`"${key}"`, start);
  if (keyAt < 0) return null;
  const colon = text.indexOf(':', keyAt + key.length + 2);
  if (colon < 0) return null;
  const quote = text.indexOf('"', colon + 1);
  if (quote < 0) return null;
  let out = '';
  for (let i = quote + 1; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      const next = text[i + 1] || '';
      out += c + next;
      i++;
      continue;
    }
    if (c === '"') {
      try {
        return JSON.parse('"' + out + '"');
      } catch {
        return null;
      }
    }
    out += c;
  }
  return null;
}

const DAY_INDEX = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };
const DAY_ORDER = ['월', '화', '수', '목', '금', '토', '일'];

function dayIndexes(label) {
  const cleaned = String(label || '').replace(/\(.*?\)/g, '').trim();
  if (cleaned.includes('매일')) return [0, 1, 2, 3, 4, 5, 6];
  if (cleaned.includes('평일')) return [1, 2, 3, 4, 5];
  if (cleaned.includes('주말')) return [0, 6];
  const chars = [...cleaned].filter((ch) => DAY_INDEX[ch] !== undefined);
  if (chars.length === 2 && /[~-]/.test(cleaned)) {
    const start = DAY_ORDER.indexOf(chars[0]);
    const end = DAY_ORDER.indexOf(chars[1]);
    if (start < 0 || end < 0) return chars.map((ch) => DAY_INDEX[ch]).filter((n) => n !== undefined);
    const result = [];
    let i = start;
    while (true) {
      result.push(DAY_INDEX[DAY_ORDER[i]]);
      if (i === end) break;
      i = (i + 1) % 7;
    }
    return result;
  }
  return chars.map((ch) => DAY_INDEX[ch]).filter((n) => n !== undefined);
}

function seoulToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  return { year: Number(get('year')), month: Number(get('month')), day: Number(get('day')) };
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function convertToHours(html) {
  const unknown = { state: 'unknown' };
  const key = '"newBusinessHours":';
  const at = html.indexOf(key);
  if (at < 0) return unknown;
  let start = at + key.length;
  while (start < html.length && /\s/.test(html[start])) start++;
  if (start >= html.length || html[start] !== '[') return unknown;
  const json = jsonBlock(html, start);
  if (!json) return unknown;
  let schedules;
  try {
    schedules = JSON.parse(json);
  } catch {
    return unknown;
  }
  if (!Array.isArray(schedules) || schedules.length === 0) return unknown;

  const today = seoulToday();
  const todayUtc = Date.UTC(today.year, today.month - 1, today.day);
  const merged = [null, null, null, null, null, null, null];
  const dated = {};

  for (const schedule of schedules) {
    if (!schedule || !Array.isArray(schedule.businessHours)) continue;
    const days = [null, null, null, null, null, null, null];
    for (const item of schedule.businessHours) {
      if (!item) continue;
      const label = String(item.day || '');
      const description = String(item.description || '');
      let state = null;
      if (item.businessHours && item.businessHours.start && item.businessHours.end) state = 'open';
      else if (description.includes('휴무')) state = 'closed';
      if (!state) continue;

      const regular = !description || /정기휴무/.test(description);
      const dateMatch = /\((\d{1,2})\/(\d{1,2})\)/.exec(label);
      if (dateMatch) {
        const month = Number(dateMatch[1]);
        const day = Number(dateMatch[2]);
        let date = new Date(Date.UTC(today.year, month - 1, day));
        if (date.getTime() < todayUtc - 86400000) date = new Date(Date.UTC(today.year + 1, month - 1, day));
        const dateKey = date.toISOString().slice(0, 10);
        if (dated[dateKey] !== 'open') dated[dateKey] = state;
        if (!regular) continue;
      }
      for (const idx of dayIndexes(label)) days[idx] = state;
    }
    for (let i = 0; i < 7; i++) {
      if (days[i] === 'open') merged[i] = 'open';
      else if (days[i] === 'closed' && merged[i] !== 'open') merged[i] = 'closed';
    }
  }

  if (!merged.some(Boolean) && Object.keys(dated).length === 0) return unknown;
  return {
    state: 'known',
    days: merged,
    dated,
    fetchedAt: `${today.year}-${pad2(today.month)}-${pad2(today.day)}`
  };
}

async function resolveFolderId(shortId) {
  const url = `${NAVER_SHORT}${shortId}`;
  const res = await fetch(url, {
    headers: { 'user-agent': PAGE_UA, accept: '*/*' },
    redirect: 'manual',
    signal: AbortSignal.timeout(20000)
  });
  const location = res.headers.get('location');
  if (!location) throw new Error('저장 목록 공유 링크가 아니에요.');
  const next = new URL(location, url).toString();
  const match = /\/folder\/([0-9a-f]{32})/.exec(next);
  if (!match) throw new Error('저장 목록 공유 링크가 아니에요.');
  return match[1];
}

async function getPlaces(link) {
  const match = /^https:\/\/naver\.me\/([\w]+)$/.exec(String(link || '').trim());
  if (!match) throw new Error('https://naver.me/ 로 시작하는 공유 링크만 읽어요.');
  const id = await resolveFolderId(match[1]);
  const data = await fetchJson(`${NAVER_API}/${id}/bookmarks?start=0&limit=500`, { retries: 2 });
  if (!data || !Array.isArray(data.bookmarkList)) throw new Error('장소 목록을 읽지 못했어요.');
  return data.bookmarkList
    .filter((place) => place && place.name && place.px && place.py)
    .map((place) => ({
      name: String(place.name),
      address: String(place.address || ''),
      lng: Number(place.px),
      lat: Number(place.py),
      sid: String(place.sid || '')
    }))
    .filter((place) => Number.isFinite(place.lng) && Number.isFinite(place.lat));
}

async function getPlaceSid(link) {
  let uri;
  try {
    uri = new URL(String(link || '').trim());
  } catch {
    throw new Error('https:// 로 시작하는 네이버 지도 장소 링크를 넣어 주세요.');
  }
  if (uri.protocol !== 'https:') throw new Error('https:// 로 시작하는 네이버 지도 장소 링크를 넣어 주세요.');

  let host = uri.hostname.toLowerCase();
  for (let hop = 0; hop < 3 && host === 'naver.me'; hop++) {
    const res = await fetch(uri, {
      headers: { 'user-agent': PAGE_UA, accept: '*/*' },
      redirect: 'manual',
      signal: AbortSignal.timeout(20000)
    });
    const location = res.headers.get('location');
    if (!location) throw new Error('링크가 가리키는 곳을 찾지 못했어요.');
    uri = new URL(location, uri);
    host = uri.hostname.toLowerCase();
  }
  if (uri.pathname.includes('/folder/')) throw new Error('저장 목록 공유 링크예요. 위쪽 "네이버 지도 공유 링크 붙여넣기" 칸에 넣어 주세요.');
  if (host !== 'naver.me' && !/(^|\.)naver\.com$/.test(host)) {
    throw new Error('네이버 지도 장소 링크(naver.me 또는 map.naver.com)만 읽어요.');
  }
  const match = /\/(\d{5,20})(?:\/|$)/.exec(uri.pathname);
  if (!match) throw new Error('장소 링크가 아니에요. 장소 하나의 "공유" 링크를 넣어 주세요.');
  return match[1];
}

async function getPlace(link) {
  const sid = await getPlaceSid(link);
  const html = await fetchText(`https://m.place.naver.com/place/${sid}/home`, { retries: 1 });
  const markerAt = html.indexOf(`"PlaceDetailBase:${sid}":`);
  if (markerAt < 0) throw new Error('장소 정보를 찾지 못했어요. 이름과 주소를 직접 넣어 주세요.');

  const name = jsonStringAfter(html, 'name', markerAt);
  if (!name) throw new Error('장소 정보를 찾지 못했어요. 이름과 주소를 직접 넣어 주세요.');
  const address = jsonStringAfter(html, 'roadAddress', markerAt) || jsonStringAfter(html, 'address', markerAt);

  let lng = null;
  let lat = null;
  const coordAt = html.indexOf('"coordinate"', markerAt);
  if (coordAt >= 0) {
    const brace = html.indexOf('{', coordAt + '"coordinate"'.length);
    if (brace >= 0) {
      const block = jsonBlock(html, brace);
      if (block) {
        try {
          const value = JSON.parse(block);
          if (value && value.x != null && value.y != null) {
            lng = Number(value.x);
            lat = Number(value.y);
          }
        } catch {
          const x = jsonStringAfter(block, 'x');
          const y = jsonStringAfter(block, 'y');
          if (x != null && y != null) {
            lng = Number(x);
            lat = Number(y);
          }
        }
      }
    }
  }

  if (!address || !Number.isFinite(lng) || !Number.isFinite(lat)) {
    throw new Error('주소나 좌표를 찾지 못했어요. 이름과 주소를 직접 넣어 주세요.');
  }
  return { name, address, lng, lat, sid };
}

async function getHours(sid) {
  const value = String(sid || '');
  if (!/^\d{1,20}$/.test(value)) return { state: 'unknown' };
  try {
    const html = await fetchText(`https://m.place.naver.com/place/${value}/home`, { retries: 1 });
    await new Promise((resolve) => setTimeout(resolve, 300));
    return convertToHours(html);
  } catch {
    return { state: 'unknown' };
  }
}

module.exports = {
  getPlaces,
  getPlace,
  getHours,
  __internal: { jsonBlock, jsonStringAfter, dayIndexes, convertToHours, getPlaceSid }
};