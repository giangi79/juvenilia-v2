import { db } from './supabase.js';
import { toast, formatDate } from './ui.js';

let payload=null;
let countdownInterval=null;
const POSTER_BUCKET='juvenilia-locandine';
let posterRequest=0;
function renderPublicPoster(path){
  const box=document.getElementById('eventPosterBox'),grid=document.getElementById('eventHeadGrid'),dialog=document.getElementById('eventPosterDialog');
  box.replaceChildren();box.classList.toggle('hidden',!path);grid.classList.toggle('has-poster',!!path);
  if(!path)return;
  const url=db.storage.from(POSTER_BUCKET).getPublicUrl(path).data.publicUrl;
  const title=document.createElement('strong');title.textContent='Locandina';
  const button=document.createElement('button');button.type='button';button.className='event-poster-open';button.setAttribute('aria-label','Apri locandina della gara');
  const img=document.createElement('img');img.src=url;img.alt='Locandina della gara';img.loading='lazy';
  button.append(img);button.onclick=()=>{document.getElementById('eventPosterFull').src=url;dialog.showModal()};
  const hint=document.createElement('small');hint.textContent='Tocca per ingrandire';box.append(title,button,hint);
}
document.getElementById('closeEventPoster').onclick=()=>document.getElementById('eventPosterDialog').close();
document.getElementById('eventPosterDialog').onclick=event=>{if(event.target===event.currentTarget)event.currentTarget.close()};
function readPublicRoute(){const params=new URLSearchParams(location.search);return {slug:params.get('gara')||params.get('event')||null,direct:params.get('diretta')==='1'||params.get('direct')==='1'}}
let publicRoute=readPublicRoute(),selectedSlug=publicRoute.slug,directEventMode=publicRoute.direct,registrationSort='name';
const CATEGORY_ORDER=['GIOVANISSIMI','ESORDIENTI','R12','RAGAZZI','ALLIEVI','JUNIOR','SENIOR'];
const categoryOrderValue=cat=>{const i=CATEGORY_ORDER.indexOf(String(cat||'').toUpperCase());return i<0?999:i};
function sanitizePublicHtml(html){const tpl=document.createElement('template');tpl.innerHTML=String(html||'');const allowed=new Set(['B','STRONG','I','EM','U','BR','P','DIV','UL','OL','LI','A','SPAN']);const walk=node=>{[...node.childNodes].forEach(child=>{if(child.nodeType===Node.ELEMENT_NODE){if(!allowed.has(child.tagName)){child.replaceWith(...child.childNodes);return}[...child.attributes].forEach(attr=>{const n=attr.name.toLowerCase();if(n==='href'&&child.tagName==='A'){try{const u=new URL(attr.value,location.href);if(!['http:','https:','mailto:'].includes(u.protocol))child.removeAttribute(attr.name)}catch{child.removeAttribute(attr.name)}}else if(n==='style'){const keep=[];attr.value.split(';').forEach(part=>{const [prop,val]=part.split(':').map(x=>x?.trim());if(['color','background-color'].includes((prop||'').toLowerCase())&&/^#[0-9a-f]{3,8}$/i.test(val||''))keep.push(`${prop}:${val}`)});if(keep.length)child.setAttribute('style',keep.join(';'));else child.removeAttribute('style')}else if(!(child.tagName==='A'&&['href','target','rel'].includes(n)))child.removeAttribute(attr.name)});if(child.tagName==='A'){child.setAttribute('target','_blank');child.setAttribute('rel','noopener noreferrer')}walk(child)}else if(child.nodeType!==Node.TEXT_NODE)child.remove()})};walk(tpl.content);return tpl.innerHTML}
function goTop(){window.scrollTo({top:0,left:0,behavior:'auto'});document.documentElement.scrollTop=0;document.body.scrollTop=0}
function showHistoryButton(show){document.getElementById('openPublicHistory')?.classList.toggle('hidden',!show)}
async function init(){initVisualControls();const preservedView=location.hash.toLowerCase();if(preservedView==='#calendario'||preservedView==='#storico')return;if(selectedSlug){await loadEvent(selectedSlug);goTop()}else{await loadEvents();goTop()}}
async function loadEvents(){
  const {data,error}=await db.rpc('v2_list_public_events');
  if(error){showFatal(error.message);return}
  renderEventList(Array.isArray(data)?data:[]);
}
async function showJuveniliaResults(event,panel,button){
  if(!panel.hidden){panel.hidden=true;button.setAttribute('aria-expanded','false');return}
  panel.hidden=false;button.setAttribute('aria-expanded','true');
  panel.replaceChildren();
  const status=document.createElement('p');status.textContent='Caricamento risultati Juvenilia…';panel.append(status);
  button.disabled=true;
  try{
    const {data,error}=await db.rpc('v2_get_public_history_results');
    if(error)throw error;
    const athletes=(Array.isArray(data)?data:[]).filter(row=>String(row.event_id)===String(event.id)&&Array.isArray(row.results)&&row.results.length)
      .sort((a,b)=>String(a.athlete_name).localeCompare(String(b.athlete_name),'it'));
    panel.replaceChildren();
    if(!athletes.length){status.textContent='I risultati degli atleti Juvenilia non sono ancora stati importati.';panel.append(status);return}
    const heading=document.createElement('h3');heading.textContent='Risultati Juvenilia · '+athletes.length+' atleti';panel.append(heading);
    for(const athlete of athletes){
      const card=document.createElement('details');card.className='notice-athlete-card';
      const name=document.createElement('summary');name.textContent=athlete.athlete_name;card.append(name);
      const body=document.createElement('div');body.className='notice-athlete-body';
      for(const row of athlete.results){
        const result=document.createElement('div');result.className='notice-athlete-result';
        const raw=String(row.page_title||'Prova').trim();
        const match=raw.match(/\s*[-–—:]?\s*(CLASSIFICA\s+FINALE)\s*$/i);
        const label=document.createElement('strong');label.className='notice-race-name';label.textContent=match?raw.slice(0,match.index).trim()||'Prova':raw;
        const line=document.createElement('div');line.className='notice-race-position';
        const caption=document.createElement('span');caption.textContent=match?'Classifica finale':'Risultato';
        const value=document.createElement('strong');value.textContent=String(row.result_text||'Risultato disponibile').replace(/(\d+)\s+°/g,'$1°');
        line.append(caption,value);result.append(label,line);body.append(result);
      }
      card.append(body);panel.append(card);
    }
  }catch{status.textContent='Risultati non disponibili. Riprova tra poco.';panel.replaceChildren(status)}
  finally{button.disabled=false}
}

function renderResultsNotices(list,events){
  const recent=events.filter(e=>{
    if(!e.results_notice_until||Date.parse(e.results_notice_until)<=Date.now())return false;
    try{return new URL(e.recent_results_url).protocol==='https:'}catch{return false}
  }).sort((a,b)=>Date.parse(b.results_notice_until)-Date.parse(a.results_notice_until));
  if(!recent.length)return;
  const box=document.createElement('section');
  box.className='results-notices';box.setAttribute('aria-label','Nuovi risultati');
  const heading=document.createElement('h2');heading.textContent='🏆 Nuovi risultati disponibili';box.append(heading);
  for(const event of recent){
    const row=document.createElement('article');row.className='results-notice-row';
    const label=document.createElement('div');
    const badge=document.createElement('span');badge.className='results-notice-badge';badge.textContent='NOVITÀ';
    const title=document.createElement('strong');title.textContent=event.title||event.name||'Gara';
    label.append(badge,title);
    const link=document.createElement('a');link.href=event.recent_results_url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Tutti i risultati';
    const actions=document.createElement('div');actions.className='results-notice-actions';
    const button=document.createElement('button');button.type='button';button.textContent='Risultati Juvenilia';button.setAttribute('aria-expanded','false');
    const panel=document.createElement('div');panel.className='notice-athlete-panel';panel.hidden=true;
    button.onclick=()=>showJuveniliaResults(event,panel,button);
    actions.append(link,button);row.append(label,actions,panel);box.append(row);
    const remaining=Date.parse(event.results_notice_until)-Date.now();
    setTimeout(()=>{row.remove();if(!box.querySelector('.results-notice-row'))box.remove()},Math.max(0,remaining));
  }
  list.append(box);
}

function renderEventList(events){
  posterRequest++;renderPublicPoster(null);
  const list=document.getElementById('eventsList');list.replaceChildren();
  document.getElementById('eventView').classList.add('hidden');list.classList.remove('hidden');
  showHistoryButton(true);
  document.getElementById('eventTitle').innerHTML='<span>COMPETIZIONI</span> <strong>JUVENILIA</strong>';
  document.getElementById('eventDescription').textContent='Seleziona una gara per visualizzare le iscrizioni.';
  stopHeroCountdown();
  const today=new Date();
  today.setHours(0,0,0,0);
  const raceFinishedBeforeToday=value=>{
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
    const end=new Date(value+'T00:00:00');
    return !Number.isNaN(end.getTime())&&end<today;
  };
  const open=[],expired=[];
  events.forEach(event=>{
    (raceFinishedBeforeToday(event.event_end_date||event.event_start_date)?expired:open).push(event);
  });
  const addSection=(title,items,isExpired)=>{
    if(!items.length)return;
    const section=document.createElement('section');section.className='event-list-section';
    const heading=document.createElement('h2');heading.className='event-list-section-title';heading.textContent=title;
    let grid=null,monthKey=null;
    if(isExpired){grid=document.createElement('div');grid.className='event-list-grid'}
    else section.append(heading);
    const ordered=isExpired?items:items.slice().sort((a,b)=>(a.event_start_date||'9999').localeCompare(b.event_start_date||'9999'));
    ordered.forEach(e=>{
      if(!isExpired){
        const valid=typeof e.event_start_date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.event_start_date);
        const key=valid?e.event_start_date.slice(0,7):'';
        if(!grid||key!==monthKey){
          monthKey=key;
          const month=document.createElement('h3');month.className='event-list-month-heading';
          month.textContent=valid?new Date(e.event_start_date+'T12:00:00').toLocaleDateString('it-IT',{month:'long',year:'numeric'}):'Data da definire';
          grid=document.createElement('div');grid.className='event-list-grid';
          section.append(month,grid);
        }
      }
      const card=document.createElement('article');card.className='event-card card';card.dataset.eventSlug=e.slug;
      if(e.season_name){const season=document.createElement('span');season.className='event-season-badge';season.textContent=`Stagione ${e.season_name}`;card.append(season)}
      if(isExpired){const badge=document.createElement('span');badge.className='event-expired-badge';badge.textContent='CONCLUSA';card.append(badge)}
      const h=document.createElement('h2');h.textContent=e.title||e.name||'Gara';
      const meta=document.createElement('div');meta.className='event-meta';
      meta.textContent=e.registration_deadline?`${isExpired?'Gara conclusa · Scadenza iscrizioni':'Scadenza iscrizioni'}: ${formatDate(e.registration_deadline)}`:'';
      const b=document.createElement('button');b.textContent='Apri gara';b.onclick=()=>openEvent(e.slug);
      card.append(h,meta,b);grid.append(card);
    });
    if(isExpired){
      const details=document.createElement('details');details.className='expired-events-compact';
      const summary=document.createElement('summary');
      const titleWrap=document.createElement('span');titleWrap.className='expired-events-title';titleWrap.append(heading);
      const count=document.createElement('span');count.className='expired-events-count';count.textContent=String(items.length);
      const hint=document.createElement('span');hint.className='expired-events-hint';hint.textContent='Mostra gare';
      summary.append(titleWrap,count,hint);
      details.append(summary,grid);section.append(details);
    }
    list.append(section);
  };
  renderResultsNotices(list,events);
  addSection('Gare in programma',open,false);
  addSection('Gare concluse',expired,true);
  goTop();
}
function openEvent(slug){selectedSlug=slug;directEventMode=false;history.pushState({},'',`${location.pathname}?gara=${encodeURIComponent(slug)}`);goTop();loadEvent(slug).then(goTop)}
async function loadEvent(slug){const request=++posterRequest;renderPublicPoster(null);const {data,error}=await db.rpc('v2_get_public_event',{p_slug:slug});if(request!==posterRequest)return;if(error){showFatal(error.message);return}payload=data;if(!payload){showFatal('Gara non trovata.');return}renderEvent(payload);const poster=await db.rpc('v2_get_public_poster_path',{p_slug:slug});if(request===posterRequest&&!poster.error)renderPublicPoster(poster.data)}
function ensureBackButton(){let back=document.getElementById('backEventsBtn');if(!back){back=document.createElement('button');back.id='backEventsBtn';back.className='back-events';back.type='button';back.innerHTML='<i class="fas fa-arrow-left" aria-hidden="true"></i> Tutte le gare';back.onclick=()=>{history.pushState({},'',location.pathname);selectedSlug=null;directEventMode=false;payload=null;loadEvents().then?.(goTop);goTop()}}return back}
function renderEvent(data){const e=data.event||data,cfg=data.config||{},regs=data.registrations||[];document.getElementById('eventsList').classList.add('hidden');showHistoryButton(false);const view=document.getElementById('eventView');view.classList.remove('hidden');const back=ensureBackButton();if(!back.isConnected)view.prepend(back);back.classList.toggle('hidden',directEventMode);document.getElementById('eventTitle').textContent=e.title||e.name||'Gara';document.getElementById('eventDescription').textContent=e.description||'';startHeroCountdown(e.registration_deadline);renderQuickMeta(e,cfg);renderLocation(cfg);renderProgress(regs);renderInfo(cfg);renderRaceDays(e,cfg);renderCategoryDeadlines(e,cfg);renderDocuments(cfg);renderFilters(regs);renderStats(regs);renderRegistrations(regs,cfg);renderConfirmed(regs,cfg);renderPayment(null)}
function renderQuickMeta(e,cfg){const box=document.getElementById('eventQuickMeta');box.replaceChildren();const entries=[];if(e.season_name)entries.push(['fa-calendar-days','Stagione',e.season_name]);if(e.registration_deadline)entries.push(['fa-clock','Scadenza',formatDate(e.registration_deadline)]);const active=e.is_published!==false&&!e.is_archived;entries.push(['fa-circle-check','Stato',active?'Aperta':'Chiusa']);entries.forEach(([icon,label,value])=>{const d=document.createElement('div');d.className='quick-meta-chip';const i=document.createElement('i');i.className=`fas ${icon}`;i.setAttribute('aria-hidden','true');const span=document.createElement('span'),small=document.createElement('small'),strong=document.createElement('strong');small.textContent=label;strong.textContent=value;span.append(small,strong);d.append(i,span);box.append(d)})}
function renderLocation(cfg){const box=document.getElementById('eventLocationBox');if(!box)return;box.replaceChildren();const place=typeof cfg.event_location==='string'?cfg.event_location.trim():'';if(!place){box.classList.add('hidden');return}let mapUrl='',configured=typeof cfg.event_maps_url==='string'?cfg.event_maps_url.trim():'';try{if(configured){const url=new URL(configured,location.href);if(['http:','https:'].includes(url.protocol))mapUrl=url.href}}catch{}if(!mapUrl)mapUrl=`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;const heading=document.createElement('div');heading.className='event-location-heading';const icon=document.createElement('i');icon.className='fas fa-location-dot';icon.setAttribute('aria-hidden','true');const copy=document.createElement('div'),label=document.createElement('span'),value=document.createElement('strong');label.textContent='POSIZIONE GARA';value.textContent=place;copy.append(label,value);heading.append(icon,copy);const link=document.createElement('a');link.className='event-location-link';link.href=mapUrl;link.target='_blank';link.rel='noopener noreferrer';link.innerHTML='<i class="fas fa-map-location-dot" aria-hidden="true"></i> Apri su Google Maps';box.append(heading,link);box.classList.remove('hidden')}
function renderProgress(regs){const box=document.getElementById('eventProgress');if(!box)return;const yes=regs.filter(r=>r.status==='yes').length,no=regs.filter(r=>r.status==='no').length,total=regs.length,done=yes+no,pct=total?Math.round(done/total*100):0;box.innerHTML=`<div class="progress-copy"><span>Risposte ricevute</span><strong>${done}/${total}</strong></div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>`}
function renderInfo(cfg){const box=document.getElementById('infoBox');box.replaceChildren();const html=cfg.info_box||cfg.info_html||cfg.info_text||'';if(cfg.show_info_box===false||!html){box.classList.add('hidden');return}box.classList.remove('hidden');const details=document.createElement('details');details.className='compact-public-section';const summary=document.createElement('summary');const title=document.createElement('strong');title.textContent='Informazioni';summary.append(title);const content=document.createElement('div');content.className='compact-public-content';content.innerHTML=sanitizePublicHtml(html);details.append(summary,content);box.append(details)}
function renderRaceDays(e,cfg){const box=document.getElementById('raceDaysBox');box.replaceChildren();const days=Array.isArray(cfg.race_days)?cfg.race_days:[];if(!days.length){box.classList.add('hidden');return}box.classList.remove('hidden');const h=document.createElement('h2');h.textContent='Giornate gara';const d=document.createElement('div');d.className='race-days';days.forEach(x=>{const s=document.createElement('span');s.className='pill';s.textContent=x;d.append(s)});box.append(h,d)}
function renderCategoryDeadlines(e,cfg){const box=document.getElementById('categoryDeadlinesBox');box.replaceChildren();const deadlines=cfg.category_deadlines||{};const entries=Object.entries(deadlines).filter(([,v])=>v);if(!entries.length){box.classList.add('hidden');return}box.classList.remove('hidden');const h=document.createElement('h2');h.textContent='Scadenze per categoria';box.append(h);entries.forEach(([cat,date])=>{const r=document.createElement('div');r.className='public-deadline-row';r.innerHTML=`<strong>${cat}</strong><span>${formatDate(date)}</span>`;box.append(r)})}
function renderDocuments(cfg){renderDocs(cfg)}
function renderFilters(regs){const sel=document.getElementById('categoryFilter'),old=sel.value;sel.innerHTML='<option value="">Tutte le categorie</option>';[...new Set(regs.map(r=>r.category).filter(Boolean))].sort().forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent=c;sel.append(o)});sel.value=old}
function renderStats(regs){const box=document.getElementById('stats');box.replaceChildren();[['yes','✓','Confermati'],['no','×','Non partecipano'],['pending','?','Da definire']].forEach(([status,icon,label])=>{const n=regs.filter(r=>r.status===status).length,d=document.createElement('div');d.className=`stat stat-${status}`;d.innerHTML=`<span class="stat-icon">${icon}</span><div><strong>${n}</strong><span>${label}</span></div>`;box.append(d)})}
function visible(r){const q=document.getElementById('search').value.trim().toLowerCase(),c=document.getElementById('categoryFilter').value;return (!q||`${r.full_name} ${r.category}`.toLowerCase().includes(q))&&(!c||r.category===c)}
function quotaFor(r,cfg){const costs=cfg.category_costs||{};const n=Number(costs[r.category]??0);return Number.isFinite(n)?n:0}
function renderRegistrations(regs,cfg){const box=document.getElementById('registrations');box.replaceChildren();const ordered=regs.filter(visible).slice().sort((a,b)=>{const nameCmp=String(a.full_name||'').localeCompare(String(b.full_name||''),'it',{sensitivity:'base'});if(registrationSort==='category'){const catCmp=categoryOrderValue(a.category)-categoryOrderValue(b.category);if(catCmp!==0)return catCmp;const catTextCmp=String(a.category||'').localeCompare(String(b.category||''),'it',{sensitivity:'base'});return catTextCmp||nameCmp}return nameCmp});ordered.forEach(r=>{const row=document.createElement('article');row.className=`athlete athlete-${r.status} ${categoryClass(r.category)}`;row.dataset.athleteId=String(r.athlete_id);const expired=r.effective_deadline&&new Date(r.effective_deadline)<new Date();const athleteCell=document.createElement('div');athleteCell.className='athlete-cell athlete-name-cell';const nameLine=document.createElement('div');nameLine.className='athlete-name-line';const name=document.createElement('h3');name.textContent=r.full_name;const gender=document.createElement('span');gender.className=`gender-badge gender-${String(r.gender||'').toLowerCase()}`;gender.textContent=r.gender||'–';gender.title=r.gender==='F'?'Femminile':r.gender==='M'?'Maschile':'Sesso non indicato';nameLine.append(name,gender);athleteCell.append(nameLine);const sub=document.createElement('div');sub.className='athlete-subline';const state=document.createElement('span');state.className=`athlete-state state-${r.status}`;state.textContent=r.status==='yes'?'CONFERMATO':r.status==='no'?'NON PARTECIPA':'DA DEFINIRE';sub.append(state);if(r.race_day){const day=document.createElement('span');day.className='race-day-mini';day.textContent=r.race_day;sub.append(day)}athleteCell.append(sub);const categoryCell=document.createElement('div');categoryCell.className='athlete-cell athlete-category-cell-public';const catBadge=document.createElement('span');catBadge.className=`category-badge ${categoryClass(r.category)}`;catBadge.textContent=r.category||'Categoria';categoryCell.append(catBadge);const q=quotaFor(r,cfg);if(cfg.show_category_costs!==false&&q>0){const qb=document.createElement('span');qb.className='quote-badge';qb.textContent=`${q.toFixed(2)} €`;categoryCell.append(qb)}const yesCell=document.createElement('div');yesCell.className='athlete-cell choice-cell';const yes=document.createElement('button');yes.className=`registration-choice yes${r.status==='yes'?' active':''}`;{const i=document.createElement('i');i.className='fas fa-check';const sp=document.createElement('span');sp.textContent='PARTECIPA';yes.append(i,sp)}yes.disabled=expired;yes.onclick=()=>setStatus(r,'yes');yesCell.append(yes);const noCell=document.createElement('div');noCell.className='athlete-cell choice-cell';const no=document.createElement('button');no.className=`registration-choice no${r.status==='no'?' active':''}`;{const i=document.createElement('i');i.className='fas fa-xmark';const sp=document.createElement('span');sp.textContent='NON PARTECIPA';no.append(i,sp)}no.disabled=expired;no.onclick=()=>setStatus(r,'no');noCell.append(no);row.append(athleteCell,categoryCell,yesCell,noCell);const detail=document.createElement('div');detail.className='athlete-row-detail';if(cfg.show_companion!==false&&r.status==='yes'){const companion=document.createElement('div');companion.className='companion';const input=document.createElement('input');input.placeholder=r.has_companion?'Accompagnatore gi\u00e0 inserito':'Nome accompagnatore (visibile solo all\u2019admin)';input.disabled=expired||r.has_companion;const save=document.createElement('button');save.textContent=r.has_companion?'Accompagnatore inserito':'Salva accompagnatore';save.disabled=expired||r.has_companion;save.onclick=()=>setCompanion(r,input);companion.append(input,save);detail.append(companion)}if(Array.isArray(cfg.fisr_races)&&cfg.fisr_races.length){
 const codeMap={GI:'GIOVANISSIMI',ES:'ESORDIENTI',R1:'R12',RA:'RAGAZZI',AL:'ALLIEVI',JU:'JUNIOR',SE:'SENIOR'};
 const cat=String(r.category||'').toUpperCase();const found=new Map();
 cfg.fisr_races.forEach(g=>{if(codeMap[String(g.categoria||'').toUpperCase()]!==cat)return;const name=String(g.descrizione||'').trim();found.set(`${cat}|${name.toLocaleLowerCase('it')}`,name)});
 if(found.size){const info=document.createElement('div');info.className='fisr-public-proves';
 const stored=cfg.fisr_athlete_proves||{};const keys=Array.isArray(stored[r.athlete_id])?stored[r.athlete_id]:[...found.keys()];
 const selected=[...found].filter(([key])=>keys.includes(key)).map(([,name])=>name);
 info.textContent=`Prove previste: ${selected.length?selected.join(' · '):'Nessuna prova confermata'}`;
 detail.append(info)
 }
 }
 const deadline=document.createElement('div');deadline.className='deadline'+(expired?' expired':'');deadline.textContent=expired?'Scadenza terminata':`Modificabile fino al ${formatDate(r.effective_deadline)}`;detail.append(deadline);row.append(detail);box.append(row)})}
async function notifyTelegramStatusNow(r,status){try{const {error}=await db.functions.invoke('telegram-dispatch',{body:{action:'status_now',event_slug:selectedSlug,athlete_id:r.athlete_id,status}});if(error)console.warn('Notifica Telegram immediata non inviata:',error.message||error)}catch(err){console.warn('Notifica Telegram immediata non inviata:',err)}}
async function setStatus(r,status){if(!confirm(`Confermi la scelta per ${r.full_name}?`))return;const {error}=await db.rpc('v2_set_registration_status',{p_event_slug:selectedSlug,p_athlete_id:r.athlete_id,p_status:status});if(error){toast(friendlyError(error.message));return}toast('Scelta salvata');void notifyTelegramStatusNow(r,status);if(status==='yes')showCelebration();await loadEvent(selectedSlug)}
async function setCompanion(r,input){const clean=input.value.trim().toUpperCase();if(!clean)return toast('Inserisci il nome dell\u2019accompagnatore');const {error}=await db.rpc('v2_set_companion',{p_event_slug:selectedSlug,p_athlete_id:r.athlete_id,p_companion_name:clean});if(error){toast(friendlyError(error.message));return}toast('Accompagnatore salvato e bloccato');await loadEvent(selectedSlug)}
function friendlyError(m){if(m.includes('REGISTRATION_DEADLINE_EXPIRED'))return 'La scadenza per questa iscrizione è terminata.';if(m.includes('REGISTRATION_LOCKED'))return 'Questa iscrizione è stata bloccata dall’amministratore.';if(m.includes('COMPANION_ALREADY_SET'))return 'L’accompagnatore è già stato inserito. Può modificarlo solo l’amministratore.';if(m.includes('EVENT_NOT_AVAILABLE'))return 'La gara non è disponibile.';return m}
function renderConfirmed(regs,cfg){
  const yes=regs.filter(r=>r.status==='yes'),sec=document.getElementById('confirmedSection');
  sec.replaceChildren();
  if(!yes.length){sec.classList.add('hidden');return}
  sec.classList.remove('hidden');
  const details=document.createElement('details');details.className='compact-public-section';
  const summary=document.createElement('summary');
  const title=document.createElement('strong');title.textContent='Riepilogo partecipanti';
  const count=document.createElement('span');count.className='compact-public-count';count.textContent=String(yes.length);
  summary.append(title,count);
  const box=document.createElement('div');box.id='confirmed';box.className='compact-public-content';
  details.append(summary,box);sec.append(details);
  const groups=new Map();
  yes.forEach(row=>{
    const cat=String(row.category||'Categoria non indicata').trim().toUpperCase();
    if(!groups.has(cat))groups.set(cat,[]);
    groups.get(cat).push(row);
  });
  [...groups.entries()].sort((a,b)=>categoryOrderValue(a[0])-categoryOrderValue(b[0])||a[0].localeCompare(b[0],'it')).forEach(([cat,list])=>{
    const group=document.createElement('div');group.className='confirmed-group';
    const heading=document.createElement('strong');heading.textContent=cat;group.append(heading);
    [['F','Femmine'],['M','Maschi'],['','Sesso non indicato']].forEach(([gender,label])=>{
      const athletes=list.filter(row=>{const value=String(row.gender||'').trim().toUpperCase();return gender?value===gender:!['F','M'].includes(value)}).sort((a,b)=>String(a.full_name||'').localeCompare(String(b.full_name||''),'it'));
      if(!athletes.length)return;
      const groupLabel=document.createElement('div');groupLabel.className='confirmed-gender-label gender-'+(gender||'unknown');groupLabel.textContent=label;group.append(groupLabel);
      const names=document.createElement('div');names.className='confirmed-gender-names';
      athletes.forEach(row=>{const name=document.createElement('span');name.className='pill';name.dataset.athleteId=String(row.athlete_id);name.textContent=row.race_day?`${row.full_name} — ${row.race_day}`:row.full_name;names.append(name)});
      group.append(names);
    });
    box.append(group);
  });
}
function renderPayment(pay){const box=document.getElementById('paymentBox');box.replaceChildren();if(!pay){box.classList.add('hidden');return}box.classList.remove('hidden');const h=document.createElement('h2');h.textContent='Dati pagamento';box.append(h);if(typeof pay==='string'){const p=document.createElement('p');p.textContent=pay;box.append(p);return}const entries=[['Intestatario',pay.holder],['IBAN',pay.iban],['Causale',pay.reason],['Email distinta',pay.email]].filter(([,v])=>v);const grid=document.createElement('div');grid.className='payment-grid';entries.forEach(([k,v])=>{const d=document.createElement('div');d.className='payment-item';const s=document.createElement('strong');s.textContent=k;const p=document.createElement('div');p.textContent=v;d.append(s,p);grid.append(d)});if(entries.length)box.append(grid);else box.classList.add('hidden')}
function renderDocs(cfg){
  const docs=[cfg.document_1,cfg.document_2].filter(Boolean),box=document.getElementById('documentsBox');
  box.replaceChildren();
  const candidate=cfg.event_program_url||docs.find(doc=>/programma/i.test(String(doc.text||''))&&doc.url)?.url||'';
  let raceId='',programUrl='';
  try{
    const url=new URL(candidate,location.href);
    if(['http:','https:'].includes(url.protocol))programUrl=url.href;
    if(['http:','https:'].includes(url.protocol)&&['www.fisr.info','fisr.info'].includes(url.hostname.toLowerCase())&&url.pathname==='/attivita/corsa_trofeo_modulo.php'){
      const id=url.searchParams.get('id_manif')||'';
      if(/^[0-9]{4}$/.test(id))raceId=id;
    }
  }catch{}
  if(!docs.some(doc=>doc?.url)&&!programUrl&&!raceId){box.classList.add('hidden');return}
  box.classList.remove('hidden');
  const h=document.createElement('h2');h.textContent='Documenti e iscritti';box.append(h);
  const hasProgramDocument=docs.some(doc=>{
    if(!doc?.url)return false;
    try{return new URL(doc.url,location.href).href===programUrl}catch{return false}
  });
  if(programUrl&&!hasProgramDocument){
    const link=document.createElement('a');link.href=programUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Programma';link.className='pill';box.append(link);
  }
  docs.forEach(doc=>{if(doc?.url){const a=document.createElement('a');a.href=doc.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=doc.text||'Apri documento';a.className='pill';box.append(a)}});
  if(raceId){
    const links=document.createElement('div');links.className='official-entrants-links';
    [['Iscritti per categoria','categoria'],['Iscritti per società','societa']].forEach(([label,path])=>{
      const a=document.createElement('a');a.href='iscritti-ufficiali.html?id='+encodeURIComponent(raceId)+'&vista='+path;a.target='_blank';a.rel='noopener noreferrer';a.className='official-entrants-link';a.textContent=label;links.append(a);
    });
    box.append(links);
  }
}

document.getElementById('search').addEventListener('input',()=>payload&&renderRegistrations(payload.registrations||[],payload.config||{}));document.getElementById('categoryFilter').addEventListener('change',()=>payload&&renderRegistrations(payload.registrations||[],payload.config||{}));
function setRegistrationSort(mode){registrationSort=mode==='category'?'category':'name';const nameBtn=document.getElementById('sortByName'),catBtn=document.getElementById('sortByCategory'),active=registrationSort==='name'?nameBtn:catBtn;[nameBtn,catBtn].forEach(btn=>{if(!btn)return;const isActive=btn===active;btn.classList.toggle('active',isActive);btn.setAttribute('aria-pressed',String(isActive))});const nameIcon=nameBtn?.querySelector('.sort-indicator'),catIcon=catBtn?.querySelector('.sort-indicator');if(nameIcon)nameIcon.className=`fas ${registrationSort==='name'?'fa-arrow-down-a-z':'fa-sort'} sort-indicator`;if(catIcon)catIcon.className=`fas ${registrationSort==='category'?'fa-arrow-down-short-wide':'fa-sort'} sort-indicator`;if(payload)renderRegistrations(payload.registrations||[],payload.config||{})}
document.getElementById('sortByName')?.addEventListener('click',()=>setRegistrationSort('name'));document.getElementById('sortByCategory')?.addEventListener('click',()=>setRegistrationSort('category'));
window.addEventListener('popstate',()=>{publicRoute=readPublicRoute();selectedSlug=publicRoute.slug;directEventMode=publicRoute.direct;(selectedSlug?loadEvent(selectedSlug):loadEvents()).then(goTop)});
window.addEventListener('juvenilia:registration-updated',()=>{if(selectedSlug)loadEvent(selectedSlug)});
function categoryClass(category){const c=(category||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();if(c.includes('senior'))return 'cat-senior';if(c.includes('junior'))return 'cat-junior';if(c.includes('alliev'))return 'cat-allievi';if(c.includes('ragazzi 12')||c.includes('r12'))return 'cat-r12';if(c.includes('ragazz'))return 'cat-ragazzi';if(c.includes('esord'))return 'cat-esordienti';if(c.includes('giovan'))return 'cat-giovanissimi';return 'cat-default'}
function startHeroCountdown(deadline){stopHeroCountdown();const box=document.getElementById('heroCountdown');if(!box)return;if(!deadline){box.classList.add('hidden');return}const update=()=>{const diff=new Date(deadline).getTime()-Date.now();box.replaceChildren();const icon=document.createElement('i');icon.className='fas fa-stopwatch';const copy=document.createElement('div');const label=document.createElement('span');label.className='countdown-label';label.textContent=diff>0?'TEMPO ALLA SCADENZA':'ISCRIZIONI CHIUSE';const value=document.createElement('strong');if(diff<=0){value.textContent='SCADUTO';box.classList.add('countdown-expired')}else{box.classList.remove('countdown-expired');const total=Math.floor(diff/1000),days=Math.floor(total/86400),hours=Math.floor((total%86400)/3600),mins=Math.floor((total%3600)/60),secs=total%60;value.textContent=`${days}g ${String(hours).padStart(2,'0')}h ${String(mins).padStart(2,'0')}m ${String(secs).padStart(2,'0')}s`}copy.append(label,value);box.append(icon,copy);box.classList.remove('hidden')};update();countdownInterval=setInterval(update,1000)}
function stopHeroCountdown(){if(countdownInterval){clearInterval(countdownInterval);countdownInterval=null}const box=document.getElementById('heroCountdown');if(box)box.classList.add('hidden')}
function showCelebration(){const overlay=document.getElementById('celebrationEffect');if(!overlay)return;overlay.classList.remove('hidden');overlay.setAttribute('aria-hidden','false');const burst=document.createElement('div');burst.className='celebration-particles';const symbols=['🛼','★','●','◆'];for(let i=0;i<28;i++){const s=document.createElement('span');s.textContent=symbols[i%symbols.length];s.style.setProperty('--x',`${(Math.random()-.5)*90}vw`);s.style.setProperty('--y',`${(Math.random()-.5)*90}vh`);s.style.setProperty('--r',`${Math.round((Math.random()-.5)*720)}deg`);s.style.setProperty('--d',`${Math.random()*.35}s`);burst.append(s)}overlay.append(burst);setTimeout(()=>{overlay.classList.add('hidden');overlay.setAttribute('aria-hidden','true');burst.remove()},1550)}
function initVisualControls(){document.body.classList.add('dark')}
function showFatal(msg){const el=document.getElementById('message');el.textContent=msg;el.classList.remove('hidden')}
init();
