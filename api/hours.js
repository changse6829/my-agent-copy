const { send, requireRoute } = require('../lib/http');
const { getHours } = require('../lib/naver');

module.exports = async function handler(req, res) {
  if (!requireRoute(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'GET 요청만 지원해요.' });

  try {
    const hours = await getHours(req.query.sid);
    send(res, 200, { hours });
  } catch (err) {
    send(res, 200, { hours: { state: 'unknown' } });
  }
};