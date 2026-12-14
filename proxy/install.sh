#!/bin/bash
#
# Installer of the price proxy of PriceShift as a systemd service (Debian, Raspberry Pi OS and other systemd systems)
#
# (c) mattik-gh - https://github.com/mattik-gh
# License: GNU Affero General Public License v3.0
# Part of PriceShift: https://github.com/mattik-gh/priceshift-for-shelly
#
# Usage (in the folder of the extracted package):
#   sudo bash install.sh                 install, or update: the files are copied again and the saved settings are kept
#   sudo bash install.sh --reconfigure   ask the settings again (source, area, token, port)
#
# What it does (the same can be done by hand, see README.md):
#   1. Checks Node.js (18 or newer) and systemd
#   2. Asks the source (nordpool, entso or energycharts), the area, the ENTSO-E token and the ports (HTTP and HTTPS), creates the key
#      of the proxy (once, kept in updates) and saves them in /etc/priceshift-proxy.env (readable by root only).
#      HTTPS: a self-signed certificate is created once in /etc/priceshift-proxy (readable by root only)
#   3. Copies node-run.js and the proxy scripts to /opt/priceshift-proxy
#   4. Creates the service priceshift-proxy, starts it, and shows the status of the proxy
#
# Nothing is downloaded: the files are taken from the folder of this script.
#
# For tests: PROXY_ROOT = prefix of the paths (default none), PROXY_NO_SYSTEMD=1 = no systemctl and no status check

set -e

DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="${PROXY_ROOT:-}"
DEST="$ROOT/opt/priceshift-proxy"
ENVF="$ROOT/etc/priceshift-proxy.env"
TLSD="$ROOT/etc/priceshift-proxy"
UNIT="$ROOT/etc/systemd/system/priceshift-proxy.service"
FILES="node-run.js proxy-nordpool.js proxy-entso.js proxy-energycharts.js"

fail() {
  echo "Error: $1" >&2
  exit 1
}

# 1. Checks
[ -n "$ROOT" ] || [ "$(id -u)" = 0 ] || fail "run with sudo: sudo bash install.sh"
NODE="$(command -v node || true)"
[ -n "$NODE" ] || fail "Node.js not found. On Debian and Raspberry Pi OS: sudo apt update && sudo apt install -y nodejs"
# Node.js from nodejs.org needs libatomic1, which a minimal Debian or Ubuntu does not have
if ! NODEV="$("$NODE" -p 'process.versions.node.split(".")[0]' 2>&1)"; then
  case "$NODEV" in
    *libatomic*) fail "Node.js does not start: libatomic.so.1 is missing. On Debian and Ubuntu: sudo apt install -y libatomic1" ;;
    *) fail "Node.js does not start: $NODEV" ;;
  esac
fi
[ "$NODEV" -ge 18 ] || fail "Node.js $NODEV is too old, version 18 or newer is needed"
if [ -z "$PROXY_NO_SYSTEMD" ]; then
  command -v systemctl >/dev/null || fail "systemd not found: install by hand, see README.md"
fi
for f in $FILES; do
  [ -f "$DIR/$f" ] || fail "$f not found in $DIR"
done

# Supported areas of a proxy script (the lists AREAS and AREAS_EET in it)
areas() {
  "$NODE" -e 'const s = require("fs").readFileSync(process.argv[1], "utf8");
    console.log([...s.matchAll(/AREAS(?:_EET)? ?\+?= ?"([^"]*)"/g)].map(m => m[1]).join("").split(",").filter(Boolean).join(" "))' "$DIR/proxy-$1.js"
}

# 2. Settings: the saved ones are kept (update), unless asked again or something is missing
SRC=""
AREA=""
ENTSO_TOKEN=""
PORT=""
TLS_PORT=""
PROXY_KEY=""
SAVE=""
if [ -f "$ENVF" ]; then
  # shellcheck disable=SC1090
  . "$ENVF"
fi

if [ "$1" = "--reconfigure" ] || [ -z "$SRC" ] || [ -z "$AREA" ] || [ -z "$PORT" ] || { [ "$SRC" = entso ] && [ -z "$ENTSO_TOKEN" ]; }; then
  echo "Settings of the price proxy (saved in $ENVF)"
  while true; do
    read -r -p "Source, nordpool, entso or energycharts [${SRC:-nordpool}]: " a
    a="${a:-${SRC:-nordpool}}"
    [ "$a" = nordpool ] || [ "$a" = entso ] || [ "$a" = energycharts ] && break
    echo "  nordpool, entso or energycharts"
  done
  SRC="$a"

  LIST="$(areas "$SRC")"
  while true; do
    read -r -p "Area, for example SE3 [${AREA}]: " a
    a="$(echo "${a:-$AREA}" | tr 'a-z_' 'A-Z-')"
    [ -n "$a" ] && [[ " $LIST " == *" $a "* ]] && break
    echo "  supported areas: $LIST"
  done
  AREA="$a"

  if [ "$SRC" = entso ]; then
    while true; do
      read -r -s -p "ENTSO-E token${ENTSO_TOKEN:+ [saved one]}: " a
      echo
      # A token never has white space: a pasted one may bring spaces or \r (Windows) with it
      a="${a//[[:space:]]/}"
      a="${a:-$ENTSO_TOKEN}"
      # Not shown, but as many stars as it has characters: the user sees that the input arrived
      if [ -n "$a" ]; then
        stars="$(printf '%*s' "${#a}" '')"
        echo "${stars// /*} (${#a})"
        break
      fi
      echo "  the token is needed, see README.md"
    done
    ENTSO_TOKEN="$a"
  else
    ENTSO_TOKEN=""
  fi

  # v11: default 8780 (before 8080, which is often in use). A saved port is kept
  read -r -p "Port [${PORT:-8780}]: " a
  PORT="${a:-${PORT:-8780}}"

  # v11: HTTPS in addition to HTTP, on its own port (default 8743), - = no HTTPS (see README.md)
  while true; do
    read -r -p "HTTPS port [${TLS_PORT:-8743}]: " a || true
    a="${a:-${TLS_PORT:-8743}}"
    [ "$a" = - ] || [[ "$a" =~ ^[0-9]+$ ]] && break
    echo "  a port number, or - for no HTTPS"
  done
  TLS_PORT="$a"
  SAVE=1
else
  echo "Using the saved settings: $SRC, area $AREA, port $PORT (ask again: sudo bash install.sh --reconfigure)"
fi

# Installation before HTTPS (no TLS_PORT in the file): no HTTPS, as before (sudo bash install.sh --reconfigure asks it)
if [ -z "$TLS_PORT" ]; then
  TLS_PORT=-
  SAVE=1
fi

# Key of the proxy (v11): all requests need it (see README.md). Created once (also when updating an older installation)
# and kept - not asked. Format xxxx-yyyy-zzzz, created without 0, o, 1 and l (easy to mix up). An own key can be written
# to the file in the same format: 0-9 and a-z (capital letters are the same)
if [ -z "$PROXY_KEY" ]; then
  a="$(LC_ALL=C tr -dc 'abcdefghijkmnpqrstuvwxyz23456789' < /dev/urandom | head -c 12)"
  PROXY_KEY="${a:0:4}-${a:4:4}-${a:8:4}"
  SAVE=1
  echo "Key of the proxy created"
fi
[[ "$PROXY_KEY" =~ ^[0-9a-zA-Z]{4}-[0-9a-zA-Z]{4}-[0-9a-zA-Z]{4}$ ]] || fail "PROXY_KEY in $ENVF: format xxxx-yyyy-zzzz (0-9, a-z)"

if [ -n "$SAVE" ]; then
  mkdir -p "$(dirname "$ENVF")"
  (umask 077 && printf 'SRC=%s\nAREA=%s\nENTSO_TOKEN=%s\nPORT=%s\nTLS_PORT=%s\nPROXY_KEY=%s\n' "$SRC" "$AREA" "$ENTSO_TOKEN" "$PORT" "$TLS_PORT" "$PROXY_KEY" > "$ENVF")
  chmod 600 "$ENVF"
  echo "Settings saved"
fi
unset a ENTSO_TOKEN

# HTTPS: a self-signed certificate (valid 10 years), created once and kept. It can be replaced with an own one
# (same file names). The main script does not check the certificate: the connection is encrypted, the server is not verified
if [ "$TLS_PORT" != - ]; then
  if [ ! -s "$TLSD/tls-cert.pem" ] || [ ! -s "$TLSD/tls-key.pem" ]; then
    command -v openssl >/dev/null || fail "openssl is needed for HTTPS: sudo apt install -y openssl (or HTTPS port - = no HTTPS)"
    (umask 077 && mkdir -p "$TLSD" && openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 \
      -subj "/CN=priceshift-proxy" -keyout "$TLSD/tls-key.pem" -out "$TLSD/tls-cert.pem" 2>/dev/null) || fail "creating the certificate failed"
    echo "Self-signed certificate created in $TLSD"
  fi
  chmod 700 "$TLSD"
  chmod 600 "$TLSD/tls-key.pem" "$TLSD/tls-cert.pem"
fi

# 3. Files
mkdir -p "$DEST"
for f in $FILES; do
  install -m 644 "$DIR/$f" "$DEST/$f"
done
echo "Files copied to $DEST"

# 4. Service: the settings come from the file (systemd puts ${...} from EnvironmentFile on the ExecStart line)
# HTTPS: systemd gives the certificate to the service (LoadCredential, %d = its private folder) - the files of root stay
# readable by root only, and the service keeps its own temporary user (DynamicUser)
TLS_UNIT=""
TLS_ARGS=""
if [ "$TLS_PORT" != - ]; then
  TLS_UNIT="LoadCredential=tls-cert.pem:/etc/priceshift-proxy/tls-cert.pem
LoadCredential=tls-key.pem:/etc/priceshift-proxy/tls-key.pem
"
  TLS_ARGS=" --tls-cert %d/tls-cert.pem --tls-key %d/tls-key.pem --tls-port \${TLS_PORT}"
fi
mkdir -p "$(dirname "$UNIT")"
cat > "$UNIT" <<EOF
[Unit]
Description=PriceShift proxy
After=network-online.target time-sync.target
Wants=network-online.target

[Service]
EnvironmentFile=/etc/priceshift-proxy.env
${TLS_UNIT}ExecStart=$NODE /opt/priceshift-proxy/node-run.js --src \${SRC} --area \${AREA} --port \${PORT}${TLS_ARGS}
DynamicUser=yes
Restart=always
RestartSec=30

[Install]
WantedBy=multi-user.target
EOF
echo "Service created: $UNIT"

if [ -n "$PROXY_NO_SYSTEMD" ]; then
  exit 0
fi

systemctl daemon-reload
systemctl enable priceshift-proxy >/dev/null 2>&1
systemctl restart priceshift-proxy
echo -n "Service started, waiting for today's prices (at most a minute)"

# Status of the proxy (Node.js 18 has fetch): waits until today's prices are there (a few seconds, a day at a time),
# today = date of the area: standard time (tz) + EU summer time (last Sunday of March - last Sunday of October, 01:00 UTC)
# The key in the environment, not on the command line (visible to others in the process list)
PROXY_KEY="$PROXY_KEY" "$NODE" -e '
  const url = "http://127.0.0.1:" + process.argv[1] + "/prices?r=s";
  const opts = { headers: { Authorization: "Bearer " + process.env.PROXY_KEY } };
  const show = (s) => console.log(s.stop ? "Error: " + s.stop
    : "Proxy " + s.src + " " + s.area + ": " + (s.days.length ? s.days.map(d => d.d + " " + d.n + " prices").join(", ") : "no prices yet")
      + (s.err ? " (" + s.errMsg + ")" : ""));
  const lastSun = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay(), 1); };
  const today = (tz) => {
    const t = Date.now(), y = new Date(t).getUTCFullYear();
    return new Date(t + (tz + (t >= lastSun(y, 2) && t < lastSun(y, 9) ? 1 : 0)) * 3600000).toISOString().slice(0, 10);
  };
  let n = 0;
  const poll = () => fetch(url, opts).then(r => r.json()).then(s => {
    const ok = s.days.some(d => d.d === today(s.tz));
    if (ok || s.stop || s.err || ++n > 60) {
      console.log();
      show(s);
      if (!ok && !s.stop && !s.err) { console.log("Today\x27s prices are still coming. Check again in a few minutes: journalctl -u priceshift-proxy -n 20"); }
    } else { wait(); }
  }).catch(() => { if (++n > 60) { console.log("\nThe proxy does not answer: journalctl -u priceshift-proxy -n 20"); } else { wait(); } });
  // A dot a second: the user sees that the installer is not stuck
  const wait = () => { process.stdout.write("."); setTimeout(poll, 1000); };
  poll();' "$PORT"

IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo
# With HTTPS only its address (HTTP is open too, see README.md)
if [ "$TLS_PORT" = - ]; then
  echo "Address for the settings of the main script (with the key): http://${IP:-<address of this computer>}:$PORT/prices?k=$PROXY_KEY"
else
  echo "Address for the settings of the main script (with the key): https://${IP:-<address of this computer>}:$TLS_PORT/prices?k=$PROXY_KEY"
fi
echo "The key is in $ENVF (PROXY_KEY)"
echo "Log: journalctl -u priceshift-proxy -n 20"
