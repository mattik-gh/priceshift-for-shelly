/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * v11: Energy-Charts pääskriptin hintalähteenä (asetus g = ec:<alue>, esim. ec:SE3): pyyntö laitteen paikallisesta
 * päivästä Unix-aikoina, JSON-vastauksen jäsennys, ajoitus (huominen 15-16, tarkistus 22:50-23:50, ei keskiyön hakua),
 * 404 (ei julkaistu), 429 (Retry-After) ja samat hinnat kuin Energy-Charts-proxyn kautta.
 * Energy-Chartsin vastaukset muodostetaan tiedostossa sim/energycharts.js oikean rajapinnan rakenteen mukaan.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, assertAlive } = require('./helpers');
const { variant } = require('../after-build');
const { energyChartsHandler } = require('./sim/energycharts');
const { dayStart, defaultPrice } = require('./sim/nordpool');

const EC = 'https://api.energy-charts.info/price?';
const TZ = 'Europe/Helsinki';

/** Pääskripti Energy-Chartsilla: alue asetuksissa, Energy-Chartsin vastaukset käsittelijältä */
function ecMain(opts = {}) {
  const sim = boot(Object.assign({ settle: false }, opts, { common: Object.assign({ g: 'ec:' + (opts.area || 'SE3') }, opts.common) }));
  sim.net.other = energyChartsHandler(opts.ec);
  sim.settle();
  assertAlive(sim);
  /** Energy-Chartsin pyynnöt: [aika, parametrit] */
  sim.ecReq = () => sim.otherHttpLog.filter(e => e.url.startsWith(EC)).map(e => Object.assign({ t: e.t }, Object.fromEntries(new URL(e.url).searchParams)));
  return sim;
}

/** Pääskriptin muistissa olevat hinnat: { st, sl, prices [EUR/MWh] } */
function mem(sim, i) {
  const p = sim.evaluate(`_.p[${i}]`);
  const prices = [];
  for (let k = 0; k < p.length; k += 3) {
    prices.push(((p.charCodeAt(k) << 16 | p.charCodeAt(k + 1) << 8 | p.charCodeAt(k + 2)) - 8388608) / 100);
  }
  return { st: sim.evaluate(`_.s.p[${i}].st`), sl: sim.evaluate(`_.s.p[${i}].sl`), prices };
}

/** Hinnat EUR/MWh kahden desimaalin tarkkuudella hetkistä */
const expected = (price, st, n, sl = 900) => Array.from({ length: n }, (_, i) => Math.round(price(st + i * sl) * 100) / 100);
const local = (date) => dayStart(date, TZ);
const at = (s) => new Date(s).getTime();

describe('Energy-Charts pääskriptissä: haut', () => {
  test('käynnistyessä haetaan tämän päivän hinnat: alue ja laitteen paikallinen päivä Unix-aikoina', () => {
    const sim = ecMain({ start: '2026-11-03T10:00:00' });
    assert.equal(sim.fetchCount(), 0, 'ei Eleringille');
    const r = sim.ecReq();
    assert.equal(r.length, 1);
    assert.equal(r[0].bzn, 'SE3');
    assert.equal(Number(r[0].start), local('2026-11-03'));
    assert.equal(Number(r[0].end), local('2026-11-04') - 1);
    const m = mem(sim, 0);
    assert.equal(m.st, local('2026-11-03'));
    assert.equal(m.sl, 900);
    assert.deepEqual(m.prices, expected(defaultPrice, m.st, 96));
    assert.equal(sim.status(0).s.pe, 0);
    assert.equal(sim.status(0).s.errTot, 0);
  });

  test('pyynnössä ei ole otsaketta Authorization (avain vain omalle proxylle)', () => {
    const sim = ecMain({ start: '2026-11-03T10:00:00', kvs: { 'priceshift-ext': "[1,'http://192.168.1.50/prices','abcd-efgh-2345']" } });
    assert.equal(sim.ecReq().length, 1);
    assert.ok(!sim.logs.some(l => /abcd-efgh-2345/.test(l.msg)));
  });

  test('Italian alueet Energy-Chartsin omilla koodeilla, muut alueet sellaisenaan', () => {
    const codes = { 'IT-NORD': 'IT-North', 'IT-CNOR': 'IT-Centre-North', 'IT-CSUD': 'IT-Centre-South', 'IT-SUD': 'IT-South', 'IT-SICI': 'IT-Sicily', 'IT-SARD': 'IT-Sardinia', 'IT-CALA': 'IT-Calabria', 'DE-LU': 'DE-LU', FI: 'FI', CH: 'CH', NO5: 'NO5' };
    for (const [area, bzn] of Object.entries(codes)) {
      const sim = ecMain({ start: '2026-11-03T10:00:00', area });
      assert.equal(sim.ecReq()[0].bzn, bzn, area);
      assert.equal(mem(sim, 0).prices.length, 96, area);
    }
  });

  test('kelpaamaton alue: ei yhtään pyyntöä, pe = 1, skripti toimii', () => {
    for (const g of ['ec:', 'ec:se3', 'ec:SE3&x=1', 'ec:SE 3', 'ec:ABCDEFGH', 'ec:IT_NORD', 'EC:SE3', 'ec:SE3/']) {
      const sim = ecMain({ start: '2026-11-03T10:00:00', common: { g }, inst: { b: 1 << 14 } });
      sim.advanceTo('2026-11-03T18:00:00');
      assertAlive(sim);
      assert.equal(sim.fetchCount() + sim.otherHttpLog.length, 0, g);
      assert.equal(sim.status(0).s.pe, 1, g);
    }
    //Seitsemän merkkiä kelpaa (pisin koodi IT-CALA, IT-NORD jne.)
    assert.equal(ecMain({ start: '2026-11-03T10:00:00', area: 'ABCDEFG' }).ecReq().length, 1);
  });

  test('tunnin hinnat (3600 s): 24 hintaa', () => {
    const sim = ecMain({ start: '2026-11-03T10:00:00', ec: { sl: 3600 } });
    const m = mem(sim, 0);
    assert.equal(m.sl, 3600);
    assert.deepEqual(m.prices, expected(defaultPrice, m.st, 24, 3600));
  });

  test('negatiiviset hinnat ja nolla', () => {
    const price = (t) => [-12.34, 0, 0.01, 4567.89][(t / 900) % 4];
    const sim = ecMain({ start: '2026-11-03T10:00:00', ec: { price } });
    const m = mem(sim, 0);
    assert.deepEqual(m.prices, expected(price, m.st, 96));
  });

  test('ohjaus käyttää Energy-Chartsin hintoja', () => {
    //Halpa vain klo 03-04 (paikallista aikaa)
    const st = local('2026-11-03');
    const price = (t) => t >= st + 3 * 3600 && t < st + 4 * 3600 ? 1 : 300;
    const sim = ecMain({ start: '2026-11-03T02:30:00', ec: { price }, inst: { mode: 1, m1: { l: 10 } } });
    assert.equal(sim.relays[0], false);
    sim.advanceTo('2026-11-03T03:00:30');
    assert.equal(sim.relays[0], true);
    sim.advanceTo('2026-11-03T04:00:30');
    assert.equal(sim.relays[0], false);
  });

  test('lähteen vaihto Eleringistä Energy-Chartsiin ja alueen vaihto hakevat hinnat uudesta lähteestä', () => {
    const sim = boot({ start: '2026-11-03T10:00:00', settle: false });
    sim.net.other = energyChartsHandler();
    sim.settle();
    assert.equal(sim.fetchCount(), 1);
    sim.kvs.set('priceshift', sim.kvs.get('priceshift').replace("'fi'", "'ec:SE3'"));
    sim.get('r=r');
    sim.settle();
    const r = sim.otherHttpLog.filter(e => e.url.startsWith(EC));
    assert.equal(r.length, 1, 'haku heti, ei käynnistyksen viivettä');
    assert.match(r[0].url, /bzn=SE3&/);
    sim.kvs.set('priceshift', sim.kvs.get('priceshift').replace("'ec:SE3'", "'ec:SE4'"));
    sim.get('r=r');
    sim.settle();
    assert.match(sim.otherHttpLog.at(-1).url, /bzn=SE4&/);
    assert.equal(sim.fetchCount(), 1);
  });
});

describe('Energy-Charts pääskriptissä: ajoitus', () => {
  test('huomisen hinnat klo 15:00-16:00 laitekohtaisen viiveen mukaan (viive 3-5 min levitetään tunnille)', () => {
    //MAC päättyy A8 -> viive 244 s -> Energy-Chartsilla (244 - 180) * 30 = 1920 s = 15:32:00
    const sim = ecMain({ start: '2026-11-03T14:00:00', mac: 'AABBCCDDEEA8' });
    sim.advanceTo('2026-11-03T15:31:55');
    assert.equal(sim.ecReq().length, 1);
    sim.advanceTo('2026-11-03T15:32:20');
    const r = sim.ecReq();
    assert.equal(r.length, 2);
    assert.ok(r[1].t >= at('2026-11-03T15:32:00'));
    assert.equal(Number(r[1].start), local('2026-11-04'));
    assert.deepEqual(mem(sim, 1).prices, expected(defaultPrice, local('2026-11-04'), 96));
  });

  test('viive 0-3600 s: MAC 00 -> klo 15:00:00, MAC DB -> klo 16:00:00', () => {
    const a = ecMain({ start: '2026-11-03T14:50:00', mac: 'AABBCCDDEE00' });
    a.advanceTo('2026-11-03T14:59:55');
    assert.equal(a.ecReq().length, 1);
    a.advanceTo('2026-11-03T15:00:20');
    assert.equal(a.ecReq().length, 2);
    const b = ecMain({ start: '2026-11-03T14:00:00', mac: 'AABBCCDDEEDB' });
    b.advanceTo('2026-11-03T15:59:50');
    assert.equal(b.ecReq().length, 1);
    b.advanceTo('2026-11-03T16:00:20');
    assert.equal(b.ecReq().length, 2);
  });

  test('käynnistyksen jälkeen lyhyt laitekohtainen viive (0-2 min) ennen ensimmäistä hakua', () => {
    //Viive 244 - 180 = 64 s
    const sim = ecMain({ start: '2026-11-03T10:00:00', mac: 'AABBCCDDEEA8', settle: false });
    sim.advanceTo('2026-11-03T10:00:55');
    assert.equal(sim.ecReq().length, 0);
    sim.advanceTo('2026-11-03T10:01:20');
    assert.equal(sim.ecReq().length, 1);
    //Elering ilman viivettä kuten ennenkin
    const e = boot({ start: '2026-11-03T10:00:00', mac: 'AABBCCDDEEA8' });
    assert.equal(e.fetchCount(), 1);
  });

  test('käynnistys hakuajan jälkeen: tänään 0-2 min, huominen 2 min myöhemmin (2-4 min) - kaikkien laitteiden tämän päivän haut ensin', () => {
    //MAC A8: viive 64 s -> tänään 64 s, huominen 184 s käynnistyksestä
    const sim = ecMain({ start: '2026-11-03T17:00:00', mac: 'AABBCCDDEEA8', settle: false });
    sim.advanceTo('2026-11-03T17:01:20');
    let r = sim.ecReq();
    assert.equal(r.length, 1);
    assert.equal(Number(r[0].start), local('2026-11-03'));
    sim.advanceTo('2026-11-03T17:02:55');
    assert.equal(sim.ecReq().length, 1, 'huominen ei vielä');
    sim.advanceTo('2026-11-03T17:03:30');
    r = sim.ecReq();
    assert.equal(r.length, 2);
    assert.equal(Number(r[1].start), local('2026-11-04'));
    assert.ok(r[1].t >= at('2026-11-03T17:03:04'));
    //MAC 00: tänään heti, huominen 2 min kuluttua
    const b = ecMain({ start: '2026-11-03T17:00:00', mac: 'AABBCCDDEE00' });
    assert.equal(b.ecReq().length, 1);
    b.advanceTo('2026-11-03T17:01:55');
    assert.equal(b.ecReq().length, 1);
    b.advanceTo('2026-11-03T17:02:20');
    assert.equal(b.ecReq().length, 2);
    //Elering: molemmat heti kuten ennenkin
    assert.equal(boot({ start: '2026-11-03T17:00:00', mac: 'AABBCCDDEEA8' }).fetchCount(), 2);
  });

  test('huominen tarkistetaan kerran klo 22:50 + viive, keskiyön jälkeen ei hakua ja hakuaika säilyy', () => {
    //MAC A8: tarkistus klo 22:50 + 1920 s = 23:22:00. Lähde korjaa huomisen hinnat klo 20
    let fixed = false;
    const price = (t) => fixed && t >= local('2026-11-04') ? 77 : 33;
    const sim = ecMain({ start: '2026-11-03T14:00:00', mac: 'AABBCCDDEEA8', ec: { price } });
    sim.advanceTo('2026-11-03T16:00:00');
    assert.equal(sim.ecReq().length, 2);
    const ts = sim.status(0).s.p[1].ts;
    fixed = true;
    sim.advanceTo('2026-11-03T23:21:55');
    assert.equal(sim.ecReq().length, 2);
    sim.advanceTo('2026-11-03T23:22:20');
    const r = sim.ecReq();
    assert.equal(r.length, 3);
    assert.ok(r[2].t >= at('2026-11-03T23:22:00'));
    assert.equal(Number(r[2].start), local('2026-11-04'));
    assert.ok(mem(sim, 1).prices.every(p => p === 77), 'korjatut hinnat käyttöön ennen keskiyötä');
    const ts2 = sim.status(0).s.p[1].ts;
    assert.ok(ts2 > ts);
    //Keskiyön jälkeen: huomisen hinnat tämän päivän hinnoiksi, ei uutta hakua, hakuaika säilyy
    sim.advanceTo('2026-11-04T12:00:00');
    assert.equal(sim.ecReq().length, 3);
    assert.equal(sim.status(0).s.p[0].ts, ts2);
    assert.ok(mem(sim, 0).prices.every(p => p === 77));
    assertAlive(sim);
  });

  test('normaalipäivänä kaksi hakua vuorokaudessa (huominen ja tarkistus), Eleringillä kaksi (huominen ja keskiyö)', () => {
    const sim = ecMain({ start: '2026-11-03T12:00:00' });
    const n = sim.ecReq().length;
    sim.advanceTo('2026-11-04T12:00:00');
    assert.equal(sim.ecReq().length - n, 2);
    sim.advanceTo('2026-11-05T12:00:00');
    assert.equal(sim.ecReq().length - n, 4);
  });

  test('huomisen hinnat haettu vasta tarkistusajan jälkeen: ei uutta tarkistusta', () => {
    const sim = ecMain({ start: '2026-11-03T23:30:00' });
    sim.advanceTo('2026-11-03T23:33:00');
    assert.equal(sim.ecReq().length, 2);
    sim.advanceTo('2026-11-03T23:59:00');
    assert.equal(sim.ecReq().length, 2);
  });
});

describe('Energy-Charts pääskriptissä: kellonsiirtopäivät', () => {
  for (const [date, n, next] of [['2026-03-29', 92, '2026-03-30'], ['2026-10-25', 100, '2026-10-26']]) {
    test(`${date}: ${n} hintaa, haku ennen kellonsiirtoa (huominen) ja sen jälkeen (käynnistys)`, () => {
      const prev = new Date(at(date + 'T12:00:00') - 86400000).toISOString().substring(0, 10);
      const before = ecMain({ start: prev + 'T14:00:00' });
      before.advanceTo(prev + 'T15:10:00');
      const after = ecMain({ start: date + 'T10:00:00' });
      for (const [m, r] of [[mem(before, 1), before.ecReq()[1]], [mem(after, 0), after.ecReq()[0]]]) {
        assert.equal(Number(r.start), local(date));
        assert.equal(Number(r.end), local(next) - 1);
        assert.equal(m.st, local(date));
        assert.deepEqual(m.prices, expected(defaultPrice, local(date), n));
      }
    });
  }
});

describe('Energy-Charts pääskriptissä: julkaisu, pyyntöraja ja virheelliset vastaukset', () => {
  test('huomista ei vielä julkaistu (404): uusi yritys, hinnat käyttöön julkaisun jälkeen', () => {
    let published = false;
    const sim = ecMain({ start: '2026-11-03T14:00:00', ec: { published: (d) => d <= '2026-11-03' || published } });
    sim.advanceTo('2026-11-03T15:00:30');
    assert.ok(sim.ecReq().length >= 2);
    assert.equal(sim.status(0).s.p[1].ts, 0);
    assert.ok(sim.status(0).s.errTot >= 1);
    //Laitteen päivä (EET) alkaa edellisenä CET-päivänä: vastaus on vajaa (julkaistun päivän viimeinen tunti), ei 404
    assert.ok(sim.logs.some(l => /invalid data received/.test(l.msg)));
    published = true;
    sim.advanceTo('2026-11-03T15:30:00');
    assert.equal(mem(sim, 1).prices.length, 96);
    assert.ok(sim.status(0).s.p[1].ts > 0);
    assertAlive(sim);
  });

  test('liikaa pyyntöjä (429): seuraava yritys aikaisintaan otsakkeen Retry-After ajan päästä', () => {
    let limited = true;
    const res = () => limited ? { code: 429, headers: { 'retry-after': '600' }, body: '{"detail":"Too many requests"}' } : null;
    const sim = ecMain({ start: '2026-11-03T10:00:00', ec: { res } });
    assert.equal(sim.ecReq().length, 1);
    limited = false;
    sim.advanceTo('2026-11-03T10:09:50');
    assert.equal(sim.ecReq().length, 1, 'ei pyyntöjä ennen 10 min');
    sim.advanceTo('2026-11-03T10:10:30');
    assert.equal(sim.ecReq().length, 2);
    assert.equal(mem(sim, 0).prices.length, 96);
  });

  test('Retry-After isoilla kirjaimilla, ja odotus enintään 1 h', () => {
    let limited = true;
    const res = () => limited ? { code: 429, headers: { 'Retry-After': '99999' }, body: '' } : null;
    const sim = ecMain({ start: '2026-11-03T10:00:00', ec: { res } });
    limited = false;
    sim.advanceTo('2026-11-03T10:59:50');
    assert.equal(sim.ecReq().length, 1);
    sim.advanceTo('2026-11-03T11:00:30');
    assert.equal(sim.ecReq().length, 2);
  });

  test('lyhyt tai kelpaamaton Retry-After: omat odotukset kuten ennenkin', () => {
    for (const v of ['1', 'Wed, 21 Oct 2026 07:28:00 GMT', '-5']) {
      const res = (url) => ({ code: 429, headers: { 'retry-after': v }, body: '' });
      const sim = ecMain({ start: '2026-11-03T10:00:00', ec: { res } });
      sim.advanceTo('2026-11-03T10:00:30');
      //3 yritystä noin 5 s välein, sitten 2 min
      assert.equal(sim.ecReq().length, 3, v);
      assertAlive(sim);
    }
  });

  test('Retry-After koskee myös Eleringiä (esim. välityspalvelimen 429)', () => {
    const sim = boot({ start: '2026-11-03T10:00:00', settle: false });
    sim.net.res = { code: 429, headers: { 'retry-after': '300' }, body: '' };
    sim.settle();
    delete sim.net.res;
    sim.advanceTo('2026-11-03T10:04:50');
    assert.equal(sim.fetchCount(), 1);
    sim.advanceTo('2026-11-03T10:05:30');
    assert.equal(sim.fetchCount(), 2);
  });

  test('kelpaamaton vastaus: hinnat ennallaan, ei kaatumista', () => {
    const st = local('2026-11-04');
    const json = (o) => ({ code: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
    const unix = (n, sl = 900, a = st) => Array.from({ length: n }, (_, i) => a + i * sl);
    const bad = [
      ['puuttuva hinta (null)', json({ unix_seconds: unix(96), price: unix(96).map((t, i) => i === 50 ? null : 10) })],
      ['hinta tekstinä', json({ unix_seconds: unix(96), price: unix(96).map((t, i) => i === 5 ? '10' : 10) })],
      ['vajaa päivä', json({ unix_seconds: unix(95), price: unix(95).map(() => 10) })],
      ['päivä alkaa väärin', json({ unix_seconds: unix(96, 900, st + 3600), price: unix(96).map(() => 10) })],
      ['aukko', json({ unix_seconds: unix(96).map((t, i) => i > 40 ? t + 900 : t), price: unix(96).map(() => 10) })],
      ['30 min jaksot', json({ unix_seconds: unix(48, 1800), price: unix(48).map(() => 10) })],
      ['eri määrä aikoja ja hintoja', json({ unix_seconds: unix(96), price: unix(95).map(() => 10) })],
      ['puuttuvat kentät', json({ license_info: 'x' })],
      ['kentät väärää tyyppiä', json({ unix_seconds: 'abc', price: 'abc' })],
      ['hinta liian suuri', json({ unix_seconds: unix(96), price: unix(96).map(() => 90000) })],
      ['rikkinäinen JSON', { code: 200, body: '{"unix_seconds":[1,2' }],
      ['ei JSON', { code: 200, body: 'no content available' }],
      ['tyhjä', { code: 200, body: '' }]
    ];
    for (const [name, r] of bad) {
      const sim = ecMain({ start: '2026-11-03T14:00:00', ec: { res: (url) => url.includes('start=' + st) ? r : null } });
      const today = mem(sim, 0);
      sim.advanceTo('2026-11-03T15:01:00');
      assertAlive(sim);
      assert.equal(sim.evaluate('_.p[1]'), '', name);
      assert.equal(sim.status(0).s.p[1].ts, 0, name);
      assert.ok(sim.status(0).s.errTot >= 1, name);
      assert.deepEqual(mem(sim, 0), today, name);
    }
  });

  test('huomisen tarkistus epäonnistuu: vanhat hinnat käyttöön keskiyöllä, haku uudelleen', () => {
    let fail = false;
    const sim = ecMain({ start: '2026-11-03T14:00:00', ec: { res: () => fail ? { code: 500, body: '' } : null } });
    sim.advanceTo('2026-11-03T15:01:00');
    const tomorrow = mem(sim, 1);
    assert.equal(tomorrow.prices.length, 96);
    fail = true;
    sim.advanceTo('2026-11-03T23:30:00');
    assert.deepEqual(mem(sim, 1), tomorrow, 'vanhat hinnat säilyvät');
    fail = false;
    sim.advanceTo('2026-11-04T01:00:00');
    assert.deepEqual(mem(sim, 0), tomorrow);
    assert.ok(sim.status(0).s.p[0].ts > 0);
    assertAlive(sim);
  });
});

//Huom: proxy antaa alueen oman päivän (esim. SE3: CET), pääskripti pyytää suoraan laitteen paikallisen päivän.
//Simulaattorin aikavyöhyke on Helsinki, joten vertailu tehdään alueella FI (EET), jolla päivät ovat samat
describe('Energy-Charts pääskriptissä: ilmoitus rajapinnan poistumisesta (deprecated)', () => {
  /** Oikea vastaus, jossa deprecated muutettu */
  const dep = (v) => {
    const h = energyChartsHandler();
    return (url) => {
      const r = h(url);
      return Object.assign({}, r, { body: r.body.replace('"deprecated":false', '"deprecated":' + v) });
    };
  };

  test('deprecated: true -> tilaan ed = 1 ja lokiin ilmoitus, hinnat käytetään silti', () => {
    const sim = boot({ start: '2026-11-03T10:00:00', settle: false, common: { g: 'ec:SE3' } });
    sim.net.other = dep(true);
    sim.settle();
    assert.equal(sim.status(0).s.ed, 1);
    assert.ok(sim.logs.some(l => /Energy-Charts: the interface will be discontinued, see README/.test(l.msg)));
    assert.equal(mem(sim, 0).prices.length, 96);
  });

  test('ilmoitus poistuu, kun vastauksessa ei enää ole sitä, tai hintalähde vaihdetaan', () => {
    let v = true;
    const sim = boot({ start: '2026-11-03T10:00:00', settle: false, common: { g: 'ec:SE3' } });
    const h = dep(true);
    const h2 = dep(false);
    sim.net.other = (url) => (v ? h : h2)(url);
    sim.settle();
    assert.equal(sim.status(0).s.ed, 1);
    v = false;
    sim.advanceTo('2026-11-03T15:10:00');
    assert.equal(sim.status(0).s.ed, 0);
    v = true;
    sim.advanceTo('2026-11-03T23:59:00');
    assert.equal(sim.status(0).s.ed, 1);
    sim.kvs.set('priceshift', sim.kvs.get('priceshift').replace("'ec:SE3'", "'fi'"));
    sim.get('r=r');
    sim.settle();
    assert.equal(sim.status(0).s.ed, 0);
  });

  test('ilman kenttää deprecated tai muulla arvolla: ei ilmoitusta', () => {
    for (const v of ['false', '"true"', '1', 'null']) {
      const sim = boot({ start: '2026-11-03T10:00:00', settle: false, common: { g: 'ec:SE3' } });
      sim.net.other = dep(v);
      sim.settle();
      assert.equal(sim.status(0).s.ed, 0, v);
    }
  });
});

describe('Energy-Charts suoraan ja Energy-Charts-proxyn kautta: samat hinnat pääskriptissä', () => {
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'proxy', 'proxy.js'), 'utf8');
  const ext = { 'priceshift-ext': "[1,'http://localhost/script/2/prices','abcd-efgh-2345']", 'priceshift-proxy-key': 'abcd-efgh-2345' };
  const both = (sim) => [0, 1].map(i => mem(sim, i));

  for (const [name, start, until, area] of [
    ['tavallinen päivä ja huominen', '2026-11-03T10:00:00', '2026-11-03T16:10:00', 'FI'],
    //v11: proxy pitää hakujen välillä vähimmäisvälin (EC_GAP, EC_WIN)
    ['talviaikaan siirtyminen', '2026-10-25T10:00:00', '2026-10-25T10:05:00', 'FI'],
    ['kesäaikaan siirtyminen', '2026-03-29T10:00:00', '2026-03-29T10:05:00', 'FI'],
    ['päivä ennen talviaikaan siirtymistä, huominen 25 tuntia', '2026-10-24T10:00:00', '2026-10-24T16:10:00', 'FI'],
    ['päivä ennen kesäaikaan siirtymistä, huominen 23 tuntia', '2026-03-28T10:00:00', '2026-03-28T16:10:00', 'FI']
  ]) {
    test(name, () => {
      //Reitti 1: pääskripti hakee proxysta (oma proxy), proxy Energy-Chartsista
      const a = boot({ start, settle: false, common: { g: 'px' }, kvs: ext });
      a.net.other = energyChartsHandler();
      a.runScript(variant(SRC, 'energycharts').replace('  area: "",', `  area: "${area}",`), 'proxy-energycharts.js');
      a.settle();
      //Reitti 2: pääskripti hakee suoraan Energy-Chartsista
      const b = ecMain({ start, area });
      if (until) {
        a.advanceTo(until);
        b.advanceTo(until);
      }
      assertAlive(a);
      assertAlive(b);
      const ma = both(a);
      assert.ok(ma[0].prices.length >= 92);
      if (until.endsWith('16:10:00')) {
        assert.ok(ma[1].prices.length >= 92);
      }
      assert.deepEqual(ma, both(b));
    });
  }
});

describe('Energy-Charts pääskriptissä: käynnistyksen viive ja varmuustunnit (v11)', () => {
  test('käynnistyksen viiveen aikana lähtöön ei kosketa (ei hetkellistä varmuustuntia), hinnat tultua hinnan mukaan', () => {
    //MAC A8: ensimmäinen haku 64 s käynnistyksestä. Varmuustunti 00 (b = 1) ja hintaraja 0 (hinnat > 0 -> pois)
    const sim = ecMain({ start: '2026-11-03T00:05:00', mac: 'AABBCCDDEEA8', settle: false, inst: { mode: 1, m1: { l: 0 }, b: 1 } });
    sim.advanceTo('2026-11-03T00:05:55');
    assert.equal(sim.ecReq().length, 0, 'ei vielä hakua');
    assert.ok(!sim.switchLog.some(x => x.on), 'ei kytkentää päälle viiveen aikana');
    assert.ok(sim.logs.some(l => /waiting for the prices \(#1\)/.test(l.msg)));
    sim.advanceTo('2026-11-03T00:07:00');
    assert.equal(sim.ecReq().length, 1);
    assert.equal(sim.relays[0], false);
    assert.ok(!sim.switchLog.some(x => x.on), 'ei kytkentää päälle missään vaiheessa');
    assert.equal(sim.status(0).si.st, 3, 'hintaraja: hinta yli rajan');
  });

  test('hinnat eivät tule 3 minuutissa (lähde ei vastaa): varmuustunnit kuten ennenkin', () => {
    //Energy-Charts vastaa 500: virheet laskurissa, varmuustunnit kolmen virheen jälkeen
    const sim = ecMain({ start: '2026-11-03T00:05:00', ec: { res: () => ({ code: 500, body: '' }) }, inst: { mode: 1, m1: { l: 0 }, b: 1 } });
    sim.advanceTo('2026-11-03T00:06:00');
    assert.equal(sim.relays[0], true);
    assert.equal(sim.status(0).si.st, 7);
  });

  test('kelpaamaton hintalähde: varmuustunnit heti (hintoja ei tulisi koskaan)', () => {
    const sim = ecMain({ start: '2026-11-03T00:05:00', common: { g: 'ec:' }, inst: { mode: 1, m1: { l: 0 }, b: 1 } });
    sim.advanceTo('2026-11-03T00:05:30');
    assert.equal(sim.relays[0], true);
    assert.equal(sim.status(0).si.st, 7);
  });
});
