/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Käyttäjäskriptien rajapinnan (USER_CONFIG, USER_OVERRIDE, USER_LOOP) testit.
 *
 * Mukana tulevien lisäosien (src/after-build/) testit ovat hakemistossa test/addons/,
 * yksi tiedosto per lisäosa: lisäosa yksin ja lisäosa pääskriptin kanssa.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { boot, assertAlive, runDay, hours, DAY_BEFORE, DAY } = require('./helpers');

describe('käyttäjäskriptien rajapinta', () => {
  test('USER_OVERRIDE voi muuttaa ohjausta (tilakoodi 12)', () => {
    const sim = boot({
      inst: { mode: 0, m0: { c: 0 } },
      user: 'function USER_OVERRIDE(inst, cmd, callback) { callback(inst == 0 ? true : cmd); }'
    });

    assert.equal(sim.relays[0], true);
    assert.equal(sim.status(0).si.st, 12);
  });

  test('USER_OVERRIDE saa alkuperäisen ohjauksen parametrina', () => {
    const sim = boot({
      inst: { mode: 0, m0: { c: 1 } },
      user: 'let seen = []; function USER_OVERRIDE(inst, cmd, callback) { seen.push([inst, cmd]); callback(cmd); }'
    });

    assert.deepEqual(sim.evaluate('seen'), [[0, true]]);
    assert.equal(sim.relays[0], true);
    assert.equal(sim.status(0).si.st, 1, 'tilakoodi ei muutu jos ohjaus ei muutu');
  });

  test('USER_OVERRIDE callback(null) ajaa logiikan uudelleen', () => {
    const sim = boot({
      inst: { mode: 0, m0: { c: 1 } },
      user: 'let calls = 0; function USER_OVERRIDE(inst, cmd, callback) { calls++; callback(calls < 3 ? null : cmd); }'
    });
    sim.settle(60000);

    assert.equal(sim.evaluate('calls'), 3);
    assert.equal(sim.relays[0], true);
  });

  test('v11.1.1: USER_OVERRIDE pitää lähdön päällä ohjausminuuttien jälkeen: logiikka ajetaan kerran, ei jatkuvasti', () => {
    //Ennen: minuuttirajan jälkeen logiikka ajettiin uudelleen noin sekunnin välein, koska lähtö pysyi päällä
    const sim = boot({
      start: '2026-10-05T11:50:00',
      inst: { mode: 0, m0: { c: 1 }, m: 30 },
      user: 'let calls = 0; function USER_OVERRIDE(inst, cmd, callback) { calls++; callback(true); }'
    });
    sim.advanceTo('2026-10-05T12:29:00');
    const n = sim.evaluate('calls');
    sim.advanceTo('2026-10-05T12:59:00');
    assert.ok(sim.evaluate('calls') - n <= 1, 'ajoja minuuttirajan jälkeen: ' + (sim.evaluate('calls') - n));
    assert.equal(sim.relays[0], true);
    assertAlive(sim);
  });

  test('v11.1.1: ohjausminuutit ilman lisäosaa: lähtö pois minuuttirajalla kuten ennen', () => {
    const sim = boot({ start: '2026-10-05T11:50:00', inst: { mode: 0, m0: { c: 1 }, m: 30 } });
    sim.advanceTo('2026-10-05T12:20:00');
    assert.equal(sim.relays[0], true);
    sim.advanceTo('2026-10-05T12:31:00');
    assert.equal(sim.relays[0], false);
    sim.advanceTo('2026-10-05T13:05:00');
    assert.equal(sim.relays[0], true, 'seuraavan tunnin alussa taas päälle');
    assertAlive(sim);
  });

  test('v11: USER_OVERRIDE callback(-1) ohittaa ajon: lähtöön ei kosketa, ei historiariviä, seuraava ajo normaalissa tahdissa', () => {
    const sim = boot({
      start: '2026-11-07T10:00:00',
      inst: { mode: 0, m0: { c: 1 } },
      user: 'let calls = 0; let skip = true; function USER_OVERRIDE(inst, cmd, callback) { calls++; _.si[inst].str = skip ? "Ei käytössä viikonloppuna" : ""; callback(skip ? -1 : cmd); }'
    });
    sim.settle(60000);

    assert.equal(sim.relays[0], undefined, 'logiikka sanoo päälle, mutta lähtöön ei kirjoiteta lainkaan');
    assert.equal(sim.evaluate('calls'), 1, 'ei ajeta heti uudelleen (vrt. null)');
    const si = sim.status(0).si;
    assert.equal(si.st, 12);
    assert.equal(si.str, 'Ei käytössä viikonloppuna', 'lisäosan selite tilasivulle');
    assert.ok(si.chkTs > 0, 'tarkistusaika päivitetty');
    assert.equal(sim.history(0).length, 0, 'ei historiariviä');

    //Seuraava tunti: logiikka ajetaan normaalisti uudelleen, ja ohituksen päätyttyä lähtö asetetaan
    sim.evaluate('(skip = false, 0)');
    sim.advanceTo('2026-11-07T11:00:30');
    sim.settle();
    assertAlive(sim);
    assert.equal(sim.evaluate('calls'), 2);
    assert.equal(sim.relays[0], true);
    assert.equal(sim.history(0).length, 1);
  });

  test('USER_OVERRIDE voi vastata viiveellä', () => {
    const sim = boot({
      inst: { mode: 0, m0: { c: 1 } },
      user: 'function USER_OVERRIDE(inst, cmd, callback) { Timer.set(2000, false, function () { callback(false); }); }'
    });

    assert.equal(sim.relays[0], false);
    assert.equal(sim.status(0).si.st, 12);
  });

  test('USER_CONFIG kutsutaan asetuksia ladattaessa ja ennen logiikkaa', () => {
    const sim = boot({
      inst: { mode: 0, m0: { c: 1 } },
      user: 'let cfgCalls = []; function USER_CONFIG(inst, initialized) { cfgCalls.push([inst, initialized]); }'
    });

    assert.deepEqual(sim.evaluate('cfgCalls'), [[-1, true], [0, true], [1, true], [2, true], [0, false]]);
  });

  test('USER_CONFIG voi muuttaa asetuksia lennossa', () => {
    const sim = boot({
      inst: { mode: 0, m0: { c: 0 } },
      user: 'function USER_CONFIG(inst, initialized) { if (inst == 0) { _.c.i[0].m0.c = 1; } }'
    });

    assert.equal(sim.relays[0], true);
  });

  test('USER_LOOP kutsutaan kun muuta tehtävää ei ole', () => {
    const sim = boot({
      inst: { mode: 0, m0: { c: 1 } },
      user: 'let loops = 0; function USER_LOOP() { loops++; loopRunning = false; }'
    });
    sim.advance(60000);

    assert.ok(sim.evaluate('loops') >= 5);
    assert.equal(sim.request('r=s&i=0').code, 200);
  });
});
