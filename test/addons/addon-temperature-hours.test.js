/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Lisäosa priceshift-addon-temperature-hours.js: halvimpien tuntien määrä ja ohjausminuutit Add-on-anturin lämpötilan mukaan
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, runDay, hours, DAY_BEFORE, DAY } = require('../helpers');
const { loadAddon } = require('../sim/addon-alone');

const script = 'priceshift-addon-temperature-hours.js';

describe(`${script}: yksin`, () => {
  const sensor = (tC) => ({ 'temperature:100': { tC } });
  /** Lisäosa, jolle pääskripti on lukenut asetukset: 2 tuntia, 60 minuuttia */
  const load = (temp) => {
    const addon = loadAddon(script, { components: temp === undefined ? {} : sensor(temp), config: [{ m2: { c: 2 }, m: 60 }] });
    addon.config(0, true);
    return addon;
  };

  test('lisäosa käyttää vain USER_CONFIG-rajapintaa', () => {
    const addon = loadAddon(script);
    assert.equal(addon.has('USER_CONFIG'), true);
    assert.equal(addon.has('USER_OVERRIDE'), false);
  });

  const cases = [
    //[lämpötila, tunnit, minuutit]
    [10, 2, 60], [0, 2, 60], [-4.9, 2, 60],
    [-5, 6, 45], [-9.9, 6, 45],
    [-10, 7, 45], [-14.9, 7, 45],
    [-15, 8, 60], [-30, 8, 60]
  ];

  for (const [temp, h, m] of cases) {
    test(`${temp} °C -> ${h} tuntia, ${m} minuuttia`, () => {
      const addon = load(temp);
      const cfg = addon.config(0, false);
      assert.equal(cfg.m2.c, h);
      assert.equal(cfg.m, m);
      assert.match(addon.state.si[0].str, new RegExp(`halvat tunnit: ${h} h, ohjaus: ${m} min`));
    });
  }

  test('v11: 15 tai 30 minuutin tarkkuudella tilarivillä ei ole ohjausminuutteja (ne ovat käytössä vain tunnin keskihinnalla)', () => {
    for (const q of [1, 2]) {
      const addon = load(-7);
      addon.state.c.i[0].q = q;
      const cfg = addon.config(0, false);
      assert.equal(cfg.m, 45, 'minuutit asetetaan silti');
      assert.match(addon.state.si[0].str, / -> halvat tunnit: 6 h$/);
    }
  });

  test('sään lauhtuessa palataan käyttäjän asettamiin arvoihin', () => {
    const addon = load(-20);
    assert.equal(addon.config(0, false).m2.c, 8);

    addon.components['temperature:100'].tC = 3;
    const cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 2);
    assert.equal(cfg.m, 60);
  });

  test('käyttöliittymästä tallennetut uudet arvot otetaan pohjaksi', () => {
    const addon = load(-20);
    addon.config(0, false);

    //Pääskripti lukee tallennetut asetukset uudelleen
    addon.state.c.i[0].m2.c = 5;
    addon.state.c.i[0].m = 30;
    addon.config(0, true);
    assert.equal(addon.value('stateGet("hours")'), 5);

    addon.components['temperature:100'].tC = 3;
    const cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 5);
    assert.equal(cfg.m, 30);
  });

  test('v11: hystereesi: -15 °C:n raja (8 h) päättyy vasta yli -14.5 °C:ssa', () => {
    const addon = load(-20);
    assert.equal(addon.config(0, false).m2.c, 8);
    addon.components['temperature:100'].tC = -14.6;
    assert.equal(addon.config(0, false).m2.c, 8, '-14.6 °C');
    assert.match(addon.state.si[0].str, /-14\.6°C \(ei vielä yli -14\.5°C\) -> halvat tunnit: 8 h/, 'selite');
    for (const [t, h] of [[-14.8, 8], [-14.5, 8], [-14.4, 7]]) {
      addon.components['temperature:100'].tC = t;
      assert.equal(addon.config(0, false).m2.c, h, `${t} °C`);
    }
    assert.doesNotMatch(addon.state.si[0].str, /ei vielä/, 'ei hystereesiä -> ei mainintaa');
  });

  test('v11: hystereesi: -5 °C:n kohdalla heiluva lämpötila ei vaihda tuntimäärää', () => {
    const addon = load(-5.2);
    for (const t of [-4.9, -5.1, -4.6, -5, -4.8, -4.5]) {
      addon.components['temperature:100'].tC = t;
      assert.equal(addon.config(0, false).m2.c, 6, `${t} °C`);
    }
    addon.components['temperature:100'].tC = -4.4;
    assert.equal(addon.config(0, false).m2.c, 2, 'yli -4.5 °C: käyttäjän arvo');
    addon.components['temperature:100'].tC = -4.9;
    assert.equal(addon.config(0, false).m2.c, 2, 'lämpimältä puolelta ei siirrytä rajalle ennen kuin raja alittuu');
    addon.components['temperature:100'].tC = -5;
    assert.equal(addon.config(0, false).m2.c, 6, '-5 °C: raja heti');
  });

  test('v11: hystereesi: kylmempään heti, suora siirtymä lämpimään', () => {
    const addon = load(3);
    assert.equal(addon.config(0, false).m2.c, 2);
    addon.components['temperature:100'].tC = -20;
    assert.equal(addon.config(0, false).m2.c, 8, 'kylmempään heti');
    addon.components['temperature:100'].tC = 3;
    assert.equal(addon.config(0, false).m2.c, 2, 'suoraan lämpimään');
  });

  test('v11: hystereesi: ensimmäinen lukema ilman hystereesiä, hystereesi 0 toimii kuten ennen', () => {
    assert.equal(load(-4.8).config(0, false).m2.c, 2, 'ensimmäinen lukema -4.8 °C');
    const addon = load(-5);
    addon.value('TEMP_HYST = 0');
    assert.equal(addon.config(0, false).m2.c, 6);
    addon.components['temperature:100'].tC = -4.9;
    assert.equal(addon.config(0, false).m2.c, 2);
  });

  test('v11: anturi katkeaa: hystereesin tila säilyy', () => {
    const addon = load(-5.5);
    assert.equal(addon.config(0, false).m2.c, 6);
    addon.components['temperature:100'].tC = null;
    assert.equal(addon.config(0, false).m2.c, 2, 'ilman lukemaa käyttäjän arvo');
    addon.components['temperature:100'].tC = -4.7;
    assert.equal(addon.config(0, false).m2.c, 6, 'tila säilyi: -4.7 °C yhä rajalla');
  });

  test('v11: rajat merkkijonona, TEMP_LEVELS vapautettu, hystereesin taso tallessa', () => {
    const addon = load(-12);
    assert.equal(addon.value('TEMP_LEVELS'), null);
    assert.equal(addon.value('addonState.length'), addon.value('STATE_SIZE') + 9);
    addon.config(0, false);
    assert.equal(addon.value('stateGet("level")'), 1, '-10 °C:n raja');
  });

  test('v11: vanhat asetukset ilman ohjausminuutteja: käytetään 60 minuuttia', () => {
    const addon = loadAddon(script, { components: sensor(3), config: [{ m2: { c: 2 }, m: undefined }] });
    addon.config(0, true);
    assert.equal(addon.config(0, false).m, 60);
  });

  test('v11: rajat ovat asetus (TEMP_LEVELS)', () => {
    const addon = load(-3);
    addon.value('TEMP_LEVELS = [[0, 5, 30]]');
    //Rajat muunnetaan käynnistyksessä: muunnos ajetaan uudelleen uusilla rajoilla
    addon.value(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'after-build', script), 'utf8').match(/\(function \(\) \{[\s\S]*?\n\}\)\(\);/)[0]);
    addon.config(0, true);
    const cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 5);
    assert.equal(cfg.m, 30);
  });

  test('anturi puuttuu: käyttäjän arvot ja virheteksti', () => {
    const addon = load(undefined);
    const cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 2);
    assert.equal(cfg.m, 60);
    assert.match(addon.state.si[0].str, /anturia 100 ei löytynyt/i);
  });

  test('anturin numero on asetus (TEMP_SENSOR): anturi 101', () => {
    const addon = loadAddon(script, { components: { 'temperature:101': { tC: -20 } }, config: [{ m2: { c: 2 }, m: 60 }] });
    addon.config(0, true);
    addon.config(0, false);
    assert.match(addon.state.si[0].str, /anturia 100 ei löytynyt/i, 'oletus 100');

    addon.value('TEMP_SENSOR = 101');
    assert.equal(addon.config(0, false).m2.c, 8, 'anturin 101 lukema käytössä');
  });

  test('muiden ohjausten asetuksiin ei kosketa', () => {
    const addon = load(-20);
    addon.config(1, true);
    addon.config(1, false);
    assert.equal(addon.state.c.i[1].m2.c, 4);
    assert.equal(addon.state.si[1].str, '');
  });

  test('uusi asennus (asetuksia ei vielä ole) ei kaada lisäosaa', () => {
    const addon = loadAddon(script, { components: sensor(-20) });
    addon.state.c.i[0] = {};
    addon.config(0, true);
    assert.deepEqual(addon.state.c.i[0], {});
  });
});

describe(`${script}: pääskriptin kanssa`, () => {
  test('leuto sää: käytetään asetettua tuntimäärää', () => {
    const sim = boot({
      script, start: DAY_BEFORE,
      inst: { mode: 2, m2: { p: 24, c: 2 } },
      components: { 'temperature:100': { tC: 5 } }
    });

    assert.deepEqual(runDay(sim, DAY), hours([2, 3]));
  });

  test('-12 °C: 7 halvinta tuntia ja 45 minuuttia', () => {
    const sim = boot({
      script, start: DAY_BEFORE,
      inst: { mode: 2, m2: { p: 24, c: 2 } },
      components: { 'temperature:100': { tC: -12 } }
    });

    assert.deepEqual(runDay(sim, DAY), hours([0, 1, 2, 3, 4, 5, 23]));
    assert.equal(sim.evaluate('_.c.i[0].m'), 45);

    sim.advanceTo('2026-10-07T02:30:00');
    assert.equal(sim.relays[0], true);
    sim.advanceTo('2026-10-07T02:46:00');
    assert.equal(sim.relays[0], false, 'ohjausminuutit käytetty');
  });

  test('v11: -5 °C:n kohdalla tunneittain heiluva lämpötila: tuntimäärä ja suunnitelma pysyvät samoina koko päivän', () => {
    const sim = boot({
      script, start: DAY_BEFORE,
      inst: { mode: 2, m2: { p: 24, c: 2 } },
      components: { 'temperature:100': { tC: -5.1 } }
    });
    assert.equal(sim.evaluate('_.c.i[0].m2.c'), 6);

    const counts = [];
    for (let h = 0; h < 24; h++) {
      sim.components['temperature:100'] = { tC: h % 2 ? -4.6 : -5.1 };
      sim.advanceTo(`${DAY}T${String(h).padStart(2, '0')}:30:00`);
      counts.push(sim.evaluate('_.c.i[0].m2.c'));
    }
    assert.deepEqual([...new Set(counts)], [6], 'tuntimäärä: ' + counts.join(','));
  });

  test('-20 °C: 8 halvinta tuntia', () => {
    const sim = boot({
      script, start: DAY_BEFORE,
      inst: { mode: 2, m2: { p: 24, c: 2 } },
      components: { 'temperature:100': { tC: -20 } }
    });

    assert.deepEqual(runDay(sim, DAY), hours([0, 1, 2, 3, 4, 5, 13, 23]));
  });
});
