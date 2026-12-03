import { db } from './supabase.js';
import { toast } from './ui.js';

const control = document.getElementById('toggleSiteSnow');
const status = document.getElementById('siteSnowStatus');
let flakes, bank;

function applySnow(value) {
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
}

const christmasControl = document.getElementById('toggleSiteChristmas');
const christmasStatus = document.getElementById('siteChristmasStatus');
let settings;
let reading = false, saving = false;

function applySettings(data) {
  settings = data;
  const christmasEnabled = data.christmas_enabled === true;
  document.body.classList.toggle('site-christmas', christmasEnabled);
  applySnow(data.enabled);
  for (const [button, label, value] of [
    [control, status, data.enabled],
    [christmasControl, christmasStatus, christmasEnabled]
  ]) {
    if (!button) continue;
    button.setAttribute('aria-pressed', String(value));
    label.textContent = value ? 'Attivo' : 'Disattivato';
    button.disabled = saving;
  }
}

async function refreshSettings() {
  if (reading || saving) return;
  reading = true;
  try {
    const { data, error } = await db.from('v2_site_snow').select('enabled,christmas_enabled').eq('id', 1).single();
    if (error) throw error;
    applySettings(data);
  } catch {
    if (!settings) {
      for (const label of [status, christmasStatus]) {
        if (label) label.textContent = 'Impostazione non disponibile';
      }
    }
  } finally { reading = false; }
}

async function toggleSetting(key, label) {
  if (reading || saving || !settings) return;
  saving = true;
  for (const button of [control, christmasControl]) if (button) button.disabled = true;
  try {
    const { data, error } = await db.from('v2_site_snow').update({ [key]: !settings[key] }).eq('id', 1).select('enabled,christmas_enabled').single();
    if (error) throw error;
    applySettings(data);
    toast(label + (data[key] ? ' attivato' : ' disattivato'));
  } catch {
    toast('Impossibile salvare l’impostazione.');
  } finally {
    saving = false;
    for (const button of [control, christmasControl]) if (button) button.disabled = false;
  }
}

control?.addEventListener('click', () => toggleSetting('enabled', 'Effetto neve'));
christmasControl?.addEventListener('click', () => toggleSetting('christmas_enabled', 'Tema natalizio'));
refreshSettings();
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshSettings(); });
setInterval(() => { if (!document.hidden) refreshSettings(); }, 60000);
