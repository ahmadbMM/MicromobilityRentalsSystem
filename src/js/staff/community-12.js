function _bdrRow(id){return(S._bdrRows||[]).find(r=>String(r.id)===String(id))||null;}
function _bdrPut(id,o){S._bdrRows=(S._bdrRows||[]).map(r=>String(r.id)===String(id)?{...r,...o}:r);}
function _bdrNoteOf(id){return String((S._bdrNote||{})[id]||'').trim().slice(0,140)||null;}
function _bdrNoteIn(id,el){(S._bdrNote=S._bdrNote||{})[id]=el.value;}
// The section's view: status pill, search, badge, proof, order, how many rows are drawn.
function _bdrV(){return S._bdrV||(S._bdrV={f:'pending',q:'',badge:'',pf:'',sort:'new',n:40});}
function _bdrStSet(k,v){const W=_bdrV();W[k]=String(v||'');W.n=40;renderBadgeRequests();}
function _bdrQ(v){const W=_bdrV();W.q=String(v||'');W.n=40;_bdrListPaint();}
function _bdrMore(){_bdrV().n+=40;_bdrListPaint();}
function _bdrRepaint(){_bdrTabLabelSync();if(S.view==='staff'&&S.staffTab==='badgereq')renderBadgeRequests();}
function _bdrLvl(b){const l=b&&b.system&&BDG_LADDER_OF.get(b.slug);return l?' · '+t('bdLevelOf').replace('{0}',l[1]+1).replace('{1}',l[0].length):'';}
function _bdrHay(r){const b=_bdgById(r.badge_id),c=_custById(r.customer_id);return[c&&c.name,c&&c.phone,c&&c.email,b&&_bdgName(b),r.comment,r.reply,r.decided_by].filter(Boolean).join(' ').toLowerCase();}
function _bdrShown(){
  const W=_bdrV(),P=_sqOf(W.q),ws=(P?P.q:W.q).trim().toLowerCase().split(/\s+/).filter(Boolean); // tag:, phone:, email: through the account (s10b)
  const L=(S._bdrRows||[]).filter(r=>(!P||P.r({cid:r.customer_id,st:r.status}))&&(W.f==='all'?!r.hidden_at:_bdrSt(r)===W.f)&&(!W.badge||String(r.badge_id)===W.badge)&&(!W.pf||(W.pf==='yes')===!!r.proof_kind)
    &&(!ws.length||(h=>_sxHit(h,ws))(_bdrHay(r))));
  return W.sort==='old'?L.reverse():L; // they come newest first
}
function _bdrListHtml(){
  const W=_bdrV(),L=_bdrShown(),filt=!!(W.q.trim()||W.badge||W.pf);
  if(!L.length)return`<div class="am-meta bdr-st-none">${t(filt?'bdrStNoMatch':W.f==='pending'?'bdrStNone':'bdrStNoneHere')}</div>`;
  return`<div class="am-meta bdr-st-count">${esc(t('bdrStShown').replace('{0}',Math.min(W.n,L.length)).replace('{1}',L.length))}</div>
    <div class="bdr-st-list">${L.slice(0,W.n).map(_bdrStRow).join('')}</div>
    ${_nOfM(Math.min(W.n,L.length),L.length,_on('_bdrMore'),40,'bdr-st-more')}`;
}
function _bdrListPaint(){const h=document.getElementById('bdr-list');if(h)h.innerHTML=_bdrListHtml();else renderBadgeRequests();}
function renderBadgeRequests(){
  const el=document.getElementById('tab-badgereq');if(!el)return;
  _bdrLoad();_bdgLoad(); // the badges and who holds them: Give, and "Already holds this badge"
  const W=_bdrV(),rows=S._bdrRows;
  const a=document.activeElement,fid=a&&a.id&&el.contains(a)&&/^(bdr-q|bdr-n-\d+)$/.test(a.id)?a.id:'',pos=fid?[a.selectionStart,a.selectionEnd]:null; // a search or a note in use
  const head=`${_secHead(t('bdrStTitle'))}${_pplDeskHead('badgereq')}`;
  let body;
  if(S._bdrGone)body=_emptyState(t('bdrStNoDb'));
  else if(!rows)body=S._bdrErr?_loadErr(t('errConnection'),_on("_bdrLoad",true)):skeletonList();
  // Each row is drawn from its badge (bug hunt 2026-11-11, app45-2): without the badges the list said "Showing 5 of 5" over no rows
  else if(rows.length&&!_bdgOk()&&(S._bdgBusy||S._bdgErr))body=S._bdgErr&&!S._bdgBusy?_loadErr(t('errConnection'),_on("_bdgLoad",true)):skeletonList();
  else{
    const n=k=>rows.filter(r=>k==='all'?!r.hidden_at:_bdrSt(r)===k).length;
    const pill=(k,label)=>`<button type="button" class="filter-pill${W.f===k?' active':''}" aria-pressed="${W.f===k}" data-on-click="${_on("_bdrStSet","f",k)}">${label}${_cnt(n(k))}</button>`;
    const bs=[...new Set(rows.map(r=>r.badge_id))].map(_bdgById).filter(Boolean).sort((x,y)=>_bdgName(x).localeCompare(_bdgName(y))||(x.sort||0)-(y.sort||0));
    const opt=(v,label,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(label)}</option>`;
    const main=_fField(t('bdrBadge'),`<select aria-label="${esc(t('bdrBadge'))}" data-on-change="${_on("_bdrStSet","badge",_P("value"))}">${opt('',t('filterAll'),!W.badge)}${bs.map(b=>opt(String(b.id),_bdgName(b)+_bdrLvl(b),String(b.id)===W.badge)).join('')}</select>`)
      +_fField(t('bdrStProofT'),`<select aria-label="${esc(t('bdrStProofT'))}" data-on-change="${_on("_bdrStSet","pf",_P("value"))}">${opt('',t('filterAll'),!W.pf)}${opt('yes',t('bdrStWithPf'),W.pf==='yes')}${opt('no',t('bdrStNoProof'),W.pf==='no')}</select>`)
      +_fField(t('sortBy'),`<select class="bdr-sort" aria-label="${esc(t('sortBy'))}" data-on-change="${_on("_bdrStSet","sort",_P("value"))}">${opt('new',t('caSortNew'),W.sort!=='old')}${opt('old',t('caSortOld'),W.sort==='old')}</select>`);
    body=`<div class="filter-bar">${listToolbar({key:'bdr',q:{v:W.q,fn:_on("_bdrQ",_P("value")),ph:t('bdrStSearch')},
        pills:pill('pending',t('bdrStFWait'))+pill('given',t('bdrStFGiven'))+pill('declined',t('bdrStFNo'))+pill('all',t('filterAll'))+pill('hidden',t('apHidden')),
        f:[main,'',_fS(W,'badge pf')],csv:_on("_bdrCsv"),
        sel:{ids:_bdrShown().filter(r=>_bdrSt(r)==='pending').map(r=>r.id),acts:(n,ids)=>`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_bdrBulk",ids,'given')}">${esc(_tnk('bdrBulkGive',n).replace('{0}',n))}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_bdrBulk",ids,'declined')}">${esc(_tnk('bdrBulkNo',n).replace('{0}',n))}</button>`}})}</div>
      <div id="bdr-list">${_bdrListHtml()}</div>`;
  }
  el.innerHTML=`${head}<div class="form-section ws-mt0">${body}</div>`;
  const f=fid&&document.getElementById(fid);if(f){try{f.focus({preventScroll:true});if(pos!=null)f.setSelectionRange(pos[0],pos[1]);}catch(_){}}
}
// What the badge asked for is (the user, 2026-11-13: "on badge requests show me the description of every badge requested"):
// its how-to line, and for an app badge the line on what it means, as the rider's pop-up has them.
function _bdrDescHtml(b){return[_bdgDesc(b),_bdgAbout(b)].filter(Boolean).map(s=>`<span class="am-meta bdr-desc"><bdi>${esc(s)}</bdi></span>`).join('');}
// Whether the rider holds the badge asked for. Race Ready counts the profile photo, which the staff copy does not hold
// (_bdgStaffRow counts it as there): for that one only a row given counts, or a request from a rider with no photo was
// closed as given with no badge written (full review 2026-12-22, app69-3).
function _bdrHeld(b,c){
  if(!b||!c)return false;
  if(b.slug==='complete_profile'&&c.photo===undefined)return(S.custBadges||[]).some(x=>x.badge_id===b.id&&x.customer_id===c.id);
  return _bdgAllHolders(b).has(c.id);
}
function _bdrStRow(r){
  const b=_bdgById(r.badge_id),c=_custById(r.customer_id),p=r.status==='pending',hd=!!r.hidden_at;if(!b)return'';
  const held=p&&_bdrHeld(b,c),sure=S._bdgSure==='bdr|'+r.id;
  const when=p?t('bdrStAsked').replace('{0}',_bdgDay(r.created_at)):t(r.status==='given'?'bdgGivenLine':'bdrStDeclinedLine').replace('{0}',_bdgDay(r.decided_at)).replace('{1}',r.decided_by||'—');
  const pf=!r.proof_kind?`<span class="am-meta bdr-nopf">${t('bdrStNoProof')}</span>`
    :p?`<button type="button" class="btn-sm btn-secondary bdr-pfb" data-on-click="${_on("_bdrProof",r.id)}">${_cuIc(r.proof_kind==='pdf'?'doc':'eye',14)}<span>${t(r.proof_kind==='pdf'?'bdrStPdf':'bdrStPic')}</span></button>`
    :`<span class="am-meta bdr-nopf">${t('bdrStPfGone')}</span>`; // deleted with the answer
  const hide=`<button type="button" class="btn-sm btn-secondary bdr-hide" data-on-click="${_on("_bdrHide",r.id,!hd)}">${t(hd?'apUnhideBtn':'apHideBtn')}</button>`;
  return`<div class="bdr-row${p?'':' done'}${hd?' bdr-hidden':''}" data-req="${esc(String(r.id))}">
    <div class="bdg-item">${p&&!hd?_lsBox('bdr',r.id,_bdgName(b)+' '+((c&&c.name)||'')):''}${_bdgMedal(b.icon,_bdgCol(b))}<div class="bdg-txt">
      <b>${esc(_bdgName(b)+_bdrLvl(b))}</b>
      ${_bdrDescHtml(b)}
      <span class="am-meta">${c?`<button type="button" class="bdr-who" data-on-click="${_on("openAccountHistory",c.id)}">${esc(c.name||'—')}</button>`:'—'} · ${p?esc(when):`<span class="bdr-chip bdr-${r.status==='given'?'given':'declined'}">${esc(when)}</span>`}</span>
      ${r.comment?`<span class="bdr-cmt"><bdi>${esc(r.comment)}</bdi></span>`:''}
      ${!p&&r.reply?`<span class="am-meta">${t('bdgNoteLabel')}: <bdi>${esc(r.reply)}</bdi></span>`:''}
      ${held?`<span class="am-meta bdr-held">${t('bdrStHolds')}</span>`:''}
      ${hd?`<span class="am-meta bdr-hid">${t('apHiddenOn').replace('{0}',esc(fmtStamp(r.hidden_at)))+(r.hidden_by?' · '+t('flgBy').replace('{0}',esc(r.hidden_by)):'')}</span>`:''}
    </div>
    <div class="bdr-side">${pf}${p?'':hide}</div></div>
    ${p?`<div class="bdr-dec">
      <div class="form-group"><label for="bdr-n-${esc(String(r.id))}">${t('bdgNoteLabel')} <span class="label-hint">(${t('optionalLabel')})</span></label><input id="bdr-n-${esc(String(r.id))}" type="text" maxlength="140" value="${esc((S._bdrNote||{})[r.id]||'')}" placeholder="${esc(t('bdrStNotePh'))}" data-on-input="${_on("_bdrNoteIn",r.id,_EL)}"></div>
      <div class="bdr-acts">${_bdgCanGive(b)?`<button type="button" class="btn-sm btn-primary" title="${esc(t('bdrStSub'))}" data-on-click="${_on("_bdrGive",r.id)}">${t(held?'bdrStClose':'bdgGiveBtn')}</button>`:''}<button type="button" class="btn-sm ${sure?'btn-red':'btn-secondary'}" title="${esc(t('bdrStSub'))}" data-on-click="${_on("_bdrDecline",r.id)}">${t(sure?'bdrStDeclineSure':'bdrStDecline')}</button>${_appCustBtn(c&&c.id)}${hide}</div>
    </div>`:''}
  </div>`;
}
// Several answered at once (staff round s10, item 30): asked once, then each goes the way one does (Give writes the badge
// first, Decline needs no second tap here), with its own log line and undo; the note typed on a row goes with it.
async function _bdrBulk(ids,st){
  const rs=ids.map(_bdrRow).filter(r=>r&&r.status==='pending'),l=_tnk(st==='given'?'bdrBulkGive':'bdrBulkNo',rs.length).replace('{0}',rs.length);
  if(!rs.length||!await askConfirm({title:l,body:'',confirmLabel:l,confirmClass:st==='given'?'btn-primary':'btn-red'}))return;
  for(const r of rs){if(st==='declined')S._bdgSure='bdr|'+r.id;await(st==='given'?_bdrGive:_bdrDecline)(r.id);}
  const left=rs.filter(r=>(_bdrRow(r.id)||{}).status==='pending').length;
  if(left)toast(t('caBulkFailed').replace('{0}',left),'error');
  const s=_lsSel('bdr');if(s)s.clear();_bdrRepaint();
}
function _bdrCsv(){
  const L=_bdrShown();if(!L.length){toast(t('bdrStNoneHere'),'warning');return;}
  _downloadCsv('badge_requests.csv',[[t('colDate'),t('nameLabel'),t('bdrBadge'),t('colStatus'),t('bdrStProofT'),t('wsLblNotes'),t('bdgNoteLabel'),t('logsColBy')],
    ...L.map(r=>{const b=_bdgById(r.badge_id),c=_custById(r.customer_id);return[fmtStamp(r.created_at),c&&c.name,b?_bdgName(b)+_bdrLvl(b):r.badge_id,t(r.status==='given'?'bdrStFGiven':r.status==='declined'?'bdrStFNo':'bdrStFWait'),r.proof_kind||'',r.comment,r.reply,r.decided_by];})],t('bdrStTitle'));
}
// The answer claims the request (still waiting, or another desk answered it: read them again) and deletes its proof.
async function _bdrAnswer(r,status){
  const o={status,decided_at:new Date().toISOString(),decided_by:(_opName()||'Staff').slice(0,60),reply:_bdrNoteOf(r.id)};
  const w=await sb.from('badge_requests').update({...o,proof:null}).eq('id',r.id).eq('status','pending').select('id');
  if(_writeErr(w,'answer badge request'))return null;
  if(Array.isArray(w.data)&&!w.data.length){toast(t('bdrStElsewhere'),'info');_bdrLoad(true);return null;}
  _bdrPut(r.id,o);if(S._bdrNote)delete S._bdrNote[r.id];
  return o;
}
async function _bdrReopen(id){const w=await sb.from('badge_requests').update(BDR_OPEN).eq('id',id);if(_writeErr(w,'reopen badge request'))return false;_bdrPut(id,BDR_OPEN);return true;}
// Hide and Unhide (painted first, put back when the write is refused), with an Undo; a hidden row leaves the selection.
async function _bdrHidePut(id,on){
  const r=_bdrRow(id);if(!r)return false;
  const upd=on?{hidden_at:new Date().toISOString(),hidden_by:(_opName()||'Staff').slice(0,60)}:{hidden_at:null,hidden_by:null},prev={hidden_at:r.hidden_at||null,hidden_by:r.hidden_by||null};
  _bdrPut(id,upd);if(on){const s=_lsSel('bdr');if(s)s.delete(id);}_bdrRepaint();
  if(await _wr(sb.from('badge_requests').update(upd).eq('id',id),'badge request hide')){_bdrPut(id,prev);_bdrRepaint();return false;}
  return true;
}
async function _bdrHide(id,on){
  const r=_bdrRow(id);if(!r||!!r.hidden_at===!!on)return;
  if(S._bdrNoHide){toast(t('auNoDb'),'warning');return;}
  if(!await _bdrHidePut(id,on))return;
  const b=_bdgById(r.badge_id),c=_custById(r.customer_id),msg=_lgw(()=>t(on?'apHiddenToast':'apUnhiddenToast').replace('{0}',[b&&_bdgName(b),c&&c.name].filter(Boolean).join(' · ')));
  pushUndo(msg,async()=>{if(!await _bdrHidePut(id,!on))return false;});
  toast(msg,'success');
}
// A request's answer as the database has it ('' when it cannot be read).
async function _bdrStatus(id){try{const q=await sb.from('badge_requests').select('status').eq('id',id).maybeSingle();return q&&!q.error&&q.data?String(q.data.status||''):'';}catch(_){return'';}}
async function _bdrGive(id){
  const r=_bdrRow(id),b=r&&_bdgById(r.badge_id),c=r&&_custById(r.customer_id);
  if(!r||r.status!=='pending'||!_bdgCanGive(b)||S._bdrWr)return;
  S._bdgSure=null;S._bdrWr=true;
  try{
    const note=_bdrNoteOf(id),held=_bdrHeld(b,c);
    // The badge goes in before the request is claimed (2026-11-10). Claimed first, a badge write the connection then
    // lost left the request given, its proof deleted, with no badge, whenever putting it back to waiting was lost too.
    // A request another desk has answered is left alone (read first); answered while this tap's badge went in, the
    // claim does not land and the badge is taken back, unless that desk gave it too. Unread, it stays: the request waits.
    {const st=await _bdrStatus(id);if(st&&st!=='pending'){toast(t('bdrStElsewhere'),'info');_bdrLoad(true);return;}}
    let went=[];
    if(!held){ // one already held (given meanwhile, or earned) closes the request alone
      const rows=_bdgWithLower([{customer_id:r.customer_id,badge_id:b.id,note,awarded_by:(_opName()||'Staff').slice(0,60),awarded_at:new Date().toISOString()}]);
      const x=await sb.from('customer_badges').upsert(rows,{onConflict:'customer_id,badge_id',ignoreDuplicates:true}).select('customer_id,badge_id');
      if(_writeErr(x,'give requested badge')){_bdrRepaint();return;}
      went=_bdgWentIn(rows,x);_bdgMerge(went);
    }
    if(!await _bdrAnswer(r,'given')){
      if(went.length){const st=await _bdrStatus(id);if(st&&st!=='given'&&await _bdgUngive(went,'give requested badge'))_bdgDrop(went);}
      _bdgAfter(r.customer_id);return;
    }
    const msg=_lgw(()=>t('bdgGiven').replace('{0}',_bdgName(b)).replace('{1}',(c&&c.name)||''));
    toast(msg);
    pushUndo(msg,async()=>{if(went.length&&!await _bdgUngive(went,'undo badge'))return false;_bdgDrop(went);if(!await _bdrReopen(id))return false;_bdgAfter(r.customer_id);});
    _bdgAfter(r.customer_id);
  }finally{S._bdrWr=false;}
}
async function _bdrDecline(id){
  const r=_bdrRow(id),b=r&&_bdgById(r.badge_id),c=r&&_custById(r.customer_id);
  if(!r||r.status!=='pending'||S._bdrWr)return;
  if(!_bdgArm('bdr|'+id)){_bdrRepaint();return;}
  S._bdgSure=null;S._bdrWr=true;
  try{
    if(!await _bdrAnswer(r,'declined')){_bdrRepaint();return;}
    const msg=_lgw(()=>t('bdrStDeclined').replace('{0}',b?_bdgName(b):'').replace('{1}',(c&&c.name)||''));
    toast(msg);
    pushUndo(msg,async()=>{if(!await _bdrReopen(id))return false;_bdrRepaint();});
    _bdrRepaint();
  }finally{S._bdrWr=false;}
}
// A proof, read when staff open it: a picture shown here, a PDF opened in a tab of its own (the page may not frame
// one) or saved. The tab's link is let go when the dialog closes.
function _bdrPfUrl(u){if(S._bdrPfU)try{URL.revokeObjectURL(S._bdrPfU);}catch(_){}S._bdrPfU=u||null;}
function _bdrPfClose(){S._bdrPfTok=(S._bdrPfTok||0)+1;_bdrPfUrl(null);closeConfirm();}
function _on__bdrPf_1(event,el){if(event.target===el)_bdrPfClose();}
async function _bdrProof(id){
  const r=_bdrRow(id),m=document.getElementById('confirm-modal');if(!r||!m)return;
  const b=_bdgById(r.badge_id),c=_custById(r.customer_id),tok=S._bdrPfTok=(S._bdrPfTok||0)+1; // this opening's own: a later one wins
  const paint=inner=>{m.style.display='block';m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__bdrPf_1",_EV,_EL)}"><div class="confirm-box vt-rc-box bdr-pf" role="dialog" aria-modal="true" aria-labelledby="bdr-pf-title">
    <div class="cmy-rej-head"><div class="cmy-minw0"><div id="bdr-pf-title" class="chrome-dt">${t('bdrStProofT')}</div><div class="vl-st-sub"><bdi>${esc((c&&c.name)||'')}</bdi> · ${esc(b?_bdgName(b):'')}</div></div>
      <button type="button" data-on-click="${_on("_bdrPfClose")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button></div>${inner}</div></div>`;};
  _bdrPfUrl(null);
  paint(_ldg());
  let x;try{x=await sb.from('badge_requests').select('proof,proof_name').eq('id',id).maybeSingle();}catch(e){x={error:e};}
  if(S._bdrPfTok!==tok||!m.querySelector('.bdr-pf'))return; // closed meanwhile, or another request's proof opened since (its answer would have painted over that one)
  if(!x||x.error){paint(`<div class="vt-rc-wait">${esc(t('errConnection'))}</div>`);return;}
  const u=String((x.data&&x.data.proof)||''),nm=String((x.data&&x.data.proof_name)||'').replace(/[\\/:*?"<>|]+/g,'_')||'proof-'+id;
  if(/^data:image\/(jpeg|png|webp);base64,/.test(u)){
    paint(`<img class="vt-rc-img" src="${esc(u)}" alt="${esc(t('bdrStProofT'))}"><div class="vt-rc-act"><a class="btn-secondary" href="${esc(u)}" download="${esc(nm)}">${t('bdrStSave')}</a></div>`);return;
  }
  let href='';
  if(/^data:application\/pdf;base64,/.test(u))try{const s=atob(u.slice(u.indexOf(',')+1)),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);href=URL.createObjectURL(new Blob([a],{type:'application/pdf'}));}catch(_){}
  if(!href){paint(`<div class="vt-rc-wait">${esc(t('bdrStGone'))}</div>`);return;} // deleted 30 days after the answer
  _bdrPfUrl(href);
  paint(`<div class="bdr-pf-doc">${_cuIc('doc',40)}<bdi>${esc(nm)}</bdi></div><div class="vt-rc-act"><a class="btn-primary" href="${esc(href)}" target="_blank" rel="noopener">${t('bdrStOpenPdf')}</a><a class="btn-secondary" href="${esc(href)}" download="${esc(/\.pdf$/i.test(nm)?nm:nm+'.pdf')}">${t('bdrStSave')}</a></div>`);
}
