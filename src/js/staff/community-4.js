// A People-part entry: the account window's pieces below ride in the People part, fetched through this function's stand-in.
function _n6pAhLoad(){return[_n6pAhBar,_n6pAhStage,_pplStageChip,_n6pDetails,_n6pNotesHtml,_n6pAhSig,_n6qAhExtra,_n6qAhFacts,_n6qTlHost,_tlPane,_tlFill,_sgAhSec,_menBell,_arCount,_refAhSec,_fupAhSec,_walAhSec,_pkAhSec,_fupBell,_fupDue,_prdAhSec,_prdWith,_prdBell,_mraAhSec].length;}
// ── Follow-ups on a person (staff round s10, second batch "extras", migration 20261111180700) ──
// A due date and a note set from the account window's More actions (Follow up), for staff with People. Shown in the
// window's Account part (its open ones), in People > Activity > Follow-ups (Open / Done, Mark done), as a bell line for
// each one due today or overdue (NT_KINDS_OFF 'fup', again each day until it is done) and as a count in the Dashboard's
// "Waiting on the office". The database stamps who set it and who marked it done. S._fup: rows (id -> row, open ones and
// the done ones read), at / got (scope -> when asked / landed), miss (no table yet), v (bumped on a change: the window's
// signature). Narrow reads: the open ones due by today (the bell and the Dashboard, at most every five minutes and when the
// day turns), one account's open ones (its window, again after two minutes), every open one or the latest 50 done (the
// list, again after a minute). Never a poll of its own: the reads ride on the bell's and the pages' own repaints.
function _fup(){return S._fup||(S._fup={rows:new Map(),at:{},got:{},bad:{},miss:false,v:0});}
function _fupNeed(sc,ttl){const o=_fup(),k=sc+'@'+todayStr(),at=o.at[k];if(o.miss||!sb||!_deskTabOk('community')||(at&&Date.now()-at<ttl))return;o.at[k]=Date.now();_fupLoad(sc,k);}
// what a read's answer stands for: the rows it replaces (a row gone from it was done or removed on another desk)
function _fupIn(sc,r){const d=todayStr();return sc==='due'?!r.done_at&&String(r.due_on)<=d:sc==='open'?!r.done_at:sc==='done'?!!r.done_at:!r.done_at&&String(r.customer_id)===sc.slice(2);}
async function _fupLoad(sc,k){
  const o=_fup();let q=sb.from('account_followups').select();
  // The due and open ones are read whole, page by page (bug hunt 2026-12-09): capped at 200 / 500, the newest due ones
  // dropped off the bell and the Dashboard's count.
  const all=sc==='due'||sc==='open';
  if(!all)q=sc==='done'?q.not('done_at','is',null).order('done_at',{ascending:false}).limit(50):q.eq('customer_id',sc.slice(2)).is('done_at',null).order('due_on').limit(100);
  let r;try{r=all?await _pagedAll(()=>{const x=sb.from('account_followups').select().is('done_at',null);return(sc==='due'?x.lte('due_on',todayStr()):x).order('due_on').order('id');}):await q;}catch(e){r={error:e};}
  if(!r||r.error){if(/PGRST205|42P01/.test(String((r&&r.error&&r.error.code)||'')))o.miss=true;else o.bad[k]=1;_fupPaint();return;} // asked again after its wait, or from the list's Try again
  // A read that brought nothing new repaints nothing (full review 2026-12-22): each one rebuilt the open account window,
  // the page behind it and the bell. The lists and the bell wait on a scope's first answer; an account's window does not.
  const key=()=>[...o.rows.values()].filter(x=>_fupIn(sc,x)).map(x=>JSON.stringify(x)).sort().join(),was=key(),quiet=!o.bad[k]&&(!!o.got[k]||sc.startsWith('c:'));
  delete o.bad[k];
  for(const[id,x]of o.rows)if(_fupIn(sc,x))o.rows.delete(id);
  (r.data||[]).forEach(x=>{if(x&&_fupIn(sc,x))o.rows.set(String(x.id),x);});
  o.got[k]=1;if(quiet&&key()===was)return;
  _fupPaint();
}
// Everything that shows follow-ups follows a change: the account window, the list, the Dashboard, the bell.
function _fupPaint(){
  _fup().v++;
  if(S._ah){S._ah.sig=null;try{_ahRender();}catch(_){}}
  if(S.view==='staff'&&S.staffTab==='community'&&(S.communityTab==='followups'||S.communityTab==='atrisk'||S.communityTab==='overview'))renderCommunity(); // the overview's Needs you today too
  if(S.view==='staff'&&S.staffTab==='dashboard')renderDashboard();
  _ntkOut=null;try{_ntSync();}catch(_){} // the bell's kinds are kept until a list they read moves: this one is not among them
}
function _fupOpenRows(f){return[..._fup().rows.values()].filter(r=>!r.done_at&&(!f||f(r))).sort((a,b)=>String(a.due_on).localeCompare(String(b.due_on))||(a.id-b.id));}
function _fupDueRows(){const d=todayStr();return _fupOpenRows(r=>String(r.due_on)<=d);}
function _fupWho(r){const c=_custById(r.customer_id);return(c&&(c.name||c.email))||'—';}
// The bell (People staff): one line per follow-up due today or overdue, its id carrying the day so an overdue one comes
// back each morning until it is done.
function _fupBell(add){
  if(!_deskTabOk('community'))return;_fupNeed('due',3e5);
  const o=_fup(),d=todayStr();
  const me=_prdMe();
  add('fup',_fupMineDue(me).map(r=>({id:r.id+'|'+d,txt:t(String(r.due_on)<d?'ntiFupLate':'ntiFup').replace('{0}',_fupWho(r)).replace('{1}',String(r.note||'').slice(0,80)),at:r.created_at,go:['openAccountHistory',String(r.customer_id)]})),'ntFup','warn',['_on_goCommunity','followups'],!o.miss&&!!o.got['due@'+d]);
}
// The Dashboard's "Waiting on the office" and the People nav's count.
// Due today or late, and this account's or nobody's: the bell's lines, the People pill's and the Dashboard's count alike
// (people round 2026-12-17: the pill counted every desk's while the bell counted mine and unassigned).
function _fupMineDue(me){me=me==null?_prdMe():me;return _fupDueRows().filter(r=>!r.assignee||String(r.assignee)===me);}
function _fupDue(){if(!_deskTabOk('community'))return 0;_fupNeed('due',3e5);return _fupMineDue().length;}
function _fupWhen(r){const d=todayStr(),due=String(r.due_on||'');return due<d?t('afuLate').replace('{0}',shortDate(due)):due===d?t('afuDueToday'):t('afuDueOn').replace('{0}',shortDate(due));}
function _fupLi(r,who){
  const late=!r.done_at&&String(r.due_on)<todayStr(),ed=_editOk('community');
  return`<li class="fup-li${late?' fup-late':''}" data-fup="${esc(String(r.id))}"><div class="fup-main">${who?`${_pbBox('fup',r.customer_id,_fupWho(r))}<button type="button" class="fup-who" data-on-click="${_on('openAccountHistory',String(r.customer_id))}">${esc(_fupWho(r))}</button> · `:''}<b class="fup-when">${esc(r.done_at?t('afuDoneBy').replace('{0}',r.done_by_name||'—').replace('{1}',fmtStamp(r.done_at)):_fupWhen(r))}</b></div>
    <div class="fup-note">${esc(r.note||'')}</div>
    <div class="sc-meta">${r.assignee?`<span class="fup-for">${esc(t('afuForLine').replace('{0}',_prdName(r.assignee)||'—'))}</span> · `:''}${esc(t('afuBy').replace('{0}',r.created_by_name||'—'))} · ${esc(fmtStamp(r.created_at))}${ed||isAdmin()?`<span class="fup-acts">${ed&&!r.done_at?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_fupDone',String(r.id))}">${esc(t('afuDone'))}</button>`:''}${isAdmin()?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_fupDel',String(r.id))}">${esc(t('scDeleteBtn'))}</button>`:''}</span>`:''}</div></li>`;
}
// The account window's Account part: the account's open follow-ups (none: nothing drawn; Follow up is in More).
function _fupAhSec(cid){
  if(!_deskTabOk('community'))return'';cid=String(cid);_fupNeed('c:'+cid,12e4);
  const l=_fupOpenRows(r=>String(r.customer_id)===cid);
  return l.length?`<div class="bdg-strip-sec fup-ah"><div class="bdg-strip-h">${esc(t('afuTab'))} <span class="ah-n">${l.length}</span></div><ul class="fup-list">${l.map(r=>_fupLi(r)).join('')}</ul></div>`:'';
}
// People > Activity > Follow-ups: the open ones (due first), or the latest done.
function _fupList(){
  const o=_fup(),pk=S._fupV==='done'||S._fupV==='mine'?S._fupV:'open',v=pk==='done'?'done':'open',d=todayStr(),me=_prdMe();_fupNeed(v,6e4);
  const pill=(k,l)=>`<button type="button" class="filter-pill${pk===k?' active':''}" aria-pressed="${pk===k}" data-on-click="${_on('_fupView',k)}">${esc(l)}</button>`;
  const head=`<div class="filter-row cmy-nav fup-pills">${pill('open',t('afuOpenV'))}${pill('mine',t('afuMineV'))}${pill('done',t('afuDoneV'))}</div>`; // Mine: the open ones for this staffer (people round)
  if(o.miss)return head+_emptyState(esc(t('dbPending')));
  if(!o.got[v+'@'+d])return head+(o.bad[v+'@'+d]?_loadErr(esc(t('errConnection')),_on('_fupRetry',v)):skeletonList());
  const l=v==='done'?[...o.rows.values()].filter(r=>r.done_at).sort((a,b)=>String(b.done_at).localeCompare(String(a.done_at))):_fupOpenRows(pk==='mine'?r=>String(r.assignee||'')===me:null);
  const bar=`<div class="filter-row fup-pb">${_pbBar('fup',l.map(r=>String(r.customer_id)),'_fupCsv')}</div>`; // select + CSV (people round, 26)
  return head+bar+(l.length?`<ul class="fup-list fup-page">${l.map(r=>_fupLi(r,1)).join('')}</ul>`:_emptyState(esc(t(v==='done'?'afuNoneDone':'afuNone')),{icon:'bell'}));
}
function _fupView(k){S._fupV=k;renderCommunity();}
function _fupRetry(v){const o=_fup(),k=v+'@'+todayStr();delete o.at[k];delete o.bad[k];renderCommunity();}
// Follow up: a centred pop-up over the account window, with the day it is due (tomorrow unless changed) and the note.
async function _fupOpen(cid){
  const c=_custById(cid),m=document.getElementById('confirm-modal');if(!c||!m)return;
  if(_fup().miss){toast(t('dbPending'),'error');return;}
  _prdLoad();
  const ch=await _prdChoices(),ow=_prdOwnerOf(cid),def=ow?String(ow.owner_id):''; // who it is for: the account's owner unless changed (people round, 8)
  const forOpts=ch?[['',t('afuForAll')],...ch.map(p=>[p.id,p.name])]:null;
  S._fupCid=String(cid);
  const d=todayStr(),tm=fmtDate(new Date(Date.parse(d+'T12:00:00+03:00')+864e5));
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_confirmDialog_1",_EV,_EL)}">
    <div class="confirm-box fup-box" role="dialog" aria-modal="true" aria-labelledby="fup-t">
      <div class="chrome-dh10"><h2 class="chrome-dt" id="fup-t">${esc(t('afuBtn')+' · '+(c.name||c.email||''))}</h2>
        <button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody fup-form">
        <label class="fup-lbl" for="fup-due">${esc(t('afuDue'))}</label><input id="fup-due" type="date" min="${d}" value="${tm}">
        <label class="fup-lbl" for="fup-note">${esc(t('afuNote'))}</label><textarea id="fup-note" rows="3" maxlength="500"></textarea>
        ${forOpts?`<label class="fup-lbl" for="fup-for">${esc(t('afuFor'))}</label><select id="fup-for">${forOpts.map(([v,l])=>`<option value="${esc(v)}"${v===def?' selected':''}>${esc(l)}</option>`).join('')}</select>`:''}
        <div id="fup-err" class="fup-err" role="alert"></div>
      </div>
      <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary" id="fup-save" data-on-click="${_on("_fupSave")}">${esc(t('afuSave'))}</button></div>
    </div></div>`;
  setTimeout(()=>{const n=document.getElementById('fup-note');if(n)n.focus();},20);
}
async function _fupSave(){
  const cid=S._fupCid,er=document.getElementById('fup-err');if(!cid||S._fupBusy)return;
  const due=String((document.getElementById('fup-due')||{}).value||''),note=String((document.getElementById('fup-note')||{}).value||'').trim().slice(0,500);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(due)||due<todayStr()){if(er)er.textContent=t('afuNeedDate');return;}
  if(!note){if(er)er.textContent=t('afuNeedNote');return;}
  S._fupBusy=true;let r;
  const who=String((document.getElementById('fup-for')||{}).value||'');
  try{r=await sb.from('account_followups').insert(who?{customer_id:cid,due_on:due,note,assignee:who}:{customer_id:cid,due_on:due,note}).select();}catch(e){r={error:e};}
  S._fupBusy=false;
  if(r&&r.error&&/PGRST205|42P01/.test(String(r.error.code||''))){_fup().miss=true;closeConfirm();toast(t('dbPending'),'error');return;}
  if(_writeErr(r,'follow-up'))return;
  const row=r&&Array.isArray(r.data)&&r.data[0];
  if(row)_fup().rows.set(String(row.id),row);
  closeConfirm();
  logAction(_lgw(()=>`${t('afuLog')}: ${_fupWho({customer_id:cid})} · ${shortDate(due)} · ${note.slice(0,60)}`),{k:'followup',e:'customer',id:cid});
  _fupPaint();
}
// Mark done: the database stamps who and when; a refusal is said (an update RLS turns away answers no row).
async function _fupDone(id){
  const o=_fup(),r0=o.rows.get(String(id));if(!r0||S._fupBusy)return;
  S._fupBusy=true;let r;
  try{r=await sb.from('account_followups').update({done_at:new Date().toISOString()}).eq('id',r0.id).select();}catch(e){r={error:e};}
  S._fupBusy=false;
  if(_writeErr(r,'follow-up done'))return;
  const row=r&&Array.isArray(r.data)&&r.data[0];
  if(!row){_writeErr({error:{code:'42501',message:'refused'}},'follow-up done');return;}
  o.rows.set(String(row.id),{...r0,...row,done_at:row.done_at||new Date().toISOString(),done_by_name:row.done_by_name||S._meName||_opName()||''});
  logAction(_lgw(()=>`${t('afuLogDone')}: ${_fupWho(r0)} · ${String(r0.note||'').slice(0,60)}`),{k:'followup',e:'customer',id:r0.customer_id});
  _fupPaint();
  _fupNextOpen(r0);
}
// After Mark done (people round 2026-12-17, item 25): "Next follow-up?" in a centred pop-up: none, in a week or in a
// month. A pick sets a new one on the account with the same note and the same person it is for.
function _fupNextOpen(r0){
  const m=document.getElementById('confirm-modal');if(!m||!r0)return;
  S._fupNext=r0;
  const b=(k,l,cls)=>`<button type="button" class="${cls} fup-nx" data-on-click="${_on('_fupNextGo',k)}">${esc(t(l))}</button>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_confirmDialog_1",_EV,_EL)}">
    <div class="confirm-box fup-box" role="dialog" aria-modal="true" aria-labelledby="fup-nx-t">
      <div class="chrome-dh10"><h2 class="chrome-dt" id="fup-nx-t">${esc(t('afuNextQ'))}</h2>
        <button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody"><div class="am-meta">${esc(_fupWho(r0)+' · '+String(r0.note||'').slice(0,120))}</div><div id="fup-err" class="fup-err" role="alert"></div></div>
      <div class="chrome-dact fup-nx-row">${b('','afuNextNone','btn-secondary')}${b('w','afuNextWeek','btn-primary')}${b('m','afuNextMonth','btn-primary')}</div>
    </div></div>`;
}
async function _fupNextGo(k){
  const r0=S._fupNext;if(!r0||S._fupBusy)return;
  if(!k){S._fupNext=null;closeConfirm();return;}
  const d=new Date(Date.parse(todayStr()+'T12:00:00Z'));
  if(k==='w')d.setUTCDate(d.getUTCDate()+7);
  // the same day next month, or that month's last day (full review 2026-12-22): 31 January gave 3 March
  else{const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));}
  const due=d.toISOString().slice(0,10),cid=String(r0.customer_id),note=String(r0.note||'').slice(0,500)||t('afuTab');
  S._fupBusy=true;let r;
  try{r=await sb.from('account_followups').insert(r0.assignee?{customer_id:cid,due_on:due,note,assignee:r0.assignee}:{customer_id:cid,due_on:due,note}).select();}catch(e){r={error:e};}
  S._fupBusy=false;
  if(r&&r.error){const er=document.getElementById('fup-err');if(er)er.textContent=_errMessage(r.error);_writeErr(r,'follow-up next');return;}
  const row=r&&Array.isArray(r.data)&&r.data[0];
  if(row)_fup().rows.set(String(row.id),row);
  S._fupNext=null;closeConfirm();
  logAction(_lgw(()=>`${t('afuLog')}: ${_fupWho({customer_id:cid})} · ${shortDate(due)} · ${note.slice(0,60)}`),{k:'followup',e:'customer',id:cid});
  toast(t('afuDueOn').replace('{0}',shortDate(due)),'success');
  _fupPaint();
}
// The clock on an account's row while it has an open follow-up (people round, 25): when it is due on hover and to a
// screen reader; late ones in the warning colour. The list asks for the open ones once a minute (_fupNeed).
function _fupClock(cid){
  if(!_deskTabOk('community'))return'';_fupNeed('open',6e4);
  const l=_fupOpenRows(r=>String(r.customer_id)===String(cid));if(!l.length)return'';
  const r=l[0],late=String(r.due_on)<todayStr(),tip=t('afuTab')+': '+_fupWhen(r);
  return`<span class="fup-clock${late?' fup-clock-late':''}" role="img" title="${esc(tip)}" aria-label="${esc(tip)}">${_artIcon('clock',12)}</span>`;
}
async function _fupDel(id){
  const o=_fup(),r0=o.rows.get(String(id));if(!r0||!isAdmin())return;
  if(!await askConfirm({title:t('afuDelQ'),body:esc(String(r0.note||'').slice(0,200)),confirmLabel:t('scDeleteBtn'),confirmClass:'btn-red'}))return;
  let r;try{r=await sb.from('account_followups').delete().eq('id',r0.id).select('id');}catch(e){r={error:e};}
  if(_writeErr(r,'follow-up delete'))return;
  if(!(r&&r.data||[]).length){_writeErr({error:{code:'42501',message:'refused'}},'follow-up delete');return;}
  o.rows.delete(String(id));
  logAction(_lgw(()=>`${t('afuLog')}: ${t('scDeleteBtn')} · ${_fupWho(r0)} · ${String(r0.note||'').slice(0,60)}`),{k:'followup',e:'customer',id:r0.customer_id});
  _fupPaint();
}
// ── Messages sent: the WhatsApp chats staff opened to this person (s10b), from the shared log (staff_actions kind
// 'whatsapp' on the account or one of its bookings) and this device's lines not in it yet (by their client id). Read with
// the window, again after two minutes; the newest ten, who sent which and when.
function _wal(){return S._wal||(S._wal={rows:new Map(),at:new Map(),v:0});}
function _walMine(cid,m,bids){return!!m&&m.kind==='whatsapp'&&((m.entity==='account'&&String(m.entity_id)===cid)||(m.entity==='booking'&&bids.has(String(m.entity_id))));}
function _walBids(cid){return new Set(getQueue().filter(e=>String(e.customerId)===cid).map(e=>String(e.id)));}
function _walAhSec(cid){
  cid=String(cid);const W=_wal(),at=W.at.get(cid);
  if(!at||Date.now()-at>12e4){W.at.set(cid,Date.now());_walLoad(cid);}
  const bids=_walBids(cid),seen=new Set(),l=[];
  (W.rows.get(cid)||[]).forEach(r=>{if(r.client_id)seen.add(r.client_id);l.push({ts:Date.parse(r.at)||0,lbl:_lgwSay(_lgwRead(r.view),r.action),by:r.who});});
  (S.fullLog||[]).forEach(i=>{if(_walMine(cid,i.m,bids)&&!seen.has(i.cid))l.push({ts:i.ts,lbl:_lgwSay(i.p,i.label),by:i.by});});
  if(!l.length)return'';
  l.sort((a,b)=>b.ts-a.ts);
  return`<div class="bdg-strip-sec wal-ah"><div class="bdg-strip-h">${esc(t('walTitle'))} <span class="ah-n">${l.length}</span></div><ul class="wal-list">${l.slice(0,10).map(x=>`<li class="wal-li"><span class="wal-what">${esc(String(x.lbl||'').replace(/^WhatsApp: /,''))}</span><span class="sc-meta">${esc((x.by||t('scStaff'))+' · '+fmtStamp(new Date(x.ts).toISOString()))}</span></li>`).join('')}</ul></div>`;
}
async function _walLoad(cid){
  const W=_wal();if(!sb)return;
  const bids=[..._walBids(cid)].slice(-100),qv=v=>'"'+String(v).replace(/["\\]/g,'')+'"';
  const run=cols=>sb.from('staff_actions').select(cols).eq('kind','whatsapp').or(`and(entity.eq.account,entity_id.eq.${qv(cid)})${bids.length?`,and(entity.eq.booking,entity_id.in.(${bids.map(qv).join(',')}))`:''}`).order('at',{ascending:false}).limit(30);
  let r;try{r=await run('at,action,who,view,kind,entity,entity_id,client_id');}catch(e){r={error:e};} // client_id since 20261111180100
  if(!r||r.error)return; // asked again with the window after two minutes
  const b=new Set(bids),nw=(r.data||[]).filter(x=>_walMine(cid,x,b)),same=JSON.stringify(W.rows.get(cid)||[])===JSON.stringify(nw);
  W.rows.set(cid,nw);if(same)return; // nothing new: the window stays as it is
  W.v++;
  if(S._ah&&String(S._ah.custId)===cid){S._ah.sig=null;try{_ahRender();}catch(_){}}
}
// ── Passkeys (N06, the user's "do all" of the Store and Experiences report, 2026-11-18; B7, migration 20261119300100, staging) ──
// An account's passkeys on its window, from staff_passkeys whatever the switch (account.passkeys) says: staff help a rider
// either way. Each one: its password manager or device, added, last used, Synced, "Possible copy" when the database refused
// a sign-in whose counter went backwards (counter_flag_at), "Signed out" when its session ended (it goes at its next use).
// Remove one, or Remove all (staff_passkey_remove), for a lost phone or a rider who asks; the database logs it in the
// customer's activity. Only where the database has the store (the passkeys need its server key), and never asked again on
// a page whose database answers without the function. Read with the window, again after two minutes.
const PK_BRANDS={icloud:'iCloud Keychain',google:'Google Password Manager','chrome-mac':'Chrome on Mac',windows:'Windows Hello',samsung:'Samsung Pass','1password':'1Password',bitwarden:'Bitwarden',iphone:'iPhone',ipad:'iPad',chromebook:'Chromebook',mac:'Mac'};
function _pkLabel(k){return PK_BRANDS[k]||t({android:'pkAndroid','windows-pc':'pkWinPc',linux:'pkLinux'}[k]||'pkOther');}
function _pkO(){return S._pkO||(S._pkO={m:new Map(),at:new Map(),gone:false});}
function _pkAhSec(cid){
  cid=String(cid);const o=_pkO();if(!S._storeReady||o.gone)return'';
  const at=o.at.get(cid);if(!at||Date.now()-at>12e4){o.at.set(cid,Date.now());_pkLoad(cid);}
  const L=o.m.get(cid)||[];
  if(!L.length)return o.err&&o.err.has(cid)?`<div class="bdg-strip-sec pk-ah"><div class="bdg-strip-h">${esc(t('pkTitle'))}</div>${_loadErr(esc(t('errConnection')),_on('_pkRetry',cid),{cls:'pk-err'})}</div>`:'';
  const w=_editOk('community'),d=x=>x?shortDate(_ksaDay(x)):'';
  return`<div class="bdg-strip-sec pk-ah"><div class="bdg-strip-h">${esc(t('pkTitle'))} <span class="ah-n">${L.length}</span>${w&&L.length>1?` <button type="button" class="btn-sm btn-muted pk-all" data-on-click="${_on('_pkRemove',cid,'')}">${esc(t('pkRemoveAll'))}</button>`:''}</div>
    <ul class="pk-list">${L.map(p=>`<li class="pk-li${p.live===false?' pk-out':''}"><span class="pk-what"><b>${esc(_pkLabel(p.label))}</b>${p.counter_flag_at?` ${_pill('danger',`${_artIcon('warn',12)} ${esc(t('pkCopy'))}`,'pk-warn')}`:''}
      <span class="am-meta">${esc([t('pkAdded').replace('{0}',d(p.created_at)),p.last_used_at?t('pkUsed').replace('{0}',d(p.last_used_at)):'',p.backed_up?t('pkSynced'):'',p.live===false?t('pkOut'):''].filter(Boolean).join(' · '))}</span></span>
      ${w?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_pkRemove',cid,String(p.id))}">${esc(t('pkRemove'))}</button>`:''}</li>`).join('')}</ul></div>`;
}
async function _pkLoad(cid){
  let r;try{r=await sb.rpc('staff_passkeys',{p_customer:cid});}catch(e){r={error:e};}
  const o=_pkO();
  if(r.error){ // asked again with the window after two minutes; a failed read says so on the window, with Retry (ui30)
    if(_rpcAbsent(r.error))o.gone=true;else (o.err||(o.err=new Set())).add(cid);
    if(S._ah){S._ah.sig=null;if(!o.gone&&String(S._ah.custId)===cid)try{_ahRender();}catch(_){}}
    return;
  }
  const hadErr=!!(o.err&&o.err.delete(cid)),nw=Array.isArray(r.data&&r.data.items)?r.data.items:[],same=!hadErr&&JSON.stringify(o.m.get(cid)||[])===JSON.stringify(nw);
  o.m.set(cid,nw);if(same)return; // nothing new: the window stays as it is
  if(S._ah&&String(S._ah.custId)===cid){S._ah.sig=null;try{_ahRender();}catch(_){}}
}
function _pkRetry(cid){cid=String(cid);const o=_pkO();if(o.err)o.err.delete(cid);o.at.set(cid,Date.now());_pkLoad(cid);}
async function _pkRemove(cid,id){
  if(_roNow()){_roRefusal();return;}
  cid=String(cid);const L=_pkO().m.get(cid)||[],p=id?L.find(x=>String(x.id)===id):null;if(id&&!p)return;
  const c=_custById(cid),nm=(c&&c.name)||'';
  if(!await askConfirm({title:id?t('pkRemoveQ').replace('{0}',()=>_pkLabel(p.label)):_tnk('pkRemoveAllQ',L.length).replace('{0}',String(L.length)).replace('{1}',()=>nm),confirmLabel:t(id?'pkRemove':'pkRemoveAll'),confirmClass:'btn-red'}))return;
  let r;try{r=await sb.rpc('staff_passkey_remove',{p_customer:cid,p_passkey:id||null});}catch(e){r={error:e};}
  if(r.error){toast(_rpcSay(r.error),'error');return;}
  const n=Number(r.data&&r.data.removed)||0;
  logAction(_lgw(()=>t('pkLog').replace('{0}',()=>nm).replace('{1}',String(n))),{k:'customer',e:'customer',id:cid});
  toast(t('pkRemovedT').replace('{0}',String(n)));
  _pkO().m.set(cid,id?L.filter(x=>x!==p):[]);_pkO().at.set(cid,Date.now());
  if(S._ah){S._ah.sig=null;try{_ahRender();}catch(_){}}
  _pkLoad(cid);
}
// ── People round (the user's picks, 2026-11-18: "2 3 5 6 7 8"; migration 20261118210000) ──
// Watch a person (2), family links (3), rides with (5), download their data (7) and the account owner (8), all People's
// part: the window reaches them by built names (_n6pAhLoad lists them). The last bike (6) is desk code (_prdLast).
// S._prdO: own (customer id -> its account_owners row), fam (customer id -> its account_family row), got (a table read
// landed), miss (own / fam / ch: the database has no such table or function yet), ch (the staff an owner is picked
// from, staff_owner_choices), v (bumped on a change: the window's signature). Both tables are small and read whole,
// with the window, the Accounts filters or the Follow-ups list, again after five minutes.
function _prdO(){return S._prdO||(S._prdO={own:new Map(),fam:new Map(),at:0,got:false,miss:{},ch:null,v:0,busy:false});}
function _prdMe(){try{return localStorage.getItem('cq_role_uid')||'';}catch(_){return'';}} // the signed-in staff account (as _prefAll reads it)
function _prdUuid(){
  if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();
  const h=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32);
}
function _prdMissing(r){return!!(r&&r.error&&/PGRST205|42P01/.test(String(r.error.code||'')));}
async function _prdLoad(force){
  const o=_prdO();if(!sb||o.busy||!_deskTabOk('community')||(!force&&o.at&&Date.now()-o.at<3e5))return;
  o.busy=true;o.at=Date.now();
  let a,b;
  // In pages of 1,000 by customer_id (bug hunt 2026-11-18): one request stops at the server's 1,000 rows, and the rest read as no
  // owner and no family. A page that fails leaves the copy as it was (_pagedAll answers no rows then).
  try{[a,b]=await Promise.all([_pagedAll(()=>sb.from('account_owners').select('customer_id,owner_id,owner_name,set_by_name,set_at').order('customer_id'),'customer_id'),
    _pagedAll(()=>sb.from('account_family').select('customer_id,family_id,role,added_by_name,added_at').order('customer_id'),'customer_id')]);}catch(e){a=b={error:e};}
  const key=()=>JSON.stringify([[...o.own],[...o.fam],o.got,o.miss.own,o.miss.fam]),was=key();
  o.busy=false;o.miss.own=_prdMissing(a);o.miss.fam=_prdMissing(b);
  if(a&&!a.error){o.own=new Map((a.data||[]).map(x=>[String(x.customer_id),x]));o.got=true;}
  if(b&&!b.error){o.fam=new Map((b.data||[]).map(x=>[String(x.customer_id),x]));o.got=true;}
  if((a&&a.error&&!o.miss.own)||(b&&b.error&&!o.miss.fam))o.at=Date.now()-24e4; // a read that failed is asked again in a minute
  if(key()===was)return; // nothing new: the window and the lists stay as they are (full review 2026-12-22)
  _prdPaint(true);
}
// The window, the Accounts list when it is cut by owner or family, and the Follow-ups list follow a change.
function _prdPaint(read){
  _prdO().v++;
  if(S._ah){S._ah.sig=null;try{_ahRender();}catch(_){}}
  if(S.view==='staff'&&S.staffTab==='community'&&(S.communityTab==='accounts'&&(!read||S.amOwner||S.amFamily)||S.communityTab==='followups'))renderCommunity();
}
async function _prdChoices(){
  const o=_prdO();if(o.ch||!sb)return o.ch;
  if(!o.chP&&o.chAt&&Date.now()-o.chAt<6e4)return null; // a read that failed is asked again after a minute, not on every repaint
  if(!o.chP)o.chP=(async()=>{
    o.chAt=Date.now();
    let r;try{r=await sb.rpc('staff_owner_choices');}catch(e){r={error:e};}
    if(r&&!r.error&&Array.isArray(r.data))o.ch=r.data.filter(x=>x&&x.user_id).map(x=>({id:String(x.user_id),name:String(x.name||'')}));
    else if(r&&r.error&&_rpcAbsent(r.error))o.miss.ch=true;
    o.chP=null;return o.ch;
  })();
  return o.chP;
}
// A staffer's name: the choices once read, else the name kept with an owner row, else nothing.
function _prdName(uid){
  const o=_prdO();if(!uid)return'';
  const p=(o.ch||[]).find(x=>x.id===String(uid));if(p)return p.name;
  if(!o.ch&&!o.miss.ch&&!o.chP&&!(o.chAt&&Date.now()-o.chAt<6e4))_prdChoices().then(ch=>{if(ch)_prdPaint();}).catch(()=>{});
  for(const w of o.own.values())if(w.owner_id===uid&&w.owner_name)return w.owner_name;
  return'';
}
function _prdOwnerOf(cid){return _prdO().own.get(String(cid))||null;}
// ── Watch a person (2): the staffer's own list (staff.prefs 'state.watch', [[customer id, since ms]]), and a bell line
// when someone on it books a ride or arrives for one, from the moment they were put on it. Nothing is stored about the
// person; the list follows the staffer from device to device.
const PRD_WATCH_MAX=100;
function _prdWatchList(){const v=_pref('state.watch',[]);return Array.isArray(v)?v.filter(x=>Array.isArray(x)&&x[0]):[];}
function _prdWatching(cid){cid=String(cid);return _prdWatchList().some(x=>String(x[0])===cid);}
function _prdWatchTog(cid){
  cid=String(cid);const l=_prdWatchList(),on=l.some(x=>String(x[0])===cid);
  const n=on?l.filter(x=>String(x[0])!==cid):[...l,[cid,Date.now()]].slice(-PRD_WATCH_MAX);
  _prefSet('state.watch',n.length?n:null);
  _ntkOut=null;try{_ntSync();}catch(_){}
  _prdPaint();
}
// The bell (kind 'watch', the bell's Settings has it under People): one line per ride booked and one per arrival, each
// once a person's account holds it; only from the last two weeks, so an old list never floods the bell.
function _prdBell(add,L){
  const w=_prdWatchList();if(!w.length)return;
  const by=_ahByCust(),cut=Date.now()-14*864e5,items=[],seen=new Set();
  w.forEach(([cid,since])=>{
    cid=String(cid);since=Math.max(Number(since)||0,cut);
    const c=_custById(cid),nm=(c&&(c.name||c.email))||'';
    (by.get(cid)||[]).forEach(e=>{
      const who=nm||e.name||'—',s=_sessGet(e.sessionId),ride=[s?_evName(s):'',shortDate(String(e.sessionDate||'').slice(0,10))].filter(Boolean).join(' · ');
      const reg=Date.parse(e.registeredAt||'')||0,bk='b|'+cid+'|'+e.sessionId;
      if(reg>since&&!['cancelled','removed'].includes(e.status)&&!seen.has(bk)){seen.add(bk);items.push({id:bk,txt:t('ntiWatchBook').replace('{0}',who).replace('{1}',ride),at:e.registeredAt,go:['openAccountHistory',cid]});}
      const ci=Date.parse(e.checkedInAt||'')||0,ak='a|'+cid+'|'+e.sessionId;
      if(ci>since&&(e.status==='active'||e.status==='done')&&!seen.has(ak)){seen.add(ak);items.push({id:ak,txt:t('ntiWatchIn').replace('{0}',who).replace('{1}',ride),at:e.checkedInAt,go:['openAccountHistory',cid]});}
    });
  });
  add('watch',items,'ntWatch','green',['_n6pAmGo','amWatch','yes'],L.queue);
}
// ── Account owner (8): one staffer looks after the account. Set in the window's More (Owner); shown in its Account part
// once set; the Accounts Owner filter has My people; a follow-up made on the account is for its owner unless changed.
async function _prdOwnerOpen(cid){
  const c=_custById(cid),m=document.getElementById('confirm-modal');if(!c||!m)return;
  _prdLoad();
  if(_prdO().miss.own){toast(t('dbPending'),'error');return;}
  const ch=await _prdChoices();
  if(!ch){toast(t(_prdO().miss.ch?'dbPending':'errConnection'),'error');return;}
  // The account's owner as it stands now (full review 2026-12-22): this device's copy is up to five minutes old, so the
  // pop-up opened on an owner another desk had changed or removed, and Save then wrote nothing or read as refused.
  {const o=_prdO(),k=String(cid);let q;try{q=await sb.from('account_owners').select('customer_id,owner_id,owner_name,set_by_name,set_at').eq('customer_id',k).limit(1);}catch(e){q={error:e};}
    if(q&&!q.error&&Array.isArray(q.data)){const row=q.data[0]||null,was=o.own.get(k);if(row)o.own.set(k,row);else o.own.delete(k);if((was?String(was.owner_id):'')!==(row?String(row.owner_id):''))_prdPaint();}}
  S._prdCid=String(cid);
  const cur=_prdOwnerOf(cid),v0=cur?String(cur.owner_id):'';
  const opts=[['',t('prdOwnerNone')],...ch.map(p=>[p.id,p.name])];
  if(v0&&!ch.some(p=>p.id===v0))opts.push([v0,cur.owner_name||'—']); // an owner whose staff account was switched off since
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_confirmDialog_1",_EV,_EL)}">
    <div class="confirm-box fup-box" role="dialog" aria-modal="true" aria-labelledby="prd-ot">
      <div class="chrome-dh10"><h2 class="chrome-dt" id="prd-ot">${esc(t('prdOwner')+' · '+(c.name||c.email||''))}</h2>
        <button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody fup-form">
        <label class="fup-lbl" for="prd-own">${esc(t('prdOwner'))}</label>
        <select id="prd-own">${opts.map(([v,l])=>`<option value="${esc(v)}"${v===v0?' selected':''}>${esc(l)}</option>`).join('')}</select>
      </div>
      <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary" id="prd-own-save" data-on-click="${_on("_prdOwnerSave")}">${esc(t('saveBtn'))}</button></div>
    </div></div>`;
}
async function _prdOwnerSave(){
  const cid=S._prdCid,o=_prdO();if(!cid||S._prdBusy)return;
  const v=String((document.getElementById('prd-own')||{}).value||''),cur=_prdOwnerOf(cid);
  if((cur?String(cur.owner_id):'')===v){closeConfirm();return;}
  S._prdBusy=true;let r;
  try{r=v?await sb.from('account_owners').upsert({customer_id:cid,owner_id:v},{onConflict:'customer_id'}).select()
    :await sb.from('account_owners').delete().eq('customer_id',cid).select('customer_id');}catch(e){r={error:e};}
  S._prdBusy=false;
  if(_prdMissing(r)){o.miss.own=true;closeConfirm();toast(t('dbPending'),'error');return;}
  if(_writeErr(r,'account owner'))return;
  const row=r&&Array.isArray(r.data)&&r.data[0];
  if(!row){
    // None, with no row answered: refused, or another desk removed the owner first. Gone already is done.
    if(!v){S._prdBusy=true;let q;try{q=await sb.from('account_owners').select('customer_id').eq('customer_id',cid).limit(1);}catch(e){q={error:e};}S._prdBusy=false;
      if(q&&!q.error&&Array.isArray(q.data)&&!q.data.length){o.own.delete(cid);closeConfirm();_prdPaint();return;}}
    _writeErr({error:{code:'42501',message:'refused'}},'account owner');return; // RLS answers an update or delete it turned away with no row
  }
  if(v)o.own.set(cid,row);else o.own.delete(cid);
  closeConfirm();
  logAction(_lgw(()=>`${t('prdOwner')}: ${_fupWho({customer_id:cid})} · ${v?(row.owner_name||_prdName(v)||'—'):t('prdOwnerNone')}`),{k:'owner',e:'customer',id:cid});
  _prdPaint();
}
// ── Family links (3): accounts that share a family_id; each may be a parent or a child there. Staff only (members never
// see each other, 2026-11-04). The window's Account part lists the family; Add to family (More, or the list's button)
// finds an account by the find box's rule; joining someone already in another family brings that whole family in.
function _prdFamOf(cid){const o=_prdO(),me=o.fam.get(String(cid));return me?[...o.fam.values()].filter(x=>x.family_id===me.family_id):[];}
function _prdFamRoles(){return[['',t('prdFamNoRole')],['parent',t('prdFamParent')],['child',t('prdFamChild')]];}
function _prdFamSec(c){
  const id=String(c.id),l=_prdFamOf(id);if(l.length<2)return'';
  const ed=_editOk('community'),nmOf=x=>{const p=_custById(x.customer_id);return(p&&(p.name||p.email))||'—';};
  const ord={parent:0,'':1,child:2};
  const rows=l.slice().sort((a,b)=>(ord[a.role||'']-ord[b.role||''])||nmOf(a).localeCompare(nmOf(b))).map(x=>{
    const xid=String(x.customer_id),p=_custById(xid),nm=nmOf(x),self=xid===id,age=p?_accAge(p):null;
    const who=self?`<b>${esc(nm)}</b>`:`<button type="button" class="fup-who" data-on-click="${_on('openAccountHistory',xid)}">${esc(nm)}</button>`;
    const role=ed?`<select class="prd-role" aria-label="${esc(t('prdFamRole')+' · '+nm)}" data-on-change="${_on('_prdFamRole',xid,_P('value'))}">${_prdFamRoles().map(([v,lb])=>`<option value="${v}"${(x.role||'')===v?' selected':''}>${esc(lb)}</option>`).join('')}</select>`
      :x.role?`<span class="am-meta">${esc(t(x.role==='parent'?'prdFamParent':'prdFamChild'))}</span>`:'';
    return`<li class="prd-fam-li"><span class="prd-fam-who">${who}${age!=null?` <span class="am-meta">${esc(t('n6pAge'))} ${age}</span>`:''}</span>${role}${ed?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_prdFamDrop',xid)}" aria-label="${esc(t('removeBtn')+' · '+nm)}">${_artIcon('close',11)}</button>`:''}</li>`;
  }).join('');
  return`<div class="bdg-strip-sec prd-fam"><div class="bdg-strip-h">${esc(t('prdFamily'))} <span class="ah-n">${l.length}</span></div><ul class="prd-fam-list">${rows}</ul>
    <div class="prd-fam-acts">${ed?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_prdFamOpen',id)}">${_artIcon('people',13)} ${esc(t('prdFamAdd'))}</button>`:''}<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_prdFamBook',id)}">${_artIcon('ticket',13)} ${esc(t('prdFamBook'))}</button></div></div>`;
}
// The window's Account part: the owner once set, then the family.
function _prdAhSec(c){
  if(!_deskTabOk('community'))return'';
  _prdLoad();
  const ow=_prdOwnerOf(c.id);
  const own=ow?`<div class="bdg-strip-sec prd-own"><div class="bdg-strip-h">${esc(t('prdOwner'))}</div><div class="cw-sec-row"><span>${esc(ow.owner_name||_prdName(ow.owner_id)||'—')}${ow.owner_id===_prdMe()?` <span class="am-meta">· ${esc(t('prdOwnerMine'))}</span>`:''}</span>${_editOk('community')?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_prdOwnerOpen',String(c.id))}">${esc(t('editBtn'))}</button>`:''}</div></div>`:'';
  return own+_prdFamSec(c);
}
function _prdFamOpen(cid){
  const c=_custById(cid),m=document.getElementById('confirm-modal');if(!c||!m)return;
  _prdLoad();
  if(_prdO().miss.fam){toast(t('dbPending'),'error');return;}
  S._prdCid=String(cid);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_confirmDialog_1",_EV,_EL)}">
    <div class="confirm-box fup-box" role="dialog" aria-modal="true" aria-labelledby="prd-ft">
      <div class="chrome-dh10"><h2 class="chrome-dt" id="prd-ft">${esc(t('prdFamAdd')+' · '+(c.name||c.email||''))}</h2>
        <button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody fup-form">
        <label class="fup-lbl" for="prd-frole">${esc(t('prdFamRole'))}</label>
        <select id="prd-frole">${_prdFamRoles().map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join('')}</select>
        <label class="fup-lbl" for="prd-fq">${esc(t('pplFind'))}</label>
        <input id="prd-fq" type="search" autocomplete="off" data-on-input="${_on('_prdFamFind',_P('value'))}">
        <ul id="prd-fres" class="prd-fres"></ul>
      </div>
      <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('closeBtn')}</button></div>
    </div></div>`;
  setTimeout(()=>{const n=document.getElementById('prd-fq');if(n)n.focus();},20);
}
function _prdFamFind(q){
  const el=document.getElementById('prd-fres');if(!el)return;
  q=String(q||'').trim();const cid=S._prdCid;
  const mine=new Set(_prdFamOf(cid).map(x=>String(x.customer_id)));mine.add(String(cid));
  const hits=q.length<2?[]:_sxTop(_custLiveRows(S.customers).filter(c=>!mine.has(String(c.id))&&_dkXAcctHit(c,q)),q,8);
  el.innerHTML=hits.map(c=>{const inF=_prdO().fam.has(String(c.id)),age=_accAge(c);return`<li><button type="button" class="prd-fhit" data-on-click="${_on('_prdFamAddTo',String(c.id))}"><b>${esc(c.name||c.email||'—')}</b>${age!=null?` <span class="am-meta">${esc(t('n6pAge'))} ${age}</span>`:''}${c.phone?` <span class="am-meta"><bdi>${_pii('phone',c.phone,c.id)}</bdi></span>`:''}${inF?` <span class="am-meta">· ${esc(t('prdFamily'))} ${_prdFamOf(c.id).length}</span>`:''}</button></li>`;}).join('');
}
async function _prdFamAddTo(oid){
  const cid=S._prdCid,o=_prdO();oid=String(oid||'');if(!cid||!oid||cid===oid||S._prdBusy)return;
  const role=String((document.getElementById('prd-frole')||{}).value||'');
  S._prdBusy=true;let r;
  try{
    // The two links as the database holds them now (bug hunt 2026-11-18): this device's copy is up to five minutes old, and an
    // account another desk had put in a family meanwhile looked unlinked here, so the upsert moved it out to a new family.
    const f=await _prdFamRead(q=>q.in('customer_id',[String(cid),oid]),x=>String(x.customer_id)===String(cid)||String(x.customer_id)===oid);
    if(f.error)r=f;else{
      const a=f.rows.find(x=>String(x.customer_id)===String(cid)),b=f.rows.find(x=>String(x.customer_id)===oid),fid=(a&&a.family_id)||(b&&b.family_id)||_prdUuid();
      const rows=[];
      if(!a)rows.push({customer_id:cid,family_id:fid,role:null});
      rows.push({customer_id:oid,family_id:fid,role:role||(b&&b.role)||null});
      // the families they are in, as they are now (the window lists them whole); two families become one
      for(const fm of [...new Set([a&&a.family_id,b&&b.family_id].filter(Boolean))]){
        const m=await _prdFamRead(q=>q.eq('family_id',fm),x=>x.family_id===fm);
        if(m.error){r=m;break;}
        if(fm!==fid)m.rows.filter(x=>String(x.customer_id)!==oid).forEach(x=>rows.push({customer_id:String(x.customer_id),family_id:fid,role:x.role||null}));
      }
      if(!r){try{r=await sb.from('account_family').upsert(rows,{onConflict:'customer_id'}).select();}catch(e){r={error:e};}}
    }
  }finally{S._prdBusy=false;}
  if(_prdMissing(r)){o.miss.fam=true;closeConfirm();toast(t('dbPending'),'error');return;}
  if(_writeErr(r,'family link'))return;
  if(!(r&&r.data||[]).length){_writeErr({error:{code:'42501',message:'refused'}},'family link');return;}
  (r.data||[]).forEach(x=>o.fam.set(String(x.customer_id),x));
  closeConfirm();
  logAction(_lgw(()=>`${t('prdFamily')}: ${_fupWho({customer_id:cid})} + ${_fupWho({customer_id:oid})}`),{k:'family',e:'customer',id:cid});
  _prdPaint();
}
async function _prdFamRole(xid,v){
  const o=_prdO(),x=o.fam.get(String(xid));if(!x||S._prdBusy)return;
  v=v==='parent'||v==='child'?v:null;if((x.role||null)===v)return;
  S._prdBusy=true;let r;
  try{r=await sb.from('account_family').update({role:v}).eq('customer_id',String(xid)).select();}catch(e){r={error:e};}
  S._prdBusy=false;
  if(_writeErr(r,'family role')){_prdPaint();return;}
  const row=r&&Array.isArray(r.data)&&r.data[0];
  if(!row){_writeErr({error:{code:'42501',message:'refused'}},'family role');_prdPaint();return;}
  o.fam.set(String(xid),{...x,...row});
  _prdPaint();
}
// Rows of account_family read now (filter: the request's own, keep: the same test on the answer), put into this device's copy:
// what the copy held for them and the database no longer does goes. {rows} or {error}.
async function _prdFamRead(filter,keep){
  const o=_prdO();let r;
  try{r=await filter(sb.from('account_family').select('customer_id,family_id,role,added_by_name,added_at'));}catch(e){r={error:e};}
  if(r&&r.error)return{error:r.error};
  const rows=(r&&r.data||[]).filter(keep);
  [...o.fam.values()].filter(x=>keep(x)&&!rows.some(y=>String(y.customer_id)===String(x.customer_id))).forEach(x=>o.fam.delete(String(x.customer_id)));
  rows.forEach(x=>o.fam.set(String(x.customer_id),x));
  return{rows};
}
// Out of the family; the last one left is taken out with them, a family of one being none.
async function _prdFamDrop(xid){
  xid=String(xid);const o=_prdO(),l=_prdFamOf(xid);if(!l.length||S._prdBusy)return;
  if(!await askConfirm({title:t('prdFamDropQ').replace('{0}',_fupWho({customer_id:xid})),body:'',confirmLabel:t('removeBtn'),confirmClass:'btn-red'}))return;
  S._prdBusy=true;let r;
  try{
    // The family as the database holds it now (bug hunt 2026-11-18): from this device's copy, a family seen as two took both
    // out, a third person added on another desk meanwhile left alone in it.
    const me=await _prdFamRead(q=>q.eq('customer_id',xid),x=>String(x.customer_id)===xid);
    const fid=!me.error&&me.rows[0]?me.rows[0].family_id:null;
    const m=me.error?me:fid?await _prdFamRead(q=>q.eq('family_id',fid),x=>x.family_id===fid):{rows:[]};
    if(m.error)r=m;
    else if(m.rows.length){
      const ids=m.rows.length<=2?m.rows.map(x=>String(x.customer_id)):[xid];
      try{r=await sb.from('account_family').delete().in('customer_id',ids).select('customer_id');}catch(e){r={error:e};}
    }
  }finally{S._prdBusy=false;}
  if(!r){_prdPaint();return;} // already out of any family
  if(_writeErr(r,'family remove'))return;
  if(!(r&&r.data||[]).length){_writeErr({error:{code:'42501',message:'refused'}},'family remove');return;}
  (r.data||[]).forEach(x=>o.fam.delete(String(x.customer_id)));
  logAction(_lgw(()=>`${t('prdFamily')}: ${t('removeBtn')} · ${_fupWho({customer_id:xid})}`),{k:'family',e:'customer',id:xid});
  _prdPaint();
}
// Book for the family: the walk-in form with this account first and the rest of the family as its other riders, each
// carrying their own account, height and bike type.
function _prdFamBook(cid){
  const c=_custById(cid);if(!c)return;
  const rest=_prdFamOf(cid).map(x=>_custById(x.customer_id)).filter(p=>p&&String(p.id)!==String(cid));
  closeCustomerProfile();
  S._wiRiders=rest.map(p=>({name:p.name||'',height:p.height?String(p.height):'',type:p.type_preference&&p.type_preference!=='Any'?p.type_preference:'',custId:String(p.id)}));
  Promise.resolve(showWalkinModal()).then(()=>{if(document.getElementById('wi-name'))_wiPickCust(String(cid));else S._wiRiders=[];}); // not opened (no session takes walk-ins): the family is not left on a later walk-in (bug hunt 2026-12-09)
}
// ── Rides with (5): the people who came on the same booking or group, ride after ride, from the rides this device
// holds (a year); an account opens its window. The person's own row is the one under their name.
function _prdWith(cid){
  cid=String(cid);const me=_custById(cid),fold=s=>String(s||'').trim().toLowerCase(),myName=fold(me&&me.name);
  const rode=e=>e.status==='done'||e.status==='active';
  const mine=(_ahByCust().get(cid)||[]).filter(rode);if(!mine.length)return'';
  const keys=new Set(mine.map(_partyKey).filter(Boolean)),bySess=new Map(),n=new Map();
  getQueue().forEach(x=>{if(rode(x)&&keys.has(_partyKey(x))){let a=bySess.get(x.sessionId);if(!a){a=[];bySess.set(x.sessionId,a);}a.push(x);}});
  bySess.forEach(list=>{
    const here=new Set();
    list.forEach(x=>{
      const other=x.customerId&&String(x.customerId)!==cid;
      if(!other&&fold(x.name)===myName)return;
      const k=other?'c:'+x.customerId:'n:'+fold(x.name);if(!fold(x.name)&&!other)return;
      if(here.has(k))return;here.add(k);
      const v=n.get(k)||{n:0,id:other?String(x.customerId):'',name:other?((_custById(x.customerId)||{}).name||x.name):x.name};v.n++;n.set(k,v);
    });
  });
  const top=[...n.values()].sort((a,b)=>b.n-a.n||String(a.name).localeCompare(String(b.name))).slice(0,6);
  if(!top.length)return'';
  return`<div class="ah-sec">${esc(t('prdRidesWith'))}</div><ul class="prd-with">${top.map(v=>`<li>${v.id?`<button type="button" class="fup-who" data-on-click="${_on('openAccountHistory',v.id)}">${esc(v.name||'—')}</button>`:`<span>${esc(v.name||'—')}</span>`} <span class="am-meta">× ${v.n}</span></li>`).join('')}</ul>`;
}
// ── Download their data (7), admins: everything the database holds on the person (staff_customer_export, secrets left
// out by the function), as one JSON file, for their request to see it. On the record twice: the Action Log and the
// personal-data export line (_piiExport).
async function _prdExport(cid){
  const c=_custById(cid);if(!c||!isAdmin()||S._prdBusy)return;
  S._prdBusy=true;let r;
  try{r=await sb.rpc('staff_customer_export',{p_id:String(cid)});}catch(e){r={error:e};}
  S._prdBusy=false;
  if(r&&r.error){toast(t(_rpcAbsent(r.error)?'dbPending':'errConnection'),'error');return;}
  const d=r&&r.data;if(!d||typeof d!=='object'){toast(t('errConnection'),'error');return;}
  const who=c.name||c.email||String(cid),file=(String(who).replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,40)||'account')+'-data-'+todayStr()+'.json';
  const url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=file;a.rel='noopener';
  document.body.appendChild(a);a.click();
  setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},4000);
  const n=1+Object.values(d.tables&&typeof d.tables==='object'?d.tables:{}).reduce((s,v)=>s+(Array.isArray(v)?v.length:0),0);
  logAction(_lgw(()=>`${t('prdExportLog')}: ${who}`),{k:'export',e:'customer',id:String(cid)});
  try{_piiExport(t('prdExportLog')+' · '+who,n,PII_FIELDS,'export');}catch(_){}
}
// The hook Bookings calls (one call in statusCellHtml and one in the check-in drawer): the rider's account's newest note.
function _n6pNote(e){
  const cid=e&&e.customerId;if(!cid||!S._scMap)return'';
  const l=_scOf('customer',String(cid));if(!l.length)return'';
  const last=l[l.length-1],tip=t('n6pNotes')+' · '+String(last.author_name||'');
  return`<button type="button" class="n6p-pin" title="${esc(tip)}" aria-label="${esc(tip)}" data-on-click="${_on('_scOpen','customer',String(cid))}">${_artIcon('note',11)} ${esc(String(last.body||'').slice(0,80))}</button>`;
}
// The last bike (people round, 6): the type, size and bike of the person's newest ride that started, from the bookings
// the device holds, leaving out a night (this booking's) whose bikes are being handed out now. Their own row, the one
// under their name, when the account also books for others.
function _prdLast(cid,skipSess){
  if(!cid)return null;
  const l=(_ahByCust().get(String(cid))||[]).filter(x=>(x.status==='done'||x.status==='active')&&(!skipSess||x.sessionId!==skipSess));
  if(!l.length)return null;
  const c=_custById(cid),nm=String((c&&c.name)||'').trim().toLowerCase();
  const own=nm?l.filter(x=>String(x.name||'').trim().toLowerCase()===nm):[];
  const at=x=>Date.parse(x.checkedInAt||'')||Date.parse(String(x.sessionDate||'').slice(0,10)+'T12:00:00+03:00')||0;
  const x=(own.length?own:l).slice().sort((a,b)=>at(b)-at(a))[0],bike=getAssignedBikes(x)[0]||null;
  return{type:resolvedType(x),size:(bike&&bike.size)||x.size||'',bike:bike?bike.name:(x.reservedBikeNo?String(x.reservedBikeNo):''),date:String(x.sessionDate||'').slice(0,10)};
}
function _prdLastTxt(r){return r?[typeLabel(r.type),r.size,r.bike,shortDate(r.date)].filter(Boolean).join(' · '):'';}
// The check-in drawer's line: only on the account holder's own booking, not a friend's on it.
function _prdLastCi(e){
  const c=e&&e.customerId&&_custById(e.customerId);
  if(!c||String(c.name||'').trim().toLowerCase()!==String(e.name||'').trim().toLowerCase())return'';
  const r=_prdLast(c.id,e.sessionId);
  return r?`<div class="prd-last">${_artIcon('bike',12)} ${esc(t('prdLastBike'))}: ${esc(_prdLastTxt(r))}</div>`:'';
}
// ── The stage an account is at (PP08): new, first rides, regular, lapsing, lapsed, never rode, no-show risk ──
const N6P_STAGES=[['new','n6pStNew'],['first','n6pStFirst'],['regular','n6pStRegular'],['lapsing','n6pStLapsing'],['lapsed','n6pStLapsed'],['never','n6pStNever'],['risk','n6pStRisk']];
function _n6pStage(c,st){
  st=st||_amStOf(c);
  if(st.noshows>=2&&st.noshows*3>=st.rides+st.noshows)return'risk'; // two or more, and a third or more of what they came to or missed
  if(!st.rides){const d=_ksaDayOf(c.created_at);return d&&d>=_ksaDaysAgo(30)?'new':'never';}
  const l=st.lastRide||'';
  if(l>=_ksaDaysAgo(60))return st.rides>=3?'regular':'first';
  return l>=_ksaDaysAgo(120)?'lapsing':'lapsed';
}
function _n6pStageLbl(k){const x=N6P_STAGES.find(s=>s[0]===k);return x?t(x[1]):'';}
// The stage chip (people round, item 23): on every account row, in the account window's head and as Accounts' Stage filter,
// all from the one server-backed record (_amStOf). The chip's title says what the stage means.
function _pplStageChip(c,st){const k=_n6pStage(c,st);return`<span class="n6p-stage n6p-st-${k}" data-stage="${k}">${esc(_n6pStageLbl(k))}</span>`;}
function _n6pAhStage(c){
  const st=_amStOf(c),srv=_n6pCsOf(c.id);
  const bits=[srv&&srv.f?`<span class="am-meta">${esc(t('n6pFirstRide'))}: ${esc(shortDate(srv.f))}</span>`:'',st.minutes?`<span class="am-meta">${esc(t('commStatMinutes'))}: ${esc(fmtDur(st.minutes))}</span>`:''].filter(Boolean).join(' ');
  return bits?`<div class="n6p-stage-row">${bits}</div>`:''; // the stage chip itself is in the window's head (item 23)
}
function _n6pAmGo(key,val,more){
  AM_FKEYS.forEach(f=>{S[f]='';});S.amSearch='';S.amTagFilter='';S.amMissing=S.amFixing=S.amSuspect=S.amDelReq=false;
  S[key]=val;if(more)Object.assign(S,more);S.amShow=AM_PAGE;S.communityTab='accounts';
  if(S.staffTab!=='community')setStaffTab('community');else renderCommunity();
}
// news: members who agreed to ride news only, the list a WhatsApp to them may go to
function _n6pStageGo(k,news){_n6pAmGo('amStage',k,news?{amNews:'yes',amMember:'yes'}:null);}
function _n6pStageTiles(cs){
  const n={};cs.forEach(c=>{const k=_n6pStage(c);n[k]=(n[k]||0)+1;});
  return N6P_STAGES.map(([k,l])=>_pplKpi(n[k]||0,t(l),['_n6pStageGo',k])).join('');
}
