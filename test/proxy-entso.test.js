/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * ENTSO-E:n hintaproxyn (src/proxy/proxy.js, versio entso = dist/proxy/proxy-entso.js) testit simulaattorissa
 * ja Node.js-ajoympäristössä, sekä proxyversioiden muodostus yhteisestä lähdekoodista (after-build.js)
 *
 * Simulaattorissa proxy ajetaan toisena skriptinä kuten Nord Poolin proxy (proxy.test.js). Oikeasti ENTSO-E:n
 * proxy toimii vain Node.js:llä (vastaus ei mahdu Shellyn muistiin), mutta skripti on sama. ENTSO-E:n vastaukset
 * muodostetaan tiedostossa sim/entso.js oikean rajapinnan rakenteen mukaan.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, assertAlive, runDaySlots } = require('./helpers');
const { variant, proxyBuild, PROXY_VARIANTS } = require('../after-build');
const { entsoHandler, entsoXml, ackXml } = require('./sim/entso');
const { nordpoolHandler, dayStart, nextDate, defaultPrice } = require('./sim/nordpool');
const { start } = require('../proxy/node-run');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'proxy', 'proxy.js'), 'utf8');
const EN = 'https://web-api.tp.entsoe.eu/api?';
const TOKEN = 'testiavain-0000-1111-2222-333344445555';
/** v11: proxyn avain annetaan asetuksissa kuten Node.js:llä (ENTSO-E-proxy ei lue avainta Shellyn KVS:stä) */
const PXKEY = 'abcd-efgh-2345';

/**
 * Käynnistää simulaattorin ja proxyn (oletus ENTSO-E, alue SE3)
 *
 * @param {object} opts boot-asetukset sekä
 * @param {object|null} opts.cfg proxyn asetukset (area, token); null = ei asetuksia (kuten Shellyssä)
 * @param {object} opts.en entsoHandler-asetukset
 * @param {string} opts.src proxyn versio (entso tai nordpool)
 * @param {object} opts.np nordpoolHandler-asetukset (src nordpool)
 * @param {object} opts.mainCfg pääskriptin yleiset asetukset
 */
function entsoSim(opts = {}) {
  const src = opts.src || 'entso';
  let code = variant(SRC, src);

  if (opts.cfg !== null) {
    code = `let PROXY_CONFIG = ${JSON.stringify(Object.assign({ area: 'SE3', ep: 'prices', token: TOKEN, key: PXKEY }, opts.cfg))};\n` + code;
  }
  const sim = boot(Object.assign({ settle: false }, opts, { common: opts.mainCfg }));
  sim.net.other = src === 'entso' ? entsoHandler(Object.assign({ token: TOKEN }, opts.en)) : nordpoolHandler(opts.np);
  //v11: proxyn avain (luodaan käynnistyksessä KVS:ään): testien pyynnöt proxylle lähettävät sen kuten pääskripti
  const request = sim.request;
  sim.pxKey = () => opts.cfg === null ? sim.kvs.get('priceshift-proxy-key') || '' : (opts.cfg || {}).key === false ? '' : (opts.cfg || {}).key || PXKEY;
  sim.request = (query, name = '', headers) => request(query, name,
    headers ?? (name === 'prices' && sim.pxKey() ? [['Authorization', 'Bearer ' + sim.pxKey()]] : []));
  sim.proxy = sim.runScript(code, `proxy-${src}.js`);
  sim.settle();
  assertAlive(sim);

  /** ENTSO-E:n pyynnöt: parametrit */
  sim.enReq = () => sim.otherHttpLog.filter(e => e.url.startsWith(EN)).map(e => Object.fromEntries(new URL(e.url).searchParams));
  /** Proxyn tila */
  sim.pxStatusRaw = () => JSON.parse(sim.request('r=s', 'prices').body);
  sim.pxStatus = () => {
    const st = sim.pxStatusRaw();
    st.days = st.days.map(x => `${x.d} ${x.n} x ${x.sl} s`);
    return st;
  };
  /** Pakattu hintapyyntö kuten pääskripti: [lähde, ensimmäisen hinnan alku, jakso, hinnat EUR/MWh] */
  sim.packed = (date, off) => {
    const r = sim.request(`fields=px&f=p&start=${date}T00:00:00%2b${off}&end=${date}T23:59:59%2b${off}`, 'prices');
    if (r.code !== 200) {
      return r.code;
    }
    const [, , source, , st, sl, b64] = r.body.split(';');
    const p = Buffer.from(b64, 'base64').toString('latin1');
    const prices = [];
    for (let i = 0; i < p.length; i += 3) {
      prices.push(((p.charCodeAt(i) << 16 | p.charCodeAt(i + 1) << 8 | p.charCodeAt(i + 2)) - 8388608) / 100);
    }
    return [source, Number(st), Number(sl), prices];
  };
  return sim;
}

/** Hinnat EUR/MWh kahden desimaalin tarkkuudella hetkistä */
const expected = (price, st, n, sl = 900) => Array.from({ length: n }, (_, i) => Math.round(price(st + i * sl) * 100) / 100);

describe('ENTSO-E-proxy: haut', () => {
  test('vastauksen otsakkeiden pituus (fH) kuten pääskriptissä', () => {
    const headers = { 'Content-Type': 'text/xml', 'X-Long': 'a'.repeat(500) };
    const base = entsoHandler({ token: TOKEN });
    const sim = entsoSim({ start: '2026-11-03T10:00:00', en: { res: (url) => Object.assign({ headers }, base(url)) } });
    const st = sim.pxStatus();
    assert.deepEqual(st.days, ['2026-11-03 96 x 900 s']);
    assert.equal(st.fH, 'Content-Type'.length + 'text/xml'.length + 4 + 'X-Long'.length + 500 + 4);
  });

  test('käynnistyessä haetaan tämän päivän hinnat: A44, alueen EIC-koodi, CET-päivä UTC-aikana ja avain', () => {
    const sim = entsoSim({ start: '2026-11-03T10:00:00' });
    const r = sim.enReq();
    assert.equal(r.length, 1);
    assert.deepEqual(r[0], {
      documentType: 'A44', in_Domain: '10Y1001A1001A46L', out_Domain: '10Y1001A1001A46L',
      periodStart: '202611022300', periodEnd: '202611032300', securityToken: TOKEN
    });
    const st = sim.pxStatus();
    assert.deepEqual(st.days, ['2026-11-03 96 x 900 s']);
    assert.equal(st.err, 0);
    assert.equal(st.src, 'ENTSO-E');
    assert.equal(st.stop, '');
  });

  test('pakattu vastaus: hintalähde "ENTSO-E SE3" ja samat hinnat kuin lähteessä', () => {
    const sim = entsoSim({ start: '2026-11-03T10:00:00' });
    const [source, st, sl, prices] = sim.packed('2026-11-03', '01:00');
    assert.equal(source, 'ENTSO-E SE3');
    assert.equal(st, dayStart('2026-11-03', 'Europe/Berlin'));
    assert.equal(sl, 900);
    assert.deepEqual(prices, expected(defaultPrice, st, 96));
  });

  test('huomisen hinnat haetaan klo 13:33 CET + laitekohtainen viive, keskiyöllä eilinen poistuu', () => {
    const sim = entsoSim({ start: '2026-11-03T10:00:00', mac: 'AABBCCDDEEA8' });
    sim.advanceTo('2026-11-03T14:35:30');
    assert.equal(sim.enReq().length, 1);
    sim.advanceTo('2026-11-03T14:36:31');
    assert.deepEqual(sim.enReq().map(r => r.periodStart), ['202611022300', '202611032300']);
    sim.advanceTo('2026-11-04T01:30:00');
    assert.deepEqual(sim.pxStatus().days, ['2026-11-04 96 x 900 s']);
    //Huominen uudelleen klo 23:50 + viive (CET), muuten ei uusia hakuja
    assert.deepEqual(sim.enReq().map(r => r.periodStart), ['202611022300', '202611032300', '202611032300']);
  });

  test('EET (FI): päivä kahdesta CET-päivästä, EIC 10YFI-1--------U', () => {
    const sim = entsoSim({ start: '2026-11-03T10:00:00', cfg: { area: 'fi' } });
    assert.deepEqual(sim.enReq().map(r => [r.in_Domain, r.periodStart, r.periodEnd]),
      [['10YFI-1--------U', '202611012300', '202611022300'], ['10YFI-1--------U', '202611022300', '202611032300']]);
    const [source, st, , prices] = sim.packed('2026-11-03', '02:00');
    assert.equal(source, 'ENTSO-E FI');
    assert.equal(st, dayStart('2026-11-03', 'Europe/Helsinki'));
    assert.deepEqual(prices, expected(defaultPrice, st, 96));
  });

  for (const [date, n, area, tz, off] of [
    ['2026-10-25', 100, 'SE3', 'Europe/Berlin', '02:00'],
    ['2026-03-29', 92, 'SE3', 'Europe/Berlin', '01:00'],
    ['2026-10-25', 100, 'FI', 'Europe/Helsinki', '03:00'],
    ['2026-03-29', 92, 'FI', 'Europe/Helsinki', '02:00']
  ]) {
    test(`kellonsiirtopäivä ${date} (${area}): ${n} hintaa`, () => {
      const sim = entsoSim({ start: `${date}T03:30:00`, cfg: { area } });
      const [, st, , prices] = sim.packed(date, off);
      assert.equal(st, dayStart(date, tz));
      assert.equal(prices.length, n);
      assert.deepEqual(prices, expected(defaultPrice, st, n));
      //Pyydetty CET-päivä UTC-aikana: 23 tai 25 tuntia
      const cet = sim.enReq().find(r => r.periodStart === new Date(dayStart(date, 'Europe/Berlin') * 1000).toISOString().replace(/[-:T]/g, '').substring(0, 12));
      assert.ok(cet, JSON.stringify(sim.enReq()));
      assert.equal(cet.periodEnd, new Date(dayStart(nextDate(date), 'Europe/Berlin') * 1000).toISOString().replace(/[-:T]/g, '').substring(0, 12));
    });
  }

  test('hintoja ei vielä julkaistu (Acknowledgement "No matching data"): huominen haetaan, kun julkaistaan', () => {
    let published = false;
    const sim = entsoSim({ start: '2026-11-03T14:00:00', en: { published: (d) => d <= '2026-11-03' || published } });
    sim.advanceTo('2026-11-03T14:45:00');
    assert.match(sim.pxStatus().errMsg, /not published yet/);
    assert.equal(sim.pxStatus().stop, '');
    published = true;
    sim.advanceTo('2026-11-03T15:15:00');
    assert.equal(sim.pxStatus().days.length, 2);
    assert.equal(sim.pxStatus().err, 0);
  });

  test('muu hylkäys: syy tilaan, uusi yritys 1, 5 ja 15 min välein', () => {
    const sim = entsoSim({ start: '2026-11-03T10:00:00', en: { res: () => ({ code: 400, body: ackXml('Requested date range exceeds permitted limit') }) } });
    sim.advanceTo('2026-11-03T11:00:00');
    assert.match(sim.pxStatus().errMsg, /rejected: Requested date range/);
    assert.ok(sim.enReq().length <= 6, `pyyntöjä ${sim.enReq().length} tunnissa`);
  });
});

describe('ENTSO-E-proxy: avain ja pyyntörajat', () => {
  test('avain ei näy tilassa, lokissa eikä virheissä (myös virhe, jossa on hakuosoite)', () => {
    const sim = entsoSim({ start: '2026-11-03T10:00:00', en: { res: () => null } });
    sim.advanceTo('2026-11-03T10:05:00');
    //Virhe, jonka viestissä on koko osoite
    const sim2 = entsoSim({ start: '2026-11-03T10:00:00', en: { res: (url) => ({ code: 503, body: 'virhe ' + url }) } });
    const st2 = sim2.pxStatusRaw();
    assert.ok(st2.errTot >= 1);
    for (const s of [sim, sim2]) {
      const st = JSON.stringify(s.pxStatusRaw());
      assert.ok(!st.includes(TOKEN), st);
      assert.ok(!s.logLines().join('\n').includes(TOKEN));
    }
  });

  test('v11: token peitetään virheviestistä (kutsun virhe, jonka viestissä on hakuosoite tokeneineen kahdesti)', () => {
    const sim = entsoSim({ start: '2026-11-03T10:00:00', en: { res: (url) => ({ err: -104, msg: 'Deadline exceeded ' + url + ' / ' + url }) } });
    const st = sim.pxStatusRaw();
    assert.ok(st.errTot >= 1);
    assert.equal((st.errMsg.match(/securityToken=\*\*\*/g) || []).length, 2, st.errMsg);
    assert.ok(!JSON.stringify(st).includes(TOKEN));
    assert.ok(sim.logLines().some(l => l.includes('securityToken=***')));
    assert.ok(!sim.logLines().join('\n').includes(TOKEN));
  });

  test('v11: virheellinen aikaleima jakson alussa (timeOf: ei Z-päätettä) -> ei sarjaa, data hylätään', () => {
    const normal = entsoHandler({ token: TOKEN });
    const sim = entsoSim({
      start: '2026-11-03T10:00:00',
      en: { res: (url) => { const r = normal(url); return r && { code: r.code, body: r.body.replace(/(<Period>\s*<timeInterval>\s*<start>[^<]*)Z</, '$1<') }; } }
    });
    const st = sim.pxStatus();
    assert.equal(st.days.length, 0);
    assert.match(st.errMsg, /invalid data \(series\)/);
  });

  test('v11: päivässä eri pituisia hintajaksoja (esim. markkinan siirtymä tunneista 15 minuuttiin): 503 mixed_periods', () => {
    //Suomen päivän ensimmäinen tunti on edellisen CET-päivän viimeinen: jos sillä on tuntihinnat ja seuraavalla 15 min,
    //pääskriptin muotoon ei mahdu kahta jakson pituutta (näin olisi käynyt 1.10.2025)
    const sim = entsoSim({ start: '2026-11-03T10:00:00', cfg: { area: 'FI' }, en: { series: (date) => [{ sl: date === '2026-11-02' ? 3600 : 900 }] } });
    assert.deepEqual(sim.pxStatus().days, ['2026-11-02 1 x 3600 s', '2026-11-03 96 x 900 s']);
    const r = sim.request('fields=px&f=p&start=2026-11-03T00:00:00%2b02:00&end=2026-11-03T23:59:59%2b02:00', 'prices');
    assert.equal(r.code, 503);
    assert.match(r.body, /"error":"mixed_periods"/);
  });

  test('avain hylätään (401): selvä virhe, ei enää yhtään hakua', () => {
    const sim = entsoSim({ start: '2026-11-03T10:00:00', cfg: { token: 'vaara-avain' } });
    sim.advanceTo('2026-11-03T18:00:00');
    assert.equal(sim.enReq().length, 1);
    const st = sim.pxStatusRaw();
    assert.equal(st.stop, 'token rejected (401)');
    assert.ok(!JSON.stringify(st).includes('vaara-avain'));
    assert.equal(sim.request('fields=px&f=p&start=2026-11-03T00:00:00%2b01:00&end=2026-11-03T23:59:59%2b01:00', 'prices').code, 503);
  });

  test('liikaa pyyntöjä (429): seuraava yritys aikaisintaan 15 min päästä (esto kestää noin 10 min)', () => {
    let n = 0;
    const sim = entsoSim({ start: '2026-11-03T10:00:00', en: { res: () => (n++ === 0 ? { code: 429, body: '' } : null) } });
    sim.advanceTo('2026-11-03T10:30:00');
    const t = sim.otherHttpLog.filter(e => e.url.startsWith(EN)).map(e => e.t);
    assert.equal(t.length, 2);
    assert.ok((t[1] - t[0]) / 1000 >= 900, `väli ${(t[1] - t[0]) / 1000} s`);
    assert.equal(sim.pxStatus().days.length, 1);
  });

  test('v11: 429 ja Retry-After: pidempi odotus noudatetaan, lyhyempi ei lyhennä omaa 15 min odotusta', () => {
    for (const [after, min] of [['1800', 1800], ['30', 900]]) {
      let n = 0;
      const sim = entsoSim({ start: '2026-11-03T10:00:00', en: { res: () => (n++ === 0 ? { code: 429, headers: { 'Retry-After': after }, body: '' } : null) } });
      sim.advanceTo('2026-11-03T11:00:00');
      const t = sim.otherHttpLog.filter(e => e.url.startsWith(EN)).map(e => e.t);
      assert.equal(t.length, 2, after);
      assert.ok((t[1] - t[0]) / 1000 >= min && (t[1] - t[0]) / 1000 < min + 60, `Retry-After ${after}: väli ${(t[1] - t[0]) / 1000} s`);
    }
  });

  test('ilman avainta tai Shellyssä (ei Node.js-asetuksia): ei yhtään hakua, selvä syy tilassa', () => {
    for (const [cfg, msg] of [[{ token: '' }, 'no token (ENTSO_TOKEN)'], [null, 'Node.js only (proxy/node-run.js)']]) {
      const sim = entsoSim({ start: '2026-11-03T10:00:00', cfg });
      sim.advanceTo('2026-11-03T16:00:00');
      assert.equal(sim.enReq().length, 0);
      if (cfg) {
        assert.equal(sim.pxStatusRaw().stop, msg);
      } else {
        //v11: Shellyssä ENTSO-E-proxy ei lue avainta KVS:stä (vain Node.js antaa avaimen), joten se ei vastaa (503)
        assert.equal(sim.request('r=s', 'prices').code, 503);
        assert.ok(!sim.kvs.has('priceshift-proxy-key'), 'ei avainta KVS:ään');
      }
      assert.ok(sim.logLines().some(l => l.includes('proxy-entso: ' + msg)));
    }
  });

  test('tuntematon alue: selvä virhe, ei yhtään hakua', () => {
    const sim = entsoSim({ start: '2026-11-03T10:00:00', cfg: { area: 'SE5' } });
    sim.advanceTo('2026-11-03T16:00:00');
    assert.equal(sim.enReq().length, 0);
    assert.equal(sim.pxStatusRaw().stop, 'unknown area SE5');
  });

  test('kaikilla tuetuilla alueilla on EIC-koodi', () => {
    for (const area of ['SE1', 'SE2', 'SE3', 'SE4', 'NO1', 'NO2', 'NO3', 'NO4', 'NO5', 'DK1', 'DK2', 'de_lu', 'NL', 'BE', 'FR', 'AT', 'PL', 'FI', 'EE', 'LV', 'LT',
      //Vain ENTSO-E (tarkistettu oikeasta rajapinnasta 4.11.2026)
      'CZ', 'SK', 'HU', 'SI', 'HR', 'RS', 'ME', 'MK', 'ES', 'it-nord', 'IT-CNOR', 'IT-CSUD', 'IT-SUD', 'IT-SICI', 'IT-SARD', 'IT_CALA', 'RO', 'BG', 'GR']) {
      const sim = entsoSim({ start: '2026-11-03T10:00:00', cfg: { area } });
      const r = sim.enReq();
      assert.ok(r.length >= 1, area);
      assert.match(r[0].in_Domain, /^10[XY][A-Z0-9-]{13}$/, area);
      assert.equal(sim.pxStatusRaw().err, 0, area);
      assert.equal(sim.pxStatusRaw().tz, ['FI', 'EE', 'LV', 'LT', 'RO', 'BG', 'GR'].includes(area) ? 2 : 1, area);
    }
  });

  test('vain ENTSO-E:n alueet eivät kelpaa Nord Pool -proxylle, ja Sveitsi, Portugali ja Irlanti eivät kummallekaan', () => {
    for (const area of ['IT-NORD', 'RO', 'ES']) {
      const sim = entsoSim({ src: 'nordpool', start: '2026-11-03T10:00:00', cfg: { area } });
      assert.equal(sim.pxStatusRaw().stop, 'unknown area ' + area);
    }
    for (const area of ['CH', 'PT', 'IE-SEM']) {
      const sim = entsoSim({ start: '2026-11-03T10:00:00', cfg: { area } });
      assert.equal(sim.pxStatusRaw().stop, 'unknown area ' + area);
      assert.equal(sim.enReq().length, 0);
    }
  });
});

describe('ENTSO-E-proxy: vastauksen jäsennys', () => {
  test('tiivistetty sarja (A03): puuttuvat pisteet saavat edellisen hinnan, myös lopusta', () => {
    //Hinta vaihtuu vain tasatunnein, ja päivän viimeiset 3 tuntia samaa hintaa
    const st0 = dayStart('2026-11-03', 'Europe/Berlin');
    const price = (ts) => (ts >= st0 + 21 * 3600 ? 99.99 : 10 + Math.floor((ts - st0) / 3600) * 1.5);
    const sim = entsoSim({ start: '2026-11-03T10:00:00', en: { series: () => [{ price }] } });
    const xml = entsoXml(['2026-11-03'], '10Y1001A1001A46L', () => [{ price }]);
    assert.equal((xml.match(/<Point>/g) || []).length, 22, 'testivastaus on tiivistetty');
    const [, st, , prices] = sim.packed('2026-11-03', '01:00');
    assert.deepEqual(prices, expected(price, st, 96));
  });

  test('useampi sarja: valitaan day-ahead-sarja (A01) euroina numerolla 1 tai ilman numeroa (DE-LU, AT, DK2 ja ES kuten oikeassa vastauksessa)', () => {
    const other = (ts) => 500 + (ts % 3600) / 100;
    for (const [area, list] of [
      //DE-LU ja AT: sarja 2 (toinen huutokauppa, eri hinnat) ensin, sitten sarja 1
      ['DE-LU', [{ mrid: 1, seq: 2, price: other }, { mrid: 2, seq: 1 }]],
      ['AT', [{ mrid: 1, seq: 2, price: other }, { mrid: 2, seq: 1 }]],
      //DK2: sama hinta kahdesti, ilman numeroa ja numerolla 2
      ['DK2', [{ mrid: 1 }, { mrid: 2, seq: 2 }]],
      //Muu valuutta ohitetaan
      ['PL', [{ mrid: 1, currency: 'PLN', price: other }, { mrid: 2 }]],
      //ES: päivänsisäinen huutokauppa (A07) sarjanumerolla 1 - tässä ensin, oikeassa vastauksessa toisena
      ['ES', [{ mrid: 1, seq: 1, contract: 'A07', price: other }, { mrid: 2 }]]
    ]) {
      const sim = entsoSim({ start: '2026-11-03T10:00:00', cfg: { area }, en: { series: () => list } });
      const [, st, , prices] = sim.packed('2026-11-03', '01:00');
      assert.deepEqual(prices, expected(defaultPrice, st, 96), area);
    }
  });

  test('vastauksessa useampi päivä: valitaan pyydetyn päivän sarja', () => {
    const price2 = (ts) => 300 + (ts % 86400) / 1000;
    const body = entsoXml(['2026-11-02', '2026-11-03'], '10Y1001A1001A46L', (date) => [date === '2026-11-02' ? { price: price2 } : {}]);
    const sim = entsoSim({ start: '2026-11-03T10:00:00', en: { res: () => ({ code: 200, body }) } });
    const [, st, , prices] = sim.packed('2026-11-03', '01:00');
    assert.deepEqual(prices, expected(defaultPrice, st, 96));
  });

  test('tunnin hinnat (PT60M, esim. ME ja MK): 24 x 3600 s', () => {
    const sim = entsoSim({ start: '2026-11-03T10:00:00', cfg: { area: 'ME' }, en: { series: () => [{ sl: 3600 }] } });
    assert.deepEqual(sim.pxStatus().days, ['2026-11-03 24 x 3600 s']);
    const [, st, sl, prices] = sim.packed('2026-11-03', '01:00');
    assert.equal(sl, 3600);
    assert.deepEqual(prices, expected(defaultPrice, st, 24, 3600));
  });

  test('kelpaamaton vastaus ei mene välimuistiin eikä kaada skriptiä', () => {
    const st = dayStart('2026-11-03', 'Europe/Berlin');
    const pts = (list) => [{ points: list }];
    const bad = [
      '', 'not xml', '<html>error</html>',
      entsoXml(['2026-11-03'], 'x', () => []),
      entsoXml(['2026-11-03'], 'x', () => [{ seq: 2 }]),
      entsoXml(['2026-11-03'], 'x', () => [{ currency: 'SEK' }]),
      entsoXml(['2026-11-03'], 'x', () => [{ contract: 'A07' }]),
      entsoXml(['2026-11-03'], 'x', () => [{ sl: 600 }]),
      entsoXml(['2026-11-03'], 'x', () => [{ start: st + 3600 }]),
      entsoXml(['2026-11-03'], 'x', () => [{ end: st + 86400 - 3600 }]),
      entsoXml(['2026-11-03'], 'x', () => pts([])),
      entsoXml(['2026-11-03'], 'x', () => pts([[2, 10]])),
      entsoXml(['2026-11-03'], 'x', () => pts([[1, 10], [3, 11], [2, 12]])),
      entsoXml(['2026-11-03'], 'x', () => pts([[1, 10], [1, 11]])),
      entsoXml(['2026-11-03'], 'x', () => pts([[1, 10], [97, 11]])),
      entsoXml(['2026-11-03'], 'x', () => pts([[1, 'abc']])),
      entsoXml(['2026-11-03'], 'x', () => pts([[1, 99999999]])),
      //Kaksi jaksoa samassa sarjassa (puuttuva julkaisu välissä)
      entsoXml(['2026-11-03'], 'x').replace('</Period>', '</Period>\n          <Period></Period>')
    ];
    for (const body of bad) {
      const sim = entsoSim({ start: '2026-11-03T10:00:00', en: { res: () => ({ code: 200, body }) } });
      assertAlive(sim);
      assert.equal(sim.pxStatus().days.length, 0, body.substring(0, 300));
      assert.ok(sim.pxStatus().errTot >= 1);
    }
  });

  test('negatiiviset hinnat ja nolla', () => {
    const price = (ts) => ((ts / 900) % 3) - 1.25;
    const sim = entsoSim({ start: '2026-11-03T10:00:00', en: { series: () => [{ price }] } });
    const [, st, , prices] = sim.packed('2026-11-03', '01:00');
    assert.deepEqual(prices, expected(price, st, 96));
  });
});

describe('ENTSO-E- ja Nord Pool -proxy antavat pääskriptille samat hinnat', () => {
  const ext = { 'priceshift-ext': "[1,'http://localhost/script/2/prices','abcd-efgh-2345']", 'priceshift-proxy-key': 'abcd-efgh-2345' };
  const mem = (sim) => [0, 1].map(i => ({ p: sim.evaluate(`_.p[${i}]`), st: sim.evaluate(`_.s.p[${i}].st`), sl: sim.evaluate(`_.s.p[${i}].sl`) }));

  for (const [name, startAt, until, area] of [
    ['SE3, tämä päivä ja huominen', '2026-11-03T10:00:00', '2026-11-03T15:10:00', 'SE3'],
    ['FI, tämä päivä ja huominen', '2026-11-03T10:00:00', '2026-11-03T15:10:00', 'FI'],
    ['FI, talviaikaan siirtyminen', '2026-10-25T10:00:00', null, 'FI'],
    ['SE3, kesäaikaan siirtyminen', '2026-03-29T10:00:00', null, 'SE3']
  ]) {
    test(name, () => {
      const run = (src) => {
        const sim = entsoSim({ src, start: startAt, cfg: { area }, mainCfg: { g: 'px' }, kvs: ext });
        if (until) {
          sim.advanceTo(until);
        }
        assertAlive(sim);
        assert.equal(sim.fetchCount(), 0, 'ei Eleringin hakuja');
        return sim;
      };
      const e = run('entso');
      const n = run('nordpool');
      assert.equal(e.status(0).s.ps, `ENTSO-E ${area}`);
      assert.equal(n.status(0).s.ps, `Nord Pool ${area}`);
      const me = mem(e);
      assert.ok(me[0].p.length >= 92 * 3);
      assert.deepEqual(me, mem(n));
    });
  }
});

describe('tuntihinnat (esim. ME ja MK) ja pääskripti 15 minuutin tarkkuudella', () => {
  test('pääskripti ohjaa tunneittain: 1,5 h halvinta -> 2 kokonaista tuntia', () => {
    //Tuntihintainen vastaus Itä-Euroopan ajan alueella (RO), jolloin laite ja proxy ovat samassa aikavyöhykkeessä
    //kuten oikeassa käytössä. Halvimmat tunnit klo 03 ja 04 (Suomen/Romanian aikaa)
    const ext = { 'priceshift-ext': "[1,'http://localhost/script/2/prices','abcd-efgh-2345']", 'priceshift-proxy-key': 'abcd-efgh-2345' };
    const price = (ts) => { const h = new Date(ts * 1000 + 2 * 3600e3).getUTCHours(); return h === 3 ? 1 : h === 4 ? 2 : 50 + h; };
    const sim = entsoSim({
      start: '2026-11-03T10:00:00', cfg: { area: 'RO' }, mainCfg: { g: 'px' }, kvs: ext,
      inst: { mode: 2, m2: { p: 24, c: 1.5 }, q: 1 },
      en: { series: () => [{ sl: 3600, price }] }
    });
    sim.advanceTo('2026-11-03T15:10:00');
    assert.equal(sim.status(0).s.ps, 'ENTSO-E RO');
    assert.equal(sim.evaluate('_.s.p[1].sl'), 3600, 'tuntihinnat pääskriptissä');
    assert.equal(sim.evaluate('_.p[1].length'), 24 * 3);
    const on = runDaySlots(sim, '2026-11-04');
    const quarters = (h) => [0, 1, 2, 3].map(q => h * 4 + q);
    const expected = new Array(96).fill(0);
    for (const i of [...quarters(3), ...quarters(4)]) {
      expected[i] = 1;
    }
    assert.deepEqual(on, expected);
    assertAlive(sim);
  });
});

describe('osoitteen tarkistus (r=t) toisesta proxysta', () => {
  test('käytössä olevien hintojen lähde ei muutu (löydetty laitteella: plugi ENTSO-E:llä, tarkistettiin Nord Pool -proxy)', () => {
    const ext = { 'priceshift-ext': "[1,'http://localhost/script/2/prices','abcd-efgh-2345']", 'priceshift-proxy-key': 'abcd-efgh-2345' };
    const sim = entsoSim({ start: '2026-11-03T10:00:00', cfg: { area: 'FI' }, mainCfg: { g: 'px' }, kvs: ext });
    sim.advanceTo('2026-11-03T10:10:00');
    assert.equal(sim.status(0).s.ps, 'ENTSO-E FI');
    const before = sim.status(0).s.p[0].ts;

    //Toinen proxy samassa simulaattorissa omalla osoitteellaan (Nord Pool)
    const en = sim.net.other;
    const np = nordpoolHandler();
    sim.net.other = (url) => en(url) || np(url);
    sim.runScript(`let PROXY_CONFIG = ${JSON.stringify({ area: 'FI', ep: 'np' })};\n` + variant(SRC, 'nordpool'), 'proxy-nordpool.js');
    sim.settle();

    assert.equal(sim.request('r=t&u=http://localhost/script/3/np').code, 204);
    sim.settle();
    const s = sim.status(0).s;
    assert.equal(s.tr, 96, 'tarkistus onnistui');
    assert.equal(s.ps, 'ENTSO-E FI', 'lähde ennallaan');
    assert.equal(s.p[0].ts, before, 'hinnat ennallaan');
  });
});

describe('ENTSO-E-proxy Node.js:llä', () => {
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

  test('hakee hinnat (text/xml) ja vastaa kuten Shellyssä, avain ei näy lokissa eikä tilassa', async () => {
    const urls = [];
    const logs = [];
    const fakeFetch = async (url) => {
      urls.push(url);
      const q = new URL(url).searchParams;
      const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' })
        .format(new Date(Date.UTC(+q.get('periodStart').substring(0, 4), +q.get('periodStart').substring(4, 6) - 1, +q.get('periodStart').substring(6, 8), +q.get('periodStart').substring(8, 10)) + 3600e3));
      return new Response(entsoXml([date], q.get('in_Domain')), { status: 200, headers: { 'content-type': 'text/xml' } });
    };
    const px = await start({ config: { area: 'SE3', token: TOKEN, key: false }, port: 0, host: '127.0.0.1', code: variant(SRC, 'entso'), fetch: fakeFetch, log: (s) => logs.push(s) });
    try {
      const base = `http://127.0.0.1:${px.port}/prices`;
      await until(async () => (await (await fetch(`${base}?r=s`)).json()).days.length >= 1);
      assert.match(urls[0], /documentType=A44&in_Domain=10Y1001A1001A46L&out_Domain=10Y1001A1001A46L&periodStart=\d{12}&periodEnd=\d{12}&securityToken=/);
      const st = await (await fetch(`${base}?r=s`)).text();
      assert.ok(!st.includes(TOKEN));
      assert.equal(JSON.parse(st).src, 'ENTSO-E');
      assert.ok(logs.some(l => /proxy-entso: \d{4}-\d\d-\d\d: \d+ prices/.test(l)), logs.join('|'));
    } finally {
      px.stop();
    }
  });

  test('verkkovirhe, jonka viestissä on hakuosoite: avain peitetään lokissa ja tilassa', async () => {
    const logs = [];
    const px = await start({
      config: { area: 'SE3', token: TOKEN, key: false }, port: 0, host: '127.0.0.1', code: variant(SRC, 'entso'), log: (s) => logs.push(s),
      fetch: async (url) => { throw new Error('connect failed: ' + url); }
    });
    try {
      const base = `http://127.0.0.1:${px.port}/prices`;
      await until(async () => (await (await fetch(`${base}?r=s`)).json()).errTot >= 1);
      const st = await (await fetch(`${base}?r=s`)).json();
      assert.match(st.errMsg, /connect failed: https:\/\/web-api\.tp\.entsoe\.eu\/.*securityToken=\*\*\*/);
      assert.ok(!logs.join('\n').includes(TOKEN), logs.join('\n'));
    } finally {
      px.stop();
    }
  });
});

describe('proxyversiot yhteisestä lähdekoodista (after-build.js)', () => {
  test('kuhunkin vain oman lähteen koodi, ei merkintärivejä', () => {
    const np = variant(SRC, 'nordpool');
    const en = variant(SRC, 'entso');
    const ec = variant(SRC, 'energycharts');
    assert.deepEqual(PROXY_VARIANTS, ['nordpool', 'entso', 'energycharts']);
    for (const code of [np, en, ec]) {
      assert.doesNotMatch(code, /^\s*\/\/#/m);
      new Function(code);
    }
    assert.match(np, /dataportal-api\.nordpoolgroup\.com/);
    assert.doesNotMatch(np, /entsoe|EIC|securityToken|token/i);
    assert.match(en, /web-api\.tp\.entsoe\.eu/);
    assert.doesNotMatch(en, /nordpoolgroup|npArea/);
    assert.match(np, /let NAME = "proxy-nordpool";/);
    assert.match(en, /let NAME = "proxy-entso";/);
    //v11: Energy-Charts ja yhteiset lohkot (avaimen luku KVS:stä Nord Poolin ja Energy-Chartsin proxyssa, jotka toimivat Shellyssä)
    assert.match(ec, /api\.energy-charts\.info/);
    assert.match(ec, /let NAME = "proxy-energycharts";/);
    assert.doesNotMatch(ec, /nordpoolgroup|npArea|entsoe|EIC|securityToken|token/i);
    assert.doesNotMatch(np + en, /energy-charts|ecArea/);
    assert.match(np, /function keyRead/);
    assert.match(ec, /function keyRead/);
    assert.doesNotMatch(en, /function keyRead|keyBusy/);
  });

  test('virheelliset merkinnät huomataan', () => {
    assert.throws(() => variant('//#nordpool\nx', 'nordpool'), /without/);
    assert.throws(() => variant('//#end', 'nordpool'), /without a block/);
    assert.throws(() => variant('//#nordpool\n//#entso\n//#end\n//#end', 'nordpool'), /unexpected/);
    assert.throws(() => variant('//#muu\n//#end', 'nordpool'), /unexpected/);
    assert.throws(() => variant('//#nordpool,muu\n//#end', 'nordpool'), /unexpected/);
    //v11: lohko usealle versiolle (v11.1: viimeinen rivi on //end)
    assert.equal(variant('a\n//#nordpool,energycharts\nb\n//#end\nc', 'energycharts'), 'a\nb\nc\n//end');
    assert.equal(variant('a\n//#nordpool,energycharts\nb\n//#end\nc', 'entso'), 'a\nc\n//end');
  });

  test('koontiversiot (dist) vastaavat lähdekoodia', () => {
    for (const name of PROXY_VARIANTS) {
      const file = path.join(__dirname, '..', 'dist', 'proxy', `proxy-${name}.js`);
      assert.equal(fs.readFileSync(file, 'utf8'), proxyBuild(SRC, name), `dist/proxy-${name}.js: tee npm run build`);
    }
  });
});
