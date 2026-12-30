function _vmCfg(){const W=_vm();return{...VM_DEF,...(W.cfg||{}),caps:{...VM_DEF.caps,...((W.cfg||{}).caps||{})}};}
function _vmMissing(e){const c=String(e&&e.code||''),m=String(e&&e.message||'');return c==='PGRST205'||c==='42P01'||/volunteer/.test(m)&&/does not exist|schema cache/.test(m);}
async function _vmLoad(force){
  const W=_vm();
  // Forced, after a write: a read already on its way began before the write, so once it ends the rows are read again (full review 2026-12-22).
  if(W.busy){if(!force)return W.p;try{await W.p;}catch(_){}if(W.busy)return W.p;}
  if(!force&&W.rows&&Date.now()-W.at<30000)return;
  W.busy=true;W.err=false;
  W.p=_vmRead(W);return W.p;
}
// Named columns (2026-11-06 review, VL02): shifts and hours by name, hours of the last twelve months unless the Hours tab
// asks for older ones (W.hoursAll); everyone's total comes from the account (customers.volunteer_hours, kept by a trigger).
const VM_SH_COLS='id,session_id,customer_id,status,role,pref_role,message,note,decided_at,decided_by,clock_in,clock_out,clock_in_by,clock_out_by,lead,briefed_at,reminded_at,created_at,updated_at';
// What each event worked gives (20261109120000): its VL- free ride (promo_codes.volunteer_session_id) and its certificate.
const VM_PC_COLS='id,code,uses,active,expires_at,customer_id,volunteer_session_id,created_at';
const VM_VC_COLS='id,serial,code,kind,name,session_id,customer_id,hours,issued_at,issued_by,revoked_at,initiative,event_date,period_from,period_to';
const VM_H_COLS='id,customer_id,session_id,hours,worked_on,source,note,added_by,voided_at,voided_by,created_at';
// The volunteer enhancements (20261111140000): on a shift, when they plan to leave, that they confirmed they are coming, why
// they withdrew and why staff declined them; on a certificate, the role, skills and partner it was issued with. A database
// before it has none of them, and a read that names one fails whole (42703): the first such failure drops them for the visit.
const VM_SH_NEW=',plan_leave,coming_at,withdraw_reason,decline_reason',VM_VC_NEW=',role,skills,skills_ar,partner,partner_ar';
// On the day (20261231171800): how late they said they run, and an arrival kept on their phone (kept_in: the tap; kept_at: when it came in).
const VM_SH_DAY=',late_min,late_at,kept_in,kept_at';
function _vmColGone(e){return String(e&&e.code||'')==='42703'||/column .* does not exist/i.test(String(e&&e.message||''));}
async function _vmColsGet(flag,cols,q){
  // cols: the base, then what each later migration added; S[flag]: how many of those, newest first, this database lacks
  for(let n=+S[flag]||0;;n++){const r=await _n6vGet(q(cols.slice(0,cols.length-n).join('')));if(!r.error||n>=cols.length-1||!_vmColGone(r.error)){S[flag]=n;return r;}}
}
const _vmShQ=q=>_vmColsGet('_vmShOld',[VM_SH_COLS,VM_SH_NEW,',slots',VM_SH_DAY],q),_vmVcQ=q=>_vmColsGet('_vmVcOld',[VM_VC_COLS,VM_VC_NEW],q);
function _n6vSince(){return _ksaYmd(Date.now()-365*864e5);}
function _n6vGet(q){return Promise.resolve(q).catch(e=>({error:e}));}
async function _vmRead(W){
  const get=_n6vGet;
  // Every row, a page at a time (bug hunt 2026-11-18): one request stops at PostgREST's 1,000 rows whatever .limit says, so
  // past that the shifts (read in no order) dropped any part of a night's team, and the hours, totals, rewards and ratings
  // all but the newest thousand. Each read ends its sort on a unique column (_pagedAll).
  const hq=()=>{let q=sb.from('volunteer_hours').select(VM_H_COLS);if(!W.hoursAll)q=q.gte('worked_on',_n6vSince());return q.order('worked_on',{ascending:false}).order('id',{ascending:false});};
  const[a,b,c,d,e,f,g,h,i]=await Promise.all([get(_pagedAll(()=>sb.from('volunteers').select('*').order('customer_id'),'customer_id')),get(_pagedAll(()=>sb.from('volunteer_sessions').select('*').order('session_id'),'session_id')),_vmShQ(c=>_pagedAll(()=>sb.from('volunteer_shifts').select(c).order('id'),'id')),
    get(_pagedAll(hq)),get(sb.from('volunteer_settings').select('data').maybeSingle()),
    get(_pagedAll(()=>sb.from('customers').select('id,volunteer_hours').gt('volunteer_hours',0).order('id'),'id')),
    get(_pagedAll(()=>sb.from('promo_codes').select(VM_PC_COLS).not('volunteer_session_id','is',null).order('created_at',{ascending:false}).order('id',{ascending:false}))),
    _vmVcQ(c=>_pagedAll(()=>sb.from('volunteer_certs').select(c).order('issued_at',{ascending:false}).order('id',{ascending:false}))),
    get(_pagedAll(()=>sb.from('volunteer_ratings').select(VM_RT_COLS).order('updated_at',{ascending:false}).order('id',{ascending:false})))]); // staff's ratings (20261115230000)
  W.busy=false;
  const bad=[a,b,c,d,e].find(r=>r.error);
  if(bad){if(_vmMissing(bad.error))W.missing=true;else W.err=true;}
  else{
    W.missing=false;W.rows=a.data||[];W.sess=b.data||[];W.shifts=c.data||[];W.hours=d.data||[];W.cfg=(e.data&&e.data.data)||{};W.tot=f.error?null:new Map((f.data||[]).map(r=>[String(r.id),+r.volunteer_hours||0]));
    if(W.tot){S._amVolH=W.tot;S._amVolAt=Date.now();} // the Accounts filter's figures too, kept up as these are (app48-2)
    S._n6vCust=null; // the hours just replaced drop the older rows a person's own read brought (_vmOpen): read again on their next open
    if(!g.error)W.codes=(g.data||[]).filter(r=>r&&r.volunteer_session_id); // a database before the rework keeps none
    if(!h.error)W.certs=h.data||[];
    // Staff's ratings: a database before 20261115230000 has no table, and the section then shows no ratings and asks for none.
    if(i.error){if(_vmMissing(i.error))W.rtOff=true;}else{W.rtOff=false;W.rates=i.data||[];}
    W.at=W.fullAt=W.shAt=Date.now();W.rev++;
  }
  if(S.view==='staff'&&S.staffTab==='volunteers')renderVolunteers();
}
// Rows read again are laid over what is held, by their key; scope: the rows the read covers whole (those it lacks are gone).
function _n6vKey(k){return k==='shifts'?x=>x.session_id+'|'+x.customer_id:x=>x.id;}
function _n6vMerge(k,rows,scope){
  const W=_vm(),old=W[k]||[],key=_n6vKey(k),keep=scope?old.filter(x=>!scope(x)):old.slice(),at=new Map(keep.map((x,i)=>[key(x),i]));
  (rows||[]).forEach(r=>{const i=at.get(key(r));if(i==null){at.set(key(r),keep.length);keep.push(r);}else keep[i]={...keep[i],...r};});
  if(k==='hours')keep.sort((a,b)=>String(b.worked_on).localeCompare(String(a.worked_on))||(+b.id||0)-(+a.id||0));
  if(JSON.stringify(keep)===JSON.stringify(old))return false;
  W[k]=keep;W.rev++;return true;
}
async function _n6vTotRead(ids){
  const W=_vm();ids=[...new Set(ids.filter(Boolean))];if(!ids.length||!W.tot)return;
  const r=await _n6vGet(sb.from('customers').select('id,volunteer_hours').in('id',ids));
  if(!r.error)(r.data||[]).forEach(x=>{if(ids.includes(String(x.id))){W.tot.set(String(x.id),+x.volunteer_hours||0);if(S._amVolH&&S._amVolH!==W.tot)S._amVolH.set(String(x.id),+x.volunteer_hours||0);W.rev++;}});
}
// One session's team (and hours) read again, after a write that changed it.
async function _n6vSessRead(sid,hrs){
  if(!sid)return;
  const[a,b]=await Promise.all([_vmShQ(c=>sb.from('volunteer_shifts').select(c).eq('session_id',sid)),hrs?_n6vGet(sb.from('volunteer_hours').select(VM_H_COLS).eq('session_id',sid)):null]);
  if(!a.error)_n6vMerge('shifts',(a.data||[]).filter(x=>x.session_id===sid),x=>x.session_id===sid);
  if(b&&!b.error){const L=(b.data||[]).filter(x=>x.session_id===sid);_n6vMerge('hours',L,x=>x.session_id===sid);await _n6vTotRead(L.map(x=>String(x.customer_id)));}
}
async function _n6vCustRead(cid){
  const r=await _n6vGet(sb.from('volunteer_hours').select(VM_H_COLS).eq('customer_id',cid));
  if(!r.error)_n6vMerge('hours',(r.data||[]).filter(x=>x.customer_id===cid),x=>x.customer_id===cid);
  await _n6vTotRead([String(cid)]);
}
// One event's free rides and certificates read again, after hours given or cancelled on it (the rewards come and go with them).
async function _n6vRwRead(sid){
  if(!sid)return;
  const[a,b]=await Promise.all([_n6vGet(sb.from('promo_codes').select(VM_PC_COLS).eq('volunteer_session_id',sid)),_vmVcQ(c=>sb.from('volunteer_certs').select(c).eq('session_id',sid))]);
  if(!a.error)_n6vMerge('codes',(a.data||[]).filter(x=>x&&x.volunteer_session_id===sid),x=>x.volunteer_session_id===sid);
  if(!b.error)_n6vMerge('certs',(b.data||[]).filter(x=>x&&x.session_id===sid),x=>x.session_id===sid);
}
// After a write: only what it changed is read again, never the five tables (VL02).
async function _n6vAfter(fn,a){
  const W=_vm();a=a||{};
  if(fn==='staff_volunteer_save'||fn==='staff_volunteers_bulk'){const r=await _n6vGet(_pagedAll(()=>sb.from('volunteers').select('*').order('customer_id'),'customer_id'));if(!r.error){W.rows=r.data||[];W.rev++;}} // paged, as _vmRead
  else if(fn==='staff_volunteer_session_save'||fn==='staff_volunteer_roles_save'){const r=await _n6vGet(_pagedAll(()=>sb.from('volunteer_sessions').select('*').order('session_id'),'session_id'));if(!r.error){W.sess=r.data||[];W.rev++;}}
  else if(fn==='staff_volunteer_award'){await _n6vSessRead(a.p_session,true);await _n6vRwRead(a.p_session);}
  else if(a.p_session&&/^staff_volunteer_(decide|shift_save|shift_slots|shift_times|end)$/.test(fn))await _n6vSessRead(a.p_session,false);
  else if(fn==='staff_volunteer_hours_add'||fn==='staff_volunteer_hours_void'){
    const h=(W.hours||[]).find(x=>x.id===a.p_id)||{},cid=a.p_customer||h.customer_id,sid=a.p_session||h.session_id;
    if(cid)await _n6vCustRead(cid);
    if(sid)await _n6vRwRead(sid);
  }
  else if(fn!=='staff_volunteer_settings_save')await _vmLoad(true);
}
// The Shifts page keeps up with the portal: each minute, while it is on screen and the tab is in view, the shown session's
// rows that changed since the last look (a whole read every ten minutes); at once when the tab comes back into view.
async function _n6vTick(){
  const W=_vm();
  if(document.hidden||W.busy||!W.rows||S.view!=='staff'||S.staffTab!=='volunteers'||(S.volView||'shift')!=='shift')return;
  if(document.querySelector('#confirm-modal .vm-dlg')||document.activeElement?.id==='vd-q')return;
  if(Date.now()-(W.fullAt||0)>600000){await _vmLoad(true);return;}
  const sid=_vdSid();if(!sid)return;
  const t0=Date.now(),since=new Date((W.shAt||t0)-300000).toISOString();
  const r=await _vmShQ(c=>sb.from('volunteer_shifts').select(c).eq('session_id',sid).gte('updated_at',since));
  if(r.error)return;
  W.shAt=t0;
  if(_n6vMerge('shifts',(r.data||[]).filter(x=>x.session_id===sid),null))renderVolunteers();
}
function _n6vArm(){
  if(!S._vdTick)S._vdTick=setInterval(_n6vTick,60000);
  if(!S._n6vVis){S._n6vVis=1;document.addEventListener('visibilitychange',()=>{if(!document.hidden)_n6vTick();});}
}
// A background repaint (ST09): only when something Volunteers shows has changed since it last drew.
function _n6vPaintKey(){const W=_vm();return[W.rev,W.busy,W.err,W.missing,_fpList(S.sessions||[]),(S.customers||[]).length,S.lang].join('|');}
function _n6vDirty(){return S._n6vKey!==_n6vPaintKey();}
const VM_LOG_COLS='id,at,session_id,action,entry_id,customer_id,actor,hours';
async function _vmLogLoad(all){
  const W=_vm(),q=()=>sb.from('volunteer_log').select(VM_LOG_COLS).order('at',{ascending:false}).order('id',{ascending:false});
  // The newest thousand rows in one request, by name (full review 2026-12-22: the page read the whole log, every column, each
  // time it opened). When there are more, "Show older activity" and the export read every page (bug hunt 2026-12-09: older
  // sessions must stay within reach of the filters and the export).
  const r=await(all?_pagedAll(q):Promise.resolve(q().limit(1000))).catch(e=>({error:e}));
  if(r.error){if(!all||!W.log)W.log=[];if(all)toast(t('errConnection'),'error');}else{W.log=r.data||[];W.logCut=!all&&W.log.length>=1000;}
  if(S.staffTab==='volunteers'&&S.volView==='activity')renderVolunteers();
}
// A refusal's words, by the name the database gives it ('' when it has none of these).
function _vmErrKey(m){const k=[[/VOL_HOURS_NEGATIVE/,'zvErrNegative'],[/BAD_HOURS/,'zvErrHours'],[/BAD_DATE/,'zvErrFuture'],[/VOL_CUTOFF_REQUIRED/,'zfNeedCut'],[/VOL_CUTOFF_BEFORE_OPEN/,'zfCutBeforeOpen'],[/VOL_ALREADY_IN/,'zvErrAlreadyIn'],[/VOL_HAS_HOURS/,'zdErrHasHours'],[/VOL_NOT_ENDED/,'zdErrNotEnded'],[/VOL_NOT_ACCEPTED/,'zdErrNotTeam'],[/VOL_NOT_VOLUNTEER/,'zvErrNotVol'],[/BAD_TIMES/,'zvErrTimes'],[/VOL_SLOT_TIMES/,'zfSlotBad'],[/VOL_SLOT/,'zvErrSlot'],[/VOL_MINOR/,'zvErrMinor'],[/VOL_OPEN_NOW/,'zvErrOpenNow'],[/FORBIDDEN/,'zvErrForbidden']].find(x=>x[0].test(String(m||'')));return k?k[1]:'';}
// One write: a refusal is said, a success reloads (unless the caller patches what it changed). Answers the data, or null.
async function _vmRpc(fn,args,okKey,noReload){
  let r;try{r=await sb.rpc(fn,args);}catch(e){r={error:e};}
  if(r.error){
    const m=String(r.error.message||'');
    const k=_vmErrKey(m);
    // An offer that ended without an answer (_vol_tick) keeps 'ended': a database that does not take it back refuses its role or note.
    const ended=/BAD_STATUS/.test(m)&&!!args&&args.p_status==='ended';
    toast(t(k||(ended?'zdErrEnded':'errConnection')),'error');
    try{_logError(fn+': '+m,'volunteers',true);}catch(_){}
    return null;
  }
  // Cancelling an event's last hours takes its free ride (unless used) and its automatic certificate back too (20261109120000).
  if(okKey)toast(t(fn==='staff_volunteer_hours_void'&&r.data&&r.data.rewards_back?'zrBack':okKey));
  if(!noReload)await _n6vAfter(fn,args);
  return r.data||{};
}
function _vmCust(id){return _custById(id)||{id,name:''};}
function _vmName(id){return _vmCust(id).name||String(id);}
function _vmSess(id){return(S.sessions||[]).find(s=>s.id===id)||null;}
function _vmSessLabel(id){const s=_vmSess(id);return s?_sessLabel(s):String(id||'');}
function _vmH(n){const v=Math.round((+n||0)*100)/100;return String(v);}
// The account's total (customers.volunteer_hours) when read, else the hours held (the last twelve months).
function _vmHoursOf(id){const W=_vm(),tt=W.tot&&W.tot.get(String(id));return tt>0?tt:_vmHoursRowsOf(id).filter(h=>!h.voided_at).reduce((a,h)=>a+(+h.hours||0),0);}
// Each person's shifts and hours, sorted out once per change of the rows (full review 2026-12-22): every row of the roster and of
// a team, and every comparison of their sorts, used to go through all the shifts and all the hours to find one person's.
function _vmIx(){
  const W=_vm(),s=W.shifts||[],h=W.hours||[],I=W._ix;
  if(I&&I.s===s&&I.h===h&&I.sn===s.length&&I.hn===h.length&&I.rev===W.rev)return I;
  const sm=new Map(),hm=new Map(),put=(m,x)=>{const l=m.get(x.customer_id);if(l)l.push(x);else m.set(x.customer_id,[x]);};
  s.forEach(x=>put(sm,x));h.forEach(x=>put(hm,x));
  return W._ix={s,h,sn:s.length,hn:h.length,rev:W.rev,sm,hm};
}
function _vmHoursRowsOf(id){return _vmIx().hm.get(id)||[];}
function _vmShiftsOf(id){return _vmIx().sm.get(id)||[];}
function _vmLast(id){
  const d=[..._vmShiftsOf(id).filter(s=>s.clock_in||s.status==='done').map(s=>_vmSess(s.session_id)?.session_date||''),..._vmHoursRowsOf(id).filter(h=>!h.voided_at).map(h=>h.worked_on||'')].filter(Boolean).sort();
  return d.length?d[d.length-1]:'';
}
function _vmAgreed(v){return v.agreed_version&&v.agreed_version===(_vmCfg().agreement_v||'2026-11-05');}
function _vmSwitchOn(w){return !!w&&w.enabled&&+new Date(w.closes_at)>Date.now();}
function _vmOpenNow(w){return _vmSwitchOn(w)&&(!w.opens_at||+new Date(w.opens_at)<=Date.now());}
function _vmOnDuty(){return(_vm().shifts||[]).filter(s=>s.clock_in&&!s.clock_out&&_vmOpenNow((_vm().sess||[]).find(w=>w.session_id===s.session_id)));}
function _vmStatusLabel(st){return t({applied:'zvStApplied',active:'zvStActive',paused:'zvStPaused',removed:'zvStRemoved'}[st]||'zvStActive');}
function _vmStatusChip(st){return`<span class="vx-pill vx-s-${esc(st||'active')}">${esc(_vmStatusLabel(st))}</span>`;}
function _vmMilestone(h){const L=(_vmCfg().milestones||[]).map(Number).filter(n=>n>0).sort((a,b)=>a-b);let top=0;L.forEach(n=>{if(h>=n)top=n;});return{top,next:L.find(n=>n>h)||0};}
function _vmWa(id,sessId){
  const c=_vmCust(id),num=_n6wWaNum(id);if(!num)return''; // the WhatsApp number given on the portal first (VL17)
  const tpl=_vmCfg().wa_tpl||t('zvWaDefault'),s=sessId?_vmSess(sessId):null,w=sessId?(_vm().sess||[]).find(x=>x.session_id===sessId):null;
  const msg=tpl.replace(/\{name\}/g,c.name||'').replace(/\{session\}/g,s?_evName(s):'').replace(/\{date\}/g,s?shortDate(s.session_date||s.id):'').replace(/\{until\}/g,w?_vmWhen(w.closes_at):'').replace(/\{link\}/g,VOL_PORTAL+(sessId?'/#o/'+encodeURIComponent(sessId):''));
  return`https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}
// WhatsApp beside a volunteer's number is an icon, not the word (the user, 2026-11-12: "in the volunteer staff page let the whatsapp be an icon not hyperlink text")
function _vmWaIc(u){return u?`<a class="vx-waic" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="WhatsApp">${_artIcon('whatsapp',14)}</a>`:'';}
function _vmInterested(){const W=_vm();return(W.shifts||[]).filter(x=>x.status==='interested'&&_vmSwitchOn((W.sess||[]).find(w=>w.session_id===x.session_id)));}
// Applications (2026-11-09): a profile filled in on the portal (volunteers.profile_at) and staff's yes not given yet. A row read
// from a database before the rework has no profile_at at all (undefined), and counts as before.
function _vaHasProfile(v){return !!v&&v.profile_at!==null&&v.profile_at!=='';}
function _vmApps(){return(_vm().rows||[]).filter(v=>v.status==='applied'&&_vaHasProfile(v));}
// The section's pages (rebuilt 2026-11-09, the owner: "redesign the whole staff Volunteers section"): Shifts first, where the
// old Interested page now is (the offers waiting for an answer lead each opportunity's list), then the applications.
const VM_TABS=[['shift','zdTabShifts'],['applications','zaTab'],['roster','tabPeople'],['sessions','zvTabSessions'],['hours','zrTabHours'],['activity','zvTabActivity'],['settings','zvTabSettings']];
function _vmTabs(){
  const v=S.volView||'shift',n={shift:_vmInterested().length+_vrtDueN(),applications:_vmApps().length}; // Shifts: the offers waiting and the ratings asked for
  return`<div class="vx-tabs" role="group" aria-label="${esc(t('tabVolunteers'))}">${VM_TABS.map(([k,key])=>`<button type="button" class="vx-tab" aria-pressed="${v===k}" data-on-click="${_on("_vmView",k)}">${esc(t(key))}${n[k]?` <span class="vx-tab-n">${n[k]}</span>`:''}</button>`).join('')}</div>`;
}
// The team lead's mark (2026-11-09), two-tone like _ART: a person and a star. Kept with this part, not in _ART, which rides on
// every customer's page.
const VX_LEAD_IC='<circle cx="9.6" cy="7.6" r="3.9"/><path opacity=".35" d="M9.6 13c4.3 0 7.1 2.3 7.1 6.1H2.5c0-3.8 2.8-6.1 7.1-6.1Z"/><path d="m18.3 2.4 1.2 2.4 2.6.38-1.9 1.85.45 2.6-2.35-1.23-2.35 1.23.45-2.6-1.9-1.85 2.6-.38Z"/>';
function _vxLeadIc(px){px=px||13;return`<svg aria-hidden="true" width="${px}" height="${px}" viewBox="0 0 24 24" fill="currentColor" class="art-ic art-lead">${VX_LEAD_IC}</svg>`;}
// The figures bar, as Bookings' live count: one card of numbers, the first larger; a figure with a key filters the list
// (fn(key)), the one on is lit. A figure with no key is a number alone.
function _vxFigs(items,cur,fn){
  return`<div class="vx-figs">${items.map((x,i)=>{
    const[k,n,lbl,cls]=x,on=!!k&&cur===k,c=`vx-fig${i===0?' vx-fig-big':''}${cls?' '+cls:''}${on?' active':''}`;
    return k?`<button type="button" class="${c}" aria-pressed="${on}" data-on-click="${_on(fn,k)}"><b class="num" dir="ltr">${esc(String(n))}</b> ${esc(lbl)}</button>`:`<span class="${c}"><b class="num" dir="ltr">${esc(String(n))}</b> ${esc(lbl)}</span>`;
  }).join('<span class="vx-sep" aria-hidden="true">·</span>')}</div>`;
}
// A row of choices that are one view each (Upcoming / Open / Past, Ledger / By person / Rewards).
function _vxSeg(items,cur,fn){return`<div class="vx-seg" role="group">${items.map(([k,l])=>`<button type="button" class="vx-seg-b" aria-pressed="${cur===k}" data-on-click="${_on(fn,k)}">${esc(l)}</button>`).join('')}</div>`;}
function _vxBtn(cls,fn,args,lbl,ic){return`<button type="button" class="btn-sm ${cls}" data-on-click="${_on(fn,...args)}">${ic?_artIcon(ic,13)+' ':''}${esc(lbl)}</button>`;}
function _vmView(k){S.volView=k;_pushNav();renderVolunteers();}
function renderVolunteers(listOnly){
  if(S.staffTab!=='volunteers'&&_vaAppsOn()){_vaAppsPaint(listOnly);return;} // the applications' actions, from People > Applications > Volunteers
  const vh=document.getElementById('vapps-host');if(vh)vh.remove(); // one #va-list at a time; People draws its own again when opened
  const el=document.getElementById('tab-volunteers');if(!el)return;
  const W=_vm();_n6wPrefInit();
  if(S.volView==='interested')S.volView='shift'; // the Interested page joined Shifts (2026-11-09): an old link or bell lands there
  const simple=_simpleOn(),v=simple?'shift':S.volView||'shift'; // the simple phone view: Shifts alone, no tabs
  if(listOnly&&W.rows){
    const id={roster:'vm-list',shift:'vd-list',applications:'va-list'}[v],l=id&&document.getElementById(id);
    if(l){l.innerHTML=v==='roster'?_vmRosterRows():v==='shift'?_vdListHtml(_vdSid()):_vaRows();_vmSelPaint();_vdSelPaint();_vaSelPaint();return;}
  }
  const head=`<h1 class="page-title">${esc(t('tabVolunteers'))}</h1><div class="page-sub">${esc(t('zvSubTeam'))}</div>`;
  if(!W.rows){
    let body;
    if(W.missing)body=_emptyState(t('zvNotSetUp'));
    else if(W.err&&!W.busy)body=_loadErr(t('zvLoadErr'),_on("_vmRetry"));
    else{if(!W.busy)_vmLoad();body=skeletonList();}
    el.innerHTML=`${head}<div class="vx-card vx-pad">${body}</div>`;
    return;
  }
  if(!W.busy&&Date.now()-(W.fullAt||W.at)>600000)_vmLoad(); // a whole read at most every ten minutes; the Shifts tick reads its session's changes
  _rpRun('vol',()=>_vbOpen(''));
  S._n6vKey=_n6vPaintKey();
  const body=({roster:_vmRosterHtml,sessions:_vmSessionsHtml,hours:_vmHoursHtml,applications:_vaHtml,activity:_vmActivityHtml,settings:_vmSettingsHtml}[v]||_vdShiftHtml)();
  el.innerHTML=`${head}${simple?'':_vmTabs()}<div class="vm-body vx-body">${body}</div>`;
  _vmSelPaint();_vdSelPaint();_vaSelPaint();
  _n6vArm(); // the Shifts page keeps up with the portal's check-ins (_n6vTick)
}
function _vmRetry(){_vm().err=false;_vmLoad(true);renderVolunteers();}
// ─ the roster ─
function _vmRosterRowsData(){
  const W=_vm(),f=W.f,q=String(f.q||'').trim().toLowerCase();
  const band=h=>f.band==='0'?h===0:f.band==='1'?h>0&&h<10:f.band==='10'?h>=10&&h<50:f.band==='50'?h>=50:true;
  const rows=(W.rows||[]).filter(v=>{
    if(f.status&&v.status!==f.status&&!(f.status==='all'))return false;
    if(f.tag&&!(v.tags||[]).includes(f.tag))return false;
    if(f.agree==='yes'&&!_vmAgreed(v))return false;
    if(f.agree==='no'&&_vmAgreed(v))return false;
    if(f.trust==='yes'&&!v.auto_accept)return false;
    if(f.trust==='no'&&v.auto_accept)return false;
    if(f.day&&!(Array.isArray(v.days)&&v.days.map(Number).includes(Number(f.day))))return false;
    if(f.shirt&&(v.shirt||'')!==f.shirt)return false;
    if(!band(_vmHoursOf(v.customer_id)))return false;
    if(f.rated&&_vrtOn()){const a=_vrtAvg(v.customer_id).avg;if(f.rated==='none'?a!=null:a==null||(f.rated==='8'?a<8:a>=6))return false;} // staff's average out of 10: 8 and above, under 6, none yet
    if(q){const c=_vmCust(v.customer_id);if(![c.name,c.email,c.phone,v.skills,...(v.tags||[])].some(x=>_sxHit(x,q)))return false;}
    return true;
  });
  const s=f.sort,by={hours:v=>-_vmHoursOf(v.customer_id),hoursLo:v=>_vmHoursOf(v.customer_id),sessions:v=>-_vmEventsN(v.customer_id),newest:v=>-(+new Date(v.created_at)||0),
    noshow:v=>-_n6vRel(v.customer_id).ns,reliab:v=>{const r=_n6vRel(v.customer_id);return r.pct==null?1e3:-r.pct*1e3+r.ns;}}[s];
  // Each row's name and sort value are worked out once, not at every comparison.
  const once=f=>{const m=new Map();return v=>{let x=m.get(v);if(x===undefined&&!m.has(v))m.set(v,x=f(v));return x;};};
  const name=once(v=>_vmName(v.customer_id).toLowerCase());
  if(s==='last'){const k=once(v=>_vmLast(v.customer_id));return rows.sort((a,b)=>k(b).localeCompare(k(a))||name(a).localeCompare(name(b)));}
  if(s==='expiry')return rows.sort((a,b)=>String(a.expires_on||'9').localeCompare(String(b.expires_on||'9'))||name(a).localeCompare(name(b)));
  if(s==='rateHi'||s==='rateLo'){const k=once(v=>_vrtAvg(v.customer_id).avg);return rows.sort((a,b)=>{const x=k(a),y=k(b);return(x==null)-(y==null)||(x!=null&&y!=null?(s==='rateHi'?y-x:x-y):0)||name(a).localeCompare(name(b));});} // the unrated last either way
  if(by){const k=once(by);return rows.sort((a,b)=>k(a)-k(b)||name(a).localeCompare(name(b)));}
  return rows.sort((a,b)=>name(a).localeCompare(name(b)));
}
// The events someone worked: a shift they came to, or hours given on an event.
function _vmEventsN(id){
  const ss=new Set(_vmShiftsOf(id).filter(x=>x.clock_in||x.status==='done').map(x=>x.session_id));
  _vmHoursRowsOf(id).forEach(h=>{if(!h.voided_at&&h.session_id&&+h.hours>0)ss.add(h.session_id);});
  return ss.size;
}
function _vmRosterRows(){
  const rows=_vmRosterRowsData();
  if(!rows.length)return _emptyState(t('zvNone'));
  const rt=_vrtOn(); // staff's average rating, a column of its own (20261115230000)
  return`<div class="vx-tbl vm-tbl${rt?' vm-rt':''}"><div class="vx-row vx-th" aria-hidden="true"><span>${esc(t('zdColWho'))}</span><span>${esc(t('zvFStatus'))}</span><span>${esc(t('zpProfile'))}</span><span>${esc(t('zpEvents'))}</span>${rt?`<span>${esc(t('zvRtCol'))}</span>`:''}<span>${esc(t('zvHoursUnit'))}</span><span></span></div>${rows.map(v=>_vmRosterRow(v)).join('')}</div>`;
}
// One person: who, their standing, the profile they gave on the portal, the events worked and the hours with the level reached.
// Manage is the row's action; the rest is in its ⋯ menu.
function _vmRosterRow(v){
  const W=_vm(),id=v.customer_id,c=_vmCust(id),h=_vmHoursOf(id),ms=_vmMilestone(h),n=_vmEventsN(id),last=_vmLast(id),wa=_vmWa(id),on=!!(W.sel&&W.sel.has(id)),nm=c.name||String(id);
  const exp=v.expires_on&&v.expires_on<_ksaYmd(Date.now());
  const prof=[Array.isArray(v.days)&&v.days.length?esc(v.days.map(_n6wDay).join(' ')):'',v.shirt?esc(t('zpShirtIs').replace('{0}',v.shirt)):''].filter(Boolean).join(' · ');
  const menu=_rowMenu('vm:'+id,[
    v.status==='applied'?{label:esc(t('zaApprove')),act:()=>_vaDecide(id,'active',false)}:null,
    {label:esc(t('zvAddHours')),act:()=>_vmHoursOpen(id)},
    {label:esc(t('zvCert')),act:()=>_n6wCertOpen(id)}],nm,nm);
  return`<div class="vm-row vx-row" data-cust="${esc(id)}">
    <div class="vm-who"><div class="vx-name">${W.sel?`<button type="button" class="am-sel vx-selc" aria-pressed="${on}" aria-label="${esc(t('amSelBtn'))} · ${esc(nm)}" data-on-click="${_on("_vmSelToggle",id)}">${on?'&#10003;':''}</button>`:''}<b>${esc(nm)}</b></div><div class="am-meta"><bdi>${c.phone?_pii('phone',c.phone,id):''}</bdi>${_vmWaIc(wa)}</div>${(v.tags||[]).length?`<div class="vx-tags">${v.tags.map(x=>`<span class="vx-chip vm-tag">${esc(x)}</span>`).join('')}</div>`:''}</div>
    <div class="vm-st">${_vmStatusChip(v.status)}${v.status==='removed'&&v.decline_reason?`<span class="am-meta vx-why">${esc(_vxDr(v.decline_reason))}</span>`:''}${v.auto_accept?`<span class="vx-chip vx-c-yes">${esc(t('zpTrusted'))}</span>`:''}${v.status==='active'&&!_vmAgreed(v)?`<span class="vx-chip vx-c-no">${esc(t('zvNoAgreement'))}</span>`:''}${exp?`<span class="vx-chip vx-c-no">${esc(t('zvExpired'))}</span>`:''}</div>
    <div class="vm-prof">${prof?`<div>${prof}</div>`:''}${v.skills?`<div class="am-meta"><bdi>${esc(v.skills)}</bdi></div>`:''}${_vxMot(v)?`<div class="am-meta vx-mot">${esc(_vxMot(v))}</div>`:''}</div>
    <div class="vm-num"><b>${n}</b> ${esc(t('zpEventsUnit'))}${last?`<div class="am-meta">${esc(t('zpLast').replace('{0}',shortDate(last)))}</div>`:''}${_n6vRelHtml(v)}</div>
    ${_vrtOn()?`<div class="vm-num vm-rt-c">${_vrtAvgHtml(id)}</div>`:''}
    <div class="vm-num"><b>${esc(_vmH(h))}</b> ${esc(t('zvHoursUnit'))}${ms.top?`<div><span class="vx-lvl">${_artIcon('medal',12)} ${esc(t('zvMilestone').replace('{0}',String(ms.top)))}</span></div>`:''}</div>
    <div class="vm-acts"><button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('zvManage')+' · '+nm)}" data-on-click="${_on("_vmOpen",id)}">${esc(t('zvManage'))}</button>${menu}</div>
  </div>`;
}
// No-shows and how often they came (VL09): sessions they were accepted on that are over, came = clocked or done.
function _n6vRel(id){
  const L=_vmShiftsOf(id).filter(x=>['accepted','done','no_show'].includes(x.status)||x.clock_in);
  const came=L.filter(x=>x.clock_in||x.status==='done').length,ns=L.filter(x=>x.status==='no_show'&&!x.clock_in).length,tot=came+ns;
  return{came,ns,pct:tot?Math.round(came*100/tot):null};
}
function _n6vRelHtml(v){
  const r=_n6vRel(v.customer_id),stop=+_vmCfg().noshow_stop||0;
  if(!r.ns&&r.pct==null)return'';
  return`<div class="am-meta">${r.ns?esc(t('zvNoShowsN').replace('{0}',String(r.ns))):''}${r.ns&&r.pct!=null?' · ':''}${r.pct!=null?esc(t('zvCamePct').replace('{0}',String(r.pct))):''}</div>${v.auto_accept&&stop&&r.ns>=stop?`<div class="am-meta">${esc(t('zvAutoStopped'))}</div>`:''}`;
}
function _vmFig(n,l){return`<div class="stat-card"><div class="stat-num">${esc(String(n))}</div><div class="stat-label">${esc(l)}</div></div>`;}
function _vmRosterHtml(){
  const W=_vm(),f=W.f,cfg=_vmCfg(),act=(W.rows||[]).filter(v=>v.status==='active');
  const ym=_ksaYmd(Date.now()).slice(0,7),live=(W.hours||[]).filter(h=>!h.voided_at),tot=W.tot&&W.tot.size?[...W.tot.values()].reduce((a,h)=>a+h,0):live.reduce((a,h)=>a+(+h.hours||0),0),mon=live.filter(h=>String(h.worked_on).slice(0,7)===ym).reduce((a,h)=>a+(+h.hours||0),0);
  const tags=[...new Set([...(cfg.tags||[]),...(W.rows||[]).flatMap(v=>v.tags||[])])].sort();
  const sel=(k,lbl,opts,cls)=>_fField(esc(lbl),`<select class="filter-select${cls?' '+cls:''}" aria-label="${esc(lbl)}" data-on-change="${_on("_vmFilter",k,_P("value"))}">${opts.map(([v,l])=>`<option value="${esc(v)}"${String(f[k]==null?'':f[k])===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`);
  const main=sel('status',t('zvFStatus'),[['active',t('zvStActive')],['all',t('filterAll')],['applied',t('zvStApplied')],['paused',t('zvStPaused')],['removed',t('zvStRemoved')]])
    +sel('band',t('zvFHours'),[['',t('zvFHoursAny')],['0',t('zvBand0')],['1',t('zvBand1')],['10',t('zvBand10')],['50',t('zvBand50')]])
    +sel('agree',t('zvFAgree'),[['',t('zvFAgreeAny')],['yes',t('zvAgreeYes')],['no',t('zvAgreeNo')]])
    +sel('sort',t('zvFSort'),[['name',t('zvSortName')],['hours',t('zvSortHours')],['hoursLo',t('zvSortHoursLo')],['sessions',t('zvSortSessions')],['last',t('zvSortLast')],['newest',t('zvSortNewest')],['expiry',t('zvSortExpiry')],['noshow',t('zvSortNoShow')],['reliab',t('zvSortReliab')],...(_vrtOn()?[['rateHi',t('zvRtSortHi')],['rateLo',t('zvRtSortLo')]]:[])],'vx-sort');
  const adv=(tags.length?sel('tag',t('zvFTag'),[['',t('zvFTagAny')],...tags.map(x=>[x,x])]):'')
    +sel('trust',t('zpTrusted'),[['',t('zpAny')],['yes',t('zpYes')],['no',t('zpNo')]])
    +sel('day',t('zpFreeOn'),[['',t('zpAnyDay')],...[0,1,2,3,4,5,6].map(i=>[String(i),_n6wDay(i)])])
    +sel('shirt',t('zvShirt'),[['',t('zpAny')],...['XS','S','M','L','XL','XXL'].map(x=>[x,x])])
    +(_vrtOn()?sel('rated',t('zvRtF'),[['',t('zpAny')],['8',t('zvRtF8')],['6',t('zvRtF6')],['none',t('zvRtFNone')]]):'');
  const more=_rowMenu('vm:tools',[{label:esc(t('zvCopyNums')),act:()=>_vmCopyNums()}],t('tabPeople'),t('tabPeople'));
  const tools=W.sel?`<div class="filter-row vx-bar vx-bulk" id="vm-sel-bar">${_vmBulkInner()}</div>`
    :listToolbar({key:'vm',id:'vm-bar',cls:'vx-bar',q:{v:f.q,fn:_on('_vmSearch',_P('value')),ph:t('zvSearch')},f:[main,adv,[..._fS(f,'status=active band agree'),..._fS(f,'tag trust day shirt rated',1)]],views:'volunteers',selFn:_on('_vmSelMode'),csv:(W.rows||[]).length?_on('_vmExport'):''});
  return`<div class="filter-row vx-hacts">${_vxBtn('btn-primary','_vmAddOpen',[],t('zvAdd'))}${_vxBtn('btn-secondary','_vmManyOpen',[],t('zvAddMany'))}${_vxBtn('btn-secondary','_n6wCertCustom',[''],t('zwCertOwnBtn'),'medal')}${more}</div>
  ${_vxFigs([[null,act.length,t('zvFigActive')],[null,_vmOnDuty().length,t('zvFigOnDuty')],[null,_vmH(tot),t('zvFigHours')],[null,_vmH(mon),t('zvFigMonth')],['applications',_vmApps().length,t('zaFig'),'vx-k-ask'],[null,act.filter(v=>!_vmAgreed(v)).length,t('zvFigNoAgree')]],'','_vmView')}
  <div class="vx-card vx-list-card">${tools}<div class="vm-list" id="vm-list">${_vmRosterRows()}</div></div>`;
}
function _vmFilter(k,v){_vm().f[k]=v;renderVolunteers();}
function _vmSearch(v){_vm().f.q=String(v||'');_debRender('vmQ',()=>renderVolunteers(true),150);} // one redraw for a run of keys
function _vmSelMode(){const W=_vm();W.sel=W.sel?null:new Set();renderVolunteers();}
function _vmSelToggle(id){const W=_vm();if(!W.sel)return;if(W.sel.has(id))W.sel.delete(id);else W.sel.add(id);renderVolunteers(true);}
// Selecting: the actions take the toolbar row's place (round two, d_bulk = inplace); no bar at the foot.
function _vmBulkInner(){
  const W=_vm(),n=W.sel?W.sel.size:0,b=(k,args,cls)=>`<button type="button" class="btn-sm ${cls||'btn-secondary'}" data-needs-sel${n?'':' disabled'} data-on-click="${_on("_vmBulk",...args)}">${esc(t(k))}</button>`;
  return`<span class="vx-bulk-n" role="status">${esc(t('zvSelected').replace('{0}',String(n)))}</span>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_vmSelAll")}">${esc(t('zvSelAll'))}</button>
    ${b('zvDoActivate',['active'])}${b('zvDoPause',['paused'])}${b('zvDoRemove',['removed'])}
    <input id="vm-bulk-tag" class="vm-in-tag" type="text" maxlength="30" aria-label="${esc(t('zvTagName'))}" placeholder="${esc(t('zvTagName'))}">
    <button type="button" class="btn-sm btn-secondary" data-needs-sel${n?'':' disabled'} data-on-click="${_on("_vmBulkTag",true)}">${esc(t('zvTagAdd'))}</button>
    <button type="button" class="btn-sm btn-secondary" data-needs-sel${n?'':' disabled'} data-on-click="${_on("_vmBulkTag",false)}">${esc(t('zvTagRemove'))}</button>
    <button type="button" class="btn-sm btn-secondary" data-needs-sel${n?'':' disabled'} data-on-click="${_on("_vmHoursManyOpen")}">${esc(t('zvAddHours'))}</button>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_vmSelMode")}">${esc(t('zvSelStop'))}</button>`;
}
// The count and the buttons follow the ticks without drawing the bar again (a tag being typed stays).
function _vxSelPaint(id,set){
  const h=document.getElementById(id);if(!h||!set)return;
  const n=set.size,c=h.querySelector('.vx-bulk-n');if(c)c.textContent=t('zvSelected').replace('{0}',String(n));
  h.querySelectorAll('[data-needs-sel]').forEach(b=>{b.disabled=!n;});
}
function _vmSelPaint(){_vxSelPaint('vm-sel-bar',_vm().sel);}
function _vmSelAll(){const W=_vm();W.sel=new Set(_vmRosterRowsData().map(v=>v.customer_id));renderVolunteers(true);}
async function _vmBulk(st){const W=_vm(),ids=[...(W.sel||[])];if(!ids.length)return;if(await _vmRpc('staff_volunteers_bulk',{p_ids:ids,p_status:st},'zvSaved')){W.sel=new Set();renderVolunteers();}}
async function _vmBulkTag(add){
  const W=_vm(),ids=[...(W.sel||[])],v=String(document.getElementById('vm-bulk-tag')?.value||'').trim();if(!ids.length||!v)return;
  if(await _vmRpc('staff_volunteers_bulk',add?{p_ids:ids,p_add_tag:v}:{p_ids:ids,p_remove_tag:v},'zvSaved'))renderVolunteers();
}
function _vmExport(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const rows=_vmRosterRowsData();
  const rt=_vrtOn(); // staff's average and how many ratings (20261115230000)
  _downloadCsv('volunteers.csv',[[t('nameLabel'),t('phoneNum'),t('emailAddr'),t('zvFStatus'),t('zvFTag'),t('zvHoursUnit'),t('zvSessionsUnit'),t('zvSortLast'),t('zvExpiry'),t('zvShirt'),t('zvFAgree'),t('zvColNoShows'),t('zvColCame'),...(rt?[t('zvRtCol'),t('zvRtNCol')]:[])],
    ...rows.map(v=>{const c=_vmCust(v.customer_id),a=_vrtAvg(v.customer_id);return[c.name||'',c.phone||'',c.email||'',v.status,(v.tags||[]).join(' | '),_vmHoursOf(v.customer_id),_vmEventsN(v.customer_id),_vmLast(v.customer_id),v.expires_on||'',v.shirt||'',_vmAgreed(v)?t('zvAgreeYes'):t('zvAgreeNo'),_n6vRel(v.customer_id).ns,_n6vRel(v.customer_id).pct??'',...(rt?[a.avg!=null?_vrtTxt(a.avg):'',a.n]:[])];})],'volunteers',rows.length);
}
function _vmCopyNums(){
  const nums=_vmRosterRowsData().map(v=>_vmCust(v.customer_id).phone).filter(Boolean).join(', ');
  try{navigator.clipboard.writeText(nums).then(()=>toast(t('zvCopied')),()=>toast(t('errConnection'),'error'));}catch(e){toast(t('errConnection'),'error');}
}
// ─ dialogs ─
function _vmDlg(title,body,wide){
  _cuDlg({id:'vm-dlg-t',title,cls:'vm-dlg'+(wide?' vm-dlg-w':''),body:`<div class="vm-dlg-b">${body}</div>`});
}
// A volunteer's record leads to their account window (s10, item 36): their bookings, details and history, not only the roster.
function _vmAcct(id){closeConfirm();openAccountHistory(id);}
// Add one: any account, found by name, mobile or email.
function _vmAddOpen(){_vmDlg(t('zvAdd'),`<input id="vm-add-q" class="vm-in" type="text" autocomplete="off" aria-label="${esc(t('zvAddSearch'))}" placeholder="${esc(t('zvAddSearch'))}" data-on-input="${_on("_vmAddSearch",_P("value"))}"><div id="vm-add-res" class="vm-res"></div>`);setTimeout(()=>document.getElementById('vm-add-q')?.focus(),40);}
function _vmFindCusts(q){
  q=String(q||'').trim().toLowerCase();if(q.length<2)return[];
  // A number as it is written (05..., Arabic-Indic digits) finds the account the way the main search does (_phoneHit; bug hunt 2026-11-18).
  const d=_asciiDigits(q).replace(/\D/g,'');
  return _sxTop((S.customers||[]).filter(c=>!c.merged_into&&(_sxHit([c.name,c.email],q)||(d.length>=4&&_phoneHit(c.phone,q)))),q,20);
}
function _vmAddSearch(q){
  const h=document.getElementById('vm-add-res');if(!h)return;const W=_vm(),rows=_vmFindCusts(q);
  h.innerHTML=rows.length?rows.map(c=>{const had=(W.rows||[]).find(v=>v.customer_id===c.id);return`<div class="vm-res-row"><span class="vm-who"><b>${esc(c.name||'')}</b><span class="am-meta"> <bdi>${esc(c.phone||c.email||'')}</bdi></span></span>${had&&had.status==='active'?`<span class="am-meta">${esc(t('zvStActive'))}</span>`:`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_vmAddOne",c.id)}">${esc(t('zvAddBtn'))}</button>`}</div>`;}).join(''):String(q||'').trim().length>=2?`<div class="am-meta">${esc(t('zvAddNone'))}</div>`:'';
}
async function _vmAddOne(id){if(await _vmRpc('staff_volunteer_save',{p_customer:id,p_status:'active'},'zvAdded')){closeConfirm();renderVolunteers();}}
// Add many: a pasted list of mobiles.
function _vmManyOpen(){_vmDlg(t('zvAddMany'),`<p class="am-meta">${esc(t('zvManyHint'))}</p><textarea id="vm-many" class="vm-in" rows="7" aria-label="${esc(t('zvAddMany'))}"></textarea><div class="ss-form-acts"><button type="button" class="btn-primary" data-on-click="${_on("_vmManySave")}">${esc(t('zvAddBtn'))}</button></div><div id="vm-many-res" class="am-meta"></div>`);}
async function _vmManySave(){
  const norm=p=>_asciiDigits(p).replace(/\D/g,'').replace(/^(00)?(966)?/,'').replace(/^0+/,'');
  // One number on each line (or between commas): "+966 50 123 4567" is one number, its spaces used to cut it into pieces
  // that were dropped without a word. A line of whole numbers with spaces between them is still taken number by number.
  const items=String(document.getElementById('vm-many')?.value||'').split(/[\r\n,;]+/).flatMap(l=>{const w=l.trim().split(/\s+/).filter(Boolean);return w.length>1&&w.every(x=>norm(x).length>=7)?w:[l.trim()];}).filter(Boolean);
  // A mobile more than one account holds (a family's) is not guessed: staff pick the person with Add a volunteer.
  const byNum=new Map();(S.customers||[]).forEach(c=>{if(c.merged_into||!c.phone)return;const n=norm(c.phone),l=byNum.get(n);if(l)l.push(c.id);else byNum.set(n,[c.id]);});
  const found=[],missed=[],shared=[],typed=new Map();items.forEach(x=>{const n=norm(x),ids=n.length>=7?byNum.get(n):null;if(!ids)missed.push(x);else if(ids.length>1)shared.push(x);else{found.push(ids[0]);if(!typed.has(ids[0]))typed.set(ids[0],x);}});
  // A refused save is named with the number typed, and the first refusal is said in words (bug hunt 2026-12-09): they vanished from the line.
  let ok=0,bad1=null;const failed=[];for(const id of[...new Set(found)]){let r;try{r=await sb.rpc('staff_volunteer_save',{p_customer:id,p_status:'active'});}catch(e){r={error:e};}if(!r.error)ok++;else{failed.push(typed.get(id));if(!bad1)bad1=r;}}
  await _vmLoad(true);renderVolunteers();
  if(bad1)_writeErr(bad1,'add volunteers');
  const h=document.getElementById('vm-many-res');if(h)h.textContent=t('zvManyDone').replace('{0}',String(ok)).replace('{1}',missed.length?missed.join(', '):'0')+(shared.length?' '+t('zvManyShared').replace('{0}',shared.join(', ')):'')+(failed.length?' '+t('zvManyFailed').replace('{0}',failed.join(', ')):'');
}
// Hours for one account, or for everyone selected.
function _vmHoursForm(fn,args){
  const today=_ksaYmd(Date.now());
  const sess=(S.sessions||[]).filter(s=>_vmSessLive(s)&&!s.draft&&String(s.session_date||'')<=today).slice().sort((a,b)=>String(b.session_date).localeCompare(String(a.session_date))); // every past session (the staff review, 2026-11-06: not only the last 60)
  return`<div class="vm-form">
    <label>${esc(t('zvHoursUnit'))}<input id="vm-h" type="text" data-num step="0.25" min="-500" max="500" inputmode="decimal"></label>
    <label>${esc(t('zvHoursOn'))}<input id="vm-h-on" type="date" value="${esc(today)}" max="${esc(today)}"></label>
    <label class="vm-full">${esc(t('zvHoursSession'))}${_spk(`<select id="vm-h-s"><option value="">${esc(t('zvHoursNoSession'))}</option>${sess.map(s=>`<option value="${esc(s.id)}">${esc(_vmSessLabel(s.id))}</option>`).join('')}</select>`)}<span class="am-meta">${esc(t('zrSessHint'))}</span></label>
    <label class="vm-full">${esc(t('zvHoursNote'))}<input id="vm-h-n" type="text" maxlength="300"></label>
  </div><p class="am-meta">${esc(t('zvHoursHint'))}</p>
  <div class="ss-form-acts"><button type="button" class="btn-primary" data-on-click="${_on(fn,...args)}">${esc(t('zvAddHours'))}</button></div>`;
}
function _vmHoursVals(){return{p_hours:Number(document.getElementById('vm-h')?.value||0),p_on:document.getElementById('vm-h-on')?.value||null,p_session:document.getElementById('vm-h-s')?.value||null,p_note:document.getElementById('vm-h-n')?.value||null};}
function _vmHoursOpen(id){_vmDlg(`${t('zvAddHours')} · ${_vmName(id)}`,_vmHoursForm('_vmHoursSave',[id]));setTimeout(()=>document.getElementById('vm-h')?.focus(),40);}
function _vmHoursSave(id){return _busyRun('vmHours',()=>_vmHoursSaveGo(id));} // one add per tap: a second tap while it runs does nothing
async function _vmHoursSaveGo(id){const r=await _vmRpc('staff_volunteer_hours_add',{p_customer:id,..._vmHoursVals()},'zvHoursAdded');if(r){if(+r.reached>0)_n6vReached([{customer_id:id,hours:r.reached}]);closeConfirm();try{_cfVolPaint(id,true);}catch(_){}if(S.staffTab==='volunteers')renderVolunteers();}}
function _vmHoursManyOpen(){const n=(_vm().sel||new Set()).size;_vmDlg(`${t('zvAddHours')} · ${t('zvSelected').replace('{0}',String(n))}`,_vmHoursForm('_vmHoursManySave',[]));}
function _vmHoursManySave(){return _busyRun('vmHoursMany',_vmHoursManySaveGo);}
async function _vmHoursManySaveGo(){
  const ids=[...(_vm().sel||[])],vals=_vmHoursVals();let bad=0,why='';const got=[];
  // As the form for one person (full review 2026-12-22): what the database refuses for everyone alike is said here, and
  // the form stays open as typed. It used to close, read everything again and say only "N could not be saved".
  if(!(vals.p_hours!==0&&Math.abs(vals.p_hours)<=500)){toast(t('zvErrHours'),'error');return;}
  if(vals.p_on&&vals.p_on>_ksaYmd(Date.now())){toast(t('zvErrFuture'),'error');return;}
  const many=ids.length?await _n6wMany('staff_volunteer_hours_add_many',{p_customers:ids,...vals}):{failed:[]}; // one call (VL16)
  if(many){
    if(many.said)return; // refused whole, and said (_n6wSay)
    bad=many.failed.length;why=String((many.failed.find(x=>x&&x.error)||{}).error||'');
    if(Array.isArray(many.reached))got.push(...many.reached); // the levels reached, once the database answers them
  }
  else for(const id of ids){let r;try{r=await sb.rpc('staff_volunteer_hours_add',{p_customer:id,...vals});}catch(e){r={error:e};}if(r.error){bad++;if(!why)why=String(r.error.message||'');}else if(r.data&&+r.data.reached>0)got.push({customer_id:id,hours:r.data.reached});}
  if(bad&&bad>=ids.length){toast(t(_vmErrKey(why)||'errConnection'),'error');return;} // nobody saved: the reason, and the form stays
  _n6vReached(got);
  await _vmLoad(true);closeConfirm();renderVolunteers();
  if(bad)toast(t('zvSomeFailed').replace('{0}',String(bad)),'error');else toast(t('zvHoursAdded'));
}
// Cancelling hours cannot be undone, and an event's last hours take its free ride and certificate back too: ask first.
function _vmVoidAsk(ev){return askConfirm({title:t('zvVoidQ'),body:ev?esc(t('zvVoidQEv')):'',confirmLabel:esc(t('zvVoid')),confirmClass:'btn-red',cancelLabel:t('zpNo')});}
async function _vmHoursVoid(hid,cid){const h=(_vm().hours||[]).find(x=>x.id===hid);if(!await _vmVoidAsk(!h||!!h.session_id)){if(cid)_vmOpen(cid);return;}if(await _vmRpc('staff_volunteer_hours_void',{p_id:hid},'zvVoided')){if(cid)_vmOpen(cid);else renderVolunteers();}else if(cid)_vmOpen(cid);}
// One volunteer's hours, every row held (Manage's ledger).
function _vmLedHtml(id){return(_vm().hours||[]).filter(x=>x.customer_id===id).map(x=>_vmLedRow(x,id)).join('')||`<div class="am-meta">${esc(t('zvNoHours'))}</div>`;}
// One volunteer: everything staff can change, and their record.
function _vmOpen(id){
  // Their rows older than the twelve months held are read on the first open, and the ledger drawn again when they come
  // (it used to stay as first drawn, without them, until the dialog was opened again).
  if(!_vm().hoursAll&&!(S._n6vCust||(S._n6vCust=new Set())).has(id)){S._n6vCust.add(id);_n6vCustRead(id).then(()=>{const el=document.getElementById('vm-led-h');if(el&&el.getAttribute('data-cid')===String(id))el.innerHTML=_vmLedHtml(id);});}
  _vcWarm(); // both ways to a certificate start here: have the template before the tap that prints
  const W=_vm(),v=(W.rows||[]).find(x=>x.customer_id===id)||{customer_id:id,status:'active',tags:[]},c=_vmCust(id),cfg=_vmCfg(),h=_vmHoursOf(id),ms=_vmMilestone(h),rta=_vrtAvg(id);
  const sh=_vmShiftsOf(id).slice().sort((a,b)=>String(_vmSess(b.session_id)?.session_date||'').localeCompare(String(_vmSess(a.session_id)?.session_date||''))),wa=_vmWa(id);
  const shirt=['','XS','S','M','L','XL','XXL'].map(x=>`<option value="${x}"${(v.shirt||'')===x?' selected':''}>${x||'—'}</option>`).join('');
  const st=['active','paused','removed','applied'].map(x=>`<option value="${x}"${v.status===x?' selected':''}>${esc(_vmStatusLabel(x))}</option>`).join('');
  _vmDlg(c.name||String(id),`<div class="am-meta"><bdi>${esc(c.phone||'')}</bdi>${c.email?` · <bdi>${esc(c.email)}</bdi>`:''}${_vmWaIc(wa)}</div>
    <div class="vx-chips vm-mb">${_vmStatusChip(v.status)}${v.auto_accept?`<span class="vx-chip vx-c-yes">${esc(t('zpTrusted'))}</span>`:''}${ms.top?`<span class="vx-lvl">${_artIcon('medal',12)} ${esc(t('zvMilestone').replace('{0}',String(ms.top)))}</span>`:''}</div>
    ${_vxMot(v)?`<p class="am-meta vm-mb vx-mot">${esc(t('zvMotive'))}: ${esc(_vxMot(v))}</p>`:''}${v.status==='removed'&&v.decline_reason?`<p class="am-meta vm-mb vx-why">${esc(t('zvDrWas').replace('{0}',_vxDr(v.decline_reason)))}</p>`:''}
    <div class="vm-form">
      <label>${esc(t('zvFStatus'))}<select id="vm-st">${st}</select></label>
      <label>${esc(t('zvExpiry'))}<input id="vm-exp" type="date" value="${esc(v.expires_on||'')}"></label>
      <label>${esc(t('zvShirt'))}<select id="vm-shirt">${shirt}</select></label>
      <label class="vm-full">${esc(t('zvTags'))}<input id="vm-tags" type="text" list="vm-tag-list" value="${esc((v.tags||[]).join(', '))}"><datalist id="vm-tag-list">${(cfg.tags||[]).map(x=>`<option value="${esc(x)}"></option>`).join('')}</datalist></label>
      <label class="vm-full">${esc(t('zvNotes'))}<textarea id="vm-notes" rows="3" maxlength="2000">${esc(v.notes||'')}</textarea></label>
    </div>
    ${_n6wProfileHtml(v)}
    <label class="vm-switch"><input type="checkbox" class="web-toggle" id="vm-auto"${v.auto_accept?' checked':''}><span><b>${esc(t('zvAutoAccept'))}</b><span class="am-meta vm-block">${esc(t('zvAutoAcceptHint'))}</span></span></label>
    <p class="am-meta vm-mb">${esc(_vmAgreed(v)?t('zvAgreedOn').replace('{0}',_bdgDay(v.agreed_at)):t('zvNoAgreement'))}${v.decided_by?` · ${esc(t('zvDecidedBy').replace('{0}',v.decided_by))}`:''}</p>
    <div class="ss-form-acts">
      <button type="button" class="btn-primary" data-on-click="${_on("_vmSave",id)}">${esc(t('saveBtn'))}</button>
      <button type="button" class="btn-secondary" data-on-click="${_on("_n6wCertOpen",id)}">${esc(t('zvCert'))}</button>
      <button type="button" class="btn-secondary" data-on-click="${_on("_vmAcct",id)}">${esc(t('gsKindAccount'))}</button>
    </div>
    <h3 class="vm-h">${esc(t('zvHoursUnit'))}: ${esc(_vmH(h))}${ms.next?` <span class="am-meta">${esc(t('zvNextMilestone').replace('{0}',String(ms.next)))}</span>`:''}</h3>
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vmHoursOpen",id)}">${esc(t('zvAddHours'))}</button>
    <div class="vm-led" id="vm-led-h" data-cid="${esc(id)}">${_vmLedHtml(id)}</div>
    <h3 class="vm-h">${esc(t('zrTitle'))}</h3>
    <div class="vm-led" id="vm-rw">${_vmRwPerson(id)}</div>
    ${_vrtOn()?`<h3 class="vm-h vrt-h">${esc(t('zvRtTitle'))}${rta.n?` ${_vrtAvgHtml(id)}`:''}</h3><div class="vm-led" id="vm-rt">${_vrtPersonHtml(id)}</div>`:''}
    <h3 class="vm-h">${esc(t('zpEvents'))}</h3>
    <div class="vm-led">${sh.map(x=>`<div class="vm-res-row"><span>${esc(_vmSessLabel(x.session_id))}${x.role?` · ${esc(x.role)}`:''}${x.lead?` <span class="vx-lead">${_vxLeadIc(12)} ${esc(t('zdLead'))}</span>`:''}</span><span class="am-meta">${esc(_vmShiftLabel(x.status))}${x.clock_in?` · ${esc(_vmHm(x.clock_in))}${x.clock_out?`–${esc(_vmHm(x.clock_out))}`:''}`:''}</span></div>`).join('')||`<div class="am-meta">${esc(t('zvNoSessions'))}</div>`}</div>`,true);
}
// A person's rewards, newest first: each event's free ride (used, until when, expired) and its certificate, the automatic ones said so.
function _vmRwPerson(id){
  const W=_vm(),L=[...(W.codes||[]).filter(c=>c.customer_id===id).map(c=>({at:c.created_at,h:_vmRwLine({k:'code',c,sid:c.volunteer_session_id,st:_n6vCodeSt(c)})})),
    ...(W.certs||[]).filter(c=>c.customer_id===id).map(c=>({at:c.issued_at,h:_vmRwLine({k:'cert',c,sid:c.session_id})}))].sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
  return L.map(x=>x.h).join('')||`<div class="am-meta">${esc(t('zrNone'))}</div>`;
}
function _vmRwLine(r){
  const s=_vmRwSt(r),c=r.c,where=r.sid?esc(_vmSessLabel(r.sid)):c.period_from?`${esc(shortDate(c.period_from))} – ${esc(shortDate(c.period_to))}`:esc(c.initiative||'');
  return`<div class="vm-res-row${c.revoked_at?' vm-off':''}"><span>${r.k==='code'?_codeTag({k:'vl',code:c.code,txt:c.code}):`<span class="vx-cert">${_artIcon('medal',13)} <bdi dir="ltr">${esc(c.serial)}</bdi></span>`} · ${where}</span><span class="vx-pill vx-r-${s[0]}">${esc(s[1])}</span></div>`;
}
// A free ride's state: used, taken back (hours cancelled), past its last day, or good until a date.
function _n6vCodeSt(c){return +c.uses>0?'used':c.active===false?'off':String(c.expires_at||'')<_ksaYmd(Date.now())?'expired':'live';}
function _vmRwSt(r){
  const c=r.c;
  if(r.k==='code'){const s=r.st||_n6vCodeSt(c);return[s,s==='used'?t('zrUsed'):s==='expired'?t('zrExpired'):s==='off'?t('zrTakenBack'):t('zrUntil').replace('{0}',shortDate(c.expires_at))];}
  return c.revoked_at?['off',t('zwRevoked')]:c.issued_by==='auto'?['auto',t('zrAuto')]:['live',t('zrIssuedBy').replace('{0}',c.issued_by||'')];
}
function _vmLedRow(x,cid){
  const off=!!x.voided_at;
  return`<div class="vm-res-row${off?' vm-off':''}"><span><b dir="ltr">${(+x.hours>0?'+':'')+esc(_vmH(x.hours))}</b> · ${esc(shortDate(x.worked_on))}${x.session_id?` · ${esc(_vmSessLabel(x.session_id))}`:''}${x.note?` · <bdi>${esc(x.note)}</bdi>`:''}<span class="am-meta">${x.added_by?` · ${esc(x.added_by)}`:''}${off?` · ${esc(t('zvVoidedBy').replace('{0}',x.voided_by||''))}`:''}</span></span>${off?'':`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vmHoursVoid",x.id,cid||'')}">${esc(t('zvVoid'))}</button>`}</div>`;
}
function _vmShiftLabel(st){return t({interested:'zvShInterested',accepted:'zvShAccepted',declined:'zvShDeclined',withdrawn:'zvShWithdrawn',blocked:'zvShBlocked',no_show:'zvShNoShow',done:'zvShDone',ended:'zdShEnded',reserve:'zvShReserve'}[st]||'zvShInterested');}
async function _vmSave(id){
  const g=x=>document.getElementById(x)?.value||'';
  const exp=g('vm-exp');
  const ok=await _vmRpc('staff_volunteer_save',{p_customer:id,p_status:g('vm-st'),p_tags:g('vm-tags').split(',').map(x=>x.trim()).filter(Boolean),p_notes:g('vm-notes'),p_shirt:g('vm-shirt'),p_expires:exp||null,p_clear_expiry:!exp,p_auto_accept:!!document.getElementById('vm-auto')?.checked},'zvSaved');
  if(ok){closeConfirm();renderVolunteers();}
}
// ── The volunteer certificate ────────────────────────────────────────────────────────────────
// One design, two apps. certificate/template.html and certificate/certificate.css are built into
// assets/certificate.html and certificate.css (npm run build:cert); this fetches that file and
// fills it, and the volunteer portal fills its own copy of the same file. Change the design in
// certificate/, never here - certificate/SPEC.md says what may move and what may not.
const CERT_HTML_V='';
let _vcTpl=null;
