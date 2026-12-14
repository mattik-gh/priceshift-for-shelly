# Oma hintalähde (proxy)

Uusi versiossa 11. Osa [PriceShiftiä](../README.fi.md) ([@mattik-gh](https://github.com/mattik-gh)).

In English: [README.md](README.md)

**Mihin proxy on tarkoitettu.** Proxy hakee hinnat lähteestä, pitää ne välimuistissaan ja antaa ne edelleen omille laitteillesi. Sitä tarvitaan, kun hinnat halutaan lähteestä, jota pääskripti ei hae suoraan (Nord Pool tai ENTSO-E), tai kun usea laite käyttää samoja hintoja: proxy hakee ne lähteestä kerran kaikille, jolloin esimerkiksi Energy-Chartsin pyyntöraja ei rajoita laitteiden määrää ja pääskriptin hintahaku kevenee. Valmiita proxyja on kolme: Nord Poolista ja Energy-Chartsista hakevat toimivat Shellyssä tai Node.js:llä, ENTSO-E:stä hakeva Node.js:llä. Hintalähteen ja ympäristön valinta koko ratkaisun kannalta: käsikirjan [Hintalähteet](../docs/manual.fi.md#hintalähteet).

**Vain omaan käyttöön, omassa suljetussa verkossa.** Proxya ei ole suunniteltu eikä testattu julkiseen käyttöön: avain estää lähinnä vahingossa tapahtuvan käytön, eikä proxyssa ole suojausta väärinkäyttöä tai kuormitusta vastaan. Älä avaa proxyn porttia internetiin äläkä tarjoa sitä muiden käyttöön.

**Hintalähteiden ehdot eivät salli hintojen jakamista eteenpäin julkisesti.** Nord Poolin [käyttöehdot](https://www.nordpoolgroup.com/en/About-us/terms-and-conditions-for-useofwebsite/) kieltävät edelleenjakelun ilman kirjallista lupaa. ENTSO-E:n [käyttöehtojen](https://transparencyplatform.zendesk.com/hc/en-us/articles/40921911218961-Legal-Terms-and-Conditions) mukaan vapaasti jaettavat tiedot on lueteltu erikseen, eivätkä vuorokausimarkkinan hinnat ole listalla: niiden oikeudet kuuluvat sähköpörsseille. Energy-Chartsin hinnat ovat osalla alueista vapaasti käytettävissä (CC BY 4.0), muilla vain yksityiseen ja sisäiseen käyttöön; ehdot kerrotaan rajapinnan jokaisessa vastauksessa.

Pääskriptin asetus (Hintalähde: **Oma proxy** ja proxyn osoite) on kuvattu käsikirjan kohdassa [Oma hintalähde (proxy)](../docs/manual.fi.md#oma-hintalähde-proxy).

## Sisällys
- [Valmiit proxyskriptit](#valmiit-proxyskriptit)
- [Tuetut alueet](#tuetut-alueet)
- [Shellyssä](#shellyssä)
- [Node.js:llä](#nodejsllä)
- [ENTSO-E](#entso-e)
- [Energy-Charts](#energy-charts)
- [Tila ja loki](#tila-ja-loki)
- [Hinnat muihin sovelluksiin](#hinnat-muihin-sovelluksiin)
- [Kuorma ja muisti](#kuorma-ja-muisti)
- [Rajoitukset](#rajoitukset)
- [Rajapinta (oma proxy)](#rajapinta-oma-proxy)

## Valmiit proxyskriptit

| Tiedosto | Hintalähde | Toimii |
| --- | --- | --- |
| [proxy-nordpool.js](../dist/proxy/proxy-nordpool.js) | Nord Pool | Shellyssä tai Node.js:llä |
| [proxy-entso.js](../dist/proxy/proxy-entso.js) | ENTSO-E Transparency Platform (virallinen rajapinta) | vain Node.js:llä |
| [proxy-energycharts.js](../dist/proxy/proxy-energycharts.js) | Energy-Charts (Fraunhofer ISE, ei rekisteröitymistä, kevyin) | Shellyssä tai Node.js:llä |

Node.js-asennukseen on valmis paketti [priceshift-proxy.tar.gz](../dist/proxy/priceshift-proxy.tar.gz): asennusskripti, Node.js-ajoympäristö ja kaikki proxyt, ks. [Palveluksi Raspberry Pi:hin tai muuhun Linuxiin](#palveluksi-raspberry-pihin-tai-muuhun-linuxiin-asennusskripti).

Kaikki antavat samat day-ahead-hinnat [rajapinnan](#rajapinta-oma-proxy) mukaisissa muodoissa: pakattuna pääskriptille, ja Node.js:llä myös JSONina ja CSV:nä muuhun käyttöön (ks. [Hinnat muihin sovelluksiin](#hinnat-muihin-sovelluksiin)). Ne toimivat samoin, vain haku ja vastauksen jäsennys eroavat.

Proxy hakee tämän päivän hinnat käynnistyessä ja huomisen noin klo 13:30-13:40 Keski-Euroopan aikaa. Hinnat ovat proxyn muistissa, eikä pääskriptin pyyntö koskaan aiheuta hakua lähteeseen. Jos pyydetyn päivän hintoja ei vielä ole, vastaus on 503, ja otsake `Retry-After` kertoo, milloin proxy hakee ne itse (oma hakuaika tai seuraava yritys + 30 s). Pääskripti odottaa sen ilman virhettä ja kirjaa lokiin yhden rivin. Epäonnistunut haku yritetään uudelleen 1, 5 ja sitten 15 minuutin välein. Jos lähde vastaa 429 (liikaa pyyntöjä) ja antaa otsakkeen `Retry-After`, proxy odottaa sen ajan, jos se on pidempi (enintään tunnin), ja kirjaa seuraavan yrityksen ajan lokiin.

Huomisen hinnat haetaan lähteestä vielä kerran klo 23:50 + laitekohtainen viive (alueen aikaa), jolloin mahdollinen myöhäinen korjaus tulee käyttöön ennen vuorokauden vaihtumista. Pääskripti tarkistaa tämän päivän hinnat keskiyön jälkeen ja saa tuoreen hakuajan. Tallessa olevat hinnat korvataan vasta, kun uudet on jäsennetty ja tarkistettu; jos tarkistus epäonnistuu, vanhat hinnat jäävät käyttöön eikä tarkistusta yritetä uudelleen. Myöhäiset korjaukset ovat harvinaisia, joten tarkistuksen voi myös ottaa pois käytöstä (asetus `recheck: false`, Node.js:llä `--recheck false`), jolloin huomisen hinnat haetaan vain kerran iltapäivällä.

Shellyssä tarkistus jätetään väliin, jos skriptin muistihuippu on jo yli 23 000 tavua: tarkistuksen aikana muistissa on kolmen päivän hinnat kahden sijaan, mikä nostaa huippua noin 0,8 kt. On parempi jättää tarkistus tekemättä kuin päästä muistin rajalle, sillä iltapäivällä haetut hinnat ovat voimassa. Väliin jätetty tarkistus näkyy tilassa negatiivisena `rfTs`-arvona ja konsolissa. Laiteohjelmistolla 2.2.0 ja uudemmilla tarkistus tehdään aina, ellei sitä ole kytketty pois asetuksella `recheck: false`, koska niiden muistilukemat eivät kerro todellista käyttöä (uusi versiossa 11.1.0). Proxyn mitattu muistintarve tarkistuksen aikana mahtuu laitteeseen, kun proxy on laitteen ainoa iso skripti.

ENTSO-E:n vastaus ei mahdu Shellyn skriptimuistiin. Pelkkä haku vie noin 22 kt Shellyn 25 kt:n skriptimuistista, kun Nord Poolin haku vie noin 17 kt. Shellyssä ENTSO-E-proxy pysähtyy virheeseen (`stop`: `Node.js only`) eikä tee hakuja.

Shelly-proxyn asetukset ovat skriptin alussa (Node.js:llä ne annetaan komentorivillä):

| Asetus | Selite | Oletus |
| --- | --- | --- |
| `area` | Hinta-alueen koodi, esim. `SE3`, ks. [Tuetut alueet](#tuetut-alueet). Aikavyöhyke päätellään alueesta. | ei oletusta, pakollinen |
| `ep` | Osoitteen viimeinen osa | `prices` |
| `recheck` | Huomisen hintojen tarkistus ennen keskiyötä (`true` = käytössä, `false` = ei käytössä), ks. yllä | `true` |
| `key` | Proxyn avain (`true` = käytössä, `false` = ei avainta, jolloin kuka tahansa verkossa voi käyttää proxya), ks. [Shellyssä](#shellyssä) | `true` |

Tuetut alueet ovat skriptissä kiinteänä listana, josta myös aikavyöhyke päätellään. Listaa ei kannata muuttaa: muut alueet eivät välttämättä toimi oikein (esimerkiksi Iso-Britannian huomisen viimeisen tunnin hinta julkaistaan vasta seuraavana päivänä). Muu alue näkyy virheenä tilassa (`stop`, esim. `unknown area SE5`) ja konsolissa, eikä hintoja silloin haeta. Korjaa alue ja käynnistä skripti uudelleen.

Alueella ei ole oletusta, vaan se asetetaan aina itse: väärän alueen hinnat ohjaisivat väärin ilman mitään virhettä. Ilman aluetta proxy ei hae hintoja, ja tilassa näkyy `stop`: `area not set`. Aseta alue uudelleen myös päivittäessäsi proxyskriptiä, koska uusi versio kopioidaan vanhan päälle.

## Tuetut alueet

| Koodi | Maa / alue | Aikavyöhyke | Nord Pool | ENTSO-E | Energy-Charts | Huom. |
| --- | --- | --- | :---: | :---: | :---: | --- |
| **Pohjoismaat ja Baltia** | | | | |  |
| `DK1` | Tanska, länsi (Jyllanti ja Fyn) | CET | ✔ | ✔ | ✔ |  |
| `DK2` | Tanska, itä (Seelanti) | CET | ✔ | ✔ | ✔ |  |
| `EE` | Viro | EET | ✔ | ✔ | ✔ |  |
| `FI` | Suomi | EET | ✔ | ✔ | ✔ |  |
| `LT` | Liettua | EET | ✔ | ✔ | ✔ |  |
| `LV` | Latvia | EET | ✔ | ✔ | ✔ |  |
| `NO1` | Norja, itä (Oslo) | CET | ✔ | ✔ | ✔ |  |
| `NO2` | Norja, lounais (Kristiansand) | CET | ✔ | ✔ | ✔ |  |
| `NO3` | Norja, keski (Trondheim) | CET | ✔ | ✔ | ✔ |  |
| `NO4` | Norja, pohjoinen (Tromssa) | CET | ✔ | ✔ | ✔ |  |
| `NO5` | Norja, länsi (Bergen) | CET | ✔ | ✔ | ✔ |  |
| `SE1` | Ruotsi, Luulaja | CET | ✔ | ✔ | ✔ |  |
| `SE2` | Ruotsi, Sundsvall | CET | ✔ | ✔ | ✔ |  |
| `SE3` | Ruotsi, Tukholma | CET | ✔ | ✔ | ✔ |  |
| `SE4` | Ruotsi, Malmö | CET | ✔ | ✔ | ✔ |  |
| **Keski-Eurooppa** | | | | |  |
| `AT` | Itävalta | CET | ✔ | ✔ | ✔ |  |
| `BE` | Belgia | CET | ✔ | ✔ | ✔ |  |
| `CH` | Sveitsi | CET |  |  | ✔ |  |
| `CZ` | Tšekki | CET |  | ✔ | ✔ |  |
| `DE-LU` | Saksa ja Luxemburg | CET | ✔ | ✔ | ✔ |  |
| `FR` | Ranska | CET | ✔ | ✔ | ✔ |  |
| `HU` | Unkari | CET |  | ✔ | ✔ |  |
| `NL` | Alankomaat | CET | ✔ | ✔ | ✔ |  |
| `PL` | Puola | CET | ✔ | ✔ | ✔ |  |
| `SI` | Slovenia | CET |  | ✔ | ✔ |  |
| `SK` | Slovakia | CET |  | ✔ | ✔ |  |
| **Etelä-Eurooppa** | | | | |  |
| `BG` | Bulgaria | EET |  | ✔ | ✔ |  |
| `ES` | Espanja | CET |  | ✔ | ✔ |  |
| `GR` | Kreikka | EET |  | ✔ | ✔ |  |
| `HR` | Kroatia | CET |  | ✔ | ✔ |  |
| `IT-CALA` | Italia, Calabria | CET |  | ✔ | ✔ |  |
| `IT-CNOR` | Italia, keski-pohjoinen | CET |  | ✔ | ✔ |  |
| `IT-CSUD` | Italia, keski-etelä | CET |  | ✔ | ✔ |  |
| `IT-NORD` | Italia, pohjoinen | CET |  | ✔ | ✔ |  |
| `IT-SARD` | Italia, Sardinia | CET |  | ✔ | ✔ |  |
| `IT-SICI` | Italia, Sisilia | CET |  | ✔ | ✔ |  |
| `IT-SUD` | Italia, etelä | CET |  | ✔ | ✔ |  |
| `ME` | Montenegro | CET |  | ✔ | ✔ | tuntihinnat ¹ |
| `MK` | Pohjois-Makedonia | CET |  | ✔ |  | tuntihinnat ¹ |
| `RO` | Romania | EET |  | ✔ | ✔ |  |
| `RS` | Serbia | CET |  | ✔ | ✔ |  |

¹ Alueilla `ME` ja `MK` on vain tuntihinnat: valitse ohjauksen hinnan tarkkuudeksi **Tunnin keskiarvo**. Jos tarkkuudeksi on valittu 15 tai 30 minuuttia, pääskripti ohjaa silti tunneittain, ja tuntimäärän desimaalit pyöristetään ylöspäin kokonaisiin tunteihin (esim. 1,5 h = 2 tuntia).

CET = Keski-Euroopan aika, EET = Itä-Euroopan aika (molemmat kesäaikoineen). Aikavyöhyke päätellään alueen koodista. Nord Poolin rajapinnasta saa 21 alueen hinnat, ENTSO-E:stä 40 alueen (ei Sveitsiä, `CH`) ja Energy-Chartsista 40 alueen (ei Pohjois-Makedoniaa, `MK`).

Iso-Britanniaa, Irlantia ja Portugalia ei tueta, koska niiden huomisen viimeisen tunnin hinta julkaistaan vasta seuraavana päivänä.

## Shellyssä

Shellyssä voi ajaa Nord Pool- tai Energy-Charts-proxyn ([proxy-nordpool.js](../dist/proxy/proxy-nordpool.js) tai [proxy-energycharts.js](../dist/proxy/proxy-energycharts.js)). Energy-Charts-proxy on kevyempi, koska Energy-Chartsin vastaus on pieni, noin 2 kt päivältä.

1. Asenna skripti omaan Shellyynsä kuten pääskripti: kirjastosta kohta **PriceShift | Price proxy: Nord Pool** tai **PriceShift | Price proxy: Energy-Charts**, ks. [Asennus](../README.fi.md#asennus).
2. Aseta alue skriptin alkuun, esimerkiksi `area: "SE3"`, ja käynnistä skripti. Laita myös **Run on startup** päälle.
3. Skripti luo ensimmäisellä käynnistyksellä proxyn avaimen ja tulostaa jokaisella käynnistyksellä konsoliin osoitteen avaimineen, esimerkiksi `http://192.168.1.50/script/1/prices?k=<avain>`. Kopioi se pääskriptin asetuksiin.

Osoite on muotoa `http://<proxy-Shellyn osoite>/script/<skriptin numero>/prices?k=<avain>`. Avain tallentuu KVS-avaimeen `priceshift-proxy-key`. Uuden avaimen saa poistamalla KVS-avaimen ja käynnistämällä skriptin uudelleen.

Proxy toipuu sähkökatkosta itsestään ja hakee hinnat uudelleen. Jos proxy, kuten Shelly The Pill tai Raspberry Pi, on ilman varavirtaa, se käynnistyy katkon jälkeen yhtä aikaa pääskriptien kanssa, ja pääskriptit saavat hinnat noin kaksi minuuttia myöhemmin: kolmen epäonnistuneen haun jälkeen ne pitävät tauon ennen uutta yritystä. Siihen asti lähtöjä ohjataan varmuustuntien mukaan. Varavirta ei siis ole välttämätön, mutta sen kanssa hinnat ovat saatavilla heti, kun pääskriptit käynnistyvät.

Proxy ei mahdu samaan laitteeseen pääskriptin tai muiden isompien skriptien kanssa. Nord Pool -proxyn muistihuippu on noin 20-21,5 kt ja Energy-Charts-proxyn noin 13-14 kt, ja skriptit jakavat saman 25 kt:n muistin.

Jos proxylle ei ole vapaana toista Shelly-laitetta, proxyn voi asentaa esimerkiksi Shelly The Pill -laitteeseen. Se on pieni Shelly-laite, jossa on sama laiteohjelmisto, hallinta ja skriptituki kuin Shellyn releissä: skripti asennetaan ja päivitetään samalla tavalla, eikä The Pill -laite vaadi muita Shellyjä enempää ylläpitoa. Shellyn sijaan proxyn voi ajaa myös missä tahansa [Node.js](#nodejsllä)-ympäristössä (versio 18 tai uudempi), esimerkiksi Raspberry Pi:llä. ENTSO-E-proxy toimii vain Node.js:llä.

Nord Pool -proxy on testattu laitteilla Pro 2 gen2, Outdoor Plug S gen3, The Pill (gen3) ja Shelly 1 gen4, Energy-Charts-proxy laitteella The Pill (gen3).

### Proxy-Shelly salasanalla

Kun proxy-Shellyyn on asetettu salasana (Shellyn hallinnassa *Settings → Authentication*), laite vaatii tunnistautumisen myös proxyn osoitteeseen. Ilman tunnuksia pääskripti saa vastauksen 401, ja asetussivun osoitteen tarkistus näyttää virheen. Tunnukset voi antaa osoitteessa, ja Shelly hoitaa tunnistautumisen (digest) itse:

```
http://admin:<salasana>@192.168.1.50/script/1/prices
```

Huomioitavaa:

- Osoite saa olla enintään 64 merkkiä, joten salasanalle jää noin 15-20 merkkiä.
- Salasana tallentuu pääskriptin laitteeseen tavallisena tekstinä osana osoitetta, ja se näkyy asetussivulla.
- Kun yhteys on HTTP:tä ilman TLS-salausta, kuten Shellyjen kanssa yleensä, osoite salasanoineen kulkee selaimen ja laitteen välillä tavallisena tekstinä aina, kun asetussivua käytetään: se on asetus, ei tunnistautumista. Kuka tahansa verkkoliikennettä seuraava näkee sen. Shellyjen välisessä haussa salasana ei kulje selväkielisenä, koska Shelly tunnistautuu digest-menetelmällä.
- Käytä proxy-Shellyssä salasanaa, jota et käytä muualla. Salasana estää lähinnä vahingossa tapahtuvan käytön. Varsinainen tietoturvakeino se ei ole.

## Node.js:llä

Esim. Raspberry Pi, Node.js 18 tai uudempi, ei muita riippuvuuksia. Alla ensin asennus palveluksi asennusskriptillä, sitten käynnistys komentoriviltä kokeiluun ja asennus palveluksi käsin.

Home Assistantissa (Home Assistant OS tai Supervised) proxyn voi ajaa myös valmiina add-onina, jonka asetukset tehdään Home Assistantin käyttöliittymässä: [priceshift-proxy-for-ha](https://github.com/mattik-gh/priceshift-proxy-for-ha).

### Palveluksi Raspberry Pi:hin tai muuhun Linuxiin (asennusskripti)

Jatkuvaan käyttöön proxy asennetaan palveluksi, joka käynnistyy koneen käynnistyessä. Helpoin tapa on asennusskripti. Se toimii Debianissa, Raspberry Pi OS:ssä ja muissa systemd-järjestelmissä.

Testattu:
- Raspberry Pi, Debian 12 (bookworm): Node.js 18 (Debianin paketti)
- Debian 13.7 (trixie): Node.js 20 (Debianin paketti) ja 26.13.0 LTS (nodejs.org)
- Ubuntu 26.04.1 LTS: Node.js 22 (Ubuntun paketti) ja 26.13.0 LTS (nodejs.org)

1. Node.js (jakelun paketti riittää: Debian 12:ssa versio 18, Debian 13:ssa versio 20, Ubuntu 26.04:ssä versio 22):

    ```
    sudo apt update && sudo apt install -y nodejs
    ```

    Jos asennat uudemman Node.js:n nodejs.org:n paketista, se tarvitsee Debianissa ja Ubuntussa myös kirjaston `libatomic1` (`sudo apt install -y libatomic1`).

2. Kopioi paketti [priceshift-proxy.tar.gz](../dist/proxy/priceshift-proxy.tar.gz) koneelle (esim. `scp`) ja pura se:

    ```
    tar xzf priceshift-proxy.tar.gz
    cd priceshift-proxy
    ```

    Kansiossa ovat asennusskripti `install.sh`, `node-run.js`, proxyskriptit `proxy-nordpool.js`, `proxy-entso.js` ja `proxy-energycharts.js` sekä tämä ohje.

3. Asennus:

    ```
    sudo bash install.sh
    ```

    Asennusskripti tekee seuraavat:

    - **Kysymykset:** lähde (`nordpool`, `entso` tai `energycharts`), alue (ks. [Tuetut alueet](#tuetut-alueet)) ja ENTSO-E:llä token. Token ei näy kirjoitettaessa eikä liitettäessä, mutta Enterin jälkeen näkyy yhtä monta tähteä kuin tokenissa on merkkejä.
    - **Portit:** HTTP (oletus 8780) ja HTTPS (oletus 8743). Jos HTTPS:ää ei haluta, sen portiksi annetaan `-`. HTTP-portti on aina auki, myös HTTPS:n rinnalla, esimerkiksi muita sovelluksia varten.
    - **HTTPS:** itse allekirjoitettu varmenne luodaan kansioon `/etc/priceshift-proxy`, jota vain root voi lukea, ja palvelu saa sen systemd:n `LoadCredential`-toiminnolla. Pääskripti ei tarkista varmennetta: yhteys on salattu, mutta palvelinta ei todenneta.
    - **Lopuksi:** skripti luo proxyn avaimen muodossa `xxxx-yyyy-zzzz`, tallentaa asetukset ja avaimen tiedostoon `/etc/priceshift-proxy.env`, jota vain root voi lukea, kopioi tiedostot kansioon `/opt/priceshift-proxy` sekä luo ja käynnistää palvelun `priceshift-proxy`. Se näyttää proxyn tilan ja osoitteen avaimineen pääskriptin asetuksiin, HTTPS-osoitteen, jos HTTPS on käytössä. Mitään ei ladata verkosta.

4. Tarkistus ja loki:

    ```
    systemctl status priceshift-proxy
    journalctl -u priceshift-proxy -n 20
    ```

**Päivitys:** pura uusi paketti ja aja `sudo bash install.sh` uudelleen. Tiedostot kopioidaan, tallennetut asetukset säilyvät ja palvelu käynnistetään uudelleen. Asetukset, kuten hintalähteen tai alueen, voi muuttaa: `sudo bash install.sh --reconfigure`.

### Käsin komentoriviltä

Kopioi samaan kansioon [node-run.js](node-run.js) ja proxyskripti ([proxy-nordpool.js](../dist/proxy/proxy-nordpool.js), [proxy-entso.js](../dist/proxy/proxy-entso.js) tai [proxy-energycharts.js](../dist/proxy/proxy-energycharts.js)) ja käynnistä:

```
PROXY_KEY=abcd-efgh-ijkm node node-run.js --area OMA-ALUE --port 8780
```

ENTSO-E (ks. [ENTSO-E](#entso-e)):

```
PROXY_KEY=abcd-efgh-ijkm ENTSO_TOKEN=OMA-TOKEN node node-run.js --src entso --area OMA-ALUE --port 8780
```

Energy-Charts (ks. [Energy-Charts](#energy-charts)):

```
PROXY_KEY=abcd-efgh-ijkm node node-run.js --src energycharts --area OMA-ALUE --port 8780
```

Korvaa komennoissa `OMA-ALUE` oman alueesi koodilla (ks. [Tuetut alueet](#tuetut-alueet)) ja ENTSO-E:n `OMA-TOKEN` omalla tokenillasi. Jos alue jää vaihtamatta, proxy ei hae hintoja, ja tilassa ja lokissa näkyy `unknown area OMA-ALUE`.

`PROXY_KEY` on proxyn avain, jota kaikki pyynnöt tarvitsevat. Keksi oma avain muodossa `xxxx-yyyy-zzzz` (merkit 0-9 ja a-z), älä käytä esimerkin avainta. Ilman avainta proxy ei käynnisty; valinnalla `--key false` se käynnistyy ilman avainta, jolloin kuka tahansa verkossa voi käyttää sitä.

Avain annetaan pyynnössä otsakkeessa `Authorization: Bearer <avain>` tai osoitteessa `?k=<avain>`. Otsake on suositeltava, koska avain ei silloin näy osoitteessa, joka voi päätyä esimerkiksi lokeihin. Pääskripti käyttää otsaketta.

Osoitteeksi `http://<koneen osoite>:8780/prices?k=<avain>`.

| Valinta | Merkitys | Oletus |
| --- | --- | --- |
| `--src` | hintalähde: `nordpool`, `entso` tai `energycharts` | `nordpool` |
| `--area` | hinta-alue, ks. [Tuetut alueet](#tuetut-alueet) | pakollinen |
| `--port` | HTTP-portti | `8780` |
| `--host` | kuunneltava osoite | kaikki verkkoliitännät |
| `--recheck false` | ei huomisen hintojen tarkistusta ennen keskiyötä | tarkistus käytössä |
| `--key false` | ei avainta | avain käytössä |
| `--script` | proxyskriptin polku | `proxy-<lähde>.js` samasta kansiosta |
| `--show-address false` | käynnistysrivi ilman osoitteita, kun osoitteet näytetään muualla | osoitteet näytetään |
| `--tls-cert`, `--tls-key` | varmenne ja sen yksityinen avain: HTTPS lisäksi portissa `--tls-port` | ei HTTPS:ää |
| `--tls-port` | HTTPS-portti | `8743` |
| `--id` | oma tunniste laitekohtaisen viiveen laskentaan | `/etc/machine-id` tai MAC-osoite |

Hakujen laitekohtainen viive lasketaan tiedostosta `/etc/machine-id` tai koneen MAC-osoitteesta, joten eri käyttäjien proxyt eivät hae samalla hetkellä. Älä avaa porttia internetiin.

Komennot sopivat kokeiluun tai muihin kuin systemd-järjestelmiin. ENTSO-E:n token ja proxyn avain jäävät silloin komentohistoriaan; palvelussa ne ovat tiedostossa.

### Asennus käsin (systemd)

Samat vaiheet, jotka asennusskripti tekee. Testatut versiot ks. yllä.

1. Node.js kuten yllä.

2. Tiedostot omaan kansioonsa: kopioi [node-run.js](node-run.js) ja proxyskriptit koneelle ja siirrä ne kansioon `/opt/priceshift-proxy`:

    ```
    sudo mkdir -p /opt/priceshift-proxy
    sudo mv node-run.js proxy-nordpool.js proxy-entso.js proxy-energycharts.js /opt/priceshift-proxy/
    ```

3. Asetukset tiedostoon, jota vain root voi lukea. Komento kysyy lähteen, alueen ja ENTSO-E:llä tokenin ja luo proxyn avaimen. Token ei näy kirjoitettaessa eikä liitettäessä, eikä jää komentohistoriaan:

    ```
    read -p "Lähde (nordpool, entso tai energycharts): " S && read -p "Alue (esim. SE3): " A && T= && { [ "$S" != entso ] || read -rs -p "ENTSO-E-token: " T; } && echo && K=$(LC_ALL=C tr -dc 'abcdefghijkmnpqrstuvwxyz23456789' </dev/urandom | head -c 12) && printf 'SRC=%s\nAREA=%s\nENTSO_TOKEN=%s\nPORT=8780\nPROXY_KEY=%s\n' "$S" "$A" "$T" "${K:0:4}-${K:4:4}-${K:8:4}" | sudo tee /etc/priceshift-proxy.env >/dev/null && unset S A T K && sudo chmod 600 /etc/priceshift-proxy.env
    ```

4. Kokeilu konsolissa ennen palvelua (asetukset luetaan tiedostosta vain tähän ajoon, proxy ajetaan omalla tunnuksella). Pysäytys Ctrl+C:

    ```
    ( set -a; . <(sudo cat /etc/priceshift-proxy.env); exec node /opt/priceshift-proxy/node-run.js --src "$SRC" --area "$AREA" --port "$PORT" )
    ```

    Toisessa päätteessä tila: `curl -s "http://localhost:8780/prices?r=s&k=$(sudo sed -n 's/^PROXY_KEY=//p' /etc/priceshift-proxy.env)"`. Kunnossa, kun `"err":0` ja `days`-listassa on päivät hintamäärineen.

5. Palvelu. Asetukset tulevat tiedostosta, joten komennossa ei ole korvattavaa:

    ```
    sudo tee /etc/systemd/system/priceshift-proxy.service >/dev/null <<'EOF'
    [Unit]
    Description=PriceShift proxy
    After=network-online.target time-sync.target
    Wants=network-online.target

    [Service]
    EnvironmentFile=/etc/priceshift-proxy.env
    ExecStart=/usr/bin/node /opt/priceshift-proxy/node-run.js --src ${SRC} --area ${AREA} --port ${PORT}
    DynamicUser=yes
    Restart=always
    RestartSec=30

    [Install]
    WantedBy=multi-user.target
    EOF
    sudo systemctl daemon-reload && sudo systemctl enable --now priceshift-proxy
    ```

    `DynamicUser=yes` ajaa proxyn erillisellä tunnuksella ilman muita oikeuksia. systemd lukee asetustiedoston ja sijoittaa arvot `ExecStart`-riville, ja ENTSO-E:n token ja proxyn avain välitetään proxylle ympäristömuuttujina.

6. Tarkistus ja loki kuten yllä. Osoite pääskriptin asetuksiin on `http://<koneen osoite>:8780/prices?k=<avain>`; avain on tiedostossa `/etc/priceshift-proxy.env` (`PROXY_KEY`).

**Päivitys:** kopioi uudet tiedostot kansioon `/opt/priceshift-proxy` ja käynnistä palvelu uudelleen: `sudo systemctl restart priceshift-proxy`. Lähde, alue, ENTSO-E:n token ja proxyn avain ovat asetustiedostossa, joten ne säilyvät. Niitä voi muuttaa muokkaamalla tiedostoa `/etc/priceshift-proxy.env` ja käynnistämällä palvelun uudelleen.

Koneen kellon pitää olla oikeassa (Debianissa `systemd-timesyncd` oletuksena). Pääskriptin asetussivu varoittaa, jos proxyn ja Shellyn kellot eroavat yli 10 minuuttia.

## ENTSO-E

ENTSO-E:n Transparency Platform on Euroopan siirtoverkkoyhtiöiden virallinen tietopalvelu, jonka rajapinta on dokumentoitu ja tarkoitettu tällaiseen käyttöön. Rajapinta vaatii henkilökohtaisen tokenin (security token), joka on maksuton:

1. Rekisteröidy osoitteessa [transparency.entsoe.eu](https://transparency.entsoe.eu/) (Sign In → Register) ja vahvista tunnus sähköpostin linkillä.
2. Lähetä sähköposti osoitteeseen transparency@entsoe.eu, esimerkiksi:

    ```
    Subject: RESTful API access

    Hello,
    I would like to request access to the Transparency Platform RESTful API.
    Registered email address: <rekisteröity sähköpostiosoitteesi>
    The data will be used for non-commercial home automation.
    Best regards,
    <nimesi>
    ```

3. Kun käyttöoikeus on myönnetty (ENTSO-E:n mukaan 3 työpäivän kuluessa), kirjaudu ja luo token kohdassa My Account.

Ohje ENTSO-E:n sivuilla: [How to get security token?](https://transparencyplatform.zendesk.com/hc/en-us/articles/12845911031188-How-to-get-security-token)

Token annetaan ympäristömuuttujassa `ENTSO_TOKEN`, ei komentorivillä, koska komentorivi näkyy muille käyttäjille prosessilistassa. Proxy ei näytä tokenia tilassa eikä lokissa (myöskään virheilmoituksissa, joissa on hakuosoite).

- **Oma token kullekin:** ENTSO-E rajoittaa pyyntöjä tokenikohtaisesti (400 pyyntöä minuutissa), ja rajan ylittävä token estetään noin 10 minuutiksi. Proxy tekee muutaman pyynnön vuorokaudessa, joten raja ei tule vastaan, mutta samaa tokenia ei kannata jakaa muiden kanssa.
- **Jos token vuotaa,** luo My Account -sivulla uusi token. Vanha lakkaa toimimasta. ENTSO-E voi myös perua väärinkäytetyn tokenin.
- **Puuttuva token:** proxy käynnistyy, mutta ei hae hintoja, ja tilassa näkyy `stop`: `no token (ENTSO_TOKEN)`. Samoin ilman aluetta (`area not set`). Palvelu tai Home Assistant -lisäosa pysyy siis käynnissä, ja virheen näkee tilasta ja lokista.
- **Väärä tai peruttu token** (vastaus 401) pysäyttää haut: tilassa näkyy `stop`: `token rejected (401)`. Korjaa token ja käynnistä proxy uudelleen.
- **Liikaa pyyntöjä** (vastaus 429): seuraava yritys aikaisintaan 15 minuutin päästä, tai myöhemmin, jos vastauksen otsake `Retry-After` niin pyytää.

ENTSO-E:n vastaus sisältää aina kokonaisia toimituspäiviä (noin 15 kt päivältä). Hinnat ovat tiivistettyjä: jakso jätetään pois, jos hinta on sama kuin edellisellä, ja proxy täyttää sen edellisellä hinnalla. Joillakin alueilla vastauksessa on useampi hintasarja (DE-LU ja AT: myös toisen huutokaupan hinnat; DK2: samat hinnat kahdesti). Espanjalla vastauksessa on myös päivänsisäisen huutokaupan hinnat. Proxy käyttää day-ahead-sarjaa (sopimustyyppi A01), jonka järjestysnumero on 1 tai jolla sitä ei ole, ja jonka valuutta on EUR. Sama hinta kuin Nord Poolissa (ja Espanjalla kuin OMIE:llä).

## Energy-Charts

[Energy-Charts](https://www.energy-charts.info) on saksalaisen Fraunhofer ISE -tutkimuslaitoksen palvelu, jonka avoimesta rajapinnasta saa Euroopan hinta-alueiden vuorokausimarkkinan hinnat ilman rekisteröitymistä. Sama lähde on valittavissa myös suoraan pääskriptissä (ks. käsikirjan [Energy-Charts](../docs/manual.fi.md#energy-charts)). Proxyn kautta hinnat haetaan lähteestä kerran kaikille laitteille, joten Energy-Chartsin pyyntöraja ei rajoita laitteiden määrää.

- **Kevyt:** vastaus on noin 2 kt päivältä (JSON), joten proxy toimii hyvin myös Shellyssä.
- **Pyyntöraja:** Energy-Charts sallii yhdestä osoitteesta vain muutaman pyynnön minuutissa (marraskuussa 2026 kaksi). Proxy tekee muutaman pyynnön vuorokaudessa eikä koskaan tee yli kahta pyyntöä minuutissa: Itä-Euroopan ajan alueilla käynnistyksessä tarvitaan kolme toimituspäivää, joista eilisen viimeinen tunti ja tämä päivä haetaan heti (3 sekunnin välein) ja huominen aikaisintaan 70 sekunnin kuluttua. Jos lähde vastaa 429, proxy odottaa otsakkeen `Retry-After` ajan (enintään tunnin).
- **Haku:** proxy hakee huomisen hinnat noin klo 13:30-13:40 CET. Jos ne eivät ole vielä saatavilla (lähde vastaa 404), haku yritetään uudelleen.
- **Alueet:** Italian alueilla Energy-Charts käyttää omia tunnisteitaan; asetuksissa käytetään samoja tunnisteita kuin muuallakin (esim. `IT-NORD`), ja proxy muuntaa ne.
- **Käyttöehdot:** hinnat ovat osalla alueista vapaasti käytettävissä (CC BY 4.0), muilla vain yksityiseen ja sisäiseen käyttöön. Ehdot kerrotaan rajapinnan jokaisessa vastauksessa (kenttä `license_info`).
- **Rajapinnan poistuminen:** Energy-Charts ilmoittaa poistumisesta vähintään kuusi kuukautta etukäteen. Silloin proxyn tilassa on `dep` = `1` ja ilmoitus kirjataan lokiin; hinnat haetaan silti.

## Tila ja loki

Proxyn tila: `.../prices?r=s&k=<avain>` (JSON): muistissa olevat päivät hintamäärineen, aikaikkunoineen ja hakuhetkineen, viimeisimmän haun ja jäsennyksen kesto, vastauksen koko ja sen otsakkeiden pituus (`fH`, pitkät otsakkeet nostavat muistihuippua), virheet ja viimeisimmän virheen aika, huomisen hintojen viimeisimmän tarkistuksen aika (`rfTs`, negatiivinen = jätetty väliin muistin vuoksi), asetusvirhe (`stop`), skriptin muisti ja käynnistyshetki sekä versio (`v`). Energy-Charts-proxyssa `dep` = `1`, jos Energy-Charts ilmoittaa rajapinnan poistuvan (`deprecated`); hinnat haetaan silti, ja ilmoitus kirjataan myös lokiin. Kenttä `src` kertoo hintalähteen (`Nord Pool`, `ENTSO-E` tai `Energy-Charts`). Onnistuneet ja epäonnistuneet haut kirjataan myös Shellyn konsoliin (Node.js:llä tulosteeseen).

Pääskriptin tilasivulla näkyy hintojen päivitysaikana proxyn hakuaika lähteestä ja sen perässä hintalähde, esim. `(Nord Pool SE3)`, `(ENTSO-E SE3)` tai `(Energy-Charts SE3)`. Välilehtien palkissa näkyy hinta-alue (`Alue SE3`). Pääskriptin asetussivu varoittaa, jos proxyn ja pääskriptin laitteen kellot eroavat yli 10 minuuttia.

## Hinnat muihin sovelluksiin

Node.js-proxylta voi hakea hinnat myös muihin sovelluksiin Eleringin JSON- tai CSV-muodossa. Eleringin hintoja lukevan sovelluksen voi siksi yleensä ohjata proxylle vaihtamalla osoitteen. Shelly-proxy antaa hinnat vain pääskripteille (ks. [Miksi ei Shellyssä](#miksi-ei-shellyssä)).

```
http://192.168.1.50:8780/prices?start=2026-11-01T00:00:00%2b01:00&end=2026-11-02T23:59:59%2b01:00&k=abcd-efgh-ijkm
```

- **JSON** (oletus, myös `f=json`): `Content-Type: application/json` ja sama muoto kuin Eleringillä, esim. `{"success":true,"data":{"se3":[{"timestamp":1793487600,"price":21.2300},…]}}`. `timestamp` on jakson alku Unix-aikana ja `price` hinta EUR/MWh ilman ALV:tä neljällä desimaalilla. Hintalistan kentän nimi on alueen koodi pienillä kirjaimilla (esim. `fi`, `se3`, `de-lu`). Eleringin JSONissa ovat aina kaikki sen neljä aluetta, proxyn vastauksessa vain proxyn oma alue. FI-alueen osa on merkki merkiltä sama kuin Eleringillä.
- **CSV** (`f=csv`): Eleringin CSV-muoto, ks. [Rajapinta (oma proxy)](#rajapinta-oma-proxy).
- **Aikaväli:** `start` ja `end` kuten Eleringillä (`+` kirjoitetaan muodossa `%2b`), enintään kaksi vuorokautta, esimerkiksi tänään ja huominen yhdellä pyynnöllä. Proxylla on tämän päivän hinnat ja huomisen hinnat niiden julkaisun jälkeen. Jos huomisen hintoja ei vielä ole, vastauksessa on vain tämä päivä, kuten Eleringillä.
- **Virheet:** vastauksen runko on JSONia kaikissa muodoissa, esim. `{"success":false,"error":"range_too_long","message":"range must be at most 2 days"}`. `error` on pysyvä koodi ohjelmille ja `message` selite ihmisille:

  | HTTP | `error` | Syy |
  | --- | --- | --- |
  | 400 | `invalid_range` | `start` tai `end` puuttuu tai on virheellinen |
  | 400 | `range_too_long` | aikaväli yli kaksi vuorokautta |
  | 400 | `unknown_format` | tuntematon `f` |
  | 400 | `not_on_shelly` | JSON tai CSV pyydetty Shelly-proxylta (Shelly antaa vain pakattua muotoa, `f=p`) |
  | 401 | `unauthorized` | proxyn avain puuttuu tai on väärä |
  | 503 | `not_available` | proxy on juuri käynnistynyt eikä ole vielä lukenut avaintaan: otsake `Retry-After` 10 s |
  | 503 | `not_available` | Nord Pool -proxy jäsentää juuri hintoja: otsake `Retry-After` 10 s |
  | 503 | `not_available` | pyydetyn aikavälin alkupäivän hintoja ei vielä ole: yritä myöhemmin. Otsake `Retry-After` [s] kertoo, milloin proxy hakee ne (ei asetusvirheessä) |

### Miksi ei Shellyssä

Shelly-proxy on tarkoitettu PriceShiftin pääskripteille, ja se antaa vain pakattua muotoa (noin 400 tavua). Muutkin ohjelmat voivat käyttää sitä: muoto on kuvattu kohdassa [Rajapinta (oma proxy)](#rajapinta-oma-proxy), ja purkufunktiot ovat tiedostossa [docs/unpack.fi.md](../docs/unpack.fi.md). JSON ja CSV on rajattu Node.js:ään, koska Shellyn vaatimattomilla resursseilla ne olisivat raskaita ja epävarmoja:

- **Vastauksen koko:** Shellyn firmware ei lähetä skriptin yli noin 4 kt:n vastausta otsakkeineen. Skripti asettaa ja lähettää vastauksen normaalisti, mutta asiakas saa virheen 500. Noin 8 kt:n vastaus kaataa skriptin muistin loppumiseen ja laite joudutaan käynnistämään uudelleen. Vuorokausi 15 minuutin hintoina on noin 3,7-3,9 kt, joten se mahtuu vain niukasti, ja 25 tunnin kellonsiirtopäivä ei mahdu lainkaan.
- **Aika:** vuorokauden JSON-vastaus kestää noin 1,8 sekuntia ja CSV-vastaus noin 2,2 sekuntia (gen3). Sen aikana Shelly ei vastaa pääskripteille.
- **Muisti:** vuorokauden vastausta muodostettaessa skriptin muistia on käytössä noin 12 kt (levossa noin 5 kt). Se mahtuu, mutta ei jätä varaa muulle. Muistin loppumisen jälkeen Shellyn skriptimuisti jää osittain varatuksi, kunnes laite käynnistetään kokonaan uudelleen.

## Kuorma ja muisti

Proxy-Shelly palvelee pääskriptejä kevyesti: pakattu vastaus kestää noin 0,3 sekuntia, ja hintojen haku ja jäsennys Nord Poolista vie laitteen aikaa noin 4 sekuntia päivää kohden. Jäsennys tehdään osissa, ja osien välissä laite vastaa muihin pyyntöihin ja ohjaa releitään. Hintapyyntöihin proxy vastaa jäsennyksen ajan 503 ja otsakkeella `Retry-After` 10 s, ja pääskripti hakee hinnat hetken päästä. Ajat on mitattu laitteilla Pro 2 gen2 ja Outdoor Plug S gen3. Shelly 1 gen4 on nopeampi: pakattu vastaus noin 0,2 sekuntia ja jäsennys noin 3 sekuntia päivää kohden. Energy-Chartsin vastaus on pieni, joten sen haku ja jäsennys on kevyempi, ja muistihuippu on noin 13-14 kt. ENTSO-E vastasi kokeiluissa 0,4-10 sekunnissa, ja proxy odottaa vastausta enintään 60 sekuntia. Huomisen hintojen tarkistus klo 23:50 nostaa muistihuippua noin 0,5-0,8 kt, koska välimuistissa on silloin kolmen päivän hinnat kahden sijaan (ks. yllä).

Pakatussa muodossa proxy-Shelly palvelee helposti kymmeniä pääskriptejä. Vastaus on kevyt (noin 0,3 sekuntia), ja pääskriptit hakevat hinnat eri aikoihin, koska hakuaika hajautetaan laitekohtaisesti. Hintoja muihin sovelluksiin (JSON, CSV) antaa vain Node.js-proxy, ks. [Hinnat muihin sovelluksiin](#hinnat-muihin-sovelluksiin).

Pääskriptin laitteessa proxy pienentää hintahaun muistihuippua: pakattua vastausta ei tarvitse jäsentää, joten huippu on noin 10 kt (Eleringin hinnoilla noin 18,4 kt). Ks. käsikirjan [Muistin käyttö](../docs/manual.fi.md#muistin-käyttö).

## Rajoitukset

- Vain Keski- ja Itä-Euroopan ajan alueet. Sveitsi (`CH`) vain Energy-Charts-proxylla (ENTSO-E:llä ei ole sen hintoja). Länsi-Euroopan ajan alueita (Iso-Britannia, Irlanti, Portugali) ei tueta: niiden huomisen viimeisen tunnin hinta julkaistaan vasta seuraavana päivänä.
- Nord Poolin rajapinta on palvelun oma, dokumentoimaton rajapinta, jonka ehdot ja muoto voivat muuttua ilman ilmoitusta. Silloin haku epäonnistuu, ja pääskripti toimii varmuustuntien mukaan. Vaihtoehtoja ovat ENTSO-E-proxy, joka käyttää virallista rajapintaa (ks. [ENTSO-E](#entso-e)), ja Energy-Charts-proxy (ks. [Energy-Charts](#energy-charts)).
- ENTSO-E-proxy toimii vain Node.js:llä (vastaus ei mahdu Shellyn muistiin).
- Energy-Charts on tutkimuslaitoksen palvelu ilman palvelulupausta. Rajapinnan poistumisesta ilmoitetaan vähintään kuusi kuukautta etukäteen (ks. [Energy-Charts](#energy-charts)).
- Kellonsiirtopäivät on testattu simulaattorissa, mutta ei vielä laitteilla, koska tulevien kellonsiirtopäivien hintoja ei vielä ole Nord Poolissa.

## Rajapinta (oma proxy)

Tämä kohta on tarpeen vain, jos teet oman proxyn valmiin skriptin sijaan.

Pyyntö proxylle on sama kuin Eleringille, osoitteen perään lisätään `fields=px&f=p` sekä päivän alku ja loppu laitteen aikavyöhykkeellä:

```
http://192.168.1.50/prices?fields=px&f=p&start=2026-11-01T00:00:00%2b01:00&end=2026-11-01T23:59:59%2b01:00
```

Jos asetusten proxyn osoitteessa on avain (`?k=<avain>`), pääskripti poistaa sen osoitteesta ja lähettää sen otsakkeessa `Authorization: Bearer <avain>`.

Proxy voi vastata kahdella tavalla. Jos hintoja ei vielä ole, mikä tahansa muu vastauskoodi kuin 200 (esim. 503): skripti yrittää myöhemmin uudelleen. Jos vastaus on 503 ja siinä on otsake `Retry-After` [s], skripti odottaa sen ajan ilman virhettä (valmiit proxyt tekevät näin).

**Pakattu muoto** (`f=p`, valmiit proxyt käyttävät tätä pääskriptille): HTTP 200, `Content-Type: text/plain` ja teksti

```
1;<proxyn kellonaika Unix-aikana>;<hintalähde ja alue, esim. Nord Pool SE3>;<hintojen hakuaika lähteestä Unix-aikana>;<ensimmäisen hinnan alkuhetki Unix-aikana>;<jakson pituus s: 900 tai 3600>;<hinnat base64>
```

Hinnat ovat pyydetyn paikallisen päivän jaksot järjestyksessä, kukin 3 tavua: hinta [0,01 EUR/MWh] + 8388608 (big-endian), kuten skriptin muistissa (ks. [docs/unpack.fi.md](../docs/unpack.fi.md)). Ensimmäinen kenttä on muodon versio. Hakuaika lähteestä näkyy tilasivulla hintojen päivitysaikana (ei aika, jolloin laite haki hinnat proxylta). Proxyn kellonajasta skripti laskee kellojen eron (tilan kenttä `s.pd`). Hintalähteen viimeinen sana näytetään hinta-alueena. Pakattua muotoa ei tarvitse jäsentää, joten vastaus on nopea ja pieni (noin 400 merkkiä).

**CSV** Eleringin muodossa: Node.js-proxy antaa tämän parametrilla `f=csv` (muuhun käyttöön, ks. [Hinnat muihin sovelluksiin](#hinnat-muihin-sovelluksiin)). Pääskripti hyväksyy myös CSV:n (ei JSONia), joten itse tehdyn proxyn ei tarvitse toteuttaa pakattua muotoa. HTTP 200, `Content-Type: application/octet-stream`, otsikkorivi ja jokaiselle hinnalle rivi `"<alkuhetki Unix-aikana>";"<pp.kk.vvvv hh:mm paikallista aikaa>";"<hinta EUR/MWh, desimaalipilkku>"`, tasavälein (15 tai 60 min) aikajärjestyksessä. Päivämääräsarake on laitteen paikallisessa ajassa: skripti valitsee sillä pyydetyn päivän rivit kellonsiirtopäivinä. CSV-vastauksessa ei ole hintalähdettä, joten tilasivulla näkyy `(oma proxy)` eikä hinta-aluetta näytetä.

Molemmissa hinnat ilman ALV:tä. Skripti tarkistaa vastauksen ennen käyttöönottoa (päivä, jakson pituus, hintojen määrä), eikä virheellinen vastaus muuta käytössä olevia hintoja.
