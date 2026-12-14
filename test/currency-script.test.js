/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Valuutta (kokeilu, haara currency), skriptin puoli: kurssin haku ennen hintoja, siirtomaksujen ja hintarajojen
 * muunnos euroiksi asetuksia luettaessa (KVS pitää paikallisen valuutan), varakurssi KVS:ssä (priceshift-ext:n loppu)
 * ja ohjaus samoin kuin euroina annetuilla arvoilla.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { boot, assertAlive, runDay } = require('./helpers');

/** Hinta tunnin mukaan 0...10 c/kWh (kulkee hintarajan 5 c/kWh yli ja ali) */
const PRICE = (epoch, d) => (d.getHours() % 6) * 2;

/** Frankfurterin vastaus: rate = kurssi tai null = haku epäonnistuu */
function fx(state) {
  return (url) => {
    if (!url.includes('frankfurter')) {
      return null;
    }
    state.calls.push(url);
    return state.rate ? { body: { amount: 1, base: 'EUR', date: '2026-10-05', rates: { SEK: state.rate } } } : { code: 503, body: '' };
  };
}

/** Käynnistys valuutalla: yleiset asetukset ja ohjauksen hintaraja paikallisessa valuutassa */
function start(opts = {}) {
  const state = { rate: opts.rate === undefined ? 11.2 : opts.rate, calls: [] };
  const sim = boot({
    settle: false,
    start: opts.start,
    user: opts.user,
    price: PRICE,
    common: Object.assign({ cur: 'SEK', day: 56, night: 28 }, opts.common),
    inst: { mode: 1, m1: { l: opts.limit ?? 56 } },
    kvs: opts.kvs
  });
  sim.net.other = fx(state);
  sim.settle();
  assertAlive(sim);
  return { sim, state };
}

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

describe('valuutta: skriptin muunnos (kokeilu)', () => {
  test('kurssi haetaan ennen hintoja, maksut ja raja muunnetaan euroiksi, KVS pitää kruunut', () => {
    const { sim, state } = start();
    const st = sim.status(0);
    assert.match(state.calls[0], /from=EUR&to=SEK$/);
    assert.equal(st.s.fx, 11.2);
    near(st.c.day, 5);
    near(st.c.night, 2.5);
    near(st.ci.m1.l, 5);
    assert.equal(sim.cfg(-1).day, 56, 'KVS: kruunuina');
    assert.equal(sim.cfg(0).m1.l, 56, 'KVS: kruunuina');
    assert.equal(sim.kvs.get('priceshift-ext'), "[1,'','',11.2,'SEK']", 'varakurssi tallennettu ext-avaimen loppuun');
    assert.ok(sim.httpLog.length > 0, 'hinnat haettu');
  });

  test('ohjaus on sama kuin euroina annetuilla arvoilla', () => {
    const sek = start().sim;
    const eur = boot({ price: PRICE, common: { day: 5, night: 2.5 }, inst: { mode: 1, m1: { l: 5 } } });
    assert.deepEqual(runDay(sek, '2026-10-06'), runDay(eur, '2026-10-06'));
    assert.ok(runDay(eur, '2026-10-07').includes(1) && runDay(eur, '2026-10-08').includes(0), 'testi kulkee rajan yli ja ali');
  });

  test('kurssia ei saada eikä varakurssia ole: hintoja ei haeta, haku yritetään uudelleen 5 minuutin päästä', () => {
    const { sim, state } = start({ rate: null });
    assert.equal(sim.status(0).s.fx, 0);
    assert.equal(sim.httpLog.length, 0, 'ei hintahakuja ilman kurssia');
    const n = state.calls.length;
    sim.advance(4 * 60000);
    assert.equal(state.calls.length, n, 'ei uutta hakua ennen 5 minuuttia');
    state.rate = 11.2;
    sim.advance(2 * 60000);
    sim.settle();
    assert.equal(sim.status(0).s.fx, 11.2);
    assert.ok(sim.httpLog.length > 0, 'hinnat haettu kurssin jälkeen');
    near(sim.status(0).ci.m1.l, 5);
  });

  test('uudelleenkäynnistys ilman kurssipalvelua: varakurssi KVS:stä, hinnat haetaan ja raja muunnetaan', () => {
    const { sim } = start({ rate: null, kvs: { 'priceshift-ext': "[1,'http://192.168.1.50/prices','abcd-efgh-ijkl',11.2,'SEK']" } });
    assert.equal(sim.status(0).s.fx, 11.2);
    assert.ok(sim.httpLog.length > 0);
    near(sim.status(0).ci.m1.l, 5);
  });

  test('varakurssin kirjoitus säilyttää proxyn osoitteen ja avaimen', () => {
    const { sim, state } = start({ rate: 11.5, kvs: { 'priceshift-ext': "[1,'http://192.168.1.50/prices','abcd-efgh-ijkl',11.2,'SEK']" } });
    assert.equal(state.calls.length, 1);
    assert.equal(sim.kvs.get('priceshift-ext'), "[1,'http://192.168.1.50/prices','abcd-efgh-ijkl',11.5,'SEK']");
  });

  test('varakurssi toisesta valuutasta ei kelpaa', () => {
    const { sim } = start({ rate: null, kvs: { 'priceshift-ext': "[1,'','',11.8,'NOK']" } });
    assert.equal(sim.status(0).s.fx, 0);
    assert.equal(sim.httpLog.length, 0);
  });

  test('kurssi haetaan vain hintahaun yhteydessä; rajat lasketaan uudelleen KVS:n arvoista; varakurssi kirjoitetaan vain yli 2 % muutoksella', () => {
    const { sim, state } = start({ start: '2026-10-05T10:00:00' });
    const n = state.calls.length;
    state.rate = 11.3;
    //Ei hintahakua klo 10-14: ei kurssihakua
    sim.advanceTo('2026-10-05T14:30:00');
    assert.equal(state.calls.length, n, 'ei hakua ilman hintahakua');
    assert.equal(sim.status(0).s.fx, 11.2);
    //Huomisen hinnat iltapäivällä: kurssi ensin
    sim.advanceTo('2026-10-05T16:00:00');
    assert.equal(state.calls.length, n + 1, 'kurssi haettu huomisen hintojen yhteydessä');
    assert.ok(sim.status(0).s.p[1].ts > 0, 'huomisen hinnat haettu');
    assert.equal(sim.status(0).s.fx, 11.3);
    near(sim.status(0).ci.m1.l, 56 / 11.3);
    assert.equal(sim.cfg(0).m1.l, 56, 'KVS ennallaan');
    assert.equal(sim.kvs.get('priceshift-ext'), "[1,'','',11.2,'SEK']", 'alle 2 %: ei kirjoitusta');
    //Puolenyön jälkeen tämän päivän hinnat: kurssi taas ensin
    state.rate = 11.5;
    sim.advanceTo('2026-10-06T01:00:00');
    assert.equal(state.calls.length, n + 2, 'kurssi haettu tämän päivän hintojen yhteydessä');
    near(sim.status(0).ci.m1.l, 56 / 11.5);
    assert.equal(sim.kvs.get('priceshift-ext'), "[1,'','',11.5,'SEK']", 'yli 2 %: kirjoitus');
    sim.advanceTo('2026-10-06T14:00:00');
    assert.equal(state.calls.length, n + 2, 'päivällä ei hakuja');
  });

  test('käyttämättömät rajat (-999, 999) ja avg eivät muunnu', () => {
    const state = { rate: 11.2, calls: [] };
    const sim = boot({ settle: false, price: PRICE, common: { cur: 'SEK' }, inst: { mode: 2, m2: { c: 2, l: -999, m: 'avg' } } });
    sim.net.other = fx(state);
    sim.settle();
    const ci = sim.status(0).ci;
    assert.equal(ci.m2.l, -999);
    assert.equal(ci.m2.m, 'avg');
  });

  test('yli 999 olevat rajat muunnetaan (esim. HUF), vain täsmälleen -999 ja 999 ovat käyttämättömiä', () => {
    const state = { rate: 400, calls: [] };
    const sim = boot({ settle: false, price: PRICE, common: { cur: 'HUF', day: 2000 }, inst: { mode: 2, m2: { c: 2, l: -1200, m: 1500 } } });
    sim.net.other = (url) => url.includes('frankfurter') ? { body: { rates: { HUF: state.rate } } } : null;
    sim.settle();
    const st = sim.status(0);
    near(st.c.day, 5);
    near(st.ci.m2.l, -3);
    near(st.ci.m2.m, 3.75);
  });

  test('9999 ja 99999 korjataan käyttämättömiksi rajoiksi (-999, 999) ja tallennetaan, eikä niitä muunneta', () => {
    for (const [l, m] of [[-9999, 9999], [-99999, 99999]]) {
      const state = { rate: 400, calls: [] };
      const sim = boot({ settle: false, price: PRICE, common: { cur: 'HUF' }, inst: { mode: 2, m2: { c: 2, l, m } } });
      sim.net.other = (url) => url.includes('frankfurter') ? { body: { rates: { HUF: state.rate } } } : null;
      sim.settle();
      assert.deepEqual([sim.status(0).ci.m2.l, sim.status(0).ci.m2.m], [-999, 999]);
      assert.deepEqual([sim.cfg(0).m2.l, sim.cfg(0).m2.m], [-999, 999], 'tallennettu');
    }
  });

  test('valuutan vaihto asetussivulta: uudelleenluvun kurssi (fx) otetaan käyttöön heti, ilman omaa hakua', () => {
    const state = { rate: null, calls: [] };
    const sim = boot({ settle: false, price: PRICE, common: { day: 5 }, inst: { mode: 1, m1: { l: 5 } } });
    sim.net.other = fx(state);
    sim.settle();
    //Asetussivu tallentaa kruunut ja pyytää uudelleenluvun kurssin kanssa (kuten tab-config.js)
    const c = sim.cfg(-1);
    c.cur = 'SEK';
    c.day = 56;
    sim.setCfg(-1, c);
    const ci = sim.cfg(0);
    ci.m1.l = 56;
    sim.setCfg(0, ci);
    sim.get('r=r&i=0&fx=11.2');
    sim.advance(3000);
    const st = sim.status(0);
    assert.equal(st.s.fx, 11.2);
    near(st.c.day, 5);
    near(st.ci.m1.l, 5);
    assert.ok(sim.httpLog.length > 0, 'hinnat ennallaan');
  });

  test('oma lisäskripti (USER_CONFIG) näkee ja asettaa aina euroja (muistissa olevat asetukset), kurssi on kohdassa _.s.fx', () => {
    //Lisäskripti kirjaa näkemänsä arvot ja asettaa omat arvonsa euroina
    const user = `let SEEN = []; function USER_CONFIG(inst, init) { if (inst == 0) { SEEN.push([init, _.c.i[inst].m1.l, _.s.fx]); _.c.i[inst].m2.l = 4; } else if (inst < 0) { SEEN.push([init, _.c.c.day]); } }`;
    const { sim } = start({ user });
    const seen = sim.evaluate('SEEN');
    const conv = seen.filter(x => x.length == 3 && x[2]);
    assert.ok(conv.length > 0, JSON.stringify(seen));
    conv.forEach(x => near(x[1], 5));
    seen.filter(x => x.length == 2).forEach(x => assert.ok(Math.abs(x[1] - 5) < 1e-9 || x[1] == 56, JSON.stringify(x)));
    assert.equal(sim.status(0).ci.m2.l, 4, 'asetettu arvo euroina, ei muunneta');
    assert.equal(sim.cfg(0).m2.l, -999, 'lisäskriptin muutos ei tallennu KVS:ään');
  });

  test('valuutan vaihto euroon: kurssi on 1, arvoja ei muunneta', () => {
    const { sim } = start();
    assert.equal(sim.status(0).s.fx, 11.2);
    const c = sim.cfg(-1);
    c.cur = '';
    c.day = 5;
    sim.setCfg(-1, c);
    sim.get('r=r&i=0');
    sim.advance(3000);
    const st = sim.status(0);
    assert.equal(st.s.fx, 1);
    assert.equal(st.c.day, 5);
  });

  test('euro: kurssia ei haeta', () => {
    const state = { rate: 11.2, calls: [] };
    const sim = boot({ settle: false, price: PRICE, common: { day: 5 } });
    sim.net.other = fx(state);
    sim.settle();
    assert.equal(state.calls.length, 0);
    assert.equal(sim.status(0).s.fx, 1, 'euron kurssi on 1');
    assert.equal(sim.status(0).c.day, 5);
  });

  test('virheellinen tai tuntematon valuutta korjataan euroksi, ja euro tallennetaan tunnuksena EUR', () => {
    //Tyhjä oli euro testiversioissa. GBP ja XYZ: kolme isoa kirjainta, mutta ei asetussivun valuutta (kurssia ei saataisi)
    for (const cur of ['sek', 'SE', 'SEKK', 5, null, 'S1K', '', 'GBP', 'XYZ', 'EU', ',SE']) {
      const sim = boot({ common: { cur } });
      assert.equal(sim.status(0).c.cur, 'EUR', JSON.stringify(cur));
      assert.ok(sim.kvs.get('priceshift').endsWith(",'EUR']"), JSON.stringify(cur));
    }
  });

  test('valuutta EUR annettuna: kurssia ei haeta, ja hinnat haetaan', () => {
    const state = { rate: 11.2, calls: [] };
    const sim = boot({ settle: false, price: PRICE, common: { day: 5, cur: 'EUR' } });
    sim.net.other = fx(state);
    sim.settle();
    assert.equal(state.calls.length, 0);
    assert.equal(sim.status(0).s.fx, 1);
    assert.ok(sim.status(0).s.p[0].ts > 0, 'tämän päivän hinnat haettu');
    assert.equal(sim.status(0).c.day, 5);
  });

  test('jokainen asetussivun valuutta kelpaa sellaisenaan', () => {
    for (const cur of ['EUR', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'CHF']) {
      const sim = boot({ common: { cur } });
      assert.equal(sim.status(0).c.cur, cur);
    }
  });
});
