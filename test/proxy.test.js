/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Nord Poolin hintaproxyn (src/proxy/proxy.js, versio nordpool = dist/proxy/proxy-nordpool.js) testit simulaattorissa
 *
 * Proxy ajetaan toisena skriptinä samassa simuloidussa laitteessa (sim.runScript), ja Nord Poolin vastaukset
 * muodostetaan tiedostossa sim/nordpool.js. Pääskriptin kanssa yhdessä: osoite http://localhost/script/2/prices.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { boot, assertAlive } = require('./helpers');
const { nordpoolHandler, nordpoolJson, dayStart, nextDate, localText, tzOffset, defaultPrice } = require('./sim/nordpool');

const { variant } = require('../after-build');
const SRC = path.join(__dirname, '..', 'src', 'proxy', 'proxy.js');
const NP = 'https://dataportal-api.nordpoolgroup.com/api/DayAheadPriceIndices?market=DayAhead&currency=EUR&resolutionInMinutes=15&indexNames=';

/**
 * Käynnistää simulaattorin ja proxyn
 *
 * @param {object} opts boot-asetukset sekä
 * @param {object} opts.cfg proxyn asetukset (area, tz)
 * @param {object} opts.np nordpoolHandler-asetukset
 * @param {object} opts.mainCfg pääskriptin yleiset asetukset (oletus: Suomi)
 * @param {function} opts.elering (sim, url) => Eleringin vastaus
 */
function proxySim(opts = {}) {
  //Alue asetetaan skriptin alkuun kuten käyttäjä Shellyssä (ei oletusta), Node.js:llä PROXY_CONFIG
  let code = variant(fs.readFileSync(SRC, 'utf8'), 'nordpool').replace('  area: "",', '  area: "SE3",');
  if (opts.recheckOff) {
    //Käyttäjä muuttaa asetuksen skriptin alussa
    code = code.replace('  recheck: true,\n', '  recheck: false,\n');
    assert.ok(code.includes('  recheck: false,\n'));
  }

  //Node.js-ajo (PROXY_CONFIG): asetukset annetaan siinä, ja JSON ja CSV ovat käytössä (Shellyssä vain pakattu muoto)
  if (opts.cfg || opts.node) {
    code = `let PROXY_CONFIG = ${JSON.stringify(Object.assign({ area: 'SE3', ep: 'prices' }, opts.cfg))};\n` + code;
  }
  const sim = boot(Object.assign({ settle: false }, opts, { common: opts.mainCfg }));
  sim.net.other = nordpoolHandler(opts.np);
  if (opts.noTime) {
    //Laitteen kelloa ei ole vielä asetettu proxyn käynnistyessä
    sim.timeSynced = false;
  }
  if (opts.elering) {
    //Eleringin osoitteen vastaus (url) => teksti, ennen käynnistystä
    sim.net.body = (url) => opts.elering(sim, url);
  }
  //v11: proxyn avain (luodaan ensimmäisellä käynnistyksellä KVS:ään): testien pyynnöt proxylle lähettävät sen kuten pääskripti
  //(myös käynnistyksen aikana). Pääskriptin omat pyynnöt (http://localhost/script/...) antavat otsakkeensa itse
  const request = sim.request;
  sim.pxKey = () => sim.kvs.get('priceshift-proxy-key') || '';
  sim.request = (query, name = '', headers) => request(query, name,
    headers ?? (name === 'prices' && sim.pxKey() ? [['Authorization', 'Bearer ' + sim.pxKey()]] : []));
  if (opts.keyGetFail) {
    //v11: avaimen luku KVS:stä epäonnistuu (muu virhe kuin puuttuva avain)
    sim.kvsGetFailKeys.push('priceshift-proxy-key');
  }
  sim.proxy = sim.runScript(code, 'proxy-nordpool.js');
  sim.settle();
  assertAlive(sim);


  /** Nord Poolin pyynnöt (päivämäärät) */
  sim.npDates = () => sim.otherHttpLog.filter(e => e.url.startsWith(NP)).map(e => new URL(e.url).searchParams.get('date'));
  /** Proxyn tila, päivät lyhyesti muodossa "2026-11-03 96 x 900 s" (tarkat tiedot: pxStatusRaw) */
  sim.pxStatusRaw = () => JSON.parse(sim.request('r=s', 'prices').body);
  sim.pxStatus = () => {
    const st = sim.pxStatusRaw();
    st.days = st.days.map(x => `${x.d} ${x.n} x ${x.sl} s`);
    return st;
  };
  /** Hintapyyntö proxylle kuten pääskripti sen tekee */
  sim.px = (start, end) => sim.request(`fields=px&f=csv&start=${start.replace('+', '%2b')}&end=${end.replace('+', '%2b')}`, 'prices');
  /** Pakattu vastaus (f=p) kuten pääskripti sen pyytää: { code, st (ensimmäisen hinnan alku), sl, prices [EUR/MWh] } */
  sim.packed = (start, end) => {
    const res = sim.request(`fields=px&f=p&start=${start.replace('+', '%2b')}&end=${end.replace('+', '%2b')}`, 'prices');
    if (res.code !== 200) {
      return { code: res.code };
    }
    const f = res.body.split(';');
    const raw = Buffer.from(f[6], 'base64');
    const prices = [];
    for (let i = 0; i < raw.length; i += 3) {
      prices.push(((raw[i] << 16 | raw[i + 1] << 8 | raw[i + 2]) - 8388608) / 100);
    }
    return { code: 200, st: Number(f[4]), sl: Number(f[5]), prices };
  };
  return sim;
}

/** CSV-rivit [aikaleima, päivämäärä, hinta] */
const rows = (body) => body.trim().split('\n').slice(1).map(r => r.split(';').map(v => v.replace(/"/g, '')));

/** Hinta Eleringin CSV:n tapaan tekstinä: desimaalipilkku, ei loppunollia (21,23 21,2 21) */
const priceTxt = (v) => {
  const c = Math.round(v * 100);
  const f = Math.abs(c) % 100;
  return (c < 0 ? '-' : '') + Math.floor(Math.abs(c) / 100) + (f === 0 ? '' : ',' + String(f).padStart(2, '0').replace(/0$/, ''));
};

describe('hintaproxy: haut', () => {
  test('käynnistyessä haetaan tämän päivän hinnat (CET), aamupäivällä ei huomisen', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00' });
    assert.deepEqual(sim.npDates(), ['2026-11-03']);
    assert.equal(sim.otherHttpLog[0].url, `${NP}SE3&date=2026-11-03`);
    const st = sim.pxStatus();
    assert.deepEqual(st.days, ['2026-11-03 96 x 900 s']);
    assert.equal(st.err, 0);
    assert.equal(st.area, 'SE3');
  });

  test('huomisen hinnat haetaan klo 13:33 CET + laitekohtainen viive', () => {
    //MAC päättyy A8 -> viive floor((168 * 173 mod 256) * 300 / 255) = 160 s
    const sim = proxySim({ start: '2026-11-03T10:00:00', mac: 'AABBCCDDEEA8' });
    assert.equal(sim.pxStatus().delay, 160);
    sim.advanceTo('2026-11-03T14:35:30'); //13:35:30 CET
    assert.deepEqual(sim.npDates(), ['2026-11-03']);
    sim.advanceTo('2026-11-03T14:36:31');
    assert.deepEqual(sim.npDates(), ['2026-11-03', '2026-11-04']);
    assert.equal(sim.pxStatus().days.length, 2);
  });

  test('keskiyöllä eilinen poistuu, eikä tätä päivää haeta uudelleen (huominen tarkistettiin ennen keskiyötä)', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00' });
    sim.advanceTo('2026-11-04T01:30:00'); //00:30 CET
    assert.deepEqual(sim.npDates(), ['2026-11-03', '2026-11-04', '2026-11-04']);
    assert.deepEqual(sim.pxStatus().days, ['2026-11-04 96 x 900 s']);
    sim.advanceTo('2026-11-04T14:40:00');
    assert.deepEqual(sim.npDates(), ['2026-11-03', '2026-11-04', '2026-11-04', '2026-11-05']);
  });

  test('ilman kellonaikaa ei haeta', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', settle: false });
    sim.timeSynced = false;
    sim.advanceTo('2026-11-03T10:05:00');
    //Ensimmäinen haku tehtiin jo käynnistyksessä (proxySim odottaa); sen jälkeen ei uusia
    const n = sim.npDates().length;
    sim.advanceTo('2026-11-03T16:00:00');
    assert.equal(sim.npDates().length, n);
  });

  test('epäonnistunut haku: uusi yritys 1 min, 5 min ja sitten 15 min välein, ei pommitusta', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', np: { res: () => ({ code: 500, body: 'error' }) } });
    sim.advanceTo('2026-11-03T11:00:00');
    const times = sim.otherHttpLog.filter(e => e.url.startsWith(NP)).map(e => e.t);
    const gaps = times.slice(1).map((t, i) => Math.round((t - times[i]) / 1000));
    //1 min, 5 min, sitten 15 min (loop ajetaan 30 s välein, joten +0...30 s)
    assert.ok(gaps[0] >= 60 && gaps[0] <= 90, `väli ${gaps[0]}`);
    assert.ok(gaps[1] >= 300 && gaps[1] <= 330, `väli ${gaps[1]}`);
    assert.ok(gaps.slice(2).every(g => g >= 900 && g <= 930), `välit ${gaps}`);
    assert.ok(times.length <= 6, `pyyntöjä ${times.length} tunnissa`);
    const st = sim.pxStatus();
    assert.equal(st.days.length, 0);
    assert.match(st.errMsg, /code 500/);
    assert.equal(st.errTot, times.length);
  });

  test('hintoja ei vielä julkaistu (tyhjä lista): huominen haetaan, kun julkaistaan', () => {
    let published = false;
    const sim = proxySim({ start: '2026-11-03T14:00:00', np: { published: (d) => d <= '2026-11-03' || published } });
    sim.advanceTo('2026-11-03T14:45:00');
    assert.match(sim.pxStatus().errMsg, /not published yet/);
    assert.equal(sim.pxStatus().stop, '');
    assert.ok(sim.pxStatus().errTs > 0);
    published = true;
    sim.advanceTo('2026-11-03T15:15:00');
    assert.equal(sim.pxStatus().days.length, 2);
    assert.equal(sim.pxStatus().err, 0);
  });

  test('kelpaamaton vastaus ei mene välimuistiin eikä kaada skriptiä', () => {
    const date = '2026-11-03';
    const good = nordpoolJson(date, 'SE3');
    const bad = [
      '',
      'not json',
      '{"multiIndexEntries":[]}',
      good.replace(/"SE3":(\d+\.\d+)/, '"SE3":abc'),
      good.replace(/,\{"deliveryStart":"2026-11-03T05:00:00Z"[^}]*\}\}/, ''),
      good.replace(/"SE3":/g, '"SE4":'),
      good.replace(/"SE3":(\d+\.\d+)/, '"SE3":99999999')
    ];
    for (const body of bad) {
      const sim = proxySim({ start: '2026-11-03T10:00:00', np: { res: () => ({ code: 200, body }) } });
      assertAlive(sim);
      assert.equal(sim.pxStatus().days.length, 0, body.substring(0, 40));
      assert.ok(sim.pxStatus().errTot >= 1);
    }
  });

  test('rivien järjestys tarkistetaan: vaihtuneet, toistuneet ja puuttuvat rivit hylätään (ketju alku = edellisen loppu)', () => {
    const date = '2026-11-03';
    const good = nordpoolJson(date, 'SE3');
    const entries = good.match(/\{"deliveryStart":[^}]*\}\}/g);
    assert.equal(entries.length, 96);
    const withEntries = (list) => good.replace(entries.join(','), list.join(','));
    const swapped = entries.slice(); [swapped[10], swapped[11]] = [swapped[11], swapped[10]];
    const repeated = entries.slice(); repeated[20] = repeated[19];
    const shifted = entries.slice(0, 50).concat(entries.slice(51), [entries[95]]);
    for (const [name, body] of [['vaihtuneet', withEntries(swapped)], ['toistunut', withEntries(repeated)], ['puuttuva ja viimeinen kahdesti', withEntries(shifted)], ['puuttuva', withEntries(entries.slice(0, 40).concat(entries.slice(41)))]]) {
      const sim = proxySim({ start: '2026-11-03T10:00:00', np: { res: () => ({ code: 200, body }) } });
      assertAlive(sim);
      assert.equal(sim.pxStatus().days.length, 0, name);
      assert.match(sim.pxStatus().errMsg, /invalid data/, name);
    }
    //Ehjä kelpaa
    const sim = proxySim({ start: '2026-11-03T10:00:00', np: { res: () => ({ code: 200, body: withEntries(entries) }) } });
    assert.equal(sim.pxStatus().days.length, 1);
  });

  test('v11: katkennut vastaus, väärä ensimmäinen hinta ja vajaa päivä hylätään (invalid data)', () => {
    const date = '2026-11-03';
    const good = nordpoolJson(date, 'SE3');
    const entries = good.match(/\{"deliveryStart":[^}]*\}\}/g);
    const withEntries = (list) => good.replace(entries.join(','), list.join(','));
    for (const [name, body] of [
      ['katkennut kesken listan', good.substring(0, Math.floor(good.length / 2))],
      ['ensimmäinen hinta puuttuu (alkaa 00:15)', withEntries(entries.slice(1))],
      ['viimeinen hinta puuttuu (päivä vajaa)', withEntries(entries.slice(0, 95))]
    ]) {
      const sim = proxySim({ start: '2026-11-03T10:00:00', np: { res: () => ({ code: 200, body }) } });
      assertAlive(sim);
      assert.equal(sim.pxStatus().days.length, 0, name);
      assert.match(sim.pxStatus().errMsg, /invalid data/, name);
    }
  });

  test('v11: 429 ja Retry-After: pidempi odotus noudatetaan, lyhyempi ei lyhennä omaa 1 min odotusta', () => {
    for (const [after, min] of [['1200', 1200], ['10', 60]]) {
      let n = 0;
      const sim = proxySim({ start: '2026-11-03T10:00:00', np: { res: () => (n++ === 0 ? { code: 429, headers: { 'Retry-After': after }, body: '' } : null) } });
      sim.advanceTo('2026-11-03T11:00:00');
      const t = sim.otherHttpLog.filter(e => e.url.startsWith(NP)).map(e => e.t);
      assert.equal(t.length, 2, after);
      assert.ok((t[1] - t[0]) / 1000 >= min && (t[1] - t[0]) / 1000 < min + 60, `Retry-After ${after}: väli ${(t[1] - t[0]) / 1000} s`);
      assert.deepEqual(sim.pxStatus().days, ['2026-11-03 96 x 900 s']);
    }
  });

  test('tuntematon alue: selvä virhe käynnistyksessä, ei yhtään hakua', () => {
    for (const area of ['SE5', 'UK', 'DE', 'xx']) {
      const sim = proxySim({ start: '2026-11-03T10:00:00', cfg: { area } });
      sim.advanceTo('2026-11-04T16:00:00');
      assertAlive(sim);
      assert.equal(sim.npDates().length, 0, `${area}: ei hakuja`);
      assert.equal(sim.pxStatus().stop, `unknown area ${area.toUpperCase()}`);
      assert.ok(sim.logLines().some(l => l.includes(`unknown area ${area.toUpperCase()}`)));
      assert.equal(sim.px('2026-11-04T00:00:00+01:00', '2026-11-04T23:59:59+01:00').code, 503);
    }
  });

  test('alue puuttuu (ei oletusta): selvä virhe käynnistyksessä, ei yhtään hakua', () => {
    for (const cfg of [{ area: '' }, { area: undefined }]) {
      const sim = proxySim({ start: '2026-11-03T10:00:00', cfg });
      sim.advanceTo('2026-11-03T16:00:00');
      assert.deepEqual(sim.npDates(), []);
      assert.equal(sim.pxStatus().stop, 'area not set');
      assert.ok(sim.logLines().some(l => l.includes('proxy-nordpool: area not set')));
    }
    //Skriptin tiedostossa ei ole oletusaluetta
    assert.match(variant(fs.readFileSync(SRC, 'utf8'), 'nordpool'), /^  area: "",$/m);
  });

  test('aikavyöhyke päätellään alueesta (FI, EE, LV, LT: EET, muut CET)', () => {
    for (const [area, tz] of [['FI', 2], ['ee', 2], ['LV', 2], ['LT', 2], ['SE3', 1], ['NO1', 1], ['DE-LU', 1], ['DE_LU', 1], ['PL', 1]]) {
      const sim = proxySim({ start: '2026-11-03T10:00:00', cfg: { area } });
      const st = sim.pxStatus();
      assert.equal(st.tz, tz, area);
      assert.equal(st.stop, '', area);
    }
  });

  test('onnistunut haku kirjataan lokiin', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00' });
    assert.ok(sim.logLines().some(l => /proxy-nordpool: 2026-11-03: 96 prices, request \d+ ms, parsing \d+ ms/.test(l)), sim.logLines().slice(-3).join('|'));
  });

  test('listan jälkeiset kentät eivät sekoitu hintoihin', () => {
    const extra = (body) => body.replace(/\]\}$/, '],"blocks":[{"deliveryStart":"2026-11-03T05:00:00Z","entryPerArea":{"SE3":1.00}}]}');
    const sim = proxySim({ node: true, start: '2026-11-03T10:00:00', np: { res: (url) => ({ code: 200, body: extra(nordpoolJson(new URL(url).searchParams.get('date'), 'SE3')) }) } });
    const r = rows(sim.px('2026-11-03T00:00:00+01:00', '2026-11-03T23:59:59+01:00').body);
    assert.equal(r.length, 96);
    assert.ok(!r.some(x => x[2] === '1,00'));
  });

  test('alueen nimi: pienet kirjaimet ja alaviiva sallitaan, DE-LU haetaan Nord Poolin omalla koodilla', () => {
    for (const [area, np, shown] of [['se3', 'SE3', 'SE3'], ['DE-LU', 'GER', 'DE-LU'], ['DE_LU', 'GER', 'DE-LU'], ['de_lu', 'GER', 'DE-LU'], ['no1', 'NO1', 'NO1']]) {
      const sim = proxySim({ start: '2026-11-03T10:00:00', cfg: { area } });
      assert.equal(sim.otherHttpLog[0].url, `${NP}${np}&date=2026-11-03`, area);
      assert.equal(sim.pxStatus().area, shown);
      const res = sim.px('2026-11-03T00:00:00+01:00', '2026-11-03T23:59:59+01:00');
      assert.equal(res.code, 200, area);
      assert.ok(res.body.startsWith(`"Timestamp (UTC)";"Date (local)";"NPS ${shown}"\n`));
      assert.ok(!res.body.includes('GER'));
      assert.equal(rows(res.body).length, 96);
    }
  });
});

describe('hintaproxy: vastaukset', () => {
  test('CSV Eleringin muodossa: aikaleima, paikallinen aika ja hinta EUR/MWh desimaalipilkulla', () => {
    const sim = proxySim({ node: true, start: '2026-11-03T10:00:00' });
    const res = sim.px('2026-11-03T00:00:00+01:00', '2026-11-03T23:59:59+01:00');
    assert.equal(res.code, 200);
    assert.equal(JSON.stringify(res.headers), JSON.stringify([['Content-Type', 'application/octet-stream']]));
    assert.ok(res.body.startsWith('"Timestamp (UTC)";"Date (local)";"NPS SE3"\n'));
    assert.ok(res.body.endsWith('\n'));
    const r = rows(res.body);
    const st = dayStart('2026-11-03', 'Europe/Berlin');
    assert.equal(r.length, 96);
    r.forEach((row, i) => {
      const ts = st + i * 900;
      assert.deepEqual(row, [String(ts), localText(ts, 'Europe/Berlin'), priceTxt(defaultPrice(ts))]);
    });
    assert.equal(r[0][1], '03.11.2026 00:00');
    assert.equal(r[95][1], '03.11.2026 23:45');
    assert.equal(sim.pxStatus().req, 1);
  });

  test('negatiiviset hinnat ja nolla', () => {
    const sim = proxySim({ node: true, start: '2026-11-03T10:00:00', np: { price: (ts) => [-1.5, 0, -0.01, 12.3][Math.floor(ts / 900) % 4] } });
    const r = rows(sim.px('2026-11-03T00:00:00+01:00', '2026-11-03T23:59:59+01:00').body);
    assert.deepEqual(new Set(r.map(x => x[2])), new Set(['-1,5', '0', '-0,01', '12,3']));
  });

  test('JSON Eleringin muodossa (oletus): {"success":true,"data":{"<alue>":[{"timestamp":..,"price":..}]}}, sama data kuin CSV:ssä', () => {
    const sim = proxySim({ node: true, start: '2026-11-03T10:00:00' });
    const q = 'start=2026-11-03T00:00:00%2b01:00&end=2026-11-03T23:59:59%2b01:00';
    const res = sim.request(q, 'prices');
    assert.equal(res.code, 200);
    assert.equal(JSON.stringify(res.headers), JSON.stringify([['Content-Type', 'application/json']]));
    //Kuten Eleringillä: ei välilyöntejä eikä rivinvaihtoja, hinta neljällä desimaalilla
    assert.match(res.body, /^\{"success":true,"data":\{"se3":\[\{"timestamp":\d+,"price":-?\d+\.\d{4}\}(,\{"timestamp":\d+,"price":-?\d+\.\d{4}\})*\]\}\}$/);
    const j = JSON.parse(res.body).data.se3;
    const st = dayStart('2026-11-03', 'Europe/Berlin');
    assert.equal(j.length, 96);
    j.forEach((x, i) => {
      assert.equal(x.timestamp, st + i * 900);
      assert.equal(x.price, Math.round(defaultPrice(x.timestamp) * 100) / 100);
    });
    //Sama data kuin CSV:ssä, f=json sama kuin oletus
    assert.deepEqual(rows(sim.px('2026-11-03T00:00:00+01:00', '2026-11-03T23:59:59+01:00').body).map(r => [Number(r[0]), Number(r[2].replace(',', '.'))]),
      j.map(x => [x.timestamp, x.price]));
    assert.equal(sim.request(q + '&f=json', 'prices').body, res.body);
  });

  test('JSON: negatiiviset hinnat ja nolla neljällä desimaalilla, alueen avain pienillä kirjaimilla', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', cfg: { area: 'de_lu' }, np: { price: (ts) => [-1.5, 0, -0.01, 12.3][Math.floor(ts / 900) % 4] } });
    const body = sim.request('f=json&start=2026-11-03T00:00:00%2b01:00&end=2026-11-03T00:45:00%2b01:00', 'prices').body;
    assert.ok(body.startsWith('{"success":true,"data":{"de-lu":['));
    assert.deepEqual(new Set(body.match(/"price":[^}]+/g)), new Set(['"price":-1.5000', '"price":0.0000', '"price":-0.0100', '"price":12.3000']));
    assert.equal(JSON.parse(body).data['de-lu'].length, 4);
  });

  test('Shellyssä vain pakattu muoto: JSON ja CSV 400 (not_on_shelly), tila toimii', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00' });
    const q = 'start=2026-11-03T00:00:00%2b01:00&end=2026-11-03T23:59:59%2b01:00';
    for (const f of ['', 'f=json&', 'f=csv&']) {
      const r = sim.request(f + q, 'prices');
      assert.equal(r.code, 400, f);
      assert.deepEqual(JSON.parse(r.body), { success: false, error: 'not_on_shelly', message: 'JSON and CSV only on Node.js, a Shelly proxy gives only the packed format (f=p)' });
    }
    assert.equal(sim.packed('2026-11-03T00:00:00+01:00', '2026-11-03T23:59:59+01:00').prices.length, 96);
    assert.equal(sim.request('r=s', 'prices').code, 200);
    assert.equal(sim.pxStatus().req, 1);
  });

  test('pakatun vastauksen voi purkaa docs/unpack.fi.md:n funktiolla (kentät: alkuhetki, jakson pituus, hinnat)', () => {
    const md = fs.readFileSync(path.join(__dirname, '..', 'docs', 'unpack.fi.md'), 'utf8');
    const ctx = vm.createContext({ atob: (s) => Buffer.from(s, 'base64').toString('latin1'), Date });
    vm.runInContext(md.split('```js')[1].split('```')[0] + '\nthis.unpackPrices = unpackPrices;', ctx);
    const sim = proxySim({ start: '2026-11-03T10:00:00', np: { price: (ts) => [-1.5, 0, 238.91, 12.3][Math.floor(ts / 900) % 4] } });
    const f = sim.request('fields=px&f=p&start=2026-11-03T00:00:00%2b01:00&end=2026-11-03T23:59:59%2b01:00', 'prices').body.split(';');
    //Ilman ALV:tä ja siirtoa: hinta c/kWh = EUR/MWh / 10
    const rows = JSON.parse(JSON.stringify(ctx.unpackPrices(f[6], Number(f[4]), Number(f[5]), 0, 0, 0)));
    const ref = sim.packed('2026-11-03T00:00:00+01:00', '2026-11-03T23:59:59+01:00');
    assert.equal(rows.length, 96);
    rows.forEach((r, i) => {
      assert.equal(r[0], ref.st + i * 900);
      assert.ok(Math.abs(r[1] - ref.prices[i] / 10) < 1e-9, `${r[1]} ${ref.prices[i]}`);
    });
  });

  test('Node.js: JSON ja CSV enintään 2 vuorokautta kerralla (tänään ja huominen yhdellä pyynnöllä)', () => {
    const sim = proxySim({ node: true, start: '2026-11-03T15:00:00' });
    const q = (f, end) => sim.request(`${f}start=2026-11-03T00:00:00%2b01:00&end=${end}`, 'prices');
    assert.equal(JSON.parse(q('', '2026-11-04T23:59:59%2b01:00').body).data.se3.length, 192);
    assert.equal(rows(q('f=csv&', '2026-11-04T23:59:59%2b01:00').body).length, 192);
    assert.equal(q('', '2026-11-05T00:00:00%2b01:00').code, 200);
    assert.equal(q('', '2026-11-05T00:00:01%2b01:00').code, 400);
    //Virhe JSONina kaikissa muodoissa: success false, koodi ohjelmille ja selite ihmisille
    const err = (query) => {
      const r = sim.request(query, 'prices');
      //v11: 503 (päivän hintoja ei vielä ole) myös Retry-After (ks. Retry-After-testit), muut pelkkä Content-Type
      assert.equal(JSON.stringify(r.headers.filter(h => h[0] !== 'Retry-After')), JSON.stringify([['Content-Type', 'application/json']]), query);
      assert.equal(r.headers.some(h => h[0] === 'Retry-After'), r.code === 503, query);
      const j = JSON.parse(r.body);
      assert.equal(j.success, false);
      assert.ok(j.message.length > 0);
      return [r.code, j.error];
    };
    assert.deepEqual(err('start=2026-11-03T00:00:00%2b01:00&end=2026-11-06T00:00:00%2b01:00'), [400, 'range_too_long']);
    assert.deepEqual(err('f=csv&start=2026-11-03T00:00:00%2b01:00&end=2026-11-06T00:00:00%2b01:00'), [400, 'range_too_long']);
    assert.deepEqual(err('f=cvs&start=2026-11-03T00:00:00%2b01:00&end=2026-11-03T23:59:59%2b01:00'), [400, 'unknown_format']);
    assert.deepEqual(err('start=x&end=y'), [400, 'invalid_range']);
    assert.deepEqual(err('f=p&start=2026-11-05T00:00:00%2b01:00&end=2026-11-05T23:59:59%2b01:00'), [503, 'not_available']);
    assert.deepEqual(err('f=csv&start=2026-11-05T00:00:00%2b01:00&end=2026-11-05T23:59:59%2b01:00'), [503, 'not_available']);
  });

  test('vain pyydetty aikaväli (molemmat päät mukaan)', () => {
    const sim = proxySim({ node: true, start: '2026-11-03T10:00:00' });
    const r = rows(sim.px('2026-11-03T06:00:00+01:00', '2026-11-03T07:00:00+01:00').body);
    assert.deepEqual(r.map(x => x[1].substring(11)), ['06:00', '06:15', '06:30', '06:45', '07:00']);
  });

  test('huomista ei vielä ole: 503', () => {
    const sim = proxySim({ node: true, start: '2026-11-03T10:00:00' });
    assert.equal(sim.px('2026-11-04T00:00:00+01:00', '2026-11-04T23:59:59+01:00').code, 503);
    sim.advanceTo('2026-11-03T14:40:00');
    assert.equal(sim.px('2026-11-04T00:00:00+01:00', '2026-11-04T23:59:59+01:00').code, 200);
  });

  test('kelpaamaton pyyntö: 400', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00' });
    for (const q of ['', 'fields=px', 'start=x&end=y', 'start=2026-11-03T10:00:00%2b01:00&end=2026-11-03T09:00:00%2b01:00',
      'start=2026-11-01T00:00:00%2b01:00&end=2026-11-05T00:00:00%2b01:00',
      //Unknown format (typing error): not the default format quietly
      'f=cvs&start=2026-11-03T00:00:00%2b01:00&end=2026-11-03T23:59:59%2b01:00']) {
      assert.equal(sim.request(q, 'prices').code, 400, q);
    }
  });

  test('tila (r=s) JSON-muodossa', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00' });
    const res = sim.request('r=s', 'prices');
    assert.equal(JSON.stringify(res.headers), JSON.stringify([['Content-Type', 'application/json']]));
    const st = JSON.parse(res.body);
    assert.equal(st.v, '11.1.0');
    assert.equal(st.np, 1);
    assert.equal(st.busy, false);
  });
});

describe('hintaproxy: aikavyöhykkeet ja kellonsiirrot', () => {
  test('EET (FI): päivä koostetaan kahdesta CET-päivästä, ajat Suomen aikaa', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', cfg: { area: 'FI' } });
    assert.deepEqual(sim.npDates(), ['2026-11-02', '2026-11-03']);
    const r = rows(sim.px('2026-11-03T00:00:00+02:00', '2026-11-03T23:59:59+02:00').body);
    assert.equal(r.length, 96);
    assert.equal(r[0][0], String(dayStart('2026-11-03', 'Europe/Helsinki')));
    assert.equal(r[0][1], '03.11.2026 00:00');
    assert.equal(r[95][1], '03.11.2026 23:45');
    //Huominen tarvitsee CET-päivät 3.11. (jo muistissa) ja 4.11.
    sim.advanceTo('2026-11-03T14:40:00');
    assert.deepEqual(sim.npDates(), ['2026-11-02', '2026-11-03', '2026-11-04']);
    assert.equal(rows(sim.px('2026-11-04T00:00:00+02:00', '2026-11-04T23:59:59+02:00').body).length, 96);
  });

  for (const [date, n, cfg, tz] of [
    ['2026-10-25', 100, { area: 'SE3' }, 'Europe/Berlin'],
    ['2026-03-29', 92, { area: 'SE3' }, 'Europe/Berlin'],
    ['2026-10-25', 100, { area: 'FI' }, 'Europe/Helsinki'],
    ['2026-03-29', 92, { area: 'FI' }, 'Europe/Helsinki']
  ]) {
    test(`kellonsiirtopäivä ${date} (${tz}): ${n} hintaa, pääskriptin pidennetty pyyntö`, () => {
      const sim = proxySim({ start: `${date}T03:30:00`, cfg });
      const ds = dayStart(date, tz);
      const de = dayStart(nextDate(date), tz);
      //Pääskripti pyytää kellonsiirtopäivänä tunnin pidemmän välin molemmista päistä: päivämäärä on pyydetty päivä,
      //ja aikaeroa on muutettu tunnilla (ks. getPrices pääskriptissä)
      const off = (sec) => `+${String(sec / 3600).padStart(2, '0')}:00`;
      const res = sim.packed(`${date}T00:00:00${off(tzOffset(ds, tz) + 3600)}`, `${date}T23:59:59${off(tzOffset(de - 1, tz) - 3600)}`);
      assert.equal(res.code, 200);
      assert.equal(res.prices.length, n);
      assert.equal(res.st, ds);
      assert.equal(res.sl, 900);
      //CSV (Node.js): koko paikallinen päivä yhdellä pyynnöllä (paikallinen aika aikaeroineen)
      const iso = (t) => new Date((t + tzOffset(t, tz)) * 1000).toISOString().substring(0, 19) + off(tzOffset(t, tz));
      const r = rows(sim.px(iso(ds), iso(de - 1)).body);
      assert.equal(r.length, n);
      assert.equal(Number(r[0][0]), ds);
      assert.equal(Number(r[n - 1][0]), de - 900);
    });
  }
});

describe('hintaproxy ja pääskripti yhdessä', () => {
  const ext = { 'priceshift-ext': "[1,'http://localhost/script/2/prices','abcd-efgh-2345']", 'priceshift-proxy-key': 'abcd-efgh-2345' };

  test('pääskripti saa tämän päivän ja huomisen hinnat proxysta', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', cfg: { area: 'FI' }, mainCfg: { g: 'px' }, kvs: ext });
    sim.advanceTo('2026-11-03T10:10:00');
    const st = sim.status(0);
    assert.equal(st.s.pe, 0);
    assert.ok(st.s.p[0].ts > 0, 'tämän päivän hinnat');
    //Hinnat c/kWh (ALV 0, siirto 0): EUR/MWh / 10
    const prices = sim.rows(0);
    assert.equal(prices.length, 24);
    sim.advanceTo('2026-11-03T15:10:00');
    assert.equal(sim.rows(1).length, 24);
    assert.equal(sim.fetchCount(), 0, 'ei Eleringin hakuja');
    assertAlive(sim);
  });

  test('pääskripti 15 minuutin hinnoilla: samat hinnat kuin Nord Poolin vastauksessa', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', cfg: { area: 'FI' }, mainCfg: { g: 'px' }, kvs: ext, inst: { q: 1 } });
    sim.advanceTo('2026-11-03T10:10:00');
    const p = sim.status(0).p[0];
    const st = dayStart('2026-11-03', 'Europe/Helsinki');
    assert.equal(p.length, 96);
    p.forEach((v, i) => assert.equal(v, Math.round(defaultPrice(st + i * 900) * 100), `jakso ${i}`));
  });

  test('pääskripti hakee ennen proxya: 503 ja Retry-After, pääskripti odottaa ilman virhettä, ei kaatumista', () => {
    //v11: ennen 503 ilman otsaketta oli pääskriptille virhe. Nyt proxy kertoo seuraavan oman hakunsa (odotus virheen jälkeen) + 30 s
    const sim = proxySim({ start: '2026-11-03T10:00:00', cfg: { area: 'FI' }, mainCfg: { g: 'px' }, kvs: ext,
      np: { res: () => ({ code: 500, body: '' }) } });
    sim.advanceTo('2026-11-03T10:30:00');
    assertAlive(sim);
    const st = sim.status(0);
    assert.equal(st.s.p[0].ts, 0);
    assert.equal(st.s.errTot, 0);
    assert.equal(st.s.pe, 0);
    assert.ok(sim.logs.some(l => /prices not available yet, next request/.test(l.msg)));
  });
});

describe('hintaproxy: huomisen hintojen tarkistus ennen keskiyötä', () => {
  test('klo 23:50 + laitekohtainen viive (alueen aikaa) kerran: muuttuneet hinnat käyttöön, hakuaika päivittyy', () => {
    //MAC päättyy A8 -> viive 160 s: SE3 (CET) 23:52:40 = 00:52:40 Suomen aikaa
    let changed = false;
    const st5 = dayStart('2026-11-05', 'Europe/Berlin');
    const price = (ts) => defaultPrice(ts) + (changed && ts >= st5 ? 5 : 0);
    const sim = proxySim({ node: true, start: '2026-11-04T10:00:00', mac: 'AABBCCDDEEA8', np: { price } });
    sim.advanceTo('2026-11-04T15:00:00');
    assert.deepEqual(sim.npDates(), ['2026-11-04', '2026-11-05']);
    const first = sim.pxStatusRaw().days[1].ts;
    changed = true;
    sim.advanceTo('2026-11-05T00:52:30');
    assert.equal(sim.npDates().length, 2, 'ei ennen 23:50 + viive');
    sim.advanceTo('2026-11-05T00:53:30');
    assert.deepEqual(sim.npDates(), ['2026-11-04', '2026-11-05', '2026-11-05']);
    const st = sim.pxStatusRaw();
    assert.deepEqual(st.days.map(x => `${x.d} ${x.n}`), ['2026-11-04 96', '2026-11-05 96'], 'ei kahta kopiota samasta päivästä');
    assert.ok(st.days[1].ts > first, 'uusi hakuaika');
    assert.ok(st.rfTs > 0);
    const r = rows(sim.px('2026-11-05T00:00:00+01:00', '2026-11-05T23:59:59+01:00').body);
    assert.equal(r[0][2], priceTxt(price(st5)), 'muuttuneet hinnat');
    //Kerran päivässä
    sim.advanceTo('2026-11-05T12:00:00');
    assert.equal(sim.npDates().length, 3);
  });

  test('käynnistys tarkistusikkunassa (23:50 + viive jälkeen): juuri haettuja hintoja ei haeta heti uudelleen', () => {
    //MAC päättyy A8 -> viive 160 s: SE3 23:52:40 CET. Käynnistys 23:56 CET = 00:56 Suomen aikaa
    const sim = proxySim({ node: true, start: '2026-11-05T00:56:00', mac: 'AABBCCDDEEA8' });
    sim.advanceTo('2026-11-05T00:59:00');
    assert.deepEqual(sim.npDates(), ['2026-11-04', '2026-11-05'], 'kumpikin päivä kerran');
    assert.ok(sim.pxStatusRaw().rfTs > 0, 'tarkistus on tehty (ei mitään haettavaa)');
    //Seuraavana iltana tarkistus tehdään taas normaalisti
    sim.advanceTo('2026-11-06T00:53:30');
    assert.equal(sim.npDates().filter(d => d === '2026-11-06').length, 2, 'iltapäivän haku ja tarkistus');
  });

  test('Shellyssä tarkistus jätetään väliin, jos muistihuippu on yli 23 000 tavua (rfTs < 0, loki)', () => {
    const sim = proxySim({ start: '2026-11-04T10:00:00' });
    sim.advanceTo('2026-11-04T15:00:00');
    assert.deepEqual(sim.npDates(), ['2026-11-04', '2026-11-05']);
    sim.components['script:1'] = { id: 1, running: true, mem_used: 4600, mem_peak: 23001, mem_free: 20000 };
    sim.advanceTo('2026-11-05T03:00:00');
    assert.equal(sim.npDates().length, 2, 'ei tarkistusta');
    const st = sim.pxStatusRaw();
    assert.ok(st.rfTs < 0, `rfTs ${st.rfTs}`);
    assert.ok(-st.rfTs >= Math.floor(new Date('2026-11-05T00:50:00').getTime() / 1000), 'SE3: 23:50 CET = 00:50 Suomen aikaa');
    assert.ok(sim.logLines().some(l => l.includes("proxy-nordpool: check of tomorrow's prices skipped, memory peak 23001 B")));
    //Raja-arvolla tarkistus tehdään (seuraavana yönä)
    sim.components['script:1'].mem_peak = 23000;
    sim.advanceTo('2026-11-06T03:00:00');
    assert.equal(sim.npDates().filter(d => d === '2026-11-06').length, 2, 'huominen haettu iltapäivällä ja tarkistettu');
    assert.ok(sim.pxStatusRaw().rfTs > 0);
  });

  test('v11.1: laiteohjelmistolla 2.2.0 ja uudemmilla tarkistus tehdään muistihuipusta riippumatta (lukema ei kerro todellista käyttöä)', () => {
    for (const [ver, done] of [['2.0.3', false], ['1.8.99-pillprod0', false], ['2.2.0', true], ['2.2.2-beta1', true], ['3.0.0', true]]) {
      const sim = proxySim({ start: '2026-11-04T10:00:00', ver });
      sim.advanceTo('2026-11-04T15:00:00');
      sim.components['script:1'] = { id: 1, running: true, mem_used: 9000, mem_peak: 25000, mem_free: 16000 };
      sim.advanceTo('2026-11-05T03:00:00');
      assert.equal(sim.npDates().filter(d => d === '2026-11-05').length, done ? 2 : 1, ver);
      assert.equal(sim.pxStatusRaw().rfTs > 0, done, ver);
    }
  });

  test('tarkistus pois käytöstä asetuksella recheck: false (Shelly ja Node.js)', () => {
    for (const node of [false, true]) {
      const sim = proxySim(node ? { start: '2026-11-04T10:00:00', cfg: { recheck: false } } : { start: '2026-11-04T10:00:00', recheckOff: true });
      sim.advanceTo('2026-11-05T03:00:00');
      assert.deepEqual(sim.npDates(), ['2026-11-04', '2026-11-05'], `node ${node}`);
      assert.equal(sim.pxStatusRaw().rfTs, 0);
      assert.ok(!sim.logLines().some(l => l.includes('skipped')));
    }
  });

  test('epäonnistunut tarkistus: tallessa olevat hinnat jäävät käyttöön, eikä yritetä uudelleen', () => {
    let fail = false;
    const sim = proxySim({ node: true, start: '2026-11-04T10:00:00', np: { res: () => (fail ? { code: 500, body: 'virhe' } : null) } });
    sim.advanceTo('2026-11-04T15:00:00');
    const before = sim.pxStatusRaw().days;
    fail = true;
    sim.advanceTo('2026-11-05T03:00:00');
    assert.equal(sim.npDates().length, 3, 'yksi tarkistus');
    const after = sim.pxStatusRaw();
    assert.deepEqual(after.days.map(x => [x.d, x.n, x.ts]), before.slice(1).map(x => [x.d, x.n, x.ts]), 'hinnat ja hakuaika ennallaan');
    assert.match(after.errMsg, /code 500/);
    assert.equal(rows(sim.px('2026-11-05T00:00:00+01:00', '2026-11-05T23:59:59+01:00').body).length, 96);
  });

  test('huomista ei vielä ole: ei tarkistusta (tavallinen haku hoitaa)', () => {
    const sim = proxySim({ start: '2026-11-04T10:00:00', np: { published: (d) => d <= '2026-11-04' } });
    sim.advanceTo('2026-11-05T00:30:00');
    //Kaikki haut tämän päivän jälkeen ovat tavallisia yrityksiä hakea puuttuva huominen
    assert.ok(sim.npDates().slice(1).every(d => d === '2026-11-05'), JSON.stringify(sim.npDates()));
  });

  test('pääskripti saa keskiyön tarkistuksessa proxyn tuoreen hakuajan', () => {
    const ext = { 'priceshift-ext': "[1,'http://localhost/script/2/prices','abcd-efgh-2345']", 'priceshift-proxy-key': 'abcd-efgh-2345' };
    const sim = proxySim({ start: '2026-11-04T10:00:00', cfg: { area: 'FI' }, mainCfg: { g: 'px' }, kvs: ext });
    sim.advanceTo('2026-11-04T16:00:00');
    const tomorrowTs = sim.status(0).s.p[1].ts;
    sim.advanceTo('2026-11-05T00:30:00');
    const ts = sim.status(0).s.p[0].ts;
    assert.ok(ts > tomorrowTs, 'hakuaika päivittyi ennen keskiyötä tehdystä tarkistuksesta');
    assert.ok(ts >= Math.floor(new Date('2026-11-04T23:50:00').getTime() / 1000));
    assertAlive(sim);
  });
});

describe('hintaproxy: muisti', () => {
  test('EET: vanhimmasta CET-päivästä säilytetään vain tänään tarvittava viimeinen tunti', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', cfg: { area: 'FI' } });
    assert.deepEqual(sim.pxStatus().days, ['2026-11-02 4 x 900 s', '2026-11-03 96 x 900 s']);
    assert.equal(rows(sim.px('2026-11-03T00:00:00+02:00', '2026-11-03T23:59:59+02:00').body).length, 96);
    //Keskiyön jälkeen eilinen pois ja tämän päivän ensimmäinen tunti jää
    sim.advanceTo('2026-11-04T00:30:00');
    assert.deepEqual(sim.pxStatus().days, ['2026-11-03 4 x 900 s', '2026-11-04 96 x 900 s']);
    //Huomisen kaksi CET-päivää tarkistettiin uudelleen ennen keskiyötä (Suomen aikaa)
    assert.deepEqual(sim.npDates(), ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-03', '2026-11-04']);
    assert.equal(rows(sim.px('2026-11-04T00:00:00+02:00', '2026-11-04T23:59:59+02:00').body).length, 96);
  });

  test('avain (v11): Shelly luo avaimen KVS:ään ensimmäisellä käynnistyksellä ja säilyttää sen', () => {
    const sim = proxySim({ start: '2026-11-03T15:00:00' });
    const key = sim.pxKey();
    assert.match(key, /^[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}$/);
    assert.ok(sim.logLines().some(l => /address for the main script: http:\/\/192\.168\.1\.50\/script\/\d+\/prices\?k=/.test(l) && l.endsWith(key)));
    assert.equal(sim.request('r=s', 'prices', []).code, 401);
    assert.equal(sim.request('r=s&k=' + key.toUpperCase(), 'prices', []).code, 200);
    //Lukufunktio vapautettu (jokainen säilytetty funktio vie muistia)
    assert.equal(vm.runInContext('keyRead', sim.proxy), null);
  });

  test('avain: väärän muotoinen avain KVS:ssä (käsin kirjoitettu) -> ei vastauksia, virhe konsoliin, ei lueta uudelleen', () => {
    const sim = proxySim({ start: '2026-11-03T15:00:00', kvs: { 'priceshift-proxy-key': 'abcd-efgh' } });
    assert.ok(sim.logLines().some(l => l.includes('invalid key in KVS (priceshift-proxy-key), format xxxx-yyyy-zzzz (0-9, a-z)')));
    assert.equal(sim.kvs.get('priceshift-proxy-key'), 'abcd-efgh', 'ei korvata');
    assert.equal(sim.request('r=s&k=abcd-efgh', 'prices', []).code, 503);
    sim.advanceTo('2026-11-03T15:10:00');
    assert.equal(sim.logLines().filter(l => l.includes('invalid key in KVS')).length, 1);
    assert.equal(vm.runInContext('keyRead', sim.proxy), null);
  });

  test('v11: avaimen luku KVS:stä epäonnistuu: ei vastauksia, uusi yritys seuraavalla kierroksella', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', keyGetFail: true });
    assert.equal(sim.request('r=s', 'prices', []).code, 503);
    assert.ok(sim.logLines().some(l => l.includes('proxy-nordpool: reading the key failed (-1)')), sim.logLines().join(' | '));
    assert.equal(sim.kvs.has('priceshift-proxy-key'), false, 'avainta ei luoda muun virheen jälkeen');
    //Luku onnistuu taas: silmukka (30 s) lukee avaimen (luodaan, koska sitä ei ole) ja vastaukset toimivat
    sim.kvsGetFailKeys.length = 0;
    sim.advance(35e3);
    assert.match(sim.pxKey(), /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    assert.equal(sim.request('r=s', 'prices').code, 200);
  });

  test('v11: välimuisti pysyy päivien järjestyksessä, vaikka aiempi päivä tallennetaan myöhemmän jälkeen', () => {
    const sim = proxySim({ start: '2026-11-03T15:00:00' });
    const order = () => JSON.parse(vm.runInContext('JSON.stringify(days.map(x => x.d))', sim.proxy));
    const before = order();
    assert.equal(before.length, 2);
    const packed = sim.packed('2026-11-03T00:00:00+01:00', '2026-11-03T23:59:59+01:00');
    //Tämä päivä tallennetaan uudelleen vasta huomisen jälkeen
    vm.runInContext('{ let t = days[0]; days.splice(0, 1); store(t.d, t.st, t.sl, t.p); }', sim.proxy);
    assert.deepEqual(order(), before);
    assert.deepEqual(sim.packed('2026-11-03T00:00:00+01:00', '2026-11-03T23:59:59+01:00'), packed);
  });

  test('avain: isoilla kirjaimilla KVS:ään kirjoitettu avain kelpaa', () => {
    const sim = proxySim({ start: '2026-11-03T15:00:00', kvs: { 'priceshift-proxy-key': 'ABCD-EFGH-2345' } });
    assert.equal(sim.request('r=s', 'prices', [['Authorization', 'Bearer abcd-efgh-2345']]).code, 200);
  });

  test('CET: välimuistissa vain tämä päivä ja huominen', () => {
    const sim = proxySim({ start: '2026-11-03T15:00:00' });
    assert.deepEqual(sim.pxStatus().days, ['2026-11-03 96 x 900 s', '2026-11-04 96 x 900 s']);
    sim.advanceTo('2026-11-04T01:05:00');
    assert.deepEqual(sim.pxStatus().days, ['2026-11-04 96 x 900 s']);
  });
});

describe('hintaproxy: pakattu muoto (f=p) ja CSV antavat pääskriptissä samat hinnat', () => {
  const ext = { 'priceshift-ext': "[1,'http://localhost/script/2/prices','abcd-efgh-2345']", 'priceshift-proxy-key': 'abcd-efgh-2345' };
  const mem = (sim) => [0, 1].map(i => ({ p: sim.evaluate(`_.p[${i}]`), st: sim.evaluate(`_.s.p[${i}].st`), sl: sim.evaluate(`_.s.p[${i}].sl`) }));

  //CSV vain Node.js-proxylla (b: node)
  for (const [name, start, until] of [
    ['tavallinen päivä ja huominen', '2026-11-03T10:00:00', '2026-11-03T15:10:00'],
    //v11: proxy vastaa käynnistyksessä 503 ja Retry-After (10 s), joten pääskripti saa hinnat hetken kuluttua
    ['talviaikaan siirtyminen', '2026-10-25T10:00:00', '2026-10-25T10:02:00'],
    ['kesäaikaan siirtyminen', '2026-03-29T10:00:00', '2026-03-29T10:02:00'],
    ['päivä ennen talviaikaan siirtymistä, huominen 25 tuntia', '2026-10-24T10:00:00', '2026-10-24T15:10:00']
  ]) {
    test(name, () => {
      //Reitti 1: pääskripti hakee proxysta pakattuna (oma proxy)
      const a = proxySim({ start, cfg: { area: 'FI' }, mainCfg: { g: 'px' }, kvs: ext });
      if (until) {
        a.advanceTo(until);
      }
      //Reitti 2: sama Nord Poolin data proxyn CSV:nä Eleringin osoitteesta (Eleringin jäsennys pääskriptissä)
      const b = proxySim({
        start, cfg: { area: 'FI' },
        elering: (sim, url) => {
          //Ennen kuin proxylla on hinnat: tyhjä vastaus (virhe, uusi yritys) - ei simulaattorin omaa vastausta
          const r = sim.request(url.substring(url.indexOf('?') + 1) + '&f=csv', 'prices');
          return r.code === 200 ? r.body : '';
        }
      });
      if (until) {
        b.advanceTo(until);
      }
      assertAlive(a);
      assertAlive(b);
      assert.ok(a.httpLog.length === 0 && b.httpLog.length > 0, 'reitti 1 ei hae Eleringiltä, reitti 2 hakee');
      const ma = mem(a);
      assert.ok(ma[0].p.length >= 92 * 3);
      //Huominen vain iltapäivällä (klo 15 jälkeen)
      if (until && until.endsWith('15:10:00')) {
        assert.ok(ma[1].p.length >= 92 * 3);
      }
      assert.deepEqual(ma, mem(b));
    });
  }

  test('pakattu vastaus: muoto ja vain pyydetyn paikallisen päivän hinnat', () => {
    const sim = proxySim({ start: '2026-10-25T10:00:00', cfg: { area: 'FI' } });
    const r = sim.request('fields=px&f=p&start=2026-10-25T00:00:00%2b04:00&end=2026-10-25T23:59:59%2b01:00', 'prices');
    assert.equal(r.code, 200);
    assert.equal(JSON.stringify(r.headers), JSON.stringify([['Content-Type', 'text/plain']]));
    const [v, t, src, fetched, st, sl, b64] = r.body.split(';');
    assert.equal(v, '1');
    assert.equal(src, 'Nord Pool FI', 'hintalähde ja alue');
    assert.equal(Number(fetched), sim.pxStatusRaw().days.find(x => x.d === '2026-10-25').ts, 'hakuaika lähteestä (myöhempi CET-päivä)');
    assert.equal(Number(t), Math.floor(sim.now().getTime() / 1000), 'proxyn kello heti version jälkeen');
    assert.equal(Number(st), dayStart('2026-10-25', 'Europe/Helsinki'));
    assert.equal(sl, '900');
    const p = Buffer.from(b64, 'base64').toString('latin1');
    assert.equal(p.length, 100 * 3, '25 tuntia');
    const price = (i) => ((p.charCodeAt(i * 3) << 16 | p.charCodeAt(i * 3 + 1) << 8 | p.charCodeAt(i * 3 + 2)) - 8388608) / 100;
    assert.equal(price(0), Math.round(defaultPrice(Number(st)) * 100) / 100);
    assert.equal(price(99), Math.round(defaultPrice(Number(st) + 99 * 900) * 100) / 100);
    //Ei vielä huomista
    assert.equal(sim.request('fields=px&f=p&start=2026-10-26T00:00:00%2b02:00&end=2026-10-26T23:59:59%2b02:00', 'prices').code, 503);
  });

  test('pääskripti hylkää virheellisen pakatun vastauksen (ei vääriä hintoja)', () => {
    const PROXY = 'http://192.168.1.50/prices';
    const now = Math.floor(new Date('2026-10-05T10:00:00').getTime() / 1000);
    const good = (st, n) => `1;${now};Nord Pool SE3;${now - 3600};${st};900;` + Buffer.from('\x80\x00\x10'.repeat(n), 'latin1').toString('base64');
    const st = Math.floor(new Date('2026-10-05T00:00:00').getTime() / 1000);
    for (const body of [
      '2;' + good(st, 96).substring(2),
      good(st + 86400, 96),
      good(st - 86400, 96),
      good(st, 80),
      good(st, 96).replace(';900;', ';600;'),
      good(st, 96).replace(/;[^;]*$/, ';!!!'),
      '1;' + now + ';Nord Pool SE3;' + now + ';x;900;AAAA',
      '1;' + now + ';Nord Pool SE3;' + now + ';' + st + ';900'
    ]) {
      const sim = boot({ start: '2026-10-05T10:00:00', common: { g: 'px' }, kvs: { 'priceshift-ext': `[1,'${PROXY}']` }, settle: false });
      sim.net.res = { code: 200, body };
      sim.settle();
      assertAlive(sim);
      assert.equal(sim.rows(0).length, 0, body.substring(0, 30));
      assert.ok(sim.status(0).s.errTot > 0);
    }
    //Kelvollinen kelpaa
    const sim = boot({ start: '2026-10-05T10:00:00', common: { g: 'px' }, kvs: { 'priceshift-ext': `[1,'${PROXY}']` }, settle: false });
    sim.net.res = { code: 200, body: good(st, 96) };
    sim.settle();
    assert.equal(sim.status(0).p[0].length, 96);
    assert.equal(sim.status(0).p[0][0], (0x800010 - 8388608));
    assert.ok(Math.abs(sim.status(0).s.pd) < 30, 'kellojen ero noin 0');
    assert.equal(sim.status(0).s.ps, 'Nord Pool SE3', 'hintalähde tilaan');
    assert.equal(sim.status(0).s.p[0].ts, now - 3600, 'hinnat päivitetty = proxyn hakuaika lähteestä');
  });

  test('pääskripti laskee kellojen eron proxyn vastauksesta (s.pd)', () => {
    const PROXY = 'http://192.168.1.50/prices';
    const st = Math.floor(new Date('2026-10-05T00:00:00').getTime() / 1000);
    const now = Math.floor(new Date('2026-10-05T10:00:00').getTime() / 1000);
    const body = (t) => `1;${t};Nord Pool SE3;${now};${st};900;` + Buffer.from('\x80\x00\x10'.repeat(96), 'latin1').toString('base64');
    for (const diff of [47 * 60, -3600]) {
      const sim = boot({ start: '2026-10-05T10:00:00', common: { g: 'px' }, kvs: { 'priceshift-ext': `[1,'${PROXY}']` }, settle: false });
      sim.net.res = { code: 200, body: body(now + diff) };
      sim.settle();
      const s = sim.status(0).s;
      assert.equal(sim.status(0).p[0].length, 96, 'hinnat käyttöön kellojen erosta huolimatta');
      assert.ok(Math.abs(s.pd - diff) < 60, `ero ${s.pd} s, odotettu ${diff}`);
    }
  });
});

describe('hintaproxy: tilastot (r=s)', () => {
  test('vastauksen otsakkeiden pituus (fH) kuten pääskriptissä', () => {
    //Pitkät otsakkeet nostavat muistihuippua, joten pituus näkyy tilassa: nimet, arvot ja erottimet (": " ja rivinvaihto)
    const headers = { 'Content-Type': 'application/json', 'X-Long': 'a'.repeat(1000) };
    const res = (url) => { const q = new URL(url).searchParams; return { code: 200, body: nordpoolJson(q.get('date'), q.get('indexNames')), headers }; };
    const st = proxySim({ start: '2026-11-03T10:00:00', cfg: { area: 'FI' }, np: { res } }).pxStatusRaw();
    assert.equal(st.days.length, 2, 'hinnat haettu');
    assert.equal(st.fH, 'Content-Type'.length + 'application/json'.length + 4 + 'X-Long'.length + 1000 + 4);
  });

  test('päivien aikaikkuna ja hakuhetki, haun ja jäsennyksen kesto, vastauksen koko, muisti ja käynnistyshetki', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', cfg: { area: 'FI' } });
    const st = sim.pxStatusRaw();
    const now = Math.floor(sim.now().getTime() / 1000);
    assert.equal(st.days.length, 2);
    const today = st.days[1];
    assert.equal(today.d, '2026-11-03');
    assert.equal(today.n, 96);
    assert.equal(today.sl, 900);
    assert.equal(today.st, dayStart('2026-11-03', 'Europe/Berlin'));
    assert.equal(today.end, dayStart('2026-11-04', 'Europe/Berlin'));
    assert.ok(today.ts > 0 && today.ts <= now);
    //EET: edellisestä päivästä vain viimeinen tunti
    assert.equal(st.days[0].n, 4);
    assert.equal(st.days[0].end, today.st);
    assert.ok(st.reqMs >= 0 && st.parseMs >= 0);
    assert.ok(st.bytes > 10000, `vastauksen koko ${st.bytes}`);
    assert.equal(st.mem.length, 2);
    assert.ok(st.up > 0 && st.up <= now);
    assert.equal(st.t, now);
  });

  test('käynnistyshetki (up) asetetaan vasta, kun laitteen kello on tiedossa', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', noTime: true });
    assert.equal(sim.pxStatusRaw().up, 0);
    assert.equal(sim.npDates().length, 0, 'ei hakua ilman kelloa');
    sim.timeSynced = true;
    sim.advance(31000);
    const st = sim.pxStatusRaw();
    const now = Math.floor(sim.now().getTime() / 1000);
    assert.ok(st.up > 0 && now - st.up <= 31, `up ${st.up}, nyt ${now}`);
    assert.equal(sim.npDates().length, 1);
  });

  test('jäsennys paloina: hinta voi jakautua kahden palan rajalle (eri hintojen pituudet)', () => {
    //Eri pituiset hinnat siirtävät rivien rajoja palojen (512 merkkiä) suhteen
    for (const price of [(ts) => 1.5, (ts) => 12345.67, (ts) => (ts % 7) * 1111.11 - 3000]) {
      const sim = proxySim({ start: '2026-11-03T10:00:00', np: { price } });
      const r = sim.packed('2026-11-03T00:00:00+01:00', '2026-11-03T23:59:59+01:00');
      assert.equal(r.prices.length, 96);
      r.prices.forEach((v, i) => assert.equal(v, Math.round(price(r.st + i * 900) * 100) / 100));
    }
  });
});


describe('hintaproxy: 503 ja Retry-After (v11)', () => {
  const ext = { 'priceshift-ext': "[1,'http://localhost/script/2/prices','abcd-efgh-2345']", 'priceshift-proxy-key': 'abcd-efgh-2345' };
  const ra = (r) => Number((r.headers.find(h => h[0] === 'Retry-After') || [])[1]);
  const q = (date) => `fields=px&f=p&start=${date}T00:00:00%2b01:00&end=${date}T23:59:59%2b01:00`;

  test('huominen ennen proxyn omaa hakua: Retry-After = oma hakuaika (13:33 CET + viive) + 30 s', () => {
    //Klo 14:00 Suomen aikaa = 13:00 CET: oma haku klo 13:33 CET + viive
    const sim = proxySim({ start: '2026-11-03T14:00:00' });
    const r = sim.request(q('2026-11-04'), 'prices');
    assert.equal(r.code, 503);
    const due = dayStart('2026-11-03', 'Europe/Berlin') + 13 * 3600 + 1980 + sim.pxStatusRaw().delay;
    assert.equal(ra(r), due - sim.epoch() + 30);
  });

  test('haku epäonnistunut: Retry-After = seuraava yritys + 30 s', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', np: { res: () => ({ code: 500, body: '' }) } });
    const r = sim.request(q('2026-11-03'), 'prices');
    assert.equal(r.code, 503);
    assert.equal(ra(r), sim.pxStatusRaw().next - sim.epoch() + 30);
  });

  test('Retry-After enintään 1 h (esim. kaukainen päivä)', () => {
    const sim = proxySim({ node: true, start: '2026-11-03T10:00:00' });
    assert.equal(ra(sim.request(q('2026-11-05'), 'prices')), 3600);
  });

  test('pääskripti hakee huomisen ennen proxya: odottaa proxyn hakuun ilman virheitä', () => {
    //Nord Pool julkaisee huomisen vasta klo 15:10 Suomen aikaa: proxyn haku epäonnistuu ensin, pääskripti odottaa ilman virheitä
    let pub = false;
    const sim = proxySim({ start: '2026-11-03T14:00:00', cfg: { area: 'FI' }, mainCfg: { g: 'px' }, kvs: ext,
      np: { published: (d) => d <= '2026-11-03' || pub } });
    sim.advanceTo('2026-11-03T15:10:00');
    assert.equal(sim.status(0).s.p[1].ts, 0);
    pub = true;
    sim.advanceTo('2026-11-03T16:30:00');
    const st = sim.status(0);
    assert.ok(st.s.p[1].ts > 0, 'huominen saatu');
    assert.equal(st.s.errTot, 0);
    assert.ok(sim.logs.some(l => /prices not available yet, next request/.test(l.msg)));
  });
});

describe('hintaproxy: jäsennys osissa (v11.1)', () => {
  const q = (date) => `fields=px&f=p&start=${date}T00:00:00%2b01:00&end=${date}T23:59:59%2b01:00`;

  /** Siirtää kelloa 100 ms kerrallaan, kunnes huomisen haku on lähtenyt (MAC A8: viive 160 s) */
  const untilRequest = (sim) => {
    sim.advanceTo('2026-11-03T14:36:00');
    for (let i = 0; i < 600 && sim.npDates().length < 2; i++) {
      sim.advance(100);
    }
    assert.equal(sim.npDates().length, 2, 'huomisen haku lähti');
  };

  test('päivä jäsennetään noin 40 osassa, joiden välissä laite saa vuoron (100 ms)', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', mac: 'AABBCCDDEEA8' });
    untilRequest(sim);
    let t = 0;
    for (; t < 10000 && sim.pxStatusRaw().days.length < 2; t += 100) {
      sim.advance(100);
      if (t === 500) {
        //Kesken: hinnat eivät vielä välimuistissa, uutta hakua ei tehdä
        assert.equal(sim.pxStatusRaw().busy, true);
      }
    }
    const st = sim.pxStatusRaw();
    assert.deepEqual(st.days.map(x => `${x.d} ${x.n}`), ['2026-11-03 96', '2026-11-04 96']);
    assert.equal(st.busy, false);
    assert.equal(st.err, 0);
    //Noin 10,5 kt / 256 merkkiä = noin 41 osaa, 100 ms välein
    assert.ok(t >= 3000 && t <= 6000, `jäsennys kesti ${t} ms`);
    assert.ok(sim.logs.some(l => /2026-11-04: 96 prices/.test(l.msg)));
  });

  test('jäsennyksen aikana hintapyyntöön 503 ja Retry-After 10 s, sen jälkeen hinnat', () => {
    const sim = proxySim({ start: '2026-11-03T10:00:00', mac: 'AABBCCDDEEA8' });
    untilRequest(sim);
    sim.advance(300);
    let r = sim.request(q('2026-11-03'), 'prices');
    assert.equal(r.code, 503);
    assert.equal((r.headers.find(h => h[0] === 'Retry-After') || [])[1], '10');
    assert.equal(JSON.parse(r.body).message, 'parsing prices');
    //Tila vastaa jäsennyksen aikanakin
    assert.equal(sim.request('r=s', 'prices').code, 200);
    sim.advance(10000);
    assert.equal(sim.request(q('2026-11-03'), 'prices').code, 200);
    assert.equal(sim.packed('2026-11-04T00:00:00+01:00', '2026-11-04T23:59:59+01:00').prices.length, 96);
  });

  test('Node.js: ei taukoa osien välissä (osa kestää alle 1 ms), joten jäsennys valmistuu heti vastauksen jälkeen', () => {
    //503 jäsennyksen aikana on sama koodi kuin Shellyssä (ks. edellinen testi), mutta jäsennys ei ehdi olla kesken pyynnön tullessa
    const sim = proxySim({ node: true, start: '2026-11-03T10:00:00', mac: 'AABBCCDDEEA8' });
    untilRequest(sim);
    let t = 0;
    for (; t < 10000 && sim.pxStatusRaw().days.length < 2; t += 100) {
      sim.advance(100);
    }
    assert.equal(sim.pxStatusRaw().days.length, 2);
    assert.ok(t <= 1000, `jäsennys kesti ${t} ms`);
  });

  test('virheellinen rivi myöhemmässä osassa hylkää koko päivän, ja tila nollautuu seuraavaa hakua varten', () => {
    let n = 0;
    const res = (url) => {
      const d = new URL(url).searchParams.get('date');
      let body = nordpoolJson(d, 'SE3');
      //Ensimmäinen huomisen vastaus: hinta loppupäässä ei ole luku
      if (d === '2026-11-04' && n++ === 0) {
        const i = body.lastIndexOf('"SE3":');
        body = body.substring(0, i) + '"SE3":"x"' + body.substring(body.indexOf('}', i));
      }
      return { code: 200, body };
    };
    const sim = proxySim({ start: '2026-11-03T10:00:00', mac: 'AABBCCDDEEA8', np: { res } });
    untilRequest(sim);
    sim.advance(10000);
    let st = sim.pxStatusRaw();
    assert.equal(st.days.length, 1);
    assert.equal(st.err, 1);
    assert.match(st.errMsg, /invalid data/);
    assert.equal(st.busy, false);
    //Uusi yritys 1 min päästä (taustasilmukka 30 s välein) onnistuu
    sim.advance(100000);
    st = sim.pxStatusRaw();
    assert.equal(st.days.length, 2);
    assert.equal(st.err, 0);
  });
});
