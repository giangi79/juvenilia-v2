import { db } from './supabase.js';
import { toast } from './ui.js';

const control = document.getElementById('toggleSiteSnow');
const status = document.getElementById('siteSnowStatus');
let flakes, bank, enabled;
let reading = false, saving = false;

function applySnow(value) {
  enabled = value;
  if (value && !flakes) {
    flakes = document.createElement('div');
    flakes.className = 'site-snow-flakes';
    flakes.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 68; i++) {
      const flake = document.createElement('i');
      flake.style.cssText = [
        '--x:' + (i * 7919 % 997) / 10 + '%',
        '--size:' + (2 + i * 17 % 5) + 'px',
        '--opacity:' + (36 + i * 23 % 53) / 100,
        '--duration:' + (9 + i * 13 % 14) + 's',
        '--delay:-' + (i * 17 % 131) / 7 + 's',
        '--drift:' + (i * 37 % 145 - 72) + 'px'
      ].join(';');
      flakes.append(flake);
    }
    bank = document.createElement('div');
    bank.className = 'site-snow-bank';
    bank.setAttribute('aria-hidden', 'true');
    document.body.append(flakes, bank);
  }
  if (flakes) flakes.hidden = bank.hidden = !value;
  if (control) {
    control.setAttribute('aria-pressed', String(value));
    status.textContent = value ? 'Attivo' : 'Disattivato';
    control.disabled = false;
  }
}

async function refreshSnow() {
  if (reading || saving) return;
  reading = true;
  try {
    const { data, error } = await db.from('v2_site_snow').select('enabled').eq('id', 1).single();
    if (error) throw error;
    applySnow(data.enabled);
  } catch {
    if (status && enabled === undefined) status.textContent = 'Impostazione non disponibile';
  } finally { reading = false; }
}

control?.addEventListener('click', async () => {
  if (reading || saving || enabled === undefined) return;
  saving = true;
  control.disabled = true;
  try {
    const { data, error } = await db.from('v2_site_snow').update({ enabled: !enabled }).eq('id', 1).select('enabled').single();
    if (error) throw error;
    applySnow(data.enabled);
    toast(enabled ? 'Effetto neve attivato' : 'Effetto neve disattivato');
  } catch {
    toast('Impossibile salvare l’impostazione della neve.');
  } finally {
    saving = false;
    control.disabled = false;
  }
});

refreshSnow();
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshSnow(); });
setInterval(() => { if (!document.hidden) refreshSnow(); }, 60000);
