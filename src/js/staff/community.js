// Several accounts at once, from the Accounts list's Select mode (2026-10-07). The dialog starts
// with nothing ticked; what is ticked is ADDED to what each rider is already asked, so one bulk
// ask never wipes another desk's request. Withdraw clears every selected account's request.
function showFlagBulkModal(){
  const ids=[...(S.amSel||[])].filter(id=>(S.customers||[]).some(x=>String(x.id)===String(id)));if(!ids.length)return;
  const had=ids.some(id=>_flagFieldsOf((S.customers||[]).find(x=>String(x.id)===String(id))).length);
  S._flag={id:null,bulk:ids,sel:new Set(),had,busy:false};
  _renderFlagModal();
}
// ── Community > Flagged: every request to correct an account, and what came of it ─────────
// customer_flags keeps each request; a flag used to vanish from customers.fix_fields the moment
// it was answered, leaving nothing to review. One row per request, newest first: what was
// asked, pending / replied / withdrawn, and each answer as before -> after. A reply staff find
// unacceptable is asked again from here, which opens the usual dialog with the same fields.
// The list is read once and then kept, so it has to know when it is out of date: a rider
// answering, or another desk flagging someone, changes customers.fix_fields (which reaches this
// device on the staff-ref broadcast), and _flagsSig notices. It is also re-read after a minute.
// A failed read no longer poses as an empty list for the rest of the shift: the list in hand
// stays, and with none in hand the tab says so and offers Retry.
function _flagsSig(){return (S.customers||[]).map(c=>c&&Array.isArray(c.fix_fields)&&c.fix_fields.length?c.id+':'+c.fix_fields.join(','):'').filter(Boolean).join('|');}
// Since 2026-12-17 (people round, item 8) only the columns drawn are read, and after the first whole read only the requests
// made or answered since the last one (a two-minute overlap, a row is kept once by its id); the whole list again every
// fifteen minutes, which also brings a merge's moves. A read that changed nothing paints nothing.
const FLG_COLS='id,customer_id,fields,status,flagged_by,flagged_at,answered_at,changes';
function _flagsMarkOf(rows){let m=0;rows.forEach(r=>{const a=Math.max(Date.parse(r&&r.flagged_at||'')||0,Date.parse(r&&r.answered_at||'')||0);if(a>m)m=a;});return m;}
async function _loadFlags(){
  if(S._flagsBusy)return;S._flagsBusy=true;
  const sig=_flagsSig(),have=Array.isArray(S._flags)?S._flags:null,part=!!have&&!!S._flagsMark&&sig===S._flagsSig&&Date.now()-(S._flagsFullAt||0)<9e5; // an account's asked fields moved (a part answer, a field added to a pending request): neither date moves, so the whole list is read
  let moved=false;
  try{
    const since=part?new Date(S._flagsMark-12e4).toISOString():'';
    const{data,error}=await _pagedAll(()=>{const q=sb.from('customer_flags').select(FLG_COLS);return(part?q.or(`flagged_at.gt.${since},answered_at.gt.${since}`):q).order('flagged_at',{ascending:false}).order('id');}); // every request, page by page: a thousand newest dropped the oldest pending ones (2026-10-05)
    if(error)S._flagsErr=true;
    else{
      const got=data||[];
      if(part){
        const by=new Map(have.map(r=>[String(r.id),r]));
        got.forEach(r=>{const o=by.get(String(r.id));if(!o||JSON.stringify(o)!==JSON.stringify(r)){by.set(String(r.id),r);moved=true;}});
        if(moved)S._flags=[...by.values()].sort((x,y)=>String(y.flagged_at||'').localeCompare(String(x.flagged_at||''))||String(x.id).localeCompare(String(y.id)));
      }else{moved=!have||JSON.stringify(have)!==JSON.stringify(got);if(moved)S._flags=got;S._flagsFullAt=Date.now();}
      S._flagsMark=Math.max(S._flagsMark||0,_flagsMarkOf(got));
      if(S._flagsErr)moved=true;S._flagsErr=false;S._flagsSig=sig;
    }
  }catch(e){S._flagsErr=true;}
  finally{S._flagsBusy=false;S._flagsAt=Date.now();}
  if((moved||S._flagsErr)&&(_pplOn('flagged')||_pplOn('overview')||_pplOn('summary')))renderCommunity(); // both overviews count the requests waiting (and the Summary, s10)
}
function _flagsRetry(){S._flagsErr=false;S._flagsAt=0;S._flagsFullAt=0;renderCommunity();}
function _flagsMore(){_capMore('flg',FLG_PAGE);renderCommunity();}
const FLG_PAGE=40; // Flagged draws 40 requests, then 40 more at a time
function _flagShow(k,v){
  if(v==null||v==='')return'<span class="cmy-c-muted">—</span>';
  if(k==='photo')return /^https:\/\//.test(String(v))?`<img src="${esc(v)}" alt="" loading="lazy" class="cmy-flg-img">`:'—';
  if(k==='cake'&&v.choice==='pic'&&/^https:\/\//.test(String(v.pic||'')))return `<img src="${esc(v.pic)}" alt="" loading="lazy" class="cmy-flg-img">`;
  return `<bdi>${esc(_flagVal({[k]:v},k)||(typeof v==='object'?'—':String(v)))}</bdi>`;
}
function _flagRow(r,spOn){
  const c=_custById(r.customer_id)||{};
  const st=r.status==='answered'?{l:t('flgAnswered'),col:'var(--green)'}:r.status==='withdrawn'?{l:t('flgWithdrawn'),col:'var(--muted)'}:{l:t('flgPending'),col:'var(--orange)'};
  const ch=r.changes||{};
  const done=Object.keys(ch);
  const waiting=(r.fields||[]).filter(k=>!ch[k]);
  const when=[t('flgFlaggedOn').replace('{0}',esc(fmtStamp(r.flagged_at)))+(r.flagged_by?' · '+t('flgBy').replace('{0}',esc(r.flagged_by)):'')];
  if(r.answered_at)when.push((r.status==='withdrawn'?t('flgWithdrawnOn'):t('flgRepliedOn')).replace('{0}',esc(fmtStamp(r.answered_at))));
  const contact=[c.email,c.phone].filter(Boolean).map(v=>'<bdi>'+esc(v)+'</bdi>').join(' <span class="cmy-sep">·</span> ');
  return `<div class="flg-row cmy-flg-row" data-flag-id="${esc(r.id)}" data-status="${esc(r.status)}">
    <div class="cmy-flg-head">
      <div class="cmy-f1m0">
        <div class="cmy-flg-name">${c.id?_pbBox('fl',c.id,c.name):''}${esc(c.name||'—')}</div>
        ${contact?`<div class="cmy-flg-contact">${contact}</div>`:''}
      </div>
      <span class="flg-status cmy-flg-st" data-cssv="${_cssv({'--cmy-st':st.col})}"><span class="cmy-flg-dot"></span>${st.l}</span>
    </div>
    <div class="flg-asked cmy-flg-asked">${esc(t('fixPendingLine').replace('{0}',(r.fields||[]).map(_fixLabel).join(', ')))}</div>
    <div class="cmy-flg-when">${when.join(' · ')}</div>
    ${spOn?_spLine(r.customer_id):''}
    ${done.length?`<div class="flg-changes cmy-flg-changes">
      <div class="cmy-flg-chh">${t('flgChanged')}</div>
      ${done.map(k=>`<div class="flg-change cmy-flg-change" data-field="${esc(k)}">
        <span class="cmy-flg-field">${esc(_fixLabel(k))}</span>
        <span class="flg-before cmy-flg-before">${_flagShow(k,ch[k]&&ch[k].before)}</span>
        <span aria-hidden="true" class="cmy-c-muted">→</span>
        <span class="flg-after cmy-b700">${_flagShow(k,ch[k]&&ch[k].after)}</span>
      </div>`).join('')}
    </div>`:''}
    ${r.status==='pending'&&waiting.length?`<div class="flg-waiting cmy-flg-waiting">${esc(t('flgWaitingFor').replace('{0}',waiting.map(_fixLabel).join(', ')))}</div>`:''}
    ${r.status!=='pending'&&c.id?`<div class="cmy-mt8"><button type="button" class="btn-sm btn-secondary flg-again" data-on-click="${_on("showFlagFieldsModal",c.id,r.fields||[])}">${t('flgFlagAgain')}</button></div>`:''}
  </div>`;
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__commFlagged_1(event,el,a0){S._flagFilter=a0;if(S._cap)delete S._cap.flg;renderCommunity()}
function _flagSet(k,v){S[k]=v;renderCommunity();}
function _commFlagged(){
  if(!S._flags){
    if(S._flagsErr&&!S._flagsBusy)return _loadErr(t('flgLoadErr'),_on("_flagsRetry"),{btnCls:'flg-retry'});
    _loadFlags();return skeletonList();
  }
  // Re-read in the background when a rider's request changed or the list is a minute old; the
  // list on screen stays until the new one lands. Never twice within 3 s, so a read that keeps
  // failing cannot turn every repaint into another request.
  const _age=Date.now()-(S._flagsAt||0);
  if(!S._flagsBusy&&_age>3000&&(_age>60000||_flagsSig()!==S._flagsSig))_loadFlags();
  const f=S._flagFilter||'pending'; // the requests still waiting lead (people round 2026-12-17)
  const sc=_amScope(),all=sc==='all'?S._flags:S._flags.filter(r=>_hasTagNow(r.customer_id,TAG_COMMUNITY)===(sc==='members')); // People's scope, as on Accounts
  const n=k=>k==='all'?all.length:all.filter(r=>r.status===k).length;
  const pill=(k,label)=>`<button type="button" class="filter-pill${f===k?' active':''}" aria-pressed="${(f===k)?'true':'false'}" data-on-click="${_on("_on__commFlagged_1",_EV,_EL,k)}">${label}${_cnt(n(k))}</button>`;
  // Money spent (2026-10-07): the account's, as a filter and a sort behind the Filter button.
  const list=all.filter(r=>(f==='all'||r.status===f)&&(!S._flagSpent||_spIn(S._flagSpent,_spentOf(r.customer_id))));
  // Replied: the latest reply first (the owner, 2026-09-29), so an old request answered today is at
  // the top. The other lists keep the newest request first, as read; a tie keeps that order too.
  if(S._flagSort==='spentHi'||S._flagSort==='spentLo'){const m=_spentMap(),d=S._flagSort==='spentHi'?-1:1;list.sort((a,b)=>((m.get(a.customer_id)||0)-(m.get(b.customer_id)||0))*d);}
  else if(f==='answered'){const at=r=>Date.parse(r.answered_at||'')||0;list.sort((a,b)=>at(b)-at(a));}
  const spOn=!!S._flagSpent||/^spent/.test(S._flagSort||'');
  const cap=_capN('flg',FLG_PAGE),rows=list.slice(0,cap).map(r=>_flagRow(r,spOn)).join('');
  return`<div class="form-section cmy-mt0">
    <h2 class="form-title">${t('commTabFlagged')}</h2>
    ${listToolbar({key:'flg',cls:'cmy-mb8',pills:`${pill('all',t('filterAll'))}${pill('pending',t('flgPending'))}${pill('answered',t('flgAnswered'))}${pill('withdrawn',t('flgWithdrawn'))}`,
      f:[_fField(t('sortBy'),`<select class="filter-select flg-sort" aria-label="${esc(t('sortBy'))}" data-on-change="${_on("_flagSet","_flagSort",_P("value"))}">${[['',t('apSortSuggested')],['spentHi',t('spMost')],['spentLo',t('spLeast')]].map(([v,l])=>`<option value="${v}"${(S._flagSort||'')===v?' selected':''}>${l}</option>`).join('')}</select>`)+_fField(t('spLbl'),_spSel(S._flagSpent||'',_on("_flagSet","_flagSpent",_P("value")))),'',_fS(S,'_flagSpent')],extra:_pbBar('fl',list.map(r=>r.customer_id),'_flgCsv')})}
    <div class="flg-list">${rows||_emptyState(t('flgEmpty'))}</div>${_nOfM(Math.min(list.length,cap),list.length,_on('_flagsMore'),FLG_PAGE)}
  </div>`;
}
