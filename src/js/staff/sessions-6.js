// What is over once the bikes are out: [label, booked, places] per line (the session, then each type).
function _n6rOutOver(s,o){
  o=o?_n6rOut({out_bikes:o,svc_out:s&&s.svc_out}):_n6rOut(s);const out=Object.keys(o).reduce((a,k)=>a+(Number(o[k])||0),0);if(!out)return[];
  const res=[],cap=Math.max(0,(s.capacity||12)-out),all=_n6rHeld(s);
  if(all>cap)res.push([t('n6rAllTypes'),all,cap]);
  Object.keys(o).forEach(ty=>{const n=Number(o[ty])||0,p=n?_n6rTypePlaces(s,ty):null;if(p==null)return;const h=_n6rHeld(s,ty);if(h>Math.max(0,p-n))res.push([typeLabel(ty),h,Math.max(0,p-n)]);});
  return res;
}
function _n6rOutLine(s){
  const o=_n6rOut(s),k=Object.keys(o).filter(ty=>Number(o[ty])>0);if(!k.length)return'';
  const ov=_n6rOutOver(s,o);
  return`<div class="n6r-line">${esc(t('n6rOutLine').replace('{0}',k.map(ty=>typeLabel(ty)+' '+o[ty]).join(', ')))}${ov.length?` <span class="n6r-flag n6r-flag-over">${esc(ov.map(([l,h,p])=>`${l}: ${_tn('cntRiders',h)} · ${_tn('cntPlaces',p)}`).join('; '))}</span>`:''}</div>`;
}
// ── More places on a full circuit night (the owner's pick 25, 2026-12-25; staff_safe_places, 20261227190000) ──
// On the day of a circuit night with a waitlist: one line a bike type with the bikes ready, booked, waiting and how many more places are
// safe to open, all worked out by the database from the last six nights of that weekday. Without a number there is no button. The tap
// names the places this screen showed; the database works the number out again and refuses more. A past night has its record.
function _sfpOn(s){
  if(!s||S._sfpNoDb||!_editOk('sessions')||_nsKindOf(s)!=='jcc'||_isApprovalRide(s)||s.status==='deleted')return'';
  const d=_ssDay(s),td=todayStr();if(d<td)return'past';if(d>td||s.cancelled_at||s.wl_closed_at||s.status==='closed')return'';
  const tm=_stcTm(s);return tm&&Date.now()<tm.go&&((_qBySession().get(s.id)||[]).some(e=>e.status==='waitlist'&&!_isOwnBike(e))||((S._sfp||{})[s.id]||{}).msg||_sfpNights(s.id).length)?'today':'';
}
// The bell and the Dashboard say it from midday on (the owner's pick 1, 30 December 2026): "Tonight is full: 12 more places are safe",
// as soon as anybody waits, to an admin, whose tap it is. The number is the database's, read at most every five minutes; the line
// opens the session on these lines, and staff decide there.
function _sfpBell(add){
  if(!isAdmin()||S._sfpNoDb||!_deskTabOk('sessions')||S.view!=='staff')return;
  const noon=Date.now()>=_ksaAt(todayStr(),'12:00'),A=S._sfp||(S._sfp={}),items=[];
  if(noon)(S.sessions||[]).forEach(s=>{
    if(!s||_ssDay(s)!==todayStr()||_sfpOn(s)!=='today')return;
    const x=A[s.id]||(A[s.id]={n:{}});
    if(!x.busy&&!x.w&&!(Date.now()-x.at<3e5))setTimeout(()=>{if(!x.busy&&!x.w)_sfpLoad(s.id);},0);
    const d=x.d,n=d&&d.can&&Array.isArray(d.rows)?d.rows.reduce((a,r)=>a+(r.more>0&&r.waiting+(r.also||0)>0?r.more:0),0):0;
    if(n)items.push({id:'sp:'+s.id,txt:_tn('ntiSafePl',n).replace('{0}',n),open:t('openBtn'),go:['_sfpGo',s.id]});
  });
  add('safepl',items,'ntSafePl','warn',['setStaffTab','sessions'],true);
}
function _sfpGo(sid){_n6rBellGo(sid);setTimeout(()=>{const el=[...document.querySelectorAll('[data-sfp]')].find(x=>x.dataset.sfp===sid);if(el)el.scrollIntoView({block:'center'});},60);}
function _sfpNights(sid){const d=((S._sfp||{})[sid]||{}).d;return d&&Array.isArray(d.nights)?d.nights:[];}
function _sfpKey(s){const n={};(_qBySession().get(s.id)||[]).forEach(e=>{const k=e.typePreference+e.status+(e.toReserve||e.assignedBikeId?1:0);n[k]=(n[k]||0)+1;});return JSON.stringify([s.bike_slots,s.capacity,s.out_bikes,s.svc_out,s.status,s.wl_closed_at,s.closed_types,Object.keys(n).sort().map(k=>k+n[k])]);}
function _sfpSlot(s){
  const on=_sfpOn(s);if(!on)return'';
  const A=S._sfp||(S._sfp={}),x=A[s.id]||(A[s.id]={n:{}}),k=_sfpKey(s);
  if(!x.busy&&!x.w&&(x.k!==k||(on==='today'&&Date.now()-x.at>6e4)))_sfpLoad(s.id,k);
  return`<div data-sfp="${esc(s.id)}">${_sfpIn(s.id)}</div>`;
}
async function _sfpLoad(sid,k){
  const x=S._sfp[sid];if(x.busy)return;x.busy=true;x.k=k||(_sessGet(sid)?_sfpKey(_sessGet(sid)):'');x.at=Date.now();
  let r;try{r=await sb.rpc('staff_safe_places',{p_session_id:sid});}catch(e){r={error:e};}
  x.busy=false;x.err=false;
  if(r.error){if(_rpcAbsent(r.error)||r.error.code==='42501')S._sfpNoDb=true;else x.err=true;}else x.d=r.data&&r.data.ok?r.data:null; // no function yet, or an account that may not ask: nothing shows
  _sfpPaint(sid);_ntkKey=null;_ntSync();if(S.staffTab==='dashboard')renderDashboard();
}
function _sfpPaint(sid){
  document.querySelectorAll('[data-sfp]').forEach(el=>{
    if(el.dataset.sfp!==sid)return;
    const a=document.activeElement,id=a&&el.contains(a)?a.id:'';el.innerHTML=S._sfpNoDb?'':_sfpIn(sid);
    if(id){const b=document.getElementById(id);if(b)b.focus({preventScroll:true});}
  });
}
function _sfpIn(sid){
  const s=_sessGet(sid),x=(S._sfp||{})[sid],on=_sfpOn(s);if(!x||!on)return'';
  const had=new Map(_sfpNights(sid).map(n=>[n.type,n]));
  if(on==='past')return had.size?`<div class="n6r-box sfp"><div class="n6r-h">${t('sfpTitle')}</div>${[...had.values()].map(n=>`<div class="sfp-row"><div class="sfp-t"><b>${esc(typeLabel(n.type))}</b><span>${esc(t('sfpNight').replace('{0}',n.opened).replace('{1}',n.came??'–').replace('{2}',n.short??'–'))}</span></div></div>`).join('')}</div>`:'';
  const by=new Map(((x.d&&x.d.rows)||[]).map(r=>[r.type,r])),q=(_qBySession().get(sid)||[]),sl=parseSlots(s.bike_slots)||{};
  const rows=Array.isArray(sl._bikes)?[]:N6R_TYPES.concat('Gravel').filter(ty=>typeof sl[ty]==='number'&&sl[ty]>0&&!_typeClosed(s,ty)&&(!x.d||!x.d.rows||by.has(ty)));
  if(!rows.length||(x.d&&!x.d.rows))return'';
  return`<div class="n6r-box sfp"><div class="n6r-h">${t('sfpTitle')}</div>${rows.map(ty=>{
    const r=by.get(ty),L=q.filter(e=>e.typePreference===ty),w=r?r.waiting:L.filter(e=>e.status==='waitlist').length,want=r?r.waiting+(r.also||0):0;
    const go=r&&r.more>0&&want>0,id='sfp-n-'+ty.replace(/\W/g,''),h=had.get(ty);
    return`<div class="sfp-row"><div class="sfp-t"><b>${esc(typeLabel(ty))}</b><span>${esc(t('sfpLine').replace('{0}',r?r.ready:'–').replace('{1}',r?r.booked:L.filter(e=>!['waitlist','cancelled','removed','noshow'].includes(e.status)).length).replace('{2}',w))}${h?' · '+esc(t('sfpNow').replace('{0}',h.opened)):''}</span>${go?`<strong>${esc(t('sfpSafe').replace('{0}',r.more))}</strong>`:''}</div>
      ${go&&x.d.can?`<div class="sfp-go"><input id="${id}" type="text" data-num min="1" max="${r.more}" inputmode="numeric" value="${esc(x.n[ty]??String(Math.min(r.more,want)))}" aria-label="${esc(t('sfpN').replace('{0}',typeLabel(ty)))}" data-on-input="${_on('_sfpSet',_P('value'),sid,ty)}"${x.w?' disabled':''}><button type="button" id="${id}-go" class="btn-sm btn-green" aria-label="${esc(t('sfpOpen')+': '+typeLabel(ty))}" data-on-click="${_on('_sfpOpen',sid,ty)}"${x.w?' disabled':''}>${t('sfpOpen')}</button></div>`:''}</div>`;}).join('')}
    <div class="sfp-msg" role="status">${x.msg?esc(x.msg):''}${x.err?`${esc(t('errConnection'))} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_sfpLoad',sid)}">${t('retryBtn')}</button>`:''}</div></div>`;
}
function _sfpSet(v,sid,ty){const x=(S._sfp||{})[sid];if(x)x.n[ty]=v;}
function _sfpOpen(sid,ty){return _busyRun('sfp',async()=>{
  const x=(S._sfp||{})[sid],s=_sessGet(sid),r=x&&x.d&&(x.d.rows||[]).find(y=>y.type===ty),el=document.getElementById('sfp-n-'+ty.replace(/\W/g,''));if(!r||!s||!el)return;
  const n=Number(_asciiDigits(el.value||''));
  if(!Number.isInteger(n)||n<1){el.focus();return;}
  if(n>r.more){x.msg=t('sfpLess').replace('{0}',r.more);_sfpPaint(sid);return;}
  x.w=true;x.msg='';_sfpPaint(sid);
  try{
    let a;try{a=await sb.rpc('staff_safe_places_open',{p_session_id:sid,p_type:ty,p_n:n,p_places:r.places});}catch(e){a={error:e};}
    if(a.error){if(_rpcAbsent(a.error)){S._sfpNoDb=true;return;}_writeErr(a,'more places');}   // no answer: the lines are read again below, whatever became of the tap
    else{
      const d=a.data||{};delete x.n[ty];
      if(d.ok){
        x.msg=t('sfpDone').replace('{0}',typeLabel(ty)).replace('{1}',d.opened).replace('{2}',d.seated).replace('{3}',d.offered);
        logAction(_lgw(()=>t('sfpLog').replace('{0}',d.opened).replace('{1}',typeLabel(ty)).replace('{2}',shortDate(_ssDay(s)))));
      }else x.msg=d.error==='less'?t('sfpLess').replace('{0}',d.more):t('sfpChg');
    }
    await _sessReload([sid]);await loadDataLight();
  }finally{x.w=false;x.k=null;_sfpPaint(sid);renderSessions();}
});}
// Bikes the fleet has in maintenance now: a bike marked for repair at its return feeds the session's count from here.
function _n6rFleetOut(){const m={};getBikes().forEach(b=>{if(b&&b.status==='maintenance'&&b.type){const k=_bkSlotType(b);m[k]=(m[k]||0)+1;}});return m;}
function _n6rOutOpen(sid){
  const s=_sessGet(sid);if(!s)return;
  if(!('out_bikes' in s)){toast(t('dbPending'),'info');return;}
  S._n6rOutSid=sid;
  const o=_n6rOut(s,true),fl=_n6rFleetOut(),types=N6R_TYPES.filter(ty=>ty!=='Road Carbon'||getBikes().some(b=>b.type===ty)||o[ty]);
  _n6rDlg('n6r-out',esc(t('n6rOutTitle'))+' · '+esc(_evName(s)+' '+shortDate(_ssDay(s))),
    `<div class="ss-cust-sub">${t('n6rOutSub')}</div>
    <div class="n6r-grid">${types.map((ty,i)=>`<label class="filter-field" for="n6r-out-${i}"><span class="filter-field-lbl">${esc(typeLabel(ty))}</span><input id="n6r-out-${i}" class="n6r-out-in" data-ty="${esc(ty)}" type="text" data-num min="0" max="200" inputmode="numeric" value="${o[ty]?esc(String(o[ty])):''}" placeholder="0" data-on-input="${_on('_n6rOutWarn')}"></label>`).join('')}</div>
    ${Object.keys(fl).length?`<div class="n6r-hint">${esc(t('n6rOutFleet').replace('{0}',Object.keys(fl).map(ty=>typeLabel(ty)+' '+fl[ty]).join(', ')))} <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_n6rOutUseFleet')}">${t('n6rOutUse')}</button></div>`:''}
    <div id="n6r-out-warn" class="n6r-warn" role="status"></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_n6rOutSave')}">${t('saveBtn')}</button>`);
  _n6rOutWarn();
}
function _n6rOutRead(){const o={};document.querySelectorAll('#confirm-modal .n6r-out-in').forEach(i=>{const n=Math.min(200,Math.max(0,parseInt(_asciiDigits(i.value||''),10)||0));if(n)o[i.getAttribute('data-ty')]=n;});return o;}
function _n6rOutUseFleet(){const fl=_n6rFleetOut();document.querySelectorAll('#confirm-modal .n6r-out-in').forEach(i=>{const n=fl[i.getAttribute('data-ty')];i.value=n?String(n):'';});_n6rOutWarn();}
function _n6rOutWarn(){
  const s=_sessGet(S._n6rOutSid),el=document.getElementById('n6r-out-warn');if(!s||!el)return;
  const ov=_n6rOutOver(s,_n6rOutRead());
  el.textContent=ov.length?t('n6rOutWarn')+' '+ov.map(([l,h,p])=>`${l}: ${_tn('cntRiders',h)} · ${_tn('cntPlaces',p)}`).join('; '):'';
}
async function _n6rOutSave(){
  const sid=S._n6rOutSid,s=_sessGet(sid);if(!s)return;
  const o=_n6rOutRead(),was=_n6rOut(s,true);
  if(await _wr(sb.from('sessions').update({out_bikes:o}).eq('id',sid),'bikes out of service'))return;
  closeConfirm();await _sessReload([sid]);renderSessions();
  const txt=Object.keys(o).map(ty=>typeLabel(ty)+' '+o[ty]).join(', ')||'0';
  logAction(_lgw(()=>t('n6rOutLog').replace('{0}',shortDate(_ssDay(s))).replace('{1}',txt)));
  toast(t('n6rSaved'),'success');
  pushUndo(_lgw(()=>t('n6rOutTitle')+' '+shortDate(_ssDay(s))),async()=>{
    if(await _wr(sb.from('sessions').update({out_bikes:was}).eq('id',sid),'undo bikes out of service'))return false;
    await _sessReload([sid]);renderSessions();
  });
}

// ── OT02 minimum riders and a decision time (Settings > Business switch, off until an admin turns it on) ──
function _n6rRiyadhLocal(iso){const ms=Date.parse(iso||'');return isFinite(ms)?new Date(ms+108e5).toISOString().slice(0,16):'';}
function _n6rGoHtml(s){
  if(!_n6rGoOn())return'';
  const g=_n6rGo(s);if(!g)return'';
  const when=isFinite(g.at)?_n6rRiyadhLocal(new Date(g.at).toISOString()).replace('T',' '):'';
  const live=(_qBySession().get(s.id)||[]).some(e=>['waiting','waitlist','active'].includes(e.status));
  return`<div class="n6r-line${g.short?' n6r-go-short':''}">${esc(_tnk('n6rGoLine',g.min).replace('{0}',String(g.min)).replace('{1}',String(g.n)))}${when?` · ${esc(t('n6rGoBy').replace('{0}',when))}`:''}
    ${g.short?` <span class="n6r-flag n6r-flag-over">${esc(t('n6rGoShort').replace('{0}',String(g.short)))}</span>`:''}${g.short&&g.due?` <span class="n6r-flag n6r-flag-over">${esc(t('n6rGoDue'))}</span>`:''}
    ${g.short&&live&&_ssDay(s)>=todayStr()&&_editOk('sessions')?` <button type="button" class="btn-sm btn-red" data-on-click="${_on('_n6rGoCancel',s.id)}">${t('n6rGoCancel')}</button>`:''}</div>`;
}
function _n6rGoOpen(sid){
  const s=_sessGet(sid);if(!s)return;
  if(!('go_min' in s)){toast(t('dbPending'),'info');return;}
  S._n6rGoSid=sid;
  _n6rDlg('n6r-go',esc(t('n6rGoTitle'))+' · '+esc(_evName(s)+' '+shortDate(_ssDay(s))),
    `<div class="ss-cust-sub">${t('n6rGoSub')}</div>
    <div class="n6r-grid"><div class="form-group"><label for="n6r-go-min">${t('n6rGoMin')}</label><input id="n6r-go-min" type="text" data-num min="1" max="1000" inputmode="numeric" value="${s.go_min?esc(String(s.go_min)):''}"></div>
    <div class="form-group"><label for="n6r-go-at">${t('n6rGoAt')}</label><input id="n6r-go-at" type="datetime-local" value="${esc(_n6rRiyadhLocal(s.go_decide_at))}"></div></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_n6rGoSave')}">${t('saveBtn')}</button>`);
}
async function _n6rGoSave(){
  const sid=S._n6rGoSid,s=_sessGet(sid);if(!s)return;
  const n=parseInt(_asciiDigits(String((document.getElementById('n6r-go-min')||{}).value||'')),10),v=String((document.getElementById('n6r-go-at')||{}).value||'');
  const at=v?Date.parse(v+':00+03:00'):NaN;
  if(v&&!isFinite(at)){toast(t('n6rGoBadTime'),'error');return;}
  const upd={go_min:n>0?Math.min(1000,n):null,go_decide_at:n>0&&isFinite(at)?new Date(at).toISOString():null};
  if(await _wr(sb.from('sessions').update(upd).eq('id',sid),'minimum riders'))return;
  closeConfirm();await _sessReload([sid]);renderSessions();
  logAction(_lgw(()=>t('n6rGoLog').replace('{0}',shortDate(_ssDay(s))).replace('{1}',upd.go_min?String(upd.go_min):'0')));
  toast(t('n6rSaved'),'success');
}
// Calling the night off is the desk's own Cancel session (showCancelNight): its message here tells each rider they
// may move to another date or take the fare as wallet credit; the sheet's Wallet switch gives a rider the credit, and a
// move is done from Bookings.
function _n6rGoCancel(sid){
  const s=_sessDisp(sid);if(!s)return;
  const when=`${dayLabel(s.day)||''} ${shortDate(_ssDay(s))}`.trim();
  S._cnMsg=_bkFirst(t('n6rGoMsg').replace('{0}',when));S._cnMsgFor=sid;
  showCancelNight(sid);
}

// ── The rain warning, on demand (the owner, 2026-12-28: "add a button on the website on all sessions to do this on demand on any
// session whenever this happens and make me choose the start time and date and end time and date") ──
// A session's bike_slots._rain = {f,u}, two moments: between them riders see the warning (_rainWin and _rainSync: the
// band over every page, the sign-in box, that session's booking cards), and so does the main website. One session from its detail,
// the selected ones from the bulk bar. Riyadh time in the fields, as every time on this page.
function _rnwBtn(sid){return _editOk('sessions')?`<button type="button" class="btn-sm btn-secondary" aria-haspopup="dialog" data-on-click="${_on('_rnwOpen',sid)}">${t('ssRainBtn')}</button>`:'';}
function _rnwWhen(ms){return _revealWhen({reveal_at:new Date(ms).toISOString()});}
function _rnwLine(s){
  const w=_rainWin(s),n=Date.now();if(!w||n>=w.u)return''; // one that is over says nothing
  return`<div class="n6r-line rnw-line"><span>${esc(t('ssRainLine').replace('{0}',_rnwWhen(w.f)).replace('{1}',_rnwWhen(w.u)))}</span> <span class="n6r-flag ${n>=w.f?'n6r-flag-full':'n6r-flag-low'}">${esc(t(n>=w.f?'ssRainOn':'ssRainSoon'))}</span>${_editOk('sessions')?` <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_rnwOff',s.id)}">${t('ssRainOff')}</button>`:''}</div>`;
}
// The session's own end, as a moment: an end written before its start is on the next day (_sessEnded).
function _rnwEndOf(s){
  const p=String((parseSlots(s.bike_slots)||{})._time||'').split('-').map(x=>_hhmmToMin(x)),a=p[0],b=p[1]==null?p[0]:p[1],day=Date.parse(_ssDay(s)+'T00:00:00+03:00');
  return a==null||!isFinite(day)?NaN:day+(b+(b<a?1440:0))*6e4;
}
function _rnwOpen(sid,pre){ // pre: the forecast's hours (_splWxOf), when the warning was offered for them
  if(!_editOk('sessions'))return;
  const ids=(sid?[sid]:(S.sessSel||[])).filter(id=>{const x=_sessGet(id);return x&&x.status!=='deleted';});
  if(!ids.length)return;
  S._rnwIds=ids;
  const s=_sessGet(ids[0]),one=ids.length===1,n=Date.now(),w=one?_rainWin(s):null,live=!!w&&n<w.u;
  // The fields start at the warning the session holds; else from now to the session's end, to 23:00 tonight, or three hours on.
  let f=n,u;
  if(live){f=w.f;u=w.u;}
  else if(pre&&pre.u>n){f=pre.f;u=pre.u;}
  else{const e=one?_rnwEndOf(s):NaN,late=Date.parse(todayStr()+'T23:00:00+03:00');u=e>n+6e4?e:late>n+6e4?late:n+3*36e5;}
  const loc=ms=>_n6rRiyadhLocal(new Date(ms).toISOString()).split('T'),F=loc(f),U=loc(u);
  const fld=(id,k,type,v)=>`<div class="form-group"><label for="${id}">${t(k)}</label><input id="${id}" type="${type}" dir="ltr" value="${esc(v)}"></div>`;
  _n6rDlg('rnw',esc(t('ssRainBtn'))+' · '+esc(one?_evName(s)+' '+shortDate(_ssDay(s)):t('ssSelN').replace('{0}',ids.length)),
    `<div class="ss-cust-sub">${t(one?'ssRainSub':'ssRainSubN')}</div>${pre&&pre.w&&!pre.r?`<div class="ss-cust-sub"><strong>${esc(t('splWindOnly'))}</strong></div>`:''}
    <div class="rain-warn rnw-prev" role="note">${_cuIc('warn',28)}<div class="rain-warn-tx"><strong class="rain-warn-t">${esc(t('wetWarnTitle'))}</strong><span class="rain-warn-b">${esc(t('wetWarnBody'))}</span></div></div>
    <div class="n6r-grid rnw-grid">${fld('rnw-fd','ssRainFromD','date',F[0])}${fld('rnw-ft','ssRainFromT','time',F[1])}${fld('rnw-ud','ssRainUntilD','date',U[0])}${fld('rnw-ut','ssRainUntilT','time',U[1])}</div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('cancelBtn')}</button>${live?`<button type="button" class="btn-muted" data-on-click="${_on('_rnwOffGo')}">${t('ssRainOff')}</button>`:''}<button type="button" class="btn-primary" data-on-click="${_on('_rnwSave')}">${t('ssRainShow')}</button>`);
}
function _rnwRead(){
  const v=id=>_asciiDigits(String((document.getElementById(id)||{}).value||'').trim()),at=(d,tm)=>d&&tm?Date.parse(d+'T'+tm.slice(0,5)+':00+03:00'):NaN;
  return{f:at(v('rnw-fd'),v('rnw-ft')),u:at(v('rnw-ud'),v('rnw-ut'))};
}
// The row's bike_slots as the server holds them now, with the warning laid in (win) or taken out (null): nothing else
// of the session is written. Answers what stood there before, for the undo; null when the write did not go.
async function _rnwWrite(id,win){
  let r;try{r=await sb.from('sessions').select('bike_slots').eq('id',id).maybeSingle();}catch(e){r={error:e};}
  if(r.error||!r.data){toast(t('errConnection'),'error');return null;}
  const sl={...(parseSlots(r.data.bike_slots)||{})},was=sl._rain||null;
  if(win)sl._rain=win;else delete sl._rain;
  if(await _wr(sb.from('sessions').update({bike_slots:JSON.stringify(sl)}).eq('id',id),'rain warning'))return null;
  return{id,was};
}
async function _rnwApply(ids,win){
  const done=[];
  for(const id of ids){const r=await _rnwWrite(id,win);if(!r)break;done.push(r);}
  if(!done.length)return; // not written: the pop-up stays as it was, and the error has been said
  closeConfirm();
  const got=done.map(x=>x.id),names=got.map(id=>{const s=_sessGet(id);return s?_evName(s)+' '+shortDate(_ssDay(s)):id;}).join(', ');
  await _sessReload(got);renderSessions();
  pushUndo(_lgw(()=>win?t('ssRainLog').replace('{0}',names).replace('{1}',_rnwWhen(Date.parse(win.f))).replace('{2}',_rnwWhen(Date.parse(win.u))):t('ssRainLogOff').replace('{0}',names)),async()=>{
    for(const x of done){if(!await _rnwWrite(x.id,x.was))return false;}
    await _sessReload(got);renderSessions();
  });
  toast(t(win?'ssRainSaved':'ssRainOffDone'),'success');
}
function _rnwSave(){
  const w=_rnwRead();
  if(!isFinite(w.f)||!isFinite(w.u)){toast(t('ssRainErrNeed'),'error');return;}
  if(w.u<=w.f){toast(t('ssRainErrOrder'),'error');return;}
  if(w.u<=Date.now()){toast(t('ssRainErrPast'),'error');return;}
  return _busyRun('rnw',()=>_rnwApply(S._rnwIds||[],{f:new Date(w.f).toISOString(),u:new Date(w.u).toISOString()}));
}
function _rnwOffGo(){return _busyRun('rnw',()=>_rnwApply(S._rnwIds||[],null));}
function _rnwOff(sid){if(!_editOk('sessions'))return;return _busyRun('rnw',()=>_rnwApply([sid],null));}

// ── OT05 the rota (the add and remove of names; the list and its line are the core's) ──
function _n6rStaffNames(){const set=new Set();(S._opPins||[]).forEach(o=>{if(o&&o.name)set.add(String(o.name));});if(S._n6rRota)S._n6rRota.forEach(l=>l.forEach(x=>set.add(x.name)));return[...set].sort();}
function _n6rRotaHtml(s){
  const h=`<div class="n6r-h">${t('n6rRota')}</div>`;
  if(S._n6rRotaNo)return`<div class="n6r-box">${h}<div class="ss-c-muted">${t('dbPending')}</div></div>`;
  const l=_n6rRotaOf(s.id),ed=_editOk('sessions');
  return`<div class="n6r-box">${h}
    ${N6R_ROLES.map(r=>{const n=l.filter(x=>x.role===r);return`<div class="n6r-rota-row"><span class="n6r-rl">${esc(t(N6R_ROLE_KEY[r]))}</span><span class="n6r-rn">${n.length?n.map(x=>`<span class="n6r-chip"><bdi>${esc(x.name)}</bdi>${ed?`<button type="button" class="n6r-x" aria-label="${esc(t('n6rRotaDel').replace('{0}',x.name))}" data-on-click="${_on('_n6rRotaDel',x.id)}">${_artIcon('close',10)}</button>`:''}</span>`).join(''):'<span class="ss-c-muted">—</span>'}</span></div>`;}).join('')}
    ${ed?`<div class="n6r-rota-add"><select id="n6r-rr" class="filter-select" aria-label="${esc(t('n6rRotaRole'))}">${N6R_ROLES.map(r=>`<option value="${r}">${esc(t(N6R_ROLE_KEY[r]))}</option>`).join('')}</select><input id="n6r-rn" type="text" maxlength="80" list="n6r-staff-dl" aria-label="${esc(t('n6rRotaName'))}" placeholder="${esc(t('n6rRotaName'))}"><datalist id="n6r-staff-dl">${_n6rStaffNames().map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_n6rRotaAdd',s.id)}">${t('n6rRotaAdd')}</button></div>`:''}
  </div>`;
}
// One add at a time, and a name already in that role is not added again: a double tap on a slow line wrote the same
// name twice, and the lead message and the printed roster listed it twice (bug hunt 2026-11-11).
function _n6rRotaAdd(sid){return _busyRun('n6rRota',async()=>{
  const role=String((document.getElementById('n6r-rr')||{}).value||'lead'),name=String((document.getElementById('n6r-rn')||{}).value||'').replace(/\s+/g,' ').trim().slice(0,80);
  if(!N6R_ROLES.includes(role))return;
  if(!name){toast(t('n6rRotaNeedName'),'error');return;}
  // The rota as the server has it first (bug hunt 2026-11-18): added before the first read answered, the read put back a copy
  // without the new name, and after a failed read the list became that one row (every other night's rota gone, the
  // same name added twice)
  if(S._n6rRotaBusy)await S._n6rRotaP;
  if(!S._n6rRota)await _n6rRotaLoad(true);
  if(!S._n6rRota){toast(t('errConnection'),'error');return;}
  if(_n6rRotaOf(sid).some(x=>x.role===role&&String(x.name||'').trim().toLowerCase()===name.toLowerCase())){toast(t('bldAddAlready'),'info');return;}
  const row={id:uid(),session_id:sid,role,name};
  if(await _wr(sb.from('session_rota').insert(row),'staff rota'))return;
  S._n6rRota.set(sid,[..._n6rRotaOf(sid),row]);
  logAction(_lgw(()=>t('n6rRotaLog').replace('{0}',t(N6R_ROLE_KEY[role])).replace('{1}',name).replace('{2}',shortDate(String(sid).slice(0,10)))));
  renderSessions();
});}
function _n6rRotaDel(id){return _busyRun('n6rRotaDel:'+id,()=>_n6rRotaDelGo(id));} // one removal a name: a double tap logged it twice
async function _n6rRotaDelGo(id){
  let sid=null,row=null;if(S._n6rRota)S._n6rRota.forEach((l,k)=>{const x=l.find(y=>y.id===id);if(x){sid=k;row=x;}});
  if(!row)return;
  if(await _wr(sb.from('session_rota').delete().eq('id',id),'staff rota'))return;
  S._n6rRota.set(sid,_n6rRotaOf(sid).filter(x=>x.id!==id));
  logAction(_lgw(()=>t('n6rRotaLogDel').replace('{0}',t(N6R_ROLE_KEY[row.role]||'n6rRota')).replace('{1}',row.name).replace('{2}',shortDate(String(sid).slice(0,10)))));
  renderSessions();
}
function _n6rRotaMove(from,to){const m=S._n6rRota;if(!m||!m.has(from))return;m.set(to,m.get(from).map(x=>({...x,session_id:to})));m.delete(from);}

// ── OT07 the lead's roster: a message with the roster's link to copy, and a sheet to print ──
function _n6rLeadText(s){
  const lead=_n6rRotaOf(s.id).filter(x=>x.role==='lead').map(x=>x.name).join(', ');
  const n=(_qBySession().get(s.id)||[]).filter(e=>['waiting','active','done'].includes(e.status)).length;
  return _tnk('n6rLeadMsg',n,3).replace('{0}',lead||t('n6rRoleLead')).replace('{1}',_evName(s)).replace('{2}',shortDate(_ssDay(s))+' '+sessionTime(s)).replace('{3}',String(n))
    .replace('{4}',location.origin+'/bookings?session='+encodeURIComponent(s.id));
}
async function _n6rLeadCopy(sid){
  const s=_sessGet(sid);if(!s)return;const txt=_n6rLeadText(s);
  try{await navigator.clipboard.writeText(txt);toast(t('n6rCopied'),'success');}catch(_){toast(txt,'info');}
}
function _n6rPrintLead(sid){
  const s=_sessDisp(sid);if(!s)return;
  const bike=_needsBike(s),rows=(_qBySession().get(sid)||[]).filter(e=>['waiting','waitlist','active','done'].includes(e.status))
    .sort((a,b)=>(a.status==='waitlist')-(b.status==='waitlist')||(a.queueNum||0)-(b.queueNum||0));
  const rota=N6R_ROLES.map(r=>{const n=_n6rRotaOf(sid).filter(x=>x.role===r).map(x=>esc(x.name));return n.length?`<tr><td class="rp-b7">${esc(t(N6R_ROLE_KEY[r]))}</td><td>${n.join(', ')}</td></tr>`:'';}).join('');
  const body=`<div class="totals"><div class="total-item dark"><span class="total-num">${rows.filter(e=>e.status!=='waitlist').length}</span><span class="total-lbl">${t('daySheetRiders')}</span></div>
    <div class="total-item"><span class="total-num">${rows.filter(e=>e.status==='waitlist').length}</span><span class="total-lbl">${t('waitlistLabel')}</span></div></div>
    ${rota?`<section><h2>${t('n6rRota')}</h2><table><tbody>${rota}</tbody></table></section>`:''}
    <section><h2>${t('n6rLeadSheet')}</h2><table><thead><tr><th>#</th><th>${t('nameLabel')}</th><th>${t('repColPhone')}</th>${bike?`<th>${t('bikeTypeLabel')}</th>`:''}<th>${t('colStatus')}</th><th>${t('n6rHere')}</th></tr></thead><tbody>
    ${rows.map(e=>{const bk=bike?getAssignedBikes(e).map(b=>b.name).join(', '):'',fit=bike?_entryFitText(e):'';
      return`<tr><td class="rp-b7">#${e.queueNum||''}${e.status==='waitlist'&&e.waitlistNum?' · W'+e.waitlistNum:''}</td><td class="rp-name">${esc(e.name||'')}${_snChip(e,1)}${_infChip(e)}${_foodChip(e)}${_fwkChip(e)}${_proChips(e,1)}${_imcChip(e)}</td><td><bdi>${esc(fmtPhone(e.phone)||'')}</bdi></td>${bike?`<td>${esc(typeLabel(resolvedType(e)))}${fit?' '+esc(fit):''}${bk?' &middot; '+esc(bk):''}</td>`:''}<td>${esc(t(_stKey(e)))}</td><td></td></tr>`;}).join('')||`<tr><td colspan="${bike?6:5}">—</td></tr>`}
    </tbody></table></section>`;
  const html=_reportShell({rid:'lead',kind:t('n6rLeadSheet'),title:esc(_evName(s)+_sgDot(s)),subtitle:`${esc(dayLabel(s.day)||'')} &middot; ${esc(shortDate(_ssDay(s)))} &middot; ${_ltrH(esc(sessionTime(s)))}`,
    refNo:'MM-LEAD-'+_ssDay(s).slice(2).replace(/-/g,''),body});
  logAction(_lgw(()=>t('n6rLeadLog').replace('{0}',shortDate(_ssDay(s)))));_piiExport('lead roster '+_ssDay(s),rows.length,['phone'],'print');
  _openReport(html,1100,760);
}
// The volunteer block's cut-off follows the form's date and times as they change (_vsfFollow, drawn by its part).
// Ramadan (2026-12-25): a start within the hour after sunset is marked on the form, so no ride goes out at iftar by mistake.
// The dates are the ones staff keep (hub_ramadan); the sun is Riyadh's for a place there, else Jeddah's.
function _ssRam(){
  if(S._ac&&S._ac.ramadan)return S._ac.ramadan; // as changed on this device a moment ago
  if(!S._ssRam&&sb){S._ssRam=[];const no=()=>setTimeout(()=>{S._ssRam=null;},15000);Promise.resolve(sb.from('hub_ramadan').select('year,starts_on,ends_on')).then(r=>{if(r&&!r.error&&Array.isArray(r.data)){S._ssRam=r.data;_ssIftar();_splRamIn();}else no();},no);}
  return S._ssRam||[];
}
function _ssInRiyadh(p){
  const s=p==='es'?_sessDisp(S.editSessionId)||{}:{},id=S[_plKey(p)],pl=id&&(S.places||[]).find(x=>x.id===id);
  const c=pl?pl.lng!=null&&{lng:+pl.lng}:_meetCoordParse(p==='es'?S.editSessMeetCoord:S.newSessMapUrl);
  return c?c.lng>44&&c.lng<49:/riyadh|الرياض/i.test(pl?pl.name:[s.location,s.meet_name].join(' '));
}
function _ssIftarTxt(p,v){
  const m=_hhmmToMin(v),R=_ssRam();if(m==null||!R.length)return'';
  const l=p==='es'?[S.editSessDate]:_nsFillDates(S.newSessDate,S.newSessRepeat,S.newSessDays,S.n6sEvery,S.n6sUntil),at=_ssInRiyadh(p)?[24.7136,46.6753,-1]:[21.5433,39.1728,-1];
  const d=l.find(x=>{if(!R.some(r=>x>=r.starts_on&&x<=r.ends_on))return false;const e=m-_sunriseMin(x,...at);return e>=0&&e<=60;});
  return d?(l.length>1?shortDate(d)+' · ':'')+t('ssIftar').replace('{0}',fmt12h(_minToHhmm(_sunriseMin(d,...at)))):'';
}
// Under the start; a ride that gathers first has its start in the second box.
function _ssIftarHtml(p,end){return`<div class="ss-iftar" id="${p}-iftar${end?'2':''}" role="status">${esc(_ssIftarTxt(p,S[(p==='es'?'editSess':'newSess')+(end?'EndTime':'StartTime')]||(end?'07:00':(p==='es'?_twoTimesSess(_sessDisp(S.editSessionId)):_nsTwoTimes())?'06:30':'21:00')))}</div>`;}
function _ssIftar(){['ns','es'].forEach(p=>['','2'].forEach(e=>{const el=document.getElementById(p+'-iftar'+e),f=document.getElementById(p+(e?'-end':'-start'));if(el&&f)el.textContent=_ssIftarTxt(p,f.value);}));}
function _ssVsfWhen(){_ssIftar();const F=S._vsf;if(F&&(F.cutAuto||F.form==='edit')&&document.getElementById('vsf-host'))_vsfMount(F.sid,F.form);}
function _on_renderSessions_1(event,el){S.newSessDate=el.value;_nsFillSync();_ssVsfWhen()}
function _on_renderSessions_2(event,el){S.newSessRepeat=el.value;_nsFillSync()}
function _on_renderSessions_3(event,el){S.newSessStartTime=el.value;_ssVsfWhen()}
function _on_renderSessions_4(event,el){S.newSessEndTime=el.value;_ssVsfWhen()}
function _on_renderSessions_5(event,el){S.newSessStartTime=el.value;_collectFollow('ns-collect',el.value,S.newSessCollect,S.newSessEvent==='petromin');_wlCollectFollow('ns-wlcollect',el.value,S.newSessWlCollect,_nsKind());_ssVsfWhen()}
function _on_renderSessions_6(event,el){S.newSessEndTime=el.value;_ssVsfWhen()}
function _on_renderSessions_7(event,el){S.newSessCollect=el.value}
function _on_renderSessions_nwlc(event,el){S.newSessWlCollect=el.value}
function _on_renderSessions_8(event,el){S.newSessEvent='jcc';_nsFill();renderSessions()}
function _on_renderSessions_9(event,el){S.newSessEvent='community';_nsFill();renderSessions()}
function _on_renderSessions_10(event,el){S.newSessEvent='petromin';_nsFill();renderSessions()}
function _on_renderSessions_11(event,el){S.newSessEvent='swim';_nsFill();renderSessions()}
function _on_renderSessions_12(event,el){S.newSessEvent='workshop';_nsFill();renderSessions()}
function _on_renderSessions_13(event,el){S.newSessEvent='snd96';_nsFill();renderSessions()}
function _on_renderSessions_ev(event,el){S.newSessEvent='event';_nsFill();renderSessions()}
function _on_renderSessions_rh(event,el){S.newSessEvent='runher';_nsFill();renderSessions()}
function _on_renderSessions_df(event,el){S.newSessEvent='defe5k';_nsFill();if(!S.newSessMapUrl)S.newSessMapUrl=VL_MAP_URL;renderSessions()}
function _on_renderSessions_rm(event,el){S.newSessEvent='rm10k';_nsFill();if(!S.newSessStartTime)S.newSessStartTime='05:30';if(!S.newSessEndTime&&!S.newSessT1)S.newSessEndTime='06:00';if(!S.newSessMapUrl)S.newSessMapUrl=BU_MAP_URL;renderSessions()} // the Riyadh Marathon Build Up Race: meet 5:30, first wave 6:00, at Jeddah Promenade (2026-12-24)
function _on_renderSessions_yg(event,el){S.newSessEvent='yoga';_nsFill();renderSessions()} // yoga (2026-11-12)
function _on_renderSessions_tr(event,el){S.newSessEvent='testride';_nsFill();renderSessions()} // test rides of shop bikes (EF23, 2026-11-18)
function _on_renderSessions_kt(event,el){S.newSessEvent='ktri';if(!S.newSessStartTime)S.newSessStartTime='06:00';if(!S.newSessEndTime&&!S.newSessT1)S.newSessEndTime='11:00';_nsFill();renderSessions()} // the KAUST Triathlon (2026-11-22)
function _on_renderSessions_t1(event,el){S.newSessEvent='t100r';if(!S.newSessStartTime)S.newSessStartTime='06:00';if(!S.newSessEndTime&&!S.newSessT1)S.newSessEndTime='18:00';if(!S.newSessDate)S.newSessDate=T1_DAY;_nsFill();renderSessions()} // the T100 race registration (2026-12-09)
function _on_renderSessions_fr(event,el){S.newSessEvent='fri';_nsFill();if(!S.newSessSpots)S.newSessSpots=String(WC_SPOTS);if(!S.newSessMapUrl)S.newSessMapUrl=FRI_MEET_URL;if(!(S.newSessKm||{}).f60&&!(S.newSessKm||{}).f80)S.newSessKm={...(S.newSessKm||{}),...FRI_KMS};renderSessions()} // the Friday Ride (2026-12-06)
function _on_renderSessions_ty(event,el){S.newSessEvent='tyouth';_nsFill();if(!S.newSessStartTime)S.newSessStartTime='05:15';if(!S.newSessEndTime&&!S.newSessT1)S.newSessEndTime='06:30';if(!S.newSessMapUrl)S.newSessMapUrl=TY_MEET_URL;renderSessions()} // the Triathlon Youth Session (2026-12-14)
function _on_renderSessions_wc(event,el){S.newSessEvent='wed';_nsFill();if(!S.newSessSpots)S.newSessSpots=String(WC_SPOTS);if(!S.newSessMapUrl)S.newSessMapUrl=_wcMeetUrl();renderSessions()} // the Wednesday Community Ride (2026-11-25)
function _on_renderSessions_tp(event,el){S.newSessEvent='paint';_nsFill();if(S.newSessPrice===''||S.newSessPrice==null)S.newSessPrice='130';renderSessions()} // the Tee Painting Workshop (2026-11-23)
function _on_renderSessions_fh(event,el){S.newSessEvent='farm';if(!S.newSessStartTime)S.newSessStartTime='16:30';if(!S.newSessEndTime&&!S.newSessT1)S.newSessEndTime='20:30';_nsFill();renderSessions()} // the Farm House Night (2026-11-13)
// Victory Lap (2026-10-17): 150 SAR a place unless staff type another, as many places as the form takes, the circuit's map.
function _on_renderSessions_vl(event,el){S.newSessEvent='vlap';_nsFill();if(S.newSessPrice===''||S.newSessPrice==null)S.newSessPrice='150';if(!S.newSessMapUrl)S.newSessMapUrl=VL_MAP_URL;renderSessions()}
// The Arena Heros Hybrid Race (2026-10-28): 140 SAR per athlete, 100 places (50 teams), members only, Gymnation's map.
function _on_renderSessions_ah(event,el){S.newSessEvent='arena';_nsFill();if(S.newSessPrice===''||S.newSessPrice==null)S.newSessPrice='140';if(!S.newSessMapUrl)S.newSessMapUrl=AR_MAP_URL;renderSessions()}
function _on_renderSessions_evd(event,el){S.newSessDesc=el.value}
function _on_renderSessions_evp(event,el){S.newSessPrice=el.value}
function _on_renderSessions_esp(event,el){S.editSessPrice=el.value}
function _esWho(v){S.editSessOpenAll=v===true;renderSessions()}
function _nsCitySet(v){S.newSessLocation=v||'';}
function _nsWho(v){S.newSessOpenAll=v!==false&&v!=='members';renderSessions()}
// The session's Arabic name (sessions.title_ar, 20261113170000; the owner's pick Q9 a, 2026-11-13): typed once, shown on
// the Arabic page in place of the name typed in English. Offered once the database has the column (a row carries it).
function _titleArOk(){return (S.sessions||[]).some(x=>x&&Object.prototype.hasOwnProperty.call(x,'title_ar'));}
function _titleArHtml(ed,v){return _titleArOk()?`<div class="form-group ss-mb16"><label for="${ed?'es':'ns'}-title-ar">${t('sessTitleArLbl')}</label><input type="text" id="${ed?'es':'ns'}-title-ar" dir="rtl" lang="ar" maxlength="60" value="${esc(v||'')}" data-on-input="${ed?_on('_on_esTitleAr',_EV,_EL):_on('_on_nsTitleAr',_EV,_EL)}" class="ss-mw340"></div>`:'';}
function _on_nsTitleAr(event,el){S.newSessTitleAr=el.value}
function _on_esTitleAr(event,el){S.editSessTitleAr=el.value}
function _titleArVal(ed){const el=document.getElementById(ed?'es-title-ar':'ns-title-ar');return String(el?el.value:((ed?S.editSessTitleAr:S.newSessTitleAr)||'')).trim().slice(0,60)||null;}
function _on_renderSessions_14(event,el){S.newSessTitle=el.value}
function _on_renderSessions_15(event,el){S.newSessSpots=el.value}
function _on_renderSessions_16(event,el){S.newSessMapUrl=el.value}
function _on_renderSessions_17(event,el){S.newSessMode='total';renderSessions()}
function _on_renderSessions_18(event,el){S.newSessMode='counts';renderSessions()}
function _on_renderSessions_19(event,el){S.newSessMode='fleet';renderSessions()}
function _on_renderSessions_20(event,el,a0,a1){S.newSessTypeSizes[a0][a1]=Math.max(0,parseInt(el.value)||0);_debRender('sess',renderSessions)}
function _on_renderSessions_21(event,el){S.newSessTotal=el.value;_tcapSync('ns')}
function _on_renderSessions_22(event,el){if(_sessDraftOn()&&_draftAsk('sessions',()=>{}))return;S._sessDraft=null;_n6sFormReset();S._vsf=null;S.showAddSession=false;S._nsTplId=null;S.newSessAssignedIds=[];S.newSessTypeSizes={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};renderSessions()}
function _on_renderSessions_23(event,el){const was=S.editSessDate;S.editSessDate=el.value;_esRevealFollow(was);_ssVsfWhen()}
function _on_renderSessions_24(event,el,a0){S.editSessStatus=a0;renderSessions()}
function _on_renderSessions_25(event,el){S.editSessStartTime=el.value;_ssVsfWhen()}
function _on_renderSessions_26(event,el){S.editSessEndTime=el.value;_ssVsfWhen()}
// May this session's second time stay empty? Victory Lap's first heat, and any session stored with one time alone (2026-12-30).
function _esOneTime(s){return _rideKind(s)==='vlap'||!/-/.test(String((parseSlots(s&&s.bike_slots)||{})._time||'-'));}
function _on_renderSessions_27(event,el){S.editSessMapUrl=el.value}
function _on_renderSessions_28(event,el){S.editSessStartTime=el.value;_collectFollow('es-collect',el.value,S.editSessCollect);const _es=S.editSessionId?_sessDisp(S.editSessionId):null;_wlCollectFollow('es-wlcollect',el.value,S.editSessWlCollect,_es?_rideKind(_es):'jcc');_ssVsfWhen()}
function _on_renderSessions_29(event,el){S.editSessEndTime=el.value;_ssVsfWhen()}
function _on_renderSessions_30(event,el){S.editSessCollect=el.value}
function _on_renderSessions_ewlc(event,el){S.editSessWlCollect=el.value}
function _on_renderSessions_31(event,el){S.editSessTitle=el.value}
function _on_renderSessions_esd(event,el){S.editSessDesc=el.value}
function _on_renderSessions_32(event,el){S.editSessSpots=el.value}
function _on_renderSessions_mcap(event,el){S.editSessMcap=el.value}
function _on_renderSessions_33(event,el){S.editSessMode='total';renderSessions()}
function _on_renderSessions_34(event,el){S.editSessMode='counts';renderSessions()}
function _on_renderSessions_35(event,el){S.editSessMode='fleet';renderSessions()}
function _on_renderSessions_36(event,el,a0,a1){S.editSessTypeSizes[a0][a1]=Math.max(0,parseInt(el.value)||0);_debRender('sess',renderSessions)}
function _on_renderSessions_37(event,el){S.editSessTotal=el.value;_tcapSync('es')}
// The new-session and edit-session forms, typed in and not saved (full review 2026-12-22, enh-staff-2): Cancel, the
// button that closes the form, leaving the section and a reload ask first, as the other editors do (_draftReg).
// S._sessDraft names the form typed in ('new' or the session's id); it goes with the form.
function _sessDraftOn(){const d=S._sessDraft;return !!d&&(d==='new'?!!S.showAddSession:S.editSessionId!=null&&String(S.editSessionId)===d);}
function _sessDraftTouch(e){
  const el=e&&e.target,f=el&&el.closest&&el.closest('#sess-add-form,#sess-edit-form');if(!f||el.closest('.ktb-docs-st'))return; // the bus documents save themselves as they are picked
  if(e.type==='click'&&!el.closest('.bike-assign-card'))return;
  S._sessDraft=f.id==='sess-add-form'?'new':String(S.editSessionId);
}
function _sessDraftDrop(){const a=!!S.showAddSession,e=S.editSessionId!=null;S._sessDraft=null;if(a)_on_renderSessions_22();if(e)_on_renderSessions_38();}
function _sessDraftInit(){
  if(_sessDraftInit.on)return;_sessDraftInit.on=1;
  _draftReg('sess','sessions',_sessDraftOn,_sessDraftDrop);
  ['input','change','click'].forEach(k=>document.addEventListener(k,_sessDraftTouch,true));
}
function _on_renderSessions_38(event,el){if(_sessDraftOn()&&_draftAsk('sessions',()=>{}))return;S._sessDraft=null;S.editSessFollow=false;S._vsf=null;S.editSessionId=null;S.editSessGender=null;S.editSessTypeSizes={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};renderSessions()}
function _on_renderSessions_40(event,el,a0){event.stopPropagation();closeOutSession(a0)}
function _on_renderSessions_41(event,el,a0){event.stopPropagation();showCancelNight(a0)}
function _on_renderSessions_42(event,el,a0){event.stopPropagation();toggleSession(a0,'full')}
function _on_renderSessions_43(event,el,a0){event.stopPropagation();toggleSession(a0,'closed')}
function _on_renderSessions_44(event,el,a0){event.stopPropagation();toggleSession(a0,'open')}
function _on_renderSessions_45(event,el,a0){event.stopPropagation();toggleSession(a0,'closed')}
function _on_ssFbk(event,el,a0){event.stopPropagation();toggleSession(a0,'fbk')}
function _on_renderSessions_46(event,el,a0){event.stopPropagation();toggleSession(a0,'open')}
function _on_renderSessions_47(event,el){_n6rNsOpen('')}
function _on_renderSessions_50(event,el){if(!S.showAddSession){_n6rNsOpen('');return;}if(_sessDraftOn()&&_draftAsk('sessions',()=>{}))return;S._sessDraft=null;S.showAddSession=false;S.editSessionId=null;S._nsTplId=null;renderSessions()} // opens clean every time (SS16)
function _on_renderSessions_51(event,el){S.sessLocFilter=el.value;renderSessions()}
function _on_renderSessions_52(event,el){S.showDeletedSess=!S.showDeletedSess;renderSessions()}
function renderSessions(){
  if(S.staffTab!=='sessions'||!document.getElementById('tab-sessions'))return; // the section is closed: goStaff and every repaint path call this whatever is open
  _n6bPresSet(); // which session's form is open here (enh-staff-1)
  _stLoad('sessions'); // this staffer's filters, sorts and Customize choices, once a load
  _sessDraftInit();if(S._sessDraft&&!_sessDraftOn())S._sessDraft=null; // the form it was typed in is closed (saved, or another opened)
  _ssC=null;_n6rC=null;_n6rLC=null; // each session's numbers, worked out again for this paint
  if(!S.dataLoaded){const _el=document.getElementById('tab-sessions');if(_el)_el.innerHTML=skeletonList(5,true);return;}
  _rpRun('lead',async sid=>{if(!S._n6rRota)await _n6rRotaLoad(true);return _n6rPrintLead(sid);});
  const sessions=allSessions();
  const allBikes=getBikes();
  const types=['Road','Hybrid','Mountain','Kids'];

  
  const nsAssigned=S.newSessAssignedIds;
  const nsTotal=nsAssigned.length;
  function newBikePicker(){
    const queue=getQueue();
    const busyIds=new Set(
      queue.filter(e=>e.status==='active'||e.status==='waiting')
        .flatMap(e=>getAssignedBikeIds(e))
    );
    // a bike booked for service on the new night's day is not offered (20261201155000)
    const nsDay=String(S.newSessDate||'').slice(0,10),nsSvc=new Set();if(nsDay)allBikes.forEach(b=>{if(_bkSvcOn(b.id,nsDay)){busyIds.add(b.id);nsSvc.add(b.id);}});
    const allSelectable=allBikes.filter(b=>!_bkOut(b)&&(!busyIds.has(b.id)||nsAssigned.includes(b.id)));
    const allSelAll=allSelectable.length&&allSelectable.every(b=>nsAssigned.includes(b.id));
    const topBtn=allSelectable.length?`<div class="ss-mb14"><button type="button" class="btn-secondary ss-fs12" data-on-click="${_on("selectAllNewSessAll")}">${allSelAll?t('nsClear'):t('nsSelectAllBikes')}</button></div>`:'';
    return topBtn+types.map(ty=>{
      const typeBikes=allBikes.filter(b=>_bkSlotType(b)===ty&&!_bkOut(b));
      if(!typeBikes.length)return`<div class="ss-nobikes">${typeLabel(ty)}: ${_nBikes(0)}</div>`;
      const selectableTy=typeBikes.filter(b=>!busyIds.has(b.id)||nsAssigned.includes(b.id));
      const allSelTy=selectableTy.length&&selectableTy.every(b=>nsAssigned.includes(b.id));
      return`<div class="ss-mb18">
        <div class="ss-type-head">
          <div class="ss-type">${typeLabel(ty)} (${typeBikes.filter(b=>nsAssigned.includes(b.id)).length} ${t('anOf')} ${typeBikes.length})</div>
          ${selectableTy.length?`<button type="button" class="btn-sm btn-muted ss-type-btn" data-on-click="${_on("selectAllNewSessType",ty)}">${allSelTy?t('nsClear'):t('nsSelectAll')}</button>`:''}
        </div>
        <div class="bike-assign-grid">
          ${typeBikes.map(b=>{
            const sel=nsAssigned.includes(b.id);
            const busy=busyIds.has(b.id)&&!sel;
            const dot=b.status==='available'?'dot-green':b.status==='in-use'?'dot-blue':'dot-red';
            const colorDots=(b.colors||['#0c7a3d']).map((c,ci)=>`<span class="ss-dot"${_swA(b,ci)} data-cssv="${_cssv({'--ss-bg':c})}"></span>`).join('');
            // A bike that can be picked is a real button; one in use on another ride is a plain card, with
            // nothing to press. Its parts are spans either way (a button holds phrasing content only).
            const tag=busy?'div':'button';
            return`<${tag}${busy?'':' type="button"'} class="bike-assign-card${sel?' selected':''}${busy?' busy':''}"
              ${!busy?`aria-pressed="${sel?'true':'false'}" data-on-click="${_on("toggleNewSessBike",b.id)}"`:`title="${t('inUseElse')}"`}>
              <span class="ss-dots">${colorDots}</span>
              <span class="bike-assign-name">${esc(b.name)}</span>
              <span class="ss-meta"><span class="avail-dot ${dot} ss-adot" aria-hidden="true"></span> ${esc(b.size)} &middot; ${b.status==='available'?t('availLabel'):b.status==='in-use'?t('inUseLabel'):t('maintLabel')}</span>
              ${sel?`<span class="bike-assign-check">&#x2713; ${t('assignBikeTitle')}</span>`:''}
              ${busy?`<span class="ss-busy">${t(nsSvc.has(b.id)?'bsvChip':'inUseLabel')}</span>`:''}
            </${tag}>`;
          }).join('')}
        </div>
      </div>`;
    }).join('');
  }
  const addForm=S.showAddSession?`
    <div class="nsf-wrap"><div class="inline-form ss-mb24 nsf" id="sess-add-form">
      <div class="nsf-head"><h2 class="form-title">${t('newSessionTitle')}</h2>
        <div class="ss-form-acts">
          <button type="button" class="btn-secondary" data-on-click="${_on("_on_renderSessions_22",_EV,_EL)}">${t('cancelBtn')}</button>
          <button type="button" class="btn-secondary nsf-pv-btn" aria-haspopup="dialog" data-on-click="${_on('_nsfPvOpen')}">${t('rbPreview')}</button>
          ${(S.n6sPub||'draft')==='draft'?'':`<button type="button" class="btn-secondary" data-on-click="${_on('_nsfDraft')}">${t('nsfDraft')}</button>`}
          <button type="button" class="btn-primary" data-on-click="${_on("addSession")}">${t('createSession')}</button>
        </div></div>
      ${S._nsFilledFrom&&!S._nsTplId?`<div class="ss-hint ss-filled">${esc(t('nsFilledFrom').replace('{0}',shortDate(S._nsFilledFrom)))}</div>`:''}
      ${_nsfGrp('kind',t('nsfKind'),`
      <div class="form-group ss-mb16">
        <label id="ns-kind-lbl">${t('sessEventLabel')}</label>
        <div class="ss-kinds" role="group" aria-labelledby="ns-kind-lbl">
          ${[['jcc','_on_renderSessions_8','evJccName'],['saturday','_on_renderSessions_9','evSatName','community'],['petromin','_on_renderSessions_10','evPetroName'],['swim','_on_renderSessions_11','evSwimName'],['workshop','_on_renderSessions_12','evWorkshopName'],['snd96','_on_renderSessions_13','evSnd96Name'],['event','_on_renderSessions_ev','evEventName'],['runher','_on_renderSessions_rh','evRunHerName'],['defe5k','_on_renderSessions_df','evDefeName'],['rm10k','_on_renderSessions_rm','evBuName'],['yoga','_on_renderSessions_yg','evYogaName'],['farm','_on_renderSessions_fh','evFarmName'],['ktri','_on_renderSessions_kt','evKtriName'],['t100r','_on_renderSessions_t1','evT1Name'],['paint','_on_renderSessions_tp','evPaintName'],['ktbus','_on_renderSessions_kb','evKtbusName'],['wed','_on_renderSessions_wc','evWedName'],['fri','_on_renderSessions_fr','evFriName'],['tyouth','_on_renderSessions_ty','evTyName'],['vlap','_on_renderSessions_vl','evVlapName'],['arena','_on_renderSessions_ah','evArenaName'],...(S._storeReady?[['testride','_on_renderSessions_tr','evTestName']]:[])].map(([c,h,k,v])=>{const on=(S.newSessEvent||'jcc')===(v||c);return`<button class="toggle-btn ev-pick ev-${c}${on?' active':''}" aria-pressed="${on}" data-on-click="${_on(h,_EV,_EL)}">${t(k)}</button>`;}).join('')}
        </div>
        ${_nsComm()&&S.newSessEvent!=='testride'?`<div class="ss-hint">${S.newSessEvent==='petromin'?t('sessEventPaidHint'):S.newSessEvent==='workshop'?t('sessEventOpenHint'):S.newSessEvent==='snd96'?t('sessEventSndHint'):S.newSessEvent==='event'?t('sessEventEventHint'):S.newSessEvent==='runher'?t('sessEventRunHint'):S.newSessEvent==='defe5k'?t('sessEventDefeHint'):S.newSessEvent==='rm10k'?t('sessEventBuHint'):S.newSessEvent==='yoga'?t('sessEventYogaHint'):S.newSessEvent==='farm'?t('sessEventFarmHint'):S.newSessEvent==='ktri'?t('sessEventKtriHint'):S.newSessEvent==='t100r'?t('sessEventT1Hint'):S.newSessEvent==='paint'?t('sessEventPaintHint'):S.newSessEvent==='ktbus'?t('sessEventKtbusHint'):S.newSessEvent==='wed'?t('sessEventWedHint'):S.newSessEvent==='fri'?t('sessEventFriHint'):S.newSessEvent==='tyouth'?t('sessEventTyHint'):S.newSessEvent==='vlap'?t('sessEventVlHint'):S.newSessEvent==='arena'?t('sessEventArHint'):t('sessEventCommHint')}</div>`:''}
      </div>
      ${_nsTplHtml()}
      `)}
      <div class="form-row nsf-main">
        <div class="form-group">
          <label for="ns-date">${t('dateLabel')}</label>
          <input type="date" id="ns-date" value="${esc(S.newSessDate)}" min="${todayStr()}"
            data-on-input="${_on("_on_renderSessions_1",_EV,_EL)}" class="ss-mw240">
        </div>
        ${_nsTwoTimes()?`
        <div class="form-group">
          <label for="ns-start">${S.newSessEvent==='farm'?t('fhArrive'):_kindHas(S.newSessEvent,'gathering')?t('sessGatherTime'):t('sessStartTime')}</label>
          <input type="time" id="ns-start" value="${S.newSessStartTime||'06:30'}" data-on-input="${_on("_on_renderSessions_3",_EV,_EL)}" class="ss-time2">${_ssIftarHtml('ns')}
        </div>
        <div class="form-group">
          <label for="ns-end">${S.newSessEvent==='farm'?t('fhDinner'):_kindHas(S.newSessEvent,'gathering')?t('sessStartTime'):t('sessEndTime')}</label>
          <input type="time" id="ns-end" value="${S.newSessEndTime||(S.newSessT1?'':'07:00')}" data-on-input="${_on("_on_renderSessions_4",_EV,_EL)}" class="ss-time2">${S.newSessEvent!=='farm'&&_kindHas(S.newSessEvent,'gathering')?_ssIftarHtml('ns',1):''}
        </div>`:`
        <div class="form-group">
          <label for="ns-start">${t('timeLabel')}</label>
          <div class="ss-times">
            <input type="time" id="ns-start" value="${S.newSessStartTime||'21:00'}" data-on-input="${_on("_on_renderSessions_5",_EV,_EL)}" class="ss-time">
            <span class="ss-dash">-</span>
            <input aria-label="${esc(t('sessEndTime'))}" type="time" id="ns-end" value="${S.newSessEndTime||(S.newSessT1?'':'23:00')}" data-on-input="${_on("_on_renderSessions_6",_EV,_EL)}" class="ss-time">
          </div>${_ssIftarHtml('ns')}
        </div>`}
        ${_nsSeats()?`
      <div class="form-group ss-mb16">
        <label for="ns-spots">${t('sessSpotsLabel')}</label>
        <input type="text" data-num inputmode="numeric" id="ns-spots" min="1" max="500" value="${esc(String(S.newSessSpots||(S.newSessEvent==='vlap'?500:S.newSessEvent==='arena'?100:S.newSessEvent==='defe5k'?300:S.newSessEvent==='rm10k'?200:S.newSessEvent==='yoga'?15:S.newSessEvent==='farm'?60:S.newSessEvent==='ktri'?50:S.newSessEvent==='t100r'?500:S.newSessEvent==='paint'?20:S.newSessEvent==='wed'||S.newSessEvent==='fri'||S.newSessEvent==='ktbus'?WC_SPOTS:S.newSessEvent==='runher'?80:20)))}" data-on-input="${_on("_on_renderSessions_15",_EV,_EL)}" class="ss-mw140">
      </div>`:S.newSessMode==='total'?`
        <div class="form-group ss-mb16">
          <label for="ns-total">${t('totalBikesSession')}</label>
          <input type="text" data-num inputmode="numeric" id="ns-total" min="1" max="500" value="${esc(String(S.newSessTotal||10))}" data-on-input="${_on("_on_renderSessions_21",_EV,_EL)}" class="ss-mw140">
        </div>`:`
        <div class="form-group ss-mb16"><span class="nsf-lbl" id="nsf-cnt-l">${t('totalBikesSession')}</span>
          <button type="button" class="btn-secondary nsf-cnt" id="nsf-cnt" aria-labelledby="nsf-cnt-l nsf-cnt" data-on-click="${_on('_nsfShow','bikes')}">${esc(_nBikes(_nsfBikes()))}</button></div>`}
      ${(S.newSessEvent==='petromin'||S.newSessEvent==='swim'||S.newSessEvent==='workshop'||S.newSessEvent==='snd96'||S.newSessEvent==='event'||S.newSessEvent==='runher'||S.newSessEvent==='vlap'||S.newSessEvent==='arena'||S.newSessEvent==='defe5k'||S.newSessEvent==='rm10k'||S.newSessEvent==='yoga'||S.newSessEvent==='farm'||S.newSessEvent==='ktri'||S.newSessEvent==='t100r'||S.newSessEvent==='paint'||S.newSessEvent==='wed'||S.newSessEvent==='fri'||S.newSessEvent==='tyouth')?`
      <div class="form-group ss-mb16">
        <label for="ns-title">${t(_kindHas(S.newSessEvent,'bike')||S.newSessEvent==='fri'?'sessRideNameLabel':'sessSessNameLabel')} &nbsp;<span class="label-hint">${t(_kindHas(S.newSessEvent,'bike')||S.newSessEvent==='fri'?'sessRideNameHint':'sessSessNameHint')}</span></label>
        <input type="text" id="ns-title" maxlength="60" value="${esc(S.newSessTitle||(S.newSessEvent==='swim'?t('evSwimName'):S.newSessEvent==='workshop'?t('evWorkshopName'):S.newSessEvent==='snd96'?t('evSnd96Name'):S.newSessEvent==='event'?t('evEventName'):S.newSessEvent==='runher'?t('evRunHerName'):S.newSessEvent==='defe5k'?t('evDefeName'):S.newSessEvent==='rm10k'?t('evBuName'):S.newSessEvent==='yoga'?t('evYogaName'):S.newSessEvent==='farm'?t('evFarmName'):S.newSessEvent==='ktri'?t('evKtriName'):S.newSessEvent==='t100r'?t('evT1Name'):S.newSessEvent==='paint'?t('evPaintName'):S.newSessEvent==='wed'?t('evWedName'):S.newSessEvent==='fri'?t('evFriName'):S.newSessEvent==='tyouth'?t('evTyName'):S.newSessEvent==='vlap'?t('evVlapName'):S.newSessEvent==='arena'?t('evArenaName'):t('evPetroName')))}" data-on-input="${_on("_on_renderSessions_14",_EV,_EL)}" class="ss-mw340">
      </div>`:''}
      </div>
      ${_nsfGrp('rep',t('nsfRep'),`
      <div class="form-row ss-mb16">
        <div class="form-group">
          <label for="ns-repeat">${t('repeatWeeksLabel')} &nbsp;<span class="label-hint">${t('repeatWeeksHint')}</span></label>
          <select id="ns-repeat" class="ss-mw240" data-on-change="${_on("_on_renderSessions_2",_EV,_EL)}">
            <option value="1"${(S.newSessRepeat||'1')==='1'?' selected':''}>${(S.newSessDays||[]).length?t('repeatOneWeekOpt'):t('repeatOnceOpt')}</option>
            ${[2,3,4,6,8,12].map(n=>`<option value="${n}"${String(S.newSessRepeat)===String(n)?' selected':''}>${_tnk('repeatWeeksOpt',n).replace('{0}',n)}</option>`).join('')}
          </select>
        </div>
      </div>
      ${_nsDaysHtml()}
      ${_n6sRepHtml()}
      `)}
      ${_nsfGrp('see',t('nsfSee'),`
      ${_n6sPubHtml()}
      ${(S.newSessEvent==='petromin'||S.newSessEvent==='swim'||S.newSessEvent==='workshop'||S.newSessEvent==='snd96'||S.newSessEvent==='event'||S.newSessEvent==='runher'||S.newSessEvent==='vlap'||S.newSessEvent==='arena'||S.newSessEvent==='defe5k'||S.newSessEvent==='rm10k'||S.newSessEvent==='yoga'||S.newSessEvent==='farm'||S.newSessEvent==='ktri'||S.newSessEvent==='t100r'||S.newSessEvent==='paint'||S.newSessEvent==='wed'||S.newSessEvent==='fri'||S.newSessEvent==='tyouth')?_titleArHtml(false,S.newSessTitleAr):''}
      ${SG_KINDS.includes(_nsKind())?_sgPickHtml(S.newSessGender,false)+_ptField('newSessPt',S.newSessGender):''}
      <div class="form-group ss-mb16">
        <label for="ns-desc">${t('sessDescLabel')} <span class="label-hint">${t(S.newSessEvent==='event'?'sessDescHint':'sessDescHintDate')}</span></label>
        <textarea id="ns-desc" rows="3" maxlength="2000" data-on-input="${_on("_on_renderSessions_evd",_EV,_EL)}" class="ss-desc">${esc(S.newSessDesc||'')}</textarea>
      </div>
      ${(S.newSessEvent==='vlap'||S.newSessEvent==='arena'||S.newSessEvent==='paint')?`
      <div class="form-row">
        <div class="form-group ss-f180"><label for="ns-price">${t('sessPriceLabel')} <span class="label-hint">${t(S.newSessEvent==='arena'?'arPerAthlete':S.newSessEvent==='paint'?'tpPerPerson':'vlPerAthlete')}</span></label>
          <input type="text" data-num id="ns-price" inputmode="decimal" min="0" max="5000" step="0.5" value="${esc(String(S.newSessPrice??(S.newSessEvent==='arena'?'140':S.newSessEvent==='paint'?'130':'150')))}" data-on-input="${_on("_on_renderSessions_evp",_EV,_EL)}"></div>
      </div>`:''}
      ${S.newSessEvent==='event'?`
      ${S._nsDone?`<div class="form-group ss-mb16"><label for="ns-city">${t('ibgCity')}</label><select id="ns-city" data-on-change="${_on('_nsCitySet',_P('value'))}"><option value="">-</option>${[['Jeddah','smCityJed'],['Riyadh','smCityRiy']].map(([v,k])=>`<option value="${v}"${S.newSessLocation===v?' selected':''}>${esc(t(k))}</option>`).join('')}</select></div>`:''}
      <div class="form-row">
        <div class="form-group ss-f180"><label for="ns-price">${t('sessPriceLabel')} <span class="label-hint">${t('sessPriceHint')}</span></label>
          <input type="text" data-num id="ns-price" inputmode="decimal" min="0" max="5000" step="0.5" value="${esc(String(S.newSessPrice??''))}" data-on-input="${_on("_on_renderSessions_evp",_EV,_EL)}"></div>
        <div class="form-group"><label>${t('sessWhoLabel')}</label>
          <div class="toggle-group" role="group" aria-label="${esc(t('sessWhoLabel'))}">
            <button type="button" class="toggle-btn${S.newSessOpenAll!==false?' active':''}" aria-pressed="${S.newSessOpenAll!==false}" data-on-click="${_on("_nsWho",true)}">${t('sessWhoAll')}</button>
            <button type="button" class="toggle-btn${S.newSessOpenAll===false?' active':''}" aria-pressed="${S.newSessOpenAll===false}" data-on-click="${_on("_nsWho",false)}">${t('sessWhoMembers')}</button>
          </div></div>
      </div>`:''}
      ${_kindHas(_nsKind(),'bike')&&_nsKind()!=='saturday'&&_nsKind()!=='wed'?_rideKmField('newSessKm'):_nsKind()==='fri'?(S.newSessOne?_rideKmField('newSessKm'):_rgKmFields('newSessKm',FRI_GROUPS))+_friOneField('newSessOne',!!S.newSessOne):''}
      ${_lvlFields('newSessLvl',_nsLvlGroups())}
      ${_moreFields('newSessMore',_nsKind())}
      ${_nsKind()==='petromin'?_pmInvField('newSessInv'):''}
      ${_nsRouteHtml()}
      ${S.newSessEvent==='community'?_rgKmFields('newSessKm'):''}
      ${S.newSessEvent==='ktbus'?_ktbTbaSwitch('new'):''}
      ${_featSessSwitch('new',_nsFeatOk(),_nsComm()&&_evMatch({event_kind:'community',ride_kind:_nsKind()},'community'))}
      ${_fewSessSwitch('new')}
      ${_mfSessSwitch('new',_mfOkNew())}
      `)}
      ${_nsSeats()?'':_nsfGrp('bikes',t('tabBikes'),`
      <div class="ss-modes">
        <button class="toggle-btn${S.newSessMode==='total'?' active':''}" aria-pressed="${(S.newSessMode==='total')?'true':'false'}" data-on-click="${_on("_on_renderSessions_17",_EV,_EL)}">${t('sessModeTotal')}</button>
        <button class="toggle-btn${S.newSessMode==='counts'?' active':''}" aria-pressed="${(S.newSessMode==='counts')?'true':'false'}" data-on-click="${_on("_on_renderSessions_18",_EV,_EL)}">${t('sessModeCounts')}</button>
        <button class="toggle-btn${S.newSessMode==='fleet'?' active':''}" aria-pressed="${(S.newSessMode==='fleet')?'true':'false'}" data-on-click="${_on("_on_renderSessions_19",_EV,_EL)}">${t('sessModeFleet')}</button>
      </div>
      <label class="ss-fleet-lbl">
        ${t('bikeFleetComp')}
      </label>
      ${S.newSessMode==='counts'?`
        <div class="ss-counts-wrap">
          <table class="ss-counts">
            <thead><tr>
              <th class="ss-th-s">${t('bikeTypeLabel')}</th>
              ${BIKE_SIZES.map(sz=>`<th class="ss-th-c">${sz}</th>`).join('')}
              <th class="ss-th-c">${t('totalStat')}</th>
            </tr></thead>
            <tbody>${types.map(ty=>{
              if(!S.newSessTypeSizes)S.newSessTypeSizes={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};
              const rowTot=BIKE_SIZES.reduce((s,sz)=>s+(S.newSessTypeSizes[ty]?.[sz]||0),0);
              return`<tr class="ss-bt1">
                <td class="ss-type-td">${typeLabel(ty)}</td>
                ${BIKE_SIZES.map(sz=>`<td class="ss-cnt-td">
                  <input aria-label="${esc(typeLabel(ty)+' '+sz)}" type="text" data-num inputmode="numeric" min="0" max="99" value="${S.newSessTypeSizes[ty]?.[sz]||0}"
                    class="ss-cnt-in"
                    data-on-input="${_on("_on_renderSessions_20",_EV,_EL,ty,sz)}">
                </td>`).join('')}
                <td class="ss-rtot ${rowTot>0?'ss-c-green':'ss-c-muted'}">${rowTot}</td>
              </tr>`;
            }).join('')}</tbody>
            <tfoot><tr class="ss-bt2">
              <td colspan="${BIKE_SIZES.length+1}" class="ss-tf-lbl">${t('totalBikesSession')}</td>
              <td class="ss-tf-tot">${types.reduce((sum,ty)=>sum+BIKE_SIZES.reduce((s,sz)=>s+(S.newSessTypeSizes?.[ty]?.[sz]||0),0),0)}</td>
            </tr></tfoot>
          </table>
        </div>`:S.newSessMode==='total'?`
        ${_kindHas(_nsKind(),'bike')?_tcapHtml('ns',null):''}`:newBikePicker()}
      `)}
      ${_nsfGrp('place',t('jvPlace'),`
      ${_plField('ns')}
      ${_nsSeats()?`
      <div class="form-row">
        ${S.newSessPlace?'':`<div class="form-group"><label for="ns-map">${t('sessMapLabel')}</label>
          <input type="url" id="ns-map" inputmode="url" value="${esc(S.newSessMapUrl||'')}" placeholder="${esc(t('sessMapPh'))}" data-on-input="${_on("_on_renderSessions_16",_EV,_EL)}"></div>`}
        ${_kindHasBf(S.newSessEvent)?_bfPickerHtml('newSessBfSel','newSessBfName','newSessBfUrl','renderSessions'):''}
      </div>${_kindHasBf(S.newSessEvent)?_revealFieldHtml('ns')+_bfMemFieldHtml('ns')+(_nsKind()==='saturday'?_bfrFieldHtml('ns'):''):''}${_nsKind()==='saturday'?_ciwFieldHtml('ns'):''}`:''}
      ${_nsTwoTimes()?'':`<div class="form-row">
        <div class="form-group">
          <label for="ns-collect">${t('sessCollectTime')} <span class="label-hint">${t('sessCollectHint')}</span></label>
          <input type="time" id="ns-collect" value="${esc(S.newSessCollect||_collectAuto(S.newSessStartTime||'21:00',S.newSessEvent==='petromin'))}" data-on-input="${_on("_on_renderSessions_7",_EV,_EL)}" class="ss-collect">
        </div>
      </div>`}
      `)}
      ${_nsfGrp('wl',t('waitlistLabel'),`
      ${_wlCapFieldHtml('ns')}
      ${_nsTwoTimes()?'':`<div class="form-row">
        <div class="form-group">
          <label for="ns-wlcollect">${t('sessWlCollectTime')} <span class="label-hint">${t('sessWlCollectHint')}</span></label>
          <input type="time" id="ns-wlcollect" value="${esc(S.newSessWlCollect!=null?S.newSessWlCollect:_wlCollectAuto(S.newSessStartTime||'21:00',_nsKind()))}" data-on-input="${_on("_on_renderSessions_nwlc",_EV,_EL)}" class="ss-collect">
        </div>
      </div>`}
      `)}
      ${_nsfGrp('ext',t('nsfExt'),`
      ${(()=>{
        if(_nsSeats())return''; // a complimentary ride sells nothing - no add-ons
        const items=(S.inventory||[]).filter(it=>(Number(it.qty)||0)>0);
        if(!items.length)return'';
        return _sessAddonsFoldHtml(items,S.newSessAddons,'_toggleNewSessAddon','new');
      })()}
      ${_lkSessSwitch('new',S.newSessEvent==='jcc'||S.newSessEvent==='petromin')}
      ${_bupSessSwitch('new',_nsKind())}
      ${_hostSessField('new')}
      <div class="form-group ss-mt18" id="vsf-host"></div>
      `)}
      ${_wtrGrp('new','')}
    </div>${_nsfAside()}</div>`:'';

  
  const editSess=S.editSessionId?_sessDisp(S.editSessionId):null;
  const esAssigned=S.editSessAssignedIds;
  const esTotal=esAssigned.length;

  function bikePicker(){
    const currentSessId=editSess?editSess.id:null;
    const queue=getQueue();
    
    const busyIds=new Set(
      queue.filter(e=>e.sessionId!==currentSessId&&(e.status==='active'||e.status==='waiting'))
        .flatMap(e=>getAssignedBikeIds(e))
    );
    const esSvc=new Set(editSess?allBikes.filter(b=>_bkSvcOn(b.id,_ssDay(editSess))).map(b=>b.id):[]); // booked for service that day (20261201155000)
    esSvc.forEach(id=>busyIds.add(id));
    return types.map(ty=>{
      const typeBikes=allBikes.filter(b=>_bkSlotType(b)===ty&&!_bkOut(b));
      if(!typeBikes.length)return`<div class="ss-nobikes">${typeLabel(ty)}: ${_nBikes(0)}</div>`;
      return`<div class="ss-mb18">
        <div class="ss-type-mb">${typeLabel(ty)} (${typeBikes.filter(b=>esAssigned.includes(b.id)).length} ${t('anOf')} ${typeBikes.length})</div>
        <div class="bike-assign-grid">
          ${typeBikes.map(b=>{
            const sel=esAssigned.includes(b.id);
            const busy=busyIds.has(b.id)&&!sel;
            const dot=b.status==='available'?'dot-green':b.status==='in-use'?'dot-blue':'dot-red';
            const colorDots=(b.colors||['#0c7a3d']).map((c,ci)=>`<span class="ss-dot"${_swA(b,ci)} data-cssv="${_cssv({'--ss-bg':c})}"></span>`).join('');
            const tag=busy?'div':'button'; // a real button unless it is in use on another ride (as above)
            return`<${tag}${busy?'':' type="button"'} class="bike-assign-card${sel?' selected':''}${busy?' busy':''}"
              ${!busy?`aria-pressed="${sel?'true':'false'}" data-on-click="${_on("toggleAssignBike",b.id)}"`:`title="${t('inUseElse')}"`}>
              <span class="ss-dots">${colorDots}</span>
              <span class="bike-assign-name">${esc(b.name)}</span>
              <span class="ss-meta"><span class="avail-dot ${dot} ss-adot" aria-hidden="true"></span> ${esc(b.size)} &middot; ${b.status==='available'?t('availLabel'):b.status==='in-use'?t('inUseLabel'):t('maintLabel')}</span>
              ${sel?`<span class="bike-assign-check">✓ ${t('assignBikeTitle')}</span>`:''}
              ${busy?`<span class="ss-busy">${t(esSvc.has(b.id)?'bsvChip':'inUseLabel')}</span>`:''}
            </${tag}>`;
          }).join('')}
        </div>
      </div>`;
    }).join('');
  }

  const editForm=editSess?`
    <div class="inline-form ss-edit" id="sess-edit-form">
      <h2 class="form-title ss-c-green">${t('editSessionTitle')}: ${shortDate(editSess.session_date||editSess.id)} ${_sgChip(editSess)} ${_auditBtn('sessions',editSess.id,shortDate(editSess.session_date||editSess.id))} ${_edPres('s:'+editSess.id)}</h2>
      <div class="form-row ss-mb20">
        <div class="form-group">
          <label for="es-date">${t('dateLabel')}</label>
          <input type="date" id="es-date" value="${esc(S.editSessDate)}"
            data-on-input="${_on("_on_renderSessions_23",_EV,_EL)}" class="ss-mw240">
          <div class="ss-datewarn">${t('dateWarning')}</div>
        </div>
        <div class="form-group">
          <label>${t('colStatus')}</label>
          <div class="toggle-group ss-mt4">
            ${['closed','open','full','fbk'].map(st=>`<button class="toggle-btn${S.editSessStatus===st?' active':''}" aria-pressed="${(S.editSessStatus===st)?'true':'false'}"
              data-on-click="${_on("_on_renderSessions_24",_EV,_EL,st)}">${t(st==='fbk'?'ssFbkLbl':SESS_STATUS_KEY[st])}</button>`).join('')}
          </div>
        </div>
        ${_twoTimesSess(editSess)?`
        <div class="form-group">
          <label for="es-start">${_isFarm(editSess)?t('fhArrive'):_rideKind(editSess)==='vlap'?t('vlDoorsShort'):_gathers(editSess)?t('sessGatherTime'):t('sessStartTime')}</label>
          <input type="time" id="es-start" value="${esc(S.editSessStartTime||'06:30')}" data-on-input="${_on("_on_renderSessions_25",_EV,_EL)}" class="ss-time2">${_ssIftarHtml('es')}
        </div>
        <div class="form-group">
          <label for="es-end">${_isFarm(editSess)?t('fhDinner'):_rideKind(editSess)==='vlap'?t('vlHeatShort'):_gathers(editSess)?t('sessStartTime'):t('sessEndTime')}${_esOneTime(editSess)?` <span class="label-hint">${t('optionalLabel')}</span>`:''}</label>
          <input type="time" id="es-end" value="${esc(S.editSessEndTime)}" data-on-input="${_on("_on_renderSessions_26",_EV,_EL)}" class="ss-time2">${!_isFarm(editSess)&&_gathers(editSess)?_ssIftarHtml('es',1):''}
        </div>
        ${_rideKind(editSess)==='snd96'||S.editSessPlace?'':`<div class="form-group"><label for="es-map">${t('sessMapLabel')}</label>
          <input type="url" id="es-map" inputmode="url" value="${esc(S.editSessMapUrl||'')}" placeholder="${esc(t('sessMapPh'))}" data-on-input="${_on("_on_renderSessions_27",_EV,_EL)}"></div>`}
        ${_hasBreakfast(editSess)?_bfPickerHtml('editSessBfSel','editSessBfName','editSessBfUrl','renderSessions',editSess.breakfast_name||'')+_revealFieldHtml('es')+_bfMemFieldHtml('es')+(_rideKind(editSess)==='saturday'?_bfrFieldHtml('es'):''):''}
        ${_rideKind(editSess)==='saturday'?_ciwFieldHtml('es'):''}
        ${''}`:`
        <div class="form-group">
          <label for="es-start">${t('timeLabel')}</label>
          <div class="ss-times">
            <input type="time" id="es-start" value="${esc(S.editSessStartTime||'21:00')}" data-on-input="${_on("_on_renderSessions_28",_EV,_EL)}" class="ss-time">
            <span class="ss-dash">-</span>
            <input aria-label="${esc(t('sessEndTime'))}" type="time" id="es-end" value="${esc(S.editSessEndTime)}" data-on-input="${_on("_on_renderSessions_29",_EV,_EL)}" class="ss-time">
          </div>${_ssIftarHtml('es')}
        </div>
        <div class="form-group">
          <label for="es-collect">${t('sessCollectTime')} <span class="label-hint">${t('sessCollectHint')}</span></label>
          <input type="time" id="es-collect" value="${esc(S.editSessCollect||_collectAuto(S.editSessStartTime||'21:00'))}" data-on-input="${_on("_on_renderSessions_30",_EV,_EL)}" class="ss-collect">
        </div>
        <div class="form-group">
          <label for="es-wlcollect">${t('sessWlCollectTime')} <span class="label-hint">${t('sessWlCollectHint')}</span></label>
          <input type="time" id="es-wlcollect" value="${esc(S.editSessWlCollect!=null?S.editSessWlCollect:_wlCollectAuto(S.editSessStartTime||'21:00',_rideKind(editSess)))}" data-on-input="${_on("_on_renderSessions_ewlc",_EV,_EL)}" class="ss-collect">
        </div>`}
      </div>
      ${_plField('es')}${S.editSessPlace?'':_esMeetHtml(editSess)}${_esRsHtml(editSess)}
      ${_nsRouteHtml(true,editSess)}
      ${_kindHas(_rideKind(editSess),'ownTitle')?`
      <div class="form-group ss-mb16">
        <label for="es-title">${t(_needsBike(editSess)?'sessRideNameLabel':'sessSessNameLabel')} &nbsp;<span class="label-hint">${t(_needsBike(editSess)?'sessRideNameHint':'sessSessNameHint')}</span></label>
        <input type="text" id="es-title" maxlength="60" value="${esc(_stockEvName(S.editSessTitle)?'':(S.editSessTitle||''))}" placeholder="${esc(_evName({...editSess,title:null,title_ar:null}))}" data-on-input="${_on("_on_renderSessions_31",_EV,_EL)}" class="ss-mw340">
      </div>${_titleArHtml(true,S.editSessTitleAr)}`:''}
      ${(SG_KINDS.includes(_rideKind(editSess))||_sessGender(editSess))?_sgPickHtml(S.editSessGender==null?_sessGender(editSess):S.editSessGender,true)+_ptField('editSessPt',S.editSessGender==null?_sessGender(editSess):S.editSessGender):''}
      ${_rideKind(editSess)==='event'?`
      <div class="form-row ss-mb16">
        <div class="form-group ss-f180"><label for="es-price">${t('sessPriceLabel')} <span class="label-hint">${t('sessPriceHint')}</span></label>
          <input type="text" data-num id="es-price" inputmode="decimal" min="0" max="5000" step="0.5" value="${esc(String(S.editSessPrice??''))}" data-on-input="${_on("_on_renderSessions_esp",_EV,_EL)}"></div>
        <div class="form-group"><label>${t('sessWhoLabel')}</label>
          <div class="toggle-group" role="group" aria-label="${esc(t('sessWhoLabel'))}">
            <button type="button" class="toggle-btn${S.editSessOpenAll?' active':''}" aria-pressed="${!!S.editSessOpenAll}" data-on-click="${_on("_esWho",true)}">${t('sessWhoAll')}</button>
            <button type="button" class="toggle-btn${S.editSessOpenAll?'':' active'}" aria-pressed="${!S.editSessOpenAll}" data-on-click="${_on("_esWho",false)}">${t('sessWhoMembers')}</button>
          </div></div>
      </div>`:(_isRace(editSess)||_rideKind(editSess)==='paint'||_rideKind(editSess)==='alula')?`
      <div class="form-row ss-mb16">
        <div class="form-group ss-f180"><label for="es-price">${t('sessPriceLabel')} <span class="label-hint">${t(_rideKind(editSess)==='arena'?'arPerAthlete':_rideKind(editSess)==='paint'||_rideKind(editSess)==='alula'?'tpPerPerson':'vlPerAthlete')}</span></label>
          <input type="text" data-num id="es-price" inputmode="decimal" min="0" max="5000" step="0.5" value="${esc(String(S.editSessPrice??''))}" data-on-input="${_on("_on_renderSessions_esp",_EV,_EL)}"></div>
      </div>`:''}
      <div class="form-group ss-mb16">
        <label for="es-desc">${t('sessDescLabel')} <span class="label-hint">${t(_rideKind(editSess)==='event'?'sessDescHint':'sessDescHintDate')}</span></label>
        <textarea id="es-desc" rows="3" maxlength="2000" data-on-input="${_on("_on_renderSessions_esd",_EV,_EL)}" class="ss-desc">${esc(S.editSessDesc||'')}</textarea>
      </div>
      ${_editSeats(editSess)?`
      <div class="form-group ss-mb16">
        <label for="es-spots">${t('sessSpotsLabel')}</label>
        <input type="text" data-num inputmode="numeric" id="es-spots" min="1" max="${_isBlood(editSess)?100000:500}" value="${esc(String(S.editSessSpots||editSess.spots||editSess.capacity||20))}" data-on-input="${_on("_on_renderSessions_32",_EV,_EL)}" class="ss-mw140">
      </div>${(_isApprovalRide(editSess)&&_needsBike(editSess)&&editSess.member_cap!==undefined)?`
      <div class="form-group ss-mb16">
        <label for="es-mcap">${t('mcapLabel')} <span class="label-hint">${t('mcapHint')}</span></label>
        <input type="text" data-num inputmode="numeric" id="es-mcap" min="0" max="10000" value="${esc(String(S.editSessMcap??''))}" data-on-input="${_on("_on_renderSessions_mcap",_EV,_EL)}" class="ss-mw140">
      </div>`:''}${_esGrp(editSess)?_rgKmFields('editSessKm',_rgList(editSess)):''}`:`
      <div class="ss-modes">
        <button class="toggle-btn${S.editSessMode==='total'?' active':''}" aria-pressed="${(S.editSessMode==='total')?'true':'false'}" data-on-click="${_on("_on_renderSessions_33",_EV,_EL)}">${t('sessModeTotal')}</button>
        <button class="toggle-btn${S.editSessMode==='counts'?' active':''}" aria-pressed="${(S.editSessMode==='counts')?'true':'false'}" data-on-click="${_on("_on_renderSessions_34",_EV,_EL)}">${t('sessModeCounts')}</button>
        <button class="toggle-btn${S.editSessMode==='fleet'?' active':''}" aria-pressed="${(S.editSessMode==='fleet')?'true':'false'}" data-on-click="${_on("_on_renderSessions_35",_EV,_EL)}">${t('sessModeFleet')}</button>
      </div>
      <label class="ss-fleet-lbl">
        ${t('bikeFleetComp')}${S.editSessMode==='fleet'?` &nbsp;·&nbsp; <span class="ss-c-green"><bdi>${_nBikes(esTotal)}</bdi> ${t('assignBikeTitle').toLowerCase()}</span>`:''}
      </label>`}
      ${_editSeats(editSess)?'':S.editSessMode==='counts'?`
        <div class="ss-counts-wrap">
          <table class="ss-counts">
            <thead><tr>
              <th class="ss-th-s">${t('bikeTypeLabel')}</th>
              ${BIKE_SIZES.map(sz=>`<th class="ss-th-c">${sz}</th>`).join('')}
              <th class="ss-th-c">${t('totalStat')}</th>
            </tr></thead>
            <tbody>${['Road','Hybrid','Mountain','Kids'].map(ty=>{
              if(!S.editSessTypeSizes)S.editSessTypeSizes={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};
              const rowTot=BIKE_SIZES.reduce((s,sz)=>s+(S.editSessTypeSizes[ty]?.[sz]||0),0);
              return`<tr class="ss-bt1">
                <td class="ss-type-td">${typeLabel(ty)}</td>
                ${BIKE_SIZES.map(sz=>`<td class="ss-cnt-td">
                  <input aria-label="${esc(typeLabel(ty)+' '+sz)}" type="text" data-num inputmode="numeric" min="0" max="99" value="${S.editSessTypeSizes[ty]?.[sz]||0}"
                    class="ss-cnt-in"
                    data-on-input="${_on("_on_renderSessions_36",_EV,_EL,ty,sz)}">
                </td>`).join('')}
                <td class="ss-rtot ${rowTot>0?'ss-c-green':'ss-c-muted'}">${rowTot}</td>
              </tr>`;
            }).join('')}</tbody>
            <tfoot><tr class="ss-bt2">
              <td colspan="${BIKE_SIZES.length+1}" class="ss-tf-lbl">${t('totalBikesSession')}</td>
              <td class="ss-tf-tot">${['Road','Hybrid','Mountain','Kids'].reduce((sum,ty)=>sum+BIKE_SIZES.reduce((s,sz)=>s+(S.editSessTypeSizes?.[ty]?.[sz]||0),0),0)}</td>
            </tr></tfoot>
          </table>
        </div>`:S.editSessMode==='total'?`
        <div class="form-group ss-mb16">
          <label for="es-total">${t('totalBikesSession')}</label>
          <input type="text" data-num inputmode="numeric" id="es-total" min="1" max="500" value="${esc(String(S.editSessTotal||10))}" data-on-input="${_on("_on_renderSessions_37",_EV,_EL)}" class="ss-mw140">
        </div>${_needsBike(editSess)?_tcapHtml('es',editSess):''}`:bikePicker()}
      ${_wlCapFieldHtml('es')}
      ${(_needsBike(editSess)||_isFri(editSess))&&!_esGrp(editSess)&&!_isWed(editSess)?_rideKmField('editSessKm'):''}
      ${_isFri(editSess)?_friOneField('editSessOne',!_esGrp(editSess)):''}
      ${_lvlFields('editSessLvl',_esGrp(editSess)?_rgList(editSess):['all'])}
      ${_moreFields('editSessMore',_rideKind(editSess))}
      ${_rideKind(editSess)==='petromin'?_pmInvField('editSessInv'):''}
      ${(()=>{
        if(_isFreeRide(editSess))return''; // a complimentary ride sells nothing - no add-ons
        const items=(S.inventory||[]).filter(it=>(Number(it.qty)||0)>0);
        if(!items.length)return'';
        return _sessAddonsFoldHtml(items,S.editSessAddons,'_toggleEditSessAddon','edit');
      })()}
      ${_lkSessSwitch('edit',!_isFreeRide(editSess)&&['jcc','petromin'].includes(_rideKind(editSess)))}
      ${_featSessSwitch('edit',_featOk(editSess),_evMatch(editSess,'community'))}
      ${_isKtbus(editSess)?_ktbTbaSwitch('edit')+(_ktbVeh(editSess)==='bus'?_ktbDocsStaffHtml(editSess.id):''):''}${_fewSessSwitch('edit')}
      ${_mfSessSwitch('edit',_mfOk(_esMfSess(editSess)))}
      ${_bupSessSwitch('edit',_rideKind(editSess))}
      ${_hostSessField('edit')}
      ${_isCommunity(editSess)?`<div class="form-group ss-mt18"><label for="es-ig">${t('socInstagram')}</label><input type="text" id="es-ig" maxlength="60" dir="ltr" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="${esc(t('socPh'))}" value="${esc(S.editSessIg||'')}" data-on-input="${_on("_esIgIn",_P("value"))}" class="ss-mw340"></div>`:''}
      <div class="form-group ss-mt18" id="vsf-host"></div>
      ${_wtrGrp('edit',editSess.id)}
      ${_n6sFollowHtml(editSess)}
      <div class="ss-form-acts">
        <button class="btn-secondary" data-on-click="${_on("_on_renderSessions_38",_EV,_EL)}">${t('cancelBtn')}</button>
        <button class="btn-primary" data-on-click="${_on("saveSessionEdit")}">${t('saveSessionBtn')}</button>
      </div>
    </div>`:'';



  const _live=sessions.filter(s=>s.status!=='deleted'),_today=todayStr();
  let sessList=_live.filter(s=>_ssInRange(s,S.sessRange||'all',_today)&&_ssMatch(s,S.sessQ));
  // The simple phone view hides the Filters panel (styles.css SIMPLE PHONE VIEW): its filters are not applied there, or one
  // left on in the full view (or brought back from the account's preferences) hid sessions with nothing on screen to say so
  // or clear it (bug hunt 2026-11-18). The date pills and the search are on screen, so they still apply; S keeps the rest.
  const _sq=_simpleOn();
  if(!_sq&&S.sessStatusFilter==='draft')sessList=sessList.filter(s=>_n6sDraft(s)||_n6sTimed(s)); // made, not opened yet (SS10)
  else if(!_sq&&S.sessStatusFilter!=='all') sessList=sessList.filter(s=>s.status===S.sessStatusFilter);
  const _kinds=[...new Set(_live.map(_rideKind))].filter(k=>SS_KIND_KEY[k]);
  if(S.sessKind&&S.sessKind!=='all'&&!_kinds.includes(S.sessKind))S.sessKind='all'; // a kind no session has any more is no filter
  if(!_sq&&S.sessKind&&S.sessKind!=='all')sessList=sessList.filter(s=>_rideKind(s)===S.sessKind);
  if(!_sq)sessList=sessList.filter(s=>_ssFillOk(s,S.sessFill));
  if(!_sq&&S.sessDow&&S.sessDow!=='all')sessList=sessList.filter(s=>'d'+_ssDow(s)===String(S.sessDow));
  const _anyGen=_live.some(s=>_sessGender(s));
  if(!_sq&&S.sessGen&&S.sessGen!=='all')sessList=sessList.filter(s=>(_sessGender(s)||'mixed')===S.sessGen);
  if(!_sq&&S.sessFlag==='co')sessList=sessList.filter(s=>_coCount(s.id)>0);
  else if(!_sq&&S.sessFlag==='types')sessList=sessList.filter(s=>s.status!=='closed'&&_typesClosed(s).length>0);
  const _sessLocs=[...new Set(sessions.filter(s=>s.status!=='deleted').map(s=>String(s.location||'').trim()).filter(Boolean))].sort();
  // A place no live session names any more is no filter (2026-10-07): its select had gone, and the list
  // stayed empty with nothing on screen to clear it.
  if(S.sessLocFilter&&S.sessLocFilter!=='all'&&!_sessLocs.includes(S.sessLocFilter))S.sessLocFilter='all';
  if(!_sq&&S.sessLocFilter&&S.sessLocFilter!=='all') sessList=sessList.filter(s=>String(s.location||'').trim()===S.sessLocFilter);
  const _sd=S.sessSortDir;
  const _bySession=_qBySession();
  // Day sorts Sunday first, and Capacity and Bookings sort on the numbers the list shows (_ssS: places offered, places taken) (SS05)
  sessList.sort((a,b)=>{
    if(S.sessSort==='day')      return _sd*(_ssDow(a)-_ssDow(b))||_sessOrder(a,b);
    if(S.sessSort==='capacity') return _sd*(_ssS(a).cap-_ssS(b).cap)||_sessOrder(a,b);
    if(S.sessSort==='bookings') return _sd*(_ssS(a).booked-_ssS(b).booked)||_sessOrder(a,b);
    if(S.sessSort==='status')   return _sd*(a.status||'').localeCompare(b.status||'');
    if(S.sessSort==='time')     return _sd*(_dsStart(a).localeCompare(_dsStart(b))||_ssDay(a).localeCompare(_ssDay(b)));
    if(S.sessSort==='kind')     return _sd*_ssKindName(_rideKind(a)).localeCompare(_ssKindName(_rideKind(b)))||_sessOrder(a,b);
    if(S.sessSort==='title')    return _sd*_evName(a).localeCompare(_evName(b))||_sessOrder(a,b);
    if(S.sessSort==='left')     return _sd*(_ssS(a).left-_ssS(b).left)||_sessOrder(a,b);
    if(S.sessSort==='fill')     return _sd*(_ssS(a).pct-_ssS(b).pct)||_sessOrder(a,b);
    if(S.sessSort==='wl')       return _sd*(_ssS(a).wl-_ssS(b).wl)||_sessOrder(a,b);
    return -_sd*_sessOrder(a,b); // date, the default (-1), is the staff order; its arrow reverses it
  });

  const sessStatusOpts=['all','open','full','closed',...(_n6sCol('draft')?['draft']:[])].map(s=>{
    const l=s==='all'?t('filterAll'):s==='draft'?t('n6sDraft'):t(SESS_STATUS_KEY[s]);
    return`<option value="${s}"${S.sessStatusFilter===s?' selected':''}>${l}</option>`;}).join('');
  const sessSortOpts=Object.keys(SS_SORT).map(v=>
    `<option value="${v}"${S.sessSort===v?' selected':''}>${t(SS_SORT[v])}</option>`).join('');
  // Every session shows, in the order above. The list used to collapse to five, re-sorted
  // newest-date-first - the furthest-future nights - which both overrode the staff order and
  // hid live sessions behind a Show more button. The pane scrolls.
  const displaySessions=sessList;
  _ssShown=sessList;
  {const _ids=new Set(sessList.map(s=>s.id));S.sessSel=(S.sessSel||[]).filter(id=>_ids.has(id));} // only what is on screen stays selected

  // ── Two-pane session browser: list (left) + detail (right) on iPad/desktop; master-detail on phone ──
  const _sessD=(s)=>{
    const cap=_placesCap(s),booked=_placesTaken(s);const left=Math.max(0,cap-booked); // the Dashboard's and Analytics' rule
    const slots=parseSlots(s.bike_slots);const fleetInfo=slots?slotsLabel(slots):'';
    // "Close out": riders still sitting in live states on a night that is over or is tonight —
    // the desk closes the night out as it packs up, not the day after. Nobody does this by hand —
    // 1,776 stale 'waiting' rows and 191 stuck 'active' rows had accumulated since July before
    // this button existed. The count is the roster's own (_coCount): never a night still ahead,
    // closed or not (2026-10-05: a closed future night offered it, and marked its riders no-show
    // days early), and on an approval ride only the riders selected.
    const _today=todayStr();
    const _nightOver=s.status==='closed'||String(s.session_date||s.id)<_today;
    const _closeable=_coCount(s.id);
    const _closeoutBtn=_closeable?`<button class="btn-sm btn-muted" data-on-click="${_on("_on_renderSessions_40",_EV,_EL,s.id)}" title="${t('closeOutHint')}">${t('closeOutBtn')} (${_closeable})</button>`:_eonBtn(s.id);
    // The opposite case: the session is today or still AHEAD and has to be called off (weather, venue).
    // Cancelling used to mean closing the session and every rider finding out at the gate. Since 2026-11-10 a closed
    // session can be cancelled too, and the money comes back with it (staff_cancel_session); a session with no live
    // booking still offers it while money is held on one cancelled before.
    const _cnOn=_cnCanCancel(s)&&_editOk('sessions'),_cnLive=_cnOn?_cnLiveRows(s.id).length:0,_cnOwedN=_cnOn&&!_cnLive?_cnOwed(s.id).length:0;
    const _cancelNightBtn=(_cnLive||_cnOwedN)?`<button class="btn-sm btn-muted ss-c-red" data-on-click="${_on("_on_renderSessions_41",_EV,_EL,s.id)}">${t('cnBtn')}${_cnLive?` (${_cnLive})`:''}</button>`:'';
    const _tcN=_typesClosed(s).length;
    const _typesBtn=(_needsBike(s)&&!_nightOver)?`<button class="btn-sm btn-muted" data-on-click="${_on("showTypeClose",s.id)}">${t('closeTypesBtn')}${_tcN?` (${_tcN})`:''}</button>`:'';
    let badge,actions;
    // Full, no waitlist (_sessFb, 2026-11-13): closed to bookings while riders still see the date, said full. Offered on a
    // live session and on a closed one still ahead; its Close is the plain close that takes it off the riders' list.
    const _fbBtn=`<button class="btn-sm btn-muted" data-on-click="${_on("_on_ssFbk",_EV,_EL,s.id)}">${t('ssFbkLbl')}</button>`;
    const _fbOk=s.status==='closed'&&!_sessFb(s)&&!s.cancelled_at&&!_n6sDraft(s)&&!_n6sTimed(s)&&String(s.session_date||s.id).slice(0,10)>=_today;
    if(s.status==='open'){badge=`<span class="badge-open">${t('statusOpen')}</span>`;actions=`<button class="btn-sm btn-muted" data-on-click="${_on("_on_renderSessions_42",_EV,_EL,s.id)}">${t('markFullBtn')}</button>${_fbBtn}<button class="btn-sm btn-red" data-on-click="${_on("_on_renderSessions_43",_EV,_EL,s.id)}">${t('closeBtn')}</button>`;}
    else if(s.status==='full'){badge=`<span class="badge-full">${t('statusFull')}</span>`;actions=`<button class="btn-sm btn-green" data-on-click="${_on("_on_renderSessions_44",_EV,_EL,s.id)}">${t('reopenBtn')}</button>${_fbBtn}<button class="btn-sm btn-red" data-on-click="${_on("_on_renderSessions_45",_EV,_EL,s.id)}">${t('closeBtn')}</button>`;}
    else if(_sessFb(s)){badge=`<span class="badge-full">${t('ssFbkLbl')}</span>`;actions=`<button class="btn-sm btn-green" data-on-click="${_on("_on_renderSessions_44",_EV,_EL,s.id)}">${t('reopenBtn')}</button><button class="btn-sm btn-red" data-on-click="${_on("_on_renderSessions_45",_EV,_EL,s.id)}">${t('closeBtn')}</button>`;}
    else{badge=s.cancelled_at?`<span class="badge-closed ss-cancelled">${t('statusCancelled')}</span>`:_n6sDraft(s)||_n6sTimed(s)?_n6sBadge(s):`<span class="badge-closed">${t('statusClosed')}</span>`;actions=`<button class="btn-sm btn-green" data-on-click="${_on("_on_renderSessions_46",_EV,_EL,s.id)}">${t('openBtn')}</button>${_fbOk?_fbBtn:''}`;}
    return{booked,cap,left,fleetInfo,badge,stat:actions,actions:actions+_typesBtn+_closeoutBtn+_cancelNightBtn}; // stat: open, full, close alone (the simple phone view)
  };
  // Nothing picked yet on a wide screen: the detail pane shows the next live ride rather than an empty
  // "Select a session" (2026-10-03). Not stored in S - on a phone the detail replaces the list, so a
  // phone still opens on the list.
  const _autoSessId=(!S.selSessionDetail&&!_qPhone())?((displaySessions.find(x=>x.status!=='closed'&&x.status!=='deleted'&&String(x.session_date||x.id).slice(0,10)>=todayStr())||displaySessions[0]||{}).id||null):null;
  const _shownSessId=S.selSessionDetail||_autoSessId;
  // One line per session under its day (the agenda, the user's pick 2026-11-10): the start, the mark and the name
  // (men or women only beside it), how full, and the status when it is not plain Open. The lines Customize can
  // turn off still can (2026-11-06); the breakfast spot, its reveal and closed bike types sit under the name.
  const _byDay=!S.sessGroup||S.sessGroup==='none'||S.sessGroup==='day';
  const _listCard=(s)=>{const d=_sessD(s);const pct=d.cap?Math.round(d.booked/d.cap*100):0;const sel=_shownSessId===s.id;
    const _more=(_ssShow('bf')&&_bfAt(s)?`<span class="sess-lc-bf">${_artIcon('cup',12)}<bdi>${esc(_bfAt(s)+(_bfMem(s)?' · '+t('bfMemOnly'):''))}</bdi></span>`:'')+(_ssShow('reveal')?_revealStaffHtml(s,'sess-lc-rv'):'')+(_ssShow('types')?_typesClosedLine(s,'sess-lc-tc'):'')+_splWxChip(s);
    const _cp=_annCpBtn(s); // Copy announcement, beside the card (2026-12-31)
    return`${_cp?'<div class="ann-cp-row">':''}<button type="button" class="sess-lc sess-ag ${_evClass(s)} st-${esc(s.status||'')}${sel?' selected':''}" aria-current="${(sel)?'true':'false'}" data-on-click="${_on("selectSessionDetail",s.id)}">
      <span class="sess-ag-t"><bdi>${esc(_byDay?_sessAt(s):_sessDayWord(s)+' · '+_sessAt(s))}</bdi></span>
      <span class="sess-ag-main"><span class="sess-ag-who">${_ssShow('kind')?_sessMk(s):''}<span class="sess-ag-nm">${esc(_evName(s))}</span>${_ssShow('gender')?_sgChip(s):''}</span>${_more?`<span class="sess-ag-more">${_more}</span>`:''}${_sessExtrasHtml(s,{left:true,wl:true,feat:true,lead:d.badge})}</span>
      <span class="sess-ag-end">${_ssShow('bar')?`<span class="sess-lc-bar"><span class="ss-fill ${pct>=100?'ss-fill-full':pct>80?'ss-fill-high':'ss-fill-ok'}" data-cssv="${_cssv({'--ss-w':Math.min(100,pct)+'%'})}"></span></span>`:''}<span class="sess-lc-count">${d.booked}/${d.cap}</span></span>
    </button>${_cp?_cp+'</div>':''}`;};
  const _ssEmpty=_live.length?emptyIllustration(ILLUS_CALENDAR,t('ssNone'),'',`<button type="button" class="btn-secondary" data-on-click="${_on('_ssClear')}">${t('ssClear')}</button>`):emptyIllustration(ILLUS_CALENDAR,t('noSessionsYet'),'',_editOk('sessions')?`<button class="btn-primary" data-on-click="${_on("_on_renderSessions_47",_EV,_EL)}">${t('newSession')}</button>`:'');
  const _selSess=_shownSessId?sessions.find(s=>s.id===_shownSessId&&s.status!=='deleted'):null;
  // The refunds a called-off session left: open until each is given back, then who gave them (2026-12-30).
  const _rfN=sid=>{const L=((S._dmo&&S._dmo.rf)||[]).filter(x=>x.session_id===sid);if(!L.length||!_deskTabOk('queue'))return'';const n=L.filter(x=>x.given_at).length;
    return`<button type="button" class="dmo-sess${n<L.length?' dmo-open':''}" data-on-click="${_on('_dmoRfOpen',sid)}">${_artIcon(n<L.length?'wallet':'check',15)}<b>${esc(t(n<L.length?'dnaRefund':'amRfDone'))}</b><span>${esc(t('amRfN').replace('{0}',n).replace('{1}',L.length))}</span></button>`;};
  const _detailHtml=_selSess?(()=>{
    const d=_sessD(_selSess);
    const riders=(_bySession.get(_selSess.id)||[]).filter(e=>e.status!=='removed').sort((a,b)=>(a.queueNum||0)-(b.queueNum||0));
    const rr=riders.length?riders.map(e=>{const bk=getAssignedBikes(e).map(b=>esc(b.name)).join(', ');
      return`<div class="sess-rider"><span class="sess-rider-q">#${e.queueNum}</span><div class="sess-rider-info"><div class="sess-rider-name">${esc(e.name)}</div>${bk?`<div class="sess-rider-bike">${bk}</div>`:''}</div>${statusBadge(e.status,_ncRide(e))}</div>`;
    }).join(''):_emptyState(t('sessNoRiders'),{cls:'ss-noriders'});
    return`<button class="sess-back-btn" data-on-click="${_on("selectSessionDetail",null)}">‹ ${t('sessBackList')}</button>
      <div class="sess-detail-head"><div class="ss-minw0"><div class="sess-detail-nm">${_sessMk(_selSess,16)}<span>${esc(_evName(_selSess))}</span></div><div class="sess-detail-date">${shortDate(_selSess.session_date||_selSess.id)}</div><div class="sess-detail-day">${dayLabel(_selSess.day)||''} · <bdi>${sessionTime(_selSess)}</bdi></div>${_sgChip(_selSess)?`<div class="sess-detail-sg">${_sgChip(_selSess)}</div>`:''}${_bfAt(_selSess)?`<div class="sess-detail-bf">${_artIcon('cup',13)}<bdi>${esc(_bfAt(_selSess)+(_bfMem(_selSess)?' · '+t('bfMemOnly'):''))}</bdi></div>`:''}${_revealStaffHtml(_selSess,'sess-detail-rv')}${_typesClosedLine(_selSess,'sess-detail-tc')}${_tcapLine(_selSess)}</div>${d.badge}</div>
      <div class="sess-detail-stats">
      ${(()=>{const _c=waitlistCap(_selSess);if(_c==null)return'';
        const _u=waitlistUsed(_selSess.id);
        return `<div><div class="sess-ds-num">${_u}/${_c}</div><div class="sess-ds-lbl">${t('wlCapLabel')}</div></div>`;})()}<div><div class="sess-ds-num">${d.booked}/${d.cap}</div><div class="sess-ds-lbl">${t('colBookings')}</div></div><div><div class="sess-ds-num">${d.left}</div><div class="sess-ds-lbl">${t('spotsLeft')}</div></div>${(()=>{const x=_ssS(_selSess),m=_n6sMoneyOk(_selSess)?_n6rS(_selSess).money:0;
        return [['wl','ssCWl'],['in','ssStIn'],['done','ssCDone'],['noshow','ssCNoshow']].filter(([k])=>x[k]).map(([k,l])=>`<div><div class="sess-ds-num">${x[k]}</div><div class="sess-ds-lbl">${t(l)}</div></div>`).join('')
          +(m?`<div><div class="sess-ds-num">${_money(m)}</div><div class="sess-ds-lbl">${t('ssCMoney')}</div></div>`:'')
          +(_n6sMoneyOk(_selSess)?'':`<div title="${esc(t('n6sMoneyOld'))}"><div class="sess-ds-num">${esc(t('n6sMoneyOldShort'))}</div><div class="sess-ds-lbl">${t('ssCMoney')}</div></div>`);})()}${d.fleetInfo?`<div class="sess-ds-fleet"><div class="sess-ds-fleetval">${d.fleetInfo}</div><div class="sess-ds-lbl">${t('bikeFleetComp')}</div></div>`:''}</div>
      ${(()=>{
        // One section header's shape (staff round s10): Edit and Open in Bookings in sight, the other fourteen or so as grouped
        // tiles in More (_shTools); the dangerous ones (Close, Cancel the night, Delete) at the sheet's foot.
        const id=_selSess.id,bk=_deskTabOk('queue')?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_ssToBookings',id)}">${t('ssOpenBk')}</button>`:'';
        if(_simpleOn())return`<div class="ss-links">${bk}${_nlSlot(id)}${_rnwBtn(id)}${_wtrBtn(id)}</div><div class="sess-detail-actions">${d.stat}</div>`;
        const mu=(fn,arg,k)=>`<button type="button" class="btn-sm btn-muted" data-on-click="${_on(fn,arg)}">${k}</button>`;
        return`<div class="sess-detail-actions">${_shTools('sh:sess',{title:_evName(_selSess),pri:`<button class="btn-sm btn-green" data-on-click="${_on("startEditSession",id)}">${t('editBtn2')}</button>`,vis:bk+_evxBtn(id,'btn-sm btn-secondary')+_nlSlot(id)+_rnwBtn(id)+_wtrBtn(id),grp:[
          ['rsGrpStatus',d.actions+(_n6sTimed(_selSess)&&_editOk('sessions')?mu('_n6sUntime',id,t('n6sUntimeBtn')):'')],
          ['shGrpShare',mu('_ssCopyLink',id,t('ssCopyLink'))+(_cpyDayOn(_selSess)?mu('_cpyDay',id,t('cpyMake')):'')+(_can('export')?mu('_ssRidersCsv',id,t('ssRidersCsv')):'')],
          ['shGrpSession',(_isBlood(_selSess)?'':`<button class="btn-sm btn-muted" data-on-click="${_on("cloneSession",id)}">${t('cloneSessBtn')}</button>`+(_editOk('sessions')?mu('fastCloneSession',id,t('fcBtn')):''))+_rmSessBtn(id)+_n6tVolBtn(id)
            +(_n6sSeriesOf(_selSess).length>1?mu('_n6sSelSeries',id,t('n6sSelSeries').replace('{0}',_n6sSeriesOf(_selSess).length)):'')+_n6rLinksHtml(_selSess)
            +(isAdmin()?`<button class="btn-sm btn-red" data-on-click="${d.booked>0?_on('_whyLocked','hasBookingsTitle'):_on("deleteSession",id)}" ${d.booked>0?`aria-disabled="true" title="${t('hasBookingsTitle')}"`:''}>${t('deleteBtn')}</button>`:'')],
        ]})}</div>`;
      })()}
      ${_rfN(_selSess.id)}${_splWxLine(_selSess)}${_rnwLine(_selSess)}${_sfpSlot(_selSess)}${_simpleOn()?'':_n6rDetailHtml(_selSess)}<div data-nrc="${esc(_selSess.id)}"></div>
      ${isAdmin()&&!_simpleOn()?`<div data-ncs="${esc(_selSess.id)}"></div>`:''}
      <div class="sess-detail-rtitle">${t('sessRidersTitle')} <span class="ss-c-muted">(${riders.length})</span></div>
      <div class="sess-detail-riders">${rr}</div>`;
  })():`<div class="sess-detail-empty">${emptyIllustration(ILLUS_CALENDAR,t('sessSelectMsg'))}</div>`;
  const sessTwoPane=`<div class="sess-twopane${(S.selSessionDetail&&_selSess)?' has-detail':''}">
    <div class="sess-list-pane">
      <div class="sess-list-scroll">${sessList.length?_ssGroups(displaySessions,true).map((g,gi,gs)=>(g.day&&g.k<_today&&gi>0&&gs[gi-1].k>=_today?`<div class="ss-grp-h ss-past-h">${esc(t('ssRPast'))}</div>`:'')+(g.l?(g.day?`<div class="ss-grp-h ss-day-h${g.k===_today?' ss-day-today':''}">${esc(g.l)}${_n6rWx(g.k)}</div>`:`<div class="ss-grp-h">${esc(g.l)} <span class="ss-c-muted">(${g.items.length})</span></div>`):'')+g.items.map(_listCard).join('')).join(''):_ssEmpty}</div>
    </div>
    <div class="sess-detail-pane">${_detailHtml}</div>
  </div>`;

  const _sessEl=document.getElementById('tab-sessions')||{};
  const _lay=!_simpleOn()&&['table','cal',...(_ssBlk('figs')?['sum']:[])].includes(S.sessView)?S.sessView:'list'; // the simple phone view keeps the cards; sum: the figures alone (s10), offered while Customize shows the figures
  const _sel=(key,label,map,cur)=>_fField(t(label),`<select class="filter-select" data-on-change="${_on('_ssSet',key,_P('value'))}" aria-label="${esc(t(label))}">${Object.keys(map).map(v=>`<option value="${esc(v)}"${String(cur||'all')===v?' selected':''}>${esc(typeof map[v]==='function'?map[v]():t(map[v]))}</option>`).join('')}</select>`);
  const _kindMap={all:'filterAll'};_kinds.forEach(k=>{_kindMap[k]=SS_KIND_KEY[k];});
  const _dowMap={all:'filterAll'};DAY_NAMES.forEach((n,i)=>{_dowMap['d'+i]=()=>dayLabel(n);}); // 'd' keeps the keys in this order (a digit key would sort before 'all')
  const _sortRev=S.sessSortDir!==(S.sessSort==='date'?-1:1);
  const _filtersOn=!!(S.sessQ||[S.sessStatusFilter,S.sessLocFilter,S.sessKind,S.sessFill,S.sessDow,S.sessGen,S.sessFlag,S.sessRange].some(v=>v&&v!=='all'));
  const _lays=[['list','ssLayCards'],['table','ssLayTable'],['cal','calViewCal'],...(_ssBlk('figs')?[['sum','shSummary']]:[])];
  const _newB=_editOk('sessions')?`<button class="btn-primary" title="${esc(t('sessionsSub'))}" data-on-click="${_on("_on_renderSessions_50",_EV,_EL)}">${t('newSession')}</button>`:'';
  const _ssTools=`<button type="button" class="btn-secondary" data-on-click="${_on('_ssCustOpen')}">${t('ssCustomize')}</button>
        <button type="button" class="btn-secondary t1-sw-btn" aria-haspopup="dialog" data-on-click="${_on('_t1SwOpen')}">${esc(t('t1SwBtn'))}${_t1On()?` <span class="t1-sw-live">${esc(t('t1SwLive'))}</span>`:''}</button>
        <button type="button" class="btn-secondary ss-bpr" data-on-click="${_on('_bprOpen')}">${ICON_EXPORT} ${t('bprTitle')}</button>`;
  _sessEl.innerHTML=`<div class="ss-page${S.sessDense?' ss-dense':''}">
    <div class="section-header">
      <div>
        <h1 class="page-title">${t('sessionsTitle')}</h1>
      </div>
      <div class="ss-head-btns">
        ${_srchPhone()?_shTools('sh:sesslist',{title:t('sessionsTitle'),pri:_newB,grp:[['ssLayout',_lays.map(([v,k])=>`<button type="button" data-on-click="${_on('_ssLay',v)}">${_lay===v?_artIcon('check',13)+' ':''}${t(k)}</button>`).join('')],['moreActionsLbl',_ssTools]]}):`<div class="view-toggle sess-view-toggle" role="group" aria-label="${esc(t('ssLayout'))}">
          ${_lays.map(([v,k])=>`<button type="button" class="view-toggle-btn${_lay===v?' active':''}" aria-pressed="${_lay===v}" data-on-click="${_on('_ssLay',v)}">${t(k)}</button>`).join('')}
        </div>
        ${_ssTools}
        ${_newB}`}
      </div>
    </div>
    ${_lay==='sum'?_ssFigsHtml(_live):''}
    ${_ssBlk('alerts')?_n6rAlertsHtml(_live):''}
    ${addForm}
    ${editForm}
    ${_lay==='sum'?'':`<div class="filter-row ss-range" role="group" aria-label="${esc(t('ssRange'))}">${Object.keys(SS_RANGE).map(k=>{const on=(S.sessRange||'all')===k;return`<button type="button" class="filter-pill${on?' active':''}" aria-pressed="${on}" data-on-click="${_on('_ssRange',k)}">${t(SS_RANGE[k])}</button>`;}).join('')}</div>
    ${listToolbar({key:'sess',cls:'ss-search',q:{v:S.sessQ,fn:_on('_ssSearch',_P('value')),ph:t('ssSearchPh'),id:'ss-q'},views:'sessions',csv:sessList.length?_on('_ssCsv',false):'',f:[_fField(t('filterStatus'),`<select class="filter-select" data-on-change="${_on("setSessStatusFilter",_P("value"))}" aria-label="${esc(t('filterStatus'))}">${sessStatusOpts}</select>`)
        +(_kinds.length>1||(S.sessKind&&S.sessKind!=='all')?_sel('sessKind','ssKind',_kindMap,S.sessKind):'')
        +_fField(t('sortBy'),`<select class="filter-select" data-on-change="${_on("setSessSort",_P("value"))}" aria-label="${esc(t('sortBy'))}">${sessSortOpts}</select>`)
        +`<button type="button" class="btn-sm ${_sortRev?'btn-green':'btn-muted'} ss-rev" aria-pressed="${_sortRev}" data-on-click="${_on('_ssRev')}">${t('ssRev')}</button>`
        +_sel('sessGroup','ssGroup',SS_GROUP,S.sessGroup||'none'),
        _sel('sessFill','ssFill',SS_FILL,S.sessFill)
        +((_sessLocs.length>1||(S.sessLocFilter&&S.sessLocFilter!=='all'))?_fField(t('ticketLocation'),`<select class="filter-select" data-on-change="${_on("_on_renderSessions_51",_EV,_EL)}" aria-label="${esc(t('ticketLocation'))}">${['all',..._sessLocs].map(v=>`<option value="${esc(v)}"${(S.sessLocFilter||'all')===v?' selected':''}>${v==='all'?t('filterAll'):esc(v)}</option>`).join('')}</select>`):'')
        +_sel('sessDow','ssDow',_dowMap,S.sessDow)
        +(_anyGen||(S.sessGen&&S.sessGen!=='all')?_sel('sessGen','sgLabel',{all:'filterAll',mixed:'sgMixed',male:'sgMale',female:'sgFemale'},S.sessGen):'')
        +_sel('sessFlag','ssFlag',SS_FLAG,S.sessFlag),[..._fS(S,'sessStatusFilter=all sessKind=all'),..._fS(S,'sessFill=all sessLocFilter=all sessDow=all sessGen=all sessFlag=all',1)]]})}
    <div class="filter-bar${sessList.length===_live.length&&!_filtersOn?' ss-cnt-none':''}">
      <div class="result-count">${sessList.length!==_live.length?_tnk('resultOfSessions',_live.length,1).replace('{0}',sessList.length).replace('{1}',_live.length):''}</div>
      <div class="ss-bar-acts">${_filtersOn?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ssClear')}">${t('ssClear')}</button>`:''}</div>
    </div>
    ${_lay==='table'?(S._teOn&&_teCan()?_teBar()+_teHtml(displaySessions):_teBar()+_ssBulkHtml()+(sessList.length?_ssTableHtml(displaySessions):_ssEmpty)):_lay==='cal'?_sessCalHtml(sessList):sessTwoPane}`}
    ${(()=>{
      const deleted=sessions.filter(s=>s.status==='deleted').sort((a,b)=>new Date(b.session_date||b.id)-new Date(a.session_date||a.id));
      if(!deleted.length)return'';
      return`<div class="ss-mt28">
        <button data-on-click="${_on("_on_renderSessions_52",_EV,_EL)}"
          class="ss-del-toggle">
          <span class="ss-fs16">${S.showDeletedSess?'▾':'▸'}</span>
          ${t('sessDeletedGroup')} (${deleted.length})
        </button>
        ${S.showDeletedSess&&isAdmin()&&deleted.length>1?`<div class="ss-purge-row"><button class="btn-sm btn-red" data-on-click="${_on("purgeDeletedSessions")}">${t('sessPurgeAllBtn')}</button></div>`:''}
        ${S.showDeletedSess?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper"><table class="sess-admin-table"><caption class="sr-only">${t('sessionsTitle')}</caption>
          <thead><tr>
            <th>${t('colDate')}</th><th>${t('colDay')}</th><th>${t('colCapacity')}</th><th>${t('colBookings')}</th><th><span class="sr-only">${t('colActions')}</span></th>
          </tr></thead>
          <tbody>${deleted.map(s=>{
            const allEntries=(_qBySession().get(s.id)||[]).slice();
            const bk=allEntries.filter(e=>e.status!=='removed').length;
            const cap=s.capacity||12;
            const slots=parseSlots(s.bike_slots);
            const fleetInfo=slots?slotsLabel(slots):''; // slotsLabel's words are typeLabel's, safe as they are; per-size counts are objects: printing them gave "Roa×[object Object]"
            return`<tr class="ss-del-row">
              <td data-label="${t('colDate')}" class="ss-b800">${shortDate(s.session_date||s.id)}</td>
              <td data-label="${t('colDay')}" class="ss-c-muted">${dayLabel(s.day)||''}</td>
              <td data-label="${t('colCapacity')}"><div class="ss-b800">${cap}</div><div class="ss-meta">${fleetInfo}</div></td>
              <td data-label="${t('colBookings')}">${bk} / ${cap}</td>
              <td class="cell-actions"><div class="actions-cell">
                <button class="btn-sm btn-green" data-on-click="${_on("restoreSession",s.id)}">${t('restoreBtn')}</button>
                ${isAdmin()?`<button class="btn-sm btn-red" data-on-click="${_on("purgeSession",s.id)}">${t('sessPurgeBtn')}</button>`:''}
              </div></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`:''}
      </div>`;
    })()}
    ${isAdmin()&&_ssBlk('bw')?_bwCardHtml():''}
    ${_ssBlk('promo')?renderPromoManager():''}
  </div>`;
  if(S.showAddSession)_nsfAfter();
  if(document.getElementById('vsf-host'))_vsfMount(S.editSessionId||'',S.editSessionId?'edit':'new'); // the volunteer switch, drawn by its part
  if(_sessEl.nodeType){_cssvApply(_sessEl);_figFit(_sessEl);_n6rAfterPaint(sessList);if(_sessEl.querySelector('[data-nrc]'))Promise.resolve(_nrcMount()).catch(()=>{});if(_sessEl.querySelector('[data-ncs]'))Promise.resolve(_ncsMount()).catch(()=>{});} // the night report card (Care S07): the cx part's // the bikes' colour dots and the bars' widths (data-cssv); the figures' rows
}
// ── A link for a company's day (2026-12-30) ──────────────────────────────────────────────────────────────────────────────
// On a circuit night or an event ahead: one link for the employees (name, height, bike type, waiver, a code to show; no account)
// and one for the organiser, who sees how many have answered and nothing else. It stops when the day is full or staff close it.
function _cpyDayOn(s){return !!s&&!s.cancelled_at&&!s.gender_only&&['jcc','event'].includes(_rideKind(s))&&_ssDay(s)>=todayStr();}
async function _cpyDay(sid){
  const s=_sessGet(sid);if(!s)return;const D=S._cpyD={sid,busy:true};_cpyDayDraw();
  let r;try{r=await sb.rpc('staff_company_day',{p_session:sid});}catch(e){r={error:e};}
  if(S._cpyD!==D||!document.querySelector('#confirm-modal .cpy-day'))return;
  D.busy=false;if(r.error||!r.data||!r.data.ok)D.fail=_rpcAbsent(r.error||{})?'dbPending':'errConnection';else _cpyDaySet(D,r.data);
  _cpyDayDraw();
}
function _cpyDaySet(D,d){
  D.d=d;const c=d.company,m=((S._sm||{}).rows||[]).find(x=>x.session_id===D.sid);
  D.name=c?c.name:(m&&m.company)||'';D.max=c&&c.max_places?String(c.max_places):'';D.bikes=c?c.ask_bikes:true;
}
function _cpyDayV(k,v){if(S._cpyD)S._cpyD[k]=v;}
function _cpyDayDraw(){
  const D=S._cpyD,s=D&&_sessGet(D.sid);if(!s)return;const d=D.d||{},c=d.company,ed=_editOk('sessions'),dis=D.busy||!ed?' disabled':'',ev=_rideKind(s)==='event';
  const lnk=(l,h,k)=>`<div class="cpy-lnk"><span>${t(l)}</span><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_cpyDayCopy',h,k)}">${t('refCopy')}</button></div>`;
  const by={};(d.bikes||[]).forEach(b=>{(by[b.type]=by[b.type]||[]).push((b.size?b.size+' ':'')+b.n);});
  const body=D.fail?`<div class="set-hint" role="status">${t(D.fail)}</div>`:!D.d?skeletonList():!c&&!d.can?`<div class="set-hint" role="status">${t('cpyNotOn')}</div>`:`
    ${c?`<div class="cpy-sum"><span>${t('cpyAns')}</span><strong>${Number(d.answered)||0}</strong></div>${Object.keys(by).map(k=>`<div class="cpy-sum"><span>${typeLabel(k)}</span><bdi>${esc(by[k].join(' · '))}</bdi></div>`).join('')}
      ${c.open&&d.can&&!d.full?lnk('cpyEmpL','co',c.key):`<div class="set-hint" role="status">${t(d.full?'bkcWlFull':'cpyShut')}</div>`}${lnk('cpyOrgL','cn',c.org_key)}`:''}
    <div class="form-group"><label for="cpy-dn">${t('ridersCompany')}</label><input type="text" id="cpy-dn" maxlength="80" autocomplete="off" value="${esc(D.name)}"${dis} data-on-input="${_on('_cpyDayV','name',_P('value'))}"></div>
    <div class="form-group"><label for="cpy-dm">${t('cpyPlaces')}</label><input type="text" data-num inputmode="numeric" id="cpy-dm" maxlength="4" autocomplete="off" value="${esc(D.max)}"${dis} data-on-input="${_on('_cpyDayV','max',_P('value'))}"></div>
    ${ev?`<label class="ss-tog" for="cpy-db"><input type="checkbox" id="cpy-db"${D.bikes?' checked':''}${dis} data-on-change="${_on('_cpyDayV','bikes',_P('checked'))}"><span>${t('cpyAskB')}</span></label>`:''}`;
  const can=D.d&&!D.fail&&ed&&(c||d.can);
  _wsDlg(t('cpyMake'),`<bdi>${esc(_evName(s))}</bdi> · ${esc(shortDate(s.session_date||s.id))}`,`<div class="cpy-day">${body}</div>`,
    (can&&c?`<button type="button" class="btn-secondary"${dis} data-on-click="${_on('_cpyDaySave',!c.open)}">${t(c.open?'cpyClose':'cpyReopen')}</button>`:'')+
    (can?`<button type="button" class="btn-primary" id="cpy-dgo"${dis} data-on-click="${_on('_cpyDaySave')}">${t(c?'saveBtn':'cpyGo')}</button>`:''));
}
async function _cpyDaySave(open){
  const D=S._cpyD;if(!D||D.busy||!D.d)return;
  const nm=String(D.name||'').replace(/\s+/g,' ').trim(),mx=_asciiDigits(D.max||'').trim();
  if(nm.length<2){_wsDlgErr('errFieldRequired');const f=document.getElementById('cpy-dn');if(f)f.focus();return;}
  if(mx&&!(/^\d{1,4}$/.test(mx)&&+mx>=1&&+mx<=1000)){_wsDlgErr('errWriteValue');return;}
  D.busy=true;_cpyDayDraw();
  let r;try{r=await sb.rpc('staff_company_day',{p_session:D.sid,p:{name:nm,max:mx,bikes:!!D.bikes,logo:(D.d.company||{}).logo||null,...(typeof open==='boolean'?{open}:{})}});}catch(e){r={error:e};}
  const here=S._cpyD===D&&!!document.querySelector('#confirm-modal .cpy-day');D.busy=false;
  if(_writeErr(r,'company day')){if(here)_cpyDayDraw();return;}
  if(!r.data||!r.data.ok){if(here){_cpyDayDraw();_wsDlgErr((r.data||{}).error==='session'?'cpyNotOn':'errWriteValue');}return;}
  logAction(_lgw(()=>`${t('cpyMake')}: ${nm}`));if(!here)return;_cpyDaySet(D,r.data);_cpyDayDraw();
}
async function _cpyDayCopy(h,key){const u=CA_SITE+'/#'+h+'='+key;try{await navigator.clipboard.writeText(u);toast(t('ssLinkCopied'),'success');}catch(_){toast(u,'info');}}
