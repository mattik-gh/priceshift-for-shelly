/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * ENTSO-E Transparency Platformin hintavastausten (documentType A44, Energy Prices [12.1.D]) muodostus
 * proxyskriptin testeihin.
 *
 * Rakenne kuten oikeassa vastauksessa (tarkistettu 3.11.2026, alueet FI, SE1-SE4, NO1-NO5, DK1, DK2, DE-LU, NL, BE,
 * FR, AT, PL, EE, LV, LT): Publication_MarketDocument, jokaiselle toimituspäivälle (CET) oma TimeSeries ja siinä yksi
 * Period. Pisteet tiivistetty (curveType A03): piste jätetään pois, jos hinta on sama kuin edellisessä.
 * Sisennykset ja rivinvaihdot kuten oikeassa vastauksessa (noin 15 kt päivältä).
 *
 * "Ei dataa", väärä avain ym.: Acknowledgement_MarketDocument (Reason: code 999 ja teksti).
 */
const { dayStart, nextDate, defaultPrice } = require('./nordpool');

/** Aika ENTSO-E:n muodossa 2026-11-02T23:00Z */
const iso = (ts) => new Date(ts * 1000).toISOString().substring(0, 16) + 'Z';

/** Aika pyynnön muodosta 202611022300 (UTC) */
const fromParam = (s) => Date.UTC(+s.substring(0, 4), +s.substring(4, 6) - 1, +s.substring(6, 8), +s.substring(8, 10), +s.substring(10, 12)) / 1000;

/** CET-päivä tekstinä annetulle hetkelle */
const cetDate = (ts) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date(ts * 1000));

/**
 * Yhden toimituspäivän aikasarja
 *
 * @param {string} date toimituspäivä (CET)
 * @param {string} eic alueen EIC-koodi
 * @param {object} s sarjan tiedot: mrid, seq (sarjanumero, oletus ei), currency (EUR), sl (900), price (EUR/MWh hetkestä),
 *   compress (true = A03, puuttuvat pisteet = sama hinta), points (pisteet sellaisenaan [[position, hinta]], testit),
 *   contract (sopimustyyppi, oletus A01 = day-ahead; A07 = päivänsisäinen huutokauppa kuten Espanjalla)
 */
function series(date, eic, s = {}) {
  const start = dayStart(date, 'Europe/Berlin');
  const end = dayStart(nextDate(date), 'Europe/Berlin');
  const sl = s.sl || 900;
  const price = s.price || defaultPrice;
  let points = s.points;

  if (!points) {
    points = [];
    let prev = null;
    for (let i = 1, ts = start; ts < end; i++, ts += sl) {
      const v = Math.round(price(ts) * 100) / 100;
      if (s.compress === false || v !== prev) {
        points.push([i, v]);
      }
      prev = v;
    }
  }
  const res = { 900: 'PT15M', 1800: 'PT30M', 3600: 'PT60M' }[sl] || 'PT' + (sl / 60) + 'M';

  return `      <TimeSeries>
        <mRID>${s.mrid || 1}</mRID>
        <auction.type>A01</auction.type>
        <businessType>A62</businessType>
        <in_Domain.mRID codingScheme="A01">${eic}</in_Domain.mRID>
        <out_Domain.mRID codingScheme="A01">${eic}</out_Domain.mRID>
        <contract_MarketAgreement.type>${s.contract || 'A01'}</contract_MarketAgreement.type>
        <currency_Unit.name>${s.currency || 'EUR'}</currency_Unit.name>
        <price_Measure_Unit.name>MWH</price_Measure_Unit.name>
${s.seq ? `          <classificationSequence_AttributeInstanceComponent.position>${s.seq}</classificationSequence_AttributeInstanceComponent.position>\n` : ''}        <curveType>A03</curveType>
          <Period>
            <timeInterval>
              <start>${iso(s.start !== undefined ? s.start : start)}</start>
              <end>${iso(s.end !== undefined ? s.end : end)}</end>
            </timeInterval>
            <resolution>${res}</resolution>
${points.map(([p, v]) => `              <Point>
                <position>${p}</position>
                  <price.amount>${v}</price.amount>
              </Point>`).join('\n')}
          </Period>
      </TimeSeries>`;
}

/**
 * Vastaus toimituspäiville
 *
 * @param {string[]} dates toimituspäivät (CET)
 * @param {string} eic alueen EIC-koodi
 * @param {function} seriesOf (date) => sarjojen tiedot [{...}] (ks. series), oletus yksi sarja
 */
function entsoXml(dates, eic, seriesOf = () => [{}]) {
  const start = dayStart(dates[0], 'Europe/Berlin');
  const end = dayStart(nextDate(dates[dates.length - 1]), 'Europe/Berlin');
  const list = [];

  for (const date of dates) {
    for (const s of seriesOf(date)) {
      list.push(series(date, eic, s));
    }
  }
  return `<?xml version="1.0" encoding="utf-8"?>
  <Publication_MarketDocument xmlns="urn:iec62325.351:tc57wg16:451-3:publicationdocument:7:3">
    <mRID>735967b4ed7344b383eb5ed054685487</mRID>
    <revisionNumber>1</revisionNumber>
    <type>A44</type>
    <sender_MarketParticipant.mRID codingScheme="A01">10X1001A1001A450</sender_MarketParticipant.mRID>
    <sender_MarketParticipant.marketRole.type>A32</sender_MarketParticipant.marketRole.type>
    <receiver_MarketParticipant.mRID codingScheme="A01">10X1001A1001A450</receiver_MarketParticipant.mRID>
    <receiver_MarketParticipant.marketRole.type>A33</receiver_MarketParticipant.marketRole.type>
    <createdDateTime>2026-11-03T15:26:29Z</createdDateTime>
    <period.timeInterval>
      <start>${iso(start)}</start>
      <end>${iso(end)}</end>
    </period.timeInterval>
${list.join('\n')}
  </Publication_MarketDocument>
`;
}

/** Hylkäys tai "ei dataa": Acknowledgement_MarketDocument */
function ackXml(text) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Acknowledgement_MarketDocument
\txmlns="urn:iec62325.351:tc57wg16:451-1:acknowledgementdocument:7:0">
\t<mRID>5b9157f0-c150-4</mRID>
\t<createdDateTime>2026-11-03T15:28:06Z</createdDateTime>
\t<sender_MarketParticipant.mRID codingScheme="A01">10X1001A1001A450</sender_MarketParticipant.mRID>
\t<sender_MarketParticipant.marketRole.type>A32</sender_MarketParticipant.marketRole.type>
\t<receiver_MarketParticipant.mRID codingScheme="A01">10X1001A1001A450</receiver_MarketParticipant.mRID>
\t<receiver_MarketParticipant.marketRole.type>A39</receiver_MarketParticipant.marketRole.type>
\t<received_MarketDocument.createdDateTime>2026-11-03T15:28:06Z</received_MarketDocument.createdDateTime>
\t<Reason>
\t\t<code>999</code>
\t\t<text>${text}</text>
\t</Reason>
</Acknowledgement_MarketDocument>
`;
}

/**
 * Käsittelijä simulaattorin net.other-kenttään: vastaa ENTSO-E:n osoitteisiin kuten oikea rajapinta
 * - väärä tai puuttuva avain: 401 ja Acknowledgement "Authentication failed."
 * - vastauksessa kaikki toimituspäivät (CET), jotka osuvat pyydettyyn aikaväliin ja on julkaistu
 * - ei yhtään: 200 ja Acknowledgement "No matching data found ..."
 *
 * @param {object} opts
 * @param {string} opts.token oikea avain
 * @param {function} opts.published (date) => true, jos päivän hinnat on julkaistu
 * @param {function} opts.series (date, eic) => sarjojen tiedot (ks. entsoXml)
 * @param {function} opts.res (url) => vastaus sellaisenaan ({ code, body }) tai null
 */
function entsoHandler(opts = {}) {
  return (url) => {
    if (!url.startsWith('https://web-api.tp.entsoe.eu/api?')) {
      return null;
    }
    const q = new URL(url).searchParams;
    const special = opts.res ? opts.res(url) : null;

    if (special) {
      return special;
    }
    if (q.get('securityToken') !== (opts.token || 'testiavain')) {
      return { code: 401, body: ackXml('Authentication failed.') };
    }
    const eic = q.get('in_Domain');
    const a = fromParam(q.get('periodStart'));
    const b = fromParam(q.get('periodEnd'));
    const dates = [];

    for (let date = cetDate(a); dayStart(date, 'Europe/Berlin') < b; date = nextDate(date)) {
      if (!opts.published || opts.published(date)) {
        dates.push(date);
      }
    }
    if (!dates.length) {
      return { code: 200, body: ackXml(`No matching data found for Data item ENERGY_PRICES [12.1.D] (${eic}, ${eic}) and interval ${iso(a)}/${iso(b)}.`) };
    }
    return { code: 200, body: entsoXml(dates, eic, opts.series ? (date) => opts.series(date, eic) : undefined) };
  };
}

module.exports = { entsoXml, ackXml, entsoHandler, series, iso };
