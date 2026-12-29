const { send, requireRoute } = require('../lib/http');
const { getHome } = require('../lib/home');
const { getUsage, DAILY_LIMIT } = require('../lib/usage');

module.exports = async function handler(req, res) {
  if (!requireRoute(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'GET 요청만 지원해요.' });

  try {
    const home = await getHome();
    const usage = await getUsage();
    send(res, 200, {
      lat: home.lat,
      lng: home.lng,
      used: usage.count,
      limit: DAILY_LIMIT
    });
  } catch (err) {
    send(res, 200, { error: err.message, fatal: Boolean(err.fatal) });
  }
};