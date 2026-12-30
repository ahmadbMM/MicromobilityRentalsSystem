function _laFind(id){return(S._laApps||[]).find(a=>a.id===id)||null;}
// The learners on a sign-up (owner, 2026-09-28: several on one): who ('self' = the person who
// signed up, 'child', 'other' = another adult), name, age, gender, height and riding so far.
// A sign-up from before the learners column reads as its one learner.
function _laLearners(a){
  if(Array.isArray(a.learners)&&a.learners.length)return a.learners;
  return[{who:a.for_whom||'self',name:a.learner_name,age:a.learner_age,gender:a.learner_gender,height:a.learner_height,level:a.level}];
}
function _laName(a,l){return l.who==='self'?String(a.name||''):String(l.name||'');}
// A learner's age, gender, height and riding so far, as the card lists them; one not given
// says so with its name rather than dropping out (the owner, 2026-09-29: show the unanswered).
function _laLearnerBits(l){
  const none=k=>`<span class="ca-none">${esc((k?t(k)+': ':'')+t('caNoAnswer'))}</span>`;
  const has=v=>v!=null&&v!=='';
  return[
    has(l.age)?esc(_tnk('caAgeYears',l.age).replace('{0}',l.age)):none('acrColAge'),
    _caGender(l.gender)?esc(_caGender(l.gender)):none('caLblGender'),
    has(l.height)?esc(t('caHeightCm').replace('{0}',l.height)):none('caLblHeight'),
    has(l.level)?esc(t(LA_LEVEL[l.level]||'')||l.level):none(''),
  ];
}
const LA_WHO_TAG={self:'laSelfTag',child:'laChildTag',other:'laOtherTag'};
// Who the lesson is for, in one name: a single learner who is not the applicant, else the applicant.
function _laWho(a){const L=_laLearners(a);return L.length===1&&L[0].who!=='self'&&L[0].name?L[0].name:a.name;}
// The account a sign-up landed on, followed through a merge.
function _laAcctOf(a){
  let c=a&&a.customer_id?_custById(a.customer_id)||null:null;
  for(let i=0;c&&c.merged_into&&i<5;i++)c=_custById(c.merged_into)||null;
  return c;
}
// A sign-up that made an account which has since been deleted (the link is cleared with it).
function _laGone(a){return !!a&&(a.status==='scheduled'||a.status==='done')&&a.existing_account===false&&!a.customer_id;}
// The "Looks off" checks that apply to what a sign-up holds: the name, the email, the phone.
function _laSx(a){
  const out=[];
  try{_sxName(a.name,out);_sxEmail(a.email,out);_sxPhone({name:a.name,email:a.email,phone:a.phone},out,null);}catch(e){}
  return out;
}
// A priority on each sign-up (the owner, 2026-10-04: "allows staff to put a priority on each
// learning applicant, Critical High Medium Low"; learn_applications.priority, 20261004185500): four
// choices on a New or Scheduled card, the one picked filled in its colour; tapping it again takes
// it off. New lists the sign-ups by it, Critical first.
const LA_PRIO={critical:'laPrioCritical',high:'laPrioHigh',medium:'laPrioMedium',low:'laPrioLow'};
function _laPrioRank(a){const i=Object.keys(LA_PRIO).indexOf(a.priority);return i<0?9:i;}
function _laPrioRow(a){
  const cur=_own(LA_PRIO,a.priority)?a.priority:'';
  return`<div class="la-prio" role="radiogroup" aria-label="${esc(t('laPrioLbl'))}"><span class="la-prio-l">${t('laPrioLbl')}</span>${Object.keys(LA_PRIO).map(p=>`<button type="button" role="radio" class="la-prio-o${cur===p?' on':''}" data-prio="${p}" aria-checked="${cur===p}"${cur===p?` title="${esc(t('laPrioClearHint'))}"`:''} data-on-click="${_on("_laPrio",a.id,p)}">${t(LA_PRIO[p])}</button>`).join('')}</div>`;
}
// The list again in its order, the focus back on the choice it was on.
function _laPrioPaint(id,p){
  const l=document.getElementById('la-list');if(!l)return;
  const had=!!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('.la-prio'));
  l.innerHTML=_appList('la');
  if(had){const b=l.querySelector(`.la-row[data-learn-id="${CSS.escape(id)}"] .la-prio-o[data-prio="${p}"]`);if(b)b.focus();}
}
async function _laPrio(id,p){
  const a=_laFind(id);if(!a||!_own(LA_PRIO,p))return;
  const prev=_own(LA_PRIO,a.priority)?a.priority:null,next=prev===p?null:p; // a second tap takes it off
  a.priority=next;_laPrioPaint(id,p); // paint first
  if(await _wr(sb.from('learn_applications').update({priority:next}).eq('id',id),'learn priority')){(_laFind(id)||a).priority=prev;_laPrioPaint(id,p);return;}
  const who=_laWho(a),msg=_lgw(()=>next?t('laPrioToast').replace('{0}',who).replace('{1}',t(LA_PRIO[next])):t('laPrioClearToast').replace('{0}',who));
  pushUndo(msg,async()=>{
    if(await _wr(sb.from('learn_applications').update({priority:prev}).eq('id',id),'learn priority'))return false;
    (_laFind(id)||a).priority=prev;_laPrioPaint(id,prev||p); // the row as the list holds it now: a reload meanwhile replaced the one kept above
  });
  toast(msg,'success');
}
// ── The learn-to-ride ladder (new features build F21, 2026-11-13) ────────────────────────────────────────────────
// Four levels (balance, pedal, steer and brake, ride the circuit), four skills in each (learn_skills, named in the ten
// languages by migration 20261114082100). On a scheduled or done sign-up each learner carries a Skills button: the
// instructor ticks what the learner can do and writes one line of feedback (staff_learn_progress_set; learn_progress holds
// one row per learner of a sign-up). A skill not ticked reads "Practising": nothing is marked failed. The learner's account
// sees its own ladder in the booking app. A database without the tables shows no button.
const LLS_LV=['llsLv1','llsLv2','llsLv3','llsLv4'];
// Read from the list itself (_learnApplications), once for each read of the sign-ups: the sign-ups' own loader also runs
// for the bell on a rider's page, and stays as it was. The list is painted again when the read brings something new.
function _llsEnsure(){
  if(S._llsOff||S._llsBusy||!sb||!S._laAt||S._llsFor===S._laAt)return;
  S._llsBusy=true;S._llsFor=S._laAt;
  const was=JSON.stringify(S._lls||null);
  _llsLoad().then(()=>{S._llsBusy=false;if(JSON.stringify(S._lls||null)!==was)_appsCountSync();});
}
async function _llsLoad(){
  if(S._llsOff||!sb)return; // a database without the tables: not asked again on this page
  try{
    const had=S._lls&&S._lls.skills; // the skills are read once; the ticks with every read of the sign-ups
    const[sk,pr]=await Promise.all([
      had?{data:had}:sb.from('learn_skills').select('key,level,sort,name').eq('active',true).order('level').order('sort').order('key'),
      _pagedAll(()=>sb.from('learn_progress').select('application_id,learner_idx,learner_who,learner_name,skills,feedback,updated_at,updated_by').order('application_id').order('learner_idx'))]);
    if(_llsGone(sk.error)||_llsGone(pr.error)){S._llsOff=true;S._lls=null;return;}
    if(sk.error||pr.error)return; // a read that failed keeps the copy in hand
    S._lls=Array.isArray(sk.data)&&sk.data.length?{skills:sk.data,rows:pr.data||[]}:null;
  }catch(e){}
}
function _llsGone(e){return !!e&&(e.code==='PGRST205'||e.code==='42P01');}
// A row of ticks is its learner's own: it says who it was written for, and a pending sign-up sent again with other learners
// starts the learner now at that place afresh (the database reads it the same way).
function _llsKey(w,n){return w==='self'?'':String(n||'').trim().replace(/\s+/g,' ').toLowerCase();}
function _llsRow(a,i){
  const l=_laLearners(a)[i],r=S._lls&&l?S._lls.rows.find(x=>x.application_id===a.id&&x.learner_idx===i):null;
  if(!r)return null;
  const w=l.who||'self';
  return(r.learner_who||'self')===w&&_llsKey(w,r.learner_name)===_llsKey(w,l.name)?r:null;
}
function _llsName(s){const n=s&&s.name||{};return String(n[S.lang]||n.en||s.key||'');}
function _llsOn(a){return !!S._lls&&!!a&&(a.status==='scheduled'||a.status==='done');}
function _llsBtn(a,i){
  if(!_llsOn(a))return'';
  const r=_llsRow(a,i),tk=r&&r.skills||{},all=S._lls.skills,n=all.filter(s=>tk[s.key]).length;
  return` <button type="button" class="btn-secondary btn-sm la-skills" data-ll-idx="${i}" data-on-click="${_on("_llsOpen",a.id,i)}">${esc(t('llsBtn').replace('{0}',n).replace('{1}',all.length))}</button>`;
}
function _llsOpen(id,i){
  const a=_laFind(id),l=a&&_laLearners(a)[i];if(!l||!_llsOn(a))return;
  const r=_llsRow(a,i),tk=r&&r.skills||{},ro=!_editOk('community'),off=ro?' disabled':'';
  const lv=LLS_LV.map((k,n)=>{
    const sk=S._lls.skills.filter(s=>s.level===n+1);
    return sk.length?`<fieldset class="lls-lv" data-ll-level="${n+1}"><legend>${esc(t(k))}</legend>${sk.map(s=>`<label class="lls-sk"><input type="checkbox" class="lls-cb" value="${esc(s.key)}"${tk[s.key]?' checked':''}${off}><span class="lls-sk-n">${esc(_llsName(s))}</span><span class="lls-st">${t('llsPractising')}</span></label>`).join('')}</fieldset>`:'';
  }).join('');
  _wsDlg(t('llsTitle').replace('{0}',_laName(a,l)||t('caNoAnswer')),'',
    `<div class="lls-lvs">${lv}</div>
    <div class="form-group"><label for="lls-fb">${t('llsFb')}</label><input type="text" id="lls-fb" maxlength="200" value="${esc(r&&r.feedback||'')}"${off}></div>`,
    `<span class="cmy-f1"></span><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t(ro?'closeBtn':'cancelBtn')}</button>${ro?'':`<button type="button" class="btn-primary lls-save" data-on-click="${_on("_llsSave",id,i)}">${t('saveBtn')}</button>`}`);
}
async function _llsSave(id,i){
  const a=_laFind(id),l=a&&_laLearners(a)[i];if(!l||!_llsOn(a)||S._laWorking)return;
  const keys=[...document.querySelectorAll('#confirm-modal .lls-cb:checked')].map(b=>b.value),fb=_wsVal('lls-fb').replace(/\s+/g,' ').slice(0,200);
  S._laWorking=true;
  let res;try{res=await sb.rpc('staff_learn_progress_set',{p_app:id,p_idx:i,p_skills:keys,p_feedback:fb,p_by:_opName()||null});}catch(e){res={error:e};}
  S._laWorking=false;
  if(_caRpcErr(res))return _wsDlgErr('caErr');
  const d=res.data;
  if(!d.ok){closeConfirm();toast(t('laErrDecided'),'warning');_laLoad();return;}
  if(S._lls){
    const row={application_id:id,learner_idx:i,learner_who:l.who||'self',learner_name:l.who==='self'?'':String(l.name||''),skills:d.skills&&typeof d.skills==='object'?d.skills:{},feedback:typeof d.feedback==='string'?d.feedback:fb,updated_at:d.updated_at||new Date().toISOString(),updated_by:_opName()||null};
    const k=S._lls.rows.findIndex(r=>r.application_id===id&&r.learner_idx===i);
    if(k<0)S._lls.rows.push(row);else S._lls.rows[k]=row;
  }
  closeConfirm();
  const msg=_lgw(()=>t('llsSaved').replace('{0}',_laName(a,l)||_laWho(a)));
  logAction(msg);toast(msg,'success');
  renderCommunity();
}
function _laRow(a){
  const st=LA_STATUS[a.status]||{k:'',col:'var(--muted)'};
  const kv=_caKv;
  const when=[t('laSignedUp').replace('{0}',esc(fmtStamp(a.created_at))),..._apHideLine(a),..._apMergedLine('la',a)];
  if(a.submissions>1)when.push(_tnk('caSentTimes',a.submissions).replace('{0}',a.submissions));
  if(a.decided_at&&a.status!=='pending'){
    const key=a.status==='scheduled'?'laSetOn':a.status==='done'?'laDoneOn':'laCancelledOn';
    when.push(t(key).replace('{0}',esc(fmtStamp(a.decided_at)))+(a.decided_by?' · '+t('flgBy').replace('{0}',esc(a.decided_by)):''));
  }
  const lang=(LANGS.find(l=>l.code===a.lang)||{}).label||a.lang||'';
  // The person signing up (from 20260928235900): their age from the date of birth, as the community card shows it.
  let page=null;try{page=a.birth_date?_sxAgeAt(a.birth_date):null;}catch(e){}
  const learners=_laLearners(a);
  const acct=a.customer_id?_laAcctOf(a):(a.status==='pending'?_caAcct(a):null);
  const acctLink=acct?`<button type="button" class="ca-link" data-on-click="${_on("showEditCustomerModal",acct.id)}">${esc(acct.name||acct.email||acct.id)}</button>`:'';
  // A sign-up not yet scheduled has no existing_account (customer_learn_apply leaves it null; bug hunt 2026-11-18): its account is
  // named plainly (caHasAccount below), never "New account made" for an account the rider may have had for months.
  const note=_laGone(a)?`<div class="ca-acct">${t('laAcctGone')}</div>`
    :a.customer_id&&a.existing_account!=null?`<div class="ca-acct">${a.existing_account?t('laUsedExisting'):t('caMadeNew')}${acctLink?' · '+acctLink:''}</div>`
    :acct?`<div class="ca-acct">${t('caHasAccount').replace('{0}',acctLink)}</div>`:'';
  const lesson=a.lesson_at&&(a.status==='scheduled'||a.status==='done')
    ?`<div class="la-lesson">${esc(t('laLesson').replace('{0}',fmtStamp(a.lesson_at)+(a.lesson_place?' · '+a.lesson_place:'')))}</div>`:'';
  const sx=a.status==='pending'?_laSx(a):[];
  const id=a.id;
  const open=a.status==='pending'||a.status==='scheduled';
  // Ask for changes, and its message again while unanswered: every status (the owner, 2026-10-11).
  const fix=`<button type="button" class="btn-secondary btn-sm la-fix-btn" data-on-click="${_on("_caFxOpen",id,"la")}">${t('caFixBtn')}</button>${a.fix_token&&!a.fix_done_at?`<button type="button" class="btn-secondary btn-sm la-fix-msg" data-on-click="${_on("_laMsgShow",id,"fix")}">${t('caFixMsgBtn')}</button>`:''}`;
  const actions=a.status==='pending'
    ?`<button type="button" class="btn-primary btn-sm la-schedule" title="${esc(t('laSub'))}" data-on-click="${_on("_laSchedule",id)}">${t('laScheduleBtn')}</button>${fix}<button type="button" class="btn-secondary btn-sm la-cancel" data-on-click="${_on("_laCancel",id)}">${t('laCancelBtn')}</button>`
    :a.status==='scheduled'
      ?`<button type="button" class="btn-primary btn-sm la-msg" data-on-click="${_on("_laMsgOpen",id)}">${t('laMsgBtn')}</button><button type="button" class="btn-secondary btn-sm la-reschedule" data-on-click="${_on("_laSchedule",id)}">${t('laRescheduleBtn')}</button>${fix}<button type="button" class="btn-secondary btn-sm la-done" data-on-click="${_on("_laDone",id)}">${t('laDoneBtn')}</button>${a.existing_account===false&&a.customer_id?`<button type="button" class="btn-secondary btn-sm la-newpwd" data-on-click="${_on("_laNewPwd",id)}">${t('caNewPwdBtn')}</button>`:''}<button type="button" class="btn-secondary btn-sm la-cancel" data-on-click="${_on("_laCancel",id)}">${t('laCancelBtn')}</button>`
      :a.status==='cancelled'
        ?`<button type="button" class="btn-secondary btn-sm la-reopen" data-on-click="${_on("_laReopen",id)}">${t('laReopenBtn')}</button>`:'';
  return `<div class="ca-row la-row" data-learn-id="${esc(a.id)}" data-status="${esc(a.status)}"${_own(LA_PRIO,a.priority)?` data-prio="${a.priority}"`:''}>
    <div class="ca-head">
      <div class="cmy-f1m0"><div class="ca-name">${esc(a.name)}</div><div class="ca-when">${when.join(' · ')}</div></div>
      <span class="ca-status cmy-st" data-cssv="${_cssv({'--cmy-st':st.col})}"><span class="ca-dot cmy-st-dot"></span>${st.k?t(st.k):esc(a.status)}</span>
    </div>
    ${open?_laPrioRow(a):''}
    ${lesson}
    <div class="la-learners">
      <div class="la-learners-h">${esc(t('laLearnersN').replace('{0}',learners.length))}</div>
      <ul>${learners.map((l,i)=>`<li class="la-learner" data-who="${esc(l.who)}"><b>${_laName(a,l)?esc(_laName(a,l)):`<span class="ca-none">${esc(t('caNoAnswer'))}</span>`}</b> <span class="la-kid">${t(LA_WHO_TAG[l.who]||'laOtherTag')}</span> <span class="la-learner-d">${_laLearnerBits(l).join(' · ')}</span>${_llsBtn(a,i)}</li>`).join('')}</ul>
    </div>
    <div class="ca-grid">
      ${kv(t('caLblPhone'),a.phone?`<bdi dir="ltr">${_pii('phone',a.phone,a.customer_id,'app:'+a.id)}</bdi>`:'')}
      ${kv(t('waLabel'),a.whatsapp_same===true?esc(t('waSame')):a.whatsapp_same===false&&a.whatsapp?`<bdi dir="ltr">${_pii('wa',a.whatsapp,a.customer_id,'app:'+a.id)}</bdi>`:'')}
      ${kv(t('caLblEmail'),a.email?`<bdi dir="ltr">${_pii('email',a.email,a.customer_id,'app:'+a.id)}</bdi>`:'')}
      ${kv(t('caLblBorn'),a.birth_date?_pii('born',a.birth_date,a.customer_id,'app:'+a.id)+(page!=null?' · '+esc(_tnk('caAgeYears',page).replace('{0}',page)):''):'')}
      ${kv(t('caLblGender'),esc(_caGender(a.gender)))}
      ${kv(t('caLblNat'),a.nationality?esc(nationalityLabel(a.nationality)):'')}
      ${kv(t('caLblHeight'),a.height?esc(t('caHeightCm').replace('{0}',a.height)):'')}
      ${kv(t('caLblProf'),esc(a.profession||''))}
      ${kv(t('caLblWork'),esc(a.workplace||''))}
      ${kv(t('heardLabel'),esc(heardLabel(a.heard_from)))}
      ${_caSocKv(a,_apAcct('la',a))}
      ${kv(t('caLblNews'),_caNews(a.ride_news))}
      ${kv(t('caLblLang'),esc(lang))}
    </div>
    <div class="la-notes${a.notes?'':' la-notes-none'}"><span>${t('laLblNotes')}</span>${esc(a.notes||t('caNoAnswer'))}</div>
    ${_caFixNote(a)}
    ${note}
    ${acct&&_apSpOn('la')?_spLine(acct.id):''}
    ${sx.length?`<div class="ca-sx">${esc(t('sxFilterBtn'))}: ${sx.map(s=>esc(_sxText(s))).join(' · ')}</div>`:''}
    ${_laChecks(a)}
    ${_scCardHtml('learn_app',a.id)}
    <div class="ca-actions">${actions}${_appCustBtn(acct&&acct.id)}${open?'':fix}${_apContact(a)}${_apHistBtn('la',a)}${_apHideBtn('la',a)}</div>
    ${_apHistHtml('la',a)}
  </div>`;
}
// Handlers of the markup below.
function _on__learnApplications_1(event,el){S._laErr=false;_laLoad()}
function _on__learnApplications_2(event,el,a0){S._laFilter=a0;renderCommunity()}
function _learnApplications(){
  if(!S._laApps){
    if(S._laErr&&!S._laBusy)return _loadErr(t('laLoadErr'),_on("_on__learnApplications_1",_EV,_EL),{btnCls:'la-retry'});
    _laLoad();return skeletonList();
  }
  _scEnsure();
  _llsEnsure(); // the ladder's skills and ticks, for the Skills buttons
  if(!S._laBusy&&Date.now()-(S._laAt||0)>_apEvery())_laLoad(); // as the community list
  _loadPhoneRules();
  const f=S._laFilter||'pending';
  const pill=(k,label)=>`<button type="button" class="filter-pill${f===k?' active':''}" aria-pressed="${(f===k)?'true':'false'}" data-la-filter="${k}" data-on-click="${_on("_on__learnApplications_2",_EV,_EL,k)}">${label}${_cnt(_appN('la',k))}</button>`;
  return`<div class="form-section cmy-mt0">
    <h2 class="form-title">${t('laTitle')}</h2>
    ${_laTakingRow()}
    <div class="filter-row cmy-mb8">${_appSrch('la')}${pill('pending',t('laNew'))}${pill('scheduled',t('laScheduled'))}${pill('done',t('laDone'))}${pill('cancelled',t('laCancelled'))}${pill('hidden',t('apHidden'))}<button type="button" class="filter-pill la-refresh" data-on-click="${_on("_laLoad",true)}">${t('ridersRefresh')}</button>
    ${_apPanel('la')}${_apCsvBtn('la')}
    </div>
    <div class="ca-list" id="la-list">${_appList('la')}</div>
  </div>`;
}
// Taking sign-ups (the owner, 2026-10-04: "add an option in staff website to stop taking bike learning
// applications, show in the website that currently we are not taking any applications"): the website's
// Experiences > Learn to ride > "Taking sign-ups" switch (site_content LA_TAKING_KEY, also in the
// Website editor), here above the sign-ups. Off, micromobility.sa/experiences/learn and the question on
// Home and Experiences say sign-ups are closed, and customer_learn_apply refuses one (20261004201500).
// Admins switch it (site_content is admin-written); the rest of the team sees which way it is. "Offer
// lessons" off (experiences.learn.on) hides the lessons altogether, which the row says too.
const LA_TAKING_KEY='experiences.learn.taking',LA_ON_KEY='experiences.learn.on';
async function _laTakingLoad(){
  if(S._laTakingBusy||!sb)return;S._laTakingBusy=true;
  const was=S._laTaking;
  try{
    const r=await sb.from('site_content').select('key,value').in('key',[LA_TAKING_KEY,LA_ON_KEY]);
    if(!r.error){const v=k=>((r.data||[]).find(x=>x.key===k)||{}).value;S._laTaking={on:v(LA_TAKING_KEY)!==false,lessons:v(LA_ON_KEY)!==false};}
  }catch(_){}
  S._laTakingBusy=false;S._laTakingAt=Date.now();
  if(!(S.staffTab==='community'&&S.communityTab==='learning'))return;
  // A later read draws the row alone, and nothing when it reads the same: never all of Community under the staff member's hands
  const now=S._laTaking;if(was&&now&&was.on===now.on&&was.lessons===now.lessons)return;
  const el=document.querySelector('.la-taking');
  if(el&&now)el.outerHTML=_laTakingRow();else renderCommunity();
}
function _laTakingRow(){
  if(!S._laTakingBusy&&Date.now()-(S._laTakingAt||0)>60000)_laTakingLoad(); // a minute old: read again
  const v=S._laTaking;if(!v)return'';
  const adm=isAdmin();
  return`<div class="la-taking${v.on?'':' off'}"><label class="la-taking-sw"><input type="checkbox" class="web-toggle" role="switch" id="la-taking"${v.on?' checked':''} ${adm?`data-on-change="${_on("_laTakingSet",_P("checked"))}"`:'disabled'}><b>${esc(t('laTakingLbl'))}</b></label>
    <span class="la-taking-hint">${esc(t(v.on?'laTakingOnHint':'laTakingOffHint'))}</span>${v.lessons?'':`<span class="la-taking-note">${esc(t('laLessonsOff'))}</span>`}</div>`;
}
// Writes the switch; true when it was saved (doUndo reads false as "nothing was reversed").
async function _laTakingPut(on){
  if(await _wr(sb.from('site_content').upsert({key:LA_TAKING_KEY,value:!!on,updated_by:_opName()||null}),'learn taking')){S._laTakingAt=0;renderCommunity();return false;}
  S._laTaking=Object.assign({},S._laTaking,{on:!!on});S._laTakingAt=Date.now();
  if(S.web&&!S.web.busy)S.web.loaded=false; // the Website editor reads it again when next opened
  if(S.staffTab==='community'&&S.communityTab==='learning')renderCommunity();
  return true;
}
// Turning it on is instant; turning it off is asked first, since the public website changes.
function _laTakingSet(on){
  if(!isAdmin()||!S._laTaking){renderCommunity();return;}
  const go=async()=>{
    const prev=S._laTaking.on;
    if(!(await _laTakingPut(on)))return;
    const msg=_lgw(()=>t(on?'laTakingOnLog':'laTakingOffLog'));
    pushUndo(msg,()=>_laTakingPut(prev));
    toast(msg);
  };
  if(on){go();return;}
  renderCommunity(); // the switch shows what is saved until the choice is confirmed
  confirmDialog({title:t('laTakingOffTitle'),body:esc(t('laTakingOffBody')),confirmLabel:t('laTakingOffBtn'),confirmClass:'btn-red',onConfirm:go});
}
// Applications holds three lists: community membership, learning to ride and, for staff who may open Volunteers, the
// volunteer applications (2026-12-17, drawn by the volunteers part: _vaAppsView).
function _appsKinds(sub){
  const b=(k,label,n)=>`<button type="button" class="apps-kind${sub===k?' active':''}" aria-pressed="${sub===k}" data-apps-kind="${k}" data-on-click="${_on("setCommTab",k)}">${label}${n?`<span class="apps-kind-n">${n}</span>`:''}</button>`;
  return`<div class="apps-kinds" role="group" aria-label="${esc(t('commTabApplications'))}">${b('applications',t('appsCommunity'),_caPendingN())}${b('learning',t('appsLearn'),_laPendingN())}${_deskTabOk('volunteers')?b('volapps',t('tabVolunteers'),_vaPendN()):''}</div>`;
}
// The volunteers waiting with a profile, as the Volunteers section's own tab counts them: from its rows once this device has
// read them, else one count (a head request, no rows) at most every two minutes.
function _vaPendN(){
  const W=S.vm;if(W&&Array.isArray(W.rows))return W.rows.filter(v=>v.status==='applied'&&v.profile_at!==null&&v.profile_at!=='').length;
  if(sb&&!S._vaPNBusy&&Date.now()-(S._vaPNAt||0)>120000){
    S._vaPNBusy=true;
    Promise.resolve(sb.from('volunteers').select('customer_id',{count:'exact',head:true}).eq('status','applied').not('profile_at','is',null)).then(r=>{if(r&&!r.error)S._vaPN=r.count||0;},()=>{}).then(()=>{
      S._vaPNBusy=false;S._vaPNAt=Date.now();const k=document.querySelector('#tab-community .apps-kinds');if(k&&S.staffTab==='community')k.outerHTML=_appsKinds(S.communityTab);});
  }
  return S._vaPN||0;
}
// ── A booking's rider's applications (the user, 2026-12-05: "add feature on bookings a button that shows applications for
// the booking's owner") ──────────────────────────────────────────────────────────────────────────────────────────────────
// The booking's ⋯ menu > Applications: a centred pop-up with every community application and learn-to-ride sign-up of its
// account (the lists' own match, _apAcct, so a pending one found by email or mobile counts), as the lists draw their cards,
// read only; each card's Open in Applications goes to its list with the card's status and its mobile in the search, where
// its actions are. A booking without an account: the account on its mobile, else the applications on its mobile or email.
function _bkaOpen(bid){
  const e=_qGet(bid);if(!e)return;
  let c=e.customerId?_custById(e.customerId):null;
  if(!c&&!e.customerId)c=_linkCustomer(e.name,e.phone,e.email)||null;
  S._bka={bid:String(bid),cid:c?String(c.id):e.customerId?String(e.customerId):'',name:String((c&&c.name)||e.name||'').trim(),phone:e.phone||'',email:e.email||''};
  if(!S._caApps&&!S._caBusy)Promise.resolve(_caLoad()).then(_bkaPaint,_bkaPaint);
  if(!S._laApps&&!S._laBusy)Promise.resolve(_laLoad()).then(_bkaPaint,_bkaPaint);
  _scEnsure();_loadPhoneRules();
  _bkaPaint();
}
function _bkaClose(){S._bka=null;S._bkaV=null;clearTimeout(S._bkaT);closeConfirm();}
function _on__bkaPaint_1(event,el){if(event.target===el)_bkaClose()}
function _bkaMine(k,m){
  const L=(k==='la'?S._laApps:S._caApps)||[];
  return L.filter(a=>{
    if(!a)return false;
    if(m.cid){const x=_apAcct(k,a);return String(a.customer_id||'')===m.cid||(!!x&&String(x.id)===m.cid);}
    const em=String(m.email||'').trim().toLowerCase();
    return(!!m.phone&&_phoneHit(a.phone,m.phone))||(!!em&&String(a.email||'').trim().toLowerCase()===em);
  }).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
}
function _bkaSec(k,m){
  const L=k==='la'?S._laApps:S._caApps,busy=k==='la'?S._laBusy:S._caBusy,err=k==='la'?S._laErr:S._caErr;
  const h=`<div class="bdg-strip-h bka-h">${esc(t(k==='la'?'appsLearn':'appsCommunity'))}</div>`;
  if(!Array.isArray(L))return h+`<div class="am-meta">${esc(t(err&&!busy?(k==='la'?'laLoadErr':'caLoadErr'):'loadingLabel'))}</div>`;
  const mine=_bkaMine(k,m);
  if(!mine.length)return'';
  // A pending one is decided here too (the user, 2026-12-20: "add an approve and reject button there"): a community
  // application's Approve and Reject, a learn-to-ride sign-up's own two, Set lesson time and Cancel sign-up.
  const btn=(a,act,cls,lbl)=>`<button type="button" class="${cls} btn-sm bka-${act}" data-on-click="${_on('_bkaAct',k,String(a.id),act)}">${esc(t(lbl))}</button>`;
  const dec=a=>a.status!=='pending'?['','']:k==='la'?[btn(a,'cancel','btn-red','laCancelBtn'),btn(a,'sched','btn-primary','laScheduleBtn')]:[btn(a,'reject','btn-red','caRejectBtn'),btn(a,'approve','btn-primary','caApproveBtn')];
  return h+mine.map(a=>{const[no,yes]=dec(a);return`<div class="bka-item" data-bka="${esc(k)}">${k==='la'?_laRow(a):_caRow(a)}<div class="ca-actions bka-acts">${no}<button type="button" class="btn-secondary btn-sm bka-fix" data-on-click="${_on('_bkaFix',k,String(a.id))}">${esc(t('caFixBtn'))}</button><button type="button" class="btn-secondary btn-sm bka-go" data-on-click="${_on('_bkaGo',k,String(a.id))}">${esc(t('bkaOpen'))}</button>${yes}</div></div>`;}).join('');
}
// The account's volunteer application (2026-12-17), read only, for staff who may open Volunteers: the section's own rows when
// this device has read them, else the account's one row, read once per account while the pop-up is open (S._bkaV).
function _bkaVolRow(cid){
  const W=S.vm;if(W&&Array.isArray(W.rows))return W.rows.find(v=>String(v.customer_id)===cid)||null;
  const C=S._bkaV||(S._bkaV={});
  if(!_own(C,cid)){C[cid]=undefined;if(sb)Promise.resolve(sb.from('volunteers').select('*').eq('customer_id',cid).limit(1)).then(r=>{C[cid]=r&&!r.error&&Array.isArray(r.data)&&r.data.find(v=>String(v.customer_id)===cid)||null;if(S._bka)_bkaPaint();},()=>{C[cid]=null;});}
  return C[cid];
}
function _bkaVol(m){
  if(!m.cid||!_deskTabOk('volunteers'))return'';
  const v=_bkaVolRow(m.cid),h=`<div class="bdg-strip-h bka-h">${esc(t('tabVolunteers'))}</div>`;
  if(v===undefined)return h+`<div class="am-meta">${esc(t('loadingLabel'))}</div>`;
  if(!v)return'';
  const day=i=>{try{return _fmtD(new Date(Date.UTC(2026,0,4+Number(i))),{weekday:'short',timeZone:'UTC'});}catch(_){return String(i);}};
  const st={applied:'zvStApplied',active:'zvStActive',paused:'zvStPaused',removed:'zvStRemoved'}[v.status]||'zvStActive',at=v.profile_at||v.applied_at||v.created_at;
  const kv=_caKv;
  return h+`<div class="bka-item bka-vol" data-bka="va"><div class="ca-row"><div class="ca-head"><div class="cmy-f1m0"><div class="ca-name">${esc(m.name)}</div>${at?`<div class="ca-when">${esc(t('caAppliedOn').replace('{0}',fmtStamp(at)))}</div>`:''}</div><span class="ca-status">${esc(t(st))}</span></div>
    <div class="ca-grid">${kv(t('zwDays'),Array.isArray(v.days)&&v.days.length?esc(v.days.map(day).join(' ')):'')}${kv(t('zvShirt'),esc(v.shirt||''))}${kv(t('zwSkills'),v.skills?`<bdi>${esc(v.skills)}</bdi>`:'')}</div></div></div>`;
}
function _bkaPaint(){
  const m=S._bka,host=document.getElementById('confirm-modal');if(!m||!host)return;
  const ca=_bkaSec('ca',m),la=_bkaSec('la',m),va=_bkaVol(m),ready=Array.isArray(S._caApps)&&Array.isArray(S._laApps);
  clearTimeout(S._bkaT);if(!ready&&(S._caBusy||S._laBusy))S._bkaT=setTimeout(_bkaPaint,700); // another screen's read: drawn when it lands
  const title=m.name?t('commTabApplications')+' · '+m.name:t('commTabApplications');
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__bkaPaint_1',_EV,_EL)}">
    <div class="modal-box ca-msg-box bka-box" role="dialog" aria-modal="true" aria-labelledby="bka-title">
      <div class="ca-msg-head"><div class="modal-title cmy-m0" id="bka-title">${esc(title)}</div>
        <button type="button" class="ca-x x-close" data-on-click="${_on('_bkaClose')}" aria-label="${t('closeBtn')}">&times;</button></div>
      <div class="bka-body">${ca}${la}${va}${ready&&!ca&&!la&&!va?`<div class="am-meta bka-none">${esc(t('bkaNone'))}</div>`:''}</div>
    </div></div>`;
}
// Ask for changes (the user, 2026-12-06: "in the new applications button add an ask for changes button too"): the lists'
// own dialog (_caFxOpen) over the pop-up; the pop-up comes back when it is cancelled, or after the request is sent and the
// message it shows (_caMsgShow / _laMsgShow) is closed, with the card showing what was asked. As _rmWrite: S._bka is
// cleared meanwhile so nothing repaints over the dialog, and closeConfirm's S._afterConfirm brings it back.
// Approve, Reject, Set lesson time and Cancel sign-up (2026-12-20) go the same way, each through the list's own dialog
// (_caApOpen, _laSchedule, _laCancel's question): the pop-up is back after Cancel, or once the decision is written and
// the message it shows is closed, with the card on its new status.
function _bkaFix(k,id){_bkaAct(k,id,'fix');}
function _bkaRun(k,id,act){
  if(act==='approve')_caApprove(id);else if(act==='reject')_caReject(id);
  else if(act==='sched')_laSchedule(id);else if(act==='cancel')_laCancel(id);
  else _caFxOpen(id,k==='la'?'la':'ca');
}
function _bkaAct(k,id,act){
  const keep=S._bka;if(!keep)return;
  // Someone else reviewing it: the question replaces the pop-up, which comes back after Cancel (_apClmGate).
  if(!_apClmGate(k==='la'?'la':'ca',id,()=>{S._bka=keep;_bkaAct(k,id,act);},()=>{if(!S._bka){S._bka=keep;_bkaPaint();}})){S._bka=null;clearTimeout(S._bkaT);return;}
  S._bka=null;clearTimeout(S._bkaT);
  const host=document.getElementById('confirm-modal');
  // A decision's message (approved, rejected, lesson set) can come after more writes (a rejection's tags): once the card
  // is no longer pending the pop-up waits for that message, up to 20 seconds.
  const msgNext=act==='approve'||act==='reject'||act==='sched';let seen=false,waits=0;
  const decided=()=>{const a=((k==='la'?S._laApps:S._caApps)||[]).find(x=>x&&String(x.id)===String(id));return!!a&&a.status!=='pending';};
  const back=()=>{
    if(S._bka)return; // opened again meanwhile
    if(S._caWorking||S._laWorking){setTimeout(back,300);return;} // the request is on its way: its message comes next
    if(S._caFx||S._caAp||S._caMsg||S._laMsg||(host&&host.style.display!=='none'&&host.innerHTML)){seen=seen||!!(S._caMsg||S._laMsg);S._afterConfirm=back;return;} // still asking, or its message is up
    if(msgNext&&!seen&&decided()&&waits++<66){setTimeout(back,300);return;}
    S._bka=keep;_bkaPaint();
  };
  S._afterConfirm=back;
  _bkaRun(k,id,act);
  if(host&&host.querySelector('.bka-box')){S._afterConfirm=null;S._bka=keep;_bkaPaint();} // it did not open (another write is running)
}
// Open in Applications: the card's list, on its status (its Invited list), searched by its mobile (else its email or name),
// with no Filter panel picks that could hide it.
function _bkaGo(k,id){
  const a=((k==='la'?S._laApps:S._caApps)||[]).find(x=>x&&String(x.id)===String(id));if(!a)return;
  _bkaClose();
  const st=_apSt(k,a);
  if(k==='la')S._laFilter=st;else{S._caFilter=st;if(st==='invited')S._caInvSub=_caInvSt(a);}
  S[k==='la'?'_laQ':'_caQ']=String(a.phone||a.email||a.name||'');
  if(S._apF)S._apF[k]={};
  _pplGo('community',k==='la'?'learning':'applications');
}
