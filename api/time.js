const { send, requireRoute } = require('../lib/http');
const { getMinutes } = require('../lib/odsay');

module.exports = async function handler(req, res) {
  if (!requireRoute(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'GET 요청만 지원해요.' });

  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return send(res, 400, { error: '좌표 값이 올바르지 않아요.' });
  }

  try {
    send(res, 200, await getMinutes(lat, lng));
  } catch (err) {
    send(res, 200, {
      error: err.message,
      fatal: Boolean(err.fatal),
      used: err.used,
      limit: err.limit
    });
  }
};