/**
 * (c) mattik-gh - https://github.com/mattik-gh
 * License: GNU Affero General Public License v3.0
 * Tests of PriceShift by @mattik-gh (not part of the original project shelly-porssisahko by Jussi Isotalo)
 */
/**
 * Hintaproxyn Node.js-paketin (dist/proxy/priceshift-proxy.tar.gz) ja asennusskriptin (proxy/install.sh) testit
 *
 * Paketti puretaan väliaikaiskansioon, ja asennusskripti ajetaan testitilassa: polut väliaikaiskansion alle
 * (PROXY_ROOT), ei systemctl:ää eikä tilan tarkistusta (PROXY_NO_SYSTEMD). Vastaukset kysymyksiin syötteenä.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawnSync } = require('node:child_process');
const { proxyPackage, PROXY_PACKAGE, PROXY_PACKAGE_DIR, PROXY_PACKAGE_TIME } = require('../after-build');

const ROOT = path.join(__dirname, '..');
const PKG = path.join(ROOT, 'dist', 'proxy', 'priceshift-proxy.tar.gz');

/** Tar-arkiston tiedostot: [{ name, mode, uid, gid, mtime, type, uname, data }] */
function untar(gz) {
  const tar = zlib.gunzipSync(gz);
  const res = [];
  for (let pos = 0; pos + 512 <= tar.length;) {
    const h = tar.subarray(pos, pos + 512);
    if (h.every(b => b === 0)) {
      break;
    }
    const str = (o, l) => h.subarray(o, o + l).toString('ascii').replace(/\0.*$/s, '');
    const num = (o, l) => parseInt(str(o, l).trim(), 8);
    const size = num(124, 12);
    //Tarkistussumma: otsake summattuna niin, että summan kenttä on välilyöntejä
    let sum = 0;
    for (let i = 0; i < 512; i++) {
      sum += i >= 148 && i < 156 ? 32 : h[i];
    }
    assert.equal(num(148, 8), sum, 'tarkistussumma');
    res.push({
      name: str(0, 100), mode: num(100, 8), uid: num(108, 8), gid: num(116, 8), mtime: num(136, 12), type: str(156, 1),
      magic: str(257, 6), uname: str(265, 32), gname: str(297, 32), data: tar.subarray(pos + 512, pos + 512 + size)
    });
    pos += 512 + Math.ceil(size / 512) * 512;
  }
  return res;
}

/** Purkaa paketin väliaikaiskansioon (järjestelmän tar, kuten käyttäjä): palauttaa kansion, jossa install.sh on */
function extract() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'px-pkg-'));
  const r = spawnSync('tar', ['xzf', PKG, '-C', tmp]);
  assert.equal(r.status, 0, String(r.stderr));
  return { tmp, dir: path.join(tmp, PROXY_PACKAGE_DIR) };
}

/** Ajaa asennusskriptin testitilassa: palauttaa tuloksen ja testijuuren */
function install(dir, root, input, args = []) {
  return spawnSync('bash', [path.join(dir, 'install.sh'), ...args], {
    input, encoding: 'utf8',
    env: { ...process.env, PROXY_ROOT: root, PROXY_NO_SYSTEMD: '1' }
  });
}

const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8');

/** v11: proxyn avain asetustiedostosta (luotu muotoon xxxx-yyyy-zzzz ilman merkkejä 0, o, 1 ja l) */
const keyOf = (root) => (read(root, 'etc/priceshift-proxy.env').match(/^PROXY_KEY=(.*)$/m) || [])[1];
/** Asetustiedosto avain korvattuna merkillä * (avain tarkistetaan erikseen: muoto) */
const envOf = (root) => {
  assert.match(keyOf(root), /^[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}$/);
  return read(root, 'etc/priceshift-proxy.env').replace(/^PROXY_KEY=.*$/m, 'PROXY_KEY=*');
};

describe('proxyn paketti (dist/proxy/priceshift-proxy.tar.gz)', () => {
  test('sisältö: kansio ja tiedostot, sama kuin lähteet, kiinteä aika ja omistaja, asennusskripti suoritettava', async () => {
    const files = untar(fs.readFileSync(PKG));
    assert.deepEqual(files.map(f => f.name), [PROXY_PACKAGE_DIR + '/', ...PROXY_PACKAGE.map(p => PROXY_PACKAGE_DIR + '/' + p[0])]);
    for (const f of files) {
      assert.equal(f.mtime, PROXY_PACKAGE_TIME, f.name);
      assert.deepEqual([f.uid, f.gid, f.uname, f.gname, f.magic], [0, 0, 'root', 'root', 'ustar'], f.name);
    }
    assert.equal(files[0].type, '5');
    for (const [name, source, mode] of PROXY_PACKAGE) {
      const f = files.find(x => x.name === PROXY_PACKAGE_DIR + '/' + name);
      assert.equal(f.mode, mode, name);
      assert.ok(f.data.equals(fs.readFileSync(path.join(ROOT, source))), `${name}: tee npm run build`);
    }
    assert.equal(files.find(x => x.name.endsWith('install.sh')).mode, 0o755);
  });

  test('sama sisältö antaa saman paketin (ei aikaleimaa gzip-otsakkeessa)', async () => {
    const a = await proxyPackage();
    assert.ok(a.equals(await proxyPackage()));
    assert.ok(a.equals(fs.readFileSync(PKG)), 'dist ajan tasalla (npm run build)');
    assert.equal(a.readUInt32LE(4), 0, 'gzip-otsakkeen aika 0');
  });
});

describe('asennusskripti (proxy/install.sh)', () => {
  test('syntaksi kelpaa (bash -n)', () => {
    const r = spawnSync('bash', ['-n', path.join(ROOT, 'proxy', 'install.sh')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });

  test('ENTSO-E: kysyy lähteen, alueen, avaimen ja portin, tallentaa asetukset (vain omistajalle) ja luo palvelun', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    const r = install(dir, root, 'entso\nse3\ntesti-avain\n9090\n');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(!r.stdout.includes('testi-avain'), 'avain ei tulosteessa');
    assert.match(r.stdout, /^\*{11} \(11\)$/m, 'yhtä monta tähteä kuin avaimessa merkkejä');
    assert.equal(envOf(root), 'SRC=entso\nAREA=SE3\nENTSO_TOKEN=testi-avain\nPORT=9090\nTLS_PORT=8743\nPROXY_KEY=*\n');
    assert.equal(fs.statSync(path.join(root, 'etc/priceshift-proxy.env')).mode & 0o777, 0o600);
    const unit = read(root, 'etc/systemd/system/priceshift-proxy.service');
    assert.match(unit, /^EnvironmentFile=\/etc\/priceshift-proxy\.env$/m);
    assert.match(unit, /^ExecStart=\S*node \/opt\/priceshift-proxy\/node-run\.js --src \$\{SRC\} --area \$\{AREA\} --port \$\{PORT\}( --tls-cert .*)?$/m);
    assert.match(unit, /^DynamicUser=yes$/m);
    for (const f of ['node-run.js', 'proxy-nordpool.js', 'proxy-entso.js', 'proxy-energycharts.js']) {
      assert.equal(read(root, 'opt/priceshift-proxy/' + f), read(dir, f), f);
    }
  });

  test('Nord Pool: avainta ei kysytä, oletusportti; väärä lähde ja alue kysytään uudelleen', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    //Väärä lähde, ENTSO-E:n lisäalue (ei Nord Poolilla), tuntematon alue, sitten oikeat
    const r = install(dir, root, 'nordpol\nnordpool\nIT-NORD\nXX\nde_lu\n\n');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /nordpool, entso or energycharts/);
    assert.match(r.stdout, /supported areas: .*SE3/);
    assert.equal(envOf(root), 'SRC=nordpool\nAREA=DE-LU\nENTSO_TOKEN=\nPORT=8780\nTLS_PORT=8743\nPROXY_KEY=*\n');
  });

  test('Energy-Charts (v11): avainta ei kysytä, omat alueet (CH kyllä, MK ei)', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    //MK on vain ENTSO-E:llä, CH vain Energy-Chartsilla
    const r = install(dir, root, 'energycharts\nMK\nch\n\n');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /supported areas: .*IT-NORD/);
    assert.equal(envOf(root), 'SRC=energycharts\nAREA=CH\nENTSO_TOKEN=\nPORT=8780\nTLS_PORT=8743\nPROXY_KEY=*\n');
    assert.equal(read(root, 'opt/priceshift-proxy/proxy-energycharts.js'), read(dir, 'proxy-energycharts.js'));
  });

  test('päivitys: tallennetut asetukset säilyvät, --reconfigure kysyy uudelleen (Enter = entinen arvo)', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    assert.equal(install(dir, root, 'entso\nFI\navain-1\n\n').status, 0);
    const before = read(root, 'etc/priceshift-proxy.env');

    const upd = install(dir, root, '');
    assert.equal(upd.status, 0, upd.stdout + upd.stderr);
    assert.match(upd.stdout, /Using the saved settings: entso, area FI, port 8780/);
    assert.equal(read(root, 'etc/priceshift-proxy.env'), before);

    const rc = install(dir, root, '\nSE4\n\n\n', ['--reconfigure']);
    assert.equal(rc.status, 0, rc.stdout + rc.stderr);
    assert.equal(envOf(root), 'SRC=entso\nAREA=SE4\nENTSO_TOKEN=avain-1\nPORT=8780\nTLS_PORT=8743\nPROXY_KEY=*\n');
  });

  test('--reconfigure lähteen vaihto: Nord Pool -> ENTSO-E kysyy avaimen, ENTSO-E -> Nord Pool poistaa sen', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    assert.equal(install(dir, root, 'nordpool\nSE3\n\n').status, 0);

    //Alue säilyy Enterillä (SE3 on ENTSO-E:lläkin), avain on pakollinen: tyhjä kysytään uudelleen
    const toEntso = install(dir, root, 'entso\n\n\navain-1\n\n', ['--reconfigure']);
    assert.equal(toEntso.status, 0, toEntso.stdout + toEntso.stderr);
    assert.match(toEntso.stdout, /the token is needed/);
    assert.equal(envOf(root), 'SRC=entso\nAREA=SE3\nENTSO_TOKEN=avain-1\nPORT=8780\nTLS_PORT=8743\nPROXY_KEY=*\n');

    //ENTSO-E:n lisäalue ei kelpaa Nord Poolille Enterillä, avain poistetaan
    assert.equal(install(dir, root, '\nIT-NORD\n\n\n', ['--reconfigure']).status, 0);
    const toNordpool = install(dir, root, 'nordpool\n\nFI\n\n', ['--reconfigure']);
    assert.equal(toNordpool.status, 0, toNordpool.stdout + toNordpool.stderr);
    assert.match(toNordpool.stdout, /supported areas: .*FI/);
    assert.equal(envOf(root), 'SRC=nordpool\nAREA=FI\nENTSO_TOKEN=\nPORT=8780\nTLS_PORT=8743\nPROXY_KEY=*\n');
  });

  test('aiempi käsin tehty asennus (vain avain tiedostossa): puuttuvat asetukset kysytään, avain säilyy', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    fs.mkdirSync(path.join(root, 'etc'), { recursive: true });
    fs.writeFileSync(path.join(root, 'etc/priceshift-proxy.env'), 'ENTSO_TOKEN=vanha-avain\n');
    const r = install(dir, root, 'entso\nFI\n\n\n');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(envOf(root), 'SRC=entso\nAREA=FI\nENTSO_TOKEN=vanha-avain\nPORT=8780\nTLS_PORT=8743\nPROXY_KEY=*\n');
  });

  test('proxyn avain (v11): luodaan kerran, säilyy päivityksessä ja --reconfigure-kyselyssä, näytetään osoitteessa lopuksi', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    const r = install(dir, root, 'nordpool\nSE3\n\n');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Key of the proxy created/);
    const key = keyOf(root);
    envOf(root);
    assert.equal(install(dir, root, '').status, 0);
    assert.equal(keyOf(root), key, 'päivitys');
    assert.equal(install(dir, root, '\nFI\n\n', ['--reconfigure']).status, 0);
    assert.equal(keyOf(root), key, '--reconfigure');
    //Palvelu saa avaimen asetustiedostosta (node-run.js lukee PROXY_KEY:n ympäristöstä)
    assert.match(read(root, 'etc/systemd/system/priceshift-proxy.service'), /^EnvironmentFile=\/etc\/priceshift-proxy\.env$/m);
  });

  test('proxyn avain: aiempi 10.1-asennus ilman avainta saa avaimen päivityksessä, muut asetukset säilyvät', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    fs.mkdirSync(path.join(root, 'etc'), { recursive: true });
    fs.writeFileSync(path.join(root, 'etc/priceshift-proxy.env'), 'SRC=nordpool\nAREA=SE3\nENTSO_TOKEN=\nPORT=8080\n');
    const r = install(dir, root, '');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Using the saved settings: nordpool, area SE3, port 8080/, 'tallennettu portti säilyy (uusi oletus 8780 vain uusiin asennuksiin)');
    assert.match(r.stdout, /Key of the proxy created/);
    assert.equal(envOf(root), 'SRC=nordpool\nAREA=SE3\nENTSO_TOKEN=\nPORT=8080\nTLS_PORT=-\nPROXY_KEY=*\n');
  });

  test('HTTPS (v11): oletuksena portti 8743, itse allekirjoitettu varmenne vain rootille, palvelu saa sen LoadCredentialilla', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    const r = install(dir, root, 'nordpool\nFI\n\n\n');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Self-signed certificate created/);
    const tlsd = path.join(root, 'etc/priceshift-proxy');
    assert.equal(fs.statSync(tlsd).mode & 0o777, 0o700);
    for (const f of ['tls-cert.pem', 'tls-key.pem']) {
      assert.equal(fs.statSync(path.join(tlsd, f)).mode & 0o777, 0o600, f);
    }
    assert.match(read(root, 'etc/priceshift-proxy/tls-cert.pem'), /^-----BEGIN CERTIFICATE-----/);
    const unit = read(root, 'etc/systemd/system/priceshift-proxy.service');
    assert.match(unit, /^LoadCredential=tls-cert\.pem:\/etc\/priceshift-proxy\/tls-cert\.pem$/m);
    assert.match(unit, /^LoadCredential=tls-key\.pem:\/etc\/priceshift-proxy\/tls-key\.pem$/m);
    assert.match(unit, /^ExecStart=\S*node \/opt\/priceshift-proxy\/node-run\.js --src \$\{SRC\} --area \$\{AREA\} --port \$\{PORT\} --tls-cert %d\/tls-cert\.pem --tls-key %d\/tls-key\.pem --tls-port \$\{TLS_PORT\}$/m);
    assert.match(unit, /^DynamicUser=yes$/m);

    //Päivitys ja --reconfigure: sama varmenne
    const cert = read(root, 'etc/priceshift-proxy/tls-cert.pem');
    assert.equal(install(dir, root, '').status, 0);
    assert.equal(install(dir, root, '\n\n\n\n', ['--reconfigure']).status, 0);
    assert.equal(read(root, 'etc/priceshift-proxy/tls-cert.pem'), cert);
    assert.match(read(root, 'etc/priceshift-proxy.env'), /^TLS_PORT=8743$/m);
  });

  test('HTTPS: - = ei HTTPS:ää (ei varmennetta eikä LoadCredentialia), väärä vastaus kysytään uudelleen, oma portti', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    let r = install(dir, root, 'nordpool\nFI\n\nx\n-\n');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /a port number, or - for no HTTPS/);
    assert.match(read(root, 'etc/priceshift-proxy.env'), /^TLS_PORT=-$/m);
    assert.ok(!fs.existsSync(path.join(root, 'etc/priceshift-proxy')));
    const unit = read(root, 'etc/systemd/system/priceshift-proxy.service');
    assert.ok(!/LoadCredential|--tls/.test(unit), unit);
    //Myöhemmin päälle omalla portilla
    r = install(dir, root, '\n\n\n9443\n', ['--reconfigure']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(read(root, 'etc/priceshift-proxy.env'), /^TLS_PORT=9443$/m);
    assert.match(read(root, 'etc/systemd/system/priceshift-proxy.service'), /--tls-port \$\{TLS_PORT\}$/m);
  });

  test('proxyn avain: väärän muotoinen PROXY_KEY tiedostossa -> selvä virhe, ei asennusta', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    fs.mkdirSync(path.join(root, 'etc'), { recursive: true });
    fs.writeFileSync(path.join(root, 'etc/priceshift-proxy.env'), 'SRC=nordpool\nAREA=SE3\nENTSO_TOKEN=\nPORT=8080\nPROXY_KEY=abcd_efgh\n');
    const r = install(dir, root, '');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /PROXY_KEY in .*priceshift-proxy\.env: format xxxx-yyyy-zzzz \(0-9, a-z\)/);
    assert.ok(!fs.existsSync(path.join(root, 'opt/priceshift-proxy')));
    //Isot kirjaimet kelpaavat
    fs.writeFileSync(path.join(root, 'etc/priceshift-proxy.env'), 'SRC=nordpool\nAREA=SE3\nENTSO_TOKEN=\nPORT=8080\nPROXY_KEY=ABCD-EFGH-2345\n');
    assert.equal(install(dir, root, '').status, 0);
  });

  test('liitetty avain: välilyönnit ja \\r (Windows) poistetaan, tähdet vastaavat puhdasta avainta', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    const r = install(dir, root, 'entso\nFI\n \t testi-avain \r\n\n');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^\*{11} \(11\)$/m);
    assert.equal(envOf(root), 'SRC=entso\nAREA=FI\nENTSO_TOKEN=testi-avain\nPORT=8780\nTLS_PORT=8743\nPROXY_KEY=*\n');
  });

  test('Node.js ei käynnisty (libatomic1 puuttuu tai muu syy): selvä virhe ja ohje, ei asennusta', () => {
    const { tmp, dir } = extract();
    const root = path.join(tmp, 'root');
    const bin = path.join(tmp, 'bin');
    fs.mkdirSync(bin);
    const node = (msg) => fs.writeFileSync(path.join(bin, 'node'), `#!/bin/sh\necho "${msg}" >&2\nexit 127\n`, { mode: 0o755 });
    const run = () => spawnSync('bash', [path.join(dir, 'install.sh')], {
      input: 'nordpool\nSE3\n\n', encoding: 'utf8',
      env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH, PROXY_ROOT: root, PROXY_NO_SYSTEMD: '1' }
    });

    node('node: error while loading shared libraries: libatomic.so.1: cannot open shared object file: No such file or directory');
    let r = run();
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /libatomic\.so\.1 is missing\. On Debian and Ubuntu: sudo apt install -y libatomic1/);

    node('node: muu virhe');
    r = run();
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Node\.js does not start: node: muu virhe/);
    assert.ok(!fs.existsSync(path.join(root, 'etc/priceshift-proxy.env')));
  });

  test('tiedosto puuttuu kansiosta: selvä virhe, ei asennusta', () => {
    const { tmp, dir } = extract();
    fs.unlinkSync(path.join(dir, 'proxy-entso.js'));
    const root = path.join(tmp, 'root');
    const r = install(dir, root, 'nordpool\nSE3\n\n');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /proxy-entso\.js not found/);
    assert.ok(!fs.existsSync(path.join(root, 'etc/priceshift-proxy.env')));
  });
});
