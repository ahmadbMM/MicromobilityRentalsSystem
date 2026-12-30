// ── Settings > Business in groups, with a search (2026-12-31) ───────────────────────────────────
// Every card stays as _bizCardsHtml draws it; this puts them under their group, finds one by any word on it and marks the
// ones nobody has filled in. An id a table names that is not on the page is skipped, and a card no table names is shown
// under Other at the end, so a card added elsewhere is never lost. Nothing here changes who may see or save a setting.
const BZG=[['money','rp2Money','details costs deposits fees lockers workpts referral kpi approvals'],
  ['book','tabQueue','limits times coming bring arrive give gonogo cistates strikes reasons caldays rainwarn evs-set'],
  ['wait','waitlistLabel','waitlist'],['bikes','tabBikes','fit bikes stock lists'],
  ['team','tabTeam','crewneed dashroles signins ck-set'],['privacy','bzgPrivacy','privacy retention'],['other','catOther','']];
function _bzgId(c){return c.getAttribute('data-biz-card')||c.id||'';}
// Never filled in: nothing was ever saved from the card, and it has an empty box that no built-in value stands in for.
// A card that only turns something on, or runs well as it came, is not waiting for anybody.
function _bzgBlank(c){
  if(!_BIZ_FULL)return false;
  const id=_bzgId(c),d=BIZ_CARDS.find(x=>x[0]===id);if(!d||d[3].some(f=>_biz(f[0],undefined)!==undefined))return false;
  if(id==='bring')return true;
  return[...c.querySelectorAll('input,textarea')].some(x=>(x.tagName==='TEXTAREA'||['text','date'].includes(x.getAttribute('type')||'text'))&&!(x.getAttribute('value')||x.textContent)&&!x.getAttribute('placeholder'));
}
// What a card can be found by: the words on it, and its title and settings in English whatever the language on screen.
function _bzgWords(c){
  const d=BIZ_CARDS.find(x=>x[0]===_bzgId(c)),en=LANG.en||{};
  return _dkXF([c.textContent,...[...c.querySelectorAll('[aria-label]')].map(x=>x.getAttribute('aria-label')),...(d?[en[d[1]],en[d[2]],...d[3].map(f=>en[f[1]])]:[])].filter(Boolean).join(' '));
}
function _bizHtml(){
  const box=document.createElement('div');box.innerHTML=_bizCardsHtml();
  const grid=box.querySelector('.set-grid');if(!grid)return box.innerHTML;
  const left=[...grid.children];let blank=0;
  left.forEach(c=>{if(!_bzgBlank(c))return;blank++;c.setAttribute('data-bzg-new','');const h=c.querySelector('.form-title');if(h)h.insertAdjacentHTML('beforeend',` <span class="bzg-chip">${esc(t('bzgBlank'))}</span>`);});
  const secs=BZG.map(([g,l,ids])=>{
    const cs=g==='other'?left.splice(0):ids.split(' ').map(id=>{const i=left.findIndex(c=>_bzgId(c)===id);return i<0?null:left.splice(i,1)[0];}).filter(Boolean);
    return cs.length?[g,`<section class="bzg-sec" data-bzg="${g}" aria-labelledby="bzg-h-${g}"><h2 class="bzg-h" id="bzg-h-${g}">${esc(t(l))}</h2><div class="set-grid">${cs.map(c=>c.outerHTML).join('')}</div></section>`,l]:null;}).filter(Boolean);
  if(S._bzgG&&!secs.some(x=>x[0]===S._bzgG))S._bzgG='';
  const pill=(g,l)=>`<button type="button" class="filter-pill" data-bzg-b="${g}" aria-pressed="false" data-on-click="${_on('_bzgPick',g)}">${esc(t(l))}</button>`;
  grid.outerHTML=`<div class="bzg-bar"><div class="search-wrap bzg-srch">${_artIcon('search',13)}<input type="search" id="bzg-q" class="search-input" autocomplete="off" value="${esc(S._bzgQ||'')}" placeholder="${esc(t('bzgSearch'))}" aria-label="${esc(t('bzgSearch'))}" data-on-input="${_on('_bzgFind',_EL)}"></div>
    ${blank?`<button type="button" class="filter-pill" id="bzg-new" aria-pressed="false" data-on-click="${_on('_bzgNew')}">${esc(t('bzgBlank'))} (${blank})</button>`:''}</div>
    <div class="filter-row bzg-pills" role="group" aria-label="${esc(t('bzgGroups'))}">${pill('','filterAll')}${secs.map(x=>pill(x[0],x[2])).join('')}</div>
    <div id="bzg-none" class="empty-state" role="status" hidden>${esc(t('bzgNone'))}</div>${secs.map(x=>x[1]).join('')}`;
  if(!blank)S._bzgN=false;
  _bzgShow(box);
  return box.innerHTML;
}
// The cards on show, picked in place: what was typed in a card and not saved yet stays in it.
function _bzgShow(root){
  root=root||document.getElementById('tab-settings');if(!root||!root.querySelector('.bzg-sec'))return;
  const q=_dkXF(String(S._bzgQ||'').trim()),ws=q.split(/\s+/).filter(Boolean),hit=s=>ws.every(w=>s.includes(w));let n=0;
  root.querySelectorAll('.bzg-sec').forEach(sec=>{let on=0;const g=sec.getAttribute('data-bzg'),gOk=!S._bzgG||S._bzgG===g;
    sec.querySelectorAll('.set-grid>*').forEach(c=>{const ok=gOk&&(!S._bzgN||c.hasAttribute('data-bzg-new'))&&(!ws.length||hit(_bzgWords(c)));c.toggleAttribute('hidden',!ok);if(ok)on++;
      c.querySelectorAll('label,legend').forEach(x=>x.classList.toggle('bzg-hit',!!ws.length&&ok&&hit(_dkXF(x.textContent))));});
    sec.toggleAttribute('hidden',!on);n+=on;});
  const none=root.querySelector('#bzg-none');if(none)none.toggleAttribute('hidden',!!n);
  root.querySelectorAll('[data-bzg-b]').forEach(b=>{const on=b.getAttribute('data-bzg-b')===(S._bzgG||'');b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  const nb=root.querySelector('#bzg-new');if(nb){nb.classList.toggle('active',!!S._bzgN);nb.setAttribute('aria-pressed',String(!!S._bzgN));}
}
function _bzgFind(el){S._bzgQ=el.value;if(S._bzgQ.trim())S._bzgG='';_bzgShow();} // a search looks in every group
function _bzgPick(g){S._bzgG=g||'';S._bzgQ='';const i=document.getElementById('bzg-q');if(i)i.value='';_bzgShow();}
function _bzgNew(){S._bzgN=!S._bzgN;_bzgShow();}
// Ctrl K finds one setting, not only the page: each card and each setting on it, by its name on screen or in English.
function _bzgCmds(){
  if(_simpleOn())return[];
  const en=LANG.en||{},out=[],at=k=>t('tabSettings')+' › '+t(k),add=(l,m,go,a)=>out.push({k:'tabSettings',l,m,go:['_n6tCmd','biz',...go],sub:1,a:a||''});
  BIZ_CARDS.filter(c=>c[0]!=='signins'||S._acs).forEach(([id,tl,,fs])=>{add(t(tl),at('setTabBusiness'),[id],en[tl]);fs.forEach(([k,l])=>{if(l&&l!==tl)add(t(l),at(tl),[id,k],en[l]);});});
  add(t('rtnKeepTitle'),at('setTabBusiness'),['retention'],en.rtnKeepTitle);
  if(_s10W('_ck'+'SetHtml',true))add(t('ckSetTitle'),at('setTabBusiness'),['ck-set'],en.ckSetTitle);
  return out;
}
function _bzgGo(id,k){
  Object.assign(S,{setView:'business',_bzgQ:'',_bzgG:'',_bzgN:false});setStaffTab('settings');
  setTimeout(()=>{
    const el=document.getElementById('tab-settings'),c=el&&[...el.querySelectorAll('.bzg-sec .set-grid>*')].find(x=>_bzgId(x)===id);if(!c)return;
    c.scrollIntoView({block:'start'});
    const f=k&&(c.querySelector('#biz-'+k)||c.querySelector(`[id^="biz-${k}-"]`)),x=f&&(f.matches('input,select,textarea')?f:f.querySelector('input,select,textarea'))||c.querySelector('input,select,textarea,button');
    if(x)x.focus({preventScroll:!f});
  },30);
}
// ── The Dashboard in the order each job needs (2026-12-31) ──────────────────────────────────────
// The same cards for everybody, by job: the owner's opens on the week, money and targets, the desk's on tonight, a mechanic's
// on the bikes to fix, the community manager's on applications and follow-ups. An id that is not on the page is skipped and a
// card no list names is shown after the others, never dropped. The owner's money (figs) comes before tonight's riders (hero); for
// everybody else the two stay one block (top). DASH_NEEDS puts the Needs action counts in the same order.
const DASH_ORDER={
  owner:'stop week figs kpi needs hero sessions open evtasks ck notes office vol alerts ops quick activity',
  desk:'stop top sessions needs ck notes evtasks vol open alerts week office quick activity kpi',
  mech:'stop top office alerts needs sessions notes evtasks week vol open quick activity kpi',
  comm:'stop needs office sessions week vol top notes evtasks open alerts quick activity kpi ck'};
const DASH_NEEDS={owner:'dnaOwed dnaEarlier dnaRefund dnaBillLate',desk:'dnaOwed dnaRefund dnaUnpaid dnaOverdue dnaWaiver',mech:'dnaOverdue',comm:'dnaApps dnaFup dnaCall dnaRisk dnaBadges'};
function _dashJob(){
  const r=S.staffRole,ok=_deskTabOk;
  if(r==='admin'||r==='owner')return'owner';
  if(r==='mechanic')return'mech';
  if(r==='manager'&&ok('community'))return'comm';
  return ok('queue')||ok('cashier')?'desk':ok('community')?'comm':ok('workshop')||ok('inventory')?'mech':'desk';
}
function _dashOrder(el){
  const grid=el.querySelector('.dash-grid');if(!grid)return;
  const job=_dashJob(),all=[],put=(c,id,wide)=>{if(c)all.push([id,c,wide]);},top=el.querySelector('.dash-top');
  [...el.children].forEach(c=>{
    if(c===grid||c.matches('.page-title,.page-sub'))return;
    if(c===top&&job==='owner'){put(top.querySelector(':scope>.dash-hero'),'hero',1);put(top.querySelector(':scope>.dash-kpis'),'figs',1);}
    else put(c,c===top?'top':c.getAttribute('data-dash')||'',1);});
  [...grid.children].forEach(c=>put(c,c.getAttribute('data-dash')||'',c.classList.contains('dash-wide')));
  const want=DASH_ORDER[job].split(' '),at=id=>{const i=want.indexOf(id);return i<0?want.length:i;},out=all.map((x,i)=>[at(x[0]),i,x]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]);
  let run=[];const end=()=>{if(run.length%2)run[run.length-1].classList.add('dash-wide');run=[];}; // a card alone in its row takes the row (L15)
  out.forEach(([,c,wide])=>{if(wide){end();c.classList.add('dash-wide');}else run.push(c);grid.append(c);});end();
  if(top&&!top.children.length)top.remove();
  grid.setAttribute('data-job',job);
  const tiles=grid.querySelector('.dna-grid');
  if(tiles){const o=DASH_NEEDS[job].split(' '),n=x=>{const i=o.indexOf(x.getAttribute('data-dna'));return i<0?o.length:i;};[...tiles.children].map((x,i)=>[n(x),i,x]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).forEach(x=>tiles.append(x[2]));}
}
// ── What a setting or a price was before it was changed (2026-12-31) ────────────────────────────
// The database writes the line (staff_set_biz, staff_set_ride_price: "Business settings: group_ride_max: 2 -> 3" and
// "Fare Road: 80 -> 90 (...)"), with who and when; this says it in the reader's words. A setting whose value is text, a list or
// names carries its name only, and so does every line from before, which never held the old value: nothing is made up for it.
function _stgLbl(k){
  const[a,b]=String(k).split('.'),B=b&&b.replace(/_/g,' ');
  if(a==='default_price')return t('prDefault');
  if(a==='retention'){const r=RET_KEYS.find(x=>x[0]===b);return t('rtnKeepTitle')+(b?' › '+(r?t(r[1]):b==='anon_years'?t('retAnonShort'):b==='del_auto'?t('retDelAuto'):B):'');}
  if(a==='return_check_all')return t('bizReturnCheckAll');
  for(const c of BIZ_CARDS){const f=c[3].find(x=>x[0]===a);if(!f)continue;
    const kpi=a==='kpi_targets'&&BIZ_KPI.find(x=>x[0]===b),nm=f[1]?t(f[1]):t(c[1]);
    return b?nm+' › '+(kpi?t(kpi[1]):a==='deposits'?typeLabel(b)+' (SAR)':_own(SS_KIND_KEY,b)?_ssKindName(b):a==='mgr_for'?t({refund:'cashRefund',house:'onTheHouseLabel',price:'pinWhatPrice'}[b]||'pinWhatPrice'):B):nm;}
  return String(k).replace(/[._]/g,' ');
}
function _stgVal(v,k){
  if(v==null||v===''||v==='-')return'—';
  if(v===true||v==='true')return t('repYes');
  if(v===false||v==='false')return t('repNo');
  if(k==='wl_offer_mode'){const o={auto:'bizWlModeAuto',staff:'bizWlModeStaff',claim:'bizWlModeClaim'};if(_own(o,v))return t(o[v]);}
  if(Array.isArray(v))return v.map(x=>x&&typeof x==='object'?String(x.label||x.name||x.id||'…'):_own(SS_KIND_KEY,x)?_ssKindName(x):String(x)).join(', ')||'—';
  if(typeof v==='object')return Object.entries(v).map(([a,b])=>a+': '+_stgVal(b)).join(', ')||'—';
  return String(v);
}
function _stgTo(l,a,b){return t('stgTo').replace('{0}',()=>l).replace('{1}',()=>a).replace('{2}',()=>b);}
function _stgLine(s){
  s=String(s||'');
  let m=/^Business settings: (.+)$/s.exec(s);
  if(m)return t('setTabBusiness')+': '+m[1].split(', ').map(p=>{const x=/^([a-z_.0-9A-Z ]+): (\S+) -> (\S+)$/.exec(p);return x?_stgTo(_stgLbl(x[1]),_stgVal(x[2],x[1]),_stgVal(x[3],x[1])):/^[a-z_.0-9A-Z ]+$/.test(p)?_stgLbl(p):p;}).join(' · ');
  m=/^Fare ([A-Za-z ]+): (\S+) -> (\S+) \(highest (\S+?)(?: -> (\S+?))?, employee (\S+?)(?: -> (\S+?))?\)$/.exec(s);
  if(m){
    const n=v=>v==='-'?'—':String(Number(v)),to=(l,a,b)=>_stgTo(l,n(a),b==='-'?'—':n(b)+' SAR'),out=[],ty=typeLabel(m[1]);
    if(n(m[2])!==n(m[3]))out.push(to(t('stgFare').replace('{0}',()=>ty),m[2],m[3]));
    if(m[5]!==undefined&&n(m[4])!==n(m[5]))out.push(to((out.length?'':ty+' · ')+t('prMax').replace(/\s*\(.*\)/,''),m[4],m[5]));
    if(m[7]!==undefined&&n(m[6])!==n(m[7]))out.push(to((out.length?'':ty+' · ')+t('prEmp').replace(/\s*\(.*\)/,''),m[6],m[7]));
    return out.join(' · ')||t('stgFare').replace('{0}',()=>ty)+': '+_money(Number(m[3]),_NOISO);
  }
  return s;
}
// A change of the settings row, one line for each setting that moved (History > Changes, admins).
function _stgDiff(o,n){
  const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),out=[];o=obj(o)?o:{};n=obj(n)?n:{};
  const go=(a,b,pre)=>[...new Set([...Object.keys(a),...Object.keys(b)])].forEach(k=>{
    const x=a[k],y=b[k],key=pre+k;if(JSON.stringify(x)===JSON.stringify(y))return;
    if(!pre&&(obj(x)||obj(y))&&(x==null||obj(x))&&(y==null||obj(y))){go(x||{},y||{},key+'.');return;}
    out.push(_stgTo(_stgLbl(key),_stgVal(x,key),_stgVal(y,key)));});
  go(o,n,'');return out;
}
// ── Settings > If the site is down (2026-12-31): one page every staff account can open with no connection ──
// It travels with the Settings part, which every staff device keeps, and reads only what the device already holds: whom to
// call (staff_options 'biz'.down_call, the admins' to fill; a copy stays on the device, _downKeep), how the line keeps moving
// on paper, tonight's bookings as last read here, and how the night is entered afterwards.
const DOWN_MAX=8;
function _downCalls(){
  let v=_biz('down_call',null);
  if(!Array.isArray(v))try{v=JSON.parse(localStorage.getItem('cq_down_call')||'[]');}catch(_){v=[];}
  return(Array.isArray(v)?v:[]).filter(x=>x&&typeof x==='object'&&(x.n||x.p)).slice(0,DOWN_MAX).map(x=>({n:String(x.n||'').slice(0,60),r:String(x.r||'').slice(0,60),p:String(x.p||'').slice(0,24)}));
}
const DOWN_PAPER=['dwnP1','dwnP2','dwnP3','dwnP4','dwnP5'],DOWN_AFTER=['dwnA1','dwnA2','dwnA3','dwnA4','dwnA5'];
function _downSess(){
  const d=todayStr(),fd=!isAdmin(); // Front Desk's list leaves out the Saturday side, as its day sheet does
  return allSessions().filter(x=>x.status!=='deleted'&&!x.cancelled_at&&!x.draft&&String(x.session_date||x.id).slice(0,10)===d&&!(fd&&_isApprovalRide(x))).sort((a,b)=>_sessStart(a).localeCompare(_sessStart(b)));
}
function _downRows(s){return(_qBySession().get(s.id)||[]).filter(e=>['waiting','waitlist','active'].includes(e.status)).sort((a,b)=>(a.status==='waitlist')-(b.status==='waitlist')||a.queueNum-b.queueNum);}
function _downPaid(e){const p=e.price??DEFAULT_PRICE;return!p?t('freeLabel'):e.paid?t('paidLabel'):_money(_brAmt(e));}
function _downOl(ks){return`<ol class="ops-steps">${ks.map(k=>`<li>${esc(t(k))}</li>`).join('')}</ol>`;}
function _downTbl(s,paper){
  const bike=_needsBike(s),rows=_downRows(s),cols=['#',t('colRider')].concat(bike?[t('bikeTypeLabel')]:[],[t('colStatus'),t('filterPay')],paper&&bike?[t('colBike'),t('dwnOut'),t('dwnBack')]:[]);
  return`<table class="${paper?'':'queue-table t-cards'}"><thead><tr>${cols.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(e=>`<tr><td data-label="#">${esc(String(e.queueNum??''))}</td><td data-label="${esc(cols[1])}"><strong>${esc(e.name||'—')}</strong></td>${bike?`<td data-label="${esc(cols[2])}">${esc(typeLabel(resolvedType(e)))}</td>`:''}<td data-label="${esc(t('colStatus'))}">${esc(t(_stKey(e)))}</td><td data-label="${esc(t('filterPay'))}">${_downPaid(e)}</td>${paper&&bike?'<td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>':''}</tr>`).join('')||`<tr><td colspan="${cols.length}">—</td></tr>`}</tbody></table>`;
}
function _downHtml(){
  const c=_downCalls(),adm=isAdmin(),ss=_downSess(),card=(id,k,h,x)=>`<section class="form-section set-card${x||''}" data-down="${id}" aria-labelledby="dwn-${id}"><h2 class="form-title" id="dwn-${id}">${esc(t(k))}</h2>${h}</section>`;
  return`<div class="dwn-acts"><button type="button" class="btn-primary" id="dwn-print" data-on-click="${_on('_downPrint')}">${ICON_PRINT} ${esc(t('eonPrint'))}</button></div><div class="set-grid">
    ${card('call','dwnCall',(c.length?`<ul class="ops-list dwn-calls">${c.map(x=>`<li><span><strong>${esc(x.n||x.p)}</strong>${x.r?`<small>${esc(x.r)}</small>`:''}</span>${x.p?`<a class="btn-sm btn-secondary" href="tel:${esc(x.p.replace(/[^\d+]/g,''))}"><bdi dir="ltr">${esc(x.p)}</bdi></a>`:''}</li>`).join('')}</ul>`:_emptyState(t('dwnCallNone')))+(adm?`<button type="button" class="btn-secondary" id="dwn-edit" data-on-click="${_on('_downEdit')}">${esc(t('tplEdit'))}</button>`:''))}
    ${card('paper','dwnPaper',_downOl(DOWN_PAPER))}
    ${card('list','dwnList',`${ss.length?`<div class="set-k">${esc(S._cacheOnly||_isOffline()?t('savedCopyLabel'):t('liveLabel'))}</div>`:''}${ss.map(s=>`<h3 class="dwn-h">${esc(_sessLabel(s))}</h3><div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrap">${_downTbl(s)}</div>`).join('')||_emptyState(t('daySheetNone'))}`,' set-wide')}
    ${card('after','dwnAfter',_downOl(DOWN_AFTER))}</div>`;
}
// For the desk drawer: whom to call, the steps, tonight's list with room to write, and empty lines for walk-ins.
function _downPrint(){
  const c=_downCalls(),h=(k,b)=>`<section><h2>${esc(t(k))}</h2>${b}</section>`,wc=['colRider','repColPhone','colBike','dwnOut','dwnBack','filterPay'];
  const body=h('dwnCall',`<table><tbody>${(c.length?c:[{},{},{}]).map(x=>`<tr><td class="rp-name">${esc(x.n||'')||'&nbsp;'}</td><td>${esc(x.r||'')}</td><td><bdi dir="ltr">${esc(x.p||'')}</bdi></td></tr>`).join('')}</tbody></table>`)
    +h('dwnPaper',_downOl(DOWN_PAPER))+_downSess().map(s=>`<section><h2>${esc(_sessLabel(s))}</h2>${_downTbl(s,1)}</section>`).join('')
    +h('dwnWalk',`<table><thead><tr>${wc.map(k=>`<th>${esc(t(k))}</th>`).join('')}</tr></thead><tbody>${'<tr>'.concat('<td>&nbsp;</td>'.repeat(wc.length),'</tr>').repeat(12)}</tbody></table>`)+h('dwnAfter',_downOl(DOWN_AFTER));
  _openReport(_reportShell({rid:'day',kind:t('setTabDown'),title:t('setTabDown'),body}),1100,760);
}
function _downEdit(){
  if(!isAdmin())return;
  const l=_downCalls();while(l.length<3)l.push({n:'',r:'',p:''});
  S._dwn={l,busy:false,err:null};_downEdRender();
}
function _downClose(){if(S._dwn&&S._dwn.busy)return;S._dwn=null;closeConfirm();}
function _downSet(i,k,v){const E=S._dwn;if(E&&E.l[i])E.l[i][k]=v;}
function _downMore(){const E=S._dwn;if(!E||E.l.length>=DOWN_MAX)return;E.l.push({n:'',r:'',p:''});_downEdRender();const f=document.getElementById('dwn-n-'+(E.l.length-1));if(f)f.focus();}
function _downEdRender(){
  const E=S._dwn,host=document.getElementById('confirm-modal');if(!E||!host)return;
  const f=(i,k,l,type,max,x)=>`<div class="form-group"><label for="dwn-${k}-${i}">${esc(t(l))}</label><input type="${type}" id="dwn-${k}-${i}" maxlength="${max}" value="${esc(E.l[i][k])}"${x||''}${E.err===i&&k==='p'?` aria-invalid="true" aria-describedby="dwn-err-${i}"`:''} data-on-input="${_on('_downSet',i,k,_P('value'))}">${E.err===i&&k==='p'?`<div class="field-err" id="dwn-err-${i}" role="alert">${esc(t('dwnPhoneBad'))}</div>`:''}</div>`,dis=E.busy?' disabled':'';
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop"><div class="modal-box ca-msg-box pl-ed" role="dialog" aria-modal="true" aria-labelledby="dwn-t">
    <div class="ca-msg-head"><div class="modal-title cmy-m0" id="dwn-t">${esc(t('dwnCall'))}</div><button type="button" class="ca-x x-close" data-on-click="${_on('_downClose')}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    ${E.l.map((x,i)=>`<div class="dwn-row">${f(i,'n','rbName','text',60)}${f(i,'r','dwnFor','text',60)}${f(i,'p','repColPhone','tel',24,' dir="ltr"')}</div>`).join('')}
    ${E.l.length<DOWN_MAX?`<button type="button" class="btn-sm btn-secondary" id="dwn-more"${dis} data-on-click="${_on('_downMore')}">${esc(t('dwnMore'))}</button>`:''}
    <div class="ca-actions"><button type="button" class="btn-primary" id="dwn-save"${dis} data-on-click="${_on('_downSave')}">${esc(t('saveBtn'))}</button><button type="button" class="btn-secondary"${dis} data-on-click="${_on('_downClose')}">${esc(t('cancelBtn'))}</button></div></div></div>`;
}
async function _downSave(){
  const E=S._dwn;if(!E||E.busy)return;
  const l=E.l.map(x=>({n:x.n.replace(/\s+/g,' ').trim(),r:x.r.replace(/\s+/g,' ').trim(),p:_asciiDigits(x.p).replace(/\s+/g,' ').trim()}));
  const bad=l.findIndex(x=>(x.n||x.r||x.p)&&!/^\+?[\d ()-]{3,24}$/.test(x.p));E.err=bad<0?null:bad;
  if(bad>=0){_downEdRender();const f=document.getElementById('dwn-p-'+bad);if(f)f.focus();return;}
  E.busy=true;_downEdRender();
  const v=l.filter(x=>x.p),b=await _bizSave({down_call:v.length?v:null},t('dwnCall'));
  E.busy=false;if(!b){if(S._dwn===E)_downEdRender();return;}
  _downKeep();S._dwn=null;closeConfirm();if(S.staffTab==='settings')renderSettings();
}
