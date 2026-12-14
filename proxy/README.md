# Own price source (proxy)

New in version 11. Part of [PriceShift](../README.md) ([@mattik-gh](https://github.com/mattik-gh)).

Suomeksi: [README.fi.md](README.fi.md)

**What the proxy is for.** The proxy gets the prices from the source, keeps them in its cache, and passes them on to your own devices. It is needed when the prices are wanted from a source that the main script does not fetch directly (Nord Pool or ENTSO-E), or when several devices use the same prices: the proxy gets them from the source once for all, so for example the request limit of Energy-Charts does not limit the number of devices, and the price request of the main script gets lighter. There are three ready proxies: the Nord Pool and Energy-Charts ones run on a Shelly or on Node.js, the ENTSO-E one on Node.js. Choosing the price source and the environment for the whole solution: the manual, [Price sources](../docs/manual.md#price-sources).

**For own use only, in your own closed network.** The proxy is not designed or tested for public use: the key mainly prevents accidental use, and the proxy has no protection against misuse or load. Don't open the port of the proxy to the internet, and don't offer it to others.

**The terms of the price sources do not allow sharing the prices publicly.** The [terms of use](https://www.nordpoolgroup.com/en/About-us/terms-and-conditions-for-useofwebsite/) of Nord Pool forbid redistribution without written permission. By the [terms of use](https://transparencyplatform.zendesk.com/hc/en-us/articles/40921911218961-Legal-Terms-and-Conditions) of ENTSO-E, the data that may be shared freely is listed separately, and the day-ahead prices are not on the list: the rights to them belong to the power exchanges. The prices of Energy-Charts are freely usable in some areas (CC BY 4.0), in the others for private and internal use only; the terms are told in every response of the interface.

The setting of the main script (Price source: **Own proxy** and the address of the proxy) is described in the manual, section [Own price source (proxy)](../docs/manual.md#own-price-source-proxy).

## Contents
- [Ready proxy scripts](#ready-proxy-scripts)
- [Supported areas](#supported-areas)
- [On a Shelly](#on-a-shelly)
- [On Node.js](#on-nodejs)
- [ENTSO-E](#entso-e)
- [Energy-Charts](#energy-charts)
- [Status and log](#status-and-log)
- [Prices for other applications](#prices-for-other-applications)
- [Load and memory](#load-and-memory)
- [Limitations](#limitations)
- [Interface (own proxy)](#interface-own-proxy)

## Ready proxy scripts

| File | Price source | Runs |
| --- | --- | --- |
| [proxy-nordpool.js](../dist/proxy/proxy-nordpool.js) | Nord Pool | on a Shelly or on Node.js |
| [proxy-entso.js](../dist/proxy/proxy-entso.js) | ENTSO-E Transparency Platform (official interface) | on Node.js only |
| [proxy-energycharts.js](../dist/proxy/proxy-energycharts.js) | Energy-Charts (Fraunhofer ISE, no registration, lightest) | on a Shelly or on Node.js |

For Node.js there is a ready package [priceshift-proxy.tar.gz](../dist/proxy/priceshift-proxy.tar.gz): the installer, the Node.js runtime and all the proxies, see [As a service on a Raspberry Pi or other Linux](#as-a-service-on-a-raspberry-pi-or-other-linux-installer).

All give the same day-ahead prices in the formats of the [interface](#interface-own-proxy): packed for the main script, and on Node.js also as JSON and CSV for other use (see [Prices for other applications](#prices-for-other-applications)). They work the same way, only the request and the parsing of the response differ.

The proxy gets today's prices at startup and tomorrow's at about 13:30-13:40 Central European time. The prices are kept in the memory of the proxy, and a request of the main script never causes a request to the source. If the prices of the requested day are not there yet, the answer is 503, and the header `Retry-After` tells when the proxy gets them itself (its own request time or the next try + 30 s). The main script waits for it without an error and writes one line to the log. A failed request is tried again after 1, 5 and then every 15 minutes. If the source answers 429 (too many requests) with the header `Retry-After`, the proxy waits that long, if it is longer (at most one hour), and writes the time of the next try to the log.

Tomorrow's prices are fetched from the source once more at 23:50 + a device-specific delay (local time of the area), so a possible late correction is taken into use before the day changes. The main script checks today's prices after midnight and gets the fresh time of the request. The kept prices are replaced only when the new ones are parsed and checked; if the check fails, the old prices stay in use and the check is not tried again. Late corrections are rare, so the check can also be turned off (setting `recheck: false`, on Node.js `--recheck false`); then tomorrow's prices are fetched only once in the afternoon.

On a Shelly the check is skipped if the memory peak of the script is already over 23 000 bytes: during the check the prices of three days are in memory instead of two, which raises the peak by about 0.8 kB. It is better to skip the check than to reach the memory limit, as the prices fetched in the afternoon are valid. A skipped check is shown as a negative `rfTs` in the status and in the console. On firmware 2.2.0 and newer the check is always done, unless it has been turned off with the setting `recheck: false`, because their memory readings do not tell the real use (new in version 11.1.0). The measured memory need of the proxy during the check fits in the device when the proxy is the only large script on it.

The response of ENTSO-E does not fit into the script memory of a Shelly. The request alone takes about 22 kB of the 25 kB script memory of the Shelly, where the request to Nord Pool takes about 17 kB. On a Shelly the ENTSO-E proxy stops with an error (`stop`: `Node.js only`) and makes no requests.

The settings of the Shelly proxy are at the start of the script (on Node.js they are given on the command line):

| Setting | Description | Default |
| --- | --- | --- |
| `area` | Code of the bidding zone, for example `SE3`, see [Supported areas](#supported-areas). The time zone comes from the area. | no default, required |
| `ep` | Last part of the address | `prices` |
| `recheck` | Check of tomorrow's prices before midnight (`true` = on, `false` = off), see above | `true` |
| `key` | Key of the proxy (`true` = on, `false` = no key, so anyone in the network can use the proxy), see [On a Shelly](#on-a-shelly) | `true` |

The supported areas are a fixed list in the script, and the time zone comes from the same list. Don't change the list: other areas may not work right (for example in the UK the price of the last hour of tomorrow is published only on the next day). Another area is shown as an error in the status (`stop`, for example `unknown area SE5`) and in the console, and then no prices are fetched. Correct the area and restart the script.

The area has no default, it is always set by you: prices of a wrong area would control wrongly without any error. Without an area the proxy fetches no prices, and the status shows `stop`: `area not set`. Set the area again also when you update the proxy script, as the new version is copied over the old one.

## Supported areas

| Code | Country / area | Time zone | Nord Pool | ENTSO-E | Energy-Charts | Note |
| --- | --- | --- | :---: | :---: | :---: | --- |
| **Nordic and Baltic countries** | | | | |  |
| `DK1` | Denmark, West (Jutland and Funen) | CET | ✔ | ✔ | ✔ |  |
| `DK2` | Denmark, East (Zealand) | CET | ✔ | ✔ | ✔ |  |
| `EE` | Estonia | EET | ✔ | ✔ | ✔ |  |
| `FI` | Finland | EET | ✔ | ✔ | ✔ |  |
| `LT` | Lithuania | EET | ✔ | ✔ | ✔ |  |
| `LV` | Latvia | EET | ✔ | ✔ | ✔ |  |
| `NO1` | Norway, East (Oslo) | CET | ✔ | ✔ | ✔ |  |
| `NO2` | Norway, Southwest (Kristiansand) | CET | ✔ | ✔ | ✔ |  |
| `NO3` | Norway, Central (Trondheim) | CET | ✔ | ✔ | ✔ |  |
| `NO4` | Norway, North (Tromsø) | CET | ✔ | ✔ | ✔ |  |
| `NO5` | Norway, West (Bergen) | CET | ✔ | ✔ | ✔ |  |
| `SE1` | Sweden, Luleå | CET | ✔ | ✔ | ✔ |  |
| `SE2` | Sweden, Sundsvall | CET | ✔ | ✔ | ✔ |  |
| `SE3` | Sweden, Stockholm | CET | ✔ | ✔ | ✔ |  |
| `SE4` | Sweden, Malmö | CET | ✔ | ✔ | ✔ |  |
| **Central Europe** | | | | |  |
| `AT` | Austria | CET | ✔ | ✔ | ✔ |  |
| `BE` | Belgium | CET | ✔ | ✔ | ✔ |  |
| `CH` | Switzerland | CET |  |  | ✔ |  |
| `CZ` | Czechia | CET |  | ✔ | ✔ |  |
| `DE-LU` | Germany and Luxembourg | CET | ✔ | ✔ | ✔ |  |
| `FR` | France | CET | ✔ | ✔ | ✔ |  |
| `HU` | Hungary | CET |  | ✔ | ✔ |  |
| `NL` | Netherlands | CET | ✔ | ✔ | ✔ |  |
| `PL` | Poland | CET | ✔ | ✔ | ✔ |  |
| `SI` | Slovenia | CET |  | ✔ | ✔ |  |
| `SK` | Slovakia | CET |  | ✔ | ✔ |  |
| **Southern Europe** | | | | |  |
| `BG` | Bulgaria | EET |  | ✔ | ✔ |  |
| `ES` | Spain | CET |  | ✔ | ✔ |  |
| `GR` | Greece | EET |  | ✔ | ✔ |  |
| `HR` | Croatia | CET |  | ✔ | ✔ |  |
| `IT-CALA` | Italy, Calabria | CET |  | ✔ | ✔ |  |
| `IT-CNOR` | Italy, Centre-North | CET |  | ✔ | ✔ |  |
| `IT-CSUD` | Italy, Centre-South | CET |  | ✔ | ✔ |  |
| `IT-NORD` | Italy, North | CET |  | ✔ | ✔ |  |
| `IT-SARD` | Italy, Sardinia | CET |  | ✔ | ✔ |  |
| `IT-SICI` | Italy, Sicily | CET |  | ✔ | ✔ |  |
| `IT-SUD` | Italy, South | CET |  | ✔ | ✔ |  |
| `ME` | Montenegro | CET |  | ✔ | ✔ | hourly prices ¹ |
| `MK` | North Macedonia | CET |  | ✔ |  | hourly prices ¹ |
| `RO` | Romania | EET |  | ✔ | ✔ |  |
| `RS` | Serbia | CET |  | ✔ | ✔ |  |

¹ The areas `ME` and `MK` have hourly prices only: select **Hourly average** as the price resolution of the control. If 15 or 30 minutes is selected, the main script still controls by the hour, and decimals of the hour count are rounded up to whole hours (for example 1.5 h = 2 hours).

CET = Central European time, EET = Eastern European time (both with summer time). The time zone comes from the code of the area. The API of Nord Pool gives the prices of 21 areas, ENTSO-E of 40 areas (not Switzerland, `CH`) and Energy-Charts of 40 areas (not North Macedonia, `MK`).

The UK, Ireland and Portugal are not supported, because the price of the last hour of their tomorrow is published only on the next day.

## On a Shelly

The Nord Pool or the Energy-Charts proxy can run on a Shelly ([proxy-nordpool.js](../dist/proxy/proxy-nordpool.js) or [proxy-energycharts.js](../dist/proxy/proxy-energycharts.js)). The Energy-Charts proxy is lighter, as the response of Energy-Charts is small, about 2 kB a day.

1. Install the script on its own Shelly like the main script: from the library the item **PriceShift | Price proxy: Nord Pool** or **PriceShift | Price proxy: Energy-Charts**, see [Installation](../README.md#installation).
2. Set the area at the start of the script, for example `area: "SE3"`, and start the script. Turn **Run on startup** on too.
3. At the first start the script creates the key of the proxy, and at every start it prints the address with the key to the console, for example `http://192.168.1.50/script/1/prices?k=<key>`. Copy it to the settings of the main script.

The format of the address is `http://<address of the proxy Shelly>/script/<number of the script>/prices?k=<key>`. The key is saved in the KVS key `priceshift-proxy-key`. To get a new key, delete the KVS key and restart the script.

The proxy recovers from a power cut by itself and fetches the prices again. If the proxy, such as a Shelly The Pill or a Raspberry Pi, has no backup power, it starts together with the main scripts after a power cut, and the main scripts get the prices about two minutes later: after three failed requests they wait before trying again. Until then the outputs follow the backup hours. So backup power is not required, but with it the prices are available as soon as the main scripts start.

The proxy does not fit into the same device with the main script or other larger scripts. The memory peak of the Nord Pool proxy is about 20-21.5 kB and of the Energy-Charts proxy about 13-14 kB, and the scripts share the same 25 kB of memory.

If there is no other Shelly device free for the proxy, the proxy can be installed for example on a Shelly The Pill. It is a small Shelly device with the same firmware, web UI and script support as the Shelly relays: the script is installed and updated the same way, and The Pill needs no more maintenance than other Shellys. Instead of a Shelly, the proxy can also run in any [Node.js](#on-nodejs) environment (version 18 or newer), for example on a Raspberry Pi. The ENTSO-E proxy runs on Node.js only.

The Nord Pool proxy has been tested on Pro 2 gen2, Outdoor Plug S gen3, The Pill (gen3) and Shelly 1 gen4, the Energy-Charts proxy on The Pill (gen3).

### Proxy Shelly with a password

When a password is set on the proxy Shelly (in the Shelly web UI *Settings → Authentication*), the device requires authentication also for the address of the proxy. Without credentials the main script gets the answer 401, and the check of the address on the settings page shows an error. The credentials can be given in the address, and the Shelly handles the authentication (digest) itself:

```
http://admin:<password>@192.168.1.50/script/1/prices
```

Notes:

- The address can be at most 64 characters, so about 15-20 characters are left for the password.
- The password is saved on the device of the main script as plain text, as part of the address, and it is shown on the settings page.
- When the connection is HTTP without TLS encryption, as usual with Shellys, the address with the password goes between the browser and the device as plain text whenever the settings page is used: it is a setting, not authentication. Anyone who follows the network traffic sees it. In the request between the Shellys the password does not go as plain text, as the Shelly authenticates with the digest method.
- Use a password on the proxy Shelly that you don't use elsewhere. The password mainly prevents accidental use. It is not a real security measure.

## On Node.js

For example Raspberry Pi, Node.js 18 or newer, no other dependencies. Below, first the installation as a service with the installer, then starting from the command line for trying, and installing as a service by hand.

In Home Assistant (Home Assistant OS or Supervised) the proxy can also be run as a ready add-on, set up in the user interface of Home Assistant: [priceshift-proxy-for-ha](https://github.com/mattik-gh/priceshift-proxy-for-ha).

### As a service on a Raspberry Pi or other Linux (installer)

For continuous use, the proxy is installed as a service that starts with the computer. The easiest way is the installer. It works on Debian, Raspberry Pi OS and other systemd systems.

Tested:
- Raspberry Pi, Debian 12 (bookworm): Node.js 18 (Debian package)
- Debian 13.7 (trixie): Node.js 20 (Debian package) and 26.13.0 LTS (nodejs.org)
- Ubuntu 26.04.1 LTS: Node.js 22 (Ubuntu package) and 26.13.0 LTS (nodejs.org)

1. Node.js (the package of the distribution is enough: version 18 in Debian 12, version 20 in Debian 13, version 22 in Ubuntu 26.04):

    ```
    sudo apt update && sudo apt install -y nodejs
    ```

    If you install a newer Node.js from the package of nodejs.org, on Debian and Ubuntu it also needs the library `libatomic1` (`sudo apt install -y libatomic1`).

2. Copy the package [priceshift-proxy.tar.gz](../dist/proxy/priceshift-proxy.tar.gz) to the computer (for example with `scp`) and extract it:

    ```
    tar xzf priceshift-proxy.tar.gz
    cd priceshift-proxy
    ```

    The folder has the installer `install.sh`, `node-run.js`, the proxy scripts `proxy-nordpool.js`, `proxy-entso.js` and `proxy-energycharts.js`, and this guide.

3. Install:

    ```
    sudo bash install.sh
    ```

    The installer does the following:

    - **Questions:** the source (`nordpool`, `entso` or `energycharts`), the area (see [Supported areas](#supported-areas)) and, with ENTSO-E, the token. The token is not shown while typing or pasting, but after Enter as many stars are shown as it has characters.
    - **Ports:** HTTP (default 8780) and HTTPS (default 8743). If you don't want HTTPS, give `-` as its port. The HTTP port is always open, also next to HTTPS, for example for other applications.
    - **HTTPS:** a self-signed certificate is created in the folder `/etc/priceshift-proxy`, readable by root only, and the service gets it with `LoadCredential` of systemd. The main script does not check the certificate: the connection is encrypted, but the server is not verified.
    - **Finally:** the installer creates the key of the proxy in the format `xxxx-yyyy-zzzz`, saves the settings and the key in the file `/etc/priceshift-proxy.env`, readable by root only, copies the files to the folder `/opt/priceshift-proxy` and creates and starts the service `priceshift-proxy`. It shows the status of the proxy and the address with the key for the settings of the main script, the HTTPS address when HTTPS is in use. Nothing is downloaded.

4. Check and log:

    ```
    systemctl status priceshift-proxy
    journalctl -u priceshift-proxy -n 20
    ```

**Update:** extract the new package and run `sudo bash install.sh` again. The files are copied, the saved settings are kept and the service is restarted. To change the settings, such as the price source or the area: `sudo bash install.sh --reconfigure`.

### By hand from the command line

Copy [node-run.js](node-run.js) and the proxy script ([proxy-nordpool.js](../dist/proxy/proxy-nordpool.js), [proxy-entso.js](../dist/proxy/proxy-entso.js) or [proxy-energycharts.js](../dist/proxy/proxy-energycharts.js)) into the same folder and start:

```
PROXY_KEY=abcd-efgh-ijkm node node-run.js --area YOUR-AREA --port 8780
```

ENTSO-E (see [ENTSO-E](#entso-e)):

```
PROXY_KEY=abcd-efgh-ijkm ENTSO_TOKEN=YOUR-TOKEN node node-run.js --src entso --area YOUR-AREA --port 8780
```

Energy-Charts (see [Energy-Charts](#energy-charts)):

```
PROXY_KEY=abcd-efgh-ijkm node node-run.js --src energycharts --area YOUR-AREA --port 8780
```

In the commands, replace `YOUR-AREA` with the code of your area (see [Supported areas](#supported-areas)) and the ENTSO-E `YOUR-TOKEN` with your own token. If the area is not replaced, the proxy fetches no prices, and the status and the log show `unknown area YOUR-AREA`.

`PROXY_KEY` is the key of the proxy: all requests need it. Make up your own key in the format `xxxx-yyyy-zzzz` (characters 0-9 and a-z), don't use the key of the example. Without a key the proxy does not start; with the option `--key false` it starts without a key, and anyone in the network can use it.

The key is given in a request in the header `Authorization: Bearer <key>` or in the address `?k=<key>`. The header is recommended: the key is then not in the address, which may end up for example in logs. The main script uses the header.

The address is `http://<address of the computer>:8780/prices?k=<key>`.

| Option | Meaning | Default |
| --- | --- | --- |
| `--src` | price source: `nordpool`, `entso` or `energycharts` | `nordpool` |
| `--area` | price area, see [Supported areas](#supported-areas) | required |
| `--port` | HTTP port | `8780` |
| `--host` | address to listen on | all network interfaces |
| `--recheck false` | no check of tomorrow's prices before midnight | check in use |
| `--key false` | no key | key in use |
| `--script` | path of the proxy script | `proxy-<source>.js` in the same folder |
| `--show-address false` | start line without the addresses, when the addresses are shown elsewhere | addresses shown |
| `--tls-cert`, `--tls-key` | certificate and its private key: HTTPS in addition on the port `--tls-port` | no HTTPS |
| `--tls-port` | HTTPS port | `8743` |
| `--id` | own id for calculating the device-specific delay | `/etc/machine-id` or MAC address |

The device-specific delay of the requests comes from `/etc/machine-id` or from the MAC address of the computer, so the proxies of different users don't request at the same moment. Don't open the port to the internet.

The commands are for trying, or for systems without systemd. The ENTSO-E token and the key of the proxy then stay in the command history; in the service they are in a file.

### Installing by hand (systemd)

The same steps that the installer does. For the tested versions, see above.

1. Node.js as above.

2. Files into their own folder: copy [node-run.js](node-run.js) and the proxy scripts to the computer and move them to the folder `/opt/priceshift-proxy`:

    ```
    sudo mkdir -p /opt/priceshift-proxy
    sudo mv node-run.js proxy-nordpool.js proxy-entso.js proxy-energycharts.js /opt/priceshift-proxy/
    ```

3. The settings into a file that only root can read. The command asks the source, the area and with ENTSO-E the token, and creates the key of the proxy. The token is not shown while typing or pasting, and does not stay in the command history:

    ```
    read -p "Source (nordpool, entso or energycharts): " S && read -p "Area (for example SE3): " A && T= && { [ "$S" != entso ] || read -rs -p "ENTSO-E token: " T; } && echo && K=$(LC_ALL=C tr -dc 'abcdefghijkmnpqrstuvwxyz23456789' </dev/urandom | head -c 12) && printf 'SRC=%s\nAREA=%s\nENTSO_TOKEN=%s\nPORT=8780\nPROXY_KEY=%s\n' "$S" "$A" "$T" "${K:0:4}-${K:4:4}-${K:8:4}" | sudo tee /etc/priceshift-proxy.env >/dev/null && unset S A T K && sudo chmod 600 /etc/priceshift-proxy.env
    ```

4. Try it in the console before the service (the settings are read from the file for this run only, the proxy runs with your own user). Stop with Ctrl+C:

    ```
    ( set -a; . <(sudo cat /etc/priceshift-proxy.env); exec node /opt/priceshift-proxy/node-run.js --src "$SRC" --area "$AREA" --port "$PORT" )
    ```

    The status in another terminal: `curl -s "http://localhost:8780/prices?r=s&k=$(sudo sed -n 's/^PROXY_KEY=//p' /etc/priceshift-proxy.env)"`. It is fine when `"err":0` and the list `days` has the days with their price counts.

5. The service. The settings come from the file, so there is nothing to replace in the command:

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

    `DynamicUser=yes` runs the proxy with a separate user without other rights. systemd reads the settings file and puts the values on the `ExecStart` line, and the ENTSO-E token and the key of the proxy are given to the proxy in environment variables.

6. Check and log as above. The address for the settings of the main script is `http://<address of the computer>:8780/prices?k=<key>`; the key is in the file `/etc/priceshift-proxy.env` (`PROXY_KEY`).

**Update:** copy the new files to the folder `/opt/priceshift-proxy` and restart the service: `sudo systemctl restart priceshift-proxy`. The source, the area, the ENTSO-E token and the key of the proxy are in the settings file, so they are kept. They can be changed by editing the file `/etc/priceshift-proxy.env` and restarting the service.

The clock of the computer must be right (on Debian `systemd-timesyncd` by default). The settings page of the main script warns if the clocks of the proxy and of the Shelly differ by more than 10 minutes.

## ENTSO-E

The Transparency Platform of ENTSO-E is the official information service of the European transmission system operators, and its interface is documented and meant for this kind of use. The interface needs a personal token (security token), which is free:

1. Register at [transparency.entsoe.eu](https://transparency.entsoe.eu/) (Sign In → Register) and confirm the account with the link in the email.
2. Send an email to transparency@entsoe.eu, for example:

    ```
    Subject: RESTful API access

    Hello,
    I would like to request access to the Transparency Platform RESTful API.
    Registered email address: <your registered email>
    The data will be used for non-commercial home automation.
    Best regards,
    <your name>
    ```

3. When access is granted (according to ENTSO-E within 3 working days), log in and create the token in My Account.

Instructions of ENTSO-E: [How to get security token?](https://transparencyplatform.zendesk.com/hc/en-us/articles/12845911031188-How-to-get-security-token)

The token is given in the environment variable `ENTSO_TOKEN`, not on the command line, as the command line is visible to other users in the process list. The proxy does not show the token in the status or in the log (not even in error messages with the address of the request).

- **Everyone needs their own token:** ENTSO-E limits requests per token (400 requests per minute), and a token over the limit is blocked for about 10 minutes. The proxy makes a few requests a day, so the limit is never reached, but don't share the same token with others.
- **If the token leaks,** create a new token on the My Account page. The old one stops working. ENTSO-E can also revoke a misused token.
- **A missing token:** the proxy starts but fetches no prices, and the status shows `stop`: `no token (ENTSO_TOKEN)`. The same without an area (`area not set`). So a service or the Home Assistant add-on stays running, and the error is seen in the status and the log.
- **A wrong or revoked token** (answer 401) stops the requests: the status shows `stop`: `token rejected (401)`. Correct the token and restart the proxy.
- **Too many requests** (answer 429): the next try after 15 minutes at the earliest, or later if the header `Retry-After` of the answer asks so.

The response of ENTSO-E always has whole delivery days (about 15 kB a day). The prices are compressed: a period is left out if its price is the same as the previous one, and the proxy fills it with the previous price. In some areas the response has several price series (DE-LU and AT: also the prices of another auction; DK2: the same prices twice). For Spain the response has also the prices of an intraday auction. The proxy uses the day-ahead series (contract type A01) with sequence number 1 or without one, in EUR. The same prices as on Nord Pool (and for Spain as on OMIE).

## Energy-Charts

[Energy-Charts](https://www.energy-charts.info) is a service of the German research institute Fraunhofer ISE, whose open interface gives the day-ahead prices of the European bidding zones without registration. The same source can also be selected directly in the main script (see the manual, [Energy-Charts](../docs/manual.md#energy-charts)). Through the proxy the prices are fetched from the source once for all devices, so the request limit of Energy-Charts does not limit the number of devices.

- **Light:** the response is about 2 kB a day (JSON), so the proxy runs well on a Shelly too.
- **Request limit:** Energy-Charts allows only a few requests per minute from one address (two in November 2026). The proxy makes a few requests a day and never more than two requests in a minute: in the areas of Eastern European time three delivery days are needed at the start, of which yesterday's last hour and today are fetched at once (3 seconds apart) and tomorrow after 70 seconds at the earliest. If the source answers 429, the proxy waits as long as the header `Retry-After` tells (at most one hour).
- **Request:** the proxy fetches tomorrow's prices at about 13:30-13:40 CET. If they are not available yet (the source answers 404), the request is tried again.
- **Areas:** for the areas of Italy Energy-Charts uses its own codes; the settings use the same codes as elsewhere (for example `IT-NORD`), and the proxy converts them.
- **Terms of use:** the prices are freely usable in some areas (CC BY 4.0), in the others for private and internal use only. The terms are told in every response of the interface (field `license_info`).
- **Discontinuation of the interface:** Energy-Charts announces it at least six months in advance. Then the status of the proxy has `dep` = `1` and a notice is written to the log; the prices are still fetched.

## Status and log

Status of the proxy: `.../prices?r=s&k=<key>` (JSON): the days in memory with their price counts, time windows and request times, the duration of the latest request and parsing, the size of the response and the length of its headers (`fH`, long headers raise the memory peak), the errors and the time of the latest error, the time of the latest check of tomorrow's prices (`rfTs`, negative = skipped because of memory), a settings error (`stop`), the memory of the script and the start time, and the version (`v`). In the Energy-Charts proxy `dep` = `1` if Energy-Charts tells that its interface will be discontinued (`deprecated`); the prices are still fetched, and the notice is also written to the log. The field `src` tells the price source (`Nord Pool`, `ENTSO-E` or `Energy-Charts`). Successful and failed requests are also written to the console of the Shelly (on Node.js to the output).

The status page of the main script shows the time when the proxy got the prices from the source as the update time of the prices, followed by the source, for example `(Nord Pool SE3)`, `(ENTSO-E SE3)` or `(Energy-Charts SE3)`. The tab bar shows the area (`Area SE3`). The settings page of the main script warns if the clocks of the proxy and of the device of the main script differ by more than 10 minutes.

## Prices for other applications

The prices can be fetched from a Node.js proxy also for other applications in the JSON or CSV format of Elering. An application that reads the prices of Elering can therefore usually be pointed to the proxy by changing the address. A Shelly proxy gives the prices to the main scripts only (see [Why not on a Shelly](#why-not-on-a-shelly)).

```
http://192.168.1.50:8780/prices?start=2026-11-01T00:00:00%2b01:00&end=2026-11-02T23:59:59%2b01:00&k=abcd-efgh-ijkm
```

- **JSON** (default, also `f=json`): `Content-Type: application/json` and the same format as Elering, e.g. `{"success":true,"data":{"se3":[{"timestamp":1793487600,"price":21.2300},…]}}`. `timestamp` is the start of the period in Unix time and `price` the price EUR/MWh without VAT with four decimals. The name of the field of the price list is the code of the area in small letters (e.g. `fi`, `se3`, `de-lu`). The JSON of Elering always has all its four areas, the answer of the proxy only the area of the proxy. The part of the area FI is character by character the same as with Elering.
- **CSV** (`f=csv`): the CSV format of Elering, see [Interface (own proxy)](#interface-own-proxy).
- **Time range:** `start` and `end` like with Elering (`+` is written as `%2b`), at most two days, for example today and tomorrow with one request. The proxy has today's prices, and tomorrow's after they are published. If tomorrow's prices are not there yet, the answer has only today, like with Elering.
- **Errors:** the body of the answer is JSON in all formats, e.g. `{"success":false,"error":"range_too_long","message":"range must be at most 2 days"}`. `error` is a stable code for programs and `message` a reason for people:

  | HTTP | `error` | Reason |
  | --- | --- | --- |
  | 400 | `invalid_range` | `start` or `end` is missing or invalid |
  | 400 | `range_too_long` | time range over two days |
  | 400 | `unknown_format` | unknown `f` |
  | 400 | `not_on_shelly` | JSON or CSV asked from a Shelly proxy (a Shelly gives only the packed format, `f=p`) |
  | 401 | `unauthorized` | the key of the proxy is missing or wrong |
  | 503 | `not_available` | the proxy has just started and has not read its key yet: header `Retry-After` 10 s |
  | 503 | `not_available` | the Nord Pool proxy is parsing prices: header `Retry-After` 10 s |
  | 503 | `not_available` | the prices of the first day of the range are not there yet: try again later. The header `Retry-After` [s] tells when the proxy gets them (not with a settings error) |

### Why not on a Shelly

A Shelly proxy is meant for the PriceShift main scripts, and it gives only the packed format (about 400 bytes). Other programs can use it too: the format is described in [Interface (own proxy)](#interface-own-proxy), and the unpacking functions are in [docs/unpack.md](../docs/unpack.md). JSON and CSV are limited to Node.js, because with the modest resources of a Shelly they would be heavy and unreliable:

- **Size of the response:** the Shelly firmware does not send a response of a script over about 4 kB with headers. The script sets and sends the response normally, but the client gets error 500. A response of about 8 kB crashes the script by running out of memory, and the device has to be restarted. A day of 15-minute prices is about 3.7-3.9 kB, so it fits only narrowly, and the 25-hour day of a clock change does not fit at all.
- **Time:** a JSON response of a day takes about 1.8 seconds and a CSV response about 2.2 seconds (gen3). During that time the Shelly does not answer the main scripts.
- **Memory:** while building the response of a day, about 12 kB of script memory is in use (about 5 kB at rest). It fits, but leaves no room for anything else. After running out of memory, part of the script memory of the Shelly stays reserved until the whole device is restarted.

## Load and memory

A proxy Shelly serves main scripts with a light load: a packed answer takes about 0.3 seconds, and getting and parsing the prices from Nord Pool takes about 4 seconds of the device's time a day. The parsing is done in pieces, and between them the device answers other requests and controls its relays. During the parsing, the proxy answers price requests with 503 and the header `Retry-After` 10 s, and the main script gets the prices a moment later. The times were measured on Pro 2 gen2 and Outdoor Plug S gen3. Shelly 1 gen4 is faster: a packed answer about 0.2 seconds and parsing about 3 seconds a day. The response of Energy-Charts is small, so its request and parsing are lighter, and the memory peak is about 13-14 kB. ENTSO-E answered in 0.4-10 seconds in the tests, and the proxy waits for the answer at most 60 seconds. The check of tomorrow's prices at 23:50 raises the memory peak by about 0.5-0.8 kB, because the cache then has the prices of three days instead of two (see above).

In the packed form, a proxy Shelly easily serves dozens of main scripts. The answer is light (about 0.3 seconds), and the main scripts get the prices at different times, as the time of the request is spread by device. Prices for other applications (JSON, CSV) are given only by a Node.js proxy, see [Prices for other applications](#prices-for-other-applications).

On the device of the main script, the proxy lowers the memory peak of getting the prices: the packed answer needs no parsing, so the peak is about 10 kB (with the prices of Elering about 18.4 kB). See the manual, [Memory usage](../docs/manual.md#memory-usage).

## Limitations

- Only areas of Central and Eastern European time. Switzerland (`CH`) only with the Energy-Charts proxy (ENTSO-E has no prices for it). Areas of Western European time (UK, Ireland, Portugal) are not supported: the price of the last hour of tomorrow is published only on the next day.
- The interface of Nord Pool is the service's own undocumented interface, and its terms and format can change without notice. Then the requests fail, and the main script works by its backup hours. Alternatives are the ENTSO-E proxy, which uses the official interface (see [ENTSO-E](#entso-e)), and the Energy-Charts proxy (see [Energy-Charts](#energy-charts)).
- The ENTSO-E proxy runs on Node.js only (the response does not fit into the memory of a Shelly).
- Energy-Charts is a research institute's service without a service commitment. The discontinuation of the interface is announced at least six months in advance (see [Energy-Charts](#energy-charts)).
- The days of the clock changes are tested in the simulator, but not yet on devices, as the prices of the coming clock change days are not yet available on Nord Pool.

## Interface (own proxy)

This section is needed only if you make your own proxy instead of the ready script.

The request to the proxy is the same as to Elering: `fields=px&f=p` and the start and end of the day in the time zone of the device are added to the address:

```
http://192.168.1.50/prices?fields=px&f=p&start=2026-11-01T00:00:00%2b01:00&end=2026-11-01T23:59:59%2b01:00
```

If the address of the proxy in the settings has a key (`?k=<key>`), the main script removes it from the address and sends it in the header `Authorization: Bearer <key>`.

The proxy can answer in two ways. If there are no prices yet, any answer code other than 200 (for example 503): the script tries again later. If the answer is 503 with the header `Retry-After` [s], the script waits that long without an error (the ready proxies do this).

**Packed format** (`f=p`, the ready proxies use this for the main script): HTTP 200, `Content-Type: text/plain` and the text

```
1;<clock of the proxy, Unix time>;<price source and area, e.g. Nord Pool SE3>;<time when the prices were fetched from the source, Unix time>;<start of the first price, Unix time>;<length of a period in s: 900 or 3600>;<prices base64>
```

The prices are the periods of the requested local day in order, 3 bytes each: price [0.01 EUR/MWh] + 8388608 (big-endian), like in the memory of the script (see [docs/unpack.md](../docs/unpack.md)). The first field is the version of the format. The time when the prices were fetched from the source is shown on the status page as the update time of the prices (not the time when the device got the prices from the proxy). From the clock of the proxy, the script counts the difference of the clocks (field `s.pd` of the status). The last word of the price source is shown as the area. The packed format needs no parsing, so the answer is fast and small (about 400 characters).

**CSV** in the format of Elering: a Node.js proxy gives this with the parameter `f=csv` (for other use, see [Prices for other applications](#prices-for-other-applications)). The main script accepts CSV too (not JSON), so a proxy of your own does not need to implement the packed format. HTTP 200, `Content-Type: application/octet-stream`, a header row and a row for each price `"<start, Unix time>";"<dd.mm.yyyy hh:mm local time>";"<price EUR/MWh, decimal comma>"`, at even intervals (15 or 60 min) in time order. The date column is in the local time of the device: with it the script picks the rows of the requested day on clock change days. A CSV answer has no price source, so the status page shows `(own proxy)` and no area.

In both, the prices are without VAT. The script checks the answer before taking it into use (day, length of a period, count of the prices), and an invalid answer does not change the prices in use.
