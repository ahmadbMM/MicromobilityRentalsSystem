function _amFiltered(){
  const _all=S.customers||[];
  if(_amSortSrc!==S.customers||_amSortLen!==_all.length||!_amSorted){_amSorted=_all.slice().sort((a,b)=>_cmpS(b.created_at||'',a.created_at||''));_amSortSrc=S.customers;_amSortLen=_all.length;}
  const custs=_amSorted; // the scope (members or not) is the Member filter
  const q=(S.amSearch||'').trim();
  let shown=q?custs.filter(c=>_dkXAcctHit(c,q)):custs; // folded, and the WhatsApp number and Instagram handle too (the staff review, 2026-10-28, S07-community2-02)
  // Tag filter: only customers holding the selected tag NOW - the same test as the count on its
  // pill (and the DB's gate). It used to list expired and not-yet-started grants too, so the pill
  // said 120 and the list showed 135. Through the index, not a scan.
  if(S.amTagFilter&&!_tagHidden((S.tags||[]).find(x=>x.id===S.amTagFilter)))shown=shown.filter(c=>_ctRowsFor(c.id).some(ct=>ct.tag_id===S.amTagFilter&&_tagActive(ct))); // a saved filter on a tag hidden since has no pill: it stands down
  if(S.amMissing)shown=shown.filter(c=>_amMissingOf(c).length);
  if(S.amFixing)shown=shown.filter(c=>_flagFieldsOf(c).length);
  if(S.amSuspect)shown=shown.filter(c=>_sxOf(c));
  if(S.amDelReq)shown=shown.filter(c=>!!c.deletion_requested_at);
  // The Filter button's picks (_amDefs), the option lists built only when one is on.
  const on=AM_FKEYS.filter(k=>S[k]);
  if(on.length){
    const defs=_n6qDefsFor(),st=_amStats(); // built once per list, not per keystroke (PP16)
    const tests=on.map(k=>{const d=defs.find(x=>x[0]===k);return d?[d[3],S[k]]:null;}).filter(Boolean);
    if(tests.length)shown=shown.filter(c=>{const s=st[c.id]||_ACC_EMPTY;return tests.every(([f,v])=>f(c,v,s));});
  }
  if(S.amDelReq&&!(_amSortDef()||[])[0])return shown.sort((a,b)=>_delDue(a)-_delDue(b)); // the request due first, unless staff pick an order
  // The order staff pick: newest first unless they pick another (_amSorts).
  return _amSortList(shown);
}
// One account, as one element. Having a row be a single element with its own id is what lets
// a tag change repaint that row instead of all of them.
function _amRowHtml(c){return `<div class="am-row" data-cust="${esc(c.id)}">${_amRowInner(c)}</div>`;}
function _amRepaintRow(cid){
  const c=(S.customers||[]).find(x=>String(x.id)===String(cid));if(!c)return false;
  const el=document.querySelector(`#am-cust-rows .am-row[data-cust="${(window.CSS&&CSS.escape)?CSS.escape(String(cid)):String(cid)}"]`);
  if(!el)return false;
  el.innerHTML=_amRowInner(c);
  _ahRefresh();
  return true;
}
// Opening the tag picker touches at most two rows: the one closing and the one opening.
function _amPickTags(cid){
  const prev=S.tagCustId;
  S.tagCustId=(String(prev)===String(cid))?null:cid;
  let ok=true;
  if(prev&&!_amRepaintRow(prev))ok=false;
  if(S.tagCustId&&!_amRepaintRow(S.tagCustId))ok=false;
  if(!ok)renderCommunity(); // the row is not on screen (filtered or past the cap): fall back
}
function _amCustRows(){
  _siEnsure();_lsEnsure();
  const shown=_amFiltered();
  S._amShownCount=shown.length;
  const cap=Math.max(AM_PAGE,S.amShow||AM_PAGE);
  const page=shown.slice(0,cap);
  const rest=shown.length-page.length;
  const more=rest>0?`<div class="cmy-more"><button type="button" class="btn-secondary" data-on-click="${_on("_amMore")}">${t('amShowMore').replace('{0}',Math.min(rest,AM_PAGE))}</button><div class="am-meta cmy-mt6">${esc(t('amShowingOf').replace('{0}',page.length).replace('{1}',shown.length))}</div></div>`:'';
  if(page.length)_amPicEnsure();
  const none=(S.amSearch||'').trim()||AM_FKEYS.some(k=>S[k])||S.amTagFilter||S.amMissing||S.amFixing||S.amSuspect||S.amDelReq?_emptyState(esc(t('commNoMatch')),{icon:'search'}):_emptyState(esc(t('amNoCustomers')),{icon:'people',act:`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("showNewAcctModal")}">+ ${esc(t('naBtn'))}</button>`});
  return (page.map(_amRowHtml).join('')||none)+more;
}
// The privacy notice answers a deletion request in 30 days (2026-12-26): the day it is due, in ms.
function _delDue(c){return Date.parse(c.deletion_requested_at)+30*864e5;}
// A rider's deletion request on their row: when they asked, and the two ways staff answer it -
// delete the account (the existing action, which refuses while bookings are live), or clear the
// request (withdrawn by phone, or sent by mistake).
function _delReqLine(c){
  if(!c||!c.deletion_requested_at)return'';
  const at=shortDate(fmtDate(new Date(c.deletion_requested_at)));
  const due=_delDue(c),late=due<Date.now();
  return`<div class="am-meta am-delreq cmy-delreq">${esc(t('amDelReqLine').replace('{0}',at))} · <${late?'b':'span'} class="am-deldue${late?' is-late':''}">${esc(t(late?'amDelOver':'amDelDue').replace('{0}',shortDate(fmtDate(new Date(due)))))}</${late?'b':'span'}>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on("deleteCustomerAccount",c.id)}">${t('naDelBtn')}</button>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_amClearDelReq",c.id)}">${t('amDelReqClear')}</button></div>`;
}
async function _amClearDelReq(id){
  const c=(S.customers||[]).find(x=>String(x.id)===String(id));if(!c)return;
  if(await _wr(sb.from('customers').update({deletion_requested_at:null}).eq('id',id),'clear deletion request'))return;
  c.deletion_requested_at=null;
  const msg=_lgw(()=>t('amDelReqCleared').replace('{0}',c.name||''));logAction(msg);toast(msg);_pplTabLabelSync();
  renderCommunity(); // the row and the pill's count
}
// ── Archived accounts (2026-11-11, admins) ────────────────────────────────────────────────────
// A deleted account is archived (deleteCustomerAccount): the staff policy hides it from every list, so it is read
// here, from the server: the list (staff_archived_list), one account's history (staff_archived_account: details,
// bookings, shop, wallet, badges, tags, volunteer hours) and Restore (staff_restore_customer, with the PIN). The
// account comes back with its history, tags and codes; an email another account took since stays with that one.
function _arcOpen(){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  S._arc={q:'',rows:null,err:'',one:null,busy:false};_arcDraw();_arcLoad();
}
function _arcOn(a){return !!a&&S._arc===a&&!!document.getElementById('arc-t');}
async function _arcLoad(){
  const a=S._arc;if(!a)return;
  let r;try{r=await sb.rpc('staff_archived_list');}catch(e){r={error:e};}
  if(!_arcOn(a))return;
  if(r.error){a.err=_rpcAbsent(r.error)?t('arcNeedsDb'):t('errConnection');a.rows=null;}else{a.err='';a.rows=Array.isArray(r.data)?r.data:[];}
  _arcDraw();
}
// The name of an archived account the dialog holds (the wallet dialog opened from it shows whose wallet it is).
function _arcCust(id){const a=S._arc;if(!a)return null;const o=a.one&&a.one.account;if(o&&String(o.id)===String(id))return o;return (a.rows||[]).find(x=>String(x.id)===String(id))||null;}
function _arcDay(v){return v?shortDate(fmtDate(new Date(v))):'';}
function _arcWhen(x){return t('arcWhen').replace('{0}',_arcDay(x.archived_at)).replace('{1}',x.archived_by||'—')+(x.asked_at?' · '+t('arcAsked').replace('{0}',_arcDay(x.asked_at)):'');}
function _arcSearch(v){const a=S._arc;if(!a)return;a.q=String(v||'');_debRender('arcq',()=>{const l=document.getElementById('arc-list');if(l&&_arcOn(a)&&!a.one){l.innerHTML=_arcListHtml(a);_cssvApply(l);}});}
function _arcMore(){_capMore('arc',300);const a=S._arc,l=document.getElementById('arc-list');if(a&&l){l.innerHTML=_arcListHtml(a);_cssvApply(l);}}
function _arcListHtml(a){
  if(a.err)return`<div class="mny-empty" role="alert">${esc(a.err)}</div>`;
  if(!a.rows)return _ldg();
  if(!a.rows.length)return`<div class="mny-empty">${t('arcNone')}</div>`;
  const q=a.q.trim().toLowerCase(),dq=q.replace(/\D/g,'');
  const hit=x=>!q||_sxHit([x.name,x.email,x.phone],q)||(dq.length>=3&&String(x.phone||'').replace(/\D/g,'').includes(dq));
  const all=a.rows.filter(hit),list=all.slice(0,_capN('arc',300));
  if(!list.length)return`<div class="mny-empty">${t(q?'arcNoMatch':'arcNone')}</div>`;
  return`<div class="cw-rows">${list.map(x=>`<div class="cw-row"><div class="cw-row-m"><strong>${esc(x.name||'—')}</strong><span class="am-meta"><bdi>${esc(x.email||x.phone||'')}</bdi></span><span class="am-meta">${esc(_arcWhen(x))}</span><span class="am-meta">${esc(t('arcBookingsN').replace('{0}',x.bookings||0))}${Number(x.wallet)?' · '+_money(x.wallet):''}</span></div><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_arcShow",x.id)}">${t('arcOpenBtn')}</button></div>`).join('')}</div>${_nOfM(list.length,all.length,_on('_arcMore'),300)}`;
}
function _arcStatus(s){return t({done:'arcStDone',noshow:'arcStNoshow',cancelled:'arcStCancelled',removed:'arcStRemoved'}[s]||(_own(STATUS_KEY,s)?STATUS_KEY[s]:'')||'')||String(s||'');}
function _arcOneHtml(a){
  const d=a.one;
  if(d==='loading')return _ldg();
  if(!d||d.err)return`<div class="mny-empty" role="alert">${esc((d&&d.err)||t('errConnection'))}</div>`;
  const c=d.account||{},line=(k,v)=>v===''||v==null?'':`<li class="cw-line"><div class="cw-line-m"><span class="am-meta">${esc(k)}</span></div><div class="cw-line-n"><bdi>${esc(String(v))}</bdi></div></li>`;
  const head=h=>`<div class="mny-lbl">${esc(h)}</div>`;
  const bks=(d.bookings||[]).map(b=>`<li class="cw-line"><div class="cw-line-m"><span>${esc(_arcDay(b.date)||b.date||'')}${b.num?' · #'+esc(String(b.num)):''}</span><span class="am-meta">${[b.bike?typeLabel(b.bike):'',esc(_arcStatus(b.status))].filter(Boolean).join(' · ')}</span></div><div class="cw-line-n">${b.price!=null?_money(b.price):''}</div></li>`).join('');
  const nb=Number(d.bookings_n)||0,shown=(d.bookings||[]).length;
  return`<ul class="cw-lines">${line(t('arcEmail'),c.email)}${c.apple_email&&c.apple_email!==c.email?line(t('arcEmail'),c.apple_email):''}${line(t('arcPhone'),c.phone)}
      ${line(t('genderLabel'),c.gender?t(c.gender==='female'?'genderFemale':'genderMale'):'')}${line(t('nationalityLabel'),c.nationality?nationalityLabel(c.nationality):'')}${line(t('cityLabel'),c.city)}
      ${line(t('arcJoined'),c.created_at&&_ksaDayOf(c.created_at)?shortDate(_ksaDayOf(c.created_at)):'')}${line(t('arcDeleted'),_arcWhen(c))}
      ${d.merged?line(t('arcMerged'),String(d.merged)):''}${line(t('cwTitle'),_money(d.wallet,{isolate:false}))}
      ${d.sales&&Number(d.sales.n)?line(t('arcShop'),`${d.sales.n} · ${_money(d.sales.total,{isolate:false})}`):''}${Number(d.volunteer_hours)?line(t('arcHours'),String(d.volunteer_hours)):''}</ul>
    ${(d.tags||[]).length?head(t('arcTags'))+`<div class="am-meta">${(d.tags||[]).map(x=>esc(x.name||'')).join(' · ')}</div>`:''}
    ${(d.badges||[]).length?head(t('arcBadges'))+`<div class="am-meta">${(d.badges||[]).map(x=>esc((S.lang==='ar'&&x.name_ar)||x.name||'')).join(' · ')}</div>`:''}
    ${head(t('arcBookings')+` (${nb})`)}${nb>shown?`<div class="am-meta">${esc(t('arcShowingOf').replace('{0}',shown).replace('{1}',nb))}</div>`:''}
    ${bks?`<ul class="cw-lines">${bks}</ul>`:`<div class="mny-empty">${t('arcNoBookings')}</div>`}`;
}
function _arcDraw(){
  const a=S._arc;if(!a)return;
  const one=a.one&&a.one!=='loading'&&!a.one.err?a.one.account:null;
  const title=a.one?esc((one&&one.name)||(_arcCust(a.oneId)||{}).name||t('arcTitle')):`${esc(t('arcTitle'))}${a.rows?` (${a.rows.length})`:''}`;
  const body=a.one?_arcOneHtml(a):`<div class="form-group cw-find"><label for="arc-q">${t('arcSearchPh')}</label><input id="arc-q" type="search" autocomplete="off" value="${esc(a.q)}" data-on-input="${_on("_arcSearch",_P("value"))}"></div><div id="arc-list">${_arcListHtml(a)}</div>`;
  const foot=a.one?`<button type="button" class="btn-secondary" data-on-click="${_on("_arcBack")}">${t('arcBack')}</button>${one?`<button type="button" class="btn-secondary" data-on-click="${_on("_cwOpen",one.id)}">${t('cwTitle')}</button><button type="button" class="btn-primary mny-go"${a.busy?' disabled':''} data-on-click="${_on("_arcRestore",one.id)}">${t('arcRestore')}</button>`:''}`
    :`<button type="button" class="btn-secondary" data-on-click="${_on("_mnyClose")}">${t('closeBtn')}</button>`;
  _mnyOpen(_mnyFrame('arc-t',title,body,foot,true),a.one?null:'#arc-q');
}
async function _arcShow(id){
  const a=S._arc;if(!a)return;
  a.one='loading';a.oneId=id;_arcDraw();
  let r;try{r=await sb.rpc('staff_archived_account',{p_id:id});}catch(e){r={error:e};}
  if(!_arcOn(a)||a.oneId!==id)return;
  a.one=r.error?{err:t('errConnection')}:r.data&&r.data.ok?r.data:{err:t('arcGone')};
  _arcDraw();
}
function _arcBack(){const a=S._arc;if(!a)return;a.one=null;a.oneId=null;_arcDraw();}
async function _arcRestore(id){
  const a=S._arc;if(!a||a.busy||!isAdmin())return;
  if(_roNow()){_roRefusal();return;}
  const c=_arcCust(id)||{};
  // The question and the PIN are drawn on layers under this dialog's (#mny-modal): it steps aside and comes back.
  a.busy=true;_mnyClose();
  try{
    if(!await askConfirm({title:t('arcRestore'),body:`<strong>${esc(c.name||'')}</strong><br><br>${esc(t('arcRestoreBody'))}`,confirmLabel:t('arcRestore'),confirmClass:'btn-primary'}))return;
    const r=await _gatedRpc(t('arcRestore'),x=>sb.rpc('staff_restore_customer',{p_id:id,...x}));
    if(r===null)return;
    if(r.error){_writeErr(r,'restore account');return;}
    const d=r.data||{};
    if(d.ok!==true){toast(t('arcGone'),'warning');a.one=null;a.oneId=null;a.rows=null;return;}
    const msg=_lgw(()=>t('arcRestored').replace('{0}',c.name||''));
    logAction(msg);toast(msg);
    if(d.email_back===false)toast(t('arcNoEmail'),'warning');
    a.one=null;a.oneId=null;a.rows=(a.rows||[]).filter(x=>String(x.id)!==String(id));
    await loadData();renderCommunity();
  }finally{
    a.busy=false;
    if(S._arc===a){_arcDraw();if(!a.rows)_arcLoad();}
  }
}
// Select mode (2026-10-07): a box on every row and a strip above the list to ask many accounts
// to correct at once. S.amSel is the Set of ticked ids while the mode is on, null when off.
function _amSelMode(){S.amSel=S.amSel?null:new Set();renderCommunity();}
function _amSelToggle(id){
  const s=S.amSel;if(!s)return;
  const k=String(id);if(s.has(k))s.delete(k);else s.add(k); // the Set holds string ids: one look-up, no copy of the selection per tap
  const had=document.activeElement&&document.activeElement.closest('.am-sel');
  if(!_amRepaintRow(id)){renderCommunity();return;}
  if(had)document.querySelector(`#am-cust-rows .am-row[data-cust="${(window.CSS&&CSS.escape)?CSS.escape(String(id)):String(id)}"] .am-sel`)?.focus();
  _amSelPaint();
}
function _amSelAll(){
  if(!S.amSel)return;
  _amFiltered().forEach(c=>S.amSel.add(String(c.id))); // string ids, as _amSelToggle keeps them
  const w=document.getElementById('am-cust-rows');if(w)w.innerHTML=_amCustRows();
  _amSelPaint();
}
function _amSelClear(){if(!S.amSel)return;S.amSel=new Set();const w=document.getElementById('am-cust-rows');if(w)w.innerHTML=_amCustRows();_amSelPaint();}
function _amSelOn(id){return!!S.amSel&&S.amSel.has(String(id));} // one look-up per row (people round 2026-12-17): the Set was copied for each
function _amSelBarInner(){
  const n=S.amSel?S.amSel.size:0;
  return `<span class="am-seln">${esc(t('amSelCount').replace('{0}',String(n)))}</span>
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_amSelAll")}">${esc(t('lsAllN').replace('{0}',String(S._amShownCount!=null?S._amShownCount:_amFiltered().length)))}</button>
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_amSelClear")}"${n?'':' disabled'}>${t('amSelClear')}</button>
    <button type="button" class="btn-sm btn-primary am-selgo" data-on-click="${_on("showFlagBulkModal")}"${n?'':' disabled'}>${_artIcon('flag',13)} ${esc(t('fixDlgSend').replace('{0}',String(n)))}</button>
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_segFromSel")}"${n?'':' disabled'}>${esc(t('segActBtn').replace('{0}',String(n)))}</button>
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_n6qAskComplete")}"${n?'':' disabled'}>${esc(t('n6qAskBtn'))}</button>`;
}
function _amSelPaint(){const b=document.getElementById('am-sel-bar');if(b)b.innerHTML=_amSelBarInner();}
// ── Act on a selection (2026-10-09, M16) ─────────────────────────────────────────────────────────────
// The accounts ticked in Select mode, or the account report's list, get one dialog: add or take a tag,
// give a badge (as by hand: _bdgCanGive, so Squad Captain and Fuel Stop never), export them (the export
// capability where Team gives one, else admins, with the operator's PIN as the account report), or message
// them on WhatsApp one chat at a time from a template. A marketing message goes only to riders who agreed to
// ride news (customers.ride_news, PDPL); an operational one (a change to their ride) to everyone with a number.
function _segFromSel(){openSegmentActions([...(S.amSel||[])]);}
