// One session's numbers, worked out once a paint (_ssC is emptied when renderSessions starts).
let _ssC=null,_ssShown=[];
function _ssS(s){
  if(!_ssC)_ssC=new Map();
  let v=_ssC.get(s.id);if(v)return v;
  const cap=_placesCap(s),booked=_placesTaken(s),r=_qBySession().get(s.id)||[],n=st=>r.filter(e=>e.status===st).length;
  v={cap,booked,left:Math.max(0,cap-booked),pct:cap?Math.round(booked/cap*100):0,wl:n('waitlist'),in:n('active'),done:n('done'),noshow:n('noshow')};
  _ssC.set(s.id,v);return v;
}
function _ssInRange(s,r,today){
  const d=_ssDay(s);
  if(r==='up')return d>=today;
  if(r==='today')return d===today;
  if(r==='week')return d>=today&&d<=_ssPlus(today,6);
  if(r==='month')return d.slice(0,7)===today.slice(0,7);
  if(r==='past')return d<today;
  return true;
}
function _ssFillOk(s,f){
  if(!f||f==='all')return true;
  const x=_ssS(s);
  return f==='empty'?x.booked===0:f==='low'?x.pct<50:f==='high'?x.pct>=80&&x.left>0:f==='full'?x.left===0:f==='wl'?x.wl>0:true;
}
// The search reads the words a staffer would type: the name, the date as written and as stored, the day, the time,
// the place, the breakfast spot and the description. Every word typed must be found.
function _ssHay(s){return[_evName(s),s.title,_ssDay(s),shortDate(_ssDay(s)),s.id,dayLabel(s.day),sessionTime(s),s.location,_bfName(s),s.breakfast_name,s.description].map(v=>String(v||'')).join(' ').toLowerCase();}
function _ssMatch(s,q){const w=String(q||'').toLowerCase().split(/\s+/).filter(Boolean);if(!w.length)return true;return _sxHit(_ssHay(s),w);}
function _ssGroupOf(s){
  const g=S.sessGroup,d=_ssDay(s);
  if(g==='day')return[d,_sessDayHead(s)];
  if(g==='week'){const k=_ssPlus(d,-_ssDow(s));return[k,t('ssWeekOf').replace('{0}',shortDate(k))];}
  if(g==='month'){let l=d.slice(0,7);try{l=_fmtD(new Date(d+'T12:00:00Z'),{month:'long',year:'numeric',timeZone:'UTC'});}catch(_){}return[d.slice(0,7),l];} // a label only: the key is the stored date
  if(g==='kind'){const k=_rideKind(s);return[k,_ssKindName(k)];}
  if(g==='status')return[s.status,t(SESS_STATUS_KEY[s.status]||'colStatus')];
  if(g==='dow'){const i=_ssDow(s);return[String(i),dayLabel(DAY_NAMES[i])];}
  return['',''];
}
// Groups keep the list's order, each where its first session falls.
// The list layout is an agenda (the user's pick, 2026-11-10): with no grouping chosen it still heads each day.
function _ssGroups(list,agenda){
  const g=(!S.sessGroup||S.sessGroup==='none')&&agenda?'day':S.sessGroup;
  if(!g||g==='none')return[{k:'',l:'',items:list}];
  const was=S.sessGroup;S.sessGroup=g;
  const m=new Map();list.forEach(s=>{const[k,l]=_ssGroupOf(s);if(!m.has(k))m.set(k,{k,l,day:g==='day',items:[]});m.get(k).items.push(s);});
  S.sessGroup=was;
  return[...m.values()];
}
function _ssSet(k,v){S[k]=v;if(k!=='sessQ')S.sessSel=[];renderSessions();}
function _ssRange(v){S.sessRange=v;S.sessSel=[];renderSessions();}
function _ssLay(v){S.sessView=v;renderSessions();_pushNav();}
function _ssRev(){S.sessSortDir=-(S.sessSortDir||1);renderSessions();}
let _ssQT;
function _ssSearch(v){
  S.sessQ=String(v||'');clearTimeout(_ssQT);
  _ssQT=setTimeout(()=>{renderSessions();const i=document.getElementById('ss-q');if(i){i.focus();try{i.setSelectionRange(i.value.length,i.value.length);}catch(_){}}},220); // type freely, the list follows on a pause
}
function _ssClearF(keepRange){S.sessQ='';S.sessStatusFilter='all';S.sessLocFilter='all';S.sessKind='all';S.sessFill='all';S.sessDow='all';S.sessGen='all';S.sessFlag='all';S.sessSel=[];if(!keepRange)S.sessRange='all';}
function _ssClear(){_ssClearF();renderSessions();}
// The figures count the sessions from today on; each one that is a list opens it.
function _ssFigsHtml(all){
  const today=todayStr(),wk=_ssPlus(today,6),up=all.filter(s=>_ssDay(s)>=today),pastOpen=_n6sPastOpen(all).length;
  let booked=0,cap=0,wl=0,hot=0;up.forEach(s=>{if(_n6sDraft(s))return;const x=_ssS(s);booked+=x.booked;cap+=x.cap;wl+=x.wl;if(x.pct>=80&&x.left>0)hot++;}); // a draft offers no places yet (SS10)
  const co=all.filter(s=>_coCount(s.id)>0).length;
  const fig=(v,l,go)=>`<button type="button" class="dash-kpi"${go?` data-on-click="${_on('_ssFig',go)}"`:' disabled'}><strong>${esc(String(v))}</strong><span>${esc(l)}</span></button>`;
  return`<div class="dash-kpis ss-figs">${fig(up.length,t('ssFUp'),'up')}${fig(up.filter(s=>_ssDay(s)<=wk).length,t('ssF7'),'week')}${fig(booked+'/'+cap,t('ssFBooked'),'')}${fig((cap?Math.round(booked/cap*100):0)+'%',t('ssFRate'),'')}${fig(wl,t('ssFWaiting'),'wl')}${fig(hot,t('ssFHot'),'high')}${fig(co,t('ssFCo'),'co')}${pastOpen?fig(pastOpen,t('n6sPastOpen'),'pastopen'):''}</div>`;
}
function _ssFig(go){
  if(go==='pastopen'){_n6sClosePast();return;}
  _ssClearF();
  if(S.sessView==='sum'){S.sessView='list';_pushNav();} // from the Summary view to the list it names (s10)
  if(go==='up'||go==='week')S.sessRange=go;
  else if(go==='wl'||go==='high'){S.sessRange='up';S.sessFill=go;}
  else if(go==='co')S.sessFlag='co';
  renderSessions();
}
// ── The Sessions review (2026-11-07, SS01-SS10; migration 20261107110000) ──
// A column the database has once the migration ran: the page reads sessions with select('*'), so a row names it.
function _n6sCol(c){return allSessions().some(s=>s&&typeof s==='object'&&c in s);}
// Made as a Draft (SS10), or set to open at a time: closed either way, so riders never see it until it opens.
function _n6sDraft(s){return !!(s&&s.draft&&s.status==='closed'&&!s.opens_at);}
function _n6sTimed(s){return !!(s&&s.opens_at&&s.status==='closed');}
function _n6sBadge(s){return _n6sTimed(s)?`<span class="badge-closed n6s-badge-timed">${esc(t('n6sOpensAt').replace('{0}',_revealWhen({reveal_at:s.opens_at})))}</span>`:`<span class="badge-closed n6s-badge-draft">${esc(t('n6sDraft'))}</span>`;}
// Nights over and still open (SS01). The server's timer closes them two hours after they end; until the migration
// runs, or for one it has not reached, the figure shows them and one tap closes them all (status only).
function _n6sPastOpen(all){return(all||[]).filter(s=>s&&s.status!=='deleted'&&_sessLive(s)&&_sessPastDay(s));}
function _n6sClosePast(){
  const ids=_n6sPastOpen(allSessions()).map(s=>s.id);
  if(!ids.length){toast(t('ssBNothing'),'info');return;}
  confirmDialog({title:t('n6sPastAsk').replace('{0}',ids.length),body:esc(t('ssBNote')),confirmLabel:t('ssBClose'),confirmClass:'btn-red',onConfirm:()=>_busyRun('ssBulk',()=>_ssBulkDo(ids,'closed'))});
}
// A timed opening called off from the detail: the session stays closed (a draft again).
async function _n6sUntime(id){
  const s=_sessGet(id);if(!s||!s.opens_at)return;const was=s.opens_at;
  if(_writeErr(await sb.from('sessions').update({opens_at:null,draft:true}).eq('id',id),'session opening'))return;
  await _sessReload([id]);renderSessions();
  pushUndo(_lgw(()=>t('n6sUntimed')),async()=>{if(_writeErr(await sb.from('sessions').update({opens_at:was,draft:false}).eq('id',id),'undo session opening'))return false;await _sessReload([id]);renderSessions();});
}
// Clashes (SS06): before sessions are made, copied or moved, the ones that land on a date with the same kind, on
// overlapping times at the same place, or with bikes another session of that day already holds are named, and staff
// pick: skip those dates, make them anyway, or stop. A double tap used to make a second night with -2 on its id unsaid.
function _n6sWin(s){
  const m=String((parseSlots(s&&s.bike_slots)||{})._time||'').match(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/);if(!m)return null;
  const a=(+m[1])*60+(+m[2]);let b=(+m[3])*60+(+m[4]);if(b<=a)b=b<a?b+1440:a+1;return[a,b];
}
// A place is compared only when both name one: a circuit night has none, and a Petromin night shares the circuit's date by design.
// Two that both hand out bikes also need the minutes set in Settings > Business > Bikes between them. same: an edit that keeps the date,
// where another session of the kind is no news.
function _n6sClashOf(row,skipId,same){
  const d=_ssDay(row),k=_nsKindOf(row),w=_n6sWin(row),loc=String(row.location||'').trim().toLowerCase();
  const bikes=new Set((parseSlots(row.bike_slots)||{})._bikes||[]),out=[],gap=_needsBike(row)?_bizN('bike_gap_min',0,0,240):0;
  allSessions().forEach(x=>{
    if(!x||x.status==='deleted'||x.id===skipId||_ssDay(x)!==d)return;
    const nm=`${_evName(x)} · ${sessionTime(x)}`;
    if(!same&&_nsKindOf(x)===k){out.push(t('n6sClashKind').replace('{0}',nm));return;}
    const xw=_n6sWin(x);
    if(loc&&w&&xw&&w[0]<xw[1]&&xw[0]<w[1]&&String(x.location||'').trim().toLowerCase()===loc){out.push(t('n6sClashTime').replace('{0}',nm));return;}
    if(gap&&loc&&w&&xw&&_needsBike(x)&&w[0]<xw[1]+gap&&xw[0]<w[1]+gap&&String(x.location||'').trim().toLowerCase()===loc){out.push(_tnk('n6sClashGap',gap,1).replace('{0}',nm).replace('{1}',gap));return;}
    if(bikes.size){const n=((parseSlots(x.bike_slots)||{})._bikes||[]).filter(id=>bikes.has(id)).length;if(n)out.push(_tnk('n6sClashBikes',n).replace('{0}',n).replace('{1}',nm));}
  });
  return out;
}
let _n6sAskRes=null;
function _on__n6sAsk_bg(event,el){if(event.target===el)_n6sAskDone(null)}
function _n6sAskDone(v){const r=_n6sAskRes;_n6sAskRes=null;closeConfirm();if(r)r(v);}
function _n6sClashAsk(hits,multi){
  return new Promise(res=>{
    if(_n6sAskRes){const p=_n6sAskRes;_n6sAskRes=null;try{p(null);}catch(_){}}
    _n6sAskRes=res;
    const m=document.getElementById('confirm-modal');if(!m){res('all');return;}
    m.style.display='block';
    m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__n6sAsk_bg',_EV,_EL)}"><div class="confirm-box n6s-clash-box" role="dialog" aria-modal="true" aria-labelledby="n6s-clash-t">
      <div class="chrome-dh10"><div class="chrome-dt" id="n6s-clash-t">${esc(t('n6sClashTitle'))}</div></div>
      <div class="chrome-dbody"><ul class="n6s-clash">${hits.map(h=>`<li><strong>${esc(shortDate(_ssDay(h.r)))}</strong>: ${h.why.map(esc).join('; ')}</li>`).join('')}</ul></div>
      <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_n6sAskDone',null)}">${t('cancelBtn')}</button>${multi?`<button type="button" class="btn-secondary" data-on-click="${_on('_n6sAskDone','skip')}">${t('n6sSkip')}</button>`:''}<button type="button" class="btn-primary" data-on-click="${_on('_n6sAskDone','all')}">${t(multi?'n6sAnyway':'n6sAnywayOne')}</button></div>
    </div></div>`;
  });
}
// The rows to go ahead with: all of them, those without a clash, or null when staff stopped.
// was: the session as it stands, for an edit on the same date: only a clash the edit makes is asked about.
async function _n6sClashGate(rows,skipId,was){
  const old=was?_n6sClashOf(was,skipId,true):[];
  const hits=rows.map(r=>({r,why:_n6sClashOf(r,skipId,!!was).filter(w=>!old.includes(w))})).filter(h=>h.why.length);
  if(!hits.length)return rows;
  const v=await _n6sClashAsk(hits,rows.length>1);
  if(v==='all')return rows;
  if(v==='skip'){const bad=new Set(hits.map(h=>h.r));return rows.filter(r=>!bad.has(r));}
  return null;
}
// One insert a row; an id already taken takes the next number (as _addSession). Stops at the first refusal, said.
async function _n6sInsertAll(rows,ctx){
  const made=[];
  for(const row of rows){
    let id=row.id,taken=0;
    for(;;){
      const res=await sb.from('sessions').insert({...row,id});
      if(!res.error){made.push(id);break;}
      if(res.error.code==='23505'&&taken<24){taken++;id=`${row.id}-${taken+1}`;continue;}
      _writeErr(res,ctx);return made;
    }
  }
  return made;
}
// Copy a week (SS07): the selection copied 1, 2 or 4 weeks on, or to a chosen week, closed (a Draft where the
// database has the mark), clash-checked, one summary and one Undo. A copy starts with every bike type open, with no
// invitation of its own and its announce time moved by as many days. Its Lockers switch comes too (bug hunt 2026-11-10:
// the column defaults to off, so every copied JCC and Petromin night offered no lockers).
const N6S_COPY_KEEP=['capacity','bike_slots','addons','title','spots','price','meet_url','meet_name','meet_name_ar','meet_lat','meet_lng','breakfast_name','breakfast_url','event_kind','needs_approval','ride_kind','paid_ride','open_to_all','required_tag_id','description','gender_only','member_cap','member_wl','title_ar','vl','location','template_id','route_slug','hide_queue','lockers']; // the meeting point's name and coordinate go with its link; a ride's status stays with its date
function _n6sCopyRow(s,days){
  const o={};N6S_COPY_KEEP.forEach(k=>{if(k in s)o[k]=s[k];});
  const d=_ssPlus(_ssDay(s),days),sl={...(parseSlots(s.bike_slots)||{})};delete sl._inv;delete sl._fbk;delete sl._few;delete sl._mfh;delete sl._bup;delete sl._pt;delete sl._rain;if(sl._out)sl._out=_ssPlus(String(sl._out),days); // the AlUla trip's check-out moves as far as its check-in; what staff confirmed for a women's or men's date is that date's alone
  if(_newRt(s)){delete sl._nrt;delete sl._km;o.route_slug=null;} // a new route, and its distances, are one date's too (card 52)
  // One ride is one date's (_friOne; the user, 2026-12-21: "for this date only"): a copy offers the 60 km / 80 km options again, as a
  // clone does (_nsCopy), so the mark and the one ride's own distance and level stay behind (full review 2026-12-22).
  if(sl._one){delete sl._one;['_km','_lvl'].forEach(k=>{if(sl[k]&&typeof sl[k]==='object'){const o={...sl[k]};delete o.all;if(Object.keys(o).length)sl[k]=o;else delete sl[k];}});}
  // A Petromin night takes today's collection rule, not the time an older night was stored with (2026-11-02), on a copied week
  // as on a clone and a fast clone.
  if(_rideKind(s)==='petromin'){const a=(String(sl._time||'').match(/(\d{1,2}:\d{2})/)||[])[1];if(a&&!_collectLate(PETROMIN_COLLECT,a))sl._collect=PETROMIN_COLLECT;else delete sl._collect;}
  // a copy starts closed and unseen, never shown as full (_sessFb) or as few left (_sessFew); the number it says itself at (_fewAt) comes along; a Build-up plan does not (_bupSessSwitch)
  // Picked bikes the fleet no longer puts out (retired, missing) stay behind, as on a clone (_nsCopy; bug hunt 2026-11-10):
  // copied, they were places customers could book with no bike behind them, which the picker cannot show to untick. Their
  // type counts go down with them, and the places when they were the bike count. A night left with none keeps its list,
  // for the editor to drop on open: no places would read as 12 (_placesCap).
  if(Array.isArray(sl._bikes)){const live=_liveFleetIds(sl._bikes,false);
    if(live.length&&live.length<sl._bikes.length){const keep=new Set(live);
      sl._bikes.forEach(id=>{const b=!keep.has(id)&&bikeById(id),k=_bkSlotType(b);if(b&&typeof sl[k]==='number'){sl[k]--;if(sl[k]<=0)delete sl[k];}});
      if(Number(s.capacity)===sl._bikes.length)o.capacity=live.length;
      sl._bikes=live;}}
  Object.assign(o,{id:d+_sessIdSuffix(_rideKind(s),s),session_date:d,day:DAY_NAMES[new Date(d+'T12:00:00Z').getUTCDay()],status:'closed',created_at:new Date().toISOString(),bike_slots:JSON.stringify(sl)});
  if(s.reveal_at){const ms=Date.parse(s.reveal_at);if(isFinite(ms))o.reveal_at=new Date(ms+days*864e5).toISOString();else if(_revealManual(s))o.reveal_at='infinity';} // held until staff show it: the copy is held too
  if(_n6sCol('draft'))o.draft=true;
  return o;
}
function _on__n6sCopy_bg(event,el){if(event.target===el)closeConfirm()}
function _n6sCopyOpen(){
  const host=document.getElementById('confirm-modal');if(!host)return;
  const n=(S.sessSel||[]).length;if(!n)return;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__n6sCopy_bg',_EV,_EL)}"><div class="confirm-box" role="dialog" aria-modal="true" aria-labelledby="n6s-copy-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="n6s-copy-t">${esc(_tnk('n6sCopyTitle',n).replace('{0}',n))}</div></div>
    <div class="chrome-dbody"><div class="ss-hint">${esc(t('n6sCopyHint'))}</div>
      <div class="n6s-copy-btns">${[1,2,4].map(w=>`<button type="button" class="btn-secondary" data-on-click="${_on('_n6sCopyGo',w*7)}">${esc(_tnk('n6sCopyPlus',w).replace('{0}',w))}</button>`).join('')}</div>
      <label class="filter-field n6s-copy-wk" for="n6s-copy-date"><span class="filter-field-lbl">${t('n6sCopyWeek')}</span><input type="date" id="n6s-copy-date" min="${todayStr()}"></label></div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_n6sCopyWeekGo')}">${t('n6sCopyGo')}</button></div>
  </div></div>`;
}
// A chosen week: the selection's first week moves to the week holding that date, Sunday to Saturday.
function _n6sCopyWeekGo(){
  const el=document.getElementById('n6s-copy-date'),v=String(el&&el.value||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v)){if(el){_fieldErr(el,t('errPickDate'));el.focus();}return;}
  const src=(S.sessSel||[]).map(_sessGet).filter(Boolean);if(!src.length)return;
  const first=src.map(_ssDay).sort()[0],wk=x=>_ssPlus(x,-new Date(x+'T12:00:00Z').getUTCDay());
  const days=Math.round((Date.parse(wk(v)+'T12:00:00Z')-Date.parse(wk(first)+'T12:00:00Z'))/864e5);
  if(!days){_fieldErr(el,t('n6sCopySame'));el.focus();return;}
  _n6sCopyGo(days);
}
function _n6sCopyGo(days){closeConfirm();return _busyRun('n6s-copy',()=>_n6sCopyDo(days));}
async function _n6sCopyDo(days,ids){ // ids: one session made from last week's in the calendar (_splMake), else the ticked ones
  const src=(ids||S.sessSel||[]).map(_sessGet).filter(s=>s&&s.status!=='deleted');
  let rows=src.map(s=>_n6sCopyRow(s,days)).filter(r=>r.session_date>=todayStr());
  if(!rows.length){toast(t('n6sCopyNone'),'info');return;}
  rows=await _n6sClashGate(rows,null);if(!rows)return;
  if(!rows.length){toast(t('n6sCopyNone'),'info');return;}
  const made=await _n6sInsertAll(rows,'copy sessions');
  if(!made.length)return;
  await _sessReload(made);
  const msg=_lgw(()=>_tnk('n6sCopied',made.length).replace('{0}',made.length));
  toast(msg,'success');logAction(msg);
  pushUndo(msg,async()=>{
    // Only the copies nobody has booked since go; a booked one stays (its riders are real).
    const empty=made.filter(id=>!(_qBySession().get(id)||[]).some(e=>e.status!=='removed'&&e.status!=='cancelled'));
    if(empty.length&&_writeErr(await sb.from('sessions').delete().in('id',empty),'undo copy sessions'))return false;
    await _sessReload(made);renderSessions();
  });
  if(!ids)S.sessSel=[];renderSessions();
}
// Bulk edit (SS08): what is typed is applied to every selected session, a blank field leaves each as it is. Places
// change on sessions sized by places or by a plain bike count (a per-type or picked-bikes session keeps its own); the
// price on paid rides only (unpaid bookings keep the old price, as the editor says); closed bike types on bike sessions,
// never every type (that is the session's Close). One write a session, one Undo for the lot.
const N6S_TYPES=['Road','Hybrid','Mountain','Kids'];
function _on__n6sEdit_bg(event,el){if(event.target===el)closeConfirm()}
function _n6sEditOpen(){
  const host=document.getElementById('confirm-modal');if(!host)return;
  const list=(S.sessSel||[]).map(_sessGet).filter(s=>s&&s.status!=='deleted');if(!list.length)return;
  const paid=list.every(s=>_kindIs(_rideKind(s),'ownPrice')),bikes=list.some(s=>_needsBike(s))&&_n6sCol('closed_types');
  const empty=isAdmin()?_n6sEmpty(list).length:0;
  const fld=(id,lbl,inp)=>`<label class="filter-field" for="${id}"><span class="filter-field-lbl">${esc(lbl)}</span>${inp}</label>`;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__n6sEdit_bg',_EV,_EL)}"><div class="modal-box n6s-edit" role="dialog" aria-modal="true" aria-labelledby="n6s-edit-t">
    <div class="modal-title" id="n6s-edit-t">${esc(_tnk('n6sEditTitle',list.length).replace('{0}',list.length))}</div>
    <div class="ss-cust-sub">${esc(t('n6sEditSub'))}</div>
    <div class="n6s-edit-grid">
      ${fld('n6e-start',t('sessStartTime'),`<input type="time" id="n6e-start" aria-label="${esc(t('sessStartTime'))}">`)}
      ${fld('n6e-end',t('sessEndTime'),`<input type="time" id="n6e-end" aria-label="${esc(t('sessEndTime'))}">`)}
      ${fld('n6e-collect',t('sessCollectTime'),`<input type="time" id="n6e-collect" aria-label="${esc(t('sessCollectTime'))}">`)}
      ${fld('n6e-cap',t('n6sEditCap'),`<input type="text" data-num id="n6e-cap" min="1" max="500" inputmode="numeric" aria-label="${esc(t('n6sEditCap'))}">`)}
      ${fld('n6e-wl',t('wlCapLabel'),`<input type="text" data-num id="n6e-wl" min="0" max="500" inputmode="numeric" aria-label="${esc(t('wlCapLabel'))}" placeholder="${esc(t('n6sEditWlPh'))}">`)}
      ${paid?fld('n6e-price',t('sessPriceLabel'),`<input type="text" data-num id="n6e-price" min="0" max="5000" step="0.5" inputmode="decimal" aria-label="${esc(t('sessPriceLabel'))}">`):''}
    </div>
    ${fld('n6e-desc',t('sessDescLabel'),`<textarea id="n6e-desc" rows="2" maxlength="2000" aria-label="${esc(t('sessDescLabel'))}"></textarea>`)}
    ${bikes?`<fieldset class="ss-cust-fs"><legend>${t('closeTypesBtn')}</legend>
      <label class="ss-tog" for="n6e-tc-on"><input type="checkbox" id="n6e-tc-on"><span>${esc(t('n6sEditTcOn'))}</span></label>
      <div class="ss-cust-grid">${N6S_TYPES.map(ty=>`<label class="ss-tog" for="n6e-tc-${ty}"><input type="checkbox" id="n6e-tc-${ty}"><span>${esc(typeLabel(ty))}</span></label>`).join('')}</div></fieldset>`:''}
    <div class="modal-footer">${empty?`<button type="button" class="btn-red" data-on-click="${_on('_n6sDelEmpty')}">${esc(t('n6sDelEmpty').replace('{0}',empty))}</button>`:''}<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_n6sEditGo')}">${t('n6sEditGo')}</button></div>
  </div></div>`;
}
function _n6sEditGo(){return _busyRun('n6s-edit',_n6sEditApply);}
async function _n6sEditApply(){
  const v=id=>String((document.getElementById(id)||{}).value||'').trim();
  const st=v('n6e-start'),en=v('n6e-end'),co=v('n6e-collect'),cap=v('n6e-cap'),wl=v('n6e-wl'),desc=v('n6e-desc'),pr=_asciiDigits(v('n6e-price')).replace(',','.');
  if(co&&st&&_collectLate(co,st)){const ce=document.getElementById('n6e-collect');_fieldErr(ce,t('errCollectLate'));ce.focus();return;}
  const tcOn=!!(document.getElementById('n6e-tc-on')||{}).checked,tcSet=N6S_TYPES.filter(ty=>(document.getElementById('n6e-tc-'+ty)||{}).checked);
  const list=(S.sessSel||[]).map(_sessGet).filter(s=>s&&s.status!=='deleted');
  const plan=[];let skipped=0;
  for(const s of list){
    const sl=parseSlots(s.bike_slots)||{},p={};let slc=false,miss=false;
    if(st||en){const m=String(sl._time||'').match(/(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?/),a=st||(m?m[1]:'09:00'),b=en||(m?m[2]||'':a),was=sl._time;sl._time=b?`${a} - ${b}`:a;slc=true; // a session with one time keeps one (2026-12-30)
     
      if(sl._ciw&&_ciwMoved(was,sl._time))delete sl._ciw;} // the self check-in window was for the old time: the setting's applies (2026-12-25)
    // The bike collection is never after the start, as the editor refuses (errCollectLate; bug hunt 2026-11-10): a typed time
    // this session starts before is not given to it, and its own time that a new start now comes before goes back to the
    // automatic one before the start (sessionCollectTime). A Petromin night's stored 18:45 used to outlive a move to 18:30.
    if(co){if(_twoTimesSess(s)||_collectLate(co,(String(sl._time||'').match(/(\d{1,2}:\d{2})/)||[])[1]))miss=true;else{sl._collect=co;slc=true;}}
    else if(st&&sl._collect&&!_twoTimesSess(s)&&_collectLate(sl._collect,st)){delete sl._collect;slc=true;}
    if(wl!==''){const n=parseInt(wl,10);if(n>0)sl._wl={m:'count',v:Math.min(500,n)};else delete sl._wl;slc=true;}
    if(cap!==''){const n=Math.max(1,Math.min(500,parseInt(cap,10)||1));
      if(_editSeats(s)){p.capacity=n;p.spots=n;}
      else if(typeof sl._total==='number'){sl._total=n;p.capacity=n;slc=true;}
      else miss=true;}
    if(desc)p.description=desc.slice(0,2000);
    if(pr!==''&&_kindIs(_rideKind(s),'ownPrice')){const n=Math.max(0,Math.min(5000,parseFloat(pr)||0));p.price=n;if(_rideKind(s)==='event')p.paid_ride=n>0;}
    if(tcOn&&_needsBike(s)&&'closed_types' in s){const off=_tcTypes(s),set=tcSet.filter(x=>off.includes(x));if(off.length&&set.length>=off.length)miss=true;else p.closed_types=set;}
    if(slc)p.bike_slots=JSON.stringify(sl);
    if(miss)skipped++;
    if(Object.keys(p).length)plan.push([s,p]);
  }
  if(!plan.length){toast(t('n6sEditNothing'),'info');return;}
  closeConfirm();
  if(!await _dkYCapOk(plan.filter(([,p])=>p.capacity!=null).map(([s,p])=>[s,p.capacity])))return;
  const done=[];
  for(const[s,p]of plan){
    const back={};Object.keys(p).forEach(k=>{back[k]=k==='closed_types'?_typesClosed(s):(s[k]===undefined?null:s[k]);});
    if(_writeErr(await _sessPatch(s.id,p),'edit sessions'))break;
    done.push([s.id,back]);
  }
  if(!done.length)return;
  const ids=done.map(([id])=>id);
  await _sessReload(ids);
  const msg=_lgw(()=>_tnk('n6sEdited',done.length).replace('{0}',done.length));
  toast(msg,'success');logAction(msg);
  if(skipped)toast(_tnk('n6sEditSkipped',skipped).replace('{0}',skipped),'info');
  if(pr!==''){const n=plan.reduce((a,[s])=>a+(_qBySession().get(s.id)||[]).filter(e=>!e.paid&&['waiting','waitlist'].includes(e.status)).length,0);if(n)toast(t('sessPriceBookedNote').replace('{0}',String(n)),'warning');}
  pushUndo(msg,async()=>{
    for(const[id,back]of done){if(_writeErr(await _sessPatch(id,back),'undo edit sessions'))return false;}
    await _sessReload(ids);renderSessions();renderStaffQueue();
  });
  renderSessions();renderStaffQueue();
}
// Empty: nobody booked (as deleteSession counts) and nothing sold on it. A night older than the booking window this device
// holds (_n6sMoneyOk) is never counted empty: its done rides are not here, and staff_delete_session refuses only live
// ones, so a past night with real rides was deleted as empty (bug hunt 2026-11-11). Such a night is deleted on its own.
function _n6sEmpty(list){
  return list.filter(s=>_n6sMoneyOk(s)&&!(_qBySession().get(s.id)||[]).some(e=>e.status!=='removed'&&e.status!=='cancelled'&&e.status!=='noshow')
    &&!(S.cashSales||[]).some(r=>r.session_id===s.id&&r.pay!=='refunded'&&r.category!=='__cardmeta__'&&r.category!=='__discount__'));
}
async function _n6sDelEmpty(){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const ids=_n6sEmpty((S.sessSel||[]).map(_sessGet).filter(s=>s&&s.status!=='deleted')).map(s=>s.id);
  closeConfirm();
  if(!ids.length){toast(t('ssBNothing'),'info');return;}
  if(!await askConfirm({title:_tnk('n6sDelAsk',ids.length).replace('{0}',ids.length),confirmLabel:t(ids.length===1?'delSessionBtn':'delSessionsBtn'),confirmClass:'btn-red'}))return;
  const gone=[],was={};
  for(const id of ids){
    was[id]=(_sessGet(id)||{}).status||'closed';
    // The server counts the bookings and sales again and checks admin and PIN (staff_delete_session); a database
    // before it takes the plain update, as deleteSession.
    let r=await _gatedRpc(t(ids.length===1?'delSessionBtn':'delSessionsBtn'),a=>sb.rpc('staff_delete_session',{p_id:id,...a}));
    if(r===null)break;
    if(r.error&&_rpcAbsent(r.error))r=await sb.from('sessions').update({status:'deleted'}).eq('id',id);
    if(_writeErr(r,'delete sessions'))break;
    if(r.data&&typeof r.data==='object'&&r.data.previous_status&&r.data.previous_status!=='deleted')was[id]=r.data.previous_status;
    gone.push(id);
  }
  if(!gone.length)return;
  await _sessReload(gone);
  const msg=_lgw(()=>_tnk('n6sDeleted',gone.length).replace('{0}',gone.length));
  toast(msg,'success');logAction(msg);
  pushUndo(msg,async()=>{ // each back with the status it had (bug hunt 2026-11-18: an open night came back closed)
    for(const ps of [...new Set(gone.map(id=>was[id]))]){if(_writeErr(await sb.from('sessions').update({status:ps}).in('id',gone.filter(id=>was[id]===ps)),'undo delete sessions'))return false;}
    await _sessReload(gone);renderSessions();});
  S.sessSel=[];renderSessions();
}
// A series (SS09): the nights one Repeat made share sessions.series_id. "Select series" picks them all in the table;
// the editor's "apply to the following nights" carries the times, collection time, waitlist cap, places (same sizing
// only), description and price to the series' later nights.
function _n6sSeriesOf(s,after){const k=s&&s.series_id;if(!k)return[];return allSessions().filter(x=>x&&x.series_id===k&&x.status!=='deleted'&&(!after||_ssDay(x)>_ssDay(s)));}
function _n6sSelSeries(sid){
  const ids=_n6sSeriesOf(_sessGet(sid)).map(x=>x.id);if(!ids.length)return;
  _ssClearF();S.sessSel=ids;S.sessView='table';renderSessions();_pushNav();
}
function _n6sNewSeries(){return's-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function _on__n6sFollow(event,el){S.editSessFollow=!!el.checked}
function _n6sFollowHtml(s){
  const n=_n6sSeriesOf(s,true).length;if(!n)return'';
  return`<label class="ss-tog n6s-follow" for="es-follow"><input type="checkbox" id="es-follow"${S.editSessFollow?' checked':''} data-on-change="${_on('_on__n6sFollow',_EV,_EL)}"><span>${esc(t('n6sFollow').replace('{0}',n))}</span></label>`;
}
async function _n6sFollowApply(sess,slots,total,patch){
  const list=_n6sSeriesOf(sess,true);if(!list.length)return;
  const plan=[];
  for(const f of list){
    const sl=parseSlots(f.bike_slots)||{},p={},was=sl._time;
    sl._time=slots._time;
    // A night's own collection time that the new start now comes before goes back to the automatic one before the start
    // (sessionCollectTime), as the editor refuses a collection after the start (errCollectLate; bug hunt 2026-11-10).
    if(slots._collect&&!_twoTimesSess(f))sl._collect=slots._collect;
    else if(sl._collect&&!_twoTimesSess(f)&&_collectLate(sl._collect,String(slots._time||'').split('-')[0].trim()))delete sl._collect;
    if(slots._wl)sl._wl=slots._wl;else delete sl._wl;
    // the self check-in window goes with the times (2026-12-25); with none here, a later night's own stays unless this ride's was taken off or that night gathers at another time
    if(_rideKind(f)==='saturday'&&_rideKind(sess)==='saturday'){if(slots._ciw)sl._ciw=slots._ciw;else if(_ciwOf(sess)||_ciwMoved(was,slots._time))delete sl._ciw;}
    if(_editSeats(f)&&_editSeats(sess)){p.capacity=total;if('spots' in patch)p.spots=patch.spots;}
    else if(typeof slots._total==='number'&&typeof sl._total==='number'){sl._total=total;p.capacity=total;}
    if('description' in patch)p.description=patch.description;
    // An event's paid_ride follows its price, as the editor and the bulk edit write it (bug hunt 2026-11-10): the database
    // prices a booking by paid_ride, so a free series made paid stayed free on every following night.
    if('price' in patch&&_rideKind(f)===_rideKind(sess)){p.price=patch.price;if(_rideKind(f)==='event')p.paid_ride=Number(patch.price)>0;}
    p.bike_slots=JSON.stringify(sl);
    plan.push([f,p]);
  }
  if(!await _dkYCapOk(plan.filter(([,p])=>p.capacity!=null).map(([s,p])=>[s,p.capacity])))return;
  const done=[];
  for(const[f,p]of plan){
    const back={};Object.keys(p).forEach(k=>{back[k]=f[k]===undefined?null:f[k];});
    if(_writeErr(await _sessPatch(f.id,p),'apply to following nights'))break;
    done.push([f.id,back]);
  }
  if(!done.length)return;
  const ids=done.map(([id])=>id);await _sessReload(ids);
  const msg=_lgw(()=>t('n6sFollowed').replace('{0}',done.length));
  toast(msg,'success');logAction(msg);
  pushUndo(msg,async()=>{for(const[id,back]of done){if(_writeErr(await _sessPatch(id,back),'undo following nights'))return false;}await _sessReload(ids);renderSessions();});
}
// The new-session form's repeat (every week or every 2 weeks, until a date) and when riders can book (SS09, SS10).
function _n6sSet(k,v){S[k]=v;_nsFillSync();}
function _n6sPubSet(v){S.n6sPub=v;renderSessions();}
function _n6sFormReset(){S.newSessT1=false;S.newSessNrt=false;S._nsDone=null;S.newSessLocation='';S.n6sEvery='1';S.n6sUntil='';S.n6sPub='draft';S.n6sOpensAt='';S.newSessFeat=null;S.newSessFew=false;S.newSessFewAt='';S.newSessHost='';S.newSessMf=false;S.newSessMfH=6;S.newSessBup=false;S.newSessPlace='';S.newSessPt=[];} // and the Featured switch follows the kind again (2026-11-13)
function _n6sRepHtml(){
  const ev=String(S.n6sEvery||'1');
  return`<div class="form-row ss-mb16 n6s-rep">
      <div class="form-group"><label for="n6s-every">${t('n6sEvery')}</label>
        <select id="n6s-every" class="ss-mw240" data-on-change="${_on('_n6sSet','n6sEvery',_P('value'))}"><option value="1"${ev==='1'?' selected':''}>${t('n6sEvery1')}</option><option value="2"${ev==='2'?' selected':''}>${t('n6sEvery2')}</option></select></div>
      <div class="form-group"><label for="n6s-until">${t('n6sUntil')} <span class="label-hint">${t('n6sUntilHint')}</span></label>
        <input type="date" id="n6s-until" class="ss-mw240" min="${todayStr()}" value="${esc(S.n6sUntil||'')}" data-on-input="${_on('_n6sSet','n6sUntil',_P('value'))}"></div>
    </div>`;
}
function _n6sPubHtml(){
  const pub=S.n6sPub||'draft',can=_n6sCol('opens_at');
  return`<div class="form-group ss-mb16 n6s-pub"><label id="n6s-pub-l">${t('n6sPubLabel')}</label>
      <div class="toggle-group" role="group" aria-labelledby="n6s-pub-l">${[['draft','n6sPubDraft'],['open','n6sPubOpen'],['at','n6sPubAt']].map(([k,l])=>`<button type="button" class="toggle-btn${pub===k?' active':''}" aria-pressed="${pub===k}"${k==='at'&&!can?' disabled':''} data-on-click="${_on('_n6sPubSet',k)}">${t(l)}</button>`).join('')}</div>
      ${pub==='at'&&can?`<input type="datetime-local" id="n6s-opens" class="ss-mw240 ss-mt6" aria-label="${esc(t('n6sPubAt'))}" value="${esc(S.n6sOpensAt||'')}" data-on-input="${_on('_n6sSet','n6sOpensAt',_P('value'))}">`:''}
      <div class="ss-hint">${t(can?(pub==='open'?'n6sPubOpenHint':pub==='at'?'n6sPubAtHint':'n6sPubDraftHint'):'n6sNeedDb')}</div></div>`;
}
function _ssStatusBadge(s){return(_n6sDraft(s)||_n6sTimed(s)?_n6sBadge(s):_sessFb(s)?`<span class="badge-full">${t('ssFbkLbl')}</span>`:s.status==='open'?`<span class="badge-open">${t('statusOpen')}</span>`:s.status==='full'?`<span class="badge-full">${t('statusFull')}</span>`:`<span class="badge-closed">${t('statusClosed')}</span>`)+_mfBadge(s);} // and Members first while that runs (2026-11-18)
function _ssBar(pct){return`<div class="sess-lc-bar"><div class="ss-fill ${pct>=100?'ss-fill-full':pct>80?'ss-fill-high':'ss-fill-ok'}" data-cssv="${_cssv({'--ss-w':Math.min(100,pct)+'%'})}"></div></div>`;}
function _ssCell(c,s,x){
  {const v=_n6rCell(c,s);if(v!=null)return v;}
  if(c==='date')return`<button type="button" class="ss-link" data-on-click="${_on('_calOpen',s.id)}">${esc(shortDate(_ssDay(s)))}</button>${_n6rWx(_ssDay(s))}`;
  if(c==='day')return esc(dayLabel(s.day)||'');
  if(c==='time')return`${_ltrH(esc(sessionTime(s)))}`;
  if(c==='kind')return`<span class="ss-kind-c">${_sessMk(s)}${esc(_ssKindName(_rideKind(s)))}</span>`;
  if(c==='title')return esc(_evName(s))+(_sgChip(s)?' '+_sgChip(s):'');
  if(c==='status')return _ssStatusBadge(s);
  if(c==='booked')return`<bdi>${x.booked}/${x.cap}</bdi>`;
  if(c==='fill')return`<div class="ss-fillcell">${_ssBar(x.pct)}<span>${x.pct}%</span></div>`;
  if(c==='money')return _n6sMoneyOk(s)?_n6rMoneyCell(s):`<span class="ss-c-muted" title="${esc(t('n6sMoneyOld'))}">${esc(t('n6sMoneyOldShort'))}</span>`; // a free ride shows no money (owner rule); worked out once a paint (SS17)
  if(c==='loc')return esc(String(s.location||''));
  if(c==='bf')return esc(_bfName(s));
  return String(x[c]??'');
}
// Money in is the bookings and till sales this device holds, and it holds only the booking window (_qWindowCut: two
// months until the year has streamed in, then twelve). An older night read as rentals only, or nothing, which looked
// like a real figure (SS04): it now says it is older than the window instead, in the table, the CSV and the detail.
function _n6sMoneyOk(s){return _ssDay(s)>=_qWindowCut();}
function _ssTableHtml(list){
  const cols=_ssCols(),sel=new Set(S.sessSel||[]),allOn=list.length>0&&list.every(s=>sel.has(s.id));
  const th=c=>{const sk=SS_COL_SORT[c],on=!!sk&&S.sessSort===sk,lbl=esc(t(SS_COL_KEY[c]));
    return`<th scope="col"${on?` aria-sort="${S.sessSortDir>0?'ascending':'descending'}"`:''}>${sk?`<button type="button" class="ss-th-btn${on?' on':''}" data-on-click="${_on('setSessSort',sk)}">${lbl}${on?`<span aria-hidden="true">${S.sessSortDir>0?' ▲':' ▼'}</span>`:''}</button>`:lbl}</th>`;};
  const rows=_ssGroups(list).map(g=>(g.l?`<tr class="ss-grp-row"><th colspan="${cols.length+1}" scope="colgroup">${esc(g.l)} <span class="ss-c-muted">(${g.items.length})</span></th></tr>`:'')+g.items.map(s=>{
    const x=_ssS(s),on=sel.has(s.id);
    return`<tr class="ss-tr st-${esc(s.status||'')}${on?' ss-on':''}"><td class="ss-ck"><input type="checkbox" aria-label="${esc(t('ssSelRow').replace('{0}',shortDate(_ssDay(s))+' '+_evName(s)))}"${on?' checked':''} data-on-change="${_on('_ssPick',s.id,_EL)}"></td>${cols.map(c=>`<td class="ss-td-${c}" data-label="${esc(t(SS_COL_KEY[c]))}">${_ssCell(c,s,x)}</td>`).join('')}</tr>`;
  }).join('')).join('');
  return`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper ss-tbl-wrap"><table class="ss-tbl"><caption class="sr-only">${t('sessionsTitle')}</caption>
    <thead><tr><th class="ss-ck" scope="col"><input type="checkbox" aria-label="${esc(t('ssSelAll'))}"${allOn?' checked':''} data-on-change="${_on('_ssPickAll',_EL)}"></th>${cols.map(th).join('')}</tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}
function _ssPick(id,el){const l=new Set(S.sessSel||[]);if(el&&el.checked)l.add(id);else l.delete(id);S.sessSel=[...l];renderSessions();}
function _ssPickAll(el){S.sessSel=el&&el.checked?_ssShown.map(s=>s.id):[];renderSessions();}
function _ssSelNone(){S.sessSel=[];renderSessions();}
// The selection's bar sits above the table, as Bikes' does; nothing is drawn at the foot of the screen.
function _ssBulkHtml(){
  const n=(S.sessSel||[]).length;if(!n)return'';
  const ed=_editOk('sessions');
  return`<div class="bk-bulk-bar ss-bulk" role="group" aria-label="${esc(t('ssSelN').replace('{0}',n))}"><strong>${esc(t('ssSelN').replace('{0}',n))}</strong>
    ${ed?`<button type="button" class="btn-sm btn-green" data-on-click="${_on('_ssBulk','open')}">${t('ssBOpen')}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ssBulk','full')}">${t('ssBFull')}</button><button type="button" class="btn-sm btn-red" data-on-click="${_on('_ssBulk','closed')}">${t('ssBClose')}</button><button type="button" class="btn-sm btn-secondary" aria-haspopup="dialog" data-on-click="${_on('_n6sEditOpen')}">${t('n6sEditBtn')}</button><button type="button" class="btn-sm btn-secondary" aria-haspopup="dialog" data-on-click="${_on('_n6sCopyOpen')}">${t('n6sCopyBtn')}</button><button type="button" class="btn-sm btn-secondary" aria-haspopup="dialog" data-on-click="${_on('_rnwOpen')}">${t('ssRainBtn')}</button>`:''}
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_ssCsv',true)}">${t('ssCsv')}</button>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ssSelNone')}">${t('ssBClear')}</button></div>`;
}
// Many sessions to one status: one write, one Undo that puts each back as it was. Closing stops new bookings
// only; settling riders stays Close out's (the owner, 2026-10-09), so a closed night is not asked about here.
function _ssBulk(st){
  let ids=(S.sessSel||[]).filter(id=>{const s=_sessGet(id);return s&&s.status!=='deleted'&&(s.status!==st||(st==='closed'&&!!(parseSlots(s.bike_slots)||{})._fbk));}); // a closed night marked Full, no waitlist is closed plainly too (bug hunt 2026-11-18)
  // Open never reopens a night that is over (SS01): the timer would only close it again, and riders saw it in the meantime.
  const n0=ids.length;if(st==='open')ids=ids.filter(id=>{const s=_sessGet(id);return!_sessPastDay(s)&&!_sessEnded(s);});const skipped=n0-ids.length; // over earlier today too (_sessEnded)
  if(!ids.length){toast(skipped?t('n6sPastSkipped').replace('{0}',skipped):t('ssBNothing'),'info');return;}
  confirmDialog({title:_tnk('ssBAsk',ids.length).replace('{0}',ids.length).replace('{1}',t(SESS_STATUS_KEY[st])),body:st==='closed'?esc(t('ssBNote')):skipped?esc(t('n6sPastSkipped').replace('{0}',skipped)):'',confirmLabel:t('ssBGo'),confirmClass:st==='closed'?'btn-red':'btn-primary',onConfirm:()=>_busyRun('ssBulk',()=>_ssBulkDo(ids,st))});
}
async function _ssBulkDo(ids,st){
  const prev=ids.map(id=>{const s=_sessGet(id)||{};return[id,s.status||'closed',s.cancelled_at||null,(parseSlots(s.bike_slots)||{})._fbk?s.bike_slots:null,
    {...('draft' in s?{draft:!!s.draft}:{}),...('opens_at' in s?{opens_at:s.opens_at||null}:{}),...(s.wl_closed_at?{wl_closed_at:s.wl_closed_at}:{})}];}); // open or full clears a draft and a timed opening (_session_published), and No more places (_wl_reopen_guard): Undo puts them back
  if(_writeErr(await sb.from('sessions').update(st==='closed'?{status:st}:{status:st,cancelled_at:null}).in('id',ids),'session status'))return; // opened again: no longer called off (Cancel night)
  for(const[id,,,fs]of prev)if(fs)await _wr(sb.from('sessions').update({bike_slots:JSON.stringify(_fbkSlots({bike_slots:fs},false))}).eq('id',id),'session status'); // a full mark (_sessFb) does not outlive a status set in bulk
  await _sessReload(ids);
  toast(_tnk('ssBDone',ids.length).replace('{0}',ids.length),'success');
  pushUndo(_lgw(()=>_tnk('ssBUndo',ids.length).replace('{0}',ids.length).replace('{1}',t(SESS_STATUS_KEY[st]))),async()=>{
    for(const[id,ps,pc,fs,po]of prev){if(_writeErr(await sb.from('sessions').update({status:ps,...(fs?{bike_slots:fs}:{}),...(pc&&st!=='closed'?{cancelled_at:pc}:{}),...(ps==='closed'?po:{})}).eq('id',id),'undo session status'))return false;} // a night called off is called off again, a full one full again
    await _sessReload(ids);renderSessions();renderStaffQueue();
  });
  S.sessSel=[];renderSessions();renderStaffQueue();
}
// The list as shown (or the selection) as a sheet: one row a session, every column the table can show.
function _ssCsv(selOnly){
  const sel=new Set(S.sessSel||[]),list=_ssShown.filter(s=>selOnly!==true||sel.has(s.id));
  if(!list.length){toast(t('ssNone'),'info');return;}
  const head=[t('colDate'),t('colDay'),t('ssCTime'),t('ssKind'),t('ssCTitle'),t('colStatus'),t('colBookings'),t('colCapacity'),t('ssCLeft'),t('ssCFill'),t('ssCWl'),t('ssStIn'),t('ssCDone'),t('ssCNoshow'),t('ssCMoney'),t('ticketLocation'),t('ssCBf'),...N6R_COLS.map(c=>t(N6R_COL_KEY[c]))];
  const rows=list.map(s=>{const x=_ssS(s);return[_ssDay(s),dayLabel(s.day)||'',sessionTime(s),_ssKindName(_rideKind(s)),_evName(s),t(SESS_STATUS_KEY[s.status]||'colStatus'),x.booked,x.cap,x.left,x.pct,x.wl,x.in,x.done,x.noshow,(_n6sMoneyOk(s)?(_n6rS(s).money??''):''),String(s.location||''),_bfName(s),..._n6rCsv(s)];});
  _downloadCsv('sessions-'+todayStr()+'.csv',[head,...rows],t('ssCsvKind'));
}
function _ssRidersCsv(sid){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const s=_sessGet(sid);if(!s)return;
  const bike=_needsBike(s);
  const rows=(_qBySession().get(sid)||[]).filter(e=>e.status!=='removed').sort((a,b)=>(a.queueNum||0)-(b.queueNum||0))
    .map(e=>[e.queueNum||'',e.name||'',t(_stKey(e)),...(bike?[getAssignedBikes(e).map(b=>b.name).join(', ')]:[])]);
  _downloadCsv('riders-'+_ssDay(s)+'.csv',[['#',t('ssCTitle'),t('colStatus'),...(bike?[t('ssCBike')]:[])],...rows],t('ssRidersCsv'),rows.length);
}
function _ssToBookings(sid){S.queueView='bookings';_n6tToRide(sid);}
async function _ssCopyLink(sid){
  const u=location.origin+'/bookings?session='+encodeURIComponent(sid);
  try{await navigator.clipboard.writeText(u);toast(t('ssLinkCopied'),'success');}catch(_){toast(u,'info');}
}
// Customize: what this staffer sees on the page. Each tick applies at once, behind the dialog, and is kept with the
// staffer's other section choices (state.sessions) on every device.
function _on__ssCust_bg(event,el){if(event.target===el)closeConfirm()}
function _ssCustOpen(){
  const host=document.getElementById('confirm-modal');if(!host)return;
  host.style.display='block';
  const cols=_ssCols(),box=(id,on,lbl,h)=>`<label class="ss-tog" for="${id}"><input type="checkbox" id="${id}"${on?' checked':''} data-on-change="${h}"><span>${esc(lbl)}</span></label>`;
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__ssCust_bg',_EV,_EL)}"><div class="modal-box ss-cust" role="dialog" aria-modal="true" aria-labelledby="ss-cust-t">
    <div class="modal-title" id="ss-cust-t">${t('ssCustTitle')}</div>
    <div class="ss-cust-sub">${t('ssCustSub')}</div>
    <fieldset class="ss-cust-fs"><legend>${t('ssCustCols')}</legend><div class="ss-cust-grid">${SS_COLS.map(c=>box('ssc-'+c,cols.includes(c),t(SS_COL_KEY[c]),_on('_ssColTog',c,_EL))).join('')}</div></fieldset>
    <fieldset class="ss-cust-fs"><legend>${t('ssCustCard')}</legend><div class="ss-cust-grid">${Object.keys(SS_CARD).map(k=>box('ssk-'+k,_ssShow(k),t(SS_CARD[k]),_on('_ssCardTog',k,_EL))).join('')}</div></fieldset>
    <fieldset class="ss-cust-fs"><legend>${t('ssCustPage')}</legend><div class="ss-cust-grid">${Object.keys(SS_BLOCK).map(k=>box('ssb-'+k,_ssBlk(k),t(SS_BLOCK[k]),_on('_ssBlkTog',k,_EL))).join('')}${box('ssd-dense',!!S.sessDense,t('ssDense'),_on('_ssDenseTog',_EL))}</div>
      <label class="filter-field ss-cust-grp"><span class="filter-field-lbl">${t('ssGroup')}</span><select class="filter-select" aria-label="${esc(t('ssGroup'))}" data-on-change="${_on('_ssCustSet','sessGroup',_P('value'))}">${Object.keys(SS_GROUP).map(k=>`<option value="${k}"${(S.sessGroup||'none')===k?' selected':''}>${esc(t(SS_GROUP[k]))}</option>`).join('')}</select></label></fieldset>
    <div class="modal-footer"><button type="button" class="btn-secondary" data-on-click="${_on('_ssCustReset')}">${t('ssCustReset')}</button><button type="button" class="btn-primary" data-on-click="${_on('closeConfirm')}">${t('ssDoneBtn')}</button></div>
  </div></div>`;
}
function _ssCustApply(){_stSave('sessions');renderSessions();}
function _ssTogList(key,k,on){const l=new Set(_ssList(S[key]));if(on)l.add(k);else l.delete(k);S[key]=[...l].join(',');}
function _ssColTog(c,el){
  const l=new Set(_ssCols());if(el.checked)l.add(c);else l.delete(c);
  if(!l.size){el.checked=true;return;} // the table keeps one column at least
  S.sessCols=SS_COLS.filter(x=>l.has(x)).join(',');_ssCustApply();
}
function _ssCardTog(k,el){_ssTogList('sessCard',k,!el.checked);_ssCustApply();}
function _ssBlkTog(k,el){_ssTogList('sessHide',k,!el.checked);_ssCustApply();}
function _ssDenseTog(el){S.sessDense=!!el.checked;_ssCustApply();}
function _ssCustSet(k,v){S[k]=v;_ssCustApply();}
function _ssCustReset(){S.sessCols=SS_COLS_DEF;S.sessCard='';S.sessHide='';S.sessDense=false;S.sessGroup='none';_ssCustApply();_ssCustOpen();}
// ── Sessions, second round (the staff review of 2026-11-06; migration 20261107111000) ──
// SS11 Announce, SS12 attendance and money columns, SS13 expected fill, SS14 the calendar (+ on every day ahead, a
// centred pop-up, a week view, fill colours, drag to another day with Undo), SS15 heat and wind on the coming week,
// SS16 the new-session form starting clean, SS17 money worked out once a paint, SS18 promo codes for one session or kind
// with their usage, OT01 bikes out of service, OT02 minimum riders and a decision time, OT05 the staff rota, OT07 the
// lead's roster. Helpers are _n6r*.
let _n6rC=null,_n6rLC=null; // per paint (emptied with _ssC): a session's numbers; the late-booking share per kind and days
let _n6rFQ=null,_n6rFM=null; // per load: who rode first when
function _n6rKey(e){return e.customerId?'cust:'+e.customerId:(e.phone?'tel:'+_waDigits(e.phone):'');} // never a one-letter prefix: the language split reads it as a key prefix
// A rider's first ride: the earliest date of a booking that rode or is still to ride, over the bookings this device holds.
function _n6rFirst(){
  const q=getQueue();if(_n6rFQ===q&&_n6rFM)return _n6rFM;
  const m=new Map();
  q.forEach(e=>{if(!['done','active','waiting'].includes(e.status))return;const k=_n6rKey(e),d=String(e.sessionDate||e.sessionId||'').slice(0,10);if(!k||!d)return;const o=m.get(k);if(!o||d<o)m.set(k,d);});
  _n6rFQ=q;_n6rFM=m;return m;
}
// Attendance and money for one session (SS12). A free ride has no money figures at all (owner rule).
function _n6rS(s){
  if(!_n6rC)_n6rC=new Map();
  let v=_n6rC.get(s.id);if(v)return v;
  const r=_qBySession().get(s.id)||[],free=_isFreeRide(s),fm=_n6rFirst(),day=_ssDay(s);
  const live=r.filter(e=>e.status!=='cancelled'&&e.status!=='removed');
  const came=r.filter(e=>e.status==='active'||e.status==='done').length,ns=r.filter(e=>e.status==='noshow').length,held=came+ns;
  const rated=r.filter(e=>Number(e.ratingExp)>0);
  const riders=live.filter(e=>e.status!=='waitlist');
  const first=riders.filter(e=>{const k=_n6rKey(e);return k&&e.status!=='noshow'&&fm.get(k)===day;}).length;
  v={owed:free?null:Math.round(live.filter(e=>_n6bOwing(e)).reduce((a,e)=>a+_brAmt(e),0)*100)/100, // Owed as Bookings' Owing chip and the Dashboard count it: out or back and still to pay, less what the wallet paid (it summed the full fare of everyone not yet arrived too; full review 2026-12-22)
    money:free?null:_moneyIn([s.id]),
    show:held?Math.round(came/held*100):null,nsp:held?Math.round(ns/held*100):null,
    rate:rated.length?Math.round(rated.reduce((a,e)=>a+Number(e.ratingExp),0)/rated.length*10)/10:null,rated:rated.length,
    first,mem:riders.length?Math.round(riders.filter(_isSatMember).length/riders.length*100):null};
  _n6rC.set(s.id,v);return v;
}
function _n6rMoneyCell(s){const m=_n6rS(s).money;return m==null?'<span class="ss-c-muted">—</span>':_money(m);}
function _n6rCell(c,s){
  if(!N6R_COLS.includes(c))return null;
  if(c==='exp')return _n6rExpHtml(s);
  const v=_n6rS(s),x=v[c];
  if(x==null)return'<span class="ss-c-muted">—</span>';
  if(c==='owed')return _money(x);
  if(c==='show'||c==='nsp'||c==='mem')return x+'%';
  if(c==='rate')return`${x}<span class="ss-c-muted">/10 (${v.rated})</span>`;
  return String(x);
}
function _n6rCsv(s){const v=_n6rS(s),e=_n6rExp(s);return[v.owed??'',v.show??'',v.nsp??'',v.rate??'',v.first,v.mem??'',e?e.n:''];}
// Expected fill (SS13): the places booked now, over the share of a kind's bookings that are usually in this many days
// before it starts (its last ten held sessions; fewer than eight bookings among them say nothing).
function _n6rShare(kind,days){
  if(!_n6rLC)_n6rLC=new Map();
  const key=kind+'|'+days;if(_n6rLC.has(key))return _n6rLC.get(key);
  const today=todayStr();
  const past=allSessions().filter(x=>x.status!=='deleted'&&_ssDay(x)<today&&_rideKind(x)===kind).sort((a,b)=>_ssDay(b).localeCompare(_ssDay(a))).slice(0,10);
  let all=0,early=0;
  past.forEach(x=>{const t0=Date.parse(_ssDay(x)+'T'+_dsStart(x)+':00+03:00');if(!isFinite(t0))return;
    (_qBySession().get(x.id)||[]).forEach(e=>{if(!['done','noshow','active','waiting'].includes(e.status))return;const at=Date.parse(e.registeredAt||'');if(!isFinite(at))return;all++;if(t0-at>=days*864e5)early++;});});
  const v=all>=8?early/all:null;
  _n6rLC.set(key,v);return v;
}
function _n6rExp(s){
  const d=_ssDay(s),today=todayStr();
  if(d<today||s.status==='closed'||_isApprovalRide(s))return null;
  const x=_ssS(s),days=Math.round((Date.parse(d+'T12:00:00Z')-Date.parse(today+'T12:00:00Z'))/864e5);
  let n=x.booked;
  if(days>0){const sh=_n6rShare(_rideKind(s),days);if(sh==null)return null;n=Math.min(Math.round(x.booked/Math.max(sh,0.1)),x.booked+x.cap);}
  return{n,cap:x.cap,flag:n>=x.cap&&x.left>0?'full':(days>0&&n<x.cap*0.5?'low':'')};
}
function _n6rFlagHtml(f){return f?`<span class="n6r-flag n6r-flag-${f}">${esc(t(f==='full'?'n6rLikelyFull':'n6rUnder'))}</span>`:'';}
function _n6rExpHtml(s){const e=_n6rExp(s);return e?`<bdi>~${e.n}/${e.cap}</bdi> ${_n6rFlagHtml(e.flag)}`:'<span class="ss-c-muted">—</span>';}
// Heat and wind on the coming week (SS15): the forecast Bookings already keeps, on each date of the next seven days.
function _n6rWx(iso){const td=todayStr();return iso>=td&&iso<=_ssPlus(td,7)?_wxChip(iso):'';}
function _n6rAfterPaint(list){
  const td=todayStr(),wk=_ssPlus(td,7);
  if(list.some(s=>{const d=_ssDay(s);return d>=td&&d<=wk;}))_wxEnsureForecast();
  if(!S._n6rRota)_n6rRotaLoad();
  _splWxLoad();
}

// ── What needs a decision soon, one line a kind (likely full, under-booked, places cut below the riders, short of the
// minimum). Each session in it opens its detail.
function _n6rAlertsHtml(live){
  const td=todayStr(),two=_ssPlus(td,14),wk=_ssPlus(td,7);
  const up=live.filter(s=>{const d=_ssDay(s);return d>=td&&d<=two&&s.status!=='closed';});
  const go=_n6rGoOn();
  const full=[],low=[],over=[],short=[];
  up.forEach(s=>{const e=_n6rExp(s);if(e&&e.flag==='full')full.push(s);else if(e&&e.flag==='low'&&_ssDay(s)<=wk)low.push(s);
    if(_n6rOutOver(s).length)over.push(s);
    if(go){const g=_n6rGo(s);if(g&&g.short)short.push(s);}});
  const btn=s=>`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_n6rShow',s.id)}">${esc(shortDate(_ssDay(s))+' · '+_evName(s))}</button>`;
  const line=(l,k,c)=>l.length?`<div class="n6r-al n6r-al-${c}"><strong>${esc(t(k))}</strong>${l.slice(0,6).map(btn).join('')}</div>`:'';
  const h=line(short,'n6rAlShort','red')+line(over,'n6rAlOver','red')+line(full,'n6rAlFull','amber')+line(low,'n6rAlLow','blue')+_splAlertsHtml();
  return h?`<div class="n6r-alerts" role="group" aria-label="${esc(t('n6rBAlerts'))}">${h}</div>`:'';
}
function _n6rShow(id){S.sessView='list';selectSessionDetail(id);_pushNav();}

// ── The detail's extra buttons and lines ──
function _n6rLinksHtml(s){
  const past=_ssDay(s)<todayStr(),ed=_editOk('sessions'),b=(fn,k,cls)=>`<button type="button" class="btn-sm ${cls||'btn-muted'}" data-on-click="${_on(fn,s.id)}">${t(k)}</button>`;
  return(!past&&s.status!=='closed'?b('_n6rAnnOpen','n6rAnnBtn','btn-secondary'):'')
    +(ed&&!past&&_needsBike(s)&&!_isApprovalRide(s)?b('_n6rOutOpen','n6rOutBtn'):'')
    +(ed&&!past&&_n6rGoOn()?b('_n6rGoOpen','n6rGoBtn'):'')
    +(ed&&_ssDay(s)<=todayStr()&&!S._albGone?b('_albOpen','catPhotos'):'')
    +b('_n6rLeadCopy','n6rLeadBtn')+b('_n6rPrintLead','n6rLeadPrint');
}
// The link to a day's pictures (rental-industry-7): one address per session, from its day on. The riders who rode it see Photos.
async function _albOpen(sid){
  const s=_sessGet(sid);if(!s)return;
  let r;try{r=await sb.rpc('staff_session_album',{p_session:sid});}catch(e){r={error:e};}
  if(r.error&&_rpcAbsent(r.error)){S._albGone=true;toast(t('dbPending'),'error');return;}
  if(r.error||!r.data||r.data.ok!==true){toast(t('errConnection'),'error');return;}
  _n6rDlg('alb',esc(t('catPhotos'))+' · '+esc(_evName(s)+' '+shortDate(_ssDay(s))),
    `<div class="form-group"><label for="alb-url">${esc(t('albLink'))}</label><input id="alb-url" type="url" dir="ltr" maxlength="500" autocomplete="off" value="${esc(r.data.url||'')}"><div class="form-error" id="alb-err" role="alert"></div></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('closeBtn')}</button><button type="button" class="btn-primary" id="alb-save" data-on-click="${_on('_albSave',sid)}">${t('saveBtn')}</button>`);
  const i=document.getElementById('alb-url');if(i)i.focus();
}
async function _albSave(sid){
  const i=document.getElementById('alb-url'),er=document.getElementById('alb-err'),b=document.getElementById('alb-save');if(!i||!b||b.disabled)return;
  const u=i.value.trim(),say=k=>{er.textContent=t(k);i.setAttribute('aria-invalid','true');i.setAttribute('aria-describedby','alb-err');b.disabled=false;};
  if(u&&!/^https:\/\/[^\s"'<>`]+$/i.test(u)){say('crErrUrl');return;}
  b.disabled=true;
  let r;try{r=await sb.rpc('staff_session_album',{p_session:sid,p_url:u,p_set:true});}catch(e){r={error:e};}
  if(_writeErr(r,'session album')){b.disabled=false;return;}
  if(!i.isConnected)return;
  if(!r.data||r.data.ok!==true){say(r.data&&r.data.error==='url'?'crErrUrl':'errConnection');return;}
  closeConfirm();
}
function _n6rDetailHtml(s){
  const v=_n6rS(s),e=_n6rExp(s),bits=[];
  if(v.owed)bits.push([_money(v.owed,_NOISO),'n6rCOwed']); // plain text: the tiles below escape each figure into a bdi of their own (an isolated amount showed its markup as words)
  if(v.show!=null)bits.push([v.show+'%','n6rCShow']);
  if(v.rate!=null)bits.push([v.rate+'/10','n6rCRate']);
  if(v.first)bits.push([String(v.first),'n6rCFirst']);
  if(v.mem!=null&&(S.tags||[]).some(x=>x.id==='tag_saturday'))bits.push([v.mem+'%','n6rCMem']);
  if(e)bits.push([`~${e.n}/${e.cap}`,'n6rCExp']);
  const stats=bits.length?`<div class="n6r-stats">${bits.map(([n,l])=>`<div><div class="sess-ds-num"><bdi>${esc(n)}</bdi></div><div class="sess-ds-lbl">${t(l)}</div></div>`).join('')}</div>`:'';
  return stats+(e&&e.flag?`<div class="n6r-line">${_n6rFlagHtml(e.flag)}</div>`:'')+_n6rOutLine(s)+_n6rGoHtml(s)+_n6rRotaHtml(s);
}

// ── SS11 Announce: the words to send, in English and Arabic, with the link that opens the session for booking ──
const N6R_EV=['jcc','community','snd96','workshop','event','runher','petromin','vlap','arena','blood'];
// Push to the riders who agreed to ride news is left out: the push sender reaches one rider a call (30 in 10 minutes).
// Its link is the message's only one, so it is the first link (_bkFirst) where it stands, at the end (the user, 2026-11-18:
// the booking app's link is the first LINK, not the top line).
const N6R_ANN={en:'{0} is open for booking: {1}, {2}{3}. {4} places left. Book here: {5}',ar:'الحجز مفتوح الآن في {0}: {1}، {2}{3}. الأماكن المتبقية: {4}. الحجز من هنا: {5}'};
function _n6rBookLink(s){const k=_nsKindOf(s),ev=N6R_EV.includes(k)||k==='testride'?k:_isCommunity(s)?'community':'jcc',o=_isStaffHost()?'__SITE_ORIGIN__':location.origin;return o+'/?ev='+ev+'&session='+encodeURIComponent(s.id);} // every kind opens its session (bug hunt 2026-12-09: yoga, wed, fri... gave the bare home page)
function _n6rAnnText(s,lang){
  const L=LANG[lang]||LANG.en,tt=k=>(L&&L[k])||LANG.en[k]||'';
  const ar=lang==='ar'&&String(s.title_ar||'').trim(); // the Arabic name in Arabic, as _evName (bug hunt 2026-11-18)
  const name=ar||(s.title&&!_stockEvName(s.title)?String(s.title):tt(SS_KIND_KEY[_rideKind(s)]||'evJccName'));
  let date=_ssDay(s);try{date=_fmtD(new Date(date+'T12:00:00Z'),{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'},lang==='ar'?'ar-SA-u-nu-latn-ca-gregory':'en-GB');}catch(_){}
  const tm=_timeText((parseSlots(s.bike_slots)||{})._time||''),place=String(s.location||'').trim();
  return _bkFirst(N6R_ANN[lang==='ar'?'ar':'en'].replace('{0}',name).replace('{1}',date).replace('{2}',tm).replace('{3}',place?' · '+place:'').replace('{4}',String(_ssS(s).left)).replace('{5}',_n6rBookLink(s)));
}
function _n6rDlg(id,title,body,foot){
  const host=document.getElementById('confirm-modal');if(!host)return null;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__ssCust_bg',_EV,_EL)}"><div class="modal-box n6r-dlg" role="dialog" aria-modal="true" aria-labelledby="${id}-t">
    <div class="modal-title" id="${id}-t">${title}</div>${body}
    <div class="modal-footer">${foot||`<button type="button" class="btn-primary" data-on-click="${_on('closeConfirm')}">${t('ssDoneBtn')}</button>`}</div></div></div>`;
  return host;
}
function _n6rAnnOpen(sid){
  const s=_sessGet(sid);if(!s)return;
  const box=(id,lbl,v,dir)=>`<div class="form-group"><label for="${id}">${esc(lbl)}</label><textarea id="${id}" rows="4" dir="${dir}" class="n6r-ta">${esc(v)}</textarea>
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_n6rCopy',id)}">${t('n6rCopy')}</button></div>`;
  _n6rDlg('n6r-ann',esc(t('n6rAnnTitle'))+' · '+esc(_evName(s)+' '+shortDate(_ssDay(s))),
    `<div class="ss-cust-sub">${t('n6rAnnSub')}</div>${box('n6r-ann-en',t('tplEnglish'),_n6rAnnText(s,'en'),'ltr')}${box('n6r-ann-ar',t('tplArabic'),_n6rAnnText(s,'ar'),'rtl')}
    <div class="form-group"><label for="n6r-ann-link">${t('n6rAnnLink')}</label><input id="n6r-ann-link" type="text" readonly dir="ltr" value="${esc(_n6rBookLink(s))}">
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_n6rCopy','n6r-ann-link')}">${t('n6rCopy')}</button></div>`);
}
async function _n6rCopy(id){
  const el=document.getElementById(id);if(!el)return;
  try{await navigator.clipboard.writeText(el.value||'');toast(t('n6rCopied'),'success');}
  catch(_){try{el.focus();el.select();}catch(__){}toast(t('n6rCopyHand'),'info');}
}

// ── SS14 the calendar: a week on a phone, a pop-up over it, fill colours, + on every day ahead, drag to another day ──
function _n6rCalWk(){return S._n6rCalMode?S._n6rCalMode==='week':_qPhone();}
function _n6rCalMode(v){S._n6rCalMode=v;renderSessions();}
function _n6rCalModeHtml(){const w=_n6rCalWk(),b=(v,k)=>`<button type="button" class="btn-sm ${(v==='week')===w?'btn-green':'btn-muted'}" aria-pressed="${(v==='week')===w}" data-on-click="${_on('_n6rCalMode',v)}">${t(k)}</button>`;return`<span class="n6r-calmode" role="group" aria-label="${esc(t('ssLayout'))}">${b('month','n6rCalMonth')}${b('week','n6rCalWeek')}</span>`;}
function _n6rCalEntry(x){
  const n=_placesTaken(x),cap=_placesCap(x),pct=cap?Math.round(n/cap*100):0,mv=_editOk('sessions')&&_ssDay(x)>=todayStr();
  return`<button type="button" class="cal-sess ev-${_evOf(x)} st-${esc(x.status||'')} n6r-f-${pct>=100?'full':pct>=80?'high':pct>0?'ok':'none'}"${mv?` draggable="true" data-on-dragstart="${_on('_n6rDragStart',_EV,x.id)}" data-on-dragend="${_on('_n6rDragEnd')}"`:''} data-on-click="${_on('_n6rCalPop',x.id)}" title="${esc(_evName(x)+_sgDot(x))} · ${n}/${cap}">${_sessMk(x,12)}<span class="cal-time">${esc(_sessStart(x))}</span><span class="cal-name">${esc(_sessShortG(x))}</span><em>${n}/${cap}</em><i class="n6r-cbar" aria-hidden="true" data-cssv="${_cssv({'--n6r-w':Math.min(100,pct)+'%'})}"></i></button>`;
}
function _n6rCalDrop(iso,today){return iso>=today&&_editOk('sessions')?` data-on-dragover="${_on('_n6rDragOver',_EV)}" data-on-drop="${_on('_n6rDrop',_EV,iso)}"`:'';}
function _n6rCalAdd(iso,today){return iso>=today&&_editOk('sessions')?`<button type="button" class="cal-add" aria-label="${esc(t('calNewOn').replace('{0}',shortDate(iso)))}" data-on-click="${_on('_calNew',iso)}">+</button>`:'';}
function _n6rCalWeekHtml(list){
  const today=todayStr(),w0=S._n6rWk0||_ssPlus(today,-new Date(today+'T12:00:00Z').getUTCDay());
  const byDay={};list.forEach(x=>{const d=_ssDay(x);(byDay[d]=byDay[d]||[]).push(x);});
  let rows='';const usual=_editOk('sessions')&&_splPlain()?_splDays():null;
  for(let i=0;i<7;i++){const iso=_ssPlus(w0,i),ss=(byDay[iso]||[]).sort((a,b)=>_sessStart(a).localeCompare(_sessStart(b)));
    rows+=`<div class="n6r-wk-day${iso===today?' today':''}${iso<today?' past':''}" data-day="${iso}"${_n6rCalDrop(iso,today)}>
      <div class="n6r-wk-h"><strong>${esc(dayLabel(DAY_NAMES[i]))}</strong> <span>${esc(shortDate(iso))}</span>${_n6rWx(iso)}${_splMarksIn(iso)}${_n6rCalAdd(iso,today)}</div>
      <div class="n6r-wk-list">${ss.map(_n6rCalEntry).join('')+_splGhosts(iso,usual)||`<span class="ss-c-muted">—</span>`}</div></div>`;}
  return`<div class="sess-cal n6r-wk">
    <div class="cal-head">
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_n6rWkMove',-7)}" aria-label="${esc(t('n6rWkPrev'))}"><span aria-hidden="true">‹</span></button>
      <strong>${esc(t('ssWeekOf').replace('{0}',shortDate(w0)))}</strong>
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_n6rWkMove',7)}" aria-label="${esc(t('n6rWkNext'))}"><span aria-hidden="true">›</span></button>
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_n6rWkMove',0)}">${t('calToday')}</button>${_n6rCalModeHtml()}
    </div><div class="n6r-wk-days">${rows}</div></div>`;
}
function _n6rWkMove(n){const today=todayStr();S._n6rWk0=n?_ssPlus(S._n6rWk0||_ssPlus(today,-new Date(today+'T12:00:00Z').getUTCDay()),n):null;renderSessions();}
function _n6rCalPop(id){
  const s=_sessGet(id);if(!s)return;
  const x=_ssS(s),ed=_editOk('sessions'),past=_ssDay(s)<todayStr();
  _n6rDlg('n6r-cp',esc(_evName(s)+' · '+shortDate(_ssDay(s))),
    `<div class="n6r-cp"><div>${esc(dayLabel(s.day)||'')} · ${_ltrH(esc(sessionTime(s)))}${_n6rWx(_ssDay(s))} ${_ssStatusBadge(s)}</div>
      <div><strong><bdi>${x.booked}/${x.cap}</bdi></strong> ${esc(t('colBookings'))} · ${x.left} ${esc(t('spotsLeft'))}${x.wl?` · ${x.wl} ${esc(t('ssCWl').toLowerCase())}`:''}</div>
      ${_n6rOutLine(s)}${_typesClosedLine(s,'sess-detail-tc')}${_n6rRotaLine(s.id)}</div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('closeBtn')}</button>
     ${ed&&!past?`<button type="button" class="btn-secondary" data-on-click="${_on('_n6rCalEdit',s.id)}">${t('editBtn2')}</button>`:''}
     <button type="button" class="btn-primary" data-on-click="${_on('_n6rCalGo',s.id)}">${t('n6rCalOpen')}</button>`);
}
function _n6rCalGo(id){closeConfirm();_calOpen(id);}
function _n6rCalEdit(id){closeConfirm();startEditSession(id);setTimeout(()=>document.getElementById('sess-edit-form')?.scrollIntoView({behavior:_sb(),block:'start'}),50);}
function _n6rDragStart(ev,id){S._n6rDrag=id;try{ev.dataTransfer.setData('text/plain',id);ev.dataTransfer.effectAllowed='move';}catch(_){}}
function _n6rDragOver(ev){if(!S._n6rDrag)return;try{ev.dataTransfer.dropEffect='move';}catch(_){}return false;} // false: the dispatcher lets the drop land
// A drop moves only the session this drag carries: a drag let go anywhere else (outside the grid, on a past day, Esc)
// left S._n6rDrag set, and a later drop of selected text or a link offered to move that old session (bug hunt 2026-11-11).
function _n6rDrop(ev,iso){try{ev.preventDefault();}catch(_){}const id=S._n6rDrag;S._n6rDrag=null;let d='';try{d=ev.dataTransfer.getData('text/plain');}catch(_){}if(id&&d===id)_n6rMove(id,iso);}
function _n6rDragEnd(){S._n6rDrag=null;}
// The move itself is the editor's: staff_move_session (20261104160000) carries every table naming the ride, and Undo
// takes it back to its own id. A database without it is told, not worked around.
function _n6rMove(id,iso){
  const s=_sessGet(id);if(!s||iso<todayStr()||_ssDay(s)===iso)return;
  const n=(_qBySession().get(id)||[]).filter(e=>e.status!=='cancelled'&&e.status!=='removed').length;
  // The clashes the editor's date move asks about (SS06) are named here too (bug hunt 2026-11-10): a drag onto a date with a
  // night of the same kind made a second one with -2 on its id unsaid, and bikes another session that day holds went twice.
  const why=_n6sClashOf({...s,session_date:iso},id);
  const body=[n?esc(_tnk('n6rMoveRiders',n).replace('{0}',String(n))):'',why.length?`<strong>${esc(t('n6sClashTitle'))}</strong><ul class="n6s-clash">${why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''].filter(Boolean).join('<br>');
  confirmDialog({title:t('n6rMoveAsk').replace('{0}',_evName(s)).replace('{1}',shortDate(_ssDay(s))).replace('{2}',shortDate(iso)),
    body,confirmLabel:t(why.length?'n6sAnywayOne':'n6rMoveGo'),confirmClass:'btn-primary',onConfirm:()=>_busyRun('n6rMove',()=>_n6rMoveDo(id,iso))});
}
async function _n6rMoveDo(id,iso){
  const s=_sessGet(id);if(!s)return;
  const from=_ssDay(s),name=_evName(s);
  // The ride's own moments go with it, as many days on or back at the same Riyadh time (_revealMove), as the editor's date
  // move takes its announce time (bug hunt 2026-11-10): its announce time, its timed opening and its go/no-go decision time.
  // Left on the old date, a Saturday ride dragged earlier never showed riders its breakfast spot, and a timed opening
  // after the new night never opened it. Undo puts them back.
  const tm={};['reveal_at','opens_at','go_decide_at'].forEach(k=>{if(s[k]){const v=_revealMove(s[k],from,iso);if(v)tm[k]=v;}});
  {const sl=parseSlots(s.bike_slots);if(sl&&sl._out)tm.bike_slots=JSON.stringify({...sl,_out:_ssPlus(String(sl._out),Math.round((Date.parse(iso)-Date.parse(from))/864e5))});} // the AlUla trip keeps its nights
  let r;try{r=await sb.rpc('staff_move_session',{p_from:id,p_to_id:iso+_sessIdSuffix(_rideKind(s),s),p_date:iso,p_exact:false});}catch(e){r={error:e};}
  if(r&&r.error&&_rpcAbsent(r.error)){toast(t('dbPending'),'error');return;}
  if(_writeErr(r,'move session'))return;
  const nid=(r&&r.data&&r.data.id)||iso+_sessIdSuffix(_rideKind(s),s);
  if(Object.keys(tm).length)_writeErr(await _sessPatch(nid,tm),'move session'); // the move stands; a refusal here is said
  _sessMoveLocal(id,nid);_n6rRotaMove(id,nid);await loadData();renderSessions();
  toast(t('n6rMoved').replace('{0}',shortDate(iso)),'success');
  pushUndo(_lgw(()=>t('n6rMoveUndo').replace('{0}',name).replace('{1}',shortDate(iso))),async()=>{
    const u=await sb.rpc('staff_move_session',{p_from:nid,p_to_id:id,p_date:from,p_exact:true});
    if(_writeErr(u,'undo move session')){await loadData();renderSessions();return false;}
    if(Object.keys(tm).length){const b={};Object.keys(tm).forEach(k=>{b[k]=s[k];});_writeErr(await _sessPatch(id,b),'undo move session');}
    _sessMoveLocal(nid,id);_n6rRotaMove(nid,id);await loadData();renderSessions();
  });
  return nid; // the id the server gave the moved ride (a date that already holds one of its kind gets "-2"): the Saturday ride's move sends its notice to it
}

// ── SS16 the new-session form opens clean every way in, then takes what it can from the last ride of its kind ──
function _n6rNsOpen(date,fill){ // fill: what the caller lays over the clean form (a business message's group, _smMakeSess)
  if(!_editOk('sessions'))return; // an account that cannot change Sessions is offered no new-session form (it was refused only on save)
  if(_sessDraftOn()&&_draftAsk('sessions',()=>_n6rNsOpen(date,fill)))return; // a session form typed in and not saved, which this one takes the place of: asked first
  _n6sFormReset();Object.assign(S,{showAddSession:true,nsAddonsOpen:false,editSessionId:null,_nsTplId:null,_vsf:null,newSessEvent:'jcc',newSessLockers:true,newSessDate:date||'',newSessRepeat:'1',newSessDays:[],
    newSessTitle:'',newSessTitleAr:'',newSessDesc:'',newSessPrice:'',newSessOpenAll:true,newSessReveal:'',newSessRevealMan:false,newSessKm:{},newSessLvl:{},newSessOne:false,newSessMore:{},newSessInv:'',newSessLocation:'',_nsAuto:null,_nsFilledFrom:null},_nsFillBlank());
  if(fill)S.newSessEvent=fill.newSessEvent;
  _nsFill();if(fill)Object.assign(S,fill);renderSessions();
}

// ── SS18 promo codes for one session or one kind, and what each has given ──
// null: no code yet to tell whether the database has the columns; false: it has not.
function _n6rPcScopeCols(){const l=S.promoCodes||[];return l.length?('session_id' in l[0]):null;}
function _n6rPcSet(k,v){S[k]=v||'';}
function _n6rPcFields(){
  if(_n6rPcScopeCols()===false)return`<div class="n6r-hint">${t('n6rPcLater')}</div>`;
  const today=todayStr(),ss=allSessions().filter(s=>s.status!=='deleted'&&(_ssDay(s)>=today||s.id===S._pcSess)).sort(_sessOrder).slice(0,150);
  return`<div class="form-row">
    <div class="form-group"><label for="pc-sess-spk">${t('n6rPcSess')}</label>${_spk(`<select id="pc-sess" aria-label="${esc(t('n6rPcSess'))}" data-on-change="${_on('_n6rPcSet','_pcSess',_P('value'))}"><option value="">${t('n6rPcAnySess')}</option>${ss.map(s=>`<option value="${esc(s.id)}"${S._pcSess===s.id?' selected':''}>${esc(_sessLabel(s))}</option>`).join('')}</select>`)}</div>
    <div class="form-group"><label for="pc-rk">${t('n6rPcKind')}</label><select id="pc-rk" data-on-change="${_on('_n6rPcSet','_pcRk',_P('value'))}"><option value="">${t('n6rPcAnyKind')}</option>${Object.keys(SS_KIND_KEY).map(k=>`<option value="${k}"${S._pcRk===k?' selected':''}>${esc(_ssKindName(k))}</option>`).join('')}</select></div>
  </div>`;
}
function _n6rPcScopeText(c){
  const b=[];
  if(c.session_id){const s=_sessGet(c.session_id);b.push(t('n6rPcOnly').replace('{0}',s?shortDate(_ssDay(s))+' '+_evName(s):String(c.session_id)));}
  if(c.ride_kind)b.push(t('n6rPcOnly').replace('{0}',_ssKindName(c.ride_kind)));
  return b;
}
// What a code took off the bookings this device holds that carry it (cancelled ones gave it back).
function _n6rPcUse(c){
  const lc=String(c.code||'').toLowerCase();let off=0;
  getQueue().forEach(e=>{if(!e.promoCode||String(e.promoCode).toLowerCase()!==lc||e.status==='cancelled'||e.status==='removed')return;
    const seat=_evSeatPrice(_sessGet(e.sessionId),e),base=seat!=null?seat:priceForEntryType(e,e.typePreference||'Any');off+=Math.max(0,(Number(base)||0)-(Number(e.price)||0));});
  return Math.round(off*100)/100;
}
function _n6rPcUseCell(c){return`<bdi>${Number(c.uses)||0}</bdi> · ${_money(_n6rPcUse(c))}`;}
