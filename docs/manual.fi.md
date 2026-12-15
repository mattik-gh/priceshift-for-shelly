# PriceShift - käsikirja

In English: [manual.md](manual.md)

Tämä on PriceShiftin käsikirja. Asennus, käyttöönotto ja yleisimmät kysymykset ovat [README:ssä](../README.fi.md).

## Sisällysluettelo
- [Asennus ja päivitys](#asennus-ja-päivitys)
- [Käyttöliittymä](#käyttöliittymä)
- [Asetukset](#asetukset)
- [Lisätoiminnot ja käyttäjäskriptit](#lisätoiminnot-ja-käyttäjäskriptit)
- [HTTP-rajapinta](#http-rajapinta)
- [Kysymyksiä ja vastauksia](#kysymyksiä-ja-vastauksia)
- [Teknistä tietoa](#teknistä-tietoa)
- [Muut dokumentit](#muut-dokumentit)

## Asennus ja päivitys

**Tiedostojen tarkistus (valinnainen):** jokaisen jaettavan tiedoston SHA-256-tiiviste on tiedostossa [`dist/SHA256SUMS.txt`](../dist/SHA256SUMS.txt). Sillä voi varmistaa, että ladattu tiedosto on muuttumaton alkuperäinen. Laske ladatun tiedoston tiiviste ja vertaa sitä listan riviin:

- macOS: `shasum -a 256 priceshift.js`
- Linux: `sha256sum priceshift.js`
- Windows (PowerShell): `Get-FileHash priceshift.js`

Tiivisteen pitää täsmätä tavulleen, joten tarkista ladattu tiedosto (GitHubissa **Download raw file**): leikepöydän kautta kopioidussa koodissa rivinvaihdot voivat muuttua.

**Kokonainen skripti:** jokaisen skriptin viimeinen rivi on `//end` (uusi versiossa 11.1.0). Jos rivi puuttuu, skripti on katkennut, ja sen loppuosa puuttuu. Lisäosaversioissa pääskriptin osan lopussa on lisäksi rivi `//end of main`.

**Päivitys shelly-porssisahko 10.0.0:sta:** asetukset siirretään PriceShiftin avaimiin ja vanhat avaimet poistetaan (ks. [Mihin asetukset tallentuvat?](#mihin-asetukset-tallentuvat)). Jos palaat versioon 10.0.0, se käynnistyy oletusasetuksilla.

**Paluu versioon 11.0.0 tai aiempaan:** jos olet valinnut muun [valuutan](#valuutta) kuin euron, anna siirtomaksut ja hintarajat silloin uudelleen euroina.

**Paluu versioon 3.x:** PriceShift tallentaa asetuksensa omiin muistipaikkoihinsa eikä koske version 3.x asetuksiin. Jos vaihdat takaisin versioon 3.x, se toimii asetuksilla, jotka olivat voimassa päivityshetkellä. PriceShiftissä tehdyt muutokset eivät näy siinä. Samoin version 3.x aikana tehdyt muutokset eivät siirry, jos päivität uudelleen PriceShiftiin.

## Käyttöliittymä

### Tila

* **Ohjauksen tila:** onko ohjaus päällä, millä perusteella, sähkön hinta nyt ja milloin ohjaus on viimeksi tarkistettu.
* **Varoitukset:** jos ohjaukselle ei ole määritetty lähtöä tai lähtöä ei löydy laitteesta, tila näytetään oranssilla ja syy kerrotaan.
* **Päivän valinta:** painikkeilla **Tänään** ja **Huomenna** valitaan, kumman päivän kaavio ja taulukko näytetään. Huomisen painike on himmennetty, kunnes huomisen hinnat on haettu.
* **Hintakaavio:** yksi pylväs jokaiselle hinnalle (24, 48 tai 96 pylvästä ohjauksen hinnan tarkkuuden mukaan).
  * Pylvään korkeus on hinta. Alaosa on asetuksissa annettu siirtomaksu ja yläosa energian hinta veroineen; osien värit näkyvät kaavion selitteessä (Siirto ja Energia).
  * Pylväiden alla kulkeva **Ohjaus päällä** -palkki näyttää jaksot, joilla ohjaus on suunnitelman mukaan päällä.
  * Pylväiden ja palkin välissä kulkeva ohut viiva näyttää jaksot, joista halvimmat tunnit valitaan (ohjaustapa *jakson halvimmat tunnit*). Peräkkäiset jaksot erottuvat toisistaan tummana ja vaaleana, ja jaksojen ulkopuolella viivaa ei ole. Viemällä hiiren viivan päälle (kosketusnäytöllä napauttamalla) näet jakson alun ja lopun. Jos koko päivä on yksi jakso, viivaa ei näytetä. Jos omat jaksot menevät limittäin, päällekkäisessä kohdassa näkyy jälkimmäinen jakso.
  * Selitteessä kohdan **Ohjaus päällä** perässä on suluissa päivän suunniteltu kytkentäaika yhteensä, esimerkiksi `(5h 15min)`. Jos omat jaksot menevät limittäin, sama aika lasketaan vain kerran. Tunnin tarkkuudella yhteisaika ottaa huomioon [Ohjausminuutit](#yleiset): jos ne ovat esimerkiksi 30, jokainen päällä oleva tunti lasketaan 30 minuutiksi, vaikka kaavio näyttää koko tunnin. Ohjaus päällä -palkissa jokainen tunti on silloin oma jaksonsa, ja vihje näyttää sen todellisen ajan, esimerkiksi 03:00 - 03:30.
  * Kuluva jakso on korostettu vaalealla kaistalla.
  * Viemällä hiiren pylvään päälle (kosketusnäytöllä napauttamalla) näet kellonajan, hinnan osineen ja ohjauksen. Ohjaus päällä -palkin päällä näet jakson alun, lopun ja keston.
  * Negatiivinen energian hinta näkyy kaaviossa nollana, ks. [Miten negatiivinen sähkön hinta vaikuttaa ohjaukseen?](#miten-negatiivinen-sähkön-hinta-vaikuttaa-ohjaukseen)
* **Keskihinta, halvin ja kallein** valitulta päivältä sekä **ohjauksen keskihinta**: niiden jaksojen hintojen keskiarvo, joilla ohjaus on suunnitelman mukaan päällä. Vertaamalla sitä päivän keskihintaan näet, paljonko ohjaus hyödyttää. Jos ohjaus ei ole päivän aikana lainkaan päällä, kohdassa on viiva.
* **Ohjaustaulukko** kahdessa palstassa (00-12 ja 12-24): hinta ja suunniteltu ohjaus jokaiselle jaksolle.
  * Kuluva jakso on lihavoitu. Pakko-ohjatut tunnit on merkitty `**`.
  * Ohjaustavassa *jakson halvimmat tunnit* rivien taustaväri vaihtuu aina, kun jakso alkaa tai päättyy. Väri ei kerro ohjauksen tilaa. Jos omat jaksot menevät limittäin, väri vaihtuu jokaisella rajalla, eikä siitä näe, kuinka moni jakso on päällekkäin.

* **Alatunniste:** skriptin käynnistysaika ja käyntiaika, muistin käyttö, versio ja alkuperäisen version tekijä. Muistirivillä "käytössä" on skriptin muistin käyttö levossa, "suurin käyttö" korkein arvo käynnistyksen jälkeen ja "käytettävissä" skriptin käytettävissä oleva muisti. Laitteen muut käynnissä olevat skriptit pienentävät sitä. Korkein arvo syntyy yleensä hintoja haettaessa, omalla hintaproxylla käyttöliittymän ensimmäisellä latauksella. Laiteohjelmistosta 2.2.0 alkaen lukemat ovat todellista suurempia, ks. [Muistin käyttö](#muistin-käyttö).

![Tilasivun alatunniste](../img/footer.png)

Kaavio ja taulukko näyttävät suunnitelman nykyisillä hinnoilla ja asetuksilla. Toteutuneet ohjaukset näkyvät Historia-välilehdellä.

### Historia

![Historiasivu](../img/history.png)

* Valitun ohjauksen viimeisimmät tilan muutokset: aika, ohjaus päälle tai pois ja syy.
* Historian pituus on asetus, ks. [Yleiset asetukset](#yleiset-asetukset). Historia on vain laitteen työmuistissa ja tyhjenee, kun skripti käynnistyy uudelleen tai ohjaus otetaan pois käytöstä.
* Rivi, joka on kirjattu ennen kuin laite on saanut kellonajan verkosta (heti käynnistyksen jälkeen), näkyy ajalla `00.00.0000 00:00`.
* Taulukon alla on **hintahaun virheiden määrä** käynnistyksen jälkeen ja ensimmäisen virheen aika, sekä viimeisimmän katkon alku, loppu ja virheiden määrä. Katko tarkoittaa peräkkäisiä epäonnistuneita hakuja ennen seuraavaa onnistunutta hakua. Laskuri on yhteinen kaikille ohjauksille.

**Mitä historiaan kirjataan**

Historia kertoo, milloin lähdön tila on vaihtunut ja miksi lähtö on uudessa tilassaan. Se ei ole loki käyttäjän toimista.

* Rivi kirjataan vain, kun ohjaus vaihtuu päälle tai pois ja lähdön kytkentä onnistuu. Jos tila ei muutu, riviä ei tule. Esimerkiksi pakko-ohjaus pois, kun lähtö on jo pois, ei näy historiassa.
* Selite kertoo uuden tilan syyn, ei sitä, mikä päättyi. Kun pakko-ohjaus perutaan tai sen aika loppuu, ohjaus palaa tavalliseen logiikkaan, ja rivin selite on sen mukainen:

  | Aika | Ohjaus | Selite |
  | --- | --- | --- |
  | 09:36 | Ohjaus päälle | Pakko-ohjaus |
  | 09:36 | Ohjaus pois | Hinta ei halvimpia tällä ajanjaksolla |

* Asetusten tallennus näkyy historiassa vain, jos lähdön tila muuttuu sen seurauksena.
* Jos ohjaukselle ei ole määritetty lähtöä, historiaan ei kirjata mitään.
* Kellonaika on minuutin tarkkuudella. Saman minuutin rivit ovat tapahtumajärjestyksessä, uusin ylimpänä.

## Asetukset

**Ohjaus** on sääntö, joka kytkee yhtä tai useampaa lähtöä sähkön hinnan mukaan. **Lähtö** on Shellyn rele tai virtuaalinen kytkin. Ohjaus ja lähtö eivät siis ole sama asia: yksi ohjaus voi kytkeä useaa lähtöä, ja eri lähdöille voi tehdä omat ohjauksensa.

Ohjauksia voi olla rinnakkain yhdestä neljään. Tämä mahdollistaa esimerkiksi usean lähdön ohjauksen eri säännöillä monikanavaisilla Shelly Pro -malleilla (esimerkiksi Shelly Pro 4PM:n jokaiselle releelle oma ohjaus). Uudessa asennuksessa ohjauksia on yksi, ja lisää saa yleisistä asetuksista.

Asetussivulla on ensin kaikille ohjauksille yhteiset asetukset ja niiden alla sivun ylälaidasta valitun ohjauksen omat asetukset. Numerokenttiin voi kirjoittaa vain kenttään sopivia merkkejä. Desimaalierottimena käy piste tai pilkku.

**Vihjeet:** jos asetuksen nimi on alleviivattu pisteviivalla, sillä on lyhyt vihje. Vihje aukeaa, kun viet hiiren nimen päälle tai napautat nimeä (kosketusnäytöllä). Näkyvissä oleva punainen teksti kentän vieressä on varoitus, ei vihje. Lisäosaversioissa asetussivulla ei ole vihjeitä, jotta skripti ei ylitä Shellyn asettamaa kokorajoitusta.

![Avattu vihje asetuksen nimen alla](../img/hint.png)

**Ohjaustavan asetukset:** sivulla näkyvät vain valitun ohjaustavan asetukset. Kun vaihdat ohjaustapaa valikosta, sen asetukset tulevat näkyviin heti. Muiden ohjaustapojen arvot säilyvät tallessa, mutta eivät vaikuta ohjaukseen.

### Yleiset asetukset

Nämä asetukset ovat samat kaikille ohjauksille.

![Yleiset asetukset](../img/common-settings.png)

| Asetus           | Selite                                                                                                                                                                                                                                                              | Esim. (kuva yllä)       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Hintalähde       | Mistä sähkön hinnat haetaan.<br><br>- **Elering**: hinta-alueiden FI, EE, LV ja LT hinnat Eleringin rajapinnasta kuten ennenkin. Hinta-alue valitaan kentässä "Alue".<br>- **Energy-Charts** (uusi versiossa 11): 40 Euroopan hinta-alueen hinnat suoraan Energy-Chartsin rajapinnasta. Välissä ei tarvita proxya eikä muita ulkoisia palveluita. Hinta-alue valitaan kentässä "Alue". Ks. [Energy-Charts](#energy-charts).<br>- **Oma proxy** (uusi versiossa 11): hinnat haetaan omasta hintaproxysta, jonka osoite annetaan kenttään "Proxyn osoite". Proxy hakee hinnat lähteestä kerran ja jakaa ne kaikille laitteille, ja sen kautta saa lähteiksi myös Nord Poolin ja ENTSO-E:n. Ks. [Oma hintalähde (proxy)](#oma-hintalähde-proxy).<br><br>Kun hintalähdettä vaihtaa, valittu hinta-alue säilyy, jos uudella lähteellä on se (esim. Elering FI -> Energy-Charts FI). Asetukseen tallentuu Eleringillä kuten ennenkin hinta-alue (esim. `fi`), Energy-Chartsilla `ec:<alue>` (esim. `ec:SE3`).<br><br>Hintalähteen tai alueen vaihtaminen hakee hinnat uudelleen. | `Elering`, alue `FI`    |
| Ohjausten määrä  | Montako ohjausta on käytössä (1-4). Jokainen ohjaus vie laitteen muistia noin 700 tavua, vaikka se ei olisi käytössä, joten valitse vain tarvitsemasi määrä. Muutos tulee voimaan heti tallennettaessa.                                                               | `3`<br><br>Uudessa asennuksessa oletus on 1. Kun skripti päivitetään versiosta 3.x, sen kolme ohjausta pysyvät käytössä.<br><br>Uusi ohjaus luodaan oletusasetuksilla, eikä se ole aluksi käytössä. Jos ohjauksella on aiemmin tallennetut asetukset, ne otetaan käyttöön.<br><br>Lisäosa, joka on asetettu ohjaukselle #2, #3 tai #4, toimii vasta, kun määrä on nostettu. |
| Historian pituus | Montako historiariviä muistissa pidetään yhteensä (0, 24, 48, 72 tai 96). Rivit jaetaan tasan käytössä olevien ohjausten kesken: esimerkiksi 24 riviä ja kolme ohjausta tarkoittaa kahdeksaa riviä per ohjaus. Arvolla 0 historiaa ei tallenneta.                            | `96 riviä`              |
| Sähkön ALV       | Käytettävä ALV-% sähkön hinnalle. [%]                                                                                                                                                                                                                               | `25.5`                  |
| Valuutta         | Valuutta, jossa hinnat näytetään ja siirtomaksut sekä hintarajat annetaan (uusi versiossa 11.1.0): **EUR** (oletus), SEK, NOK, DKK, PLN, CZK, HUF, RON tai CHF. Valitun valuutan kurssi näkyy valinnan perässä. Ks. [Valuutta](#valuutta). | `EUR` |
| Siirtomaksut     | Jos haluat että siirtomaksut otetaan huomioon, voit syöttää ne päiväajalle ja muulle ajalle. Nämä lisätään hintoihin ja näkyvät hintakaaviossa omana osanaan. [c/kWh, sis. ALV]<br><br>**Kokonaishinta:** jos haluat tilasivulle todellisen kWh-hinnan, lisää siirtomaksuun myös sähkövero ja huoltovarmuusmaksu. Laske ensin verottomat osat yhteen (siirtomaksu + sähkövero + huoltovarmuusmaksu) ja lisää ALV tähän summaan. Lisää maksut ja verot sekä päivä- että "muu aika" -hintoihin. Halvimpien tuntien valintaan ne eivät vaikuta, mutta kokonaishinnan lukuarvoon sekä hintarajaan vaikuttavat, koska raja verrataan kokonaishintaan.<br><br>Siirtotuotteen valinta. Aikasiirto 07-22 on sama kuin versiossa 3.4.0, ja kausisiirto ma-la tuli versiossa 10.0.0. Muut vaihtoehdot ovat uusia versiossa 11. Päivämaksu on voimassa näinä aikoina, muulloin muun ajan ("muu aika") maksu:<br>- **Aikasiirto, joka päivä 06-22**.<br>- **Aikasiirto, joka päivä 07-22** (oletus), kuten aiemmissa versioissa.<br>- **Aikasiirto, ma-pe 06-22**: viikonloppuna muun ajan maksu.<br>- **Aikasiirto, ma-pe 07-22**: viikonloppuna muun ajan maksu.<br>- **Aikasiirto, ma-pe 07-23**: viikonloppuna muun ajan maksu.<br>- **Aikasiirto, ma-pe 07-23 talviaika**: kellonajat talviajan mukaan, kesäaikana 08-24.<br>- **Kausisiirto, ma-pe 06-22**: vain talvikaudella 1.11.-31.3.<br>- **Kausisiirto, ma-la 07-22**: vain talvikaudella 1.11.-31.3., sunnuntaisin ja kesäkaudella muun ajan maksu.<br><br>Arkipyhiä ei huomioida. Yleissiirrossa (sama maksu koko ajan) valitse **Aikasiirto, joka päivä 07-22** ja anna sama maksu molempiin. Muiden päivien, kuten viikonlopun, omat päivä- ja muun ajan maksut voi asettaa [siirtomaksu-skriptillä](#siirtomaksut-skriptillä). Silloin siirtomaksuja ei muokata tällä sivulla, ja maksujen alla näkyy esim. "Muut päivät (la-su): päivä 3.2 c/kWh, muu 2.1 c/kWh". Monitasoisista tariffeista ks. [Entä jos siirtotariffissa on enemmän kuin kaksi hintaa?](#entä-jos-siirtotariffissa-on-enemmän-kuin-kaksi-hintaa)<br><br>Käytössä olevat päivät ja kellonajat näkyvät maksujen kohdalla. Jos verkkoyhtiösi käyttää muita päiviä, kellonaikoja tai kautta, tai kellonajat ovat talviajan mukaiset myös kesällä, ne voi muuttaa [siirtomaksu-skriptillä](#siirtomaksut-skriptillä). Muut asetukset näkyvät valinnassa nimellä **Muu (etäasetus)**. Jos valitset ja tallennat valmiin vaihtoehdon, se korvaa etäasetuksella tehdyt päivät ja kellonajat sekä kausisiirrossa kauden. Etäasetuksen voi valita uudelleen, kunnes sivu ladataan uudelleen; sen jälkeen se asetetaan uudelleen skriptillä. | `Aikasiirto, joka päivä 07-22`<br>päivä: `7.45` <br> muu aika: `5.68` |
| Värimaailma      | Käyttöliittymän värit (uusi versiossa 11): **Vihreä** (kuten ennen), **Hiekka**, **Vaalea**, **Tumma** tai **Automaattinen** (vaalea tai tumma selaimen tai järjestelmän tilan mukaan). Vaalea on Googlen Material 3 -tyylinen (sinertävät harmaat ja vaaleansininen palkki), Hiekka lämmin beige ja ruskea, Tumma neutraaleja harmaita kuten Officessa ja Windowsissa.<br><br>Uudessa asennuksessa laitteen oletus on Hiekka. Versiosta 3.x tai 10.0.0 päivitetyssä laitteessa se on Vihreä kuten ennen, kunnes valitset toisin.<br><br>Valinta otetaan käyttöön ja tallennetaan tähän selaimeen heti (ei laitteeseen). **Laitteen oletus** (suluissa laitteen nykyinen asetus) näkyy kaikissa selaimissa, joille ei ole valittu omaa värimaailmaa. Kun rastittaa **tee laitteen oletukseksi** ja tallentaa, valinnasta tulee laitteen oletus, ja selain seuraa jatkossa sitä. | `Hiekka` |

Asetusten tallennus hakee hinnat uudelleen vain, kun hintalähde, alue tai proxyn osoite vaihtuu. ALV:n ja siirtomaksujen muutos lasketaan muistissa olevista hinnoista.

### Valuutta

Uusi versiossa 11.1.0. Hintalähteet antavat hinnat euroina. Jos valuutaksi valitaan muu kuin euro, hinnat näytetään valitussa valuutassa, ja siirtomaksut sekä hintarajat annetaan siinä. Yksikkö on valuutan sadasosa kilowattitunnilta:

| Valuutta | Yksikkö |
| --- | --- |
| EUR | c/kWh |
| SEK | öre/kWh |
| NOK, DKK | øre/kWh |
| PLN | gr/kWh |
| CZK | hal/kWh |
| HUF | fillér/kWh |
| RON | bani/kWh |
| CHF | Rp/kWh |

Tässä ohjeessa yksikkö c/kWh tarkoittaa silloin valitun valuutan yksikköä.

Valuutta ei vaikuta suoraan ohjaukseen. Skripti laskee ohjauksen euroina: siirtomaksut ja hintarajat muunnetaan euroiksi, ja hinnat muunnetaan näytettäessä valittuun valuuttaan samalla kurssilla. Siirtomaksut ja hintarajat pysyvät valitussa valuutassa samoina, vaikka kurssi muuttuu.

**Kurssi:** käytössä on Euroopan keskuspankin viitekurssi, jonka skripti hakee [Frankfurter](https://frankfurter.dev)-palvelusta juuri ennen hintojen hakua. Jos haku epäonnistuu, se yritetään uudelleen 5 minuutin kuluttua, ja sillä välin käytetään edellistä kurssia. Kurssi näkyy asetussivulla valuutan perässä, esimerkiksi `1 EUR = 11.2745 SEK`.

**Varakurssi:** kurssi tallennetaan laitteen muistiin, kun se on muuttunut yli 2 % edellisestä tallennetusta. Pienemmät muutokset eivät kirjoita laitteen pysyvään muistiin. Käynnistyksessä skripti käyttää tallennettua kurssia, kunnes uusi on haettu, joten hinnat ja ohjaus toimivat, vaikka kurssipalvelu ei vastaisi. Jos tallennettua kurssia ei ole, esimerkiksi kun valuutta on juuri vaihdettu asetusskriptillä, hintoja ei haeta ennen kuin kurssi on saatu.

**Valuutan vaihto:** kun valuutan vaihtaa asetussivulla, lomakkeen siirtomaksut ja hintarajat muunnetaan uuteen valuuttaan päivän kurssilla, joten ohjaus pysyy samana. Arvot pyöristetään kahteen desimaaliin, joten tarkista ne ennen tallennusta. Selain hakee kurssin suoraan Frankfurter-palvelusta. Jos haku ei onnistu, valuutta ei vaihdu, ja sivulla näkyy ilmoitus "Valuuttakurssia ei saatu". Asetusskriptillä vaihdettaessa arvoja ei muunneta, joten anna ne samalla uudessa valuutassa.

![Valuuttana SEK: kurssi valinnan perässä ja siirtomaksut öreinä](../img/currency.png)

**Ei käytössä -arvot:** Aina päällä -rajan arvo -999 ja maksimihinnan arvo 999 tarkoittavat, että rajaa ei käytetä, eikä niitä muunneta valuutasta toiseen. Myös -9999 ja -99999 sekä 9999 ja 99999 tallennetaan näiksi arvoiksi, koska valuutoissa, joissa hinnat ovat suuria lukuja, ne ovat luontevia ei käytössä -arvoja. Jos haluat todellisen rajan 999, anna esimerkiksi 998.99 tai 999.01.

**Muut rajapinnat:** asetusskriptillä ja pyynnöllä `r=w` annetut siirtomaksut ja hintarajat ovat valitussa valuutassa kuten asetussivullakin. Asetusskriptillä valuutta annetaan tunnuksena, esimerkiksi `SEK`. Muu kuin asetussivun valuutan tunnus tallentuu euroksi. Tila `r=s`, lisäosien `_`-olio ja hintaproxyn muoto käyttävät aina euroja.

### Hintalähteet

Hintalähde koskee koko ratkaisua: mistä hinnat tulevat, mitä laitteita tai palveluita tarvitaan ja montako laitetta hintoja käyttää. Valitse ensin, sopiiko suora haku skriptiin (vaihe 1). Jos ei, valitse, missä hinnat haetaan (vaihe 2) ja mistä lähteestä (vaihe 3).

#### Vaihe 1: hinnat suoraan skriptiin

Suositus aina, kun se soveltuu: ei muita laitteita eikä palveluita.

| Lähde | Alueet | Edut | Rajoitteet | Suositus |
|---|---|---|---|---|
| **Elering** | FI, EE, LV, LT | Ei mitään asennettavaa eikä rekisteröitymistä. Viron kantaverkkoyhtiön virallinen palvelu. Ei pyyntörajaa. Huomisen hinnat klo 15:05 mennessä | Vain neljä aluetta. Raskain hintahaku: muistia jää vähiten varalle | Suomi ja Baltia: oletus |
| **[Energy-Charts](#energy-charts)** | 40 Euroopan aluetta | Ei mitään asennettavaa eikä rekisteröitymistä. Kevyt hintahaku | Pari pyyntöä minuutissa koko kotiverkosta. Huomisen hinnat klo 15-16. Osalla alueista hintoja saa käyttää vain yksityisesti. Tutkimuslaitoksen palvelu ilman palvelulupausta | Muut alueet, kun laitteita on yksi tai muutama |

Suora haku ei sovellu, jos:
- Energy-Chartsia käyttäviä laitteita on samassa kotiverkossa useita (pyyntöraja)
- skriptimuistia on alle noin 25 kt ja ohjauksia on useita (näkyy tilasivun alatunnisteessa, ks. [Muistin käyttö](#muistin-käyttö))
- aluetta ei ole Eleringillä eikä Energy-Chartsissa, kuten Pohjois-Makedonia
- haluat varalähteen tai hinnat myös muihin sovelluksiin, esimerkiksi Home Assistantiin tai Node-REDiin.

Silloin hinnat haetaan kerran yhteen paikkaan, ja laitteet hakevat ne sieltä (vaiheet 2 ja 3).

#### Vaihe 2: missä hinnat haetaan

| Vaihtoehto | Mitä tarvitaan | Hintalähteet | Edut | Huonot puolet |
|---|---|---|---|---|
| **[Toinen Shelly-rele](#toinen-shelly-rele-hintalähteenä)** (päälaite, PriceShift) | Ei mitään: yksi omista Shelly-releistäsi, jossa on PriceShift, toimii lähteenä | Sama kuin päälaitteella (Elering, Energy-Charts tai oma proxy) | Ei asennettavaa. Helpoin tapa useammalle laitteelle | Päälaitteen pitää olla päällä ja verkossa. Ei tuo uusia alueita |
| **[Erillinen Shelly](../proxy/README.fi.md#shellyssä)** (esim. The Pill) | Vapaa Shelly, johon asennetaan proxyskripti | Nord Pool, Energy-Charts | Edullinen, pieni virrankulutus, ei muuta laitteistoa | ENTSO-E ei mahdu Shellyn muistiin. Ei samaan laitteeseen PriceShiftin kanssa |
| **[Node.js](../proxy/README.fi.md#nodejsllä)** (Raspberry Pi, Linux, NAS) | Aina päällä oleva kone. Valmis asennuspaketti | Nord Pool, ENTSO-E, Energy-Charts | Kaikki lähteet ja alueet. Hinnat myös JSON- ja CSV-muodossa muihin sovelluksiin | Vaatii oman koneen ja vähän ylläpitoa |
| **[Home Assistant -lisäosa](https://github.com/mattik-gh/priceshift-proxy-for-ha)** | Home Assistant OS tai Supervised | Nord Pool, ENTSO-E, Energy-Charts | Helppo, jos Home Assistant on jo käytössä. Päivitykset lisäosana | Toimii vain, kun Home Assistant on päällä |

#### Vaihe 3: mistä proxy hakee hinnat

| Lähde | Alueet | Rekisteröinti | Edut | Huonot puolet | Missä toimii |
|---|---|---|---|---|---|
| **Nord Pool** | 21 (Pohjoismaat, Baltia ja osa Keski-Euroopasta) | Ei | Sähköpörssin oma tieto | Epävirallinen rajapinta, joka voi muuttua. Raskas Shellyssä | Shelly, Node.js, Home Assistant |
| **[ENTSO-E](../proxy/README.fi.md#entso-e)** | 40 (myös MK) | Maksuton token | Virallinen rajapinta, eniten alueita | Tokenin hankinta. Ei Shellyssä | Node.js, Home Assistant |
| **Energy-Charts** | 40 (myös CH) | Ei | Kevyin, sopii hyvin Shellyyn. Pyyntöraja ei haittaa, koska proxy hakee hinnat kerran kaikille | Osalla alueista hintoja saa käyttää vain yksityisesti | Shelly, Node.js, Home Assistant |

Alueet lähteittäin: [proxy/README.fi.md](../proxy/README.fi.md#tuetut-alueet).

Esimerkkejä:
- Suomi, yksi tai useampi laite: Elering suoraan.
- Ruotsi, yksi laite: Energy-Charts suoraan.
- Ruotsi, kolme laitetta: yksi laite hakee Energy-Chartsista, kaksi muuta hakevat siltä (toinen Shelly-rele hintalähteenä).
- Home Assistant jo käytössä: Home Assistant -lisäosa ja Nord Pool.
- Raspberry Pi jo käytössä: Node.js-proxy.

### Energy-Charts

Uusi versiossa 11. [Energy-Charts](https://www.energy-charts.info) on saksalaisen Fraunhofer ISE -tutkimuslaitoksen palvelu, jonka avoimesta rajapinnasta saa 40 Euroopan hinta-alueen vuorokausimarkkinan hinnat ilman rekisteröitymistä. Shelly hakee hinnat suoraan, eikä välissä tarvita proxya eikä muita ulkoisia palveluita.

Käyttöönotto: valitse asetussivulla Hintalähde: **Energy-Charts** ja kenttään **Alue** oma hinta-alueesi. Alueet ovat FI, EE, LV, LT, SE1-SE4, NO1-NO5, DK1, DK2, DE-LU, NL, BE, FR, AT, CH, PL, CZ, SK, HU, SI, HR, RS, ME, RO, BG, GR, ES, IT-NORD, IT-CNOR, IT-CSUD, IT-SUD, IT-SICI, IT-SARD ja IT-CALA. Alueiden tunnisteet ovat yleisesti käytettyjä, ja ne ovat samat kaikkialla asetuksissa. Jos Energy-Charts käyttää alueesta eri tunnistetta, skripti muuntaa tunnisteen taustalla palveluun sopivaksi. Asetukseen tallentuu `ec:<alue>`, esim. `ec:SE3`.

Hinnat haetaan laitteen omalle vuorokaudelle (laitteen aikavyöhykkeen mukaan). Skripti tarkistaa vastauksen ennen käyttöönottoa: koko päivän hinnat tasavälein, ja jokainen hinta on luku. Puuttuva hinta hylkää vastauksen, eikä virheellinen vastaus muuta käytössä olevia hintoja. Tilasivulla hintalähteenä näkyy esim. `Energy-Charts SE3` ja välilehtien palkissa `Alue SE3`.

Energy-Charts sallii yhdestä osoitteesta vain muutaman pyynnön minuutissa, marraskuussa 2026 kaksi. Siksi hakuajat määräytyvät näin:
- **Huomisen hinnat haetaan klo 15:00-16:00.** Jokaisella laitteella on tällä tunnilla oma kiinteä hakuaikansa, joka lasketaan laitteen MAC-osoitteesta (esim. klo 15:32). Huomisen hinnat tulevat siis näkyviin laitteen omana hakuaikana, viimeistään klo 16:00.
- **Huomisen hinnat tarkistetaan vielä kerran klo 22:50-23:50**, laitteen omana aikana. Myöhäinen korjaus tulee näin käyttöön ennen vuorokauden vaihdetta. Keskiyön jälkeen hintoja ei haeta uudelleen.
- **Käynnistyksen jälkeen** ensimmäinen haku odottaa laitekohtaisen viiveen (0-2 minuuttia), jotta sähkökatkon jälkeen yhtä aikaa käynnistyvät laitteet eivät hae samalla hetkellä. Silloin haetaan tämän päivän hinnat. Jos laitteen oma huomisen hakuaika on jo ohi, huomisen hinnat haetaan kaksi minuuttia myöhemmin (2-4 minuuttia käynnistyksestä), jotta kaikkien laitteiden tämän päivän hinnat, joita ohjaus tarvitsee heti, haetaan ensin.
- Jos lähde vastaa, että pyyntöjä on liikaa (429), seuraava haku tehdään aikaisintaan lähteen ilmoittaman ajan kuluttua (otsake Retry-After, enintään tunti).

Saman kotiverkon laitteet näkyvät Energy-Chartsille samana osoitteena. Kun laitteita on useita, suositellaan omaa hintaproxya tai [toista Shelly-relettä hintalähteenä](#toinen-shelly-rele-hintalähteenä): näin hinnat haetaan lähteestä vain kerran ja jaetaan siitä kaikille laitteille. Kumpikaan ei kuitenkaan ole pakollinen, ja epäonnistunut haku yritetään uudelleen kuten muillakin lähteillä.

Rajapinnan poistuminen: Energy-Charts ilmoittaa rajapinnan poistumisesta vähintään kuusi kuukautta etukäteen vastauksen kentällä `deprecated`. Silloin tilasivulla näkyy punaisella "Energy-Charts ilmoittaa rajapinnan poistuvan - päivitä skripti tai käytä toista hintalähdettä", lokiin kirjoitetaan ilmoitus ja tilassa on `s.ed` = `1`. Hinnat haetaan ja niitä käytetään kuten ennenkin.

Käyttöehdot: Energy-Chartsin hintatiedot ovat osalla alueista vapaasti käytettävissä (CC BY 4.0), muilla alueilla vain yksityiseen ja sisäiseen käyttöön. Ehdot kerrotaan rajapinnan jokaisessa vastauksessa (kenttä `license_info`) ja Energy-Chartsin sivuilla. PriceShift on tarkoitettu oman kodin ohjaukseen; tarkista ehdot, jos käyttötarkoitus on muu.

### Oma hintalähde (proxy)

Uusi versiossa 11. Aiemmin ainoa hintalähde Elering antaa hinnat vain Suomelle ja Baltian maille. Muiden hinta-alueiden, kuten Ruotsin, Norjan ja Tanskan, hinnat saadaan nyt suoraan [Energy-Chartsista](#energy-charts) tai omalla hintaproxylla: palvelulla, joka hakee hinnat lähteestä, pitää ne tallessa ja antaa ne edelleen valmiiksi jäsenneltyinä Shellyjen PriceShift-skripteille. Suomessa ja Baltiassa oletus on edelleen Elering, ja vaihtoehtoisesti hinnat voi hakea Energy-Chartsista, joten proxya ei yleensä tarvita.

Valmiit proxyskriptit hakevat hinnat Nord Poolista, Energy-Chartsista tai ENTSO-E:n virallisesta rajapinnasta. Nord Pool- ja Energy-Charts-proxy toimivat myös Shellyssä, ENTSO-E-proxy Node.js:llä ja Home Assistantissa. Proxyn voi ajaa myös Home Assistantissa valmiina lisäosana: [priceshift-proxy-for-ha](https://github.com/mattik-gh/priceshift-proxy-for-ha). Asennus, tuetut alueet ja rajapinta omaa proxya varten: **[proxy/README.fi.md](../proxy/README.fi.md)**.

Käyttöönotto: valitse asetussivulla Hintalähde: **Oma proxy** ja anna proxyn osoite avaimineen sellaisena kuin proxy sen antaa, esimerkiksi `http://192.168.1.50/script/1/prices?k=<avain>`. Osoite tarkistetaan, kun kentästä poistutaan: laite hakee siitä tämän päivän hinnat, ja tulos näkyy kentän alla (esim. "OK: 96 hintaa"). Tarkistus ei muuta asetuksia. Osoitteen pitää alkaa `http://` tai `https://`, se voi olla enintään 64 merkkiä (ilman avainta), eikä siinä saa olla välilyöntejä eikä merkkiä `#`. Osoitteessa saa olla omia parametreja (`?`). Asetussivu varoittaa, jos proxyn ja tämän laitteen kellot eroavat yli 10 minuuttia.

![Oma proxy asetuksissa: proxyn osoite ja tarkistuksen tulos](../img/proxy-settings.png)

Tilasivulla hintojen päivitysajan perässä näkyy hintalähde ja alue: Eleringin hinnoilla `Elering FI`, Energy-Chartsin hinnoilla `Energy-Charts SE3`, omalla proxylla sen kertoma lähde ja alue, esim. `Nord Pool SE3` tai `ENTSO-E SE3`, tai `oma proxy`, jos proxy ei kerro lähdettä. Välilehtien palkin oikeassa reunassa näkyy hinta-alue, esim. `Alue SE3` (kapealla näytöllä pelkkä tunniste). Skripti tarkistaa proxyn vastauksen ennen käyttöönottoa, eikä virheellinen vastaus muuta käytössä olevia hintoja.

Skripti hakee Eleringiltä vain maat Suomi, Viro, Latvia ja Liettua ja Energy-Chartsista vain kelvollisella aluetunnisteella (isoja kirjaimia, numeroita ja `-`, enintään 7 merkkiä). Jos hintalähde, alue tai proxyn osoite ei kelpaa (esimerkiksi käsin muokattu asetus), hintoja ei haeta lainkaan, ohjaus toimii varmuustuntien mukaan ja tilasivulla näkyy "Hintalähde ei kelpaa".

### Toinen Shelly-rele hintalähteenä

Uusi versiossa 11. Saman kodin Shelly-rele, jossa on PriceShift, voi toimia muiden laitteiden hintalähteenä kuten oma hintaproxy: yksi laite, päälaite (main), hakee hinnat lähteestä, ja muut laitteet, asiakaslaitteet (client), hakevat ne päälaitteelta. Erillistä proxya ei tarvita. Tämä on tarkoitettu hintalähteille, joilla on pyyntöraja, kuten [Energy-Charts](#energy-charts): lähteestä hakee vain yksi laite. Eleringin ja oman proxyn kanssa tätä ei yleensä tarvita, koska jokainen laite voi hakea niistä suoraan, mutta se on mahdollista.

Käyttöönotto asiakaslaitteessa: valitse asetussivulla Hintalähde: **Oma proxy** ja anna osoitteeksi päälaitteen skriptin osoite, esim. `http://192.168.1.50/script/1`. Osoite on sama kuin päälaitteen käyttöliittymällä. Avainta ei tarvita. Päälaitteeseen ei tarvitse tehdä mitään. Jos päälaitteeseen on asetettu laitteen salasana, tunnukset annetaan osoitteessa kuten proxylle: `http://admin:<salasana>@192.168.1.50/script/1`, ks. [proxy/README.fi.md](../proxy/README.fi.md) (kohta "Proxy-Shelly salasanalla").

- Päälaite antaa muistissa olevat tämän päivän ja huomisen hinnat pakattuina samassa muodossa kuin hintaproxy. Asiakaslaitteen tilasivulla näkyy alkuperäinen lähde (esim. `Energy-Charts SE3`), ja hintojen päivitysaika on se aika, jolloin päälaite haki hinnat lähteestä.
- Jos päälaitteella ei vielä ole pyydetyn päivän hintoja, se kertoo, milloin kannattaa kysyä uudelleen (vastaus 503 ja otsake Retry-After): huomisen hinnoille päälaitteen oma hakuaika + 30 s. Asiakaslaite odottaa sen ilman virhettä ja kirjaa lokiin yhden rivin, esim. `prices not available yet, next request 15:32`. Energy-Chartsia käyttävän päälaitteen asiakaslaite saa siis huomisen hinnat puoli minuuttia päälaitteen jälkeen.
- Jos päälaite on juuri hakemassa hintoja itse, se vastaa "kiireinen" (503 ilman otsaketta). Asiakaslaite yrittää uudelleen 5 sekunnin päästä, ja yritys näkyy virheenä tilastossa.
- Päälaite antaa päivän omalla aikavyöhykkeellään. Saman kodin laitteilla aikavyöhyke on sama.
- Päälaite voi itse käyttää omaa proxya. Älä tee silmukoita: jos päälaite hakee hintansa asiakaslaitteelta tai kaksi laitetta toisiltaan, kumpikaan ei saa hintoja.
- Päälaitteen muistin käyttö kasvaa vain hetkellisesti vastausta kohden (alle 1 kt). Asiakaslaitteen hintahaun huippu on pieni kuten omalla proxylla.

### Ohjauskohtaiset asetukset

Nämä asetukset ovat ohjauskohtaisia.

![Ohjauskohtaiset asetukset](../img/instance-settings.png)

#### Yleiset

| Asetus            | Selite                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Esim.                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Käytössä          | Onko valittu ohjaus käytössä.<br><br>Pois käytöstä ohjaus ei ohjaa lähtöjään, joten ne jäävät viimeiseen tilaansa, ja ohjauksen historia tyhjenee.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `Kyllä`                                                            |
| Nimi              | Ohjauksen nimi, joka näkyy sivun ylälaidan valikossa.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `Varaaja`                                                       |
| Ohjaustapa        | Millä ohjaustavalla lähtöä ohjataan.<br><br>Selitykset taulukon alapuolella.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `jakson halvimmat tunnit`                                       |
| Ohjattavat lähdöt | Mitä ohjaus kytkee: yksi tai useampi Shelly-releen **lähtö**. Lähtö on releen yksittäinen kytkin eli kanava, johon ohjattava laite kytketään. Esimerkiksi Shelly 1:ssä on yksi lähtö ja Shelly Pro 4PM:ssä neljä. Lähdöt numeroidaan nollasta: ensimmäinen lähtö on `0`, toinen `1` ja niin edelleen, samoin kuin Shellyn omassa hallinnassa (esim. Output 0 tai Switch 0).<br><br>**Yksi ohjaus voi kytkeä useaa lähtöä**, kun niitä halutaan ohjata saman suunnitelman mukaan. Samanlaista ohjausta ei silloin tarvitse tehdä jokaiselle lähdölle erikseen, ja asetukset muutetaan yhdestä paikasta. Kirjoita numerot pilkulla erotettuna (enintään 4), esim. `0,1`. Oma ohjaus tarvitaan vain lähdölle, jota ohjataan eri säännöillä.<br><br>Esimerkkejä:<br>- Shelly 1 tai Shelly Plus 1 (yksi lähtö): `0`<br>- Shelly Pro 2, molemmat lähdöt samalla ohjauksella: `0,1`<br>- Shelly The Pill: pinnin 1 lähtö on `201`<br>- Virtuaalinen kytkin `boolean:200`: `6200` (ks. alla)<br><br>**Virtuaalinen kytkin** (uusi versiossa 11) ei kytke sähköä. Se on Shellyn hallinnassa luotava päälle/pois-tieto, jota esimerkiksi Home Assistant tai Shellyn omat toiminnot voivat käyttää. Näin ohjauksen tilaa voi käyttää muuhunkin kuin releen kytkemiseen. Luo kytkin Shellyn hallinnassa (Components → Add → Boolean), skripti ei luo sitä. Asetukseen kirjoitetaan 6000 + komponentin numero: `boolean:200` on `6200`. Lisäys 6000 erottaa virtuaaliset kytkimet releen lähdöistä, koska niillä voi olla samoja numeroita (esim. The Pillin lähtö `switch:201` ja virtuaalinen `boolean:201`). Skripti asettaa kytkimen päälle (`true`) tai pois (`false`) kuten lähdön. Releen lähtöjä ja virtuaalisia kytkimiä voi olla samassa listassa, esim. `0,6200`. Ks. [Miten saan ohjauksen tilan Home Assistantiin?](#miten-saan-ohjauksen-tilan-home-assistantiin) Numeroita 7000 ja sitä suurempia ei hyväksytä.<br><br>Kenttään voi kirjoittaa vain numeroita ja pilkkuja. Numeroiden oikeellisuutta ei tarkisteta tallennettaessa, mutta tilasivu varoittaa, jos lähtöä ei löydy laitteesta. Tyhjä kenttä tallentuu lähtönä `0`.<br><br>Lähdöt, joita ei ole minkään ohjauksen listassa, jäävät skriptiltä koskematta. Niitä voi ohjata esimerkiksi Shellyn omilla ajastuksilla.<br><br>Yksi lähtö saa olla vain yhden ohjauksen listassa. Jos kaksi ohjausta ohjaa samaa lähtöä, viimeksi ajettu ohjaus määrää lähdön tilan, myös oman jaksonsa ulkopuolella (ks. [omavalintaiset jaksot](#jakson-halvimmat-tunnit---omavalintaiset-jaksot)). | `0`                                                             |
| Lähdön ohjaus     | Ohjataanko relelähtö aina haluttuun tilaan vai ainoastaan jos tila muuttuu.<br><br>- **Aina tarkistaessa:** Lähtö asetetaan uudelleen haluttuun tilaan tunnin, 30 minuutin tai 15 minuutin välein (asetuksen **Hinnan tarkkuus** mukaan), vaikka ohjauksen tila ei muuttuisi. Jos lähtöä on välillä ohjattu muualta, esimerkiksi Shellyn sovelluksesta tai hallintasivulta, muutos kumoutuu seuraavalla kerralla.<br>- **Vain muuttuessa:** Lähtö asetetaan vain, kun ohjauksen tila vaihtuu. Lähtöä voi välillä ohjata myös muualta, ja muutos pysyy voimassa, kunnes ohjauksen tila seuraavan kerran vaihtuu.                                                                                                                                                                                 | `aina tarkistaessa`                                             |
| Hinnan tarkkuus   | Millä tarkkuudella hintaa käytetään. Ohjaus tarkistetaan ja lähtö voi vaihtua tällä välillä.<br><br>- **Tunnin keskiarvo:** tunnin neljän varttihinnan keskiarvo. Lähtö voi kytkeytyä kerran tunnissa. Toimii kuten alkuperäinen versio.<br>- **30 min keskiarvo:** kahden vartin keskiarvo, jaksot alkavat aina tasalta tai puolelta. Lähtö voi kytkeytyä kahdesti tunnissa.<br>- **15 min hinta:** jokaisen vartin oma hinta. Lähtö voi kytkeytyä jopa neljästi tunnissa.<br><br>Varmuustunnit ja pakko-ohjatut tunnit ovat aina kokonaisia tunteja.              | `tunnin keskiarvo`                                              |
| Ohjausminuutit    | Käytössä vain, kun hinnan tarkkuus on tunnin keskiarvo.<br><br>Määrittää kuinka monta minuuttia tunnista ohjaus on päällä. Jos tunti on turhan pitkä aika pitää lähtöä päällä, voidaan aika muuttaa lyhyemmäksi. Asetus vaikuttaa kaikkiin ohjaustapoihin, pois lukien tilapäinen pakko-ohjaus ja hätätilaohjaus (kun kellonaikaa ei tiedetä). [min]<br><br>Esimerkiksi arvolla 30 lähtö on päällä jokaisen valitun tunnin ensimmäiset 30 minuuttia ja pois tunnin loppuajan. Näin käyntiaika jakautuu useammalle halvalle tunnille: neljä halvinta tuntia 30 minuuttia kerrallaan antaa saman käyntiajan kuin kaksi kokonaista tuntia, mutta tasaisempana, ja tunnin tehohuippu jää pienemmäksi.                                                                                                                                  | `60`                                                            |
| Käänteinen ohjaus | Jos ruksittu, ohjaus toimii käänteisesti normaaliin nähden. Tällöin lähtökohta on, että lähtö on päällä.<br><br>- **Varmuustunnit**: Lähtö ohjataan varmuustunneilla pois päältä<br>- **Hätätilaohjaus**: Lähtö on päinvastainen asetukseen nähden<br>- **Pakko-ohjatut tunnit**: Tunti, jolle on valittu päälle, ohjaa lähdön pois päältä, ja päinvastoin<br>- **Tilapäinen pakko-ohjaus**: Ei käänny. Päällä- ja Pois-painikkeet ohjaavat lähdön tilaa suoraan<br>- **Käsiohjaus**: Lähtö on päinvastainen asetukseen nähden<br>- **Hintaraja**: Jos hinta on alle rajan, lähtö asetetaan pois päältä<br>- **Jakson halvimmat tunnit**: Jos nykyinen tunti on halvimpia tunteja, lähtö asetetaan pois päältä | `Ei`                                                            |
| Varmuustunnit     | Jos sähkön hintaa ei tiedetä, ohjataan lähtö näillä tunneilla päälle.<br><br>Esim. hintoja ei ole saatu lainkaan tai nettiyhteys on ollut poikki vuorokauden vaihtuessa.                                                                                                                                                                                                                                                                                                                                                                                          | `01:00-07:00`                                                   |
| Hätätilaohjaus    | Jos Shelly ei jostain syystä tiedä kellonaikaa, ohjataan lähtö tähän tilaan varmuuden vuoksi.<br><br>Esim. jos sähkökatkon jälkeen nettiyhteys ei palaudu (ei hintoja eikä kellonaikaa).<br><br>Laitteen käynnistyksen jälkeen odotetaan kellonaikaa kolme minuuttia ennen kuin tätä käytetään, koska kellonaika tulee yleensä sekunneissa, ja sähkökatkon jälkeen myös reititin tarvitsee aikaa käynnistyä. Sinä aikana lähtö on Shellyn oman käynnistysasetuksen mukaisessa tilassa.                                                                                                                                                                                                                                                                                                                                                                          | `Päällä`                                                            |
| Pakko-ohjatut tunnit | Voidaan määrittää tunnit, jolloin ohjaus asetetaan joko päälle tai pois riippumatta sähkön hinnasta ja muista ohjauksista. Vain [tilapäinen pakko-ohjaus](#tilapäinen-pakko-ohjaus) ohittaa ne.<br><br>Esim. jos haluat lämmittää varaajaa joka aamu tai estää ohjauksen tiettynä osana vuorokaudesta.                                                                                                                                                                                                                                                                                                         | `05:00-07:00` ja `19:00-21:00` päällä<br><br>`01:00-02:00` pois |

#### Toiminta sähkökatkon jälkeen

**Sähkökatkon jälkeen** hintaohjaus alkaa heti, kun verkkoyhteys on palannut, laite on saanut kellonajan ja hinnat on haettu; tavallisesti tähän menee alle puoli minuuttia. Siihen asti lähtöä ohjataan näin:

- Kunnes kellonaika on saatu, kuitenkin enintään kolme minuuttia laitteen käynnistyksestä, skripti ei ohjaa lähtöä, vaan se on Shellyn omassa asetuksessa määritetyssä käynnistystilassa (lähdön asetus *Action on power on*). Tavallisesti kellonaika saadaan sekunneissa, kun verkkoyhteys on palautunut.
- Kun kellonaika on saatu, skripti hakee ensin hinnat ja ohjaa lähtöä vasta sen jälkeen suoraan hintojen mukaan, kun hinnat ja kellonaika ovat tiedossa. Jos hinnat tulevat viiveellä, esimerkiksi Energy-Chartsin laitekohtaisen viiveen takia tai koska proxylla tai toisella Shelly-releellä ei vielä ole hintoja, skripti odottaa koskematta lähtöön enintään kolme minuuttia kellonajan saamisesta.
- Vain jos hintojen haku epäonnistuu kolmesti peräkkäin (noin 15 sekuntia) tai hintoja ei ole saatu kolmessa minuutissa, lähtöä ohjataan varmuustuntien mukaan, kunnes hinnat saadaan. Hakua yritetään uudelleen, ks. [Miksi hintatietoja ei saada?](../README.fi.md#miksi-hintatietoja-ei-saada).
- Jos kellonaikaa ei saada kolmen minuutin kuluessa laitteen käynnistyksestä, lähtöä ohjataan hätätilaohjauksen mukaan, kunnes kellonaika saadaan.
- Käsiohjaus toimii heti ilman kellonaikaa ja hintoja.

Aseta Shellyn lähdön käynnistystila (*Action on power on*), hätätilaohjaus ja varmuustunnit, jotta toiminta katkojen aikana on haluamasi: ne määräävät lähdön tilan tässä järjestyksessä, kunnes hinnat on saatu. Toipuminen on vakaampaa ja nopeampaa, kun reititin, muut verkon laitteet sekä mahdollinen oma [hintaproxy](../proxy/README.fi.md) ovat UPS-varmennetussa sähkössä: silloin Shelly saa kellonajan ja hinnat heti käynnistyttyään. Hintoja ei tallenneta laitteen pysyvään muistiin.

#### Käsiohjaus

Voimassa, jos valittu ohjaustapa on käsiohjaus.

Käsiohjauksella lähtö ohjataan käyttöliittymältä asetettuun tilaan.

![Käsiohjauksen asetukset](../img/mode-manual.png)


| Asetus | Selite                            | Esim. (kuva yllä) |
| ------ | --------------------------------- | ----------------- |
| Ohjaus | Asetetaanko lähtö päälle vai pois | `Päällä`              |

#### Hintaraja

Voimassa, jos valittu ohjaustapa on hintaraja.

Hintarajaohjauksella lähtö asetetaan päälle, jos sähkön hinta on rajalla tai sen alle. Hinta on valitun hinnan tarkkuuden mukainen: tunnin keskiarvo, 30 minuutin keskiarvo tai 15 minuutin hinta.

![Hintarajan asetukset](../img/mode-price-limit.png)

| Asetus    | Selite                                                                                                                                             | Esim. (kuva yllä) |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Hintaraja | Hinta, jossa ja jonka alla lähtö asetetaan päälle. [c/kWh]<br><br>Voit syöttää tähän myös arvon `avg`, jolloin rajana on päivän keskihinta. Raja voi olla myös negatiivinen. | `8`            |

#### Jakson halvimmat tunnit

Voimassa, jos valittu ohjaustapa on jakson halvimmat tunnit.

Jakson halvimmat tunnit -ohjauksella vuorokausi jaetaan osiin. Lähtö ohjataan päälle jokaisen osan halvimpina aikoina. Lisäksi voidaan määrittää raja, jonka alla ohjaus on aina päällä.

Jos hinnan tarkkuus on 30 tai 15 minuuttia, valinta tehdään puolituntisista tai varteista: esimerkiksi tuntimäärä 2 tarkoittaa 15 minuutin tarkkuudella jakson kahdeksaa halvinta varttia, jotka voivat olla hajallaan.

Vuorokausi voidaan jakaa tasaisiin osiin, esimerkiksi 8 tunnin jaksoihin, tai syöttää omat käytettävät aikavälit, esimerkiksi aamuun ja iltaan.

![Jakson halvimpien tuntien asetukset](../img/mode-cheapest.png)

| Asetus            | Selite                                                                                                                                                                                                                                                                                                                       | Esim. (kuva yllä) |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Ajanjakso         | Minkä mittaisiin jaksoihin vuorokausi jaetaan. Jokaiselta jaksolta haetaan sitten halvimmat ajat (tunnit, puolituntiset tai vartit hinnan tarkkuuden mukaan). [h]<br><br>Vaihtoehdot: 24, 12, 8, 6, 4, 3 ja 2 h sekä `oma valinta (1 jakso)` ja `oma valinta (2 jaksoa)`. Omalla valinnalla kellonajat voidaan syöttää itse. Katso lisätietoa kappaleesta [Jakson halvimmat tunnit - omavalintaiset jaksot](#jakson-halvimmat-tunnit---omavalintaiset-jaksot) | `6`               |
| Aina päällä -raja | Jos sähkö on tätä halvempaa tai yhtä hintaista, lähtö on aina päällä. [c/kWh]<br><br>Voit syöttää tähän myös arvon `avg`, jolloin rajana on päivän keskihinta.<br><br>Raja koskee koko ohjausta: kaikkia jaksoja, myös kumpaakin omaa jaksoa. | `-999` (ei käytössä)            |
| Maksimihinta      | Jos sähkön hinta on tätä korkeampi, lähtöä ei aseteta päälle vaikka tunti olisikin halvimpia tunteja. Maksimihinta ohittaa myös aina päällä -rajan. [c/kWh]<br><br>Voit syöttää tähän myös arvon `avg`, jolloin rajana on päivän keskihinta.<br><br>*Tämän kanssa pitää olla tarkkana, jos tulee kalliita päiviä.*<br><br>Raja koskee koko ohjausta: kaikkia jaksoja, myös kumpaakin omaa jaksoa. | `999` (ei käytössä)              |
| Tuntimäärä        | Kuinka monta halvinta tuntia lähtö ohjataan päälle ajanjakson aikana.<br><br>Eli jos ajanjakso on 6h ja tuntimäärä 2, kello 00:00-06:00 lähtö ohjataan päälle kahtena halvimpana tuntina. Kuten myös kello 06:00-12:00 ja niin edelleen.<br><br>Tunnin keskiarvolla kokonaiset tunnit. 30 minuutin tarkkuudella 0.5 h välein (esim. `1.5`) ja 15 minuutin tarkkuudella 0.25 h välein (esim. `1.25`). Arvo pyöristetään tallennettaessa.                                                                                     | `2`               |
| Peräkkäiset       | Jos käytössä, valitut ajat ovat peräkkäin: ajanjaksosta valitaan halvin yhtenäinen aika, jonka pituus on annettu tuntimäärä.<br><br>Näin yksittäisiä halvimpia aikoja ei välttämättä hyödynnetä, mutta lähtö on päällä yhtäjaksoisesti. Katso esimerkki alta.<br><br>30 ja 15 minuutin tarkkuudella yhtenäinen aika voi alkaa mistä tahansa puolituntisesta tai vartista, mutta ei ylitä ajanjakson rajaa.<br><br>Kahden oman jakson kanssa asetus valitaan kummallekin jaksolle erikseen (**Peräkkäiset** ja **Peräkkäiset 2**). | `Ei` |

Alla on esimerkki suunnitellusta ohjauksesta 4.12.2026 hinnoilla ja yllä olevilla asetuksilla (6 h jaksot, 2 halvinta tuntia, tunnin tarkkuus). Jokaisesta jaksosta (00-06, 06-12, 12-18 ja 18-24) on valittu kaksi halvinta tuntia. Ohjaus päällä -palkki kaavion alla ja taulukon merkit näyttävät, milloin lähtö on päällä, ja jaksot erottuvat taulukossa taustaväristä.

![Esimerkki: 6 tunnin jaksot ja kaksi halvinta tuntia](../img/example-cheapest.png)

Alla on havainnollistettu **peräkkäiset**-asetuksen vaikutusta. Esimerkkikuvissa vuorokausi on jaettu 4 tunnin jaksoihin ja jokaisesta jaksosta valitaan 3 tuntia (4.12.2026 hinnat, tunnin tarkkuus).

Asetus vaihtaa valinnan "jakson halvimmat yksittäiset tunnit" muotoon "jakson halvin yhtenäinen jakso". Esimerkkinä jakso 08-12:

| Tunti | 08 | 09 | 10 | 11 |
| --- | --- | --- | --- | --- |
| Hinta (c/kWh) | 27.02 | 30.04 | 19.79 | 16.94 |

**Ei käytössä (oletusarvo):**

Valitaan jokaisesta jaksosta kolme halvinta tuntia riippumatta siitä, ovatko ne vierekkäin. Jaksosta 08-12 valitaan 08, 10 ja 11. Kallein tunti 09 jää väliin, joten lähtö on päällä 08-09, pois 09-10 ja taas päällä 10-12.

![Peräkkäiset ei käytössä](../img/sequential-off.png)

**Käytössä:**

Kolmen tunnin pitää olla yhtenäinen jakso. Neljän tunnin jaksoon niitä mahtuu kaksi:

| Vaihtoehto | Tunnit | Keskihinta (c/kWh) |
| --- | --- | --- |
| A | 08, 09, 10 | 25.62 |
| B | 09, 10, 11 | 22.26 |

Valitaan B, koska se on halvempi. Kello 09 on mukana kummassakin vaihtoehdossa, joten kalleinta tuntia ei voi välttää: valinta tehdään siitä, kumpi reunatunti otetaan mukaan. Sama näkyy jaksossa 00-04, jossa halvimmat tunnit ovat 00, 01 ja 03, mutta peräkkäisinä valitaan 00, 01 ja 02.

![Peräkkäiset käytössä](../img/sequential-on.png)

**Mitä asetuksella voitetaan ja mitä se maksaa:** lähtö kytkeytyy jaksossa kerran päälle ja kerran pois, mikä sopii laitteille, jotka eivät pidä katkonaisesta käytöstä tai tarvitsevat yhtenäisen käyntiajan. Vastineeksi hinta on hieman korkeampi: esimerkin jaksossa kolmen tunnin keskihinta on 22.26 eikä 21.25 c/kWh.

### Jakson halvimmat tunnit - omavalintaiset jaksot

Asetuksiin voidaan syöttää vaihtoehtoisesti yksi tai kaksi omavalintaista jaksoa tuntimäärineen. Tämän avulla saadaan helposti tehtyä esimerkiksi "*kolme halvinta tuntia yöllä kello 00-06 väliltä ja yksi halvin tunti illalla kello 18-21 väliltä*" -tyylinen ohjaus.

Valittaessa ajanjaksoksi `oma valinta (1 jakso)` tai `oma valinta (2 jaksoa)`, voidaan syöttää halutut kellonajat ja tuntimäärät alla olevan kuvan mukaisesti. Jaksojen rajat ovat kokonaisia tunteja ja noudattavat kellonaikaa myös kellonsiirtopäivinä.

Oma jakso rajaa vain sen, mistä kellonajoista halvimmat valitaan. Ohjaus on toiminnassa koko vuorokauden: jakson ulkopuolella halvimpien tuntien valinta antaa tuloksen "pois", ellei Aina päällä -raja tai pakko-ohjattu tunti kytke lähtöä päälle, ja ohjaus ohjaa lähtönsä sen mukaan. Siksi kahta eri jaksoille asetettua ohjausta ei voi laittaa samalle lähdölle, vaan tällaiseen käyttöön ovat yhden ohjauksen kaksi omaa jaksoa.

![Kaksi omaa jaksoa asetuksissa](../img/custom-periods-settings.png)

Tällöin ohjaus voisi mennä esimerkiksi seuraavasti:

![Kahden oman jakson ohjaus kaaviossa](../img/custom-periods-result.png)

Kuvassa yöjaksosta 00-06 on valittu kolme halvinta tuntia (00, 01 ja 05) ja iltajaksosta 18-21 yksi (20).

### Tilapäinen pakko-ohjaus

![Tilapäinen pakko-ohjaus ja Shellyn hallinta](../img/commands.png)

Tilapäinen pakko-ohjaus pitää valitun ohjauksen lähdöt halutussa tilassa määräajan hinnasta ja muista asetuksista riippumatta. Sen jälkeen ohjaus palaa tavalliseen toimintaan. Se ei tallennu asetuksiin, toisin kuin joka päivä toistuvat [pakko-ohjatut tunnit](#yleiset).

* Rivi **Lähtö nyt** kertoo lähdön tilan juuri nyt.
* Kirjoita rivillä **Pakotettu tila** kesto tunteina, myös osatunteina: esimerkiksi `0.5` on puoli tuntia. Paina sitten **Päällä** tai **Pois**.
* Painalluksen jälkeen rivillä näkyy hetken odotusmerkki, kunnes laite on ottanut pakko-ohjauksen käyttöön. Tähän menee yleensä muutama sekunti.
* Pakko-ohjauksen voi tehdä myös siihen tilaan, jossa lähtö jo on. Silloin tila ei vaihdu, mutta se pysyy samana, vaikka hinta muuttuisi.
* Kun pakko-ohjaus on voimassa, rivillä näkyy sen tila ja päättymisaika sekä painike **Peru**:

  ![Voimassa oleva pakko-ohjaus](../img/override-active.png)

* Voimassa olevan pakko-ohjauksen aikana näkyvissä on vain saman suunnan painike. Sillä pakko-ohjausta voi jatkaa: uusi kesto lasketaan painallushetkestä. Suunnan vaihtamiseksi pakko-ohjaus perutaan ensin, jolloin ohjaus palaa hetkeksi tavalliseen toimintaan.
* Kesto lasketaan laitteen kellosta, joten pakko-ohjaus toimii vain, kun laite tietää kellonajan. Kesto voi olla enintään 99,99 tuntia. Pakko-ohjaus ei säily skriptin uudelleenkäynnistyksen yli.
* Pakko-ohjaus vaikuttaa vain, kun ohjaus on käytössä.

Sivun lopussa oleva **Shellyn hallinta** avaa uudessa välilehdessä Shellyn oman hallintasivun. Sivun lopun palautelinkki avaa palautekyselyn uuteen välilehteen ja näyttää samalla laitteen tiedot (`?info`) kopioitavaksi kyselyyn.

### Asetusesimerkkejä

Valmiit esimerkit yleisimpiin käyttötapoihin. Ne ovat lähtökohtia, joista voi jatkaa omien tarpeiden mukaan: sopivat arvot riippuvat laitteesta, talosta ja kulutuksesta. Esimerkit koskevat vain ohjauksen asetuksia. Hintalähde, alue, valuutta, siirtomaksut ja ohjattavat lähdöt valitaan omien tietojen mukaan.

Ohjaustapa on kaikissa esimerkeissä **jakson halvimmat tunnit**.

| Asetus | Lämminvesivaraaja | Lattialämmitys | Sähköauton lataus |
| --- | --- | --- | --- |
| Ajanjakso | `oma valinta (2 jaksoa)`:<br>jakso 1 `00-24`, jakso 2 `00-07` | `6` | `oma valinta (1 jakso)`:<br>`00-07` |
| Tuntimäärä | jakso 1 `5`, jakso 2 `1` | `2` | `4` |
| Peräkkäiset | `Ei` (kumpikin jakso) | `Ei` | `Kyllä` |
| Aina päällä -raja | `-999` (ei käytössä) | `-999` (ei käytössä) | `-999` (ei käytössä) |
| Maksimihinta | `999` (ei käytössä) | `999` (ei käytössä) | `999` (ei käytössä) |
| Hinnan tarkkuus | `15 min hinta` | `15 min hinta` | `tunnin keskiarvo` |
| Lähdön ohjaus | `aina tarkistaessa` | `aina tarkistaessa` | `vain muuttuessa` |
| Varmuustunnit | `01:00-05:00` | `00:00-02:00`, `06:00-08:00`,<br>`12:00-14:00` ja `18:00-20:00` | `00:00-05:00` |
| Hätätilaohjaus | `Päällä` | `Päällä` | `Päällä` |

**Lämminvesivaraaja:** varaajaa lämmitetään vuorokauden halvimpina vartteina yhteensä viisi tuntia, eli 20 varttia, ja ne voivat osua mihin aikaan tahansa. Lisäksi yöltä klo 00-07 valitaan halvimmat vartit yhteensä tunnin ajaksi, jotta kahden vuorokauden lämmityksen väliin ei jää liian pitkää taukoa. Yö on keskimäärin edullisin, joten tämä lisä tasaa lämmitystä vähällä lisähinnalla. Jaksot menevät limittäin, ja lähtö on päällä, kun vartti on valittu kummassa tahansa jaksossa. Jos yön vartit ovat jo vuorokauden halvimpien joukossa, lämmitystä on yhteensä 5 tuntia, muuten enintään 6 tuntia. Pienellä varaajalla tai suurella kulutuksella jakson 1 tuntimäärää kasvatetaan. Tunnin tai 30 minuutin keskiarvolla toiminta on sama, ja valinta tehdään kokonaisista tunneista tai puolituntisista: kytkentöjä tulee vähemmän, mutta optimointi ei ole yhtä tarkka.

**Lattialämmitys:** vuorokausi jaetaan neljään kuuden tunnin jaksoon, ja jokaisesta valitaan kaksi halvinta tuntia. Lämmitystä on 8 tuntia vuorokaudessa tasaisesti jaettuna, joten lattia ei ehdi jäähtyä pitkän tauon aikana. 15 minuutin tarkkuus jakaa lämmityksen vielä tasaisemmin. Pakkasella tuntimäärää kasvatetaan. Tuntimäärää voi muuttaa myös lämpötilan mukaan [lisäosaversiolla](#lisätoiminnot-ja-käyttäjäskriptit).

**Sähköauton lataus:** auto ladataan yöllä yhtäjaksoisesti halvimpana neljän tunnin aikana. Asetus `vain muuttuessa` sallii latauksen käynnistämisen käsin Shellyn sovelluksesta, eikä skripti katkaise sitä ennen kuin ohjauksen tila seuraavan kerran vaihtuu. Tuntimäärä valitaan ajomatkojen ja latausnopeuden mukaan.

Huomioitavaa:
- Anna [siirtomaksut](#yleiset-asetukset) sähköveron ja huoltovarmuusmaksun kanssa. Silloin halvimmat tunnit valitaan kokonaishinnan mukaan, ja Aina päällä -raja ja maksimihinta verrataan hintaan, joka on lähellä todellista kustannusta.
- Jos haluat lähdön päälle aina, kun energian hinta on nolla tai negatiivinen, anna Aina päällä -rajaksi muun ajan siirtomaksusi veroineen.
- Varmuustunnit ja hätätilaohjaus määräävät lähdön tilan, kun hintoja tai kellonaikaa ei saada, ks. [Toiminta sähkökatkon jälkeen](#toiminta-sähkökatkon-jälkeen). Uudessa ohjauksessa varmuustunteja ei ole valittu.
- Älä ohjaa laitteita, joiden sähköä ei ole suositeltavaa katkaista käytön aikana, kuten kylmälaitteita, lämpöpumppuja ja vastaavia.

## Lisätoiminnot ja käyttäjäskriptit

Skriptiä voi jatkojalostaa omalla koodilla. Lisäosaversio on kokonainen skripti: pääskripti ja lisäosan koodi on yhdistetty rakennusvaiheessa yhdeksi tiedostoksi. Laitteelle asennetaan siis vain yksi skripti, pääskriptin tilalle valittu lisäosaversio `dist/addons/`-kansiosta. Alla olevat esimerkit löytyvät valmiina. Taulukon kaksi viimeistä, `priceshift-kvs-config.js` ja `priceshift-kvs-transfer-fees.js`, ovat poikkeuksia: ne ovat erillisiä apuskriptejä `dist/tools/`-kansiossa, ja ne asennetaan pääskriptin rinnalle.

| Skripti                                                                                    | Selitys                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`priceshift-open-meteo-api.js`](../dist/addons/priceshift-open-meteo-api.js)         | Hakee vuorokauden kylmimmän lämpötilan Open-Meteo-palvelusta ja muuttaa sen perusteella halvimpien tuntien lukumäärää ja tunnin keskihinnalla myös ohjausminuutteja. Palvelu ei vaadi tunnuksia. Jos ennustetta ei saada, käytetään viimeisintä ennustetta enintään kaksi päivää ja sen jälkeen asetettuja tunteja. Raja on asetus `FORECAST_MAX_AGE_DAYS`. Haku yritetään uudelleen 10 minuutin välein. |
| [`priceshift-addon-temperature-hours.js`](../dist/addons/priceshift-addon-temperature-hours.js)     | Muuttaa halvimpien tuntien lukumäärää ja tunnin keskihinnalla myös ohjausminuutteja Shelly Plus Add-on -lisäosan mittaaman lämpötilan perusteella                                                                                                                                                         |
| [`priceshift-addon-temperature.js`](../dist/addons/priceshift-addon-temperature.js)                 | Ylikirjoittaa ohjauksen tarvittaessa Shelly Plus Add-on -lisäosan mittaaman lämpötilan perusteella                                                                                                                                                          |
| [`priceshift-ht-sensor-temperature.js`](../dist/addons/priceshift-ht-sensor-temperature.js)         | Muuttaa halvimpien tuntien lukumäärää ja tunnin keskihinnalla myös ohjausminuutteja Shelly H&T:n lähettämän lämpötilan perusteella. Yli 12 tuntia vanhaa lämpötilaa ei käytetä.                                                                                                                   |
| [`priceshift-schedule.js`](../dist/addons/priceshift-schedule.js) | Aikajaksot, joina asetusten mukainen ohjaus ohitetaan (uusi versiossa 11).<br>Säännössä annetaan viikonpäivät, kellonajat (myös yön yli) ja mitä lähdölle tehdään:<br>- **pois** tai **päälle** koko säännön ajan<br>- **pois** tai **päälle** vain säännön alkaessa, sen jälkeen lähtöön ei kosketa ja lähtöä voi ohjata muualta<br>- **ei kosketa** (`-1`): lähtöä voi ohjata muualta, esimerkiksi kotiautomaatiolla<br><br>Tilapäinen pakko-ohjaus toimii aina. Esimerkiksi sunnuntaina lähtö pois, tai joka yö klo 22–06 hintaohjaus pois käytöstä (`-1`). Säännöt asetetaan skriptin alussa (englanniksi), ks. [docs/addons.fi.md](addons.fi.md#valmis-lisäosa-priceshift-schedulejs). |
| [`priceshift-1-instance-no-history.js`](../dist/addons/priceshift-1-instance-no-history.js) | Yksi ohjaus ilman historiaa. **Ei suositella:** käytä tavallista skriptiä ja valitse asetuksista Ohjausten määrä 1 ja Historian pituus 0. Muistia kuluu yhtä paljon tai vähemmän, lopputulos on sama ja määriä voi myöhemmin muuttaa. Versiosta 3.x päivittäessä nämä kaksi asetusta pitää muuttaa itse. Ei ole kirjastossa: asenna pääskripti ja valitse asetukset kuten yllä. Mukana vain yhteensopivuuden vuoksi.                                                                                                                                                                                         |
| [`priceshift-kvs-config.js`](../dist/tools/priceshift-kvs-config.js)                         | Rinnalle asennettava erillinen skripti, jonka avulla voi muuttaa PriceShiftin asetuksia, kun asetussivua ei voi käyttää, esimerkiksi etänä Shellyn sovelluksella. Ks. [Asetusten muokkaaminen skriptin kautta (etänä)](#asetusten-muokkaaminen-skriptin-kautta-etänä) |
| [`priceshift-kvs-transfer-fees.js`](../dist/tools/priceshift-kvs-transfer-fees.js) | Rinnalle asennettava erillinen skripti, jolla asetetaan asetussivun vaihtoehdoista poikkeavat siirtomaksut ja päivämaksun ajat (uusi versiossa 11). Ks. [Siirtomaksut skriptillä](#siirtomaksut-skriptillä) |

Lisäosien lähdekoodi on kansiossa `src/after-build/`. Lisäosan kehittämisestä ja testaamisesta kerrotaan tiedostossa [test/README.md](../test/README.md).

### Kutsuttavat funktiot

Skripti kutsuu seuraavia funktioita eri tilanteissa, mikäli ne on määritelty. Katso esimerkkejä niiden käytöstä yllä olevista skripteistä.

<small>

| Funktio         | Määrittely                                                                       | Parametrit                                                                                                 | Selitys                                                                                                                                                           |
| --------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `USER_CONFIG`   | `USER_CONFIG(inst: number, initialized: boolean) => void`                        | `inst` = ohjauksen numero (`0`-`3`), `-1` kun yleiset asetukset on luettu<br>`initialized` = asetukset ovat muuttuneet                         | Kutsutaan kun asetukset ovat muuttuneet tai juuri ennen logiikan suoritusta. Funktion sisällä voidaan ylikirjoittaa asetuksia.                                    |
| `USER_OVERRIDE` | `USER_OVERRIDE(inst: number, cmd: boolean, callback: function(boolean)) => void` | `inst` = ohjauksen numero (`0`-`3`)<br>`cmd` = logiikan määrittämä komento<br>`callback` = takaisinkutsu | Kutsutaan kun ohjauslogiikka on suoritettu. Tässä voi vielä ylikirjoittaa skriptin ohjauksen. `callback()`-funktiota **pitää** kutsua halutulla komennon arvolla. Arvo `null` pyytää ajamaan logiikan uudelleen. Arvo `-1` ohittaa ajon: lähtöön ei kosketa eikä historiaan tule riviä, ja logiikka ajetaan seuraavan kerran normaalissa tahdissa. |
| `USER_LOOP`     | `USER_LOOP() => void`                                                            |                                                                                                            | Kutsutaan ohjelman ajastinsilmukassa mikäli ei ole muuta tehtävää (10s välein). Funktion **pitää** kirjoittaa `loopRunning = false` kun valmis.                   |

</small>

Huomioitavaa omaa lisäosaa tehdessä:

* Asetukset (`_.c`) ja tilatiedot kuten `_.s.p[0].now`, `avg`, `low` ja `high` ovat käytettävissä kuten alkuperäisessä versiossa. Käytettävissä olevat tiedot, tilakoodit ja pakko-ohjauksen kentät on koottu tiedostoon [docs/addons.fi.md](addons.fi.md).
* Hinnat (`_.p`) ja historia (`_.h`) ovat pakattuja merkkijonoja, eivät taulukoita. Hinnat saa käyttöön funktiolla `calcPrices`. Katso [docs/vertailu-3.4.0.md](vertailu-3.4.0.md).
* Pääskriptistä voi käyttää nimellä vain `_`, `CNST`, `loopRunning` ja `calcPrices`. Muiden ylätason funktioiden ja muuttujien nimet on koonnissa lyhennetty yhteen tai kahteen merkkiin, joten käytä lisäosan omissa ylätason nimissä vähintään kolmea merkkiä.
* Tee raskas laskenta ajastimesta tai `USER_LOOP`-funktiosta, älä `Shelly.call`-kutsun vastauskäsittelijän sisällä. Vanhemmissa (Gen 2) laitteissa kutsupino loppuu vastauskäsittelijöissä nopeasti, ja skripti pysähtyy.
* Tee HTTP-haut ja muut hitaat haut `USER_LOOP`-funktiossa, älä `USER_OVERRIDE`-funktiossa. `USER_LOOP` kutsutaan, kun logiikka on jo ajettu, joten HTTP-vastaus ei ole muistissa samaan aikaan logiikan kanssa, eikä ohjaus jää odottamaan verkkoa. Katso [Hitaat tiedot: haku `USER_LOOP`issa, päätös `USER_OVERRIDE`ssa](addons.fi.md#hitaat-tiedot-haku-user_loopissa-päätös-user_overridessa).

### Asetusten muokkaaminen skriptin kautta (etänä)

Asetuksia voi muuttaa myös ilman asetussivua, esimerkiksi etänä Shellyn sovelluksen kautta. Tähän on kaksi erillistä skriptiä (englanniksi), jotka asennetaan pääskriptin rinnalle:

- [`priceshift-kvs-config.js`](../dist/tools/priceshift-kvs-config.js): yleiset asetukset ja yhden ohjauksen asetukset
- [`priceshift-kvs-transfer-fees.js`](../dist/tools/priceshift-kvs-transfer-fees.js): asetussivun vaihtoehdoista poikkeavat siirtomaksut ja päivämaksun ajat (uusi versiossa 11)

1. Asenna skripti omaksi skriptikseen pääskriptin **rinnalle** (pidä pääskripti päällä kuten ennenkin). Pääskriptin pitää olla käynnistynyt vähintään kerran, jotta asetukset ovat olemassa.
2. Muuta asetukset skriptin alussa (ks. alla).
3. Tallenna skripti levykkeen kuvasta (vanhemmissa laiteohjelmistoissa **Save**) ja käynnistä se painamalla **Run** (vanhemmissa **Start**). Skripti sammuu automaattisesti, ja sen loki kertoo, mitä muutettiin.

Muutokset tulevat voimaan heti. Jos pääskripti ei ole skripti numero 1, vaihda numero skriptin alussa olevaan muuttujaan `MAIN_SCRIPT_NUMBER` (ennen versiota 11 `MAIN_SRIPT_NUMBER`), muuten muutokset tulevat voimaan vasta pääskriptin uudelleenkäynnistyksessä. Asetukset tallentuvat laitteen muistiin, joten ne säilyvät pääskriptin päivityksissä ja toimivat kaikkien lisäosaversioiden kanssa.

#### Yleiset ja ohjauksen asetukset skriptillä

Ota käyttöön ne asetukset, joita haluat muuttaa (`//` pois rivin alusta), ja muuta arvo. Muut asetukset pysyvät ennallaan. Ohjauksen asetukset koskevat ohjausta, jonka numero on muuttujassa `CONTROL` (1-4). Lähtö- ja nimilista korvataan kokonaan annetulla listalla.

#### Siirtomaksut skriptillä

Valitse tariffi muuttujaan `TARIFF` ja anna maksut muuttujiin `DAY_FEE` ja `NIGHT_FEE` (c/kWh, `null` = nykyinen maksu säilyy). Skripti muuttaa vain siirtomaksuihin liittyviä asetuksia, ja jos tariffia ei ole valittu, se ei muuta mitään.

| `TARIFF` | Päivämaksu on voimassa (muulloin muun ajan maksu) |
| --- | --- |
| `1` | joka päivä klo 06-22 |
| `2` | joka päivä klo 07-22 (aikasiirto) |
| `3` | ma-pe klo 06-22, viikonloppuna muun ajan maksu |
| `4` | ma-pe klo 07-22, viikonloppuna muun ajan maksu |
| `5` | ma-pe klo 07-23, viikonloppuna muun ajan maksu |
| `6` | ma-pe klo 07-23 talviajassa ja 08-24 kesäajassa, viikonloppuna muun ajan maksu |
| `7` | talvikaudella 1.11.-31.3. ma-pe klo 06-22 |
| `8` | talvikaudella 1.11.-31.3. ma-la klo 07-22 (kausisiirto) |
| `99` | omat arvot kohdassa `CUSTOM`: päivät maanantaista sunnuntaihin, tunnit, talviajan tunnit ja kausi |

Yleissiirto (sama maksu koko ajan): valitse `2` ja anna sama maksu molempiin.

Asetussivu näyttää päivät ja kellonajat maksujen perässä. Jos ne eivät vastaa sivun vaihtoehtoja, valinnassa näkyy **Muu (etäasetus)**. Pyhäpäiviä ei huomioida.

**Talviajan tunnit:** jos verkkoyhtiö pitää päivämaksun kellonajat talviajan mukaisina myös kesällä (tariffi `6` tai omissa arvoissa `winterTime: 1`), kesäaikana päivämaksu on kellossa tuntia myöhemmin, esimerkiksi talvella klo 07-23 ja kesällä 08-24.

**Muiden päivien maksut:** päiville, joina päivämaksu ei ole voimassa, kuten viikonloppuna, voi antaa omat maksut muuttujiin `OTHER_DAYS_DAY_FEE` ja `OTHER_DAYS_NIGHT_FEE` (c/kWh). Ne ovat voimassa samoina tunteina ja samalla kaudella kuin päivä- ja muun ajan maksu. `null` = ei käytössä, jolloin muina päivinä on muun ajan maksu koko päivän. Skripti asettaa ne joka ajossa, joten anna ne aina, kun ne ovat käytössä. Kun ne on asetettu, siirtomaksuja ei muokata asetussivulla: valinta ja maksukentät ovat lukittuja, ja kaikki siirtomaksut muutetaan skriptillä. Muiden päivien maksut poistetaan käytöstä antamalla molemmiksi `null`.

**Kauden päivät** kirjoitetaan päivä ensin lainausmerkeissä, esimerkiksi `seasonStart: '1.11.'` ja `seasonEnd: '31.3.'`. Kausi voi jatkua vuodenvaihteen yli.

Pääskriptin omat nimet näille asetuksille (esim. KVS-avaimessa `priceshift`, ks. [Mihin asetukset tallentuvat?](#mihin-asetukset-tallentuvat)) ovat `tt` (kausi), `ss` ja `se` (kauden päivät), `ds` ja `de` (tunnit), `wd` (päivät bitteinä: maanantai 2, tiistai 4, keskiviikko 8, torstai 16, perjantai 32, lauantai 64, sunnuntai 1, talviajan tunnit 128) sekä `dw` ja `nw` (muiden päivien maksut, `null` = ei käytössä).


## HTTP-rajapinta

Käyttöliittymä käyttää skriptin omaa HTTP-rajapintaa, ja samoja pyyntöjä voi lähettää myös ulkoinen järjestelmä, esimerkiksi kotiautomaatio. Osoite on sama kuin käyttöliittymän, ja pyynnön tyyppi annetaan parametrilla `r`:

```
http://<laitteen osoite>/script/<skriptin numero>?r=<pyyntö>&i=<ohjaus>
```

Parametri `i` on ohjauksen numero nollasta alkaen: ohjaus #1 on `0`, ohjaus #2 on `1`, ohjaus #3 on `2` ja ohjaus #4 on `3`.

Kun skripti on juuri ajamassa logiikkaa tai hakemassa hintoja, se vastaa koodilla `503`. Lähetä pyyntö silloin uudelleen hetken kuluttua. Poikkeus on asetusten uudelleenluku `r=r`, joka otetaan aina vastaan ja käsitellään, kun skripti vapautuu.

Vältä toistuvia pyyntöjä. Laitteen muisti ja suoritusteho ovat rajalliset, joten älä lue tilaa (`r=s`) jatkuvasti ulkoisesta automaatiosta. Jos et tarvitse koko päivän hintatietoja, lisää pyyntöön `&p=0`, jolloin vastaus on kevyempi (ks. [Tilan lukeminen](#tilan-lukeminen-rs)). Hinta ja lähdön tila näkyvät skriptin käyttöliittymässä, ja lähdön tila myös laitteen omassa rajapinnassa.

Jos laitteeseen on asetettu salasana, jokainen pyyntö vaatii digest-todennuksen käyttäjätunnuksella `admin`. Esimerkiksi curlilla:

```
curl --digest -u admin "http://<laitteen osoite>/script/1?r=s&i=0"
```

### Pakko-ohjaus (`r=f`)

Pitää ohjauksen halutussa tilassa määräajan hinnasta riippumatta, kuten asetussivun [tilapäinen pakko-ohjaus](#tilapäinen-pakko-ohjaus). Sopii tilapäiseen tai usein toistuvaan ohjaukseen: mitään ei tallenneta laitteen pysyvään KVS-muistiin.

| Parametri | Selite |
| --- | --- |
| `mi` | Kesto minuutteina tästä hetkestä. `0` peruu voimassa olevan pakko-ohjauksen. |
| `c` | `1` = ohjaus päälle, `0` = ohjaus pois |

Esimerkkejä (ohjaus #1, skripti numero 1):

```
Päälle tunniksi:          /script/1?r=f&i=0&mi=60&c=1
Pois kahdeksi tunniksi:   /script/1?r=f&i=0&mi=120&c=0
Peruutus:                 /script/1?r=f&i=0&mi=0&c=0
```

* Onnistunut pyyntö palauttaa koodin `204` ilman sisältöä, ja lähtö seuraa parissa sekunnissa. Koodi `204` tulee myös, jos pyyntö ei tehnyt mitään (esimerkiksi ohjauksen numero on väärä), joten tarkista tarvittaessa tila pyynnöllä `r=s` (`si.fCmdTs`).
* Laite laskee päättymisajan omasta kellostaan, joten lähettäjän kellolla ei ole merkitystä.
* `c` on ohjauksen tila ennen mahdollista kääntöä: jos **Käänteinen ohjaus** on käytössä, `c=1` kytkee lähdön pois.
* Uusi pyyntö korvaa voimassa olevan pakko-ohjauksen. Kestoa voi näin pidentää tai lyhentää: `mi` on aina kesto pyyntöhetkestä, ei lisäys jäljellä olevaan aikaan. Kun suunta pysyy samana, lähtö ei katkea välillä.
* Pakko-ohjaus ei säily skriptin uudelleenkäynnistyksen yli.
* Virheellinen `mi` (ei luku tai negatiivinen) jätetään huomiotta.

**Aiempi tapa toimii edelleen.** Alkuperäisessä versiossa kesto annettiin päättymisaikana parametrilla `ts` (Unix-aikaleima sekunteina, `0` peruu), esimerkiksi `/script/1?r=f&i=0&ts=1791665827&c=1`. Se säilyy yhteensopivuuden vuoksi, joten vanhoja pyyntöjä ei tarvitse muuttaa. Jos pyynnössä on sekä `mi` että `ts`, käytetään arvoa `mi`. Parametri `mi` on uusi versiossa 10.

### Asetusten muuttaminen (`r=w`)

Muuttaa ohjauksen tallennettuja asetuksia nimetyillä parametreilla ja ottaa muutetut asetukset käyttöön, kuten asetussivun Tallenna. Uusi verrattuna versioon 3.4.0.

Pyynnöllä voi muuttaa ne asetukset, joita on mielekästä säätää tilanteen mukaan ulkoisesta järjestelmästä. Muut asetukset tehdään asetussivulla.

| Parametri | Asetus | Arvo |
| --- | --- | --- |
| `en` | Käytössä | `1` = käytössä, `0` = pois käytöstä |
| `o` | Ohjattavat lähdöt | Lähtöjen numerot pilkulla erotettuna, enintään neljä (esim. `0` tai `0,1`). Virtuaalinen kytkin `boolean:n` = 6000 + n (esim. `6200`), 7000 ja suuremmat eivät ole sallittuja. Tyhjä arvo poistaa kaikki lähdöt |
| `f` | Pakko-ohjatut tunnit | 24 merkkiä, yksi jokaiselle tunnille 00-23: `1` = päälle, `0` = pois, `-` = ei pakko-ohjausta |
| `m2.c` | Tuntimäärä (jakson halvimmat tunnit) | Luku 0-24, myös desimaalit (esim. `1.5`) |
| `m2.c2` | Tuntimäärä 2 (toinen oma jakso) | Luku 0-24, myös desimaalit |
| `m1.l` | Hintaraja | Luku väliltä -99999,99...99999,99 tai `avg` |
| `m2.l` | Aina päällä -raja | Luku väliltä -99999,99...99999,99 tai `avg` |
| `m2.m` | Maksimihinta | Luku väliltä -99999,99...99999,99 tai `avg` |
| `m0.c` | Käsiohjauksen tila, ks. [Käsiohjaus](#käsiohjaus) | `1` = päälle, `0` = pois |

```
Kuusi halvinta tuntia:                 /script/1?r=w&i=0&m2.c=6
Lähdöt 0 ja 1 ohjaukseen:              /script/1?r=w&i=0&o=0,1
Ohjaus pois käytöstä:                  /script/1?r=w&i=0&en=0
Tunnit 17 ja 18 aina päälle:           /script/1?r=w&i=0&f=-----------------11-----
Pakko-ohjatut tunnit pois:             /script/1?r=w&i=0&f=------------------------
Useita kerralla:                       /script/1?r=w&i=0&m2.c=4&m2.m=25
Käsiohjaus päälle:                     /script/1?r=w&i=0&m0.c=1
Käsiohjaus pois:                       /script/1?r=w&i=0&m0.c=0
```

* Onnistunut pyyntö palauttaa koodin `204` ilman sisältöä. Asetukset tulevat voimaan muutaman sekunnin kuluessa, ja ohjaus ajetaan heti uusilla asetuksilla.
* Jos ohjauksen numero tai yksikin arvo on virheellinen, parametri on tuntematon tai muutettavia parametreja ei ole, pyyntö palauttaa koodin `400` eikä mitään tallenneta.
* Yhdessä pyynnössä voi olla useita parametreja. Ne tallennetaan kerralla.
* Jos arvot ovat jo samat, mitään ei kirjoiteta. Saman pyynnön toistaminen on siis harmitonta.
* Tuntimäärä, joka on jaksoa pidempi, tarkoittaa jakson kaikkia tunteja.
* **Ohjaustapaa ei vaihdeta.** Käsiohjauksen tila (`m0.c`) vaikuttaa lähtöön vain, kun ohjauksen ohjaustavaksi on asetuksissa valittu **Käsiohjaus**. Vastaavasti tuntimäärät ja hintarajat vaikuttavat vain omassa ohjaustavassaan. Arvo tallentuu silti aina.
* Arvoissa käytetään vain merkkejä, jotka kulkevat osoitteessa sellaisenaan (numerot, piste, miinusmerkki ja pilkku). Pilkku kelpaa myös muodossa `%2C`.
* Jokainen muutos kirjoittaa laitteen pysyvään KVS-muistiin, joka kestää rajallisen määrän kirjoituksia. Tiheään toistuvaan kytkemiseen (esimerkiksi minuuttien välein) käytä [pakko-ohjausta](#pakko-ohjaus-rf), joka ei kirjoita mitään pysyvään muistiin.
* Hintarajat annetaan asetuksissa valitussa [valuutassa](#valuutta) kuten asetussivulla.
* Jos asetussivu on auki, kun asetuksia muutetaan pyynnöllä, sivun kentissä näkyvät vielä vanhat arvot. Sivulta tallentaminen kirjoittaisi ne takaisin, joten lataa sivu ensin uudelleen.

### Tilan lukeminen (`r=s`)

Palauttaa ohjauksen tilan, asetukset ja hinnat JSON-muodossa. Jos ohjausta (`&i=0`...) ei anneta tai sitä ei ole, vastauksessa ovat vain `s` ja `c`. Ohjaukset numeroidaan nollasta, joten esimerkiksi kahdella ohjauksella `i=2` palauttaa vain `s` ja `c`.

Jos et tarvitse koko päivän hintatietoja, lisää `&p=0` (uusi versiossa 11): kenttä `p` on silloin tyhjä (`["", ""]`), ja vastaus on kevyempi laitteelle. Vastauksen rakenne pysyy samana, ja nykyinen hinta sekä päivän yhteenveto ovat kentässä `s.p`.

Hinnat sekä asetusten siirtomaksut ja hintarajat ovat vastauksessa aina euroina, valitusta [valuutasta](#valuutta) riippumatta. Valittuun valuuttaan ne saa kertomalla kurssilla `s.fx`.

Hyödyllisimmät kentät:

| Kenttä | Sisältö |
| --- | --- |
| `si.cmd` | Lähdön tila nyt (`1` = päällä, `0` = pois) |
| `si.st` | Tilan syy numerona: 0 käynnistetään (odotetaan kellonaikaa), 1 käsiohjaus, 2 hinta alle rajan, 3 hinta yli rajan, 4 ei halvimpia, 5 halvimpia, 6 alle aina päällä -rajan, 7 varmuustunnit, 8 hätätilaohjaus, 9 pakko-ohjaus, 10 pakko-ohjattu tunti, 11 yli maksimihinnan, 12 lisäskripti, 13 ohjausminuutit käytetty |
| `si.fCmdTs`, `si.fCmd` | Voimassa olevan pakko-ohjauksen päättymisaika (0 = ei pakko-ohjausta) ja tila |
| `si.chkTs` | Milloin ohjaus on viimeksi tarkistettu |
| `si.oe` | Lähtö, jota ei löydy laitteesta, tai `-1` = lähdöt kunnossa (uusi verrattuna versioon 3.4.0) |
| `s.v` | Skriptin versio, esimerkiksi `11.1.0`. Hinnat ja historia ovat pakattuja (ks. [docs/unpack.fi.md](unpack.fi.md)), versiossa 3.x taulukoita. |
| `s.p[0].st`, `s.p[0].sl` | Päivän hintojen alkuhetki (Unix-aikaleima) ja yhden hinnan pituus sekunteina (900 = 15 min), tarvitaan pakattujen hintojen `p` purkuun |
| `s.p[0].now`, `avg`, `low`, `high` | Sähkön hinta nyt sekä päivän keskihinta, halvin ja kallein (c/kWh, ALV ja siirtomaksu mukana). Arvot ovat tunnin keskiarvoja myös 15 ja 30 minuutin tarkkuudella. `s.p[1]` on huominen. |
| `s.upTs` | Skriptin käynnistysaika (Unix-aikaleima, asetetaan kun laite on saanut kellonajan) |
| `s.errCnt` | Hintahaun uudelleenyritysten laskuri: peräkkäiset epäonnistuneet haut. Nollautuu onnistuneessa haussa ja vuorokauden vaihtuessa |
| `s.errTot`, `s.errT0` | Epäonnistuneiden hintahakujen määrä käynnistyksen jälkeen ja ensimmäisen virheen aika |
| `s.errT1`, `s.errTs`, `s.errN` | Viimeisimmän katkon ensimmäisen ja viimeisen virheen aika sekä virheiden määrä |
| `s.fB`, `s.fH` | Viimeisimmän hintahaun vastauksen pituus (base64-merkkeinä) ja HTTP-otsakkeiden pituus (merkkeinä) |
| `s.pe` | `1` = asetusten hintalähde, hinta-alue tai proxyn osoite ei kelpaa, eikä hintoja haeta (uusi versiossa 11) |
| `s.ed` | `1` = Energy-Charts ilmoittaa vastauksessaan rajapinnan poistuvan (`deprecated`), ks. [Energy-Charts](#energy-charts) (uusi versiossa 11) |
| `s.ps` | Oman hintaproxyn kertoma hintalähde ja alue, esim. `Nord Pool SE3` (uusi versiossa 11) |
| `s.pd` | Oman hintaproxyn kello miinus laitteen kello sekunteina proxyn viimeisimmästä pakatusta vastauksesta (`0` = ei tiedossa, uusi versiossa 11) |
| `s.tr` | Proxyn osoitteen tarkistuksen (`r=t`) tulos: `0` ei tarkistusta, `-1` käynnissä, luku = hintojen määrä, teksti = virhe (uusi versiossa 11) |
| `s.fx` | Valuutan kurssi: montako valitun valuutan yksikköä on yksi euro. `1` = euro, `0` = kurssia ei vielä tiedetä, ks. [Valuutta](#valuutta) (uusi versiossa 11.1.0) |
| `s.fPk`, `s.fPkTs`, `s.fPkH` | Suurin skriptin muistihuippu (tavuina), jonka hintahaku on nostanut, sen haun aika ja otsakkeiden pituus. Kertoo, johtuuko huippu hintadatasta vai pitkistä otsakkeista |
| `t` | Laitteen kellonaika (Unix-aikaleima) |
| `m` | Skriptin muisti tavuina: käytössä levossa, suurin käyttö ja skriptin käytettävissä oleva muisti. Laitteen muut käynnissä olevat skriptit pienentävät viimeistä |
| `c`, `ci` | Yleiset ja ohjauksen asetukset, ks. [Mihin asetukset tallentuvat?](#mihin-asetukset-tallentuvat) Valittu valuutta on kentässä `c.cur` tunnuksena, esimerkiksi `EUR` tai `SEK` (uusi versiossa 11.1.0) |
| `p` | Tämän päivän ja huomisen hinnat pakattuna (base64), tyhjät pyynnöllä `&p=0`. Valmiit purkufunktiot version 3.4.0 muotoon: [docs/unpack.fi.md](unpack.fi.md) |

### Muut pyynnöt

| Pyyntö | Selite |
| --- | --- |
| `r=h` | Ohjauksen historia pakattuna (base64). Purkufunktio version 3.4.0 muotoon: [docs/unpack.fi.md](unpack.fi.md) |
| `r=c` | Ohjauksen asetukset (`&i=0`...), tai yleiset asetukset, jos ohjausta ei anneta |
| `r=r` | Lukee asetukset uudelleen laitteen muistista (käytetään, kun asetuksia on muutettu suoraan KVS-muistiin). Avaimet ja tallennusmuoto on kuvattu kohdassa [Mihin asetukset tallentuvat?](#mihin-asetukset-tallentuvat) |
| `r=t&u=<osoite>` | Tarkistaa oman hintaproxyn osoitteen: laite hakee osoitteesta tämän päivän hinnat, ja tulos tulee tilan kenttään `s.tr`. Osoite annetaan viimeisenä parametrina sellaisenaan. Proxyn avaimen voi antaa ennen osoitetta parametrilla `k=<avain>`, muuten käytetään tallennettua avainta. Vastaus `204`, tai `400` jos osoite ei kelpaa. Asetukset ja hinnat eivät muutu. Uusi versiossa 11, ks. [Oma hintalähde (proxy)](#oma-hintalähde-proxy) |
| `fields=px&f=p&start=<alku>&end=<loppu>` | Päivän hinnat pakattuina toiselle laitteelle samassa muodossa kuin hintaproxy (`text/plain`). Päivä on alun päivämäärä tämän laitteen aikavyöhykkeellä (tänään tai huomenna). Vastaus `503` ja `Retry-After`, jos hintoja ei vielä ole. Uusi versiossa 11, ks. [Toinen Shelly-rele hintalähteenä](#toinen-shelly-rele-hintalähteenä) |
| `info` | Tiedot palautteeseen tai vikailmoitukseen tekstinä (`text/plain`), kopioitavaksi sellaisenaan: versio, laitemalli ja laiteohjelmisto, hintalähde (omasta proxysta laji ja proxyn kertoma lähde), ohjausten määrä, muistilukemat tavuina, käyntiajat sekunteina, aikavyöhyke ja onko kello ajassa. Muistirivillä `r` on muisti levossa, `p` huippu, `m` skriptin käytettävissä oleva muisti ja `t` laitteen koko skriptimuisti. Muut käynnissä olevat skriptit pienentävät arvoa `m`. Arvo `t` on `-`, jos laiteohjelmisto ei kerro sitä. Hakurivillä `p` on hintahaun muistihuippu ja `h` vastauksen otsakkeiden pituus. Ei osoitteita, nimiä eikä laitteen tunnisteita. Osoite esim. `http://192.168.1.50/script/1?info`. Uusi versiossa 11 |

Rajapinnan vanha toiminta on säilytetty: version 3.4.0 pyynnöt ja kentät toimivat kuten ennen, ja uudet ominaisuudet on lisätty uusina parametreina ja kenttinä. Yksi poikkeus on hintojen (`p`) ja historian (`r=h`) muoto, joka muuttui pakatuksi, koska 15 minuutin hinnat eivät muuten olisi mahtuneet laitteen muistiin. Ulkoista ohjelmaa varten on valmiit funktiot, jotka purkavat ne version 3.4.0 muotoon: [docs/unpack.fi.md](unpack.fi.md). Katso myös [CHANGELOG.fi.md](../CHANGELOG.fi.md), versio 10.0.0, kohta "Huomioitavaa päivittäessä".

## Kysymyksiä ja vastauksia

### Entä jos siirtotariffissa on enemmän kuin kaksi hintaa?

Siirtomaksuja on kaksi, päivä- ja muun ajan maksu, ja muille päiville, kuten viikonlopulle, voi asettaa omat päivä- ja muun ajan maksut. Tariffeja, joissa samana päivänä on esimerkiksi kolme hintatasoa tai eri hinta aamulla, päivällä ja illalla, ei vielä tueta. Tarpeesta voi kertoa [palautteessa](../README.fi.md#palaute) tai [PriceShiftin issue-listalla](https://github.com/mattik-gh/priceshift-for-shelly/issues).

Ohjausta voi silti useimmiten hyödyntää. Halvimpien tuntien valinnassa ratkaisee hintojen järjestys, ei tarkka hinta: siirtomaksu vaikuttaa valintaan vain sillä erolla, joka sillä on eri tuntien välillä. Kun kalliit ja halvat tunnit erottuvat suunnilleen oikein, ohjaus välttää kalliit tunnit, vaikka tilasivulla näkyvä kokonaishinta ei ole tarkka.

Esimerkkejä likimääräisistä asetuksista:
- **Kolme tasoa, viikonloppu kokonaan halvin:** päiviksi ma-pe ja päivätunneiksi kahden kalliimman tason aika, päivämaksuksi niiden keskiarvo ja muun ajan maksuksi halvin taso. Jos viikonlopun hinta poikkeaa arkiyöstä, sen voi antaa muiden päivien maksuina.
- **Lyhyt kallis huippu, esimerkiksi illalla, ja kaksi halvempaa tasoa:** päivätunneiksi huipun tunnit, päivämaksuksi huipun hinta ja muun ajan maksuksi muiden tasojen keskiarvo.

Päivät ja kellonajat asetetaan [siirtomaksu-skriptillä](#siirtomaksut-skriptillä) (omat arvot, `TARIFF` 99). Hintarajassa raja verrataan kokonaishintaan, joten likimääräinen siirtomaksu siirtää kohtaa, jossa ohjaus kytkeytyy. Aseta raja tilasivulla näkyvän kokonaishinnan mukaan.

### Kuinka toimintavarma skripti on?

Tavoite on, että skripti on mahdollisimman toimintavarma ja sen voi unohtaa ajoon.

Edeltävää versiota 10 on ajettu oikeassa käytössä Shelly Pro 2:lla 8.10.2026 alkaen, ja PriceShiftiä koko kehityksen ajan testilaitteilla Shelly Pro 2 gen2, Outdoor Plug S gen3 ja Shelly 1 gen4 sekä kehityksen loppuvaiheessa Shelly The Pill. Talviaikaan siirtyminen 25.10. sisältyi sekä oikeaan käyttöön että testilaitteiden viikon yhtäjaksoiseen ajoon. Ajojen aikana laitteet ovat toipuneet virtakatkoista, vuorokausi on vaihtunut ja huomisen hinnat on haettu ilman virheitä.

Toimintaa on varmistettu automaattisilla testeillä simulaattorissa ja laitetestillä neljällä laitteella, ks. [test/README.md](../test/README.md).

### Miksi muistilukemat ovat laiteohjelmistolla 2.2.0 ja uudemmilla niin suuria ja vaihtelevat paljon?

Shelly muutti laiteohjelmistossa 2.2.0 skriptien muistin siivousta suorituskyvyn parantamiseksi: käytöstä poistunut muisti vapautetaan vasta, kun muistia tarvitaan. Shelly on vahvistanut muutoksen pysyväksi. Siksi tilasivun alatunnisteen muistilukemat kasvavat ajan mittaan lähes koko skriptimuistin verran ja putoavat, kun muisti siivotaan. Toimintaan tämä ei vaikuta, sillä skripti saa käyttöönsä yhtä paljon muistia kuin ennen. Muistin riittävyyttä ei kuitenkaan voi arvioida näistä lukemista. Tarkemmin: [Muistin käyttö](#muistin-käyttö).

### Miten saan ohjauksen tilan Home Assistantiin?

Shellyn Home Assistant -integraatio tuo releet Home Assistantiin automaattisesti, joten ohjauksen tila näkyy siellä ilman lisäasetuksia. Releen tila on myös luotettavin tieto: se kertoo, onko lähtö todella päällä, ohjasi sitä skripti, Shellyn sovellus tai jokin muu. Sitä kannattaa käyttää myös automaatioiden lähtökohtana.

Home Assistantiin ei siis tarvita Shelly-integraation lisäksi mitään muuta: Shelly hoitaa ohjauksen ja Shelly-integraatio kertoo sen tilan.

**Virtuaalinen kytkin** (uusi versiossa 11) on tarkoitettu tilanteisiin, joissa ohjaus ei kytke fyysistä relettä. Jos PriceShift on jo käytössä, sen tuttua hintalogiikkaa voi hyödyntää myös Home Assistantin automaatioissa: Home Assistant tekee varsinaisen ohjauksen virtuaalisen kytkimen tilan mukaan. Esimerkiksi releen ohjauksen rinnalla voi olla toinen ohjaus omilla säännöillään, joka kytkee vain virtuaalista kytkintä, ja Home Assistant voi muuttaa sen mukaan ilmalämpöpumpun lämpötilaa tai tehdä muun automaation. Samalla tavalla hintalogiikkaa voi käyttää laitteessa, jossa ei ole releitä lainkaan, kuten Shelly The Pill ilman lisäosaa. Tällaiset automaatiot ovat kokonaan käyttäjän rakennettavia. Skriptiä ei ole tehty ensisijaisesti tähän käyttöön, mutta se onnistuu näin:

1. Luo Shellyn hallinnassa virtuaalinen boolean-komponentti (Components → Add → Boolean) ja valitse sen näkymäksi (View) **Label**.
2. Lisää se ohjauksen lähtöihin numerolla 6000 + komponentin numero, esim. `boolean:200` → `6200` (ks. [Ohjattavat lähdöt](#ohjauskohtaiset-asetukset)).
3. Shelly-integraatio tuo komponentin Home Assistantiin vain luettavana tilana (`binary_sensor`).

Skripti ohjaa kytkintä kuten relettä. Jos kytkimen tilaa muutetaan muualta, asetuksella "Lähdön ohjaus: Aina tarkistaessa" skripti palauttaa sen seuraavassa tarkistuksessa. Laitteen uudelleenkäynnistyksessä kytkimen tila nollautuu, ja skripti asettaa sen uudelleen käynnistyttyään.

### Miten negatiivinen sähkön hinta vaikuttaa ohjaukseen?

Ohjaus käyttää hintoja sellaisenaan, myös negatiivisia. Negatiiviseen energian hintaan ei lisätä arvonlisäveroa, mutta siirtomaksu lisätään aina. Negatiivisen hinnan tunnit ovat siksi halvimpia, ja ohjaus valitsee ne ensimmäisinä.

Ohjaus toimii oikein sähkösopimuksesta riippumatta:
- **Sähköyhtiö hyvittää negatiivisen hinnan:** negatiivisimmat tunnit ovat oikeasti halvimpia.
- **Sähköyhtiö laskee negatiivisen hinnan nollana:** nämä tunnit maksavat saman kuin nollahintaiset (siirto ja marginaali), joten valinta ei ole koskaan huonompi.

Taulukossa hinta näytetään sellaisenaan. Kaaviossa negatiivinen energian hinta näkyy nollana.

### Miksi laitteen nimenä näkyy "Shelly"?

![Laitteen nimeä ei ole asetettu](../img/device-name.png)

Laitteelle ei ole annettu nimeä Shellyn hallinnassa. Nimen voit asettaa kohdasta `Settings` -> `Device name`.

Nimi kannattaa asettaa erityisesti, jos käytössä on useampi Shelly. Nimi näkyy tilasivulla ja selaimen välilehden otsikossa, joten laitteet erottaa toisistaan helposti.

Huomaa, että tehdasasetuksissa nimen kohdalla näkyy laitteen malli. Se on vain kentän oletusteksti, eikä PriceShift näe sitä nimenä.

### Kuinka saa skriptin toimimaan Switch Add-Onin kanssa?

Alkuperäinen versio on testattu laitteella Shelly Pro3EM + Switch Add-on.

Kun olet asentanut add-onin, näet lähdön numeron Shellyn hallinnassa. Alla olevassa esimerkissä lähdön numero on `100`.

![Lisälähdön numero Shellyn hallinnassa](../img/addon-output.png)

Muuta skriptin asetuksista `ohjattavat lähdöt` kyseiseen arvoon, jolloin ohjaus toimii.

### Milloin seuraavan päivän hinnat haetaan?

Seuraavan päivän hinnat haetaan Eleringiltä ja omasta proxysta klo 15:05 mennessä. Energy-Chartsista ne haetaan klo 15:00-16:00 laitteen omana hakuaikana (esim. klo 15:32) ja tarkistetaan vielä kerran klo 22:50-23:50, ks. [Energy-Charts](#energy-charts).

Viive on laitekohtainen ja lasketaan laitteen MAC-osoitteesta, joten saman käyttöpaikan laitteet eivät hae hintoja samalla hetkellä, eikä haku osu tasatunnille, jolloin versio 3.x ja muut ohjelmat hakevat hintoja. Sama viive koskee vuorokauden vaihtuessa tehtävää varmistushakua. Eleringin rajapinta on toisinaan hetken tavoittamattomissa heti keskiyön jälkeen. Seuraavan päivän hinnat ovat silloin jo käytössä, joten viiveellä ei ole vaikutusta ohjaukseen. Tämän päivän hinnat haetaan heti skriptin käynnistyessä sekä hintalähdettä, aluetta tai oman proxyn osoitetta vaihdettaessa. Huomisen hinnat haetaan tavallisena hakuaikana, tai heti, jos se on jo ohi. Energy-Chartsilla käynnistyksen jälkeiset haut odottavat laitekohtaisen viiveen: tämän päivän hinnat 0-2 minuuttia ja huomisen hinnat 2-4 minuuttia. Muiden asetusten muutos ei aiheuta uutta hintahakua.

### Mihin asetukset tallentuvat?

Asetukset tallentuvat Shellyn KVS-muistiin (Advanced -> KVS): yleiset asetukset avaimeen `priceshift` ja ohjausten asetukset avaimiin `priceshift-1`, `priceshift-2`, `priceshift-3` ja `priceshift-4`.

Asetukset ovat arvojen listana kiinteässä järjestyksessä, ilman asetusten nimiä. Listan ensimmäinen arvo on tallennusmuodon versio (`1`), ja tekstit kirjoitetaan heittomerkein:

```
priceshift:     [1,'fi',25.5,7.45,5.68,['Varaaja','-','-'],1,24,0,1101,331,7,22,0,127,null,null,'']
priceshift-1:   [1,1,2,[0],[0],[-2,4,-999,0,999,0,24,0,6,1,0],30,1,[0],0,0,0,60,0,2]
```

| Avain | Arvojen järjestys (asetusten nimet kuten pääskriptissä, ks. [asetusskripti](../dist/tools/priceshift-kvs-config.js) ja [siirtomaksut skriptillä](#siirtomaksut-skriptillä)) |
| --- | --- |
| `priceshift` | versio, `g`, `vat`, `day`, `night`, `names`, `cnt`, `hist`, `tt`, `ss`, `se`, `ds`, `de`, `th`, `wd`, `dw`, `nw`, `cur` (uusia versiossa 11: `th` värimaailma 0 = vihreä, 1 = tumma, 2 = automaattinen, 3 = vaalea, 4 = hiekka, `wd` päivämaksun viikonpäivät, `dw` ja `nw` muiden päivien maksut). `cur` on [valuutan](#valuutta) tunnus, esimerkiksi `EUR` tai `SEK` (uusi versiossa 11.1.0). Siirtomaksut on tallennettu valitussa valuutassa |
| `priceshift-1`... | versio, `en`, `mode`, [`m0.c`], [`m1.l`], [`m2.p`, `c`, `l`, `s`, `m`, `ps`, `pe`, `ps2`, `pe2`, `c2`, `s2`], `b`, `e`, `o`, `f`, `fc`, `i`, `m`, `oc`, `q` |
| `priceshift-ext` | versio, oman hintaproxyn osoite (uusi versiossa 11, KVS-avain on olemassa vain, jos osoite on tallennettu), esim. `[1,'http://192.168.1.50/script/1/prices','abcd-efgh-ijkm']`, proxyn avain kolmantena arvona. Muulla valuutalla kuin eurolla neljäs ja viides arvo ovat [varakurssi](#valuutta) ja sen valuutta (uusi versiossa 11.1.0), esim. `[1,'','',11.2745,'SEK']`, ja avain on silloin olemassa myös ilman proxyn osoitetta |

Muoto on tiivis, koska Shelly sallii yhdelle arvolle 253 tavua ja laskee jokaisen lainausmerkin `"` kahtena. Asetusten nimillä JSON-tekstinä ohjauksen asetukset eivät aina mahtuneet (esimerkiksi illan pakko-ohjaustunneilla). Listana pisimmätkin asetukset ovat noin puolet rajasta. Jos nimessä on lainaus- tai heittomerkki, ne näkyvät muistissa toisin päin.

Voit muokata asetuksia myös Shellyn hallinnan kautta, mutta helpommin se käy asetussivulla tai [asetusskriptillä](#asetusten-muokkaaminen-skriptin-kautta-etänä). Käsin muokatut asetukset tulevat voimaan, kun skripti käynnistetään uudestaan tai sille lähetetään pyyntö `r=r` (ks. [HTTP-rajapinta](#http-rajapinta)). Listan lopusta puuttuva arvo saa oletusarvon.

Jos käsin muokattu asetus on virheellinen (esimerkiksi rikkinäinen lista), skripti jatkaa aiemmilla asetuksilla tai oletusarvoilla eikä pysähdy.

**shelly-porssisahko 10.0.0:n asetukset** ovat avaimissa `porssisahko`, `porssisahko-1`, `porssisahko-2` ja `porssisahko-3` (sama muoto). Päivityksessä ne siirretään PriceShiftin avaimiin: kelvollinen vanha avain poistetaan ja asetukset tallennetaan uuteen avaimeen. Virheellinen vanha arvo jätetään ennalleen, ja se ohjaus käynnistyy oletusasetuksilla.

**Version 3.x asetukset** ovat avaimissa `porssi`, `porssi-1`, `porssi-2` ja `porssi-3`. Ne luetaan kerran päivityksen yhteydessä (jos 10.0.0:n asetuksia ei ole), ja niiden mukaisesti tehdään PriceShiftin asetukset. Sen jälkeen version 3.x asetuksia ei enää käytetä eikä niihin kirjoiteta, eikä niitä koskaan poisteta.

Shellyn hallinnan KVS-sivu (Advanced → KVS) versiosta 3.x päivitetyssä laitteessa: version 3.x avaimet `porssi...` ja PriceShiftin avaimet `priceshift...` rinnakkain.

![Shellyn KVS-sivu: avaimet porssi, porssi-1..3, priceshift, priceshift-1..3 ja priceshift-ext](../img/kvs.png)

Hinnat ja historia ovat vain laitteen työmuistissa, eivätkä ne säily skriptin uudelleenkäynnistyksen tai sähkökatkon yli.

### Miksi historia on niin lyhyt?

Historian pituus on asetus (ks. [Yleiset asetukset](#yleiset-asetukset)), oletuksena 24 riviä. Rivit jaetaan tasan käytössä olevien ohjausten kesken, esimerkiksi 24 riviä ja kolme ohjausta tarkoittaa kahdeksaa riviä kullekin.

Pituuden voi nostaa enintään 96 riviin. Yksi rivi vie muistia noin kuusi tavua.

### Miksi historiassa on rivi ajalla 00.00.0000 00:00?

Rivi on kirjattu heti laitteen käynnistyttyä, ennen kuin laite on saanut kellonajan verkosta. Näin käy tyypillisesti sähkökatkon jälkeen.

### Mitä tapahtuu kesä- ja talviaikaan siirryttäessä?

Ohjaus toimii myös kellonsiirtopäivinä, ja jaksojen rajat sekä päivämaksun rajat noudattavat kellonaikaa myös yön tunteina ennen kellonsiirtoa. Skripti tunnistaa kellonsiirtopäivän tuntien määrästä (23 tai 25) ja laskee siirron hetken EU:n säännön mukaan (klo 01:00 UTC). Laitteen pitää siis olla aikavyöhykkeellä, joka noudattaa EU:n kesäaikaa, kuten kaikki hinta-alueet.

## Teknistä tietoa

### Yleistä

* Shellyn muisti on vähäinen, joten skripti on kirjoitettu muistia säästäen, ja osa ratkaisuista palvelee minimointia
* Vanhemmat laiteohjelmistot, kuten Gen 2:n 1.3.2, käsittelevät lohkon sisällä esiteltyjä `let`- ja `const`-muuttujia kuin `var`-muuttujia. Koontivaihe muuttaa ne siksi `var`-muotoon
* Lopullinen asennettava skripti on "kääntöprosessin" tulos
* Staattiset palvelimen tiedostot pakataan ja base64-enkoodataan
* Staattisiin tiedostoihin viitataan versiolla (`?r=s.js&v=<tiiviste>`), jonka koontivaihe laskee tiedostojen sisällöstä. Selain pitää ne välimuistissa (`Cache-Control: max-age, immutable`), pääsivua ja tilatietoja ei tallenneta (`no-store`). Uusi versio on uusi osoite, joten vanhaa tiedostoa ei käytetä päivityksen jälkeen (uusi versiossa 11)
* Käyttöliittymän välilehtiratkaisu pohjautuu [tähän esimerkkiin](https://alvarotrigo.com/blog/html-css-tabs/)
* Pääskripti minimoidaan. Lisäosaversioissa lisäosan asetukset jätetään selkokielisiksi, jotta niitä voi muokata laitteen skriptieditorissa, ja lisäosan koodiosa tiivistetään
* Hintojen haku hintalähteen mukaan:
  * **Elering** (Suomi, Viro, Latvia ja Liettua): hinnat haetaan [CSV-rajapinnasta](https://dashboard.elering.ee/assets/api-doc.html#/nps-controller/getPriceAsCSVUsingGET) muistin säästämiseksi, koska Eleringin JSON vie liikaa muistia.
  * **Energy-Charts** (Euroopan hinta-alueet): hinnat haetaan JSON-muodossa. Vastaus on pieni, noin 2 kt päivältä, joten se voidaan jäsentää laitteessa suoraan. Huomioi Energy-Chartsin pyyntörajoitus (ks. [Energy-Charts](#energy-charts)).
  * **Oma hintaproxy tai toinen Shelly-rele**: hinnat saadaan valmiiksi pakattuina, joten laitteen ei tarvitse jäsentää lähteen vastausta itse (uusi versiossa 11, ks. [Oma hintalähde (proxy)](#oma-hintalähde-proxy) ja [Toinen Shelly-rele hintalähteenä](#toinen-shelly-rele-hintalähteenä)).
* Hinnat ja historia pidetään muistissa pakattuina merkkijonoina
* Sama skripti toimii Gen 2-, Gen 3- ja Gen 4 -laitteissa. Raskas laskenta tehdään vain pääsilmukasta,<br>
  koska Gen 2 -laitteissa kutsupino on vastauskäsittelijöiden sisällä pieni
* Lähdekoodissa alkuperäiseen versioon tehdyt muutokset on merkitty kommentilla, joka alkaa `v10:` tai `v11:` (muutoksen versio kehityksen aikana)

### Muistin käyttö

Shellyn skriptimuisti on noin 25 kilotavua, ja se on yhteinen laitteen kaikille skripteille.

**Laiteohjelmisto 2.2.0 ja uudemmat:** Shelly muutti versiossa 2.2.0 skriptien muistin siivousta suorituskyvyn parantamiseksi. Osa skriptin vapauttamasta muistista siivotaan nyt vasta, kun muistia tarvitaan, kun taas versio 2.0.3 siivosi sen heti. Shelly on vahvistanut, että muutos on tarkoituksellinen ja pysyvä. Siksi muistilukemat kasvavat käytännössä koko skriptimuistin, noin 25 kt:n, verran ennen kuin muisti siivotaan, eivätkä ne kerro todellista käyttöä. Tilasivun alatunnisteen luvuista ei voi arvioida muistin riittävyyttä. Toimintaan muutos ei vaikuta: testeissä, joissa muistia varattiin, kunnes se loppui, skripti sai käyttöönsä yhtä paljon muistia kuin versiolla 2.0.3. Tämän osion luvut on mitattu versiolla 2.0.3. Katso myös [issue GitHubissa](https://github.com/mattik-gh/priceshift-for-shelly/issues/3).

|  | Alkuperäinen 3.4.0 | PriceShift |
| --- | --- | --- |
| Käytössä levossa, kolme ohjausta | noin 9,8 kt | noin 9,1 kt |
| Huippu hintoja haettaessa, kolme ohjausta | noin 19,3 kt | noin 20,1 kt |
| Huippu asetuksia tallennettaessa, kolme ohjausta | noin 21,0 kt | ei nosta huippua |
| **Suurin huippu**, kolme ohjausta | **noin 21,0 kt** (asetusten tallennus) | **noin 20,1 kt** (hintahaku) |
| Suurin huippu ajoittain (Cloudflaren lisäotsakkeet) | noin 23 kt | noin 22 kt |
| **Yksi ohjaus** (uuden asennuksen oletus): **levossa / huippu** | - (aina kolme ohjausta) | noin 7,1-8,0 kt / 18,4-18,6 kt |
| Täysi historia (72 riviä) | noin 6 kt | noin 0,4 kt |

Alkuperäinen ja PriceShift on mitattu samoissa oloissa. Kilotavu (kt) on tässä 1000 tavua. Nykyiset arvot näkyvät tilasivun alatunnisteessa. Tarkemmat mittaukset: [docs/vertailu-3.4.0.md](vertailu-3.4.0.md).

Ajoittainen korkeampi huippu johtuu siitä, että Eleringin edessä oleva Cloudflare lisää osaan vastauksista ylimääräisiä HTTP-otsakkeita. Skripti ei voi vaikuttaa siihen. Lisäotsakkeet tulevat satunnaiseen osaan vastauksista kaikilla Shelly-malleilla.

Muistin riittävyyttä kannattaa arvioida ajoittaisen huipun mukaan. Sen ja skriptimuistin rajan (noin 25 kt) väliin jää varaa vaihtelulle, jota ei voi ennakoida. Eleringin hinnoilla vara on:

| Ohjauksia | Vara |
| --- | --- |
| 1 | noin 4,5 kt |
| 3 | noin 3 kt |
| 4 | noin 2,5 kt |

Ajoittaisen huipun lisä (noin 2 kt, Cloudflaren pitkät otsakkeet) on arvioitu.

Vara on tarkoitettu PriceShiftin oman muistinkäytön vaihteluun. Laitteen muut skriptit käyttävät samaa skriptimuistia, joten jokainen muu skripti pienentää varaa.

Kevyempi hintahaku antaa enemmän varaa. Energy-Chartsin hinnoilla varaa on noin 1,5 kt enemmän kuin taulukon Eleringin hinnoilla ja oman hintaproxyn tai toisen Shelly-releen hinnoilla varaa on noin 5-7 kt, ohjausten määrästä riippuen. Proxya käyttämällä muistin huippu muodostuu käyttöliittymän latauksesta, ei hintahausta (ks. alla). Tilasivun alatunniste näyttää, paljonko skriptimuistia laitteessa on enimmillään käytettävissä. Jos sitä on vähemmän kuin noin 25 kt, käytä kevyempää hintahakua, varsinkin useammalla ohjauksella. Muuten kevyempi hintahaku ei ole tarpeen.

Muistin käyttöön voi vaikuttaa näillä:

* **Ohjausten määrä:** noin 0,7 kilotavua per ohjaus, vaikka ohjaus ei olisi käytössä ([Yleiset asetukset](#yleiset-asetukset))
* **Historian pituus:** noin 6 tavua per rivi, eli 96 riviä vie noin 0,6 kilotavua ([Yleiset asetukset](#yleiset-asetukset))
* **Lisäosaversio:** noin 0,6-0,7 kilotavua enemmän kuin tavallinen skripti
* **Laitteen muut skriptit:** ne käyttävät samaa muistia

**Oma hintaproxy**: hintahaun huippu on paljon pienempi, noin 10 kt (Eleringin hinnoilla noin 18,4 kt), koska proxyn pakattua vastausta ei tarvitse jäsentää. Silloin suurin huippu syntyy käyttöliittymän ensimmäisellä latauksella, noin 17,6 kt: laite purkaa sivun tiedostot muistiin lähettäessään niitä. Selain tallentaa tiedostot välimuistiin, joten tämä toistuu vain ensimmäisellä latauksella kussakin selaimessa ja skriptin päivityksen jälkeen. Tilasivun alatunnisteen "suurin käyttö" on suurin arvo skriptin käynnistyksen jälkeen, syntyi se hintahausta tai sivun latauksesta.

## Muut dokumentit

- [README](../README.fi.md): asennus, päivitys, käyttöönotto ja yleisimmät kysymykset
- [CHANGELOG.fi.md](../CHANGELOG.fi.md): muutokset versioittain
- [Hintaproxy](../proxy/README.fi.md): oma hintalähde Shellyssä, Node.js:llä tai Home Assistantin lisäosana
- [Lisäosan tiedot](addons.fi.md): lisäosan käytettävissä olevat tiedot, tilakoodit ja esimerkit
- [Hintojen ja historian purku](unpack.fi.md): purkufunktiot ulkoiselle ohjelmalle
- [Vertailu versioon 3.4.0](vertailu-3.4.0.md): tekninen vertailu alkuperäiseen
- [Testaus](../test/README.md): skriptin kääntäminen, simulaattori, testit ja laitteilla tehdyt testit

Palautteen voi antaa [README:n kyselyllä](../README.fi.md#palaute), ja virheistä voi ilmoittaa [issue-listaan](https://github.com/mattik-gh/priceshift-for-shelly/issues). Lisenssi ja vastuuvapaus: ks. [README](../README.fi.md#lisenssi-ja-vastuuvapaus).
