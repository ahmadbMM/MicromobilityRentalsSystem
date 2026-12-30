function _ambAcct(a){
  const X=_acctIx();
  if(a.customer_id){const c=X.id.get(a.customer_id);if(c)return c;}
  const k=_phoneKey(a.phone);if(!k)return null;
  const h=X.ph.get(k)||[];return h.length===1?h[0]:null;
}
function _ambHit(a,q){
  {const P=_sqOf(q);if(P)return P.r({ph:[a.phone],em:[a.email],cid:a.customer_id,st:a.status})&&_ambHit(a,P.q);} // phone:, email:, status:, tag: (s10b)
  const s=String(q||'').trim().toLowerCase();if(!s)return true;
  if(_sxHit([a.name,a.code,a.instagram,a.why],s))return true;
  return _phoneHit(a.phone,q);
}
// The code the database would suggest: the first name's Latin letters and 10, then 20, 30... past the codes taken
// (full review 2026-12-22, app63-8): it always offered NAME10, and a second applicant of the same first name was
// answered 'code taken' with the code left to invent by hand.
function _ambSuggest(a){
  const b=String(a.name||'').trim().split(/\s+/)[0].replace(/[^A-Za-z]/g,'').toUpperCase().slice(0,14),base=b.length>=3?b:'RIDER';
  const taken=new Set();
  (_amb().rows||[]).forEach(x=>{if(x&&x.code&&x.id!==a.id)taken.add(String(x.code).toUpperCase());});
  (S.promoCodes||[]).forEach(c=>{if(c&&c.code&&c.id!=='amb_'+a.id)taken.add(String(c.code).toUpperCase());});
  let n=1;while(n<999&&taken.has(base+10*n))n++;
  return base+10*n;
}
function _ambDiscount(a){const pc=(S.promoCodes||[]).find(c=>c.id==='amb_'+a.id);return pc?Number(pc.value):10;}
function _ambRow(a){
  const W=_amb(),id=a.id,col=AMB_STAGE_COL[a.status]||'var(--muted)',st=W.stats[a.id]||null;
  const kv=(k,v)=>v?`<div class="ca-kv"><span>${k}</span><b>${v}</b></div>`:'';
  const acct=_ambAcct(a);
  const lang=(LANGS.find(l=>l.code===a.lang)||{}).label||a.lang||'';
  const when=[esc(t('amAppliedOn').replace('{0}',fmtStamp(a.created_at)))];
  if(a.status!=='pending'&&a.updated_by&&a.updated_by!=='website')when.push(esc(t('flgBy').replace('{0}',a.updated_by)));
  const B=(cls,key,fn,primary)=>`<button type="button" class="${primary?'btn-primary':'btn-secondary'} btn-sm ${cls}" data-on-click="${_on(...fn)}">${t(key)}</button>`;
  const flow={
    pending:B('amb-approve','amApproveBtn',['_ambApprove',id],1)+B('amb-reject','amRejectBtn',['_ambSet',id,'rejected']),
    active:B('amb-msg','amMessageBtn',['_ambMsgOpen',id,'welcome'],1)+B('amb-pause','amPauseBtn',['_ambSet',id,'paused']),
    paused:B('amb-resume','amResumeBtn',['_ambSet',id,'active'],1)+B('amb-reject','amRejectBtn',['_ambSet',id,'rejected']),
    rejected:B('amb-reopen','amReopenBtn',['_ambSet',id,'pending'])+B('amb-msg','amMessageBtn',['_ambMsgOpen',id,'reject']),
  }[a.status]||'';
  const reds=_ambReds(a.id).filter(r=>r.status==='requested');
  const redHtml=reds.length?`<div class="amb-reds"><span>${t('amRewardsAsked')}</span>${reds.map(r=>`<div class="amb-red" data-red-id="${esc(r.id)}"><b>${esc(r.item)}</b> <small>${esc(_tnk('amPts',r.points).replace('{0}',r.points))} · ${esc(fmtStamp(r.created_at))}</small><span class="amb-red-btns"><button type="button" class="btn-primary btn-sm amb-given" data-on-click="${_on("_ambRed",r.id,"given")}">${t('amGivenBtn')}</button><button type="button" class="btn-secondary btn-sm amb-red-cancel" data-on-click="${_on("_ambRed",r.id,"cancelled")}">${t('amRedCancelBtn')}</button></span></div>`).join('')}</div>`:'';
  const pts=st?`${esc(_tnk('amPts',st.balance).replace('{0}',st.balance))}`:'';
  return`<div class="ca-row amb-row" data-amb-id="${esc(a.id)}" data-status="${esc(a.status)}">
    <div class="ca-head">
      <div class="ws-grow"><div class="ca-name">${a.code?`<bdi dir="ltr" class="ws-ref">${esc(a.code)}</bdi> `:''}${esc(a.name)}</div><div class="ca-when">${when.join(' · ')}</div></div>
      <span class="ca-status ${WS_ST_CLS[col][0]}"><span class="ca-dot ${WS_ST_CLS[col][1]}"></span>${esc(t(AMB_STAGE_KEY[a.status]||'amStPending'))}</span>
    </div>
    ${a.why?`<div class="sm-text" dir="auto">${esc(a.why)}</div>`:''}
    <div class="ca-grid">
      ${kv(t('wsLblPhone'),_piiLink('phone',a.phone,a.customer_id,'amb:'+a.id,'tel:'+a.phone,'call'))}
      ${a.instagram?kv(t('amLblInsta'),`<a class="ca-link" href="https://instagram.com/${encodeURIComponent(a.instagram)}" target="_blank" rel="noopener noreferrer"><bdi dir="ltr">@${esc(a.instagram)}</bdi></a>`):''}
      ${kv(t('smLblLang'),esc(lang))}
      ${acct?kv(t('wsLblAccount'),`<button type="button" class="ca-link" data-on-click="${_on("showEditCustomerModal",acct.id)}">${esc(acct.name||acct.email||acct.id)}</button>`):''}
      ${st&&a.status!=='pending'?kv(t('amLblPoints'),pts):''}
      ${st&&a.status!=='pending'?kv(t('amLblEarned'),esc(_tnk('amPts',st.earned).replace('{0}',st.earned))+(st.pending?` <small class="amb-dim">+${esc(st.pending)} ${esc(t('amPendingWord'))}</small>`:'')):''}
      ${st&&a.status!=='pending'?kv(t('amLblUses'),esc(st.uses)):''}
      ${st&&a.status!=='pending'?kv(t('amLblTier'),esc(t(AMB_TIER_KEY[st.tier]||'amTier0'))):''}
      ${a.code?kv(t('amLblCode'),esc(st&&st.code_active?t('amCodeOn'):t('amCodeOff'))):''}
    </div>
    ${redHtml}
    ${a.staff_notes?`<div class="ws-line ws-staff-note"><span>${t('wsLblStaffNotes')}</span>${esc(a.staff_notes)}</div>`:''}
    <div class="ca-actions">${flow}${_appCustBtn(acct&&acct.id)}${B('amb-notes','smNotesBtn',['_ambNotes',id])}</div>
  </div>`;
}
function _ambShown(){
  const W=_amb(),f=W.filter;
  let rows=W.rows.filter(a=>f==='all'||(f==='rewards'?_ambReds(a.id).some(r=>r.status==='requested'):a.status===f));
  if((W.q||'').trim())rows=rows.filter(a=>_ambHit(a,W.q));
  const bal=a=>(W.stats[a.id]||{}).balance||0;
  // Ties fall to the id, as in Workshop and Messages: a comparator that never answers 0 left rows of the same
  // instant in no fixed order, so they could swap places between repaints (2026-10-07).
  return rows.sort((x,y)=>f==='pending'?(x.created_at<y.created_at?-1:x.created_at>y.created_at?1:x.id-y.id):f==='active'?bal(y)-bal(x)||y.id-x.id:(x.updated_at<y.updated_at?1:x.updated_at>y.updated_at?-1:y.id-x.id));
}
function _ambListHtml(){const W=_amb();return _ambShown().map(_ambRow).join('')||_emptyState(t(W.q&&W.q.trim()?'amNoMatch':'amEmpty'));}
function _ambCsv(){ // staff round s10, item 30
  const W=_amb(),L=_ambShown();if(!L.length){toast(t('amEmpty'),'warning');return;}
  _downloadCsv('ambassadors.csv',[[t('nameLabel'),t('colStatus'),t('amLblCode'),t('amLblPoints'),t('wsLblPhone'),t('amLblInsta'),t('smLblLang'),t('colDate'),t('wsLblStaffNotes')],
    ...L.map(a=>[a.name,t(AMB_STAGE_KEY[a.status]||'amStPending'),a.code,(W.stats[a.id]||{}).balance||0,a.phone,a.instagram,a.lang,fmtStamp(a.created_at),a.staff_notes])],t('amTitle'));
}
function _ambSetFilter(k){_amb().filter=k;renderAmbassadors();}
function _ambSearch(v){_amb().q=v||'';_debRender('amb',()=>renderAmbassadors(true));}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderAmbassadors_1(event,el){_amb().err=false;_ambLoad();renderAmbassadors()}
function renderAmbassadors(listOnly){
  const el=document.getElementById('tab-ambassadors');if(!el)return;
  const W=_amb();
  if(listOnly&&W.rows){const l=document.getElementById('amb-list');if(l){l.innerHTML=_ambListHtml();return;}}
  const head=`<h1 class="page-title">${t('amTitle')}</h1>`; // the section's title above its card (2026-10-27)
  if(!W.rows){
    let body;
    if(W.missing)body=_emptyState(t('amNotSetUp'),{cls:'amb-not-set-up'});
    else if(W.err&&!W.busy)body=_loadErr(t('amLoadErr'),_on("_on_renderAmbassadors_1",_EV,_EL),{btnCls:'amb-retry'});
    else{if(!W.busy)_ambLoad();body=skeletonList();}
    el.innerHTML=`${head}<div class="form-section ws-mt0">${body}</div>`;
    return;
  }
  if(!W.busy&&Date.now()-Math.max(W.at||0,W.pAt||0)>60000){W.pAt=Date.now();_ambPoll(false);} // the head-count probe, not a whole read (staff round s10, item 39)
  const n=k=>k==='all'?W.rows.length:k==='rewards'?W.rows.filter(a=>_ambReds(a.id).some(r=>r.status==='requested')).length:W.rows.filter(a=>a.status===k).length;
  const pill=(k,label)=>`<button type="button" class="filter-pill${W.filter===k?' active':''}" aria-pressed="${(W.filter===k)?'true':'false'}" data-amb-filter="${k}" data-on-click="${_on("_ambSetFilter",k)}">${label}${_cnt(n(k))}</button>`;
  el.innerHTML=`${head}<div class="form-section ws-mt0">
    <div class="filter-bar">${listToolbar({key:'amb',q:{v:W.q,fn:_on("_ambSearch",_P("value")),ph:t('amSearch'),id:'amb-search-input'},views:'ambassadors',csv:_on("_ambCsv"),
      pills:pill('pending',t('amFPending'))+pill('active',t('amFActive'))+pill('rewards',t('amFRewards'))+pill('paused',t('amFPaused'))+pill('rejected',t('amFRejected'))+pill('all',t('filterAll'))})}</div>
    <div class="ca-list" id="amb-list">${_ambListHtml()}</div>
  </div>`;
}
// Approve, pause, resume, reject, reopen: one database call that also switches the code.
async function _ambSet(id,status,code){
  const a=_ambFind(id),W=_amb();if(!a||W.working)return null;
  W.working=true;
  let res;let _wpDone;W._wp=new Promise(r=>{_wpDone=r;}); // what a save sent meanwhile waits on (bug hunt 2026-10-28)
  try{res=await sb.rpc('staff_ambassador_set',{p_id:a.id,p_status:status,p_code:code||null,p_by:_opName()||null});}catch(e){res={error:e};} // _wp: what _ambNotesSave waits on
  W.working=false;_wpDone();
  const d=res&&!res.error?res.data:null;
  if(!d||!d.ok){
    const k=d&&d.error==='code_taken'?'amCodeTaken':d&&d.error==='code'?'amCodeBad':d&&d.error==='admin_only'?'adminOnlyMsg':'wsSaveErr';
    if(k==='wsSaveErr'){toast(t(k),'error');try{_logError('ambassadors set: '+((res&&res.error&&res.error.message)||(d&&d.error)||'no answer'),'ambassadors',true);}catch(_){}}
    // The approve dialog says the others in its own line; a row's Reject / Pause / Resume / Reopen
    // has no dialog open, and a refusal there used to change nothing and say nothing.
    else if(!document.getElementById('ws-dlg-err'))toast(t(k),'error');
    return{error:k};
  }
  a.status=status;if(d.code)a.code=d.code; // shown at once; the reload below confirms it
  const msg=_lgw(()=>t('wsMovedToast').replace('{0}',a.name).replace('{1}',t(AMB_STAGE_KEY[status])));
  logAction(msg);toast(msg,'success');
  if(d.discount!=null){const pcs=S.promoCodes||(S.promoCodes=[]);const pc=pcs.find(c=>c.id==='amb_'+a.id);if(pc){pc.value=d.discount;pc.code=d.code;pc.active=status==='active';}else pcs.push({id:'amb_'+a.id,code:d.code,kind:'percent',value:d.discount,active:status==='active'});}
  await _ambLoad();renderAmbassadors();
  return d;
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__ambApprove_1(event,el){el.value=el.value.toUpperCase().replace(/[^A-Z0-9]/g,'')}
function _ambApprove(id){
  const a=_ambFind(id);if(!a)return;
  _wsDlg(t('amApproveTitle').replace('{0}',a.name),esc(t('amApproveSub')),
    `<div class="form-group"><label for="amb-code">${t('amLblCode')}</label><input type="text" id="amb-code" value="${esc(a.code||_ambSuggest(a))}" maxlength="20" autocapitalize="characters" dir="ltr" data-on-input="${_on("_on__ambApprove_1",_EV,_EL)}"></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_ambApproveSave",a.id)}">${t('amApproveBtn')}</button>`);
}
async function _ambApproveSave(id){
  const code=_wsVal('amb-code').toUpperCase();
  if(!/^[A-Z0-9]{3,20}$/.test(code))return _wsDlgErr('amCodeBad');
  const d=await _ambSet(id,'active',code);
  if(d&&d.error&&d.error!=='wsSaveErr'){_wsDlgErr(d.error);return;}
  if(!d||d.error)return;
  closeConfirm();
  _ambMsgOpen(id,'welcome');
}
async function _ambRed(rid,status){
  const W=_amb(),r=(W.reds||[]).find(x=>String(x.id)===String(rid));if(!r||W.working)return;
  W.working=true;
  let res;let _wpDone;W._wp=new Promise(r=>{_wpDone=r;}); // what a save sent meanwhile waits on (bug hunt 2026-10-28)
  try{res=await sb.from('ambassador_redemptions').update({status,updated_by:_opName()||null}).eq('id',r.id).eq('status','requested').select('id,created_at,ambassador_id,item,points,status,updated_at,updated_by');}catch(e){res={error:e};} // _wp: what _ambNotesSave waits on; only a reward still asked for is given or cancelled (full review 2026-12-22, app63-2): one another admin had just given was cancelled from a list up to 30 s old, and its points came back
  W.working=false;_wpDone();
  if(_writeErr(res,'ambassador gift')){_ambLoad();return;}
  const row=Array.isArray(res.data)?res.data[0]:null;
  if(!row){toast(t('wsSaveErr'),'error');_ambLoad();return;}
  Object.assign(r,row);
  const a=_ambFind(r.ambassador_id),msg=_lgw(()=>t(status==='given'?'amGivenToast':'amRedCancelToast').replace('{0}',r.item).replace('{1}',a?a.name:''));
  logAction(msg);toast(msg,'success');
  await _ambLoad();renderAmbassadors();
}
function _ambNotes(id){
  const a=_ambFind(id);if(!a)return;
  _wsDlg(t('smNotesTitle').replace('{0}',a.name),'',
    `<div class="form-group"><label for="amb-n">${t('wsLblStaffNotes')} <span class="label-hint">${t('wsNotesHint')}</span></label><textarea id="amb-n" rows="4" maxlength="1000">${esc(a.staff_notes||'')}</textarea></div>`,
    `<span class="ws-flex1"></span><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_ambNotesSave",a.id)}">${t('saveBtn')}</button>`);
}
async function _ambNotesSave(id){
  const a=_ambFind(id),W=_amb();if(!a)return;
  const v=_wsVal('amb-n');closeConfirm();
  if((a.staff_notes||'')===v)return;
  while(W.working){try{await W._wp;}catch(_){}} // waits for the save in flight instead of dropping the notes (bug hunt 2026-10-28)
  W.working=true;
  let res;let _wpDone;W._wp=new Promise(r=>{_wpDone=r;}); // what a save sent meanwhile waits on (bug hunt 2026-10-28)
  try{res=await sb.from('ambassadors').update({staff_notes:v||null,updated_by:_opName()||null}).eq('id',a.id).select(AMB_COLS);}catch(e){res={error:e};}
  W.working=false;_wpDone();
  if(_writeErr(res,'ambassador notes')){_ambLoad();return;}
  const row=Array.isArray(res.data)?res.data[0]:null;
  if(!row){toast(t('wsSaveErr'),'error');_ambLoad();return;}
  Object.assign(a,row);toast(t('wsSavedToast').replace('{0}',a.name),'success');renderAmbassadors();
}
function _ambMsgText(a,kind,lang){
  const m=AMB_MSG[lang]||AMB_MSG.en,first=String(a.name||'').trim().split(/\s+/)[0]||'';
  const body=(kind==='reject'?m.reject:m.welcome).replace('{code}',a.code||'').replace('{discount}',String(_ambDiscount(a)));
  const own=_tplUse(kind==='reject'?'amb_reject':'amb_welcome',lang,{first_name:first,code:a.code||'',discount:String(_ambDiscount(a))});if(own!=null)return _bkFirst(own);
  return _bkFirst([m.hi.replace('{name}',first),'',body,'',m.team].join('\n'));
}
function _ambMsgOpen(id,kind){const a=_ambFind(id);if(!a)return;S._ambMsg={id:a.id,kind,lang:a.lang==='ar'?'ar':'en'};_ambMsgRender();}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__ambMsgRender_1(event,el){if(event.target===el)_ambMsgClose()}
function _on__ambMsgRender_2(event,el){S._ambMsg.lang=el.value;_ambMsgRender()}
function _ambMsgRender(){
  const m=S._ambMsg,host=document.getElementById('confirm-modal');if(!m||!host)return;
  const a=_ambFind(m.id);if(!a)return;
  const txt=_ambMsgText(a,m.kind,m.lang);
  const wa=`https://wa.me/${_waDigits(a.phone)}?text=${encodeURIComponent(txt)}`;
  const lbl=c=>esc((LANGS.find(l=>l.code===c)||{}).label||c);
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__ambMsgRender_1",_EV,_EL)}">
    <div class="modal-box ca-msg-box" role="dialog" aria-modal="true" aria-labelledby="amb-msg-title">
      <div class="ca-msg-head">
        <div class="modal-title ws-m0" id="amb-msg-title">${esc(t('wsMsgTitle').replace('{0}',a.name||''))}</div>
        <button type="button" class="ca-x x-close" data-on-click="${_on("_ambMsgClose")}" aria-label="${t('closeBtn')}">&times;</button>
      </div>
      <div class="ca-msg-sub">${t('wsMsgSub')}</div>
      <label class="ca-msg-lang">${t('caMsgLang')}<select id="amb-msg-lang" data-on-change="${_on("_on__ambMsgRender_2",_EV,_EL)}"><option value="en"${m.lang==='en'?' selected':''}>${lbl('en')}</option><option value="ar"${m.lang==='ar'?' selected':''}>${lbl('ar')}</option></select></label>
      <textarea id="amb-msg-text" class="ca-msg ws-msg" readonly dir="${m.lang==='ar'?'rtl':'ltr'}" aria-label="${esc(t('wsMsgTitle').replace('{0}',a.name||''))}">${esc(txt)}</textarea>
      <div class="ca-actions">
        <button type="button" class="btn-primary amb-copy" data-on-click="${_on("_ambMsgCopy")}">${t('caCopyBtn')}</button>
        <a class="btn-secondary amb-wa" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">${t('caWaBtn')}</a>
      </div>
    </div></div>`;
}
function _ambMsgClose(){S._ambMsg=null;closeConfirm();}
async function _ambMsgCopy(){
  const m=S._ambMsg,a=m&&_ambFind(m.id);if(!a)return;
  const txt=_ambMsgText(a,m.kind,m.lang);
  try{await navigator.clipboard.writeText(txt);toast(t('caCopied'),'success');}
  catch(e){const el=document.getElementById('amb-msg-text');if(el){el.focus();el.select();try{document.execCommand('copy');toast(t('caCopied'),'success');}catch(_){}}}
}
