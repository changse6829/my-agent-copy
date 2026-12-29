const { send, requireRoute, readJson } = require('../lib/http');
const { explain } = require('../lib/solar');

module.exports = async function handler(req, res) {
  if (!requireRoute(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'POST 요청만 지원해요.' });

  try {
    const body = await readJson(req);
    send(res, 200, await explain(body));
  } catch (err) {
    send(res, 502, { error: err.message, fatal: true });
  }
};