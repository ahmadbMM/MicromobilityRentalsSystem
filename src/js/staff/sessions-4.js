// ── Sessions as a month (Claude Design #23) ──
// The same sessions as the list, filters included, laid out by day with the workshop's jobs
// booked for that day. A session opens in the list; a free day from today on starts a new one.
function _calMove(n){const[y,m]=(S._calYm||todayStr().slice(0,7)).split('-').map(Number);const d=new Date(y,m-1+n,1);S._calYm=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;renderSessions();}
function _calNew(iso){if(_sessDraftOn()&&_draftAsk('sessions',()=>_calNew(iso)))return;_n6rNsOpen(iso);setTimeout(()=>document.getElementById('sess-add-form')?.scrollIntoView({behavior:_sb(),block:'start'}),50);}
function _calOpen(id){S.sessView='list';selectSessionDetail(id);_pushNav();}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__sessCalHtml_1(event,el){S._calYm=null;renderSessions()}
function _sessCalHtml(list){
  if(_n6rCalWk())return _n6rCalWeekHtml(list); // a week at a time: a phone's default, a choice on a desk (2026-11-06, SS14)
  const today=todayStr(),ym=S._calYm||today.slice(0,7),[y,m]=ym.split('-').map(Number);
  const days=new Date(y,m,0).getDate(),lead=new Date(y,m-1,1).getDay();
  const byDay={};list.forEach(x=>{const d=String(x.session_date||x.id).slice(0,10);if(d.startsWith(ym))(byDay[d]=byDay[d]||[]).push(x);});
  const W=S._ws,jobs={};(W&&W.jobs||[]).forEach(j=>{if(['cancelled','completed'].includes(j.status))return;const d=j.scheduled_for?_ksaYmd(j.scheduled_for):String(j.preferred_date||'').slice(0,10);if(d.startsWith(ym))jobs[d]=(jobs[d]||0)+1;});
  let title=ym;try{title=_fmtD(new Date(y,m-1,15),{month:'long',year:'numeric'});}catch(_){}
  let cells=DAY_NAMES.map((_,i)=>`<div class="cal-dow">${esc(_dayShort(i))}</div>`).join('');
  for(let i=0;i<lead;i++)cells+='<div class="cal-cell cal-pad" aria-hidden="true"></div>';
  for(let d=1;d<=days;d++){
    const iso=`${ym}-${String(d).padStart(2,'0')}`,ss=(byDay[iso]||[]).sort((a,b)=>_sessStart(a).localeCompare(_sessStart(b))),jn=jobs[iso]||0;
    // Each session opens a pop-up over the month, wears its fill as a colour, and drags to another day ahead; every day
    // ahead has its + (it had one only while empty), and the coming week its heat and wind (2026-11-06, SS14/SS15).
    cells+=`<div class="cal-cell${iso===today?' today':''}${iso<today?' past':''}" data-day="${iso}"${_n6rCalDrop(iso,today)}>
      <div class="cal-dnum">${d}${_n6rWx(iso)}</div>${_splMarksIn(iso)}
      ${ss.map(_n6rCalEntry).join('')}
      ${jn?`<div class="cal-ws">${esc(t('calWs').replace('{0}',jn))}</div>`:''}
      ${_n6rCalAdd(iso,today)}
    </div>`;
  }
  return`<div class="sess-cal">
    <div class="cal-head">
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_calMove",-1)}" aria-label="${esc(t('calPrev'))}"><span aria-hidden="true">‹</span></button>
      <strong>${esc(title)}</strong>
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_calMove",1)}" aria-label="${esc(t('calNext'))}"><span aria-hidden="true">›</span></button>
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_on__sessCalHtml_1",_EV,_EL)}">${t('calToday')}</button>${_n6rCalModeHtml()}
    </div>
    <div class="cal-grid">${cells}</div>
  </div>`;
}
// Clone a session's bike config into the new-session form (staff picks a fresh date)
// The kind the form's buttons call a ride.
function _nsKindOf(s){return _rideKind(s)==='snd96'?'snd96':!_isCommunity(s)?'jcc':(['petromin','swim','workshop','event','runher','vlap','arena','defe5k','rm10k','blood','yoga','farm','ktri','t100r','paint','alula','wed','fri','tyouth','ktbus','testride'].includes(String(s.ride_kind||''))?String(s.ride_kind):'community');}
// A ride's fields as the form holds them, written on T: S for a clone, a scratch copy for _nsFill.
function _nsCopy(s,T){
  const slots=parseSlots(s.bike_slots)||{};
  // Everything the form asks for comes across, so a clone is the same session on a new date:
  // the event kind, its name, seats, meeting point, breakfast stop, add-ons and waitlist rule.
  // Only the date is left blank. The bike allocation follows below.
  T.newSessTitle=s.title||'';T.newSessTitleAr=s.title_ar||'';
  // An event's own words, price and audience, and any ride's route, come across too; a field the
  // original lacks is cleared, so nothing typed into an earlier form rides along.
  T.newSessDesc=s.description||'';T.newSessPrice=s.price!=null&&_kindIs(_rideKind(s),'ownPrice')?String(s.price):''; // a Victory Lap's price too: it fell to the 150 default (bug hunt 2026-10-28); the Arena race's
  T.newSessOpenAll=s.open_to_all!==false;T.newSessRoute=_newRt(s)?'':s.route_slug||'';T.newSessNrt=false; // a new route is one date's: the copy goes back to the usual one
  T.newSessGender=_sessGender(s)||''; // men only or women only comes across too (2026-10-27)
  T.newSessSpots=s.spots!=null?String(s.spots):'';T.newSessKm=_newRt(s)?{}:_rgKmOf(s);T.newSessLvl=_lvlStateOf(s);T.newSessMore=_moreStateOf(s);T.newSessPlace=_plId(s);T.newSessOne=false; // One ride is one date's: a copy offers the options again (2026-12-21)
  T.newSessInv=''; // each night has its own invitation
  T.newSessMapUrl=s.meet_url||'';
  T.newSessBfName=s.breakfast_name||'';T.newSessBfUrl=s.breakfast_url||'';
  // The announce time is a moment on the original's dates, and the clone has none yet: blank, never
  // one typed into a form cancelled earlier (2026-10-07: it rode along and hid the new ride's spot).
  T.newSessReveal='';T.newSessRevealMan=_revealManual(s)&&_hasBreakfast(s); // held until staff show it is no moment: the clone is held too (2026-12-24)
  // The picker has to show the stop the clone carries, because what it shows is what is saved:
  // the saved spot of that name, or "New" with the name and link filled in.
  {const _sp=s.breakfast_name&&(S.breakfastSpots||[]).find(x=>String(x.name||'').trim().toLowerCase()===String(s.breakfast_name).trim().toLowerCase());
  T.newSessBfSel=_sp?_sp.id:(s.breakfast_name?'__new':'');}
  try{const ad=typeof s.addons==='string'?JSON.parse(s.addons||'[]'):(s.addons||[]);T.newSessAddons=Array.isArray(ad)?ad.slice():[];}catch(e){T.newSessAddons=[];}
  T.newSessLockers=s.lockers===true;
  T.newSessFeat=slots._feat!=null?!!slots._feat:null; // a clone is featured as its original is; none set follows the kind (2026-11-13)
  T.newSessBfRate=String(slots._bfr||''); // when the restaurant is asked about, as the original's (2026-12-15)
  {const o=_ciwOf(s);T.newSessCiwF=o?o[0]:'';T.newSessCiwT=o?o[1]:'';} // its self check-in window too (2026-12-25)
  T.newSessBfMem=!!slots._bfm; // the breakfast spot for members only, as the original's (bike_slots._bfm, 2026-11-13)
  {const n=_fewAtOf(slots);T.newSessFewAt=n?String(n):'';} // the number Few spots left says itself at comes too, the switch does not (2026-11-18)
  T.newSessHost=_hostClean(slots._host); // and the date's host (2026-12-01)
  if(slots._wl&&typeof slots._wl==='object'){T.newSessWlMode=slots._wl.m==='pct'?'pct':'count';T.newSessWlVal=slots._wl.v!=null?String(slots._wl.v):'';}
  else{T.newSessWlMode='count';T.newSessWlVal='';}
  const m=String((slots._time)||'09:00 - 11:00').match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
  T.newSessT1=false;
  if(m){T.newSessStartTime=m[1];T.newSessEndTime=m[2];}
  else{const m1=_timeText(slots._time||'').match(/^\s*(\d{1,2}:\d{2})\s*$/);if(m1){T.newSessStartTime=m1[1].padStart(5,'0');T.newSessEndTime='';T.newSessT1=true;}} // one start time stays one time: its end may stay empty
  // The bike collection time is a field of the form too; a clone used to fall back to 45
  // minutes before the start whatever the original said.
  // A Petromin clone takes tonight's rule, not the time an older night was stored with (2026-11-02).
  T.newSessCollect=T.newSessEvent==='petromin'?'':slots._collect||'';
  T.newSessWlCollect=Object.prototype.hasOwnProperty.call(slots,'_wlCollect')?_timeText(slots._wlCollect):null; // the waitlist's own time comes too
  // Only bikes the picker can show come across. The fleet retired on 15 September was still on
  // every older session, and a clone put those bikes - invisible, so impossible to un-tick - into
  // the new night's capacity: places customers could book with no bike behind them.
  if(slots._bikes&&slots._bikes.length){
    T.newSessMode='fleet';T.newSessAssignedIds=_liveFleetIds(slots._bikes,true);
  }else if(typeof slots._total==='number'){
    T.newSessMode='total';T.newSessTotal=slots._total;
  }else{
    T.newSessMode='counts';
  }
  T.newSessTypeCaps=T.newSessMode==='total'?_tcapOf(slots):{}; // the places per bike type come too (2026-11-11)
  if(T.newSessMode==='counts'){
    const ts={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};
    // A plain number per type (the 'counts' shape) goes on M, as the editor reads it; reading it as
    // sizes gave every box 0 and the clone could not be saved without typing the fleet again.
    ['Road','Hybrid','Mountain','Kids'].forEach(ty=>{if(!ts[ty])ts[ty]=_emptySizes();if(typeof slots[ty]==='number')ts[ty].M=slots[ty]||0;else if(slots[ty]&&typeof slots[ty]==='object')BIKE_SIZES.forEach(sz=>{ts[ty][sz]=slots[ty][sz]||0;});});
    T.newSessTypeSizes=ts;
  }
  return T;
}
function cloneSession(id){
  const s=_sessDisp(id);if(!s||_isBlood(s))return; // a blood drive is set up on its own: the form has no blood kind, and its clone saved a plain circuit night on a -bd id (bug hunt 2026-11-11)
  if(_sessDraftOn()&&_draftAsk('sessions',()=>cloneSession(id)))return;
  _n6sFormReset();S.showAddSession=true;S.nsAddonsOpen=false;S.editSessionId=null;S._nsTplId=null;S.newSessDate='';S.newSessRepeat='1';S.newSessDays=[];S._nsAuto=null;S._nsFilledFrom=null;
  S.newSessEvent=_nsKindOf(s);
  _nsCopy(s,S);S._wtrNew=_wtrOf(id); // its water too, for the form's Water group
  renderSessions();
  setTimeout(()=>document.getElementById('sess-add-form')?.scrollIntoView({behavior:_sb(),block:'start'}),50);
}
// Fast clone (the user, 2026-11-15: "add a fast clone option on sessions that when clicked only asks for the date that the
// clone wanted to be in and its status of it open closed etc."): no form, only the date and the status. The copy is Copy a
// week's row (_n6sCopyRow: the same session with every bike type open, no invitation of its own, retired bikes left
// behind, the announce time moved by as many days) with its Arabic name, and a Petromin night takes tonight's collection
// rule as Clone does. Clash-checked like every new session; one Undo takes it away while nobody has booked it.
const FC_STATUS=[['draft','n6sPubDraft'],['open','statusOpen'],['closed','statusClosed'],['full','statusFull'],['fbk','ssFbkLbl']];
function _on__fc_bg(event,el){if(event.target===el)closeConfirm()}
function fastCloneSession(id){
  const s=_sessGet(id),host=document.getElementById('confirm-modal');
  if(!s||!host||s.status==='deleted'||_isBlood(s)||!_editOk('sessions'))return; // a blood drive is set up on its own, as for Clone
  const sts=FC_STATUS.filter(([k])=>k!=='draft'||_n6sCol('draft')),st=sts[0][0];
  S._fc={id,st};
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__fc_bg',_EV,_EL)}"><div class="confirm-box fc-box" role="dialog" aria-modal="true" aria-labelledby="fc-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="fc-t">${esc(t('fcBtn'))} · ${esc(_evName(s))} · ${esc(shortDate(_ssDay(s)))}</div>
      <button type="button" data-on-click="${_on('closeConfirm')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody fc-body">
      <label class="filter-field fc-f" for="fc-date"><span class="filter-field-lbl">${esc(t('dateLabel'))}</span><input type="date" id="fc-date" min="${todayStr()}"></label>
      <div class="filter-field fc-f"><span class="filter-field-lbl" id="fc-st-l">${esc(t('colStatus'))}</span>
        <div class="toggle-group fc-st" role="group" aria-labelledby="fc-st-l">${sts.map(([k,l])=>`<button type="button" class="toggle-btn${k===st?' active':''}" aria-pressed="${k===st}" data-fc="${k}" data-on-click="${_on('_fcPick',_EL,k)}">${esc(t(l))}</button>`).join('')}</div></div>
    </div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary" id="fc-go" data-on-click="${_on('_fcGo')}">${esc(t('cloneSessBtn'))}</button></div>
  </div></div>`;
  setTimeout(()=>_focFirst('fc-date'),30);
}
function _fcPick(el,k){
  if(!S._fc)return;S._fc.st=k;
  (el&&el.parentElement?el.parentElement.querySelectorAll('.toggle-btn'):[]).forEach(b=>{const on=b.dataset.fc===k;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
}
function _fcGo(){
  const d=S._fc,el=document.getElementById('fc-date'),v=String(el&&el.value||'');
  if(!d)return;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<todayStr()){if(el){_fieldErr(el,t('errPickDate'));el.focus();}return;} // a typed past date too (bug hunt 2026-12-09)
  S._fc=null;closeConfirm();
  return _busyRun('fast-clone',()=>_fcDo(d.id,v,d.st));
}
// The row Fast clone inserts: the session on that date, in that status (draft and full-no-waitlist are closed rows, marked).
function _fcRow(s,date,st){
  const row=_n6sCopyRow(s,Math.round((Date.parse(date+'T12:00:00Z')-Date.parse(_ssDay(s)+'T12:00:00Z'))/864e5));
  if(s.title_ar)row.title_ar=s.title_ar;
  const sl=parseSlots(row.bike_slots)||{};
  if(st==='fbk')sl._fbk=1; // the Petromin collection rule is the copied row's own now (_n6sCopyRow)
  row.bike_slots=JSON.stringify(sl);
  row.status=st==='open'||st==='full'?st:'closed';
  if('draft' in row)row.draft=st==='draft';
  return row;
}
async function _fcDo(id,date,st){
  const s=_sessGet(id);if(!s||s.status==='deleted')return;
  const rows=await _n6sClashGate([_fcRow(s,date,st)],null);if(!rows||!rows.length)return;
  const made=await _n6sInsertAll(rows,'fast clone session');if(!made.length)return;
  await _sessReload(made);
  const msg=`${shortDate(date)} - ${t('toastSessionReady')}`;
  toast(msg,'success');logAction(_lgw(()=>`${t('fcBtn')}: ${_evName(s)} ${shortDate(_ssDay(s))} → ${shortDate(date)}`));
  pushUndo(_lgw(()=>`${t('fcBtn')} ${shortDate(date)}`),async()=>{
    // Only while nobody has booked it since; a booked clone stays (its riders are real), as Copy a week's undo.
    const empty=made.filter(x=>!(_qBySession().get(x)||[]).some(e=>e.status!=='removed'&&e.status!=='cancelled'));
    if(empty.length&&_writeErr(await sb.from('sessions').delete().in('id',empty),'undo fast clone'))return false;
    await _sessReload(made);renderSessions();
  });
  S.selSessionDetail=made[0];renderSessions();
}
// Picking a kind fills what the staffer has not typed from the last ride of that kind, without its date, name, words or price
// (the staff review, 2026-10-28, S02-core2-14): admins make three to five rides a week and most fields repeat, and a Saturday ride
// used to start as "gather 21:00, start 23:00". Not typed = still what the form opened with or what the last pick put there. The
// bikes go as one: their mode and counts mean nothing apart. A template's form, or a clone's, has been filled already.
const NS_FILL_BIKES=['newSessMode','newSessTotal','newSessTypeSizes','newSessAssignedIds','newSessTypeCaps'];
function _nsFillBlank(){return{newSessLockers:true,newSessBfMem:false,newSessBfRate:'',newSessCiwF:'',newSessCiwT:'',newSessStartTime:'21:00',newSessEndTime:'23:00',newSessT1:false,newSessSpots:'',newSessMapUrl:'',newSessPlace:'',newSessBfName:'',newSessBfUrl:'',newSessBfSel:'',newSessRoute:'',newSessGender:'',newSessCollect:'',newSessWlCollect:null,newSessWlMode:'count',newSessWlVal:'',newSessAddons:[],
  newSessMode:'counts',newSessTotal:S._nsTotal0,newSessTypeCaps:{},newSessTypeSizes:{Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()},newSessAssignedIds:[]};}
// A new circuit night opens with the fleet's own numbers, whatever the last night was given (the user, 2026-12-15: "make these
// numbers the default for new sessions"). A clone and a template keep theirs, and staff may type others.
const JCC_TYPE_CAPS={Road:'50','Road Carbon':'8',Hybrid:'70',Mountain:'30',Kids:'10'},JCC_TOTAL=168;
function _nsFill(){
  if(S._nsTplId)return;
  if(S._nsTotal0===undefined)S._nsTotal0=S.newSessTotal; // what the form opened with
  const blank=_nsFillBlank(),base=S._nsAuto||blank,same=(a,b)=>{const nz=v=>v==null||v===''||(Array.isArray(v)&&!v.length)?'':JSON.stringify(v);return nz(a)===nz(b);},free=k=>same(S[k],base[k]);
  const k=S.newSessEvent||'jcc',day=x=>String(x.session_date||x.id);
  const last=allSessions().filter(x=>x.status!=='deleted'&&_nsKindOf(x)===k).sort((a,b)=>day(b).localeCompare(day(a))||String(b.id).localeCompare(String(a.id)))[0];
  const from=last?_nsCopy(last,{newSessEvent:k}):k==='community'?{newSessStartTime:'06:00',newSessEndTime:'06:30'}:k==='paint'?{newSessStartTime:'15:00',newSessEndTime:'18:00'}:k==='wed'?{newSessStartTime:'18:30',newSessEndTime:'19:00',newSessMapUrl:_wcMeetUrl()}:k==='fri'?{newSessStartTime:'06:30',newSessEndTime:'07:00',newSessMapUrl:FRI_MEET_URL,newSessKm:{...FRI_KMS}}:k==='tyouth'?{newSessStartTime:'05:15',newSessEndTime:'06:30',newSessMapUrl:TY_MEET_URL}:k==='rm10k'?{newSessStartTime:'05:30',newSessEndTime:'06:00',newSessMapUrl:BU_MAP_URL}:{}; // the Friday Ride: gather 6:30, start 7:00 (the user, 2026-12-20; 5:30 and 6:00 from 2026-12-07), its own meeting place, 60 km (the user, 2026-12-07) // the tee painting: 3 to 6 PM (2026-11-23); the Wednesday Community Ride: meet 6:30, ride 7 PM (2026-11-25)
  const next={...blank};Object.keys(blank).forEach(f=>{if(f in from)next[f]=from[f];});
  if(k==='jcc')Object.assign(next,{newSessMode:'total',newSessTotal:JCC_TOTAL,newSessTypeCaps:{...JCC_TYPE_CAPS},newSessAssignedIds:[],newSessTypeSizes:blank.newSessTypeSizes,newSessPlace:next.newSessPlace||'jcc'}); // a circuit night is at the circuit of the Places list
  const bikes=NS_FILL_BIKES.every(free),sg=S.newSessGender;
  Object.keys(next).forEach(f=>{if(NS_FILL_BIKES.includes(f)?bikes:free(f))S[f]=next[f];});
  if(S.newSessGender!==sg)S.newSessPt=[]; // confirmed for the other gender's date
  S._nsAuto=next;S._nsFilledFrom=last?day(last).slice(0,10):null;
}

// Check in the next waiting rider (keyboard shortcut N)
// On All sessions it means tonight: the oldest waiting row on the whole list used to win, and
// that was a rider left 'waiting' on a night long gone. On a ride staff approve only an
// approved rider is checked in, and the front desk does not handle those rides at all.
function _kbCheckInNext(){
  if(!_deskTabOk('queue')||!_editOk('queue'))return; // the Dashboard's button too: a role without Bookings does not check riders in (2026-10-05), nor one that only reads it (the Owner preset, 2026-11-06)
  // From another section, the queue opens first (on tonight's ride), so the next rider is
  // tonight's: the night last looked at could be last week's, with stale "waiting" rows.
  if(S.staffTab!=='queue')setStaffTab('queue');
  const today=todayStr(),fd=!isAdmin();
  const waiting=getQueue().filter(e=>{
    if(e.status!=='waiting')return false;
    if(S.sfSession==='all'?String(e.sessionDate||e.sessionId||'').slice(0,10)!==today:e.sessionId!==S.sfSession)return false;
    return !_apprSessIds.has(e.sessionId)||(!fd&&_apprOf(e)==='approved');
  }).sort((a,b)=>String(a.sessionId).localeCompare(String(b.sessionId))||a.queueNum-b.queueNum);
  if(!waiting.length){toast(t('kbNoWaiting'),'info');return;}
  showCheckinModal(waiting[0].id);
}

function selectSessionDetail(id){
  S.selSessionDetail=id||null;
  renderSessions();
  if(S.view==='staff'&&S.staffTab==='sessions')_pushNav(); // /sessions?session=<id> names the open session (2026-11-06)
  // On phone the detail replaces the list, so bring it to the top
  if(id&&window.matchMedia&&window.matchMedia('(max-width:767px)').matches){try{window.scrollTo({top:0,behavior:_sb()});}catch(_){window.scrollTo(0,0);}}
}
// The bike collection time on the session forms (2026-10-05). The box showed a time worked out from
// the start when the form was drawn, and the save took it as typed: change the start afterwards and
// the ride said bikes go out after it has left. Now only a time staff type is the form's
// (newSessCollect / editSessCollect); untouched, the box shows the default for the start as it
// stands (45 minutes before, as sessionCollectTime works it out for a ride with none), follows the
// start while it is edited, and saves nothing. A typed time later than the start is refused.
// A Petromin night hands bikes out from 6:45 PM (the owner, 2026-11-02), whatever its start. A new
// night stores it, so the card, ticket, Wallet pass and website all read it from the row; a time
// staff type still wins, and a night starting before 6:45 keeps the usual default.
const PETROMIN_COLLECT='18:45';
function _collectAuto(start,pm){const m=_hhmmToMin(start);return m==null?'':pm&&!_collectLate(PETROMIN_COLLECT,start)?PETROMIN_COLLECT:_minToHhmm(Math.max(0,m-COLLECT_BEFORE_MIN));}
function _nsCollectVal(start){return S.newSessCollect||(S.newSessEvent==='petromin'&&!_collectLate(PETROMIN_COLLECT,start)?PETROMIN_COLLECT:'');}
function _collectLate(collect,start){const c=_hhmmToMin(collect),s=_hhmmToMin(start);return c!=null&&s!=null&&c>s;}
function _collectFollow(id,start,typed,pm){if(typed)return;const el=document.getElementById(id);if(el)el.value=_collectAuto(start,pm);}
// The waitlist's box follows the start the same way until staff type in it (null = untouched; '' = emptied on purpose).
function _wlCollectFollow(id,start,typed,kind){if(typed!=null)return;const el=document.getElementById(id);if(el)el.value=_wlCollectAuto(start,kind);}
// What the form writes to bike_slots._wlCollect: undefined (nothing: the box was never touched, or emptied on a
// ride with no default anyway), '' (emptied: no time of its own on a circuit night), or the time typed.
function _wlCollectSlot(v,start,kind){if(v==null)return undefined;v=String(v).trim();if(!v)return _wlCollectAuto(start,kind)?'':undefined;return _hhmmToMin(v)==null?undefined:v;}
// The waitlist collects after the riders with a place, never before them.
function _wlCollectEarly(v,collect){const w=_hhmmToMin(v),c=_hhmmToMin(collect);return w!=null&&c!=null&&w<c;}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
// ── The Sessions section (2026-11-06) ──
// The owner: "separate the bookings and sessions pages, make them in separate clickable sections and add more features
// to the sessions page and customizability as much as possible". Sessions is a section of its own (/sessions, admins as
// before); Bookings keeps the roster, the waitlist and the Petromin page. On top of the list it had: figures for the
// sessions ahead, a search, time range pills, kind / fill / weekday / who-can-book / needs-attention filters (main +
// Advanced), more sorts, three layouts (cards, a table, the month), group by, compact rows, the table's columns and the
// cards' lines and page blocks chosen in Customize, a selection with bulk status changes, CSV exports and saved views.
// Everything but the search and the selection is remembered per staffer (ST_KEYS.sessions, state.sessions).
// The second round's columns (2026-11-06 review, SS12/SS13): attendance and money, and the expected fill.
const N6R_COLS=['owed','show','nsp','rate','first','mem','exp'];
const N6R_COL_KEY={owed:'n6rCOwed',show:'n6rCShow',nsp:'n6rCNsp',rate:'n6rCRate',first:'n6rCFirst',mem:'n6rCMem',exp:'n6rCExp'};
const SS_COLS=['date','day','time','kind','title','status','booked','left','fill','wl','in','done','noshow','money','loc','bf',...N6R_COLS];
const SS_COL_KEY={date:'colDate',day:'colDay',time:'ssCTime',kind:'ssKind',title:'ssCTitle',status:'colStatus',booked:'colBookings',left:'ssCLeft',fill:'ssCFill',wl:'ssCWl',in:'ssStIn',done:'ssCDone',noshow:'ssCNoshow',money:'ssCMoney',loc:'ticketLocation',bf:'ssCBf',...N6R_COL_KEY};
const SS_COL_SORT={date:'date',day:'day',time:'time',kind:'kind',title:'title',status:'status',booked:'bookings',left:'left',fill:'fill',wl:'wl'};
const SS_COLS_DEF='date,time,kind,status,booked,left,fill,wl';
const SS_CARD={kind:'ssKKind',bar:'ssKBar',bf:'ssCBf',reveal:'ssKReveal',types:'ssKTypes',gender:'sgLabel'}; // sessCard lists the hidden ones
const SS_BLOCK={figs:'ssBFigs',bw:'ssBBw',promo:'ssBPromo',alerts:'n6rBAlerts'}; // sessHide lists the hidden ones
const SS_RANGE={all:'filterAll',up:'ssRUp',today:'ssRToday',week:'ssRWeek',month:'ssRMonth',past:'ssRPast'};
const SS_FILL={all:'filterAll',empty:'ssFEmpty',low:'ssFLow',high:'ssFHigh',full:'ssFFull',wl:'ssFWl'};
const SS_FLAG={all:'filterAll',co:'ssFlCo',types:'ssFlTypes'};
const SS_GROUP={none:'ssGNone',day:'colDay',week:'ssGWeek',month:'ssGMonth',kind:'ssKind',status:'colStatus',dow:'ssDow'};
const SS_SORT={date:'colDate',time:'ssCTime',day:'colDay',kind:'ssKind',title:'ssCTitle',status:'colStatus',bookings:'colBookings',capacity:'colCapacity',left:'ssCLeft',fill:'ssCFill',wl:'ssCWl'};
const SS_KIND_KEY={jcc:'evJccName',saturday:'evSatName',petromin:'evPetroName',swim:'evSwimName',workshop:'evWorkshopName',snd96:'evSnd96Name',event:'evEventName',runher:'evRunHerName',defe5k:'evDefeName',rm10k:'evBuName',vlap:'evVlapName',arena:'evArenaName',blood:'evBloodName',yoga:'evYogaName',farm:'evFarmName',ktri:'evKtriName',t100r:'evT1Name',paint:'evPaintName',alula:'evAlName',wed:'evWedName',fri:'evFriName',tyouth:'evTyName'};
function _ssKindName(k){return t(SS_KIND_KEY[k]||'evJccName');}
function _ssList(v){return String(v||'').split(',').filter(Boolean);}
function _ssCols(){const l=_ssList(S.sessCols).filter(c=>SS_COLS.includes(c));return l.length?l:_ssList(SS_COLS_DEF);}
function _ssShow(k){return !_ssList(S.sessCard).includes(k);}
