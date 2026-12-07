/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Lisäosa priceshift-ht-sensor-temperature.js: halvimpien tuntien määrä Shelly H&T:n lähettämän lämpötilan mukaan
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, assertAlive } = require('../helpers');
const { loadAddon } = require('../sim/addon-alone');

const script = 'priceshift-ht-sensor-temperature.js';

describe(`${script}: yksin`, () => {
  /** Lisäosa, jolle pääskripti on lukenut asetukset: 2 tuntia, 60 minuuttia */
  const load = () => {
    const addon = loadAddon(script, { config: [{ m2: { c: 2 }, m: 60 }] });
    addon.config(0, true);
    return addon;
  };

  test('lisäosa rekisteröi päätepisteen update-temp ja käyttää USER_CONFIG-rajapintaa', () => {
    const addon = loadAddon(script);
    assert.deepEqual(addon.endpoints(), ['update-temp']);
    assert.equal(addon.has('USER_CONFIG'), true);
    assert.equal(addon.has('USER_OVERRIDE'), false);
  });

  test('ilman lämpötilatietoa käytetään käyttäjän arvoja', () => {
    const addon = load();
    const cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 2);
    assert.equal(cfg.m, 60);
    assert.match(addon.state.si[0].str, /Lämpötila ei tiedossa -> halvat tunnit: 2 h/);
  });

  test('lämpötilan vastaanotto: 200 ja pyyntö ajaa logiikka uudelleen', () => {
    const addon = load();
    const res = addon.request('temp=-7.5', 'update-temp');

    assert.equal(res.code, 200);
    assert.equal(res.sent, true);
    assert.equal(addon.state.si[0].chkTs, 0, 'pääskriptiä pyydetään ajamaan ohjauksen #1 logiikka');
    assert.equal(addon.state.si[1].chkTs, 1000, 'muihin ohjauksiin ei kosketa');
  });

  const cases = [
    //[lämpötila, tunnit, minuutit]
    ['3', 2, 60], ['-4.9', 2, 60], ['-5', 6, 45], ['-7.5', 6, 45], ['-10', 7, 45], ['-12', 7, 45], ['-15', 8, 60], ['-25.5', 8, 60]
  ];

  for (const [temp, h, m] of cases) {
    test(`${temp} °C -> ${h} tuntia, ${m} minuuttia`, () => {
      const addon = load();
      addon.request(`temp=${temp}`, 'update-temp');
      const cfg = addon.config(0, false);
      assert.equal(cfg.m2.c, h);
      assert.equal(cfg.m, m);
      assert.match(addon.state.si[0].str, new RegExp(`halvat tunnit: ${h} h, ohjaus: ${m} min`));
    });
  }

  test('v11: 15 tai 30 minuutin tarkkuudella tilarivillä ei ole ohjausminuutteja (ne ovat käytössä vain tunnin keskihinnalla)', () => {
    for (const q of [1, 2]) {
      const addon = load();
      addon.state.c.i[0].q = q;
      addon.config(0, false);
      assert.match(addon.state.si[0].str, /^Lämpötila ei tiedossa -> halvat tunnit: 2 h$/);
      addon.request('temp=-7.5', 'update-temp');
      const cfg = addon.config(0, false);
      assert.equal(cfg.m, 45, 'minuutit asetetaan silti');
      assert.match(addon.state.si[0].str, / -> halvat tunnit: 6 h$/);
    }
  });

  test('H&T gen 1 lähettää myös kosteuden: lämpötila poimitaan parametreista', () => {
    const addon = load();
    assert.equal(addon.request('hum=45&temp=-16.2&id=shellyht-123', 'update-temp').code, 200);
    assert.equal(addon.config(0, false).m2.c, 8);
  });

  test('pyyntö ilman lämpötilaa: 400 eikä logiikkaa pyydetä ajamaan', () => {
    const addon = load();
    const res = addon.request('foo=1', 'update-temp');
    assert.equal(res.code, 400);
    assert.equal(res.sent, true);
    assert.equal(addon.state.si[0].chkTs, 1000);
  });

  test('v11: hystereesi: -5 °C:n kohdalla heiluva lämpötila ei vaihda tuntimäärää, raja päättyy yli -4.5 °C:ssa', () => {
    const addon = load();
    const at = (t) => { addon.request(`temp=${t}`, 'update-temp'); return addon.config(0, false).m2.c; };
    assert.equal(at(-5.2), 6);
    for (const t of [-4.9, -5.1, -4.6, -4.5]) {
      assert.equal(at(t), 6, `${t} °C`);
    }
    assert.match(addon.state.si[0].str, /-4\.5°C \(0\.0h sitten\) \(ei vielä yli -4\.5°C\) -> halvat tunnit: 6 h/);
    assert.equal(at(-4.4), 2, 'yli -4.5 °C');
    assert.equal(at(-4.9), 2, 'lämpimältä puolelta ei rajalle ennen kuin raja alittuu');
    assert.equal(at(-20), 8, 'kylmempään heti');
    assert.equal(at(3), 2, 'suoraan lämpimään');
  });

  test('v11: hystereesi: ensimmäinen lukema ilman hystereesiä, hystereesi 0 ja rajat asetuksena', () => {
    let addon = load();
    addon.request('temp=-4.8', 'update-temp');
    assert.equal(addon.config(0, false).m2.c, 2);

    addon = load();
    addon.value('TEMP_HYST = 0');
    addon.request('temp=-5', 'update-temp');
    assert.equal(addon.config(0, false).m2.c, 6);
    addon.request('temp=-4.9', 'update-temp');
    assert.equal(addon.config(0, false).m2.c, 2);

    //Rajat muunnetaan käynnistyksessä: muunnos ajetaan uudelleen uusilla rajoilla
    addon = loadAddon(script, { config: [{ m2: { c: 2 }, m: 60 }] });
    addon.value('TEMP_LEVELS = [[0, 5, 30]]');
    addon.value(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'after-build', script), 'utf8').match(/\(function \(\) \{[\s\S]*?\n\}\)\(\);/)[0]);
    addon.config(0, true);
    addon.request('temp=-3', 'update-temp');
    const cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 5);
    assert.equal(cfg.m, 30);
  });

  test('v11: nimetyt arvot: lämpötila ja aika tallentuvat, rajat merkkijonona, TEMP_LEVELS vapautettu', () => {
    const addon = load();
    assert.equal(addon.value('TEMP_LEVELS'), null);
    assert.equal(addon.value('addonState.length'), addon.value('STATE_SIZE') + 9);
    assert.equal(addon.value('stateGet("temp")'), null);
    addon.request('hum=45&temp=-16.25&id=x', 'update-temp');
    assert.equal(addon.value('stateGet("temp")'), -16.2, '0.1 °C tarkkuus (puolikas pyöristyy ylöspäin)');
    assert.equal(addon.value('stateGet("ts")'), Math.floor(addon.value('Date.now()') / 1000));
    addon.config(0, false);
    assert.equal(addon.value('stateGet("level")'), 0, 'kylmin raja');
  });

  test('v11: vanhat asetukset ilman ohjausminuutteja: käytetään 60 minuuttia', () => {
    const addon = loadAddon(script, { config: [{ m2: { c: 2 }, m: undefined }] });
    addon.config(0, true);
    assert.equal(addon.config(0, false).m, 60);
  });

  test('v11: lämpötila ei ole luku (temp=abc tai tyhjä): 400, aiempi lämpötila säilyy', () => {
    const addon = load();
    addon.request('temp=-20', 'update-temp');
    addon.state.si[0].chkTs = 1000;
    for (const q of ['temp=abc', 'temp=', 'temp=-5x']) {
      const res = addon.request(q, 'update-temp');
      assert.equal(res.code, 400, q);
      assert.equal(res.sent, true, q);
    }
    assert.equal(addon.state.si[0].chkTs, 1000, 'logiikkaa ei pyydetty ajamaan');
    assert.equal(addon.config(0, false).m2.c, 8, '-20 °C säilyi');
    assert.doesNotMatch(addon.state.si[0].str, /NaN/);
  });

  test('v11: virhe pyynnön käsittelyssä: vastaus 500 lähetetään silti', () => {
    const addon = load();
    //Tila puuttuu: virhe vasta lämpötilan tallennuksen jälkeen
    addon.value('_ = {}');
    const res = addon.request('temp=5', 'update-temp');
    assert.equal(res.code, 500);
    assert.equal(res.sent, true);
  });

  test('lämpötilatieto vanhenee 12 tunnissa', () => {
    const addon = load();
    addon.request('temp=-20', 'update-temp');

    addon.advance(11.5 * 3600e3);
    assert.equal(addon.config(0, false).m2.c, 8, '11,5 h vanha tieto kelpaa');

    addon.advance(1 * 3600e3);
    const cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 2, '12,5 h vanhaa tietoa ei käytetä');
    assert.equal(cfg.m, 60);
    assert.match(addon.state.si[0].str, /liian vanha \(12\.5 h\)/);
  });

  test('uusi lämpötila korvaa vanhan', () => {
    const addon = load();
    addon.request('temp=-20', 'update-temp');
    assert.equal(addon.config(0, false).m2.c, 8);
    addon.request('temp=4', 'update-temp');
    assert.equal(addon.config(0, false).m2.c, 2);
  });

  test('muiden ohjausten asetuksiin ei kosketa', () => {
    const addon = load();
    addon.request('temp=-20', 'update-temp');
    addon.config(1, true);
    addon.config(1, false);
    assert.equal(addon.state.c.i[1].m2.c, 4);
  });
});

describe(`${script}: pääskriptin kanssa`, () => {
  test('ilman lämpötilatietoa käytetään asetettua tuntimäärää', () => {
    const sim = boot({ script, inst: { mode: 2, m2: { p: 24, c: 2 } } });

    assert.equal(sim.evaluate('_.c.i[0].m2.c'), 2);
    assert.match(sim.status(0).si.str, /ei tiedossa/);
  });

  test('H&T:n lähettämä lämpötila muuttaa tuntimäärää', () => {
    const sim = boot({ script, inst: { mode: 2, m2: { p: 24, c: 2 } } });

    assert.equal(sim.request('temp=-7.5', 'update-temp').code, 200);
    sim.settle();
    assertAlive(sim);

    assert.equal(sim.evaluate('_.c.i[0].m2.c'), 6);
    assert.equal(sim.evaluate('_.c.i[0].m'), 45);
    assert.match(sim.status(0).si.str, /-7\.5°C/);
  });

  test('pyyntö ilman lämpötilaa palauttaa 400', () => {
    const sim = boot({ script });
    assert.equal(sim.request('foo=1', 'update-temp').code, 400);
  });
});
