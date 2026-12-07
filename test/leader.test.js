/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * v11: pääskripti toisen laitteen hintalähteenä (johtaja): toinen PriceShift (seuraaja) käyttää johtajan skriptin
 * osoitetta omana proxynaan (http://<johtaja>/script/1). Johtaja antaa muistissa olevat hinnat pakattuina (f=p) samassa
 * muodossa kuin proxy.js. Jos päivän hintoja ei vielä ole, vastaus on 503 ja Retry-After (johtajan oma hakuaika),
 * ja seuraaja odottaa sen ilman virhettä (suunniteltu odotus, yksi lokirivi).
 * Kaksi simulaattoria: seuraajan proxypyynnöt ohjataan johtajan simulaattorille (net.px).
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { boot, assertAlive } = require('./helpers');
const { energyChartsHandler } = require('./sim/energycharts');

const EXT = { 'priceshift-ext': "[1,'http://192.168.1.50/script/1']" };

/** Pääskriptin muistissa olevat hinnat */
const mem = (sim) => [0, 1].map(i => ({ p: sim.evaluate(`_.p[${i}]`), st: sim.evaluate(`_.s.p[${i}].st`), sl: sim.evaluate(`_.s.p[${i}].sl`) }));

/**
 * Johtaja ja seuraaja. Kellot etenevät yhdessä (askel 10 s)
 *
 * @param {string} start alku
 * @param {object} lead johtajan boot-asetukset (common.g = hintalähde)
 * @param {object} follow seuraajan boot-asetukset
 */
function pair(start, lead = {}, follow = {}) {
  const a = boot(Object.assign({ start, settle: false }, lead));
  a.net.other = energyChartsHandler();
  //Päälaitteen oma haku epäonnistuu (esim. 500) alusta asti
  if (lead.netMode) {
    a.net.mode = lead.netMode;
  }
  //Seuraajalla eri MAC-osoite kuin johtajalla (sama viive osuisi johtajan omaan hakuun, jolloin vastaus on "kiireinen")
  const b = boot(Object.assign({ start, settle: false, kvs: EXT, mac: 'AABBCCDDEE01' }, follow, { common: Object.assign({ g: 'px' }, follow.common) }));
  b.net.px = (url) => {
    const r = a.request(url.substring(url.indexOf('?') + 1), '');
    return { code: r.code, body: r.body, headers: Object.fromEntries(r.headers) };
  };
  const both = { a, b };
  //Simulaattorin advanceTo ottaa paikallisen ajan merkkijonona (ilman Z:aa)
  const local = (ms) => {
    const d = new Date(ms);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };
  //Kellot yhdessä 5 s askelin (johtajan Retry-After lasketaan sen omasta kellosta)
  both.advanceTo = (t) => {
    const end = new Date(t).getTime();
    for (let x = a.now().getTime() + 5000; x < end; x += 5000) {
      a.advanceTo(local(x));
      b.advanceTo(local(x));
    }
    a.advanceTo(t);
    b.advanceTo(t);
    assertAlive(a);
    assertAlive(b);
  };
  both.advanceTo(local(new Date(start).getTime() + 30000));
  return both;
}

/** Pakattu pyyntö johtajalle kuten seuraaja sen tekee: { code, body, headers } */
const ask = (sim, date, off = '%2b02:00') => {
  const r = sim.request(`fields=px&f=p&start=${date}T00:00:00${off}&end=${date}T23:59:59${off}`, '');
  return { code: r.code, body: r.body, headers: Object.fromEntries(r.headers) };
};

describe('johtaja: pakatut hinnat toiselle laitteelle (f=p)', () => {
  test('vastaus kuten proxyllä: versio, kello, lähde, hakuaika, alku, jakso ja hinnat', () => {
    const sim = boot({ start: '2026-11-03T10:00:00' });
    const r = ask(sim, '2026-11-03');
    assert.equal(r.code, 200);
    assert.equal(r.headers['Content-Type'], 'text/plain');
    assert.equal(r.headers['Content-Encoding'], undefined);
    const f = r.body.split(';');
    assert.equal(f.length, 7);
    assert.equal(f[0], '1');
    assert.ok(Math.abs(Number(f[1]) - sim.epoch()) <= 1);
    assert.equal(f[2], 'Elering FI');
    assert.equal(Number(f[3]), sim.status(0).s.p[0].ts);
    assert.equal(Number(f[4]), sim.status(0).s.p[0].st);
    assert.equal(Number(f[5]), 900);
    assert.equal(Buffer.from(f[6], 'base64').toString('latin1'), sim.evaluate('_.p[0]'));
  });

  test('lähde: Energy-Charts ja alue, oma proxy välitetään sellaisenaan', () => {
    const ec = boot({ start: '2026-11-03T10:00:00', settle: false, common: { g: 'ec:SE3' } });
    ec.net.other = energyChartsHandler();
    ec.settle();
    assert.equal(ask(ec, '2026-11-03').body.split(';')[2], 'Energy-Charts SE3');
    const px = boot({ start: '2026-11-03T10:00:00', common: { g: 'px' }, kvs: { 'priceshift-ext': "[1,'http://192.168.1.60/prices']" } });
    assert.equal(ask(px, '2026-11-03').body.split(';')[2], '');
  });

  test('huominen ennen johtajan omaa hakuaikaa: 503 ja Retry-After hakuaikaan + 30 s', () => {
    //Elering, MAC A8: hakuaika 15:04:04
    const sim = boot({ start: '2026-11-03T14:00:00', mac: 'AABBCCDDEEA8' });
    //Sekunnit klo 15:00 + viive asti simulaattorin hetkestä + 30 s
    const left = (s, d) => String(Math.round((new Date('2026-11-03T15:00:00').getTime() + d * 1000 - s.now().getTime()) / 1000) + 30);
    let r = ask(sim, '2026-11-04');
    assert.equal(r.code, 503);
    assert.equal(r.headers['Retry-After'], left(sim, 244));
    //Energy-Charts, MAC A8: hakuaika 15:32:00
    const ec = boot({ start: '2026-11-03T14:00:00', mac: 'AABBCCDDEEA8', settle: false, common: { g: 'ec:SE3' } });
    ec.net.other = energyChartsHandler();
    ec.settle();
    r = ask(ec, '2026-11-04');
    assert.equal(r.headers['Retry-After'], left(ec, 1920));
  });

  test('huominen hakuajan jälkeen ilman hintoja: Retry-After 5 min. Tänään ilman hintoja: 1 min', () => {
    const sim = boot({ start: '2026-11-03T14:00:00', settle: false });
    sim.net.mode = 500;
    sim.settle();
    sim.advanceTo('2026-11-03T15:30:00');
    assert.equal(ask(sim, '2026-11-04').headers['Retry-After'], '300');
    assert.equal(ask(sim, '2026-11-03').headers['Retry-After'], '60');
    assert.equal(ask(sim, '2026-11-03').code, 503);
  });

  test('muu päivä tai kelpaamaton päivämäärä: 503 ilman Retry-After-otsaketta (seuraajalle virhe)', () => {
    const sim = boot({ start: '2026-11-03T10:00:00' });
    for (const d of ['2026-11-02', '2026-11-05', '2025-11-03', 'xxxx']) {
      const r = ask(sim, d);
      assert.equal(r.code, 503, d);
      assert.equal(r.headers['Retry-After'], undefined, d);
    }
    const r = sim.request('fields=px&f=p', '');
    assert.equal(r.code, 503);
    assertAlive(sim);
  });

  test('johtajan silmukka kiireinen: 503 ilman Retry-After-otsaketta', () => {
    const sim = boot({ start: '2026-11-03T10:00:00' });
    sim.evaluate('loopRunning = true');
    const r = ask(sim, '2026-11-03');
    assert.equal(r.code, 503);
    assert.equal(r.headers['Retry-After'], undefined);
  });
});

describe('johtaja ja seuraaja yhdessä', () => {
  for (const [name, g] of [['Elering', 'fi'], ['Energy-Charts', 'ec:FI']]) {
    test(`${name}: seuraajalla samat hinnat ja lähde kuin johtajalla, tänään ja huomenna`, () => {
      const x = pair('2026-11-03T10:00:00', { common: { g } });
      x.advanceTo('2026-11-03T16:10:00');
      assert.ok(x.a.evaluate('_.p[1]').length >= 92 * 3);
      assert.deepEqual(mem(x.b), mem(x.a));
      assert.equal(x.b.status(0).s.ps, g === 'fi' ? 'Elering FI' : 'Energy-Charts FI');
      assert.equal(x.b.status(0).s.errTot, 0);
      assert.equal(x.b.otherHttpLog.length, 0, 'seuraaja ei hae Energy-Chartsista');
      //Seuraajan "hinnat päivitetty" on johtajan hakuaika
      assert.equal(x.b.status(0).s.p[1].ts, x.a.status(0).s.p[1].ts);
    });
  }

  test('seuraaja vaihtaa lähteeksi Eleringin: proxyn kertoma lähde ja kellojen ero tyhjenevät (v11)', () => {
    const x = pair('2026-11-03T10:00:00', { common: { g: 'ec:FI' } });
    x.advanceTo('2026-11-03T10:10:00');
    const b = x.b;
    assert.equal(b.status(0).s.ps, 'Energy-Charts FI');
    b.evaluate('_.s.pd = 5');
    b.kvs.set('priceshift', b.kvs.get('priceshift').replace("'px'", "'fi'"));
    b.get('r=r');
    b.settle();
    assert.equal(b.status(0).c.g, 'fi');
    assert.equal(b.status(0).s.ps, '');
    assert.equal(b.status(0).s.pd, 0);
    assert.ok(b.status(0).s.p[0].ts > 0, 'hinnat haettu Eleringiltä');
  });

  test('Energy-Charts-johtaja hakee huomisen klo 15:32: seuraaja odottaa sen ilman virheitä, yksi lokirivi', () => {
    //Johtaja MAC A8 -> 15:32:00, seuraaja MAC 00 -> pyytää klo 15:03:00
    const x = pair('2026-11-03T14:00:00', { common: { g: 'ec:FI' }, mac: 'AABBCCDDEEA8' }, { mac: 'AABBCCDDEE00' });
    x.advanceTo('2026-11-03T15:31:50');
    const b = x.b;
    assert.equal(b.evaluate('_.p[1]'), '');
    assert.equal(b.status(0).s.errTot, 0);
    assert.equal(b.status(0).s.errCnt, 0);
    //Käynnistyksessä tämän päivän odotus (johtajan käynnistysviive), huomisesta yksi rivi
    const lines = b.logs.filter(l => /prices not available yet/.test(l.msg) && l.t >= new Date('2026-11-03T15:00:00').getTime());
    assert.equal(lines.length, 1);
    assert.match(lines[0].msg, /prices not available yet, next request 15:32$/);
    assert.ok(!b.logs.some(l => /getting prices failed/.test(l.msg)));
    //Yksi pyyntö 15:03 ja seuraava vasta johtajan haun jälkeen
    const n = b.httpLog.length;
    x.advanceTo('2026-11-03T15:33:00');
    assert.equal(b.httpLog.length, n + 1);
    assert.ok(b.httpLog.at(-1).t >= new Date('2026-11-03T15:32:30').getTime());
    assert.deepEqual(mem(b)[1], mem(x.a)[1]);
    assert.equal(b.status(0).s.errTot, 0);
    assert.ok(!x.a.logs.some(l => /503|Retry/.test(l.msg)), 'johtaja ei kirjaa vastauksiaan lokiin');
  });

  test('seuraaja käynnistyy ennen johtajaa: tänään odotetaan minuutti kerrallaan, ei virheitä', () => {
    const x = pair('2026-11-03T10:00:00', { common: { g: 'ec:FI' }, mac: 'AABBCCDDEEA8' });
    //Johtajan käynnistysviive 64 s: seuraaja saa ensin 503 ja Retry-After 60
    x.advanceTo('2026-11-03T10:03:00');
    assert.deepEqual(mem(x.b)[0], mem(x.a)[0]);
    assert.ok(x.b.evaluate('_.p[0]').length >= 92 * 3);
    assert.equal(x.b.status(0).s.errTot, 0);
    assert.ok(x.b.logs.some(l => /prices not available yet, next request 10:01$/.test(l.msg)));
  });

  test('johtaja ei vastaa päivästä (503 ilman otsaketta): seuraajalle virhe kuten ennenkin', () => {
    const x = pair('2026-11-03T10:00:00');
    x.b.net.px = () => ({ code: 503, body: '' });
    x.b.evaluate('_.s.p[0].ts = 0');
    x.advanceTo('2026-11-03T10:01:00');
    assert.ok(x.b.status(0).s.errTot >= 1);
    assert.ok(x.b.logs.some(l => /code 503/.test(l.msg)));
    assert.ok(!x.b.logs.some(l => /prices not available yet/.test(l.msg)));
  });

  test('429 ja Retry-After: virhe ja lokirivi seuraavan pyynnön ajasta', () => {
    const x = pair('2026-11-03T10:00:00');
    x.b.net.px = () => ({ code: 429, body: '', headers: { 'Retry-After': '600' } });
    x.b.evaluate('_.s.p[0].ts = 0');
    x.advanceTo('2026-11-03T10:01:00');
    assert.equal(x.b.status(0).s.errTot, 1);
    assert.ok(x.b.logs.some(l => /price source asked to wait, next request 10:1[01]$/.test(l.msg)));
  });
});

describe('asiakaslaite käynnistyksessä: odotus ilman varmuustunteja (v11)', () => {
  test('päälaite ei ole vielä saanut hintoja: asiakaslaite ei koske lähtöön, hinnat tultua hinnan mukaan', () => {
    //Päälaite Energy-Charts, MAC A8: hinnat 64 s käynnistyksestä. Asiakaslaitteella varmuustunti 10 ja hintaraja 0
    const x = pair('2026-11-03T10:00:00', { common: { g: 'ec:FI' }, mac: 'AABBCCDDEEA8' }, { inst: { mode: 1, m1: { l: 0 }, b: 1 << 10 } });
    assert.ok(!x.b.switchLog.some(s => s.on), 'ei kytkentää odotuksen aikana');
    x.advanceTo('2026-11-03T10:03:30');
    assert.ok(x.b.evaluate('_.p[0]').length >= 92 * 3);
    assert.equal(x.b.relays[0], false);
    assert.ok(!x.b.switchLog.some(s => s.on), 'ei kytkentää päälle missään vaiheessa');
    assert.equal(x.b.status(0).s.errTot, 0);
  });

  test('päälaite ei saa hintoja 3 minuutissa: asiakaslaite ottaa varmuustunnit käyttöön', () => {
    //Päälaitteen oma haku Eleringiltä epäonnistuu (500): asiakaslaite saa 503 ja Retry-After eikä virheitä
    const x = pair('2026-11-03T10:00:00', { common: { g: 'fi' }, netMode: 500 }, { inst: { mode: 1, m1: { l: 0 }, b: 1 << 10 } });
    x.advanceTo('2026-11-03T10:02:30');
    assert.ok(!x.b.switchLog.some(s => s.on), 'ei vielä varmuustunteja');
    assert.equal(x.b.status(0).s.errTot, 0);
    x.advanceTo('2026-11-03T10:04:30');
    assert.equal(x.b.relays[0], true, 'varmuustunti 3 minuutin jälkeen');
    assert.equal(x.b.status(0).si.st, 7);
  });
});
