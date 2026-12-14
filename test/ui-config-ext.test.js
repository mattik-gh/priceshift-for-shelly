/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Asetussivun ulkoisten osien (src/statics/tab-config-ext.js) testit: oman hintaproxyn osoite (v11)
 *
 * Sivun koodi ajetaan kevyessä DOM-korvikkeessa kuten ui-config.test.js:ssä.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { uiShared } = require('./sim/ui-shared.js');
const { boot } = require('./helpers');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 'tab-config-ext.js'), 'utf8');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'src', 'statics', 'tab-config.html'), 'utf8');

/**
 * Lataa tiedoston annetulla tilalla
 *
 * @param {object} opts.kvs priceshift-ext-avaimen arvo (undefined = avainta ei ole)
 * @param {string} opts.g maavalinnan arvo
 * @param {number[]} opts.busy r=t-pyyntöjen vastauskoodit järjestyksessä (oletus 204)
 * @param {number} opts.th laitteen värimaailma (yleinen asetus th, oletus 0)
 * @param {object} opts.ls selaimen localStorage-arvot
 * @param {object} opts.c muut yleiset asetukset (siirtomaksut, ks. common)
 */
/** Yleiset asetukset tilassa: siirtomaksujen oletukset (ks. DEF_CFG.COM skriptissä) ja annetut arvot */
const common = (th, c) => Object.assign({ th, tt: 0, wd: 127, ss: 1101, se: 331, ds: 7, de: 22 }, c);

function extPage(opts = {}) {
  const elements = {};
  const listeners = {};
  const calls = [];
  const msgs = [];
  const busy = [...(opts.busy || [])];
  const fetched = [];

  const rows = [];
  const ls = Object.assign({}, opts.ls);
  const el = (id) => elements[id] ?? (elements[id] = {
    id, value: '', innerHTML: '', style: {},
    addEventListener: (type, fn, capture) => { listeners[`${id}:${type}`] = { fn, capture }; },
    //v11: Energy-Chartsin alueen rivi lisätään oman proxyn osoitteen rivin perään (px-r)
    insertAdjacentHTML: (pos, html) => rows.push([id, pos, html]),
    //Värimaailman rivi lisätään siirtomaksujen rivin perään (tt)
    closest: () => ({ insertAdjacentHTML: (pos, html) => rows.push([id, pos, html]) })
  });
  el('g').value = opts.g ?? 'fi';
  //Värimaailman valinnan ensimmäinen vaihtoehto (laitteen oletus): teksti päivitetään laitteen asetuksesta
  el('th').options = [{ textContent: '' }];
  //v11: siirtotuotteen valinta (tt) kuten selaimen valikko: ensimmäinen vaihtoehto on valittuna, ja arvo, jota ei ole
  //vaihtoehdoissa, ei valitse mitään (arvo ""). Vaihtoehdot [arvo, teksti]
  const tt = el('tt');
  const ttOpts = [];
  let ttVal = '';
  const parse = (html) => [...html.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].map(m => [m[1], m[2]]);
  Object.defineProperty(tt, 'innerHTML', {
    get: () => ttOpts.map(([v, x]) => `<option value="${v}">${x}</option>`).join(''),
    set: (html) => { ttOpts.splice(0, ttOpts.length, ...parse(html)); ttVal = ttOpts.length ? ttOpts[0][0] : ''; }
  });
  Object.defineProperty(tt, 'value', {
    get: () => ttVal,
    set: (v) => { ttVal = ttOpts.some(o => o[0] === String(v)) ? String(v) : ''; }
  });
  tt.insertAdjacentHTML = (pos, html) => ttOpts.push(...parse(html));
  tt.opts = ttOpts;

  const context = vm.createContext({
    ...uiShared(opts.lang),
    state: { s: { tr: 0 }, c: common(opts.th ?? 0, opts.c), t: 1793700000 },
    localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); } },
    thSet: () => calls.push('thSet'),
    inst: 0,
    CBS: [],
    SRV: '',
    URLS: '',
    qs: el,
    msg: (text, err) => msgs.push([text, err]),
    updateLoop: () => calls.push('updateLoop'),
    setTimeout: (fn) => setImmediate(fn),
    encodeURIComponent,
    AbortSignal: { timeout: () => null },
    //Selaimen haku proxyn tilaan (kellon tarkistus): opts.proxyT = proxyn kello (s), puuttuu = proxy ei vastaa
    fetch: async (url) => {
      fetched.push(url);
      if (opts.proxyT === undefined) {
        throw new Error('ei yhteyttä');
      }
      return { json: async () => ({ t: opts.proxyT }) };
    },
    getData: async (url) => {
      calls.push(url);
      if (url.includes('KVS.Get')) {
        return opts.kvs === undefined ? { ok: false, code: 404 } : { ok: true, code: 200, data: { value: opts.kvs } };
      }
      if (url.includes('?r=t')) {
        return { code: busy.length ? busy.shift() : 204 };
      }
      return { ok: true, code: url.includes('?r=') ? 204 : 200 };
    }
  });

  vm.runInContext(SRC, context, { filename: 'tab-config-ext.js' });

  const flush = () => new Promise(r => setImmediate(r));

  return {
    el, calls, msgs, context, fetched, rows, ls, listeners,
    flush,
    /** Kenttään kirjoitus ja kentästä poistuminen */
    async blur(value) {
      el('px').value = value;
      calls.length = 0;
      await listeners['px:blur'].fn();
      await flush();
    },
    change(g) {
      el('g').value = g;
      listeners['g:change'].fn();
    },
    /** Tila laitteelta (sivun säännöllinen haku) */
    async update(s, th = 0, c) {
      context.state = { s, c: common(th, c), t: 1793700000 };
      await Promise.all(context.CBS.map(cb => cb()));
    },
    /** Napsautus asetussivulla (kuuntelija on sivun kehyksessä, kaappausvaiheessa) - palauttaa, pysäytettiinkö */
    async click(id) {
      let stopped = false;
      calls.length = 0;
      await listeners['cfg:click'].fn({ target: { id }, stopImmediatePropagation: () => { stopped = true; } });
      return stopped;
    },
    listeners
  };
}

/** KVS.Set-pyynnön arvo sellaisena kuin laite sen saa */
const kvsValue = (call) => decodeURIComponent(call.substring(call.indexOf('&value="') + 8, call.length - 1));

describe('asetussivu: oma hintaproxy (v11)', () => {
  test('HTML: maavalinnassa Oma proxy, osoitekenttä piilossa, tiedosto ladataan tab-config.js:n jälkeen', () => {
    assert.match(HTML, /<option value="px">Oma proxy<\/option>/);
    assert.match(HTML, /<tr id="px-r" style="display:none">/);
    //v11: osoite 64 merkkiä ja avain ?k=... (enintään 32 merkkiä)
    assert.match(HTML, /<input type="text" id="px" maxlength="100"/);
    assert.match(HTML, /reqJs\("tab-config\.js"\)\.onload = \(\) => reqJs\("tab-config-ext\.js"\);/);
  });

  test('tallennettu osoite luetaan kenttään, ja kenttä näkyy vain omalla proxylla', async () => {
    const p = extPage({ kvs: "[1,'http://192.168.1.50/prices']", g: 'px' });
    await p.flush();
    assert.equal(p.el('px').value, 'http://192.168.1.50/prices');
    assert.equal(p.el('px-r').style.display, '');
    p.change('fi');
    assert.equal(p.el('px-r').style.display, 'none');
    p.change('px');
    assert.equal(p.el('px-r').style.display, '');
    //Luetaan vain kerran
    await p.update({ tr: 0 });
    assert.equal(p.calls.filter(c => c.includes('KVS.Get')).length, 1);
  });

  test('avainta ei ole: kenttä tyhjä', async () => {
    const p = extPage();
    await p.flush();
    assert.equal(p.el('px').value, '');
    assert.equal(p.el('px-r').style.display, 'none');
  });

  test('kentästä poistuttaessa kelpaava osoite tarkistetaan laitteella (r=t), tulos tilasta', async () => {
    const p = extPage({ g: 'px' });
    await p.flush();
    await p.blur('  http://192.168.1.50/p?area=SE3&x=1 ');
    assert.equal(p.el('px').value, 'http://192.168.1.50/p?area=SE3&x=1');
    //Ilman avainta k= tyhjänä (tietoisesti ei avainta, ei tallennettua avainta)
    assert.deepEqual(p.calls, ['?r=t&k=&u=http://192.168.1.50/p?area=SE3&x=1', 'updateLoop']);
    assert.equal(p.el('px-h').innerHTML, 'Tarkistetaan...');
    await p.update({ tr: -1 });
    assert.equal(p.el('px-h').innerHTML, 'Tarkistetaan...');
    await p.update({ tr: 96 });
    assert.equal(p.el('px-h').innerHTML, 'OK: 96 hintaa');
    await p.update({ tr: 'Error: -114 (Timed out)' });
    assert.equal(p.el('px-h').innerHTML, 'Virhe: Error: -114 (Timed out)');
    //Sama osoite uudelleen: ei uutta tarkistusta
    await p.blur('http://192.168.1.50/p?area=SE3&x=1');
    assert.deepEqual(p.calls, []);
  });

  test('laite kiireinen (503): tarkistus yritetään uudelleen', async () => {
    const p = extPage({ g: 'px', busy: [503, 503] });
    await p.flush();
    await p.blur('http://192.168.1.50/p');
    assert.equal(p.calls.filter(c => c.startsWith('?r=t')).length, 3);
  });

  test('kelpaamaton osoite: ohje kentän viereen, ei tarkistusta', async () => {
    const p = extPage({ g: 'px' });
    await p.flush();
    for (const u of ['ftp://x', 'http://a b', 'http://x/#a', 'http://x/' + 'a'.repeat(56), '192.168.1.50']) {
      await p.blur(u);
      assert.deepEqual(p.calls, [], u);
      assert.match(p.el('px-h').innerHTML, /^Osoitteen pitää alkaa/, u);
    }
    await p.blur('');
    assert.equal(p.el('px-h').innerHTML, '');
    //Tilan tulos ei näy, kun tarkistusta ei ole
    await p.update({ tr: 96 });
    assert.equal(p.el('px-h').innerHTML, '');
  });

  test('tallennus: oma proxy ilman kelpaavaa osoitetta pysäytetään ennen asetusten tallennusta', async () => {
    const p = extPage({ g: 'px' });
    await p.flush();
    for (const u of ['', 'ftp://x']) {
      p.el('px').value = u;
      assert.equal(await p.click('save'), true, u);
      assert.deepEqual(p.calls, []);
    }
    assert.equal(p.msgs.length, 2);
    assert.equal(p.msgs[0][1], 1);
  });

  test('tallennus: muuttunut osoite kirjoitetaan avaimeen priceshift-ext ja asetukset luetaan uudelleen', async () => {
    const p = extPage({ g: 'px', kvs: "[1,'http://192.168.1.50/old']" });
    await p.flush();
    p.el('px').value = "http://192.168.1.50/p?a='1'";
    assert.equal(await p.click('save'), false);
    assert.equal(p.calls.length, 2);
    assert.ok(p.calls[0].startsWith('/rpc/KVS.Set?key="priceshift-ext"&value="'));
    assert.equal(kvsValue(p.calls[0]), `[1,'http://192.168.1.50/p?a="1"']`);
    assert.equal(p.calls[1], '?r=r&i=0');
    //Ei muutosta -> ei kirjoitusta
    assert.equal(await p.click('save'), false);
    assert.deepEqual(p.calls, []);
  });

  test('valuuttakokeilu: tallennus säilyttää listan lopun (skriptin varakurssi)', async () => {
    const p = extPage({ g: 'px', kvs: "[1,'http://192.168.1.50/old','',11.2,'SEK']" });
    await p.flush();
    p.el('px').value = 'http://192.168.1.50/new';
    assert.equal(await p.click('save'), false);
    assert.equal(kvsValue(p.calls[0]), `[1,'http://192.168.1.50/new','',11.2,'SEK']`);
  });

  test('tallennus: muu maa ei vaadi osoitetta, tyhjennetty osoite tallennetaan', async () => {
    const p = extPage({ g: 'fi', kvs: "[1,'http://192.168.1.50/old']" });
    await p.flush();
    p.el('px').value = '';
    assert.equal(await p.click('save'), false);
    assert.equal(kvsValue(p.calls[0]), "[1,'']");
    //Kelpaamatonta osoitetta ei tallenneta muulla maalla, mutta tallennus ei pysähdy
    p.el('px').value = 'ftp://x';
    assert.equal(await p.click('save'), false);
    assert.deepEqual(p.calls, []);
  });

  test('avain (v11): kirjoitetaan osoitteen perään ?k=..., tallennetaan erikseen ja näytetään tähtinä', async () => {
    const p = extPage({ g: 'px', kvs: "[1,'http://192.168.1.50/prices','abcd-efgh-ijkm']" });
    await p.flush();
    assert.equal(p.el('px').value, 'http://192.168.1.50/prices?k=****', 'avain ei näy');

    //Tarkistus tallennetulla avaimella: k ei lähde selaimesta, laite käyttää tallennettua
    await p.blur('http://192.168.1.50/prices?k=****');
    assert.deepEqual(p.calls, ['?r=t&u=http://192.168.1.50/prices', 'updateLoop']);
    await p.update({ tr: 'Error: 0 () - code 401, length 72' });
    assert.equal(p.el('px-h').innerHTML, 'Virhe: väärä tai puuttuva avain');

    //Uusi avain: tarkistukseen ennen osoitetta (u on kyselyn loppu)
    await p.blur('http://192.168.1.50/prices?k=wxyz-2345-6789');
    assert.deepEqual(p.calls, ['?r=t&k=wxyz-2345-6789&u=http://192.168.1.50/prices', 'updateLoop']);

    //Tähdet muuttamatta, osoite muuttuu: avain säilyy
    p.el('px').value = 'http://192.168.1.51/prices?k=****';
    assert.equal(await p.click('save'), false);
    assert.equal(kvsValue(p.calls[0]), "[1,'http://192.168.1.51/prices','abcd-efgh-ijkm']");
    assert.equal(p.el('px').value, 'http://192.168.1.51/prices?k=****');

    //Uusi avain, muut parametrit säilyvät
    p.el('px').value = 'http://192.168.1.51/p?k=wxyz-2345-6789&area=FI';
    assert.equal(await p.click('save'), false);
    assert.equal(kvsValue(p.calls[0]), "[1,'http://192.168.1.51/p?area=FI','wxyz-2345-6789']");
    assert.equal(p.el('px').value, 'http://192.168.1.51/p?area=FI&k=****');

    //k poistettu: avain poistetaan (tietoisesti ilman avainta)
    p.el('px').value = 'http://192.168.1.51/p?area=FI';
    assert.equal(await p.click('save'), false);
    assert.equal(kvsValue(p.calls[0]), "[1,'http://192.168.1.51/p?area=FI']");
    assert.equal(p.el('px').value, 'http://192.168.1.51/p?area=FI');
  });

  test('avain: isot kirjaimet ovat samat kuin pienet (tallennetaan pieninä)', async () => {
    const p = extPage({ g: 'px' });
    await p.flush();
    await p.blur('http://192.168.1.50/prices?k=ABCD-efgh-23XY');
    assert.deepEqual(p.calls, ['?r=t&k=abcd-efgh-23xy&u=http://192.168.1.50/prices', 'updateLoop']);
    p.el('px').value = 'http://192.168.1.50/prices?k=ABCD-EFGH-23XY';
    assert.equal(await p.click('save'), false);
    assert.equal(kvsValue(p.calls[0]), "[1,'http://192.168.1.50/prices','abcd-efgh-23xy']");
  });

  test('avain: kelpaamaton avain (muoto xxxx-yyyy-zzzz, 0-9 ja a-z) ei mene tarkistukseen eikä tallennukseen', async () => {
    const p = extPage({ g: 'px' });
    await p.flush();
    for (const k of ['ab cd', 'äö', 'a"b', 'abcd-efgh-ijk', 'abcd-efgh-ijkmn', 'abcd_efgh_ijkm', 'abcdefghijkm', 'abcd-efgh-ijkm-x', 'abc.-efgh-ijkm']) {
      await p.blur('http://192.168.1.50/prices?k=' + k);
      assert.deepEqual(p.calls, [], k);
      p.el('px').value = 'http://192.168.1.50/prices?k=' + k;
      assert.equal(await p.click('save'), true, k);
    }
  });

  test('avain päästä päähän: tallennettu arvo -> pääskripti lähettää avaimen otsakkeessa, ei osoitteessa', async () => {
    const p = extPage({ g: 'px' });
    await p.flush();
    p.el('px').value = 'http://192.168.1.50/prices?k=abcd-efgh-ijkm';
    await p.click('save');
    const sim = boot({ start: '2026-10-05T10:00:00', common: { g: 'px' }, kvs: { 'priceshift-ext': kvsValue(p.calls[0]) } });
    assert.match(sim.httpLog[0].url, /^http:\/\/192\.168\.1\.50\/prices\?fields=px&f=p&start=/);
    assert.ok(!sim.httpLog[0].url.includes('abcd'), 'avain ei ole osoitteessa');
    assert.deepEqual(JSON.parse(JSON.stringify(sim.httpLog[0].headers)), { Accept: '*/*', Authorization: 'Bearer abcd-efgh-ijkm' });

    //Käsin KVS:ään isoilla kirjaimilla: lähetetään pienillä. Väärän muotoinen: ei hakua, virhe
    const up = boot({ start: '2026-10-05T10:00:00', common: { g: 'px' }, kvs: { 'priceshift-ext': "[1,'http://192.168.1.50/prices','ABCD-EFGH-IJKM']" } });
    assert.equal(JSON.parse(JSON.stringify(up.httpLog[0].headers)).Authorization, 'Bearer abcd-efgh-ijkm');
    const bad = boot({ start: '2026-10-05T10:00:00', common: { g: 'px' }, kvs: { 'priceshift-ext': "[1,'http://192.168.1.50/prices','abcd efgh ijkm']" } });
    assert.equal(bad.httpLog.length, 0);
    assert.ok(bad.logLines().some(l => l.includes('invalid key of the proxy')));
  });

  test('muut napsautukset eivät tee mitään', async () => {
    const p = extPage({ g: 'px' });
    await p.flush();
    assert.equal(await p.click('fo-1'), false);
    assert.deepEqual(p.calls, []);
  });

  test('tallennettu arvo kelpaa skriptille sellaisenaan (päästä päähän simulaattorissa)', async () => {
    const p = extPage({ g: 'px' });
    await p.flush();
    p.el('px').value = 'http://192.168.1.50/prices?area=SE3';
    await p.click('save');
    const value = kvsValue(p.calls[0]);
    const sim = boot({ start: '2026-10-05T10:00:00', common: { g: 'px' }, kvs: { 'priceshift-ext': value } });
    assert.match(sim.httpLog[0].url, /^http:\/\/192\.168\.1\.50\/prices\?area=SE3&fields=px&f=p&start=/);
    assert.equal(sim.rows(0).length, 24);
  });

  test('kellojen ero (s.pd) yli 10 min -> varoitus omalla proxylla, muuten ei', async () => {
    const p = extPage({ g: 'px', kvs: "[1,'http://192.168.1.50/prices']" });
    await p.flush();
    await p.update({ tr: 0, pd: 47 * 60 });
    assert.equal(p.el('px-c').innerHTML, 'Proxyn kello eroaa tästä laitteesta 47 min');
    await p.update({ tr: 0, pd: -3600 });
    assert.equal(p.el('px-c').innerHTML, 'Proxyn kello eroaa tästä laitteesta -60 min');
    await p.update({ tr: 0, pd: 600 });
    assert.equal(p.el('px-c').innerHTML, '');
    await p.update({ tr: 0, pd: 0 });
    assert.equal(p.el('px-c').innerHTML, '');
    //Muu maa: ei varoitusta
    p.change('fi');
    await p.update({ tr: 0, pd: 47 * 60 });
    assert.equal(p.el('px-c').innerHTML, '');
    assert.deepEqual(p.fetched, [], 'selain ei hae proxylta suoraan');
  });
});

describe('asetussivu: värimaailma (v11)', () => {
  test('rivi siirtomaksujen perään: valinta (laitteen oletus ja kolme värimaailmaa) ja rasti "tee laitteen oletukseksi"', async () => {
    const p = extPage();
    await p.flush();
    //v11: kaksi riviä: värimaailma ja Energy-Chartsin alue
    assert.equal(p.rows.length, 2);
    const [id, pos, html] = p.rows.find(r => r[0] === 'tt');
    assert.deepEqual([id, pos], ['tt', 'afterend']);
    assert.match(html, /<select id="th"><option value="">Laitteen oletus<\/option><option value="0">Vihreä<\/option><option value="4">Hiekka<\/option><option value="3">Vaalea<\/option><option value="1">Tumma<\/option><option value="2">Automaattinen<\/option><\/select>/);
    assert.match(html, /<label class="fx"><input type="checkbox" id="thd"> tee laitteen oletukseksi<\/label>/);
    assert.match(extPage({ lang: 'en' }).rows.find(r => r[0] === 'tt')[2], /<option value="1">Dark<\/option>/);
  });

  test('laitteen oletus näkyy ensimmäisessä vaihtoehdossa, ja se päivittyy laitteen mukaan', async () => {
    const p = extPage({ th: 2 });
    await p.flush();
    assert.equal(p.el('th').options[0].textContent, 'Laitteen oletus (Automaattinen)');
    await p.update({ tr: 0 }, 1);
    assert.equal(p.el('th').options[0].textContent, 'Laitteen oletus (Tumma)');
    await p.update({ tr: 0 }, 3);
    assert.equal(p.el('th').options[0].textContent, 'Laitteen oletus (Vaalea)');
    await p.update({ tr: 0 }, 4);
    assert.equal(p.el('th').options[0].textContent, 'Laitteen oletus (Hiekka)');
  });

  test('valinta tallentuu selaimeen heti, rasti käytettävissä vain omalla valinnalla', async () => {
    const p = extPage({ th: 0 });
    await p.flush();
    assert.equal(p.el('th').value, '');
    assert.equal(p.el('thd').disabled, true);
    p.el('th').value = '1';
    p.listeners['th:change'].fn();
    assert.equal(p.ls.th, '1');
    assert.ok(p.calls.includes('thSet'));
    assert.equal(p.el('thd').disabled, false);
    p.el('thd').checked = true;
    p.el('th').value = '';
    p.listeners['th:change'].fn();
    assert.equal(p.ls.th, '');
    assert.deepEqual([p.el('thd').disabled, p.el('thd').checked], [true, false], 'laitteen oletus: rasti pois');
    //Sivun avaus: selaimen oma valinta näkyy
    const q = extPage({ ls: { th: '2' } });
    assert.deepEqual([q.el('th').value, q.el('thd').disabled], ['2', false]);
  });

  test('tallennus rastilla: valinta laitteen oletukseksi, ja selain seuraa taas laitetta; ilman rastia laite ennallaan', async () => {
    const p = extPage({ th: 0, ls: { th: '1' } });
    await p.flush();
    await p.click('save');
    assert.equal(p.context.state.c.th, 0, 'ei rastia: laitteen asetus ennallaan');
    assert.equal(p.ls.th, '1');
    p.el('thd').checked = true;
    await p.click('other');
    assert.equal(p.context.state.c.th, 0, 'muu napsautus ei tallenna');
    await p.click('save');
    assert.equal(p.context.state.c.th, 1, 'tallennetaan muiden asetusten mukana');
    assert.equal(p.ls.th, '', 'selain seuraa laitteen oletusta (sama väri)');
    assert.deepEqual([p.el('th').value, p.el('thd').checked], ['', false]);
  });
});

describe('asetussivu: hintalähde ja alue (v11)', () => {
  /** Alueen valinnan vaihtoehdot */
  const opts = (p) => [...p.el('eca').innerHTML.matchAll(/<option(?: value="")?>([^<]*)<\/option>/g)].map(m => m[1]);
  /** Sivu, jonka asetuksissa on hintalähde g (tab-config.js täyttää valinnan: arvo, jota ei ole vaihtoehdoissa, jää tyhjäksi) */
  const page = async (g) => {
    const p = extPage({ g: ['fi', 'px'].includes(g) ? g : '' });
    p.context.state.c.g = g;
    await Promise.all(p.context.CBS.map(cb => cb()));
    return p;
  };

  test('alueen rivi oman proxyn osoitteen perään, näkyy Eleringillä ja Energy-Chartsilla, ei omalla proxylla', async () => {
    const p = await page('fi');
    const [, pos, html] = p.rows.find(r => r[0] === 'px-r');
    assert.equal(pos, 'afterend');
    assert.equal(html, '<tr id="ec-r" style="display:none"><td>Alue</td><td><select id="eca"></select></td></tr>');
    assert.match(extPage({ lang: 'en' }).rows.find(r => r[0] === 'px-r')[2], /<td>Area<\/td>/);
    assert.equal(p.el('ec-r').style.display, '');
    p.change('px');
    assert.equal(p.el('ec-r').style.display, 'none');
    assert.equal(p.el('px-r').style.display, '');
  });

  test('Elering: alueet FI, EE, LV ja LT ilman tyhjää, tallennettava arvo maa pienillä kirjaimilla kuten ennen', async () => {
    const p = await page('fi');
    assert.deepEqual(opts(p), ['FI', 'EE', 'LV', 'LT']);
    assert.deepEqual([p.el('g').value, p.el('eca').value], ['fi', 'FI']);
    p.el('eca').value = 'LV';
    p.listeners['eca:change'].fn();
    assert.deepEqual([p.el('g').value, p.el('el').value], ['lv', 'lv']);
  });

  test('tallennettu Elering-maa ee, lv tai lt: valinta Elering ja alue asetuksesta', async () => {
    for (const g of ['ee', 'lv', 'lt']) {
      const p = await page(g);
      assert.deepEqual([p.el('g').value, p.el('el').value, p.el('eca').value], [g, g, g.toUpperCase()], g);
    }
  });

  test('Energy-Charts: 40 aluetta ja tyhjä, tallennettu alue asetuksesta', async () => {
    const p = await page('ec:SE3');
    assert.equal(opts(p).length, 41);
    assert.deepEqual(opts(p).slice(0, 6), ['-', 'FI', 'EE', 'LV', 'LT', 'SE1'].map(x => x === '-' ? '-' : x));
    assert.equal(opts(p).at(-1), 'IT-CALA');
    assert.deepEqual([p.el('g').value, p.el('ec').value, p.el('eca').value], ['ec:SE3', 'ec:SE3', 'SE3']);
    p.el('eca').value = 'IT-NORD';
    p.listeners['eca:change'].fn();
    assert.deepEqual([p.el('g').value, p.el('ec').value], ['ec:IT-NORD', 'ec:IT-NORD']);
  });

  test('lähteen vaihto säilyttää alueen, jos uudella lähteellä on se', async () => {
    const p = await page('ee');
    p.change('ec:');
    assert.deepEqual([p.el('g').value, p.el('eca').value], ['ec:EE', 'EE'], 'Elering EE -> Energy-Charts EE');
    p.el('eca').value = 'SE3';
    p.listeners['eca:change'].fn();
    p.change('fi');
    assert.deepEqual([p.el('g').value, p.el('eca').value], ['fi', 'FI'], 'Energy-Charts SE3 -> Elering FI (SE3 ei Eleringillä)');
    p.change('ec:');
    assert.deepEqual([p.el('g').value, p.el('eca').value], ['ec:FI', 'FI']);
    p.change('px');
    assert.equal(p.el('g').value, 'px');
  });

  test('tallennettu kelpaamaton arvo (esim. se): valinta jää tyhjäksi eikä sitä muuteta', async () => {
    const p = await page('se');
    assert.equal(p.el('g').value, '');
  });

  test('tallennus: Energy-Charts ilman aluetta pysäytetään, alueen kanssa ei', async () => {
    const p = extPage();
    await p.flush();
    p.el('g').value = 'ec:';
    assert.equal(await p.click('save'), true);
    assert.deepEqual(p.msgs.at(-1), ['Valitse Energy-Chartsin alue', 1]);
    p.el('g').value = 'ec:SE3';
    assert.equal(await p.click('save'), false);
  });
});

//v11: palautelinkki asetussivun lopussa (tab-config.html): englanniksi englanninkielinen README. Osoite asetetaan sivun
//avautuessa eikä napsautuksessa, jotta se on oikea myös näytettäessä, kopioitaessa ja keskinapilla avattaessa
describe('asetussivu: palautelinkki', () => {
  test('HTML: linkki README:n Palaute-osioon, napsautus vie tämän välilehden laitteen tietoihin (?info)', () => {
    assert.match(HTML, /<a id="fb" href="https:\/\/github\.com\/mattik-gh\/priceshift-for-shelly\/blob\/main\/README\.fi\.md#palaute" target="_blank" onclick="setTimeout\(\(\)=>location='\?info',99\)">/);
    assert.doesNotMatch(HTML, /onclick="[^"]*LANG/, 'kieli ei ratkea vasta napsautuksessa');
  });

  test('suomeksi osoite on suomenkielinen README, englanniksi englanninkielinen heti sivun avautuessa', async () => {
    const fi = extPage();
    await fi.flush();
    assert.equal(fi.el('fb').href, undefined, 'suomeksi HTML:n osoite jää ennalleen');
    const en = extPage({ lang: 'en' });
    await en.flush();
    assert.equal(en.el('fb').href, 'https://github.com/mattik-gh/priceshift-for-shelly#feedback');
  });
});

describe('asetussivu: siirtotuote, valmiit tariffit ja päivämaksun viikonpäivät (v11)', () => {
  //tab-config.js täyttää valinnan arvolla tt * 256 + wd (ks. ui-config.test.js), joka ei ole vaihtoehto: tämä tiedosto
  //valitsee asetuksia vastaavan valmiin tariffin tai etäasetuksen. Vaihtoehdon arvo on k * 512 + tt * 256 + wd
  const filled = async (c, lang) => {
    const p = extPage({ c, lang });
    await p.flush();
    const st = common(0, c);
    p.el('tt').value = st.tt * 256 + st.wd;
    await p.update({ tr: 0 }, 0, c);
    return p;
  };
  const times = (p) => [p.el('tt-d').innerHTML, p.el('tt-n').innerHTML];
  const select = (p, v) => {
    p.el('tt').value = String(v);
    p.listeners['tt:change'].fn();
  };
  /** Tallennus: tämän tiedoston osuus (tunnit ja kausi tilaan) ja tab-config.js:n osuus (tt ja wd arvosta) */
  const save = async (p) => {
    await p.click('save');
    const c = p.context.state.c;
    const v = Number(p.el('tt').value);
    return { tt: v >> 8 & 1, wd: v & 255, ds: c.ds, de: c.de, ss: c.ss, se: c.se };
  };
  const OPTS = [
    ['639', 'Aikasiirto, joka päivä 06-22'], ['1151', 'Aikasiirto, joka päivä 07-22'], ['1598', 'Aikasiirto, ma-pe 06-22'], ['2110', 'Aikasiirto, ma-pe 07-22'], ['2622', 'Aikasiirto, ma-pe 07-23'],
    ['3262', 'Aikasiirto, ma-pe 07-23 talviaika'], ['3902', 'Kausisiirto, ma-pe 06-22'], ['4478', 'Kausisiirto, ma-la 07-22']
  ];

  test('vaihtoehdot: valmiit tariffit 1-8 tunteineen (samat kuin siirtomaksuskriptissä)', async () => {
    const p = await filled({});
    assert.deepEqual(p.el('tt').opts, OPTS);
    //Samat tariffit kuin siirtomaksuskriptin TARIFFS (1-8, 0 on varattu)
    const fees = fs.readFileSync(path.join(__dirname, '..', 'src', 'after-build', 'priceshift-kvs-transfer-fees.js'), 'utf8');
    const tariffs = JSON.parse(fees.match(/let TARIFFS = (\[[\s\S]*?\]);/)[1]);
    const tt = JSON.parse(SRC.match(/let TT = (\[[^;]*\]);/)[1]);
    assert.deepEqual(tt, tariffs.slice(1, 9));
  });

  test('asetuksia vastaava tariffi valitaan, kellonajat ja kausi kuvauksessa', async () => {
    const cases = [
      [{}, '1151', ['(joka päivä 07-22)', '(joka päivä 22-07)']],
      [{ ds: 6 }, '639', ['(joka päivä 06-22)', '(joka päivä 22-06)']],
      [{ wd: 62, ds: 6 }, '1598', ['(ma-pe 06-22)', '(muu aika)']],
      [{ wd: 62 }, '2110', ['(ma-pe 07-22)', '(muu aika)']],
      [{ wd: 62, de: 23 }, '2622', ['(ma-pe 07-23)', '(muu aika)']],
      [{ wd: 190, de: 23 }, '3262', ['(ma-pe 07-23, kesäaikana 08-24)', '(muu aika)']],
      [{ tt: 1, wd: 62, ds: 6 }, '3902', ['(1.11. - 31.3. ma-pe 06-22)', '(muu aika)']],
      [{ tt: 1, wd: 126 }, '4478', ['(1.11. - 31.3. ma-la 07-22)', '(muu aika)']]
    ];
    for (const [c, v, t] of cases) {
      const p = await filled(c);
      assert.equal(p.el('tt').value, v, JSON.stringify(c));
      assert.equal(p.el('tt').opts.length, 8, 'ei etäasetuksen vaihtoehtoa');
      assert.deepEqual(times(p), t, JSON.stringify(c));
    }
  });

  test('muut päivät, tunnit tai kausi: "Muu (etäasetus)" omin arvoin, lisätään vain kerran', async () => {
    const cases = [
      [{ ds: 6, de: 18 }, ['(joka päivä 06-18)', '(joka päivä 18-06)']],
      [{ wd: 62, ds: 8 }, ['(ma-pe 08-22)', '(muu aika)']],
      [{ tt: 1, wd: 126, ss: 1010, se: 215, ds: 9, de: 14 }, ['(10.10. - 15.2. ma-la 09-14)', '(muu aika)']],
      [{ tt: 1, wd: 42 }, ['(1.11. - 31.3. ma, ke, pe 07-22)', '(muu aika)']],
      [{ wd: 126 }, ['(ma-la 07-22)', '(muu aika)']]
    ];
    for (const [c, t] of cases) {
      const p = await filled(c);
      const st = common(0, c);
      const v = String(99 * 512 + st.tt * 256 + st.wd);
      assert.equal(p.el('tt').value, v, JSON.stringify(c));
      assert.deepEqual(p.el('tt').opts[8], [v, 'Muu (etäasetus)']);
      assert.deepEqual(times(p), t, JSON.stringify(c));
      await p.update({ tr: 0 }, 0, c);
      assert.equal(p.el('tt').opts.length, 9, 'lisätään vain kerran');
    }
  });

  test('valinnan vaihto: kuvaus tariffin tunneista ja kaudesta jo ennen tallennusta', async () => {
    const p = await filled({ ss: 1115, se: 315, ds: 6, de: 21 });
    select(p, 4478);
    assert.deepEqual(times(p), ['(1.11. - 31.3. ma-la 07-22)', '(muu aika)']);
    select(p, 2622);
    assert.deepEqual(times(p), ['(ma-pe 07-23)', '(muu aika)']);
    select(p, 1151);
    assert.deepEqual(times(p), ['(joka päivä 07-22)', '(joka päivä 22-07)']);
    //Etäasetus näyttää omat kellonaikansa ja kautensa
    select(p, p.el('tt').opts[8][0]);
    assert.deepEqual(times(p), ['(joka päivä 06-21)', '(joka päivä 21-06)']);
  });

  test('tallennus: valmis tariffi asettaa päivät, tunnit ja kauden; etäasetus säilyttää omansa', async () => {
    let p = await filled({ ss: 1015, se: 415, ds: 9, de: 14 });
    select(p, 3902);
    assert.deepEqual(await save(p), { tt: 1, wd: 62, ds: 6, de: 22, ss: 1101, se: 331 });

    p = await filled({ ss: 1015, se: 415, ds: 9, de: 14 });
    select(p, 3262);
    //Aikasiirrossa kausi ei ole käytössä, eikä sitä muuteta
    assert.deepEqual(await save(p), { tt: 0, wd: 190, ds: 7, de: 23, ss: 1015, se: 415 });

    p = await filled({ tt: 1, wd: 42, ss: 1015, se: 415, ds: 9, de: 14 });
    assert.deepEqual(await save(p), { tt: 1, wd: 42, ds: 9, de: 14, ss: 1015, se: 415 }, 'etäasetus ennallaan');
  });

  test('etäasetus -> valmis tariffi ja tallennus -> etäasetus uudelleen samalla sivulatauksella', async () => {
    const c = { wd: 190, ds: 6, de: 23 };
    const p = await filled(c);
    const muu = p.el('tt').value;
    assert.equal(muu, String(99 * 512 + 190));
    select(p, 1151);
    assert.deepEqual(await save(p), { tt: 0, wd: 127, ds: 7, de: 22, ss: 1101, se: 331 });
    //tab-config.js täyttää lomakkeen uudelleen tallennetuilla asetuksilla
    p.el('tt').value = 127;
    await p.update({ tr: 0 }, 0, { wd: 127 });
    assert.equal(p.el('tt').value, '1151');
    assert.deepEqual(p.el('tt').opts.slice(8), [[muu, 'Muu (etäasetus)']], 'etäasetus jää listaan');
    //Etäasetus uudelleen: päivät palaavat, tunnit jäävät tallennetuiksi (etäasetus ei tallenna tunteja)
    select(p, muu);
    assert.deepEqual(await save(p), { tt: 0, wd: 190, ds: 7, de: 22, ss: 1101, se: 331 });
  });

  test('tab-config.js täyttää valinnan ennen tämän tiedoston latausta (ei vielä vaihtoehtoja): valinta laitteen asetuksista', async () => {
    //Löytyi laitteelta (Shelly 1 Gen4, 27.11.2026): vaihtoehtojen lisäys valitsi ensimmäisen. Täyttöä ei tehdä latauksen jälkeen
    for (const [c, want, count] of [[{ wd: 62, ds: 6 }, '1598', 8], [{ tt: 1, wd: 126 }, '4478', 8], [{ wd: 190, de: 23 }, '3262', 8], [{ wd: 42 }, String(99 * 512 + 42), 9], [{}, '1151', 8]]) {
      const p = extPage({ c });
      await p.flush();
      assert.equal(p.el('tt').value, want, JSON.stringify(c));
      assert.equal(p.el('tt').opts.length, count, JSON.stringify(c));
      await p.update({ tr: 0 }, 0, c);
      assert.equal(p.el('tt').value, want);
      assert.equal(p.el('tt').opts.length, count);
    }
  });

  test('päivät tekstinä: peräkkäiset päivät väliksi maanantaista sunnuntaihin, ei päiviä "-"', async () => {
    const day = async (wd) => times(await filled({ wd }))[0].replace(/^\((.*) 07-22(, kesäaikana 08-23)?\)$/, '$1');
    assert.equal(await day(1), 'su');
    assert.equal(await day(32 + 64 + 1), 'pe-su');
    assert.equal(await day(2 + 4 + 16 + 64 + 1), 'ma-ti, to, la-su');
    assert.equal(await day(4 + 8), 'ti-ke');
    assert.equal(await day(0), '-');
    //Bitti 7 (talviajan tunnit) ei vaikuta päiviin
    assert.equal(await day(128 + 127), 'joka päivä');
    assert.equal(await day(128 + 62), 'ma-pe');
  });

  test('muiden päivien omat maksut näkyvät, kun ne on asetettu ja muita päiviä on', async () => {
    assert.deepEqual(times(await filled({ wd: 62, ds: 6, dw: 2, nw: 0.5 })), ['(ma-pe 06-22)', '(muu aika)<br>Muut päivät (la-su): päivä 2 c/kWh, muu 0.5 c/kWh']);
    assert.deepEqual(times(await filled({ tt: 1, wd: 126, dw: 3.1, nw: 2 })), ['(1.11. - 31.3. ma-la 07-22)', '(muu aika)<br>Muut päivät (su): päivä 3.1 c/kWh, muu 2 c/kWh']);
    assert.deepEqual(times(await filled({ wd: 2 + 8 + 32, dw: 1, nw: 0 })), ['(ma, ke, pe 07-22)', '(muu aika)<br>Muut päivät (ti, to, la-su): päivä 1 c/kWh, muu 0 c/kWh']);
    assert.deepEqual(times(await filled({ wd: 62, ds: 6, dw: null, nw: null })), ['(ma-pe 06-22)', '(muu aika)'], 'ei asetettu');
    assert.deepEqual(times(await filled({ dw: 2, nw: 0.5 })), ['(joka päivä 07-22)', '(joka päivä 22-07)'], 'ei muita päiviä');
    assert.deepEqual(times(await filled({ wd: 62, ds: 6, dw: 2, nw: 0.5 }, 'en')), ['(Mon-Fri 06-22)', '(other times)<br>Other days (Sat-Sun): day 2 c/kWh, other 0.5 c/kWh']);
  });

  test('englanniksi', async () => {
    const p = await filled({ tt: 1, wd: 62, ds: 6 }, 'en');
    assert.deepEqual(p.el('tt').opts.map(o => o[1]), ['Time-of-day transfer, every day 06-22', 'Time-of-day transfer, every day 07-22', 'Time-of-day transfer, Mon-Fri 06-22', 'Time-of-day transfer, Mon-Fri 07-22',
      'Time-of-day transfer, Mon-Fri 07-23', 'Time-of-day transfer, Mon-Fri 07-23 winter time', 'Seasonal transfer, Mon-Fri 06-22', 'Seasonal transfer, Mon-Sat 07-22']);
    assert.deepEqual(times(p), ['(1.11. - 31.3. Mon-Fri 06-22)', '(other times)']);
    assert.deepEqual(times(await filled({}, 'en')), ['(every day 07-22)', '(every day 22-07)']);
    assert.deepEqual(times(await filled({ wd: 190, de: 23 }, 'en')), ['(Mon-Fri 07-23, in summer time 08-24)', '(other times)']);
    assert.equal((await filled({ wd: 42 }, 'en')).el('tt').opts[8][1], 'Other (remote setting)');
  });
});
