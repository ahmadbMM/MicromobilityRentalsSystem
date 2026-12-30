// ── Safety feedback, the staff section (the user, 2026-11-21: "i dont want it to be an incident report but more of a way
// we can gather info and feedback on how we can make our services better and safer and more responsive"; migration
// 20261121400000) ──
// /safety, in Today after Lockers on the rail (the part staff-parts/safety.js). The Bookings right in the database
// (_staff_mod('queue')), so the section is derived from Bookings (_modIds, _MOD_PARENT) and staff_set_access never hears
// of it. What riders send from a past booking (rider-safety.js): what happened, where and how badly they were hurt,
// before the ride, the cause and what would have prevented it, three ratings of our response, ideas. Staff mark it
// followed up or close it (Back to new undoes either), keep a note for the team and reply to the rider (shown on their
// booking); each change is logged with an Undo. On top, the trends over every one in the dates the filter gives: what
// happened, the most common causes, the average ratings and the sessions and places reported twice or more.
const SFS_KIND={none:'sfsKNone',near_miss:'sfsKNear',unsafe:'sfsKUnsafe',fall:'sfsKFall',crash:'sfsKCrash',injury:'sfsKInjury'};
// A volunteer's concern (source 'volunteer'): its own subject in place of a kind.
const SFS_CAT={safety:'sfsCatSafety',injury:'sfsKInjury',behaviour:'sfsCatBeh',other:'sfsCOther'};
function _sfsHot(x){return x.category?x.category!=='other':x.kind==='crash'||x.kind==='injury';}
function _sfsKindTxt(x){return x.category?t('sfsVol')+': '+t(SFS_CAT[x.category]||'sfsCOther'):t(SFS_KIND[x.kind]||x.kind);}
const SFS_CAUSE={bike_condition:'sfsCBike',bike_size:'sfsCSize',route:'sfsCRoute',other_people:'sfsCPeople',speed:'sfsCSpeed',weather:'sfsCWeather',other:'sfsCOther'};
const SFS_SEV={minor:'sfsSMinor',first_aid:'sfsSFa',clinic:'sfsSClinic',hospital:'sfsSHosp'};
const SFS_PART={head:'sfsPHead',face:'sfsPFace',neck:'sfsPNeck',shoulder:'sfsPShoulder',arm:'sfsPArm',hand:'sfsPHand',chest:'sfsPChest',back:'sfsPBack',hip:'sfsPHip',leg:'sfsPLeg',knee:'sfsPKnee',foot:'sfsPFoot',other:'sfsPOther'};
const SFS_ANS={yes:'sfsAYes',partly:'sfsAPartly',no:'sfsANo'};
const SFS_ST={new:'sfsFNew',followed:'sfsFFol',closed:'sfsFClo'};
const SFS_DONE={new:'sfsDoneNew',followed:'sfsDoneFol',closed:'sfsDoneClo'};
function _sfsV(){return S._sfsV||(S._sfsV={f:'new',q:'',kind:'',cause:'',sev:'',sess:'',from:'',to:'',n:40});}
async function _sfsLoad(force){
  if(!sb||S._sfsBusy||(!force&&S._sfsAt&&Date.now()-S._sfsAt<6e4))return;
  S._sfsBusy=true;S._sfsAt=Date.now();
  let r;try{r=await sb.rpc('staff_safety_list',{p_status:null});}catch(e){r={error:e};}
  S._sfsBusy=false;
  const was=S._sfsSig;
  if(r&&!r.error&&r.data&&Array.isArray(r.data.items)){S._sfs=r.data;S._sfsErr=false;S._sfsGone=false;_sfsCountSet(r.data);}
  else if(r&&r.error&&_rpcAbsent(r.error))S._sfsGone=true;
  else S._sfsErr=true;
  S._sfsSig=JSON.stringify([S._sfs||null,!!S._sfsErr,!!S._sfsGone]);
  _sfsRailSync();
  if(S.view==='staff'&&S.staffTab==='safety'&&(force||S._sfsSig!==was))renderSafety();
}
function _sfsGet(id){return((S._sfs&&S._sfs.items)||[]).find(x=>String(x.id)===String(id))||null;}
function _sfsPaint(){if(S.view==='staff'&&S.staffTab==='safety')renderSafety();}
function _sfsSet(k,v){const W=_sfsV();W[k]=String(v||'');W.n=40;renderSafety();}
function _sfsQ(v){const W=_sfsV();W.q=String(v||'');W.n=40;const h=document.getElementById('sfs-list');if(h)h.innerHTML=_sfsListHtml();else renderSafety();}
function _sfsMore(){_sfsV().n+=40;renderSafety();}
function _sfsWho(x){return x?x.rider_name||x.customer_name||'':'';}
function _sfsDay(x){return x.created_at?_ksaYmd(Date.parse(x.created_at)):'';} // the Saudi day (created_at comes in UTC), as _crDay
// Every one inside the dates the filter gives (the trends read these), then the status pill, search and other filters.
function _sfsInDates(){const W=_sfsV();return((S._sfs&&S._sfs.items)||[]).filter(x=>(!W.from||_sfsDay(x)>=W.from)&&(!W.to||_sfsDay(x)<=W.to));}
function _sfsHay(x){return[x.rider_name,x.customer_name,x.customer_phone,x.session_title,x.session_location,x.prevent,x.resp_comment,x.ideas,x.staff_note,x.staff_reply].filter(Boolean).join(' ').toLowerCase();}
function _sfsShown(){
  const W=_sfsV(),ws=W.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return _sfsInDates().filter(x=>(W.f==='all'||x.status===W.f)&&(!W.kind||(x.category?'vol':x.kind)===W.kind)&&(!W.cause||(x.causes||[]).includes(W.cause))
    &&(!W.sev||x.injury_severity===W.sev)&&(!W.sess||String(x.session_id)===W.sess)&&(!ws.length||(h=>_sxHit(h,ws))(_sfsHay(x))))
    .sort((a,b)=>(b.status==='new'&&_sfsHot(b)&&!!b.category)-(a.status==='new'&&_sfsHot(a)&&!!a.category)); // a volunteer's urgent concern first, the rest by time
}
// Stars, drawn (never a glyph): filled up to n of five.
function _sfsStars(n){
  n=Math.max(0,Math.min(5,Number(n)||0));
  const one=on=>`<svg aria-hidden="true" class="sfs-star${on?' on':''}" width="14" height="14" viewBox="0 0 24 24"><path d="M12 3.6l2.55 5.2 5.75.84-4.16 4.05.98 5.72L12 16.7l-5.12 2.7.98-5.72L3.7 9.64l5.75-.84z"/></svg>`;
  return`<span class="sfs-stars" role="img" aria-label="${esc(t('sfsStarsOf').replace('{0}',n))}">${[1,2,3,4,5].map(i=>one(i<=n)).join('')}</span>`;
}
function _sfsAvg(L,k){const v=L.map(x=>Number(x[k])).filter(n=>n>0);return v.length?{a:(Math.round(v.reduce((s,n)=>s+n,0)/v.length*10)/10).toFixed(1),n:v.length}:null;}
function _sfsSessLbl(x){return[x.session_title,x.session_date?shortDate(String(x.session_date).slice(0,10)):''].filter(Boolean).join(' · ')||String(x.session_id||'—');}
// On top: what happened, the causes most named, the average ratings and the repeats, over the dates the filter gives.
function _sfsTrendsHtml(){
  const L=_sfsInDates();
  if(!L.length)return'';
  const cnt=(arr)=>{const m=new Map();arr.forEach(k=>{if(k)m.set(k,(m.get(k)||0)+1);});return[...m.entries()].sort((a,b)=>b[1]-a[1]);};
  const kinds=cnt(L.map(x=>x.category?'vol':x.kind)),causes=cnt(L.flatMap(x=>x.causes||[])).slice(0,4);
  const bySess=cnt(L.map(x=>x.session_id&&String(x.session_id))).filter(([,n])=>n>1).slice(0,5);
  const byPlace=cnt(L.map(x=>String(x.session_location||'').trim())).filter(([,n])=>n>1).slice(0,5);
  const av=(k,l)=>{const a=_sfsAvg(L,k);return`<div class="sfs-avg"><span>${esc(t(l))}</span>${a?`<b dir="ltr">${esc(a.a)}</b>${_sfsStars(Math.round(Number(a.a)))}<span class="am-meta">${esc(t('sfsAvgN').replace('{0}',a.n))}</span>`:`<span class="am-meta">${esc(t('sfsNoRate'))}</span>`}</div>`;};
  const chip=(l,n,hot)=>`<span class="sfs-tchip${hot?' hot':''}">${esc(l)} <b dir="ltr">${n}</b></span>`;
  const rep=[...bySess.map(([sid,n])=>{const x=L.find(y=>String(y.session_id)===sid);return`<li><button type="button" class="ca-link sfs-rep" data-on-click="${_on('_sfsSet','sess',sid)}"><bdi>${esc(_sfsSessLbl(x))}</bdi></button> <span class="am-meta">${esc(_tnk('sfsRepN',n).replace('{0}',n))}</span></li>`;}),
    ...byPlace.map(([p,n])=>`<li><bdi>${esc(p)}</bdi> <span class="am-meta">${esc(_tnk('sfsRepN',n).replace('{0}',n))}</span></li>`)];
  // folded on a phone, where it filled the first screen (ui30); open on a desk unless staff fold it
  const open=S._sfsTr!=null?S._sfsTr:!_srchPhone();
  return`<details class="sfs-tr"${open?' open':''}><summary class="sfs-tr-h" data-on-click="${_on('_sfsTrTog',_EV,_EL)}">${esc(t('sfsTrends'))} <span class="am-meta">${esc(t('sfsTotal').replace('{0}',L.length))}</span></summary><div class="sfs-trends" role="group" aria-label="${esc(t('sfsTrends'))}">
    <div class="sfs-tcol"><div class="sfs-th">${esc(t('sfsKind'))} <span class="am-meta">${esc(t('sfsTotal').replace('{0}',L.length))}</span></div><div class="sfs-tchips">${kinds.map(([k,n])=>chip(t(k==='vol'?'sfsVol':SFS_KIND[k]||k),n,k==='crash'||k==='injury')).join('')}</div></div>
    <div class="sfs-tcol"><div class="sfs-th">${esc(t('sfsTopCause'))}</div>${causes.length?`<div class="sfs-tchips">${causes.map(([k,n])=>chip(t(SFS_CAUSE[k]||k),n)).join('')}</div>`:`<span class="am-meta">${esc(t('sfsNoneYet'))}</span>`}</div>
    <div class="sfs-tcol"><div class="sfs-th">${esc(t('sfsAvgT'))}</div>${av('rate_speed','sfsRSpeed')}${av('rate_care','sfsRCare')}${av('rate_first_aid','sfsRFa')}</div>
    <div class="sfs-tcol"><div class="sfs-th">${esc(t('sfsRepeat'))}</div>${rep.length?`<ul class="sfs-replist">${rep.join('')}</ul>`:`<span class="am-meta">${esc(t('sfsNoneYet'))}</span>`}</div>
  </div></details>`;
}
function _sfsTrTog(ev,el){const d=el.parentElement;S._sfsTr=!(d&&d.open);}
// The list as filtered, for an incident review (ui30): one row a report.
function _sfsCsv(){
  const L=_sfsShown();if(!L.length){toast(t('sfsNoneHere'),'warning');return;}
  const a=(v,x)=>v?t((x&&x[v])||SFS_ANS[v]||v):'',m=(l,M)=>(l||[]).map(k=>t(M[k]||k)).join('; ');
  _downloadCsv('safety_feedback.csv',[[t('colDate'),t('colStatus'),t('sfsKind'),t('sfsSev'),t('sfsParts'),t('sfsRider'),t('sfsAccount'),t('phoneNum'),t('sfsSession'),t('sfsBrief'),t('sfsHelmet'),t('sfsBikeFit'),t('sfsReady'),t('sfsCause'),t('sfsPrevent'),t('sfsRSpeed'),t('sfsRCare'),t('sfsRFa'),t('sfsComment'),t('sfsIdeas'),t('sfsNote'),t('sfsReplied')],
    ...L.map(x=>[fmtStamp(x.created_at),t(SFS_ST[x.status]||'sfsFNew'),_sfsKindTxt(x),x.injury_severity?t(SFS_SEV[x.injury_severity]):'',m(x.injury_parts,SFS_PART),x.rider_name,x.customer_name,x.customer_phone,_sfsSessLbl(x)+(x.session_location?' · '+x.session_location:''),
      a(x.briefing,{none:'sfsANoBrief'}),a(x.helmet_ok,{none:'sfsANoHelmet'}),a(x.bike_ok),a(x.ready),m(x.causes,SFS_CAUSE),x.prevent,x.rate_speed||'',x.rate_care||'',x.rate_first_aid||'',x.resp_comment,x.ideas,x.staff_note,x.staff_reply])],t('sfsTitle'));
}
function _sfsListHtml(){
  const W=_sfsV(),L=_sfsShown(),filt=!!(W.q.trim()||W.kind||W.cause||W.sev||W.sess||W.from||W.to);
  if(!L.length)return`<div class="am-meta sfs-none">${esc(t(filt?'sfsNoMatch':W.f==='new'?'sfsNoneNew':'sfsNoneHere'))}</div>`;
  return`<div class="am-meta sfs-count">${esc(t('sfsShown').replace('{0}',Math.min(W.n,L.length)).replace('{1}',L.length))}</div>
    <div class="sfs-list-in">${L.slice(0,W.n).map(_sfsRow).join('')}</div>
    ${_nOfM(Math.min(W.n,L.length),L.length,_on('_sfsMore'),40,'sfs-more')}`;
}
function _sfsRow(x){
  const id=x.id,sid=esc(String(id)),ro=!_editOk('safety'),st=x.status,ed=S._sfsEd===id,vol=!!x.category,hot=_sfsHot(x);
  const b=(cls,fn,label,arg)=>`<button type="button" class="btn-sm ${cls}" data-on-click="${_on(fn,id,arg)}">${esc(label)}</button>`;
  const who=x.customer_id?`<button type="button" class="ca-link sfs-who" data-on-click="${_on('openAccountHistory',x.customer_id)}"><bdi>${esc(x.customer_name||'—')}</bdi></button>${x.customer_phone?` · <bdi dir="ltr">${esc(x.customer_phone)}</bdi>`:''}`:'—';
  const ans=(k,v,extra)=>v?`<span>${esc(t(k))}: ${esc(t(extra&&extra[v]||SFS_ANS[v]||v))}</span>`:'';
  const line=(k,v)=>v?`<div class="sfs-txt"><span class="sfs-k">${esc(t(k))}</span><p dir="auto">${esc(v)}</p></div>`:'';
  const rate=(k,v,na)=>`<span class="sfs-rate">${esc(t(k))}: ${v?_sfsStars(v):`<span class="am-meta">${esc(t(na?'sfsRNa':'sfsNoRate'))}</span>`}</span>`;
  let acts='';
  if(!ro){
    if(st==='new')acts+=b('btn-primary','_sfsStatus',t('sfsMarkFol'),'followed');
    if(st!=='closed')acts+=b('btn-secondary','_sfsStatus',t('sfsClose'),'closed');
    if(st!=='new')acts+=b('btn-secondary','_sfsStatus',t('sfsBackNew'),'new');
    acts+=`<button type="button" class="btn-sm btn-secondary" aria-expanded="${ed}" aria-controls="sfs-ed-${sid}" data-on-click="${_on('_sfsEdit',id)}">${esc(t(vol?'sfsNote':'sfsNoteReply'))}</button>`;
  }
  const D=(S._sfsDraft||{})[id]||{};
  const edHtml=ed&&!ro?`<div class="sfs-ed" id="sfs-ed-${sid}">
      <div class="form-group"><label for="sfs-note-${sid}">${esc(t('sfsNote'))}</label><textarea id="sfs-note-${sid}" rows="2" maxlength="1000" dir="auto" data-on-input="${_on('_sfsDraftIn',id,'note',_EL)}">${esc(D.note!=null?D.note:x.staff_note||'')}</textarea></div>
      ${vol?'':`<div class="form-group"><label for="sfs-reply-${sid}">${esc(t('sfsReply'))}</label><textarea id="sfs-reply-${sid}" rows="3" maxlength="1000" dir="auto" aria-describedby="sfs-rh-${sid}" data-on-input="${_on('_sfsDraftIn',id,'reply',_EL)}">${esc(D.reply!=null?D.reply:x.staff_reply||'')}</textarea><div class="am-meta" id="sfs-rh-${sid}">${esc(t('sfsReplyHint'))}</div></div>`}
      <div class="sfs-acts">${b('btn-primary','_sfsSave',t('sfsSave'))}${b('btn-secondary','_sfsEdit',t('cancelBtn'))}</div></div>`:'';
  return`<div class="sfs-row sfs-${esc(st)}${hot?' sfs-hot':''}" data-sid="${sid}">
    <div class="sfs-h">${_pill(_stTone('sfs-k-'+x.kind),esc(_sfsKindTxt(x)),'sfs-chip sfs-k-'+esc(x.kind))}${x.injury_severity?_pill('muted',esc(t(SFS_SEV[x.injury_severity])),'sfs-chip'):''}${_pill(_stTone('sfs-c-'+st),esc(t(SFS_ST[st]||'sfsFNew')),'sfs-chip sfs-c-'+esc(st))}<span class="am-meta">${esc(fmtStamp(x.created_at))}</span></div>
    <div class="sfs-meta">
      <span>${esc(t(vol?'bdgVolunteer':'sfsRider'))}: <b><bdi>${esc(x.rider_name||'—')}</bdi></b></span>
      <span>${esc(t('sfsAccount'))}: ${who}</span>
      <span>${esc(t('sfsSession'))}: <bdi>${esc(_sfsSessLbl(x))}</bdi>${x.session_location?` · <bdi>${esc(x.session_location)}</bdi>`:''}</span>
    </div>
    ${(x.injury_parts||[]).length?`<div class="sfs-meta"><span>${esc(t('sfsParts'))}: ${esc((x.injury_parts||[]).map(p=>t(SFS_PART[p]||p)).join(', '))}</span></div>`:''}
    ${(()=>{const A=[['sfsBrief',x.briefing,{none:'sfsANoBrief'}],['sfsHelmet',x.helmet_ok,{none:'sfsANoHelmet'}],['sfsBikeFit',x.bike_ok],['sfsReady',x.ready]].filter(a=>a[1]);
      const bad=A.filter(a=>a[1]!=='yes'),ok=A.filter(a=>a[1]==='yes'); // only what went wrong is read out; the yes answers fold (ui30)
      return(bad.length?`<div class="sfs-meta sfs-bad">${bad.map(a=>ans(...a)).join('')}</div>`:'')
        +(ok.length?`<details class="sfs-fine"><summary class="am-meta">${esc(t('sfsFineN').replace('{0}',ok.length))}</summary><div class="sfs-meta">${ok.map(a=>ans(...a)).join('')}</div></details>`:'');})()}
    ${(x.causes||[]).length?`<div class="sfs-meta"><span>${esc(t('sfsCause'))}: ${esc((x.causes||[]).map(c=>t(SFS_CAUSE[c]||c)).join(', '))}</span></div>`:''}
    ${line('sfsPrevent',x.prevent)}
    ${vol?'':`<div class="sfs-meta">${rate('sfsRSpeed',x.rate_speed)}${rate('sfsRCare',x.rate_care)}${rate('sfsRFa',x.rate_first_aid,true)}</div>`}
    ${line(vol?'sfsKind':'sfsComment',x.resp_comment)}${line('sfsIdeas',x.ideas)}
    ${line('sfsNote',x.staff_note)}${x.staff_reply?line('sfsReplied',x.staff_reply):''}
    ${x.handled_at?`<div class="am-meta">${esc(t('sfsHandled').replace('{0}',x.handled_by||'—').replace('{1}',fmtStamp(x.handled_at)))}</div>`:''}
    ${edHtml}
    ${acts&&!ed?`<div class="sfs-acts">${acts}</div>`:''}
  </div>`;
}
function _sfsEdit(id){S._sfsEd=S._sfsEd===id?null:id;if(S._sfsEd==null&&S._sfsDraft)delete S._sfsDraft[id];_sfsPaint();const n=document.getElementById('sfs-'+(S._sfsEd!=null?'note-':'x-')+id);if(n)try{n.focus({preventScroll:true});}catch(_){}}
function _sfsDraftIn(id,k,el){const D=(S._sfsDraft=S._sfsDraft||{})[id]||(S._sfsDraft[id]={});D[k]=el.value;}
async function _sfsWrite(x,args,ctx){
  if(S._sfsWr)return null;S._sfsWr=true;
  let r;try{r=await sb.rpc('staff_safety_set',{p_id:Number(x.id),p_status:null,p_note:null,p_reply:null,...args});}catch(e){r={error:e};}
  S._sfsWr=false;
  if(r&&r.error){_writeErr(r,ctx);_sfsPaint();return null;}
  if(!(Number(r.data)>0)){toast(t('sfsNoChange'),'info');_sfsLoad(true);return null;}
  return r;
}
// Followed up, Closed or Back to new: logged with an Undo that puts the status back.
async function _sfsStatus(id,st){
  const x=_sfsGet(id);if(!x||!SFS_ST[st]||x.status===st)return;
  const prev=x.status;
  if(!(await _sfsWrite(x,{p_status:st},'safety feedback '+st)))return;
  const msg=_lgw(()=>t(SFS_DONE[st]).replace('{0}',_sfsWho(x)));
  pushUndo(msg,async()=>{let u;try{u=await sb.rpc('staff_safety_set',{p_id:Number(x.id),p_status:prev,p_note:null,p_reply:null});}catch(e){u={error:e};}if(u&&u.error){_writeErr(u,'safety feedback undo');return false;}_sfsLoad(true);},{k:'safety',e:'safety_feedback',id:String(x.id)});
  toast(msg,'success');
  await _sfsLoad(true);
}
// The note and the reply, as typed ('' clears one); a reply the rider then sees on their booking.
async function _sfsSave(id){
  const x=_sfsGet(id);if(!x)return;
  const D=(S._sfsDraft||{})[id]||{},note=D.note!=null?String(D.note).trim():null,reply=D.reply!=null?String(D.reply).trim():null;
  const nCh=note!=null&&note!==(x.staff_note||''),rCh=reply!=null&&reply!==(x.staff_reply||'');
  if(!nCh&&!rCh){S._sfsEd=null;_sfsPaint();return;}
  if(!(await _sfsWrite(x,{p_note:nCh?note:null,p_reply:rCh?reply:null},'safety feedback note')))return;
  if(S._sfsDraft)delete S._sfsDraft[id];S._sfsEd=null;
  const msg=_lgw(()=>t(rCh&&reply?'sfsDoneReply':'sfsDoneNote').replace('{0}',_sfsWho(x)));
  logAction(msg,{k:'safety',e:'safety_feedback',id:String(x.id)});
  toast(msg,'success');
  await _sfsLoad(true);
}
function renderSafety(){
  const el=document.getElementById('tab-safety');if(!el)return;
  _sfsLoad();
  const D=S._sfs,W=_sfsV();
  const a=document.activeElement,fid=a&&a.id&&el.contains(a)&&/^(sfs-q|sfs-(note|reply)-\d+)$/.test(a.id)?a.id:'',pos=fid?[a.selectionStart,a.selectionEnd]:null; // a search or a note in use
  let body;
  if(S._sfsGone)body=_emptyState(t('sfsNoDb'));
  else if(!D)body=S._sfsErr?_loadErr(t('errConnection'),_on('_sfsLoad',true)):skeletonList();
  else{
    const c=D.counts||{},n=k=>k==='all'?(Number(c.new)||0)+(Number(c.followed)||0)+(Number(c.closed)||0):Number(c[k])||0;
    const pill=(k,l)=>`<button type="button" class="filter-pill${W.f===k?' active':''}" aria-pressed="${W.f===k}" data-on-click="${_on('_sfsSet','f',k)}">${esc(l)}${_cnt(n(k))}</button>`;
    const opt=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
    const sel=(k,label,opts)=>_fField(esc(label),`<select aria-label="${esc(label)}" data-on-change="${_on('_sfsSet',k,_P('value'))}">${opts}</select>`);
    const day=(k,label)=>_fField(esc(label),`<input type="date" aria-label="${esc(label)}" value="${esc(W[k])}" data-on-change="${_on('_sfsSet',k,_P('value'))}">`);
    const sess=[...new Map((D.items||[]).filter(x=>x.session_id).map(x=>[String(x.session_id),x])).values()];
    const main=sel('kind',t('sfsKind'),opt('',t('filterAll'),!W.kind)+Object.keys(SFS_KIND).map(k=>opt(k,t(SFS_KIND[k]),W.kind===k)).join('')+opt('vol',t('sfsVol'),W.kind==='vol'))
      +sel('cause',t('sfsCause'),opt('',t('filterAll'),!W.cause)+Object.keys(SFS_CAUSE).map(k=>opt(k,t(SFS_CAUSE[k]),W.cause===k)).join(''))
      +sel('sev',t('sfsSev'),opt('',t('filterAll'),!W.sev)+Object.keys(SFS_SEV).map(k=>opt(k,t(SFS_SEV[k]),W.sev===k)).join(''));
    const adv=sel('sess',t('sfsSession'),opt('',t('filterAll'),!W.sess)+sess.map(x=>opt(String(x.session_id),_sfsSessLbl(x),W.sess===String(x.session_id))).join(''))
      +day('from',t('sfsFrom'))+day('to',t('sfsTo'));
    body=`${_sfsTrendsHtml()}<div class="filter-bar">${listToolbar({key:'sfs',q:{v:W.q,fn:_on('_sfsQ',_P('value')),ph:t('sfsSearch')},
        pills:pill('new',t('sfsFNew'))+pill('followed',t('sfsFFol'))+pill('closed',t('sfsFClo'))+pill('all',t('filterAll')),
        f:[main,adv,[..._fS(_sfsV,'kind cause sev'),..._fS(_sfsV,'sess from to',true)],renderSafety],views:'safety',csv:_on('_sfsCsv')})}</div>
      <div id="sfs-list">${_sfsListHtml()}</div>`;
  }
  el.innerHTML=`${_secHead(esc(t('sfsTitle')))}${_secFoldRow('safety')}<div class="form-section ws-mt0">${body}</div>`;
  const f=fid&&document.getElementById(fid);if(f){try{f.focus({preventScroll:true});if(pos!=null)f.setSelectionRange(pos[0],pos[1]);}catch(_){}}
}
