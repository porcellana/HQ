// Auditoría táctil (no va al CI): recorre menús con gestos táctiles reales (CDP).
// Uso: npx vite --port 5175 &  ;  node scripts/touch-audit.mjs [url] [--shots]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium, devices } = pw;
const URL = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://localhost:5175/';
const SHOTS = process.argv.includes('--shots');
const results = [];
const check = (name, ok, info = '') => { results.push([name, ok]); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${info}`); };

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...devices['Pixel 5'] });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERR', e.message));
const cdp = await ctx.newCDPSession(page);
const sleep = (ms) => page.waitForTimeout(ms);

async function touch(type, x, y) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
}
/** Arrastre con pasos (como un dedo). `hold` ms antes de empezar a mover. */
async function drag(x, y0, y1, { steps = 12, stepMs = 16, x1 = x, hold = 0 } = {}) {
  await touch('touchStart', x, y0);
  if (hold) await sleep(hold);
  for (let i = 1; i <= steps; i++) { await touch('touchMove', x + ((x1 - x) * i) / steps, y0 + ((y1 - y0) * i) / steps); await sleep(stepMs); }
  await touch('touchEnd', x1, y1);
}
async function tap(x, y) { await touch('touchStart', x, y); await sleep(40); await touch('touchEnd', x, y); }
async function tapEl(sel, nth = 0) {
  const r = await page.evaluate(([s, n]) => { const e = document.querySelectorAll(s)[n]; if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, [sel, nth]);
  if (!r) return false;
  await tap(r.x, r.y); await sleep(120); return true;
}
const camState = () => page.evaluate(() => { const g = window.__game; return JSON.stringify([g.state.player.pos, window.__app.r3d?.camYaw, window.__app.r3d?.camPitch, window.__app.r3d?.zoom]); });

await page.goto(URL);
await page.waitForFunction(() => window.__dev);
await page.evaluate(async () => {
  window.__dev.newGame('guerrero', 'aldea');
  await new Promise((r) => setTimeout(r, 1500));
});
await sleep(800);

/** Rellena la mochila con muchos objetos. */
await page.evaluate(async () => {
  const g = window.__game;
  const { ITEMS } = await import('/src/data/registry.ts').catch(() => ({}));
  window.__fillInv?.();
});

/** Abre una pantalla y devuelve el contenedor desplazable. */
async function open(fn) {
  await page.evaluate(fn);
  await sleep(700);
}
async function scrollerInfo() {
  return page.evaluate(() => {
    const cands = [...document.querySelectorAll('#ui *')].filter((e) => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 4 && e.clientHeight > 80; });
    const e = cands.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { cls: e.className, st: e.scrollTop, max: e.scrollHeight - e.clientHeight, x: r.left + r.width / 2, top: r.top, bottom: r.bottom };
  });
}
const panelY = () => page.evaluate(() => document.querySelector('.sheet-panel')?.getBoundingClientRect().top ?? null);
const screenOpen = () => page.evaluate(() => !!document.querySelector('#ui .sheet-back, #ui .screen'));

async function audit(name, openFn, closeFn) {
  await open(openFn);
  if (SHOTS) await page.screenshot({ path: `/tmp/claude-0/shots/ta_${name}_0.png` });
  const cam0 = await camState();
  const y0 = await panelY();
  let s = await scrollerInfo();
  if (!s) { check(`${name}: hay scroll`, true, '(contenido cabe)'); await closeFn?.(); return; }
  // Deslizar hasta el final con gestos (varios).
  for (let i = 0; i < 40; i++) {
    s = await scrollerInfo();
    if (s.st >= s.max - 1) break;
    await drag(s.x, Math.min(s.bottom - 40, 700), Math.max(s.top + 40, 300), { steps: 10 });
    await sleep(350);
  }
  s = await scrollerInfo();
  check(`${name}: llega al final con gestos`, s.st >= s.max - 2, `st=${s.st}/${s.max}`);
  { const y1 = await panelY(); check(`${name}: hoja no se movió`, Math.abs(y1 - y0) < 6, `${y0}->${y1}`); }
  check(`${name}: mapa no se movió`, (await camState()) === cam0);
  check(`${name}: sigue abierto`, await screenOpen());
  // Último elemento interactivo alcanzable (no tapado por el borde).
  const last = await page.evaluate(() => {
    const sc = [...document.querySelectorAll('#ui *')].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 4 && e.clientHeight > 80).sort((a, b) => b.clientHeight - a.clientHeight)[0];
    const bs = [...sc.querySelectorAll('button')].filter((b) => b.offsetParent);
    const b = bs[bs.length - 1];
    if (!b) return null;
    const r = b.getBoundingClientRect(), sr = sc.getBoundingClientRect();
    return { text: b.textContent.trim().slice(0, 20), visible: r.bottom <= sr.bottom + 1 && r.top >= sr.top - 1, h: r.height, bottomGap: sr.bottom - r.bottom };
  });
  if (last) check(`${name}: último botón visible y ≥40px`, last.visible && last.h >= 40, JSON.stringify(last));
  // Arrastrar desde asa hacia abajo poco: no cierra; mucho: cierra.
  if (await page.$('.sheet-grab')) {
    const g = await page.evaluate(() => { const r = document.querySelector('.sheet-grab').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await drag(g.x, g.y, g.y + 40, { steps: 6 }); await sleep(400);
    check(`${name}: arrastre corto del asa no cierra`, await screenOpen());
    await drag(g.x, g.y, g.y + 260, { steps: 12 }); await sleep(600);
    check(`${name}: arrastre largo del asa cierra`, !(await screenOpen()));
  } else await closeFn?.();
  await sleep(300);
}

const LIST = {
  inventario: () => window.__app.showInventory(),
  ficha: () => window.__app.showSheet(),
  misiones: () => window.__app.showJournal(),
  mascotas: () => window.__app.showPets(),
  ajustes: () => window.__app.showSettings(() => window.__app.setScreen(null)),
};
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
for (const [n, fn] of Object.entries(LIST)) {
  if (only && only !== n) continue;
  await audit(n, fn, () => page.evaluate(() => window.__app.setScreen(null)));
}

// ------------------------------------------------ extras
const metrics = async () => { await cdp.send('HeapProfiler.collectGarbage'); await sleep(200); await cdp.send('HeapProfiler.collectGarbage'); const { metrics } = await cdp.send('Performance.getMetrics'); const m = Object.fromEntries(metrics.map((x) => [x.name, x.value])); return { listeners: m.JSEventListeners, nodes: m.Nodes }; };
if (!only || only === 'fugas') {
  await cdp.send('Performance.enable');
  await page.evaluate(() => window.__app.setScreen(null));
  await sleep(300);
  const m0 = await metrics();
  for (let i = 0; i < 50; i++) await page.evaluate(() => { const a = window.__app; a.showInventory(); a.setScreen(null); a.showSheet(); a.setScreen(null); a.showJournal(); a.setScreen(null); });
  await sleep(500);
  await page.evaluate(() => { window.gc?.(); });
  const m1 = await metrics();
  check('fugas: oyentes no crecen (50 ciclos x3 menús)', m1.listeners - m0.listeners < 120, `${m0.listeners}->${m1.listeners}`);
  check('fugas: nodos DOM no crecen', m1.nodes - m0.nodes < 400, `${m0.nodes}->${m1.nodes}`);
}
if (!only || only === 'toques') {
  // Toque tras scroll activa el botón correcto; arrastrar sobre un botón NO lo activa.
  await page.evaluate(() => { window.__app.showSheet(); });
  await sleep(700);
  await page.evaluate(() => { window.__clicks = []; document.addEventListener('click', (e) => window.__clicks.push((e.target.closest('button')?.textContent ?? e.target.className).trim().slice(0, 20)), true); });
  let s = await scrollerInfo();
  const sy = (s.top + s.bottom) / 2;
  // Arrastre que empieza sobre un botón/fila: no debe producir clic.
  const bpos = await page.evaluate(() => { const b = [...document.querySelectorAll('.sheet-panel button')].find((b) => { const r = b.getBoundingClientRect(); return r.top > 200 && r.bottom < 600; }); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (bpos) {
    await drag(bpos.x, bpos.y, bpos.y - 150, { steps: 10 });
    await sleep(300);
    const clicks = await page.evaluate(() => window.__clicks.length);
    check('toques: arrastrar sobre un botón no lo activa', clicks === 0, `clicks=${clicks}`);
  }
  // Scroll al final y tocar el botón Cerrar (el último).
  for (let i = 0; i < 30; i++) { s = await scrollerInfo(); if (s.st >= s.max - 1) break; await drag(s.x, s.bottom - 40, s.top + 40, { steps: 10 }); await sleep(250); }
  const cl = await page.evaluate(() => { const b = [...document.querySelectorAll('.sheet-panel button')].filter((x) => /cerrar/i.test(x.textContent)).pop(); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await tap(cl.x, cl.y); await sleep(600);
  check('toques: tocar Cerrar tras scroll cierra la hoja', !(await screenOpen()));
  // Pulsación larga: no se dispara mientras se arrastra despacio.
  await page.evaluate(() => { window.__app.showInventory(); });
  await sleep(700);
  const hp = await page.evaluate(() => { const b = document.querySelector('.sheet-panel .pc-hold'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (hp) {
    await drag(hp.x, hp.y, hp.y - 60, { steps: 12, stepMs: 60 });
    check('toques: arrastre lento no abre tarjeta de propiedades', !(await page.$('.pc.on')));
    await touch('touchStart', hp.x, hp.y); await sleep(600);
    check('toques: pulsación larga quieta abre la tarjeta', !!(await page.$('.pc')));
    await touch('touchEnd', hp.x, hp.y); await sleep(300);
  }
  await page.evaluate(() => window.__app.setScreen(null));
}
if (!only || only === 'batalla') {
  await page.evaluate(() => { const g = window.__game; const p = g.playerPos; const e = g.spawnEnemy('goblin', p.x + 1, p.y + 1); g.startEncounter(e); });
  await sleep(4500);
  const ok = await tapEl('.b-menu button', 1); // Habilidad
  await sleep(600);
  check('batalla: se abre la hoja de habilidades', !!(await page.$('.bm-sheet.open')), String(ok));
  if (SHOTS) await page.screenshot({ path: '/tmp/claude-0/shots/ta_batalla.png' });
  const g = await page.evaluate(() => { const e = document.querySelector('.bm-grid'); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, t: r.top, b: r.bottom, over: e.scrollHeight - e.clientHeight, cells: e.querySelectorAll('.bm-cell').length, cellH: e.querySelector('.bm-cell')?.getBoundingClientRect().height }; });
  check('batalla: celdas >= 44px', (g.cellH ?? 0) >= 44, JSON.stringify(g));
  if (g.over > 4) { await drag(g.x, g.b - 20, g.t + 20, { steps: 10 }); await sleep(400); check('batalla: la lista de habilidades se desplaza', (await page.evaluate(() => document.querySelector('.bm-grid').scrollTop)) > 0); }
  // pestañas: tocar la segunda
  const tabs = await page.evaluate(() => document.querySelectorAll('.bm-tab').length);
  if (tabs > 1) { await tapEl('.bm-tab', 1); await sleep(300); check('batalla: tocar una pestaña la activa', await page.evaluate(() => document.querySelectorAll('.bm-tab')[1].classList.contains('on'))); }
  // arrastrar asa cierra
  const hd = await page.evaluate(() => { const r = document.querySelector('.bm-grip').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 2 }; });
  await drag(hd.x, hd.y, hd.y + 120, { steps: 10 }); await sleep(500);
  check('batalla: arrastrar la cabecera cierra la hoja', !(await page.$('.bm-sheet.open')));
}
const bad = results.filter((r) => !r[1]).length;
console.log(bad ? `\n${bad} FALLOS` : '\nTODO OK');
await browser.close();
process.exitCode = bad ? 1 : 0;
