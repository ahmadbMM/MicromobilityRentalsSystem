// The safety read's age: a minute, five while the staff-ref channel tells every change (20261217120000).
function _apEvery(){return _refLive?3e5:6e4;}
// A change to either list told on staff-ref ({op,id,changed_at}, 20261217120000; setupRefRealtime calls this by name): a
// list read at least once reads what changed, 800 ms after the last word, one read at a time (one more after a running one).
function _apRt(k){
  const P=k==='la'?'_la':'_ca';if(!Array.isArray(S[P+'Apps']))return;
  clearTimeout(S[P+'RtT']);S[P+'RtT']=setTimeout(()=>{if(S[P+'Busy'])S[P+'Again']=true;else _apRead(k);},800);
}
// Who is reviewing (20261217120000, staff_app_claim): opening one application's Approve, Reject, Invite to ride, Ask for
// changes, Schedule or Cancel claims it in the background; another staff member's claim under 15 minutes old asks first,
// and Continue takes it over. Closing the dialog with the application as it was lets the claim go; a decision needs
// nothing (the database clears claims when the status changes). Bulk actions claim nothing; without the function, nothing.
function _apClmRow(k,id){return((k==='la'?S._laApps:S._caApps)||[]).find(a=>a&&a.id===id)||null;}
function _apClmHeld(a){
  if(!a||!a.claimed_by||!a.claimed_at||a.claimed_by===_opName())return null;
  const ms=Date.now()-Date.parse(a.claimed_at);
  return ms<9e5&&ms>-9e5?{by:a.claimed_by,min:Math.max(0,Math.floor(ms/6e4))}:null;
}
// The card's chip, in its checks row (a pending application only).
function _apClmChip(a){const h=a&&a.status==='pending'&&_apClmHeld(a);return h?`<span class="ca-chk ca-chk-info ap-clm">${esc(t('apClmChip').replace('{0}',h.by).replace('{1}',h.min))}</span>`:'';}
// true: draw the dialog now (its claim goes out once it is up); false: someone else holds it and the question is up.
// reopen draws the dialog again after Continue; cancel runs after Cancel. One gate a tick per application (_bkaFix's
// gate, then _caFxOpen's).
function _apClmGate(k,id,reopen,cancel){
  const key=k+':'+id;
  if(S._apClmOff||S._apClmTick===key)return true;
  const force=S._apClmPass===key;S._apClmPass=null;
  const h=!force&&_apClmHeld(_apClmRow(k,id));
  if(h){_apClmAsk(k,id,h,reopen,cancel);return false;}
  S._apClmTick=key;setTimeout(()=>{S._apClmTick=null;_apClmTake(k,id,force,reopen,cancel);},0);
  return true;
}
async function _apClmAsk(k,id,h,reopen,cancel){
  const ok=await askConfirm({title:t('apClmTitle'),body:esc(t('apClmBody').replace('{0}',h.by).replace('{1}',h.min)),confirmLabel:t('apClmGo'),confirmClass:'btn-primary ap-clm-go'});
  if(!ok){if(cancel)cancel();return;}
  S._apClmPass=k+':'+id;reopen();S._apClmPass=null;
}
async function _apClmRpc(k,id,on,force){
  const by=_opName();if(S._apClmOff||!sb||!by)return null;
  let r;try{r=await sb.rpc('staff_app_claim',{p_kind:k==='la'?'learn':'community',p_id:id,p_by:by,p_on:on,p_force:!!force});}catch(e){r={error:e};}
  if(r&&r.error){if(_rpcAbsent(r.error))S._apClmOff=true;return null;}
  const d=r&&r.data,a=_apClmRow(k,id);
  if(d&&a&&(d.ok||d.error==='held'))Object.assign(a,on||!d.ok?{claimed_by:d.claimed_by||null,claimed_at:d.claimed_at||null}:{claimed_by:null,claimed_at:null});
  return d||null;
}
async function _apClmTake(k,id,force,reopen,cancel){
  const host=document.getElementById('confirm-modal'),up=()=>!!host&&host.style.display!=='none',box=host&&host.firstElementChild; // box: the dialog as it stood when the claim left
  const d=await _apClmRpc(k,id,true,force);if(!d)return;
  if(d.ok){
    if(!up())return _apClmRpc(k,id,false); // closed before the answer came
    const st=(_apClmRow(k,id)||{}).status;
    const obs=new MutationObserver(()=>{if(up())return;obs.disconnect();const a=_apClmRow(k,id);if(a&&a.status===st)_apClmRpc(k,id,false);});
    obs.observe(host,{attributes:true,attributeFilter:['style']});
  }else if(d.error==='held'&&((S._caAp&&S._caAp.id===id)||(S._caFx&&S._caFx.id===id))){ // taken a moment before: ask now
    S._caAp=null;S._caFx=null;
    const h=_apClmHeld(_apClmRow(k,id));if(h)_apClmAsk(k,id,h,reopen,cancel);
  }else if(d.error==='held'&&k==='la'&&box&&up()&&host.firstElementChild===box){ // learn to ride's Set lesson time and Cancel, still up as drawn: the same question, not two staff saving over each other
    const h=_apClmHeld(_apClmRow(k,id));if(h){closeConfirm();setTimeout(()=>_apClmAsk(k,id,h,reopen,cancel),0);}
  }
}
// The lesson's day, time and place: the day and time in Riyadh, the place remembered on this
// device for the next one.
function _laSchedule(id){
  const a=_laFind(id);if(!a||(a.status!=='pending'&&a.status!=='scheduled'))return;
  if(!_apClmGate('la',id,()=>_laSchedule(id)))return;
  const cur=a.status==='scheduled'&&a.lesson_at?_wsLocal(a.lesson_at):null;
  let place=a.lesson_place||'';
  if(!place){try{place=localStorage.getItem('cq_learn_place')||'';}catch(_){}}
  const who=_laWho(a);
  // Every learner on its own line: name (tag) · age · riding so far.
  // A part not given is left out ("undefined years" and an empty "·" showed before).
  const sub=_laLearners(a).map(l=>[`${esc(_laName(a,l)||t('caNoAnswer'))} (${esc(t(LA_WHO_TAG[l.who]||'laOtherTag'))})`,
    l.age!=null&&l.age!==''?esc(_tnk('caAgeYears',l.age).replace('{0}',l.age)):'',l.level&&LA_LEVEL[l.level]?esc(t(LA_LEVEL[l.level])):''].filter(Boolean).join(' · ')).join('<br>');
  _wsDlg(t(cur?'laReschedTitle':'laSchedTitle').replace('{0}',who),sub,
    `${_wsWhenFields(cur?cur.date:'',cur?cur.time:'')}
    <div class="form-group"><label for="la-place">${t('laLblPlace')} <span class="label-hint">${t('laPlaceHint')}</span></label><input type="text" id="la-place" maxlength="120" value="${esc(place)}"></div>`,
    `<span class="cmy-f1"></span><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary la-sched-save" data-on-click="${_on("_laScheduleSave",a.id)}">${t('laSchedSave')}</button>`);
}
async function _laScheduleSave(id){
  const a=_laFind(id);if(!a||S._laWorking)return;
  const d=_wsVal('ws-d'),tm=_wsVal('ws-t'),place=_wsVal('la-place');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!/^\d{2}:\d{2}$/.test(tm))return _wsDlgErr('wsSchedErr');
  const iso=`${d}T${tm}:00+03:00`,ms=Date.parse(iso); // Riyadh keeps no summer time
  if(!(ms>=Date.now()-864e5&&ms<=Date.now()+365*864e5))return _wsDlgErr('laWhenErr');
  const moved=a.status==='scheduled';
  S._laWorking=true;
  let res;try{res=await sb.rpc('staff_learn_schedule',{p_id:a.id,p_at:iso,p_place:place||null,p_by:_opName()||null});}catch(e){res={error:e};}
  S._laWorking=false;
  if(_caRpcErr(res))return _wsDlgErr('caErr');
  const r=res.data;
  if(!r.ok){
    if(r.error==='when')return _wsDlgErr('laWhenErr');
    closeConfirm();toast(t('laErrDecided'),'warning');_laLoad();return;
  }
  try{if(place)localStorage.setItem('cq_learn_place',place);}catch(_){}
  closeConfirm();
  Object.assign(a,{status:'scheduled',lesson_at:r.lesson_at||iso,lesson_place:r.lesson_place!=null?r.lesson_place:(place||null),
    decided_at:new Date().toISOString(),decided_by:_opName()||null,customer_id:r.customer_id||a.customer_id,existing_account:!!r.existing,account_oauth:!!r.oauth});
  const msg=_lgw(()=>t('laSetToast').replace('{0}',_laWho(a)).replace('{1}',fmtStamp(a.lesson_at)));
  logAction(msg);toast(msg,'success');
  renderCommunity();
  // A new account's first message carries its password; a moved lesson only the new time.
  _laMsgShow(a,r.password?'new':moved&&!r.first?'moved':r.existing?'existing':'made',r);
}
async function _laDecide(a,status){
  S._laWorking=true;
  let res;try{res=await sb.rpc('staff_learn_decide',{p_id:a.id,p_status:status,p_by:_opName()||null});}catch(e){res={error:e};}
  S._laWorking=false;
  if(_caRpcErr(res)){toast(t('caErr'),'error');return false;}
  if(!res.data.ok){toast(t('laErrDecided'),'warning');_laLoad();return false;}
  Object.assign(a,{status,decided_at:new Date().toISOString(),decided_by:_opName()||null},status==='pending'?{lesson_at:null}:{});
  return true;
}
// Done and Cancel can be undone (the topbar's Undo, or History > Log): the sign-up goes back where it
// was, and a cancelled one that had no lesson yet goes back to New.
// The sign-up is looked up again when the undo runs: a reload of the list meanwhile (_laLoad) holds new rows, and the one kept from the action would change off screen.
function _laUndoTo(a,prev){const id=a.id;return async()=>{if(!(await _laDecide(_laFind(id)||a,prev)))return false;renderCommunity();};} // false: nothing was reversed (doUndo keeps it undoable)
async function _laDone(id){
  const a=_laFind(id);if(!a||a.status!=='scheduled'||S._laWorking)return;
  if(!(await _laDecide(a,'done')))return;
  const msg=_lgw(()=>t('laDoneToast').replace('{0}',_laWho(a)));
  pushUndo(msg,_laUndoTo(a,'scheduled'));toast(msg,'success');renderCommunity();
}
async function _laCancel(id){
  const a=_laFind(id);if(!a||(a.status!=='pending'&&a.status!=='scheduled')||S._laWorking)return;
  if(!_apClmGate('la',id,()=>_laCancel(id)))return;
  const ok=await askConfirm({title:t('laCancelTitle').replace('{0}',_laWho(a)),body:esc(t('laCancelBody')),confirmLabel:t('laCancelBtn'),confirmClass:'btn-red'});
  if(!ok)return;
  const prev=a.status;
  if(!(await _laDecide(a,'cancelled')))return;
  const msg=_lgw(()=>t('laCancelledToast').replace('{0}',_laWho(a)));
  pushUndo(msg,_laUndoTo(a,prev));toast(msg);renderCommunity();
}
async function _laReopen(id){
  const a=_laFind(id);if(!a||a.status!=='cancelled'||S._laWorking)return;
  if(!(await _laDecide(a,'pending')))return;
  toast(t('laReopenedToast'));renderCommunity();
}
async function _laNewPwd(id){
  const a=_laFind(id);if(!a||a.status!=='scheduled'||a.existing_account!==false||S._laWorking)return;
  const ok=await askConfirm({title:t('caNewPwdTitle'),body:esc(t('caNewPwdBody')),confirmLabel:t('caNewPwdBtn'),confirmClass:'btn-primary'});
  if(!ok)return;
  S._laWorking=true;
  let res;try{res=await sb.rpc('staff_learn_new_password',{p_id:a.id});}catch(e){res={error:e};}
  S._laWorking=false;
  if(_caRpcErr(res)){toast(t('caErr'),'error');return;}
  if(!res.data.ok){
    const gone=res.data.error==='not_new'||res.data.error==='missing';
    toast(res.data.error==='chosen'?t('caErrChosen'):gone?t('laAcctGone'):t('caErr'),(res.data.error==='chosen'||gone)?'warning':'error');
    if(gone)_laLoad();
    return;
  }
  _laMsgShow(a,'new',res.data);
}
// The message again, later: the sign-in lines name the account as it is now.
function _laMsgOpen(id){
  const a=_laFind(id);if(!a)return;
  const c=_laAcctOf(a)||{};
  _laMsgShow(a,a.existing_account?'existing':'made',{email:c.email||a.email,phone:c.phone||a.phone,oauth:a.account_oauth});
}
// a: the sign-up, or its id (the changes message, from the card's button).
function _laMsgShow(a,kind,d){
  if(typeof a==='string')a=_laFind(a);if(!a)return;d=d||{};
  S._laMsg={id:a.id,kind,lang:LA_MSG[a.lang]?a.lang:'en',
    d:{email:d.email||a.email||'',phone:d.phone||a.phone||'',password:d.password||null,oauth:!!d.oauth}};
  _laMsgRender();
}
// "Sunday, 5 October 2026 / 6:00 pm / place", one line each, in the message's language, Riyadh time.
function _laWhenLines(a,lang){
  const L=_langOf(lang),dt=new Date(a.lesson_at),out=[];
  try{
    out.push(_dtf(L.locale,{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:KSA_TZ}).format(dt));
    out.push(_dtf(L.locale,{hour:'numeric',minute:'2-digit',timeZone:KSA_TZ,...(lang==='en'?{hourCycle:'h12'}:{})}).format(dt));
  }catch(e){out.push(fmtStamp(a.lesson_at));}
  if(a.lesson_place)out.push(a.lesson_place);
  return out;
}
function _laMsgBuild(a,kind,lang,d){return _bkFirst(_laMsgBody(a,kind,lang,d));}
function _laMsgBody(a,kind,lang,d){
  const m=LA_MSG[lang]||LA_MSG.en,c=CA_MSG[lang]||CA_MSG.en,L=[];
  const first=String(a.name||'').trim().split(/\s+/)[0]||'';
  // Whose lesson: "Your lesson", "Sara's lesson", or several named together in the language's own
  // list ("Huda, Sara and Omar"), the applicant by their first name.
  const Ls=_laLearners(a),one=Ls.length===1?Ls[0]:null;
  const names=Ls.map(l=>l.who==='self'?first:String(l.name||'').trim());
  let list=names.join(', ');
  try{list=new Intl.ListFormat(_langOf(lang).locale,{style:'long',type:'conjunction'}).format(names);}catch(e){}
  const head=moved=>one?(one.who==='self'?(moved?m.moved:m.lesson):(moved?m.movedChild:m.lessonChild).replace('{learner}',names[0]))
    :(moved?m.movedMany:m.lessonMany).replace('{learners}',list);
  { // an admin's own text for this message (Settings > Message templates), filled in
    const id=kind==='fix'?'la_fix':kind==='moved'?'la_moved':'la_signup';
    if(_tplOver(id,lang)!=null){
      const f=CA_FIX_MSG[lang]||CA_FIX_MSG.en,x=LA_FIX_MSG[lang]||LA_FIX_MSG.en,ids=[];
      if(d.email)ids.push(`${c.email}: ${d.email}`);
      if(d.phone)ids.push(`${c.mobile}: ${_caPhoneShow(d.phone)}`);
      const acct=kind==='new'?[m.madeAcct,CA_SITE,'',...ids,...(d.password?[`${c.temp}: ${d.password}`]:[]),'',c.both,c.first]
        :kind==='existing'?[m.hasAcct,CA_SITE,'',...ids,'',...(d.oauth?[c.oauth]:[c.both,c.forgot])]
        :[c.ready,CA_SITE,'',...ids,'',c.both,c.forgot];
      return _tplUse(id,lang,{first_name:first,lesson:[head(kind==='moved'),..._laWhenLines(a,lang)].join('\n'),account:acct.join('\n'),
        fields:(a.fix_fields||[]).map(k=>'• '+(k==='workplace'?x.workplace:f[k]||k)).join('\n'),note:a.fix_note?f.note+' '+a.fix_note:'',link:a.fix_token?_laFixLink(a.fix_token,lang):''});
    }
  }
  L.push(c.hi.replace('{name}',first),'');
  if(kind==='fix'){ // Ask for changes: what to update, the note, and the link (no lesson, no account details)
    const f=CA_FIX_MSG[lang]||CA_FIX_MSG.en,x=LA_FIX_MSG[lang]||LA_FIX_MSG.en;
    L.push(m.thanks,'',x.ask,...(a.fix_fields||[]).map(k=>'• '+(k==='workplace'?x.workplace:f[k]||k)),'');
    if(a.fix_note)L.push(f.note+' '+a.fix_note,'');
    L.push(f.open,_laFixLink(a.fix_token,lang),'',c.team);
    return L.join('\n');
  }
  if(kind==='moved'){
    L.push(head(true),..._laWhenLines(a,lang),'',m.change,'',m.seeYou,c.team);
    return L.join('\n');
  }
  L.push(m.thanks,'',head(false),..._laWhenLines(a,lang),'');
  const ids=[];
  if(d.email)ids.push(`${c.email}: ${d.email}`);
  if(d.phone)ids.push(`${c.mobile}: ${_caPhoneShow(d.phone)}`);
  if(kind==='new'){
    L.push(m.madeAcct,CA_SITE,'',...ids);
    if(d.password)L.push(`${c.temp}: ${d.password}`);
    L.push('',c.both,c.first);
  }else if(kind==='existing'){
    L.push(m.hasAcct,CA_SITE,'',...ids,'');
    if(d.oauth)L.push(c.oauth);else L.push(c.both,c.forgot);
  }else{
    L.push(c.ready,CA_SITE,'',...ids,'',c.both,c.forgot);
  }
  L.push('',m.change,'',m.seeYou,c.team);
  return L.join('\n');
}
// Handlers of the markup below.
function _on__laMsgRender_1(event,el){if(event.target===el)_laMsgClose()}
function _on__laMsgRender_2(event,el){S._laMsg.lang=el.value;_laMsgRender()}
function _laMsgRender(){
  const m=S._laMsg,host=document.getElementById('confirm-modal');if(!m||!host)return;
  const a=_laFind(m.id);if(!a)return;
  const txt=_laMsgBuild(a,m.kind,m.lang,m.d);
  const waTo=_waNum(a)||a.phone; // the WhatsApp number they gave, as the community message does (bug hunt 2026-10-28)
  const wa=`https://wa.me/${_waDigits(waTo)}?text=${encodeURIComponent(txt)}`;
  const mail=`mailto:${encodeURIComponent(a.email||'')}?subject=${encodeURIComponent('MicroMobility')}&body=${encodeURIComponent(txt)}`;
  const sub={new:'caMsgNew',existing:'caMsgExisting',made:'laMsgMade',moved:'laMsgMoved',fix:'laMsgFix'}[m.kind]||'caMsgExisting';
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__laMsgRender_1",_EV,_EL)}">
    <div class="modal-box ca-msg-box" role="dialog" aria-modal="true" aria-labelledby="la-msg-title">
      <div class="ca-msg-head">
        <div class="modal-title cmy-m0" id="la-msg-title">${esc(t('caMsgTitle').replace('{0}',a.name||''))}</div>
        <button type="button" class="ca-x x-close" data-on-click="${_on("_laMsgClose")}" aria-label="${t('closeBtn')}">&times;</button>
      </div>
      <div class="ca-msg-sub">${t(sub)}</div>
      ${m.d.password?`<div class="ca-pwd-box"><span>${t('caPwdLbl')}</span><b class="ca-pwd" dir="ltr">${esc(m.d.password)}</b></div>`:''}
      <label class="ca-msg-lang">${t('caMsgLang')}<select id="la-msg-lang" data-on-change="${_on("_on__laMsgRender_2",_EV,_EL)}">${LANGS_ST.map(l=>`<option value="${l.code}" lang="${l.code}"${l.code===m.lang?' selected':''}>${esc(l.label)}</option>`).join('')}</select></label>
      <textarea id="la-msg-text" class="ca-msg" readonly dir="${_isRtl(m.lang)?'rtl':'ltr'}" aria-label="${esc(t('caMsgTitle').replace('{0}',a.name||''))}">${esc(txt)}</textarea>
      <div class="ca-actions">
        <button type="button" class="btn-primary la-copy" data-on-click="${_on("_laMsgCopy")}">${t('caCopyBtn')}</button>
        ${waTo?`<a class="btn-secondary la-wa" data-wa-t="${m.kind==='fix'?'la_fix':m.kind==='moved'?'la_moved':'la_signup'}" data-wa-c="${esc(a.customer_id||'')}" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">${t('caWaBtn')}</a>`:''}
        ${a.email?`<a class="btn-secondary la-mail" href="${esc(mail)}">${t('caEmailBtn')}</a>`:''}
      </div>
    </div></div>`;
}
function _laMsgClose(){S._laMsg=null;closeConfirm();}
async function _laMsgCopy(){
  const m=S._laMsg,a=m&&_laFind(m.id);if(!a)return;
  const txt=_laMsgBuild(a,m.kind,m.lang,m.d);
  try{await navigator.clipboard.writeText(txt);toast(t('caCopied'),'success');}
  catch(e){const el=document.getElementById('la-msg-text');if(el){el.focus();el.select();try{if(document.execCommand('copy'))toast(t('caCopied'),'success');}catch(_){}}} // a refused copy leaves the text selected, not "Copied"
}
