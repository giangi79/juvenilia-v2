import { db } from './supabase.js';
import { toast } from './ui.js';

const control = document.getElementById('toggleSiteSnow');
const status = document.getElementById('siteSnowStatus');
let flakes, bank;

function applySnow(value, amount, speed) {
  const signature = amount + ':' + speed;
  if (flakes && flakes.dataset.signature !== signature) { flakes.remove(); bank.remove(); flakes = bank = null; }
  if (value && !flakes) {
    flakes = document.createElement('div');
    flakes.className = 'site-snow-flakes';
    flakes.setAttribute('aria-hidden', 'true');
    flakes.dataset.signature = signature;
    for (let i = 0; i < [0, 40, 68, 96, 130][amount]; i++) {
      const flake = document.createElement('i');
      flake.style.cssText = [
        '--x:' + (i * 7919 % 997) / 10 + '%',
        '--size:' + (2 + i * 17 % 5) + 'px',
        '--opacity:' + (36 + i * 23 % 53) / 100,
        '--duration:' + ((9 + i * 13 % 14) * [0, 1.5, 1, .7, .45][speed]) + 's',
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
  document.documentElement.classList.toggle('site-christmas', christmasEnabled);
  document.body.classList.toggle('site-christmas', christmasEnabled);
  try {
    localStorage.setItem('juvenilia:christmas-theme', christmasEnabled ? 'on' : 'off');
  } catch {
    // The current theme still works when storage is unavailable.
  }
  applySnow(data.enabled, data.snow_amount || 2, data.snow_speed || 2);
  for (const [id, key] of [['snowAmount','snow_amount'], ['snowSpeed','snow_speed']]) {
    const select = document.getElementById(id);
    if (select) { select.value = String(data[key] || 2); select.disabled = saving; }
  }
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
    const { data, error } = await db.from('v2_site_snow').select('enabled,christmas_enabled,snow_amount,snow_speed').eq('id', 1).single();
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

async function toggleSetting(key, label, explicitValue) {
  if (reading || saving || !settings) return;
  saving = true;
  for (const button of [control, christmasControl]) if (button) button.disabled = true;
  try {
    const { data, error } = await db.from('v2_site_snow').update({ [key]: explicitValue ?? !settings[key] }).eq('id', 1).select('enabled,christmas_enabled,snow_amount,snow_speed').single();
    if (error) throw error;
    applySettings(data);
    toast(explicitValue === undefined ? label + (data[key] ? ' attivato' : ' disattivato') : label + ' aggiornata');
  } catch {
    toast('Impossibile salvare l’impostazione.');
  } finally {
    saving = false;
    for (const button of [control, christmasControl, document.getElementById('snowAmount'), document.getElementById('snowSpeed')]) if (button) button.disabled = false;
  }
}

control?.addEventListener('click', () => toggleSetting('enabled', 'Effetto neve'));
christmasControl?.addEventListener('click', () => toggleSetting('christmas_enabled', 'Tema natalizio'));
for (const [id, key, label] of [['snowAmount','snow_amount','Quantità'], ['snowSpeed','snow_speed','Velocità']]) {
  document.getElementById(id)?.addEventListener('change', event => toggleSetting(key, label, Number(event.target.value)));
}
refreshSettings();
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshSettings(); });
setInterval(() => { if (!document.hidden) refreshSettings(); }, 60000);
