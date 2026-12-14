# Oman lisäosan tiedot

In English: [addons.md](addons.md)

Lisäosan funktiot `USER_CONFIG`, `USER_OVERRIDE` ja `USER_LOOP` voivat lukea pääskriptin tilan ja asetukset oliosta `_`. Funktiot on kuvattu [käsikirjassa](manual.fi.md#kutsuttavat-funktiot). Nimi `_` ja sen kenttien nimet pysyvät koonnissa samoina. Tiedot on tarkoitettu luettaviksi; kirjoitettavat kohdat on mainittu erikseen.

`inst` on ohjauksen numero `0`-`3` (asetussivun ohjaus 1 = `0`).

## Ohjauksen tila `_.si[inst]`

| Kenttä | Merkitys |
| --- | --- |
| `st` | logiikan tila, ks. [Tilakoodit](#tilakoodit-st) |
| `cmd` | lähdön nykyinen komento: `1` = päällä, `0` = pois, `-1` = ei vielä määritetty |
| `chkTs` | milloin logiikka viimeksi ajettiin (epoch, s). **Kirjoitettava:** `0` pyytää ajamaan logiikan uudelleen pääsilmukan seuraavalla kierroksella (ks. [esimerkki](#hitaat-tiedot-haku-user_loopissa-päätös-user_overridessa)) |
| `str` | **Kirjoitettava:** lisäosan oma selite, joka näkyy tilasivulla tilan alla (`""` = ei selitettä) |
| `fCmdTs` | tilapäisen pakko-ohjauksen päättymisaika (epoch, s), `0` = ei pakko-ohjausta |
| `fCmd` | tilapäisen pakko-ohjauksen suunta: `1` = päälle, `0` = pois |
| `configOK` | `1` kun ohjauksen asetukset on luettu ja tarkistettu |
| `oe` | lähtö, jota laitteessa ei ole (`-1` = kaikki lähdöt kunnossa) |

## Tilakoodit `st`

| `st` | Tila |
| --- | --- |
| `0` | Käynnistetään |
| `1` | Käsiohjaus |
| `2` | Hinta alle rajan |
| `3` | Hinta yli rajan |
| `4` | Hinta ei halvimpia tällä ajanjaksolla |
| `5` | Hinta halvimpia tällä ajanjaksolla |
| `6` | Hinta alle aina päällä -rajan |
| `7` | Varmuustuntiohjaus (ei hintoja, aika tiedossa) |
| `8` | Hätätilaohjaus (aika ei tiedossa) |
| `9` | Pakko-ohjaus (tilapäinen, asetussivulta tai rajapinnasta) |
| `10` | Pakko-ohjattu tunti (asetus Pakko-ohjatut tunnit) |
| `11` | Hinta yli maksimirajan |
| `12` | Käyttäjän skriptiohjaus ylikirjoittaa (asettaa pääskripti, kun `USER_OVERRIDE` muuttaa komennon tai ohittaa ajon) |
| `13` | Tunnin ohjausminuutit käytetty |

Kun `USER_OVERRIDE` kutsutaan, `st` ja `cmd`-parametri ovat jo lopulliset: käsiohjaus, pakko-ohjatut tunnit ja tilapäinen pakko-ohjaus on otettu huomioon.

## Yleinen tila `_.s`

| Kenttä | Merkitys |
| --- | --- |
| `timeOK` | `1` kun laitteen kello on ajassa |
| `upTs` | milloin skripti käynnistyi (epoch, s, kun kello oli ensimmäisen kerran ajassa) |
| `enCnt` | käytössä olevien ohjausten määrä |
| `tz`, `tzh` | aikavyöhyke tekstinä, esim. `+02:00` (UTC:llä `Z`), ja tuntiero UTC:hen |
| `errCnt` | hintahaun peräkkäisten virheiden määrä (`0` = viimeisin haku onnistui) |
| `fx` | valuutan kurssi, ks. alla |
| `p[0]`, `p[1]` | tämän päivän ja huomisen hintojen yhteenveto, ks. alla |

Hintojen yhteenveto `_.s.p[0]` (tänään) ja `_.s.p[1]` (huominen). Hinnat ovat c/kWh euroina, ja niissä on mukana ALV ja siirtomaksut.

| Kenttä | Merkitys |
| --- | --- |
| `ts` | milloin hinnat haettiin (epoch, s), `0` = ei hintoja |
| `st` | päivän ensimmäisen hinnan alku (epoch, s) |
| `sl` | yhden hinnan pituus sekunteina (`900` tai `3600`) |
| `now` | kuluvan tunnin keskihinta (vain tänään) |
| `low`, `high`, `avg` | päivän halvin ja kallein tuntihinta sekä keskihinta |

Hinnat ja asetukset ovat lisäosissa aina euroina, vaikka asetuksissa olisi valittu muu [valuutta](manual.fi.md#valuutta). Kurssi on kentässä `_.s.fx`: montako valitun valuutan yksikköä on yksi euro. Eurolla se on `1`. Muulla valuutalla skripti ottaa käynnistyksessä käyttöön tallennetun varakurssin ja hakee uuden kurssin ennen hintojen hakua.

`_.s.fx` on `0` vain kahdessa tilanteessa: valuutta on vaihdettu muualla kuin asetussivulla eikä uutta kurssia ole vielä saatu, tai skripti käynnistyy ensimmäistä kertaa uudella valuutalla eikä kurssipalvelu vastaa. Älä silloin muunna hintoja:

```js
if (_.s.fx > 0) {
  let nowLocal = _.s.p[0].now * _.s.fx;
}
```

Valmiit lisäosat eivät käytä kurssia.

## Asetukset `_.c`

- `_.c.c`: yleiset asetukset (esim. `vat`, `day`, `night`, `names`, `cnt`)
- `_.c.i[inst]`: ohjauksen asetukset (esim. `en`, `mode`, `m0.c`, `m1.l`, `m2.c`, `o`, `i`, `q`)

Kenttien merkitykset ovat samat kuin asetusskriptissä [`priceshift-kvs-config.js`](../dist/tools/priceshift-kvs-config.js) ja tiedostossa [unpack.fi.md](unpack.fi.md). `USER_CONFIG` voi muuttaa asetuksia muistissa, esimerkiksi halvimpien tuntien määrää `_.c.i[inst].m2.c`. Muutos ei tallennu laitteen muistiin (KVS). Siirtomaksut ja hintarajat ovat euroina myös muulla valuutalla.

## Hinnat

Hinnat (`_.p`) ovat pakattuja merkkijonoja. Ne saa luvuiksi funktiolla `calcPrices(dayIndex, start, end, unit)`:

- `dayIndex`: `0` = tänään, `1` = huomenna
- `start`, `end`: ensimmäinen tunti ja viimeinen tunti + 1 päivän alusta laskien (esim. `0, 24` = koko päivä)
- `unit`: yhden hinnan pituus sekunteina: `3600` (tunnin keskihinta), `1800` tai `900`

Paluuarvo on taulukko hintoja (c/kWh, ALV ja siirtomaksut mukana), tai tyhjä taulukko, jos päivän hintoja ei ole.

## Esimerkki: sunnuntaina lähtö pois

Asetussivulla ei voi valita viikonpäiviä ohjaukselle. Valmis ratkaisu tähän on [ajastuslisäosa](#valmis-lisäosa-priceshift-schedulejs), ja esimerkki näyttää, miten `USER_OVERRIDE` toimii. Lisäosa ohjaa lähdön sunnuntaina pois, mutta jättää tilapäisen pakko-ohjauksen voimaan:

```js
function USER_OVERRIDE(inst, cmd, callback) {
  //Tilapäinen pakko-ohjaus (tila: 9) toimii myös sunnuntaina: cmd on jo sen komento
  if (_.si[inst].st === 9) {
    _.si[inst].str = "";
    callback(cmd);
    return;
  }

  //Sunnuntaina (laitteen kellon mukaan) asetusten mukainen ohjaus ohitetaan:
  //lähtö pois: callback(false), päälle: callback(true), taikka callback(-1), jos lähdön tila jätetään ennalleen.
  if (new Date().getDay() === 0) {
    //Selite näkyy tilasivulla tilan alla
    _.si[inst].str = "Sunnuntaisin lähtö pois";
    callback(false);
    return;
  }

  //Muina päivinä ohjaus toimii kuten ilman lisäosaa
  _.si[inst].str = "";
  callback(cmd);
}
```

`callback`-arvot: `true` / `false` = ohjauksen komento ennen mahdollista kääntöä, `null` = logiikka ajetaan uudelleen pääsilmukan seuraavalla kierroksella (viimeistään noin 10 sekunnin kuluttua), `-1` = ajo ohitetaan (lähtöön ei kosketa eikä historiaan tule riviä).

## Valmis lisäosa `priceshift-schedule.js`

Useammalle aikajaksolle on valmis lisäosaversio [`priceshift-schedule.js`](../dist/addons/priceshift-schedule.js), joka asennetaan pääskriptin tilalle. Säännöt asetetaan skriptin alussa listaan `RULES` (skripti on englanniksi):

```js
let RULES = [
  //[ohjaus, päivät ma...su, alku, loppu, ohjauksen tila, selite]
  [0, [0, 0, 0, 0, 0, 0, 1], '00:00', '24:00', false, 'Sunnuntaisin lähtö pois'],
  [1, [1, 1, 1, 1, 1, 0, 0], '22:00', '06:00', true, 'Arkiöisin lähtö päällä'],
  [2, [1, 1, 1, 1, 1, 1, 1], '22:00', '06:00', 'off', 'Pois klo 22, sitten kotiautomaatio'],
  [3, [1, 1, 1, 1, 1, 0, 0], '16:00', '22:00', -1, 'Kotiautomaatio ohjaa'],
];
```

- **Ohjaus:** `1`-`4`, tai `0` = kaikki ohjaukset.
- **Päivät:** maanantaista sunnuntaihin, `1` = sääntö on voimassa sinä päivänä.
- **Alku ja loppu:** `'HH:MM'` laitteen kellon mukaan, loppu enintään `'24:00'`. Jos loppu on ennen alkua, sääntö jatkuu yön yli seuraavaan päivään, ja päivä tarkoittaa alkamispäivää (perjantai `'22:00'`-`'06:00'` = pe 22:00 - la 06:00).
- **Ohjauksen tila:**
  - `false` = ohjaus pois ja `true` = ohjaus päällä koko säännön ajan. Lähtö asetetaan uudelleen jokaisella ohjauksen tarkistuksella hinnan tarkkuuden mukaan. Jos lähtöä käännetään välillä muualta, esimerkiksi Shellyn sovelluksesta, muutos kumoutuu seuraavalla kerralla.
    - **Poikkeus arvoilla `false` ja `true`:** kun ohjauksen asetus **Lähdön ohjaus** on **Vain muuttuessa**, lähtö asetetaan ainoastaan säännön alkaessa, ja muualta tehty muutos pysyy.
  - `'off'` / `'on'` = ohjaus pois tai päälle vain säännön alkaessa. Sen jälkeen lähtöön ei kosketa. Alkutila asetetaan uudelleen, jos skripti käynnistyy uudelleen säännön aikana. Tilapäisen pakko-ohjauksen päätyttyä lähtöön ei kosketa. Jos pakko-ohjaus alkoi jo ennen sääntöä ja päättyy säännön aikana, alkutila asetetaan silloin.
  - `-1` = lähtöön ei kosketa. Lähtö jää tilaan, jossa se oli säännön alkaessa, ja käyttäjä tai muu automaatio voi ohjata sitä säännön aikana. Historiaan ei tule rivejä.
- **Selite** (valinnainen) näkyy tilasivulla, oletuksena `Schedule rule <numero>`.

Käänteinen ohjaus: kun ohjauksen asetus **Käänteinen ohjaus** on päällä, lähtö asetetaan päinvastoin kuin ohjauksen tila, kuten muussakin ohjauksessa.

Ensimmäinen voimassa oleva sääntö ratkaisee. Säännön aikana ohjauksen muut asetukset eivät ole käytössä: hintaohjaus, varmuustunnit, hätätilaohjaus, pakko-ohjatut tunnit ja käsiohjaus. Vain tilapäinen pakko-ohjaus asetussivulta tai rajapinnan kautta toimii aina. Sääntöjen ulkopuolella ohjaus toimii kuten ilman lisäosaa. Säännön alku ja loppu otetaan huomioon noin 10 sekunnissa, myös kesken hintajakson. Virheellinen sääntö jätetään pois, ja siitä kirjataan rivi skriptin lokiin.

## Muistin säästäminen: nimetyt arvot

Jokainen lisäosan muuttuja ja funktio vie laitteen muistia koko ajan. Lisäosan tilan, kuten päivän, lämpötilan ja ajat, voi tallentaa nimettyinä arvoina yhteen merkkijonoon, joka vie selvästi vähemmän muistia kuin erilliset muuttujat. Esimerkki on lisäosassa `priceshift-open-meteo-api.js`.

```js
//Nimetyt arvot - nimi: [paikka, tavuja, kerroin, lisäys]
// paikka:  kohta merkkijonossa (seuraava kenttä alkaa edellisen jälkeen)
// tavuja:  1 = 0...255, 2 = 0...65535, 4 = suuret luvut (esim. aika sekunteina)
// kerroin: desimaalien tarkkuus (10 = 0.1)
// lisäys:  lisätään arvoon, jotta negatiiviset luvut voi tallentaa: puolet alueesta, esim. 2 tavua: 32768,
//          jolloin kertoimella 10 alue on -3276.8...+3276.7. Kun lisäys > 0, tallentamaton arvo on null
const STATE_FIELDS = {
  day: [0, 1, 1, 0],         //päivä 1-31
  min: [1, 2, 10, 32768],    //lämpötila 0.1 °C tarkkuudella, myös pakkaset
  next: [3, 4, 1, 0]         //aika sekunteina
};

//Tilaa kaikille kentille: 1 + 2 + 4 = 7 merkkiä
let addonState = String.fromCharCode(0, 0, 0, 0, 0, 0, 0);

let temp = -12.3;
stateSet("min", temp);
let t = stateGet("min");     //-12.3 (null, jos arvoa ei ole vielä tallennettu)
```

Arvoja käsitellään vain nimellä, eikä muun koodin tarvitse tietää tallennusmuotoa. Funktiot `stateGet` ja `stateSet` ovat lähdekoodissa tavallisia funktioita. Kopioi ne ja kentät mallilisäosasta. Koonti korvaa kutsut suoraan merkkijonon käsittelyllä ja jättää määrittelyt pois, joten ne eivät vie laitteessa muistia. Monitavuiseen kenttään annetaan muuttuja tai luku, ei laskutoimitusta, koska koonti toistaa arvon. Kentän viides luku (valinnainen) tekee siitä listan, jota käytetään järjestysnumerolla, esim. ohjauskohtaisesti `stateGet("used", inst)` ja `stateSet("used", arvo, inst)`. Kun kentällä on lisäys, `stateSet("nimi", null)` tyhjentää arvon. Esimerkki on lisäosassa `priceshift-schedule.js`.

## Hitaat tiedot: haku `USER_LOOP`issa, päätös `USER_OVERRIDE`ssa

Jos lisäosa tarvitsee päätökseensä tiedon, jonka haku kestää, esimerkiksi HTTP-pyynnön tai toisen laitteen RPC-kutsun, tietoa ei kannata hakea `USER_OVERRIDE`ssa. Työ jaetaan kahteen osaan:

1. `USER_LOOP` hakee tiedon etukäteen ja harvakseltaan, esimerkiksi 5 minuutin välein, ja tallentaa sen muuttujaan sekä aikaleiman, milloin lukema saatiin. Pääskripti kutsuu `USER_LOOP`ia noin 10 sekunnin välein, kun sillä ei ole muuta tehtävää. Funktion pitää kirjoittaa `loopRunning = false`, kun se on valmis.
2. `USER_OVERRIDE` vain lukee muuttujan ja kutsuu `callback`-funktiota heti. Jos tieto puuttuu tai on liian vanha, käytetään logiikan omaa komentoa `cmd` tai muuta turvallista oletusta.

Esimerkki: ohjauksen 1 lähtö päälle, kun toisen Shellyn mittaama lämpötila on alle 40 °C:

```js
let tempVal = null;   //Viimeisin lukema (null = ei vielä saatu)
let tempValTs = 0;    //Milloin lukema saatiin (epoch, s)
let tempTs = 0;       //Milloin haku viimeksi aloitettiin (epoch, s)

function USER_LOOP() {
  let now = Date.now() / 1000;

  //Haetaan enintään 5 minuutin välein - muulloin silmukka vapautetaan heti
  if (now - tempTs < 300) {
    loopRunning = false;
    return;
  }

  //Aika merkitään jo ennen hakua, joten myös epäonnistunut haku odottaa 5 minuuttia
  //(laite, joka ei vastaa, ei saa pyyntöjä 10 sekunnin välein)
  tempTs = now;

  Shelly.call("HTTP.GET", { url: "http://192.168.1.60/rpc/Temperature.GetStatus?id=0", timeout: 5 }, function (res, err) {
    //Vastauskäsittelijässä vain tallennus, ei raskasta laskentaa (Gen 2 -laitteissa pinoa on täällä vähän)
    if (!err && res && res.code == 200) {
      let before = tempVal;
      tempVal = JSON.parse(res.body).tC;
      tempValTs = Date.now() / 1000;

      //Jos päätös muuttuu (ensimmäinen lukema tai raja ylittyy/alittuu), logiikka ajetaan uudelleen
      //pääsilmukan seuraavalla kierroksella (enintään noin 10 s) eikä vasta seuraavan jakson alussa. Muulloin uudelleenajo olisi turha
      if (before === null || (before < 40) !== (tempVal < 40)) {
        _.si[0].chkTs = 0;
      }
    }

    //Silmukka vapautetaan aina, myös virheessä - muuten pääskripti jää odottamaan
    loopRunning = false;
  });
}

function USER_OVERRIDE(inst, cmd, callback) {
  //Vain ohjaus 1 - muut ohjaukset toimivat kuten ilman lisäosaa
  if (inst != 0) {
    callback(cmd);
    return;
  }

  //Lukema kelpaa 15 minuuttia - vanhalla tiedolla ei ohjata (epäonnistuneet haut eivät päivitä lukeman aikaa)
  let fresh = tempVal !== null && Date.now() / 1000 - tempValTs < 900;

  if (!fresh) {
    //Ei tuoretta tietoa: logiikan oma komento (ohjaus toimii kuten ilman lisäosaa)
    callback(cmd);
    return;
  }

  //Päätös heti, ilman odotusta
  callback(tempVal < 40 ? true : cmd);
}
```

Miksi näin eikä hakua `USER_OVERRIDE`ssa:

- **Ohjaus ei jää verkon varaan.** Jos toinen laite tai palvelu ei vastaa, `USER_OVERRIDE` ei odota aikakatkaisua jokaisella ajolla, vaan ohjaa heti viimeisimmällä tiedolla tai ilman sitä.
- **Pino pysyy matalana.** Jos `callback` kutsutaan `Shelly.call`-vastauskäsittelijän sisältä, myös pääskriptin lähtöjen asetus ajetaan siellä. Gen 2 -laitteissa pinoa on vastauskäsittelijöissä vähän, ja skripti voi pysähtyä virheeseen "Too much recursion". Kun `callback` kutsutaan heti, tätä ei tapahdu.
- **Muistihuippu pysyy pienempänä.** `USER_LOOP` kutsutaan, kun logiikka on jo ajettu ja sen tila vapautettu. Haun HTTP-vastaus ei siis ole muistissa samaan aikaan logiikan tilan kanssa.
- **Nopea reagointi, kun päätös muuttuu.** Kun uusi lukema muuttaa päätöksen kesken jakson, esimerkiksi kun lämpötila putoaa rajan alle, vastauskäsittelijä asettaa `_.si[0].chkTs = 0`, ja logiikka ajetaan pääsilmukan seuraavalla kierroksella. Pääsilmukka kiertää 10 sekunnin välein, joten logiikka ajetaan viimeistään noin 10 sekunnin kuluttua. Pääskripti ajaa sen tavalliseen tapaan, ei vastauskäsittelijän sisällä. Kun päätös ei muutu, logiikkaa ei ajeta turhaan.
