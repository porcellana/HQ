// Regresión de fugas (v0.35.1): abre/cierra N batallas y comprueba que recursos GL y contextos no crecen.
// Uso: npx vite --port 5174 &  node scripts/battle-leak.mjs [N] [--flat|--oom] [--shot=ruta.png]
const { chromium, devices } = await import(process.env.PW ?? 'playwright');

const N = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 20);
const mode = process.argv.includes('--oom') ? 'oom' : 'normal';
const shot = process.argv.find((a) => a.startsWith('--shot='))?.slice(7);
const url = process.env.URL ?? 'http://localhost:5174/';

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ ...devices['Pixel 5'] });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
if (mode === 'oom') {
  // Simula memoria justa: el contexto WebGL2 de la batalla (el 2.º canvas) falla siempre.
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) {
      if (t === 'webgl2' && this.classList.contains('b-gl')) return null;
      return orig.call(this, t, ...a);
    };
  });
}
await page.goto(url);
await page.waitForFunction(() => window.__dev?.newGame);
await page.evaluate(() => window.__dev.newGame('guerrero'));
await page.waitForFunction(() => window.__game && window.__app);
await page.waitForTimeout(800);

const gpu = () => page.evaluate(() => window.__dev.gpu());
const base = await gpu();
console.log('base', JSON.stringify(base));
let last = base, bad = 0;
for (let i = 0; i < N; i++) {
  await page.evaluate((i) => window.__dev.fight(['pradera', 'bosque', 'cueva'][i % 3], ['goblin', 'goblin', 'goblin'].slice(0, 1 + (i % 3))), i);
  await page.waitForFunction(() => window.__dev.gpu().scene, null, { timeout: 8000 });
  await page.waitForTimeout(250);
  const during = await gpu();
  if (i === 0 && shot) await page.screenshot({ path: shot });
  if (!during.suspended) { console.log('FALLO: el mapa no se suspendió', JSON.stringify(during)); bad++; }
  if (mode === 'oom' && during.attempts < 2) { console.log('FALLO: no hubo reintento', JSON.stringify(during)); bad++; }
  await page.evaluate(() => window.__app.scene.d.onFinish());
  await page.waitForTimeout(250);
  last = await gpu();
}
console.log('final', JSON.stringify(last));
if (last.contexts > base.contexts) { console.log('FALLO: contextos vivos crecen', base.contexts, '->', last.contexts); bad++; }
if (last.resources > base.resources + 60) { console.log('FALLO: recursos GL crecen', base.resources, '->', last.resources); bad++; }
if (last.suspended) { console.log('FALLO: el mapa sigue suspendido'); bad++; }
await browser.close();
console.log(bad ? `KO (${bad})` : 'OK');
process.exit(bad ? 1 : 0);
