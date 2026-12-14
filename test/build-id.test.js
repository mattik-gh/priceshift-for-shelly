/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Koontiversion tunniste (b): koontivaihe korvaa paikkamerkin "__BUILD__" tiedoston oman sisällön SHA-256:n alulla.
 * Tunniste näkyy tilassa (pääskripti s.b, proxy b), ei käyttöliittymässä.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { stampBuild, BUILD_PLACEHOLDER, compactAddon, CODE_MARKER } = require('../after-build');
const { boot } = require('./helpers');

const DIST = path.join(__dirname, '..', 'dist');
const sha7 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex').substring(0, 7);

describe('koontiversion tunniste', () => {
  test('stampBuild: sama koodi antaa saman tunnisteen, muutos uuden; paikkamerkin pitää olla tasan kerran', () => {
    const code = 'let x = { v: "1", b: ' + BUILD_PLACEHOLDER + ' };';
    const a = stampBuild(code);
    assert.equal(a, stampBuild(code));
    assert.equal(a, code.replace(BUILD_PLACEHOLDER, '"' + sha7(code) + '"'));
    assert.notEqual(a, stampBuild(code + ' '));
    assert.throws(() => stampBuild('let x = 1;'));
    assert.throws(() => stampBuild(code + code));
  });

  test('jokaisessa koontiversiossa on oma tunniste, joka on sen sisällön tiiviste (ei paikkamerkkiä jäljellä)', () => {
    const ids = new Set();
    //v11: myös alihakemistot (lisäosaversiot, työkalut ja proxyt)
    const files = ['', 'addons/', 'tools/', 'proxy/'].flatMap(d => fs.readdirSync(path.join(DIST, d)).filter(f => f.endsWith('.js')).map(f => d + f));
    for (const file of files) {
      const code = fs.readFileSync(path.join(DIST, file), 'utf8');
      assert.ok(!code.includes(BUILD_PLACEHOLDER), `${file}: paikkamerkki jäi (tee npm run build)`);
      const m = code.match(/\bb: ?"([0-9a-f]{7})"/);
      if (file.startsWith('tools/')) {
        //Erilliset asetusskriptit ilman pääskriptiä: ei tunnistetta
        assert.equal(m, null);
        continue;
      }
      assert.ok(m, `${file}: tunniste puuttuu`);
      assert.equal(m[1], sha7(code.replace('"' + m[1] + '"', BUILD_PLACEHOLDER)), `${file}: tunniste ei vastaa sisältöä`);
      ids.add(m[1]);
    }
    assert.ok(ids.size >= 8, `eri tunnisteita ${ids.size}`);
  });

  test('v11: dist/SHA256SUMS.txt: jokainen jaettava tiedosto mukana, tiivisteet täsmäävät, standardimuoto', () => {
    const { CHECKSUM_DIRS, CHECKSUM_FILE } = require('../after-build');
    const lines = fs.readFileSync(path.join(__dirname, '..', CHECKSUM_FILE), 'utf8').trimEnd().split('\n');
    const listed = new Map(lines.map(l => {
      const m = l.match(/^([0-9a-f]{64})  (\S+)$/);
      assert.ok(m, `rivi standardimuodossa: ${l}`);
      return [m[2], m[1]];
    }));
    const files = CHECKSUM_DIRS.flatMap(d => fs.readdirSync(path.join(DIST, d)).filter(f => /\.(js|tar\.gz)$/.test(f)).map(f => d ? d + '/' + f : f));
    assert.deepEqual([...listed.keys()].sort(), files.sort());
    for (const f of files) {
      assert.equal(listed.get(f), require('crypto').createHash('sha256').update(fs.readFileSync(path.join(DIST, f))).digest('hex'), f);
    }
  });

  test('pääskriptin tila (r=s) kertoo tunnisteen kentässä s.b (lähdekoodissa paikkamerkki)', () => {
    const sim = boot({ start: '2026-11-05T10:00:00' });
    const b = JSON.parse(sim.request('r=s&i=0').body).s.b;
    assert.match(b, /^([0-9a-f]{7}|__BUILD__)$/);
  });
});

//v11: lisäosan koodiosa tiivistetään koonnissa, asetukset jäävät ennalleen
describe('lisäosien tiivistys (compactAddon)', () => {
  const SRC = path.join(__dirname, '..', 'src', 'after-build');
  const MAIN = '//__REPLACED_WITH_MAIN_CODE__';

  test('asetukset ennallaan, koodi yhdellä rivillä ilman kommentteja, nimet ennallaan; ilman merkkiä ennallaan', () => {
    const code = '//x\nlet A = 1; //asetus\n\n/////\n/// Code - no need to change anything below\n/////\n//kommentti\nfunction f(v) {\n  //sisällä\n  return v + A + "http://a/b"; /* lohko */\n}\n';
    const out = compactAddon('t.js', code);
    assert.equal(out, '//x\nlet A = 1; //asetus\n\n/////\n/// Code - no need to change anything below\n/////\nfunction f(v){return v+A+"http://a/b"}\n');
    assert.equal(compactAddon('t.js', 'let A = 1; //x\n'), 'let A = 1; //x\n');
    assert.throws(() => compactAddon('t.js', '/// Koodi - x\n/////\nfunction (\n'), /t\.js/);
  });

  //v11: nimetyt arvot (stateGet / stateSet) korvataan koonnissa suoralla merkkijonon käsittelyllä
  const STATE_SRC = `/// Code - x
/////
const STATE_FIELDS = { a: [0, 1, 1, 0], t: [1, 2, 10, 32768], n: [3, 4, 1, 0], u: [7, 1, 1, 0, 3], w: [10, 2, 1, 0, 2] };
const STATE_SIZE = 14;
let addonState = String.fromCharCode(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 65);
function stateGet(name, index) {
  let f = STATE_FIELDS[name];
  let p = f[0] + (index || 0) * f[1];
  let v = 0;
  for (let i = 0; i < f[1]; i++) v = v * 256 + addonState.charCodeAt(p + i);
  return f[3] && !v ? null : (v - f[3]) / f[2];
}
function stateSet(name, value, index) {
  let f = STATE_FIELDS[name];
  let p = f[0] + (index || 0) * f[1];
  let v = value === null ? 0 : Math.round(value * f[2] + f[3]);
  let s = "";
  for (let i = f[1] - 1; i >= 0; i--) s += String.fromCharCode((v / Math.pow(256, i)) & 255);
  addonState = addonState.substring(0, p) + s + addonState.substring(p + f[1]);
}
`;
  const run = (code, body) => new Function(code + body)();

  test('nimetyt arvot: koonti poistaa määrittelyt ja antaa samat tulokset kuin lähdekoodin funktiot', () => {
    const out = compactAddon('t.js', STATE_SRC + 'let x = -12.3; let y = 1795940000;\n');
    assert.doesNotMatch(out, /stateGet|stateSet|STATE_FIELDS|STATE_SIZE/);
    const body = `
      let r = [stateGet("a"), stateGet("t"), stateGet("n"), addonState.charCodeAt(STATE_SIZE)];
      stateSet("a", 31); stateSet("t", x); stateSet("n", y);
      r.push(stateGet("a"), stateGet("t"), stateGet("n"), addonState.charCodeAt(STATE_SIZE));
      stateSet("t", 0); r.push(stateGet("t"), addonState.length);
      stateSet("t", null); r.push(stateGet("t")); stateSet("t", x); let z = null; stateSet("t", z); r.push(stateGet("t"));
      let k = 2; stateSet("u", 7, k); stateSet("u", 9, 0); stateSet("w", y, 1);
      r.push(stateGet("u", 0), stateGet("u", 1), stateGet("u", k), stateGet("w", 0), stateGet("w", 1) === (y & 65535) || stateGet("w", 1), addonState.charCodeAt(STATE_SIZE));
      return r;`;
    const src = run(STATE_SRC + 'let x = -12.3; let y = 1795940000;', body);
    const built = run(compactAddon('t.js', STATE_SRC + 'let x = -12.3; let y = 1795940000;\n' + body.replace('return r;', 'globalThis.__r = r;')).replace(/^[^]*?\/{5}\n/, ''), 'return globalThis.__r;');
    assert.deepEqual(src, [0, null, 0, 65, 31, -12.3, 1795940000, 65, 0, 15, null, null, 9, 0, 7, 0, true, 65]);
    assert.deepEqual(built, src);
  });

  test('nimetyt arvot: tuntematon nimi, monimutkainen arvo monitavuiseen kenttään tai muu käyttö on koontivirhe', () => {
    assert.throws(() => compactAddon('t.js', STATE_SRC + 'stateGet("b");'), /t\.js: stateGet: unknown field "b"/);
    assert.throws(() => compactAddon('t.js', STATE_SRC + 'let k = "a"; stateGet(k);'), /unknown field/);
    assert.throws(() => compactAddon('t.js', STATE_SRC + 'stateSet("t", f());'), /must be a name, a number or a property/);
    assert.doesNotThrow(() => compactAddon('t.js', STATE_SRC + 'stateSet("a", f());'), 'yksitavuiseen kelpaa');
    assert.throws(() => compactAddon('t.js', STATE_SRC + 'let g = stateGet;'), /stateGet is still used/);
    assert.throws(() => compactAddon('t.js', STATE_SRC + 'stateGet("u");'), /index is missing/);
    assert.throws(() => compactAddon('t.js', STATE_SRC + 'stateGet("a", 1);'), /not a list/);
    assert.throws(() => compactAddon('t.js', STATE_SRC + 'stateSet("u", 1, f());'), /index must be/);
  });

  for (const file of fs.readdirSync(SRC).filter(f => fs.readFileSync(path.join(SRC, f), 'utf8').includes(MAIN))) {
    test(`${file}: koonnin asetusosa on sama kuin lähteessä ja koodiosa tiivistetty`, { skip: !fs.existsSync(path.join(DIST, 'addons', file)) && 'dist puuttuu' }, () => {
      const src = fs.readFileSync(path.join(SRC, file), 'utf8');
      const dist = fs.readFileSync(path.join(DIST, 'addons', file), 'utf8');
      const m = src.match(CODE_MARKER);
      if (!m) {
        //Ei koodiosaa (esim. 1-instance-no-history): lisäosan teksti on koonnissa sellaisenaan
        for (const part of src.split(MAIN)) assert.ok(dist.includes(part));
        return;
      }
      const head = src.substring(src.indexOf(MAIN) + MAIN.length, m.index + m[0].length);
      const at = dist.indexOf(head);
      assert.ok(at > 0, 'asetusosa sellaisenaan');
      //v11.1: viimeinen rivi on loppumerkki //end (ks. alla)
      const rest = dist.substring(at + head.length).replace(/\n\/\/end$/, '');
      assert.equal(rest.split('\n').filter(l => l).length, 1, 'koodi yhdellä rivillä');
      assert.ok(!/\/\*|(^|[;{}])\/\//.test(rest), 'ei kommentteja');
    });
  }
});

describe('skriptin loppumerkki', () => {
  test('v11.1: jokaisen skriptin viimeinen rivi on //end (myös proxyt), lisäosaversioissa pääskriptin lopussa //end of main', () => {
    const files = ['', 'addons/', 'tools/', 'proxy/'].flatMap(d => fs.readdirSync(path.join(DIST, d)).filter(f => f.endsWith('.js')).map(f => d + f));
    assert.ok(files.length >= 12);
    for (const file of files) {
      const lines = fs.readFileSync(path.join(DIST, file), 'utf8').split('\n');
      assert.equal(lines[lines.length - 1], '//end', file);
      assert.equal(lines.filter(l => l === '//end').length, 1, file);
      assert.equal(lines.filter(l => l === '//end of main').length, file.startsWith('addons/') ? 1 : 0, file);
    }
  });
});

describe('hintaproxyjen tiivistys (v11.1)', () => {
  for (const name of ['nordpool', 'entso', 'energycharts']) {
    test(`proxy-${name}.js: asetukset ohjeineen ennallaan, koodiosa tiivistetty, versio ja koontitunnus luettavissa`, () => {
      const code = fs.readFileSync(path.join(DIST, 'proxy', `proxy-${name}.js`), 'utf8');
      const m = code.match(/^\/\/-{10,}\n\/\/ CODE\n\/\/-{10,}\n/m);
      assert.ok(m, 'CODE-otsikko');
      const head = code.substring(0, m.index);
      const body = code.substring(m.index + m[0].length);
      //Asetukset kommentteineen kuten lähteessä
      assert.match(head, /\/\/ SETTINGS\n/);
      assert.match(head, /area: "",/);
      assert.match(head, /\/\*\*\n {3}\* /);
      //Koodiosa yhdellä rivillä ilman kommentteja, viimeisenä //end
      assert.equal(body.split('\n').length, 2, 'koodi ja //end');
      assert.ok(body.endsWith('\n//end'));
      assert.ok(!/\/\/[^\n]*v11|\/\*\*/.test(body.slice(0, -'//end'.length)), 'ei kommentteja');
      //Node.js-ajo (node-run.js) ja asennus (install.sh) lukevat nämä tiivistetystä koodista
      assert.match(code, /\blet VERSION ?= ?"11\.\d+\.\d+"/);
      assert.match(code, /\bb: ?"[0-9a-f]{7}"/);
      assert.match(code, /AREAS ?= ?",/);
    });
  }
});
