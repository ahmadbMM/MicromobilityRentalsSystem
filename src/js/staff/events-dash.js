// ── Events: what the Dashboard and Bookings show of them (options 58 and 64, 2026-12-30, 20261231170800) ──
// staff_event_brief answers three things in one read, once a minute at most: this account's own event tasks that are due
// (mine), how many tasks each event has left (left, by session) and the switch that stops new bookings (stop). A database
// without the function draws none of it. The event window itself and the switch's pop-up are the events part (events.js).
const EVX_RACE=['runher','defe5k','rm10k','vlap','arena','ktri','t100r'],EVX_TRIP=['alula','ktbus'];
function _evxKind(s){const k=s?_rideKind(s):'';return EVX_RACE.includes(k)?'race':EVX_TRIP.includes(k)?'trip':'';}
function _evxB(){const u=_scMe();if(!S._evb||S._evb.u!==u)S._evb={u,at:0,busy:false,off:false,d:null};return S._evb;}
function _evxAsk(force){
  const B=_evxB();if(!sb||B.off||B.busy||(!force&&Date.now()-B.at<60000))return;
  B.busy=true;B.at=Date.now();
  Promise.resolve(sb.rpc('staff_event_brief')).catch(e=>({error:e})).then(r=>{
    B.busy=false;if(S._evb!==B)return;
    if(r.error||!r.data||r.data.ok!==true){if(r.error&&_rpcAbsent(r.error))B.off=true;return;}
    const was=JSON.stringify(B.d);B.d=r.data;
    if(was===JSON.stringify(B.d)||S.view!=='staff')return;
    if(S.staffTab==='dashboard')renderDashboard();
    _evxMarks();
  });
}
function _evxLeft(sid){const d=_evxB().d,x=d&&d.left&&_own(d.left,sid)?d.left[sid]:null;return x&&x.n>0?x:null;}
function _evxLeftTx(sid){const x=_evxLeft(sid);return x?' · '+t('evxLeft').replace('{0}',x.n):'';}
function _evxMarks(){document.querySelectorAll('[data-evx]').forEach(el=>{const sid=el.getAttribute('data-evx');el.textContent=_evxLeftTx(sid);const x=_evxLeft(sid);el.classList.toggle('evx-late',!!(x&&x.late));});}
// The way into an event's window, on its Bookings and its Sessions card: '' for a session that is no race or trip.
function _evxBtn(sid,cls){
  const s=_sessGet(sid);if(!_evxKind(s)||!_deskTabOk('queue'))return'';
  _evxAsk();const x=_evxLeft(sid);
  return`<button type="button" class="${cls||'btn-sm btn-secondary rq-nw'} evx-btn" data-on-click="${_on('_evxOpen',sid)}">${_artIcon('flag',13)} ${esc(t('evxBtn'))}<span class="evx-n${x&&x.late?' evx-late':''}" data-evx="${esc(sid)}">${esc(_evxLeftTx(sid))}</span></button>`;
}
// The red line while new bookings are stopped: every staff member sees it, admins change it or open bookings again.
function _bstStaff(){const d=_evxB().d,b=d?d.stop:(_BIZ||{}).book_stop;return b&&Date.parse(b.until)>Date.now()?b:null;}
function _bstDash(){
  _evxAsk();
  const b=_bstStaff();if(!b)return'';
  return`<div class="form-section dash-card bst-card" data-dash="stop" role="status"><h2 class="form-title">${_artIcon('warn',18)} ${esc(t('bstOn').replace('{0}',_revealWhen({reveal_at:b.until})))}</h2>
    ${[['en',b.en],['ar',b.ar]].filter(x=>x[1]).map(([l,x])=>`<p lang="${l}" dir="${l==='ar'?'rtl':'ltr'}">${esc(x)}</p>`).join('')}
    ${isAdmin()?`<div class="dash-actions"><button type="button" class="btn-secondary" data-on-click="${_on('_bstOpen')}">${esc(t('bstChange'))}</button><button type="button" class="btn-primary" data-on-click="${_on('_bstOff')}">${esc(t('bstOffBtn'))}</button></div>`:''}</div>`;
}
function _bstQuick(){return isAdmin()&&!_evxB().off&&!_bstStaff()?`<button type="button" class="btn-secondary bst-quick" data-on-click="${_on('_bstOpen')}">${_artIcon('warn',15)} ${esc(t('bstBtn'))}</button>`:'';}
// This account's own tasks that are due today or late, on any event; a ticked one stays, struck, until the next look.
function _evxDash(){
  const d=_evxB().d,L=(d&&d.mine)||[];if(!L.length)return'';
  const today=todayStr();
  return`<div class="form-section dash-card" data-dash="evtasks"><h2 class="form-title">${esc(t('evxMine'))}</h2><ul class="evx-list">${L.map(x=>{
    const late=!x.done_at&&x.due&&x.due<today,s=_sessGet(x.sid),nm=(s&&_evName(s))||x.sid;
    return`<li class="evx-task${x.done_at?' evx-done':''}"><button type="button" class="evx-tick" role="checkbox" aria-checked="${x.done_at?'true':'false'}" aria-label="${esc(x.title)}" data-on-click="${_on('_evxTick',x.id)}">${x.done_at?_tk(14):''}</button>
      <${_deskTabOk('queue')?`button type="button" data-on-click="${_on('_evxOpen',x.sid,'plan')}"`:'div'} class="evx-tx"><b dir="auto">${esc(x.title)}</b><small><bdi>${esc(nm)}</bdi> · ${late?`<span class="evx-late">${esc(t('evxLate'))} · ${esc(shortDate(x.due))}</span>`:esc(x.due===today?t('mrToday'):shortDate(x.due))}</small></${_deskTabOk('queue')?'button':'div'}></li>`;}).join('')}</ul></div>`;
}
async function _evxTick(id){
  const B=_evxB(),x=B.d&&(B.d.mine||[]).find(y=>String(y.id)===String(id));if(!x||x.busy)return;
  const done=!x.done_at;x.busy=true;x.done_at=done?new Date().toISOString():null;renderDashboard();
  // their own task: done or not is theirs to say from the Dashboard, whatever sections they may change
  let r;try{r=await _roFree(()=>sb.rpc('staff_event_task_set',{p_id:x.id,p_patch:{done}}));}catch(e){r={error:e};}
  x.busy=false;
  if(_writeErr(r,'event task')||!r.data||r.data.ok!==true){x.done_at=done?null:new Date().toISOString();if(!r.error)toast(t('evxGone'),'error');if(!r.error||S.staffTab==='dashboard')renderDashboard();return;}
  const l=B.d.left&&B.d.left[x.sid];if(l){l.n+=done?-1:1;if(x.due<todayStr())l.late+=done?-1:1;}
  logAction(_lgw(()=>`${t(done?'evxDoneLog':'evxUndoneLog')}: ${x.title}`));
}
