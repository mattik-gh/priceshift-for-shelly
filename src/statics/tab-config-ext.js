/**
 * PriceShift 11.1.0 - electricity price control for Shelly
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
 * v11: new - settings of external parts (KVS key priceshift-ext): address of an own price proxy and its key
 * The key is written to the field after the address (?k=<key>) but saved separately and shown as ?k=****:
 * the device sends it in a header, not in the address
 * v11: new - color scheme (see index.html): the selection is saved in this browser at once ("default of the device" =
 * the common setting th). With the checkbox "make it the default of the device" it is saved to the device too (Save)
 * v11: new - price source and area separately: Elering (area FI, EE, LV or LT) or Energy-Charts (40 areas). Only the user
 * interface: the saved value is as before - the country of Elering (fi) or ec:<area> (common setting g, see srcUrl in the script)
 * The value of the option of the source is the value to save with the selected area (tab-config.js saves the selection)
 * v11: new - transfer product and the days of the week of the day fee in one selection (common settings tt and wd, see the script):
 * the ready tariffs 1-8 of priceshift-kvs-transfer-fees.js with their hours and season (see TT). Other days, hours or season are
 * set with that script and shown as the option "Muu (etäasetus)". The times of the fees after them are shown here too
 * (with the hours in winter time also the hours in summer time)
 * Own file, as tab-config.js is at the size limit of a static file. Loaded after it (see tab-config.html)
 */
{
  //v11: feedback link at the end of the page (tab-config.html): in English the English README. Set when the page opens,
  //not on click, so that the address is right also when shown, copied or opened in a new tab with the middle button
  if (LANG == "en") {
    qs("fb").href = "https://github.com/mattik-gh/priceshift-for-shelly#feedback";
  }

  /** Address saved in the device (null = not read yet) */
  let xOld = null;
  /** Key of the proxy saved in the device ("" = none) */
  let kOld = "";
  /** currency: rest of the list priceshift-ext after the key (fallback rate of the script, see xUpdate) */
  let xT = [];
  /** Address of the latest check (r=t), "" = no check */
  let xChk = "";

  /** Swaps the characters " and ' (format of the settings in KVS, see pack() in the script) */
  let xQ = (s) => s.replace(/["']/g, m => m == '"' ? "'" : '"');

  /** Same rule as srcUrl() in the script: http:// or https://, max 64 characters, no spaces, control characters or # */
  let xValid = (u) => u.length <= 64 && /^https?:\/\/[\x21\x22\x24-\x7e]+$/.test(u);

  /** Same rule as getPrices() in the script: xxxx-yyyy-zzzz, 0-9 and a-z (capital letters are the same), "" = none, **** = the saved key */
  let kValid = (k) => /^([0-9a-z]{4}-[0-9a-z]{4}-[0-9a-z]{4}|\*{4})?$/i.test(k);

  /** Field -> [address without the key, key in small letters or ""]. The parameter k is removed from the address (a ? is kept for the rest) */
  let xSplit = (v) => {
    let m = v.match(/[?&]k=([^&]*)/);
    return m ? [v.replace(m[0], "").replace(/^([^?]*)&/, "$1?"), m[1].toLowerCase()] : [v, ""];
  };

  /** Address with the saved key hidden (to the field) */
  let xShowVal = () => xOld + (kOld ? (xOld.includes("?") ? "&" : "?") + "k=****" : "");

  /** Color scheme of the device (null = not read yet): shown in the option "default of the device" */
  let thOld = null;

  /** Names of the color schemes by the value (th, see index.html) */
  let thNames = [t("Vihreä"), t("Tumma"), t("Automaattinen"), t("Vaalea"), t("Hiekka")];

  //Row after the transfer fees (tab-config.html is at the size limit)
  qs("tt").closest("tr").insertAdjacentHTML("afterend", `<tr><td><b class="ph" tabindex="0">${t("Värimaailma")}<span>`
    + t("Valinta tallentuu tähän selaimeen heti. Laitteen oletus näkyy selaimissa, joille ei ole valittu omaa värimaailmaa. Rastilla Tallenna tekee valinnasta myös laitteen oletuksen. Automaattinen on vaalea tai tumma selaimen tai järjestelmän tilan mukaan.")
    + `</span></b></td><td><select id="th"><option value="">${t("Laitteen oletus")}</option>`
    + [0, 4, 3, 1, 2].map(i => `<option value="${i}">${thNames[i]}</option>`).join("")
    + `</select> <label class="fx"><input type="checkbox" id="thd"> ${t("tee laitteen oletukseksi")}</label></td></tr>`);

  /** Checkbox only with an own choice (the default of the device is already the default) */
  let thChk = () => {
    qs("thd").disabled = !qs("th").value;
    if (!qs("th").value) {
      qs("thd").checked = false;
    }
  };

  try {
    qs("th").value = localStorage.getItem("th") || "";
  } catch (err) { }
  thChk();

  /**
   * Days of the week of the day fee as text: bits of wd (bit 0 = Sunday) in the order Monday...Sunday,
   * days in a row as a range (for example ma-pe, ma-ke, la-su)
   */
  let wdText = (wd) => {
    let d = t("ma,ti,ke,to,pe,la,su").split(",");
    let r = [];
    for (let i = 0; i < 7; i++) {
      if (wd >> (i + 1) % 7 & 1) {
        let j = i;
        while (j < 6 && wd >> (j + 2) % 7 & 1) {
          j++;
        }
        r.push(j > i ? d[i] + "-" + d[j] : d[i]);
        i = j;
      }
    }
    return wd % 128 == 127 ? t("joka päivä") : r.join(", ") || "-";
  };

  /** Two digits */
  let h = (x) => ("" + x).padStart(2, "0");

  /**
   * Ready tariffs: [tt, wd, ds, de] - the same as 1-8 in priceshift-kvs-transfer-fees.js (season 1.11.-31.3.)
   * The value of an option is k * 512 + tt * 256 + wd (k = number of the tariff 1-8, 99 = remote setting as own values 99 in the script): tab-config.js saves
   * tt and wd from it, the hours and the season are set in xSave. tab-config.js fills tt * 256 + wd, which is not an option,
   * so the option is selected here from the settings (see ttSet)
   */
  let TT = [[0, 127, 6, 22], [0, 127, 7, 22], [0, 62, 6, 22], [0, 62, 7, 22], [0, 62, 7, 23], [0, 190, 7, 23], [1, 62, 6, 22], [1, 126, 7, 22]];
  qs("tt").innerHTML = TT.map((m, i) => `<option value="${(i + 1) * 512 + m[0] * 256 + m[1]}">${m[0] ? t("Kausisiirto") : t("Aikasiirto")}, `
    + `${wdText(m[1])} ${h(m[2])}-${h(m[3])}${m[1] & 128 ? " " + t("talviaika") : ""}</option>`).join("");

  /** Times of the day and night fees after the fees by the selection (the hours of a ready tariff, otherwise the settings) */
  let fees = () => {
    let c = state.c;
    let v = n(qs("tt").value);
    let m = TT[(v >> 9) - 1] || [0, 0, c.ds, c.de, c.ss, c.se];
    let md = (x) => `${x % 100}.${Math.floor(x / 100)}.`;
    //Bit 7: hours in winter time, in summer time one hour later (see calcPrices in the script)
    qs("tt-d").innerHTML = `(${v & 256 ? `${md(m[4] || 1101)} - ${md(m[5] || 331)} ` : ""}${wdText(v & 255)} ${h(m[2])}-${h(m[3])}`
      + (v & 128 ? `, ${t("kesäaikana")} ${h(m[2] + 1)}-${h(m[3] % 24 + 1)})` : ")");
    qs("tt-n").innerHTML = `(${(v & 511) == 127 ? `${t("joka päivä")} ${h(m[3])}-${h(m[2])}` : t("muu aika")})`
      //v11: fees of the other days (dw, nw) and the days (not in the mask), if they are set with priceshift-kvs-transfer-fees.js
      //and there are other days. Then the fees are not edited on this page (see tab-config.js)
      + (c.nw != null && (v & 127) != 127 ? `<br>${t("Muut päivät")} (${wdText(~v & 127)}): ${t("päivä")} ${lc(c.dw)} ${CU}, ${t("muu")} ${lc(c.nw)} ${CU}` : "");
  };

  /**
   * Transfer product: after tab-config.js has filled the settings, no option is selected -> the ready tariff of the settings,
   * or the option of the remote setting (other days, hours or season). fill: also when an option is selected - tab-config.js
   * may have filled the selection before this file was loaded (adding the options selects the first one)
   */
  let ttSet = (fill) => {
    let c = state.c;
    let k = TT.findIndex(m => m[0] == c.tt && m[1] == c.wd && m[2] == c.ds && m[3] == c.de && (!m[0] || c.ss == 1101 && c.se == 331)) + 1;
    let v = (k || 99) * 512 + c.tt * 256 + c.wd;
    if (fill || qs("tt").value == "") {
      qs("tt").value = v;
      if (qs("tt").value == "") {
        qs("tt").insertAdjacentHTML("beforeend", `<option value="${v}">${t("Muu (etäasetus)")}</option>`);
        qs("tt").value = v;
      }
    }
    fees();
  };

  if (state && state.c) {
    ttSet(1);
  }

  /** Selection to this browser and the colors at once ("" = default of the device) */
  let thSave = () => {
    try {
      localStorage.setItem("th", qs("th").value);
    } catch (err) { }
    thSet();
    thChk();
  };

  //v11: area after the address of the own proxy (codes as with the own proxy, Italy as with ENTSO-E). The first four: Elering
  let areas = "FI,EE,LV,LT,SE1,SE2,SE3,SE4,NO1,NO2,NO3,NO4,NO5,DK1,DK2,DE-LU,NL,BE,FR,AT,CH,PL,CZ,SK,HU,SI,HR,RS,ME,RO,BG,GR,ES,IT-NORD,IT-CNOR,IT-CSUD,IT-SUD,IT-SICI,IT-SARD,IT-CALA".split(",");
  qs("px-r").insertAdjacentHTML("afterend", `<tr id="ec-r" style="display:none"><td>${t("Alue")}</td><td><select id="eca"></select></td></tr>`);
  /** Areas filled (see xUpdate) */
  let aOk = false;

  /** The address is shown only with the own proxy, the area with Elering and Energy-Charts */
  let xShow = () => {
    qs("px-r").style.display = qs("g").value == "px" ? "" : "none";
    qs("ec-r").style.display = qs("g").value == "px" ? "none" : "";
  };

  /**
   * Areas of the selected source and the area a (kept if the source has it - otherwise Elering FI, Energy-Charts none),
   * the value of the option of the source from them
   */
  let area = (a) => {
    let g = qs("g").value;
    let ec = g.startsWith("ec:");
    let list = ec ? areas : areas.slice(0, 4);
    a = list.includes(a) ? a : ec ? "" : "FI";

    if (g != "px") {
      qs("eca").innerHTML = (ec ? '<option value="">-</option>' : "") + list.map(x => `<option>${x}</option>`).join("");
      qs("eca").value = a;
      g = ec ? "ec:" + a : a.toLowerCase();
      qs(ec ? "ec" : "el").value = g;
      qs("g").value = g;
    }
    xShow();
  };

  /**
   * Callback called by main loop: reads the address once and shows the result of the check
   */
  let xUpdate = async (instChanged) => {
    if (instChanged || !state) {
      return;
    }

    if (xOld === null) {
      xOld = "";
      let res = await getData(`${SRV}/rpc/KVS.Get?key="priceshift-ext"`);

      try {
        let a = JSON.parse(xQ(res.data.value));
        xOld = typeof a[1] == "string" ? a[1] : "";
        kOld = typeof a[2] == "string" ? a[2] : "";
        //currency: the rest of the list (fallback rate of the script) is kept when saved
        xT = a.slice(3);
      } catch (err) {
        //Key is missing -> no address
      }
      qs("px").value = xShowVal();
    }

    //Area: tab-config.js fills the price source of the settings. If the value is not an option yet (another area), the option
    //of the source gets it. Also at the first round (the areas are not filled yet)
    let g = state.c.g;
    if (qs("g").value == "" && (/^ec:/.test(g) || ["fi", "ee", "lv", "lt"].includes(g))) {
      qs(g[2] == ":" ? "ec" : "el").value = g;
      qs("g").value = g;
      aOk = false;
    }
    if (!aOk && qs("g").value) {
      aOk = true;
      area(qs("g").value.replace("ec:", "").toUpperCase());
    }
    xShow();

    ttSet();

    if (state.c.th !== thOld) {
      thOld = state.c.th;
      qs("th").options[0].textContent = `${t("Laitteen oletus")} (${thNames[thOld] || thNames[0]})`;
    }

    //Clocks of the proxy and of this device (s.pd from the latest answer of the proxy): more than 10 min -> warning
    //(prices of tomorrow could come late). Shelly doesn't allow the browser to read the proxy directly from this page
    let d = Math.round(state.s.pd / 60);
    qs("px-c").innerHTML = qs("g").value == "px" && Math.abs(d) > 10 ? t`Proxyn kello eroaa tästä laitteesta ${d} min` : "";

    let tr = state.s.tr;

    if (xChk) {
      qs("px-h").innerHTML = tr == -1 ? t("Tarkistetaan...") : tr > 0 ? t`OK: ${tr} hintaa`
        : /code 401/.test(tr) ? t("Virhe: väärä tai puuttuva avain") : tr ? t`Virhe: ${tr}` : "";
    }
  };

  /**
   * Check of the address, when the field is left (only if it has changed): the device requests today's prices from it
   */
  let xCheck = async () => {
    let u = qs("px").value.trim();
    qs("px").value = u;

    if (u && u == xChk) {
      return;
    }
    xChk = "";
    let [a, k] = xSplit(u);

    if (!xValid(a) || !kValid(k)) {
      //Also an invalid key (xxxx-yyyy-zzzz - the key is copied from the proxy, so this is rare)
      qs("px-h").innerHTML = u ? t("Osoitteen pitää alkaa http:// tai https:// (enintään 64 merkkiä, ei välilyöntejä)") : "";
      return;
    }

    xChk = u;
    qs("px-h").innerHTML = t("Tarkistetaan...");

    //The key before the address (u is the rest of the query), **** = the saved key (k is not sent)
    //The device answers 503, if it is busy -> trying again
    for (let i = 0; i < 10 && (await getData(`${URLS}?r=t${k == "****" ? "" : "&k=" + k}&u=${a}`, false)).code == 503; i++) {
      await new Promise(r => setTimeout(r, 500));
    }
    setTimeout(updateLoop, 2000);
  };

  /**
   * Save: run before the save of tab-config.js (capture phase of the parent element)
   * Invalid address with the own proxy -> nothing is saved. Changed address -> saved and the settings are read again
   */
  let xSave = async (e) => {
    if (e.target.id != "save") {
      return;
    }
    //Checkbox: the selection becomes the default of the device, saved by tab-config.js with the other common settings
    //This browser follows the default of the device again (the same colors)
    if (qs("thd").checked && qs("th").value) {
      state.c.th = n(qs("th").value);
      qs("th").value = "";
      thSave();
    }
    //Ready tariff: its hours and season (tab-config.js saves tt and wd from the value, see TT)
    let m = TT[(n(qs("tt").value) >> 9) - 1];
    if (m) {
      state.c.ds = m[2];
      state.c.de = m[3];
      if (m[0]) {
        state.c.ss = 1101;
        state.c.se = 331;
      }
    }

    if (qs("g").value == "ec:") {
      e.stopImmediatePropagation();
      msg(t("Valitse Energy-Chartsin alue"), 1);
      return;
    }

    let [u, k] = xSplit(qs("px").value.trim());

    if (qs("g").value == "px" && (!xValid(u) || !kValid(k))) {
      e.stopImmediatePropagation();
      msg(t("Anna oman proxyn osoite: http:// tai https://, enintään 64 merkkiä"), 1);
      return;
    }
    k = k == "****" ? kOld : k;

    if ((u != xOld || k != kOld) && (u == "" || xValid(u)) && kValid(k)) {
      let res = await getData(`${SRV}/rpc/KVS.Set?key="priceshift-ext"&value="${encodeURIComponent(xQ(JSON.stringify(k || xT[0] ? [1, u, k, ...xT] : [1, u])))}"`);

      if (res.code == 200) {
        xOld = u;
        kOld = k;
        qs("px").value = xShowVal();
        xChk = qs("px").value;
        await getData(`${URLS}?r=r&i=${inst}`);
      }
    }
  };

  xUpdate();
  CBS.push(xUpdate);

  //Source or area changed: the area is kept, if the new source has it (for example Elering FI -> Energy-Charts FI)
  qs("g").addEventListener("change", () => area(qs("eca").value));
  qs("eca").addEventListener("change", () => area(qs("eca").value));
  qs("px").addEventListener("blur", xCheck);
  //Selection: saved in this browser at once
  qs("th").addEventListener("change", thSave);
  qs("tt").addEventListener("change", fees);
  qs("cfg").addEventListener("click", xSave, true);
}
