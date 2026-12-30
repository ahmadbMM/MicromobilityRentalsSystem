function _acSub(k){S._acTabV=k;S._acSure=null;renderCommunity();}
function _acPendingN(){return((S._ac&&S._ac.photos)||[]).filter(p=>p.status==='pending').length;}
function _acSureBtn(id,label,fn,...a){return`<button type="button" class="btn-sm btn-red" data-on-click="${_on(fn,...a)}">${S._acSure===id?t('acSure'):label}</button>`;}
// Tap again to confirm: the second tap counts only after 0.4 s (a double tap by mistake deleted a vote round) and within
// 4 s, after which the button reads as before (full review 2026-12-22, design-staff-5).
function _acArm(id){
  const now=performance.now(); // the time between taps, whatever the wall clock says
  if(S._acSure===id){if(now-(S._acSureAt||0)<400)return false;S._acSure=null;clearTimeout(S._acSureT);return true;}
  S._acSure=id;S._acSureAt=now;clearTimeout(S._acSureT);
  S._acSureT=setTimeout(()=>{if(S._acSure!==id)return;S._acSure=null;if(S.view==='staff'&&_pplOn('activities')&&!_staffTypingIn('community')&&!_pplFormOn())renderCommunity();},4000);
  renderCommunity();return false;
}
function _acDate(d){const v=String(d||'').slice(0,10);return /^\d{4}-\d\d-\d\d$/.test(v)?shortDate(v):'';}
function _acName(cid){const c=(S.customers||[]).find(x=>String(x.id)===String(cid));return(c&&c.name)||'—';}
function _commActivities(){
  if(S._acMissing)return _emptyState(t('acMissing'));
  if(S._acErr)return _emptyState(t('acLoadErr'));
  if(!S._ac)return`<div class="am-meta">${t('mbLoading')}</div>`;
  const tab=S._acTabV||'goals',n=_acPendingN(),sg=_acSgNewN();
  const pill=(k,l)=>`<button type="button" class="filter-pill${tab===k?' active':''}" data-on-click="${_on('_acSub',k)}">${l}</button>`;
  return`<div class="form-section cmy-mt0"><h2 class="form-title">${t('acTab')}</h2>
    <div class="filter-row" role="group" aria-label="${esc(t('acTab'))}" title="${esc(t('acSub'))}">${pill('goals',t('acGoals'))}${pill('laps',t('acLaps'))}${pill('report',t('acReport'))}${pill('numbers',t('acNumbers'))}${pill('club',t('acNumClub'))}${pill('vote',t('acVote'))}${pill('squads',t('acSquads'))}${pill('photos',t('acPhotos')+_cnt(n))}${S._acSgMissing?'':pill('suggest',t('acSg')+_cnt(sg))}${pill('welcome',t('acWelcome'))}${pill('updates',t('acUpdates'))}</div>
    <div class="cmy-mt12">${tab==='updates'?_acUpdHtml():tab==='vote'?_acVoteHtml():tab==='goals'?_acGoalsHtml():tab==='laps'?_acLapsHtml():tab==='report'?_acRepHtml():tab==='numbers'?_acNumHtml():tab==='club'?_acClubHtml():tab==='squads'?_acSquadsHtml():tab==='photos'?_acPhotosHtml():tab==='suggest'?_acSgHtml():_acWelcomeHtml()}</div></div>`;
}
// ── Send an update (My interests, 2026-11-18; migration 20261118210300): one line in English and in Arabic to the members
// who picked an interest, or to every member, on their Updates list (staff_updates_interest; push stays dormant). The
// numbers are staff_interest_counts; what was sent, interest_updates (read under RLS). The database takes five an hour.
async function _acUpdLoad(force){
  if(!sb||S._acUpdBusy||(!force&&S._acUpd&&Date.now()-S._acUpd.at<6e4))return;
  S._acUpdBusy=true;let a,b;
  try{[a,b]=await Promise.all([sb.rpc('staff_interest_counts'),
    sb.from('interest_updates').select('id,interest,body_en,body_ar,reach,sent_at,sent_by_name').order('sent_at',{ascending:false}).limit(20)]);}catch(e){a={error:e};}
  S._acUpdBusy=false;
  const ok=a&&!a.error&&a.data&&typeof a.data==='object'&&!Array.isArray(a.data);
  // "Not on this database" only when the function is missing; any other failure is said as one, with Try again (app67-3).
  const miss=!ok&&!!(a&&a.error)&&/PGRST202|42883|Could not find the function|does not exist/.test(String(a.error.code||'')+' '+String(a.error.message||''));
  S._acUpd={at:Date.now(),off:miss,err:!ok&&!miss,n:ok?a.data:{},rows:b&&!b.error&&Array.isArray(b.data)?b.data:[]};
  if(S.view==='staff'&&_pplOn('activities')&&S._acTabV==='updates')renderCommunity();
}
function _acUpdHtml(){
  const U=S._acUpd;
  if(!U||Date.now()-U.at>=6e4)_acUpdLoad();
  if(!U)return`<div class="am-meta">${t('mbLoading')}</div>`;
  if(U.off)return _emptyState(t('acMissing'));
  if(U.err)return _loadErr(esc(t('errConnection')),_on('_acUpdLoad',true));
  const to=S._acUpdTo||'',K=U.n.keys||{};
  const pill=(k,l,c)=>`<button type="button" class="filter-pill${to===k?' active':''}" aria-pressed="${to===k}" data-on-click="${_on('_acUpdPick',k)}">${esc(l)} <span class="num">${Number(c)||0}</span></button>`;
  const rows=U.rows.map(r=>`<div class="am-tag-row ac-upd-row"><span class="ac-upd-txt"><strong>${esc(r.interest?_intName(r.interest):t('acUpdAll'))}</strong> · ${esc(_tn('acUpdN',Number(r.reach)||0))}<small>${esc(fmtStamp(r.sent_at))}${r.sent_by_name?' · '+esc(r.sent_by_name):''}</small><span dir="auto">${esc(r.body_en||'')}</span><span dir="rtl">${esc(r.body_ar||'')}</span></span></div>`).join('');
  return`<div class="form-group"><span class="ac-upd-l" id="ac-upd-to-l">${esc(t('acUpdTo'))}</span><div class="filter-row" role="group" aria-labelledby="ac-upd-to-l">${pill('',t('acUpdAll'),U.n.members)}${Object.keys(INT_K).map(k=>pill(k,t(INT_K[k]),K[k])).join('')}</div></div>
    <div class="form-row"><div class="form-group"><label for="ac-upd-en">${esc(t('acUpdEn'))}</label><textarea id="ac-upd-en" rows="3" maxlength="300" data-on-input="${_on('_acUpdIn','en',_P('value'))}">${esc(S._acUpdEn||'')}</textarea></div>
    <div class="form-group"><label for="ac-upd-ar">${esc(t('acUpdAr'))}</label><textarea id="ac-upd-ar" rows="3" maxlength="300" dir="rtl" data-on-input="${_on('_acUpdIn','ar',_P('value'))}">${esc(S._acUpdAr||'')}</textarea></div></div>
    <button type="button" class="btn-primary" id="ac-upd-go" data-on-click="${_on('_acUpdSend')}">${esc(t('acUpdSend'))}</button>
    <h3 class="ac-upd-h">${esc(t('acUpdSent'))}</h3>${rows||_emptyState(t('acUpdNone'))}`;
}
function _acUpdPick(k){S._acUpdTo=INT_K[k]?k:'';renderCommunity();}
function _acUpdIn(lang,v){if(lang==='ar')S._acUpdAr=String(v||'');else S._acUpdEn=String(v||'');}
async function _acUpdSend(){
  const U=S._acUpd;if(!U||U.off||U.err||S._acUpdSending)return;
  const en=String(S._acUpdEn||'').trim(),ar=String(S._acUpdAr||'').trim(),to=S._acUpdTo||'';
  if(!en||!ar){toast(t('acUpdNeed'),'error');const f=document.getElementById(en?'ac-upd-ar':'ac-upd-en');if(f)f.focus();return;}
  const n=Number(to?(U.n.keys||{})[to]:U.n.members)||0;
  if(!await askConfirm({title:t('acUpdates'),body:esc(_tnk('acUpdConfirm',n).replace('{0}',n)),confirmLabel:esc(t('acUpdSend')),confirmClass:'btn-primary'}))return;
  S._acUpdSending=true;const go=document.getElementById('ac-upd-go');if(go)go.disabled=true;
  let r;try{r=await sb.rpc('staff_updates_interest',{p_interest:to||null,p_en:en,p_ar:ar});}catch(e){r={error:e};}
  S._acUpdSending=false;if(go)go.disabled=false;
  const m=String((r&&r.error&&r.error.message)||'');
  if(/RATE_LIMIT/.test(m)){toast(t('acUpdLimit'),'error');return;}
  if(/TEXT_REQUIRED|TEXT_LONG/.test(m)){toast(t('acUpdNeed'),'error');return;}
  if(_writeErr(r,'interest update'))return;
  S._acUpdEn=S._acUpdAr='';
  await _acUpdLoad(true); // the list shows it at the top, with how many it reached
}
// ── Suggestions (Suggest a ride, 2026-11-18; migration 20261118210500) ──────────────────────────────────────────────
// What members send from the Community tab: a route, a breakfast spot, a ride idea or something else. Newest first under
// New / Planned / Done / Closed, the pill counting the new ones; the member's name (it opens their account window) and
// mobile in full. Planned and Done each tell the member once, on their Updates list (the database's trigger); the reply is
// the line the member reads under their suggestion. Read straight from ride_suggestions (staff read, asked when Activities
// paints, at most once a minute); every change goes through staff_ride_suggestion_set. A database without it hides the pill.
const AC_SG_ST={new:'acSgNew',planned:'acSgPlanned',done:'acSgDone',closed:'acSgClosed'};
const AC_SG_K={route:'acSgKRoute',breakfast:'acSgKBreakfast',idea:'acSgKIdea',other:'acSgKOther'};
async function _acSgLoad(force){
  if(!sb||S._acSgBusy||(!force&&S._acSgAt&&Date.now()-S._acSgAt<6e4))return;
  S._acSgBusy=true;S._acSgAt=Date.now();let r;
  try{r=await _pagedAll(()=>sb.from('ride_suggestions').select('id,customer_id,kind,body,status,reply,created_at,status_at').order('created_at',{ascending:false}).order('id',{ascending:false}));}catch(e){r={error:e||{message:'failed'}};}
  S._acSgBusy=false;
  const c=String(r&&r.error&&r.error.code||'');S._acSgMissing=c==='PGRST205'||c==='42P01';S._acSgErr=!!(r&&r.error)&&!S._acSgMissing;
  if(r&&!r.error)S._acSg=Array.isArray(r.data)?r.data:[];
  if(S.view==='staff'&&_pplOn('activities')&&!_deferWhileTyping('community'))renderCommunity();
}
function _acSgNewN(){_acSgLoad();return(S._acSg||[]).filter(x=>x.status==='new').length;}
function _acSgHtml(){
  if(S._acSgMissing)return _emptyState(t('acMissing'));
  if(!S._acSg)return S._acSgErr?_emptyState(t('acLoadErr')):`<div class="am-meta">${t('mbLoading')}</div>`;
  const f=AC_SG_ST[S._acSgF]?S._acSgF:'new',can=_editOk('community'),rows=S._acSg.filter(x=>x.status===f);
  const fp=k=>`<button type="button" class="filter-pill${f===k?' active':''}" aria-pressed="${f===k}" data-on-click="${_on('_acSgFilter',k)}">${t(AC_SG_ST[k])}${_cnt(S._acSg.filter(x=>x.status===k).length)}</button>`;
  return`<div class="filter-row" role="group" aria-label="${esc(t('acSg'))}">${Object.keys(AC_SG_ST).map(fp).join('')}</div>${rows.map(x=>_acSgCard(x,can)).join('')||_emptyState(t('acNone'))}`;
}
function _acSgCard(x,can){
  const c=_custById(x.customer_id),id=String(x.id),dr=S._acSgDraft&&S._acSgDraft[id];
  const who=c?`<button type="button" class="ca-link" data-on-click="${_on('openAccountHistory',String(c.id))}">${esc(c.name||'—')}</button>${c.phone?' '+_piiLink('phone',c.phone,c.id,'sg:'+id,'tel:'+c.phone,'call'):''}`:`<span class="am-meta">${esc(String(x.customer_id||'—'))}</span>`;
  const st=(k,l)=>`<button type="button" class="btn-sm ${x.status===k?'btn-primary':'btn-secondary'}" aria-pressed="${x.status===k}"${x.status===k?' disabled':''} data-on-click="${_on('_acSgSet',x.id,k)}">${t(l)}</button>`;
  return`<div class="mts-card" data-sg="${esc(id)}"><div class="mts-head">${who}<span class="mts-st${x.status==='new'?' mts-st-pending':x.status==='closed'?' mts-st-closed':''}">${esc(t(AC_SG_ST[x.status]||'acSgNew'))}</span></div>
    <div class="am-meta">${esc(t(AC_SG_K[x.kind]||'acSgKOther'))} · ${esc(fmtStamp(x.created_at))}</div>
    <div class="mts-text" dir="auto">${esc(x.body||'')}</div>
    ${can?`<div class="cmy-am-tacts">${st('planned','acSgPlanned')}${st('done','acSgDone')}${st('closed','acSgClose')}</div>
    <div class="form-group mts-form"><label for="acs-r-${esc(id)}">${t('acSgReply')}</label><textarea id="acs-r-${esc(id)}" maxlength="300" rows="2" dir="auto" data-on-input="${_on('_acSgType',x.id,_EL)}">${esc(dr!=null?dr:x.reply||'')}</textarea>
      <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_acSgReply',x.id)}">${t('saveBtn')}</button></div>`
    :x.reply?`<div class="mts-text"><span class="mts-k">${t('acSgReply')}</span> <bdi>${esc(x.reply)}</bdi></div>`:''}</div>`;
}
function _acSgFilter(k){S._acSgF=k;renderCommunity();}
function _acSgType(id,el){(S._acSgDraft=S._acSgDraft||{})[String(id)]=String(el&&el.value||'');}
async function _acSgWrite(id,args,what){
  const x=(S._acSg||[]).find(r=>String(r.id)===String(id));if(!x||S._acSgSaving)return false;
  S._acSgSaving=true;let r;try{r=await sb.rpc('staff_ride_suggestion_set',{p_sid:x.id,p_status:null,p_reply:null,...args});}catch(e){r={error:e||{message:'failed'}};}
  S._acSgSaving=false;
  if(_writeErr(r,'suggestion'))return false;
  if(r.data&&r.data.id!=null)Object.assign(x,r.data);
  const c=_custById(x.customer_id);logAction(_lgw(()=>`${t('acSg')}: ${(c&&c.name)||x.customer_id} · ${what}`));
  renderCommunity();return true;
}
function _acSgSet(id,st){_acSgWrite(id,{p_status:st},t(AC_SG_ST[st]||'acSgNew'));}
async function _acSgReply(id){
  const el=document.getElementById('acs-r-'+id),v=String(el?el.value:'').trim();
  if(await _acSgWrite(id,{p_reply:v},t('acSgReply'))&&S._acSgDraft)delete S._acSgDraft[String(id)];
}
