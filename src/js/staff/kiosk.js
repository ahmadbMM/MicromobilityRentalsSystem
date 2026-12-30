function _koLocks(){
  let o=S._koLock;
  if(!o){try{o=JSON.parse(localStorage.getItem('cq_kolock')||'{}');}catch(_){o=null;}o=S._koLock=(o&&typeof o==='object'&&!Array.isArray(o))?o:{};}
  const now=Date.now();
  Object.keys(o).forEach(k=>{const v=o[k];if(!v||typeof v!=='object'||(v.until?v.until<=now:now-(Number(v.at)||0)>KO_LOCK_MS))delete o[k];});
  return o;
}
function _koLockSave(){try{localStorage.setItem('cq_kolock',JSON.stringify(S._koLock||{}));}catch(_){}}
function _koLocked(id){const v=_koLocks()[id];return!!(v&&v.until);}
function _koMiss(id){const o=_koLocks(),v=o[id]||(o[id]={n:0});v.n=(Number(v.n)||0)+1;v.at=Date.now();if(v.n>=KO_LOCK_N)v.until=v.at+KO_LOCK_MS;_koLockSave();return!!v.until;}
function _koHit(id){const o=_koLocks();if(o[id]){delete o[id];_koLockSave();}}
async function _koPick(id){
  const K=S._kiosk;if(!K||K.busy)return;
  if(_koLocked(id)){K.err=t('kioskTooMany');_koRender();return;}
  const c=(S.customers||[]).find(x=>x.id===id)||{};
  K.busy=true;K.err='';_koRender();
  let r;try{r=await sb.from('customers').select('emergency_phone,birth_date').eq('id',id).limit(1);}catch(e){r={error:e};}
  if(S._kiosk!==K)return;K.busy=false;
  const miss=!!(r&&r.error&&/emergency/.test(String(r.error.message||''))); // a database before the emergency columns
  if(r&&r.error&&!miss){K.err=t('kioskFail');_koRender();return;}
  const row=(!miss&&r&&r.data&&r.data[0])||{},em=_koDigits(row.emergency_phone),yr=String(row.birth_date||c.birth_date||'').slice(0,4);
  K.chk=em.length>=4?{k:'em',d:em.slice(-4)}:/^(19|20)\d\d$/.test(yr)?{k:'yr',d:yr}:{k:'ph',d:_koDigits(c.phone).slice(-4)};
  K.pick=id;K.last4='';_koGo('confirm');
}
function _koConfirm(){
  const K=S._kiosk;const c=(S.customers||[]).find(x=>x.id===K.pick);if(!c||!K.chk)return _koGo('find');
  const v=_koDigits(_koVal('last4'));
  if(v.length!==4||v!==K.chk.d){
    K.tries++;K.D.last4='';
    const locked=_koMiss(c.id);
    if(K.tries>=3||locked){_koReset();K.err=t('kioskTooMany');_koRender();return;}
    K.err=t('kioskLast4Wrong');_koRender();return;
  }
  _koHit(c.id);
  K.isNew=false;K.dup=false; // an account found and confirmed leaves New account behind (bug hunt 2026-11-18): its details step drew the new account's boxes again and every Continue said the number was taken
  K.acct={id:c.id,name:c.name||'',email:c.email||'',phone:c.phone||'',gender:c.gender||null,height:c.height||null,type:c.type_preference||'',nationality:c.nationality||'',birth:c.birth_date||''};
  K.D.height=K.acct.height?String(K.acct.height):'';K.D.type=K.acct.type;
  K.busy=true;K.err='';_koRender();
  _koNeeds(c).then(need=>{if(S._kiosk!==K)return;K.busy=false;K.need=need;_koGo(Object.values(need).some(Boolean)?'details':'ride');},
    ()=>{if(S._kiosk!==K)return;K.busy=false;K.err=t('kioskFail');_koRender();}); // a failure no longer leaves the button greyed until the idle reset
}
// What the account still lacks for a booking: the first emergency contact, the nationality (from the
// first booking) and the birth date (from the fourth), read fresh: the synced copy does not carry the contact.
async function _koNeeds(c){
  let r;try{r=await sb.from('customers').select('id,nationality,birth_date,emergency_phone').eq('id',c.id).limit(1);}catch(e){r={error:e};}
  let em=true;
  if(r&&r.error&&/emergency/.test(String(r.error.message||''))){em=false;try{r=await sb.from('customers').select('id,nationality,birth_date').eq('id',c.id).limit(1);}catch(e){r={error:e};}}
  if(r&&r.error)throw r.error; // a failed read said kioskFail; it used to drop the required emergency contact silently (bug hunt 2026-10-28)
  const row=(r&&!r.error&&r.data&&r.data[0])||{};
  const nat=row.nationality!==undefined?row.nationality:c.nationality,birth=row.birth_date!==undefined?row.birth_date:c.birth_date;
  const n=_pgCount(c)+1,due=_pgDue({nationality:nat,birth_date:birth},n);
  return{em:em&&!(r&&r.error)&&!String(row.emergency_phone||'').trim(),nat:due.includes('nat'),birth:due.includes('birth')};
}
function _koNew(){const K=S._kiosk;K.isNew=true;K.acct=null;K.dup=false;K.need={em:true,nat:true,birth:false};_koGo('details');}
// The details step: a new account's name and phone, and whatever an account lacks.
function _koDetailsNext(){
  const K=S._kiosk;_koKeep();const D=K.D,err=(k,m)=>{K.err=m;K.errAt=k;_koRender();const f=document.querySelector(`#kiosk [data-ko="${k}"]`);if(f)f.focus();return false;};
  if(K.isNew){
    const f=_titleCaseName(_nameClean(D.first)),l=_titleCaseName(_nameClean(D.last));
    if([...f].length<2||[...l].length<2)return err('first',t('errEnterName'));
    if(!_nameCharsOk(f,l))return err('first',t('errNameChars'));
    if(!_namePartsOk(f,l))return err('first',t('errNameShort'));
    const ph=_normPhone(_koDigits(D.phone),D.cc||'+966');
    if(!/^\+?[0-9]{8,15}$/.test(ph))return err('phone',t('kioskPhoneErr'));
    if((S.customers||[]).some(c=>!c.merged_into&&_koSame(ph,c.phone))){K.err=t('kioskPhoneTaken');K.errAt='phone';K.dup=true;_koRender();return false;}
    K.dup=false;
    K.acct={id:null,name:f+' '+l,email:'',phone:ph,height:null,type:'',nationality:'',birth:''};
  }
  if(K.need.em){
    const n=_nameClean(D.emName),ph=_normPhone(_koDigits(D.emPhone),D.emCc||'+966');
    if([...n].length<2||!_nameCharsOk(n)||!_namePartsOk(n))return err('emName',t('errEmName'));
    if(!/^\+?[0-9]{8,15}$/.test(ph))return err('emPhone',t('errEmPhone'));
    if(_koSame(ph,K.acct.phone))return err('emPhone',t('errEmSelf'));
    if(!EM_RELS.includes(D.emRel))return err('emRel',t('errEmRelation'));
    K.em={name:n,phone:ph,rel:D.emRel};
  }
  if(K.need.nat&&!D.nat)return err('nat',t('kioskNatErr'));
  if(K.need.birth){const b=String((document.getElementById('ko-birth')||{}).value||D.birth||'');if(!b)return err('birth',t('kioskBirthErr'));const e=_dobErr(b);if(e)return err('birth',e);D.birth=b;}
  _koGo('ride');
  return true;
}
function _koRide(sid){
  const K=S._kiosk,s=_sessGet(sid);if(!K||!_koSessOk(s))return;
  if(_koSgNo(s)){K.err=_sgErr(s);_koRender();return;}
  if(_sessFull(s))return;
  if(K.sid!==sid)K.ok=false; // a tick given on another session's waiver is not consent to this one's
  K.sid=sid;
  const mine=_koMine(sid);
  if(mine){K.res={id:mine.id,qn:mine.queueNum,name:mine.name,sid,already:true};_koGo('done');return;}
  _koGo(_needsBike(s)?'bike':'waiver');
}
function _koTypes(s){return bikeTypeOpts(_ownOffered(s),_noCarbon(s)).filter(x=>x!=='Any'&&!_typeClosed(s,x)&&!((_capLeft(s,x)??1)<=0));} // the kiosk's device is signed in as staff, whom the server lets through a closed type; a full one (2026-11-11) it refuses without Add anyway, which a rider at the kiosk is not asked
// What this session charges for a type, as the booking is written: nothing on a free ride, an event's own seat price, else the type's.
function _koFare(s,ty){if(_isFreeRide(s))return 0;const f=_sessFare({sessionId:s.id,typePreference:ty});return f!=null?f:priceForType(ty);}
function _koPrice(s,ty){if(_isFreeRide(s))return'';const p=_koFare(s,ty);return`<small>${p>0?_money(p):esc(t('invFree'))}</small>`;}
function _koType(ty){const K=S._kiosk;_koKeep();K.D.type=ty;_koRender();}
function _koBikeNext(){
  const K=S._kiosk;_koKeep();const s=_sessGet(K.sid),h=parseInt(_koDigits(K.D.height),10);
  if(!(h>=80&&h<=230)){K.err=t('sr3kHeightErr');K.errAt='height';_koRender();return;} // the range it checks (80-230), said as the Saturday walk-in says it: errValidHeightCm says the account's 80-250 (full review 2026-12-22)
  if(!_koTypes(s).includes(K.D.type)){K.err=t('kioskTypeErr');K.errAt='type';_koRender();return;}
  _koGo('waiver');
}
function _koAgree(on){const K=S._kiosk;K.ok=!!on;_koRender();}
// The writes, in order: the account (a new one through customer_signup), what it lacked, the booking.
async function _koSubmit(){
  const K=S._kiosk;if(!K||K.busy)return;
  const s=_sessGet(K.sid);if(!_koSessOk(s)){_koGo('ride');K.err=t('kioskRideGone');_koRender();return;} // _koGo clears the message: said after it
  if(_koSgNo(s)){_koGo('ride');K.err=_sgErr(s);_koRender();return;}
  const ver=_waiverVersionFor(s);if(ver&&!K.ok)return;
  // Filled while the walk-in read the waiver: the staff insert passes _capacity_guard, so it is refused here (bug hunt 2026-10-28).
  if(_sessFull(s)||(spotsLeft(s.id)<1&&_holdsSpot({status:'waiting',typePreference:_needsBike(s)?K.D.type:'None'},s))){_koGo('ride');K.err=t('bh28KioskRideFull');_koRender();return;}
  K.busy=true;K.err='';_koRender();
  const fail=m=>{K.busy=false;K.err=m||t('kioskFail');_koRender();};
  const D=K.D,bike=_needsBike(s),h=bike?parseInt(_koDigits(D.height),10)||null:null,ty=bike?D.type:'None';
  const patch={};
  if(K.need.nat&&D.nat)patch.nationality=D.nat;
  if(K.need.birth&&D.birth)patch.birth_date=D.birth;
  if(K.need.em&&K.em)Object.assign(patch,{emergency_name:K.em.name,emergency_phone:K.em.phone,emergency_relation:K.em.rel});
  if(h&&h>=HEIGHT_MIN&&h<=250&&!K.acct.height)patch.height=h;
  if(bike&&ty&&ty!=='Own'&&(!K.acct.type||K.acct.type==='Any'))patch.type_preference=ty;
  if(!K.acct.id){
    const id=uid(),pwd='Mk'+Array.from(crypto.getRandomValues(new Uint8Array(9)),b=>b.toString(16).padStart(2,'0')).join('')+'7'; // nobody knows it: the rider sets one through Forgot password or the desk
    let r;try{r=await sb.rpc('customer_signup',{p_id:id,p_name:K.acct.name,p_email:'',p_phone:K.acct.phone,p_pwd:pwd,p_height:(h&&h>=HEIGHT_MIN&&h<=250)?h:null,p_type_preference:(ty&&ty!=='None'&&ty!=='Own')?ty:'Any',p_gender:null,p_heard_from:'desk'});}catch(e){r={error:e};}
    if(r&&r.error){_writeLog(r.error,'kiosk signup','rpc');return fail(_isNameCharsErr(r.error)?t('errNameChars'):_isNameShortErr(r.error)?t('errNameShort'):'');}
    K.acct.id=id;delete patch.height;delete patch.type_preference;
    S.customers=[...(S.customers||[]),{id,name:K.acct.name,email:'',phone:K.acct.phone,height:(h&&h>=HEIGHT_MIN&&h<=250)?h:null,type_preference:ty&&ty!=='None'?ty:'Any',nationality:patch.nationality||null,created_at:new Date().toISOString()}];
    logAction(_lgw(()=>t('logAcctCreated')+K.acct.name+' · '+t('kioskBadge')));
  }
  if(Object.keys(patch).length){
    const r=await sb.from('customers').update(patch).eq('id',K.acct.id);
    if(_writeErr(r,'kiosk account'))return fail(_emErrSay(r.error));
    const c=(S.customers||[]).find(x=>x.id===K.acct.id);if(c){['nationality','birth_date','height','type_preference'].forEach(k=>{if(k in patch)c[k]=patch[k];});}
  }
  const at=new Date().toISOString();
  const mk=()=>_applyDefaultPay({id:uid(),name:K.acct.name,email:K.acct.email||'',phone:K.acct.phone||'',size:h?heightToSize(h,ty):'',height:h,typePreference:ty,paid:false,assignedBikeId:null,
    sessionId:s.id,sessionDay:s.day,sessionDate:s.session_date||s.id,queueNum:nextQNum(s.id),status:'waiting',registeredAt:at,walkIn:false,customerId:K.acct.id,
    price:_koFare(s,ty),approval:null,via:S._koNoVia?null:'kiosk'},true);
  const row=e=>{const o=entryToDB(e);if(ver){o.waiver_version=ver;o.waiver_at=at;}return o;};
  let e=mk(),res=null;
  for(let i=0;i<3;i++){
    res=await sb.from('queue_entries').insert(row(e));
    const m=res&&res.error?String(res.error.code||'')+' '+String(res.error.message||''):'';
    if(m&&/\bvia\b/.test(m)&&/PGRST204|42703|column/i.test(m)){S._koNoVia=true;e={...e,via:null};continue;} // a database before 20261009230000
    if(m&&/23505|duplicate|unique/i.test(m)){await loadDataLight().catch(()=>{});e={...e,queueNum:nextQNum(s.id)};continue;}
    break;
  }
  if(_writeErr(res,'kiosk booking'))return fail('');
  if(ver){e.waiverVersion=ver;e.waiverAt=at;}
  S.queue=[...getQueue().filter(x=>x.id!==e.id),e];
  logAction(_lgw(()=>`${t('kioskBadge')}: #${e.queueNum} ${e.name}`),{k:'kiosk',e:'booking',id:e.id});
  K.busy=false;K.res={id:e.id,qn:e.queueNum,name:e.name,sid:s.id};
  _koGo('done');
  try{_ntSync();}catch(_){}
  loadDataLight().catch(()=>{});
}
// ── I need help (31 December 2026) ──
// On every page of the kiosk: the desk's own Call for help (S._hlpMe.help, one small message on the staff presence channel), from
// the kiosk, so every other staff phone shows "Help at the kiosk" with On my way. The call belongs to the tablet, not to the
// booking being made: going back to the first page by itself keeps it. Answered, the tablet says somebody is coming and the call
// ends a minute later; unanswered it ends after the ten minutes every call has. No name of a rider or a colleague is shown.
function _koHelpHtml(){
  const H=S._koHelp,st=H&&H.st;
  if(st==='on'||st==='coming')return`<span class="ko-help-on">${_artIcon(st==='on'?'hand':'check',20)} ${esc(t(st==='on'?'kioskHelpOn':'kioskHelpComing'))}</span>${st==='on'?`<button type="button" class="ko-exit" data-on-click="${_on('_koHelpEnd')}">${t('cancelBtn')}</button>`:''}`;
  return`<button type="button" class="ko-btn ko-help-b" data-on-click="${_on('_koHelpGo')}">${_artIcon('hand',20)} ${esc(t('kioskHelp'))}</button>${st==='off'?`<span class="ko-help-no">${esc(t('kioskHelpOff'))}</span>`:''}`;
}
function _koHelpDraw(){const b=document.getElementById('ko-help');if(b)b.innerHTML=_koHelpHtml();}
function _koHelpGo(){
  const ch=_n6bPresCh;clearTimeout(S._koHelpT);
  if(!ch||ch.state!=='joined'){S._koHelp={st:'off'};_koHelpDraw();S._koHelpT=setTimeout(()=>{S._koHelp=null;_koHelpDraw();},20000);return;} // the call could not reach anybody
  const id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  S._hlpMe={...(S._hlpMe||{}),help:{id,at:new Date().toISOString(),where:'kiosk',note:'',name:t('kioskBadge'),d:_hlpDev()}};
  S._koHelp={st:'on',id};S._koHelpT=setTimeout(_koHelpEnd,6e5);
  _n6bPresSet();_koHelpDraw();
  logAction(_lgw(()=>t('hlpLogCall').replace('{0}',_hlpWhere('kiosk'))));
}
// A colleague's answer, from a presence sync (_hlpSeen names it when the call is this tablet's)
function _koHelpCame(){
  const H=S._koHelp;if(!H||H.st!=='on'||!((S._hlpComing&&S._hlpComing.get(H.id))||[]).length)return;
  H.st='coming';clearTimeout(S._koHelpT);S._koHelpT=setTimeout(_koHelpEnd,60000);_koHelpDraw();
}
function _koHelpEnd(){
  clearTimeout(S._koHelpT);S._koHelp=null;
  const x={...(S._hlpMe||{})};if(x.help&&x.help.where==='kiosk'){delete x.help;S._hlpMe=Object.keys(x).length?x:null;_n6bPresSet();}
  _koHelpDraw();
}
async function _koExit(){
  const K=S._kiosk;if(!K||K.exiting)return;K.exiting=true;
  try{
    const p=await _koPins();
    if(p.err){toast(t('errConnection'),'error');return;}
    if(p.none){_kioskClose();return;} // no PIN anywhere (a database without them): nothing to ask
    const ok=await new Promise(res=>{
      const m=document.getElementById('op-gate-modal');if(!m){res(false);return;}
      if(S._opg&&S._opg.approve)_opGateDone();
      S._opg={switching:true,approve:{what:t('kioskExitWhat'),res,title:t('kioskExitTitle'),sub:t('kioskExitSub')},list:p.list,missing:false,pick:p.list.length===1?p.list[0].name:null,digits:'',msg:'',busy:false,shake:false};
      m.style.display='flex';_opGateRender();
    });
    if(ok)_kioskClose();
  }finally{if(S._kiosk)S._kiosk.exiting=false;}
}
function _kioskClose(){
  const K=S._kiosk;_koHelpEnd();
  try{localStorage.removeItem('cq_kiosk');}catch(_){}
  if(K){clearTimeout(K.timer);if(S.lang!==K.lang0)setLang(K.lang0,true);}
  S._kiosk=null;
  const h=document.getElementById('kiosk');if(h)h.remove();
  document.body.classList.remove('kiosk-on');
  logAction(_lgw(()=>t('kioskOffLog')));
  try{renderStaffQueue();}catch(_){}
}
// ── Drawing ──
function _koField(k,label,inner){const K=S._kiosk;const bad=K.errAt===k&&K.err;return`<div class="ko-field${bad?' ko-bad':''}"><label for="ko-${k}">${label}</label>${inner}</div>`;}
function _koInput(k,label,o){
  const K=S._kiosk,v=K.D[k]??'';o=o||{};
  return _koField(k,label,`<input id="ko-${k}" data-ko="${k}" type="${o.type||'text'}"${o.mode?` inputmode="${o.mode}"`:''} autocomplete="off" maxlength="${o.max||60}" value="${esc(v)}"${o.ph?` placeholder="${esc(o.ph)}"`:''}${o.name?` data-on-input="${_on('_nameInput',_EL)}"`:''}${o.ltr?' dir="ltr"':''}>`);
}
function _koPhone(k,ck,label){
  const K=S._kiosk;
  return _koField(k,label,`<div class="ko-phone" dir="ltr"><select data-ko="${ck}" aria-label="${esc(t('a11yDialCode'))}">${_ccOpts(K.D[ck]||'+966')}</select><input id="ko-${k}" data-ko="${k}" type="tel" inputmode="tel" autocomplete="off" maxlength="16" value="${esc(K.D[k]||'')}" placeholder="5x xxx xxxx"></div>`);
}
function _koBtn(fn,label,cls,args,dis){return`<button type="button" class="ko-btn${cls?' '+cls:''}"${dis?' disabled':''} data-on-click="${_on(fn,...(args||[]))}">${label}</button>`;}
function _koSessCard(s){
  const full=_sessFull(s),mine=_koMine(s.id);
  return`<li><button type="button" class="ko-ride${full?' ko-full':''}"${full?' disabled':''} data-on-click="${_on('_koRide',s.id)}">
    <span class="ko-ride-name">${esc(_evName(s))}</span>
    <span class="ko-ride-ln">${_cuIc('clock',18)}${_ltrH(esc(sessionTime(s)))}</span>
    ${mine?`<span class="ko-ride-tag">${esc(t('kioskAlready').replace('{0}',String(mine.queueNum??'')))}</span>`:full?`<span class="ko-ride-tag">${esc(t('statusFull'))}</span>`:''}
  </button></li>`;
}
function _koBody(){
  const K=S._kiosk,D=K.D,st=K.step;
  const back=to=>`<button type="button" class="ko-back" data-on-click="${_on('_koGo',to)}">${_cuIc('back',18,true)}<span>${t('regBackBtn')}</span></button>`;
  const err=K.err?`<div class="ko-err" role="alert">${esc(K.err)}</div>`:'';
  if(st==='home')return`<h1 class="ko-h1" id="ko-title">${t('kioskWelcome')}</h1><p class="ko-sub">${t('kioskWelcomeSub')}</p>${err}
    <div class="ko-choices">${_koBtn('_koGo',`${_cuIc('person',26)}<span>${t('kioskHaveAcct')}</span>`,'ko-big',['find'])}${_koBtn('_koNew',`${_cuIc('plus',26)}<span>${t('kioskNewAcct')}</span>`,'ko-big ko-alt')}</div>`;
  if(st==='find'){
    const hits=K.hits;
    return`${back('home')}<h1 class="ko-h1" id="ko-title">${t('kioskFindTitle')}</h1><p class="ko-sub">${t('kioskFindSub')}</p>
      ${_koPhone('phone','cc',t('authPhone'))}${err}${_koBtn('_koFind',t('kioskFindBtn'),'ko-primary')}
      ${hits?(hits.length?`<h2 class="ko-h2">${t('kioskPickYou')}</h2><ul class="ko-list">${hits.map(c=>`<li><button type="button" class="ko-hit" data-on-click="${_on('_koPick',c.id)}"><span class="ko-hit-name" dir="auto">${esc(_koMask(c.name))}</span>${_cuIc('go',18,true)}</button></li>`).join('')}</ul>
        <p class="ko-note">${t('kioskNotYou')}</p>${_koBtn('_koNew',t('kioskNewAcct'),'ko-ghost')}`
        :`<div class="ko-empty" role="status">${t('kioskNoAcct')}</div>${_koBtn('_koNew',t('kioskNewAcct'),'ko-primary')}`):''}`;
  }
  if(st==='confirm'){
    const c=(S.customers||[]).find(x=>x.id===K.pick)||{};
    return`${back('find')}<h1 class="ko-h1" id="ko-title">${t('kioskConfirmTitle')}</h1><p class="ko-sub"><bdi>${esc(_koMask(c.name))}</bdi></p>
      ${(()=>{const lk=K.chk&&K.chk.k==='em'?'bh28KioskEmLast4':K.chk&&K.chk.k==='yr'?'bh28KioskBirthYear':'kioskLast4';return _koField('last4',t(lk),`<input id="ko-last4" data-ko="last4" aria-label="${esc(t(lk))}" type="password" inputmode="numeric" autocomplete="off" maxlength="4" dir="ltr" class="ko-pin" value="">`);})()}
      ${err}${_koBtn('_koConfirm',K.busy?t('pgSaving'):t('kioskConfirmBtn'),'ko-primary',[],K.busy)}`;
  }
  if(st==='details'){
    const nd=K.need;
    return`${back(K.isNew?'home':'find')}<h1 class="ko-h1" id="ko-title">${t(K.isNew?'kioskNewTitle':'kioskMoreTitle')}</h1><p class="ko-sub">${t(K.isNew?'kioskNewSub':'kioskMoreSub')}</p>
      ${K.isNew?`<div class="ko-row">${_koInput('first',t('firstName'),{name:1})}${_koInput('last',t('lastName'),{name:1})}</div>${_koPhone('phone','cc',t('authPhone'))}`:''}
      ${nd.em?`<fieldset class="ko-set"><legend>${t('emTitle')}</legend>${_koInput('emName',t('emName'),{name:1,max:80})}${_koPhone('emPhone','emCc',t('emPhone'))}
        ${_koField('emRel',t('emRelation'),`<select id="ko-emRel" data-ko="emRel" aria-label="${esc(t('emRelation'))}"><option value="">${t('emPick')}</option>${EM_RELS.map(k=>`<option value="${k}"${D.emRel===k?' selected':''}>${esc(t('emRel_'+k))}</option>`).join('')}</select>`)}</fieldset>`:''}
      ${nd.nat?_koField('nat',t('nationalityLabel'),`<select id="ko-nat" data-ko="nat" aria-label="${esc(t('nationalityLabel'))}"><option value="">${t('kioskPick')}</option>${nationalityOpts(D.nat||'')}</select>`):''}
      ${nd.birth?_koField('birth',t('birthDateLabel'),dobFieldHtml('ko-birth',D.birth||'')):''}
      ${err}${K.dup?_koBtn('_koGo',t('kioskHaveAcct'),'ko-ghost',['find']):''}${_koBtn('_koDetailsNext',t('regContinueBtn'),'ko-primary')}`;
  }
  if(st==='ride'){
    const rides=_koRides();
    return`${back(K.isNew||Object.values(K.need).some(Boolean)?'details':'find')}<h1 class="ko-h1" id="ko-title">${t('kioskRideTitle')}</h1><p class="ko-sub">${t('kioskRideSub')}</p>${err}
      ${rides.length?`<ul class="ko-list ko-rides">${rides.map(_koSessCard).join('')}</ul>`:`<div class="ko-empty" role="status">${t('kioskNoRides')}</div>`}`;
  }
  if(st==='bike'){
    const s=_sessGet(K.sid),h=parseInt(_koDigits(D.height),10),types=_koTypes(s);
    const fit=h>=80&&D.type&&D.type!=='Own'?bikeFit(h,D.type):'';
    return`${back('ride')}<h1 class="ko-h1" id="ko-title">${t('kioskBikeTitle')}</h1>
      ${_koInput('height',`${t('colHeight')} (${t('cmUnit')})`,{type:'number',mode:'numeric',max:3,ltr:1})}
      <fieldset class="ko-set${K.errAt==='type'&&K.err?' ko-bad':''}"><legend>${t('bikeTypeLabel')}</legend><div class="ko-types">${types.map(ty=>`<button type="button" class="ko-type${D.type===ty?' on':''}" aria-pressed="${D.type===ty}" data-on-click="${_on('_koType',ty)}"><span>${esc(typeLabel(ty))}</span>${_koPrice(s,ty)}</button>`).join('')}</div></fieldset>
      ${fit?`<div class="ko-fit" role="status">${esc(t('kioskYourSize').replace('{0}',fit==='Kids'?typeLabel('Kids'):fit))}</div>`:''}
      ${err}${_koBtn('_koBikeNext',t('regContinueBtn'),'ko-primary')}`;
  }
  if(st==='waiver'){
    const s=_sessGet(K.sid),ver=_waiverVersionFor(s),w=ver?_waiverCopy(s):null;
    return`${back(_needsBike(s)?'bike':'ride')}<h1 class="ko-h1" id="ko-title">${esc(w?w.title:t('kioskJoinTitle'))}</h1>
      <div class="ko-sess"><b>${esc(_evName(s))}</b> · ${_ltrH(esc(sessionTime(s)))} · <bdi>${esc(K.acct?K.acct.name:'')}</bdi></div>
      ${w?`<div class="ko-waiver" tabindex="0" role="region" aria-label="${esc(w.title)}">${esc(w.body)}</div>
      <label class="ko-agree${K.ok?' on':''}"><input type="checkbox"${K.ok?' checked':''}${K.busy?' disabled':''} data-on-change="${_on('_koAgree',_P('checked'))}"><span>${w.agree}</span></label>`:''}
      ${err}${_koBtn('_koSubmit',K.busy?t('pgSaving'):t('kioskJoinBtn'),'ko-primary',[],K.busy||(w&&!K.ok))}`;
  }
  if(st==='done'){
    const R=K.res||{},s=_sessGet(R.sid),bk=R.id&&_qGet(R.id),due=bk&&!bk.paid&&!_isFreeRide(s)?_bookingDue(bk):0; // still to pay at the desk: this rider's own booking
    return`<div class="ko-done">${_cuIc('tick',56)}<h1 class="ko-h1" id="ko-title">${t(R.already?'kioskAlreadyTitle':'kioskDoneTitle')}</h1>
      <p class="ko-sub"><bdi>${esc(R.name||'')}</bdi>${R.qn!=null?` · <bdi>#${esc(String(R.qn))}</bdi>`:''}</p>${due>0?`<p class="ko-pay">${esc(t('kioskPay')).replace('{0}',()=>_money(due))}</p>`:''}
      ${s?`<p class="ko-sub">${esc(_evName(s))} · ${_ltrH(esc(sessionTime(s)))}</p>`:''}
      <p class="ko-desk">${t('kioskGoDesk')}</p>${_koBtn('_koDoneOk',t('kioskDoneBtn'),'ko-primary')}</div>`;
  }
  return'';
}
function _koDoneOk(){_koReset();_koRender();}
function _koRender(){
  const K=S._kiosk,h=document.getElementById('kiosk');if(!K||!h)return;
  _koKeep();
  const cur=S.lang;
  h.innerHTML=`<div class="ko-wrap" role="dialog" aria-modal="true" aria-labelledby="ko-title">
    <header class="ko-top"><span class="ko-brand">MicroMobility</span>
      <label class="ko-lang">${_cuIc('globe',18)}<span class="sr-only">${t('setLanguage')}</span><select aria-label="${esc(t('setLanguage'))}" data-on-change="${_on('_koLang',_P('value'))}">${LANGS_ST.map(l=>`<option value="${l.code}" lang="${l.code}"${cur===l.code?' selected':''}>${esc(l.label)}</option>`).join('')}</select></label></header>
    <main class="ko-main" tabindex="-1">${_koBody()}</main>
    <footer class="ko-foot"><div class="ko-help" id="ko-help" role="status">${_koHelpHtml()}</div><button type="button" class="ko-exit" data-on-click="${_on('_koExit')}">${_artIcon('person',12)} ${t('kioskStaffBtn')}</button></footer>
  </div>`;
  if(K.errAt&&K.err){const f=h.querySelector(`[data-ko="${K.errAt}"]`);if(f)try{f.focus({preventScroll:false});}catch(_){}}
  K.errAt=K.err?K.errAt:null;
}
