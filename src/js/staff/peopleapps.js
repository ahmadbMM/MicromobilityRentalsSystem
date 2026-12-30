function _caAcctIdx(){
  const cs=S.customers||[];
  if(_caAi&&_caAiSrc===cs&&_caAiLen===cs.length&&Date.now()-_caAiAt<1000)return _caAi;
  const em=new Map(),ap=new Map(),ph=new Map(),put=(m,k,c)=>{if(k&&!m.has(k))m.set(k,c);};
  // An account merged into another is not one to land on (as _caIndex, and as approval tags the one that is left).
  cs.forEach(c=>{if(c.merged_into)return;put(em,String(c.email||'').trim().toLowerCase(),c);if(c.apple_email)put(ap,String(c.apple_email).trim().toLowerCase(),c);put(ph,String(c.phone||'').replace(/\D/g,''),c);});
  _caAiSrc=cs;_caAiLen=cs.length;_caAiAt=Date.now();_caAi={em,ap,ph};return _caAi;
}
function _caAcct(a){
  const em=String(a.email||'').trim().toLowerCase(),d=String(a.phone||'').replace(/\D/g,'');
  let own=a.customer_id&&_custById(a.customer_id);
  for(let i=0;own&&own.merged_into&&i<5;i++){const n=_custById(own.merged_into);if(!n)break;own=n;} // the account left after a merge, the one approval tags
  if(own)return own;
  const ix=_caAcctIdx(); // an application without an email no longer lands on the first account without one
  return(em&&(ix.em.get(em)||ix.ap.get(em)))||(d&&ix.ph.get(d))||null;
}
// The "Looks off" checks, run on what the rider typed. The form already refuses most of these;
// what is left is worth a second look before approving.
function _caSx(a){
  const out=[],c={name:a.name,email:a.email,phone:a.phone,birth_date:a.birth_date,height:a.height,nationality:a.nationality};
  try{_sxName(c.name,out);_sxEmail(c.email,out);_sxPhone(c,out,null);_sxBody(c,out);}catch(e){}
  return out;
}
// ── What changed and the checks, on each pending card (the owner, 2026-10-25) ──────────────────────────────────
// What changed: the account's answers just before this application wrote over them (acct_before, written by
// customer_community_apply, 20261025210000), the staff flags it answered (flags_answered), or a new account made on
// the form for it (acct_new). A card from before the column says nothing.
const CA_NEW_F=[['birth_date','caLblBorn'],['nationality','caLblNat'],['instagram','socInstagram'],['linkedin','socLinkedin'],['profession','caLblProf'],
  ['workplace','caLblWork'],['bike_type','caLblBike'],['own_bike','caLblOwnBike'],['heard_from','heardLabel'],['whatsapp','waLabel'],['height','caLblHeight'],['gender','caLblGender']];
function _caNewRaw(k,o){
  if(!o)return'';
  if(k==='whatsapp')return o.whatsapp_same===true?'same':o.whatsapp_same===false&&o.whatsapp?String(o.whatsapp).replace(/\D/g,'').slice(-9):'';
  if(k==='own_bike')return typeof o.own_bike==='boolean'?String(o.own_bike):'';
  const v=o[k];if(v==null)return'';
  const x=String(v).trim().toLowerCase();return k==='instagram'?x.replace(/^@+/,''):x;
}
// Returns HTML: every branch is escaped here, as _piiTxt's masked span must not be escaped again (bug hunt 2026-10-28).
function _caNewShow(k,o,a){
  if(k==='whatsapp')return o.whatsapp_same?esc(t('waSame')):_piiTxt('wa',String(o.whatsapp||''),a.customer_id,'app:'+a.id);
  if(k==='own_bike')return esc(t(o.own_bike?'caYes':'caNo'));
  if(k==='heard_from')return esc(heardLabel(o.heard_from));
  if(k==='birth_date')return _piiTxt('born',o.birth_date,a.customer_id,'app:'+a.id);
  return esc(_caFixVal(k,o[k]));
}
function _caNewHtml(a){
  if(a.status!=='pending')return'';
  if(a.acct_new)return`<div class="ca-new"><b>${esc(t('caNewTitle'))}</b> ${esc(t('caNewAcct'))}</div>`;
  const b=a.acct_before&&typeof a.acct_before==='object'?a.acct_before:null,fl=Array.isArray(a.flags_answered)?a.flags_answered.filter(Boolean):[];
  if(!b&&!fl.length)return'';
  const chg=[],add=[];
  if(b)CA_NEW_F.forEach(([k,l])=>{const was=_caNewRaw(k,b),now=_caNewRaw(k,a);if(!now||was===now)return;if(was)chg.push(`<bdi>${esc(t(l))}</bdi> <span class="ca-fix-was">(${esc(t('caFixWas')).replace('{0}',_caNewShow(k,b,a))})</span>`);else add.push(esc(t(l)));});
  const fk=k=>{const f=FIX_FIELDS.find(x=>x.k===k);return t(f?f.key:CA_FIX_LBL[k]||k);};
  const parts=[];
  if(chg.length)parts.push(`${esc(t('caNewChanged'))} ${chg.join(', ')}`);
  if(add.length)parts.push(`${esc(t('caNewAdded'))} ${add.join(', ')}`);
  if(fl.length)parts.push(`${esc(t('caNewFlags'))} ${fl.map(k=>esc(fk(k))).join(', ')}`);
  return`<div class="ca-new"><b>${esc(t('caNewTitle'))}</b> ${parts.length?parts.join(' · '):esc(t('caNewSame'))}</div>`;
}
// The checks (the owner, 2026-10-25: "auto checks on arrival"), as chips: the Looks off findings on what was typed
// (_caSx), the mobile, WhatsApp or email on another account or another application, the blacklist tag, the Instagram
// check (customer_ig_followers: not checked yet, private or not found, failed; the handle as typed), under 18, the
// account's rides, no-shows and cancellations, an answer that says nothing, and flags the account still owes. Read off
// what this device holds; the accounts and applications indexed once per load (_caIndex), not scanned per card.
let _caIdxKey=null,_caIdx=null;
function _caIndex(){
  if(_caIdxKey&&_caIdxKey[0]===S.customers&&_caIdxKey[1]===S._caApps)return _caIdx;
  // (Two maps for the applications, never one with letter prefixes: the build reads a bare one-letter string
  // added to a value as naming every key that begins with it, and moved those keys into the desk core.)
  const ph=new Map(),em=new Map(),aph=new Map(),aem=new Map(),add=(m,k,v)=>{if(!k)return;const l=m.get(k);if(l)l.push(v);else m.set(k,[v]);};
  const mail=v=>String(v||'').trim().toLowerCase();
  (S.customers||[]).forEach(c=>{if(c.merged_into)return;add(ph,_amPhKey(c.phone),c);add(em,mail(c.email),c);});
  (S._caApps||[]).forEach(x=>{if(x.merged_into)return;add(aph,_amPhKey(x.phone),x);add(aem,mail(x.email),x);}); // a merged duplicate is no longer one
  _caIdxKey=[S.customers,S._caApps];_caIdx={ph,em,aph,aem};return _caIdx;
}
const CA_JUNK=/^(none|no|non|nothing|nil|null|n\/?a|-+|\.+|x+|test|asdf|\d+|لا|لا يوجد|لايوجد)$/i;
function _caChecks(a,acct,age){
  if(a.status!=='pending')return'';
  const out=[],chip=(lvl,txt,cid)=>out.push(cid?`<button type="button" class="ca-chk ca-chk-${lvl}" data-on-click="${_on("showEditCustomerModal",cid)}">${esc(txt)}</button>`:`<span class="ca-chk ca-chk-${lvl}">${esc(txt)}</span>`);
  const wt=_apWaitChip(a);if(wt)out.push(wt);
  const cl=_apClmChip(a);if(cl)out.push(cl);
  if(a.still_answer==='yes')chip('ok',t('stlYes').replace('{0}',fmtStamp(a.still_at)));else if(_stlSilent(a))chip('info',t('stlWait').replace('{0}',fmtStamp(a.still_asked_at)));
  _caSx(a).forEach(x=>chip('warn',_sxText(x)));
  const ix=_caIndex(),mine=new Set(_caCids(a).concat(acct?[acct.id]:[]));
  const others=l=>(l||[]).filter(c=>!mine.has(c.id));
  const po=others(ix.ph.get(_amPhKey(a.phone)));if(po.length)chip('warn',t('caChkPhoneOther').replace('{0}',po.length),po[0].id);
  const eo=others(ix.em.get(String(a.email||'').trim().toLowerCase()));if(eo.length)chip('warn',t('caChkEmailOther').replace('{0}',eo.length),eo[0].id);
  if(a.whatsapp_same===false&&a.whatsapp){const wo=others(ix.ph.get(_amPhKey(a.whatsapp)));if(wo.length)chip('info',t('caChkWaOther'),wo[0].id);}
  const seen=new Set();
  [...(ix.aph.get(_amPhKey(a.phone))||[]),...(ix.aem.get(String(a.email||'').trim().toLowerCase())||[])].forEach(x=>{
    if(x.id===a.id||seen.has(x.id)||(x.customer_id&&mine.has(x.customer_id)))return;seen.add(x.id);
    const st=_caSt(x);chip('warn',t('caChkOtherApp').replace('{0}',x.name||'').replace('{1}',_own(CA_STATUS,st)?t(CA_STATUS[st].k):st));
  });
  const mb=_apMergeBtn('ca',a);if(mb)out.push(mb);
  if(acct&&_isBlacklisted(acct.id))chip('bad',t('caChkBlacklist'));
  const h=String(a.instagram||'').trim().replace(/^@+/,'');
  if(h){
    if(!/^[A-Za-z0-9._]{1,30}$/.test(h))chip('warn',t('amfIgBad'));
    else if(S.igRows){const r=acct&&_igHandle(acct).toLowerCase()===h.toLowerCase()?_igRow(acct):null;
      if(!r)chip('info',t('caChkIgNot'));else if(r.status==='unavailable')chip('warn',t('caChkIgUnavail'));else if(r.status==='error')chip('info',t('caChkIgErr'));}
  }
  if(age!=null&&age<18)chip('warn',t('caChkUnder18').replace('{0}',age));
  if(acct){
    const st=_amStOf(acct);
    if(st.rides)chip('ok',t('caChkRides').replace('{0}',st.rides));
    if(st.noshows)chip('warn',t('caChkNoShows').replace('{0}',st.noshows));
    if(st.cancelled>=3)chip('info',t('caChkCancels').replace('{0}',st.cancelled));
    const ff=Array.isArray(acct.fix_fields)?acct.fix_fields.filter(Boolean):[];
    if(ff.length)chip('info',t('caChkStillFlagged').replace('{0}',ff.map(k=>{const f=FIX_FIELDS.find(x=>x.k===k);return t(f?f.key:k);}).join(', ')));
  }
  [['profession','caLblProf'],['workplace','caLblWork']].forEach(([k,l])=>{const v=String(a[k]||'').trim();if(v&&CA_JUNK.test(v))chip('warn',t('caChkEmpty').replace('{0}',t(l)));});
  return out.length?`<div class="ca-chks"><span class="ca-chks-k">${esc(t('caChkTitle'))}</span>${out.join('')}</div>`:'';
}
// ── Waiting, History and Merge on the application cards (the user, 2026-12-17: "enhance the applications section in all
// aspects", items 5, 7 and 9) ─────────────────────────────────────────────────────────────────────────────────────────
// How long a pending application has waited, in days on the Riyadh calendar since it was sent: grey under 3 days, amber
// 3 to 6, red from 7. While a change asked of the applicant is unanswered the applicant is the one awaited: grey, counted
// from the asking. A merged duplicate waits for nothing.
function _apWaitChip(a){
  if(!a||a.status!=='pending'||a.merged_into)return'';
  const fix=!!a.fix_asked_at&&!a.fix_done_at,d0=_ksaYmd(fix?a.fix_asked_at:a.created_at);if(!/^\d{4}-/.test(d0))return'';
  const n=Math.max(0,Math.round((Date.parse(_ksaYmd(Date.now()))-Date.parse(d0))/864e5));
  const lvl=fix||n<3?'info':n<7?'warn':'bad',span=n?_tn('apWaitDays',n):t('apWaitToday');
  return`<span class="ca-chk ca-chk-${lvl} ap-wait" data-wait="${n}"${fix?' data-wait-fix="1"':''}>${esc(t(fix?'apWaitingFix':'apWaiting').replace('{0}',span))}</span>`;
}
// The learn-to-ride sign-ups by mobile and email, as _caIndex holds the community applications: once per load.
let _laIdxKey=null,_laIdx=null;
function _laIndex(){
  if(_laIdx&&_laIdxKey===S._laApps)return _laIdx;
  const aph=new Map(),aem=new Map(),add=(m,k,v)=>{if(!k)return;const l=m.get(k);if(l)l.push(v);else m.set(k,[v]);};
  (S._laApps||[]).forEach(x=>{if(x.merged_into)return;add(aph,_amPhKey(x.phone),x);add(aem,String(x.email||'').trim().toLowerCase(),x);});
  _laIdxKey=S._laApps;_laIdx={aph,aem};return _laIdx;
}
// The other applications of the same list on this one's mobile or email, merged ones left out.
function _apDups(k,a){
  if(!a||a.merged_into)return[];
  const ix=k==='la'?_laIndex():_caIndex(),seen=new Set([a.id]),out=[];
  [...(ix.aph.get(_amPhKey(a.phone))||[]),...(ix.aem.get(String(a.email||'').trim().toLowerCase())||[])].forEach(x=>{if(seen.has(x.id)||x.merged_into)return;seen.add(x.id);out.push(x);});
  return out;
}
function _apStLbl(k,x){
  if(k==='la')return LA_STATUS[x.status]?t(LA_STATUS[x.status].k):String(x.status||'');
  const st=_caSt(x);return _own(CA_STATUS,st)?t(CA_STATUS[st].k):String(st||'');
}
function _apMergeBtn(k,a){return a&&!a.merged_into&&_apDups(k,a).length?`<button type="button" class="btn-secondary btn-sm ap-merge-btn" data-on-click="${_on("_apMgOpen",k,a.id)}">${esc(t('apMergeBtn'))}</button>`:'';}
// A learn-to-ride sign-up's checks: how long it has waited, and its duplicates with their Merge.
function _laChecks(a){
  if(a.status!=='pending'||a.merged_into)return'';
  const out=[],wt=_apWaitChip(a);if(wt)out.push(wt);
  const cl=_apClmChip(a);if(cl)out.push(cl);
  _apDups('la',a).forEach(x=>out.push(`<span class="ca-chk ca-chk-warn">${esc(t('caChkOtherApp').replace('{0}',x.name||'').replace('{1}',_apStLbl('la',x)))}</span>`));
  const mb=_apMergeBtn('la',a);if(mb)out.push(mb);
  return out.length?`<div class="ca-chks"><span class="ca-chks-k">${esc(t('caChkTitle'))}</span>${out.join('')}</div>`:'';
}
// "Merged into <name>" on a merged duplicate's card (it waits under Hidden).
function _apMergedLine(k,a){
  if(!a||!a.merged_into)return[];
  const to=((k==='la'?S._laApps:S._caApps)||[]).find(x=>x.id===a.merged_into);
  return[esc(t('apHMergedInto').replace('{0}',(to&&to.name)||'—'))];
}
// History: a card's own timeline, read off the row this device holds (no read of its own), opened and closed per card
// on this device for this visit; only that card is drawn again. Newest last.
function _apHistBtn(k,a){
  const on=!!(S._apHistOn&&S._apHistOn[k]&&S._apHistOn[k].has(a.id));
  return`<button type="button" class="btn-secondary btn-sm ap-hist-btn" aria-expanded="${on}" data-on-click="${_on("_apHistToggle",k,a.id)}">${esc(t('apHistBtn'))}</button>`;
}
function _apHistToggle(k,id){
  const H=S._apHistOn=S._apHistOn||{},s=H[k]=H[k]||new Set();if(s.has(id))s.delete(id);else s.add(id);
  const a=(k==='la'?_laFind:_caFind)(id),l=document.getElementById(k+'-list');if(!a||!l)return;
  const el=[...l.querySelectorAll(k==='la'?'[data-learn-id]':'[data-app-id]')].find(x=>x.getAttribute(k==='la'?'data-learn-id':'data-app-id')===String(id));
  if(!el)return;
  el.outerHTML=k==='la'?_laRow(a):_caRow(a);
  const nb=[...l.querySelectorAll('.ap-hist-btn')].find(b=>b.closest(k==='la'?'[data-learn-id]':'[data-app-id]').getAttribute(k==='la'?'data-learn-id':'data-app-id')===String(id));
  if(nb)nb.focus();
}
function _apHistHtml(k,a){
  if(!(S._apHistOn&&S._apHistOn[k]&&S._apHistOn[k].has(a.id)))return'';
  const L=[],add=(iso,txt,by,at)=>{const ms=at!=null?at:_apTm(iso);if(ms==null)return;L.push({ms,when:iso?fmtStamp(iso):'',txt,by:by||''});};
  const nm=String(a.invited_by_name||'').trim()||(a.invited_by&&(_custById(a.invited_by)||{}).name)||'';
  add(a.created_at,esc(t('apHSent'))+(k==='ca'&&nm?' · '+esc(t('caInvitedBy'))+' <bdi>'+esc(nm)+'</bdi>':''));
  if((+a.submissions||1)>1)add(a.updated_at,esc(_tnk('apHSentN',a.submissions).replace('{0}',a.submissions)));
  if(a.fix_asked_at){const ff=(Array.isArray(a.fix_fields)?a.fix_fields:[]).filter(Boolean).map(f=>{const x=FIX_FIELDS.find(y=>y.k===f);return t(CA_FIX_LBL[f]||(x&&x.key)||f);});
    add(a.fix_asked_at,esc(t('apHFixAsked').replace('{0}',ff.join(', '))),a.fix_asked_by);}
  if(a.fix_done_at)add(a.fix_done_at,esc(t('apHFixDone')));
  const dec=a.status!=='pending'&&a.decided_at&&!(k==='ca'&&_stlGone(a));
  if(k==='ca'){
    if(a.still_asked_at)add(a.still_asked_at,esc(t('stlHAsk')),a.still_asked_by);
    if(a.still_answer)add(a.still_at,esc(t(a.still_answer==='yes'?'stlHYes':'stlHNo')),t('stlApplicant'));
    if(dec){
      if(_caSt(a)==='invited'){
        add(a.decided_at,_caInvLine(a),a.decided_by);
        const inv=_caInvSt(a),s=_caInvSess(a),day=String((s&&(s.session_date||s.id))||a.invited_session||'').slice(0,10);
        if(inv!=='invited'&&/^\d{4}-\d\d-\d\d$/.test(day))L.push({ms:Date.parse(day+'T23:00:00+03:00'),when:shortDate(day),txt:esc(t(CA_INV_ST[inv].k)),by:''});
      }else add(a.decided_at,esc(t(a.status==='approved'?'caApproved':'caRejected'))+(a.decided_reason&&a.decided_reason!=='withdrew'?' · '+esc(a.decided_reason==='outside'?t('caOutside'):String(a.decided_reason)):''),a.decided_by);
    }
  }else{
    const les=a.lesson_at?esc(t('laLesson').replace('{0}',fmtStamp(a.lesson_at)+(a.lesson_place?' · '+a.lesson_place:''))):'';
    if(a.status==='scheduled'&&dec)add(a.decided_at,les||esc(t('laScheduled')),a.decided_by);
    else{
      if(les&&dec)L.push({ms:_apTm(a.decided_at)-1,when:'',txt:les,by:''}); // when it was set is not kept once it is done or cancelled
      if(dec)add(a.decided_at,esc(t(a.status==='done'?'laDone':'laCancelled')),a.decided_by);
    }
  }
  if(a.hidden_at)add(a.hidden_at,a.merged_into?_apMergedLine(k,a)[0]:esc(t('apHidden')),a.hidden_by);
  const kept=((k==='la'?S._laApps:S._caApps)||[]).filter(x=>x.merged_into===a.id);
  if(kept.length){const last=kept.slice().sort((x,y)=>(_apTm(y.hidden_at)||0)-(_apTm(x.hidden_at)||0))[0];add(last.hidden_at||null,esc(_tn('apHMergedN',kept.length)),last.hidden_by,last.hidden_at?null:Date.now());}
  L.sort((x,y)=>x.ms-y.ms);
  return`<ol class="ap-hist" aria-label="${esc(t('apHistTitle'))}">${L.map(x=>`<li><span class="ap-hist-at">${esc(x.when)}</span><span class="ap-hist-t">${x.txt}${x.by?' · '+esc(t('flgBy').replace('{0}',x.by)):''}</span></li>`).join('')}</ol>`;
}
// Merge: one application and its duplicates (same mobile or email) in a dialog; staff pick the one to keep (a decided one
// if any, else the newest) and see which of its blank answers the others fill, as staff_app_merge fills them: only the
// kept one's blank answers, from the newest duplicate first. The rest are hidden with merged_into naming the kept one.
const AP_MERGE_COLS={
  ca:['phone','email','whatsapp_same','whatsapp','birth_date','gender','nationality','height','bike_type','own_bike','instagram','linkedin','profession','workplace','heard_from','customer_id','guardian'],
  la:['phone','email','whatsapp_same','whatsapp','birth_date','gender','nationality','height','instagram','linkedin','profession','workplace','heard_from','customer_id','notes']};
const AP_MERGE_LBL={phone:'caLblPhone',email:'caLblEmail',whatsapp_same:'waLabel',whatsapp:'waLabel',birth_date:'caLblBorn',gender:'caLblGender',nationality:'caLblNat',height:'caLblHeight',bike_type:'caLblBike',own_bike:'caLblOwnBike',instagram:'socInstagram',linkedin:'socLinkedin',profession:'caLblProf',workplace:'caLblWork',heard_from:'heardLabel',customer_id:'accountTitle',guardian:'caLblGuardian',notes:'laLblNotes'};
function _apBlank(v){return v==null||(typeof v==='string'&&!v.trim());}
function _apNewest(L){return L.slice().sort((x,y)=>(_apTm(y.created_at)||0)-(_apTm(x.created_at)||0));}
// [column, the duplicate it comes from], in the columns' order.
function _apMergeFill(k,keep,drops){
  const src=_apNewest(drops),out=[];
  AP_MERGE_COLS[k].forEach(c=>{if(!_apBlank(keep[c]))return;const s=src.find(x=>!_apBlank(x[c]));if(s)out.push([c,s]);});
  return out;
}
function _apMgRows(st){const L=(st.k==='la'?S._laApps:S._caApps)||[];return st.ids.map(id=>L.find(x=>x.id===id)).filter(Boolean);}
function _apMgOpen(k,id){
  const a=(k==='la'?_laFind:_caFind)(id);if(!a)return;
  const L=[a,..._apDups(k,a)];if(L.length<2)return;
  const dec=L.filter(x=>x.status!=='pending').sort((x,y)=>(_apTm(y.decided_at)||0)-(_apTm(x.decided_at)||0));
  S._apMg={k,ids:L.map(x=>x.id),keep:(dec[0]||_apNewest(L)[0]).id};
  _apMgRender();
}
function _apMgKeep(id){if(!S._apMg)return;S._apMg.keep=id;_apMgRender();}
function _apMgClose(){S._apMg=null;closeConfirm();}
function _apMgRender(){
  const st=S._apMg,m=document.getElementById('confirm-modal');if(!st||!m)return;
  const L=_apMgRows(st);if(L.length<2){_apMgClose();return;}
  const keep=L.find(x=>x.id===st.keep)||L[0],drops=L.filter(x=>x!==keep),fill=_apMergeFill(st.k,keep,drops);
  const bad=keep.status==='pending'&&drops.some(x=>x.status!=='pending');
  const rows=_apNewest(L).map(x=>{const on=x===keep,lr=st.k==='la'?_laLearners(x).map(l=>_laName(x,l)).filter(Boolean).join(', '):'';
    return`<label class="ap-mg-row${on?' on':''}" data-mg-id="${esc(x.id)}"><input type="radio" name="ap-mg-keep" value="${esc(x.id)}"${on?' checked':''} data-on-change="${_on("_apMgKeep",x.id)}"><span class="ap-mg-who"><b>${esc(x.name||'—')}</b><span class="ap-mg-meta">${esc(fmtStamp(x.created_at))} · ${esc(_apStLbl(st.k,x))}${x.hidden_at?' · '+esc(t('apHidden')):''}${lr?' · '+esc(lr):''}</span></span></label>`;}).join('');
  const seen=new Set(),items=fill.filter(([c])=>{const l=AP_MERGE_LBL[c];if(seen.has(l))return false;seen.add(l);return true;})
    .map(([c,s])=>`<li data-mg-col="${esc(c)}"><bdi>${esc(t(AP_MERGE_LBL[c]))}</bdi> <span class="ap-mg-meta">${esc(t('apMergeFrom').replace('{0}',(s.name||'—')+' · '+fmtStamp(s.created_at)))}</span></li>`).join('');
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_backdropOnly",_EV,_EL,"_apMgClose")}">
    <div class="confirm-box ap-mg-box" role="dialog" aria-modal="true" aria-labelledby="ap-mg-title" data-mg-kind="${esc(st.k)}">
      <div class="chrome-dh10">
        <div class="chrome-dt" id="ap-mg-title">${esc(t('apMergeTitle'))}</div>
        <button type="button" data-on-click="${_on("_apMgClose")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button>
      </div>
      <div class="chrome-dbody">${esc(t('apMergeSub'))}</div>
      <div class="ap-mg-list" role="radiogroup" aria-label="${esc(t('apMergeKeepLbl'))}">${rows}</div>
      <div class="ap-mg-fill">${items?`<b>${esc(t('apMergeFill'))}</b><ul>${items}</ul>`:esc(t('apMergeFillNone'))}</div>
      ${bad?`<div class="tag-ban-warn ap-mg-bad" role="alert"><span>${esc(t('apMergeKeepDecided'))}</span></div>`:''}
      <div class="chrome-dact">
        <button type="button" class="btn-secondary" data-on-click="${_on("_apMgClose")}">${t('cancelBtn')}</button>
        <button type="button" class="btn-primary chrome-mw100 ap-mg-go"${bad?' disabled':''} data-on-click="${_on("_apMgGo")}">${esc(t('apMergeBtn'))}</button>
      </div>
    </div>
  </div>`;
}
async function _apMgGo(){
  const st=S._apMg;if(!st||S._apMgBusy)return;
  const L=_apMgRows(st),keep=L.find(x=>x.id===st.keep);if(!keep||L.length<2)return;
  const drops=L.filter(x=>x!==keep),fill=_apMergeFill(st.k,keep,drops);
  S._apMgBusy=true;let res;
  try{res=await sb.rpc('staff_app_merge',{p_kind:st.k==='la'?'learn':'community',p_keep:keep.id,p_drop:drops.map(x=>x.id),p_by:_opName()||null});}catch(e){res={error:e};}
  S._apMgBusy=false;
  if(_caRpcErr(res)){toast(t('caErr'),'error');return;}
  const d=res.data;
  if(!d.ok){
    if(d.error==='keep_decided'){toast(t('apMergeKeepDecided'),'warning');return;}
    toast(t('caErr'),'error');if(d.error==='gone'){_apMgClose();if(st.k==='la')_laLoad();else _caLoad();}
    return;
  }
  // The rows as the database now has them: the kept one's blank answers filled, newest duplicate first, the rest hidden.
  const cols=Array.isArray(d.filled)?d.filled:fill.map(f=>f[0]),src=_apNewest(drops),now=new Date().toISOString(),by=_opName()||null;
  cols.forEach(c=>{if(!_apBlank(keep[c]))return;const s=src.find(x=>!_apBlank(x[c]));if(s)keep[c]=s[c];});
  drops.forEach(x=>{Object.assign(x,{merged_into:keep.id,hidden_at:now,hidden_by:by});if(S._caAppSel)S._caAppSel.delete(x.id);});
  if(st.k==='la')_laIdxKey=null;else _caIdxKey=null;
  _apMgClose();
  const msg=_lgw(()=>_tn('apHMergedN',drops.length)+' · '+(keep.name||''));
  logAction(msg);toast(msg,'success');
  renderCommunity();
}
// The Instagram check's outcomes are read with the list (the report builders' shared read), and only the list is
// drawn again when they come: never all of Community (the Accounts list's row-repaint witness).
function _caListPaint(){const l=document.getElementById('ca-list');if(l)l.innerHTML=_appList('ca');}
// An application's status: its word and the colour of its dot. The row and the filter pills
// above the list read it, so the pill and the row always say the same thing.
// A line of an application card. Every question the form asks has its line, answered or not
// (the owner, 2026-09-29: "show the unanswered/filled fields, don't hide them"): an empty
// answer ('' or null) reads Not answered.
function _caKv(k,v){const none=v==null||v==='';return`<div class="ca-kv${none?' ca-kv-none':''}"><span>${k}</span><b>${none?esc(t('caNoAnswer')):v}</b></div>`;}
// Instagram and LinkedIn as card lines: the profile's link, or Not answered.
// acct: the application's account; its followers chip sits beside the Instagram link while the account holds
// the same handle (2026-10-09), coloured against the community's average like the accounts lists'.
function _caSocKv(a,acct,kv){kv=kv||_caKv;return SOCIAL_NETS.filter(([net])=>net==='instagram'||net==='linkedin').map(([net,lbl])=>{const h=String(a[net]||'').trim();
  const chip=net==='instagram'&&h&&acct&&_igHandle(acct).toLowerCase()===h.replace(/^@+/,'').toLowerCase()?_igChipHtml(acct):'';
  return kv(esc(t(lbl)),h?(chip?`<span class="ca-soc">${_socLinkHtml(net,lbl,h)}${chip}</span>`:_socLinkHtml(net,lbl,h)):'');}).join('');}
function _caGender(g){return g==='female'?t('genderFemale'):g==='male'?t('genderMale'):'';}
function _caNews(v){return v===true?t('caYes'):v===false?t('caNo'):'';}
// An application made through a member's invitation names the community member who sent it and their mobile (the owner,
// 2026-11-09). The account as it is now when this device holds it (its name may have changed since), else the name the
// application kept; a member the device does not hold shows by name alone.
function _caInviterHtml(a){
  const m=a.invited_by?_custById(a.invited_by):null,nm=String((m&&m.name)||a.invited_by_name||'').trim(),ph=m&&m.phone;
  return(nm?`<bdi>${esc(nm)}</bdi>`:'')+(ph?`${nm?' · ':''}<bdi dir="ltr">${_pii('phone',ph,m.id,'app:'+a.id)}</bdi>`:'');
}
// An application Invite to ride decided is approved in the database, with the ride it booked in
// invited_session; staff see it as Invited, a list of its own.
const CA_STATUS={pending:{k:'caPending',col:'var(--orange)'},invited:{k:'caInvited',col:'var(--blue)'},approved:{k:'caApproved',col:'var(--green)'},rejected:{k:'caRejected',col:'var(--muted)'}};
function _caSt(a){return a.status==='approved'&&a.invited_session?'invited':a.status;}
// "Invited to the Saturday Social Ride on Sat 7 Mar", or without the day once the ride has left this device's window.
function _caInvLine(a){
  const s=_caInvSess(a);
  return s?t('caInvitedTo').replace('{0}',dayLabel(s.day)+' '+esc(shortDate(s.session_date||s.id))):t('caInvitedAny');
}
// Invited riders in three lists (the owner, 2026-10-04: "in invited riders divide them into
// categories invited completed didn't show"), read off the booking the invitation made on its ride:
//   completed: checked in on it (on the bike, or done);
//   noshow:    marked a no-show, or the ride's day has passed without a check-in (a booking
//              cancelled before the ride lands here then, its reason on the card);
//   invited:   the rest, the ride still to come.
const CA_INV_ST={invited:{k:'caInvited',col:'var(--blue)'},completed:{k:'caInvCompleted',col:'var(--green)'},noshow:{k:'caInvNoShow',col:'var(--red)'}};
// The accounts an invitation's booking may sit on: the application's, then any it was merged into.
function _caCids(a){
  const out=[];let id=a&&a.customer_id;
  for(let i=0;id&&i<6&&!out.includes(id);i++){out.push(id);const c=_custById(id);id=c&&c.merged_into;}
  return out;
}
function _caInvSess(a){return(a.invited_session&&_sessGet(a.invited_session))||null;} // by the index, not a copy of every session per card (2026-10-05)
// The invitation's bookings on its ride, the one that says most first: checked in, live, no-show, cancelled.
const _CA_BK_RANK={active:0,done:0,waiting:1,waitlist:1,noshow:2,cancelled:3};
function _caInvBks(a){
  const ids=_caCids(a);if(!ids.length||!a.invited_session)return[];
  return(_qBySession().get(a.invited_session)||[]).filter(e=>ids.includes(e.customerId)).sort((x,y)=>(_CA_BK_RANK[x.status]??4)-(_CA_BK_RANK[y.status]??4));
}
function _caInvSt(a){
  const b=_caInvBks(a)[0];
  if(b&&(b.status==='active'||b.status==='done'))return'completed';
  if(b&&b.status==='noshow')return'noshow';
  // A ride older than the bookings this device holds (_qWindowCut): no booking here says nothing about a check-in, so it is never called a no-show
  if(!b){const dd=String((_caInvSess(a)||{}).session_date||a.invited_session||'').slice(0,10);if(dd&&dd<_qWindowCut())return'invited';}
  return _sessPastDay(_caInvSess(a)||(b?{session_date:b.sessionDate}:null)||(a.invited_session?{id:a.invited_session}:null))?'noshow':'invited'; // a ride gone from this device still has its date in its id
}
function _caInvN(sub){const q=_appQv('ca'),tests=_apTests('ca');return(S._caApps||[]).filter(a=>_apSt('ca',a)==='invited'&&_appHit(a,q)&&_apPass(tests,a)&&_caInvSt(a)===sub).length;}
function _caInvSub(){return _own(CA_INV_ST,S._caInvSub)?S._caInvSub:'invited';}
function _caInvSubSet(k){S._caInvSub=k;renderCommunity();}
function _caInvSubs(){
  const cur=_caInvSub();
  return`<div class="filter-row ca-inv-subs" role="group" aria-label="${esc(t('caInvited'))}">${Object.keys(CA_INV_ST).map(k=>`<button type="button" class="filter-pill${cur===k?' active':''}" aria-pressed="${cur===k}" data-ca-inv="${k}" data-on-click="${_on("_caInvSubSet",k)}">${t(CA_INV_ST[k].k)}${_cnt(_caInvN(k))}</button>`).join('')}</div>`;
}
// The booking the invitation made, cancelled since (by the rider, or by the desk for them): the card says so, with the reason.
function _caInvBkNote(a){
  const b=_caInvBks(a)[0];if(!b||b.status!=='cancelled')return'';
  const why=_cancelReasonText(b);
  return`<div class="ca-inv-bk">${esc(t('caInvBkCancelled')+(why?' · '+why:''))}</div>`;
}
