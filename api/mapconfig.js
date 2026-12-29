const { send, requireRoute } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (!requireRoute(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'GET 요청만 지원해요.' });

  send(res, 200, { clientId: process.env.NAVER_MAP_CLIENT_ID || '' });
};