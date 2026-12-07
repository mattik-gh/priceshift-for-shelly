/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Erillinen asetusskripti (src/after-build/priceshift-kvs-config.js)
 *
 * Skripti asennetaan pääskriptin rinnalle. Se kirjoittaa valitut asetukset KVS:ään,
 * pyytää pääskriptiä lataamaan ne ja pysäyttää itsensä.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot, assertAlive } = require('./helpers');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'src', 'after-build', 'priceshift-kvs-config.js'), 'utf8');
//v11: siirtomaksujen skripti
const FEES = fs.readFileSync(path.join(__dirname, '..', 'src', 'after-build', 'priceshift-kvs-transfer-fees.js'), 'utf8');
const MAIN = fs.readFileSync(path.join(__dirname, '..', 'src', 'priceshift.js'), 'utf8');

/** Lähdekoodin funktiot pack, unpack ja swapQ omaan ympäristöönsä (funktio päättyy riviin, jolla on vain "}") */
function kvsFunctions(src) {
  const fn = (name) => {
    const from = src.indexOf(`\nfunction ${name}(`);
    assert.ok(from >= 0, `funktio ${name} löytyy`);
    return src.substring(from, src.indexOf('\n}\n', from) + 3);
  };
  const ctx = {};
  vm.runInNewContext(['pack', 'unpack', 'swapQ'].map(fn).join('') + 'this.pack = pack; this.unpack = unpack;', ctx);
  return ctx;
}

/**
 * Ottaa asetusrivin käyttöön kuten käyttäjä tekisi: poistaa kommenttimerkin ja vaihtaa arvon.
 * v11: pohjassa on yleiset asetukset ja yhden ohjauksen asetukset (ohjauksen numero muuttujassa CONTROL, ks. control)
 *
 * @param {string} src lähdekoodi
 * @param {string} key asetuksen nimi, esim. "vat" tai "m2.c"
 * @param {string} value uusi arvo lähdekoodina (esim. "10" tai "[1]")
 * @param {boolean} inst tosi = ohjauksen asetus, tyhjä = yleinen asetus
 */
function set(src, key, value, inst) {
  //Pohjan osiot: yleiset asetukset, ohjauksen asetukset ja koodi
  const marks = ['let COMMON_SETTINGS', 'let CONTROL_SETTINGS', '// Code - no need'].map(m => src.indexOf(m));
  assert.ok(marks.every(m => m > 0), 'pohjan osiot löytyvät');
  const from = inst === undefined ? marks[0] : marks[1];
  const to = inst === undefined ? marks[1] : marks[2];
  let section = src.substring(from, to);

  //Sisäkkäinen asetus (esim. m2.c): haetaan ensin olion alku
  const parts = key.split('.');
  const start = parts.length > 1 ? section.indexOf(`${parts[0]}: {`) : 0;
  assert.ok(start >= 0, `${parts[0]} löytyy`);

  const re = new RegExp(`//${parts[parts.length - 1]}: [^\\n]*`);
  const tail = section.substring(start);
  assert.match(tail, re, `asetus ${key} löytyy pohjasta`);
  section = section.substring(0, start) + tail.replace(re, `${parts[parts.length - 1]}: ${value},`);

  return src.substring(0, from) + section + src.substring(to);
}

/** Valitsee ohjauksen, jonka asetuksia muutetaan (1-4) */
function control(src, n) {
  assert.match(src, /\nlet CONTROL = 1;/);
  return src.replace(/\nlet CONTROL = 1;/, `\nlet CONTROL = ${n};`);
}

/** Asettaa siirtomaksuskriptin muuttujan (esim. TARIFF tai DAY_FEE) */
function setVar(src, name, value) {
  const re = new RegExp(`\\nlet ${name} = [^;]*;`);
  assert.match(src, re, `muuttuja ${name}`);
  return src.replace(re, `\nlet ${name} = ${value};`);
}

/** Ajaa asetusskriptin ja odottaa, että se on valmis */
function run(sim, code) {
  sim.runScript(code, 'priceshift-kvs-config.js');
  sim.advance(30e3);
  sim.settle();
  assertAlive(sim);
}

//Asetukset loogisella nimellä: 'porssi' = yleiset, 'porssi-1'... = ohjaukset (uudet avaimet, listamuoto)
const kvs = (sim, key) => sim.cfg(key == 'porssi' ? -1 : Number(key.split('-')[1]) - 1);

/** Siirtomaksujen asetukset, joita yleinen asetusskripti ei tarjoa (ks. siirtomaksuskripti) */
const FEE_KEYS = ['day', 'night', 'tt', 'ss', 'se', 'ds', 'de', 'wd', 'dw', 'nw'];

describe('asetusskripti', () => {
  test('pohja sellaisenaan ei muuta asetuksia ja pysäyttää itsensä', () => {
    const sim = boot({ inst: { mode: 1, m1: { l: 5 }, o: [0, 1] }, common: { vat: 10 } });
    const KEYS = ['priceshift', 'priceshift-1', 'priceshift-2', 'priceshift-3'];
    const before = KEYS.map(k => sim.kvs.get(k));
    assert.ok(before.every(v => typeof v === 'string' && v.startsWith('[1,')), 'asetukset ovat uusissa avaimissa listamuodossa');
    const old = ['porssi', 'porssi-1'].map(k => sim.kvs.get(k));

    run(sim, SOURCE);

    assert.deepEqual(KEYS.map(k => sim.kvs.get(k)), before);
    assert.deepEqual(['porssi', 'porssi-1'].map(k => sim.kvs.get(k)), old, 'version 3.x asetuksiin ei kosketa');
    assert.equal(sim.stoppedScripts.length, 1);
    assert.ok(sim.logLines().some(l => l === 'Config changed'), 'latauspyyntö onnistui');
  });

  test('pohjassa ovat kaikki pääskriptin asetukset (siirtomaksut siirtomaksuskriptissä)', () => {
    //Asetukset, jotka pääskripti luo uuteen laitteeseen
    const sim = boot();
    const keys = (obj, prefix = '') => Object.keys(obj).flatMap(k => typeof obj[k] === 'object' && obj[k] !== null && !Array.isArray(obj[k]) ? keys(obj[k], `${prefix}${k}.`) : [`${prefix}${k}`]);

    //Värimaailma th on vain käyttöliittymän asetus, eikä sitä tarjota pohjassa (se säilyy tallennuksessa, ks. alla)
    for (const key of keys(kvs(sim, 'porssi')).filter(k => k != 'th' && !FEE_KEYS.includes(k))) {
      assert.match(SOURCE, new RegExp(`^\\s*//${key}: `, 'm'), `yleinen asetus ${key}`);
    }
    for (const key of FEE_KEYS) {
      assert.doesNotMatch(SOURCE, new RegExp(`^\\s*//${key}: `, 'm'), `siirtomaksun asetus ${key} on siirtomaksuskriptissä`);
    }

    for (const key of keys(kvs(sim, 'porssi-1'))) {
      const name = key.split('.').pop();
      assert.equal((SOURCE.match(new RegExp(`^\\s*//${name}: `, 'gm')) || []).length >= 1, true, `ohjauksen asetus ${key}`);
    }
  });

  test('pohja ja koodi ovat englanniksi (käyttäjät ovat pääosin muita kuin suomalaisia)', () => {
    for (const src of [SOURCE, FEES]) {
      assert.doesNotMatch(src, /[äöåÄÖÅ]/, 'ei suomen kirjaimia');
      assert.doesNotMatch(src, /MAIN_SRIPT_NUMBER/, 'vanha muuttujan nimi');
    }
  });

  test('yleiset asetukset: ALV, ohjausten määrä ja historian pituus', () => {
    const sim = boot();
    let code = set(SOURCE, 'vat', '10');
    code = set(code, 'cnt', '2');
    code = set(code, 'hist', '48');

    run(sim, code);

    const st = sim.status(0).c;
    assert.equal(st.vat, 10);
    assert.equal(st.cnt, 2);
    assert.equal(st.hist, 48);
    assert.equal(st.g, 'fi', 'muut asetukset säilyvät');
    assert.deepEqual(Object.keys(sim.status(2)).sort(), ['c', 's'], 'ohjaus #3 ei ole enää käytössä');
  });

  test('siirtomaksujen asetukset säilyvät, kun yleisiä asetuksia muutetaan', () => {
    const sim = boot({ common: { day: 4, night: 2, tt: 1, wd: 190, ds: 6, de: 23, ss: 1015, se: 315, dw: 3.5, nw: 1.5 } });
    run(sim, set(SOURCE, 'vat', '10'));
    const c = sim.cfg(-1);
    assert.equal(c.vat, 10);
    assert.deepEqual(FEE_KEYS.map(k => c[k]), [4, 2, 1, 1015, 315, 6, 23, 190, 3.5, 1.5]);
  });

  test('ohjauksen #1 asetus tulee voimaan ilman uudelleenkäynnistystä', () => {
    const sim = boot({ inst: { mode: 0, m0: { c: 0 } } });
    assert.equal(sim.relays[0], false);

    run(sim, set(SOURCE, 'm0.c', '1', true));

    assert.equal(sim.status(0).ci.m0.c, 1);
    assert.equal(sim.relays[0], true);
  });

  test('ohjausten #2 ja #3 asetukset (CONTROL) tulevat voimaan ilman uudelleenkäynnistystä, muut ohjaukset säilyvät', () => {
    const sim = boot({ inst: { mode: 0, m0: { c: 0 } } });
    for (const inst of [1, 2]) {
      let code = control(SOURCE, inst + 1);
      code = set(code, 'en', '1', true);
      code = set(code, 'o', `[${inst}]`, true);
      code = set(code, 'm0.c', '1', true);
      run(sim, code);
    }

    assert.equal(sim.status(1).ci.en, 1);
    assert.equal(sim.status(1).ci.m0.c, 1);
    assert.deepEqual(sim.status(1).ci.o, [1]);
    assert.equal(sim.status(2).ci.m0.c, 1);
    assert.equal(sim.relays[1], true, 'ohjaus #2 ohjaa lähtöä 1');
    assert.equal(sim.relays[2], true, 'ohjaus #3 ohjaa lähtöä 2');
    assert.equal(sim.status(0).ci.m0.c, 0, 'ohjaus #1 ennallaan');
    assert.equal(sim.relays[0], false);
  });

  test('virheellinen CONTROL: ohjauksen asetuksia ei muuteta, yleiset muutetaan', () => {
    for (const n of [0, 5, 1.5]) {
      const sim = boot({ inst: { mode: 0, m0: { c: 0 } } });
      const before = sim.kvs.get('priceshift-1');
      let code = control(SOURCE, n);
      code = set(code, 'm0.c', '1', true);
      code = set(code, 'vat', '10');
      run(sim, code);
      assert.equal(sim.kvs.get('priceshift-1'), before, `CONTROL ${n}`);
      assert.equal(sim.cfg(-1).vat, 10);
      assert.ok(sim.logLines().some(l => l.includes('CONTROL must be 1-4')));
      assert.equal(sim.stoppedScripts.length, 1);
    }
  });

  test('lähtölistan voi lyhentää', () => {
    const sim = boot({ inst: { mode: 0, m0: { c: 1 }, o: [0, 1] } });
    assert.deepEqual(sim.relays, { 0: true, 1: true });

    run(sim, set(SOURCE, 'o', '[1]', true));

    assert.deepEqual(kvs(sim, 'porssi-1').o, [1]);
    assert.deepEqual(sim.status(0).ci.o, [1]);
  });

  test('nimilista korvataan kokonaan', () => {
    const sim = boot({ common: { names: ['Varaaja', 'Lattia', 'Auto'] } });
    run(sim, set(SOURCE, 'names', "['A', 'B', 'C']"));
    assert.deepEqual(sim.status(0).c.names, ['A', 'B', 'C']);
  });

  test('hinnan tarkkuus ja tuntimäärä desimaaleina', () => {
    const sim = boot({ inst: { mode: 2, m2: { p: 24, c: 1 } } });
    let code = set(SOURCE, 'q', '1', true);
    code = set(code, 'm2.c', '1.5', true);

    run(sim, code);

    const ci = sim.status(0).ci;
    assert.equal(ci.q, 1);
    assert.equal(ci.m2.c, 1.5);
    assert.equal(ci.m2.p, 24, 'muut m2-asetukset säilyvät');
  });

  test('latauspyyntö menee perille, vaikka pääskriptin suoritus on aktiivinen', () => {
    const sim = boot({ inst: { mode: 0, m0: { c: 0 } } });
    //Pääskripti hakee hintoja hitaasti, kun asetusskripti ajetaan
    sim.net.delay = 4000;
    sim.evaluate('(_.s.p[0].ts = 0, 0)');
    sim.advance(11e3);

    run(sim, set(SOURCE, 'm0.c', '1', true));

    assert.equal(sim.relays[0], true);
  });

  test('asetusten luku ja tallennus ovat samat kuin pääskriptissä (molemmat skriptit)', () => {
    //Jos pääskriptin listaan lisätään asetus, asetusskriptin pitää tuntea se, muuten se katoaa asetusskriptin tallennuksessa.
    //Jokaisella paikalla on oma arvonsa, ja listassa on ylimääräisiä paikkoja, joten myös järjestys ja uudet asetukset tulevat esiin.
    const main = kvsFunctions(MAIN);
    const v = (n) => "'a" + n + "'";
    const list = (from, n) => Array.from({ length: n }, (_, i) => v(from + i));
    const values = {
      [-1]: '[1,' + list(1, 20).join(',') + ']',
      0: '[1,' + list(1, 2).join(',') + ',[' + v(3) + '],[' + v(4) + '],[' + list(50, 15).join(',') + '],' + list(6, 20).join(',') + ']'
    };

    for (const [name, src] of [['asetusskripti', SOURCE], ['siirtomaksuskripti', FEES]]) {
      const config = kvsFunctions(src);
      for (const inst of [-1, 0]) {
        const fromMain = main.unpack(inst, values[inst]);
        assert.deepEqual(JSON.parse(JSON.stringify(config.unpack(inst, values[inst]))), JSON.parse(JSON.stringify(fromMain)), `${name}: luku, ${inst < 0 ? 'yleiset' : 'ohjaus'}`);
        assert.equal(config.pack(inst, fromMain), main.pack(inst, fromMain), `${name}: tallennus, ${inst < 0 ? 'yleiset' : 'ohjaus'}`);
      }
    }
  });

  test('värimaailma säilyy, kun asetusskriptillä muutetaan yleisiä asetuksia', () => {
    const sim = boot();
    sim.setCfg(-1, Object.assign(sim.cfg(-1), { th: 3 }));

    run(sim, set(SOURCE, 'vat', '10'));

    assert.equal(sim.cfg(-1).vat, 10);
    assert.equal(sim.cfg(-1).th, 3, 'laitteen värimaailma säilyy');
    assert.equal(sim.status(0).c.th, 3);
  });

  test('skriptin numero: pyyntö tehdään asetettuun osoitteeseen (molemmat skriptit)', () => {
    for (const src of [SOURCE, FEES]) {
      assert.match(src, /\nlet MAIN_SCRIPT_NUMBER = 1;/);
      assert.match(src, /"http:\/\/localhost\/script\/" \+ MAIN_SCRIPT_NUMBER \+ "\?r=r"/);
    }
  });
});

describe('siirtomaksuskripti (v11)', () => {
  //Hinta 10 c/kWh ilman veroa: 10 + päivämaksu tai yömaksu
  const fees = (sim) => sim.rows(0).map(r => Math.round(r[1] * 100) / 100);
  const OTHER = { vat: 0, names: ['Varaaja', '-', '-'], day: 3, night: 1 };
  const start = (date = '2026-11-07T10:00:00', common = {}) => boot({ start: date, price: () => 10, common: Object.assign({}, OTHER, common) });
  const start0 = () => start();
  const tariff = (n, day = 'null', night = 'null') => setVar(setVar(setVar(FEES, 'TARIFF', n), 'DAY_FEE', day), 'NIGHT_FEE', night);
  const feeCfg = (sim) => { const c = sim.cfg(-1); return [c.tt, c.wd, c.ds, c.de, c.ss, c.se]; };

  test('pohja sellaisenaan (tariffia ei valittu) ei muuta mitään ja pysäyttää itsensä', () => {
    const sim = start();
    const before = sim.kvs.get('priceshift');
    run(sim, FEES);
    assert.equal(sim.kvs.get('priceshift'), before);
    assert.ok(sim.logLines().some(l => l.includes('select your tariff in TARIFF')));
    assert.equal(sim.stoppedScripts.length, 1);
  });

  test('valmiit tariffit 1-8: siirtotuote, päivät, tunnit ja kausi', () => {
    const want = {
      1: [0, 127, 6, 22, 1101, 331], 2: [0, 127, 7, 22, 1101, 331], 3: [0, 62, 6, 22, 1101, 331], 4: [0, 62, 7, 22, 1101, 331],
      5: [0, 62, 7, 23, 1101, 331], 6: [0, 190, 7, 23, 1101, 331], 7: [1, 62, 6, 22, 1101, 331], 8: [1, 126, 7, 22, 1101, 331]
    };
    for (const n in want) {
      const sim = start('2026-11-07T10:00:00', { tt: 1, wd: 1, ds: 1, de: 2, ss: 1015, se: 315 });
      run(sim, tariff(n, '4.5', '2.5'));
      assert.deepEqual(feeCfg(sim), want[n], `tariffi ${n}`);
      assert.equal(sim.status(0).c.wd, want[n][1], `tariffi ${n}: pääskripti otti käyttöön`);
      assert.equal(sim.cfg(-1).day, 4.5);
      assert.equal(sim.cfg(-1).night, 2.5, `tariffi ${n}: yömaksu`);
      assert.ok(sim.logLines().some(l => l === 'Config changed'));
    }
  });

  test('tariffi vaikuttaa laskentaan heti: arkipäivät 07-23 -> lauantai yömaksulla, perjantaina 07-23', () => {
    const sat = start('2026-11-07T10:00:00');
    run(sat, tariff(5));
    assert.ok(fees(sat).every(v => v == 11), 'lauantai');
    const fri = start('2026-11-06T10:00:00');
    run(fri, tariff(5));
    const p = fees(fri);
    assert.deepEqual([p[6], p[7], p[22], p[23]], [11, 13, 13, 11], 'perjantai');
  });

  test('maksut null: nykyiset maksut säilyvät', () => {
    const sim = start();
    run(sim, tariff(3));
    assert.deepEqual([sim.cfg(-1).day, sim.cfg(-1).night], [3, 1]);
  });

  test('muut asetukset säilyvät (lähde, ALV, nimet, värimaailma, ohjaukset)', () => {
    const sim = start('2026-11-07T10:00:00', { vat: 24, g: 'ee' });
    sim.setCfg(-1, Object.assign(sim.cfg(-1), { th: 3 }));
    const inst = sim.kvs.get('priceshift-1');
    run(sim, tariff(4, '5', '2'));
    const c = sim.cfg(-1);
    assert.deepEqual([c.g, c.vat, c.names, c.th, c.cnt, c.hist], ['ee', 24, ['Varaaja', '-', '-'], 3, 3, 24]);
    assert.equal(sim.kvs.get('priceshift-1'), inst);
  });

  test('omat arvot (99): päivät maanantaista sunnuntaihin, talviaika, kausi ja tunnit', () => {
    const custom = (days, rest = '') => FEES.replace(/days: \[1, 1, 1, 1, 1, 0, 0\],/, `days: ${days},${rest}`);
    const cases = [
      ['[1, 1, 1, 1, 1, 0, 0]', '', [0, 62, 7, 22, 1101, 331]],
      ['[0, 0, 0, 0, 0, 0, 1]', '', [0, 1, 7, 22, 1101, 331]],
      ['[1, 1, 1, 1, 1, 1, 1]', '', [0, 127, 7, 22, 1101, 331]],
      ['[0, 0, 0, 0, 0, 0, 0]', '', [0, 0, 7, 22, 1101, 331]]
    ];
    for (const [days, rest, want] of cases) {
      const sim = start();
      run(sim, setVar(custom(days, rest), 'TARIFF', '99'));
      assert.deepEqual(feeCfg(sim), want, days);
    }
    //Talviaika, kausi ja tunnit
    let code = setVar(FEES, 'TARIFF', '99')
      .replace('winterTime: 0,', 'winterTime: 1,').replace('season: 0,', 'season: 1,')
      .replace('start: 7,', 'start: 6,').replace('end: 22,', 'end: 23,')
      .replace("seasonStart: '1.11.',", "seasonStart: '15.10.',").replace("seasonEnd: '31.3.',", "seasonEnd: '15.4.',");
    const sim = start();
    run(sim, code);
    assert.deepEqual(feeCfg(sim), [1, 190, 6, 23, 1015, 415]);
  });

  test('kauden päivät: teksti päivä ensin (erottimet . / - ja välilyönti), luku kuukausi * 100 + päivä', () => {
    const season = (start, end) => setVar(FEES, 'TARIFF', '99').replace('season: 0,', 'season: 1,')
      .replace("seasonStart: '1.11.',", `seasonStart: ${start},`).replace("seasonEnd: '31.3.',", `seasonEnd: ${end},`);
    for (const [start, end, want] of [["'1.11.'", "'31.3.'", [1101, 331]], ["'1.11'", "'31.3'", [1101, 331]], ["'1/11'", "'31-3'", [1101, 331]],
      ["'15 10'", "' 15.4. '", [1015, 415]], ["'01.10.'", "'30.04.'", [1001, 430]], ['1101', '331', [1101, 331]], ['1015', '415', [1015, 415]]]) {
      const sim = start0();
      run(sim, season(start, end));
      assert.deepEqual(feeCfg(sim).slice(4), want, `${start} ${end}`);
      assert.equal(sim.cfg(-1).tt, 1);
    }
  });

  test('virheelliset arvot: ei muutoksia, virhe lokiin, skripti pysähtyy', () => {
    const bad = [
      [setVar(FEES, 'TARIFF', '9'), 'TARIFF must be 1-8 or 99'],
      [setVar(FEES, 'TARIFF', '0'), 'TARIFF must be 1-8 or 99'],
      [setVar(FEES, 'TARIFF', '98'), 'TARIFF must be 1-8 or 99'],
      [setVar(FEES, 'TARIFF', "'1'"), 'TARIFF must be 1-8 or 99'],
      [setVar(FEES, 'TARIFF', 'true'), 'TARIFF must be 1-8 or 99'],
      [setVar(FEES, 'TARIFF', '1.5'), 'TARIFF must be 1-8 or 99'],
      [setVar(tariff(1), 'DAY_FEE', "'4'"), 'DAY_FEE and NIGHT_FEE must be numbers'],
      [setVar(FEES, 'TARIFF', '99').replace('start: 7,', 'start: 22,'), 'CUSTOM.start and end'],
      [setVar(FEES, 'TARIFF', '99').replace('end: 22,', 'end: 25,'), 'CUSTOM.start and end'],
      [setVar(FEES, 'TARIFF', '99').replace('days: [1, 1, 1, 1, 1, 0, 0],', 'days: [1, 1],'), 'CUSTOM.days must have 7 values'],
      [setVar(FEES, 'TARIFF', '99').replace("seasonEnd: '31.3.',", "seasonEnd: '32.3.',"), 'CUSTOM.seasonStart and seasonEnd'],
      [setVar(FEES, 'TARIFF', '99').replace("seasonEnd: '31.3.',", "seasonEnd: '1.13.',"), 'CUSTOM.seasonStart and seasonEnd'],
      [setVar(FEES, 'TARIFF', '99').replace("seasonEnd: '31.3.',", "seasonEnd: 1332,"), 'CUSTOM.seasonStart and seasonEnd'],
      [setVar(FEES, 'TARIFF', '99').replace("seasonEnd: '31.3.',", "seasonEnd: 'maalis',"), 'CUSTOM.seasonStart and seasonEnd'],
      [setVar(FEES, 'TARIFF', '99').replace("seasonEnd: '31.3.',", "seasonEnd: '31.3.2027',"), 'CUSTOM.seasonStart and seasonEnd']
    ];
    for (const [code, message] of bad) {
      const sim = start();
      const before = sim.kvs.get('priceshift');
      run(sim, code);
      assert.equal(sim.kvs.get('priceshift'), before, message);
      assert.ok(sim.logLines().some(l => l.includes(message)), message);
      assert.equal(sim.stoppedScripts.length, 1);
    }
  });

  test('muiden päivien maksut: asetetaan, null poistaa käytöstä, vain toinen -> virhe', () => {
    const other = (d, n) => setVar(setVar(tariff(3), 'OTHER_DAYS_DAY_FEE', d), 'OTHER_DAYS_NIGHT_FEE', n);
    const sim = start('2026-11-07T10:00:00');
    run(sim, other('2', '0.5'));
    assert.deepEqual([sim.cfg(-1).dw, sim.cfg(-1).nw, sim.cfg(-1).wd], [2, 0.5, 62]);
    const p = fees(sim);
    assert.deepEqual([p[5], p[6], p[22]], [10.5, 12, 10.5], 'lauantai omilla maksuilla');
    run(sim, other('null', 'null'));
    assert.deepEqual([sim.cfg(-1).dw, sim.cfg(-1).nw], [null, null]);
    assert.ok(fees(sim).every(v => v == 11), 'lauantai yömaksulla');
    const before = sim.kvs.get('priceshift');
    run(sim, other('2', 'null'));
    assert.equal(sim.kvs.get('priceshift'), before);
    assert.ok(sim.logLines().some(l => l.includes('OTHER_DAYS_DAY_FEE and OTHER_DAYS_NIGHT_FEE must be both numbers or both null')));
  });

  test('ei asetuksia (pääskripti ei ole käynnistynyt): virhe lokiin, skripti pysähtyy', () => {
    const sim = start();
    sim.kvs.delete('priceshift');
    run(sim, tariff(1));
    assert.ok(sim.logLines().some(l => l.includes('start the main script first')));
    assert.equal(sim.stoppedScripts.length, 1);
  });
});
