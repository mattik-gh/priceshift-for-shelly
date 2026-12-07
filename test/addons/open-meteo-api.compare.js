/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Lisäosa priceshift-open-meteo-api.js: vertailu edelliseen versioon (test/fixtures/priceshift-open-meteo-api-11-old.js)
 *
 * Ei kuulu tavalliseen testiajoon (npm test): aja lisäosan muutosten jälkeen:
 *   node --test test/addons/open-meteo-api.compare.js
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { boot, assertAlive } = require('../helpers');

const script = 'priceshift-open-meteo-api.js';
/** Edellinen versio (haku USER_OVERRIDE-funktiossa) */
const OLD = path.join(__dirname, '..', 'fixtures', 'priceshift-open-meteo-api-11-old.js');

/**
 * Vertailu edelliseen versioon: sama pääskripti, samat hinnat ja samat sääpalvelun vastaukset.
 * Lähdön tila, tuntimäärä ja ohjausminuutit verrataan jokaisen 15 minuutin jakson alussa (+1 min, kun
 * mahdolliset uudelleenajot on tehty), ja lähdön kirjoitukset koko ajalta. Sovitut erot testataan erikseen:
 * - jos päivän haku epäonnistuu, uusi versio käyttää edellisen päivän ennustetta (vanha: käyttäjän tuntimäärä)
 * - epäonnistunut haku yritetään uudelleen 10 minuutin välein (vanha: seuraavalla logiikan ajolla)
 * - asetusten tallennus ei hae ennustetta uudelleen
 * - jos ohjausminuutit puuttuvat asetuksista (hyvin vanhat asetukset), käytetään 60 (ennen asetukseen kirjoitettiin undefined;
 *   pääskripti toimii molemmilla samoin, koko tunnin)
 */
describe(`${script}: vertailu edelliseen versioon`, () => {
  /** Päivän alin lämpötila päivämäärän mukaan (eri tuntimäärä eri päivinä) */
  const weather = { 5: -12, 6: 3, 7: -20, 8: -7 };
  const net = (sim) => () => ({ body: { daily: { temperature_2m_min: [weather[sim.now().getDate()]], temperature_2m_max: [0] } } });

  /** Ajaa molemmat versiot ja palauttaa näytteet: [aika, rele, tunnit, minuutit] */
  const runBoth = (opts, until, step = 15 * 60e3) => {
    const res = [];
    for (const file of [OLD, script]) {
      const sim = boot(Object.assign({ script: file, settle: false }, opts));
      sim.net.other = net(sim);
      sim.settle();
      const rows = [];
      const end = new Date(until).getTime();
      //Ensimmäinen näyte seuraavan jakson alun jälkeen
      let t = Math.ceil(sim.now().getTime() / step) * step + 60e3;
      while (t <= end) {
        sim.advanceTo(new Date(t).toISOString());
        //Puuttuvat ohjausminuutit (vanhat asetukset): vanha versio kirjoitti undefined, uusi 60 (pääskriptin oletus, toiminta sama)
        rows.push([new Date(t).toISOString().substring(5, 16), sim.relays[0] ? 1 : 0, sim.evaluate('_.c.i[0].m2.c'), sim.evaluate('_.c.i[0].m') ?? 60]);
        t += step;
      }
      assertAlive(sim);
      res.push({ sim, rows });
    }
    return res;
  };

  const same = (a, b) => {
    const diff = a.rows.filter((r, i) => JSON.stringify(r) !== JSON.stringify(b.rows[i]));
    assert.equal(a.rows.length, b.rows.length);
    assert.deepEqual(diff, [], 'erot (vanha): ' + JSON.stringify(diff.slice(0, 5)) + ' / (uusi): ' +
      JSON.stringify(b.rows.filter((r, i) => JSON.stringify(r) !== JSON.stringify(a.rows[i])).slice(0, 5)));
  };

  test('neljä vuorokautta, eri sää joka päivä (2, 7, 8 ja 6 tuntia): lähtö ja tuntimäärä samat joka jaksossa', () => {
    const [old, neu] = runBoth({ start: '2026-10-04T23:30:00', inst: { mode: 2, m2: { p: 24, c: 2 } } }, '2026-10-08T23:50:00');
    same(old, neu);
    //Tuntimäärät vaihtuivat päivittäin (testi kattaa keskiyön muutokset)
    assert.deepEqual([...new Set(neu.rows.map(r => r[2]))].sort(), [2, 6, 7, 8]);
    assert.equal(old.sim.otherHttpLog.length, neu.sim.otherHttpLog.length, 'yhtä monta hakua');

    //Lähtöön kirjoitetaan yhtä monta kertaa samoihin tiloihin, ja ajankohta poikkeaa enintään noin 15 s
    //(uusi: haku pääsilmukan kierroksella ja logiikka seuraavalla, vanha: haku logiikan ajossa)
    const a = old.sim.switchLog, b = neu.sim.switchLog;
    assert.equal(b.length, a.length, 'kirjoitusten määrä');
    for (let i = 0; i < a.length; i++) {
      assert.equal(b[i].on, a[i].on, `kirjoitus ${i}: ${new Date(a[i].t).toISOString()}`);
      assert.ok(Math.abs(b[i].t - a[i].t) <= 15e3, `kirjoitus ${i}: ero ${(b[i].t - a[i].t) / 1000} s (${new Date(a[i].t).toISOString()})`);
    }
  });

  test('15 minuutin hinnat ja oma jakso: lähtö ja tuntimäärä samat joka jaksossa', () => {
    const [old, neu] = runBoth({ start: '2026-10-05T09:40:00', inst: { mode: 2, q: 1, m2: { p: -1, ps: 0, pe: 12, c: 2 } } }, '2026-10-07T12:00:00');
    same(old, neu);
  });

  test('käynnistys kesken päivän, hintaraja-tila: lähtö samat', () => {
    const [old, neu] = runBoth({ start: '2026-10-06T14:07:00', inst: { mode: 1, m1: { l: 'avg' } } }, '2026-10-07T23:50:00');
    same(old, neu);
  });

  test('vuorokauden vaihde ja käynnistys: lähtö ei käänny hetkeksi (ei alle minuutin kytkentöjä)', () => {
    const [, neu] = runBoth({ start: '2026-10-04T23:30:00', inst: { mode: 2, m2: { p: 24, c: 2 } } }, '2026-10-08T00:30:00');
    const log = neu.sim.switchLog;
    const short = log.filter((w, i) => log[i + 1] && log[i + 1].on !== w.on && log[i + 1].t - w.t < 60e3);
    assert.deepEqual(short.map(w => new Date(w.t).toISOString()), []);
  });
});
