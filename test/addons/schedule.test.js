/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Lisäosa priceshift-schedule.js: aikajaksot, joina asetusten mukainen ohjaus ohitetaan (v11)
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { compactAddon } = require('../../after-build');
const { boot, assertAlive } = require('../helpers');
const { loadAddon } = require('../sim/addon-alone');

const script = 'priceshift-schedule.js';

//v11: säännöt muunnetaan käynnistyksessä merkkijonoksi, joten muut säännöt testataan lisäosan muunnelmalla, jossa RULES on
//vaihdettu (kuten laitetestissä). Pääskriptin kanssa muunnelma kootaan kuten jaettava tiedosto (compactAddon)
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'after-build', script), 'utf8');
let variants = 0;
const variant = (rules, compact) => {
  let code = SRC.replace(/let RULES = \[[\s\S]*?\n\];/, () => 'let RULES = ' + JSON.stringify(rules) + ';');
  assert.notEqual(code, SRC, 'RULES löytyy lisäosasta');
  if (compact) {
    code = compactAddon(script, code);
  }
  const file = path.join(os.tmpdir(), `priceshift-schedule-test-${process.pid}-${variants++}.js`);
  fs.writeFileSync(file, code);
  return file;
};

//28.11.2026 = lauantai, 29.11. = sunnuntai, 27.11. = perjantai, 26.11. = torstai
describe(`${script}: yksin`, () => {
  /** Lisäosa annetuilla säännöillä ja kellonajalla */
  const withRules = (rules, now) => {
    const addon = loadAddon(rules ? variant(rules, false) : script, { now });
    addon.at = (t) => { addon.advance(new Date(t).getTime() - addon.value('Date.now()')); return addon; };
    addon.loop = () => { addon.value('loopRunning = true'); addon.value('USER_LOOP()'); return addon.value('loopRunning'); };
    return addon;
  };

  test('lisäosa käyttää USER_OVERRIDE- ja USER_LOOP-rajapintoja', () => {
    const addon = loadAddon(script);
    assert.equal(addon.has('USER_OVERRIDE'), true);
    assert.equal(addon.has('USER_LOOP'), true);
    assert.equal(addon.has('USER_CONFIG'), false);
  });

  test('oletussääntö: sunnuntaina pois ja selite, lauantaina logiikan komento', () => {
    const addon = withRules(null, '2026-11-29T10:00:00');
    let res = addon.override(0, true);
    assert.equal(res.count, 1, 'vastataan täsmälleen kerran');
    assert.equal(res.value, false);
    assert.equal(addon.state.si[0].str, 'Output off on Sundays');

    addon.at('2026-11-28T10:00:00');
    res = addon.override(0, true);
    assert.equal(res.count, 1);
    assert.equal(res.value, true);
    assert.equal(addon.state.si[0].str, '', 'selite tyhjennetään');
  });

  test('tilapäinen pakko-ohjaus (tila 9) voittaa säännön', () => {
    const addon = withRules(null, '2026-11-29T10:00:00');
    addon.state.si[0].st = 9;
    const res = addon.override(0, true);
    assert.equal(res.value, true);
    assert.equal(addon.state.si[0].str, '');
  });

  test('ohjauksen numero: sääntö koskee vain ohjausta 2, 0 = kaikkia', () => {
    const addon = withRules([[2, [1, 1, 1, 1, 1, 1, 1], '00:00', '24:00', false]], '2026-11-28T10:00:00');
    assert.equal(addon.override(0, true).value, true, 'ohjaus 1');
    assert.equal(addon.override(1, true).value, false, 'ohjaus 2');
    assert.equal(addon.override(2, true).value, true, 'ohjaus 3');

    const all = withRules([[0, [1, 1, 1, 1, 1, 1, 1], '00:00', '24:00', false]], '2026-11-28T10:00:00');
    for (const inst of [0, 1, 2]) {
      assert.equal(all.override(inst, true).value, false, `ohjaus ${inst + 1}`);
    }
  });

  test('kellonajat: alku mukaan, loppu ei', () => {
    const addon = withRules([[0, [1, 1, 1, 1, 1, 1, 1], '16:15', '20:00', false]], '2026-11-28T16:14:59');
    const cases = [['16:14:59', true], ['16:15:00', false], ['19:59:59', false], ['20:00:00', true]];
    for (const [t, expected] of cases) {
      addon.at(`2026-11-28T${t}`);
      assert.equal(addon.override(0, true).value, expected, t);
    }
  });

  test('yön yli: pe 22:00 - la 06:00, päivä on alkamispäivä', () => {
    const addon = withRules([[0, [0, 0, 0, 0, 1, 0, 0], '22:00', '06:00', false]], '2026-11-26T23:00:00');
    const cases = [
      ['2026-11-26T23:00:00', true, 'to 23:00 (torstai ei ole säännössä)'],
      ['2026-11-27T03:00:00', true, 'pe 03:00 (torstain jatkoa ei ole)'],
      ['2026-11-27T21:59:59', true, 'pe 21:59'],
      ['2026-11-27T22:00:00', false, 'pe 22:00'],
      ['2026-11-28T00:00:00', false, 'la 00:00'],
      ['2026-11-28T05:59:59', false, 'la 05:59'],
      ['2026-11-28T06:00:00', true, 'la 06:00'],
      ['2026-11-28T22:30:00', true, 'la 22:30']
    ];
    for (const [t, expected, name] of cases) {
      addon.at(t);
      assert.equal(addon.override(0, true).value, expected, name);
    }
  });

  test('yön yli sunnuntailta maanantaille (viikon vaihde)', () => {
    const addon = withRules([[0, [0, 0, 0, 0, 0, 0, 1], '23:00', '01:00', false]], '2026-11-29T23:30:00');
    assert.equal(addon.override(0, true).value, false, 'su 23:30');
    addon.at('2026-11-30T00:30:00');
    assert.equal(addon.override(0, true).value, false, 'ma 00:30');
    addon.at('2026-11-30T01:00:00');
    assert.equal(addon.override(0, true).value, true, 'ma 01:00');
  });

  test('ensimmäinen sopiva sääntö voittaa', () => {
    const addon = withRules([
      [0, [1, 1, 1, 1, 1, 1, 1], '10:00', '11:00', true, 'eka'],
      [0, [1, 1, 1, 1, 1, 1, 1], '00:00', '24:00', false, 'toka']
    ], '2026-11-28T10:30:00');
    assert.equal(addon.override(0, false).value, true);
    assert.equal(addon.state.si[0].str, 'eka');
    addon.at('2026-11-28T12:00:00');
    assert.equal(addon.override(0, true).value, false);
    assert.equal(addon.state.si[0].str, 'toka');
  });

  test('komento -1 välitetään sellaisenaan, oletusselite säännön numerolla', () => {
    const addon = withRules([
      [3, [1, 1, 1, 1, 1, 1, 1], '00:00', '24:00', true],
      [0, [1, 1, 1, 1, 1, 1, 1], '00:00', '24:00', -1]
    ], '2026-11-28T10:00:00');
    assert.equal(addon.override(0, true).value, -1);
    assert.equal(addon.state.si[0].str, 'Schedule rule 2');
  });

  test("'off' / 'on': tila säännön ensimmäisellä ajolla, sen jälkeen -1", () => {
    const addon = withRules([
      [1, [1, 1, 1, 1, 1, 1, 1], '10:00', '11:00', 'off'],
      [2, [1, 1, 1, 1, 1, 1, 1], '10:00', '11:00', 'on']
    ], '2026-11-28T10:00:00');
    assert.equal(addon.override(0, true).value, false, 'ohjaus 1: alussa pois');
    assert.equal(addon.override(1, false).value, true, 'ohjaus 2: alussa päälle');
    addon.at('2026-11-28T10:15:00');
    assert.equal(addon.override(0, true).value, -1, 'ohjaus 1: sen jälkeen ei kosketa');
    assert.equal(addon.override(1, false).value, -1, 'ohjaus 2: sen jälkeen ei kosketa');
    assert.equal(addon.state.si[0].str, 'Schedule rule 1');
  });

  test("'off': säännön päätyttyä ja seuraavana päivänä alkutila asetetaan uudelleen", () => {
    const addon = withRules([[0, [1, 1, 1, 1, 1, 1, 1], '10:00', '11:00', 'off']], '2026-11-28T10:00:00');
    assert.equal(addon.override(0, true).value, false);
    assert.equal(addon.override(0, true).value, -1, 'uusi ajo (esim. asetusten lataus)');
    addon.at('2026-11-28T11:00:00');
    assert.equal(addon.override(0, true).value, true, 'säännön jälkeen logiikan komento');
    addon.at('2026-11-29T10:00:00');
    assert.equal(addon.override(0, true).value, false, 'seuraava päivä: alkutila');
    assert.equal(addon.override(0, true).value, -1);
  });

  test("'off': välissä toinen sääntö -> alkutila asetetaan uudelleen", () => {
    const addon = withRules([
      [0, [1, 1, 1, 1, 1, 1, 1], '10:30', '10:45', true],
      [0, [1, 1, 1, 1, 1, 1, 1], '10:00', '11:00', 'off']
    ], '2026-11-28T10:00:00');
    assert.equal(addon.override(0, true).value, false);
    addon.at('2026-11-28T10:30:00');
    assert.equal(addon.override(0, false).value, true, 'toinen sääntö');
    addon.at('2026-11-28T10:45:00');
    assert.equal(addon.override(0, true).value, false, 'takaisin: alkutila uudelleen');
  });

  test("'off': uudelleenkäynnistys asettaa alkutilan uudelleen, pakko-ohjauksen jälkeen ei kosketa", () => {
    const rules = [[0, [1, 1, 1, 1, 1, 1, 1], '10:00', '11:00', 'off']];
    const addon = withRules(rules, '2026-11-28T10:00:00');
    assert.equal(addon.override(0, true).value, false);
    assert.equal(addon.override(0, true).value, -1);

    addon.state.si[0].st = 9;
    assert.equal(addon.override(0, true).value, true, 'pakko-ohjaus voittaa');
    addon.state.si[0].st = 0;
    assert.equal(addon.override(0, true).value, -1, 'pakko-ohjauksen jälkeen ei kosketa (kuten -1)');

    const restarted = withRules(rules, '2026-11-28T10:30:00');
    assert.equal(restarted.override(0, true).value, false, 'uudelleenkäynnistys kesken säännön: alkutila');
  });

  test("'off': pakko-ohjaus alkoi ennen sääntöä -> alkutila asetetaan, kun pakko-ohjaus päättyy", () => {
    const addon = withRules([[0, [1, 1, 1, 1, 1, 1, 1], '10:00', '11:00', 'off']], '2026-11-28T09:50:00');
    addon.state.si[0].st = 9;
    assert.equal(addon.override(0, true).value, true, 'ennen sääntöä');
    addon.at('2026-11-28T10:05:00');
    assert.equal(addon.override(0, true).value, true, 'säännön aikana pakko-ohjaus voittaa');
    addon.state.si[0].st = 0;
    assert.equal(addon.override(0, true).value, false, 'pakko-ohjaus päättyi: alkutila');
    assert.equal(addon.override(0, true).value, -1);
  });

  test("komento tekstinä 'true' / 'false' toimii kuten true / false", () => {
    const addon = withRules([
      [1, [1, 1, 1, 1, 1, 1, 1], '00:00', '24:00', 'true'],
      [2, [1, 1, 1, 1, 1, 1, 1], '00:00', '24:00', 'false']
    ], '2026-11-28T10:00:00');
    assert.equal(addon.logs.filter(l => l.includes('not valid')).length, 0);
    for (let k = 0; k < 2; k++) {
      assert.equal(addon.override(0, false).value, true, 'ohjaus 1');
      assert.equal(addon.override(1, true).value, false, 'ohjaus 2');
    }
  });

  test('virheellinen sääntö jätetään pois ja kirjataan lokiin, muut toimivat', () => {
    const bad = [
      [5, [1, 1, 1, 1, 1, 1, 1], '00:00', '24:00', false],
      [0, [1, 1, 1, 1, 1, 1], '00:00', '24:00', false],
      [0, [1, 1, 1, 1, 1, 1, 1], '25:00', '24:00', false],
      [0, [1, 1, 1, 1, 1, 1, 1], '10:60', '12:00', false],
      [0, [1, 1, 1, 1, 1, 1, 1], '10:00', '24:01', false],
      [0, [1, 1, 1, 1, 1, 1, 1], '10:00', '10:00', false],
      [0, [1, 1, 1, 1, 1, 1, 1], '24:00', '06:00', false],
      [0, [1, 1, 1, 1, 1, 1, 1], '10', '12:00', false],
      [0, [1, 1, 1, 1, 1, 1, 1], 10, '12:00', false],
      [0, [1, 1, 1, 1, 1, 1, 1], '10:00', '12:00', 1],
      [0, [1, 1, 1, 1, 1, 1, 1], '10:00', '12:00', 'on start'],
      [0, [1, 1, 1, 1, 1, 1, 1], '10:00', '12:00'],
      null
    ];
    const addon = withRules(bad.concat([[0, [1, 1, 1, 1, 1, 1, 1], '00:00', '24:00', true, 'ok']]), '2026-11-28T11:00:00');
    for (let i = 0; i < bad.length; i++) {
      assert.ok(addon.logs.some(l => l.includes(`rule ${i + 1} is not valid`)), `sääntö ${i + 1}`);
    }
    assert.equal(addon.logs.filter(l => l.includes('not valid')).length, bad.length, 'kelvollinen sääntö ei lokiin');
    assert.equal(addon.override(0, false).value, true);
    assert.equal(addon.state.si[0].str, 'ok');
  });

  test('v11: säännöt merkkijonona: 7 merkkiä sääntöä kohden, RULES vapautettu', () => {
    const addon = loadAddon(script);
    assert.equal(addon.value('RULES'), null);
    assert.equal(addon.value('addonState.length'), addon.value('STATE_SIZE') + 7);
    assert.equal(addon.value('schTexts'), 'Output off on Sundays');
  });

  test('v11: kymmenen sääntöä, välissä virheellinen: oikea sääntö, selite ja numero', () => {
    const rules = [];
    for (let h = 0; h < 10; h++) {
      rules.push(h === 4 ? [0, [1, 1, 1, 1, 1, 1, 1], '25:00', '26:00', false, 'virheellinen'] : [0, [1, 1, 1, 1, 1, 1, 1], `${String(h).padStart(2, '0')}:00`, `${String(h).padStart(2, '0')}:30`, h % 2 ? true : false, h === 7 ? undefined : `sääntö ${h + 1}`]);
    }
    const addon = withRules(rules, '2026-11-28T00:10:00');
    assert.equal(addon.value('addonState.length'), addon.value('STATE_SIZE') + 70);
    assert.ok(addon.logs.some(l => l.includes('rule 5 is not valid')));
    for (const h of [0, 3, 5, 7, 9]) {
      addon.at(`2026-11-28T${String(h).padStart(2, '0')}:10:00`);
      assert.equal(addon.override(0, null).value, h % 2 ? true : false, `klo ${h}`);
      assert.equal(addon.state.si[0].str, h === 7 ? 'Schedule rule 8' : `sääntö ${h + 1}`, `selite klo ${h}`);
    }
    addon.at('2026-11-28T04:10:00');
    assert.equal(addon.override(0, true).value, true, 'virheellinen sääntö ei ole voimassa');
    addon.at('2026-11-28T03:40:00');
    assert.equal(addon.override(0, true).value, true, 'sääntöjen välissä logiikan komento');
    assert.equal(addon.state.si[0].str, '');
  });

  test('v11: tila ohjauksittain (used, start): ohjaukset eivät sotke toisiaan', () => {
    const addon = withRules([[1, [1, 1, 1, 1, 1, 1, 1], '10:00', '11:00', 'off'], [2, [1, 1, 1, 1, 1, 1, 1], '10:00', '11:00', 'on']], '2026-11-28T10:00:00');
    assert.equal(addon.override(0, true).value, false);
    assert.equal(addon.override(1, false).value, true);
    assert.equal(addon.override(2, true).value, true, 'ohjaus 3: ei sääntöä');
    assert.deepEqual([0, 1, 2, 3].map(i => addon.value(`stateGet("used", ${i})`)), [2, 3, 1, 0]);
    assert.deepEqual([0, 1, 2, 3].map(i => addon.value(`stateGet("start", ${i})`)), [1, 2, 0, 0]);
    assert.equal(addon.override(0, true).value, -1);
    assert.equal(addon.override(1, false).value, -1);
  });

  test('kello ei ajassa: logiikan komento', () => {
    const addon = withRules(null, '2026-11-29T10:00:00');
    addon.state.s.timeOK = 0;
    assert.equal(addon.override(0, true).value, true);
  });

  test('virhe USER_OVERRIDE-funktiossa: logiikan komento, vastataan kerran', () => {
    const addon = withRules(null, '2026-11-29T10:00:00');
    addon.value('_ = { s: { timeOK: 1 } }');
    const res = addon.override(0, true);
    assert.equal(res.count, 1);
    assert.equal(res.value, true);
    assert.ok(addon.logs.some(l => l.includes('error in USER_OVERRIDE')));
  });

  test('USER_LOOP pyytää tarkistuksen, kun sääntö alkaa tai päättyy', () => {
    const addon = withRules([[1, [1, 1, 1, 1, 1, 1, 1], '10:20', '10:40', false]], '2026-11-28T10:00:00');
    addon.loop();
    assert.equal(addon.state.si[0].chkTs, 1000, 'ohjausta ei ole vielä ajettu -> ei pyyntöä');

    addon.override(0, true);
    addon.loop();
    assert.equal(addon.state.si[0].chkTs, 1000, 'ei muutosta');

    addon.at('2026-11-28T10:20:05');
    addon.loop();
    assert.equal(addon.state.si[0].chkTs, 0, 'sääntö alkoi');

    //Ei uusia pyyntöjä ennen kuin logiikka on ajettu
    addon.state.si[0].chkTs = 2000;
    addon.loop();
    assert.equal(addon.state.si[0].chkTs, 2000);

    addon.override(0, true);
    addon.at('2026-11-28T10:40:05');
    addon.loop();
    assert.equal(addon.state.si[0].chkTs, 0, 'sääntö päättyi');
  });

  test('USER_LOOP: ohjaus pois käytöstä tai kello ei ajassa -> ei pyyntöjä', () => {
    for (const setup of [(a) => { a.state.c.i[0].en = 0; }, (a) => { a.state.s.timeOK = 0; }]) {
      const addon = withRules([[1, [1, 1, 1, 1, 1, 1, 1], '10:20', '10:40', false]], '2026-11-28T10:00:00');
      addon.override(0, true);
      setup(addon);
      addon.at('2026-11-28T10:30:00');
      addon.loop();
      assert.equal(addon.state.si[0].chkTs, 1000);
    }
  });

  test('USER_LOOP vapauttaa pääskriptin silmukan kaikissa tilanteissa', () => {
    const cases = [
      ['ei muutosta', () => { }],
      ['sääntö vaihtui', (a) => { a.at('2026-11-29T10:00:00'); }],
      ['kello ei ajassa', (a) => { a.state.s.timeOK = 0; }],
      ['virhe: tila puuttuu', (a) => { a.value('_ = {}'); }]
    ];
    for (const [name, setup] of cases) {
      const addon = withRules(null, '2026-11-28T10:00:00');
      addon.override(0, true);
      setup(addon);
      assert.equal(addon.loop(), false, name);
    }
  });

  test('ei verkkokutsuja', () => {
    const addon = withRules(null, '2026-11-29T10:00:00');
    addon.override(0, true);
    addon.loop();
    assert.equal(addon.calls.length, 0);
  });
});

describe(`${script}: pääskriptin kanssa`, () => {
  /** Pääskripti ja lisäosa annetuilla säännöillä */
  const start = (rules, opts) => {
    const sim = boot(Object.assign({ script: rules ? variant(rules, true) : script, settle: false }, opts));
    sim.settle();
    assertAlive(sim);
    return sim;
  };

  test('oletussääntö: sunnuntaina pois (tila 12, selite), lauantaina käsiohjauksen mukaan', () => {
    const sat = start(null, { start: '2026-11-28T10:00:00', inst: { mode: 0, m0: { c: 1 } } });
    assert.equal(sat.relays[0], true);
    assert.equal(sat.status(0).si.st, 1);

    const sun = start(null, { start: '2026-11-29T10:00:00', inst: { mode: 0, m0: { c: 1 } } });
    assert.equal(sun.relays[0], false);
    assert.equal(sun.status(0).si.st, 12);
    assert.equal(sun.status(0).si.str, 'Output off on Sundays');
  });

  test('lauantailta sunnuntaihin: lähtö pois keskiyöllä, maanantaina takaisin', () => {
    const sim = start(null, { start: '2026-11-28T22:00:00', inst: { mode: 0, m0: { c: 1 } } });
    assert.equal(sim.relays[0], true);
    sim.advanceTo('2026-11-29T00:00:30');
    assert.equal(sim.relays[0], false, 'su 00:00');
    sim.advanceTo('2026-11-29T23:59:00');
    assert.equal(sim.relays[0], false, 'su 23:59');
    sim.advanceTo('2026-11-30T00:00:30');
    assertAlive(sim);
    assert.equal(sim.relays[0], true, 'ma 00:00');
  });

  test('sääntö alkaa ja päättyy kesken tunnin: lähtö vaihtuu noin 10 sekunnissa', () => {
    const sim = start([[1, [1, 1, 1, 1, 1, 1, 1], '10:20', '10:40', false]], { start: '2026-11-28T10:00:30', inst: { mode: 0, m0: { c: 1 } } });
    assert.equal(sim.relays[0], true);

    sim.advanceTo('2026-11-28T10:20:00');
    const t0 = sim.now().getTime();
    sim.advance(25000);
    assert.equal(sim.relays[0], false, 'sääntö alkoi');
    let w = sim.switchLog[sim.switchLog.length - 1];
    assert.ok(w.t - t0 <= 21000, `kirjoitus ${Math.round((w.t - t0) / 1000)} s säännön alusta`);

    sim.advanceTo('2026-11-28T10:40:00');
    const t1 = sim.now().getTime();
    sim.advance(25000);
    assertAlive(sim);
    assert.equal(sim.relays[0], true, 'sääntö päättyi');
    w = sim.switchLog[sim.switchLog.length - 1];
    assert.ok(w.t - t1 <= 21000, `kirjoitus ${Math.round((w.t - t1) / 1000)} s säännön lopusta`);
  });

  test('komento -1: lähtöön ei kirjoiteta eikä historiaan tule rivejä säännön aikana', () => {
    const sim = start([[1, [1, 1, 1, 1, 1, 1, 1], '11:00', '13:00', -1]], { start: '2026-11-28T10:00:30', inst: { mode: 0, m0: { c: 1 } } });
    assert.equal(sim.relays[0], true);
    sim.advanceTo('2026-11-28T10:59:00');
    const writes = sim.switchLog.length;
    const rows = sim.history(0).length;

    sim.advanceTo('2026-11-28T12:59:00');
    assert.equal(sim.switchLog.length, writes, 'ei kirjoituksia');
    assert.equal(sim.history(0).length, rows, 'ei historiarivejä');
    assert.equal(sim.relays[0], true, 'lähtö jäi tilaan, johon se jäi ennen sääntöä');
    assert.equal(sim.status(0).si.st, 12);
    assert.equal(sim.status(0).si.str, 'Schedule rule 1');

    sim.advanceTo('2026-11-28T13:00:30');
    assertAlive(sim);
    assert.ok(sim.switchLog.length > writes, 'säännön jälkeen lähtö asetetaan taas');
  });

  test("'off': lähtö pois säännön alkaessa, sen jälkeen muualta päälle käännetty lähtö pysyy", () => {
    const sim = start([[1, [1, 1, 1, 1, 1, 1, 1], '11:00', '13:00', 'off']], { start: '2026-11-28T10:00:30', inst: { mode: 0, m0: { c: 1 } } });
    assert.equal(sim.relays[0], true);
    sim.advanceTo('2026-11-28T11:00:30');
    assert.equal(sim.relays[0], false, 'säännön alku: pois');
    const rows = sim.history(0).length;

    //Muualta päälle (esim. Shellyn sovellus): ei kirjoiteta takaisin seuraavilla tarkistuksilla
    sim.relays[0] = true;
    const writes = sim.switchLog.length;
    sim.advanceTo('2026-11-28T12:59:00');
    assert.equal(sim.relays[0], true);
    assert.equal(sim.switchLog.length, writes, 'ei kirjoituksia');
    assert.equal(sim.history(0).length, rows, 'ei historiarivejä');

    sim.advanceTo('2026-11-28T13:00:30');
    assertAlive(sim);
    assert.ok(sim.switchLog.length > writes, 'säännön jälkeen lähtö asetetaan taas');
  });

  test("'off': pakko-ohjauksen päätyttyä säännön aikana lähtöön ei kosketa", () => {
    const sim = start([[1, [1, 1, 1, 1, 1, 1, 1], '11:00', '13:00', 'off']], { start: '2026-11-28T10:00:30', inst: { mode: 0, m0: { c: 1 } } });
    sim.advanceTo('2026-11-28T11:00:30');
    assert.equal(sim.relays[0], false, 'säännön alku: pois');

    assert.equal(sim.get('r=f&i=0&mi=10&c=1').code, 204);
    sim.advance(15000);
    assert.equal(sim.relays[0], true, 'pakko päälle');
    sim.advanceTo('2026-11-28T11:20:00');
    assertAlive(sim);
    assert.equal(sim.status(0).si.st, 12, 'pakko-ohjaus päättyi');
    assert.equal(sim.relays[0], true, 'lähtö jäi pakko-ohjauksen tilaan');
    sim.advanceTo('2026-11-28T12:30:00');
    assert.equal(sim.relays[0], true, 'myös seuraavilla tarkistuksilla');
  });

  test('tilapäinen pakko-ohjaus toimii sunnuntaina, ja sen päätyttyä sääntö jatkuu', () => {
    const sim = start(null, { start: '2026-11-29T10:00:30', inst: { mode: 0, m0: { c: 1 } } });
    assert.equal(sim.relays[0], false);

    assert.equal(sim.get('r=f&i=0&mi=30&c=1').code, 204);
    sim.advance(15000);
    assert.equal(sim.relays[0], true, 'pakko päälle');
    assert.equal(sim.status(0).si.st, 9);

    sim.advanceTo('2026-11-29T10:32:00');
    assertAlive(sim);
    assert.equal(sim.relays[0], false, 'pakko päättyi -> sääntö');
    assert.equal(sim.status(0).si.st, 12);
  });

  test('sääntö yhdelle ohjaukselle ei vaikuta muihin', () => {
    const sim = start([[1, [1, 1, 1, 1, 1, 1, 1], '00:00', '24:00', false]], {
      start: '2026-11-28T10:00:00',
      common: { cnt: 2 },
      inst: { mode: 0, m0: { c: 1 } },
      kvs: { 'porssi-2': { en: 1, mode: 0, m0: { c: 1 }, o: [1] } }
    });
    assert.equal(sim.relays[0], false);
    assert.equal(sim.relays[1], true);
  });

  test('talviaikaan siirtyminen: klo 03-04 kahdesti, sääntö voimassa molemmilla kerroilla', () => {
    //25.10.2026 klo 04:00 kesäaikaa -> 03:00 talviaikaa (Helsinki)
    const sim = start([[0, [1, 1, 1, 1, 1, 1, 1], '03:00', '04:00', false]], { start: '2026-10-24T23:00:00Z', inst: { mode: 0, m0: { c: 1 } } });
    assert.equal(sim.relays[0], true, '02:00');
    sim.advanceTo('2026-10-25T00:30:00Z');
    assert.equal(sim.relays[0], false, '03:30 kesäaikaa');
    sim.advanceTo('2026-10-25T01:30:00Z');
    assert.equal(sim.relays[0], false, '03:30 talviaikaa');
    sim.advanceTo('2026-10-25T02:30:00Z');
    assertAlive(sim);
    assert.equal(sim.relays[0], true, '04:30 talviaikaa');
  });

  test('kesäaikaan siirtyminen: klo 03-04 puuttuu, sääntö ei ole voimassa eikä skripti pysähdy', () => {
    //29.3.2026 klo 03:00 talviaikaa -> 04:00 kesäaikaa (Helsinki)
    const sim = start([[0, [1, 1, 1, 1, 1, 1, 1], '03:00', '04:00', false]], { start: '2026-03-28T23:30:00Z', inst: { mode: 0, m0: { c: 1 } } });
    const writes = () => sim.switchLog.filter(w => !w.on).length;
    sim.advanceTo('2026-03-29T03:00:00Z');
    assertAlive(sim);
    assert.equal(writes(), 0, 'ei pois-kirjoituksia');
    assert.equal(sim.relays[0], true, '06:00 kesäaikaa');
  });

  test('silmukka ei jää varatuksi: hinnat haetaan ja HTTP-pyynnöt toimivat kahden päivän ajan', () => {
    const sim = start([
      [0, [1, 1, 1, 1, 1, 1, 1], '22:00', '06:00', -1],
      [0, [0, 0, 0, 0, 0, 0, 1], '00:00', '24:00', false]
    ], { start: '2026-11-28T10:00:30', inst: { mode: 1, m1: { l: 999 } } });
    for (let h = 0; h < 48; h++) {
      sim.advance(3600e3);
      assert.equal(sim.get('r=s&i=0').code, 200, `tunti ${h}`);
    }
    assertAlive(sim);
    assert.ok(sim.status(0).s.p[0].ts > 0, 'hinnat haettu');
    assert.equal(sim.status(0).s.errTot, 0);
  });
});
