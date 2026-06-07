// API connectivity diagnostic — run: node server/scripts/diag.js
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });
const axios = require('axios');
const https = require('https');
const tls = require('tls');

const AF = process.env.API_FOOTBALL_KEY;
const BDL = process.env.BALLDONTLIE_KEY;

function line() { console.log('-'.repeat(60)); }

async function test(label, fn) {
  process.stdout.write(`\n[${label}]\n`);
  try {
    const r = await fn();
    console.log('  RESULT:', r);
  } catch (e) {
    console.log('  ERROR :', e.code || '', e.message);
    if (e.response) console.log('  HTTP  :', e.response.status, JSON.stringify(e.response.data).slice(0, 300));
  }
}

(async () => {
  line();
  console.log('Node:', process.version);
  console.log('API_FOOTBALL_KEY:', AF ? `${AF.slice(0, 6)}... (${AF.length} chars)` : 'MISSING');
  console.log('BALLDONTLIE_KEY :', BDL ? `${BDL.slice(0, 8)}... (${BDL.length} chars)` : 'MISSING');
  console.log('Bundled root CAs:', tls.rootCertificates.length);
  line();

  // 1. plain DNS/TLS reachability to api-sports
  await test('TLS handshake -> v3.football.api-sports.io', () => new Promise((res, rej) => {
    const socket = tls.connect(443, 'v3.football.api-sports.io', { servername: 'v3.football.api-sports.io' }, () => {
      const ok = socket.authorized;
      const err = socket.authorizationError;
      socket.end();
      res(`authorized=${ok}${err ? ' authError=' + err : ''}`);
    });
    socket.on('error', rej);
    socket.setTimeout(10000, () => { socket.destroy(); rej(new Error('timeout')); });
  }));

  // 2. API-Football call WITH normal verification
  await test('API-Football status (verified TLS)', async () => {
    const { data } = await axios.get('https://v3.football.api-sports.io/status', {
      headers: { 'x-apisports-key': AF }, timeout: 15000,
    });
    return JSON.stringify(data).slice(0, 300);
  });

  // 3. API-Football call WITHOUT verification (isolate cert vs key)
  await test('API-Football status (TLS verify OFF)', async () => {
    const { data } = await axios.get('https://v3.football.api-sports.io/status', {
      headers: { 'x-apisports-key': AF },
      httpsAgent: new https.Agent({ rejectUnauthorized: false }),
      timeout: 15000,
    });
    return JSON.stringify(data).slice(0, 300);
  });

  // 4. BALLDONTLIE
  await test('BALLDONTLIE players', async () => {
    const { data } = await axios.get('https://api.balldontlie.io/fifa/worldcup/v1/players', {
      params: { per_page: 1 },
      headers: { Authorization: BDL },
      httpsAgent: new https.Agent({ rejectUnauthorized: false }),
      timeout: 15000,
    });
    return JSON.stringify(data).slice(0, 200);
  });

  line();
  console.log('done.');
})();
