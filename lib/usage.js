const DAILY_LIMIT = Number(process.env.ODAY_DAILY_LIMIT || 30);
const STOP_AT = Number(process.env.ODAY_STOP_AT || 28);

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

async function redisFetch(path, options = {}) {
  const config = redisConfig();
  if (!config) throw new Error('사용량 저장소(Upstash Redis 또는 Vercel KV)가 설정되지 않았어요.');
  const res = await fetch(`${config.url}${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${config.token}`,
      'content-type': 'application/json',
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || '사용량 저장소에 접속하지 못했어요.');
  return data.result;
}

function todayKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
}

async function getUsage() {
  const key = `odsay:usage:${todayKey()}`;
  const value = await redisFetch(`/get/${encodeURIComponent(key)}`);
  return { date: todayKey(), count: Number(value || 0) };
}

async function addUsage() {
  const key = `odsay:usage:${todayKey()}`;
  const count = Number(await redisFetch(`/incr/${encodeURIComponent(key)}`));
  if (count > STOP_AT) {
    await redisFetch(`/decr/${encodeURIComponent(key)}`).catch(() => {});
    const error = new Error(`오늘 ODsay 조회를 ${count}회 써서 멈췄어요(하루 한도 ${DAILY_LIMIT}회). 내일 다시 해 주세요.`);
    error.fatal = true;
    throw error;
  }
  if (count === 1) await redisFetch(`/expire/${encodeURIComponent(key)}/172800`).catch(() => {});
  return count;
}

module.exports = { DAILY_LIMIT, STOP_AT, getUsage, addUsage };