// v0.35.2: cierre inesperado → modo seguro + aviso; 10 batallas con apertura (CPU ×6); pantalla de Diagnóstico.
// Uso: npx vite --port 5174 &  PW=/ruta/playwright/index.mjs node scripts/diag-e2e.mjs [--shots=/dir]
const { chromium, devices } = await import(process.env.PW ?? 'playwright');
const url = process.env.URL ?? 'http://localhost:5174/';
const shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ ...devices['Pixel 5'] });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
let bad = 0;
const fail = (m) => { console.log('FALLO:', m); bad++; };
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(url);
await page.waitForFunction(() => window.__dev?.newGame);
await page.evaluate(() => window.__dev.newGame('guerrero'));
await page.waitForFunction(() => window.__game && window.__app);
await page.waitForTimeout(1500);

// 1. Diez batallas desde el mapa con apertura.
let slow = 0;
page.on('framenavigated', (f) => { if (f === page.mainFrame()) console.log('NAV', f.url()); });
for (let i = 0; i < Number(process.env.N ?? 10); i++) {
  const t0 = Date.now();
  await page.evaluate(() => {
    const g = window.__game;
    let e = null;
    for (const [dx, dy] of [[2, -2], [3, -2], [2, 2], [-2, -2], [3, 0], [0, 3]]) { e = g.spawnEnemy('goblin', g.playerPos.x + dx, g.playerPos.y + dy); if (e) break; }
    g.startEncounter(e, 'player', { kind: 'attack', id: 'ataque', targetUid: e.uid }, 'neutro');
  });
  await page.waitForFunction(() => window.__app.scene && window.__app.scene.everReady, null, { timeout: 90000 }).catch(() => fail('batalla ' + i + ' no arrancó'));
  slow = Math.max(slow, Date.now() - t0); console.log('batalla', i, Date.now() - t0, 'ms');
  const g = await page.evaluate(() => window.__dev.gpu());
  if (!g.suspended) fail('mapa sin suspender en ' + i);
  await page.evaluate(() => { window.__app.scene?.d.onFinish(); window.__game.battle = null; window.__game.pendingBattle = null; });
  await page.waitForTimeout(400);
}
const end = await page.evaluate(() => window.__dev.gpu());
console.log('10 batallas ok; arranque máx. ms', slow, 'contextos', end.contexts, 'recursos', end.resources);
if (end.contexts > 1) fail('contextos vivos ' + end.contexts);

// 2. Cierre inesperado en «iniciando-batalla»: se recarga sin limpiar la marca.
// Un cierre real no dispara pagehide: la marca sucia se siembra justo antes de que arranque la app.
await page.addInitScript(() => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('ecos.diag.phase', JSON.stringify({ phase: 'iniciando-batalla', stage: 'malla 1,0', t: Date.now() - 3000, clean: false, v: '0.35.1', crashes: 0 }));
});
await page.reload();
await page.waitForFunction(() => window.__dev?.newGame);
await page.waitForSelector('.modal', { timeout: 10000 }).catch(() => fail('no hay aviso de cierre'));
const txt = await page.evaluate(() => document.querySelector('.modal')?.textContent ?? '');
console.log('aviso:', txt.slice(0, 160));
if (!/modo seguro/i.test(txt) || !/GPU-CRS-1/.test(txt)) fail('aviso sin modo seguro/código');
if (shots) await page.screenshot({ path: shots + '/aviso.png' });
const safe = await page.evaluate(() => localStorage.getItem('ecos.diag.safe'));
if (!safe) fail('marca persistente no guardada');
await page.reload();
await page.waitForFunction(() => window.__dev?.newGame);
await page.waitForTimeout(500);
await page.evaluate(() => window.__dev.newGame('guerrero'));
await page.waitForFunction(() => window.__game && window.__app);
await page.evaluate(() => window.__dev.fight('pradera', ['goblin', 'goblin']));
await page.waitForFunction(() => window.__app.scene && window.__app.scene.everReady, null, { timeout: 40000 }).catch(() => fail('batalla en modo seguro'));
const plan = await page.evaluate(() => ({ flat: window.__app.scene.b3.flatMode, safe: window.__app.eff.quality }));
console.log('modo seguro persistente: batalla simple =', plan.flat, 'calidad', plan.safe);
if (!plan.flat || plan.safe !== 'baja') fail('el perfil seguro no se aplicó');
if (shots) await page.screenshot({ path: shots + '/segura.png' });
await page.evaluate(() => window.__app.scene.d.onFinish());

// 3. Diagnóstico
await page.evaluate(() => window.__app.setScreen(window.__diagScreen?.()));
const rep = await page.evaluate(async () => {
  const m = await import('/src/ui/diagnostics.ts');
  return m.reportText();
});
console.log(rep.split('\n').slice(0, 8).join('\n'));
if (!/Memoria:/.test(rep) || !/últimos eventos/.test(rep)) fail('informe incompleto');
await browser.close();
console.log(bad ? `KO (${bad})` : 'OK');
process.exit(bad ? 1 : 0);
