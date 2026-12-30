// ── People > Mentorship (2026-11-13, migration 20261114050000) ─────────────────────────────────────
// The user, 2026-11-13: "create a mentorship program exclusively for community members, we put anonymous profiles of
// students in specific universities and cities worldwide and let community members who have knowledge or can help choose
// the profile they can help and we match them and make them contact with them". Staff add a student's profile (or publish
// one a member asked for in the Community tab), see every member's offer on it, propose one to the student with a short
// line that names nobody, and follow each match's "Still in touch?" answers. A proposed offer becomes a match when the
// student accepts in the app (or staff mark it accepted for them); only then do the two see each other's first name and
// WhatsApp number. Ending a match or closing a profile is staff's too. Mentors lists the members registered as mentors
// (the user, the same day: "Mentor registration & choosing from mentees list"). In the peopleapps part (STAFF_PARTS).
const MTS_HELPS=['questions','subjects','cv','internship','job','unilife','city','talk'];
const MTS_HELP_K={questions:'mtsHpQuestions',subjects:'mtsHpSubjects',cv:'mtsHpCv',internship:'mtsHpInternship',job:'mtsHpJob',unilife:'mtsHpUnilife',city:'mtsHpCity',talk:'mtsHpTalk'};
const MTS_LINK_K={uni:'mtsLkUni',field:'mtsLkField',city:'mtsLkCity',industry:'mtsLkIndustry',experience:'mtsLkExperience'};
const MTS_ST_K={pending:'mtsStPending',open:'mtsStOpen',matched:'mtsStMatched',closed:'mtsStClosed',declined:'mtsStDeclined'};
const MTS_OF_K={offered:'mtsOfOffered',proposed:'mtsOfProposed',matched:'mtsOfMatched',declined:'mtsOfDeclined',withdrawn:'mtsOfWithdrawn',ended:'mtsOfEnded'};
const MTS_BY_K={mentor:'mtsByMentor',student:'mtsByStudent',staff:'mtsByStaff'};
const MTS_CHK_K={yes:'mtsChkYes',not_yet:'mtsChkNotYet',help:'mtsChkHelp'};
function _mtsLbl(K,k){return K[k]?t(K[k]):String(k||'');}
function _mtsCountry(code){const r=NATIONALITIES.find(x=>x[0]===code);return r?nationalityLabel(r[1]):String(code||'');}
function _mtsWhen(at){return at?shortDate(_ksaYmd(at)):'';}
function _mtsChips(list,K){const a=(Array.isArray(list)?list:[]);return a.length?`<div class="mts-chips">${a.map(k=>`<span>${esc(_mtsLbl(K,k))}</span>`).join('')}</div>`:'';}
function _mtsPerson(cid){
  const c=_custById(cid),ph=c?_waNum(c):'';
  if(!c)return`<span class="am-meta">${esc(t('mtsNoAcct'))}</span>`;
  const g=c.gender==='female'?t('genderFemale'):c.gender==='male'?t('genderMale'):'';
  return`<b>${esc(c.name||'')}</b>${ph?' '+_piiLink('phone',ph,c.id,'','https://wa.me/'+_waDigits(ph),'whatsapp','iv-link',' target="_blank" rel="noopener" dir="ltr"'):''}${g?` <span class="am-meta">${esc(g)}</span>`:''}`;
}
function _mtsMember(cid){return _ctRowsFor(cid).some(ct=>ct.tag_id==='tag_saturday'&&_tagActive(ct));}

async function _mtsLoad(force){
  if(S._mtsBusy){if(force)S._mtsAgain=true;return;} // a read asked after a write is made once more, as _cwLoad does (app71-3)
  if(!force&&S._mts&&Date.now()-S._mts.at<MTS_TTL)return;
  if(!force&&S._mts&&typeof document!=='undefined'&&document.visibilityState==='hidden')return; // nobody is looking
  S._mtsBusy=true;
  let r;
  // In pages of 1000 (_pagedAll): a .limit(5000) still came back with 1000 rows at most, and an older match lost its answers
  // (bug hunt 2026-12-09, app66-2). Each sort ends on a unique column, as paging needs.
  try{r=await Promise.all([
    _pagedAll(()=>sb.from('mentor_profiles').select('*').order('created_at',{ascending:false}).order('id')),
    _pagedAll(()=>sb.from('mentor_offers').select('*').order('created_at',{ascending:false}).order('id')),
    _pagedAll(()=>sb.from('mentor_checks').select('*').order('at',{ascending:false}).order('id')),
    _pagedAll(()=>sb.from('mentor_mentors').select('*').order('created_at',{ascending:false}).order('customer_id'))]);}catch(e){r=[{error:e}];}
  S._mtsBusy=false;
  if(S._mtsAgain){S._mtsAgain=false;return _mtsLoad(true);} // this read may predate the write: read again
  const bad=r.find(x=>!x||x.error),code=bad&&bad.error?String(bad.error.code||''):'';
  if(bad)S._mts={...(S._mts||{}),at:Date.now(),off:code==='PGRST205'||code==='42P01',err:true};
  else{
    const nx={at:Date.now(),p:r[0].data||[],o:r[1].data||[],k:r[2].data||[],m:r[3].data||[]},sig=JSON.stringify([nx.p,nx.o,nx.k,nx.m]);
    const same=!!S._mts&&!S._mts.err&&S._mtsSig===sig;S._mtsSig=sig;
    if(same){S._mts.at=nx.at;return;} // nothing moved: no repaint (people round 2026-12-17)
    S._mts=nx;
  }
  if(S.communityTab==='mentors')renderCommunity();
}
// Mentorship's four lists are read again after three minutes (they were every 30 s), at once after a change made here.
const MTS_TTL=18e4;
function _commMentors(){
  const m=S._mts;
  if(!m||Date.now()-m.at>MTS_TTL)_mtsLoad();
  if(!m)return`<div class="am-meta">${t('mbLoading')}</div>`;
  if(m.off)return _emptyState(t('mtsMissing'));
  if(!m.p)return _emptyState(t('mtsLoadErr'));
  const P=m.p,O=m.o||[],K=m.k||[],M=m.m||[],grp={pending:[],open:[],matched:[],closed:[],mentors:M};
  P.forEach(p=>(grp[p.status]||grp.closed).push(p));
  // Matches needing a look: a "help" answer, or a side with no answer a week after it was due.
  const help=new Set(O.filter(o=>o.status==='matched'&&_mtsAttention(o,K)).map(o=>o.profile_id));
  const v=grp[S._mtsView]?S._mtsView:grp.pending.length?'pending':'open';
  const mentorsN=M.filter(x=>x.status==='active').length;
  const byNum=(a,b)=>(a.num||1e9)-(b.num||1e9)||String(b.created_at).localeCompare(String(a.created_at));
  const list=grp[v].slice().sort(v==='pending'||v==='closed'?(a,b)=>String(b.created_at).localeCompare(String(a.created_at)):byNum);
  const pill=(k,lab)=>`<button type="button" class="filter-pill${v===k?' active':''}" aria-pressed="${v===k}" data-on-click="${_on('_mtsTab',k)}">${esc(lab)}${_cnt(k==='mentors'?mentorsN:grp[k].length)}${k==='matched'&&help.size?` <span class="mts-dot" aria-label="${esc(t('mtsAttention'))}"></span>`:''}</button>`;
  return`<div class="form-section cmy-mt0"><h2 class="form-title">${t('mtsTitle')}</h2>
    <div class="mts-bar"><div class="filter-row">${pill('pending',t('mtsTabRequests'))}${pill('open',t('mtsTabOpen'))}${pill('matched',t('mtsTabMatched'))}${pill('closed',t('mtsTabClosed'))}${pill('mentors',t('mtsTabMentors'))}</div>
      <div class="mts-tools"><button type="button" class="btn-sm btn-primary" data-on-click="${_on('_mtsEdit','')}">+ ${t('mtsAdd')}</button>
      <button type="button" class="btn-sm btn-primary" data-on-click="${_on('_mtsMEdit','')}">+ ${t('mtsAddMentor')}</button>
      <button type="button" class="btn-sm btn-secondary" id="mts-copy" data-on-click="${_on('_mtsCopy')}">${t('mtsCopy')}</button></div></div>
    ${v==='mentors'?(M.slice().sort((a,b)=>(a.status==='active'?0:1)-(b.status==='active'?0:1)||String(b.created_at).localeCompare(String(a.created_at))).map(x=>_mtsMentorRow(x,O)).join('')||_emptyState(t('mtsNoMentors')))
      :list.map(p=>_mtsCard(p,O,K,help.has(p.id))).join('')||_emptyState(t('mtsEmpty'))}</div>`;
}
function _mtsTab(k){S._mtsView=k;renderCommunity();}
// A registered mentor: what they told us, and their offers and matches so far.
function _mtsMentorRow(x,O){
  const mine=O.filter(o=>o.mentor_id===x.customer_id),live=mine.filter(o=>o.status==='offered'||o.status==='proposed').length,on=mine.filter(o=>o.status==='matched').length;
  const P=(S._mts&&S._mts.p)||[],nums=mine.filter(o=>o.status==='offered'||o.status==='proposed'||o.status==='matched').map(o=>(P.find(p=>p.id===o.profile_id)||{}).num).filter(Boolean);
  const line=[x.work,x.places].filter(Boolean).map(esc).join(' · ');
  const acts=x.status==='active'?[_mtsBtn('editBtn','_mtsMEdit',x.customer_id),_mtsBtn('mtsMRemove','_mtsMQuit',x.customer_id)]:[_mtsBtn('mtsMRejoin','_mtsMEdit',x.customer_id)];
  return`<div class="mts-card${x.status==='active'?'':' off'}"><div class="mts-head">${_mtsPerson(x.customer_id)}<span class="mts-st mts-mt-${esc(x.status)}">${esc(t(x.status==='active'?'mtsMActive':'mtsMLeft'))}</span>
      <span class="am-meta">${esc(t('mtsJoined').replace('{0}',_mtsWhen(x.created_at)))}</span></div>
    ${_mtsMember(x.customer_id)?'':`<div class="mts-warn">${esc(t('mtsNotMember'))}</div>`}
    <div class="mts-prof"><b>${esc(x.university)}</b> · ${esc(x.field)}</div>${line?`<div class="am-meta">${line}</div>`:''}
    ${_mtsChips(x.helps,MTS_HELP_K)}<div class="mts-text">${esc(x.about)}</div>
    <div class="am-meta">${esc(t('mtsMCounts').replace('{0}',live).replace('{1}',on))}${nums.length?' · '+esc(nums.map(n=>t('mtsProfileN').replace('{0}',n)).join(', ')):''}</div>
    <div class="cmy-am-tacts">${acts.join('')}</div></div>`;
}
function _mtsAttention(o,K){
  const last=s=>K.find(k=>k.offer_id===o.id&&k.side===s);
  return['mentor','student'].some(s=>{const k=last(s);if(k&&k.answer==='help')return true;
    const due=k?+new Date(k.at)+30*864e5:+new Date(o.matched_at)+14*864e5;return Date.now()>due+7*864e5;});
}
function _mtsBtn(key,fn,a,b,cls){return`<button type="button" class="btn-sm ${cls||'btn-secondary'}" data-on-click="${_on(fn,a,b)}">${t(key)}</button>`;}
function _mtsCard(p,O,K,warn){
  const offers=O.filter(o=>o.profile_id===p.id),live=offers.filter(o=>o.status==='offered'||o.status==='proposed'||o.status==='matched'),past=offers.filter(o=>!live.includes(o));
  const rank={matched:0,proposed:1,offered:2};live.sort((a,b)=>rank[a.status]-rank[b.status]||String(a.created_at).localeCompare(String(b.created_at)));
  const pref=p.gender_pref==='female'?t('mtsPrefF'):p.gender_pref==='male'?t('mtsPrefM'):'';
  const acts=[];
  if(p.status==='pending')acts.push(_mtsBtn('mtsPublish','_mtsSet',p.id,'open','btn-primary'),_mtsBtn('mtsDecline','_mtsSet',p.id,'declined'));
  if(p.status==='matched')acts.push(_mtsBtn('mtsFindAnother','_mtsSet',p.id,'open'));
  if(p.status==='open'||p.status==='matched')acts.push(_mtsBtn('mtsCloseP','_mtsSet',p.id,'closed'));
  if(p.status==='closed'||p.status==='declined')acts.push(_mtsBtn('mtsReopen','_mtsSet',p.id,'open'));
  else acts.push(_mtsBtn('mtsAddOffer','_mtsOfAdd',p.id));
  acts.push(_mtsBtn('editBtn','_mtsEdit',p.id));
  const notMember=!_mtsMember(p.customer_id);
  return`<div class="mts-card${warn?' warn':''}" data-mts="${esc(p.id)}">
    <div class="mts-head"><b>${esc(p.num?t('mtsProfileN').replace('{0}',p.num):t('mtsRequest'))}</b><span class="mts-st mts-st-${esc(p.status)}">${esc(_mtsLbl(MTS_ST_K,p.status))}</span>
      <span class="am-meta">${esc(t(p.source==='staff'?'mtsSrcStaff':'mtsSrcSelf'))} · ${esc(_mtsWhen(p.created_at))}</span></div>
    <div class="mts-prof"><b>${esc(p.university)}</b> · ${esc(p.field)}</div>
    <div class="am-meta">${esc(p.city)}, ${esc(_mtsCountry(p.country))} · ${esc(t('mtsClassOf').replace('{0}',p.class_year))}</div>
    ${_mtsChips(p.helps,MTS_HELP_K)}${p.goal?`<div class="mts-text">${esc(p.goal)}</div>`:''}
    <div class="mts-who"><span class="mts-k">${t('mtsStudent')}</span>${_mtsPerson(p.customer_id)}${pref?` <span class="mts-pref">${esc(pref)}</span>`:''}</div>
    ${notMember?`<div class="mts-warn">${esc(t('mtsNotMember'))}</div>`:''}
    ${p.staff_note?`<div class="mts-text am-meta">${esc(p.staff_note)}</div>`:''}
    <div class="cmy-am-tacts">${acts.join('')}${_appCustBtn(_custById(p.customer_id)&&p.customer_id)}</div>
    <div class="mts-offers"><div class="mts-k">${esc(t('mtsOffersN').replace('{0}',live.length))}</div>${live.map(o=>_mtsOffer(p,o,K)).join('')}
      ${past.length?`<details class="mts-past"><summary>${esc(t('mtsPastN').replace('{0}',past.length))}</summary>${past.map(o=>_mtsOffer(p,o,K)).join('')}</details>`:''}</div></div>`;
}
function _mtsOffer(p,o,K){
  const c=_custById(o.mentor_id),miss=p.gender_pref!=='any'&&c&&c.gender&&c.gender!==p.gender_pref;
  const acts=[],shut=p.status==='closed'||p.status==='declined'||p.status==='pending';
  if(o.status==='offered'&&!shut)acts.push(_mtsBtn('mtsPropose','_mtsPropose',o.id,'','btn-primary'));
  if(o.status==='offered')acts.push(_mtsBtn('mtsDeclineOffer','_mtsOfSet',o.id,'declined'));
  if(o.status==='proposed')acts.push(_mtsBtn('mtsMarkAccepted','_mtsOfSet',o.id,'matched'),_mtsBtn('mtsTakeBack','_mtsOfSet',o.id,'offered'));
  if(o.status==='matched')acts.push(_mtsBtn('mtsEndMatch','_mtsOfSet',o.id,'ended'));
  const by=o.ended_by&&MTS_BY_K[o.ended_by]?' · '+t(MTS_BY_K[o.ended_by]):'';
  return`<div class="mts-offer${o.status==='matched'?' on':''}">
    <div class="mts-head">${_mtsPerson(o.mentor_id)}<span class="mts-st mts-of-${esc(o.status)}">${esc(_mtsLbl(MTS_OF_K,o.status)+by)}</span>${miss?`<span class="mts-warn">${esc(t('mtsGenderWarn'))}</span>`:''}</div>
    ${_mtsChips(o.links,MTS_LINK_K)}${_mtsChips(o.helps,MTS_HELP_K)}<div class="mts-text">${esc(o.note)}</div>
    ${o.summary?`<div class="am-meta">${esc(t('mtsShown').replace('{0}',o.summary))}</div>`:''}
    ${o.status==='matched'?_mtsChecks(o,K):''}
    ${acts.length?`<div class="cmy-am-tacts">${acts.join('')}</div>`:''}</div>`;
}
function _mtsChecks(o,K){
  const one=s=>{const k=K.find(x=>x.offer_id===o.id&&x.side===s);
    return`<span class="mts-chk${k&&k.answer==='help'?' bad':''}">${esc(t(s==='mentor'?'mtsMentor':'mtsStudent'))}: ${esc(k?_mtsLbl(MTS_CHK_K,k.answer)+' · '+_mtsWhen(k.at):t('mtsChkNone'))}</span>`;};
  return`<div class="mts-chks"><span class="am-meta">${esc(t('mtsMatchedOn').replace('{0}',_mtsWhen(o.matched_at)))}</span>${one('mentor')}${one('student')}</div>`;
}

// ── Writes ────────────────────────────────────────────────────────────────────────────────────────
async function _mtsSet(id,status){
  const shut=status==='closed'||status==='declined';
  if(shut&&!(await askConfirm({title:t(status==='declined'?'mtsDeclineQ':'mtsClosePQ'),confirmLabel:t(status==='declined'?'mtsDecline':'mtsCloseP'),confirmClass:'btn-red'})))return;
  if(await _wr(sb.from('mentor_profiles').update({status}).eq('id',id),'mentorship'))return;
  if(shut){ // the live offers end with it
    await _wr(sb.from('mentor_offers').update({status:'ended',ended_by:'staff'}).eq('profile_id',id).eq('status','matched'),'mentorship');
    await _wr(sb.from('mentor_offers').update({status:'declined',ended_by:'staff'}).eq('profile_id',id).in('status',['offered','proposed']),'mentorship');
  }
  _mtsLog(()=>_mtsLbl(MTS_ST_K,status),id);
  _mtsLoad(true);
}
// Every mentorship change staff make leaves an Activity log line, as adding or removing a mentor does (app71-8).
function _mtsLog(what,pid,cid){ // what: a function giving the words, so the line keeps their keys (_lgw)
  const p=((S._mts&&S._mts.p)||[]).find(x=>x.id===pid)||{},who=cid||p.customer_id,c=who?_custById(who):null;
  logAction(_lgw(()=>`${t('mtsTitle')}: ${what()}: ${p.num?t('mtsProfileN').replace('{0}',p.num):t('mtsRequest')}${c&&c.name?' · '+c.name:''}`),{k:'mentor',e:'customer',id:who||pid});
}
// The profile ids among `ids` that still hold a matched offer, read live: the device's copy can be minutes old (app71-2).
// null when the read fails.
async function _mtsStillMatched(ids){
  if(!ids.length)return[];
  let r;try{r=await sb.from('mentor_offers').select('profile_id').in('profile_id',ids).eq('status','matched');}catch(e){r={error:e};}
  return r&&!r.error&&Array.isArray(r.data)?r.data.map(x=>x.profile_id):null;
}
async function _mtsOfSet(id,status){
  const o=((S._mts&&S._mts.o)||[]).find(x=>x.id===id);if(!o)return;
  const ask={declined:['mtsDeclineOfferQ','mtsDeclineOffer','btn-red'],matched:['mtsMarkAcceptedQ','mtsMarkAccepted','btn-primary'],ended:['mtsEndMatchQ','mtsEndMatch','btn-red']}[status];
  if(ask&&!(await askConfirm({title:t(ask[0]),confirmLabel:t(ask[1]),confirmClass:ask[2]})))return;
  const patch={status,by_staff:(_opName()||'Staff').slice(0,60)};
  if(status==='declined'||status==='ended')patch.ended_by='staff';
  if(await _wr(sb.from('mentor_offers').update(patch).eq('id',id).eq('status',o.status),'mentorship'))return;
  // A match staff end leaves the student looking again, as when a mentor steps back.
  if(status==='ended'){const live=await _mtsStillMatched([o.profile_id]);
    const others=live?live.length>0:((S._mts&&S._mts.o)||[]).some(x=>x.profile_id===o.profile_id&&x.id!==id&&x.status==='matched');
    if(!others)await _wr(sb.from('mentor_profiles').update({status:'open'}).eq('id',o.profile_id).eq('status','matched'),'mentorship');}
  _mtsLog(()=>`${t('mtsMentor')} · ${_mtsLbl(MTS_OF_K,status)}`,o.profile_id,o.mentor_id);
  _mtsLoad(true);
}

// Propose: the student sees the offer's chips and this one line, never a name.
function _mtsDlg(id,title,body,go,goLbl){
  const m=document.getElementById('confirm-modal');if(!m)return;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_backdropOnly",_EV,_EL,"closeConfirm")}">
    <div class="confirm-box mts-box" role="dialog" aria-modal="true" aria-labelledby="${id}-t">
      <div class="chrome-dh10"><div class="chrome-dt" id="${id}-t">${esc(title)}</div><button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button></div>
      <div class="chrome-dbody mts-form" id="${id}">${body}</div>
      <div class="mts-err" id="${id}-err" role="alert"></div>
      <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button>
        <button type="button" class="btn-primary chrome-mw100" id="${id}-go" data-on-click="${_on(go)}">${t(goLbl)}</button></div>
    </div></div>`;
}
function _mtsPropose(id){
  const m=S._mts,o=m&&(m.o||[]).find(x=>x.id===id),p=o&&(m.p||[]).find(x=>x.id===o.profile_id);if(!o||!p)return;
  const c=_custById(o.mentor_id),miss=p.gender_pref!=='any'&&c&&c.gender&&c.gender!==p.gender_pref;
  S._mtsProp=id;
  _mtsDlg('mts-pr',t('mtsProposeTitle'),`<div class="am-meta">${esc(t('mtsProposeBody'))}</div>
    ${miss?`<div class="mts-warn">${esc(t('mtsGenderWarn'))}</div>`:''}
    <div class="form-group"><label for="mts-sum">${t('mtsSummaryLbl')}</label><input id="mts-sum" type="text" maxlength="160" value="${esc(o.summary||'')}" placeholder="${esc(t('mtsSummaryPh'))}"></div>`,'_mtsProposeGo','mtsPropose');
  const f=document.getElementById('mts-sum');if(f)f.focus();
}
async function _mtsProposeGo(){
  const id=S._mtsProp,v=String((document.getElementById('mts-sum')||{}).value||'').trim();if(!id)return;
  const go=document.getElementById('mts-pr-go');if(go)go.disabled=true;
  const bad=await _wr(sb.from('mentor_offers').update({status:'proposed',summary:v||null,by_staff:(_opName()||'Staff').slice(0,60)}).eq('id',id).eq('status','offered'),'mentorship');
  if(go)go.disabled=false;
  if(bad)return;
  {const o=((S._mts&&S._mts.o)||[]).find(x=>x.id===id);_mtsLog(()=>t('mtsOfProposed'),o&&o.profile_id,o&&o.mentor_id);}
  closeConfirm();_mtsLoad(true);
}

// Add or change a profile. A new one names the student's account and needs their agreement; published at once unless
// staff untick it.
function _mtsEdit(id){
  const p=id?((S._mts&&S._mts.p)||[]).find(x=>x.id===id):null;
  S._mtsEd={id:p?p.id:'',cid:p?p.customer_id:''};
  const yr=new Date().getFullYear(),cy=p?p.class_year:yr;
  // The stored year is offered too, outside this year's window (bug hunt 2026-11-18, app50-4): the first option showed,
  // and any save wrote it over the class year.
  const ys=[yr-2,yr-1,yr,yr+1,yr+2,yr+3];if(p&&Number.isInteger(Number(cy))&&!ys.includes(Number(cy)))ys.push(Number(cy));ys.sort((a,b)=>a-b);
  const years=ys.map(y=>`<option value="${y}"${y===Number(cy)?' selected':''}>${y}</option>`).join('');
  const r=p&&NATIONALITIES.find(x=>x[0]===p.country),once=_selOnce(r?r[1]:'');
  const codeOf=Object.fromEntries(NATIONALITIES.map(([k,n])=>[n,k]));
  const nm=_natFor(S.lang||'en'),ctry=`<option value=""></option>${nm.list.map(n=>`<option value="${esc(codeOf[n]||'')}"${once(n)?' selected':''}>${esc(nm.lab[n]||n)}</option>`).join('')}`;
  const on=p?p.helps:[],pref=p?p.gender_pref:'any',inp=_mtsInp,fg=_mtsFg;
  _mtsDlg('mts-ed',t(p?'mtsEditTitle':'mtsAddTitle'),[
    p?`<div class="mts-who"><span class="mts-k">${t('mtsStudent')}</span>${_mtsPerson(p.customer_id)}</div>`
      :`<div class="form-group"><label for="mts-q">${t('mtsStudent')}</label><input id="mts-q" type="search" autocomplete="off" placeholder="${esc(t('mtsFindPh'))}" data-on-input="${_on('_mtsFind',_P('value'))}"><div id="mts-res" class="mts-res"></div></div>`,
    fg('uni',t('mtsUni'),inp('uni',p&&p.university,100)),
    fg('field',t('mtsField'),inp('field',p&&p.field,100)),
    `<div class="mts-2">${fg('city',t('mtsCity'),inp('city',p&&p.city,60))}${fg('country',t('mtsCountry'),`<select id="mts-country" aria-labelledby="mts-l-country">${ctry}</select>`)}</div>`,
    `<div class="mts-2">${fg('year',t('mtsYear'),`<select id="mts-year" aria-labelledby="mts-l-year">${years}</select>`)}${fg('num',t('mtsNum'),`<input id="mts-num" type="text" data-num min="1" max="99999" inputmode="numeric" value="${p&&p.num?p.num:''}" aria-labelledby="mts-l-num">`)}</div>`,
    _mtsPicks('h',MTS_HELPS,MTS_HELP_K,on,t('mtsHelpsLbl')),
    fg('goal',t('mtsGoal'),`<textarea id="mts-goal" maxlength="200" rows="2" aria-labelledby="mts-l-goal">${esc((p&&p.goal)||'')}</textarea>`),
    fg('pref',t('mtsPrefLbl'),`<select id="mts-pref" aria-labelledby="mts-l-pref">${[['any','mtsPrefAny'],['female','mtsPrefF'],['male','mtsPrefM']].map(([v,k])=>`<option value="${v}"${v===pref?' selected':''}>${esc(t(k))}</option>`).join('')}</select>`),
    fg('note',t('mtsNote'),`<textarea id="mts-note" maxlength="500" rows="2" aria-labelledby="mts-l-note">${esc((p&&p.staff_note)||'')}</textarea>`),
    p?'':`<label class="mts-tick"><input type="checkbox" id="mts-ok"><span>${esc(t('mtsConsent'))}</span></label>
      <label class="mts-tick"><input type="checkbox" id="mts-pub" checked><span>${esc(t('mtsPublishNow'))}</span></label>`,
  ].join(''),'_mtsSave','saveBtn');
}
// The dialogs' pieces: a labelled field (the input's id is mts-<k>), and a group of chips (mts-<g>) read by _mtsPicked.
function _mtsInp(k,v,max){return`<input id="mts-${k}" type="text" maxlength="${max}" value="${esc(v||'')}" aria-labelledby="mts-l-${k}">`;}
function _mtsFg(k,lbl,ctl){return`<div class="form-group"><label id="mts-l-${k}" for="mts-${k}">${esc(lbl)}</label>${ctl}</div>`;}
function _mtsPicks(g,keys,K,on,lbl){
  return`<div class="form-group"><span class="mts-k" id="mts-${g}-l">${esc(lbl)}</span><div class="mts-picks" id="mts-${g}" role="group" aria-labelledby="mts-${g}-l">${keys.map(k=>`<button type="button" class="am-pick${on.includes(k)?' on':''}" aria-pressed="${on.includes(k)}" data-k="${k}" data-on-click="${_on('_mtsPick',_EL)}">${esc(t(K[k]))}</button>`).join('')}</div></div>`;
}
function _mtsPicked(g){return[...document.querySelectorAll(`#mts-${g} .am-pick[aria-pressed="true"]`)].map(b=>b.getAttribute('data-k'));}
function _mtsPick(el){if(!el)return;const on=el.getAttribute('aria-pressed')!=='true';el.setAttribute('aria-pressed',String(on));el.classList.toggle('on',on);}
// The account search of both Add dialogs: w '' for a student (mts-q / mts-res), 'm' for a mentor (mts-mq / mts-mres), where
// an account already registered says so and opens its registration when chosen.
function _mtsFind(q,w){
  w=w||'';const box=document.getElementById(`mts-${w}res`),ed=w?S._mtsMEd:S._mtsEd,M=(w&&S._mts&&S._mts.m)||[];if(!box)return;
  q=String(q||'').trim();
  if(q.length<2){box.innerHTML='';return;}
  const hits=_sxTop(_custLiveRows(S.customers||[]).filter(c=>_dkXAcctHit(c,q)),q,8);
  box.innerHTML=hits.map(c=>{const x=M.find(r=>r.customer_id===c.id);
    return`<button type="button" class="mts-hit${ed&&ed.cid===c.id?' on':''}" data-on-click="${_on('_mtsChoose',c.id,w)}"><b>${esc(c.name||'')}</b><span class="am-meta" dir="ltr">${esc(c.phone||c.email||'')}</span>${x?`<span class="am-meta">${esc(t(x.status==='active'?'mtsIsMentor':'mtsMLeft'))}</span>`:''}${_mtsMember(c.id)?'':`<span class="mts-warn">${esc(t('mtsNotMemberShort'))}</span>`}</button>`;}).join('')||`<div class="am-meta">${esc(t('gsNone'))}</div>`;
}
function _mtsChoose(cid,w){
  w=w||'';const ed=w?S._mtsMEd:S._mtsEd;if(!ed)return;
  if(w&&((S._mts&&S._mts.m)||[]).some(r=>r.customer_id===cid)){_mtsMEdit(cid);return;}
  ed.cid=cid;
  const c=_custById(cid),q=document.getElementById(`mts-${w}q`);if(q&&c)q.value=c.name||'';
  const box=document.getElementById(`mts-${w}res`);
  if(box)box.innerHTML=`<div class="mts-who">${_mtsPerson(cid)}</div>${_mtsMember(cid)?'':`<div class="mts-warn">${esc(t('mtsNotMember'))}</div>`}`;
}
async function _mtsSave(){
  const ed=S._mtsEd,errEl=document.getElementById('mts-ed-err');if(!ed)return;
  const val=k=>String((document.getElementById('mts-'+k)||{}).value||'').trim();
  const helps=_mtsPicked('h');
  const row={university:val('uni'),field:val('field'),city:val('city'),country:val('country'),class_year:Number(val('year')),helps,
    goal:val('goal')||null,gender_pref:val('pref')||'any',staff_note:val('note')||null};
  const num=val('num');if(num)row.num=Number(num);
  const say=k=>{if(errEl)errEl.textContent=t(k);};
  if(!ed.id&&!ed.cid)return say('mtsNeedStudent');
  if(row.university.length<2||row.field.length<2||!row.city||!row.country||!helps.length)return say('mtsNeedAll');
  if(num&&!(row.num>=1&&row.num<=99999&&Number.isInteger(row.num)))return say('mtsNeedAll');
  if(!ed.id&&!(document.getElementById('mts-ok')||{}).checked)return say('mtsNeedConsent');
  if(errEl)errEl.textContent='';
  const go=document.getElementById('mts-ed-go');if(go)go.disabled=true;
  let r;
  try{
    if(ed.id)r=await sb.from('mentor_profiles').update(row).eq('id',ed.id);
    else r=await sb.from('mentor_profiles').insert({...row,customer_id:ed.cid,source:'staff',by_staff:(_opName()||'Staff').slice(0,60),consent_at:new Date().toISOString(),
      status:(document.getElementById('mts-pub')||{}).checked?'open':'pending'});
  }catch(e){r={error:e};}
  if(go)go.disabled=false;
  if(r&&r.error&&String(r.error.code)==='23505')return say(/num/.test(String(r.error.message||''))?'mtsDupNum':'mtsDupStudent');
  if(_writeErr(r,'mentorship'))return;
  {const p=ed.id?((S._mts&&S._mts.p)||[]).find(x=>x.id===ed.id):null,who=ed.cid||(p&&p.customer_id),c=who?_custById(who):null;
    logAction(_lgw(()=>`${t('mtsTitle')}: ${t(ed.id?'mtsEditTitle':'mtsAddTitle')}: ${p&&p.num?t('mtsProfileN').replace('{0}',p.num):(c&&c.name)||who||''}`),{k:'mentor',e:'customer',id:who||ed.id});}
  closeConfirm();_mtsLoad(true);
}

// Add a mentor by hand, or change one (the user, 2026-11-13: "let the staff be able to add mentors or mentees manually"):
// the member's account and what the app's own registration asks (mentor_join), with their agreement ticked by staff for a
// new mentor or one who had left (Add again). Staff write mentor_mentors directly, as they write the profiles; the member
// then finds "You as a mentor" on their Mentorship page. The table has no column for who added a mentor, so the log says.
function _mtsMEdit(cid){
  const x=cid?((S._mts&&S._mts.m)||[]).find(r=>r.customer_id===cid):null,back=!!x&&x.status!=='active';
  S._mtsMEd={cid:x?x.customer_id:'',edit:!!x,back};
  _mtsDlg('mts-me',t(x?(back?'mtsMRejoin':'mtsMEditTitle'):'mtsAddMentor'),[
    x?`<div class="mts-who"><span class="mts-k">${t('mtsMentor')}</span>${_mtsPerson(x.customer_id)}</div>`
      :`<div class="form-group"><label for="mts-mq">${t('mtsMentor')}</label><input id="mts-mq" type="search" autocomplete="off" placeholder="${esc(t('mtsFindPh'))}" data-on-input="${_on('_mtsFind',_P('value'),'m')}"><div id="mts-mres" class="mts-res"></div></div>`,
    _mtsFg('muni',t('mtsMUni'),_mtsInp('muni',x&&x.university,160)),
    _mtsFg('mfield',t('mtsMField'),_mtsInp('mfield',x&&x.field,120)),
    _mtsFg('mwork',t('mtsMWork'),_mtsInp('mwork',x&&x.work,120)),
    _mtsFg('mplaces',t('mtsMPlaces'),_mtsInp('mplaces',x&&x.places,160)),
    _mtsPicks('mh',MTS_HELPS,MTS_HELP_K,x&&Array.isArray(x.helps)?x.helps:[],t('mtsMHelps')),
    _mtsFg('mabout',t('mtsMAbout'),`<textarea id="mts-mabout" maxlength="500" rows="3" aria-labelledby="mts-l-mabout">${esc((x&&x.about)||'')}</textarea>`),
    x&&!back?'':`<label class="mts-tick"><input type="checkbox" id="mts-mok"><span>${esc(t('mtsMConsent'))}</span></label>`,
  ].join(''),'_mtsMSave','saveBtn');
}
async function _mtsMSave(){
  const ed=S._mtsMEd,errEl=document.getElementById('mts-me-err');if(!ed)return;
  const val=k=>String((document.getElementById('mts-'+k)||{}).value||'').trim(),now=new Date().toISOString();
  const row={university:val('muni'),field:val('mfield'),work:val('mwork')||null,places:val('mplaces')||null,helps:_mtsPicked('mh'),about:val('mabout'),updated_at:now};
  const say=k=>{if(errEl)errEl.textContent=t(k);};
  if(!ed.cid)return say('mtsNeedMentor');
  if(row.university.length<2||row.field.length<2||!row.helps.length||!row.about)return say('mtsMNeedAll');
  const ok=document.getElementById('mts-mok');
  if(ok&&!ok.checked)return say('mtsNeedMConsent');
  if(errEl)errEl.textContent='';
  if(ok)Object.assign(row,{status:'active',consent_at:now,left_at:null});
  const go=document.getElementById('mts-me-go');if(go)go.disabled=true;
  let r;
  try{r=ed.edit?await sb.from('mentor_mentors').update(row).eq('customer_id',ed.cid):await sb.from('mentor_mentors').insert({...row,customer_id:ed.cid});}catch(e){r={error:e};}
  if(go)go.disabled=false;
  if(r&&r.error&&String(r.error.code)==='23505')return say('mtsMDup');
  if(_writeErr(r,'mentorship'))return;
  if(ok){const c=_custById(ed.cid);logAction(_lgw(()=>`${t('mtsTitle')}: ${t('mtsAddMentor')}: ${(c&&c.name)||ed.cid}`),{k:'mentor',e:'customer',id:ed.cid});}
  closeConfirm();_mtsLoad(true);
}
// Staff take a mentor off the programme, as mentor_quit does for the member: their offers are declined, their matches end,
// and each student left without a mentor is open again.
async function _mtsMQuit(cid){
  if(!(await askConfirm({title:t('mtsMRemoveQ'),confirmLabel:t('mtsMRemove'),confirmClass:'btn-red'})))return;
  const now=new Date().toISOString(),O=(S._mts&&S._mts.o)||[];
  if(await _wr(sb.from('mentor_mentors').update({status:'left',left_at:now,updated_at:now}).eq('customer_id',cid).eq('status','active'),'mentorship'))return;
  // The students to reopen are those whose match the server just ended (the rows it returns), with the device's copy
  // beside them: a match made since the last read was ended too, and its profile stayed Matched (app71-2).
  let en;try{en=await sb.from('mentor_offers').update({status:'ended',ended_by:'staff'}).eq('mentor_id',cid).eq('status','matched').select('profile_id');}catch(e){en={error:e};}
  _writeErr(en,'mentorship');
  const was=[...new Set([...O.filter(o=>o.mentor_id===cid&&o.status==='matched').map(o=>o.profile_id),...(en&&!en.error&&Array.isArray(en.data)?en.data.map(x=>x.profile_id):[])].filter(Boolean))];
  await _wr(sb.from('mentor_offers').update({status:'declined',ended_by:'staff'}).eq('mentor_id',cid).in('status',['offered','proposed']),'mentorship');
  const live=await _mtsStillMatched(was);
  const alone=was.filter(pid=>live?!live.includes(pid):!O.some(o=>o.profile_id===pid&&o.mentor_id!==cid&&o.status==='matched'));
  if(alone.length)await _wr(sb.from('mentor_profiles').update({status:'open'}).in('id',alone).eq('status','matched'),'mentorship');
  const c=_custById(cid);logAction(_lgw(()=>`${t('mtsTitle')}: ${t('mtsMRemove')}: ${(c&&c.name)||cid}`),{k:'mentor',e:'customer',id:cid});
  _mtsLoad(true);
}

// Add an offer by hand: a registered mentor who offered outside the app (the owner's WhatsApp post asks mentors to message
// the profile number). It lands as Offered, as one sent from the app, with the mentor's own consent time; Propose then
// shows it to the student.
const MTS_LINKS=['uni','field','city','industry','experience'];
function _mtsOfAdd(pid){
  const p=((S._mts&&S._mts.p)||[]).find(x=>x.id===pid);if(!p)return;
  S._mtsOf={pid,cid:''};
  _mtsDlg('mts-oa',t('mtsAddOffer'),[
    `<div class="form-group mts-prof"><b>${esc(p.num?t('mtsProfileN').replace('{0}',p.num):t('mtsRequest'))}</b> · ${esc(p.university)} · ${esc(p.field)}</div>`,
    `<div class="form-group"><label for="mts-oq">${t('mtsMentor')}</label><input id="mts-oq" type="search" autocomplete="off" placeholder="${esc(t('mtsFindPh'))}" data-on-input="${_on('_mtsOfFind',_P('value'))}"><div id="mts-ores" class="mts-res">${_mtsOfHits('')}</div></div>`,
    _mtsPicks('ol',MTS_LINKS,MTS_LINK_K,[],t('mtsOfLinks')),
    _mtsPicks('oh',MTS_HELPS,MTS_HELP_K,[],t('mtsMHelps')),
    _mtsFg('onote',t('mtsOfNote'),`<textarea id="mts-onote" maxlength="500" rows="3" aria-labelledby="mts-l-onote"></textarea>`),
  ].join(''),'_mtsOfSave','saveBtn');
}
// The registered mentors who may still offer on the profile: active, not the student, no live offer on it already.
function _mtsOfHits(q){
  const m=S._mts||{},of=S._mtsOf,p=of&&(m.p||[]).find(x=>x.id===of.pid);if(!p)return'';
  const act=(m.m||[]).filter(x=>x.status==='active');
  if(!act.length)return`<div class="am-meta">${esc(t('mtsNoMentors'))}</div>`;
  const busy=new Set((m.o||[]).filter(o=>o.profile_id===p.id&&(o.status==='offered'||o.status==='proposed'||o.status==='matched')).map(o=>o.mentor_id));
  q=String(q||'').trim();
  const list=act.filter(x=>x.customer_id!==p.customer_id&&!busy.has(x.customer_id)).map(x=>[x,_custById(x.customer_id)]).filter(([,c])=>c&&(!q||_dkXAcctHit(c,q))).slice(0,8);
  return list.map(([x,c])=>`<button type="button" class="mts-hit${of.cid===c.id?' on':''}" data-on-click="${_on('_mtsOfChoose',c.id)}"><b>${esc(c.name||'')}</b><span class="am-meta">${esc(x.university)} · ${esc(x.field)}</span>${_mtsMember(c.id)?'':`<span class="mts-warn">${esc(t('mtsNotMemberShort'))}</span>`}</button>`).join('')||`<div class="am-meta">${esc(t('gsNone'))}</div>`;
}
function _mtsOfFind(q){const box=document.getElementById('mts-ores');if(box)box.innerHTML=_mtsOfHits(q);}
function _mtsOfChoose(cid){
  const of=S._mtsOf,m=S._mts||{};if(!of)return;of.cid=cid;
  const x=(m.m||[]).find(r=>r.customer_id===cid),p=(m.p||[]).find(r=>r.id===of.pid),c=_custById(cid),q=document.getElementById('mts-oq');
  if(q&&c)q.value=c.name||'';
  const miss=p&&p.gender_pref!=='any'&&c&&c.gender&&c.gender!==p.gender_pref;
  const box=document.getElementById('mts-ores');
  if(box)box.innerHTML=`<div class="mts-who">${_mtsPerson(cid)}</div>${miss?`<div class="mts-warn">${esc(t('mtsGenderWarn'))}</div>`:''}${_mtsMember(cid)?'':`<div class="mts-warn">${esc(t('mtsNotMember'))}</div>`}`;
  // The help the mentor registered with, picked when none is yet (as the app's own offer form starts).
  if(x&&!_mtsPicked('oh').length)document.querySelectorAll('#mts-oh .am-pick').forEach(b=>{const on=(x.helps||[]).includes(b.getAttribute('data-k'));b.setAttribute('aria-pressed',String(on));b.classList.toggle('on',on);});
}
async function _mtsOfSave(){
  const of=S._mtsOf,errEl=document.getElementById('mts-oa-err');if(!of)return;
  const say=k=>{if(errEl)errEl.textContent=t(k);};
  const links=_mtsPicked('ol'),helps=_mtsPicked('oh'),note=String((document.getElementById('mts-onote')||{}).value||'').trim();
  if(!of.cid)return say('mtsNeedMentor');
  if(!links.length||!helps.length||!note)return say('mtsOfNeedAll');
  if(errEl)errEl.textContent='';
  const m=S._mts||{},x=(m.m||[]).find(r=>r.customer_id===of.cid),p=(m.p||[]).find(r=>r.id===of.pid);
  const go=document.getElementById('mts-oa-go');if(go)go.disabled=true;
  let r;
  try{r=await sb.from('mentor_offers').insert({profile_id:of.pid,mentor_id:of.cid,links,helps,note,consent_at:(x&&x.consent_at)||null,by_staff:(_opName()||'Staff').slice(0,60)});}catch(e){r={error:e};}
  if(go)go.disabled=false;
  if(r&&r.error&&String(r.error.code)==='23505')return say('mtsOfDup');
  if(_writeErr(r,'mentorship'))return;
  const c=_custById(of.cid);logAction(_lgw(()=>`${t('mtsTitle')}: ${t('mtsAddOffer')}: ${p&&p.num?t('mtsProfileN').replace('{0}',p.num):t('mtsRequest')} · ${(c&&c.name)||of.cid}`),{k:'mentor',e:'customer',id:of.cid});
  closeConfirm();_mtsLoad(true);
}

// The open profiles as one WhatsApp message (the owner's own post, 2026-11-13), the way in to the app at its end. Since
// 2026-11-18 (the user: "i want mentees to be anonymous, only show their university and major") a profile is its number,
// university and field only, as the members' page shows it.
function _mtsCopy(){
  const P=((S._mts&&S._mts.p)||[]).filter(p=>p.status==='open'&&p.num).sort((a,b)=>a.num-b.num);
  const L=[`*${t('mtsWaHead')}*`,'']; // the members' page at the end is its first link (_bkFirst; the user, 2026-11-18: not on top)
  P.forEach(p=>{L.push(`*${t('mtsProfileN').replace('{0}',p.num)}*`,p.university,p.field,'');});
  L.push(t('mtsWaFoot').replace('{0}','__SITE_ORIGIN__/members'));
  const txt=_bkFirst(L.join('\n')),b=document.getElementById('mts-copy');
  const done=()=>{if(b){b.textContent=t('mtsCopied');setTimeout(()=>{if(b.isConnected)b.textContent=t('mtsCopy');},2000);}};
  try{navigator.clipboard.writeText(txt).then(done,()=>toast(t('errConnection'),'error'));}catch(e){toast(t('errConnection'),'error');}
}
