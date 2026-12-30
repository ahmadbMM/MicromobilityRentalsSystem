function _bdgHoldersHtml(b){
  const list=(S.custBadges||[]).filter(x=>x.badge_id===b.id).map(x=>({x,c:_custById(x.customer_id)})).filter(r=>r.c).sort((p,q)=>String(q.x.awarded_at).localeCompare(String(p.x.awarded_at)));
  // earned by riding, and not also given: by name, after the given ones; nothing to take away
  const given=new Set(list.map(r=>r.x.customer_id));
  const byName=(p,q)=>String(p.name||'').localeCompare(String(q.name||''));
  const rode=b.auto?[...(_bdgAutoHolders().get(b.slug)||[])].filter(id=>!given.has(id)).map(id=>_custById(id)).filter(Boolean).sort(byName):[];
  // then those it comes with, through a higher level of its ladder they hold
  const own=_bdgOwnHolders(b),up=[..._bdgAllHolders(b)].filter(id=>!own.has(id)).map(id=>_custById(id)).filter(Boolean).sort(byName);
  rode.push(...up.map(c=>({...c,_via:1})));
  return`<div class="bdg-panel">${list.map(({x,c})=>`<div class="bdg-hold"><div class="bdg-txt"><b>${esc(c.name||'—')}</b><span class="am-meta">${esc(_bdgLine(x))}${x.note?` · <bdi>${esc(x.note)}</bdi>`:''}</span></div>${_bdgTakeBtn(x.customer_id,b.id)}</div>`).join('')}${rode.map(c=>`<div class="bdg-hold" data-rode="${esc(c.id)}"><div class="bdg-txt"><b>${esc(c.name||'—')}</b><span class="am-meta">${t(c._via?'bdgViaLevel':'bdgEarnedRide')}</span></div></div>`).join('')}${(list.length||rode.length)?'':`<div class="am-meta">${t('bdgNone')}</div>`}</div>`;
}
// The rides of the last 30 days and the accounts that rode each (checked in: on the bike or done).
function _bdgRides(){
  const today=todayStr(),from=_ksaYmd(Date.now()-30*864e5),by={};
  getQueue().forEach(e=>{if(e.customerId&&(e.status==='done'||e.status==='active')&&_custById(e.customerId))(by[e.sessionId]=by[e.sessionId]||new Set()).add(e.customerId);});
  const day=s=>String(s.session_date||s.id).slice(0,10);
  return allSessions().filter(s=>by[s.id]&&day(s)>=from&&day(s)<=today).sort((a,b)=>day(b).localeCompare(day(a))).map(s=>({s,ids:[...by[s.id]]}));
}
function _on__bdgRide_1(event,el){S._bdgRideSess=el.value;renderCommunity();}
function _on__bdgRide_2(event,el){S._bdgRideNote=el.value;}
function _bdgRideHtml(b){
  const rides=_bdgRides();
  if(!rides.length)return`<div class="bdg-panel"><div class="am-meta">${t('bdgRideNone')}</div></div>`;
  const cur=rides.find(r=>r.s.id===S._bdgRideSess)||rides[0];
  const has=_bdgAllHolders(b),fresh=cur.ids.filter(id=>!has.has(id));
  return`<div class="bdg-panel">
    <div class="form-group"><label for="bdg-ride">${t('bdgRidePick')}</label><select id="bdg-ride" data-on-change="${_on("_on__bdgRide_1",_EV,_EL)}">${rides.map(r=>`<option value="${esc(r.s.id)}"${r===cur?' selected':''}>${esc(_scanSessLabel(r.s))} (${r.ids.length})</option>`).join('')}</select></div>
    <div class="form-group"><label for="bdg-rnote">${t('bdgNoteLabel')} <span class="label-hint">(${t('optionalLabel')})</span></label><input id="bdg-rnote" type="text" maxlength="140" value="${esc(S._bdgRideNote||'')}" placeholder="${esc(t('bdgNotePh'))}" data-on-input="${_on("_on__bdgRide_2",_EV,_EL)}"></div>
    <div class="am-meta">${t('bdgRideHint')}</div>
    <button type="button" class="btn-primary btn-sm bdg-go"${fresh.length?'':' disabled'} data-on-click="${_on("_bdgGiveRide",b.id,cur.s.id)}">${_tnk('bdgRideGo',fresh.length).replace('{0}',fresh.length)}</button>
  </div>`;
}
// Give to a rider (the owner, 2026-10-02: "add a button besides add to a ride called add to a
// rider"): find one account by name, mobile or email and give the badge from here, with the same
// optional note. Typing repaints the results alone, so the box keeps its focus.
function _bdgRiderHits(q){
  if(String(q||'').trim().length<2)return[];
  return _sxTop(_custLiveRows(S.customers).filter(c=>_dkXAcctHit(c,q)),q,8);
}
function _bdgRiderRes(b){
  const q=S._bdgRiderQ||'';if(String(q).trim().length<2)return'';
  const has=_bdgAllHolders(b),hits=_bdgRiderHits(q);
  return hits.map(c=>`<div class="bdg-hold" data-cust="${esc(c.id)}"><div class="bdg-txt"><b>${esc(c.name||'—')}</b><span class="am-meta"><bdi>${[_pii('phone',c.phone,c.id),_pii('email',c.email,c.id)].filter(Boolean).join(' · ')}</bdi></span></div>${has.has(c.id)?`<span class="am-meta">${t('bdgRiderHas')}</span>`:`<button type="button" class="btn-primary btn-sm" data-on-click="${_on("_bdgGiveRider",b.id,c.id)}">${t('bdgGiveBtn')}</button>`}</div>`).join('')||`<div class="am-meta">${t('cwSearchNone')}</div>`;
}
function _on__bdgRider_1(event,el){S._bdgRiderQ=el.value;const r=document.getElementById('bdg-rider-res'),b=_bdgById(S._bdgRiderId);if(r&&b)r.innerHTML=_bdgRiderRes(b);}
function _on__bdgRider_2(event,el){S._bdgRiderNote=el.value;}
function _bdgRiderHtml(b){
  return`<div class="bdg-panel">
    <div class="form-group"><label for="bdg-rq">${t('bdgRiderFind')}</label><input id="bdg-rq" type="search" autocomplete="off" value="${esc(S._bdgRiderQ||'')}" placeholder="${esc(t('bdgRiderPh'))}" data-on-input="${_on("_on__bdgRider_1",_EV,_EL)}"></div>
    <div class="form-group"><label for="bdg-rinote">${t('bdgNoteLabel')} <span class="label-hint">(${t('optionalLabel')})</span></label><input id="bdg-rinote" type="text" maxlength="140" value="${esc(S._bdgRiderNote||'')}" placeholder="${esc(t('bdgNotePh'))}" data-on-input="${_on("_on__bdgRider_2",_EV,_EL)}"></div>
    <div id="bdg-rider-res" class="bdg-rider-res">${_bdgRiderRes(b)}</div>
  </div>`;
}
async function _bdgGiveRider(bid,cid){
  const b=_bdgById(bid),c=_custById(cid);if(!_bdgCanGive(b)||!c||S._bdgRiderBusy||_bdgAllHolders(b).has(cid))return;
  const row={customer_id:cid,badge_id:bid,note:String(S._bdgRiderNote||'').trim().slice(0,140)||null,awarded_by:(_opName()||'Staff').slice(0,60),awarded_at:new Date().toISOString()};
  const rows=_bdgWithLower([row]);
  S._bdgRiderBusy=true;
  const r=await sb.from('customer_badges').upsert(rows,{onConflict:'customer_id,badge_id',ignoreDuplicates:true}).select('customer_id,badge_id');
  S._bdgRiderBusy=false;
  if(_writeErr(r,'give badge to a rider'))return;
  S._bdgRiderNote='';
  const went=_bdgWentIn(rows,r);_bdgMerge(went);
  if(!went.includes(row)){_bdgAfter(cid);_bdgLoad(true);return;} // given meanwhile from another desk: theirs stands, read it
  const msg=_lgw(()=>t('bdgGiven').replace('{0}',_bdgName(b)).replace('{1}',c.name||''));
  toast(msg);
  pushUndo(msg,async()=>{if(!await _bdgUngive(went,'undo badge'))return false;_bdgDrop(went);_bdgAfter(cid);});
  _bdgAfter(cid);
}
async function _bdgGiveRide(bid,sid){
  const b=_bdgById(bid),r=_bdgRides().find(x=>x.s.id===sid);if(!_bdgCanGive(b)||!r||S._bdgRideBusy)return;
  const has=_bdgAllHolders(b),at=new Date().toISOString(),by=(_opName()||'Staff').slice(0,60),note=String(S._bdgRideNote||'').trim().slice(0,140)||null;
  const rows=_bdgWithLower(r.ids.filter(id=>!has.has(id)).map(id=>({customer_id:id,badge_id:bid,note,session_id:sid,awarded_by:by,awarded_at:at})));
  if(!rows.length)return;
  S._bdgRideBusy=true;
  const w=await sb.from('customer_badges').upsert(rows,{onConflict:'customer_id,badge_id',ignoreDuplicates:true}).select('customer_id,badge_id');
  S._bdgRideBusy=false;
  if(_writeErr(w,'give badge to a ride'))return;
  // Only the riders it went to: one given meanwhile from another desk keeps theirs, and the Undo
  // takes back these alone (it deleted every rider of the ride, the other desk's gifts too).
  const ins=_bdgWentIn(rows,w),got=ins.filter(x=>x.badge_id===bid).length;
  S._bdgRideId=null;S._bdgRideNote='';
  if(ins.length<rows.length)_bdgLoad(true); // read the ones the other desk gave
  if(!ins.length){_bdgAfter();return;}
  _bdgMerge(ins);
  if(!got){_bdgAfter();return;}
  const msg=_lgw(()=>_tnk('bdgRideDone',got,1).replace('{0}',_bdgName(b)).replace('{1}',got).replace('{2}',_scanSessLabel(r.s)));
  toast(msg);
  pushUndo(msg,async()=>{if(!await _bdgUngive(ins,'undo badge'))return false;_bdgDrop(ins);_bdgAfter();});
  _bdgAfter();
}
// An admin's badge: a drawn icon, one of the eight colours, and its words in English and Arabic
// (the other languages read the English). Any badge may also be dated: earned by riding enough
// nights inside one of its windows (YYYY-MM-DD, or MM-DD every year). The app's seasonal badges
// open here too, for their dates alone: their name, icon and words are the app's.
function _bdgEditOpen(id){const b=id?_bdgById(id):null;S._bdgEdit=b?{...b,rule:b.rule?{rides:b.rule.rides,windows:(b.rule.windows||[]).map(w=>({...w}))}:null}:{icon:'star',color:'green',rule:null};S._bdgHoldId=S._bdgRideId=S._bdgRiderId=null;renderCommunity();}
// What is typed stays typed across a repaint (a picked icon, an added window).
function _bdgEditPull(){
  const e=S._bdgEdit;if(!e)return;const v=id=>{const i=document.getElementById(id);return i?i.value:null;};
  ['name','name_ar','description','description_ar'].forEach(f=>{const x=v('bdg-f-'+f);if(x!=null)e[f]=x;});
  // The dates as Western digits: an Arabic keyboard types Arabic-Indic ones, which the check (and the table) refused as not a date (2026-10-07).
  if(e.rule){e.rule.windows.forEach((w,i)=>{const f=v('bdg-w-f-'+i),to=v('bdg-w-t-'+i);if(f!=null)w.from=_asciiDigits(f).trim();if(to!=null)w.to=_asciiDigits(to).trim();});const r=v('bdg-f-rides');if(r!=null)e.rule.rides=r;}
}
function _bdgEditSet(k,v){const e=S._bdgEdit;if(!e)return;_bdgEditPull();e[k]=v;renderCommunity();}
function _bdgWinAdd(){const e=S._bdgEdit;if(!e)return;_bdgEditPull();e.rule=e.rule||{rides:1,windows:[]};e.rule.windows.push({from:'',to:''});renderCommunity();}
function _bdgWinDel(i){const e=S._bdgEdit;if(!e||!e.rule)return;_bdgEditPull();e.rule.windows.splice(i,1);if(!e.rule.windows.length&&!e.system)e.rule=null;renderCommunity();}
function _on__bdgEdit_1(event,el){S._bdgEdit=null;renderCommunity();}
// What a screen reader says for each choice (2026-10-05): the colours by name in the staff language, the
// icons by their place in the set. Both said the code names ('wflag', 'calcheck', 'n96'), in English.
const BDG_COLOR_KEY={green:'bdgClrGreen',gold:'bdgClrGold',blue:'bdgClrBlue',red:'bdgClrRed',purple:'bdgClrPurple',orange:'bdgClrOrange',teal:'bdgClrTeal',silver:'bdgClrSilver'};
function _bdgEditForm(){
  const e=S._bdgEdit||{},f=(k,lbl,max,rtl)=>`<div class="form-group"><label for="bdg-f-${k}">${t(lbl)}</label><input id="bdg-f-${k}" type="text" maxlength="${max}" value="${esc(e[k]||'')}"${rtl?' dir="rtl"':' dir="ltr"'}></div>`;
  const r=e.rule,ph='YYYY-MM-DD';
  const dates=`<div class="form-group bdg-rule"><label>${t('bdgRuleTitle')}${e.system?'':` <span class="label-hint">(${t('optionalLabel')})</span>`}</label>
      ${r?r.windows.map((w,i)=>`<div class="bdg-win"><input id="bdg-w-f-${i}" type="text" maxlength="10" inputmode="numeric" placeholder="${ph}" value="${esc(w.from||'')}" aria-label="${esc(t('bdgRuleFrom'))}"><span aria-hidden="true">–</span><input id="bdg-w-t-${i}" type="text" maxlength="10" inputmode="numeric" placeholder="${ph}" value="${esc(w.to||'')}" aria-label="${esc(t('bdgRuleTo'))}"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_bdgWinDel",i)}">${t('removeBtn')}</button></div>`).join(''):''}
      <button type="button" class="btn-sm btn-secondary bdg-win-add" data-on-click="${_on("_bdgWinAdd")}">+ ${t('bdgRuleAdd')}</button>
      <div class="am-meta">${t('bdgRuleHint')}</div>
      ${r?`<div class="form-group bdg-rides"><label for="bdg-f-rides">${t('bdgRuleRides')}</label><input id="bdg-f-rides" type="text" data-num inputmode="numeric" min="1" max="99" value="${esc(String(r.rides||1))}"></div>`:''}
    </div>`;
  return`<div class="inline-form bdg-form"><h2 class="form-title">${e.system?esc(_bdgName(e)):t(e.id?'editBtn':'bdgNewBtn')}</h2>
    <div class="bdg-preview">${_bdgMedal(e.icon,e.color)}</div>
    ${e.system?'':`<div class="form-group"><label>${t('bdgIcon')}</label><div class="bdg-icons" role="group" aria-label="${esc(t('bdgIcon'))}">${Object.keys(BDG_GLYPH).map((k,i,all)=>`<button type="button" class="bdg-ico${e.icon===k?' on':''}" aria-pressed="${e.icon===k}" aria-label="${esc(t('bdgIconN').replace('{0}',i+1).replace('{1}',all.length))}" data-on-click="${_on("_bdgEditSet","icon",k)}">${_bdgMedal(k,e.color)}</button>`).join('')}</div></div>
    <div class="form-group"><label>${t('amTagColor')}</label><div class="bdg-colors" role="group" aria-label="${esc(t('amTagColor'))}">${BDG_COLORS.map(c=>`<button type="button" class="bdg-sw bdc-${c}${e.color===c?' on':''}" aria-pressed="${e.color===c}" aria-label="${esc(t(BDG_COLOR_KEY[c]||'amTagColor'))}" data-on-click="${_on("_bdgEditSet","color",c)}"></button>`).join('')}</div></div>
    <div class="form-row">${f('name','bdgNameEn',40)}${f('name_ar','bdgNameAr',40,1)}</div>
    <div class="form-row">${f('description','bdgDescEn',140)}${f('description_ar','bdgDescAr',140,1)}</div>`}
    ${dates}
    <div class="bdg-foot"><button type="button" class="btn-secondary" data-on-click="${_on("_on__bdgEdit_1",_EV,_EL)}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on("_bdgSave")}">${t('saveBtn')}</button></div>
  </div>`;
}
// The windows as the table keeps them, or false when one is not a date (the table refuses the same).
function _bdgRuleOf(e){
  const r=e.rule;if(!r)return null;
  const W=r.windows.filter(w=>w.from||w.to),rides=Math.round(+r.rides);
  if(!W.length)return e.system?false:null;
  const ok=W.every(w=>{const a=/^\d{4}-\d\d-\d\d$/,b=/^\d\d-\d\d$/;return(a.test(w.from)&&a.test(w.to)&&w.from<=w.to)||(b.test(w.from)&&b.test(w.to));});
  return ok&&rides>=1&&rides<=99&&W.length<=20?{rides,windows:W.map(w=>({from:w.from,to:w.to}))}:false;
}
async function _bdgSave(){
  const e=S._bdgEdit;if(!e||e.busy)return; // a second tap on a new badge's Save made a second badge (a new id each time; 2026-10-07)
  _bdgEditPull();
  const rule=_bdgRuleOf(e);if(rule===false){toast(t('bdgRuleBad'),'error');return;}
  const v=k=>String(e[k]||'').trim();
  const row=e.system?{rule}:{icon:BDG_GLYPH[e.icon]?e.icon:'star',color:BDG_COLORS.includes(e.color)?e.color:'green',name:v('name'),name_ar:v('name_ar')||null,description:v('description')||null,description_ar:v('description_ar')||null,rule,auto:!!rule};
  if(!e.system&&!row.name){toast(t('bdgNameReq'),'error');return;}
  const id=e.id||('bd_c'+uid());
  if(!e.id)Object.assign(row,{id,slug:id,sort:500+(S.badges||[]).length});
  e.busy=true;
  const r=e.id?await sb.from('badges').update(row).eq('id',id):await sb.from('badges').insert(row);
  e.busy=false;
  if(_writeErr(r,'save badge'))return;
  S.badges=[...(S.badges||[]).filter(b=>b.id!==id),{system:false,auto:false,retired:false,...(_bdgById(id)||{}),...row,id}];
  S._bdgEdit=null;const msg=_lgw(()=>`${t('bdgSaved')}: ${e.system?_bdgName(e):row.name}`);toast(msg);logAction(msg);renderCommunity();
}
// A badge's "Customers and members see it" switch (the user, 2026-11-12: "add a switch to all badges that has to do
// with the visibility of the badges to customers and members"). Off, only its holders see it: badges.held_only, which
// badge_catalog hands the riders' app and the website. Admins set it, as they change the rest of the catalogue (RLS).
// A database without the column yet (before 20261112223000) says so and leaves the switch as it was.
function _bdgVisOk(){return (S.badges||[]).some(b=>b&&'held_only' in b);}
async function _bdgVisSet(id,on){
  const b=_bdgById(id);if(!b||S._bdgVisBusy)return;
  if(!_bdgVisOk()){toast(t('auNoDb'),'error');renderCommunity();return;}
  S._bdgVisBusy=id;renderCommunity();
  const r=await sb.from('badges').update({held_only:!on}).eq('id',id);
  S._bdgVisBusy=null;
  if(_writeErr(r,'badge visibility')){renderCommunity();return;}
  b.held_only=!on;const msg=_lgw(()=>`${_bdgName(b)}: ${t(on?'bdgVisSw':'bdgVisHeld')}`);toast(msg);logAction(msg);renderCommunity();
}
async function _bdgRetire(id,on){
  const b=_bdgById(id);if(!b)return;
  const r=await sb.from('badges').update({retired:!!on}).eq('id',id);if(_writeErr(r,'retire badge'))return;
  b.retired=!!on;const msg=_lgw(()=>`${t(on?'bdgRetired':'bdgRestore')}: ${_bdgName(b)}`);toast(msg);logAction(msg);renderCommunity();
}
async function _bdgDelete(id){
  const b=_bdgById(id);if(!b||b.system)return;
  if(!_bdgArm('del|'+id)){renderCommunity();return;}
  S._bdgSure=null;
  const r=await sb.from('badges').delete().eq('id',id);if(_writeErr(r,'delete badge')){renderCommunity();return;}
  S.badges=(S.badges||[]).filter(x=>x.id!==id);const msg=_lgw(()=>`${t('bdgDeleted')}: ${_bdgName(b)}`);toast(msg);logAction(msg);renderCommunity();
}
