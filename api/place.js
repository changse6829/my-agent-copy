const { send, requireRoute } = require('../lib/http');
const { getPlace } = require('../lib/naver');

module.exports = async function handler(req, res) {
  if (!requireRoute(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'GET 요청만 지원해요.' });

  try {
    const place = await getPlace(req.query.link);
    send(res, 200, { place });
  } catch (err) {
    send(res, 502, { error: err.message, fatal: true });
  }
};