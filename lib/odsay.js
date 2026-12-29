const { fetchJson } = require('./http');
const { getHome } = require('./home');
const { addUsage, getUsage, DAILY_LIMIT, STOP_AT } = require('./usage');

const ODSAY_API = 'https://api.odsay.com/v1/api/searchPubTransPathT';

function quotaError(count) {
  const error = new Error(`오늘 ODsay 조회를 ${count}회 써서 멈췄어요(하루 한도 ${DAILY_LIMIT}회). 내일 다시 해 주세요.`);
  error.fatal = true;
  return error;
}

function withUsage(error, used) {
  error.used = used;
  error.limit = DAILY_LIMIT;
  return error;
}

async function getMinutes(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error('좌표 값이 올바르지 않아요.');
  if (!process.env.ODAY_API_KEY) throw new Error('ODAY_API_KEY를 설정해 주세요.');

  const home = await getHome();
  const before = await getUsage();
  if (before.count >= STOP_AT) throw quotaError(before.count);

  const used = await addUsage();
  const query = new URLSearchParams({
    SX: String(home.lng),
    SY: String(home.lat),
    EX: String(lng),
    EY: String(lat),
    apiKey: process.env.ODAY_API_KEY
  });

  let data;
  try {
    data = await fetchJson(`${ODSAY_API}?${query.toString()}`, { retries: 2 });
  } catch {
    throw withUsage(new Error('ODsay 응답을 받지 못했어요. 잠시 뒤 다시 시도해 주세요.'), used);
  }

  if (data.error) {
    const item = Array.isArray(data.error) ? data.error[0] : data.error;
    const code = String(item.code ?? '');
    const message = `${item.message || ''}${item.msg || ''}`.trim();
    if (code === '-98') {
      const dy = (lat - home.lat) * 111.0;
      const dx = (lng - home.lng) * 111.0 * Math.cos((home.lat * Math.PI) / 180);
      return {
        minutes: Math.max(1, Math.ceil((Math.sqrt(dx * dx + dy * dy) / 4) * 60)),
        mode: '도보',
        used,
        limit: DAILY_LIMIT
      };
    }
    const perPlace = ['-99', '3', '4', '5', '6'].includes(code);
    throw withUsage(new Error(`ODsay 오류 ${code}: ${message}`), used, perPlace);
  }

  const path = Array.isArray(data.result?.path) ? data.result.path[0] : null;
  if (!path) {
    throw withUsage(new Error('ODsay에 대중교통 경로가 없어요.'), used, false);
  }

  const mode = ({ 1: '지하철', 2: '버스', 3: '지하철+버스' }[Number(path.pathType)]) || '대중교통';
  return {
    minutes: Number(path.info.totalTime),
    mode,
    used,
    limit: DAILY_LIMIT
  };
}

module.exports = { getMinutes, STOP_AT };