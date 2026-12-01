/** Pantalla «Diagnóstico» (Ajustes → Ayuda técnica): datos del dispositivo y últimos eventos, con copiar y compartir (v0.35.2). */
import { h } from './dom';
import { diag } from '@/game/diag/runtime';
import { clockText, formatReport, type ReportInfo } from '@/game/diag/log';
import { gpuReport } from '@/gfx/world3d/gpumem';
import { studioBytes } from '@/gfx/world3d/studio';

export function reportInfo(extra: string[] = []): ReportInfo {
  const e = diag.env;
  const c = diag.caps;
  const gpu = gpuReport();
  const info: ReportInfo = {
    version: __APP_VERSION__,
    build: __BUILD_DATE__,
    ua: e.ua ?? navigator.userAgent,
    renderer: e.renderer ?? '?',
    profile: `${c.safe ? 'seguro' : c.low ? 'gama baja' : 'normal'} (mapa dpr ${c.mapDpr}, batalla dpr ${c.battleDpr}, MSAA ${c.msaa ? 'sí' : 'no'}, sombras ${c.shadowRes || 'no'})`,
    safeWhy: diag.safe.safe ? `${diag.safe.why}: ${diag.safe.reasons.join(', ')}` : 'no',
    battleMode: 'ver Ajustes',
    extra: [`GL vivo: ${gpu.contexts} contextos, ${gpu.resources} recursos; retratos ≈ ${(studioBytes() / 1048576).toFixed(1)} MB`, ...extra],
  };
  if (e.memGb !== undefined) info.memGb = e.memGb;
  if (e.cores !== undefined) info.cores = e.cores;
  if (e.maxTex !== undefined) info.maxTex = e.maxTex;
  return info;
}

export function reportText(extra: string[] = []): string {
  return formatReport(reportInfo(extra), diag.log.entries(), Date.now());
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = h('textarea');
      ta.value = text;
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function diagnosticsScreen(onBack: () => void, extra: string[] = []): HTMLElement {
  const text = reportText(extra);
  const pre = h('pre', { class: 'diag-pre', text });
  const msg = h('div', { class: 'diag-msg' });
  const say = (t: string): void => { msg.textContent = t; };
  const canShare = typeof navigator.share === 'function';
  const list = diag.log.entries().slice(-5).map((e) => `${clockText(e.t)} ${e.msg}`);
  void list;
  return h('div', { class: 'screen settings diag' }, [
    h('h2', { text: 'Diagnóstico' }),
    h('div', { class: 'settings-list' }, [
      pre,
      msg,
      h('button', { class: 'primary', text: '📋 Copiar informe', onClick: () => void copy(reportText(extra)).then((ok) => say(ok ? 'Informe copiado.' : 'No se pudo copiar; selecciona el texto a mano.')) }),
      canShare ? h('button', { text: '📤 Compartir', onClick: () => void navigator.share({ title: 'Informe de Ecos del Abismo', text: reportText(extra) }).catch(() => say('Compartir cancelado.')) }) : null,
      h('button', { text: 'Volver', onClick: onBack }),
    ]),
  ]);
}
