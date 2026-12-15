# PriceShift manual

Suomeksi: [manual.fi.md](manual.fi.md)

This is the detailed manual of PriceShift. The installation, getting started and the most common questions are in the [README](../README.md).

## Contents
- [Installation and updating](#installation-and-updating)
- [User interface](#user-interface)
- [Settings](#settings)
- [Add-ons and user scripts](#add-ons-and-user-scripts)
- [HTTP interface](#http-interface)
- [Questions and answers](#questions-and-answers)
- [Technical information](#technical-information)
- [Other documents](#other-documents)

## Installation and updating

**Checking the files (optional):** the SHA-256 hash of every published file is in [`dist/SHA256SUMS.txt`](../dist/SHA256SUMS.txt). With it you can make sure that a downloaded file is the unchanged original. Calculate the hash of the downloaded file and compare it to its line in the list:

- macOS: `shasum -a 256 priceshift.js`
- Linux: `sha256sum priceshift.js`
- Windows (PowerShell): `Get-FileHash priceshift.js`

The hash must match byte for byte, so check the downloaded file (on GitHub **Download raw file**): in code copied through the clipboard the line breaks can change.

**Complete script:** the last line of every script is `//end` (new in version 11.1.0). If the line is missing, the script has been cut off, and its end is missing. In the add-on versions, the main script part also ends with the line `//end of main`.

**Updating from shelly-porssisahko 10.0.0:** the settings are moved to the keys of PriceShift, and the old keys are deleted (see [Where are the settings saved?](#where-are-the-settings-saved)). If you go back to 10.0.0, it starts with the default settings.

**Going back to version 11.0.0 or earlier:** if you have selected a [currency](#currency) other than the euro, enter the transfer fees and price limits again in euros.

**Going back to version 3.x:** PriceShift saves its settings in its own keys and does not touch the settings of version 3.x. If you go back to version 3.x, it works with the settings that were in effect at the time of the update. Changes made in PriceShift don't show in it. In the same way, changes made during version 3.x don't move over if you update to PriceShift again.

## User interface

### Status

* **State of the control:** whether the output is on, why, the price now and when the control was last checked.
* **Warnings:** if the control has no output defined or the output is not found in the device, the state is shown in orange and the reason is told.
* **Choice of the day:** the buttons **Today** and **Tomorrow** select which day's chart and table are shown. The button of tomorrow is dimmed until the prices of tomorrow have been fetched.
* **Price chart:** one bar for each price (24, 48 or 96 bars by the price resolution of the control).
  * The height of the bar is the price. The lower part is the transfer fee given in the settings and the upper part the energy price with taxes; the colors of the parts are shown in the legend of the chart (Transfer and Energy).
  * The **Output on** strip below the bars shows the times when the output is on by the plan.
  * The thin line between the bars and the strip shows the periods from which the cheapest hours are picked (mode *Cheapest hours*). Successive periods are shown alternately dark and light, and outside the periods there is no line. Move the mouse over the line (on a touch screen, tap it) to see the start and the end of the period. If the whole day is one period, the line is not shown. If own periods overlap, the overlapping part shows the latter period.
  * In the legend, after **Output on**, the planned total on time of the day is in brackets, for example `(5h 15min)`. If own periods overlap, the same time is counted only once. With the hourly resolution, the total time takes [Control minutes](#general) into account: if they are for example 30, each hour that is on is counted as 30 minutes, although the chart shows the whole hour. In the Output on strip each hour is then a time of its own, and the hint shows its real time, for example 03:00 - 03:30.
  * The current price period is highlighted with a light band.
  * Move the mouse over a bar (on a touch screen, tap it) to see the time, the price with its parts and the output. Over the Output on strip you see the start, the end and the length of the time.
  * A negative energy price is shown as zero in the chart, see [How does a negative electricity price affect the control?](#how-does-a-negative-electricity-price-affect-the-control)
* **Average, lowest and highest** price of the selected day and the **average when on**: the average of the prices of the times when the output is on by the plan. By comparing it with the average of the day, you see how much the control saves. If the output is not on at all during the day, there is a dash.
* **Control table** in two columns (00-12 and 12-24): the price and the planned output for each price period.
  * The current period is in bold. Override hours are marked `**`.
  * In the mode *Cheapest hours*, the background color of the rows changes whenever a period starts or ends. The color does not tell the state of the output. If own periods overlap, the color changes at every border, and you can't see from it how many periods overlap.

* **Footer:** start time and uptime of the script, memory usage, version and the author of the original version. On the memory row, "in use" is the memory usage of the script at rest, "peak" the highest value since the start and "available" the memory available to the script. Other running scripts on the device make it smaller. The peak usually comes when prices are fetched, with your own price proxy at the first load of the user interface. From firmware 2.2.0 on, the readings are higher than the real use, see [Memory usage](#memory-usage).

![Footer of the status page](../img/footer.en.png)

The chart and the table show the plan with the current prices and settings. The realized controls are shown on the History tab.

### History

![History page](../img/history.en.png)

* The latest state changes of the selected control: time, output on or off and the reason.
* The history length is a setting, see [Common settings](#common-settings). The history is only in the working memory of the device and is cleared when the script restarts or the control is disabled.
* A row written before the device has got the time from the network (right after a start) is shown with the time `00.00.0000 00:00`.
* Below the table is the **number of failed price requests** since the start and the time of the first error, and the start, the end and the number of errors of the latest outage. An outage means successive failed requests before the next successful one. The counter is common to all controls.

**What is written to the history**

The history tells when the state of the output has changed and why the output is in its new state. It is not a log of user actions.

* A row is written only when the output is switched on or off and the switching succeeds. If the state does not change, there is no row. For example, an override to off when the output is already off is not shown in the history.
* The description tells the reason for the new state, not what ended. When a manual override is cancelled or its time runs out, the control returns to the normal logic, and the description of the row is by that:

  | Time | Output | Description |
  | --- | --- | --- |
  | 09:36 | Output ON | Manual override |
  | 09:36 | Output OFF | Not among cheapest in this period |

* Saving the settings shows in the history only if the state of the output changes because of it.
* If the control has no output defined, nothing is written to the history.
* The time has the accuracy of a minute. Rows of the same minute are in the order of the events, the newest at the top.

## Settings

A **control** is a rule that switches one or more outputs by the electricity price. An **output** is a relay of the Shelly or a virtual switch. So a control and an output are not the same thing: one control can switch several outputs, and different outputs can have controls of their own.

There can be one to four controls in parallel. This allows, for example, the control of several outputs with different rules in multichannel Shelly Pro models (for example each relay of a Shelly Pro 4PM with its own control). A new installation has one control, and more can be added in the common settings.

The settings page has first the settings common to all controls and below them the settings of the control selected at the top of the page. Number fields accept only characters that fit the field. A dot or a comma works as the decimal separator.

**Hints:** if the name of a setting is underlined with a dotted line, it has a short hint. The hint opens when you move the mouse over the name or tap the name (on a touch screen). A red text visible next to a field is a warning, not a hint. The add-on versions have no hints on the settings page, so that the script does not exceed the size limit set by Shelly.

![Hint opened below the name of a setting](../img/hint.en.png)

**Settings of the mode:** the page shows only the settings of the selected mode. When you change the mode from the list, its settings are shown at once. The values of the other modes are kept but don't affect the control.

### Common settings

These settings are the same for all controls.

![Common settings](../img/common-settings.en.png)

| Setting | Description | Example (picture above) |
| --- | --- | --- |
| Price source | Where the electricity prices are fetched from.<br><br>- **Elering**: the prices of the price areas FI, EE, LV and LT from the interface of Elering as before. The price area is selected in the field "Area".<br>- **Energy-Charts** (new in version 11): the prices of 40 European price areas directly from the interface of Energy-Charts. No proxy or other external services are needed in between. The price area is selected in the field "Area". See [Energy-Charts](#energy-charts).<br>- **Own proxy** (new in version 11): the prices are fetched from your own price proxy, whose address is given in the field "Proxy address". The proxy fetches the prices from the source once and shares them with all devices, and through it Nord Pool and ENTSO-E are also available as sources. See [Own price source (proxy)](#own-price-source-proxy).<br><br>When the price source is changed, the selected price area is kept if the new source has it (for example Elering FI -> Energy-Charts FI). With Elering the setting is saved as before as the price area (for example `fi`), with Energy-Charts as `ec:<area>` (for example `ec:SE3`).<br><br>Changing the price source or the area fetches the prices again. | `Elering`, area `FI` |
| Number of controls | How many controls are in use (1-4). Each control uses about 700 bytes of the device memory, even if it is not enabled, so select only the number you need. The change takes effect at once when saved. | `3`<br><br>In a new installation the default is 1. When the script is updated from version 3.x, its three controls stay in use.<br><br>A new control is created with the default settings, and it is not enabled at first. If the control has saved settings from before, they are taken into use.<br><br>An add-on set for control #2, #3 or #4 works only when the number has been raised. |
| History length | How many history rows are kept in memory in total (0, 24, 48, 72 or 96). The rows are shared equally between the enabled controls: for example 24 rows and three controls means eight rows per control. With 0 no history is saved. | `96 rows` |
| VAT | VAT % for the electricity price. [%] | `25.5` |
| Currency | The currency in which the prices are shown and the transfer fees and price limits are entered (new in version 11.1.0): **EUR** (default), SEK, NOK, DKK, PLN, CZK, HUF, RON or CHF. The rate of the selected currency is shown after the selection. See [Currency](#currency). | `EUR` |
| Transfer fees | If you want the transfer fees to be taken into account, you can enter them for the day time and other times. They are added to the prices and shown in the price chart as a part of their own. [c/kWh, incl. VAT]<br><br>Choice of the transfer product. The time-of-day transfer 07-22 is the same as in version 3.4.0, and the seasonal transfer Mon-Sat came in version 10.0.0. The other options are new in version 11. The day fee applies at these times, otherwise the other-time fee ("other times"):<br>- **Time-of-day transfer, every day 06-22**.<br>- **Time-of-day transfer, every day 07-22** (default), as in the earlier versions.<br>- **Time-of-day transfer, Mon-Fri 06-22**: the other-time fee at the weekend.<br>- **Time-of-day transfer, Mon-Fri 07-22**: the other-time fee at the weekend.<br>- **Time-of-day transfer, Mon-Fri 07-23**: the other-time fee at the weekend.<br>- **Time-of-day transfer, Mon-Fri 07-23 winter time**: the times in winter time, 08-24 in summer time.<br>- **Seasonal transfer, Mon-Fri 06-22**: only in the winter season 1 Nov - 31 Mar.<br>- **Seasonal transfer, Mon-Sat 07-22**: only in the winter season 1 Nov - 31 Mar, the other-time fee on Sundays and in the summer season.<br><br>Public holidays are not taken into account. With a single-rate tariff (the same fee all the time), select **Time-of-day transfer, every day 07-22** and enter the same fee for both. Own day and other-time fees for the other days, such as the weekend, can be set with the [transfer fee script](#transfer-fees-with-the-script). Then the transfer fees are not edited on this page, and below the fees it shows e.g. "Other days (Sat-Sun): day 3.2 c/kWh, other 2.1 c/kWh". For multi-level tariffs, see [What if my network tariff has more than two prices?](#what-if-my-network-tariff-has-more-than-two-prices)<br><br>The days and times in use are shown next to the fees. If your network company uses other days, times or another season, or keeps the times in winter time also in summer, they can be changed with the [transfer fee script](#transfer-fees-with-the-script). Other settings are shown in the selection as **Other (remote setting)**. If you select and save a ready option, it replaces the days and the times set remotely, and with the seasonal transfer the season. The remote setting can be selected again until the page is reloaded; after that it is set again with the script. | `Time-of-day transfer, every day 07-22`<br>day: `7.45` <br> other times: `5.68` |
| Colors | The colors of the user interface (new in version 11): **Green** (as before), **Sand**, **Light**, **Dark** or **Automatic** (light or dark by the mode of the browser or the system). Light is in the style of Google Material 3 (blue-gray tones and a light blue bar), Sand warm beige and brown, Dark neutral grays as in Office and Windows.<br><br>In a new installation the default of the device is Sand. In a device updated from version 3.x or 10.0.0 it is Green as before, until you choose otherwise.<br><br>The selection is used and saved in this browser at once (not in the device). **Default of the device** (with the current setting of the device in brackets) is shown in all browsers that have no color selection of their own. When you check **make it the default of the device** and save, the selection becomes the default of the device, and the browser follows it from then on. | `Sand` |

Saving the settings fetches the prices again only when the price source, the area or the proxy address changes. A change of the VAT or the transfer fees is calculated from the prices in memory.

### Currency

New in version 11.1.0. The price sources give the prices in euros. If a currency other than the euro is selected, the prices are shown in the selected currency, and the transfer fees and price limits are entered in it. The unit is one hundredth of the currency per kilowatt hour:

| Currency | Unit |
| --- | --- |
| EUR | c/kWh |
| SEK | öre/kWh |
| NOK, DKK | øre/kWh |
| PLN | gr/kWh |
| CZK | hal/kWh |
| HUF | fillér/kWh |
| RON | bani/kWh |
| CHF | Rp/kWh |

In this manual, the unit c/kWh then means the unit of the selected currency.

The currency has no direct effect on the control. The script calculates the control in euros: the transfer fees and price limits are converted to euros, and the prices are converted to the selected currency for display at the same rate. The transfer fees and price limits stay the same in the selected currency when the rate changes.

**Rate:** the reference rate of the European Central Bank is used. The script fetches it from the [Frankfurter](https://frankfurter.dev) service just before the prices are fetched. If the request fails, it is retried after 5 minutes, and the previous rate is used meanwhile. The rate is shown on the settings page after the currency, for example `1 EUR = 11.2745 SEK`.

**Fallback rate:** the rate is saved in the memory of the device when it has changed by more than 2 % from the previously saved one. Smaller changes don't write to the permanent memory of the device. At start, the script uses the saved rate until a new one has been fetched, so the prices and the control work even if the rate service does not answer. If there is no saved rate, for example when the currency has just been changed with the settings script, the prices are not fetched until the rate has been received.

**Changing the currency:** when the currency is changed on the settings page, the transfer fees and price limits of the form are converted to the new currency at the rate of the day, so the control stays the same. The values are rounded to two decimals, so check them before saving. The browser fetches the rate directly from the Frankfurter service. If the request fails, the currency is not changed, and the page shows the message "Exchange rate not received". When the currency is changed with the settings script, the values are not converted, so enter them in the new currency at the same time.

![Currency SEK: the rate after the selection and the transfer fees in öre](../img/currency.en.png)

**Values for not in use:** the value -999 of the always on limit and the value 999 of the max. price limit mean that the limit is not used, and they are not converted from one currency to another. Also -9999 and -99999 as well as 9999 and 99999 are saved as these values, because in currencies where the prices are large numbers they are natural values for not in use. If you want a real limit of 999, enter for example 998.99 or 999.01.

**Other interfaces:** the transfer fees and price limits given with the settings script and the request `r=w` are in the selected currency, as on the settings page. With the settings script, the currency is given as a code, for example `SEK`. A code that is not one of the currencies of the settings page is saved as the euro. The status `r=s`, the `_` object of the add-ons and the format of the price proxy always use euros.

### Price sources

The price source concerns the whole solution: where the prices come from, which devices or services are needed and how many devices use the prices. First choose whether fetching directly into the script fits (step 1). If not, choose where the prices are fetched (step 2) and from which source (step 3).

#### Step 1: prices directly into the script

Recommended whenever it fits: no other devices or services.

| Source | Areas | Pros | Limitations | Recommendation |
|---|---|---|---|---|
| **Elering** | FI, EE, LV, LT | Nothing to install, no registration. Official service of the Estonian transmission system operator. No request limit. Tomorrow's prices by 15:05 | Only four areas. Heaviest price fetch: least memory left in reserve | Finland and the Baltics: default |
| **[Energy-Charts](#energy-charts)** | 40 European areas | Nothing to install, no registration. Light price fetch | A couple of requests per minute from the whole home network. Tomorrow's prices at 15-16. In some areas the prices may only be used privately. A research institute's service without a service commitment | Other areas, with one or a few devices |

Fetching directly does not fit if:
- several devices in the same home network use Energy-Charts (request limit)
- there is less than about 25 kB of script memory and several controls (shown in the footer of the status page, see [Memory usage](#memory-usage))
- the area is not available at Elering or Energy-Charts, such as North Macedonia
- you want a backup source or the prices also for other applications, for example Home Assistant or Node-RED.

Then the prices are fetched once to one place, and the devices fetch them from there (steps 2 and 3).

#### Step 2: where the prices are fetched

| Option | What is needed | Price sources | Pros | Cons |
|---|---|---|---|---|
| **[Another Shelly relay](#another-shelly-as-the-price-source)** (main device, PriceShift) | Nothing: one of your Shelly relays that has PriceShift acts as the source | Same as the main device (Elering, Energy-Charts or own proxy) | Nothing to install. Easiest way for several devices | The main device must be on and in the network. Does not add areas |
| **[Separate Shelly](../proxy/README.md#on-a-shelly)** (for example The Pill) | A free Shelly with the proxy script | Nord Pool, Energy-Charts | Inexpensive, low power use, no other hardware | ENTSO-E does not fit into the memory of a Shelly. Not on the same device as PriceShift |
| **[Node.js](../proxy/README.md#on-nodejs)** (Raspberry Pi, Linux, NAS) | A computer that is always on. Ready installation package | Nord Pool, ENTSO-E, Energy-Charts | All sources and areas. Prices also as JSON and CSV for other applications | Needs a computer of your own and a little maintenance |
| **[Home Assistant add-on](https://github.com/mattik-gh/priceshift-proxy-for-ha)** | Home Assistant OS or Supervised | Nord Pool, ENTSO-E, Energy-Charts | Easy if Home Assistant is already in use. Updates as an add-on | Works only while Home Assistant is running |

#### Step 3: where the proxy fetches the prices from

| Source | Areas | Registration | Pros | Cons | Runs on |
|---|---|---|---|---|---|
| **Nord Pool** | 21 (Nordics, Baltics and part of Central Europe) | No | The power exchange's own data | Unofficial interface that may change. Heavy on a Shelly | Shelly, Node.js, Home Assistant |
| **[ENTSO-E](../proxy/README.md#entso-e)** | 40 (also MK) | Free token | Official interface, most areas | Getting the token. Not on a Shelly | Node.js, Home Assistant |
| **Energy-Charts** | 40 (also CH) | No | Lightest, fits a Shelly well. The request limit does not matter, as the proxy fetches the prices once for all | In some areas the prices may only be used privately | Shelly, Node.js, Home Assistant |

Areas by source: [proxy/README.md](../proxy/README.md#supported-areas).

Examples:
- Finland, one or more devices: Elering directly.
- Sweden, one device: Energy-Charts directly.
- Sweden, three devices: one device fetches from Energy-Charts, the other two fetch from it (another Shelly as the price source).
- Home Assistant already in use: Home Assistant add-on and Nord Pool.
- Raspberry Pi already in use: Node.js proxy.

### Energy-Charts

New in version 11. [Energy-Charts](https://www.energy-charts.info) is a service of the German research institute Fraunhofer ISE. Its open interface gives the day-ahead prices of 40 European price areas without registration. The Shelly fetches the prices directly, with no proxy or other external services in between.

Setup: select on the settings page Price source: **Energy-Charts** and your price area in the field **Area**. The areas are FI, EE, LV, LT, SE1-SE4, NO1-NO5, DK1, DK2, DE-LU, NL, BE, FR, AT, CH, PL, CZ, SK, HU, SI, HR, RS, ME, RO, BG, GR, ES, IT-NORD, IT-CNOR, IT-CSUD, IT-SUD, IT-SICI, IT-SARD and IT-CALA. The area codes are the commonly used ones, and they are the same everywhere in the settings. If Energy-Charts uses a different code for an area, the script converts the code in the background to suit the service. The setting is saved as `ec:<area>`, for example `ec:SE3`.

The prices are fetched for the device's own day (by the time zone of the device). The script checks the answer before taking it into use: the prices of the whole day at even intervals, and every price is a number. A missing price rejects the answer, and an invalid answer does not change the prices in use. The status page shows the price source, for example `Energy-Charts SE3`, and the tab bar `Area SE3`.

Energy-Charts allows only a few requests a minute from one address, two in November 2026. That is why the times of the requests are set as follows:
- **The prices of tomorrow are fetched at 15:00-16:00.** Each device has its own fixed time within this hour, calculated from the MAC address of the device (for example 15:32). So the prices of tomorrow appear at the device's own time, at the latest at 16:00.
- **The prices of tomorrow are checked once more at 22:50-23:50**, at the device's own time. This way a late correction is taken into use before the day changes. After midnight the prices are not fetched again.
- **After the start**, the first request waits for the device-specific delay (0-2 minutes), so devices that start together after a power cut don't request at the same moment. Then the prices of today are fetched. If the device's own time for tomorrow's prices has already passed, the prices of tomorrow are fetched two minutes later (2-4 minutes after the start), so the prices of today of all devices, needed by the control at once, are fetched first.
- If the source answers that there are too many requests (429), the next request is made at the earliest after the time told by the source (header Retry-After, at most one hour).

The devices of the same home network are seen by Energy-Charts as the same address. With several devices, your own price proxy or [another Shelly as the price source](#another-shelly-as-the-price-source) is recommended: this way the prices are fetched from the source only once and shared from there with all devices. Still, neither is required, and a failed request is tried again as with the other sources.

Discontinuation of the interface: Energy-Charts tells at least six months ahead that an interface will be discontinued, with the field `deprecated` of the answer. Then the status page shows in red "Energy-Charts tells that its interface will be discontinued - update the script or use another price source", a notice is written to the log, and the status has `s.ed` = `1`. The prices are fetched and used as before.

Terms of use: the price data of Energy-Charts is free to use (CC BY 4.0) for some of the areas, and for the other areas only for private and internal use. The terms are told in every answer of the interface (field `license_info`) and on the pages of Energy-Charts. PriceShift is meant for controlling your own home; check the terms if your use is something else.

### Own price source (proxy)

New in version 11. Elering, earlier the only price source, has prices only for Finland and the Baltic countries. The prices of other areas, such as Sweden, Norway and Denmark, now come directly from [Energy-Charts](#energy-charts) or with your own price proxy: a service that fetches the prices from the source, keeps them, and passes them on, already parsed, to the PriceShift scripts of the Shellys. In Finland and the Baltic countries the default is still Elering, and alternatively the prices can be fetched from Energy-Charts, so a proxy is usually not needed.

The ready proxy scripts fetch the prices from Nord Pool, Energy-Charts or the official interface of ENTSO-E. The Nord Pool and Energy-Charts proxies also run on a Shelly, the ENTSO-E proxy on Node.js and in Home Assistant. The proxy can also be run in Home Assistant as a ready add-on: [priceshift-proxy-for-ha](https://github.com/mattik-gh/priceshift-proxy-for-ha). Installation, supported areas and the interface for your own proxy: **[proxy/README.md](../proxy/README.md)**.

Setup: select on the settings page Price source: **Own proxy** and enter the address of the proxy with its key as the proxy gives it, for example `http://192.168.1.50/script/1/prices?k=<key>`. The address is checked when you leave the field: the device fetches today's prices from it, and the result is shown below the field (for example "OK: 96 prices"). The check does not change the settings. The address must start with `http://` or `https://`, it can be at most 64 characters (without the key), and it must not have spaces or the character `#`. The address can have its own parameters (`?`). The settings page warns if the clocks of the proxy and of this device differ by more than 10 minutes.

![Own proxy in the settings: proxy address and the result of the check](../img/proxy-settings.en.png)

On the status page, the price source and the area are shown after the time when the prices were updated: with the prices of Elering `Elering FI`, with the prices of Energy-Charts `Energy-Charts SE3`, with your own proxy the source and the area told by it, for example `Nord Pool SE3` or `ENTSO-E SE3`, or `own proxy` if the proxy does not tell its source. The right end of the tab bar shows the area, for example `Area SE3` (on a narrow screen only the code). The script checks the answer of the proxy before taking it into use, and an invalid answer does not change the prices in use.

From Elering, the script fetches only the countries Finland, Estonia, Latvia and Lithuania, and from Energy-Charts only with a valid area code (capital letters, numbers and `-`, at most 7 characters). If the price source, the area or the proxy address is not valid (for example a setting edited by hand), no prices are fetched at all, the output follows the backup hours and the status page shows "Invalid price source".

### Another Shelly as the price source

New in version 11. A Shelly running PriceShift in the same home can be the price source of the other devices like your own price proxy: one device (main) fetches the prices from the source, and the other devices (clients) fetch them from the main device. No separate proxy is needed. This is meant for price sources with a request limit, such as [Energy-Charts](#energy-charts): only one device fetches from the source. With Elering and your own proxy it is usually not needed, because each device can fetch from them directly, but it is possible.

Setup on the client: select on the settings page Price source: **Own proxy** and enter the address of the script of the main device, for example `http://192.168.1.50/script/1`. The address is the same as that of the user interface of the main device. No key is needed. Nothing needs to be done on the main device. If the main device has a device password, the credentials are given in the address as with a proxy: `http://admin:<password>@192.168.1.50/script/1`, see [proxy/README.md](../proxy/README.md) (section on a proxy Shelly with a password).

- The main device gives the prices of today and tomorrow in its memory packed, in the same format as the price proxy. The status page of the client shows the original source (for example `Energy-Charts SE3`), and the time when the prices were updated is the time when the main device fetched them from the source.
- If the main device does not have the prices of the requested day yet, it tells when to ask again (answer 503 and header Retry-After): for the prices of tomorrow the main device's own request time + 30 s. The client waits for it without an error and writes one line to the log, for example `prices not available yet, next request 15:32`. So the client of a main device using Energy-Charts gets the prices of tomorrow half a minute after the main device.
- If the main device is fetching prices itself at that moment, it answers "busy" (503 without the header). The client tries again 5 seconds later, and the attempt is shown as an error in the statistics.
- The main device gives the day in its own time zone. The devices of the same home have the same time zone.
- The main device can itself use your own proxy. Don't make loops: if the main device fetches its prices from a client, or two devices from each other, neither gets prices.
- The memory use of the main device rises only momentarily for each answer (less than 1 kB). The peak of the price request of the client is low, as with your own proxy.

### Control settings

These settings are per control.

![Control settings](../img/instance-settings.en.png)


#### General

| Setting | Description | Example |
| --- | --- | --- |
| Enabled | Whether the selected control is enabled.<br><br>When not enabled, the control does not switch its outputs, so they stay in their last state, and the history of the control is cleared. | `Yes` |
| Name | Name of the control, shown in the list at the top of the page. | `Water heater` |
| Mode | The control mode of the output.<br><br>Explained below the table. | `Cheapest hours` |
| Shelly outputs | What the control switches: one or more **outputs** of a Shelly relay. An output is a single switch of the relay, that is a channel to which the controlled appliance is connected. For example a Shelly 1 has one output and a Shelly Pro 4PM four. The outputs are numbered from zero: the first output is `0`, the second `1` and so on, the same as in the Shelly's own WebUI (e.g. Output 0 or Switch 0).<br><br>**One control can switch several outputs** when they are to be controlled by the same plan. Then a similar control is not needed separately for each output, and the settings are changed in one place. Type the numbers separated by commas (max. 4), e.g. `0,1`. A separate control is needed only for an output that is controlled with different rules.<br><br>Examples:<br>- Shelly 1 or Shelly Plus 1 (one output): `0`<br>- Shelly Pro 2, both outputs with the same control: `0,1`<br>- Shelly The Pill: the output of pin 1 is `201`<br>- Virtual switch `boolean:200`: `6200` (see below)<br><br>**A virtual switch** (new in version 11) does not switch power. It is an on/off value created in the Shelly WebUI, which for example Home Assistant or the Shelly's own functions can use. So the state of the control can be used for other things than switching a relay. Create the switch in the Shelly WebUI (Components → Add → Boolean), the script does not create it. In the setting type 6000 + the number of the component: `boolean:200` is `6200`. The addition of 6000 separates virtual switches from the outputs of a relay, because they can have the same numbers (e.g. the output `switch:201` of The Pill and the virtual `boolean:201`). The script sets the switch on (`true`) or off (`false`) like an output. Outputs of the relay and virtual switches can be in the same list, e.g. `0,6200`. See [How do I get the control state into Home Assistant?](#how-do-i-get-the-control-state-into-home-assistant) Numbers 7000 and higher are not accepted.<br><br>Only numbers and commas can be typed in the field. The numbers are not checked when saving, but the status page warns if an output is not found in the device. An empty field is saved as output `0`.<br><br>Outputs that are not in the list of any control are not touched by the script. They can be controlled for example with the Shelly's own schedules.<br><br>One output may be in the list of only one control. If two controls switch the same output, the control run last sets the state of the output, also outside its own period (see [custom periods](#cheapest-hours---custom-periods)). | `0` |
| Write outputs | Whether the relay output is always set to the wanted state or only when the state changes.<br><br>- **Always:** The output is set again to the wanted state every hour, 30 minutes or 15 minutes (by the setting **Price resolution**), even if the state of the control does not change. If the output has been switched from elsewhere in between, for example from the Shelly app or WebUI, the change is undone the next time.<br>- **On-change:** The output is set only when the state of the control changes. The output can be switched from elsewhere in between, and the change stays until the state of the control changes the next time. | `Always` |
| Price resolution | The resolution of the price used. The control is checked and the output can change at this interval.<br><br>- **Hourly average:** the average of the four quarter-hour prices of the hour. The output can switch once an hour. Works like the original version.<br>- **30 min average:** the average of two quarters, the periods always start on the hour or at half past. The output can switch twice an hour.<br>- **15 min price:** each quarter's own price. The output can switch up to four times an hour.<br><br>Backup hours and override hours are always full hours. | `Hourly average` |
| Control minutes | Used only when the price resolution is the hourly average.<br><br>How many minutes of the hour the output is on. If an hour is unnecessarily long to keep the output on, the time can be made shorter. The setting affects all control modes, except the manual override and the emergency control (when the time is not known). [min]<br><br>For example, with 30 the output is on for the first 30 minutes of each selected hour and off for the rest of the hour. The running time is then spread over more cheap hours: the four cheapest hours 30 minutes at a time give the same running time as two full hours, but more evenly, and the peak power of the hour stays lower. | `60` |
| Inverted | If checked, the control works inverted compared to normal. Then the starting point is that the output is on.<br><br>- **Backup hours**: The output is switched off during the backup hours<br>- **Emergency**: The output is the opposite of the setting<br>- **Override hours**: An hour set to on switches the output off, and vice versa<br>- **Manual override**: Not inverted. The On and Off buttons set the state of the output directly<br>- **Manual**: The output is the opposite of the setting<br>- **Price limit**: If the price is below the limit, the output is switched off<br>- **Cheapest hours**: If the current hour is among the cheapest, the output is switched off | `No` |
| Backup hours | If the electricity price is not known, the output is switched on during these hours.<br><br>E.g. no prices have been received at all, or the internet connection has been down when the day changed. | `01:00-07:00` |
| Emergency | If the Shelly for some reason does not know the time, the output is switched to this state to be safe.<br><br>E.g. if the internet connection does not return after a power outage (no prices and no time).<br><br>After the start of the device, the time is waited for three minutes before this is used, because the time usually comes in seconds, and after a power outage the router also needs time to start. During that time the output is in the state of the Shelly's own start setting. | `On` |
| Override hours | Hours can be set when the output is switched either on or off regardless of the electricity price and the other controls. Only the [manual override](#manual-override) overrides them.<br><br>E.g. if you want to heat the water heater every morning or prevent the control during a certain part of the day. | `05:00-07:00` and `19:00-21:00` on<br><br>`01:00-02:00` off |

#### Operation after a power outage

**After a power outage**, the price control starts as soon as the network connection has returned, the device has got the time and the prices have been fetched; usually this takes less than half a minute. Until then the output is controlled like this:

- Until the time has been received, but at most three minutes from the start of the device, the script does not control the output, but it is in the start state set in the Shelly (setting *Action on power on* of the output). Usually the time is received in seconds when the network connection has returned.
- When the time has been received, the script first fetches the prices and controls the output only after that, directly by the prices, when the prices and the time are known. If the prices come with a delay, for example because of the device-specific delay of Energy-Charts or because the proxy or another Shelly does not have the prices yet, the script waits without touching the output for at most three minutes from receiving the time.
- Only if the price request fails three times in a row (about 15 seconds) or the prices have not been received in three minutes, the output is controlled by the backup hours until the prices are received. The request is retried, see [Why are the prices not received?](../README.md#why-are-the-prices-not-received).
- If the time is not received within three minutes from the start of the device, the output is controlled by the emergency setting until the time is received.
- The manual mode works at once without the time and the prices.

Set the start state of the Shelly output (*Action on power on*), the emergency setting and the backup hours so that the operation during outages is what you want: they decide the state of the output in this order until the prices have been received. The recovery is more stable and faster when the router, the other network devices and a possible [price proxy](../proxy/README.md) of your own have a UPS-backed power supply: then the Shelly gets the time and the prices right after it has started. The prices are not saved in the permanent memory of the device.

#### Manual

Used if the selected mode is manual.

With the manual mode, the output is set to the state set in the user interface.

![Settings of the manual mode](../img/mode-manual.en.png)


| Setting | Description | Example (picture above) |
| --- | --- | --- |
| Output | Whether the output is set on or off | `On` |

#### Price limit

Used if the selected mode is price limit.

With the price limit, the output is set on if the electricity price is at the limit or below it. The price follows the selected price resolution: hourly average, 30-minute average or 15-minute price.

![Settings of the price limit](../img/mode-price-limit.en.png)

| Setting | Description | Example (picture above) |
| --- | --- | --- |
| Price limit | Price at and below which the output is set on. [c/kWh]<br><br>You can also enter the value `avg`, which makes the limit the average price of the day. The limit can also be negative. | `8` |

#### Cheapest hours

Used if the selected mode is cheapest hours.

With the cheapest hours, the day is divided into parts. The output is switched on during the cheapest times of each part. In addition, a limit can be set below which the output is always on.

If the price resolution is 30 or 15 minutes, the selection is made from half-hours or quarters: for example the hour count 2 means with the 15-minute resolution the eight cheapest quarters of the period, which can be scattered.

The day can be divided into even parts, for example 8-hour periods, or your own time ranges can be entered, for example morning and evening.

![Settings of the cheapest hours](../img/mode-cheapest.en.png)

| Setting | Description | Example (picture above) |
| --- | --- | --- |
| Time period | Into how long periods the day is divided. The cheapest times (hours, half-hours or quarters by the price resolution) are then picked from each period. [h]<br><br>Options: 24, 12, 8, 6, 4, 3 and 2 h and `custom (1 period)` and `custom (2 periods)`. With the custom options, the times can be entered by yourself. See more in the section [Cheapest hours - custom periods](#cheapest-hours---custom-periods) | `6h` |
| Always on limit | If the electricity is cheaper than this or at this price, the output is always on. [c/kWh]<br><br>You can also enter the value `avg`, which makes the limit the average price of the day.<br><br>The limit applies to the whole control: to all periods, also to both custom periods. | `-999` (not in use) |
| Max. price limit | If the electricity price is higher than this, the output is not set on even if the hour is among the cheapest. The max. price limit also overrides the always on limit. [c/kWh]<br><br>You can also enter the value `avg`, which makes the limit the average price of the day.<br><br>*Be careful with this if there are expensive days.*<br><br>The limit applies to the whole control: to all periods, also to both custom periods. | `999` (not in use) |
| Hour count | How many of the cheapest hours the output is switched on during the period.<br><br>So if the period is 6h and the hour count 2, at 00:00-06:00 the output is switched on during the two cheapest hours. And in the same way at 06:00-12:00 and so on.<br><br>With the hourly average full hours. With the 30-minute resolution in steps of 0.5 h (e.g. `1.5`) and with the 15-minute resolution in steps of 0.25 h (e.g. `1.25`). The value is rounded when saved. | `2` |
| Sequential | If checked, the picked times are in a row: the cheapest continuous time of the given hour count is picked from the period.<br><br>So single cheapest times are not necessarily used, but the output is on continuously. See the example below.<br><br>With the 30 and 15-minute resolutions, the continuous time can start from any half-hour or quarter, but it does not cross the border of the period.<br><br>With two custom periods, the setting is chosen separately for both periods (**Sequential** and **Sequential 2**). | `No` |

Below is an example of a planned control with the prices of 4 December 2026 and the settings above (6 h periods, 2 cheapest hours, hourly resolution). From each period (00-06, 06-12, 12-18 and 18-24) the two cheapest hours have been picked. The Output on strip below the chart and the marks in the table show when the output is on, and the periods can be told apart by the background color of the table.

![Example: 6-hour periods and two cheapest hours](../img/example-cheapest.en.png)

Below is an illustration of the effect of the setting **Sequential**. In the example pictures, the day is divided into 4-hour periods and 3 hours are picked from each period (prices of 4 December 2026, hourly resolution).

The setting changes the selection from "the cheapest single hours of the period" to "the cheapest continuous time of the period". As an example the period 08-12:

| Hour | 08 | 09 | 10 | 11 |
| --- | --- | --- | --- | --- |
| Price (c/kWh) | 27.02 | 30.04 | 19.79 | 16.94 |

**Not checked (default):**

The three cheapest hours are picked from each period regardless of whether they are next to each other. From the period 08-12, the hours 08, 10 and 11 are picked. The most expensive hour 09 is left out, so the output is on 08-09, off 09-10 and on again 10-12.

![Sequential not checked](../img/sequential-off.en.png)

**Checked:**

The three hours must be one continuous time. In a period of four hours there are two of them:

| Option | Hours | Average price (c/kWh) |
| --- | --- | --- |
| A | 08, 09, 10 | 25.62 |
| B | 09, 10, 11 | 22.26 |

B is picked, because it is cheaper. The hour 09 is in both options, so the most expensive hour can't be avoided: the choice is about which edge hour is included. The same shows in the period 00-04, where the cheapest hours are 00, 01 and 03, but as sequential the hours 00, 01 and 02 are picked.

![Sequential checked](../img/sequential-on.en.png)

**What the setting gains and what it costs:** the output switches on once and off once in the period, which suits devices that don't like intermittent use or need a continuous run time. In return the price is a little higher: in the period of the example, the average price of the three hours is 22.26 and not 21.25 c/kWh.

### Cheapest hours - custom periods

Instead, one or two custom periods with their hour counts can be entered in the settings. With these, a control like "*three cheapest hours at night between 00-06 and one cheapest hour in the evening between 18-21*" is easy to make.

When the time period is `custom (1 period)` or `custom (2 periods)`, the wanted times and hour counts can be entered as in the picture below. The borders of the periods are full hours and follow the clock time also on the days of the clock change.

A custom period only limits from which times of the day the cheapest are picked. The control is running the whole day: outside the period the selection of the cheapest hours gives the result "off", unless the always on limit or an override hour switches the output on, and the control switches its outputs by that. That is why two controls set for different periods can't be put on the same output; for such use there are the two custom periods of one control.

![Two custom periods in the settings](../img/custom-periods-settings.en.png)

Then the control could go for example like this:

![Control of two custom periods in the chart](../img/custom-periods-result.en.png)

In the picture, the three cheapest hours (00, 01 and 05) have been picked from the night period 00-06 and one (20) from the evening period 18-21.

### Manual override

![Manual override and Shelly WebUI](../img/commands.en.png)

The manual override keeps the outputs of the selected control in the wanted state for a set time regardless of the price and the other settings. After that, the control returns to its normal operation. It is not saved in the settings, unlike the [override hours](#general), which repeat every day.

* The row **Output now** tells the state of the output right now.
* On the row **Forced state**, enter the duration in hours, also parts of an hour: for example `0.5` is half an hour. Then press **On** or **Off**.
* After pressing, the row shows a wait sign for a moment, until the device has taken the override into use. This usually takes a few seconds.
* The override can also be made to the state the output already is in. Then the state does not change, but it stays the same even if the price changes.
* When an override is in effect, the row shows its state and the end time and the button **Cancel**:

  ![Manual override in effect](../img/override-active.en.png)

* During an override in effect, only the button of the same direction is visible. With it the override can be extended: the new duration is counted from the moment of pressing. To change the direction, the override is cancelled first, which returns the control to its normal operation for a moment.
* The duration is counted from the clock of the device, so the override works only when the device knows the time. The duration can be at most 99.99 hours. The override does not survive a restart of the script.
* The override has an effect only when the control is enabled.

The **Shelly WebUI** button at the end of the page opens the Shelly's own WebUI in a new tab. The feedback link at the end of the page opens the feedback survey in a new tab and at the same time shows the information of the device (`?info`) to be copied to the survey.

### Setting examples

Ready examples for the most common uses. They are starting points to adjust for your own needs: suitable values depend on the appliance, the house and the consumption. The examples cover only the settings of the control. Choose the price source, area, currency, transfer fees and Shelly outputs by your own information.

The mode is **Cheapest hours** in all examples.

| Setting | Water heater | Floor heating | Electric car charging |
| --- | --- | --- | --- |
| Time period | `custom (2 periods)`:<br>period 1 `00-24`, period 2 `00-07` | `6h` | `custom (1 period)`:<br>`00-07` |
| Hour count | period 1 `5`, period 2 `1` | `2` | `4` |
| Sequential | `No` (both periods) | `No` | `Yes` |
| Always on limit | `-999` (not in use) | `-999` (not in use) | `-999` (not in use) |
| Max. price limit | `999` (not in use) | `999` (not in use) | `999` (not in use) |
| Price resolution | `15 min price` | `15 min price` | `Hourly average` |
| Write outputs | `Always` | `Always` | `On-change` |
| Backup hours | `01:00-05:00` | `00:00-02:00`, `06:00-08:00`,<br>`12:00-14:00` and `18:00-20:00` | `00:00-05:00` |
| Emergency | `On` | `On` | `On` |

**Water heater:** the water heater is heated during the cheapest quarters of the day, five hours in total, that is 20 quarters, which can be at any time. In addition, the cheapest quarters of the night 00-07 are picked for one hour in total, so that there is no too long break in the heating between two days. The night is cheapest on average, so this addition evens out the heating at a small extra cost. The periods overlap, and the output is on when the quarter is picked in either period. If the quarters of the night are already among the cheapest of the day, the heating takes 5 hours in total, otherwise at most 6 hours. With a small water heater or a large consumption, increase the hour count of period 1. With the hourly or 30-minute average the operation is the same, and whole hours or half-hours are picked: there are fewer switchings, but the optimization is not as precise.

**Floor heating:** the day is divided into four periods of six hours, and the two cheapest hours are picked from each. The heating takes 8 hours a day, spread evenly, so the floor does not cool down during a long break. The 15-minute resolution spreads the heating even more evenly. In frosty weather, increase the hour count. The hour count can also follow the temperature with an [add-on version](#add-ons-and-user-scripts).

**Electric car charging:** the car is charged at night continuously during the cheapest four hours. The setting `On-change` allows starting the charging by hand from the Shelly app, and the script does not stop it before the state of the control changes the next time. Choose the hour count by your driving and the charging power.

Notes:
- Enter the [transfer fees](#common-settings) with the other fixed taxes and fees per kWh of your electricity bill, such as the electricity tax. Then the cheapest hours are picked by the total price, and the always on limit and the max. price limit are compared to a price close to the real cost.
- If you want the output on always when the energy price is zero or negative, enter your other-time transfer fee with the taxes and fees as the always on limit.
- The backup hours and the emergency state set the output when the prices or the time are not received, see [Operation after a power outage](#operation-after-a-power-outage). A new control has no backup hours.
- Do not control appliances whose power should not be cut during use, such as refrigerators and freezers, heat pumps and similar appliances.

## Add-ons and user scripts

The script can be developed further with your own code. An add-on version is a complete script: the main script and the code of the add-on have been combined into one file in the build. So only one script is installed on the device, the selected add-on version from the `dist/addons/` folder instead of the main script. The examples below are ready to use. The last two in the table, `priceshift-kvs-config.js` and `priceshift-kvs-transfer-fees.js`, are exceptions: they are separate helper scripts in the `dist/tools/` folder, and they are installed beside the main script.

| Script | Description |
| --- | --- |
| [`priceshift-open-meteo-api.js`](../dist/addons/priceshift-open-meteo-api.js) | Fetches the coldest temperature of the day from the Open-Meteo service and changes the number of the cheapest hours by it, and with the hourly average price also the control minutes. The service needs no credentials. If no forecast is received, the latest forecast is used for at most two days and after that the set hours. The limit is the setting `FORECAST_MAX_AGE_DAYS`. The request is retried every 10 minutes. |
| [`priceshift-addon-temperature-hours.js`](../dist/addons/priceshift-addon-temperature-hours.js) | Changes the number of the cheapest hours, and with the hourly average price also the control minutes, by the temperature measured by the Shelly Plus Add-on |
| [`priceshift-addon-temperature.js`](../dist/addons/priceshift-addon-temperature.js) | Overrides the control when needed by the temperature measured by the Shelly Plus Add-on |
| [`priceshift-ht-sensor-temperature.js`](../dist/addons/priceshift-ht-sensor-temperature.js) | Changes the number of the cheapest hours, and with the hourly average price also the control minutes, by the temperature sent by a Shelly H&T. A temperature older than 12 hours is not used. |
| [`priceshift-schedule.js`](../dist/addons/priceshift-schedule.js) | Times when the control set in the settings is overridden (new in version 11).<br>A rule has the days of the week, the hours (also over midnight) and what is done to the output:<br>- **off** or **on** for the whole rule<br>- **off** or **on** only when the rule starts, after that the output is not touched and it can be controlled elsewhere<br>- **not touched** (`-1`): the output can be controlled elsewhere, e.g. by home automation<br><br>A temporary manual override works always. For example the output off on Sundays, or every night 22–06 the price control not in use (`-1`). The rules are set at the start of the script, see [docs/addons.md](addons.md#ready-add-on-priceshift-schedulejs). |
| [`priceshift-1-instance-no-history.js`](../dist/addons/priceshift-1-instance-no-history.js) | One control without history. **Not recommended:** use the normal script and select in the settings Number of controls 1 and History length 0. It uses the same amount of memory or less, the result is the same and the numbers can be changed later. When updating from version 3.x, these two settings must be changed by yourself. Not in the library: install the main script and select the settings as above. Included only for compatibility. |
| [`priceshift-kvs-config.js`](../dist/tools/priceshift-kvs-config.js) | A separate script installed beside the main script, with which the PriceShift settings can be changed when the settings page can't be used, for example remotely with the Shelly app. See [Changing the settings with a script (remotely)](#changing-the-settings-with-a-script-remotely) |
| [`priceshift-kvs-transfer-fees.js`](../dist/tools/priceshift-kvs-transfer-fees.js) | A separate script installed beside the main script, with which transfer fees and day fee times that differ from the settings page options are set (new in version 11). See [Transfer fees with the script](#transfer-fees-with-the-script) |

The source code of the add-ons is in the folder `src/after-build/`. Developing and testing an add-on is described in the file [test/README.md](../test/README.md) (in Finnish).

### Hook functions

The script calls the following functions in different situations, if they are defined. See examples of their use in the scripts above.

<small>

| Function | Definition | Parameters | Description |
| --- | --- | --- | --- |
| `USER_CONFIG` | `USER_CONFIG(inst: number, initialized: boolean) => void` | `inst` = number of the control (`0`-`3`), `-1` when the common settings have been read<br>`initialized` = the settings have changed | Called when the settings have changed or right before the logic is run. The settings can be overwritten inside the function. |
| `USER_OVERRIDE` | `USER_OVERRIDE(inst: number, cmd: boolean, callback: function(boolean)) => void` | `inst` = number of the control (`0`-`3`)<br>`cmd` = command given by the logic<br>`callback` = callback | Called when the control logic has been run. The output of the script can still be overwritten here. The function `callback()` **must** be called with the wanted value of the command. The value `null` asks to run the logic again. The value `-1` skips the run: the output is not touched and no history row is added, and the logic is run next time at the normal pace. |
| `USER_LOOP` | `USER_LOOP() => void` | | Called in the timer loop of the program if there is nothing else to do (every 10 s). The function **must** write `loopRunning = false` when done. |

</small>

Notes when making your own add-on:

* The settings (`_.c`) and the status data such as `_.s.p[0].now`, `avg`, `low` and `high` are available as in the original version. The available data, the status codes and the fields of the manual override are listed in [docs/addons.md](addons.md).
* The prices (`_.p`) and the history (`_.h`) are packed strings, not arrays. The prices are available with the function `calcPrices`. See [docs/vertailu-3.4.0.md](vertailu-3.4.0.md) (in Finnish).
* From the main script, only `_`, `CNST`, `loopRunning` and `calcPrices` can be used by name. The names of the other functions and variables at the top level are shortened to one or two characters in the build, so use at least three characters in the top-level names of your add-on.
* Do heavy calculation from a timer or from the function `USER_LOOP`, not inside the response handler of a `Shelly.call` call. In older (Gen 2) devices the call stack runs out quickly in response handlers, and the script stops.
* Make HTTP requests and other slow requests in the function `USER_LOOP`, not in `USER_OVERRIDE`. `USER_LOOP` is called when the logic has already been run, so the HTTP response is not in memory at the same time as the logic, and the control does not wait for the network. See [Slow data: fetch in `USER_LOOP`, decide in `USER_OVERRIDE`](addons.md#slow-data-fetch-in-user_loop-decide-in-user_override).

### Changing the settings with a script (remotely)

The settings can also be changed without the settings page, for example remotely with the Shelly app. There are two separate scripts for this, installed beside the main script:

- [`priceshift-kvs-config.js`](../dist/tools/priceshift-kvs-config.js): the common settings and the settings of one control
- [`priceshift-kvs-transfer-fees.js`](../dist/tools/priceshift-kvs-transfer-fees.js): transfer fees and day fee times that differ from the settings page options (new in version 11)

1. Install the script as a script of its own **beside** the main script (keep the main script running as before). The main script must have started at least once, so that the settings exist.
2. Change the settings at the start of the script (see below).
3. Save the script with the floppy disk icon (in older firmware **Save**) and start it by pressing **Run** (in older firmware **Start**). The script stops by itself, and its log tells what was changed.

The changes take effect at once. If the main script is not script number 1, change the number in the variable `MAIN_SCRIPT_NUMBER` at the start of the script (before version 11 `MAIN_SRIPT_NUMBER`), otherwise the changes take effect only when the main script restarts. The settings are saved in the memory of the device, so they are kept when the main script is updated and work with all add-on versions.

#### Common and control settings with the script

Take into use the settings you want to change (remove `//` from the start of the line) and change the value. The other settings stay as they are. The control settings apply to the control whose number is in the variable `CONTROL` (1-4). The output and name lists are replaced completely by the given list.

#### Transfer fees with the script

Select the tariff in the variable `TARIFF` and give the fees in the variables `DAY_FEE` and `NIGHT_FEE` (c/kWh, `null` = the current fee is kept). The script changes only the settings of the transfer fees, and if no tariff is selected, it changes nothing.

| `TARIFF` | The day fee applies (otherwise the other-time fee) |
| --- | --- |
| `1` | every day 06-22 |
| `2` | every day 07-22 (Finnish aikasiirto) |
| `3` | Mon-Fri 06-22, the other-time fee at the weekend |
| `4` | Mon-Fri 07-22, the other-time fee at the weekend |
| `5` | Mon-Fri 07-23, the other-time fee at the weekend |
| `6` | Mon-Fri 07-23 in winter time and 08-24 in summer time, the other-time fee at the weekend |
| `7` | in the winter season 1 Nov - 31 Mar Mon-Fri 06-22 |
| `8` | in the winter season 1 Nov - 31 Mar Mon-Sat 07-22 (Finnish kausisiirto) |
| `99` | own values in `CUSTOM`: days from Monday to Sunday, hours, hours in winter time and season |

Single rate (the same fee all the time, Finnish yleissiirto): select `2` and give the same fee to both.

The settings page shows the days and times after the fees. If they don't match the options of the page, the selection shows **Other (remote setting)**. Public holidays are not taken into account.

**Hours in winter time:** if the network company keeps the hours of the day fee in winter time also in summer (tariff `6`, or `winterTime: 1` in the own values), the day fee is one hour later in the clock in summer time, for example 07-23 in winter and 08-24 in summer.

**Fees of the other days:** for the days on which the day fee does not apply, such as the weekend, own fees can be given in the variables `OTHER_DAYS_DAY_FEE` and `OTHER_DAYS_NIGHT_FEE` (c/kWh). They apply at the same hours and in the same season as the day and other-time fee. `null` = not in use, then the other days have the other-time fee all day. The script sets them on every run, so give them always when they are in use. When they are set, the transfer fees are not edited on the settings page: the selection and the fee fields are locked, and all transfer fees are changed with the script. The fees of the other days are taken out of use by giving `null` to both.

**The days of the season** are written day first in quotes, for example `seasonStart: '1.11.'` and `seasonEnd: '31.3.'`. The season can continue over the turn of the year.

The own names of these settings in the main script (e.g. in the KVS key `priceshift`, see [Where are the settings saved?](#where-are-the-settings-saved)) are `tt` (season), `ss` and `se` (days of the season), `ds` and `de` (hours), `wd` (days as bits: Monday 2, Tuesday 4, Wednesday 8, Thursday 16, Friday 32, Saturday 64, Sunday 1, hours in winter time 128) and `dw` and `nw` (fees of the other days, `null` = not in use).


## HTTP interface

The user interface uses the script's own HTTP interface, and an external system, for example home automation, can send the same requests. The address is the same as that of the user interface, and the type of the request is given with the parameter `r`:

```
http://<address of the device>/script/<number of the script>?r=<request>&i=<control>
```

The parameter `i` is the number of the control starting from zero: control #1 is `0`, control #2 is `1`, control #3 is `2` and control #4 is `3`.

When the script is running the logic or fetching prices, it answers with the code `503`. Then send the request again after a moment. The exception is reloading the settings with `r=r`, which is always accepted and handled when the script is free.

Avoid repeated requests. The memory and the performance of the device are limited, so don't read the status (`r=s`) all the time from an external automation. If you don't need the prices of the whole day, add `&p=0` to the request, which makes the answer lighter (see [Reading the status](#reading-the-status-rs)). The price and the state of the output are shown in the user interface of the script, and the state of the output also in the device's own interface.

If a password has been set for the device, each request needs digest authentication with the user name `admin`. For example with curl:

```
curl --digest -u admin "http://<address of the device>/script/1?r=s&i=0"
```

### Manual override (`r=f`)

Keeps the control in the wanted state for a set time regardless of the price, like the [manual override](#manual-override) of the settings page. Suits temporary or often repeated control: nothing is saved in the permanent KVS memory of the device.

| Parameter | Description |
| --- | --- |
| `mi` | Duration in minutes from now. `0` cancels the override in effect. |
| `c` | `1` = output on, `0` = output off |

Examples (control #1, script number 1):

```
On for an hour:           /script/1?r=f&i=0&mi=60&c=1
Off for two hours:        /script/1?r=f&i=0&mi=120&c=0
Cancel:                   /script/1?r=f&i=0&mi=0&c=0
```

* A successful request returns the code `204` without content, and the output follows in a couple of seconds. The code `204` comes also if the request did nothing (for example the number of the control is wrong), so check the status with the request `r=s` (`si.fCmdTs`) when needed.
* The device counts the end time from its own clock, so the clock of the sender does not matter.
* `c` is the state of the control before a possible inversion: if **Inverted** is checked, `c=1` switches the output off.
* A new request replaces the override in effect. The duration can be made longer or shorter this way: `mi` is always the duration from the moment of the request, not an addition to the remaining time. When the direction stays the same, the output is not interrupted in between.
* The override does not survive a restart of the script.
* An invalid `mi` (not a number or negative) is ignored.

**The earlier way still works.** In the original version the duration was given as the end time with the parameter `ts` (Unix timestamp in seconds, `0` cancels), for example `/script/1?r=f&i=0&ts=1791665827&c=1`. It is kept for compatibility, so old requests don't need to be changed. If the request has both `mi` and `ts`, the value `mi` is used. The parameter `mi` is new in version 10.

### Changing the settings (`r=w`)

Changes the saved settings of a control with named parameters and takes the changed settings into use, like Save on the settings page. New compared to version 3.4.0.

With the request, you can change the settings that make sense to adjust by the situation from an external system. Other settings are made on the settings page.

| Parameter | Setting | Value |
| --- | --- | --- |
| `en` | Enabled | `1` = enabled, `0` = not enabled |
| `o` | Shelly outputs | Numbers of the outputs separated by commas, at most four (e.g. `0` or `0,1`). Virtual switch `boolean:n` = 6000 + n (e.g. `6200`), 7000 and higher are not allowed. An empty value removes all outputs |
| `f` | Override hours | 24 characters, one for each hour 00-23: `1` = on, `0` = off, `-` = no override |
| `m2.c` | Hour count (cheapest hours) | Number 0-24, also decimals (e.g. `1.5`) |
| `m2.c2` | Hour count 2 (second custom period) | Number 0-24, also decimals |
| `m1.l` | Price limit | Number from -99999.99 to 99999.99 or `avg` |
| `m2.l` | Always on limit | Number from -99999.99 to 99999.99 or `avg` |
| `m2.m` | Max. price limit | Number from -99999.99 to 99999.99 or `avg` |
| `m0.c` | State of the manual mode, see [Manual](#manual) | `1` = on, `0` = off |

```
Six cheapest hours:                    /script/1?r=w&i=0&m2.c=6
Outputs 0 and 1 to the control:        /script/1?r=w&i=0&o=0,1
Control not enabled:                   /script/1?r=w&i=0&en=0
Hours 17 and 18 always on:             /script/1?r=w&i=0&f=-----------------11-----
Override hours off:                    /script/1?r=w&i=0&f=------------------------
Several at once:                       /script/1?r=w&i=0&m2.c=4&m2.m=25
Manual mode on:                        /script/1?r=w&i=0&m0.c=1
Manual mode off:                       /script/1?r=w&i=0&m0.c=0
```

* A successful request returns the code `204` without content. The settings take effect within a few seconds, and the control is run at once with the new settings.
* If the number of the control or even one value is invalid, a parameter is unknown or there are no parameters to change, the request returns the code `400` and nothing is saved.
* One request can have several parameters. They are saved at once.
* If the values are already the same, nothing is written. So repeating the same request is harmless.
* An hour count longer than the period means all hours of the period.
* **The mode is not changed.** The state of the manual mode (`m0.c`) affects the output only when **Manual** has been selected as the mode of the control in the settings. In the same way, the hour counts and the price limits have an effect only in their own mode. The value is still always saved.
* The values use only characters that pass in an address as such (numbers, dot, minus sign and comma). The comma is also accepted as `%2C`.
* Each change writes to the permanent KVS memory of the device, which withstands a limited number of writes. For frequent switching (for example every few minutes) use the [manual override](#manual-override-rf), which does not write anything to the permanent memory.
* The price limits are given in the [currency](#currency) selected in the settings, as on the settings page.
* If the settings page is open when the settings are changed with a request, the fields of the page still show the old values. Saving from the page would write them back, so reload the page first.

### Reading the status (`r=s`)

Returns the state, the settings and the prices of the control in JSON format. If the control (`&i=0`...) is not given or it does not exist, the answer has only `s` and `c`. The controls are numbered from zero, so for example with two controls `i=2` returns only `s` and `c`.

If you don't need the prices of the whole day, add `&p=0` (new in version 11): the field `p` is then empty (`["", ""]`), and the answer is lighter for the device. The structure of the answer stays the same, and the current price and the summary of the day are in the field `s.p`.

The prices and the transfer fees and price limits of the settings are always in euros in the answer, whatever the selected [currency](#currency). Multiply them by the rate `s.fx` to get them in the selected currency.

The most useful fields:

| Field | Content |
| --- | --- |
| `si.cmd` | State of the output now (`1` = on, `0` = off) |
| `si.st` | Reason for the state as a number: 0 starting (waiting for the time), 1 manual mode, 2 price below limit, 3 price over limit, 4 not among cheapest, 5 among cheapest, 6 below always on limit, 7 backup hours, 8 emergency control, 9 manual override, 10 override hour, 11 over max. price limit, 12 user script, 13 control minutes used |
| `si.fCmdTs`, `si.fCmd` | End time of the manual override in effect (0 = no override) and its state |
| `si.chkTs` | When the control was last checked |
| `si.oe` | An output not found in the device, or `-1` = outputs OK (new compared to version 3.4.0) |
| `s.v` | Version of the script, for example `11.1.0`. The prices and the history are packed (see [docs/unpack.md](unpack.md)), in version 3.x arrays. |
| `s.p[0].st`, `s.p[0].sl` | Start time of the prices of the day (Unix timestamp) and the length of one price in seconds (900 = 15 min), needed for unpacking the packed prices `p` |
| `s.p[0].now`, `avg`, `low`, `high` | Electricity price now and the average, lowest and highest price of the day (c/kWh, VAT and transfer fee included). The values are hourly averages also with the 15 and 30-minute resolutions. `s.p[1]` is tomorrow. |
| `s.upTs` | Start time of the script (Unix timestamp, set when the device has got the time) |
| `s.errCnt` | Retry counter of the price request: successive failed requests. Reset by a successful request and when the day changes |
| `s.errTot`, `s.errT0` | Number of failed price requests since the start and the time of the first error |
| `s.errT1`, `s.errTs`, `s.errN` | Time of the first and the last error of the latest outage and the number of errors |
| `s.fB`, `s.fH` | Length of the answer of the latest price request (in base64 characters) and the length of the HTTP headers (in characters) |
| `s.pe` | `1` = the price source, price area or proxy address in the settings is not valid, and no prices are fetched (new in version 11) |
| `s.ed` | `1` = Energy-Charts tells in its answer that the interface will be discontinued (`deprecated`), see [Energy-Charts](#energy-charts) (new in version 11) |
| `s.ps` | Price source and area told by your own price proxy, e.g. `Nord Pool SE3` (new in version 11) |
| `s.pd` | Clock of your own price proxy minus the clock of the device in seconds, from the latest packed answer of the proxy (`0` = not known, new in version 11) |
| `s.tr` | Result of the check of the proxy address (`r=t`): `0` no check, `-1` running, number = number of prices, text = error (new in version 11) |
| `s.fx` | Exchange rate of the currency: how many units of the selected currency one euro is. `1` = euro, `0` = the rate is not known yet, see [Currency](#currency) (new in version 11.1.0) |
| `s.fPk`, `s.fPkTs`, `s.fPkH` | Highest memory peak of the script (in bytes) raised by a price request, the time of that request and the length of its headers. Tells whether the peak comes from the price data or from long headers |
| `t` | Time of the device (Unix timestamp) |
| `m` | Memory of the script in bytes: in use at rest, peak and the memory available to the script. Other running scripts on the device make the last one smaller |
| `c`, `ci` | Common settings and the settings of the control, see [Where are the settings saved?](#where-are-the-settings-saved) The selected currency is in the field `c.cur` as a code, for example `EUR` or `SEK` (new in version 11.1.0) |
| `p` | Prices of today and tomorrow packed (base64), empty with the request `&p=0`. Ready functions for unpacking to the format of version 3.4.0: [docs/unpack.md](unpack.md) |

### Other requests

| Request | Description |
| --- | --- |
| `r=h` | History of the control packed (base64). Function for unpacking to the format of version 3.4.0: [docs/unpack.md](unpack.md) |
| `r=c` | Settings of the control (`&i=0`...), or the common settings if no control is given |
| `r=r` | Reads the settings again from the memory of the device (used when the settings have been changed directly in the KVS memory). The keys and the format are described in the section [Where are the settings saved?](#where-are-the-settings-saved) |
| `r=t&u=<address>` | Checks the address of your own price proxy: the device fetches today's prices from the address, and the result comes to the status field `s.tr`. The address is given as the last parameter as such. The key of the proxy can be given before the address with the parameter `k=<key>`, otherwise the saved key is used. Answer `204`, or `400` if the address is not valid. The settings and the prices don't change. New in version 11, see [Own price source (proxy)](#own-price-source-proxy) |
| `fields=px&f=p&start=<start>&end=<end>` | The prices of the day packed for another device, in the same format as the price proxy (`text/plain`). The day is the date of the start in the time zone of this device (today or tomorrow). Answer `503` and `Retry-After` if there are no prices yet. New in version 11, see [Another Shelly as the price source](#another-shelly-as-the-price-source) |
| `info` | Information for feedback or a bug report as text (`text/plain`), to be copied as such: version, device model and firmware, price source (from your own proxy its kind and the source it told), number of controls, memory readings in bytes, uptimes in seconds, time zone and whether the clock is set. On the memory line `r` is the memory at rest, `p` the peak, `m` the memory available to the script and `t` the total script memory of the device. Other running scripts make `m` smaller. `t` is `-` if the firmware does not tell it. On the fetch line `p` is the memory peak of the price request and `h` the length of the response headers. No addresses, names or identifiers of the device. Address e.g. `http://192.168.1.50/script/1?info`. New in version 11 |

The old behavior of the interface has been kept: the requests and fields of version 3.4.0 work as before, and the new features have been added as new parameters and fields. The one exception is the format of the prices (`p`) and the history (`r=h`), which changed to packed, because the 15-minute prices would not otherwise have fit into the memory of the device. For an external program there are ready functions that unpack them to the format of version 3.4.0: [docs/unpack.md](unpack.md). See also [CHANGELOG.md](../CHANGELOG.md), version 10.0.0, section "Notes on updating".

## Questions and answers

### What if my network tariff has more than two prices?

There are two transfer fees, the day fee and the other-time fee, and the other days, such as the weekend, can have their own day and other-time fees. Tariffs with, for example, three price levels on the same day or different prices in the morning, during the day and in the evening are not supported yet. You can tell about the need in the [feedback](../README.md#feedback) or in the [issue list of PriceShift](https://github.com/mattik-gh/priceshift-for-shelly/issues).

The control is still useful in most cases. In the selection of the cheapest hours, the order of the prices matters, not the exact price: the transfer fee affects the selection only by the difference it has between the hours. When the expensive and the cheap hours are roughly right, the control avoids the expensive hours, even if the total price shown on the status page is not exact.

Examples of approximate settings:
- **Three levels, the whole weekend cheapest:** Mon-Fri as the days and the time of the two more expensive levels as the day hours, their average as the day fee and the cheapest level as the other-time fee. If the price of the weekend differs from the weekday night, it can be given as the fees of the other days.
- **A short expensive peak, for example in the evening, and two cheaper levels:** the hours of the peak as the day hours, the price of the peak as the day fee and the average of the other levels as the other-time fee.

The days and times are set with the [transfer fee script](#transfer-fees-with-the-script) (own values, `TARIFF` 99). With the price limit, the limit is compared to the total price, so an approximate transfer fee moves the point where the control switches. Set the limit by the total price shown on the status page.

### How reliable is the script?

The goal is that the script is as reliable as possible and can be left running and forgotten.

The previous version 10 has been in real use on a Shelly Pro 2 since 8 October 2026, and PriceShift during the whole development on the test devices Shelly Pro 2 gen2, Outdoor Plug S gen3 and Shelly 1 gen4, and in the late development Shelly The Pill. The change to winter time on 25 October was included both in the real use and in the one-week continuous run of the test devices. During the runs, the devices have recovered from power outages, the day has changed and the prices of tomorrow have been fetched without errors.

The operation has been verified with automatic tests in the simulator and with the device test on four devices, see [test/README.md](../test/README.md) (in Finnish).

### Why are the memory readings on firmware 2.2.0 and newer so high, and why do they vary so much?

In firmware 2.2.0, Shelly changed how the memory of scripts is cleaned up, to improve performance: memory no longer in use is released only when memory is needed. Shelly has confirmed the change as permanent. That is why the memory readings in the footer of the status page grow over time to almost the whole script memory and drop when the memory is cleaned up. This does not affect the operation, as the script gets as much memory as before. The readings can't be used to estimate whether the memory is enough, though. More details: [Memory usage](#memory-usage).

### How do I get the control state into Home Assistant?

The Shelly integration of Home Assistant brings the relays to Home Assistant automatically, so the state of the control is shown there without additional settings. The state of the relay is also the most reliable information: it tells whether the output is really on, whether it was switched by the script, the Shelly app or something else. It is also a good starting point for automations.

So nothing else is needed in Home Assistant besides the Shelly integration: the Shelly does the control and the Shelly integration tells its state.

**Virtual switch** (new in version 11) is meant for situations where the control does not switch a physical relay. If PriceShift is already in use, its familiar price logic can be used also in the automations of Home Assistant: Home Assistant does the actual control by the state of the virtual switch. For example, beside the relay control there can be another control with its own rules that switches only a virtual switch, and Home Assistant can change the temperature of an air source heat pump by it or do another automation. In the same way, the price logic can be used in a device that has no relays at all, such as the Shelly The Pill without an add-on. Such automations are completely built by the user. The script was not made primarily for this use, but it can be done like this:

1. Create a virtual boolean component in the Shelly WebUI (Components → Add → Boolean) and select **Label** as its view.
2. Add it to the outputs of the control with the number 6000 + the number of the component, e.g. `boolean:200` → `6200` (see [Shelly outputs](#general)).
3. The Shelly integration brings the component to Home Assistant only as a read-only state (`binary_sensor`).

The script controls the switch like a relay. If the state of the switch is changed from elsewhere, with the setting "Write outputs: Always" the script returns it at the next check. When the device restarts, the state of the switch is reset, and the script sets it again after it has started.

### How does a negative electricity price affect the control?

The control uses the prices as such, also negative ones. VAT is not added to a negative energy price, but the transfer fee is always added. So the hours with a negative price are the cheapest, and the control picks them first.

The control works right regardless of the electricity contract:
- **The electricity company credits the negative price:** the most negative hours are really the cheapest.
- **The electricity company counts the negative price as zero:** these hours cost the same as hours with a zero price (transfer and margin), so the choice is never worse.

The table shows the price as such. The chart shows a negative energy price as zero.

### Why is the device name shown as "Shelly"?

![Device name not set](../img/device-name.en.png)

The device has not been given a name in the Shelly WebUI. You can set the name in `Settings` -> `Device name`.

It is good to set the name especially if you have several Shelly devices. The name is shown on the status page and in the title of the browser tab, so the devices are easy to tell apart.

Note that by default the name field shows the model of the device. It is only the default text of the field, and PriceShift does not see it as a name.

### How do I make the script work with the Switch Add-On?

The original version has been tested with Shelly Pro3EM + Switch Add-on.

When you have installed the add-on, you see the number of the output in the Shelly WebUI. In the example below, the number of the output is `100`.

![Number of the add-on output in the Shelly WebUI](../img/addon-output.png)

Change `Shelly outputs` in the settings of the script to that value, and the control works.

### When are the prices of the next day fetched?

The prices of the next day are fetched from Elering and from your own proxy by 15:05. From Energy-Charts they are fetched at 15:00-16:00 at the device's own time (for example 15:32) and checked once more at 22:50-23:50, see [Energy-Charts](#energy-charts).

The delay is device-specific and calculated from the MAC address of the device, so the devices of the same site don't fetch the prices at the same moment, and the request does not hit the full hour, when version 3.x and other programs fetch prices. The same delay applies to the backup request made when the day changes. The interface of Elering is sometimes unreachable for a moment right after midnight. The prices of the next day are then already in use, so the delay has no effect on the control. Today's prices are fetched at once when the script starts and when the price source, the area or the address of your own proxy is changed. Tomorrow's prices are fetched at the normal time, or at once if it has already passed. With Energy-Charts the requests after the start wait for the device-specific delay: today's prices 0-2 minutes and tomorrow's prices 2-4 minutes. Changing other settings does not cause a new price request.

### Where are the settings saved?

The settings are saved in the KVS memory of the Shelly (Advanced -> KVS): the common settings in the key `priceshift` and the settings of the controls in the keys `priceshift-1`, `priceshift-2`, `priceshift-3` and `priceshift-4`.

The settings are a list of values in a fixed order, without the names of the settings. The first value of the list is the version of the format (`1`), and texts are written with single quotes:

```
priceshift:     [1,'fi',25.5,7.45,5.68,['Varaaja','-','-'],1,24,0,1101,331,7,22,0,127,null,null,'']
priceshift-1:   [1,1,2,[0],[0],[-2,4,-999,0,999,0,24,0,6,1,0],30,1,[0],0,0,0,60,0,2]
```

| Key | Order of the values (names of the settings as in the main script, see the [settings script](../dist/tools/priceshift-kvs-config.js) and [transfer fees with the script](#transfer-fees-with-the-script)) |
| --- | --- |
| `priceshift` | version, `g`, `vat`, `day`, `night`, `names`, `cnt`, `hist`, `tt`, `ss`, `se`, `ds`, `de`, `th`, `wd`, `dw`, `nw`, `cur` (new in version 11: `th` colors 0 = green, 1 = dark, 2 = automatic, 3 = light, 4 = sand, `wd` days of the week of the day fee, `dw` and `nw` fees of the other days). `cur` is the code of the [currency](#currency), for example `EUR` or `SEK` (new in version 11.1.0). The transfer fees are saved in the selected currency |
| `priceshift-1`... | version, `en`, `mode`, [`m0.c`], [`m1.l`], [`m2.p`, `c`, `l`, `s`, `m`, `ps`, `pe`, `ps2`, `pe2`, `c2`, `s2`], `b`, `e`, `o`, `f`, `fc`, `i`, `m`, `oc`, `q` |
| `priceshift-ext` | version, address of your own price proxy (new in version 11, the KVS key exists only if an address has been saved), e.g. `[1,'http://192.168.1.50/script/1/prices','abcd-efgh-ijkm']`, the key of the proxy as the third value. With a currency other than the euro, the fourth and fifth values are the [fallback rate](#currency) and its currency (new in version 11.1.0), e.g. `[1,'','',11.2745,'SEK']`, and the key then exists also without a proxy address |

The format is compact, because the Shelly allows 253 bytes for one value and counts each double quote `"` as two. With the names of the settings as JSON text, the settings of a control did not always fit (for example with override hours in the evening). As a list, even the longest settings are about half of the limit. If a name has a double or a single quote, they are shown the other way round in the memory.

You can also edit the settings in the Shelly WebUI, but it is easier on the settings page or with the [settings script](#changing-the-settings-with-a-script-remotely). Settings edited by hand take effect when the script is restarted or the request `r=r` is sent to it (see [HTTP interface](#http-interface)). A value missing from the end of the list gets its default value.

If a setting edited by hand is invalid (for example a broken list), the script continues with the earlier settings or the defaults and does not stop.

**The settings of shelly-porssisahko 10.0.0** are in the keys `porssisahko`, `porssisahko-1`, `porssisahko-2` and `porssisahko-3` (same format). In the update they are moved to the keys of PriceShift: a valid old key is deleted, and the settings are saved to the new key. An invalid old value is left as it is, and that control starts with the default settings.

**The settings of version 3.x** are in the keys `porssi`, `porssi-1`, `porssi-2` and `porssi-3`. They are read once in the update (if there are no settings of 10.0.0), and the settings of PriceShift are made by them. After that, the settings of version 3.x are not used or written anymore, and they are never deleted.

The KVS page of the Shelly WebUI (Advanced → KVS) in a device updated from version 3.x: the keys `porssi...` of version 3.x and the keys `priceshift...` of PriceShift side by side.

![KVS page of the Shelly: keys porssi, porssi-1..3, priceshift, priceshift-1..3 and priceshift-ext](../img/kvs.png)

The prices and the history are only in the working memory of the device, and they don't survive a restart of the script or a power outage.

### Why is the history so short?

The history length is a setting (see [Common settings](#common-settings)), by default 24 rows. The rows are shared equally between the enabled controls, for example 24 rows and three controls means eight rows for each.

The length can be raised up to 96 rows. One row uses about six bytes of memory.

### Why does the history have a row with the time 00.00.0000 00:00?

The row was written right after the start of the device, before the device had got the time from the network. This typically happens after a power outage.

### What happens when the clocks change to summer or winter time?

The control works also on the days of the clock change, and the borders of the periods and the borders of the day fee follow the clock time, also in the night hours before the change. The script recognizes the day of the clock change by the number of hours (23 or 25) and calculates the moment of the change by the rule of the EU (01:00 UTC). So the device must be in a time zone that follows the summer time of the EU, as all the price areas do.

## Technical information

### Overview

* The memory of the Shelly is small, so the script is written to save memory, and some solutions serve the minimization
* Older firmware, such as 1.3.2 of Gen 2, handles `let` and `const` variables declared inside a block like `var` variables. That is why the build step converts them to `var`
* The final script to install is the result of a "build process"
* The static files of the web server are compressed and base64-encoded
* The static files are referred to with a version (`?r=s.js&v=<hash>`), which the build calculates from the contents of the files. The browser keeps them in its cache (`Cache-Control: max-age, immutable`), the main page and the status are never stored (`no-store`). A new version is a new address, so an old file is not used after an update (new in version 11)
* The tab solution of the user interface is based on [this example](https://alvarotrigo.com/blog/html-css-tabs/)
* The main script is minimized. In the add-on versions the settings of the add-on are left readable, so that they can be edited in the script editor of the device, and the code part of the add-on is compacted
* Fetching the prices by the price source:
  * **Elering** (Finland, Estonia, Latvia and Lithuania): the prices are fetched from the [CSV interface](https://dashboard.elering.ee/assets/api-doc.html#/nps-controller/getPriceAsCSVUsingGET) to save memory, because the JSON of Elering takes too much memory.
  * **Energy-Charts** (European price areas): the prices are fetched as JSON. The answer is small, about 2 kB for a day, so the device can parse it directly. Note the request limit of Energy-Charts (see [Energy-Charts](#energy-charts)).
  * **Your own price proxy or another Shelly**: the prices come already packed, so the device does not need to parse the answer of the source itself (new in version 11, see [Own price source (proxy)](#own-price-source-proxy) and [Another Shelly as the price source](#another-shelly-as-the-price-source)).
* The prices and the history are kept in memory as packed strings
* The same script works in Gen 2, Gen 3 and Gen 4 devices. Heavy calculation is done only from the main loop,<br>
  because in Gen 2 devices the call stack is small inside response handlers
* In the source code, the changes made to the original version are marked with a comment starting with `v10:` or `v11:` (the version of the change during the development)

### Memory usage

The script memory of the Shelly is about 25 kilobytes, and it is common to all scripts of the device.

**Firmware 2.2.0 and newer:** in version 2.2.0, Shelly changed how the memory of scripts is cleaned up, to improve performance. Part of the memory released by the script is now cleaned up only when memory is needed, while version 2.0.3 cleaned it up at once. Shelly has confirmed that the change is intentional and permanent. That is why the memory readings grow practically up to the whole script memory, about 25 kB, before the memory is cleaned up, and they do not tell the real use. The numbers in the footer of the status page can't be used to judge whether the memory is enough. This does not affect the operation: in tests where memory was allocated until it ran out, the script got as much memory as with version 2.0.3. The numbers in this section have been measured with version 2.0.3. See also the [issue on GitHub](https://github.com/mattik-gh/priceshift-for-shelly/issues/3).

|  | Original 3.4.0 | PriceShift |
| --- | --- | --- |
| In use at rest, three controls | about 9.8 kB | about 9.1 kB |
| Peak when fetching prices, three controls | about 19.3 kB | about 20.1 kB |
| Peak when saving settings, three controls | about 21.0 kB | does not raise the peak |
| **Highest peak**, three controls | **about 21.0 kB** (saving settings) | **about 20.1 kB** (price request) |
| Highest peak at times (extra headers of Cloudflare) | about 23 kB | about 22 kB |
| **One control** (default of a new installation): **at rest / peak** | - (always three controls) | about 7.1-8.0 kB / 18.4-18.6 kB |
| Full history (72 rows) | about 6 kB | about 0.4 kB |

The original and PriceShift have been measured in the same conditions. A kilobyte (kB) here is 1000 bytes. The current values are shown in the footer of the status page. Detailed measurements: [docs/vertailu-3.4.0.md](vertailu-3.4.0.md) (in Finnish).

The higher peak at times comes from Cloudflare, in front of Elering, adding extra HTTP headers to some of the answers. The script can't affect it. The extra headers come to a random part of the answers with all Shelly models.

Evaluate whether the memory is enough by the peak at times. Between it and the limit of the script memory (about 25 kB) there is a margin for variation that can't be foreseen. With the prices of Elering the margin is:

| Controls | Margin |
| --- | --- |
| 1 | about 4.5 kB |
| 3 | about 3 kB |
| 4 | about 2.5 kB |

The addition of the peak at times (about 2 kB, the long headers of Cloudflare) is estimated.

The margin is meant for the variation of PriceShift's own memory use. Other scripts of the device use the same script memory, so every other script makes the margin smaller.

A lighter price request gives more margin. With the prices of Energy-Charts the margin is about 1.5 kB larger than with the prices of Elering in the table, and with the prices of your own price proxy or another Shelly the margin is about 5-7 kB, depending on the number of controls. When a proxy is used, the memory peak comes from loading the user interface, not from the price request (see below). The footer of the status page shows how much script memory is available on the device at most. If it is less than about 25 kB, use a lighter price request, especially with several controls. Otherwise a lighter price request is not needed.

You can affect the memory usage with these:

* **Number of controls:** about 0.7 kilobytes per control, even if the control is not enabled ([Common settings](#common-settings))
* **History length:** about 6 bytes per row, so 96 rows use about 0.6 kilobytes ([Common settings](#common-settings))
* **Add-on version:** about 0.6-0.7 kilobytes more than the normal script
* **Other scripts of the device:** they use the same memory

**Own price proxy**: the peak of the price request is much lower, about 10 kB (with the prices of Elering about 18.4 kB), because the packed answer of the proxy does not need to be parsed. Then the highest peak comes from the first load of the user interface, about 17.6 kB: the device unpacks the files of the page into memory when it sends them. The browser saves the files in its cache, so this happens only on the first load in each browser and after an update of the script. The "peak" in the footer of the status page is the highest value since the start of the script, whether it came from a price request or from a page load.

## Other documents

- [README](../README.md): installation, updating, getting started and the most common questions
- [CHANGELOG.md](../CHANGELOG.md): changes by version
- [Price proxy](../proxy/README.md): your own price source on a Shelly, with Node.js or as a Home Assistant add-on
- [Add-on data](addons.md): the data available to add-ons, status codes and examples
- [Unpacking the prices and history](unpack.md): unpacking functions for an external program
- [Comparison with version 3.4.0](vertailu-3.4.0.md): technical comparison with the original, in Finnish
- [Testing](../test/README.md): building the script, simulator, tests and device tests, in Finnish

Feedback can be given with the [survey in the README](../README.md#feedback), and faults can be reported to the [issue list](https://github.com/mattik-gh/priceshift-for-shelly/issues). License and disclaimer: see the [README](../README.md#license-and-disclaimer).
