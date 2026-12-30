// ═══ Money controls (2026-10-09, staff app research M1-M5, M23, B2, B3) ════════════════════════════
// The audit trail on screen, the reason a void or refund needs, how a bulk payment was taken, the till
// (float, counts, close, Z-report), the exceptions report and the per-person Team report. All of it is
// the staff part "money" (scripts/split-staff.mjs): the desk loads it after its first paint. The tables
// and columns it reads come with migration 20261009150000; without them each piece says it is waiting
// for the database update, or works as before (the drawer count without a till), and never loops.
const _absent=e=>!!e&&(_rpcAbsent(e)||/42P01|PGRST205|42703|PGRST204/.test(String(e.code||''))||/does not exist|Could not find the table/i.test(String(e.message||'')));
// One centred dialog host for this part (above the record dialogs it opens from). Focus goes back to
// what opened it when it closes.
function _mnyHost(){let m=document.getElementById('mny-modal');if(!m){m=document.createElement('div');m.id='mny-modal';document.body.appendChild(m);}return m;}
function _mnyOpen(html,focusSel){
  const m=_mnyHost();
  if(m.style.display!=='block'||!m.innerHTML)S._mnyBack=document.activeElement;
  m.style.display='block';m.innerHTML=html;_cssvApply(m);
  if(focusSel)setTimeout(()=>{if(m.contains(document.activeElement))return;const f=m.querySelector(focusSel);if(f)try{f.focus();}catch(_){}},40); // never out of a field already in use
}
function _mnyClose(){
  const m=document.getElementById('mny-modal');if(m){m.style.display='none';m.innerHTML='';}
  // The till and the Changes panel closed are closed (bug hunt 2026-11-10, app40-8): a read still out when they were closed
  // drew them again, over whatever the host showed by then (a void's reason, whose answer was lost).
  S._till=null;S._auP=null;
  if(S._ckP&&S._ckP.drawer)S._ckP.drawer(); // the page that closes the night, under the drawer count
  S._cw=null; // a wallet closed stays closed when its read or its write comes back (_cwRead, _cwGo)
  const b=S._mnyBack;S._mnyBack=null;if(S._mnyRes){const r=S._mnyRes;S._mnyRes=null;r(null);}
  if(b&&document.contains(b))try{b.focus();}catch(_){}
}
function _on_mny_bd(event,el){if(event.target===el)_mnyClose();}
function _mnyFrame(id,title,body,foot,wide){
  return`<div class="modal-backdrop mny-bd" data-on-click="${_on("_on_mny_bd",_EV,_EL)}">
    <div class="modal-box mny-box${wide?' mny-wide':''}" role="dialog" aria-modal="true" aria-labelledby="${id}">
      <div class="mny-head"><div class="modal-title mny-title" id="${id}">${title}</div><button type="button" class="mny-x" data-on-click="${_on("_mnyClose")}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
      <div class="mny-body">${body}</div>
      ${foot?`<div class="mny-foot">${foot}</div>`:''}
    </div></div>`;
}

// ── B3: why a void or refund ─────────────────────────────────────────────────────────────────────
// A reason is required: one of the common ones, and a note (required for Other). It is stored as
// "<code>" or "<code>: <note>", so a report reads it in its own language (_moneyReasonText). Resolves
// {v: what is stored, txt: the same in this screen's language, for the log line}, or null.
const MR_CODES={void:['mistake','wrong_item','wrong_amount','duplicate','changed_mind','test','other'],refund:['returned','faulty','overcharged','not_given','changed_mind','other']};
function _askMoneyReason(kind,bodyHtml,toWallet,onlyWallet){
  return new Promise(res=>{
    if(S._mnyRes){const r=S._mnyRes;S._mnyRes=null;r(null);}
    S._mr={kind:kind==='refund'?'refund':'void',code:'',note:'',err:'',body:bodyHtml||'',toWallet:!!toWallet,onlyWallet:!!onlyWallet};
    _mrDraw();S._mnyRes=res;
  });
}
function _mrDraw(){
  const r=S._mr;if(!r)return;
  const codes=MR_CODES[r.kind];
  const pick=c=>`<button type="button" class="mny-chip${r.code===c?' on':''}" aria-pressed="${r.code===c?'true':'false'}" data-on-click="${_on("_mrPick",c)}">${t('mrs_'+c)}</button>`;
  // Submit is never greyed out in advance (round two, 2026-11-08): it says what is missing when tapped, and the note
  // is judged once it is left (_mrBlur), never on each key.
  const title=t(r.kind==='refund'?'mrTitleRefund':'mrTitleVoid');
  _mnyOpen(_mnyFrame('mny-mr-t',esc(title),
    `${r.body?`<div class="mny-sub">${r.body}</div>`:''}
     <div class="mny-lbl">${t('mrPick')}</div>
     <div class="mny-chips" role="group" aria-label="${esc(t('mrPick'))}">${codes.map(pick).join('')}</div>
     <label class="mny-lbl" for="mny-mr-note">${t(r.code==='other'?'mrNoteReq':'mrNote')}</label>
     <textarea id="mny-mr-note" class="mny-in" rows="2" maxlength="240"${r.err==='note'?' aria-invalid="true" aria-describedby="mny-mr-err"':''} data-on-input="${_on("_mrNote",_P("value"))}" data-on-blur="${_on("_mrBlur")}">${esc(r.note)}</textarea>
     <div id="mny-mr-err" class="mny-err" role="alert"${r.err?'':' hidden'}>${r.err?esc(t(r.err==='note'?'cancelReasonWrite':'cancelReasonPick')):''}</div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("_mnyClose")}">${t('cancelBtn')}</button>
     ${r.toWallet?`<button type="button" id="mny-mr-wal" class="btn-primary mny-go" data-on-click="${_on("_mrGo",true)}">${t('cwRefundTo')}</button>`:''}
     ${r.onlyWallet?'':`<button type="button" id="mny-mr-go" class="btn-red mny-go" data-on-click="${_on("_mrGo")}">${t(r.kind==='refund'?'cashRefund':'cashVoid')}</button>`}`),
    r.code?null:'.mny-chip');
}
function _mrPick(c){if(!S._mr)return;S._mr.code=c;S._mr.err='';_mrDraw();if(c==='other')setTimeout(()=>{const n=document.getElementById('mny-mr-note');if(n)n.focus();},50);}
function _mrNote(v){if(!S._mr)return;S._mr.note=String(v||'');}
// The note, judged once it is left: Other with nothing written says so then (and a note written clears it). The message
// changes in place: redrawing the dialog on a blur replaced the Void button between its mousedown and its click, so a
// staffer who had just written the note lost the tap.
function _mrErrSet(err){
  const r=S._mr;if(!r)return;r.err=err;
  const e=document.getElementById('mny-mr-err'),n=document.getElementById('mny-mr-note');
  if(e){e.textContent=err?t(err==='note'?'cancelReasonWrite':'cancelReasonPick'):'';e.hidden=!err;}
  if(n){if(err==='note'){n.setAttribute('aria-invalid','true');n.setAttribute('aria-describedby','mny-mr-err');}else{n.removeAttribute('aria-invalid');n.removeAttribute('aria-describedby');}}
}
function _mrBlur(){
  const r=S._mr;if(!r)return;
  const want=r.code==='other'&&!r.note.trim()?'note':(r.err==='note'?'':r.err);
  if(want!==r.err)_mrErrSet(want);
}
function _mrGo(toWallet){
  const r=S._mr;if(!r)return;
  const err=!r.code?'pick':(r.code==='other'&&!r.note.trim())?'note':'';
  if(err){_mrErrSet(err);if(err==='note'){const n=document.getElementById('mny-mr-note');if(n)try{n.focus();}catch(_){}}return;}
  const v=r.code+(r.note.trim()?': '+r.note.trim().slice(0,240):'');
  const res=S._mnyRes;S._mnyRes=null;S._mr=null;_mnyClose();if(res)res({v,txt:_moneyReasonText(v),toWallet:toWallet===true});
}

// ── M1: the audit trail ───────────────────────────────────────────────────────────────────────────
// audit_log (20260928200000) holds, for every update, the columns that changed {col:{old,new}}, and
// for a delete the whole row. It is drawn as sentences: who, when, field: old → new.
const AU_PAGE=30,AU_SEARCH_PAGE=100;
// customer_tags (20261029150000): who gave or took a tag, row_id the account (the staff review, 2026-10-28, S07-community2-01).
const AU_TABLES=['queue_entries','cashier_sales','sessions','customers','customer_tags','bikes','inventory','promo_codes','staff','till_sessions'];
// Settings and prices (2026-12-31): one choice over the tables they are kept in.
const AU_SETS={settings:['staff_options','ride_prices','places']};
const AU_FIELD={max_price:'prMax',employee_price:'prEmp',price:'auF_price',paid:'auF_paid',pay_method:'auF_pay_method',card_amount:'auF_card_amount',status:'auF_status',assigned_bike_id:'auF_bike',promo_code:'auF_promo',name:'auF_name',phone:'auF_phone',email:'auF_email',qty:'auF_qty',cost:'auF_cost',pay:'auF_pay',capacity:'auF_capacity',role:'auF_role',notes:'auF_notes',gender:'genderLabel',default_pay:'defaultPayLabel',tag_id:'amTagsTitle',session_id:'sessWord',birth_date:'birthDateLabel',nationality:'nationalityLabel',height:'heightLabel',city:'cityLabel',country:'countryLabel',type_preference:'bikeTypeLabel',size:'sizeWord',group_id:'ridersParty',starts_at:'tagStartDate',expires_at:'tagEndDate'};
const AU_HIDE=/password|token|pin_hash|secret/i;
function _auField(k){return AU_FIELD[k]?t(AU_FIELD[k]):String(k).replace(/_/g,' ');}
function _auVal(tbl,k,v){
  if(v==null||v==='')return'—';
  if(typeof v==='boolean')return t(v?'repYes':'repNo');
  if(k==='assigned_bike_id'){const ids=String(v).replace(/[[\]"]/g,'').split(',').filter(Boolean);return ids.map(id=>{const b=getBikes().find(x=>x.id===id);return b?b.name:id.slice(0,8);}).join(', ');}
  if(k==='status'&&tbl==='queue_entries')try{return reportStatusLabel(v);}catch(_){}
  if((k==='price'||k==='cost'||k==='card_amount'||k==='rental_price')&&Number.isFinite(Number(v)))return _money(Number(v),_NOISO);
  if((k==='pay'||k==='pay_method')&&typeof v==='string'){const m={paid:'paidLabel',pending:'pendingLabel',house:'onTheHouseLabel',team:'payTeam',card:'cashCard',cash:'cashCash',split:'splitWord',refunded:'cashRefunded'};if(m[v])return t(m[v]);}
  if(k==='session_id'){const s=_sessGet(v);if(s)return`${_evName(s)} · ${shortDate(String(s.session_date||s.id).slice(0,10))}`;}
  if(k==='type_preference')return typeLabel(v);
  if(k==='tag_id'){const tg=(S.tags||[]).find(x=>x.id===v);if(tg)return tg.name;}
  if(k==='gender'&&(v==='male'||v==='female'))return t(v==='male'?'genderMale':'genderFemale');
  if(/_at$/.test(k)&&typeof v==='number'&&v>1e12)v=new Date(v).toISOString(); // a tag's window and grant time are ms
  if(/_at$/.test(k)&&typeof v==='string'&&!isNaN(Date.parse(v)))return _fmtD(new Date(v),{timeZone:KSA_TZ,dateStyle:'medium',timeStyle:'short'});
  const s=typeof v==='object'?JSON.stringify(v):String(v);
  return s.length>80?s.slice(0,79)+'…':s;
}
// The lines of one audit row: one per changed column, the hidden ones never shown.
function _auLines(r){
  const ch=r.changed||{};
  if(r.op==='DELETE')return[t('auDeleted')+(r.tbl==='customer_tags'&&ch.tag_id?' · '+_auVal(r.tbl,'tag_id',ch.tag_id):'')];
  // An INSERT from _audit_keyed (ride prices, the biz/views options) holds the new row's plain values (bug hunt 2026-11-11, app43-4):
  // read as {old,new}, every field came out as "- -> -". A tag's INSERT (customer_tags) is {old,new}, read as an UPDATE's.
  const pair=c=>!!c&&typeof c==='object'&&!Array.isArray(c)&&('old' in c||'new' in c);
  if(r.tbl==='staff_options'&&r.row_id==='biz'&&ch.items){const f=globalThis['_stg'+'Diff'],c=pair(ch.items)?ch.items:{new:ch.items};if(typeof f==='function')return f(c.old,c.new);}
  if(r.tbl==='staff_options'&&/^service_/.test(r.row_id)&&ch.items){const f=globalThis['_stg'+'Diff'],c=pair(ch.items)?ch.items:{new:ch.items};if(typeof f==='function')return f({[r.row_id]:c.old},{[r.row_id]:c.new});}
  if(r.tbl==='staff_options')return[r.row_id==='views'?t('svViews'):r.row_id==='night_checklists'?t('ckSetTitle'):String(r.row_id||'').replace(/_/g,' ')]; // a list kept as one value: that it changed
  return Object.keys(ch).filter(k=>!AU_HIDE.test(k)&&!(r.tbl==='queue_entries'&&ch.session_id&&(k==='session_date'||k==='session_day'))).map(k=>{if(r.op==='INSERT'&&!pair(ch[k]))return`${_auField(k)}: ${_auVal(r.tbl,k,ch[k])}`;const c=ch[k]||{};return`${_auField(k)}: ${_auVal(r.tbl,k,c.old)} → ${_auVal(r.tbl,k,c.new)}`;});
}
function _auWho(r){return _personName(r.actor,r.actor_email)||t('auSys');}
function _auWhen(at){return _fmtD(new Date(at),{timeZone:KSA_TZ,dateStyle:'medium',timeStyle:'short'});}
function _auRowHtml(r,withTable){
  const lines=_auLines(r);
  return`<li class="mny-au-row">
    <div class="mny-au-meta"><span class="mny-au-when">${esc(_auWhen(r.at))}</span> · <bdi class="mny-au-who">${esc(_auWho(r))}</bdi>${withTable?` · <span class="mny-au-tbl">${esc(_auTblName(r.tbl))}</span> <button type="button" class="mny-link" data-on-click="${_on("_auOpenRow",r.tbl,String(r.row_id||''))}">${esc(String(r.row_id||'').slice(0,12))}</button>`:''}</div>
    <ul class="mny-au-lines">${lines.map(l=>`<li>${esc(l)}</li>`).join('')}</ul>
  </li>`;
}
function _auTblName(tb){const s=t('auT_'+tb);return s==='auT_'+tb?tb:s;}
function _auOpenRow(tbl,id){const m={queue_entries:'booking',customers:'customer',customer_tags:'customer',bikes:'bike',sessions:'session',till_sessions:'till'};if(m[tbl])_logOpen(m[tbl],id);else openAuditPanel(tbl,[id],id);}
async function _auQuery(f,older){
  let q=sb.from('audit_log').select('id,at,actor,actor_email,tbl,row_id,op,changed').order('id',{ascending:false});
  if(f.tbl)q=AU_SETS[f.tbl]?q.in('tbl',AU_SETS[f.tbl]):q.eq('tbl',f.tbl);
  if(f.ids&&f.ids.length)q=f.ids.length===1?q.eq('row_id',f.ids[0]):q.in('row_id',f.ids.slice(0,200));
  if(f.actor)q=q.eq('actor',f.actor);
  if(f.from)q=q.gte('at',_ksaStartIso(f.from));
  if(f.to)q=q.lt('at',_ksaEndIso(f.to));
  if(older)q=q.lt('id',older);
  return q.limit(f.page||AU_PAGE);
}
// The "Changes" panel of a booking, account, receipt, bike or ride: that record's rows, newest first,
// AU_PAGE at a time.
async function openAuditPanel(tbl,ids,title){
  ids=[].concat(ids||[]).map(String).filter(Boolean);if(!tbl||!ids.length)return;
  const P={tbl,ids,title:title||'',rows:[],end:false,busy:true,err:null};S._auP=P;
  _auPanelDraw();
  _staffPeopleLoad().then(()=>{if(S._auP===P&&!S._mnyRes)_auPanelDraw();}); // this panel, still open (app40-8, _mnyClose)
  await _auPanelLoad(false);
}
async function _auPanelLoad(more){
  const P=S._auP;if(!P)return;
  P.busy=true;P.err=null;if(more)_auPanelDraw();
  let r;try{r=await _auQuery({tbl:P.tbl,ids:P.ids},more&&P.rows.length?P.rows[P.rows.length-1].id:null);}catch(e){r={error:e};}
  if(S._auP!==P||S._mnyRes)return;
  P.busy=false;
  if(r.error){P.err=_absent(r.error)?t('auNoDb'):_errMessage(r.error);}
  else{P.rows=P.rows.concat(r.data||[]);P.end=(r.data||[]).length<AU_PAGE;}
  _auPanelDraw();
}
function _on_au_more(event,el){el.disabled=true;_auPanelLoad(true);}
function _auPanelDraw(){
  const P=S._auP;if(!P)return;
  const list=P.rows.length?`<ol class="mny-au">${P.rows.map(r=>_auRowHtml(r,false)).join('')}</ol>`:'';
  const body=`${list}
    ${P.err?_loadErr(esc(P.err),_on('_auPanelLoad',true)):(!P.rows.length&&!P.busy?`<div class="mny-empty">${t('auEmpty')}</div>`:'')}
    ${P.busy?_ldg(P.rows.length):''}
    ${P.rows.length&&!P.end&&!P.busy?`<div class="mny-more"><button type="button" class="btn-secondary" data-on-click="${_on("_on_au_more",_EV,_EL)}">${t('cactMore')}</button></div>`:''}`;
  _mnyOpen(_mnyFrame('mny-au-t',`${t('auChanges')}${P.title?` · <bdi>${esc(P.title)}</bdi>`:''}`,body,'',true),'.mny-x');
}

// ── Views under History (renderMoneyView): the audit search, the exceptions, the tills ────────────
function renderMoneyView(v){
  const h=document.getElementById('mny-host');if(!h)return;
  if(v==='audit'){if(!isAdmin()){h.innerHTML=`<div class="mny-empty">${t('adminOnlyMsg')}</div>`;return;}_auSearchDraw();}
  else if(v==='exceptions')_exDraw();
  else if(v==='till')_tillHistDraw();
  else if(v==='access')_paDraw();
}
function _mnyRange(key,days){const o=S[key]||(S[key]={from:fmtDate(new Date(Date.now()-(days-1)*864e5)),to:todayStr()});return o;}
function _on_mny_rng(event,el,key,which,fn){const o=S[key]||(S[key]={});o[which]=el.value;window[fn]&&window[fn](true);}
function _rngFields(key,fn){
  const o=S[key]||{};
  return`<label class="mny-fld"><span>${t('logFrom')}</span><input type="date" class="filter-select" value="${esc(o.from||'')}" max="${todayStr()}" aria-label="${esc(t('logFrom'))}" data-on-change="${_on("_on_mny_rng",_EV,_EL,key,"from",fn)}"></label>
    <label class="mny-fld"><span>${t('logTo')}</span><input type="date" class="filter-select" value="${esc(o.to||'')}" max="${todayStr()}" aria-label="${esc(t('logTo'))}" data-on-change="${_on("_on_mny_rng",_EV,_EL,key,"to",fn)}"></label>`;
}
// The pair as a filter of its panel (_fPanel): on while it is not the view's own default, Clear puts that back.
function _mnyRngSpec(key,back){const d=()=>fmtDate(new Date(Date.now()-back*864e5));return{key:'rng',kind:'select',isOn:()=>{const o=S[key]||{};return o.from!==d()||o.to!==todayStr();},clear:()=>{const o=S[key]||(S[key]={});o.from=d();o.to=todayStr();}};}

// Audit search (admins): table, record id, who, a date range; CSV of what is loaded.
// The filters sit behind the Filters button, as on every list (full review 2026-12-22, design-staff-2); the search stays out, as a list's does.
function _auS(){return S._auS||(S._auS={tbl:'',rid:'',actor:'',q:'',from:fmtDate(new Date(Date.now()-6*864e5)),to:todayStr(),rows:[],end:false,busy:false,err:null,key:''});}
// The free-text box (2026-10-09, migration 20261009206000): staff_audit_search looks inside the changed
// values and the record id on the server. Before the function exists the rows of the other filters are
// read as before and only those are searched here (A.qLocal says so on the screen).
function _auHit(r,q){q=String(q||'').toLowerCase();return !q||_sxHit(r.row_id,q)||JSON.stringify(r.changed||{}).toLowerCase().includes(q);}
async function _auTextQuery(f,q,older){
  if(AU_SETS[f.tbl]){ // each of its tables, newest first together
    const l=await Promise.all(AU_SETS[f.tbl].map(tbl=>_auTextQuery({...f,tbl},q,older)));
    return l.includes(null)?null:l.find(x=>x.error)||{data:l.flatMap(x=>x.data||[]).sort((a,b)=>b.id-a.id).slice(0,f.page||AU_SEARCH_PAGE)};
  }
  let r;try{r=await sb.rpc('staff_audit_search',{p_q:q,p_tbl:f.tbl||null,p_row:(f.ids&&f.ids[0])||null,p_actor:f.actor||null,
    p_from:f.from?_ksaStartIso(f.from):null,p_to:f.to?_ksaEndIso(f.to):null,p_before:older||null,p_limit:f.page||AU_SEARCH_PAGE});}catch(e){r={error:e};}
  if(r&&r.error&&_rpcAbsent(r.error)){S._auTxtNoDb=true;return null;}
  return r;
}
function _on_aus_set(event,el,k){const A=_auS();A[k]=el.value.trim();_auSearchRun(true);}
function _on_aus_more(event,el){el.disabled=true;_auSearchRun(false,true);}
async function _auSearchRun(reset,more){
  const A=_rangeFix(_auS(),6);
  if(reset){A.rows=[];A.end=false;A.err=null;}
  A.busy=true;_auSearchDraw(true);
  const f={tbl:A.tbl,ids:A.rid?[A.rid]:null,actor:A.actor,..._rngOrd(A),page:AU_SEARCH_PAGE};
  const q=String(A.q||'').trim(),txt=q.length>=2?q.slice(0,100):'';
  const key=JSON.stringify(f)+'|'+txt;A.key=key;
  const older=more&&A.rows.length?A.rows[A.rows.length-1].id:null;
  let r=null;A.qLocal=false;
  if(txt&&!S._auTxtNoDb)r=await _auTextQuery(f,txt,older);
  if(!r){try{r=await _auQuery(f,older);}catch(e){r={error:e};}A.qLocal=!!txt;}
  if(A.key!==key)return;
  A.busy=false;
  if(r.error)A.err=_absent(r.error)?t('auNoDb'):_rpcSay(r.error);
  else{const got=r.data||[];A.rows=(more?A.rows:[]).concat(A.qLocal?got.filter(x=>_auHit(x,txt)):got);A.end=got.length<AU_SEARCH_PAGE;A.loaded=true;}
  _auSearchDraw(true);
}
function _auSearchDraw(noLoad){
  const h=document.getElementById('mny-host');if(!h)return;
  const A=_auS();
  if(!noLoad&&!A.loaded&&!A.busy){_staffPeopleLoad().then(()=>_auSearchDraw(true));_auSearchRun(true);return;}
  const ppl=Object.values(S._people||{});
  h.innerHTML=`<div class="mny-wrap">
    <div class="mny-h"><h3 class="mny-h3">${t('auTitle')}</h3><span class="mny-note">${t('auSub')}</span></div>
    <div class="mny-filters">
      <label class="mny-fld mny-fld-q"><span>${t('auSearch')}</span><input type="search" id="aus-q" class="filter-select" maxlength="100" value="${esc(A.q||'')}" placeholder="${esc(t('auSearchPh'))}" aria-label="${esc(t('auSearch'))}" data-on-change="${_on("_on_aus_set",_EV,_EL,"q")}"></label>
      ${_fPanel('mnyau',`<label class="mny-fld"><span>${t('auTable')}</span><select class="filter-select" aria-label="${esc(t('auTable'))}" data-on-change="${_on("_on_aus_set",_EV,_EL,"tbl")}"><option value="">${t('filterAll')}</option><option value="settings"${A.tbl==='settings'?' selected':''}>${esc(t('auSetPrices'))}</option>${AU_TABLES.map(tb=>`<option value="${tb}"${A.tbl===tb?' selected':''}>${esc(_auTblName(tb))}</option>`).join('')}</select></label>
      <label class="mny-fld"><span>${t('auRecord')}</span><input type="text" class="filter-select" maxlength="80" value="${esc(A.rid)}" aria-label="${esc(t('auRecord'))}" data-on-change="${_on("_on_aus_set",_EV,_EL,"rid")}"></label>
      <label class="mny-fld"><span>${t('auWho')}</span><select class="filter-select" aria-label="${esc(t('auWho'))}" data-on-change="${_on("_on_aus_set",_EV,_EL,"actor")}"><option value="">${t('filterAll')}</option>${ppl.map(p=>`<option value="${esc(p.user_id)}"${A.actor===p.user_id?' selected':''}>${esc(p.name||p.email||'')}</option>`).join('')}</select></label>
      ${_rngFields('_auS','_auSearchRun')}`,'',[..._fS(()=>_auS(),'tbl rid actor'),_mnyRngSpec('_auS',6)],()=>_auSearchRun(true))}
      <button type="button" class="btn-secondary mny-csv" data-on-click="${_on("_auCsv")}">${_artIcon('download',12)} ${t('logsExportBtn')}</button>
    </div>
    ${A.qLocal&&!A.busy?`<div class="mny-note aus-local" role="status">${t('auSearchLocal')}</div>`:''}
    ${A.err?_loadErr(esc(A.err),_on('_auSearchRun',true)):''}
    ${A.rows.length?`<ol class="mny-au">${A.rows.map(r=>_auRowHtml(r,true)).join('')}</ol>`:(!A.busy&&!A.err?`<div class="mny-empty">${t('auEmpty')}</div>`:'')}
    ${A.busy?_ldg(A.rows.length):''}
    ${A.rows.length&&!A.end&&!A.busy?`<div class="mny-more"><button type="button" class="btn-secondary" data-on-click="${_on("_on_aus_more",_EV,_EL)}">${t('cactMore')}</button></div>`:''}
  </div>`;
}
function _auCsv(){
  const A=_auS();if(!A.rows.length){toast(t('auEmpty'),'warning');return;}
  const rows=[[t('logsColTime'),t('auWho'),t('auTable'),t('auRecord'),'op',t('logsColAction')]];
  A.rows.forEach(r=>rows.push([_fmtD(new Date(r.at),{timeZone:KSA_TZ,hour12:false},'en-GB'),_auWho(r),_auTblName(r.tbl),r.row_id||'',r.op,_auLines(r).join(' | ')]));
  _downloadCsv('audit_trail.csv',rows,t('auTitle'));
}

// ── History > Data access (2026-10-10, migration 20261009220000) ─────────────────────────────────
// Who looked at riders' personal data (pii_reveals: shown, called, messaged, edited, exported, printed),
// filtered by staffer, customer, way and dates; CSV of what is loaded. Under it the quarterly access
// review: every staff account with its role, sections, caps and last sign-in (staff_team_list +
// staff_team_more), and the "Reviewed" stamp (staff_access_reviewed -> staff_options 'biz.access_review').
// Admins and the Owner role read; admins stamp.
const PA_PAGE=200,PA_VIAS=['view','reveal','call','whatsapp','email','edit','export','copy','print'],PA_CUST_MAX=2000;
function _paS(){return S._paS||(S._paS={who:'',cust:'',via:'',from:fmtDate(new Date(Date.now()-29*864e5)),to:todayStr(),rows:[],end:false,busy:false,err:null,key:'',team:null,teamErr:null});}
function _on_pa_set(event,el,k){const A=_paS();A[k]=String(el.value||'').trim();_paRun(true);}
function _on_pa_more(event,el){el.disabled=true;_paRun(false,true);}
async function _paRun(reset,more){
  const A=_rangeFix(_paS(),29);if(!sb)return;
  if(reset){A.rows=[];A.end=false;A.err=null;}
  A.busy=true;_paDraw(true);
  const key=JSON.stringify([A.who,A.cust,A.via,A.from,A.to]);A.key=key;A.narrow=false;
  const older=more&&A.rows.length?A.rows[A.rows.length-1].id:null,R=_rngOrd(A);
  const mk=()=>{let q=sb.from('pii_reveals').select('id,at,user_id,who,customer_id,booking_id,fields,via,what,n_rows').gte('at',_ksaStartIso(R.from)).lt('at',_ksaEndIso(R.to)).order('id',{ascending:false}).limit(PA_PAGE);
    if(A.who)q=q.eq('user_id',A.who);
    if(A.via)q=q.eq('via',A.via);
    if(older!=null)q=q.lt('id',older);
    return q;};
  let r;
  if(A.cust){
    // Every rider the name matches, a hundred ids a request, the answers merged newest first (full review 2026-12-22, app67-2):
    // only the first hundred matches were asked for, so a common first name left the others' rows out without a word. Past
    // PA_CUST_MAX matches the page asks for more of the name instead of showing a part of the log.
    const ids=[A.cust,...(S.customers||[]).filter(c=>_sxHit(c.name,A.cust)).map(c=>c.id)];
    if(ids.length>PA_CUST_MAX){A.busy=false;A.rows=[];A.end=true;A.narrow=true;A.loaded=true;_paDraw(true);return;}
    const got=[];let bad=null,full=false;
    for(let i=0;i<ids.length&&!bad;i+=600){
      const rr=await Promise.all(Array.from({length:Math.ceil(Math.min(600,ids.length-i)/100)},(_,j)=>Promise.resolve(mk().in('customer_id',ids.slice(i+j*100,i+j*100+100))).then(x=>x,e=>({error:e}))));
      rr.forEach(x=>{if(x.error)bad=bad||x.error;else{got.push(...(x.data||[]));if((x.data||[]).length>=PA_PAGE)full=true;}});
    }
    if(bad)r={error:bad};else{got.sort((a,b)=>Number(b.id)-Number(a.id));r={data:got.slice(0,PA_PAGE),more:full||got.length>PA_PAGE};}
  }else{try{r=await mk();}catch(e){r={error:e};}}
  if(A.key!==key)return;
  A.busy=false;
  if(r.error)A.err=_absent(r.error)?t('dbPending'):_errMessage(r.error);
  else{A.rows=more?A.rows.concat(r.data||[]):(r.data||[]);A.end=r.more!=null?!r.more:(r.data||[]).length<PA_PAGE;A.loaded=true;}
  _paDraw(true);
}
function _paCust(r){
  if(r.customer_id){const c=_custById(r.customer_id);return c?c.name||r.customer_id:r.customer_id;}
  if(r.booking_id){const e=_qGet(r.booking_id);return e?`#${e.queueNum} ${e.name||''}`:r.booking_id;}
  return r.what?`${r.what}${r.n_rows!=null?' · '+t('piiRowsN').replace('{0}',r.n_rows):''}`:'—';
}
function _paFields(r){return(r.fields||[]).map(f=>t('piiFld_'+f)).join(', ')||'—';}
function _paRowHtml(r){
  return`<tr><td>${esc(fmtStamp(r.at))}</td><td><bdi>${esc(r.who||'—')}</bdi></td><td><bdi>${esc(_paCust(r))}</bdi></td><td>${esc(_paFields(r))}</td><td>${esc(t('piiVia_'+r.via))}</td></tr>`;
}
function _paCsv(){
  const A=_paS();if(!A.rows.length){toast(t('piiNone'),'warning');return;}
  const rows=[[t('logsColTime'),t('piiColWho'),t('piiColRider'),t('piiColFields'),t('piiColVia'),t('piiColRows')]];
  A.rows.forEach(r=>rows.push([_fmtD(new Date(r.at),{timeZone:KSA_TZ,hour12:false},'en-GB'),r.who||'',_paCust(r),_paFields(r),t('piiVia_'+r.via),r.n_rows==null?'':r.n_rows]));
  _downloadCsv('data_access.csv',rows,t('piiTitle'));
}
function _paTeamRetry(){const A=_paS();A.teamErr=null;A.team='busy';_paDraw(true);_paTeamLoad();}
async function _paTeamLoad(){
  const A=_paS();A.team='busy';
  let a,mo,pm;try{[a,mo,pm]=await Promise.all([sb.rpc('staff_team_list'),sb.rpc('staff_team_more'),sb.rpc('staff_team_pii_min').then(x=>x,e=>({error:e}))]);}catch(e){a={error:e};}
  const pmS=new Set(pm&&!pm.error?(pm.data||[]).map(x=>String(x&&typeof x==='object'?x.staff_team_pii_min||x.user_id:x)):[]);
  if(a&&a.error){A.team=[];A.teamErr=_absent(a.error)?t('dbPending'):_errMessage(a.error);}
  else{const more=mo&&!mo.error?Object.fromEntries((mo.data||[]).map(x=>[x.user_id,x])):{};A.teamErr=null;A.team=((a&&a.data)||[]).map(x=>({...x,more:more[x.user_id]||{},pm:pmS.has(String(x.user_id))}));}
  _paDraw(true);
}
function _paCapsTxt(x){
  if(x.role==='admin')return t('piiCapsAdmin');
  const c=x.more&&x.more.caps&&typeof x.more.caps==='object'?x.more.caps:{};
  // (the Team part's list, repeated: shared, it would move into the desk's core)
  return[['can_export','capExport',0],['can_see_costs','capCosts',1],['can_refund','capRefund',1],['can_undo','capUndo',0],['can_see_pii_unmasked','capPii',0]]
    .filter(([k,,d])=>typeof c[k]==='boolean'?c[k]:!!d).map(([,l])=>t(l)).join(', ')||'—';
}
function _paSecsTxt(x){const v=_modIds(x.modules_view);return v?v.filter(k=>k[0]!=='-').map(k=>t(SECTION_KEY[k]||k)).join(', '):t('piiAllSections');}
function _paReviewHtml(){
  const A=_paS(),rv=(S.staffOptions||{})['biz.access_review'],at=rv&&rv.at?Date.parse(rv.at):0,due=!at||Date.now()-at>91*864e5;
  if(A.team===null){A.team='busy';setTimeout(_paTeamLoad,0);}
  const list=Array.isArray(A.team)?A.team:[];
  const stamp=at?t('piiReviewLast').replace('{0}',fmtStamp(rv.at)).replace('{1}',rv.by||'—'):t('piiReviewNever');
  return`<section class="mny-wrap pa-review" aria-labelledby="pa-rv-h">
    <div class="mny-h"><h3 class="mny-h3" id="pa-rv-h">${t('piiReviewTitle')}</h3><span class="mny-note">${t('piiReviewSub')}</span></div>
    <div class="pa-stamp${due?' pa-due':''}" role="status"><span>${esc(stamp)}</span>${due?` <b>${t('piiReviewDue')}</b>`:''}
      ${isAdmin()?`<button type="button" class="btn-secondary btn-sm" id="pa-rv-btn" data-on-click="${_on('_paReviewed')}">${t('piiReviewBtn')}</button>`:''}</div>
    ${A.teamErr?_loadErr(esc(A.teamErr),_on('_paTeamRetry')):A.team==='busy'?_ldg():`<div class="mny-tw" tabindex="0" role="group" aria-label="${esc(t('piiReviewTitle'))}"><table class="t-cards mny-t pa-tbl"><thead><tr><th>${t('piiColWho')}</th><th>${t('piiColRole')}</th><th>${t('piiColSections')}</th><th>${t('tmCaps')}</th><th>${t('tmLastSignIn')}</th></tr></thead><tbody>
      ${list.map(x=>`<tr${x.more.disabled_at?' class="pa-off"':''}><td><bdi>${esc(x.more.display_name||x.email||x.user_id)}</bdi>${x.more.display_name&&x.email?`<div class="am-meta"><bdi dir="ltr">${esc(x.email)}</bdi></div>`:''}${x.more.disabled_at?` <span class="tm-pin tm-off">${t('tmDisabled')}</span>`:''}</td><td>${esc(_roleLabel(x.role,x.pm))}</td><td>${esc(_paSecsTxt(x))}</td><td>${esc(_paCapsTxt(x))}</td><td>${x.more.last_sign_in_at?esc(fmtStamp(x.more.last_sign_in_at)):t('tmNever')}</td></tr>`).join('')}
    </tbody></table></div>`}
  </section>`;
}
async function _paReviewed(){
  if(!isAdmin())return;
  const b=document.getElementById('pa-rv-btn');if(b)b.disabled=true;
  let r;try{r=await sb.rpc('staff_access_reviewed',{p_note:null});}catch(e){r={error:e};}
  if(r&&r.error){if(b)b.disabled=false;toast(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error),'error');return;}
  const v=r&&r.data&&typeof r.data==='object'&&!Array.isArray(r.data)?r.data:{at:new Date().toISOString(),by:_opName()};
  S.staffOptions={...(S.staffOptions||{}),'biz.access_review':v};
  toast(t('piiReviewDone'),'success');_paDraw(true);
}
function _paDraw(noLoad){
  const h=document.getElementById('mny-host');if(!h)return;
  if(!(isAdmin()||S.staffRole==='owner')){h.innerHTML=`<div class="mny-empty">${t('adminOnlyMsg')}</div>`;return;}
  const A=_paS(),w=S._paWant;if(w){S._paWant=null;A.who=w.who;A.cust=A.via='';if(w.day)A.from=A.to=w.day;A.loaded=noLoad=false;A.busy=false;} // the bell's line: that person, that day
  if(!noLoad&&!A.loaded&&!A.busy){_staffPeopleLoad().then(()=>_paDraw(true));_paRun(true);return;}
  const ppl=Object.values(S._people||{});
  h.innerHTML=`<div class="mny-wrap">
    <div class="mny-h"><h3 class="mny-h3">${t('piiTitle')}</h3><span class="mny-note">${t('piiSub')}</span></div>
    <div class="mny-filters">
      ${_fPanel('mnypa',`<label class="mny-fld"><span>${t('piiColWho')}</span><select class="filter-select" aria-label="${esc(t('piiColWho'))}" data-on-change="${_on("_on_pa_set",_EV,_EL,"who")}"><option value="">${t('filterAll')}</option>${ppl.map(p=>`<option value="${esc(p.user_id)}"${A.who===p.user_id?' selected':''}>${esc(p.name||p.email||p.user_id)}</option>`).join('')}</select></label>
      <label class="mny-fld"><span>${t('piiColRider')}</span><input type="text" class="filter-select" maxlength="80" value="${esc(A.cust)}" aria-label="${esc(t('piiColRider'))}" data-on-change="${_on("_on_pa_set",_EV,_EL,"cust")}"></label>
      <label class="mny-fld"><span>${t('piiColVia')}</span><select class="filter-select" aria-label="${esc(t('piiColVia'))}" data-on-change="${_on("_on_pa_set",_EV,_EL,"via")}"><option value="">${t('filterAll')}</option>${PA_VIAS.map(v=>`<option value="${v}"${A.via===v?' selected':''}>${esc(t('piiVia_'+v))}</option>`).join('')}</select></label>
      ${_rngFields('_paS','_paRun')}`,'',[..._fS(()=>_paS(),'who cust via'),_mnyRngSpec('_paS',29)],()=>_paRun(true))}
      <button type="button" class="btn-secondary mny-csv" data-on-click="${_on("_paCsv")}">${_artIcon('download',12)} ${t('logsExportBtn')}</button>
    </div>
    ${A.err?_loadErr(esc(A.err),_on('_paRun',true)):''}
    ${A.rows.length?`<div class="mny-tw" tabindex="0" role="group" aria-label="${esc(t('piiTitle'))}"><table class="t-cards mny-t pa-tbl"><thead><tr><th>${t('logsColTime')}</th><th>${t('piiColWho')}</th><th>${t('piiColRider')}</th><th>${t('piiColFields')}</th><th>${t('piiColVia')}</th></tr></thead><tbody>${A.rows.map(_paRowHtml).join('')}</tbody></table></div>`:(!A.busy&&!A.err?`<div class="mny-empty" role="status">${t(A.narrow?'piiNarrow':'piiNone')}</div>`:'')}
    ${A.busy?_ldg(A.rows.length):''}
    ${A.rows.length&&!A.end&&!A.busy?`<div class="mny-more"><button type="button" class="btn-secondary" data-on-click="${_on("_on_pa_more",_EV,_EL)}">${t('cactMore')}</button></div>`:''}
  </div>${_paReviewHtml()}`;
}

// ── M3: the exceptions report ─────────────────────────────────────────────────────────────────────
// Voids, refunds, discounts, on-the-house and team lines from cashier_sales, and booking price changes
// from the audit trail (staff_set_price and the payment pill write queue_entries.price), by operator and
// date range. Read from the server: a voided sale is no longer in this device's ledger.
function _moneyReasonText(s){
  if(!s)return'';const m=/^([a-z_]+)(?::\s*([\s\S]*))?$/.exec(String(s));
  if(m&&(MR_CODES.void.includes(m[1])||MR_CODES.refund.includes(m[1])))return t('mrs_'+m[1])+(m[2]?': '+m[2]:'');
  return String(s);
}
// Keyed pages of 1000 (PostgREST caps every request at 1000 rows), at most `cap` pages: {data,error,cut}. error only when the
// first page fails; a later failure or the cap keeps what came and sets cut, so the report says it may be short. The Exceptions and
// Team reports read one request each and silently lost everything past the first 1000 rows (bug hunt 2026-10-28).
async function _pagedCap(mk,key,desc,cap){
  const all=[];let after=null;
  for(let n=0;n<cap;n++){
    let q=mk();if(after!=null)q=desc?q.lt(key,after):q.gt(key,after);
    let r;try{r=await q.order(key,{ascending:!desc}).limit(1000);}catch(e){r={error:e};}
    if(r.error)return n?{data:all,error:null,cut:true}:{data:null,error:r.error,cut:false};
    const rows=r.data||[];all.push(...rows);if(rows.length<1000)return{data:all,error:null,cut:false};
    after=rows[rows.length-1][key];
  }
  return{data:all,error:null,cut:true};
}
function _exS(){return S._exS||(S._exS={from:fmtDate(new Date(Date.now()-6*864e5)),to:todayStr(),op:'',items:null,busy:false,err:null,key:''});}
function _on_ex_op(event,el){_exS().op=el.value;_exDraw(true);}
async function _exLoad(){
  const E=_rangeFix(_exS(),6);const key=E.from+'~'+E.to;E.key=key;E.busy=true;E.err=null;_exDraw(true);
  const R=_rngOrd(E),from=_ksaStartIso(R.from),to=_ksaEndIso(R.to);
  const cols='id,receipt_id,session_id,customer_name,name,category,qty,price,pay,created_at,team_name,voided_at,voided_by,void_reason,refunded_at,refunded_by,refund_reason'+(S.hasCsSeller===false?'':',sold_by_name');
  // A void or refund is read by when it was made, as the deposits kept and the price changes are (bug hunt 2026-11-10, app40-1):
  // read by the sale's date, a refund made this week of an older sale was missing, and one made later of a sale in the range
  // showed up dated outside it. A row voided is a void (its void's time), else a refund; the rest by the sale's own time.
  const salesQs=[c=>sb.from('cashier_sales').select(c).gte('voided_at',from).lt('voided_at',to),
    c=>sb.from('cashier_sales').select(c).is('voided_at',null).gte('refunded_at',from).lt('refunded_at',to),
    c=>sb.from('cashier_sales').select(c).is('voided_at',null).is('refunded_at',null).gte('created_at',from).lt('created_at',to).or('pay.eq.house,pay.eq.team,category.eq.__discount__')];
  // paged by id (bug hunt 2026-10-28): one .limit(3000) request came back with 1000 rows at most; the items are sorted below
  const salesRead=async c=>{const rr=await Promise.all(salesQs.map(q=>_pagedCap(()=>q(c),'id',false,30)));const bad=rr.find(x=>x.error);return bad?{data:null,error:bad.error,cut:false}:{data:rr.flatMap(x=>x.data||[]),error:null,cut:rr.some(x=>x.cut)};};
  let rs;try{rs=await salesRead(cols);if(rs.error&&/sold_by_name/.test(String(rs.error.message||'')))rs=await salesRead(cols.replace(',sold_by_name',''));}catch(e){rs={error:e};}
  let rd=null;if(_depOn()||(S._deps||[]).length){try{rd=await sb.from('deposits').select(DEP_COLS).gt('kept_amount',0).gte('returned_at',from).lt('returned_at',to).order('returned_at',{ascending:false}).limit(1000);}catch(e){rd={error:e};}} // kept deposits (2026-10-09)
  // Only an UPDATE is a price change (bug hunt 2026-11-11, app43-2): a deleted booking's row holds the whole old row, its price a
  // plain number, and every booking deleted (an undone add, a purged session) came out as "SAR 57.5 -> SAR 57.5".
  let ra;try{ra=await _pagedCap(()=>sb.from('audit_log').select('id,at,actor,actor_email,row_id,changed').eq('tbl','queue_entries').eq('op','UPDATE').not('changed->price','is',null).gte('at',from).lt('at',to),'id',true,30);}catch(e){ra={error:e};}
  // A refund marks every line of its receipt 'refunded', the ones given on the house too (bug hunt 2026-11-11, app43-3): nothing
  // was taken for those, nor given back (_lineCharge). Which they were is in the audit trail of the refund's update.
  // An MM Team line likewise charged the customer nothing (bug hunt 2026-12-09, app62-2): a refunded one is read the same way,
  // and a voided one keeps its pay 'team'.
  let rh=null;try{rh=await _pagedCap(()=>sb.from('audit_log').select('id,row_id').eq('tbl','cashier_sales').eq('op','UPDATE').in('changed->pay->>old',['house','team']).eq('changed->pay->>new','refunded').gte('at',from).lt('at',to),'id',true,30);}catch(e){rh=null;}
  const wasHouse=new Set(rh&&!rh.error?(rh.data||[]).map(x=>String(x.row_id)):[]);
  await _staffPeopleLoad();
  if(E.key!==key)return;
  E.busy=false;
  if(rs.error&&ra.error){E.err=_errMessage(rs.error);E.items=[];_exDraw(true);return;}
  const items=[];
  if(!rs.error){
    const byR={};
    (rs.data||[]).forEach(r=>{
      const v=(Number(r.qty)||0)*(Number(r.price)||0),seller=r.sold_by_name||'';
      if(r.voided_at||r.refunded_at){
        const kind=r.voided_at?'void':'refund',k=kind+'|'+(r.receipt_id||r.id);
        if(r.category==='__cardmeta__')return;
        const x=byR[k]||(byR[k]={type:kind,at:r.voided_at||r.refunded_at,what:[],amt:0,op:(r.voided_at?r.voided_by:r.refunded_by)||seller,reason:_moneyReasonText(r.voided_at?r.void_reason:r.refund_reason),ref:r.receipt_id||r.id,cust:r.customer_name||''});
        if(r.category!=='__discount__')x.what.push(r.name+(Number(r.qty)>1?' ×'+r.qty:''));
        if(r.pay!=='house'&&r.pay!=='team'&&!(r.refunded_at&&!r.voided_at&&wasHouse.has(String(r.id))))x.amt+=v;
        return;
      }
      if(r.category==='__discount__'){if(Number(r.qty)>0&&Number(r.price))items.push({type:'discount',at:r.created_at,what:[t('cashDiscount')],amt:-v,op:seller,reason:'',ref:r.receipt_id||r.id,cust:r.customer_name||''});return;}
      if(r.pay==='house'){const ov=_houseOver(r,seller);items.push({type:ov?'house_over':'house',at:r.created_at,what:[r.name+(Number(r.qty)>1?' ×'+r.qty:'')],amt:ov||v,op:seller,reason:'',ref:r.receipt_id||r.id,cust:r.customer_name||''});}
      else if(r.pay==='team')items.push({type:'team',at:r.created_at,what:[r.name+(Number(r.qty)>1?' ×'+r.qty:'')],amt:v,op:seller,reason:r.team_name||'',ref:r.receipt_id||r.id,cust:''});
    });
    Object.values(byR).forEach(x=>{x.amt=Math.round(x.amt*100)/100;items.push(x);});
  }
  // An item given away on a rider's booking is kept with the booking, not with the sales: one over the limit is listed too.
  getQueue().forEach(e=>entryPurchases(e).forEach(l=>{const ov=l&&l.at>=from&&l.at<to?_houseOver(l):0;
    if(ov)items.push({type:'house_over',at:l.at,what:[l.name+(Number(l.qty)>1?' ×'+l.qty:'')],amt:ov,op:'',reason:'',ref:e.id,booking:true,cust:e.name||''});}));
  if(!ra.error)(ra.data||[]).forEach(r=>{
    // A price of null is the booking's default (price ?? DEFAULT_PRICE everywhere): read as 0, a change from it showed
    // "SAR 0 →" with the whole new price as the amount, and one to 0 was never an on-the-house ride (bug hunt 2026-11-10, app40-7)
    const c=(r.changed||{}).price,num=v=>v==null||v===''?DEFAULT_PRICE:Number(v);
    if(!c||typeof c!=='object'||!('new' in c))return; // not an {old,new} change (app43-2)
    const o=num(c.old),n=num(c.new);
    if(!Number.isFinite(n))return;
    const e=_qGet(r.row_id);
    items.push({type:n===0&&o>0?'house_ride':'price',at:r.at,what:[`${e?'#'+e.queueNum+' '+e.name:String(r.row_id).slice(0,8)}: ${Number.isFinite(o)?_money(o,_NOISO):'—'} → ${_money(n,_NOISO)}`],amt:Math.round(((Number.isFinite(o)?o:0)-n)*100)/100,op:_auWho(r),reason:'',ref:r.row_id,booking:true,cust:e?e.name:''});
  });
  if(rd&&!rd.error)(rd.data||[]).forEach(d=>items.push({type:'dep_kept',at:d.returned_at,what:[`${t('depWord')} ${_money(d.amount,_NOISO)} · ${_depMethodName(d.method)}`],amt:Number(d.kept_amount)||0,op:d.returned_by_name||'',reason:d.kept_reason||'',ref:d.booking_id,booking:!!_qGet(d.booking_id),cust:d.customer_name||''}));
  items.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  E.items=items;E.partial=!!(rs.error||ra.error);E.cut=!!(rs.cut||ra.cut);
  _exDraw(true);
}
const EX_TYPES=[['void','cashVoid'],['refund','cashRefunds'],['discount','cashDiscount'],['house','onTheHouseLabel'],['house_over','exHouseOver'],['team','payTeam'],['price','exPrice'],['house_ride','exHouseRide'],['dep_kept','exDepKept']];
// the flagged kind shows where a manager limit is set, or where the list holds one
function _exTypes(l){const on=_mgrNeeded({kind:'house',amount:Infinity})||(l||[]).some(i=>i.type==='house_over');return EX_TYPES.filter(x=>on||x[0]!=='house_over');}
function _exTypeName(k){const x=EX_TYPES.find(y=>y[0]===k);return x?t(x[1]):k;}
function _exShown(){const E=_exS();return(E.items||[]).filter(i=>!E.op||(i.op||'—')===E.op);}
function _exMore(){_capMore('ex',500);_exDraw(true);}
function _exDraw(noLoad){
  const h=document.getElementById('mny-host');if(!h)return;
  const E=_exS();
  if(!noLoad&&(E.items==null||E.key!==E.from+'~'+E.to)&&!E.busy){_exLoad();return;}
  const ops=[...new Set((E.items||[]).map(i=>i.op||'—'))].sort();
  if(E.op&&E.items&&!E.busy&&!ops.includes(E.op))E.op=''; // an operator the new dates do not have: the box read All while the list stayed filtered to nobody
  const list=_exShown();if(E.items&&!E.busy&&!E.err)_rpRun('exc',()=>_exPrint());
  const sum={};EX_TYPES.forEach(([k])=>sum[k]={n:0,amt:0});
  list.forEach(i=>{const s=sum[i.type];if(s){s.n++;s.amt+=i.amt;}});
  const byOp={};list.forEach(i=>{const o=i.op||'—';const x=byOp[o]||(byOp[o]={n:0,amt:0,types:{}});x.n++;x.amt+=i.amt;x.types[i.type]=(x.types[i.type]||0)+1;});
  const r2=n=>Math.round(n*100)/100;
  h.innerHTML=`<div class="mny-wrap">
    <div class="mny-h"><h3 class="mny-h3">${t('exTitle')}</h3><span class="mny-note">${t('exSub')}</span></div>
    <div class="mny-filters">
      ${_fPanel('mnyex',`${_rngFields('_exS','_exLoad')}
      <label class="mny-fld"><span>${t('exOperator')}</span><select class="filter-select" aria-label="${esc(t('exOperator'))}" data-on-change="${_on("_on_ex_op",_EV,_EL)}"><option value="">${t('filterAll')}</option>${ops.map(o=>`<option value="${esc(o)}"${E.op===o?' selected':''}>${esc(o)}</option>`).join('')}</select></label>`,'',[..._fS(()=>_exS(),'op'),_mnyRngSpec('_exS',6)],()=>_exDraw())}
      ${isAdmin()?`<button type="button" class="btn-secondary" data-on-click="${_on("_exPrint")}">${_artIcon('print',12)} ${t('repPrintNow')}</button>`:''}
      <button type="button" class="btn-secondary" data-on-click="${_on("_exCsv")}">${_artIcon('download',12)} ${t('logsExportBtn')}</button>
    </div>
    ${E.busy?_ldg(list.length):''}
    ${E.err?_loadErr(esc(E.err),_on('_exLoad')):''}
    <div class="mny-tiles">${_exTypes(list).map(([k,l])=>`<div class="mny-tile"><div class="mny-tile-v">${sum[k].n}</div><div class="mny-tile-l">${t(l)}</div><div class="mny-tile-s">${_money(r2(sum[k].amt))}</div></div>`).join('')}</div>
    ${list.length?`<h4 class="mny-h4">${t('exByOp')}</h4>
    <div class="mny-tw"><table class="t-cards mny-t"><thead><tr><th>${t('exOperator')}</th>${_exTypes(list).map(([k,l])=>`<th>${t(l)}</th>`).join('')}<th>${t('repTotal')}</th></tr></thead><tbody>
      ${Object.entries(byOp).sort((a,b)=>b[1].amt-a[1].amt).map(([o,x])=>`<tr><td><bdi>${esc(o)}</bdi></td>${_exTypes(list).map(([k])=>`<td>${x.types[k]||''}</td>`).join('')}<td>${_money(r2(x.amt))}</td></tr>`).join('')}
    </tbody></table></div>
    <h4 class="mny-h4">${t('exDetails')}</h4>
    <div class="mny-tw"><table class="t-cards mny-t"><thead><tr><th>${t('colDate')}</th><th>${t('exType')}</th><th>${t('exWhat')}</th><th>${t('logColAmount')}</th><th>${t('exOperator')}</th><th>${t('exReason')}</th></tr></thead><tbody>
      ${list.slice(0,_capN('ex',500)).map(i=>`<tr><td>${esc(_auWhen(i.at))}</td><td>${esc(_exTypeName(i.type))}</td><td>${i.booking?`<button type="button" class="mny-link" data-on-click="${_on("_logOpen","booking",String(i.ref))}">${esc(i.what.join(', '))}</button>`:esc(i.what.join(', '))}${i.cust?` <span class="mny-mut">· <bdi>${esc(i.cust)}</bdi></span>`:''}</td><td>${_money(i.amt)}</td><td><bdi>${esc(i.op||'—')}</bdi></td><td>${esc(i.reason||'')}</td></tr>`).join('')}
    </tbody></table></div>${_nOfM(Math.min(list.length,_capN('ex',500)),list.length,_on('_exMore'),500)}`:(!E.busy&&!E.err?`<div class="mny-empty">${t('exNone')}</div>`:'')}
    ${E.partial?`<div class="mny-note">${t('auNoDb')}</div>`:''}${E.cut?`<div class="mny-note">${t('bh28ReadCut')}</div>`:''}
  </div>`;
}
function _exCsv(){
  const list=_exShown();if(!list.length){toast(t('exNone'),'warning');return;}
  const rows=[[t('colDate'),t('exType'),t('exWhat'),t('logColAmount'),t('exOperator'),t('exReason'),t('auRecord')]];
  list.forEach(i=>rows.push([_fmtD(new Date(i.at),{timeZone:KSA_TZ,hour12:false},'en-GB'),_exTypeName(i.type),i.what.join(', ')+(i.cust?' ('+i.cust+')':''),i.amt,i.op||'',i.reason||'',i.ref||'']));
  const R=_rngOrd(_exS());_downloadCsv(`exceptions_${R.from}_${R.to}.csv`,rows,t('exTitle'));
}
function _exPrint(){
  const E=_exS(),R=_rngOrd(E),list=_exShown();
  const sum={};EX_TYPES.forEach(([k])=>sum[k]={n:0,amt:0});list.forEach(i=>{const s=sum[i.type];if(s){s.n++;s.amt+=i.amt;}});
  const body=`<div class="totals">${_exTypes(list).map(([k,l])=>`<div class="total-item"><span class="total-num">${sum[k].n} · ${_rpSar(sum[k].amt)}</span><span class="total-lbl">${t(l)}</span></div>`).join('')}</div>
    <table><thead><tr><th>${t('colDate')}</th><th>${t('exType')}</th><th>${t('exWhat')}</th><th>${t('logColAmount')}</th><th>${t('exOperator')}</th><th>${t('exReason')}</th></tr></thead>
    <tbody>${list.map(i=>`<tr><td>${esc(_auWhen(i.at))}</td><td>${esc(_exTypeName(i.type))}</td><td>${esc(i.what.join(', '))}${i.cust?' · <bdi>'+esc(i.cust)+'</bdi>':''}</td><td>${_rpAmt(i.amt)}</td><td><bdi>${esc(i.op||'—')}</bdi></td><td>${esc(i.reason||'')}</td></tr>`).join('')||`<tr><td colspan="6" class="rp-empty">—</td></tr>`}</tbody></table>`;
  _openReport(_reportShell({rid:'exc',kind:t('exTitle'),title:t('exTitle'),subtitle:`${R.from} → ${R.to}${E.op?' · '+esc(E.op):''}`,body}));
  logAction(`${t('exTitle')}: ${R.from} → ${R.to}`);
}

// ── M4: the till ──────────────────────────────────────────────────────────────────────────────────
// A till belongs to one ride night (its session, the day's other rides counted in as the close-out
// does) or to a shop day (no ride: session_id null). Open with a float, count during the shift,
// close with the cash counted and the card terminal's total: the expected figures are worked out
// here from the day's takings, stored with the count, and the difference is the over/short.
// recordDrawerCount keeps its name (the Sales tab's button, the end-of-night summary): it opens the
// till of the ride on screen. With no till tables yet it records the count in the action log, as before.
function _tillCtx(sid){
  let ctx=sid||S._ctSession||'';
  if(!ctx||ctx==='all'){const cur=_currentSessId();ctx=cur&&cur!=='all'?cur:SHOP_CTX;}
  if(ctx===SHOP_CTX)return{shop:true,sid:null,day:todayStr(),label:t('tillShopCtx')};
  const s=_sessDisp(ctx);
  if(!s)return{shop:true,sid:null,day:todayStr(),label:t('tillShopCtx')};
  return{shop:false,sid:s.id,day:s.session_date||s.id,sess:s,label:`${dayLabel(s.day)} ${shortDate(s.session_date||s.id)}`};
}
// What the day took: cash and card (rentals and add-ons by their payment, the desk's purchases on
// bookings by the method recorded, the cashier's receipts by their card line). The old drawer count's sum,
// with card. Expected cash leaves out paid rows with no method recorded (unk): nobody knows they are in the
// drawer (the staff review, 2026-10-28, S10-money-01).
function _tillTake(c){
  const r2=n=>Math.round(n*100)/100;
  if(c.shop){const x=_salesCC(_shopSales(c.day)),w=_cwTill(c);return{cash:r2(x.cash+w.cash),card:r2(x.card+w.card),dep:0,unk:0,walCash:w.cash,walCard:w.card};}
  const daySessions=allSessions().filter(s=>(s.session_date||s.id)===c.day);
  const sessIds=new Set(daySessions.map(s=>s.id));
  const rentPaid=getQueue().filter(e=>sessIds.has(e.sessionId)&&e.paid&&e.status!=='cancelled'&&e.status!=='removed'&&!_paidToOrg(e));
  const rs=_mnySum(rentPaid),pu=_mnyPurch(_cashLinesOf(sessIds));
  let coCash=0,coCard=0;daySessions.forEach(x=>{const cc=_cashCardCash(x.id);coCash+=cc.cash;coCard+=cc.card;});
  const w=_cwTill(c,sessIds);
  return{cash:r2(rs.cash+coCash+pu.cash+w.cash),card:r2(rs.card+coCard+pu.card+w.card),unk:rs.unknown,dep:_tillDep(c,sessIds),walCash:w.cash,walCard:w.card};
}
// What wallets moved through this drawer on its day (2026-11-02): money added or taken out at this ride (at no ride:
// the shop's drawer), by card or cash; and a refund into a wallet, whose money was taken in this drawer and is still
// in it although its booking or receipt no longer counts. A ride's till takes its rides' moves whatever the hour, as
// it takes their rentals and purchases (bug hunt 2026-11-18, app46-3: one made after midnight was in no till); the
// shop's takes its day's, a refund on the day its receipt was sold (the move's receipt_id, once staff_wallet_moves
// gives it; until then the day it was made).
function _cwTill(c,ids){
  let cash=0,card=0;const rcDay=new Map();
  if(c.shop)(S.cashSales||[]).forEach(x=>{const k=x.receipt_id||x.id;if(!rcDay.has(k))rcDay.set(k,_ksaDay(x.created_at));});
  (S._cwMoves||[]).forEach(m=>{
    if(c.shop?(m.session_id||((m.kind==='refund'&&m.receipt_id&&rcDay.get(m.receipt_id))||_ksaDay(m.created_at))!==c.day):!(ids&&ids.has(m.session_id)))return;
    const a=Number(m.amount)||0;
    if(m.kind==='refund'){if(!m.method)return;const k=Number(m.card_part)||0;card+=k;cash+=a-k;}
    else if(m.method==='card')card+=a;else if(m.method==='cash')cash+=a;
  });
  return{cash:Math.round(cash*100)/100,card:Math.round(card*100)/100};
}
// Cash deposits in the drawer (2026-10-09): not takings, but the drawer holds them - a held one whole,
// a returned one only the part kept.
function _tillDep(c,ids,list){
  if(c.shop)return 0;
  return Math.round((list||S._deps||[]).filter(d=>d.method==='cash'&&(ids.has(d.session_id)||String(d.day||'')===c.day)).reduce((n,d)=>n+(d.returned_at?Number(d.kept_amount)||0:Number(d.amount)||0),0)*100)/100;
}
