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
  const h=_splDue().map(({s,why})=>`<div class="n6r-al n6r-al-amber"><strong>${esc(_splDayTx(s)+' · '+_evName(s))}</strong>${why.map(w=>`<span class="spl-why">${esc(_splWhyTx(s,w))} <button type="button" class="btn-sm btn-muted" aria-label="${esc(t(SPL_WHY[w][1])+': '+_evName(s)+' '+_splDayTx(s))}" data-on-click="${_on('_splFix',s.id,w)}">${t(SPL_WHY[w][1])}</button></span>`).join('')}</div>`).join('');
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
