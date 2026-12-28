/**
 * PriceShift 11.1.2 - electricity price control for Shelly
 * https://github.com/mattik-gh/priceshift-for-shelly
 *
 * Based on version 3.4.0 of shelly-porssisahko, modified by @mattik-gh.
 * Not published or supported by the original author.
 * shelly-porssisahko
 * (c) Jussi isotalo - http://jisotalo.fi
 * https://github.com/jisotalo/shelly-porssisahko
 *
 * License: GNU Affero General Public License v3.0
 * 
 * v10: English translations of the user interface (common texts, status and history)
 * Texts that are used only in the settings are in en-config.js
 * Key = Finnish text as it is in the code (see t() and tr() in s.js)
 * - "text|context" = translation for one place only
 * - %s = place of a value
 */
TR = {
  //Common
  "Tila": "Status",
  "Historia": "History",
  "Asetukset": "Settings",
  "Ohjaus #%s": "Control #%s",
  "Sivun avaus epäonnistui - kokeile uudelleen? (%s)": "Failed to load the page - try again? (%s)",
  "Ladataan...": "Loading...",
  "Tarkista arvot.": "Check the values.",

  //Control states
  "Käynnistetään": "Starting...",
  "Käsiohjaus|tila": "Manual mode",
  "Hinta alle rajan": "Price below limit",
  "Hinta yli rajan": "Price over limit",
  "Hinta ei halvimpia tällä ajanjaksolla": "Not among cheapest in this period",
  "Hinta halvimpia tällä ajanjaksolla": "Among cheapest in this period",
  "Hinta alle aina päällä -rajan": "Price below always on limit",
  "Varmuustuntiohjaus (ei hintoja, aika tiedossa)": "Backup control (no prices, time known)",
  "Hätätilaohjaus (aika ei tiedossa)": "Emergency control (time unknown)",
  "Pakko-ohjaus (%s asti)": "Manual override (until %s)",
  "Pakko-ohjattu tunti": "Override hour",
  "Hinta yli maksimirajan": "Price over max. limit",
  "Käyttäjän skriptiohjaus ylikirjoittaa": "User script overwriting",
  "Tunnin ohjausminuutit käytetty": "Control minutes of this hour already used",

  //Control modes
  "Käsiohjaus": "Manual",
  "Hintaraja": "Price limit",
  "Jakson halvimmat tunnit": "Cheapest hours",

  //Status
  "Laite ja ohjaus": "Device and control",
  "Ohjaus nyt": "Output now",
  "Ohjauksen selite": "Description",
  "Sähkön hinta nyt": "Price now",
  "Ohjaustyyppi": "Mode",
  "Tila|rivi": "State",
  "Tänään": "Today",
  "Huomenna": "Tomorrow",
  "Energia": "Energy",
  "Siirto": "Transfer",
  "Ohjaus päällä": "Output on",
  "**pakko-ohjattu tunti": "**override hour",
  "Taustaväri vaihtuu jakson vaihtuessa.": "Background color changes when the period changes.",
  "PÄÄLLÄ": "ON",
  "POIS": "OFF",
  "(käänteinen)": "(inverted)",
  "lähtöä %s ei löydy laitteesta": "output %s not found in the device",
  "Lähtöä %s ei ole tässä laitteessa. Tarkista ohjattavat lähdöt asetuksista.": "This device has no output %s. Check the outputs in the settings.",
  "lähtöä ei ole määritetty": "no output defined",
  "Ohjaus ei kytke mitään lähtöä. Määritä lähtö asetuksissa.": "No output to switch. Define the output in the settings.",
  "Ohjaus tarkistettu %s": "Output checked at %s",
  "Tarkistetaan ohjausta...": "Checking output...",
  "Ei käytössä": "Not enabled",
  "Ohjaus #%s ei ole käytössä": "Control #%s isn't enabled",
  "ohjaus #%s": "control #%s",
  "Hinnat päivitetty %s": "Prices updated at %s",
  "Hintoja haetaan...": "Getting prices...",
  "Hintalähde ei kelpaa": "Invalid price source",
  "oma proxy": "own proxy",
  "Energy-Charts ilmoittaa rajapinnan poistuvan - päivitä skripti tai käytä toista hintalähdettä": "Energy-Charts tells that its interface will be discontinued - update the script or use another price source",
  "Alue": "Area",
  "Värimaailma": "Colors",
  "Vihreä": "Green",
  "Tumma": "Dark",
  "Automaattinen": "Automatic",
  "Vaalea": "Light",
  "Hiekka": "Sand",
  "Laitteen oletus": "Default of the device",
  "tee laitteen oletukseksi": "make it the default of the device",
  "Valinta tallentuu tähän selaimeen heti. Laitteen oletus näkyy selaimissa, joille ei ole valittu omaa värimaailmaa. Rastilla Tallenna tekee valinnasta myös laitteen oletuksen. Automaattinen on vaalea tai tumma selaimen tai järjestelmän tilan mukaan.": "The selection is saved in this browser at once. The default of the device is used in browsers that have no own selection. With the check, Save also makes the selection the default of the device. Automatic is light or dark by the mode of the browser or the system.",
  "Käynnistetty %s, <span>käynnissä %s päivää.</span>": "Started at %s, <span>uptime %s days.</span>",
  "Muistia käytössä %s kt, suurin käyttö %s kt <span>(käytettävissä %s kt).</span>": "Memory in use %s kB, peak %s kB <span>(available %s kB).</span>",
  "PriceShift %s (%s), <span>perustuu shelly-porssisahko 3.4.0 (© %s)</span>": "PriceShift %s (%s), <span>based on shelly-porssisahko 3.4.0 (© %s)</span>",
  "Keskihinta": "Average",
  "Halvin": "Lowest",
  "Kallein": "Highest",
  "Ohjauksen keskihinta": "Average when on",
  "Aika": "Time",
  "Hinta": "Price",
  "Ohjaus|sarake": "Output",
  "Ei vielä tiedossa": "Not yet known",
  "Tila ei tiedossa (%s)": "Status unknown (%s)",
  "Valuuttakurssia ei saatu": "Exchange rate not received",
  "kurssia haetaan": "fetching the rate",
  "%s - ohjaus päällä&#10;%s %s (energia %s + siirto %s)": "%s - output on&#10;%s %s (energy %s + transfer %s)",
  "%s - ohjaus pois&#10;%s %s (energia %s + siirto %s)": "%s - output off&#10;%s %s (energy %s + transfer %s)",
  "Ohjaus päällä %s - %s (%s)": "Output on %s - %s (%s)",
  "Jakso %s - %s": "Period %s - %s",

  //History
  "Ohjaus": "Output",
  "Selite": "Description",
  "Ei historiaa": "No history",
  "Ohjaus päälle": "Output ON",
  "Ohjaus pois": "Output OFF",
  "Hintahaun virheitä käynnistyksen jälkeen: %s": "Price request errors since start: %s",
  "(ensimmäinen %s)": "(first %s)",
  "Viimeisin katko: %s – %s": "Latest outage: %s – %s",
  "1 virhe": "1 error",
  "%s virhettä": "%s errors",
  //v11: used only in the settings, but en-config.js is at the size limit (see test/memory.test.js)
  "Virhe: väärä tai puuttuva avain": "Error: wrong or missing key",
  //v11: link to the feedback section of the README at the end of the settings (the address by language in tab-config.html)
  "Kerro mielipiteesi PriceShiftistä →": "Tell us what you think of PriceShift →",
  //v11: transfer products and the times of the fees (tab-config-ext.js)
  "Aikasiirto": "Time-of-day transfer",
  "Kausisiirto": "Seasonal transfer",
  "Muu (etäasetus)": "Other (remote setting)",
  "ma,ti,ke,to,pe,la,su": "Mon,Tue,Wed,Thu,Fri,Sat,Sun",
  "muu aika": "other times",
  "joka päivä": "every day",
  "kesäaikana": "in summer time",
  "talviaika": "winter time",
  "Muut päivät": "Other days",
  "päivä": "day",
  "muu": "other"
};
