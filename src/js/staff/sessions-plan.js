// ── Planning ahead: the usual sessions a week still misses ──
// Each day ahead in the week calendar shows, dashed, the session of last week (the nearest of the four weeks before) that it
// does not have yet. One tap makes it from that one, as Copy does: closed, a Draft, with the clash check and one Undo.
// Weekly kinds count from one week; anything else only when it was held in two of the four weeks before.
const SPL_WEEKLY=['jcc','community','petromin','swim','workshop','snd96','yoga','wed','fri'];
function _splPlain(){return !S.sessQ&&['sessStatusFilter','sessLocFilter','sessFill','sessDow','sessGen','sessFlag'].every(k=>!S[k]||S[k]==='all');}
function _splDays(){const m=new Map();allSessions().forEach(s=>{if(!s)return;const d=_ssDay(s);if(!m.has(d))m.set(d,[]);m.get(d).push(s);});return m;}
function _splMissing(iso,days){
  const today=todayStr();if(iso<today)return[];
  // a session taken off that day by hand still counts: staff have decided on it
  const have=days.get(iso)||[],kinds=new Map();
  for(let w=1;w<=4;w++){const d=_ssPlus(iso,-7*w);(days.get(d)||[]).forEach(s=>{
    if(s.status==='deleted'||(d<today&&_n6sDraft(s)))return; // a draft nobody opened was never held
    const k=_nsKindOf(s);if(!kinds.has(k))kinds.set(k,new Map());const x=kinds.get(k);if(!x.has(w))x.set(w,[]);x.get(w).push(s);});}
  const out=[];
  kinds.forEach((weeks,k)=>{
    if(weeks.size<2&&!(SPL_WEEKLY.includes(k)&&weeks.has(1)))return;
    const w=Math.min(...weeks.keys()),src=weeks.get(w),on=have.filter(s=>_nsKindOf(s)===k),miss=src.length-on.length;if(miss<=0)return;
    const at=new Set(on.map(_sessStart));
    src.filter(s=>!at.has(_sessStart(s))).slice(0,miss).forEach(s=>out.push({s,w}));
  });
  return out.sort((a,b)=>_sessStart(a.s).localeCompare(_sessStart(b.s)));
}
function _splGhosts(iso,days){
  if(!days)return'';
  return _splMissing(iso,days).filter(({s})=>!S.sessKind||S.sessKind==='all'||_rideKind(s)===S.sessKind).map(({s,w})=>{
    const as=w===1?t('splLastWeek'):t('splAsOn').replace('{0}',shortDate(_ssDay(s))),nm=_sessShortG(s),tm=fmt12h(_sessStart(s));
    return`<button type="button" class="cal-sess spl-ghost ev-${_evOf(s)}" data-on-click="${_on('_splMake',s.id,w*7)}" aria-label="${esc(t('splMakeLbl').replace('{0}',nm).replace('{1}',dayLabel(s.day)+' '+shortDate(iso)+' '+tm))}">${_sessMk(s,12)}<span class="spl-g-t">${esc(`${nm}, ${_dayShort(new Date(iso+'T12:00:00Z').getUTCDay())} ${tm}, ${as}`)}</span><span class="spl-g-add" aria-hidden="true">+</span></button>`;
  }).join('');
}
function _splMake(id,days){if(!_editOk('sessions'))return;return _busyRun('n6s-copy',()=>_n6sCopyDo(days,[id]));}
// ── Three days before: a session still a draft, with nobody on its crew or with no place ──
const SPL_AHEAD=3;
function _splDayTx(s){const d=_ssDay(s);return _fmtD(new Date(d+'T12:00:00Z'),{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})||shortDate(d);}
// The kinds that gather at a point staff set: the rest have their venue by kind. A city alone is no place.
function _splNoPlace(s){
  if(!(_meetsAt(s)||_isYoga(s)||_isFarm(s)||_isPaint(s)||_rideKind(s)==='event')||_isKtbus(s))return false;
  const loc=String(s.location||'').trim();
  return!_plId(s)&&!_safeUrl(s.meet_url)&&!_meetLL(s)&&!_meetNm(s)&&(!loc||['jeddah','riyadh','alula','other'].includes(loc.toLowerCase()));
}
// What each session of today and the next three days still misses. The crew is asked about only while the rota is in use: with not
// one name on any night of the last two weeks or ahead, every session would say it.
function _splDue(){
  const td=todayStr(),end=_ssPlus(td,SPL_AHEAD),R=S._n6rRota,out=[];
  allSessions().forEach(s=>{
    if(!s||s.status==='deleted'||s.cancelled_at)return;
    const d=_ssDay(s);if(d<td||d>end||_sessEnded(s))return;
    const dr=_n6sDraft(s),why=[];
    if(s.status==='closed'&&!dr&&!_n6sTimed(s)&&!_sessFb(s)&&!_placesTaken(s))return; // closed on purpose, with nobody booked
    if(dr)why.push('draft');
    if(R&&R.size&&!_n6rRotaOf(s.id).length)why.push('crew');
    if(_splNoPlace(s))why.push('place');
    if(why.length)out.push({s,why});
  });
  return out.sort((a,b)=>_ssDay(a.s).localeCompare(_ssDay(b.s))||_sessStart(a.s).localeCompare(_sessStart(b.s)));
}
const SPL_WHY={draft:['splDraft','splOpenIt'],crew:['splNoCrew','splAddCrew'],place:['splNoPlace','splSetPlace']};
function _splWhyTx(s,w){return t(SPL_WHY[w][0]).replace('{0}',_splDayTx(s));}
function _splAlertsHtml(){
  if(!_editOk('sessions'))return'';
  const h=_splDue().map(({s,why})=>`<div class="n6r-al n6r-al-amber"><strong>${esc((why.includes('draft')?'':_splDayTx(s)+' · ')+_evName(s))}</strong>${why.map(w=>`<span class="spl-why">${esc(_splWhyTx(s,w))} <button type="button" class="btn-sm btn-muted" aria-label="${esc(t(SPL_WHY[w][1])+': '+_evName(s)+' '+_splDayTx(s))}" data-on-click="${_on('_splFix',s.id,w)}">${t(SPL_WHY[w][1])}</button></span>`).join('')}</div>`).join('');
  return h+_splWxAlerts();
}
function _splFix(id,w){
  if(!_sessGet(id)||!_editOk('sessions'))return;
  if(w==='draft')return toggleSession(id,'open');
  if(w==='place'){startEditSession(id);setTimeout(()=>{const e=['es-place','es-map','es-meet-name'].map(x=>document.getElementById(x)).find(Boolean);if(e){e.scrollIntoView({behavior:_sb(),block:'center'});e.focus({preventScroll:true});}},60);return;}
  S.sessView='list';selectSessionDetail(id);setTimeout(()=>{const e=document.getElementById('n6r-rn');if(e){e.scrollIntoView({behavior:_sb(),block:'center'});e.focus({preventScroll:true});}},60);
}
// From the bell: the session itself, or straight to the field that is empty. A draft is opened there by its own button.
function _splGo(id,w){setStaffTab('sessions');if(w==='wx'){S.sessView='list';selectSessionDetail(id);_splWxShow(id);}else if(w==='draft'||!_editOk('sessions')){S.sessView='list';selectSessionDetail(id);}else _splFix(id,w);}
function _splBell(add,L){
  if(!_deskTabOk('sessions')||!_editOk('sessions'))return;
  const due=L.queue?_splDue():[],nm=s=>_evName(s);
  if(L.queue&&!S._n6rRota&&!S._n6rRotaNo&&!S._splRotaAsk){S._splRotaAsk=true;Promise.resolve(_n6rRotaLoad()).then(()=>{try{_ntSync();}catch(_){}},()=>{});}
  const at=s=>new Date(Date.parse(_ssPlus(_ssDay(s),-SPL_AHEAD)+'T00:00:00+03:00')).toISOString();
  add('sprep',due.flatMap(({s,why})=>why.map(w=>({id:w+':'+s.id,txt:w==='draft'?_splWhyTx(s,w)+' · '+nm(s):_splDayTx(s)+' · '+nm(s)+': '+_splWhyTx(s,w),at:at(s),nofold:true,go:['_splGo',s.id,w]}))),'splBellK','warn',['setStaffTab','sessions'],L.queue);
  if(_splWxOn()){_splWxLoad();add('swx',_splWxDue().map(x=>({id:'wx:'+x.s.id,txt:nm(x.s)+' '+_splDayTx(x.s)+': '+_splWxTx(x),go:['_splGo',x.s.id,'wx']})),'splWxK','warn',['setStaffTab','sessions'],L.queue&&!!S._splWx);}
}
// ── The rain warning, offered when the forecast for a session's own hours passes the limits in Settings ──
// Two limits, both empty until an admin fills them: the chance of rain (%) and the wind (km/h). Nothing is read while both are
// empty, and nothing reaches a rider without the tap on Show in the warning's own pop-up. Open-Meteo, as the sessions' heat.
function _splLim(){const n=k=>{const v=Number(_biz(k,0));return isFinite(v)&&v>0?v:0;};return{r:n('rain_pct'),w:n('wind_kmh')};}
function _splWxOn(){const l=_splLim();return l.r>0||l.w>0;}
function _splWxLL(s){
  const p=(S.places||[]).find(x=>x&&x.id===_plId(s)),c=p&&p.lat!=null&&p.lng!=null?[+p.lat,+p.lng]:s.meet_lat!=null&&s.meet_lng!=null&&s.meet_lat!==''?[+s.meet_lat,+s.meet_lng]:null;
  return c&&c.every(isFinite)&&Math.abs(c[0])<=90&&Math.abs(c[1])<=180?c:/riyadh/i.test(s.location||'')?[24.7136,46.6753]:[21.6246,39.1068];
}
function _splWxKey(s){return _splWxLL(s).map(n=>n.toFixed(2)).join(',');}
// Today's sessions and tomorrow's that hand out bikes or ride them, still ahead and without a warning of their own.
function _splWxSess(){
  const td=todayStr(),tm=_ssPlus(td,1);
  return allSessions().filter(s=>s&&s.status!=='deleted'&&!s.cancelled_at&&!_n6sDraft(s)&&_needsBike(s)&&[td,tm].includes(_ssDay(s))&&_rnwEndOf(s)>Date.now()&&!(_rainWin(s)&&_rainWin(s).u>Date.now()));
}
function _splWxLoad(){
  if(!_splWxOn()||typeof fetch==='undefined'||S._splWxBusy||(typeof navigator!=='undefined'&&navigator.onLine===false))return;
  if(!S._splWx)try{const c=JSON.parse(localStorage.getItem('cq_spl_wx')||'null');if(c&&typeof c==='object')S._splWx=c;}catch(_){}
  const M=S._splWx||{},td=todayStr(),want=[...new Map(_splWxSess().map(s=>[_splWxKey(s),_splWxLL(s)]))].filter(([k])=>!(M[k]&&M[k].d===td&&Date.now()-M[k].at<36e5));
  if(!want.length){if(!S._splWx)S._splWx={};return;}
  if(S._splWxBad&&Date.now()-S._splWxBad<6e5)return;
  S._splWxBusy=true;
  Promise.all(want.map(([k,ll])=>fetch(`https://api.open-meteo.com/v1/forecast?latitude=${ll[0].toFixed(2)}&longitude=${ll[1].toFixed(2)}&hourly=precipitation_probability,wind_speed_10m&timezone=Asia%2FRiyadh&start_date=${td}&end_date=${_ssPlus(td,2)}`)
    .then(r=>{if(!r.ok)throw new Error('wx '+r.status);return r.json();}).then(j=>{const h=j&&j.hourly;if(!h||!Array.isArray(h.time))throw new Error('wx empty');return[k,{at:Date.now(),d:td,t:h.time,r:h.precipitation_probability||[],w:h.wind_speed_10m||[]}];})))
    .then(l=>{S._splWx=Object.fromEntries(l.concat(Object.entries(M).filter(([k,v])=>v&&v.d===td&&!l.some(x=>x[0]===k))));S._splWxBad=0;try{localStorage.setItem('cq_spl_wx',JSON.stringify(S._splWx));}catch(_){}},()=>{S._splWxBad=Date.now();})
    .then(()=>{S._splWxBusy=false;if(S._splWxBad||S.view!=='staff')return;try{_ntSync();}catch(_){}if(S.staffTab==='sessions'&&!_nsFormBusy()&&!S.showAddSession&&!S.editSessionId)renderSessions();});
}
// The worst of the session's hours: the hour it starts in to the hour it ends in, those already over left out.
function _splWxOf(s){
  const x=(S._splWx||{})[_splWxKey(s)],l=_splLim(),st=_hhmmToMin(_sessStart(s)),e=_rnwEndOf(s);
  if(!x||x.d!==todayStr()||st==null||!(e>0))return null;
  const b=Date.parse(_ssDay(s)+'T00:00:00+03:00')+st*6e4,end=Math.max(e,b+36e5);let r=0,w=0;
  x.t.forEach((h,i)=>{const m=Date.parse(h+':00+03:00');if(m+36e5<=Math.max(b,Date.now())||m>=end)return;r=Math.max(r,Number(x.r[i])||0);w=Math.max(w,Number(x.w[i])||0);});
  const rain=l.r>0&&r>=l.r,wind=l.w>0&&w>=l.w;
  return rain||wind?{s,r:rain?Math.round(r):0,w:wind?Math.round(w):0,f:Math.max(b,Date.now()),u:end}:null;
}
function _splWxDue(){return _splWxOn()?_splWxSess().map(_splWxOf).filter(Boolean):[];}
function _splWxTx(x){return[x.r?t('splRainAt').replace('{0}',x.r):'',x.w?t('splWindAt').replace('{0}',x.w):''].filter(Boolean).join(' · ');}
function _splWxBtn(s){return`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('splShowW')+': '+_evName(s)+' '+_splDayTx(s))}" data-on-click="${_on('_splWxShow',s.id)}">${t('splShowW')}</button>`;}
function _splWxFor(s){return _splWxOn()&&_splWxSess().some(x=>x.id===s.id)?_splWxOf(s):null;}
function _splWxChip(s){const x=_splWxFor(s);return x?`<span class="spl-wx">${_cuIc('warn',12)}${esc(_splWxTx(x))}</span>`:'';}
function _splWxLine(s){const x=_editOk('sessions')?_splWxFor(s):null;return x?`<div class="n6r-line spl-wx-line"><span>${_cuIc('warn',14)} ${esc(_splWxTx(x))}</span> ${_splWxBtn(s)}</div>`:'';}
function _splWxAlerts(){return _splWxDue().map(x=>`<div class="n6r-al n6r-al-amber"><strong>${esc(_splDayTx(x.s)+' · '+_evName(x.s))}</strong><span class="spl-why">${esc(_splWxTx(x))} ${_splWxBtn(x.s)}</span></div>`).join('');}
function _splWxShow(id){const s=_sessGet(id),x=s&&_splWxFor(s);if(s)_rnwOpen(id,x||null);}
// ── Marked days: holidays and school breaks from the list in Settings > Business, Ramadan from the dates staff keep for it ──
// The list starts empty and nothing is marked until it is filled. {n, a, k: 'hol' | 'sch', f, u}: name, Arabic name, kind, first and last day.
function _splDaysOk(l){return(Array.isArray(l)?l:[]).filter(x=>x&&/^\d{4}-\d\d-\d\d$/.test(x.f||'')&&/^\d{4}-\d\d-\d\d$/.test(x.u||'')&&x.u>=x.f&&(x.n||x.a));}
function _splMarks(from,to){
  const day=v=>String(v||'').slice(0,10);
  return[..._splDaysOk(_biz('cal_days',[])).map(x=>({k:x.k==='sch'?'sch':'hol',n:(S.lang==='ar'?x.a||x.n:x.n||x.a),f:x.f,u:x.u})),
    ..._ssRam().map(r=>({k:'ram',n:t('splRamadan'),f:day(r.starts_on),u:day(r.ends_on)}))].filter(x=>x.f<=to&&x.u>=from).sort((a,b)=>a.f.localeCompare(b.f));
}
function _splMarksIn(iso){return _splMarks(iso,iso).map(x=>`<span class="spl-day spl-day-${x.k}">${esc(x.n)}</span>`).join('');}
function _splRamIn(){if(S.view!=='staff')return;if(S.staffTab==='sessions'&&S.sessView==='cal'&&!_nsFormBusy())renderSessions();else document.querySelectorAll('[data-spl-days]').forEach(el=>{el.innerHTML=_splDaysTx(...el.getAttribute('data-spl-days').split(','));});}
function _splDaysTx(a,b){return _splMarks(a,b).map(x=>`<span class="spl-day spl-day-${x.k}">${esc(x.n)}</span> <bdi>${esc(shortDate(x.f)+(x.u>x.f?' – '+shortDate(x.u):''))}</bdi>`).map(h=>`<span class="spl-days-i">${h}</span>`).join('');}
// Under a chart of sessions: the marked days between its first session and its last.
function _splDaysLine(list){const d=(list||[]).map(_ssDay).sort();return d.length?`<div class="spl-days" data-spl-days="${esc(d[0]+','+d[d.length-1])}">${_splDaysTx(d[0],d[d.length-1])}</div>`:'';}
// The list's own rows in Settings: added and taken off in place, so nothing typed in the other cards is lost.
function _splDayRow(x,dis){
  x=x||{};const f=(c,k,type,v,ex)=>`<label class="spl-dr-f"><span>${t(k)}</span><input type="${type}" data-sd="${c}" value="${esc(v||'')}"${ex||''}${dis||''}></label>`;
  return`<div class="spl-dr" role="group" aria-label="${esc(x.n||t('splDayNew'))}">${f('n','splDayN','text',x.n,' maxlength="60" dir="ltr"')}${f('a','splDayA','text',x.a,' maxlength="60" dir="rtl" lang="ar"')}<label class="spl-dr-f"><span>${t('splDayK')}</span><select data-sd="k"${dis||''}><option value="hol">${t('splHol')}</option><option value="sch"${x.k==='sch'?' selected':''}>${t('splSch')}</option></select></label>${f('f','splDayF','date',x.f)}${f('u','splDayU','date',x.u)}${dis?'':`<button type="button" class="btn-sm btn-muted spl-dr-x" data-on-click="${_on('_splDayDel',_EL)}">${t('removeBtn')}</button>`}</div>`;
}
function _splDaysField(id,cur,dis){
  const ram=_ssRam().filter(r=>String(r.ends_on||'')>=todayStr()).map(r=>shortDate(String(r.starts_on).slice(0,10))+' – '+shortDate(String(r.ends_on).slice(0,10)));
  return`<div id="${id}" class="spl-drs">${_splDaysOk(cur).map(x=>_splDayRow(x,dis)).join('')}</div>${dis?'':`<button type="button" class="btn-secondary" id="${id}-add" data-on-click="${_on('_splDayAdd',id)}">+ ${t('splDayAdd')}</button>`}
    ${ram.length?`<div class="set-hint">${t('splRamadan')}: <bdi>${esc(ram.join(', '))}</bdi></div>`:''}`;
}
function _splDayAdd(id){const b=document.getElementById(id);if(!b||b.children.length>=60)return;b.insertAdjacentHTML('beforeend',_splDayRow());b.lastElementChild.querySelector('input').focus();}
function _splDayDel(el){const r=el.closest('.spl-dr'),b=r&&r.parentElement;if(!r)return;r.remove();const a=document.getElementById(b.id+'-add');if(a)a.focus();}
// Read back for the card's Save: {v} the list by first day, or {bad: the field, the message}. A row left whole empty is no row.
function _splDaysRead(id){
  const out=[];let i=0;
  for(const r of document.querySelectorAll('#'+id+' .spl-dr')){
    const g=c=>r.querySelector(`[data-sd="${c}"]`),v=c=>String(g(c).value||'').trim(),bad=(c,k)=>{const e=g(c);e.id=e.id||`${id}-${c}-${i}`;return{bad:[e.id,t(k)]};};i++;
    if(!v('n')&&!v('a')&&!v('f')&&!v('u'))continue;
    if(!v('n')&&!v('a'))return bad('n','splErrName');
    if(!/^\d{4}-\d\d-\d\d$/.test(v('f')))return bad('f','errPickDate');
    const u=v('u')||v('f');if(u<v('f'))return bad('u','splErrOrder');
    out.push({n:v('n').slice(0,60),a:v('a').slice(0,60),k:v('k'),f:v('f'),u});
  }
  return{v:out.length?out.sort((a,b)=>a.f.localeCompare(b.f)):null};
}
// ── Edit the table: start, end, places and waitlist as boxes on a laptop, written by one Save ──
// S._te: {session id: {st, en, cap, wl}}, only what was typed. Kept over a repaint, asked about before the section is left.
function _teWide(){return !!(window.matchMedia&&matchMedia('(min-width:1024px)').matches);}
function _teCan(){return _editOk('sessions')&&!_simpleOn()&&_teWide();}
function _teN(){return Object.keys(S._te||{}).length;}
function _teOk(s){return !!s&&s.status!=='deleted'&&!s.cancelled_at&&_ssDay(s)>=todayStr()&&!_isAl(s)&&!_isKtbus(s);}
function _teWas(s){
  const sl=parseSlots(s.bike_slots)||{},m=String(sl._time||'').match(/(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?/)||[],w=waitlistRule(s),p=x=>x?x.padStart(5,'0'):'';
  return{st:p(m[1]),en:p(m[2]),cap:_editSeats(s)?String(s.spots!=null?s.spots:s.capacity??''):typeof sl._total==='number'?String(sl._total):null,wl:w?String(w.v):'',pct:!!w&&w.m==='pct'}; // cap null: counted by bike type or by the bikes picked, which its own form sets
}
function _teOpen(){if(!_teCan())return;_draftReg('spltab','sessions',()=>!!S._teOn&&_teN()>0,_teClose);S._teOn=true;S._te={};S.sessSel=[];renderSessions();}
function _teClose(){S._teOn=false;S._te={};renderSessions();}
function _teCancel(){if(_teN()&&_draftAsk('sessions',()=>{}))return;_teClose();}
function _teSet(v,id,k){
  const s=_sessGet(id);if(!s)return;const T=S._te||(S._te={}),r={...(T[id]||{})};
  if(String(v)===String(_teWas(s)[k]))delete r[k];else r[k]=String(v);
  if(Object.keys(r).length)T[id]=r;else delete T[id];
  const b=document.getElementById('te-save');if(b){b.disabled=!_teN();b.textContent=_teSaveTx();}
}
function _teSaveTx(){const n=_teN();return t('saveBtn')+(n?` (${n})`:'');}
function _teBar(){
  if(!_teCan())return'';
  return S._teOn?`<div class="spl-te-bar"><button type="button" class="btn-secondary" data-on-click="${_on('_teCancel')}">${t('cancelBtn')}</button><button type="button" class="btn-primary" id="te-save"${_teN()?'':' disabled'} data-on-click="${_on('_teSave')}">${esc(_teSaveTx())}</button></div>`
    :`<div class="spl-te-bar"><button type="button" class="btn-secondary" data-on-click="${_on('_teOpen')}">${t('splTeBtn')}</button></div>`;
}
function _teHtml(list){
  const rows=list.filter(_teOk);
  return`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper ss-tbl-wrap"><table class="ss-tbl spl-te"><caption class="sr-only">${t('splTeBtn')}</caption>
    <thead><tr>${['colDate','splTeSess','splTeSt','splTeEn','splTeCap','wlCapLabel'].map(k=>`<th scope="col">${esc(t(k))}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(s=>{const w=_teWas(s),e=(S._te||{})[s.id]||{},nm=_evName(s)+' '+_splDayTx(s),x=(k,ty,l,ex)=>`<input type="${ty}" id="te-${k}-${esc(s.id)}" value="${esc(e[k]??w[k])}" aria-label="${esc(t(l)+': '+nm)}"${ex||''} data-on-input="${_on('_teSet',_P('value'),s.id,k)}">`;
      return`<tr class="ss-tr${S._te&&S._te[s.id]?' ss-on':''}"><td>${esc(_splDayTx(s))}</td><td>${_sessMk(s)} ${esc(_evName(s))}</td><td>${x('st','time','splTeSt')}</td><td>${x('en','time','splTeEn')}</td>
        <td>${w.cap==null?`<bdi>${_placesCap(s)}</bdi> <span class="ss-c-muted">${esc(t('splTeByBike'))}</span>`:x('cap','text','splTeCap',' data-num inputmode="numeric" min="1" max="500"')}</td><td><span class="spl-te-wl">${x('wl','text','wlCapLabel',` data-num inputmode="numeric" min="0" max="${w.pct?100:500}"`)}${w.pct?'%':''}</span></td></tr>`;}).join('')||`<tr><td colspan="6">${esc(t('ssNone'))}</td></tr>`}</tbody></table></div>`;
}
// A session's times laid into its settings, with what follows the start, as the bulk edit does. b empty: one time alone.
function _teTimes(s,sl,a,b){
  const was=sl._time;sl._time=b?`${a} - ${b}`:a;
  if(sl._ciw&&_ciwMoved(was,sl._time))delete sl._ciw;
  if(sl._collect&&!_twoTimesSess(s)&&_collectLate(sl._collect,a))delete sl._collect;
}
function _teSave(){return _busyRun('n6s-edit',_teSaveGo);}
async function _teSaveGo(){
  if(!_editOk('sessions')||!_teN())return;
  const T=S._te,bad=(id,k,m)=>{const e=document.getElementById(`te-${k}-${id}`);if(e){_fieldErr(e,m);e.focus();}else toast(m,'error');};
  await _sessReload(Object.keys(T)); // the rows as the server holds them now: only what was typed here is laid over them
  const plan=[];
  for(const id of Object.keys(T)){
    const s=_sessGet(id),e=T[id];if(!_teOk(s))continue;
    const w=_teWas(s),sl={...(parseSlots(s.bike_slots)||{})},p={};let slc=false;
    if(e.st!=null||e.en!=null){
      const a=_asciiDigits(e.st??w.st),b=_asciiDigits(e.en??w.en);
      if(_hhmmToMin(a)==null)return bad(id,'st',t('splTeErrTime'));
      if(b?_hhmmToMin(b)==null:w.en&&_rideKind(s)!=='vlap')return bad(id,'en',t('splTeErrTime')); // a session with one time keeps one; one with two needs both, as its form says
      _teTimes(s,sl,a,b);slc=true;
    }
    if(e.wl!=null){const v=_asciiDigits(e.wl.trim()),n=v===''?0:Number(v);if(!Number.isInteger(n)||n<0||n>(w.pct?100:500))return bad(id,'wl',t('bizRangeErr').replace('{0}',0).replace('{1}',w.pct?100:500));
      if(n)sl._wl={m:w.pct?'pct':'count',v:n};else delete sl._wl;slc=true;}
    if(e.cap!=null&&w.cap!=null){const n=Number(_asciiDigits(e.cap.trim()));if(!Number.isInteger(n)||n<1||n>500)return bad(id,'cap',t('bizRangeErr').replace('{0}',1).replace('{1}',500));
      p.capacity=n;if(_editSeats(s))p.spots=n;else{sl._total=n;slc=true;}}
    if(slc)p.bike_slots=JSON.stringify(sl);
    if(Object.keys(p).length)plan.push([s,p]);
  }
  if(!plan.length){_teClose();return;}
  for(const[s,p]of plan)if(p.bike_slots&&!await _n6sClashGate([{...s,...p}],s.id,s))return;
  if(!await _dkYCapOk(plan.filter(([,p])=>p.capacity!=null).map(([s,p])=>[s,p.capacity])))return;
  const done=[];
  for(const[s,p]of plan){
    const back={};Object.keys(p).forEach(k=>{back[k]=s[k]===undefined?null:s[k];});
    if(_writeErr(await _sessPatch(s.id,p),'edit sessions'))break;
    done.push([s.id,back]);delete T[s.id];
  }
  if(!done.length)return;
  const ids=done.map(x=>x[0]),msg=_lgw(()=>_tnk('n6sEdited',done.length).replace('{0}',done.length));
  await _sessReload(ids);if(!_teN())S._teOn=false; // a refused row stays typed
  toast(msg,'success');logAction(msg);
  pushUndo(msg,async()=>{for(const[id,b]of done){if(_writeErr(await _sessPatch(id,b),'undo edit sessions'))return false;}await _sessReload(ids);renderSessions();renderStaffQueue();});
  renderSessions();renderStaffQueue();
}
