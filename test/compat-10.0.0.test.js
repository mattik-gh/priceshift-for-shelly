/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Hintojen jäsennys ennallaan: sama Eleringin vastaus antaa nykyisellä skriptillä täsmälleen samat hinnat
 * kuin julkaistulla versiolla 10.0.0 (test/fixtures/shelly-porssisahko-10.0.0.js = julkaistu koontiversio).
 *
 * Verrataan skriptin muistissa olevia hintoja (_.p: 3 tavua jaksoa kohden) sekä alkuhetkeä ja jakson pituutta.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, assertAlive } = require('./helpers');

const V10 = path.join(__dirname, 'fixtures', 'shelly-porssisahko-10.0.0.js');
const fixture = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'latin1');

/** Kellonsiirtopäivän vastaus kuten prices.test.js:ssä: molempien tallennettujen vastausten rivit yhdistettynä */
const dstBody = (day) => (url) => {
  if (!url.includes(`start=${day}T00:00:00`)) {
    return null;
  }
  const a = fixture(`elering-fi-${day}-ennen-kellonsiirtoa.csv`).trim().split('\n');
  const b = fixture(`elering-fi-${day}-kellonsiirron-jalkeen.csv`).trim().split('\n');
  const rows = [...new Set(a.slice(1).concat(b.slice(1)))].sort((x, y) => Number(x.split('"')[1]) - Number(y.split('"')[1]));
  return [a[0]].concat(rows).join('\n') + '\n';
};

/**
 * Hinnat muistissa: [päivä 0, päivä 1] { p: pakattu merkkijono, st, sl }
 * body = (url) => vastaus tai null (simulaattorin oma vastaus)
 */
function prices(opts, body, until) {
  const sim = boot(Object.assign({ settle: false }, opts));
  sim.net.body = body;
  sim.settle();
  if (until) {
    sim.advanceTo(until);
  }
  assertAlive(sim);
  return [0, 1].map(i => ({ p: sim.evaluate(`_.p[${i}]`), st: sim.evaluate(`_.s.p[${i}].st`), sl: sim.evaluate(`_.s.p[${i}].sl`) }));
}

describe('Eleringin hintojen jäsennys sama kuin versiossa 10.0.0', () => {
  const cases = [
    ['tavallinen päivä (tallennettu oikea vastaus)', '2026-10-03T10:00:00', (url) => url.includes('start=2026-10-03T') ? fixture('elering-fi-2026-10-03.csv') : null, null],
    ['simulaattorin vastaus, tänään ja huominen', '2026-10-05T10:00:00', null, '2026-10-05T15:10:00'],
    ['kesäaikaan siirtyminen, haku ennen kellonsiirtoa', '2026-03-29T00:30:00', dstBody('2026-03-29'), null],
    ['kesäaikaan siirtyminen, haku kellonsiirron jälkeen', '2026-03-29T10:00:00', dstBody('2026-03-29'), null],
    ['talviaikaan siirtyminen, haku ennen kellonsiirtoa', '2025-10-26T00:30:00', dstBody('2025-10-26'), null],
    ['talviaikaan siirtyminen, haku kellonsiirron jälkeen', '2025-10-26T10:00:00', dstBody('2025-10-26'), null]
  ];

  for (const [name, start, body, until] of cases) {
    test(name, () => {
      const now = prices({ start }, body, until);
      const old = prices({ start, main: V10 }, body, until);
      assert.ok(now[0].p.length >= 92 * 3, 'tämän päivän hinnat');
      if (until) {
        assert.ok(now[1].p.length >= 92 * 3, 'huomisen hinnat');
      }
      assert.deepEqual(now, old);
    });
  }

  test('paluu versioon 10.0.0: virtuaalinen kytkin 6200 käsitellään puuttuvana lähtönä (ei kaatumista eikä jatkuvaa yritystä)', () => {
    //Asetukset tallennettuina version 10.1 muodossa (lista, lähtö 6200)
    const sim = boot({
      start: '2026-10-06T10:10:00', main: V10, booleans: [200],
      kvs: { 'porssisahko-1': "[1,1,0,[1],[0],[24,0,-999,0,999,0,23,0,23,0,0],0,0,[6200],0,0,0,60,0,0]" }
    });
    assertAlive(sim);
    assert.equal(sim.status(0).si.oe, 6200);
    assert.ok(sim.status(0).si.chkTs > 0);
    const n = sim.switchLog.length;
    sim.advanceTo('2026-10-06T10:40:00');
    assert.equal(sim.switchLog.length, n, 'ei uusia yrityksiä tunnin sisällä');
    assert.equal(sim.boolValues[200], undefined, '10.0.0 ei tunne virtuaalikytkintä');
  });

  test('paluu versioon 10.0.0: yleisten asetusten lopussa oleva värimaailma (th) ei haittaa, muut asetukset säilyvät', () => {
    const sim = boot({ start: '2026-10-06T10:10:00', main: V10, kvs: { porssisahko: "[1,'ee',24,4,3,['Varaaja'],1,48,1,1101,331,7,22,2]" } });
    assertAlive(sim);
    const c = sim.status(0).c;
    assert.deepEqual([c.g, c.vat, c.day, c.night, c.names, c.cnt, c.hist, c.tt, c.de], ['ee', 24, 4, 3, ['Varaaja'], 1, 48, 1, 22]);
    assert.equal(c.th, undefined, '10.0.0 ei tunne asetusta');
    assert.ok(sim.status(0).s.p[0].ts > 0, 'hinnat haettu');
  });

  test('vertailu on aito: 10.0.0 on eri skripti', () => {
    const src = fs.readFileSync(V10, 'utf8');
    assert.match(src, /v:"10\.0\.0"/);
    assert.doesNotMatch(src, /fields=px/);
  });
});
