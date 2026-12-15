# PriceShift - Electricity price control for Shelly
[![License](https://img.shields.io/badge/License-AGPLv3-orange)](https://choosealicense.com/licenses/agpl-3.0/)

Suomeksi: [README.fi.md](README.fi.md)

> **PriceShift 11.1.0**, [@mattik-gh](https://github.com/mattik-gh)<br>
> Based on the project [jisotalo/shelly-porssisahko](https://github.com/jisotalo/shelly-porssisahko) version 3.4.0, Jussi Isotalo.
>
> PriceShift is provided as is, without support. The original author is not responsible for its support.
>
> Changes to the original: [CHANGELOG.md](CHANGELOG.md). Technical comparison: [docs/vertailu-3.4.0.md](docs/vertailu-3.4.0.md) (in Finnish).
>
> License: GNU AGPL v3, the same as the original. If you modify or share the script, see [license and disclaimer](#license-and-disclaimer).

PriceShift is a free, open source spot price application for Shelly devices, controlled with a web browser. The user interface of the script opens in a web browser directly from the Shelly device's own web server, and the script saves the settings in the local non-volatile memory of the device.

PriceShift fetches the electricity prices directly from the interface of the price source, with no other services in between. In Finland and the Baltic countries the source is by default the interface of [Elering](https://dashboard.elering.ee/api), the Estonian transmission system operator, in other European price areas the interface of [Energy-Charts](docs/manual.md#energy-charts). Energy-Charts is an alternative price source also in Finland and the Baltic countries. There is no need to register anywhere. Everything runs locally in the Shelly relay and works "out of the box".

A price proxy can run on another Shelly, on a Raspberry Pi or as a Home Assistant add-on. It fetches the prices from Nord Pool, ENTSO-E or Energy-Charts once and passes them on to several devices already parsed. See [Price sources](docs/manual.md#price-sources).

---

**User interface**

The user interface of PriceShift is in English and Finnish.

* In the user interface you can:
  * View the electricity prices and the output plan made automatically from them by the settings
  * Make versatile settings on how the controls are formed by the electricity prices and the settings at different times of the day
  * View the history of how the relay has been controlled

---

**Quarter-hour prices**

The spot price is set in 15-minute periods. A control can use these 15-minute prices as they are, their 30-minute average or their hourly average. The resolution is chosen per control. The default is the hourly average, which works like the original version 3.4.0. See the setting [Price resolution](docs/manual.md#control-settings).

---

![Status page: state of the control and price chart of the day](img/status.en.png)

![Price charts from the areas FI, DE-LU, PL and BG](img/areas.en.png)

*The same script in other areas, for example Finland (FI), Germany (DE-LU), Poland (PL) and Bulgaria (BG). Supported areas: [proxy/README.md](proxy/README.md#supported-areas).*

## Features
* Free + open source
* No registration
* The user interface opens in a web browser directly from the Shelly, no cloud service or separate app
* One to four simultaneous controls with different rules
* Prices from Elering (Finland and the Baltic countries), Energy-Charts (40 European price areas) or your own price proxy, which fetches them from Nord Pool, ENTSO-E or Energy-Charts
* Prices, transfer fees and price limits in euros or in another currency quoted by the European Central Bank: SEK, NOK, DKK, PLN, CZK, HUF, RON or CHF
* Three control modes: cheapest hours, price limit or manual
* Control by the 15-minute spot prices, their 30-minute average or their hourly average, chosen per control
* Prices of today and tomorrow and the planned control shown as a chart and a table
* Control of parts of an hour
* Override temporarily or always for certain hours (output on or off)
* Fault tolerant
  * Prices of the day, once fetched, stay in use even if a new request for the same prices fails
  * Backup hours (if there are no prices but the time is known)
  * Emergency control (if there is no internet connection and the time is not known)
* Configurable and adjustable with your own add-on scripts
* Shelly simulator and automatic tests for development and quality assurance

## Contents
- [Features](#features)
- [Changelog](#changelog)
- [Support and the original project](#support-and-the-original-project)
- [Feedback](#feedback)
- [Installation](#installation)
- [Updating the script](#updating-the-script)
- [Hardware and wiring](#hardware-and-wiring)
- [User interface](#user-interface)
- [Settings](#settings)
- [Add-ons and user scripts](#add-ons-and-user-scripts)
- [Questions and answers](#questions-and-answers)
- [License and disclaimer](#license-and-disclaimer)
- [Manual: settings, add-ons, HTTP interface and technical information](docs/manual.md)

## Changelog

The changes are listed in [CHANGELOG.md](CHANGELOG.md).

The versions of PriceShift, also 10.0.0, are on the [Releases](https://github.com/mattik-gh/priceshift-for-shelly/releases) page of this project. PriceShift is the further development of shelly-porssisahko 10.0.0 and replaces it.

## Support and the original project

PriceShift is based on version 3.4.0 of the shelly-porssisahko script. The original author Jussi Isotalo, who made the original as a hobby, is not responsible for the support of PriceShift, so don't report problems of PriceShift to the issue list of the original project. You can report problems or missing features in the [issue list of PriceShift](https://github.com/mattik-gh/priceshift-for-shelly/issues); they are read and handled when possible.

## Feedback

By answering a short survey you help develop PriceShift. You can paste the information of your device into the survey; you get it from `http://<device address>/script/1?info` (see [Other requests](docs/manual.md#other-requests)). It shows, for example, how much memory is really free on different Shelly models and firmware versions, which helps to judge whether new features fit in practically all devices. The survey also asks what you control with PriceShift, how the setup went and how the script has worked. It takes a couple of minutes, all questions are optional and the answers are anonymous.

Answer the survey here: https://tally.so/r/2jPvdM

Report bugs in the [issue list of PriceShift](https://github.com/mattik-gh/priceshift-for-shelly/issues).

## Installation

The script is provided without warranty, and you use it at your own risk. See [Disclaimer](#license-and-disclaimer).

1. Take the Shelly into use, connect it to the network and update its firmware to the latest. The script probably works also with older versions, but it is tested thoroughly only with the latest firmware at the time.
2. Open the Shelly WebUI with a **web browser**.
3. Open the **Scripts** page of the Shelly WebUI.
4. Import the code of the script from the Shelly library: press **Library** and then **Configure URL**, give the address `https://raw.githubusercontent.com/mattik-gh/priceshift-for-shelly/main/shelly-library.json` and press **Save**. The address is given only once per device. Select the topmost item, **PriceShift | Main script**, and press **Import code**.

    The code cannot be copied by hand: the script editor of the Shelly web UI accepts at most 50 000 characters, and the main script is about 59 000 characters. Code pasted by hand is cut off, and the start gives the error `Uncaught SyntaxError: Got EOF expected '}'`.
5. Save the script with the floppy disk icon (in older firmware **Save**).

    ![Saving the script](img/install-4.png)

6. After saving, turn on websocket debug in the console below the script by pressing **Enable**. This is important, so that you see the address and the status after the start. This needs to be done only once.

    ![Websocket debug on](img/install-5.png)

7. Press **Run** (in older firmware **Start**) to start the script.

    ![Starting the script](img/install-6.png)

8. Now you see the address of the user interface in the console below the script. Copy this address and open it in a new browser tab. The address is like `http://ip-address/script/1`.

    ![Address of the user interface in the console](img/install-7.png)

9. Go back to the Scripts page and turn on **Run on startup**, so that the script always starts when the Shelly starts.

    ![Run on startup](img/install-8.png)

10. Done! Open the user interface in the browser (the address in step 8) and adjust the settings with the instructions in the section [Settings](#settings).

**Add-on versions** (see [Add-ons and user scripts](#add-ons-and-user-scripts)) are complete scripts: each one contains the whole spot price control and its own add-on function. An add-on version is installed **instead of** the main script in the same way from the library, and the main script is not needed beside it. The exceptions are the settings script `priceshift-kvs-config.js` and the transfer fee script `priceshift-kvs-transfer-fees.js` in the `dist/tools/` folder, which are installed from the library beside the main script as scripts of their own.

The downloaded file can be checked with its SHA-256 hash, see the [manual](docs/manual.md#installation-and-updating).

## Updating the script

The code does not fit in place of the old script when copied by hand (see [Installation](#installation)), so the old script is replaced through the library:

1. Stop the current script and delete it. The settings are kept in the memory of the device.
2. Import the new version from the library as in the installation. The new script gets the lowest free number, usually the same as the deleted script, so the address of the user interface, for example `http://192.168.1.50/script/1`, stays the same. If the number changes, update the address in your bookmarks and home automation too.
3. Start the script and select **Run on startup** as in steps 7 and 9 of the installation.

Shelly firmware 2.0.1–2.0.3: if the device has virtual components, deleting a script crashes the device. The bug affects deleting any script, and it is not caused by PriceShift. The deletion still succeeds: the device restarts, and the script is deleted after that. The user interface may show an error during the deletion. Then reload the page when the device has restarted. The bug is fixed in firmware 2.2.0. In version 2.2.0 the memory readings of scripts also changed, but this does not affect how the script works, see [Memory usage](docs/manual.md#memory-usage).

The settings are kept in an update, also when updating from the original version 3.x or from the modified version shelly-porssisahko 10.0.0 to PriceShift. New settings get their default values. An update from version 2 resets the settings to the defaults.

If you have your own script or an external program that reads the prices or the history of the script, see [CHANGELOG.md](CHANGELOG.md), versions 10.0.0 and 11.0.0, section "Notes on updating".

Updating from shelly-porssisahko 10.0.0 and going back to version 3.x are described in the [manual](docs/manual.md#installation-and-updating).

## Hardware and wiring

Electrical installations may only be made by an authorized person.

If you control a contactor or another inductive load, the blue Shelly devices or the Pro models are recommended, which withstand the switching spikes of a contactor better. Use a Shelly RC Snubber or a similar RC filter if needed.

Examples of suitable devices:

* Shelly Plus 1
* Shelly 1 Mini
* Shelly Pro 1, 2 and 3

Good information on the devices can be found in the Finnish Facebook group [Shelly tuki](https://www.facebook.com/groups/shellytuki).

PriceShift has been tested with the following devices. The firmware versions and tests are described in detail in [test/README.md](test/README.md#laitteilla-tehdyt-testit), in Finnish.
  * Shelly Pro 2 gen2, with Wi-Fi and cable connection
  * Shelly Outdoor Plug S gen3
  * Shelly The Pill
  * Shelly 1 gen4

PriceShift has been tested with devices of three generations (Gen 2, Gen 3 and Gen 4) and with several firmware versions, from the factory versions to the latest. The memory available to the script is the same in all generations, and the script uses only common functions of the Shelly. So it probably works as such in almost all Shelly devices that support scripts (Gen 2 and newer).

The original version has been found to work with the following devices. PriceShift has not been tested with them, but it probably works with them too, because they are of the same generation (Gen 2) as the tested Shelly Pro 2:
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

**Matter:** turn off Matter in Gen 3 and Gen 4 devices (Shelly settings → Matter). In Gen 3 devices it is required: with Matter on, the script does not start but stops at once with the error `out_of_memory`. In Gen 4 devices the script works also with Matter on, but with Matter off the firmware has more memory left, which makes the operation safer.

The script shares the Shelly's script memory of about 25 kilobytes with the other scripts of the device. See [Technical information](docs/manual.md#technical-information).

## User interface

The user interface has three tabs: **Status**, **History** and **Settings**. The control to handle is selected from the drop-down list at the top of the page, and the tabs always show the information of the selected control.

The user interface is in English or Finnish. The language is selected by the language of the browser (Finnish, otherwise English), and it can be changed with the **FI | EN** choice at the top of the page. The choice is saved in the browser, not in the device.

![Selecting the control at the top of the page](img/instance-selection.en.png)

The data on the Status and History pages is explained in the [manual](docs/manual.md#user-interface).

## Settings

The settings are made on the **Settings** tab of the user interface. At the top are the common settings of all controls, and below them the settings of the selected control. All settings are explained in the [manual](docs/manual.md#settings).

**Getting started:**

1. **Price source and price area.** In Finland, Estonia, Latvia and Lithuania Elering is a good choice as the price source. In other areas select Energy-Charts as the price source. In addition to the price source, select also your own price area. The prices can also be fetched from your own price proxy or another Shelly, see [Price sources](docs/manual.md#price-sources).
2. **VAT and transfer fees.** Check the VAT of electricity. The transfer fees are optional. With them the status page shows a more realistic total price, and if the day and other-time fees differ, they also affect which hours are the cheapest. See [Common settings](docs/manual.md#common-settings).
3. **Control.** Select the Shelly outputs, that is the relay channels your device is wired to, and the mode. For example, **Cheapest hours** suits floor heating: time period 6 h and hour count 2 turn the output on for the two cheapest hours of each six-hour period. The other modes are **Price limit** and **Manual**.
4. **Save** and check on the **Status** tab that the prices have been fetched and the control plan looks right.

Several outputs can be controlled with different rules by raising the number of controls in the common settings. Each control has its own settings.

## Add-ons and user scripts

The add-on versions are complete scripts that are installed instead of the main script. The last two are separate scripts installed beside the main script.

- [`priceshift-open-meteo-api.js`](dist/addons/priceshift-open-meteo-api.js): the number of cheapest hours by the weather forecast
- [`priceshift-addon-temperature-hours.js`](dist/addons/priceshift-addon-temperature-hours.js): the number of cheapest hours by the temperature of the Add-on sensor
- [`priceshift-addon-temperature.js`](dist/addons/priceshift-addon-temperature.js): overrides the control by the temperature of the Add-on sensor
- [`priceshift-ht-sensor-temperature.js`](dist/addons/priceshift-ht-sensor-temperature.js): the number of cheapest hours by the temperature of a Shelly H&T
- [`priceshift-schedule.js`](dist/addons/priceshift-schedule.js): overrides the control by the days of the week and the hours
- [`priceshift-1-instance-no-history.js`](dist/addons/priceshift-1-instance-no-history.js): one control without history, only for compatibility, no longer needed
- [`priceshift-kvs-config.js`](dist/tools/priceshift-kvs-config.js): changing the settings without the settings page, also remotely
- [`priceshift-kvs-transfer-fees.js`](dist/tools/priceshift-kvs-transfer-fees.js): transfer fees and day fee times that differ from the settings page

The detailed descriptions, own add-ons and the hook functions are in the [manual](docs/manual.md#add-ons-and-user-scripts).

## Questions and answers

### Is there any support or maintenance for the script?

There is no actual support. Problems can be reported in the issue list of PriceShift, see [Support and the original project](#support-and-the-original-project). The original author of shelly-porssisahko is not responsible for the support of PriceShift.

### Can I control by the 15-minute prices?

Yes. Select **Price resolution** in the settings of the control: `15 min price` uses the 15-minute spot prices as such and `30 min average` their 30-minute average. The default is the hourly average, which works like the original version 3.4.0.

Note that with the 15-minute resolution the output can switch up to four times an hour. If the controlled device does not like frequent switching, use the 30-minute resolution or the setting **Sequential**.

### Can I pick the cheapest hours between 22 and 06?

No, because the cheapest times are picked within one day, and a period can't cross midnight. With two custom periods, 22-24 and 00-06, the result is nearly the same in the long run.

### Why are the prices not received?

If the status page shows **Invalid price source**, the price source, the price area or the address of your own proxy in the settings is not valid, and no prices are fetched at all. Check the settings. When using your own proxy, check also the status of the proxy, see [proxy/README.md](proxy/README.md).

Sometimes the price source (Elering, Energy-Charts or your own proxy) may have problems. The script then works like this:

* If the prices of the same day have already been fetched, they are still used.
* If the day changes and no new prices are received, the prices of tomorrow fetched on the previous day are taken into use.
* If there are no prices at all, the output follows the backup hours. That is why it is important to always set the backup hours.

The request is retried by itself: first three times about 5 seconds apart, then three times 2 minutes apart and after that every 10 minutes until the request succeeds. From Elering and your own proxy the prices of the day are fetched again at about 00:05, or at once if there are no prices of the day in memory at all. From Energy-Charts tomorrow's prices are checked again before midnight. The number of failed price requests is shown at the bottom of the History tab.

Check the Diagnostics log of the Shelly for error messages. The log shows the response code and the length of the answer of a failed request.
You can check the Elering prices yourself by opening the address of the interface in your browser, for example [https://dashboard.elering.ee/api/nps/price/csv?fields=fi&start=2026-11-01T00:00:00%2b02:00&end=2026-11-01T23:59:59%2b02:00](https://dashboard.elering.ee/api/nps/price/csv?fields=fi&start=2026-11-01T00:00:00%2b02:00&end=2026-11-01T23:59:59%2b02:00), or the Elering page [https://dashboard.elering.ee/et/nps/price](https://dashboard.elering.ee/et/nps/price). If the prices are not shown there, the script can't get them either.

For a failed request, the log of the script gets the row `getting prices failed, see README`, which refers to this section.

### Why do I sometimes get HTTP error 503?

When the script is fetching prices or running the control logic, HTTP requests are answered with 503 (Service Unavailable) to save memory. The exception is reloading the settings with `r=r`, with which the save of the settings page is taken into use: it is always accepted and handled as soon as possible. Other requests, also changing the settings with `r=w`, should be retried after a moment.
The user interface handles this.

This error can sometimes come and it is a feature. Try to open the page again.

### The script has stopped with an error. What do I do?

A stopped script is shown as stopped in the script list of the Shelly, and the page does not open. In Gen 3 and Gen 4 devices, check first that Matter is off. Restart the whole Shelly from the device's own settings (Settings → Reboot) and start the script only after that. If the script has crashed because the memory ran out, part of the script memory may stay reserved until the device restarts. Restarting only the script does not free it, and the script may crash again for a smaller reason than before. Check also that no other scripts are running on the device, because they share the same script memory.

### Does the script work if a password has been set for the device?

It works, but the user interface does not open in all browsers.

When a password has been set for the device (in the Shelly WebUI *Settings → Authentication*), the device requires a login also for the address of the script. The control works as before, because the script does not need the password for its own operation.

Without a password, the addresses of the script can be used by anyone in the same network: the status can be read, the settings changed and the outputs overridden. Not even the home network should be trusted by default. PriceShift has no key or password of its own; the password of the Shelly protects all addresses of the script: the user interface, the HTTP interface and the sharing of prices to [another Shelly](docs/manual.md#another-shelly-as-the-price-source). Using a password is recommended, but the choice is the user's.

- **User interface:** the browser asks for the user name and the password. The user name is always `admin`.
- **Working browsers, for example:** Chrome, Firefox and Brave.
- **Not working:** on an iPhone and iPad the user interface does not open in any browser, and not with Safari on a computer. All browsers of the iPhone and iPad use the browser engine of Safari, which does not support the login method used by the device (digest SHA-256). The page does not open, and the browser does not ask for the password.
- **HTTP interface:** the requests need the same login, see [HTTP interface](docs/manual.md#http-interface).
- **Client device:** the credentials of the main device are given in the address. Without a password `http://192.168.1.50/script/1`, with a password `http://admin:<password>@192.168.1.50/script/1`. See [Another Shelly as the price source](docs/manual.md#another-shelly-as-the-price-source).

If the user interface must be used on an iPhone or iPad, the device must be left without a password and the access to it limited at the network level.

### How do I get the control state into Home Assistant?

The Shelly integration of Home Assistant brings the relays into Home Assistant automatically, so the control state is shown there without extra settings. Other data, such as the control plan, is available from the HTTP interface of the script. Home Assistant has its own integrations for spot prices, so they don't need to be fetched from the Shelly, although it is possible. Using a virtual switch in Home Assistant automations is described in the [manual](docs/manual.md#how-do-i-get-the-control-state-into-home-assistant).

### How do I control only by the cheapest hours of the night?

Select `custom (1 period)` as the time period and set the settings. See [Cheapest hours - custom periods](docs/manual.md#cheapest-hours---custom-periods).

### How do I get the output on always when the electricity price is below the average?

Select `Price limit` as the mode and set the price limit to `avg`.

More questions and answers are in the [manual](docs/manual.md#questions-and-answers), for example about a network tariff with more than two prices, a negative price, summer time and where the settings are saved.

## License and disclaimer

GNU Affero General Public License v3.0 - [LICENSE.txt](LICENSE.txt)

PriceShift is a modified version of the original project [jisotalo/shelly-porssisahko](https://github.com/jisotalo/shelly-porssisahko), and the same license applies to it. If you modify the script and share it further:

* keep the copyright and license notices of all earlier authors
* mark the changes you have made
* publish the modified version with the same license together with its source code

If you use the project or its parts as part of a network service, also in the background, publish the changes you have made with the same license, so that the improvements are available to everyone.

**Disclaimer.** The script is a hobby project, and it is provided as is without any warranty (see sections 15 and 16 of the license). The original author and the modifiers are not liable for any direct or indirect damage caused by the use of the script or by not being able to use it. **By taking the script into use you accept that the authors are not liable, and you take the risks and the responsibility of the use.**
