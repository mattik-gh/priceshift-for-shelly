/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Skriptin HTTP-rajapinnan (/script/<id>?r=...) ja asetusten käsittelyn testit
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const vm = require('node:vm');
const { boot, assertAlive } = require('./helpers');
const { createSim } = require('./sim/shelly-sim');

/** Ajetaanko testejä koontiversiota vastaan (ks. run-dist.js) */
const DIST = !!process.env.SIM_MAIN && path.basename(path.dirname(path.resolve(process.env.SIM_MAIN))) === 'dist';

const header = (res, name) => (res.headers.find(h => h[0] === name) ?? [])[1];

describe('käynnistys', () => {
  test('tyhjään laitteeseen luodaan oletusasetukset', () => {
    const sim = createSim();
    sim.settle();
    assertAlive(sim);

    //Uudessa asennuksessa on yksi ohjaus (lisää saa asetuksista)
    assert.deepEqual([...sim.kvs.keys()].sort(), ['priceshift', 'priceshift-1']);

    const common = sim.cfg(-1);
    assert.equal(common.g, 'fi');
    assert.equal(common.vat, 25.5);
    assert.equal(common.cnt, 1);
    assert.deepEqual(common.names, ['-']);

    const inst = sim.cfg(0);
    assert.equal(inst.en, 0);
    assert.equal(inst.mode, 0);
    assert.deepEqual(inst.o, [0]);
    assert.equal(inst.m, 60);
    assert.equal(inst.m2.p, 24);

    assert.equal(sim.switchLog.length, 0, 'lähtöihin ei kosketa');
  });

  test('puuttuvat asetukset täydennetään oletuksilla ja tallennetaan', () => {
    const sim = boot({ inst: { mode: 2 } });
    const inst = sim.cfg(0);

    assert.equal(inst.en, 1, 'annettu arvo säilyy');
    assert.equal(inst.mode, 2, 'annettu arvo säilyy');
    assert.equal(inst.m2.c, 0, 'puuttuva arvo täydennetty');
    assert.equal(inst.oc, 0, 'puuttuva arvo täydennetty');
  });

  test('lokiin kirjoitetaan versio ja osoite', () => {
    const sim = boot();
    assert.match(sim.logLines()[0], /^priceshift: v\.\d+\.\d+\.\d+$/);
    assert.equal(sim.logLines()[1], 'priceshift: URL: http://192.168.1.50/script/1');
  });
});

describe('käynnistyksen lokirivin osoite', () => {
  const url = (components) => boot({ components }).logLines()[1];

  test('WiFi-yhteys: WiFin osoite', () => {
    assert.equal(url({}), 'priceshift: URL: http://192.168.1.50/script/1');
  });

  test('kaapeliyhteys: kaapeliliitännän osoite', () => {
    assert.equal(url({ eth: { ip: '10.0.0.7' }, wifi: { sta_ip: null } }), 'priceshift: URL: http://10.0.0.7/script/1');
  });

  test('kaapeli ja WiFi yhtä aikaa: kaapeliliitännän osoite', () => {
    assert.equal(url({ eth: { ip: '10.0.0.7' } }), 'priceshift: URL: http://10.0.0.7/script/1');
  });

  test('kaapeliliitäntä on, mutta ei kytketty: WiFin osoite', () => {
    assert.equal(url({ eth: { ip: null } }), 'priceshift: URL: http://192.168.1.50/script/1');
  });

  test('ei kumpaakaan yhteyttä: tukiasematilan vakio-osoite', () => {
    assert.equal(url({ wifi: { sta_ip: null } }), 'priceshift: URL: http://192.168.33.1/script/1');
    //Shelly ilmoittaa käyttämättömän yhteyden osoitteeksi myös "0.0.0.0" (mitattu Pro 2:lla, kun Wi-Fi on pois päältä)
    assert.equal(url({ wifi: { sta_ip: '0.0.0.0' } }), 'priceshift: URL: http://192.168.33.1/script/1');
    assert.equal(url({ eth: { ip: '10.0.0.7' }, wifi: { sta_ip: '0.0.0.0' } }), 'priceshift: URL: http://10.0.0.7/script/1');
    assert.equal(url({ eth: { ip: '0.0.0.0' } }), 'priceshift: URL: http://192.168.1.50/script/1');
    assert.equal(url({ eth: { ip: '0.0.0.0' }, wifi: { sta_ip: '0.0.0.0' } }), 'priceshift: URL: http://192.168.33.1/script/1');
  });
});

describe('rajapinta', () => {
  test('r=s palauttaa tilan', () => {
    const sim = boot({ inst: { mode: 0, m0: { c: 1 } }, common: { names: ['Varaaja', '-', '-'] } });
    const res = sim.get('r=s&i=0');

    assert.equal(res.code, 200);
    assert.equal(header(res, 'Content-Type'), 'application/json');
    assert.equal(header(res, 'Content-Encoding'), undefined);

    assert.deepEqual(Object.keys(res.json).sort(), ['c', 'ci', 'm', 'p', 's', 'si', 't']);
    assert.equal(res.json.t, sim.epoch(), 'laitteen kellonaika');
    assert.deepEqual(res.json.m, [7900, 18500, 25186], 'skriptin muisti: käytössä levossa, huippu, yhteensä');
    assert.equal(res.json.s.dn, 'Simu');
    assert.equal(res.json.s.timeOK, true);
    assert.equal(res.json.c.names[0], 'Varaaja');
    assert.equal(res.json.ci.mode, 0);
    assert.equal(res.json.si.cmd, 1);
    assert.equal(res.json.s.upTs, Math.floor(new Date('2026-10-05T10:00:00').getTime() / 1000));
  });

  test('v11: ?info palauttaa palautteeseen kopioitavat tiedot tekstinä ilman tunnisteita', () => {
    const sim = boot({ mac: 'A1B2C3D4E5F6' });
    sim.advance(3600 * 1000);
    const res = sim.get('info');

    assert.equal(res.code, 200);
    assert.equal(header(res, 'Content-Type'), 'text/plain');
    assert.equal(header(res, 'Content-Encoding'), undefined);
    const st = sim.get('r=s&i=0&p=0').json.s;
    const lines = res.body.split('\n');
    assert.deepEqual(lines.slice(0, 6), [
      `PriceShift ${st.v} ${st.b}`,
      'SIM gen 2 fw sim',
      'source fi',
      'controls 3',
      'mem r 7900 p 18500 m 25186 t -',
      `fetch p ${st.fPk} h ${st.fH}`
    ]);
    //Käyntiajat sekunteina: laite (simulaattorissa 300 s ennen skriptin käynnistystä) ja skripti
    const [, up, run] = lines[6].match(/^uptime (\d+) script (\d+)$/).map(Number);
    assert.equal(run, sim.epoch() - st.upTs);
    assert.ok(run >= 3600, 'skriptin käyntiaika');
    assert.equal(up, run + 300, 'laitteen käyntiaika');
    assert.equal(lines[7], 'time +03:00 ok', 'aikavyöhyke ja kello ajassa');
    assert.equal(lines.length, 8);
    //Laiteohjelmisto 2.2.2: mem_total = laitteen koko skriptimuisti, muut skriptit pienentävät käytettävissä olevaa (used + free)
    const total = boot({ components: { 'script:1': { id: 1, running: true, mem_used: 7630, mem_peak: 25200, mem_free: 9030, mem_total: 25200 } } }).get('info').body.split('\n')[4];
    assert.match(total, /^mem r \d+ p 25200 m 16660 t 25200$/);
    //Kello ei ajassa
    assert.equal(boot({ timeSynced: false }).get('info').body.split('\n')[7], 'time +03:00 no');
    //Ei MAC-osoitetta, laitteen tunnistetta, laitteen nimeä eikä IP-osoitetta
    for (const x of ['A1B2C3D4E5F6', 'a1b2c3d4e5f6', 'Simu', '192.168.']) {
      assert.ok(!res.body.includes(x), x);
    }
  });

  test('v11: ?info kertoo oman proxyn lajin osoitteesta ja proxyn kertoman lähteen, ei osoitetta', () => {
    const sim = boot();
    const line = (u, ps) => {
      sim.evaluate(`(_.c.c.g = "px", _.c.x.px = "${u}", _.s.ps = "${ps}")`);
      return sim.get('info').body.split('\n')[2];
    };
    assert.equal(line('http://192.168.1.50/script/1/prices', 'Nord Pool FI'), 'source px shelly Nord Pool FI');
    assert.equal(line('http://192.168.1.50/script/1', 'Elering FI'), 'source px priceshift Elering FI');
    assert.equal(line('https://192.168.1.50:8743/prices', 'ENTSO-E BG'), 'source px node ENTSO-E BG');
    assert.equal(line('https://192.168.1.50:8743/prices', ''), 'source px node ');
  });

  test('r=s toisen ohjauksen tiedoilla', () => {
    const sim = boot();
    assert.equal(sim.get('r=s&i=0').json.ci.en, 1);
    assert.equal(sim.get('r=s&i=1').json.ci.en, 0);
  });

  test('r=s olemattomalle ohjaukselle palauttaa vain yleisen tilan', () => {
    //Käyttöliittymä osaa tästä vaihtaa ensimmäiseen ohjaukseen
    const sim = boot();
    for (const i of [3, -1, 'x']) {
      const res = sim.get(`r=s&i=${i}`).json;
      assert.deepEqual(Object.keys(res).sort(), ['c', 's'], `i=${i}`);
      assert.equal(res.c.cnt, 3);
    }
  });

  test('r=c palauttaa asetukset', () => {
    const sim = boot({ inst: { mode: 2 }, common: { day: 4 } });
    assert.equal(sim.get('r=c&i=0').json.mode, 2);
    assert.equal(sim.get('r=c').json.day, 4);
  });

  test('r=h palauttaa historian pakattuna (base64, 4 tavua per rivi)', () => {
    const sim = boot({ start: '2026-10-05T10:00:00', inst: { mode: 0, m0: { c: 1 } } });
    const raw = Buffer.from(sim.get('r=h&i=0').json, 'base64');

    assert.equal(raw.length, 4);

    //3 tavua: minuutit ajasta 26000000 min, 1 tavu: (ohjaus << 4) | tila
    const minutes = (raw[0] << 16 | raw[1] << 8 | raw[2]) + 26000000;
    assert.equal(new Date(minutes * 60000).toISOString(), new Date('2026-10-05T10:00:00').toISOString());
    assert.equal(raw[3] >> 4, 1, 'ohjaus päällä');
    assert.equal(raw[3] & 15, 1, 'tilakoodi 1 = käsiohjaus');

    //Simulaattorin apufunktio purkaa saman
    assert.deepEqual(sim.history(0), [[Math.floor(new Date('2026-10-05T10:00:00').getTime() / 1000), 1, 1]]);

    //Tyhjä historia
    assert.equal(sim.get('r=h&i=1').json, '');
  });

  test('r=s palauttaa hinnat pakattuna (base64, 3 tavua per jakso)', () => {
    const sim = boot({ start: '2026-10-05T10:00:00', price: (e, d) => d.getHours() === 3 ? -2.5 : 31.93 });
    const res = sim.get('r=s&i=0').json;

    assert.equal(typeof res.p[0], 'string');
    assert.equal(res.p[1], '');
    const raw = Buffer.from(res.p[0], 'base64');
    assert.equal(raw.length, 96 * 3);

    //Hinta + 8388608 kolmena tavuna: 31,93 c/kWh = 319,3 EUR/MWh = 31930 sadasosaa
    const value = (i) => (raw[i * 3] << 16 | raw[i * 3 + 1] << 8 | raw[i * 3 + 2]) - 8388608;
    assert.equal(value(0), 31930);
    assert.equal(value(13), -2500, 'negatiivinen hinta klo 03:15');

    //Simulaattorin status() purkaa hinnat taulukoksi
    assert.equal(sim.status(0).p[0][13], -2500);
  });

  test('r=s&p=0 jättää koko päivän hinnat pois, rakenne ja yhteenveto säilyvät', () => {
    const sim = boot({ start: '2026-10-05T16:00:00' });
    const full = sim.get('r=s&i=0').json;
    const light = sim.get('r=s&i=0&p=0').json;

    assert.ok(full.p[0].length > 0 && full.p[1].length > 0, 'ilman parametria molempien päivien hinnat');
    assert.deepEqual(light.p, ['', '']);
    assert.deepEqual(Object.keys(light), Object.keys(full));
    assert.deepEqual(light.s.p, full.s.p, 'hintojen yhteenveto s.p mukana');
    assert.deepEqual(light.ci, full.ci);
    assert.equal(sim.get('r=s&i=0&p=1').json.p[0], full.p[0], 'muu arvo kuin 0 ei vaikuta');
  });

  test('tuntematon pyyntö palauttaa 404', () => {
    const sim = boot();
    assert.equal(sim.get('r=xyz').code, 404);
  });

  test('pyyntöihin vastataan 503 kun skripti on kiireinen', () => {
    const sim = boot({ settle: false });
    sim.net.delay = 3000;

    //Hintahaku on käynnissä
    sim.advance(1500);
    assert.equal(sim.fetchCount(), 1);
    assert.equal(sim.request('r=s&i=0').code, 503);

    sim.settle();
    assert.equal(sim.request('r=s&i=0').code, 200);
  });
});

describe('staattiset tiedostot', () => {
  const files = {
    '': 'index.html',
    'r=s.js': 's.js',
    'r=s.css': 's.css',
    'r=status': 'tab-status.html',
    'r=status.js': 'tab-status.js',
    'r=history': 'tab-history.html',
    'r=history.js': 'tab-history.js',
    'r=config': 'tab-config.html',
    'r=config.js': 'tab-config.js',
    'r=en.js': 'en.js',
    'r=en-config.js': 'en-config.js'
  };

  const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };

  for (const query in files) {
    test(`"${query}" palauttaa tiedoston ${files[query]} gzip-pakattuna`, () => {
      const sim = boot();
      const res = sim.get(query);

      assert.equal(res.code, 200);
      assert.equal(header(res, 'Content-Encoding'), 'gzip');
      assert.equal(header(res, 'Content-Type'), types[files[query].split('.').pop()]);

      //Koontiversiossa tiedostot ovat pienennettyinä (dist/statics/*.nozip.*), muuten lähdekoodina
      const content = zlib.gunzipSync(Buffer.from(res.body, 'latin1'));
      //Lähdekoodissa staattisten tiedostojen versio on __V__ (koontivaihe korvaa sen, simulaattori arvolla "sim")
      const source = DIST
        ? fs.readFileSync(path.join(__dirname, '..', 'dist', 'statics', files[query].replace(/\.(\w+)$/, '.nozip.$1')))
        : Buffer.from(fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', files[query])).toString().replace(/__V__/g, 'sim'));
      assert.ok(content.equals(source));
    });
  }

  test('välimuisti (v11): sivu ei koskaan, versioidut tiedostot pitkään, versiottomat tiedostot ei, data ei koskaan', () => {
    const sim = boot();
    const cc = (q) => header(sim.get(q), 'Cache-Control');
    assert.equal(cc(''), 'no-store', 'pääsivua ei tallenneta (no-cache ei riittänyt Chromiumissa)');
    assert.equal(cc('r=s.js&v=abc12345'), 'max-age=31536000, immutable');
    assert.equal(cc('r=s.css&v=abc12345'), 'max-age=31536000, immutable');
    assert.equal(cc('r=config&v=abc12345'), 'max-age=31536000, immutable');
    assert.equal(cc('r=s.js'), 'no-store', 'ilman versiota (vanha sivu) ei välimuistia');
    assert.equal(cc('r=s&i=0'), 'no-store');
    assert.equal(cc('r=c&i=0'), 'no-store');
    assert.equal(cc('r=s&i=0&v=abc12345'), 'no-store', 'data ei koskaan, vaikka versio olisi mukana');
  });

  test('sivu viittaa tiedostoihin versiolla (v11)', () => {
    const index = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 'index.html'), 'utf8');
    assert.match(index, /const V = "__V__";/);
    assert.match(index, /`\?r=\$\{f\.replace\("tab-", ""\)\}&v=\$\{V\}`/);
    assert.match(index, /`\?r=s\.css&v=\$\{V\}`/);
    assert.match(fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 's.js'), 'utf8'), /&v=\$\{V\}`/);
    if (DIST) {
      //Koontiversiossa versio on 8 merkin tiiviste
      assert.match(fs.readFileSync(path.join(__dirname, '..', 'dist', 'statics', 'index.nozip.html'), 'utf8'), /V="[0-9a-f]{8}"/);
    }
  });
});

describe('asetusten tallennus', () => {
  test('r=r lataa ohjauksen asetukset uudelleen', () => {
    const sim = boot({ inst: { mode: 0, m0: { c: 0 } } });
    assert.equal(sim.relays[0], false);

    sim.writeKvs(0, { m0: { c: 1 } });
    sim.settle();
    assert.equal(sim.relays[0], false, 'pelkkä KVS-muutos ei vaikuta');

    assert.equal(sim.get('r=r&i=0').code, 204);
    sim.settle();
    assert.equal(sim.relays[0], true);
  });

  test('r=r lataa myös yleiset asetukset', () => {
    const sim = boot({ price: () => 10 });
    assert.equal(sim.rows(0)[12][1], 10);

    sim.saveConfig(0, {}, { vat: 10, day: 1, names: ['Uusi nimi', '-', '-'] });

    const st = sim.status(0);
    assert.equal(st.c.names[0], 'Uusi nimi');
    assert.equal(sim.rows(0)[12][1], 12);
  });

  test('toisen ohjauksen käyttöönotto', () => {
    const sim = boot({ inst: { mode: 0, m0: { c: 1 } } });
    assert.equal(sim.status(0).s.enCnt, 1);

    sim.saveConfig(1, { en: 1, mode: 0, m0: { c: 1 }, o: [1] });

    assertAlive(sim);
    assert.equal(sim.status(0).s.enCnt, 2);
    assert.deepEqual(sim.relays, { 0: true, 1: true });
  });

  test('ohjauksen poisto käytöstä jättää lähdön viimeiseen tilaan', () => {
    const sim = boot({ inst: { mode: 0, m0: { c: 1 } } });
    sim.saveConfig(0, { en: 0 });

    assert.equal(sim.relays[0], true);

    const writes = sim.switchLog.length;
    sim.advance(3 * 3600e3);
    assert.equal(sim.switchLog.length, writes);
  });
});

describe('tilasivun hintalähde (v11)', () => {
  /** Ajaa tilasivun HTML:n skriptin: palauttaa hintatietoriville lisätyn tekstin */
  function source(state, lang = 'fi') {
    const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 'tab-status.html'), 'utf8');
    const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
    const added = [];
    const loaded = {};
    const CBS = [];
    const { uiShared } = require('./sim/ui-shared.js');
    //v11: the source is a <span> (kept on one row): its text is collected like the plain text before it
    vm.runInNewContext(code, {
      ...uiShared(lang), CBS, state,
      //v11: the script defines feeAt as a global (window)
      window: {},
      reqJs: (f) => (loaded[f] = {}),
      d: { createElement: (tag) => ({ tag, textContent: '' }) },
      qs: () => ({ append: (...items) => items.forEach(x => added.push(typeof x == 'string' ? x : `<${x.tag}>${x.textContent}`)) })
    });
    //v11: shown at once when tab-status.js is loaded (not only at the next status request)
    loaded['tab-status.js'].onload();
    const first = added.join('');
    //The same on every status update (tab-status.js writes the row again before it, so it's not doubled on the page)
    added.length = 0;
    assert.equal(CBS.length, 1);
    CBS.forEach(cb => cb());
    assert.equal(added.join(''), first);
    return first;
  }

  test('Elering ja maa, oma proxy ja sen kertoma lähde, tieto puuttuu', () => {
    assert.equal(source({ si: {}, c: { g: 'fi' }, s: {} }), ' <span>(Elering FI)');
    assert.equal(source({ si: {}, c: { g: 'lt' }, s: {} }), ' <span>(Elering LT)');
    assert.equal(source({ si: {}, c: { g: 'px' }, s: { ps: 'Nord Pool SE3' } }), ' <span>(Nord Pool SE3)');
    assert.equal(source({ si: {}, c: { g: 'px' }, s: { ps: '' } }), ' <span>(oma proxy)');
    assert.equal(source({ si: {}, c: { g: 'px' }, s: { ps: '' } }, 'en'), ' <span>(own proxy)');
    assert.equal(source({ si: {}, c: { g: 'ec:IT-SICI' }, s: {} }), ' <span>(Energy-Charts IT-SICI)');
    //Ohjaus ei käytössä (ei tilaa): ei lisätä
    assert.equal(source({ c: { g: 'fi' }, s: {} }), '');
  });

  test('proxyn kertoma teksti lisätään tekstinä, ei HTML:nä', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 'tab-status.html'), 'utf8');
    assert.match(html, /qs\("s-info"\)\.append\(/);
    //v11: in a <span> by textContent (not innerHTML)
    assert.match(html, /e\.textContent = /);
  });
});

describe('hinta-alue välilehtien palkissa (v11)', () => {
  /** Ajaa sivun alueen päivityksen (index.html): palauttaa palkin tekstin ja sanan "Alue" (tyyli näyttää sen) */
  function area(state, lang = 'fi') {
    const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 'index.html'), 'utf8');
    const code = html.match(/let src = [\s\S]*?\n    }\);\n/)[0];
    const el = { textContent: 'vanha', dataset: {} };
    const CBS = [];
    const { uiShared } = require('./sim/ui-shared.js');
    vm.runInNewContext(code + 'src();', { ...uiShared(lang), CBS, state, qs: () => el, thSet: () => { } });
    CBS.forEach(cb => cb());
    return [el.textContent, el.dataset.l];
  }

  test('Eleringin maa, proxyn kertoman lähteen loppu, tieto puuttuu', () => {
    assert.deepEqual(area({ c: { g: 'fi' }, s: {} }), ['FI', 'Alue']);
    assert.deepEqual(area({ c: { g: 'lt' }, s: {} }, 'en'), ['LT', 'Area']);
    assert.deepEqual(area({ c: { g: 'px' }, s: { ps: 'Nord Pool SE3' } }), ['SE3', 'Alue']);
    assert.deepEqual(area({ c: { g: 'px' }, s: { ps: 'Nord Pool DE-LU' } }), ['DE-LU', 'Alue']);
    //Oma proxy ei kerro lähdettä (tyhjä palkki piilotetaan tyylillä), ei tilaa
    assert.equal(area({ c: { g: 'px' }, s: { ps: '' } })[0], '');
    assert.equal(area({ c: { g: 'px' }, s: {} })[0], '');
    assert.equal(area(undefined)[0], '');
  });

  test('palkissa omana elementtinään, teksti tekstinä (ei HTML:nä), kapealla sivulla vain tunnus', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 'index.html'), 'utf8');
    assert.match(html, /<div id="src"><\/div>\n  <\/div>/);
    assert.match(html, /e\.textContent = /);
    const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 's.css'), 'utf8');
    assert.match(css, /#src:empty \{\n  display: none;/);
    assert.match(css, /@media\(max-width: 480px\)[\s\S]*#src::before \{\n    content: none;/);
  });
});

describe('värimaailma (v11)', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 'index.html'), 'utf8');
  const code = html.match(/let thSet = [\s\S]*?\n    };\n/)[0];

  /** Ajaa sivun värimaailman valinnan: palauttaa sivun data-th-arvon ja selaimen muistin */
  function theme(ls, state) {
    const doc = { documentElement: { dataset: {} } };
    const ctx = {
      d: doc,
      localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); } }
    };
    if (state !== undefined) {
      ctx.state = state;
    }
    vm.runInNewContext(code + 'thSet();', ctx);
    return [doc.documentElement.dataset.th, ls];
  }

  test('selaimen valinta ensin, sitten laitteen oletus (muistettu selaimeen), muuten 4 (hiekka, uuden asennuksen oletus)', () => {
    assert.equal(theme({})[0], '4', 'ei mitään tiedossa');
    assert.equal(theme({}, undefined)[0], '4', 'sivun alussa ei vielä tilaa');
    assert.deepEqual(theme({}, { c: { th: 2 } }), ['2', { thd: '2' }]);
    assert.equal(theme({ thd: '1' })[0], '1', 'muistettu laitteen oletus heti sivun alussa');
    assert.equal(theme({ th: '1', thd: '2' }, { c: { th: 2 } })[0], '1', 'selaimen valinta ohittaa laitteen');
    assert.equal(theme({ th: '', thd: '0' }, { c: { th: 1 } })[0], '1', 'tyhjä valinta = laitteen oletus');
    //Tilaa ei vielä ole (null) tai laite ei kerro asetusta (vanha versio)
    assert.equal(theme({ thd: '2' }, null)[0], '2');
    assert.equal(theme({}, { c: {} })[0], '4');
  });

  test('laitteen asetus th: 0-4 kelpaa, muu arvo saa oletuksen 4 (hiekka), puuttuva (vanhemman version lista) vihreän 0', () => {
    for (const [th, want] of [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 4], [1.5, 4], [-2, 4], ['1', 4], [null, 4]]) {
      const sim = boot({ start: '2026-11-03T10:00:00', common: { th } });
      assert.equal(sim.status(0).c.th, want, String(th));
    }
    const old = boot({ start: '2026-11-03T10:00:00', kvs: { priceshift: "[1,'fi',25.5,0,0,['-'],1,24,0,1101,331,7,22]" } });
    assert.equal(old.status(0).c.th, 0);
    assert.equal(old.kvs.get('priceshift'), "[1,'fi',25.5,0,0,['-'],1,24,0,1101,331,7,22,0,127,null,null,'EUR']", 'täydennetty lista tallennettu');
  });

  test('värimaailma: uusi asennus hiekka, päivitys versiosta 3.x tai 10.0.0 vihreä kuten ennen, oma valinta säilyy', () => {
    //Uusi asennus: laitteessa ei ole asetuksia (boot() lisäisi version 3.x asetukset)
    const start = (kvs) => {
      const sim = createSim({ start: '2026-11-03T10:00:00', kvs });
      sim.settle();
      assertAlive(sim);
      return sim;
    };
    const fresh = start({});
    assert.equal(fresh.status(0).c.th, 4, 'uusi asennus');
    assert.equal(fresh.kvs.get('priceshift'), "[1,'fi',25.5,0,0,['-'],1,24,0,1101,331,7,22,4,127,null,null,'EUR']");

    const v3 = start({ porssi: JSON.stringify({ g: 'fi', vat: 25.5, day: 0, night: 0, names: ['-'] }) });
    assert.equal(v3.status(0).c.th, 0, 'päivitys versiosta 3.x');

    const v10 = start({ priceshift: "[1,'fi',25.5,0,0,['-'],1,24,0,1101,331,7,22]" });
    assert.equal(v10.status(0).c.th, 0, 'päivitys versiosta 10.0.0');
    assert.equal(v10.kvs.get('priceshift'), "[1,'fi',25.5,0,0,['-'],1,24,0,1101,331,7,22,0,127,null,null,'EUR']", 'vihreä tallennetaan laitteelle');

    for (const th of [0, 1, 2, 3, 4]) {
      const own = start({ priceshift: `[1,'fi',25.5,0,0,['-'],1,24,0,1101,331,7,22,${th}]` });
      assert.equal(own.status(0).c.th, th, `tallennettu valinta ${th}`);
    }

    //Uudelleenkäynnistys ei muuta uuden asennuksen värimaailmaa
    const again = start(Object.fromEntries(fresh.kvs));
    assert.equal(again.status(0).c.th, 4);
  });

  test('selaimen muisti ei käytössä (yksityinen tila): oletusvärit, ei virhettä', () => {
    const doc = { documentElement: { dataset: {} } };
    const bad = { getItem: () => { throw new Error('ei sallittu'); }, setItem: () => { throw new Error('ei sallittu'); } };
    vm.runInNewContext(code + 'thSet();', { d: doc, localStorage: bad, state: { c: { th: 1 } } });
    assert.equal(doc.documentElement.dataset.th, '4');
  });

  test('v11.1.1: kaavion vihjeet vain kaavion elementeissä (i); :has()-säännöt omina sääntöinään (vanhat selaimet)', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 's.css'), 'utf8');
    assert.match(css, /\ni\[data-t\]:hover::after \{\n  content: attr\(data-t\);/);
    assert.ok(!/(^|\n)\[data-t\]:hover/.test(css), 'ei kaikkien data-t-elementtien vihjettä (Tila-solun käännösvalinta)');
    //Sääntö, jossa on :has(), ei sisällä muita valitsimia: selain ilman :has()-tukea hylkää vain sen
    for (const rule of css.match(/[^{}]*\{[^}]*\}/g).filter(r => r.includes(':has('))) {
      const sels = rule.slice(0, rule.indexOf('{')).split(',').map(x => x.trim()).filter(Boolean);
      assert.ok(sels.every(x => x.includes(':has(')), rule.trim().slice(0, 80));
    }
  });

  test('tyylit: värit muuttujina, tumma kahdesti (valinta 1 ja automaattinen 2 tummassa tilassa) samoilla arvoilla', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 's.css'), 'utf8');
    const block = (sel) => css.match(new RegExp(sel.replace(/[[\]"]/g, '\\$&') + ' \\{([^}]*)\\}'))[1].replace(/\s+/g, ' ').trim();
    const dark = block(':root[data-th="1"]');
    assert.match(dark, /color-scheme: dark; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; --bg:/);
    assert.equal(block('  :root[data-th="2"]'), dark);
    assert.match(css, /@media \(prefers-color-scheme: dark\) \{\n  :root\[data-th="2"\]/);
    //Oletusvärit ovat alkuperäiset
    assert.match(block(':root'), /--bg: #2c3e50; --hd: #ecf0f1; --pn: #fff; --tx: #2c3e50; --ac: #1abc9c; --ac2: #16a085;/);
    //Kaikki muuttujat määritelty molemmissa
    const vars = (b) => [...b.matchAll(/(--[a-z0-9]+):/g)].map(m => m[1]).sort();
    assert.deepEqual(vars(dark), vars(block(':root')));
    //Vaalea (3) ja automaattinen vaaleassa tilassa (2) samalla lohkolla, ennen tummaa (tumma voittaa tummassa tilassa)
    const light = block(':root[data-th="3"],\n:root[data-th="2"]');
    assert.match(light, /--bg: #f8f9ff; --hd: #1a1c20; --pn: #fff;/);
    assert.deepEqual(vars(light), vars(block(':root')));
    assert.ok(css.indexOf(':root[data-th="3"],') < css.indexOf('@media (prefers-color-scheme: dark)'));
    //Hiekka (4)
    const sand = block(':root[data-th="4"]');
    assert.match(sand, /--bg: #f4eee4;/);
    assert.deepEqual(vars(sand), vars(block(':root')));
  });
});
