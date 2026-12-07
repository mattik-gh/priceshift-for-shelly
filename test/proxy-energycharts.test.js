/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * v11: Energy-Chartsin hintaproxyn (src/proxy/proxy.js, versio energycharts = dist/proxy/proxy-energycharts.js) testit
 * simulaattorissa. Proxy toimii Shellyssä kuten Nord Poolin proxy (avain KVS:stä) ja Node.js:llä.
 * Energy-Chartsin vastaukset muodostetaan tiedostossa sim/energycharts.js oikean rajapinnan rakenteen mukaan.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, assertAlive } = require('./helpers');
const { variant } = require('../after-build');
const { energyChartsHandler } = require('./sim/energycharts');
const { nordpoolHandler, dayStart, nextDate, defaultPrice } = require('./sim/nordpool');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'proxy', 'proxy.js'), 'utf8');
const EC = 'https://api.energy-charts.info/price?';

/**
 * Käynnistää simulaattorin ja proxyn (Shellyssä: alue skriptin alkuun, avain luodaan KVS:ään)
 *
 * @param {object} opts boot-asetukset sekä
 * @param {string} opts.area alue (oletus SE3)
 * @param {object} opts.cfg Node.js-asetukset (PROXY_CONFIG), jolloin alue ja avain annetaan niissä
 * @param {object} opts.ec energyChartsHandler-asetukset
 * @param {string} opts.src proxyn versio (energycharts tai nordpool, vertailuun)
 * @param {object} opts.mainCfg pääskriptin yleiset asetukset
 */
function ecSim(opts = {}) {
  const src = opts.src || 'energycharts';
  let code = variant(SRC, src).replace('  area: "",', `  area: "${opts.area || 'SE3'}",`);
  if (opts.cfg) {
    code = `let PROXY_CONFIG = ${JSON.stringify(Object.assign({ area: opts.area || 'SE3', ep: 'prices' }, opts.cfg))};\n` + code;
  }
  const sim = boot(Object.assign({ settle: false }, opts, { common: opts.mainCfg }));
  sim.net.other = src === 'energycharts' ? energyChartsHandler(opts.ec) : nordpoolHandler(opts.np);
  const request = sim.request;
  sim.pxKey = () => (opts.cfg && opts.cfg.key) || sim.kvs.get('priceshift-proxy-key') || '';
  sim.request = (query, name = '', headers) => request(query, name,
    headers ?? (name === 'prices' && sim.pxKey() ? [['Authorization', 'Bearer ' + sim.pxKey()]] : []));
  sim.proxy = sim.runScript(code, `proxy-${src}.js`);
  sim.settle();
  assertAlive(sim);

  /** Energy-Chartsin pyynnöt: parametrit */
  sim.ecReq = () => sim.otherHttpLog.filter(e => e.url.startsWith(EC)).map(e => Object.fromEntries(new URL(e.url).searchParams));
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
const cet = (date) => dayStart(date, 'Europe/Berlin');

describe('Energy-Charts-proxy: haut', () => {
  test('käynnistyessä haetaan tämän päivän hinnat: alue ja CET-päivä Unix-aikana, avain KVS:ään kuten Nord Poolin proxy', () => {
    const sim = ecSim({ start: '2026-11-03T10:00:00' });
    assert.deepEqual(sim.ecReq(), [{ bzn: 'SE3', start: String(cet('2026-11-03')), end: String(cet('2026-11-04') - 1) }]);
    const st = sim.pxStatus();
    assert.deepEqual(st.days, ['2026-11-03 96 x 900 s']);
    assert.equal(st.src, 'Energy-Charts');
    assert.equal(st.err, 0);
    assert.equal(st.stop, '');
    assert.match(sim.kvs.get('priceshift-proxy-key'), /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  });

  test('pakattu vastaus: hintalähde "Energy-Charts SE3" ja samat hinnat kuin lähteessä', () => {
    const sim = ecSim({ start: '2026-11-03T10:00:00' });
    const [source, st, sl, prices] = sim.packed('2026-11-03', '01:00');
    assert.equal(source, 'Energy-Charts SE3');
    assert.equal(st, cet('2026-11-03'));
    assert.equal(sl, 900);
    assert.deepEqual(prices, expected(defaultPrice, st, 96));
  });

  test('huomisen hinnat haetaan klo 13:33 CET + laitekohtainen viive, tarkistus ennen keskiyötä, eilinen poistuu', () => {
    const sim = ecSim({ start: '2026-11-03T10:00:00', mac: 'AABBCCDDEEA8' });
    sim.advanceTo('2026-11-03T14:35:30');
    assert.equal(sim.ecReq().length, 1);
    sim.advanceTo('2026-11-03T14:36:31');
    assert.deepEqual(sim.ecReq().map(r => Number(r.start)), [cet('2026-11-03'), cet('2026-11-04')]);
    sim.advanceTo('2026-11-04T01:30:00');
    assert.deepEqual(sim.pxStatus().days, ['2026-11-04 96 x 900 s']);
    //Huominen uudelleen klo 23:50 + viive (CET)
    assert.deepEqual(sim.ecReq().map(r => Number(r.start)), [cet('2026-11-03'), cet('2026-11-04'), cet('2026-11-04')]);
  });

  test('EET (FI): päivä kahdesta CET-päivästä', () => {
    const sim = ecSim({ start: '2026-11-03T10:00:00', area: 'fi' });
    //v11: toinen päivä pyyntöjen vähimmäisvälin jälkeen (ks. EC_GAP)
    sim.advance(2 * 60e3);
    assert.deepEqual(sim.ecReq().map(r => [r.bzn, Number(r.start)]), [['FI', cet('2026-11-02')], ['FI', cet('2026-11-03')]]);
    const [source, st, , prices] = sim.packed('2026-11-03', '02:00');
    assert.equal(source, 'Energy-Charts FI');
    assert.equal(st, dayStart('2026-11-03', 'Europe/Helsinki'));
    assert.deepEqual(prices, expected(defaultPrice, st, 96));
  });

  test('Italian alueet Energy-Chartsin omilla koodeilla (asetuksissa samat koodit kuin ENTSO-E:llä), Sveitsi mukana', () => {
    for (const [area, bzn] of [['IT-NORD', 'IT-North'], ['IT-CNOR', 'IT-Centre-North'], ['IT-SICI', 'IT-Sicily'], ['CH', 'CH'], ['BG', 'BG']]) {
      const sim = ecSim({ start: '2026-11-03T10:00:00', area });
      assert.equal(sim.ecReq()[0].bzn, bzn, area);
      assert.equal(sim.pxStatus().stop, '', area);
    }
  });

  test('tuntematon alue (myös MK, jota Energy-Chartsissa ei ole): selvä virhe, ei yhtään hakua', () => {
    for (const area of ['SE5', 'MK', 'PT']) {
      const sim = ecSim({ start: '2026-11-03T10:00:00', area });
      sim.advanceTo('2026-11-03T16:00:00');
      assert.equal(sim.ecReq().length, 0, area);
      assert.equal(sim.pxStatusRaw().stop, 'unknown area ' + area);
    }
  });

  for (const [date, n, area, tz, off] of [
    ['2026-10-25', 100, 'SE3', 'Europe/Berlin', '02:00'],
    ['2026-03-29', 92, 'SE3', 'Europe/Berlin', '01:00'],
    ['2026-10-25', 100, 'FI', 'Europe/Helsinki', '03:00'],
    ['2026-03-29', 92, 'FI', 'Europe/Helsinki', '02:00']
  ]) {
    test(`kellonsiirtopäivä ${date} (${area}): ${n} hintaa`, () => {
      const sim = ecSim({ start: `${date}T03:30:00`, area });
      sim.advance(2 * 60e3);
      const [, st, , prices] = sim.packed(date, off);
      assert.equal(st, dayStart(date, tz));
      assert.deepEqual(prices, expected(defaultPrice, st, n));
      const r = sim.ecReq().find(x => Number(x.start) === cet(date));
      assert.ok(r, JSON.stringify(sim.ecReq()));
      assert.equal(Number(r.end), cet(nextDate(date)) - 1);
    });
  }

  test('pyyntöraja 2/min: EET-käynnistyksessä tämä päivä heti (3 s välein), huominen aikaisintaan 70 s, tarkistus ennen keskiyötä', () => {
    const sim = ecSim({ start: '2026-11-03T16:00:00', area: 'FI' });
    const times = () => sim.otherHttpLog.filter(e => e.url.startsWith(EC)).map(e => e.t);
    sim.advance(10e3);
    let t = times();
    assert.equal(t.length, 2, 'eilisen viimeinen tunti ja tämä päivä heti');
    assert.ok(t[1] - t[0] >= 3e3 && t[1] - t[0] < 5e3, `väli ${(t[1] - t[0]) / 1000} s`);
    const q = (date) => sim.request(`fields=px&f=p&start=${date}T00:00:00%2b02:00&end=${date}T23:59:59%2b02:00`, 'prices');
    assert.equal(q('2026-11-03').code, 200, 'tämän päivän hinnat valmiina');
    //Huominen vasta 70 s ensimmäisestä: Retry-After kertoo sen (+ 30 s)
    const r = q('2026-11-04');
    assert.equal(r.code, 503);
    const ra = Number((r.headers.find(h => h[0] === 'Retry-After') || [])[1]);
    //Käynnistyksestä on kulunut jo osa 70 sekunnista: Retry-After 30 s + jäljellä oleva aika
    assert.ok(ra > 40 && ra <= 100, `Retry-After ${ra}`);
    sim.advance(3 * 60e3);
    assert.deepEqual(sim.pxStatus().days, ['2026-11-02 4 x 900 s', '2026-11-03 96 x 900 s', '2026-11-04 96 x 900 s']);
    assert.equal(sim.pxStatus().errTot, 0);
    //Tarkistus ennen keskiyötä: kaksi CET-päivää (EET)
    sim.advanceTo('2026-11-04T01:30:00');
    t = times();
    assert.equal(t.length, 5);
    for (let i = 1; i < t.length; i++) {
      assert.ok(t[i] - t[i - 1] >= 3e3, `väli ${(t[i] - t[i - 1]) / 1000} s`);
      if (i >= 2) {
        assert.ok(t[i] - t[i - 2] >= 70e3, `kolme pyyntöä ${(t[i] - t[i - 2]) / 1000} s:ssa`);
      }
    }
    assert.ok(t[2] - t[0] < 105e3, `huominen ${(t[2] - t[0]) / 1000} s`);
    assert.ok(t[4] - t[3] < 5e3, 'tarkistuksen päivät 3 s välein');
  });

  test('tunnin hinnat (3600 s): 24 hintaa', () => {
    const sim = ecSim({ start: '2026-11-03T10:00:00', ec: { sl: 3600 } });
    assert.deepEqual(sim.pxStatus().days, ['2026-11-03 24 x 3600 s']);
  });
});

describe('Energy-Charts-proxy: julkaisu, pyyntöraja ja virheelliset vastaukset', () => {
  test('hintoja ei vielä julkaistu (404): huominen haetaan, kun julkaistaan', () => {
    let published = false;
    const sim = ecSim({ start: '2026-11-03T14:00:00', ec: { published: (d) => d <= '2026-11-03' || published } });
    sim.advanceTo('2026-11-03T14:45:00');
    assert.equal(sim.pxStatus().errMsg, 'not published yet');
    published = true;
    sim.advanceTo('2026-11-03T15:15:00');
    assert.equal(sim.pxStatus().days.length, 2);
    assert.equal(sim.pxStatus().err, 0);
  });

  test('liikaa pyyntöjä (429): seuraava yritys aikaisintaan otsakkeen Retry-After ajan päästä', () => {
    let limited = true;
    const sim = ecSim({ start: '2026-11-03T10:00:00', settle: false, ec: { res: () => limited ? { code: 429, headers: { 'Retry-After': '600' }, body: 'Too Many Requests' } : null } });
    assert.equal(sim.ecReq().length, 1);
    assert.match(sim.pxStatus().errMsg, /code 429/);
    limited = false;
    //Ilman otsaketta uusi yritys 1 min päästä - otsakkeen mukaan vasta 10 min päästä
    sim.advance(9 * 60e3);
    assert.equal(sim.ecReq().length, 1, 'ei ennen Retry-After-aikaa');
    sim.advance(2 * 60e3);
    assert.equal(sim.ecReq().length, 2);
    assert.deepEqual(sim.pxStatus().days, ['2026-11-03 96 x 900 s']);
  });

  test('429 ja lyhyt Retry-After: oma 1 min odotus pysyy', () => {
    let n = 0;
    const sim = ecSim({ start: '2026-11-03T10:00:00', ec: { res: () => (n++ === 0 ? { code: 429, headers: { 'Retry-After': '5' }, body: '' } : null) } });
    sim.advanceTo('2026-11-03T10:10:00');
    const t = sim.otherHttpLog.filter(e => e.url.startsWith(EC)).map(e => e.t);
    assert.equal(t.length, 2);
    assert.ok((t[1] - t[0]) / 1000 >= 60, `väli ${(t[1] - t[0]) / 1000} s`);
  });

  test('kelpaamaton vastaus ei mene välimuistiin eikä kaada skriptiä', () => {
    const a = cet('2026-11-03');
    const ok = (price, from = a, to = cet('2026-11-04') - 900) => {
      const t = [];
      for (let x = from; x <= to; x += 900) t.push(x);
      return JSON.stringify({ unix_seconds: t, price: t.map(price), unit: 'EUR / MWh' });
    };
    for (const [name, body] of [
      ['tyhjä', ''],
      ['ei JSON', 'not json'],
      ['ei listoja', '{"license_info":"x"}'],
      ['tyhjät listat', '{"unix_seconds":[],"price":[]}'],
      ['puuttuva hinta (null)', ok((t) => t === a + 3600 ? null : 50)],
      ['hinta tekstinä', ok((t) => t === a ? '50' : 50)],
      ['alkaa myöhemmin', ok(() => 50, a + 900)],
      ['vajaa päivä', ok(() => 50, a, cet('2026-11-04') - 1800)],
      ['liikaa', ok(() => 50, a, cet('2026-11-04'))],
      ['eri pituiset listat', JSON.stringify({ unix_seconds: [a, a + 900], price: [1] })],
      ['aukko', JSON.stringify({ unix_seconds: Array.from({ length: 96 }, (_, i) => a + (i < 50 ? i : i + 1) * 900 - (i === 95 ? 900 : 0)), price: Array(96).fill(1) })],
      ['liian suuri hinta', ok((t) => t === a ? 99999999 : 50)]
    ]) {
      const sim = ecSim({ start: '2026-11-03T10:00:00', ec: { res: () => ({ code: 200, body }) } });
      assertAlive(sim);
      assert.equal(sim.pxStatus().days.length, 0, name);
      assert.match(sim.pxStatus().errMsg, /invalid data|SyntaxError|JSON|Unexpected/, name);
    }
  });

  test('negatiiviset hinnat ja nolla', () => {
    const price = (ts) => ((ts / 900) % 3) - 1.25;
    const sim = ecSim({ start: '2026-11-03T10:00:00', ec: { price } });
    const [, st, , prices] = sim.packed('2026-11-03', '01:00');
    assert.deepEqual(prices, expected(price, st, 96));
  });
});

describe('Energy-Charts- ja Nord Pool -proxy antavat pääskriptille samat hinnat', () => {
  const ext = { 'priceshift-ext': "[1,'http://localhost/script/2/prices','abcd-efgh-2345']", 'priceshift-proxy-key': 'abcd-efgh-2345' };
  const mem = (sim) => [0, 1].map(i => ({ p: sim.evaluate(`_.p[${i}]`), st: sim.evaluate(`_.s.p[${i}].st`), sl: sim.evaluate(`_.s.p[${i}].sl`) }));

  for (const [name, startAt, until, area] of [
    ['SE3, tämä päivä ja huominen', '2026-11-03T10:00:00', '2026-11-03T15:10:00', 'SE3'],
    ['FI, tämä päivä ja huominen', '2026-11-03T10:00:00', '2026-11-03T15:10:00', 'FI'],
    ['FI, talviaikaan siirtyminen', '2026-10-25T10:00:00', '2026-10-25T10:05:00', 'FI'],
    ['SE3, kesäaikaan siirtyminen', '2026-03-29T10:00:00', '2026-03-29T10:05:00', 'SE3']
  ]) {
    test(name, () => {
      const run = (src) => {
        const sim = ecSim({ src, start: startAt, area, mainCfg: { g: 'px' }, kvs: ext });
        if (until) {
          sim.advanceTo(until);
        }
        assertAlive(sim);
        assert.equal(sim.fetchCount(), 0, 'ei Eleringin hakuja');
        return sim;
      };
      const e = run('energycharts');
      const n = run('nordpool');
      assert.equal(e.status(0).s.ps, `Energy-Charts ${area}`);
      assert.equal(n.status(0).s.ps, `Nord Pool ${area}`);
      const me = mem(e);
      assert.ok(me[0].p.length >= 92 * 3);
      assert.deepEqual(me, mem(n));
    });
  }
});

describe('Energy-Charts-proxy Node.js:llä', () => {
  test('avain annetaan asetuksissa (ei KVS:ää), hinnat kuten Shellyssä', () => {
    const sim = ecSim({ start: '2026-11-03T10:00:00', cfg: { key: 'wxyz-2345-6789' } });
    assert.equal(sim.kvs.has('priceshift-proxy-key'), false);
    assert.equal(sim.request('r=s', 'prices', []).code, 401);
    assert.deepEqual(sim.pxStatus().days, ['2026-11-03 96 x 900 s']);
  });
});

describe('Energy-Charts-proxy: v11 lisäykset', () => {
  test('Retry-After enintään 1 h, ja lokiin seuraavan yrityksen aika', () => {
    let limited = true;
    const sim = ecSim({ start: '2026-11-03T10:00:00', settle: false, ec: { res: () => limited ? { code: 429, headers: { 'Retry-After': '99999' }, body: '' } : null } });
    const st = sim.pxStatusRaw();
    assert.ok(st.next - sim.epoch() <= 3600 && st.next - sim.epoch() > 3500, `odotus ${st.next - sim.epoch()} s`);
    assert.ok(sim.logs.some(l => /the source asked to wait 3600 s, next request in 3600 s/.test(l.msg)));
    limited = false;
    sim.advance(3601e3);
    assert.deepEqual(sim.pxStatus().days, ['2026-11-03 96 x 900 s']);
  });

  test('poistumisilmoitus (deprecated: true): tilaan dep = 1 ja lokiin, poistuu kun ilmoitusta ei enää ole', () => {
    let dep = true;
    const h = energyChartsHandler();
    const sim = ecSim({ start: '2026-11-03T10:00:00', ec: { res: (url) => { const r = h(url); return dep ? Object.assign({}, r, { body: r.body.replace('"deprecated":false', '"deprecated":true') }) : null; } } });
    assert.equal(sim.pxStatusRaw().dep, 1);
    assert.ok(sim.logs.some(l => /the interface of Energy-Charts will be discontinued/.test(l.msg)));
    assert.deepEqual(sim.pxStatus().days, ['2026-11-03 96 x 900 s'], 'hinnat käytetään silti');
    dep = false;
    sim.advanceTo('2026-11-03T15:10:00');
    assert.equal(sim.pxStatusRaw().dep, 0);
  });

  test('asetusvirhe (tuntematon alue): 503 ilman Retry-After-otsaketta, pääskripti näkee virheen', () => {
    const sim = ecSim({ start: '2026-11-03T10:00:00', area: 'XX' });
    const r = sim.request('fields=px&f=p&start=2026-11-03T00:00:00%2b02:00&end=2026-11-03T23:59:59%2b02:00', 'prices');
    assert.equal(r.code, 503);
    assert.ok(!r.headers.some(h => h[0] === 'Retry-After'));
  });
});
