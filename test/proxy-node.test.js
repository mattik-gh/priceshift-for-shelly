/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Hintaproxyn Node.js-ajoympäristön (proxy/node-run.js) testit: sama skripti oikealla kellolla ja HTTP-palvelimella,
 * Nord Poolin haku korvattu testivastauksella
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { start, args, deviceId } = require('../proxy/node-run');
const { nordpoolJson, dayStart, tzOffset } = require('./sim/nordpool');

const fs = require('node:fs');
const { variant } = require('../after-build');
const CODE = variant(fs.readFileSync(path.join(__dirname, '..', 'src', 'proxy', 'proxy.js'), 'utf8'), 'nordpool');

/** CET-päivä tekstinä annetulle hetkelle */
const cetDate = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date(ms));

/** Odottaa, kunnes ehto täyttyy (enintään 3 s) */
async function until(fn) {
  for (let i = 0; i < 60; i++) {
    if (await fn()) {
      return;
    }
    await new Promise(r => setTimeout(r, 50));
  }
  throw new Error('aikakatkaisu');
}

/** v11: proxyn avain (Node.js:llä annetaan, PROXY_KEY) ja pyyntö sen kanssa kuten pääskripti */
const KEY = 'abcd-efgh-ijkm';
const get = (px, url) => fetch(url, { headers: { Authorization: 'Bearer ' + KEY } });

describe('hintaproxy Node.js:llä', () => {
  test('hakee tämän päivän hinnat ja vastaa HTTP:llä kuten Shellyssä', async () => {
    const urls = [];
    const fakeFetch = async (url, init) => {
      urls.push([url, init.headers]);
      const date = new URL(url).searchParams.get('date');
      return new Response(nordpoolJson(date, 'SE3'), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } });
    };
    const px = await start({ config: { area: 'SE3', key: KEY }, port: 0, host: '127.0.0.1', code: CODE, fetch: fakeFetch, log: () => { } });

    try {
      const base = `http://127.0.0.1:${px.port}/prices`;
      await until(async () => (await (await get(px, `${base}?r=s`)).json()).days.length >= 1);

      const today = cetDate(Date.now());
      assert.match(urls[0][0], new RegExp(`DayAheadPriceIndices\\?.*resolutionInMinutes=15&indexNames=SE3&date=${today}$`));
      assert.equal(urls[0][1].Accept, '*/*');
      assert.equal(urls[0][1]['User-Agent'], `priceshift/${CODE.match(/let VERSION = "([^"]+)"/)[1]} (Node.js)`);
      assert.match(urls[0][1]['User-Agent'], /^priceshift\/11\.\d+\.\d+ \(Node\.js\)$/);

      const st = dayStart(today, 'Europe/Berlin');
      const h = tzOffset(st, 'Europe/Berlin') / 3600;
      const res = await get(px, `${base}?fields=px&f=csv&start=${today}T00:00:00%2b0${h}:00&end=${today}T23:59:59%2b0${h}:00`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('content-type'), 'application/octet-stream');
      const lines = (await res.text()).trim().split('\n');
      assert.equal(lines[0], '"Timestamp (UTC)";"Date (local)";"NPS SE3"');
      assert.equal(lines[1].split(';')[0], `"${st}"`);
      assert.ok(lines.length >= 93, `rivejä ${lines.length}`);

      //Oletusmuoto JSON (Eleringin muoto)
      const js = await get(px, `${base}?start=${today}T00:00:00%2b0${h}:00&end=${today}T23:59:59%2b0${h}:00`);
      assert.equal(js.status, 200);
      assert.equal(js.headers.get('content-type'), 'application/json');
      const data = (await js.json()).data.se3;
      assert.equal(data.length, lines.length - 1);
      assert.equal(data[0].timestamp, st);

      assert.equal((await get(px, `http://127.0.0.1:${px.port}/muu`)).status, 404);
      assert.equal((await get(px, `${base}?start=x`)).status, 400);
    } finally {
      px.stop();
    }
  });

  test('haun virhe ei kaada ajoa', async () => {
    const px = await start({
      config: { area: 'SE3', key: KEY }, port: 0, host: '127.0.0.1', code: CODE, log: () => { },
      fetch: async () => { throw new Error('ei verkkoa'); }
    });
    try {
      const base = `http://127.0.0.1:${px.port}/prices`;
      await until(async () => (await (await get(px, `${base}?r=s`)).json()).errTot >= 1);
      const st = await (await get(px, `${base}?r=s`)).json();
      assert.match(st.errMsg, /ei verkkoa/);
      assert.equal(st.busy, false);
    } finally {
      px.stop();
    }
  });

  test('avain (v11): tarvitaan kaikkiin pyyntöihin, otsakkeessa tai osoitteessa; --key false = ei avainta', async () => {
    const fakeFetch = async (url) => new Response(nordpoolJson(new URL(url).searchParams.get('date'), 'SE3'),
      { status: 200, headers: { 'content-type': 'application/json' } });
    let px = await start({ config: { area: 'SE3', key: KEY }, port: 0, host: '127.0.0.1', code: CODE, fetch: fakeFetch, log: () => { } });

    try {
      const base = `http://127.0.0.1:${px.port}/prices`;
      const r = await fetch(`${base}?r=s`);
      assert.equal(r.status, 401);
      assert.deepEqual(await r.json(), { success: false, error: 'unauthorized', message: 'key missing or wrong' });
      assert.equal((await fetch(`${base}?r=s`, { headers: { Authorization: 'Bearer vaara' } })).status, 401);
      assert.equal((await fetch(`${base}?r=s`, { headers: { Authorization: KEY } })).status, 401, 'ilman Bearer-sanaa');
      assert.equal((await fetch(`${base}?r=s&k=vaara`)).status, 401, 'väärä avain osoitteessa');
      assert.equal((await fetch(`${base}?r=s&k=${KEY}`)).status, 200, 'avain osoitteessa (esim. selain)');
      assert.equal((await fetch(`${base}?r=s`, { headers: { AUTHORIZATION: 'Bearer ' + KEY } })).status, 200, 'otsakkeen nimen kirjainkoolla ei väliä');
      //Avaimen isot kirjaimet ovat samat kuin pienet (myös Bearer-sana)
      assert.equal((await fetch(`${base}?r=s`, { headers: { Authorization: 'BEARER ' + KEY.toUpperCase() } })).status, 200);
      assert.equal((await fetch(`${base}?r=s&k=${KEY.toUpperCase()}`)).status, 200);
      const st = await (await get(px, `${base}?r=s`)).json();
      assert.ok(!JSON.stringify(st).includes(KEY), 'avain ei näy tilassa');
    } finally {
      px.stop();
    }

    px = await start({ config: { area: 'SE3', key: false }, port: 0, host: '127.0.0.1', code: CODE, fetch: fakeFetch, log: () => { } });
    try {
      assert.equal((await fetch(`http://127.0.0.1:${px.port}/prices?r=s`)).status, 200);
    } finally {
      px.stop();
    }
    assert.throws(() => start({ config: { area: 'SE3' }, port: 0, code: CODE }), /key of the proxy/, 'avain on annettava tai false');
    for (const k of ['a b', 'abcd-efgh-ijk', 'abcd_efgh_ijkm', 'abcd-efgh-ijkm-']) {
      assert.throws(() => start({ config: { area: 'SE3', key: k }, port: 0, code: CODE }), /key of the proxy: format xxxx-yyyy-zzzz/, k);
    }

    //Isoilla kirjaimilla annettu avain (PROXY_KEY) kelpaa pienillä kirjaimilla
    px = await start({ config: { area: 'SE3', key: KEY.toUpperCase() }, port: 0, host: '127.0.0.1', code: CODE, fetch: fakeFetch, log: () => { } });
    try {
      assert.equal((await get(px, `http://127.0.0.1:${px.port}/prices?r=s`)).status, 200);
    } finally {
      px.stop();
    }
  });

  test('HTTPS (v11, --tls-cert ja --tls-key): sama rajapinta salattuna omassa portissaan, HTTP samaan aikaan toisessa', async () => {
    //Testivarmenne (itse allekirjoitettu, localhost ja 127.0.0.1, vain testeihin)
    const https = require('node:https');
    const cert = fs.readFileSync(path.join(__dirname, 'fixtures', 'tls-test-cert.pem'));
    const tls = { cert, key: fs.readFileSync(path.join(__dirname, 'fixtures', 'tls-test-key.pem')), port: 0 };
    const fakeFetch = async (url) => new Response(nordpoolJson(new URL(url).searchParams.get('date'), 'SE3'),
      { status: 200, headers: { 'content-type': 'application/json' } });
    const px = await start({ config: { area: 'SE3', key: KEY }, port: 0, host: '127.0.0.1', code: CODE, fetch: fakeFetch, log: () => { }, tls });
    const get = (q, headers = {}) => new Promise((resolve, reject) => {
      https.get({ host: '127.0.0.1', port: px.tlsPort, path: '/prices?' + q, ca: cert, servername: 'localhost', headers }, (res) => {
        let body = '';
        res.on('data', (c) => body += c);
        res.on('end', () => resolve({ status: res.statusCode, body }));
      }).on('error', reject);
    });
    try {
      assert.equal((await get('r=s')).status, 401);
      await until(async () => JSON.parse((await get('r=s', { Authorization: 'Bearer ' + KEY })).body).days.length >= 1);
      assert.equal((await get('r=s&k=' + KEY)).status, 200);
      assert.notEqual(px.tlsPort, px.port);
      await assert.rejects(fetch(`http://127.0.0.1:${px.tlsPort}/prices?r=s&k=${KEY}`), 'HTTPS-portissa ei tavallista HTTP:tä');
      //HTTP samaan aikaan omassa portissaan, sama välimuisti
      const plain = await (await fetch(`http://127.0.0.1:${px.port}/prices?r=s&k=${KEY}`)).json();
      assert.deepEqual(plain.days, JSON.parse((await get('r=s&k=' + KEY)).body).days);
    } finally {
      px.stop();
    }
  });

  test('komentorivi: --tls-cert ilman --tls-key, puuttuva tiedosto tai --tls-port ilman varmennetta -> virhe', () => {
    const { spawnSync } = require('node:child_process');
    const run = path.join(__dirname, '..', 'proxy', 'node-run.js');
    const cert = path.join(__dirname, 'fixtures', 'tls-test-cert.pem');
    for (const extra of [['--tls-cert', cert], ['--tls-cert', cert, '--tls-key', '/ei/ole']]) {
      const r = spawnSync(process.execPath, [run, '--area', 'FI', ...extra], { encoding: 'utf8', timeout: 10000, env: { ...process.env, PROXY_KEY: KEY } });
      assert.equal(r.status, 1, extra.join(' '));
      assert.match(r.stderr, /--tls-cert and --tls-key: certificate and private key/);
    }
    const r = spawnSync(process.execPath, [run, '--area', 'FI', '--tls-port', '9443'], { encoding: 'utf8', timeout: 10000, env: { ...process.env, PROXY_KEY: KEY } });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--tls-port: only with --tls-cert and --tls-key/);
  });

  test('komentorivi: avain ympäristömuuttujasta PROXY_KEY tai --key false, muuten virhe', () => {
    const { spawnSync } = require('node:child_process');
    const run = path.join(__dirname, '..', 'proxy', 'node-run.js');
    const env = { ...process.env };
    delete env.PROXY_KEY;
    let r = spawnSync(process.execPath, [run, '--area', 'FI'], { encoding: 'utf8', timeout: 10000, env });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Give the key of the proxy in the environment variable PROXY_KEY .*or --key false/);
    r = spawnSync(process.execPath, [run, '--area', 'FI'], { encoding: 'utf8', timeout: 10000, env: { ...env, PROXY_KEY: 'a"b' } });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /PROXY_KEY: format xxxx-yyyy-zzzz \(0-9, a-z\)/);
    r = spawnSync(process.execPath, [run, '--area', 'FI', '--key', 'abcd'], { encoding: 'utf8', timeout: 10000, env });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--key: only false/);
  });

  test('loki paikallisella ajalla (v11, ennen UTC) ja --show-address false: lyhyt käynnistysrivi', () => {
    const { spawnSync } = require('node:child_process');
    const run = path.join(__dirname, '..', 'proxy', 'node-run.js');
    //Väärä alue: ajo päättyy heti, mutta valinnat on jo tarkistettu
    let r = spawnSync(process.execPath, [run, '--area', 'FI', '--show-address', 'ei'], { encoding: 'utf8', timeout: 10000, env: { ...process.env, PROXY_KEY: KEY } });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--show-address: true or false/);
    //Käynnistysrivi ja ensimmäinen lokirivi (aikavyöhyke Helsinki): ajetaan hetki ja lopetetaan
    r = spawnSync(process.execPath, [run, '--area', 'XX', '--port', '0', '--show-address', 'false'],
      { encoding: 'utf8', timeout: 1500, env: { ...process.env, PROXY_KEY: KEY, TZ: 'Europe/Helsinki' } });
    assert.match(r.stdout, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d proxy-nordpool 11\.\d+\.\d+ \(build [^)]+\) started, area XX$/m, r.stdout + r.stderr);
    assert.ok(!r.stdout.includes('<address of this computer>'));
    //Tekijä, lisenssi ja takuun puuttuminen lyhyesti käynnistysrivin jälkeen
    assert.match(r.stdout, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d \(c\) mattik-gh, AGPL-3\.0, no warranty: https:\/\/github\.com\/mattik-gh\/priceshift-for-shelly$/m);
    //Tavallinen käynnistys (osoitteet): sama rivi ilman aikaa
    r = spawnSync(process.execPath, [run, '--area', 'XX', '--port', '0'], { encoding: 'utf8', timeout: 1500, env: { ...process.env, PROXY_KEY: KEY } });
    assert.match(r.stdout, /^\(c\) mattik-gh, AGPL-3\.0, no warranty: https:\/\/github\.com\/mattik-gh\/priceshift-for-shelly$/m, r.stdout);
    //Proxyn oma rivi (tuntematon alue) paikallisella ajalla, ei UTC-muodossa
    assert.match(r.stdout, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d proxy-nordpool: unknown area XX$/m);
    assert.ok(!/\dT\d\d:\d\d:\d\d\.\d{3}Z/.test(r.stdout), 'ei UTC-aikaleimaa');
  });

  test('ilman ENTSO-E-tokenia tai aluetta (v11): proxy käynnistyy silti ja kertoo asetusvirheen (palvelu pysyy käynnissä)', () => {
    const { spawnSync } = require('node:child_process');
    const run = path.join(__dirname, '..', 'proxy', 'node-run.js');
    const env = { ...process.env, PROXY_KEY: KEY, ENTSO_TOKEN: '' };
    let r = spawnSync(process.execPath, [run, '--src', 'entso', '--area', 'FI', '--port', '0'], { encoding: 'utf8', timeout: 1500, env });
    assert.equal(r.signal, 'SIGTERM', 'käynnissä, kunnes lopetetaan: ' + r.stderr);
    assert.match(r.stderr, /ENTSO-E: give your own token/);
    assert.match(r.stdout, /proxy-entso: no token \(ENTSO_TOKEN\)/);
    r = spawnSync(process.execPath, [run, '--port', '0'], { encoding: 'utf8', timeout: 1500, env });
    assert.equal(r.signal, 'SIGTERM', 'käynnissä, kunnes lopetetaan: ' + r.stderr);
    assert.match(r.stderr, /Give the bidding zone/);
    assert.match(r.stdout, /proxy-nordpool: area not set/);
  });

  test('laitekohtaisen viiveen tunniste (v11): --id, /etc/machine-id, verkkoliitännän MAC, muuten satunnainen - ei koneen nimeä', async () => {
    const crypto = require('node:crypto');
    const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').substring(0, 12).toUpperCase();
    const noMid = () => { throw new Error('ei tiedostoa'); };
    const ifs = {
      lo: [{ internal: true, mac: '00:00:00:00:00:00' }],
      docker0: [{ internal: false, mac: '02:42:00:00:00:01' }],
      wlan0: [{ internal: false, mac: 'b8:27:eb:00:00:02' }],
      eth0: [{ internal: false, mac: '00:00:00:00:00:00' }, { internal: false, mac: 'b8:27:eb:00:00:01' }]
    };
    //Annettu tunniste ohittaa muut
    assert.equal(deviceId('oma', { machineId: () => 'mid', interfaces: () => ifs }), hash('oma'));
    assert.notEqual(deviceId('oma'), deviceId('oma2'));
    //machine-id ennen MAC-osoitetta
    assert.equal(deviceId(undefined, { machineId: () => 'mid\n', interfaces: () => ifs }), hash('mid'));
    //Ensimmäinen liitäntä nimen mukaan, ei sisäinen, virtuaalinen eikä nolla-MAC (lo ja docker0 ohitetaan, eth0 ennen wlan0)
    assert.equal(deviceId(undefined, { machineId: noMid, interfaces: () => ifs }), hash('b8:27:eb:00:00:01'));
    assert.equal(deviceId(undefined, { machineId: () => '', interfaces: () => ({ wlan0: ifs.wlan0 }) }), hash('b8:27:eb:00:00:02'));
    //Ei mitään: satunnainen
    const r1 = deviceId(undefined, { machineId: noMid, interfaces: () => ({ lo: ifs.lo, docker0: ifs.docker0 }) });
    const r2 = deviceId(undefined, { machineId: noMid, interfaces: () => ({}) });
    assert.match(r1, /^[0-9A-F]{12}$/);
    assert.notEqual(r1, r2);

    //Proxy laskee viiveen tunnisteesta kuten Shellyssä MAC-osoitteesta: eri tunnisteet, eri viiveet
    const delays = [];
    for (const id of ['tunniste-1', 'tunniste-2']) {
      const px = await start({ config: { area: 'SE3', key: KEY }, port: 0, host: '127.0.0.1', code: CODE, id,
        fetch: async () => new Response('', { status: 500 }), log: () => { } });
      try {
        const st = await (await get(px, `http://127.0.0.1:${px.port}/prices?r=s`)).json();
        const m = hash(id);
        assert.equal(st.delay, Math.floor((parseInt(m.substring(10), 16) * 173 % 256) * 300 / 255));
        delays.push(st.delay);
      } finally {
        px.stop();
      }
    }
    assert.notEqual(delays[0], delays[1]);
  });

  test('komentorivi: --id tyhjänä -> virhe', () => {
    const { spawnSync } = require('node:child_process');
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'proxy', 'node-run.js'), '--area', 'FI', '--id', ' '],
      { encoding: 'utf8', timeout: 10000, env: { ...process.env, PROXY_KEY: KEY } });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--id: some text/);
  });

  test('komentorivin valinnat', () => {
    assert.deepEqual(args(['--area', 'NO1', '--port', '9000']), { area: 'NO1', port: '9000' });
    assert.throws(() => args(['--area']));
    assert.throws(() => args(['area', 'x']));
  });

  test('--recheck: vain true tai false (samat arvot kuin Shellyn asetuksessa)', () => {
    const { spawnSync } = require('node:child_process');
    const run = path.join(__dirname, '..', 'proxy', 'node-run.js');
    const r = spawnSync(process.execPath, [run, '--area', 'FI', '--recheck', 'off'], { encoding: 'utf8', timeout: 10000 });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--recheck: true or false/);
  });
});
