/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Valuutta (kokeilu, haara currency): valuutan vaihto asetussivulla muuntaa lomakkeen siirtomaksut ja hintarajat
 * uuteen valuuttaan päivän kurssilla, joten ohjaus ei muutu tallennettaessa (index.html: curOpt, curChg, lc).
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { currency } = require('./sim/ui-shared');

/** EKP-kurssit testiin (1 EUR = x) */
const RATES = { SEK: 11.2, NOK: 11.8, HUF: 400 };

function page(values, rates = RATES) {
  const els = {};
  for (const [id, value] of Object.entries(values)) {
    els[id] = { value: String(value) };
  }
  const urls = [];
  const units = [{ innerHTML: 'c/kWh', closest: () => true }, { innerHTML: 'c/kWh', closest: () => true }];
  //Yksikkö tilasivulla (ei asetussivun sisällä)
  const status = [{ innerHTML: 'c/kWh', closest: () => null }];
  const fxr = { innerHTML: '' };
  const sel = { dataset: {}, value: '', insertAdjacentHTML: () => { } };
  const msgs = [];
  const fn = currency({
    document: { querySelector: (s) => s == '#cur' ? sel : s == '#fxr' ? fxr : els[s.slice(1)], querySelectorAll: (s) => s == '#cfg .cu' ? units : s == '.cu' ? units.concat(status) : [] },
    n: (v) => Number(String(v).replace(',', '.')),
    msg: (text, err) => msgs.push([text, err]),
    fetch: async (url) => {
      urls.push(url);
      if (!rates) {
        throw new Error('verkkovirhe');
      }
      const to = new URL(url).searchParams.get('to').split(',');
      return { json: async () => ({ rates: Object.fromEntries(to.map(c => [c, rates[c]])) }) };
    }
  });
  return { els, urls, msgs, sel, units, status, fxr, ...fn };
}

const FORM = { 'day': 5, 'night': 2.5, 'm1-lim': 10, 'm2-lim': -999, 'm2-m': 'avg' };

describe('valuutan vaihto asetussivulla (kokeilu)', () => {
  test('euro -> SEK: arvot kerrotaan kurssilla, avg ja käyttämättömät rajat (-999, 999) säilyvät', async () => {
    const p = page(FORM);
    p.curOpt(p.sel, '');
    p.sel.value = 'SEK';
    await p.curChg(p.sel);
    assert.deepEqual(Object.values(p.els).map(e => String(e.value)), ['56', '28', '112', '-999', 'avg']);
    assert.equal(p.sel.dataset.c, 'SEK');
    assert.match(p.urls[0], /to=SEK$/);
  });

  test('SEK -> euro: arvot jaetaan nykyisellä kurssilla (yksi haku, euron kurssi on 1)', async () => {
    const p = page({ ...FORM, 'day': 56, 'night': 28 });
    p.curOpt(p.sel, 'SEK');
    p.sel.value = '';
    await p.curChg(p.sel);
    assert.deepEqual([p.els.day.value, p.els.night.value].map(String), ['5', '2.5']);
    assert.match(p.urls[0], /to=SEK$/);
  });

  test('SEK -> NOK: molempien kurssit samalla haulla, arvo euron kautta', async () => {
    const p = page({ ...FORM, 'day': 56 });
    p.curOpt(p.sel, 'SEK');
    p.sel.value = 'NOK';
    await p.curChg(p.sel);
    assert.equal(String(p.els.day.value), '59');
    assert.match(p.urls[0], /to=SEK,NOK$/);
  });

  test('lomakkeen ulkopuoliset arvot (muiden päivien maksut) muunnetaan tallennettaessa samalla kertoimella', async () => {
    const p = page(FORM);
    p.curOpt(p.sel, '');
    assert.equal(p.lc(2), 2);
    p.sel.value = 'SEK';
    await p.curChg(p.sel);
    assert.equal(p.lc(2), 22.4);
    assert.equal(p.lc(null), null);
    assert.equal(p.lc('avg'), 'avg');
    //Lomake täytetään uudelleen tallennetuilla asetuksilla -> kerroin nollautuu
    p.curOpt(p.sel, 'SEK');
    assert.equal(p.lc(2), 2);
  });

  test('suuret arvot (HUF) muunnetaan molempiin suuntiin, vain täsmälleen -999 ja 999 jäävät ennalleen', async () => {
    const p = page({ 'day': 5, 'night': 2.5, 'm1-lim': -3, 'm2-lim': -999, 'm2-m': 999 });
    p.curOpt(p.sel, '');
    p.sel.value = 'HUF';
    await p.curChg(p.sel);
    assert.deepEqual(Object.values(p.els).map(e => String(e.value)), ['2000', '1000', '-1200', '-999', '999']);
    p.sel.value = 'SEK';
    await p.curChg(p.sel);
    assert.deepEqual(Object.values(p.els).map(e => String(e.value)), ['56', '28', '-33.6', '-999', '999']);
    assert.equal(p.lc(1500), Math.round(1500 * 11.2 * 100) / 100, 'yli 999 muunnetaan myös tallennettaessa');
    assert.equal(p.lc(999), 999);
  });

  test('9999 ja 99999 ovat käyttämättömiä rajoja kuten 999 (tallennetaan 999), eikä niitä muunneta', async () => {
    const p = page({ 'day': 5, 'night': 2.5, 'm1-lim': 10, 'm2-lim': -9999, 'm2-m': 99999 });
    assert.deepEqual([p.nines(9999, 1), p.nines(99999, 1), p.nines(-9999, -1), p.nines(-99999, -1)], [999, 999, -999, -999]);
    assert.deepEqual([p.nines(1500, 1), p.nines(-1200, -1), p.nines(9999, -1), p.nines('avg', 1)], [1500, -1200, 9999, 'avg']);
    p.curOpt(p.sel, '');
    p.sel.value = 'SEK';
    await p.curChg(p.sel);
    assert.deepEqual([p.els['m2-lim'].value, p.els['m2-m'].value], ['-9999', '99999']);
  });

  test('asetussivun yksikkö vaihtuu heti valuuttaa vaihdettaessa', async () => {
    const p = page(FORM);
    p.curOpt(p.sel, '');
    p.sel.value = 'SEK';
    await p.curChg(p.sel);
    assert.deepEqual(p.units.map(u => u.innerHTML), ['öre/kWh', 'öre/kWh']);
    p.sel.value = '';
    await p.curChg(p.sel);
    assert.deepEqual(p.units.map(u => u.innerHTML), ['c/kWh', 'c/kWh']);
  });

  test('tilan päivitys ei palauta asetussivun yksikköä ennen tallennusta, tilasivu näyttää tallennetun valuutan', async () => {
    const p = page(FORM);
    p.curOpt(p.sel, '');
    p.sel.value = 'SEK';
    await p.curChg(p.sel);
    p.curSet({ c: { cur: 'EUR' }, s: { fx: 0 } });
    assert.deepEqual(p.units.map(u => u.innerHTML), ['öre/kWh', 'öre/kWh']);
    assert.equal(p.status[0].innerHTML, 'c/kWh');
    //Tallennuksen jälkeen lomake täytetään tallennetulla valuutalla
    p.curOpt(p.sel, 'SEK');
    p.curSet({ c: { cur: 'SEK' }, s: { fx: 11.2 } });
    assert.deepEqual(p.units.concat(p.status).map(u => u.innerHTML), ['öre/kWh', 'öre/kWh', 'öre/kWh']);
  });

  test('tallennuksen jälkeinen uudelleenluku kertoo uuden valuutan kurssin (fx), muuten ei mitään', async () => {
    const p = page(FORM);
    p.curOpt(p.sel, '');
    assert.equal(p.curQ(), '');
    p.sel.value = 'SEK';
    await p.curChg(p.sel);
    assert.equal(p.curQ(), '&fx=11.2');
    p.sel.value = '';
    await p.curChg(p.sel);
    assert.equal(p.curQ(), '', 'takaisin tallennettuun valuuttaan');
  });

  test('tilasivu: valuutta ilman kurssia -> ei hintoja (maksuja ei ole vielä muunnettu)', () => {
    const p = page(FORM);
    const st = { c: { cur: 'SEK' }, s: { fx: 0 }, p: ['abc', 'def'] };
    p.curSet(st);
    assert.deepEqual(st.p, ['', '']);
    const ok = { c: { cur: 'SEK' }, s: { fx: 11.2 }, p: ['abc', 'def'] };
    p.curSet(ok);
    assert.deepEqual(ok.p, ['abc', 'def']);
  });

  test('kurssi näkyy valinnan perässä: tallennetun valuutan kurssi laitteelta, vaihdetun asetussivun hakema', async () => {
    const p = page(FORM);
    p.curOpt(p.sel, 'SEK');
    p.curSet({ c: { cur: 'SEK' }, s: { fx: 0 } });
    assert.equal(p.fxr.innerHTML, 'kurssia haetaan');
    p.curSet({ c: { cur: 'SEK' }, s: { fx: 11.243 } });
    assert.equal(p.fxr.innerHTML, '1 EUR = 11.243 SEK');
    p.sel.value = 'NOK';
    await p.curChg(p.sel);
    assert.equal(p.fxr.innerHTML, '1 EUR = 11.8 NOK');
    p.curSet({ c: { cur: 'SEK' }, s: { fx: 11.243 } });
    assert.equal(p.fxr.innerHTML, '1 EUR = 11.8 NOK', 'tilan päivitys ei vaihda tallentamattoman valuutan kurssia');
    p.sel.value = '';
    await p.curChg(p.sel);
    assert.equal(p.fxr.innerHTML, '', 'euro: ei kurssia');
  });

  test('kurssia ei saada: valinta palautuu ja arvot säilyvät, käyttäjä saa ilmoituksen', async () => {
    const p = page(FORM, null);
    p.curOpt(p.sel, '');
    p.sel.value = 'SEK';
    await p.curChg(p.sel);
    assert.equal(p.sel.value, '');
    assert.equal(p.els.day.value, '5');
    assert.deepEqual(p.msgs, [['Valuuttakurssia ei saatu', true]]);
  });
});
