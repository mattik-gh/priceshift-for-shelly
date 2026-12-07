/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Lisäosa priceshift-open-meteo-api.js: halvimpien tuntien määrä Open-Meteo-palvelun sääennusteen mukaan
 *
 * v11: ennuste haetaan USER_LOOP-funktiossa ja tuntimäärä asetetaan USER_CONFIG-funktiossa (ennen: haku
 * USER_OVERRIDE-funktiossa, joka odotti vastausta). USER_OVERRIDE vain odottaa (-1) päivän ennusteen hakua.
 * Vertailu edelliseen versioon on erillisessä tiedostossa open-meteo-api.compare.js (ajetaan vain lisäosan muutosten jälkeen).
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, assertAlive, runDay, hours, DAY_BEFORE, DAY } = require('../helpers');
const { loadAddon } = require('../sim/addon-alone');

const script = 'priceshift-open-meteo-api.js';

describe(`${script}: yksin`, () => {
  /** Sääpalvelun vastaus: päivän alin lämpötila */
  const forecast = (min) => ({ code: 200, body: JSON.stringify({ daily: { temperature_2m_min: [min], temperature_2m_max: [min + 8] } }) });
  /** Lisäosa, jolle pääskripti on lukenut asetukset: 2 tuntia, 60 minuuttia */
  const load = () => {
    const addon = loadAddon(script, { config: [{ m2: { c: 2 }, m: 60 }] });
    //Skripti käynnistyi juuri (USER_OVERRIDE odottaa ennustetta enintään minuutin käynnistyksestä)
    addon.state.s.upTs = addon.value('Date.now()') / 1000;
    addon.config(0, true);
    addon.loop = () => { addon.value('loopRunning = true'); addon.value('USER_LOOP()'); return addon.value('loopRunning'); };
    return addon;
  };
  /** Rajat merkkijonona kuten lisäosa ne muuntaa */
  const pack = (levels) => levels.map(r => String.fromCharCode(Math.round(r[0] * 2) + 128, Math.round(r[1] * 4), Math.round(r[2]))).join('');
  /** Lisäosa annetuilla rajoilla (muunnos kuten käynnistyksessä) */
  const withLevels = (levels) => {
    const addon = loadAddon(script, { config: [{ m2: { c: 2 }, m: 60 }] });
    addon.value(`TEMP_LEVELS = ${JSON.stringify(levels)}`);
    addon.value(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'after-build', script), 'utf8').match(/\(function \(\) \{[\s\S]*?\n\}\)\(\);/)[0]);
    addon.state.s.upTs = 0;
    addon.config(0, true);
    addon.loop = () => { addon.value('loopRunning = true'); addon.value('USER_LOOP()'); return addon.value('loopRunning'); };
    return addon;
  };
  /** Haku ja vastaus, sitten pääskriptin logiikan ajo (USER_CONFIG ennen logiikkaa) */
  const fetch = (addon, res) => {
    addon.loop();
    if (res) addon.respond(res);
    return addon.config(0, false);
  };

  test('lisäosa käyttää USER_CONFIG-, USER_LOOP- ja USER_OVERRIDE-rajapintoja', () => {
    const addon = loadAddon(script);
    assert.equal(addon.has('USER_CONFIG'), true);
    assert.equal(addon.has('USER_LOOP'), true);
    assert.equal(addon.has('USER_OVERRIDE'), true);
  });

  test('USER_OVERRIDE: lähtöön ei kosketa (-1) ennen päivän ennusteen hakua, sen jälkeen logiikan komento', () => {
    const addon = load();
    for (const cmd of [true, false]) {
      const res = addon.override(0, cmd);
      assert.equal(res.count, 1, 'vastataan heti');
      assert.equal(res.value, -1);
    }
    assert.equal(addon.override(1, true).value, true, 'muut ohjaukset logiikan mukaan');
    fetch(addon, forecast(-12));
    assert.equal(addon.override(0, true).value, true);
    assert.equal(addon.override(0, false).value, false);
  });

  test('USER_OVERRIDE: epäonnistunut haku lopettaa odotuksen', () => {
    const addon = load();
    assert.equal(addon.override(0, true).value, -1);
    addon.loop();
    addon.respond(null, -1, 'Connection error');
    assert.equal(addon.override(0, true).value, true);
  });

  test('USER_OVERRIDE: odotus enintään minuutti käynnistyksestä (esim. jos hakua ei päästä tekemään)', () => {
    const addon = load();
    assert.equal(addon.override(0, true).value, -1);
    addon.advance(59e3);
    assert.equal(addon.override(0, true).value, -1);
    addon.advance(1e3);
    assert.equal(addon.override(0, true).value, true);
  });

  test('USER_OVERRIDE: vuorokauden vaihtuessa odotetaan uuden päivän hakua', () => {
    const addon = loadAddon(script, { now: '2026-10-05T23:50:00', config: [{ m2: { c: 2 }, m: 60 }] });
    addon.config(0, true);
    addon.loop = () => { addon.value('loopRunning = true'); addon.value('USER_LOOP()'); return addon.value('loopRunning'); };
    fetch(addon, forecast(-12));
    assert.equal(addon.override(0, true).value, true);
    addon.advance(10 * 60e3 + 5e3);
    assert.equal(addon.override(0, true).value, -1, 'uusi päivä 00:00:05');
    addon.advance(54e3);
    assert.equal(addon.override(0, true).value, -1, '00:00:59');
    addon.advance(1e3);
    assert.equal(addon.override(0, true).value, true, '00:01:00: odotus päättyi');
    fetch(addon, forecast(-20));
    assert.equal(addon.override(0, true).value, true);
    assert.equal(addon.config(0, false).m2.c, 8);
  });

  test('USER_OVERRIDE: kello ei ajassa -> logiikan komento', () => {
    const addon = load();
    addon.state.s.timeOK = 0;
    assert.equal(addon.override(0, true).value, true);
  });

  test('USER_LOOP hakee ennusteen oikeasta osoitteesta ja pitää silmukan varattuna vastaukseen asti', () => {
    const addon = load();
    assert.equal(addon.loop(), true, 'silmukka varattu haun ajan');
    assert.equal(addon.calls.length, 1);
    assert.equal(addon.calls[0].method, 'HTTP.GET');
    assert.match(addon.calls[0].params.url, /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=61\.4991&longitude=23\.7871&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1$/);

    addon.respond(forecast(-12));
    assert.equal(addon.value('loopRunning'), false, 'vastauksen jälkeen silmukka vapautetaan');
    assert.equal(addon.state.si[0].chkTs, 0, 'logiikka pyydetään ajamaan uudelleen');
  });

  test('ennen ensimmäistä ennustetta käytetään käyttäjän arvoja', () => {
    const addon = load();
    const cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 2);
    assert.equal(cfg.m, 60);
    assert.equal(addon.state.si[0].str, 'halvat tunnit: 2 h, ohjaus: 60 min');
  });

  const cases = [
    //[päivän alin lämpötila, tunnit, minuutit]
    [5, 2, 60], [-4.9, 2, 60], [-5, 6, 45], [-9.9, 6, 45], [-10, 7, 45], [-14.9, 7, 45], [-15, 8, 60], [-28, 8, 60]
  ];

  for (const [min, h, m] of cases) {
    test(`kylmintä ${min} °C -> ${h} tuntia, ${m} minuuttia`, () => {
      const addon = load();
      const cfg = fetch(addon, forecast(min));
      assert.equal(cfg.m2.c, h);
      assert.equal(cfg.m, m);
      assert.equal(addon.state.si[0].str, `Kylmintä tänään: ${min.toFixed(1)}°C -> halvat tunnit: ${h} h, ohjaus: ${m} min`);
    });
  }

  test('v11: rajat ovat asetus (TEMP_LEVELS), muistissa merkkijonona', () => {
    //Oletusrajat muunnetaan käynnistyksessä merkkijonoksi: lämpötila * 2 + 128, tunnit * 4, minuutit
    assert.equal(loadAddon(script).value('addonState.substring(STATE_SIZE)'), pack([[-15, 8, 60], [-10, 7, 45], [-5, 6, 45]]));
    assert.equal(loadAddon(script).value('TEMP_LEVELS'), null, 'asetuksen taulukot vapautettu');

    const addon = withLevels([[-3, 5, 30], [0, 3, 50]]);
    let cfg = fetch(addon, forecast(-1));
    assert.equal(cfg.m2.c, 3);
    assert.equal(cfg.m, 50);
    addon.value('stateSet("min", -4)');
    cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 5, 'kylmin sopiva raja');
    assert.equal(cfg.m, 30);
  });

  test('v11: rajojen arvot pyöristetään (lämpötila 0.5 °C, tunnit 0.25 h, minuutit 1)', () => {
    const addon = withLevels([[-7.3, 1.6, 44.6]]);
    assert.equal(addon.value('addonState.substring(STATE_SIZE)'), pack([[-7.5, 1.5, 45]]));
    let cfg = fetch(addon, forecast(-7.5));
    assert.equal(cfg.m2.c, 1.5);
    assert.equal(cfg.m, 45);
    addon.value('stateSet("min", -7.4)');
    assert.equal(addon.config(0, false).m2.c, 2, '-7.4 °C ei ole enintään -7.5 °C');
  });

  test('v11: nimetyt arvot (stateGet / stateSet): alkuarvot, tallennus ja luku', () => {
    const addon = loadAddon(script);
    assert.equal(addon.value('stateGet("day")'), 0);
    assert.equal(addon.value('stateGet("min")'), null, 'ei vielä ennustetta');
    assert.equal(addon.value('stateGet("minutes")'), 60);
    for (const [name, v] of [['min', -12.3], ['min', 0], ['min', 25.7], ['hours', 7.75], ['minutes', 45], ['day', 31], ['next', 1795940000]]) {
      addon.value(`stateSet("${name}", ${v})`);
      assert.equal(addon.value(`stateGet("${name}")`), v, name);
    }
    assert.equal(addon.value('addonState.substring(STATE_SIZE)'), pack([[-15, 8, 60], [-10, 7, 45], [-5, 6, 45]]), 'rajat ennallaan');
  });

  test('v11: vanhat asetukset ilman ohjausminuutteja: käytetään 60 minuuttia', () => {
    const addon = loadAddon(script, { config: [{ m2: { c: 2 }, m: undefined }] });
    addon.config(0, true);
    assert.equal(addon.value('stateGet("minutes")'), 60);
    const cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 2);
    assert.equal(cfg.m, 60);
  });

  test('samana päivänä ennustetta ei haeta uudelleen', () => {
    const addon = load();
    fetch(addon, forecast(-12));
    for (let i = 0; i < 5; i++) {
      assert.equal(addon.loop(), false);
      addon.advance(3600e3);
      if (new Date(addon.value('Date.now()')).getHours() === 0) break;
    }
    assert.equal(addon.calls.length, 0);
  });

  test('vuorokauden vaihtuessa käytetään viimeisintä onnistunutta ennustetta, kunnes uusi on saatu', () => {
    const addon = loadAddon(script, { now: '2026-10-05T23:50:00', config: [{ m2: { c: 2 }, m: 60 }] });
    addon.config(0, true);
    addon.loop = () => { addon.value('loopRunning = true'); addon.value('USER_LOOP()'); return addon.value('loopRunning'); };
    fetch(addon, forecast(-12));

    addon.advance(15 * 60e3);
    let cfg = addon.config(0, false);
    assert.equal(cfg.m2.c, 7, 'eilisen ennusteen tuntimäärä');
    assert.equal(addon.state.si[0].str, 'Viimeisin onnistunut ennuste 5.10.: -12.0°C -> halvat tunnit: 7 h, ohjaus: 45 min');

    cfg = fetch(addon, forecast(-20));
    assert.equal(cfg.m2.c, 8);
    assert.match(addon.state.si[0].str, /^Kylmintä tänään: -20\.0°C/);
  });

  test('v11: 15 tai 30 minuutin tarkkuudella tilarivillä ei ole ohjausminuutteja (ne ovat käytössä vain tunnin keskihinnalla)', () => {
    for (const q of [1, 2]) {
      const addon = load();
      addon.state.c.i[0].q = q;
      const cfg = fetch(addon, forecast(-12));
      assert.equal(cfg.m, 45, 'minuutit asetetaan silti');
      assert.equal(addon.state.si[0].str, 'Kylmintä tänään: -12.0°C -> halvat tunnit: 7 h');
    }
  });

  test('asetusten tallennus ei hae ennustetta uudelleen, vaan käyttää uusia arvoja pohjana', () => {
    const addon = load();
    fetch(addon, forecast(3));

    addon.state.c.i[0].m2.c = 5;
    addon.config(0, true);
    assert.equal(addon.loop(), false);
    assert.equal(addon.calls.length, 0);
    assert.equal(addon.config(0, false).m2.c, 5);
  });

  const failures = {
    'verkkovirhe': [null, -1, 'Connection error'],
    'virhekoodi 500': [{ code: 500, body: 'Internal Server Error' }],
    'tyhjä vastaus': [{ code: 200, body: '' }],
    'rikkinäinen JSON': [{ code: 200, body: '{"daily":' }],
    'vastauksesta puuttuu lämpötila': [{ code: 200, body: JSON.stringify({ daily: {} }) }],
    'vastauksesta puuttuu daily': [{ code: 200, body: JSON.stringify({ error: true, reason: 'Latitude must be in range' }) }]
  };

  for (const name in failures) {
    test(`haku epäonnistuu (${name}): käyttäjän arvot ja virheteksti, uusi yritys 10 minuutin kuluttua`, () => {
      const addon = load();
      addon.loop();
      addon.respond(...failures[name]);
      assert.equal(addon.value('loopRunning'), false, 'silmukka vapautetaan');
      assert.equal(addon.state.si[0].chkTs, 0, 'logiikka ajetaan uudelleen');

      const cfg = addon.config(0, false);
      assert.match(addon.state.si[0].str, /^Virhe lämpötilaohjauksessa:.* -> halvat tunnit: 2 h, ohjaus: 60 min$/);
      assert.equal(cfg.m2.c, 2);
      assert.equal(cfg.m, 60);

      addon.advance(9 * 60e3);
      assert.equal(addon.loop(), false);
      assert.equal(addon.calls.length, 0, 'ei uutta hakua ennen 10 minuuttia');

      addon.advance(60e3);
      addon.loop();
      assert.equal(addon.calls.length, 1, '10 minuutin kuluttua haetaan uudelleen');
      addon.respond(forecast(-12));
      assert.equal(addon.config(0, false).m2.c, 7);
      assert.match(addon.state.si[0].str, /^Kylmintä tänään/, 'virheteksti poistuu');
    });
  }

  test('haku epäonnistuu vuorokauden vaihduttua: viimeisin onnistunut ennuste pysyy käytössä', () => {
    const addon = loadAddon(script, { now: '2026-10-05T23:50:00', config: [{ m2: { c: 2 }, m: 60 }] });
    addon.config(0, true);
    addon.loop = () => { addon.value('loopRunning = true'); addon.value('USER_LOOP()'); return addon.value('loopRunning'); };
    fetch(addon, forecast(-12));
    addon.advance(15 * 60e3);
    addon.loop();
    addon.respond(null, -1, 'Connection error');
    assert.equal(addon.config(0, false).m2.c, 7);
    assert.match(addon.state.si[0].str, /^Virhe lämpötilaohjauksessa:.* -> Viimeisin onnistunut ennuste 5\.10\.: -12\.0°C -> halvat tunnit: 7 h/);
  });

  /** Lisäosa, joka sai ennusteen hetkellä now ja jonka haut epäonnistuvat sen jälkeen päivittäin */
  const failingDays = (now, days) => {
    const addon = loadAddon(script, { now, config: [{ m2: { c: 2 }, m: 60 }] });
    addon.config(0, true);
    addon.loop = () => { addon.value('loopRunning = true'); addon.value('USER_LOOP()'); return addon.value('loopRunning'); };
    fetch(addon, forecast(-12));
    const result = [];
    for (let i = 0; i < days; i++) {
      addon.advance(24 * 3600e3);
      addon.loop();
      addon.respond(null, -1, 'Connection error');
      const cfg = addon.config(0, false);
      result.push([cfg.m2.c, cfg.m, addon.state.si[0].str]);
    }
    return { addon, result };
  };

  test('v11: haku epäonnistuu useita päiviä: ennuste käytössä 2 päivää, sitten käyttäjän arvot', () => {
    const { addon, result } = failingDays('2026-10-05T12:00:00', 3);
    assert.deepEqual(result[0].slice(0, 2), [7, 45]);
    assert.match(result[0][2], /^Virhe lämpötilaohjauksessa:.* -> Viimeisin onnistunut ennuste 5\.10\.: -12\.0°C -> halvat tunnit: 7 h, ohjaus: 45 min$/);
    assert.deepEqual(result[1].slice(0, 2), [7, 45]);
    assert.match(result[1][2], /Viimeisin onnistunut ennuste 5\.10\.: -12\.0°C/);
    assert.deepEqual(result[2].slice(0, 2), [2, 60], 'yli 2 päivää vanha ennuste: käyttäjän arvot');
    assert.match(result[2][2], /^Virhe lämpötilaohjauksessa:.* -> halvat tunnit: 2 h, ohjaus: 60 min$/);

    //Uusi onnistunut haku ottaa ennusteen taas käyttöön
    addon.advance(10 * 60e3);
    addon.loop();
    addon.respond(forecast(-20));
    assert.equal(addon.config(0, false).m2.c, 8);
    assert.match(addon.state.si[0].str, /^Kylmintä tänään: -20\.0°C/);
  });

  test('v11: ennusteen ikä lasketaan oikein kuun ja vuoden vaihteen yli', () => {
    let { result } = failingDays('2026-10-31T12:00:00', 3);
    assert.deepEqual(result.map(r => r[0]), [7, 7, 2]);
    assert.match(result[1][2], /Viimeisin onnistunut ennuste 31\.10\.:/);
    ({ result } = failingDays('2026-12-31T12:00:00', 3));
    assert.deepEqual(result.map(r => r[0]), [7, 7, 2]);
    assert.match(result[0][2], /Viimeisin onnistunut ennuste 31\.12\.:/);
  });

  test('v11: FORECAST_MAX_AGE_DAYS on asetus (0 = vain saman päivän ennuste)', () => {
    const addon = loadAddon(script, { now: '2026-10-05T12:00:00', config: [{ m2: { c: 2 }, m: 60 }] });
    addon.value('FORECAST_MAX_AGE_DAYS = 0');
    addon.config(0, true);
    addon.loop = () => { addon.value('loopRunning = true'); addon.value('USER_LOOP()'); return addon.value('loopRunning'); };
    fetch(addon, forecast(-12));
    addon.advance(24 * 3600e3);
    addon.loop();
    addon.respond(null, -1, 'Connection error');
    assert.equal(addon.config(0, false).m2.c, 2);
  });

  test('USER_LOOP vapauttaa silmukan, kun hakua ei tehdä', () => {
    const cases = [
      ['kello ei ajassa', (a) => { a.state.s.timeOK = 0; }],
      ['ohjaus pois käytöstä', (a) => { a.state.c.i[0].en = 0; }],
      ['virhe: tila puuttuu', (a) => { a.value('_ = {}'); }]
    ];
    for (const [name, setup] of cases) {
      const addon = load();
      setup(addon);
      assert.equal(addon.loop(), false, name);
      assert.equal(addon.calls.length, 0, name);
    }
  });

  test('muihin ohjauksiin ei kosketa', () => {
    const addon = load();
    fetch(addon, forecast(-20));
    addon.config(1, true);
    addon.config(1, false);
    assert.equal(addon.state.c.i[1].m2.c, 4);
    assert.equal(addon.state.si[1].str, '');
  });
});

describe(`${script}: pääskriptin kanssa`, () => {
  const forecast = (min) => () => ({ body: { daily: { temperature_2m_min: [min], temperature_2m_max: [min + 8] } } });

  test('ennusteen mukaan säädetään tuntimäärää', () => {
    const sim = boot({ script, inst: { mode: 2, m2: { p: 24, c: 2 } }, settle: false });
    sim.net.other = forecast(-12);
    sim.settle();
    sim.advance(30e3);
    assertAlive(sim);

    assert.equal(sim.otherHttpLog.length, 1);
    assert.match(sim.otherHttpLog[0].url, /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=/);
    assert.equal(sim.evaluate('_.c.i[0].m2.c'), 7);
    assert.equal(sim.evaluate('_.c.i[0].m'), 45);
    assert.match(sim.status(0).si.str, /-12\.0°C/);
  });

  test('ennuste haetaan kerran vuorokaudessa', () => {
    const sim = boot({ script, start: DAY_BEFORE, inst: { mode: 2, m2: { p: 24, c: 2 } }, settle: false });
    sim.net.other = forecast(0);
    sim.settle();
    sim.advance(30e3);
    assert.equal(sim.otherHttpLog.length, 1);

    runDay(sim, DAY);
    assert.equal(sim.otherHttpLog.length, 2);
  });

  test('leudolla säällä käytetään asetettua tuntimäärää', () => {
    const sim = boot({ script, start: DAY_BEFORE, inst: { mode: 2, m2: { p: 24, c: 2 } }, settle: false });
    sim.net.other = forecast(3);

    assert.deepEqual(runDay(sim, DAY), hours([2, 3]));
  });

  test('sääpalvelu ei vastaa: lähtöä ohjataan, haku harvenee 10 minuutin väliin', () => {
    const sim = boot({ script, start: '2026-10-05T10:10:00', inst: { mode: 0, m0: { c: 1 } } });
    sim.advance(60 * 60e3);
    assertAlive(sim);
    assert.equal(sim.relays[0], true);
    assert.ok(sim.otherHttpLog.length >= 6 && sim.otherHttpLog.length <= 8, `haettiin ${sim.otherHttpLog.length} kertaa tunnissa`);
    assert.match(sim.status(0).si.str, /^Virhe lämpötilaohjauksessa/);
  });
});
