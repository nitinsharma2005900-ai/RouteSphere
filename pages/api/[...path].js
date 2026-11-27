const app = require('../../server/index');
export const config = { api: { bodyParser: false, responseLimit: '4mb', externalResolver: true }, maxDuration: 60 };
export default function handler(req, res) {
  return new Promise((resolve, reject) => {
    res.once('finish', resolve);
    res.once('error', reject);
    app(req, res, reject);
  });
}
