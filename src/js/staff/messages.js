// The account the message belongs to: the one the website linked, else the only account with
// that mobile, else with that email.
function _smAcct(m){
  const X=_acctIx();
  if(m.customer_id){const c=X.id.get(m.customer_id);if(c)return c;}
  const k=_phoneKey(m.phone);
  if(k){const h=X.ph.get(k)||[];if(h.length===1)return h[0];}
  const em=String(m.email||'').trim().toLowerCase();
  if(em){const h=X.em.get(em)||[];if(h.length===1)return h[0];}
  return null;
}
// A business topic is the service's id, made from its English name ("fleet-programmes").
function _smTopic(m){
  if(!m.topic)return'';
  if(m.kind==='help')return SM_HELP_TOPIC[m.topic]?t(SM_HELP_TOPIC[m.topic]):m.topic;
  if(m.kind==='jobs'&&m.topic==='general')return t('smJobAnyRole');
  const s=String(m.topic).replace(/-/g,' ');return s.charAt(0).toUpperCase()+s.slice(1);
}
function _smHit(m,q){
  {const P=_sqOf(q);if(P)return P.r({ph:[m.phone],em:[m.email],st:m.status})&&_smHit(m,P.q);} // phone:, email:, status: (s10b)
  const s=String(q||'').trim().toLowerCase();if(!s)return true;
  const r=s.match(/^m?-?0*(\d{1,9})$/);
  if(r&&String(m.id)===r[1])return true;
  if(_sxHit([m.name,m.company,m.email,m.message],s))return true;
  return _phoneHit(m.phone,q);
}
// The group a business enquiry asks for (rental-industry-1): how many, when, where, whose bikes.
const SM_CITY={jeddah:'smCityJed',riyadh:'smCityRiy'};
function _smCity(m){return _own(SM_CITY,m.city)?t(SM_CITY[m.city]):'';}
function _smBikes(m){return m.bikes==='ours'?t('prbOurs'):m.bikes==='own'?t('caLblOwnBike'):'';}
function _smCanSess(m){return m.kind==='business'&&!_sm().noGrp&&!m.session_id&&!!(m.want_date||m.people||m.city)&&_deskTabOk('sessions')&&_editOk('sessions')&&_editOk('messages');}
// The new-session form filled with what the enquiry asks: an event for that many, on that date, under the company's name. The
// session made is written on the message (_smSessMade, from _addSession). The form is the sessions part's: read by name.
async function _smMakeSess(id){
  const m=_smFind(id);if(!m||!_smCanSess(m))return;
  try{await _loadStaffPart('sessions');}catch(_){toast(t('errConnection'),'error');return;}
  setStaffTab('sessions');if(S.staffTab!=='sessions')return;
  const f=globalThis['_n6r'+'NsOpen'],n=Math.min(500,Number(m.people)||0);if(typeof f!=='function')return;
  f(m.want_date&&m.want_date>=todayStr()?m.want_date:'',{_nsDone:sid=>_smSessMade(m.id,sid),newSessEvent:'event',newSessTitle:String(m.company||m.name||'').slice(0,60),newSessLocation:m.city==='riyadh'?'Riyadh':m.city==='jeddah'?'Jeddah':'',
    ...(n?{newSessSpots:String(n),newSessTotal:n}:{})});
  setTimeout(()=>document.getElementById('sess-add-form')?.scrollIntoView({behavior:_sb(),block:'start'}),50);
}
async function _smSessMade(id,sid){const m=_smFind(id);if(m)await _smSave(m,{session_id:sid},_lgw(()=>_smRef(m)+': '+t('colSession')+' '+sid),true);}
// How a business enquiry ends (2026-12-30): Quoted with the amount, Won, or Lost with the reason, and the day of the next call,
// which the Dashboard counts. The stage stands beside the message's own New / Replied / Closed: a quote leaves New, an end closes.
const SM_DEAL_KEY={quoted:'cbkStQuoted',won:'smDWon',lost:'smDLost'},SM_DEAL_COL={quoted:'var(--orange)',won:'var(--green)',lost:'var(--muted)'};
function _smDealOn(m){return m.kind==='business'&&!_sm().noDeal;}
function _smDeal(id){
  const m=_smFind(id);if(!m||!_smDealOn(m)||!_editOk('messages'))return;
  _wsDlg(t('smDealT').replace('{0}',_smRef(m)),`${esc(m.name)}${m.company?' · '+esc(m.company):''}`,
    `<div class="form-group"><label for="sm-d-st">${t('wsLblStage')}</label><select id="sm-d-st" data-on-change="${_on('_smDealSt',_P('value'))}">${[['','smDNone'],...Object.entries(SM_DEAL_KEY)].map(([k,l])=>`<option value="${k}"${(m.deal||'')===k?' selected':''}>${esc(t(l))}</option>`).join('')}</select></div>
    <div class="form-group" id="sm-d-amt-w"><label for="sm-d-amt">${t('payAmount')}</label><input id="sm-d-amt" type="text" data-num inputmode="decimal" dir="ltr" maxlength="12" autocomplete="off" value="${m.quote_amount==null?'':esc(String(m.quote_amount))}"></div>
    <div class="form-group" id="sm-d-why-w"><label for="sm-d-why">${t('payReason')}</label><textarea id="sm-d-why" rows="2" maxlength="300">${esc(m.lost_reason||'')}</textarea></div>
    <div class="form-group" id="sm-d-call-w"><label for="sm-d-call">${t('smNextCall')}</label><input id="sm-d-call" type="date" value="${esc(m.next_call||'')}"></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on('_smDealSave',m.id)}">${t('saveBtn')}</button>`);
  _smDealSt(m.deal||'');
}
function _smDealSt(v){const h=(k,off)=>{const e=document.getElementById('sm-d-'+k+'-w');if(e)e.hidden=!!off;};h('amt',!v||v==='lost');h('why',v!=='lost');h('call',v==='won'||v==='lost');}
async function _smDealSave(id){
  const m=_smFind(id);if(!m)return;
  const st=_wsVal('sm-d-st'),raw=_asciiDigits(_wsVal('sm-d-amt')).replace(/,/g,''),why=_wsVal('sm-d-why'),call=_wsVal('sm-d-call')||null;
  if((st==='quoted'||st==='won')&&!(/^\d+(\.\d{1,2})?$/.test(raw)&&Number(raw)<=1e7)){_wsDlgErr('smErrAmt');const f=document.getElementById('sm-d-amt');if(f)f.focus();return;}
  if(st==='lost'&&!why){_wsDlgErr('smErrWhy');const f=document.getElementById('sm-d-why');if(f)f.focus();return;}
  const p={deal:st||null,next_call:st==='won'||st==='lost'?null:call};
  if(st==='quoted'||st==='won')p.quote_amount=Number(raw);
  if(st==='lost')p.lost_reason=why;
  if(st!==(m.deal||''))p.status=st==='won'||st==='lost'?'closed':st==='quoted'?'replied':m.status;
  closeConfirm();
  if(await _smSave(m,p,_lgw(()=>_smRef(m)+': '+t(st?SM_DEAL_KEY[st]:'smDNone')))){S._smQt=null;_smQtLoad();}
}
// Offered and won, per quarter: admins and the Owner (staff_deal_totals refuses anyone else).
function _smQtOk(){return(isAdmin()||S.staffRole==='owner')&&!_sm().noDeal;}
async function _smQtLoad(){
  if(!_smQtOk()||S._smQtB)return;S._smQtB=true;
  let r;try{r=await sb.rpc('staff_deal_totals');}catch(e){r={error:e};}
  S._smQtB=false;S._smQt=r.error?[]:r.data||[];const el=document.getElementById('sm-qt');if(el)el.innerHTML=_smQtHtml();
}
function _smQtHtml(){
  const L=(S._smQt||[]).slice(0,4);if(!L.length)return'';
  const c=(n,a)=>`<td>${_money(a)} <small>(${Number(n)||0})</small></td>`;
  return`<table class="sm-qt"><thead><tr><th scope="col">${t('srrHQuarter')}</th><th scope="col">${t('smDOffered')}</th><th scope="col">${t('smDWon')}</th></tr></thead><tbody>${L.map(x=>`<tr><th scope="row"><bdi dir="ltr">${esc(String(x.q).replace('-',' '))}</bdi></th>${c(x.offered_n,x.offered)}${c(x.won_n,x.won)}</tr>`).join('')}</tbody></table>`;
}
function _smRow(m){
  const id=m.id,col=SM_STAGE_COL[m.status]||'var(--muted)';
  const kv=(k,v)=>v?`<div class="ca-kv"><span>${k}</span><b>${v}</b></div>`:'';
  const acct=_smAcct(m);
  const lang=(LANGS.find(l=>l.code===m.lang)||{}).label||m.lang||'';
  const when=[esc(t('wsSentOn').replace('{0}',fmtStamp(m.created_at))),esc(t(SM_KIND_KEY[m.kind]||'smKindHelp'))];
  if(m.status!=='new'&&m.updated_by&&m.updated_by!=='website')when.push(esc(t('flgBy').replace('{0}',m.updated_by)));
  // how long the first answer took, or how long it has waited (2026-10-09)
  if(m.first_reply_at)when.push(esc(t('smFirstReply').replace('{0}',_smDur(Date.parse(m.first_reply_at)-Date.parse(m.created_at)))));
  else if(m.status==='new'&&!_sm().noAssign)when.push(esc(t('smWaiting').replace('{0}',_smDur(Date.now()-Date.parse(m.created_at)))));
  const B=(cls,key,fn,primary)=>`<button type="button" class="${primary?'btn-primary':'btn-secondary'} btn-sm ${cls}" data-on-click="${_on(...fn)}">${t(key)}</button>`;
  const flow={
    new:[B('sm-reply','smReplyBtn',['_smReply',id],1),B('sm-replied','smMarkRepliedBtn',['_smMove',id,'replied'])+B('sm-close','smCloseBtn',['_smMove',id,'closed'])],
    replied:[B('sm-close','smCloseBtn',['_smMove',id,'closed'],1),B('sm-reply','smReplyAgainBtn',['_smReply',id])],
    closed:['',B('sm-reopen','smReopenBtn',['_smMove',id,'new'])],
  }[m.status]||['',''],wd=_waDigits(m.phone);
  return`<div class="ca-row sm-row" data-sm-id="${esc(m.id)}" data-status="${esc(m.status)}">
    <div class="ca-head">
      ${_lsBox('sm',m.id,_smRef(m))}<div class="ws-grow"><div class="ca-name"><bdi dir="ltr" class="ws-ref">${esc(_smRef(m))}</bdi> ${esc(m.name)}${m.company?` <span class="sm-company">· ${esc(m.company)}</span>`:''}</div><div class="ca-when">${when.join(' · ')}</div></div>
      ${m.deal&&SM_DEAL_KEY[m.deal]&&_smDealOn(m)?`<span class="ca-status sm-deal ${WS_ST_CLS[SM_DEAL_COL[m.deal]][0]}"><span class="ca-dot ${WS_ST_CLS[SM_DEAL_COL[m.deal]][1]}"></span>${esc(t(SM_DEAL_KEY[m.deal]))}</span>`:''}<span class="ca-status ${WS_ST_CLS[col][0]}"><span class="ca-dot ${WS_ST_CLS[col][1]}"></span>${esc(t(SM_STAGE_KEY[m.status]||'smStNew'))}</span>
    </div>
    <div class="sm-text" dir="auto">${esc(m.message)}</div>
    <div class="ca-grid">
      ${kv(t('smLblTopic'),esc(_smTopic(m)))}
      ${m.phone?kv(t('wsLblPhone'),_piiLink('phone',m.phone,m.customer_id,'sm:'+m.id,'tel:'+m.phone,'call')):''}
      ${m.email?kv(t('smLblEmail'),_piiLink('email',m.email,m.customer_id,'sm:'+m.id,'mailto:'+m.email,'email')):''}
      ${m.want_date?kv(t('smWantDate'),esc(shortDate(m.want_date))):''}
      ${m.people?kv(t('askPeople'),esc(String(m.people))):''}
      ${kv(t('ibgCity'),esc(_smCity(m)))}
      ${kv(t('prbSetBikes'),esc(_smBikes(m)))}
      ${_smDealOn(m)?(m.quote_amount!=null&&m.deal!=='lost'?kv(t('payAmount'),`<bdi>${_money(m.quote_amount)}</bdi>`):'')+(m.deal==='lost'?kv(t('payReason'),esc(m.lost_reason||'')):'')+(m.next_call?kv(t('smNextCall'),esc(shortDate(m.next_call))):''):''}
      ${m.session_id?kv(t('colSession'),_deskTabOk('sessions')?`<button type="button" class="ca-link sm-sess" data-on-click="${_on('_n6tToSess',m.session_id)}">${esc(_smSessLbl(m.session_id))}</button>`:esc(_smSessLbl(m.session_id))):''}
      ${kv(t('smLblLang'),esc(lang))}
      ${acct?kv(t('wsLblAccount'),`<button type="button" class="ca-link" data-on-click="${_on("showEditCustomerModal",acct.id)}">${esc(acct.name||acct.email||acct.id)}</button>`):''}
      ${_sm().noAssign?'':`<label class="ca-kv sm-assign"><span>${t('smAssignee')}</span><select class="filter-select" aria-label="${esc(t('smAssignee')+' '+_smRef(m))}" data-on-change="${_on('_smAssign',id,_P('value'))}"><option value="">${esc(t('smUnassigned'))}</option>${[...new Set([...(S.teamMembers||[]),m.assigned_to].filter(Boolean))].sort().map(n=>`<option value="${esc(n)}"${m.assigned_to===n?' selected':''}>${esc(n)}</option>`).join('')}</select></label>`}
    </div>
    ${m.staff_notes?`<div class="ws-line ws-staff-note"><span>${t('wsLblStaffNotes')}</span>${esc(m.staff_notes)}</div>`:''}
    ${_jobActs('sm:'+id,{title:_smRef(m)+' '+m.name,go:flow[0],tel:_jobTel(m.phone,m.customer_id,'sm:'+id),
      wa:wd?`<a class="ca-ic ca-chat" href="https://wa.me/${esc(wd)}" target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="WhatsApp"${_piiAttrs('whatsapp',m.customer_id,'sm:'+id,'phone')}>${_artIcon('whatsapp',16)}</a>`:'',
      rest:flow[1]+(_smDealOn(m)&&_editOk('messages')?B('sm-dealb','smDealBtn',['_smDeal',id]):'')+(_smCanSess(m)?B('sm-mksess','smMkSess',['_smMakeSess',id]):'')+B('sm-notes','smNotesBtn',['_smNotes',id])})}
  </div>`;
}
function _smIn(m,f){return f==='all'||(f==='call'?_smCalls().includes(m):_own(SM_DEAL_KEY,f)?m.deal===f:m.status===f);}
function _smShown(){
  const W=_sm(),f=W.filter;
  let rows=W.rows.filter(m=>_smIn(m,f)&&(W.kind==='all'||m.kind===W.kind)&&_smWhoOk(m));
  if((W.q||'').trim())rows=rows.filter(m=>_smHit(m,W.q));
  // New: the longest waiting first. The rest: the latest change first.
  if(f==='call')return rows.sort((a,b)=>a.next_call<b.next_call?-1:a.next_call>b.next_call?1:a.id-b.id);
  return rows.sort((a,b)=>f==='new'?(a.created_at<b.created_at?-1:a.created_at>b.created_at?1:a.id-b.id):(a.updated_at<b.updated_at?1:a.updated_at>b.updated_at?-1:b.id-a.id));
}
function _smListHtml(){const W=_sm();return _smShown().map(_smRow).join('')||_emptyState(t(W.q&&W.q.trim()?'smNoMatch':'smEmpty'));}
// Close N messages at once (staff round s10, item 30): the inbox's own archive (there is no read mark to set); each keeps its log line.
function _smSessLbl(id){const s=_sessGet(id);return s?_sessLabel(s):String(id);}
async function _smBulkClose(ids){
  const ms=ids.map(_smFind).filter(m=>m&&m.status!=='closed'),l=_tnk('smBulkClose',ms.length).replace('{0}',ms.length);
  if(!ms.length||!await askConfirm({title:l,body:esc(ms.map(_smRef).join(', ')),confirmLabel:l,confirmClass:'btn-primary'}))return;
  // each message keeps its log line; the section is drawn once at the end, not after every message (full review 2026-12-22, app63-10)
  let bad=0;for(const m of ms)if(!await _smSave(m,{status:'closed'},_lgw(()=>t('wsMovedToast').replace('{0}',_smRef(m)).replace('{1}',t(SM_STAGE_KEY.closed))),true))bad++;
  if(bad)toast(t('caBulkFailed').replace('{0}',bad),'error');
  const s=_lsSel('sm');if(s)s.clear();_smTabLabelSync();renderMessages();
}
function _smCsv(){
  const L=_smShown();if(!L.length){toast(t('smEmpty'),'warning');return;}
  _downloadCsv('website_messages.csv',[['#',t('colStatus'),t('smLblKind'),t('smLblTopic'),t('nameLabel'),t('wsLblPhone'),t('smLblEmail'),t('smLblLang'),t('smAssignee'),t('colDate'),t('wsLblNotes'),t('wsLblStaffNotes'),..._sm().noGrp?[]:[t('smWantDate'),t('askPeople'),t('ibgCity'),t('prbSetBikes'),t('colSession')],..._sm().noDeal?[]:[t('wsLblStage'),t('payAmount'),t('payReason'),t('smNextCall')]],
    ...L.map(m=>[_smRef(m),t(SM_STAGE_KEY[m.status]||'smStNew'),t(SM_KIND_KEY[m.kind]||'smKindHelp'),m.topic,m.name+(m.company?' · '+m.company:''),m.phone,m.email,m.lang,m.assigned_to,fmtStamp(m.created_at),m.message,m.staff_notes,..._sm().noGrp?[]:[m.want_date,m.people,_smCity(m),_smBikes(m),m.session_id],..._sm().noDeal?[]:[m.deal?t(SM_DEAL_KEY[m.deal]):'',m.quote_amount,m.lost_reason,m.next_call]])],t('smTitle'));
}
function _smSetFilter(k){_sm().filter=k;renderMessages();}
function _smSetKind(v){_sm().kind=_own(SM_KIND_KEY,v)?v:'all';renderMessages();}
function _smSearch(v){_sm().q=v||'';_debRender('sm',()=>renderMessages(true));}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderMessages_1(event,el){_sm().err=false;_smLoad();renderMessages()}
function renderMessages(listOnly){
  const el=document.getElementById('tab-messages');if(!el)return;
  const W=_sm();_stLoad('messages');
  if(listOnly&&W.rows){const l=document.getElementById('sm-list');if(l){l.innerHTML=_smListHtml();return;}}
  const head=`<h1 class="page-title">${t('smTitle')}</h1>`; // the section's title above its card (2026-10-27)
  if(!W.rows){
    let body;
    if(W.missing)body=_emptyState(t('smNotSetUp'),{cls:'sm-not-set-up'});
    else if(W.err&&!W.busy)body=_loadErr(t('smLoadErr'),_on("_on_renderMessages_1",_EV,_EL),{btnCls:'sm-retry'});
    else{if(!W.busy)_smLoad();body=skeletonList();}
    el.innerHTML=`${head}<div class="form-section ws-mt0">${body}</div>`;
    return;
  }
  if(!W.busy&&Date.now()-Math.max(W.at||0,W.pAt||0)>60000){W.pAt=Date.now();_smPoll(false);} // a minute old: the head-count probe, not a whole read (staff round s10, item 39)
  const inKind=W.rows.filter(m=>(W.kind==='all'||m.kind===W.kind)&&_smWhoOk(m)); // the pills count the rows the assignee filter shows (bug hunt 2026-10-28)
  const n=k=>inKind.filter(m=>_smIn(m,k)).length;
  const pill=(k,label)=>`<button type="button" class="filter-pill${W.filter===k?' active':''}" aria-pressed="${(W.filter===k)?'true':'false'}" data-sm-filter="${k}" data-on-click="${_on("_smSetFilter",k)}">${label}${_cnt(n(k))}</button>`;
  const kindSel=`<select aria-label="${esc(t('a11yMsgKind'))}" id="sm-kind" class="filter-select" data-on-change="${_on("_smSetKind",_P("value"))}">${[['all',t('filterAll')],...Object.entries(SM_KIND_KEY).map(([k,key])=>[k,t(key)])].map(([v,l])=>`<option value="${v}"${W.kind===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
  el.innerHTML=`${head}<div class="form-section ws-mt0">
    <div class="filter-bar">${listToolbar({key:'sm',q:{v:W.q,fn:_on("_smSearch",_P("value")),ph:t('smSearch'),id:'sm-search-input'},
      pills:pill('new',t('smFNew'))+pill('replied',t('smFReplied'))+pill('closed',t('smFClosed'))+pill('all',t('filterAll'))+(W.noDeal?'':pill('call',t('smFCall'))+pill('quoted',t('cbkStQuoted'))+pill('won',t('smDWon'))+pill('lost',t('smDLost'))),
      f:[_fField(t('smLblKind'),kindSel)+_fField(t('smAssignee'),_smWhoSel()),'',_fS(W,'kind=all who')],views:'messages',csv:_on("_smCsv"),
      sel:{ids:_smShown().map(m=>m.id),acts:(n,ids)=>`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_smBulkClose",ids)}">${esc(_tnk('smBulkClose',n).replace('{0}',n))}</button>`}})}</div>
    <div id="sm-qt">${_smQtHtml()}</div><div class="ca-list" id="sm-list">${_smListHtml()}</div>
  </div>`;
  if(!S._smQt)_smQtLoad();
}
async function _smSave(m,patch,okMsg,quiet){ // quiet: one of several (_smBulkClose), logged here and drawn by the caller
  const W=_sm();while(W.working){try{await W._wp;}catch(_){}} // waits for the save in flight instead of dropping this one (bug hunt 2026-10-28)
  W.working=true;
  let res;
  let _wpDone;W._wp=new Promise(r=>{_wpDone=r;}); // what a save sent meanwhile waits on (bug hunt 2026-10-28)
  try{res=await sb.from('site_messages').update({...patch,updated_by:_opName()||null}).eq('id',m.id).select(_smCols());}catch(e){res={error:e};}
  W.working=false;_wpDone();
  if(_writeErr(res,'messages save')){_smLoad();return false;}
  const row=Array.isArray(res.data)?res.data[0]:null;
  if(!row){
    toast(t('wsSaveErr'),'error');
    try{_logError('messages save: no row','messages',true);}catch(_){}
    _smLoad();return false;
  }
  Object.assign(m,row);
  if(okMsg){logAction(okMsg);if(!quiet)toast(okMsg,'success');}
  if(!quiet){_smTabLabelSync();renderMessages();}
  return true;
}
async function _smMove(id,status){
  const m=_smFind(id);if(!m||m.status===status)return;
  await _smSave(m,{status,...(status==='new'&&(m.deal==='won'||m.deal==='lost')?{deal:m.quote_amount!=null?'quoted':null}:{})},_lgw(()=>t('wsMovedToast').replace('{0}',_smRef(m)).replace('{1}',t(SM_STAGE_KEY[status]))));
}
function _smFrame(m,lang){
  const f=SM_MSG[lang]||SM_MSG.en,first=String(m.name||'').trim().split(/\s+/)[0]||'';
  const own=_tplUse('sm_reply',lang,{first_name:first,ref:_smRef(m)});if(own!=null)return _bkFirst(own);
  return _bkFirst([f.hi.replace('{name}',first),'',f.thanks.replace('{ref}',_smRef(m)),'','','',f.team].join('\n'));
}
// The reply: a frame in the sender's language that staff complete, sent from their own
// WhatsApp or mail app. Opening either marks the message as replied.
function _smReply(id){
  const m=_smFind(id);if(!m)return;
  const lang=m.lang==='ar'?'ar':'en';
  S._smReply={id:m.id,lang,text:_smFrame(m,lang)};if(S._qrPick)delete S._qrPick['sm-reply-text']; // a "/" pick is this reply's
  _smReplyRender();
  setTimeout(()=>{const x=document.getElementById('sm-reply-text');if(x){x.focus();const k=x.value.indexOf('\n\n\n'),p=k<0?x.value.length:k+2;try{x.setSelectionRange(p,p);}catch(_){}}},30);
}
function _smReplyLinks(){
  const r=S._smReply,m=r&&_smFind(r.id);if(!m)return{wa:'',mail:''};
  const f=SM_MSG[r.lang]||SM_MSG.en;
  return{
    wa:m.phone?`https://wa.me/${_waDigits(m.phone)}?text=${encodeURIComponent(r.text)}`:'',
    mail:m.email?`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(f.subject.replace('{ref}',_smRef(m)))}&body=${encodeURIComponent(r.text)}`:'',
  };
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__smReplyRender_1(event,el){if(event.target===el)_smReplyClose()}
function _smReplyRender(){
  const r=S._smReply,host=document.getElementById('confirm-modal');if(!r||!host)return;
  const m=_smFind(r.id);if(!m)return;
  const L=_smReplyLinks(),lbl=c=>esc((LANGS.find(l=>l.code===c)||{}).label||c);
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__smReplyRender_1",_EV,_EL)}">
    <div class="modal-box ca-msg-box" role="dialog" aria-modal="true" aria-labelledby="sm-reply-title">
      <div class="ca-msg-head">
        <div class="modal-title ws-m0" id="sm-reply-title">${esc(t('smReplyTitle').replace('{0}',m.name||''))}</div>
        <button type="button" class="ca-x x-close" data-on-click="${_on("_smReplyClose")}" aria-label="${t('closeBtn')}">&times;</button>
      </div>
      <div class="ca-msg-sub">${t('smReplySub')}</div>
      <div class="sm-quote" dir="auto">${esc(m.message)}</div>
      <label class="ca-msg-lang">${t('caMsgLang')}<select id="sm-reply-lang" data-on-change="${_on("_smReplyLang",_P("value"))}"><option value="en"${r.lang==='en'?' selected':''}>${lbl('en')}</option><option value="ar"${r.lang==='ar'?' selected':''}>${lbl('ar')}</option></select></label>
      <textarea id="sm-reply-text" class="ca-msg sm-reply" dir="${r.lang==='ar'?'rtl':'ltr'}" aria-label="${esc(t('smReplyTitle').replace('{0}',m.name||''))}" data-qr-lang="${r.lang}" data-qr-cid="${esc(String((_smAcct(m)||{}).id||''))}" data-qr-name="${esc(m.name||'')}" data-on-input="${_on(["_smReplyInput",_P("value")],["_qrIn",_EL])}" data-on-keydown="${_on('_qrKey',_EV)}">${esc(r.text)}</textarea>
      <div class="ca-actions">
        ${L.wa?`<a class="btn-primary sm-wa" data-wa-t="${esc((S._qrPick||{})['sm-reply-text']||'sm_reply')}" href="${esc(L.wa)}" target="_blank" rel="noopener noreferrer" data-on-click="${_on("_smReplied",m.id)}">${t('caWaBtn')}</a>`:''}
        ${L.mail?`<a class="btn-secondary sm-mail" href="${esc(L.mail)}" data-on-click="${_on("_smReplied",m.id)}">${t('smEmailBtn')}</a>`:''}
        <button type="button" class="btn-secondary sm-copy" data-on-click="${_on("_smReplyCopy")}">${t('caCopyBtn')}</button>
      </div>
    </div></div>`;
}
function _smReplyInput(v){
  const r=S._smReply;if(!r)return;r.text=v;
  const L=_smReplyLinks(),wa=document.querySelector('#confirm-modal .sm-wa'),ml=document.querySelector('#confirm-modal .sm-mail');
  if(wa)wa.href=L.wa;if(ml)ml.href=L.mail;
}
// Switching language swaps the frame; text staff already wrote stays.
function _smReplyLang(lang){
  const r=S._smReply,m=r&&_smFind(r.id);if(!m)return;
  const was=_smFrame(m,r.lang);
  r.lang=lang==='ar'?'ar':'en';
  if(r.text===was)r.text=_smFrame(m,r.lang);
  _smReplyRender();
}
function _smReplyClose(){S._smReply=null;closeConfirm();}
async function _smReplyCopy(){
  const r=S._smReply;if(!r)return;
  try{await navigator.clipboard.writeText(r.text);toast(t('caCopied'),'success');}
  catch(e){const el=document.getElementById('sm-reply-text');if(el){el.focus();el.select();try{document.execCommand('copy');toast(t('caCopied'),'success');}catch(_){}}}
}
async function _smReplied(id){
  const m=_smFind(id);if(!m||m.status!=='new')return;
  await _smSave(m,{status:'replied'},_lgw(()=>t('wsMovedToast').replace('{0}',_smRef(m)).replace('{1}',t('smStReplied'))));
  if(S._smReply)_smReplyRender(); // the dialog stays for a second channel
}
function _smNotes(id){
  const m=_smFind(id);if(!m)return;
  _wsDlg(t('smNotesTitle').replace('{0}',_smRef(m)),`${esc(m.name)}${m.company?' · '+esc(m.company):''}`,
    `<div class="form-group"><label for="sm-n">${t('wsLblStaffNotes')} <span class="label-hint">${t('wsNotesHint')}</span></label><textarea id="sm-n" rows="4" maxlength="1000">${esc(m.staff_notes||'')}</textarea></div>`,
    `${isAdmin()?`<button type="button" class="btn-secondary sm-delete" data-on-click="${_on("_smDelete",m.id)}">${t('smDeleteBtn')}</button>`:''}<span class="ws-flex1"></span><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_smNotesSave",m.id)}">${t('saveBtn')}</button>`);
}
async function _smNotesSave(id){
  const m=_smFind(id);if(!m)return;
  const v=_wsVal('sm-n');
  closeConfirm();
  if((m.staff_notes||'')!==v)await _smSave(m,{staff_notes:v||null},_lgw(()=>t('wsSavedToast').replace('{0}',_smRef(m))));
}
async function _smDelete(id){
  const m=_smFind(id);if(!m||!isAdmin())return;
  const ok=await askConfirm({title:t('smDeleteTitle').replace('{0}',_smRef(m)),body:esc(t('smDeleteBody')),confirmLabel:t('smDeleteBtn'),confirmClass:'btn-red'});
  if(!ok)return;
  let res;try{res=await sb.from('site_messages').delete().eq('id',m.id).select('id');}catch(e){res={error:e};}
  if(_writeErr(res,'messages delete')){_smLoad();return;}
  if(!Array.isArray(res.data)||!res.data.length){toast(t('wsSaveErr'),'error');_smLoad();return;}
  const W=_sm();W.rows=W.rows.filter(x=>x.id!==m.id);
  logAction(_lgw(()=>t('smDeletedToast').replace('{0}',_smRef(m))));toast(t('smDeletedToast').replace('{0}',_smRef(m)));
  _smTabLabelSync();renderMessages();
}
