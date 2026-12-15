# PriceShift - Pörssisähköohjaus Shelly-laitteisiin
[![License](https://img.shields.io/badge/License-AGPLv3-orange)](https://choosealicense.com/licenses/agpl-3.0/)

In English: [README.md](README.md)

> **PriceShift 11.1.0**, [@mattik-gh](https://github.com/mattik-gh)<br>
> Perustuu projektiin [jisotalo/shelly-porssisahko](https://github.com/jisotalo/shelly-porssisahko) versio 3.4.0, Jussi Isotalo.
>
> PriceShift on käytettävissä sellaisenaan (as-is), ilman tukea. Alkuperäinen tekijä ei vastaa tämän tuesta.
>
> Muutokset alkuperäiseen: [CHANGELOG.fi.md](CHANGELOG.fi.md). Tekninen vertailu: [docs/vertailu-3.4.0.md](docs/vertailu-3.4.0.md).
>
> Lisenssi: GNU AGPL v3, sama kuin alkuperäisellä. Jos muokkaat tai jaat skriptiä, katso [lisenssi ja vastuuvapaus](#lisenssi-ja-vastuuvapaus).

PriceShift on Shelly-laitteisiin selaimella ohjattava ilmainen avoimen lähdekoodin pörssisähkösovellus. Skriptin käyttöliittymä avautuu selaimella suoraan Shelly-laitteen omasta web-palvelimesta, ja skripti tallentaa asetukset laitteen paikalliseen pysyvään muistiin.

PriceShift hakee sähkön hinnat suoraan hintalähteen rajapinnasta ilman välissä olevia palveluita. Suomessa ja Baltiassa lähde on oletuksena Viron kantaverkkoyhtiön [Eleringin](https://dashboard.elering.ee/api) rajapinta, muilla Euroopan hinta-alueilla [Energy-Chartsin](docs/manual.fi.md#energy-charts) rajapinta. Energy-Charts on vaihtoehtoinen hintalähde myös Suomessa ja Baltiassa. Rekisteröitymistä ei tarvita. Kaikki toiminnallisuus on paikallisesti Shelly-releessä, ja se toimii sellaisenaan "suoraan paketista".

Hintaproxy voi toimia toisessa Shellyssä, Raspberry Pi:ssä tai Home Assistantin lisäosana. Se hakee hinnat Nord Poolista, ENTSO-E:stä tai Energy-Chartsista kerran ja välittää ne edelleen usealle laitteelle valmiiksi jäsenneltyinä. Ks. [Hintalähteet](docs/manual.fi.md#hintalähteet).

---

**Käyttöliittymä**

PriceShiftin käyttöliittymä on suomeksi ja englanniksi.

* Käyttöliittymässä voidaan:
  * Tarkastella sähkönhintatietoja sekä niiden perusteella automaattisesti asetusten mukaan muodostunutta releen ohjaussuunnitelmaa
  * Tehdä monipuolisesti asetuksia miten ohjaukset muodostuvat sähkönhintojen ja asetusten mukaan vuorokauden eri aikoina
  * Tarkastella historiatietoja siitä, miten relettä on ohjattu menneisyydessä

---

**Varttihinnat**

Pörssisähkön hinta määritetään 15 minuutin jaksoissa. Ohjaus voi käyttää näitä 15 minuutin hintoja sellaisenaan, niiden 30 minuutin keskiarvoa tai tunnin keskiarvoa. Tarkkuus valitaan ohjauskohtaisesti. Oletus on tunnin keskiarvo, joka toimii samoin kuin alkuperäisessä versiossa 3.4.0. Katso asetus [Hinnan tarkkuus](docs/manual.fi.md#ohjauskohtaiset-asetukset).

---

![Tilasivu: ohjauksen tila ja päivän hintakaavio](img/status.png)

![Hintakaaviot hinta-alueilta SE3, DE-LU, PL ja BG](img/areas.png)

*Sama skripti muilla hinta-alueilla, esimerkiksi Ruotsi (SE3), Saksa (DE-LU), Puola (PL) ja Bulgaria (BG). Tuetut alueet: [proxy/README.fi.md](proxy/README.fi.md#tuetut-alueet).*

## Ominaisuudet
* Ilmainen + avoin lähdekoodi
* Ei rekisteröitymistä
* Käyttöliittymä avautuu selaimella suoraan Shellystä, ei pilvipalvelua eikä erillistä sovellusta
* Yhdestä neljään yhtäaikaista ohjausta eri säännöillä
* Hinnat Eleringiltä (Suomi ja Baltia), Energy-Chartsista (40 Euroopan hinta-aluetta) tai omasta hintaproxysta, joka hakee ne Nord Poolista, ENTSO-E:stä tai Energy-Chartsista
* Hinnat, siirtomaksut ja hintarajat euroina tai muussa Euroopan keskuspankin noteeraamassa valuutassa: SEK, NOK, DKK, PLN, CZK, HUF, RON tai CHF
* Kolme ohjaustapaa: jakson halvimmat tunnit, hintaraja tai käsiohjaus
* Ohjaus pörssin 15 minuutin hinnoilla, niiden 30 minuutin keskiarvolla tai tunnin keskiarvolla, ohjauskohtaisesti valittuna
* Nykyisen ja seuraavan päivän hinnat sekä suunniteltu ohjaus näkyvillä kaaviona ja taulukkona
* Mahdollisuus ohjata osatunteja
* Pakko-ohjaus väliaikaisesti tai aina tietyille tunneille (ohjaus päälle tai pois)
* Vikasietoinen
  * Kerran haetut päivän hinnat pysyvät käytössä, vaikka samojen hintojen uusi haku epäonnistuisi
  * Varmuustunnit (jos ei hintoja mutta tiedetään kellonaika)
  * Hätätilaohjaus (jos ei internet-yhteyttä eikä tiedetä kellonaikaa)
* Konfiguroitavuus ja hienosäätö mahdollista omilla lisäosaskripteillä
* Shelly-simulaattori sekä automaattiset testit kehitystä ja laadunvarmistusta varten

## Sisällysluettelo
- [Ominaisuudet](#ominaisuudet)
- [Muutoshistoria](#muutoshistoria)
- [Tuki ja alkuperäinen projekti](#tuki-ja-alkuperäinen-projekti)
- [Palaute](#palaute)
- [Asennus](#asennus)
- [Skriptin päivitys](#skriptin-päivitys)
- [Laitteisto ja sähköinen kytkentä](#laitteisto-ja-sähköinen-kytkentä)
- [Käyttöliittymä](#käyttöliittymä)
- [Asetukset](#asetukset)
- [Lisätoiminnot ja käyttäjäskriptit](#lisätoiminnot-ja-käyttäjäskriptit)
- [Kysymyksiä ja vastauksia](#kysymyksiä-ja-vastauksia)
- [Lisenssi ja vastuuvapaus](#lisenssi-ja-vastuuvapaus)
- [Käsikirja: asetukset, lisätoiminnot, HTTP-rajapinta ja tekninen tieto](docs/manual.fi.md)

## Muutoshistoria

Katso muutosten sisältö [CHANGELOG.fi.md-tiedostosta](CHANGELOG.fi.md).

PriceShiftin versiot, myös 10.0.0, löytyvät tämän projektin [Releases](https://github.com/mattik-gh/priceshift-for-shelly/releases)-sivulta. PriceShift on shelly-porssisahko 10.0.0:n jatkokehitys ja korvaa sen.

## Tuki ja alkuperäinen projekti

PriceShift perustuu shelly-porssisahko-skriptin versioon 3.4.0. Alkuperäinen tekijä Jussi Isotalo, joka on tehnyt alkuperäisen harrastuspohjalta, ei vastaa PriceShiftin tuesta, joten älä ilmoita PriceShiftin ongelmia alkuperäisen projektin vikalistaan. Voit kuitenkin ilmoittaa havaituista ongelmista tai puutteista ominaisuuksissa [PriceShiftin issue-listaan](https://github.com/mattik-gh/priceshift-for-shelly/issues), niitä luetaan ja käsitellään mahdollisuuksien mukaan.

## Palaute

Vastaamalla lyhyeen kyselyyn autat kehittämään PriceShiftiä. Kyselyyn voit liittää laitteesi tiedot, jotka saat osoitteesta `http://<laitteen osoite>/script/1?info` (ks. [Muut pyynnöt](docs/manual.fi.md#muut-pyynnöt)). Niistä näkee esimerkiksi, paljonko muistia eri Shelly-malleissa ja laiteohjelmistoissa todella on vapaana. Tämän tiedon avulla voidaan arvioida, mahtuvatko uudet ominaisuudet käytännössä kaikkiin laitteisiin. Lisäksi kysytään, mitä ohjaat PriceShiftillä, miten käyttöönotto onnistui ja miten skripti on toiminut. Kysely vie pari minuuttia, kaikki kysymykset ovat vapaaehtoisia ja vastaukset nimettömiä.

Vastaa kyselyyn täällä: https://tally.so/r/Kp1Dv7

Virheistä ilmoita [PriceShiftin issue-listaan](https://github.com/mattik-gh/priceshift-for-shelly/issues).

## Asennus

Skripti toimitetaan ilman takuuta, ja sen käyttö on omalla vastuullasi. Ks. [Vastuuvapaus](#lisenssi-ja-vastuuvapaus).

1. Ota Shelly käyttöön, yhdistä se verkkoon ja päivitä sen laiteohjelmisto (firmware) uusimpaan. Skripti toimii todennäköisesti myös vanhemmilla versioilla, mutta kattavasti se testataan vain kulloinkin uusimmalla laiteohjelmistolla.
2. Avaa Shellyn hallinta **nettiselaimella**.
3. Avaa **Scripts**-sivu Shellyn hallinnasta.
4. Tuo skriptin koodi Shellyn kirjastosta: paina **Library** ja sitten **Configure URL**, anna osoite `https://raw.githubusercontent.com/mattik-gh/priceshift-for-shelly/main/shelly-library.json` ja paina **Save**. Osoite annetaan vain kerran laitetta kohden. Valitse listasta ylin, **PriceShift | Main script**, ja paina **Import code**.

    Koodia ei voi kopioida käsin: Shellyn selainkäyttöliittymän skriptieditoriin mahtuu enintään 50 000 merkkiä, ja pääskripti on noin 59 000 merkkiä. Käsin liitetty koodi katkeaa, ja käynnistys antaa virheen `Uncaught SyntaxError: Got EOF expected '}'`.
5. Tallenna skripti levykkeen kuvasta (vanhemmissa laiteohjelmistoissa **Save**).

    ![Skriptin tallennus](img/install-4.png)

6. Tallentamisen jälkeen laita skriptin alla konsolissa websocket debug päälle painamalla **Enable**. Tämä on tärkeää, jotta näet osoitteen ja tilatiedot käynnistyksen jälkeen. Tämä täytyy tehdä vain kerran.

    ![Websocket debug päälle](img/install-5.png)

7. Paina **Run** (vanhemmissa laiteohjelmistoissa **Start**), jolloin skripti käynnistyy.

    ![Skriptin käynnistys](img/install-6.png)

8. Nyt näet skriptin alla konsolissa hallinnan osoitteen. Kopioi tämä osoite talteen ja avaa se selaimessa uudessa välilehdessä. Osoite on muotoa `http://ip-osoite/script/1`.

    ![Hallinnan osoite konsolissa](img/install-7.png)

9. Siirry vielä takaisin Scripts-sivulle ja laita **Run on startup** -täppä päälle, jotta skripti käynnistyy aina Shellyn käynnistyessä.

    ![Run on startup](img/install-8.png)

10. Valmis! Avaa käyttöliittymä selaimessa (osoite kohdassa 8) ja säädä asetukset kohdilleen [Asetukset](#asetukset)-kappaleen ohjeilla.

**Lisäosaversiot** (ks. [Lisätoiminnot ja käyttäjäskriptit](#lisätoiminnot-ja-käyttäjäskriptit)) ovat kokonaisia skriptejä: jokainen sisältää koko pörssisähköohjauksen ja lisäksi oman lisätoimintonsa. Lisäosaversio asennetaan pääskriptin **tilalle** samalla tavalla kirjastosta, eikä pääskriptiä tarvita sen rinnalla. Poikkeus ovat `dist/tools/`-kansion asetusskripti `priceshift-kvs-config.js` ja siirtomaksu-skripti `priceshift-kvs-transfer-fees.js`, jotka asennetaan kirjastosta pääskriptin rinnalle omiksi skripteikseen.

Ladatun tiedoston voi tarkistaa SHA-256-tiivisteellä, ks. [käsikirja](docs/manual.fi.md#asennus-ja-päivitys).

## Skriptin päivitys

Koodi ei mahdu käsin kopioimalla vanhan skriptin tilalle (ks. [Asennus](#asennus)), joten vanha skripti korvataan kirjaston kautta:

1. Pysäytä nykyinen skripti ja poista se. Asetukset säilyvät laitteen muistissa.
2. Tuo uusi versio kirjastosta kuten asennuksessa. Uusi skripti saa pienimmän vapaan numeron, eli yleensä saman kuin poistettu skripti, joten käyttöliittymän osoite, esimerkiksi `http://192.168.1.50/script/1`, pysyy samana. Jos numero muuttuu, päivitä osoite myös kirjanmerkkeihin ja kotiautomaatioon.
3. Käynnistä skripti ja valitse **Run on startup** kuten asennuksen kohdissa 7 ja 9.

Shelly laiteohjelmistot 2.0.1–2.0.3: jos laitteessa on virtuaalikomponentteja, skriptin poisto kaataa laitteen. Vika koskee minkä tahansa skriptin poistoa, eikä se johdu PriceShiftistä. Poisto onnistuu silti: laite käynnistyy uudelleen, ja skripti on sen jälkeen poistettu. Käyttöliittymä voi näyttää poiston aikana virheen. Lataa silloin sivu uudelleen, kun laite on käynnistynyt. Vika on korjattu laiteohjelmistossa 2.2.0. Versiossa 2.2.0 muuttuivat myös skriptien muistilukemat, mutta skriptin toimintaan tämä ei vaikuta, ks. [Muistin käyttö](docs/manual.fi.md#muistin-käyttö).

Asetukset säilyvät päivitettäessä, myös päivitettäessä alkuperäisestä versiosta 3.x tai muokatusta versiosta shelly-porssisahko 10.0.0 PriceShiftiin. Uudet asetukset saavat oletusarvot. Päivitys versiosta 2 nollaa asetukset oletusarvoihin.

Jos käytössäsi on oma lisäskripti tai ulkoinen ohjelma, joka lukee skriptin hintoja tai historiaa, katso [CHANGELOG.fi.md](CHANGELOG.fi.md), versiot 10.0.0 ja 11.0.0, kohta "Huomioitavaa päivittäessä".

Päivityksestä shelly-porssisahko 10.0.0:sta ja paluusta versioon 3.x kerrotaan [käsikirjassa](docs/manual.fi.md#asennus-ja-päivitys).

## Laitteisto ja sähköinen kytkentä

Sähköasennukset saa tehdä vain siihen oikeutettu henkilö.

Jos ohjaat kontaktoria tai muuta induktiivista kuormaa, on suositeltavaa käyttää Shellyn sinisiä laitteita tai Pro-malleja, jotka kestävät paremmin kontaktorin aiheuttamia kytkentäpiikkejä. Käytä tarvittaessa Shelly RC Snubberia tai vastaavaa RC-suodinta.

Esimerkkejä sopivista laitteista:

* Shelly Plus 1
* Shelly 1 Mini
* Shelly Pro 1, 2 ja 3

Hyvää tietoa laitteista löytyy [Shelly tuki (suomeksi)](https://www.facebook.com/groups/shellytuki) -ryhmästä.

PriceShift on testattu seuraavilla laitteilla. Laiteohjelmistot ja testit on kerrottu tarkemmin tiedostossa [test/README.md](test/README.md#laitteilla-tehdyt-testit).
  * Shelly Pro 2 gen2, Wi-Fi- ja kaapeliyhteydellä
  * Shelly Outdoor Plug S gen3
  * Shelly The Pill
  * Shelly 1 gen4

PriceShift on testattu kolmen sukupolven laitteilla (Gen 2, Gen 3 ja Gen 4) ja useilla laiteohjelmistoversioilla, tehdasversioista uusimpaan. Skriptin käytössä oleva muisti on kaikissa sukupolvissa sama, ja skripti käyttää vain Shellyn yleisiä toimintoja. Siksi se toimii todennäköisesti sellaisenaan lähes kaikissa Shelly-laitteissa, jotka tukevat skriptejä (Gen 2 ja uudemmat).

Alkuperäisen version on todettu toimivan seuraavilla laitteilla. PriceShiftiä ei ole testattu näillä, mutta todennäköisesti se toimii niissäkin, koska ne ovat samaa sukupolvea (Gen 2) kuin testattu Shelly Pro 2:
  * Shelly Plus 1PM
  * Shelly Plus 2PM
  * Shelly Plus 1
  * Shelly Pro 1
  * Shelly Pro 3
  * Shelly Pro 4PM
  * Shelly Pro3EM + Switch Add-on
  * Shelly Plus UNI
  * Shelly Plus 1 Mini
  * Shelly Plus Plug S

**Matter:** kytke Matter-tuki pois päältä Gen 3- ja Gen 4 -laitteissa (Shellyn asetukset → Matter). Gen 3 -laitteissa se on pakollista: Matter päällä skripti ei käynnisty, vaan pysähtyy heti virheeseen `out_of_memory`. Gen 4 -laitteissa skripti toimii myös Matter päällä, mutta Matter pois päältä jättää laiteohjelmistolle enemmän muistia ja turvaa toiminnan paremmin.

Skripti jakaa Shellyn noin 25 kilotavun skriptimuistin laitteen muiden skriptien kanssa. Katso [Teknistä tietoa](docs/manual.fi.md#teknistä-tietoa).

## Käyttöliittymä

Käyttöliittymässä on kolme välilehteä: **Tila**, **Historia** ja **Asetukset**. Käsiteltävä ohjaus valitaan alasvetovalikosta sivun ylälaidasta, ja välilehdet näyttävät aina valitun ohjauksen tiedot.

Käyttöliittymä on suomeksi tai englanniksi. Kieli valitaan selaimen kielen mukaan (suomi, muuten englanti), ja sen voi vaihtaa sivun yläreunan **FI | EN** -valinnalla. Valinta tallentuu selaimeen, ei laitteeseen.

![Ohjauksen valinta sivun ylälaidassa](img/instance-selection.png)

Tila- ja Historia-sivujen tiedot on selitetty [käsikirjassa](docs/manual.fi.md#käyttöliittymä).

## Asetukset

Asetukset tehdään käyttöliittymän **Asetukset**-välilehdellä. Ylimpänä ovat kaikille ohjauksille yhteiset asetukset ja niiden alla valitun ohjauksen omat asetukset. Kaikkien asetusten selitykset ovat [käsikirjassa](docs/manual.fi.md#asetukset).

**Käyttöönotto:**

1. **Hintalähde ja hinta-alue.** Suomessa, Virossa, Latviassa ja Liettuassa Elering on hyvä valinta hintalähteeksi. Muilla alueilla valitse hintalähteeksi Energy-Charts. Valitse hintalähteen lisäksi myös oma hinta-alueesi. Hinnat voi hakea myös omasta hintaproxysta tai toisesta Shellystä, ks. [Hintalähteet](docs/manual.fi.md#hintalähteet).
2. **ALV ja siirtomaksut.** Tarkista sähkön ALV. Siirtomaksut ovat valinnaisia. Niiden kanssa tilasivulla näkyy todellisempi kokonaishinta, ja jos päivä- ja muun ajan maksut ovat eri suuret, ne vaikuttavat myös halvimpien tuntien valintaan. Jos haluat tilasivulle todellisen kWh-hinnan, laske siirtomaksuun mukaan kaikki: laske ensin verottomat osat yhteen eli siirtomaksu, sähkövero ja huoltovarmuusmaksu, ja lisää ALV tähän summaan. Laske näin sekä päivä- että "muu aika" -hinta. Tarkemmin ks. [käsikirja](docs/manual.fi.md#yleiset-asetukset).
3. **Ohjaus.** Valitse ohjattavat lähdöt eli releen kanavat, joihin laite on kytketty, ja ohjaustapa. Esimerkiksi lattialämmitykselle sopii **Jakson halvimmat tunnit**: ajanjakso 6 h ja tuntimäärä 2 kytkee lähdön päälle kunkin kuuden tunnin jakson kahdeksi halvimmaksi tunniksi. Muut ohjaustavat ovat **Hintaraja** ja **Käsiohjaus**.
4. **Tallenna** ja tarkista **Tila**-välilehdeltä, että hinnat on haettu ja ohjaussuunnitelma näyttää oikealta.

Useampaa lähtöä voi ohjata eri säännöillä, kun yleisistä asetuksista nostetaan ohjausten määrää. Jokaisella ohjauksella on omat asetuksensa.

## Lisätoiminnot ja käyttäjäskriptit

Lisäosaversiot ovat kokonaisia skriptejä, jotka asennetaan pääskriptin tilalle. Kaksi viimeistä ovat erillisiä skriptejä, jotka asennetaan pääskriptin rinnalle.

- [`priceshift-open-meteo-api.js`](dist/addons/priceshift-open-meteo-api.js): halvimpien tuntien määrä sääennusteen mukaan
- [`priceshift-addon-temperature-hours.js`](dist/addons/priceshift-addon-temperature-hours.js): halvimpien tuntien määrä Add-on-anturin lämpötilan mukaan
- [`priceshift-addon-temperature.js`](dist/addons/priceshift-addon-temperature.js): ohjauksen ohitus Add-on-anturin lämpötilan mukaan
- [`priceshift-ht-sensor-temperature.js`](dist/addons/priceshift-ht-sensor-temperature.js): halvimpien tuntien määrä Shelly H&T:n lämpötilan mukaan
- [`priceshift-schedule.js`](dist/addons/priceshift-schedule.js): ohjauksen ohitus viikonpäivien ja kellonaikojen mukaan
- [`priceshift-1-instance-no-history.js`](dist/addons/priceshift-1-instance-no-history.js): yksi ohjaus ilman historiaa, vain yhteensopivuuden vuoksi, ei enää tarpeen
- [`priceshift-kvs-config.js`](dist/tools/priceshift-kvs-config.js): asetusten muuttaminen ilman asetussivua, myös etänä
- [`priceshift-kvs-transfer-fees.js`](dist/tools/priceshift-kvs-transfer-fees.js): asetussivusta poikkeavat siirtomaksut ja päivämaksun ajat

Tarkemmat kuvaukset, omat lisäosat ja kutsuttavat funktiot ovat [käsikirjassa](docs/manual.fi.md#lisätoiminnot-ja-käyttäjäskriptit).

## Kysymyksiä ja vastauksia

### Onko skriptille jotain tukea tai ylläpitoa?

Ei ole varsinaista tukea. Havaituista ongelmista voi ilmoittaa PriceShiftin issue-listaan, ks. [Tuki ja alkuperäinen projekti](#tuki-ja-alkuperäinen-projekti). shelly-porssisahkon alkuperäinen tekijä ei vastaa PriceShiftin tuesta.

### Voinko ohjata 15 minuutin hinnoilla?

Kyllä. Valitse ohjauksen asetuksista **Hinnan tarkkuus**: `15 min hinta` käyttää pörssin 15 minuutin hintoja sellaisenaan ja `30 min keskiarvo` niiden 30 minuutin keskiarvoa. Oletuksena on tunnin keskiarvo, joka toimii samoin kuin alkuperäisessä versiossa 3.4.0.

Huomaa, että 15 minuutin tarkkuudella lähtö voi kytkeytyä jopa neljästi tunnissa. Jos ohjattava laite ei pidä tiheästä kytkemisestä, käytä 30 minuutin tarkkuutta tai **Peräkkäiset**-asetusta.

### Saanko valittua halvimmat tunnit kello 22-06 väliltä?

Ei, koska halvimmat ajat valitaan vuorokauden sisältä, eikä jakso voi ylittää keskiyötä. Kahdella omalla jaksolla, 22-24 ja 00-06, lopputulos on pitkällä aikavälillä lähes sama.

### Miksi hintatietoja ei saada?

Jos tilasivulla lukee **Hintalähde ei kelpaa**, asetusten hintalähde, hinta-alue tai oman proxyn osoite ei kelpaa, eikä hintoja haeta lainkaan. Tarkista asetukset. Omaa proxya käytettäessä tarkista myös proxyn tila, ks. [proxy/README.fi.md](proxy/README.fi.md).

Joskus hintalähteellä (Elering, Energy-Charts tai oma proxy) voi olla ongelmia. Skripti toimii silloin näin:

* Jos saman päivän hinnat on jo haettu, niitä käytetään edelleen.
* Jos vuorokausi vaihtuu eikä uusia hintoja saada, käyttöön otetaan edellisenä päivänä haetut huomisen hinnat.
* Jos hintoja ei ole lainkaan, ohjaus toimii varmuustuntien mukaan. Tämän takia on tärkeää aina asettaa varmuustunnit.

Haku yritetään uudelleen itsestään: ensin kolme kertaa noin 5 sekunnin välein, sitten 2 minuutin välein kolmesti ja sen jälkeen 10 minuutin välein, kunnes haku onnistuu. Eleringiltä ja omasta proxysta päivän hinnat haetaan vuorokauden vaihduttua uudelleen noin klo 00:05, tai heti, jos päivän hintoja ei ole lainkaan muistissa. Energy-Chartsista huomisen hinnat tarkistetaan uudelleen ennen keskiyötä. Epäonnistuneiden hintahakujen määrä näkyy Historia-välilehden alareunassa.

Tarkista Shellyn Diagnostics-loki virheilmoitusten varalta. Lokissa näkyy epäonnistuneesta hausta vastauskoodi ja vastauksen pituus.
Eleringin hinnat voi tarkistaa itse avaamalla selaimessa rajapinnan osoitteen, esimerkiksi [https://dashboard.elering.ee/api/nps/price/csv?fields=fi&start=2026-11-01T00:00:00%2b02:00&end=2026-11-01T23:59:59%2b02:00](https://dashboard.elering.ee/api/nps/price/csv?fields=fi&start=2026-11-01T00:00:00%2b02:00&end=2026-11-01T23:59:59%2b02:00), tai Eleringin sivun [https://dashboard.elering.ee/et/nps/price](https://dashboard.elering.ee/et/nps/price). Jos hinnat eivät näy niissä, skriptikään ei saa niitä.

Skriptin lokiin tulee epäonnistuneesta hausta rivi `getting prices failed, see README`, joka viittaa tähän kohtaan.

### Miksi välillä tulee HTTP error 503?

Kun skripti hakee hintoja tai suorittaa ohjauslogiikkaa, vastataan HTTP-pyyntöihin 503 (Service Unavailable) muistin säästämiseksi. Poikkeus on asetusten uudelleenluku `r=r`, jolla asetussivun tallennus otetaan käyttöön: se otetaan aina vastaan ja käsitellään heti kun mahdollista. Muut pyynnöt, myös asetusten muuttaminen `r=w`, kannattaa yrittää hetken kuluttua uudelleen.
Käyttöliittymä osaa hallita tämän.

Tämä virhe voi joskus tulla ja se on ominaisuus. Kokeile avata sivu uudelleen.

### Skripti on pysähtynyt virheeseen. Mitä teen?

Pysähtynyt skripti näkyy Shellyn skriptilistassa pysäytettynä, eikä sivu aukea. Gen 3- ja Gen 4 -laitteissa tarkista ensin, että Matter on pois päältä. Käynnistä koko Shelly uudelleen laitteen omista asetuksista (Settings → Reboot) ja käynnistä skripti vasta sen jälkeen. Jos skripti on kaatunut muistin loppumiseen, osa skriptimuistista voi jäädä varatuksi laitteen uudelleenkäynnistykseen asti. Pelkkä skriptin uudelleenkäynnistys ei vapauta sitä, ja skripti voi kaatua uudelleen aiempaa pienemmästä syystä. Tarkista myös, ettei laitteessa ole muita skriptejä käynnissä, koska ne jakavat saman skriptimuistin.

### Toimiiko skripti, jos laitteeseen on asetettu salasana?

Toimii, mutta käyttöliittymä ei aukea kaikilla selaimilla.

Kun laitteeseen on asetettu salasana (Shellyn hallinnassa *Settings → Authentication*), laite vaatii kirjautumisen myös skriptin osoitteeseen. Ohjaus toimii kuten ennenkin, koska skripti ei tarvitse salasanaa omaan toimintaansa.

Ilman salasanaa skriptin osoitteet ovat kenen tahansa samassa verkossa olevan käytettävissä: tilan voi lukea, asetuksia muuttaa ja lähtöjä pakko-ohjata. Kotiverkkoakaan ei kannata pitää lähtökohtaisesti luotettuna. PriceShiftillä ei ole omaa avainta tai salasanaa, vaan Shellyn oma salasana suojaa kaikki skriptin osoitteet: käyttöliittymän, HTTP-rajapinnan ja hintojen jaon [toiselle Shelly-releelle](docs/manual.fi.md#toinen-shelly-rele-hintalähteenä). Salasanan käyttö on suositeltavaa, mutta valinta on käyttäjän.

- **Käyttöliittymä:** selain kysyy käyttäjätunnuksen ja salasanan. Käyttäjätunnus on aina `admin`.
- **Toimivat selaimet esimerkiksi:** Chrome, Firefox ja Brave.
- **Ei toimi:** iPhonella ja iPadilla käyttöliittymä ei aukea millään selaimella, eikä tietokoneella Safarilla. Kaikki iPhonen ja iPadin selaimet käyttävät Safarin selainmoottoria, joka ei tue laitteen käyttämää kirjautumistapaa (digest SHA-256). Sivu ei aukea, eikä selain kysy salasanaa.
- **HTTP-rajapinta:** pyynnöt vaativat saman kirjautumisen, katso [HTTP-rajapinta](docs/manual.fi.md#http-rajapinta).
- **Asiakaslaite:** päälaitteen tunnukset annetaan osoitteessa. Ilman salasanaa `http://192.168.1.50/script/1`, salasanan kanssa `http://admin:<salasana>@192.168.1.50/script/1`. Ks. [Toinen Shelly-rele hintalähteenä](docs/manual.fi.md#toinen-shelly-rele-hintalähteenä).

Jos käyttöliittymää on käytettävä iPhonella tai iPadilla, laite on jätettävä ilman salasanaa ja pääsy siihen rajattava verkon tasolla.

### Miten saan ohjauksen tilan Home Assistantiin?

Shellyn Home Assistant -integraatio tuo releet Home Assistantiin automaattisesti, joten ohjauksen tila näkyy siellä ilman lisäasetuksia. Muut tiedot, kuten ohjaussuunnitelman, saa skriptin HTTP-rajapinnasta. Pörssihinnoille on Home Assistantiin omat integraationsa, joten niitä ei tarvitse hakea Shellystä, vaikka se onkin mahdollista. Virtuaalisen kytkimen käytöstä Home Assistantin automaatioissa kerrotaan [käsikirjassa](docs/manual.fi.md#miten-saan-ohjauksen-tilan-home-assistantiin).

### Miten ohjaan ainoastaan yön halvimmilla tunneilla?

Valitse ajanjaksoksi `oma valinta (1 jakso)` ja aseta asetukset. Katso [Jakson halvimmat tunnit - omavalintaiset jaksot](docs/manual.fi.md#jakson-halvimmat-tunnit---omavalintaiset-jaksot).

### Miten saan lähdön päälle aina jos sähkön hinta on keskihinnan alapuolella?

Valitse ohjaustavaksi `hintaraja` ja aseta hintarajaksi arvo `avg`.

Lisää kysymyksiä ja vastauksia on [käsikirjassa](docs/manual.fi.md#kysymyksiä-ja-vastauksia), esimerkiksi siirtotariffista, jossa on yli kaksi hintaa, negatiivisesta hinnasta, kesäajasta ja asetusten tallennuksesta.

## Lisenssi ja vastuuvapaus

GNU Affero General Public License v3.0 - [LICENSE.txt](LICENSE.txt)

PriceShift on alkuperäisestä projektista [jisotalo/shelly-porssisahko](https://github.com/jisotalo/shelly-porssisahko) muokattu versio, ja sitä koskee sama lisenssi. Jos muokkaat skriptiä ja jaat sitä edelleen:

* säilytä kaikkien aiempien tekijöiden tekijänoikeus- ja lisenssimerkinnät
* merkitse tekemäsi muutokset
* julkaise muokattu versio samalla lisenssillä lähdekoodeineen

Jos käytät projektia tai sen osia osana verkkopalvelua, myös taustalla, julkaise tekemäsi muutokset samalla lisenssillä, jotta parannukset tulevat kaikkien käyttöön.

**Vastuuvapaus.** Skripti on harrastusprojekti, ja se toimitetaan sellaisenaan ilman minkäänlaista takuuta (ks. lisenssin kohdat 15 ja 16). Alkuperäinen tekijä ja muokkaajat eivät vastaa suorista eivätkä välillisistä vahingoista, jotka aiheutuvat skriptin käytöstä tai siitä, ettei sitä voi käyttää. **Ottamalla skriptin käyttöön hyväksyt, että tekijät eivät ole vastuussa, ja otat käytön riskit ja vastuun itsellesi.**
