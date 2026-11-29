// Tool tests: the pure helpers of the launcher (tools/launch-lib.mjs), and since wave 18 how it is started on Windows:
// the README block "First run on Windows", play-windows.cmd run on a copy in a folder of its own (nothing is installed:
// the question is answered N, and the answer Y goes to an npm stand-in) and tools/play.mjs started from another folder
// with --no-window (the server only). The browser window and PowerShell are not tested here.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, assert } from '../harness.mjs';
import { browserArgs, gpuOptions, originAllowed, findBrowser, effectiveChoice, entryFor } from '../../tools/launch-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// ---- browserArgs
test('browserArgs: app window, own profile, no first-run noise', () => {
  const a = browserArgs({ choice: 'default', profile: 'C:\\Users\\p\\AppData\\Local\\OperationAsh\\browser', url: 'http://127.0.0.1:5180/' });
  assert.ok(a.includes('--app=http://127.0.0.1:5180/'));
  assert.ok(a.includes('--user-data-dir=C:\\Users\\p\\AppData\\Local\\OperationAsh\\browser'));
  assert.ok(a.includes('--no-first-run'));
  assert.ok(!a.includes('--force_high_performance_gpu'), 'the default choice leaves the browser alone');
});

test('browserArgs: the fast graphics card is one key, nothing else changes', () => {
  const base = { profile: 'P', url: 'http://127.0.0.1:5180/' };
  const high = browserArgs({ ...base, choice: 'high' });
  const dflt = browserArgs({ ...base, choice: 'default' });
  assert.ok(high.includes('--force_high_performance_gpu'));
  assert.deepEqual(high.filter((x) => x !== '--force_high_performance_gpu'), dflt);
});

test('browserArgs: an unknown choice is the default one', () => {
  assert.ok(!browserArgs({ choice: 'nvidia', profile: 'P', url: 'u' }).includes('--force_high_performance_gpu'));
  assert.ok(!browserArgs({ profile: 'P', url: 'u' }).includes('--force_high_performance_gpu'));
});

// ---- gpuOptions
test('gpuOptions: laptop with a card and built-in graphics offers both, fast first', () => {
  const o = gpuOptions(['Intel(R) Iris(R) Xe Graphics', 'NVIDIA GeForce RTX 4070 Laptop GPU']);
  assert.deepEqual(o, [
    { id: 'high', name: 'NVIDIA GeForce RTX 4070 Laptop GPU', kind: 'discrete' },
    { id: 'default', name: 'Intel Iris Xe Graphics', kind: 'integrated' },
  ]);
});

test('gpuOptions: one graphics card leaves nothing to choose', () => {
  assert.deepEqual(gpuOptions(['Intel(R) UHD Graphics 630']), [{ id: 'default', name: 'Intel UHD Graphics 630', kind: 'integrated' }]);
  assert.deepEqual(gpuOptions(['NVIDIA GeForce GTX 1060']), [{ id: 'default', name: 'NVIDIA GeForce GTX 1060', kind: 'discrete' }]);
});

test('gpuOptions: the software adapter and empty names do not count; nothing found is an empty list', () => {
  const o = gpuOptions(['Microsoft Basic Render Driver', '', 'AMD Radeon RX 6800', null]);
  assert.deepEqual(o.map((x) => x.id), ['default']);
  assert.equal(o[0].name, 'AMD Radeon RX 6800');
  assert.deepEqual(gpuOptions([]), []);
  assert.deepEqual(gpuOptions(undefined), []);
});

test('gpuOptions: a virtual display does not take the place of the built-in graphics', () => {
  const o = gpuOptions(['Parsec Virtual Display Adapter', 'Intel(R) Iris(R) Xe Graphics', 'NVIDIA GeForce RTX 4070 Laptop GPU']);
  assert.equal(o.find((x) => x.id === 'default').name, 'Intel Iris Xe Graphics');
});

test('effectiveChoice: a saved choice that this machine cannot offer falls back', () => {
  const both = gpuOptions(['Intel(R) Iris(R) Xe Graphics', 'NVIDIA GeForce RTX 4070 Laptop GPU']);
  const one = gpuOptions(['Intel(R) UHD Graphics']);
  assert.equal(effectiveChoice('default', both), 'default');
  assert.equal(effectiveChoice(undefined, both), 'high', 'no saved choice: the fast card when there is one');
  assert.equal(effectiveChoice('high', one), 'default');
  assert.equal(effectiveChoice('garbage', one), 'default');
});

// ---- originAllowed
test('originAllowed: only the launcher page itself', () => {
  assert.equal(originAllowed('http://127.0.0.1:5180', 5180), true);
  assert.equal(originAllowed('http://localhost:5180', 5180), true);
  assert.equal(originAllowed('http://127.0.0.1:5181', 5180), false, 'another port');
  assert.equal(originAllowed('https://127.0.0.1:5180', 5180), false, 'another scheme');
  assert.equal(originAllowed('http://evil.example', 5180), false);
  assert.equal(originAllowed('http://127.0.0.1:5180.evil.example', 5180), false);
  assert.equal(originAllowed('http://evil.example/http://127.0.0.1:5180', 5180), false);
  assert.equal(originAllowed('null', 5180), false);
  assert.equal(originAllowed('', 5180), false);
  assert.equal(originAllowed(undefined, 5180), false, 'a request without Origin is not the page');
});

// ---- findBrowser
const WIN = { PROGRAMFILES: 'C:\\Program Files', 'PROGRAMFILES(X86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\p\\AppData\\Local' };
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

test('findBrowser: Chrome first, then Edge, then nothing', () => {
  assert.deepEqual(findBrowser(WIN, () => true), { name: 'chrome', path: CHROME });
  assert.deepEqual(findBrowser(WIN, (p) => p === EDGE), { name: 'edge', path: EDGE });
  assert.equal(findBrowser(WIN, () => false), null);
});

test('findBrowser: Chrome in the user folder, and an environment with no Program Files', () => {
  const user = 'C:\\Users\\p\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe';
  assert.deepEqual(findBrowser(WIN, (p) => p === user), { name: 'chrome', path: user });
  assert.equal(findBrowser({}, () => true), null, 'no variables, no guesses');
});

// ---- entryFor: what play.mjs serves at the address it opens

test('entryFor: the game itself where three.js is installed, else the built single file, else nothing', () => {
  assert.equal(entryFor({ hasThree: true, hasDist: true }), 'game');
  assert.equal(entryFor({ hasThree: true, hasDist: false }), 'game', 'the built file is not needed when the game runs from source');
  assert.equal(entryFor({ hasThree: false, hasDist: true }), 'dist');
  assert.equal(entryFor({ hasThree: false, hasDist: false }), 'none');
});

test('entryFor: missing facts are no facts', () => {
  assert.equal(entryFor({}), 'none');
  assert.equal(entryFor(), 'none');
  assert.equal(entryFor({ hasDist: true }), 'dist');
});

// ---- README: the block for the first run on Windows

/** The README block under the heading that holds `title`: its text, what stands before it and the rest after it. */
function readmeBlock(title) {
  const text = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').replace(/\r\n/g, '\n');
  const heading = new RegExp('^(#+) [^\\n]*' + title + '[^\\n]*\\n', 'm').exec(text);
  assert.ok(heading, 'README has a heading with "' + title + '"');
  const lineStart = heading.index, level = heading[1].length;
  const rest = text.slice(lineStart + heading[0].length);
  const next = new RegExp('^#{1,' + level + '} ', 'm').exec(rest);
  return { block: next ? rest.slice(0, next.index) : rest, before: text.slice(0, lineStart), after: next ? rest.slice(next.index) : '' };
}

test('README: "First run on Windows / Первый запуск на Windows" follows the Play list and names every step, in both languages', () => {
  const { block, before, after } = readmeBlock('First run on Windows');
  assert.ok(before.includes('## Play') && !before.includes('### Play on a phone'), 'the block comes after the Play list and before the phone section');
  assert.ok(after.startsWith('### Play on a phone'), 'the phone section follows the block');
  assert.equal(readmeBlock('Первый запуск на Windows').block, block, 'the Russian title is on the same heading');
  // what to install, where to open the console, the commands: the same in both languages
  for (const need of ['Node.js', 'LTS', 'Chrome', 'Edge', 'PowerShell', 'npm install', 'npm run play', 'ENOENT', 'package.json',
    'C:\\Users\\', 'cd "', 'npm --prefix "', 'node "', 'tools\\play.mjs', 'play-windows.cmd', 'dist/game.html']) {
    assert.ok(block.includes(need), 'the block names ' + need);
  }
  const lines = block.split('\n');
  const russian = lines.filter((l) => /[А-Яа-я]{4,}/.test(l)), english = lines.filter((l) => /\b(the|you|then|once)\b/i.test(l) && !/[А-Яа-я]/.test(l));
  assert.ok(russian.length >= 6, 'Russian lines: ' + russian.length);
  assert.ok(english.length >= 5, 'English lines: ' + english.length);
  assert.ok(russian.some((l) => l.includes('ENOENT')) && english.some((l) => l.includes('ENOENT')), 'the ENOENT explanation is in both languages');
  assert.ok(block.includes('Поставить пакеты сейчас? (Y/N)'), 'the question play-windows.cmd asks, as the player will see it');
});

// ---- play-windows.cmd on a copy in a folder of its own (Windows only: it is a cmd.exe script)

const onWindows = process.platform === 'win32';
const CMD = path.join(ROOT, 'play-windows.cmd');
const ASK = 'Поставить пакеты сейчас? (Y/N)';

/** A fresh folder whose name has spaces and brackets; fn(dir), then the folder is removed. */
function inTempFolder(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ash first run (test) '));
  try { return fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
/**
 * Runs a copy of play-windows.cmd in `dir` (line ends as asked) and answers `answer` to its question; what it printed.
 * `choiceExit`: the line that calls choice is replaced by `cmd /c exit <code>`, so that the script sees that code of choice (a keyboard gives choice
 * only 1 for Y and 2 for N; its documentation says 0 for Ctrl+C or Ctrl+Break and 255 for an error). `exact`: no line end is sent after the answer.
 */
function runCmd(dir, answer, { crlf = false, env = process.env, choiceExit = null, exact = false } = {}) {
  let src = fs.readFileSync(CMD, 'utf8').replace(/\r\n/g, '\n');
  if (choiceExit !== null) {
    assert.ok(src.includes('choice /c YN /n'), 'the script calls choice /c YN /n');
    src = src.replace('choice /c YN /n', 'cmd /c exit ' + choiceExit);
  }
  fs.writeFileSync(path.join(dir, 'play-windows.cmd'), crlf ? src.replace(/\n/g, '\r\n') : src);
  const r = spawnSync('cmd.exe', ['/d', '/c', path.join(dir, 'play-windows.cmd')], { cwd: dir, input: exact ? answer : answer + '\r\n', timeout: 60000, env });
  return r.stdout.toString('utf8') + r.stderr.toString('utf8');
}
/** An npm of our own first on the PATH of the copy: it writes down how it was called and installs nothing. Returns the environment to run with. */
function npmStandIn(dir) {
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'npm.cmd'), '@echo off\r\necho %*> "%CD%\\npm-called.txt"\r\n');
  const env = { ...process.env };
  const key = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'PATH';
  env[key] = bin + path.delimiter + env[key];
  return env;
}

test('play-windows.cmd is plain ASCII: cmd.exe misreads a batch file with other bytes and Unix line ends', () => {
  const bytes = [...fs.readFileSync(CMD)];
  const bad = bytes.findIndex((b) => b > 126 || (b < 32 && b !== 10 && b !== 13 && b !== 9));
  assert.equal(bad, -1, 'a byte outside ASCII at ' + bad);
});

for (const [name, crlf] of [['Unix', false], ['Windows', true]]) {
  test(`play-windows.cmd (${name} line ends): without packages it names the folder, asks, and on N installs nothing and offers dist\\game.html`, () => {
    if (!onWindows) return;
    inTempFolder((dir) => {
      const out = runCmd(dir, 'N', { crlf });
      assert.ok(out.includes(dir), 'it names the folder it runs in, ' + dir + ': ' + JSON.stringify(out));
      assert.ok(out.includes(ASK), 'it asks: ' + JSON.stringify(out));
      assert.ok(out.includes('dist\\game.html'), 'it offers the built file');
      assert.ok(!out.includes('npm'), 'it ran no npm: ' + out);
      assert.deepEqual(fs.readdirSync(dir), ['play-windows.cmd'], 'nothing was installed or written');
    });
  });
}

test('play-windows.cmd: on Y it runs npm install --omit=dev, and only then starts the launcher', () => {
  if (!onWindows) return;
  inTempFolder((dir) => {
    const out = runCmd(dir, 'Y', { env: npmStandIn(dir) });
    assert.equal(fs.readFileSync(path.join(dir, 'npm-called.txt'), 'utf8').trim(), 'install --omit=dev');
    assert.ok(out.includes('play.mjs'), 'the launcher is started after the install (it is not in this folder, so node says so): ' + out);
    assert.ok(!fs.existsSync(path.join(dir, 'node_modules')), 'the stand-in installed nothing');
  });
});

// choice answers 1 to Y and 2 to N; anything else is no consent. Ctrl+C is 0 in its documentation and an error 255 (no answer to read gives it), and `if errorlevel 2` alone
// (a refusal at 2 and up) let 0 through to the install: the install is for exactly 1.
for (const code of [0, 3, 255]) {
  test(`play-windows.cmd: choice that answers ${code} (neither Y nor N) is no consent: nothing is installed, the folder stays as it was, the launcher does not start`, () => {
    if (!onWindows) return;
    inTempFolder((dir) => {
      const out = runCmd(dir, '', { env: npmStandIn(dir), choiceExit: code });
      assert.ok(!fs.existsSync(path.join(dir, 'npm-called.txt')), 'npm was called with no Y: ' + out);
      assert.ok(out.includes('dist\\game.html'), 'it offers the built file, as it does for N: ' + out);
      assert.ok(!out.includes('play.mjs'), 'the launcher was not started: ' + out);
      assert.deepEqual(fs.readdirSync(dir).sort(), ['bin', 'play-windows.cmd'], 'nothing was installed or written');
    });
  });
}

test('play-windows.cmd: choice that has no answer to read (a closed input) is no consent either, with the real choice', () => {
  if (!onWindows) return;
  inTempFolder((dir) => {
    const out = runCmd(dir, '', { env: npmStandIn(dir), exact: true });
    assert.ok(!fs.existsSync(path.join(dir, 'npm-called.txt')), 'npm was called with no answer: ' + out);
    assert.ok(out.includes('dist\\game.html') && !out.includes('play.mjs'), out);
  });
});

test('play-windows.cmd: with the packages in place it asks nothing and starts the launcher', () => {
  if (!onWindows) return;
  inTempFolder((dir) => {
    fs.mkdirSync(path.join(dir, 'node_modules', 'three'), { recursive: true });
    const out = runCmd(dir, 'N');
    assert.ok(!out.includes(ASK) && !out.includes('npm'), 'no question: ' + out);
    assert.ok(out.includes('play.mjs'), 'node was told to start tools\\play.mjs: ' + out);
  });
});

// ---- tools/play.mjs started from another folder (--no-window: the server only)

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});

/** Starts `node <script> --no-window --port N` in `cwd`: {url, log(), stop()} once it has said where it serves. */
async function startLauncher(script, cwd) {
  const port = await freePort();
  const home = path.join(os.tmpdir(), 'ash-launcher-test');
  const child = spawn(process.execPath, [script, '--no-window', '--port', String(port)], { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, OPERATION_ASH_HOME: home } });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const url = `http://127.0.0.1:${port}/`;
  const started = Date.now();
  while (!log.includes(url)) {
    if (child.exitCode !== null || Date.now() - started > 15000) { child.kill(); throw new Error('the launcher did not start: ' + log); }
    await new Promise((r) => setTimeout(r, 25));
  }
  return { url, log: () => log, stop: () => new Promise((r) => { child.once('exit', r); child.kill(); }) };
}

/** A game folder with only the launcher's own files in it: no node_modules, and a built page when `page` is given. */
function bareGameFolder(dir, page) {
  for (const f of ['tools/play.mjs', 'tools/serve-lib.mjs', 'tools/launch-lib.mjs', 'src/core/gpu.js']) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  if (page) { fs.mkdirSync(path.join(dir, 'dist')); fs.writeFileSync(path.join(dir, 'dist', 'game.html'), page); }
}

test('play.mjs: started by its full path from another folder it finds the game, not the folder it was started in', async () => {
  const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'ash elsewhere '));
  const run = await startLauncher(path.join(ROOT, 'tools', 'play.mjs'), elsewhere);
  try {
    const res = await fetch(run.url);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), 'the page of the game folder');
    const info = await (await fetch(run.url + 'launcher/info')).json();
    assert.equal(info.launcher, true, 'the launcher answers its own routes');
  } finally { await run.stop(); fs.rmSync(elsewhere, { recursive: true, force: true }); }
});

test('play.mjs: without node_modules\\three it serves dist/game.html at the same address', async () => {
  const game = fs.mkdtempSync(path.join(os.tmpdir(), 'ash bare game '));
  const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'ash elsewhere '));
  bareGameFolder(game, '<!doctype html><title>BUILT-GAME-PAGE</title>');
  const run = await startLauncher(path.join(game, 'tools', 'play.mjs'), elsewhere);
  try {
    const res = await fetch(run.url);
    assert.equal(res.status, 200);
    assert.ok((res.headers.get('content-type') || '').startsWith('text/html'));
    assert.ok((await res.text()).includes('BUILT-GAME-PAGE'), 'the built page at /');
    assert.equal((await fetch(run.url + 'launcher/info')).status, 200, 'the page can still ask the launcher');
    assert.ok(/dist/.test(run.log()), 'it says it serves the built file: ' + run.log());
  } finally { await run.stop(); fs.rmSync(game, { recursive: true, force: true }); fs.rmSync(elsewhere, { recursive: true, force: true }); }
});

test('play.mjs: without node_modules\\three and without dist/game.html it says what to do and stops', () => {
  const game = fs.mkdtempSync(path.join(os.tmpdir(), 'ash bare game '));
  try {
    bareGameFolder(game, null);
    const r = spawnSync(process.execPath, [path.join(game, 'tools', 'play.mjs'), '--no-window', '--port', '5999'], { cwd: os.tmpdir(), timeout: 15000, encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.ok(r.stdout.includes('npm install'), r.stdout);
    assert.ok(r.stdout.includes(game), 'it names the folder: ' + r.stdout);
  } finally { fs.rmSync(game, { recursive: true, force: true }); }
});
