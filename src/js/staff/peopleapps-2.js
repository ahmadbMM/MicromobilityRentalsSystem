function _caRevoked(){
  const q=getQueue();
  if(_caRv&&q===_caRvQ&&q.length===_caRvLen&&Date.now()-_caRvAt<1000)return _caRv;
  _caRv=q.filter(e=>e.cancelReason==='invite_revoked');_caRvQ=q;_caRvLen=q.length;_caRvAt=Date.now();return _caRv;
}
function _caRevokedNote(a){
  const ids=_caCids(a);if(!ids.length)return'';
  const b=_caRevoked().filter(e=>ids.includes(e.customerId)).sort((x,y)=>String(y.sessionDate||'').localeCompare(String(x.sessionDate||'')))[0];
  if(!b)return'';
  const s=_sessGet(b.sessionId);
  return`<div class="ca-inv-bk">${esc(t('caRevokedNote').replace('{0}',s?dayLabel(s.day)+' '+shortDate(s.session_date||s.id):shortDate(b.sessionDate)))}</div>`;
}
// An applicant under 18's parent or legal guardian (customer_community_guardian, 20261111130000): the name, which of
// the two, and the mobile as a call link and a WhatsApp link, as the card's own contact icons (_apContact).
function _caGuardianHtml(a){
  const g=a&&a.guardian&&typeof a.guardian==='object'?a.guardian:null;if(!g)return'';
  const ph=String(g.phone||'').trim(),dial=_waDigits(ph),bid='app:'+a.id;
  const rel=g.relation==='parent'?t('caGdParent'):g.relation==='guardian'?t('caGdGuardian'):'';
  return[esc(g.name||''),rel?esc(rel):'',dial?_piiLink('phone',ph,a.customer_id,bid,'tel:+'+dial,'call'):'',
    dial?`<a class="ca-link ca-gd-wa" href="https://wa.me/${esc(dial)}" target="_blank" rel="noopener noreferrer"${_piiAttrs('whatsapp',a.customer_id,bid,'whatsapp')}>WhatsApp</a>`:''].filter(Boolean).join(' · ');
}
function _caRow(a){
  const ds=_caSt(a),inv=ds==='invited'?_caInvSt(a):'';
  const st=inv?{l:t(CA_INV_ST[inv].k),col:CA_INV_ST[inv].col}:_own(CA_STATUS,ds)?{l:t(CA_STATUS[ds].k),col:CA_STATUS[ds].col}:{l:esc(a.status),col:'var(--muted)'};
  let age=null;try{age=a.birth_date?_sxAgeAt(a.birth_date):null;}catch(e){}
  const kv=(k,v)=>v==null||v===''?'':_caKv(k,v); // a question left unanswered is not drawn on the card (people round 2026-12-17, item 17)
  const when=[t('caAppliedOn').replace('{0}',esc(fmtStamp(a.created_at)))];
  if(a.submissions>1)when.push(_tnk('caSentTimes',a.submissions).replace('{0}',a.submissions));
  when.push(..._apHideLine(a),..._apMergedLine('ca',a));
  if(_stlGone(a))when.push(t('stlNo').replace('{0}',esc(fmtStamp(a.decided_at))));
  else if(a.decided_at&&a.status!=='pending')when.push((a.status==='approved'?t('caApprovedOn'):t('caRejectedOn')).replace('{0}',esc(fmtStamp(a.decided_at)))+(a.decided_by?' · '+t('flgBy').replace('{0}',esc(a.decided_by)):''));
  const lang=(LANGS.find(l=>l.code===a.lang)||{}).label||a.lang||'';
  const acct=a.status==='pending'?_caAcct(a):(a.customer_id?_custById(a.customer_id)||null:null);
  const acctLink=acct?`<button type="button" class="ca-link" data-on-click="${_on("showEditCustomerModal",acct.id)}">${esc(acct.name||acct.email||acct.id)}</button>`:'';
  const note=a.status==='pending'
    ?(acct?`<div class="ca-acct">${t('caHasAccount').replace('{0}',acctLink)}</div>`:'')
    :a.status==='approved'?`<div class="ca-acct">${ds==='invited'?_caInvLine(a)+' · ':''}${_caGone(a)?t('caAcctGone'):a.decided_reason==='outside'?esc(t('caOutside')):(a.existing_account?t(acct&&!_hasTagNow(acct.id,TAG_COMMUNITY)?'laUsedExisting':'caUsedExisting'):t('caMadeNew'))}${acct?' · '+acctLink:''}</div>`:'';
  const id=a.id;
  // Ask for changes, and its message again while unanswered, on every list: pending, invited,
  // completed, didn't show, rejected (the owner, 2026-10-11; 20261011120000).
  const fixWait=!!a.fix_token&&!a.fix_done_at;
  // Approve is the card's one main action; Reject, Ask for changes (and its message again) and Hide are in its ⋯
  // (people round 2026-12-17, item 17).
  const more=_rowMenu('ca:'+id,[a.status==='pending'?{label:esc(t('caRejectBtn')),act:()=>_caReject(id),danger:true,cls:'ca-reject'}:null,
    {label:esc(t('caFixBtn')),act:()=>_caFxOpen(id),cls:'ca-fix-btn'},fixWait?{label:esc(t('caFixMsgBtn')),act:()=>_caMsgOpen(id,'fix'),cls:'ca-fix-msg'}:null,
    {label:esc(t(a.hidden_at?'apUnhideBtn':'apHideBtn')),act:()=>_apHide('ca',id,!a.hidden_at),cls:'ap-hide'}],a.name,a.name);
  const actions=a.status==='pending'
    ?`<button type="button" class="btn-primary btn-sm ca-approve" data-on-click="${_on("_caApprove",id)}">${t('caApproveBtn')}</button><button type="button" class="btn-secondary btn-sm ca-invite" data-on-click="${_on("_caInvite",id)}">${t('caInviteBtn')}</button>`
    :a.status==='rejected'
      ?`${_stlGone(a)?'':`<button type="button" class="btn-secondary btn-sm ca-reply" data-on-click="${_on("_caMsgOpen",id,"reject")}">${t('caReplyBtn')}</button>`}<button type="button" class="btn-secondary btn-sm ca-reopen" data-on-click="${_on("_caReopen",id)}">${t('caReopenBtn')}</button>`
      :_caGone(a)
        ?`<button type="button" class="btn-secondary btn-sm ca-reopen" data-on-click="${_on("_caReopen",id)}">${t('caReopenBtn')}</button>`
        :ds==='invited' // the invitation again; an account it made can also get a new temporary password
          ?`${_caInvTagBtns(a,acct)}<button type="button" class="btn-secondary btn-sm ca-inv-msg" data-on-click="${_on("_caMsgOpen",id,"invite")}">${t('caInviteMsgBtn')}</button>${a.customer_id?`<button type="button" class="btn-secondary btn-sm ca-reinvite" data-on-click="${_on("_caReinvite",id)}">${t('caReinviteBtn')}</button>`:''}${a.existing_account?'':`<button type="button" class="btn-secondary btn-sm ca-newpwd" data-on-click="${_on("_caNewPwd",id)}">${t('caNewPwdBtn')}</button>`}${inv==='invited'?`<button type="button" class="btn-secondary btn-sm ca-revoke" data-on-click="${_on("_caRevoke",id)}">${t('caRevokeBtn')}</button>`:''}`
        :a.existing_account
          ?`<button type="button" class="btn-secondary btn-sm ca-welcome" data-on-click="${_on("_caMsgOpen",id,"existing")}">${t('caWelcomeBtn')}</button>`
          :`<button type="button" class="btn-secondary btn-sm ca-newpwd" data-on-click="${_on("_caNewPwd",id)}">${t('caNewPwdBtn')}</button>`;
  return `<div class="ca-row" data-app-id="${esc(a.id)}" data-status="${esc(ds)}"${inv?` data-inv="${inv}"`:''}>
    <div class="ca-head">${a.status==='pending'&&!a.hidden_at?`<label class="ca-sel" title="${esc(t('caSelOne'))}"><input type="checkbox" aria-label="${esc(t('caSelOne'))} ${esc(a.name||'')}"${(S._caAppSel&&S._caAppSel.has(a.id))?' checked':''} data-on-change="${_on("_caSelToggle",a.id)}"></label>`:''}
      <div class="cmy-f1m0"><div class="ca-name">${esc(a.name)}</div><div class="ca-when">${when.join(' · ')}</div></div>
      <span class="ca-status cmy-st" data-cssv="${_cssv({'--cmy-st':st.col})}"><span class="ca-dot cmy-st-dot"></span>${st.l}</span>
    </div>
    <div class="ca-grid">
      ${_caShow('phone')?kv(t('caLblPhone'),a.phone?`<bdi dir="ltr">${_pii('phone',a.phone,a.customer_id,'app:'+a.id)}</bdi>`:''):''}
      ${_caShow('wa')?kv(t('waLabel'),a.whatsapp_same===true?esc(t('waSame')):a.whatsapp_same===false&&a.whatsapp?`<bdi dir="ltr">${_pii('wa',a.whatsapp,a.customer_id,'app:'+a.id)}</bdi>`:''):''}
      ${_caShow('email')?kv(t('caLblEmail'),a.email?`<bdi dir="ltr">${_pii('email',a.email,a.customer_id,'app:'+a.id)}</bdi>`:''):''}
      ${_caShow('born')?kv(t('caLblBorn'),a.birth_date?_pii('born',a.birth_date,a.customer_id,'app:'+a.id)+(age!=null?' · '+esc(_tnk('caAgeYears',age).replace('{0}',age)):''):''):''}
      ${a.guardian?kv(t('caLblGuardian'),_caGuardianHtml(a)):''}
      ${_caShow('gender')?kv(t('caLblGender'),esc(_caGender(a.gender))):''}
      ${_caShow('nat')?kv(t('caLblNat'),a.nationality?esc(nationalityLabel(a.nationality)):''):''}
      ${_caShow('height')?kv(t('caLblHeight'),a.height?esc(t('caHeightCm').replace('{0}',a.height)):''):''}
      ${_caShow('ownbike')?kv(t('caLblOwnBike'),a.own_bike==null?'':esc(t(a.own_bike?'caYes':'caNo'))):''}
      ${_caShow('bike')?kv(t('caLblBike'),a.bike_type?typeLabel(a.bike_type):''):''}
      ${_caShow('prof')?kv(t('caLblProf'),esc(a.profession||'')):''}
      ${_caShow('work')?kv(t('caLblWork'),esc(a.workplace||'')):''}
      ${a.invited_by_name||a.invited_by?kv(t('caInvitedBy'),_caInviterHtml(a)):''}
      ${_caShow('heard')?kv(t('heardLabel'),esc(heardLabel(a.heard_from))):''}
      ${_caShow('socials')?_caSocKv(a,acct,kv):''}
      ${_caShow('news')?kv(t('caLblNews'),_caNews(a.ride_news)):''}
      ${_caShow('lang')?kv(t('caLblLang'),esc(lang)):''}
    </div>
    ${note}
    ${acct&&_apSpOn('ca')?_spLine(acct.id):''}
    ${inv?_caInvBkNote(a):a.status==='pending'?_caRevokedNote(a):''}
    ${_caFixNote(a)}
    ${ds==='invited'?_caInvOut(acct):''}
    ${_caNewHtml(a)}
    ${_caChecks(a,acct,age)}
    ${a.status==='pending'?_caRuleChips(a):''}
    ${_scCardHtml('community_app',a.id)}
    <div class="ca-actions">${actions}${_appCustBtn(acct&&acct.id)}${_apContact(a)}${_apHistBtn('ca',a)}${more}</div>
    ${_apHistHtml('ca',a)}
  </div>`;
}
// ── Applications, made the admins' own (the owner, 2026-10-07: "add more customization in it": views and bulk
// actions, message templates, default tags and rules, form questions) ──────────────────────────────────────
// What each card shows and the order of the list are this device's (cq_ca_view); saved views too (cq_ca_views).
const CA_VIEW_KEY='cq_ca_view',CA_VIEWS_KEY='cq_ca_views';
const CA_CARD_FIELDS=[['phone','caLblPhone'],['wa','waLabel'],['email','caLblEmail'],['born','caLblBorn'],['gender','caLblGender'],['nat','caLblNat'],['height','caLblHeight'],['ownbike','caLblOwnBike'],['bike','caLblBike'],['prof','caLblProf'],['work','caLblWork'],['heard','heardLabel'],['socials','socialsLabel'],['news','caLblNews'],['lang','caLblLang']];
function _caView(){
  if(!S._caV){let v={};try{v=JSON.parse(localStorage.getItem(CA_VIEW_KEY)||'{}')||{};}catch(_){}
    // '' is Suggested: Invited by its ride, every other list newest first. Before v2 'new' was that default
    // and saved with every card-field change, so it reads as Suggested (2026-10-11).
    const so=v.v===2?v.sort:v.sort==='new'?'':v.sort;
    S._caV={v:2,sort:['','new','old','name','young','old_age','spentHi','spentLo','tall','short','sent','decided','updated'].includes(so)?so:'',hide:Array.isArray(v.hide)?v.hide.filter(k=>CA_CARD_FIELDS.some(f=>f[0]===k)):[],tbl:v.tbl===true};}
  return S._caV;
}
function _caViewSave(){try{localStorage.setItem(CA_VIEW_KEY,JSON.stringify(_caView()));}catch(_){}}
function _caShow(k){return !_caView().hide.includes(k);}
// ── Applications as one wide table (staff round ui30, item 30; the user, 2026-11-30: "do them all") ──
// Cards or Table, this device's pick (cq_ca_view.tbl). The table has every answer as a column, whatever the cards show,
// one row per application; a pending row's box ticks it for the same bulk bar the cards use (Approve, Reject, Invite,
// Ask for changes: _caToolbar), and a shift-click ticks every pending row between it and the last one ticked. A name
// opens the application's account, or its card in the cards layout when it has none.
function _caLaySet(on){_caView().tbl=!!on;_caViewSave();renderCommunity();}
function _caTable(list){
  _caTblIds=list.filter(a=>a.status==='pending'&&!a.hidden_at).map(a=>a.id);
  const sel=S._caAppSel||new Set(),cols=[['name','nameLabel'],['status','filterStatus'],['applied','caColApplied'],...CA_CARD_FIELDS,['inv','caInvitedBy']];
  const cell=(a,k,acct,age)=>{
    if(k==='phone')return a.phone?`<bdi dir="ltr">${_pii('phone',a.phone,a.customer_id,'app:'+a.id)}</bdi>`:'';
    if(k==='wa')return a.whatsapp_same===true?esc(t('waSame')):a.whatsapp_same===false&&a.whatsapp?`<bdi dir="ltr">${_pii('wa',a.whatsapp,a.customer_id,'app:'+a.id)}</bdi>`:'';
    if(k==='email')return a.email?`<bdi dir="ltr">${_pii('email',a.email,a.customer_id,'app:'+a.id)}</bdi>`:'';
    if(k==='born')return a.birth_date?_pii('born',a.birth_date,a.customer_id,'app:'+a.id)+(age!=null?' · '+esc(String(age)):''):'';
    if(k==='gender')return esc(_caGender(a.gender));
    if(k==='nat')return a.nationality?esc(nationalityLabel(a.nationality)):'';
    if(k==='height')return a.height?esc(t('caHeightCm').replace('{0}',a.height)):'';
    if(k==='ownbike')return a.own_bike==null?'':esc(t(a.own_bike?'caYes':'caNo'));
    if(k==='bike')return a.bike_type?esc(typeLabel(a.bike_type)):'';
    if(k==='prof')return esc(a.profession||'');
    if(k==='work')return esc(a.workplace||'');
    if(k==='heard')return esc(heardLabel(a.heard_from));
    if(k==='socials')return SOCIAL_NETS.filter(([n])=>n==='instagram'||n==='linkedin').map(([n,l])=>{const h=String(a[n]||'').trim();return h?_socLinkHtml(n,l,h):'';}).filter(Boolean).join(' ');
    if(k==='news')return esc(_caNews(a.ride_news));
    if(k==='lang')return esc((LANGS.find(l=>l.code===a.lang)||{}).label||a.lang||'');
    if(k==='inv')return a.invited_by_name||a.invited_by?_caInviterHtml(a):'';
    return'';
  };
  const rows=list.map(a=>{
    const ds=_caSt(a),inv=ds==='invited'?_caInvSt(a):'',st=inv?t(CA_INV_ST[inv].k):_own(CA_STATUS,ds)?t(CA_STATUS[ds].k):String(a.status||'');
    let age=null;try{age=a.birth_date?_sxAgeAt(a.birth_date):null;}catch(e){}
    const acct=a.status==='pending'?_caAcct(a):(a.customer_id?_custById(a.customer_id)||null:null),pend=a.status==='pending'&&!a.hidden_at,on=sel.has(a.id);
    const nm=acct?`<button type="button" class="ca-link" data-on-click="${_on("openAccountHistory",String(acct.id))}">${esc(a.name||'—')}</button>`:`<span>${esc(a.name||'—')}</span>`;
    return`<tr data-app-id="${esc(a.id)}" data-status="${esc(ds)}"${on?' class="ca-tr-on"':''}><td class="ca-td-sel">${pend?`<input type="checkbox" aria-label="${esc(t('caSelOne'))} ${esc(a.name||'')}"${on?' checked':''} data-on-click="${_on("_caTblTick",_EV,a.id)}">`:''}</td>
      <th scope="row" class="ca-td-name">${nm}</th><td>${esc(st)}</td><td>${esc(fmtStamp(a.created_at))}</td>${CA_CARD_FIELDS.map(([k])=>{const v=cell(a,k,acct,age);return`<td${v?'':' class="ca-td-none"'}>${v||esc(t('caNoAnswer'))}</td>`;}).join('')}<td>${cell(a,'inv',acct,age)}</td></tr>`;
  }).join('');
  return`<div class="ca-tbl-wrap" tabindex="0" role="region" aria-label="${esc(t('caLayTable'))}"><table class="ca-tbl"><thead><tr><th scope="col" class="ca-td-sel"><span class="sr-only">${esc(t('caSelOne'))}</span></th>${cols.map(([,l])=>`<th scope="col">${esc(t(l))}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
let _caTblIds=[];
// A tick, and with Shift every pending row between it and the last one ticked takes the same state.
function _caTblTick(ev,id){
  const S0=S._caAppSel=S._caAppSel||new Set(),on=!!(ev&&ev.target&&ev.target.checked),last=S._caTblLast;
  const i=_caTblIds.indexOf(id),j=last!=null?_caTblIds.indexOf(last):-1;
  const ids=ev&&ev.shiftKey&&i>=0&&j>=0?_caTblIds.slice(Math.min(i,j),Math.max(i,j)+1):[id];
  ids.forEach(x=>{if(on)S0.add(x);else S0.delete(x);});
  S._caTblLast=id;
  document.querySelectorAll('#ca-list .ca-tbl tr[data-app-id]').forEach(tr=>{const x=tr.getAttribute('data-app-id'),h=S0.has(x),b=tr.querySelector('.ca-td-sel input');tr.classList.toggle('ca-tr-on',h);if(b)b.checked=h;});
  const tb=document.getElementById('ca-tb');if(tb)tb.outerHTML=_caToolbar(S._caFilter||'pending');
}
function _caSortSet(v){_caView().sort=v;_caViewSave();renderCommunity();}
function _caFieldToggle(k){const v=_caView(),i=v.hide.indexOf(k);if(i>=0)v.hide.splice(i,1);else v.hide.push(k);_caViewSave();renderCommunity();}
// Newest, oldest, money spent, height, times sent, when decided and when updated are the Filter panel's
// sorts (_apSorts), their times compared as times. Suggested ('') is newest first here; on Invited,
// _appList keeps the ride order instead.
const CA_SORT_X=['new','old','spentHi','spentLo','tall','short','sent','decided','updated'];
function _caSortList(list){
  const so=_caView().sort||'new',born=a=>{const n=Date.parse(a.birth_date||'');return isNaN(n)?null:n;}; // before 1970 is negative, not unknown
  if(CA_SORT_X.includes(so))return _apSortList('ca',list,so);
  if(so==='name')list.sort((x,y)=>String(x.name||'').localeCompare(String(y.name||'')));
  else if(so==='young'||so==='old_age')list.sort((x,y)=>{const A=born(x),B=born(y);if(A==null||B==null)return A==null&&B==null?0:A==null?1:-1;return so==='young'?B-A:A-B;}); // no birth date goes last either way
  return list;
}
// all: every view stored (adding and deleting work on them all), not only the twelve the toolbar shows
function _caViews(all){try{const v=JSON.parse(localStorage.getItem(CA_VIEWS_KEY)||'[]');if(!Array.isArray(v))return[];const ok=v.filter(x=>x&&x.name);return all?ok:ok.slice(0,12);}catch(_){return[];}}
// Several pending applications at once: ticked on their cards (or every one the list shows), then approved
// with the default tags (and the tags their rules add) or rejected. Their messages are sent from each card
// afterwards (Welcome / Reply), as no message can go out to many people from here.
// The ticks live in S._caAppSel: S._caSel is the Add rider dialog's one pick (a string), and sharing the key wiped the ticks or threw on .has (bug hunt 2026-10-28).
// A tick draws the bar that counts the ticks again, not all of Community (2026-10-31); the box ticks itself.
function _caSelToggle(id){S._caAppSel=S._caAppSel||new Set();if(S._caAppSel.has(id))S._caAppSel.delete(id);else S._caAppSel.add(id);
  const tb=document.getElementById('ca-tb');if(tb)tb.outerHTML=_caToolbar(S._caFilter||'pending');else renderCommunity();}
function _caShownPending(){const tests=_apTests('ca');return _caSortList((S._caApps||[]).filter(a=>a.status==='pending'&&_appIn('ca',a,tests)));} // the filters built once, not once per application
function _caSelAll(on){S._caAppSel=new Set(on?_caShownPending().map(a=>a.id):[]);renderCommunity();}
async function _caBulk(kind,ids){
  ids=(ids||_caBkIds()).filter(id=>{const a=_caFind(id);return a&&a.status==='pending';}); // only the ticks still shown, as the button counts (bug hunt 2026-10-28)
  if(!ids.length||S._caWorking||S._caBulkBusy)return;
  S._caBulkBusy=true;try{await _caBulkRun(kind,ids);}finally{S._caBulkBusy=false;}
}
// "Do you still want to join?" (2026-12-31): asked of the ticked applications that have no answer from the last 30 days, on their
// own page and as they sign in. Nothing goes out by itself: the sheet that follows holds a message for each one asked who has
// not answered, so the same button on a later day reaches only the silent ones.
function _stlGone(a){return a.status==='rejected'&&a.decided_by==='applicant';}
function _stlFresh(a){return a.still_answer==='yes'&&Date.now()-(_apTm(a.still_at)||0)<2592e6;}
function _stlSilent(a){return a.status==='pending'&&!!a.still_asked_at&&!a.still_answer;}
async function _stlAsk(){
  const L=_caBkIds().map(_caFind).filter(a=>a&&a.status==='pending'&&!_stlFresh(a));
  if(S._caWorking||S._caBulkBusy)return;
  if(!L.length){toast(t('stlAllYes'),'warning');return;}
  S._caBulkBusy=true;try{
    const ids=L.filter(a=>!_stlSilent(a)).map(a=>a.id);
    if(ids.length){
      if(!await askConfirm({title:t('stlAskT').replace('{0}',String(ids.length)),body:esc(t('stlAskB')),confirmLabel:t('stlAskGo'),confirmClass:'btn-primary'}))return;
      let n=0,bad=false;
      for(let i=0;i<ids.length&&!bad;i+=500){ // the database takes 500 at a time
        let r;try{r=await sb.rpc('staff_community_ask_still',{p_ids:ids.slice(i,i+500)});}catch(e){r={error:e};}
        if(_caRpcErr(r)||!r.data.ok){bad=true;break;}
        (r.data.asked||[]).forEach(id=>{const a=_caFind(id);if(a){n++;Object.assign(a,{still_asked_at:new Date().toISOString(),still_asked_by:_opName()||null,still_answer:null,still_at:null});}});
      }
      if(n)logAction(_lgw(()=>t('stlHAsk')+': '+n));
      if(bad){toast(t('caErr'),'error');renderCommunity();return;}
      toast(t('stlAskedN').replace('{0}',String(n)),'success');
    }
    S._caAppSel=new Set();renderCommunity();
    _caBkMsgsOpen('still',L.filter(a=>_stlSilent(a)&&a.track_token).map(a=>({a,ok:true,kind:'still'})),null);
  }finally{S._caBulkBusy=false;}
}
// One bulk run at a time: S._caWorking is down between two applications, so a second tap on the bar
// started a second run over the same ticks.
// The ticked applications a colleague has open now (_apClmHeld), said in the bulk dialogs as each card's own button asks it; no claim is taken.
function _caBkHeldHtml(ids){
  const hs=(ids||[]).map(id=>_apClmHeld(_caFind(id))).filter(Boolean);if(!hs.length)return'';
  return`<div class="tag-ban-warn ca-bk-held" role="alert"><span>${esc(t('caBulkHeld').replace('{0}',String(hs.length)).replace('{1}',[...new Set(hs.map(h=>h.by))].join(', ')))}</span></div>`;
}
async function _caBulkRun(kind,ids){
  const ap=kind==='approve';
  if(!await askConfirm({title:_tnk(ap?'caBulkApproveQ':'caBulkRejectQ',ids.length).replace('{0}',String(ids.length)),body:esc(t(ap?'caBulkApproveBody':'caBulkRejectBody'))+_caBkHeldHtml(ids),confirmLabel:t(ap?'caApproveBtn':'caRejectBtn'),confirmClass:ap?'btn-primary':'btn-red'}))return;
  let n=0,fail=0,reload=false;const rows=[];
  for(const id of ids){
    const a=_caFind(id);if(!a||a.status!=='pending')continue;
    const r=ap?await _caApproveQuiet(a,_caDefaultTags(a)):await _caDecide(a,'rejected');
    if(r&&r.fail){fail++;if(r.reload)reload=true;rows.push({a,ok:false,why:r.why});continue;} // the reason it was not approved, not a generic error (bug hunt 2026-11-11)
    if(r){n++;logAction(_lgw(()=>t(ap?'caApprovedToast':'caRejectedToast').replace('{0}',a.name)));rows.push({a,ok:true,d:r===true?null:r,kind:ap?(r.existing?'existing':'new'):'reject'});}
    else{fail++;rows.push({a,ok:false,why:t('caErr')});}
  }
  S._caAppSel=new Set();
  if(reload)await _caLoad(); // decided on another desk meanwhile: the list as it is now, not until the next minute's read
  toast(t(ap?'caBulkApproved':'caBulkRejected').replace('{0}',String(n))+(fail?' · '+t('caBulkFailed').replace('{0}',String(fail)):''),fail?'warning':'success');
  renderCommunity();
  // Every applicant's message on one sheet (2026-10-25); an account an approval made carries its password message
  // too, handed back only this once.
  _caBkMsgsOpen(ap?'approve':'reject',rows,null);
}
// An approval with no ride and no dialog, as _caApGo makes one: the server's approval, then the tags. Not approved,
// it answers {fail, why} with the reason the sheet shows (and reload when another desk decided it meanwhile).
async function _caApproveQuiet(a,tags){
  const comm=tags.includes(TAG_COMMUNITY),cid=(_caAcct(a)||{}).id;
  if(_caApRival({kind:'approve',tags},cid))return{fail:true,why:t((tags.includes(TAG_VLAP)||_caTagHeld(cid,TAG_VLAP))?'tagOneOfTwoVl':'tagOneOfTwo')}; // Community or Petromin (or Victory Lap), never both: counted as not approved
  S._caWorking=true;
  const args={p_id:a.id,p_by:_opName()||null};if(!comm)args.p_community=false;
  let res;try{res=await sb.rpc('staff_community_approve',args);}catch(e){res={error:e};}
  S._caWorking=false;
  if(_caRpcErr(res))return{fail:true,why:t('caErr')};
  if(!res.data.ok)return{fail:true,why:t('caErrDecided'),reload:true};
  const d=res.data;
  Object.assign(a,{status:'approved',decided_at:new Date().toISOString(),decided_by:_opName()||null,customer_id:d.customer_id,existing_account:!!d.existing,account_oauth:!!d.oauth});
  try{await _caApExtras(a,d,tags.filter(x=>x!==TAG_BLACKLIST),'',comm,false,null);}catch(e){}
  return d;
}
// ── Several applications at once: Invite to a ride and Ask for changes (the owner, 2026-10-25), beside Approve and
// Reject. The dialog asks once what the single ones ask each time (the ride, its group and the bike, the tags; the
// fields and the note), the run goes through the ticked applications one by one, and it ends on one sheet with
// every applicant's message, each in their own language, a tap each (no message can go to many people at once).
function _caBkIds(){const shown=new Set(_caShownPending().map(a=>a.id));return[...(S._caAppSel||[])].filter(id=>shown.has(id));}
function _caBkOpen(kind){
  const ids=_caBkIds();if(!ids.length||S._caWorking||S._caBulkBusy)return;
  S._caBk={kind:kind==='fix'?'fix':'invite',ids,tags:[],ride:'',rg:null,ty:'',fields:[],note:'',done:0,busy:false};
  _caBkRender();
}
function _caBkSet(k,v){const b=S._caBk;if(!b||b.busy)return;b[k]=v;if(k==='ride'){b.ty='';b.rg=null;}_caBkRender();}
function _caBkRide(sid){_caBkSet('ride',sid||'');}
function _caBkRg(g){_caBkSet('rg',g);}
function _caBkTy(ty){_caBkSet('ty',ty);}
function _caBkNote(v){if(S._caBk)S._caBk.note=v;}
function _caBkTog(k,v){const b=S._caBk;if(!b||b.busy)return;const l=b[k],i=l.indexOf(v);if(i>=0)l.splice(i,1);else l.push(v);_caBkRender();}
function _caBkClose(){if(S._caBk&&S._caBk.busy)return;S._caBk=null;closeConfirm();}
// The fields every ticked application can be asked (_caFixFields: one sent from an account changes its own name,
// email, mobile, gender and height on the account).
function _caBkFixFields(ids){const sets=ids.map(id=>_caFixFields(_caFind(id),'ca'));return sets.length?CA_FIX_FIELDS.filter(k=>sets.every(x=>x.includes(k))):[];}
function _caBkRender(){
  const b=S._caBk,m=document.getElementById('confirm-modal');if(!b||!m)return;
  const inv=b.kind==='invite',n=b.ids.length;
  let body='',wait=false;
  if(inv){
    const tags=_tagsShown().filter(tg=>tg.id!==TAG_BLACKLIST);
    const chips=tags.map(tg=>{const on=b.tags.includes(tg.id);return`<button type="button" class="am-pick${on?' on':''}" aria-pressed="${on?'true':'false'}" data-ca-tag="${esc(tg.id)}" data-on-click="${_on("_caBkTog","tags",tg.id)}" data-cssv="${_cssv({'--tc':_tagColor(tg)})}" title="${esc(tg.name)}">${on?_tk()+' ':'+ '}${_tagFace(tg)}</button>`;}).join('');
    const rides=_caRides();if(b.ride&&!rides.some(s=>s.id===b.ride))b.ride='';
    const opt=s=>{const pick=b.ride===s.id,left=spotsLeft(s.id);
      return`<button type="button" role="radio" class="ca-ap-ride${pick?' on':''}" aria-checked="${pick?'true':'false'}" data-ca-ride="${esc(s.id)}" data-on-click="${_on("_caBkRide",s.id)}"><b>${esc(dayLabel(s.day))} ${esc(shortDate(s.session_date||s.id))}${s.title?' · '+esc(s.title):''}</b><span class="ca-ap-rt">${_ltrH(esc(sessionTime(s)))}</span><span class="ca-ap-rl${left>0?'':' full'}">${esc(spotsLeftLabel(left))}</span></button>`;};
    const rs=b.ride&&_sessDisp(b.ride),tys=_caApTypes(rs);
    if(b.ty&&b.ty!=='answer'&&!tys.includes(b.ty))b.ty='';
    const few=rs&&spotsLeft(rs.id)<n?`<div class="tag-ban-warn" role="alert"><span>${esc(_tnk('caBkFew',Math.max(0,spotsLeft(rs.id))).replace('{0}',String(Math.max(0,spotsLeft(rs.id)))).replace('{1}',String(n)))}</span></div>`:'';
    body=`<div class="chrome-dbody">${esc(t('caBkInviteBody'))}</div>
      <div class="form-group ca-ap-sec"><label>${t('amTagsTitle')}</label><div class="ca-ap-tags">${chips||`<span class="am-meta">${t('amNoTags')}</span>`}</div></div>
      <div class="form-group ca-ap-sec"><label id="ca-bk-ride-l">${t('caRideLbl')}</label>${rides.length?`<div class="ca-ap-rides" role="radiogroup" aria-labelledby="ca-bk-ride-l">${rides.map(opt).join('')}</div>`:`<div class="ca-ap-none">${t('caRideNoOpen')}</div>`}</div>
      ${few}
      ${rs&&_hasRideGroups(rs)?_rgField(b.rg,'_caBkRg',rs):''}
      ${tys.length?`<div class="form-group ca-ap-ty"><label>${t('bikeTypeLabel')} *</label><div class="ca-ap-tys">${[['answer',t('caBkTyAnswer')],...tys.map(ty=>[ty,typeLabel(ty)])].map(([ty,l])=>{const on=b.ty===ty;return`<button type="button" class="toggle-btn${on?' active':''}" aria-pressed="${on?'true':'false'}" data-ca-ty="${esc(ty)}" data-on-click="${_on("_caBkTy",ty)}">${esc(l)}</button>`;}).join('')}</div></div>`:''}`;
    const rival=b.tags.includes(TAG_COMMUNITY)&&(b.tags.includes(TAG_PETROMIN)||b.tags.includes(TAG_VLAP));
    if(rival)body+=`<div class="tag-ban-warn tag-rival-warn" role="alert"><span>${esc(t(b.tags.includes(TAG_VLAP)?'tagOneOfTwoVl':'tagOneOfTwo'))}</span></div>`;
    wait=!b.ride||(tys.length>0&&!b.ty)||(!!rs&&_hasRideGroups(rs)&&!_rgFor(rs,b.rg))||rival;
  }else{
    const fs=_caBkFixFields(b.ids);b.fields=b.fields.filter(k=>fs.includes(k));
    body=`<div class="chrome-dbody">${esc(t('caBkFixSub'))}</div>
      <div class="ca-ap-tags ca-fx-fields" role="group">${fs.map(k=>{const on=b.fields.includes(k);return`<button type="button" class="toggle-btn${on?' active':''}" aria-pressed="${on?'true':'false'}" data-ca-fix="${k}" data-on-click="${_on("_caBkTog","fields",k)}">${esc(t(CA_FIX_LBL[k]))}</button>`;}).join('')}</div>
      <div class="form-group ca-ap-sec ca-fx-note"><label for="ca-bk-note">${t('caFixNoteLbl')}</label><textarea id="ca-bk-note" rows="2" maxlength="500" placeholder="${esc(t('caFixNotePh'))}" data-on-input="${_on("_caBkNote",_P("value"))}">${esc(b.note)}</textarea></div>`;
    wait=!b.fields.length;
  }
  body+=_caBkHeldHtml(b.ids);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_backdropOnly",_EV,_EL,"_caBkClose")}">
    <div class="confirm-box ca-ap-box ca-bk-box" role="dialog" aria-modal="true" aria-labelledby="ca-bk-title" data-ca-bk="${b.kind}">
      <div class="chrome-dh10"><div class="chrome-dt" id="ca-bk-title">${esc(_tnk(inv?'caBkInviteTitle':'caBkFixTitle',n).replace('{0}',String(n)))}</div>
        <button type="button" data-on-click="${_on("_caBkClose")}" aria-label="${t('closeBtn')}" class="chrome-x x-close"${b.busy?' disabled':''}>&times;</button></div>
      ${body}
      ${b.busy?`<div class="ca-bk-prog" role="status">${esc(t('caBkWorking').replace('{0}',String(b.done)).replace('{1}',String(n)))}</div>`:''}
      <div class="chrome-dact">
        <button type="button" class="btn-secondary" data-on-click="${_on("_caBkClose")}"${b.busy?' disabled':''}>${t('cancelBtn')}</button>
        <button type="button" class="btn-primary chrome-mw100 ca-bk-go"${wait||b.busy?' disabled':''} data-on-click="${_on("_caBkGo")}">${esc(t(inv?'caInviteBtn':'caFixGo'))} (${n})</button>
      </div>
    </div></div>`;
}
async function _caBkGo(){
  const b=S._caBk;if(!b||b.busy||S._caWorking||S._caBulkBusy)return;
  const inv=b.kind==='invite';
  if(inv&&!_caRides().some(s=>s.id===b.ride))return;
  if(!inv&&!b.fields.length)return;
  b.busy=true;b.done=0;S._caBulkBusy=true;_caBkRender();
  const rows=[];
  try{
    for(const id of b.ids){
      const a=_caFind(id);
      if(!a||a.status!=='pending'){rows.push({a,ok:false,why:t('caErrDecided')});}
      else{let r;try{r=await(inv?_caBkInviteOne(a,b):_caBkFixOne(a,b));}catch(e){r={ok:false,why:(e&&e.message)||t('caErr')};}rows.push({a,...r});}
      b.done++;_caBkRender();
    }
  }finally{S._caBulkBusy=false;b.busy=false;}
  S._caAppSel=new Set();S._caBk=null;
  const n=rows.filter(r=>r.ok).length,fail=rows.length-n;
  toast(t(inv?'caBkInvited':'caBkAsked').replace('{0}',String(n))+(fail?' · '+t('caBulkFailed').replace('{0}',String(fail)):''),fail?'warning':'success');
  renderCommunity();
  if(inv)loadDataLight().then(()=>renderStaffQueue()).catch(()=>{});
  _caBkMsgsOpen(b.kind,rows,inv?b.ride:null);
}
// One invitation, as _caApGo makes one: approved (with the Community tag only when ticked), the ride on the
// application, the tags and the place on the ride's Final list on the bike staff chose (their own answer, when
// that is what staff picked). No place saved: the application stops naming the ride, as a single one does.
async function _caBkInviteOne(a,b){
  const acct=_caAcct(a),cid=acct&&acct.id;
  if(_caApRival({kind:'invite',tags:b.tags},cid))return{ok:false,why:t((b.tags.includes(TAG_VLAP)||_caTagHeld(cid,TAG_VLAP))?'tagOneOfTwoVl':'tagOneOfTwo')}; // the rule that clashes, as _caApGo says it
  const comm=b.tags.includes(TAG_COMMUNITY);
  S._caWorking=true;
  const args={p_id:a.id,p_by:_opName()||null};if(!comm)args.p_community=false;
  let res;try{res=await sb.rpc('staff_community_approve',args);}catch(e){res={error:e};}
  S._caWorking=false;
  if(_caRpcErr(res))return{ok:false,why:t('caErr')};
  const d=res.data;if(!d.ok){_caLoad();return{ok:false,why:t('caErrDecided')};}
  Object.assign(a,{status:'approved',decided_at:new Date().toISOString(),decided_by:_opName()||null,customer_id:d.customer_id,existing_account:!!d.existing,account_oauth:!!d.oauth,invited_session:b.ride});
  let r;try{r=await sb.from('community_applications').update({invited_session:b.ride}).eq('id',a.id);}catch(e){r={error:e};}
  if(r&&r.error&&!/invited_session/.test(String(r.error.message||'')))_writeErr(r,'application invite');
  let booked;try{booked=await _caApExtras(a,d,b.tags.filter(x=>x!==TAG_BLACKLIST),b.ride,comm,false,b.rg,b.ty==='answer'?null:b.ty||null);}catch(e){booked='failed';}
  if(booked==='failed'){
    if(a.invited_session===b.ride){a.invited_session=null;
      let x;try{x=await sb.from('community_applications').update({invited_session:null}).eq('id',a.id).eq('invited_session',b.ride);}catch(e){x={error:e};}
      if(x&&x.error&&!/invited_session/.test(String(x.error.message||'')))_writeErr(x,'application invite');}
    return{ok:false,why:t('caBkNotBooked'),d,kind:d.password?'temp':null};
  }
  logAction(_lgw(()=>t('caInvitedToast').replace('{0}',a.name)));
  return{ok:true,d,kind:'invite'};
}
async function _caBkFixOne(a,b){
  const allowed=_caFixFields(a,'ca'),fields=CA_FIX_FIELDS.filter(k=>b.fields.includes(k)&&allowed.includes(k)),note=String(b.note||'').trim().slice(0,500);
  if(!fields.length)return{ok:false,why:t('caFixPick')};
  S._caWorking=true;
  let res;try{res=await sb.rpc('staff_community_ask_changes',{p_id:a.id,p_fields:fields,p_note:note||null,p_by:_opName()||null});}catch(e){res={error:e};}
  S._caWorking=false;
  if(_caRpcErr(res))return{ok:false,why:t('caErr')};
  const d=res.data;if(!d.ok)return{ok:false,why:t(d.error==='decided'?'caErrDecided':'caErr')};
  Object.assign(a,{fix_token:d.token,fix_fields:Array.isArray(d.fields)?d.fields:fields,fix_note:note||null,fix_asked_at:new Date().toISOString(),fix_asked_by:_opName()||null,fix_done_at:null,fix_prev:null});
  logAction(_lgw(()=>t('caFixBtn')+': '+a.name+' · '+a.fix_fields.map(k=>t(CA_FIX_LBL[k])).join(', ')));
  return{ok:true,kind:'fix'};
}
// The sheet a run ends on: one message, as it reads, in a language staff pick (the first applicant's to begin
// with), and every applicant on a row with WhatsApp, Email and Copy, their own message in their own language. A row
// opened turns green, so staff see who is left. What was not done says why.
function _caBkMsgsOpen(kind,rows,sid){
  const list=(rows||[]).filter(r=>r&&r.a);if(!list.length)return;
  S._caBkM={kind,rows:list,sid,lang:'',sent:new Set(),wa:false,waLink:''};
  _caBkMsgsRender();
  if(kind==='invite')_caBkWaLoad();
}
function _caBkKind(r,M){return r.kind||(M.kind==='approve'?'existing':M.kind);}
function _caBkLang(a){return CA_MSG[a.lang]?a.lang:'en';}
function _caBkText(r,kind,lang){
  const M=S._caBkM,a=r.a,c=(S.customers||[]).find(x=>x.id===a.customer_id)||{};
  const d={name:c.name||a.name,email:c.email||a.email||'',phone:c.phone||a.phone||'',password:(r.d&&r.d.password)||null,oauth:!!a.account_oauth,
    existing:!!a.existing_account,sid:(M&&M.sid)||a.invited_session||null,wa:!!(M&&M.wa),waLink:(M&&M.waLink)||'',ig:true};
  if(kind==='still')d.link=_caStlLink(a.track_token,lang||_caBkLang(a));
  if(kind==='fix')d.fix={token:a.fix_token,fields:(a.fix_fields||[]).slice(),note:a.fix_note||''};
  return _caMsgBuild(kind,lang||_caBkLang(a),d);
}
function _caBkMsgsRender(){
  const M=S._caBkM,m=document.getElementById('confirm-modal');if(!M||!m)return;
  const ok=M.rows.filter(r=>r.ok||(r.d&&r.d.password)),bad=M.rows.filter(r=>!r.ok);
  const first=ok[0],plang=M.lang||(first?_caBkLang(first.a):'en');
  const pv=first?_caBkText(first,first.ok?_caBkKind(first,M):'temp',plang):'';
  const btns=(r,i,kind,lbl)=>{
    const a=r.a,txt=_caBkText(r,kind),wa=_waDigits(_waNum(a)||a.phone),mail=a.email;
    return`${lbl?`<span class="ca-bk-k">${esc(lbl)}</span>`:''}${wa?`<a class="btn-sm btn-secondary" href="${esc(`https://wa.me/${wa}?text=${encodeURIComponent(txt)}`)}" target="_blank" rel="noopener noreferrer" data-on-click="${_on("_caBkSent",i)}">${t('caWaBtn')}</a>`:''}${mail?`<a class="btn-sm btn-secondary" href="${esc(`mailto:${encodeURIComponent(mail)}?subject=${encodeURIComponent('MicroMobility Community')}&body=${encodeURIComponent(txt)}`)}" data-on-click="${_on("_caBkSent",i)}">${t('caEmailBtn')}</a>`:''}<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_caBkCopy",i,kind)}">${t('caCopyBtn')}</button>`;
  };
  const row=(r,i)=>{
    const lang=(LANGS.find(l=>l.code===_caBkLang(r.a))||{}).label||_caBkLang(r.a);
    const main=r.ok?btns(r,i,_caBkKind(r,M),''):'';
    const pwd=r.d&&r.d.password?btns(r,i,'temp',t('caTpMsgBtn')):'';
    return`<div class="ca-bk-row${M.sent.has(i)?' sent':''}" data-bk-row="${i}"><div class="ca-bk-who"><b>${esc(r.a.name||'')}</b><span class="am-meta">${esc(lang)}${r.ok?'':` · ${esc(t('caBkNotDone').replace('{0}',r.why||t('caErr')))}`}</span></div><div class="ca-bk-acts">${main}${pwd}</div></div>`;
  };
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_backdropOnly",_EV,_EL,"_caBkMsgsClose")}">
    <div class="modal-box ca-msg-box ca-bk-msgs" role="dialog" aria-modal="true" aria-labelledby="ca-bk-m-title">
      <div class="ca-msg-head"><div class="modal-title cmy-m0" id="ca-bk-m-title">${esc(_tnk('caBkMsgsTitle',ok.length).replace('{0}',String(ok.length)))}</div>
        <button type="button" class="ca-x x-close" data-on-click="${_on("_caBkMsgsClose")}" aria-label="${t('closeBtn')}">&times;</button></div>
      <div class="ca-msg-sub">${esc(t(ok.length?'caBkMsgsSub':'caBkNoneDone'))}</div>
      ${first?`<label class="ca-msg-lang">${t('caMsgLang')}<select data-on-change="${_on("_caBkLangSet",_P("value"))}">${LANGS_ST.map(l=>`<option value="${l.code}" lang="${l.code}"${l.code===plang?' selected':''}>${esc(l.label)}</option>`).join('')}</select></label>
      ${M.kind==='invite'&&M.waLink?`<label class="ca-wa-opt"><input type="checkbox"${M.wa?' checked':''} data-on-change="${_on("_caBkWaSet",_P("checked"))}">${esc(t('caInvWaLbl'))}</label>`:''}
      <textarea class="ca-msg ca-bk-pv" readonly dir="${_isRtl(plang)?'rtl':'ltr'}" aria-label="${esc(t('caBkPreview'))}">${esc(pv)}</textarea>`:''}
      <div class="ca-bk-list">${M.rows.map(row).join('')}</div>
      <div class="ca-actions"><button type="button" class="btn-primary" data-on-click="${_on("_caBkMsgsClose")}">${t('closeBtn')}</button></div>
    </div></div>`;
}
function _caBkMsgsClose(){S._caBkM=null;closeConfirm();}
function _caBkLangSet(v){if(S._caBkM){S._caBkM.lang=v;_caBkMsgsRender();}}
function _caBkWaSet(on){if(S._caBkM){S._caBkM.wa=!!on;_caBkMsgsRender();}}
// Marked as it opens, the row's class only: a repaint would take the link out from under the tap.
function _caBkSent(i){const M=S._caBkM;if(!M)return;M.sent.add(i);const el=document.querySelector(`[data-bk-row="${i}"]`);if(el)el.classList.add('sent');}
async function _caBkCopy(i,kind){
  const M=S._caBkM,r=M&&M.rows[i];if(!r)return;
  const txt=_caBkText(r,kind);
  try{await navigator.clipboard.writeText(txt);toast(t('caCopied'),'success');_caBkSent(i);}catch(e){toast(t('errConnection'),'error');}
}
async function _caBkWaLoad(){const link=await _caWaFetch();const M=S._caBkM;if(!M||M.kind!=='invite')return;M.waLink=link;if(!link)M.wa=false;_caBkMsgsRender();}
// The page's ⋯ (people round 2026-12-17, item 17): Export CSV (the export capability), Form drop-off, Refresh.
function _caPageMenu(){
  return _rowMenu('ca-page',[{label:esc(t('aprBtn')),act:()=>_aprOpen('ca'),cls:'apr-btn'},_can('export')?{label:esc(t('exportBtn')),act:()=>_apCsv('ca'),cls:'ca-csv'}:null,{label:esc(t('cfnBtn')),act:()=>_cfnOpen(),cls:'ca-funnel-btn'},{label:esc(t('ridersRefresh')),act:()=>_caLoad(true),cls:'ca-refresh'}],t('caTitle'),t('caTitle'));
}
// Sort, Cards or Table, the card details and Customize, inside the Filters panel (item 17): [main, more].
function _caPanelBits(){
  const v=_caView();
  const sortSel=_fField(esc(t('caSortLbl')),`<select class="filter-select ca-sort" aria-label="${esc(t('caSortLbl'))}" data-on-change="${_on("_caSortSet",_P("value"))}">${[['','apSortSuggested'],['new','caSortNew'],['old','caSortOld'],['name','caSortName'],['young','caSortYoung'],['old_age','caSortOlder'],['spentHi','spMost'],['spentLo','spLeast'],['tall','apSortTall'],['short','apSortShort'],['sent','apSortSent'],['decided','apSortDecided'],['updated','apSortUpdated']].map(([k,l])=>`<option value="${k}"${v.sort===k?' selected':''}>${esc(t(l))}</option>`).join('')}</select>`);
  const lay=_fField(esc(t('caLayLbl')),`<div class="ca-lay" role="group" aria-label="${esc(t('caLayLbl'))}">${[[false,'caLayCards'],[true,'caLayTable']].map(([on,l])=>`<button type="button" class="filter-pill${!!v.tbl===on?' active':''}" aria-pressed="${!!v.tbl===on}" data-ca-lay="${on?'table':'cards'}" data-on-click="${_on("_caLaySet",on)}">${esc(t(l))}</button>`).join('')}</div>`);
  const fields=v.tbl?'':`<div class="ca-fields" role="group" aria-label="${esc(t('caCardFields'))}"><span class="filter-field-lbl">${esc(t('caCardFields'))}</span>${CA_CARD_FIELDS.map(([k,l])=>`<label class="ca-fld"><input type="checkbox"${_caShow(k)?' checked':''} data-on-change="${_on("_caFieldToggle",k)}">${esc(t(l))}</label>`).join('')}</div>`;
  const cust=isAdmin()?`<button type="button" class="btn-sm btn-secondary ca-custom${S._apSet?' active':''}" aria-expanded="${S._apSet?'true':'false'}" data-on-click="${_on("_apSetToggle")}">${_artIcon('cog',13)} ${t('apCustomize')}</button>`:'';
  return[sortSel+lay,fields+cust];
}
// The device's old saved views (cq_ca_views) become the account's own views, once (item 17: one "Choose a view").
function _caViewsMove(){
  const old=_caViews(true);if(!old.length||!S._staffAuthed)return;
  try{localStorage.removeItem(CA_VIEWS_KEY);}catch(_){}
  const mine=_svMine('applications'),names=new Set(mine.map(x=>x.name));
  const add=old.filter(x=>!names.has(x.name)).map((x,i)=>({id:'v'+Date.now().toString(36)+i,sec:'applications',name:String(x.name).slice(0,40),desc:'',state:{f:x.f||'pending',q:x.q||'',sort:x.sort||'',ap:x.ap&&typeof x.ap==='object'?x.ap:{}},by:_opName()||'',at:new Date().toISOString()}));
  if(add.length)_svPut('applications',[...mine,...add]);
}
// What a saved Applications view holds: the status pill, the search, the sort and the filters (SV_SECS.applications).
function _caSvObj(){
  return{get f(){return S._caFilter||'pending';},set f(v){S._caFilter=v||'pending';},
    get q(){return S._caQ||'';},set q(v){S._caQ=String(v||'');},
    get sort(){return _caView().sort||'';},set sort(v){_caView().sort=String(v||'');_caViewSave();},
    get ap(){return{..._apF('ca')};},set ap(v){(S._apF=S._apF||{}).ca=v&&typeof v==='object'?{...v}:{};}};
}
function _caSvAfter(){S._caAppSel=new Set();renderCommunity();}
function _caToolbar(f){
  _caViewsMove();
  let bulk='';
  if(f==='pending'){
    const shown=_caShownPending(),ids=new Set(shown.map(a=>a.id)),sel=[...(S._caAppSel||[])].filter(id=>ids.has(id)),all=shown.length>0&&sel.length===shown.length;
    const ruleRej=shown.filter(a=>_caRulesFor(a).some(r=>r.action==='reject'));
    bulk=`<div class="ca-bulk">
      <label class="ca-fld"><input type="checkbox"${all?' checked':''}${shown.length?'':' disabled'} data-on-change="${_on("_caSelAll",_P("checked"))}">${t('caSelAll').replace('{0}',String(shown.length))}</label>
      ${sel.length?`<span class="ca-bulk-n">${t('bulkSelectedLabel')?`${sel.length} ${t('bulkSelectedLabel')}`:sel.length}</span><button type="button" class="btn-sm btn-primary" data-on-click="${_on("_caBulk","approve")}">${t('caApproveBtn')} (${sel.length})</button><button type="button" class="btn-sm btn-red" data-on-click="${_on("_caBulk","reject")}">${t('caRejectBtn')} (${sel.length})</button><button type="button" class="btn-sm btn-secondary ca-bk-invite" data-on-click="${_on("_caBkOpen","invite")}">${t('caInviteBtn')} (${sel.length})</button><button type="button" class="btn-sm btn-secondary ca-bk-fix" data-on-click="${_on("_caBkOpen","fix")}">${t('caFixBtn')} (${sel.length})</button>${S._caNoStl?'':`<button type="button" class="btn-sm btn-secondary ca-bk-still" data-on-click="${_on("_stlAsk")}">${t('stlBtn')} (${sel.length})</button>`}<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_caSelAll",false)}">${t('bulkClearSel')}</button>`:''}
      ${ruleRej.length?`<button type="button" class="btn-sm btn-secondary ca-apply-rules" data-on-click="${_on("_caApplyRules")}">${t('caApplyRules').replace('{0}',String(ruleRej.length))}</button>`:''}
    </div>`;
  }
  return`<div class="ca-tb" id="ca-tb">${_svBar('applications')}${bulk}</div>`;
}
// ── Where applicants leave the community form (B1, 20261111130000) ─────────────────────────────────────────
// The form sends anonymous counts (community_form_log): each screen reached and passed, the question a refused Continue
// named, the last screen and question before the page was left, an account made, an application sent. Never an
// answer or a name. staff_community_form_funnel(p_days) sums them for the dialog; a database without it answers
// PGRST202 and the dialog says the counts are not set up yet. The screen ids are the form's own; one not named here
// shows as it is.
const CFN_SCREENS={gate:'cfnScGate',signin:'cfnScSignin',about:'cfnScAbout',reach:'cfnScReach',emergency:'cfnScEmergency',password:'cfnScPassword',birth:'cfnScBirth',riding:'cfnScRiding',work:'cfnScWork',xem:'cfnScXem',check:'cfnScCheck'};
function _cfnScreen(id){return _own(CFN_SCREENS,id)?t(CFN_SCREENS[id]):String(id==null?'':id);}
function _cfnN(n){return(Number(n)||0).toLocaleString('en-US');}
function _cfnOpen(){S._cfn={days:30,busy:true,data:null,err:false,missing:false};_cfnRender();_cfnLoad();}
function _cfnDays(n){const F=S._cfn;if(!F||F.days===n)return;F.days=n;_cfnLoad();}
function _cfnClose(){S._cfn=null;closeConfirm();}
function _on__cfnRender_1(event,el){if(event.target===el)_cfnClose();}
async function _cfnLoad(){
  const F=S._cfn;if(!F||!sb)return;
  const days=F.days;F.busy=true;F.err=false;_cfnRender();
  let r;try{r=await sb.rpc('staff_community_form_funnel',{p_days:days});}catch(e){r={error:e};}
  if(S._cfn!==F||F.days!==days)return; // closed, or another range asked meanwhile
  if(!document.querySelector('#confirm-modal .cfn-box')){S._cfn=null;return;} // the dialog was closed another way
  F.busy=false;
  if(r&&r.error){if(_rpcAbsent(r.error))F.missing=true;else{F.err=true;console.error('form funnel',r.error);}}
  else{F.missing=false;F.data=r&&r.data&&typeof r.data==='object'?r.data:{};}
  _cfnRender();
}
function _cfnBody(F){
  if(F.missing)return`<p class="cfn-note">${esc(t('cfnNotSetUp'))}</p>`;
  if(F.err)return`<p class="cfn-note">${esc(t('errConnection'))}</p><button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_cfnLoad")}">${t('retryBtn')}</button>`;
  const d=F.data;if(!d)return _ldg();
  const arr=v=>Array.isArray(v)?v:[];
  const stat=(k,v)=>`<div class="cfn-stat"><b>${_cfnN(v)}</b><span>${esc(t(k))}</span></div>`;
  const head=`<div class="cfn-stats">${stat('cfnVisits',d.visits)}${stat('cfnMade',d.made)}${stat('cfnSent',d.sent)}</div>`;
  if(!Number(d.visits))return head+`<p class="cfn-note">${esc(t('cfnNone'))}</p>`;
  const tbl=(cols,rows)=>`<table class="t-cards analytics-trend-table cfn-t" data-nosort><thead><tr>${cols.map((c,i)=>`<th${i?' class="cfn-num"':''}>${esc(t(c))}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  const screens=arr(d.screens).map(s=>{const re=Number(s.reached)||0,pa=Number(s.passed)||0;
    return`<tr><td>${esc(_cfnScreen(s.screen))}</td><td class="cfn-num">${_cfnN(re)}</td><td class="cfn-num">${_cfnN(pa)}</td><td class="cfn-num">${re?Math.round(pa/re*100)+'%':'–'}</td></tr>`;});
  const left=arr(d.left_at).map(x=>`<tr><td>${esc(_cfnScreen(x.screen))}</td><td><bdi>${esc(x.field||'–')}</bdi></td><td class="cfn-num">${_cfnN(x.n)}</td></tr>`);
  const errs=arr(d.errors).map(x=>`<tr><td><bdi>${esc(x.field||'–')}</bdi></td><td><bdi>${esc(x.code||'–')}</bdi></td><td class="cfn-num">${_cfnN(x.n)}</td></tr>`);
  const dv=d.devices&&typeof d.devices==='object'?d.devices:{},other=Object.keys(dv).filter(k=>k!=='phone'&&k!=='desktop').reduce((s,k)=>s+(Number(dv[k])||0),0);
  const sec=(k,body)=>`<h3 class="cfn-h">${esc(t(k))}</h3>${body}`;
  return head
    +sec('cfnScreens',screens.length?tbl(['cfnColScreen','cfnColReached','cfnColPassed','cfnColPct'],screens):`<p class="cfn-note">${esc(t('cfnNone'))}</p>`)
    +sec('cfnLeft',left.length?tbl(['cfnColScreen','cfnColField','cfnColTimes'],left):`<p class="cfn-note">${esc(t('cfnNone'))}</p>`)
    +sec('cfnErrors',errs.length?tbl(['cfnColField','cfnColCode','cfnColTimes'],errs):`<p class="cfn-note">${esc(t('cfnNone'))}</p>`)
    +sec('cfnDevices',`<div class="cfn-stats">${stat('cfnPhones',dv.phone)}${stat('cfnDesktops',dv.desktop)}${other?stat('cfnOtherDev',other):''}</div>`);
}
function _cfnRender(){
  const F=S._cfn,host=document.getElementById('confirm-modal');if(!F||!host)return;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__cfnRender_1",_EV,_EL)}">
    <div class="modal-box ca-msg-box cfn-box" role="dialog" aria-modal="true" aria-labelledby="cfn-title" aria-busy="${F.busy?'true':'false'}">
      <div class="ca-msg-head">
        <div class="modal-title cmy-m0" id="cfn-title">${esc(t('cfnTitle'))}</div>
        <button type="button" class="ca-x x-close" data-on-click="${_on("_cfnClose")}" aria-label="${esc(t('closeBtn'))}">&times;</button>
      </div>
      <div class="ca-msg-sub">${esc(t('cfnSub'))}</div>
      <div class="cfn-range" role="group" aria-label="${esc(t('cfnRange'))}">${[7,30,90].map(n=>`<button type="button" class="filter-pill${F.days===n?' active':''}" aria-pressed="${F.days===n?'true':'false'}" data-cfn-days="${n}" data-on-click="${_on("_cfnDays",n)}">${esc(_tn('cntDays',n))}</button>`).join('')}</div>
      <div class="cfn-body">${_cfnBody(F)}</div>
    </div></div>`;
}
// Default tags and rules (staff_options 'community.app_rules', admins write): the tags an approval starts with,
// and rules on an application's answers that add a tag on approval or mark it to be rejected.
const CA_RULES_KEY='community.app_rules';
const CA_RULE_FIELDS=[['age','caRuleAge'],['nationality','caLblNat'],['gender','caLblGender'],['workplace','caLblWork'],['profession','caLblProf'],['heard_from','heardLabel'],['bike_type','caLblBike'],['own_bike','caLblOwnBike']];
function _caCfg(v){ // v: the row's items as read (null: no row); left out, this device's copy
  if(v===undefined)v=(S.staffOptions||{})[CA_RULES_KEY];
  const o=v&&typeof v==='object'&&!Array.isArray(v)?v:{};
  return{defaultTags:Array.isArray(o.defaultTags)?o.defaultTags:[TAG_COMMUNITY],rules:Array.isArray(o.rules)?o.rules.filter(r=>r&&r.field&&r.action):[]};
}
function _caRuleVal(a,f){
  if(f==='age'){try{return a.birth_date?_sxAgeAt(a.birth_date):null;}catch(e){return null;}}
  if(f==='own_bike')return a.own_bike==null?null:(a.own_bike?'yes':'no');
  return a[f]==null?null:String(a[f]);
}
function _caRuleHit(r,a){
  const v=_caRuleVal(a,r.field);if(v==null||v==='')return false;
  if(r.field==='age'){const n=Number(r.value);if(!Number.isFinite(n))return false;return r.op==='lt'?v<n:v>=n;}
  const x=String(v).toLowerCase(),y=String(r.value||'').trim().toLowerCase();if(!y)return false;
  return r.op==='contains'?x.includes(y):x===y;
}
function _caRulesFor(a){return _caCfg().rules.filter(r=>_caRuleHit(r,a));}
function _caDefaultTags(a){
  const ts=[..._caCfg().defaultTags];
  if(a)_caRulesFor(a).forEach(r=>{if(r.action==='tag'&&r.tag&&!ts.includes(r.tag))ts.push(r.tag);});
  return ts.filter(tid=>tid!==TAG_BLACKLIST&&(tid===TAG_COMMUNITY||_tagsShown().some(tg=>tg.id===tid))); // Community is the approval's own, loaded tags or not; a hidden tag is no longer given
}
function _caRuleValLabel(r){
  if(r.field==='gender')return _caGender(r.value);
  if(r.field==='own_bike')return t(r.value==='yes'?'caYes':'caNo');
  if(r.field==='bike_type')return typeLabel(r.value);
  if(r.field==='heard_from')return heardLabel(r.value);
  if(r.field==='nationality')return nationalityLabel(String(r.value||''));
  return String(r.value||'');
}
function _caRuleText(r){
  const f=CA_RULE_FIELDS.find(x=>x[0]===r.field),op=r.field==='age'?t(r.op==='lt'?'caRuleUnder':'caRuleAtLeast'):t(r.op==='contains'?'caRuleContains':'caRuleIs');
  const tg=r.action==='tag'&&(S.tags||[]).find(x=>x.id===r.tag);
  return`${f?t(f[1]):r.field} ${op} ${_caRuleValLabel(r)} → ${r.action==='reject'?t('caRuleReject'):'+ '+(tg?tg.name:'')}`;
}
function _caRuleChips(a){const h=_caRulesFor(a);return h.length?`<div class="ca-rules">${h.map(r=>`<span class="ca-rule ca-rule-${r.action==='reject'?'rej':'tag'}">${esc(_caRuleText(r))}</span>`).join('')}</div>`:'';}
async function _caApplyRules(){
  const ids=_caShownPending().filter(a=>_caRulesFor(a).some(r=>r.action==='reject')).map(a=>a.id);
  return _caBulk('reject',ids);
}
