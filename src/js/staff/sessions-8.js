// The form's composition as a session's capacity and bike_slots: places, a plain count, per-type
// counts or picked bikes, with the times, the waitlist cap and the collection time. Null when the
// form has no bikes yet (said in a toast). Reads the open form, else what S holds - so a template's
// saved form can be built the same way (_nsTplPush).
function _nsSlots(timeVal,collectVal,quiet){ // quiet: the rider's card beside the form, which says nothing of bikes not picked yet
  let slots,total;
  if(_nsSeats()){
    // The Saturday ride allocates places rather than putting out a fleet: one spot cap, no
    // bike composition. Both other event types are built from actual bikes.
    total=Math.max(1,Math.min(500,parseInt(document.getElementById('ns-spots')?.value||S.newSessSpots||(S.newSessEvent==='vlap'||S.newSessEvent==='wed'||S.newSessEvent==='fri'?'500':S.newSessEvent==='arena'?'100':'20'))||20));
    slots={_time:timeVal,...(S.newSessEvent==='community'?_rgKmSlot('newSessKm'):{})};
  }else if(S.newSessMode==='total'){
    // Plain bike count: capacity without a type/size breakdown.
    total=Math.max(1,Math.min(500,parseInt(document.getElementById('ns-total')?.value||S.newSessTotal||'10')||10));
    slots={_time:timeVal,_total:total,...(_kindHas(_nsKind(),'bike')?_tcapSlot(S.newSessTypeCaps):{})}; // each type's own places, where given (2026-11-11)
  }else if(S.newSessMode==='counts'){
    
    const ts=S.newSessTypeSizes||{};
    const sizes=BIKE_SIZES;
    total=['Road','Hybrid','Mountain','Kids'].reduce((sum,ty)=>sum+sizes.reduce((s,sz)=>s+(ts[ty]?.[sz]||0),0),0);
    if(total===0){if(!quiet){toast(t('errAddBikeToSession'),'error');_nsfNoBikes=true;}return null;}
    slots={_time:timeVal};
    ['Road','Hybrid','Mountain','Kids'].forEach(ty=>{if(!ts[ty])ts[ty]=_emptySizes();
      const rowTot=sizes.reduce((s,sz)=>s+(ts[ty]?.[sz]||0),0);
      if(rowTot>0){
        slots[ty]=ts[ty]; 
      }
    });
  }else{
    const assignedIds=S.newSessAssignedIds;
    if(assignedIds.length===0){if(!quiet){toast(t('errAddBikeToSession'),'error');_nsfNoBikes=true;}return null;}
    const allBk=getBikes();
    const typeCounts={};
    assignedIds.forEach(id=>{const b=allBk.find(x=>x.id===id);if(b){const k=_bkSlotType(b);typeCounts[k]=(typeCounts[k]||0)+1;}});
    slots={_bikes:assignedIds,...typeCounts,_time:timeVal};
    total=assignedIds.length;
  }
  {const _wl=_readWlCap('ns');if(_wl)slots._wl=_wl;}
  if(S.newSessFew)slots._few=1; // Few spots left, where staff set the switch (_sessFew, 2026-11-15)
  _fwaSlot(slots,S.newSessFewAt); // and the places left it says itself at (2026-11-18)
  _hostSlot(slots,S.newSessHost); // the date's host (2026-12-01)
  if(S.newSessBup&&_nsKind()!=='saturday')slots._bup=1; // the Build-up plan, where staff set the switch (_bupSessSwitch, 2026-11-18)
  if(_nsFeatOk()&&S.newSessFeat!=null)Object.assign(slots,_featSlot(S.newSessFeat,_nsKind())); // Featured, where staff set the switch (2026-11-13)
  if(_nsKind()==='saturday')_bfrSlot(slots,S.newSessBfRate); // when the restaurant is asked about (2026-12-15)
  if(_nsKind()==='saturday')_ciwSlot(slots,'ns'); // the ride's own self check-in window (2026-12-25)
  if(_nsSeats()&&_kindHasBf(S.newSessEvent))_bfMemSlot(slots,!!S.newSessBfMem); // who sees the breakfast spot (_bfMemFieldHtml, 2026-11-13)
  if(_kindHas(_nsKind(),'bike')&&_nsKind()!=='saturday'&&_nsKind()!=='wed')Object.assign(slots,_rgKmSlot('newSessKm',['all']));
  else if(_nsKind()==='fri'&&S.newSessOne){Object.assign(slots,_rgKmSlot('newSessKm',['all']));slots._one=1;} // one ride on this date (2026-12-21)
  else if(_nsKind()==='fri')Object.assign(slots,_rgKmSlot('newSessKm',FRI_GROUPS)); // the Friday Ride's 60 and 80 km (2026-12-20) // the Wednesday Community Ride has no distance (2026-11-25); the Friday Ride has (60 km, 2026-12-07)
  if(_nsKind()==='petromin')Object.assign(slots,_pmInvSlot('newSessInv'));
  _lvlSlot(slots,'newSessLvl',_nsLvlGroups()); // who it suits, per group (2026-12-21)
  if(_plMeet(S.newSessPlace,{}))slots._pl=S.newSessPlace;
  if(SG_KINDS.includes(_nsKind())&&_sgVal(S.newSessGender)&&(S.newSessPt||[]).length)slots._pt=PT_KEYS.filter(k=>S.newSessPt.includes(k));
  if(_nsKind()==='saturday'&&S.newSessNrt&&S.newSessRoute)slots._nrt=1; // New route (card 52)
  _moreSlot(slots,'newSessMore'); // the climb, ride time and notes (2026-12-21)
  if(collectVal&&!_nsTwoTimes())slots._collect=collectVal; // blank/0 = unlimited waitlist
  if(!_nsTwoTimes()){const w=_wlCollectSlot(S.newSessWlCollect,String(timeVal).split('-')[0].trim(),_nsKind());if(w!==undefined)slots._wlCollect=w;} // the waitlist's own (_wlCollectTime)
  return{slots,total};
}
function addSession(){_nsfNoBikes=false;return _busyRun('addSession',_addSession).then(_nsfRefused);} // a field it stopped at is opened (_nsfRefused)
async function _addSession(){
  if(S._vsf&&S._vsf.form==='new'&&!await _vsfCheck(S._vsf))return; // the volunteer block, before the session is made
  const date=document.getElementById('ns-date')?.value;
  if(!date){toast(t('errPickDate'),'error');return;}
  const startEl=document.getElementById('ns-start');const endEl=document.getElementById('ns-end');
  // A cleared time field used to save as " - 23:00", and every screen and the Wallet pass
  // then printed a session with no start.
  for(const el of [startEl,S.newSessT1?null:endEl])if(el&&!el.value){_fieldErr(el,t('errFieldRequired'));el.focus();return;}
  if(_nsKind()==='saturday'&&_ciwBad('ns'))return; // the self check-in window (2026-12-25)
  const startT=startEl?startEl.value:'09:00';const endT=endEl?endEl.value:'11:00';
  const timeVal=_nsTimeVal(startT,endT);
  // A ride staff approve keeps its gathering time as the moment bikes go out; every other
  // bike ride carries its own, which is the time the rider's Wallet pass prints.
  const collectEl=document.getElementById('ns-collect');
  const collectVal=collectEl?_nsCollectVal(startT):''; // a time staff typed, or a Petromin night's own (_collectAuto, 2026-10-05)
  if(collectVal&&!_nsTwoTimes()&&_collectLate(collectVal,startT)){_fieldErr(collectEl,t('errCollectLate'));collectEl.focus();return;}
  {const w=_nsTwoTimes()?undefined:_wlCollectSlot(S.newSessWlCollect,startT,_nsKind()),we=document.getElementById('ns-wlcollect');
    if(w&&_wlCollectEarly(w,collectVal||_collectAuto(startT,S.newSessEvent==='petromin'))){if(we){_fieldErr(we,t('errWlCollectEarly'));we.focus();}else toast(t('errWlCollectEarly'),'error');return;}}
  const isCommSess=_nsComm();
  // The National Day ride is shaped exactly like the Petromin one - real queue numbers,
  // circuit prices, capacity from the bikes actually put out - and differs only in being
  // open to everyone rather than gated behind a members tag.
  const isSndSess=S.newSessEvent==='snd96';
  const isPaidSess=S.newSessEvent==='petromin'||isSndSess; // both rent their bikes at JCC prices
  const isSwimSess=S.newSessEvent==='swim';     // a spot at the pool: free, approved, and no bike
  const isWorkshopSess=S.newSessEvent==='workshop'; // the same shape, minus the members gate
  const isEventSess=S.newSessEvent==='event'; // a ticketed event: seats, its own price, who may book
  const isRunSess=S.newSessEvent==='runher'; // Run for Her: members only, free, first come first served to its places, a distance each
  const isDefeSess=S.newSessEvent==='defe5k'; // the Defe run: the same, at the circuit, 5 km (2026-10-18)
  const isBuSess=S.newSessEvent==='rm10k'; // the Riyadh Marathon Build Up Race: the same, at Jeddah Promenade, 10 km (2026-12-24)
  const isYogaSess=S.newSessEvent==='yoga'; // yoga: members only, free, one place each, first come first served (2026-11-12)
  const isTestSess=S.newSessEvent==='testride'; // a test ride of shop bikes (EF23, 2026-11-18): anyone, free, first come first served
  const isT1Sess=S.newSessEvent==='t100r';const isKtriSess=S.newSessEvent==='ktri'; // the KAUST Triathlon: shown to everyone, booked by members, free, one place each, first come first served (2026-11-22)
  const isWedSess=S.newSessEvent==='wed'; // the Wednesday Community Ride: members only, paid at the desk like a Petromin night, first come first served, no place limit (2026-11-25)
  const isTySess=S.newSessEvent==='tyouth'; // the Triathlon Youth Session: its tag's holders alone see and book it, free, one place each, first come first served (2026-12-14)
  const isFriSess=S.newSessEvent==='fri'; // the Friday Ride: seen by everyone, booked by Friday Ride tag holders, own bikes, no charge (2026-12-10)
  const isKtbusSess=S.newSessEvent==='ktbus'; // the KAUST Triathlon Transport: members only, priced by the option, paid by transfer, no place limit (2026-12-02)
  const isPaintSess=S.newSessEvent==='paint'; // the Tee Painting Workshop: members only, a price per person, one place each, first come first served (2026-11-23)
  const isFarmSess=S.newSessEvent==='farm'; // the Farm House Night: members and their families, free, staff approve each place (2026-11-13)
  const isArSess=S.newSessEvent==='arena'; // the Arena Heros race: Community members, a price per athlete, first come first served (2026-10-28)
  const isVlSess=S.newSessEvent==='vlap'||isArSess; // Victory Lap: Community and Victory Lap tag holders, a price per athlete, first come first served (2026-10-17)
  const _evPrice=(isEventSess||isVlSess||isPaintSess)?Math.max(0,Math.min(5000,parseFloat(_asciiDigits(document.getElementById('ns-price')?.value||S.newSessPrice||(isArSess?'140':isVlSess?'150':isPaintSess?'130':'0')).replace(',','.'))||0)):0;
  const _sl=_nsSlots(timeVal,collectVal);if(!_sl)return;
  const{slots,total}=_sl;
  if(isKtbusSess&&S.newSessTba!==false)slots._tba=1;if(isKtbusSess)slots._veh=S.newSessVeh==='van'?'van':'bus'; // the bus or the bike van (2026-12-02) // the gathering time is To be announced (2026-12-02)
  // When riders are told where a Saturday ride meets (_revealFieldHtml): any time staff pick (the owner,
  // 2026-10-06: "make me able to choose anytime i want"), and each ride of a repeat is told as long before or
  // after its own day as the first.
  const _rvIso=(_nsSeats()&&_kindHasBf(S.newSessEvent))?_revealIso(S.newSessReveal):null;
  const _rvMan=_nsSeats()&&_kindHasBf(S.newSessEvent)&&!!S.newSessRevealMan; // hidden until staff show it (2026-12-24)
  const _rvFor=ds=>new Date(Date.parse(_rvIso)+Date.parse(ds+'T00:00:00+03:00')-Date.parse(date+'T00:00:00+03:00')).toISOString();
  const dayNames=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  // One session per date: the start date's weekday or the picked days, for the chosen weeks.
  // Session ids are the plain date; a Petromin ride may well share its date with a circuit
  // session, so it carries a suffix.
  // The whole row is built first and inserted once (2026-10-04 audit): add-ons, the template and
  // route marks, the community event's gate and kind, and its extras used to follow in separate
  // updates, some of them tolerant, so a blip between them left a ride half made (a paid ride
  // without paid_ride came back complimentary). Every column exists in production.
  const extra={};
  if((S.newSessAddons||[]).length)extra.addons=JSON.stringify(S.newSessAddons);
  if(S.newSessLockers&&(S.newSessEvent==='jcc'||S.newSessEvent==='petromin'))extra.lockers=true; // Lockers offered (2026-11-09)
  if(S._nsTplId&&_nsTpls().some(x=>x.id===S._nsTplId))extra.template_id=S._nsTplId; // made from a template: its later edits reach this ride
  if(S.newSessRoute&&_routes().some(r=>r.slug===S.newSessRoute))extra.route_slug=S.newSessRoute; // the route the ride follows, any kind (20260928170000)
  if(isCommSess){
    // The title is stored only when staff named the ride. The field is prefilled with the
    // kind's default name in the staffer's own language, and storing that froze an Arabic
    // desk's wording onto every rider's card; left null, each reader sees the default in
    // theirs (_evName). The Saturday ride's form has no name field at all.
    const _dfltKey=isSndSess?'evSnd96Name':isPaidSess?'evPetroName':isSwimSess?'evSwimName':isWorkshopSess?'evWorkshopName':isEventSess?'evEventName':isRunSess?'evRunHerName':isDefeSess?'evDefeName':isBuSess?'evBuName':isYogaSess?'evYogaName':isKtriSess?'evKtriName':isT1Sess?'evT1Name':isKtbusSess?'evKtbusName':isPaintSess?'evPaintName':isWedSess?'evWedName':isFriSess?'evFriName':isTySess?'evTyName':isFarmSess?'evFarmName':isArSess?'evArenaName':isVlSess?'evVlapName':'evSatName';
    const _named=(isSndSess||isPaidSess||isSwimSess||isWorkshopSess||isEventSess||isRunSess||isDefeSess||isBuSess||isYogaSess||isKtriSess||isT1Sess||isKtbusSess||isPaintSess||isWedSess||isFriSess||isTySess||isFarmSess||isVlSess)?(document.getElementById('ns-title')?.value||S.newSessTitle||'').trim().slice(0,60):'';
    const _rideName=(!_named||_named===t(_dfltKey)||Object.values(LANG).some(p=>p&&p[_dfltKey]===_named))?null:_named;
    // The Petromin ride is a circuit session behind a members gate: staff approve nobody,
    // the queue numbers are real, and capacity overflows to the waitlist. Only the Saturday
    // ride keeps the approval/hidden-queue/allocation shape. The National Day ride is stamped
    // as an ordinary circuit night: no event_kind, so no members gate and no community grouping;
    // its own ride_kind is what gives it its card, its colours and its times. paid_ride is
    // load-bearing for a paid ride (the price trigger reads it), and the workshop's open_to_all
    // keeps the members gate from turning every customer away.
    const _arName=_named&&_titleArOk()?_titleArVal(false):null; // the Arabic name, only where a name is asked (Q9 a)
    Object.assign(extra,{event_kind:isSndSess?null:'community',required_tag_id:null,title:_rideName,...(_arName?{title_ar:_arName}:{}),
      needs_approval:!(isPaidSess||isEventSess||isRunSess||isDefeSess||isBuSess||isYogaSess||isKtriSess||isT1Sess||isKtbusSess||isPaintSess||isWedSess||isTySess||isVlSess||isTestSess),hide_queue:!isPaidSess,spots:isPaidSess?null:total, // an event or a run is first come, first seated: nobody approves // the Friday Ride is approved as the Saturday ride (the user, 2026-12-20)
      ride_kind:isSndSess?'snd96':isPaidSess?'petromin':isSwimSess?'swim':isWorkshopSess?'workshop':isEventSess?'event':isRunSess?'runher':isDefeSess?'defe5k':isBuSess?'rm10k':isYogaSess?'yoga':isKtriSess?'ktri':isT1Sess?'t100r':isKtbusSess?'ktbus':isPaintSess?'paint':isWedSess?'wed':isFriSess?'fri':isTySess?'tyouth':isFarmSess?'farm':isArSess?'arena':isVlSess?'vlap':isTestSess?'testride':'saturday',paid_ride:isPaidSess||isWedSess||isKtbusSess||((isEventSess||isVlSess||isPaintSess)&&_evPrice>0),
      ...(isRunSess?{open_to_all:false,location:'JYC'}:{}),...(isDefeSess?{open_to_all:false,location:'JCC'}:{}),...(isBuSess?{open_to_all:false,location:'Jeddah Promenade'}:{}),...(isYogaSess||isFarmSess||isPaintSess||isWedSess||isFriSess||isKtbusSess?{open_to_all:false}:{}),...(isKtbusSess?{price:0}:{}),...(isKtriSess?{open_to_all:false,location:'KAUST Urban Beach'}:{}),...(isT1Sess?{open_to_all:false,location:'Jeddah'}:{}),...(isTySess?{open_to_all:true,required_tag_id:TAG_TRI_NT,price:0}:{}), // members only; it meets at the Jeddah Yacht Club
      ...(isVlSess?{open_to_all:false,location:isArSess?AR_LOC:'JCC'}:{}), // Community and Victory Lap tag holders; at the circuit (the Arena race: Community members, at Gymnation)
      ...((isWorkshopSess||isSndSess||isTestSess)?{open_to_all:true}:isEventSess?{open_to_all:S.newSessOpenAll!==false}:{})});
    if(isEventSess&&S._nsDone&&S.newSessLocation)extra.location=S.newSessLocation; // the city the enquiry named (the form shows it)
    if(isEventSess||isVlSess||isPaintSess)extra.price=_evPrice; // the event's own price (column of 20260928160000); Victory Lap's per athlete
    // Men only or women only (the owner, 2026-10-27): the column is named only then, so a mixed session still saves on a
    // database before 20261027150000; a pick left over from a pool session never reaches another kind.
    if(SG_KINDS.includes(_nsKind())&&_sgVal(S.newSessGender))extra.gender_only=_sgVal(S.newSessGender);
    // Meeting point and breakfast stop are the social ride's; the Petromin ride rents bikes
    // and meets at the circuit like any other session, so its form never asks for them.
    if(_nsSeats()){
      const _mu=_safeUrl(S.newSessMapUrl);if(_mu)extra.meet_url=_mu;
      if(_kindHasBf(S.newSessEvent)){ // the form did not ask; stale state must not leak onto the row
        await _bfSaveNew('newSessBfSel','newSessBfName','newSessBfUrl');
        // What the picker SHOWS is what is saved: a spot chosen from the list brings its own
        // name and link, "None" brings nothing, and only "New" reads the typed fields.
        const _sp=(S.breakfastSpots||[]).find(x=>x.id===S.newSessBfSel);
        const _src=_sp?{n:_sp.name,u:_sp.url}:S.newSessBfSel==='__new'?{n:S.newSessBfName,u:S.newSessBfUrl}:{n:'',u:''};
        const _bn=(_src.n||'').trim().slice(0,80);if(_bn)extra.breakfast_name=_bn;
        const _bu=_safeUrl(_src.u);if(_bu)extra.breakfast_url=_bu;
      }
    }
  }
  {const _pm=slots._pl&&_plMeet(slots._pl,extra);if(_pm){delete extra.meet_url;PL_MEET.forEach(k=>{if(_pm[k]!=null)extra[k]=_pm[k];});}} // the place's name and pin
  // An event's own words, or a line in any other date's Details (the owner, 2026-10-05: 3B)
  {const _d=String(document.getElementById('ns-desc')?.value||S.newSessDesc||'').trim().slice(0,2000);if(_d)extra.description=_d;}
  // When riders can book (SS10): a Draft (closed, marked where the database has the column), open now, or opened by
  // the server's timer at a set time. A series (SS09): every night one Repeat makes shares a series_id.
  const _pub=S.n6sPub||'draft';
  if(_pub==='at'&&_n6sCol('opens_at')){
    const _oa=_revealIso(S.n6sOpensAt),_oe=document.getElementById('n6s-opens');
    if(!_oa||Date.parse(_oa)<=Date.now()){if(_oe){_fieldErr(_oe,t('n6sOpensBad'));_oe.focus();}else toast(t('n6sOpensBad'),'error');return;}
    extra.opens_at=_oa;
  }else if(_pub==='draft'&&_n6sCol('draft'))extra.draft=true;
  // Members book first: the hours ride in the slots (the server counts them from the opening); open now or at a time, the
  // window is written as well (2026-11-18). A clone starts without it (_n6sFormReset).
  if(S.newSessMf&&_mfOkNew()){const h=MF_HOURS.includes(S.newSessMfH)?S.newSessMfH:6;slots._mfh=h;
    if(_n6sCol('public_at')&&(_pub==='open'||extra.opens_at))extra.public_at=new Date((_pub==='open'?Date.now():Date.parse(extra.opens_at))+h*36e5).toISOString();}
  let rows=_nsFillDates(date,document.getElementById('ns-repeat')?.value||S.newSessRepeat,S.newSessDays,S.n6sEvery,S.n6sUntil).map(ds=>({
    id:ds+_sessIdSuffix(_nsKind()),day:dayNames[new Date(ds+'T12:00:00').getDay()],session_date:ds,capacity:total,status:_pub==='open'?'open':'closed',
    bike_slots:JSON.stringify(slots),created_at:new Date().toISOString(),...extra,...(_rvMan?{reveal_at:'infinity'}:_rvIso?{reveal_at:_rvFor(ds)}:{})}));
  // each date's members-only hours start no earlier than its booking window opens it to riders (_bwOpenMs, cf-rentals0-1)
  if(extra.public_at&&slots._mfh){const _mh=slots._mfh,_m0=Date.parse(extra.public_at)-_mh*36e5;rows.forEach(r=>{r.public_at=new Date(Math.max(_m0,_bwOpenMs(r))+_mh*36e5).toISOString();});}
  if(rows.length>1&&_n6sCol('series_id')){const _sid=_n6sNewSeries();rows.forEach(r=>{r.series_id=_sid;});}
  rows=await _n6sClashGate(rows,null);if(!rows)return; // a clash: staff skipped those dates, made them anyway, or stopped (SS06)
  if(!rows.length){toast(t('n6sCopyNone'),'info');return;}
  try{
    let created=0,refused=false;const createdIds=[],createdDates=[];
    for(const row of rows){
      // A date holds as many sessions as staff put on it. The id is still the date and the
      // ride's mark, because that is what every screen reads; a second session on the same
      // date and kind takes the next number after it. The database decides what is free —
      // a 23505 means something already has this id, including a row this device has never
      // loaded — so the id is not guessed from memory, it is tried.
      let id=row.id,taken=0;
      for(;;){
        const res=await sb.from('sessions').insert({...row,id});
        if(!res.error){created++;createdIds.push(id);createdDates.push(row.session_date);break;}
        if(res.error.code==='23505'&&taken<24){taken++;id=`${row.id}-${taken+1}`;continue;} // that id is taken: the next number
        refused=_writeErr(res,'create session');break; // said here; dates made before it stay made
      }
      if(refused)break;
    }
    if(refused&&!created)return; // nothing made: the form stays as it is
    await _sessReload(createdIds);
    if(S._vsf&&S._vsf.form==='new'){S._vsfBase=date;for(const id of createdIds)await _vsfSave(id,'new');}
    S._vsf=null;
    if(S._wtrNew)for(const id of createdIds)await _wtrPut(id,S._wtrNew); // the form's Water group, onto every date made
    if(S._nsDone&&createdIds.length)await S._nsDone(createdIds[0]); // the enquiry keeps the session made for it
    _n6sFormReset();S.showAddSession=false;S._nsTplId=null;S._nsAuto=null;S._nsFilledFrom=null;S.newSessKm={};S.newSessLvl={};S.newSessOne=false;S.newSessMore={};S.newSessInv='';S.newSessRoute='';S.newSessDesc='';S.newSessPrice='';S.newSessOpenAll=true;S.newSessGender='';S.newSessDate='';S.newSessAssignedIds=[];S.newSessStartTime='21:00';S.newSessEndTime='23:00';S.newSessCollect='';S.newSessWlCollect=null;S.nsAddonsOpen=false;S.newSessRepeat='1';S.newSessDays=[];S.newSessAddons=[];S.newSessEvent='jcc';S.newSessSpots='';S.newSessTitle='';S.newSessTitleAr='';S.newSessMapUrl='';S.newSessBfSel='';S.newSessBfName='';S.newSessBfUrl='';S.newSessReveal='';S.newSessRevealMan=false;
    S.newSessTypeSizes={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};
    if(created>1)toast(_tnk('toastRecurringCreated',created).replace('{0}',created));
    else toast(`${shortDate(createdDates[0]||date)} - ${t('toastSessionReady')}`);
    renderSessions();
  }catch(e){
    // RLS rejection means the staff Supabase login is gone (expired/revoked): say so
    // instead of a generic failure, since the PIN gate alone doesn't grant DB writes.
    const _rls=e&&(e.code==='42501'||/row-level security/i.test((e&&e.message)||''));
    toast(_rls?t('errStaffAuthExpired'):(t('errCreateSession')+(e&&e.message?' ['+e.message+']':'')),'error');
  }
}

async function toggleSession(id,newStatus){
  try{
    const prev=_sessDisp(id);
    // 'fbk' is Full, no waitlist (_sessFb): the status closed with bike_slots._fbk. Every other status takes the mark off,
    // so a session opened again and closed later is not shown as full by a mark left behind.
    const fb=newStatus==='fbk',st=fb?'closed':newStatus,hadFb=!!(prev&&(parseSlots(prev.bike_slots)||{})._fbk);
    const prevStatus=prev?prev.status:'closed',prevCancel=st!=='closed'&&prev&&prev.cancelled_at||null;
    const prevOpen=prev&&prevStatus==='closed'?{...('draft' in prev?{draft:!!prev.draft}:{}),...('opens_at' in prev?{opens_at:prev.opens_at||null}:{})}:{}; // a draft or a timed opening, cleared by open or full (bug hunt 2026-11-18)
    const slotsPatch=fb!==hadFb&&prev?{bike_slots:JSON.stringify(_fbkSlots(prev,fb))}:{};
    const wlc=st!=='closed'&&prev&&prev.wl_closed_at||null; // opened again after No more places: its waitlist too
    // PostgREST resolves with {error} on a denial rather than throwing, so the catch below
    // never saw it and the success toast fired on a write that never happened.
    // A night called off (Cancel night's cancelled_at) and opened again is not called off any more.
    if(_writeErr(await sb.from('sessions').update({status:st,...slotsPatch,...(st!=='closed'&&prev&&prev.cancelled_at?{cancelled_at:null}:{}),...(wlc?{wl_closed_at:null}:{})}).eq('id',id),'session status',()=>toggleSession(id,newStatus)))return;
    // Closing a session only changes its status (the owner, 2026-10-09: "dont mark all bookings no
    // show or completed unless the close out button is clicked"). Settling the riders - free rides
    // included - is the Close out button's job (closeOutSession), never a side effect of closing.
    await _sessReload([id]);
    const lbl={open:t('sessOpened'),closed:t('sessClosed'),full:t('statusFull')+'.',fbk:t('ssFbkDone')}[newStatus]||newStatus;
    toast(lbl);
    pushUndo(_lgw(()=>`${t('undoSessionStatus')} ${shortDate(prev?.session_date||id)} → ${fb?t('ssFbkLbl'):_own(SESS_STATUS_KEY,newStatus)?t(SESS_STATUS_KEY[newStatus]):newStatus}`),async()=>{ // the status in words, not its code (2026-10-05)
      // Only the Full, no waitlist mark goes back, on the session as it is now: the whole earlier bike_slots took a time,
      // places or levels edited since back with it (full review 2026-12-22, app38-3)
      let _sl={};
      if(slotsPatch.bike_slots){const r=await sb.from('sessions').select('bike_slots').eq('id',id).maybeSingle();if(r.error||!r.data){toast(t('errConnection'),'error');return false;}_sl={bike_slots:JSON.stringify(_fbkSlots(r.data,hadFb))};}
      if(_writeErr(await sb.from('sessions').update({status:prevStatus,..._sl,...(prevCancel?{cancelled_at:prevCancel}:{}),...(wlc?{wl_closed_at:wlc}:{}),...prevOpen}).eq('id',id),'undo session status'))return false; // a night called off is called off again
      await _sessReload([id]);renderSessions();renderStaffQueue();
    });
    renderSessions();renderStaffQueue();
    // A night of today or before with riders still open is asked about Close out, once the status is written (_coXAsk;
    // the staff review, 2026-10-28). The question settles nothing: only its Close out now opens Close out. Tonight's
    // ride closed before it starts (sign-ups stopped in the afternoon) has nobody to settle yet, so is not asked.
    if(st==='closed'){const n=_coCount(id);if(n&&_coXStarted({sessionId:id}))_coXAsk(id,n);}
  }catch(e){toast(t('errServerError'),'error');}
}

// Close one bike type instead of the whole session (the owner, 2026-11-03). Riders can no longer book it (_regTypeShut
// on the form, _type_closed_guard in the database); the session, the bookings already made and staff's own adds are
// left alone. The last open type cannot be closed here: a session with nothing to book is the session's own Close.
// A clone and a template start with every type open, so a night's closure does not spread to other nights.
function _typesClosedLine(s,cls){
  const c=s.status==='closed'?[]:_typesClosed(s);
  return c.length?`<div class="${cls}">${esc(t('typesClosedChip').replace('{0}',c.map(typeLabel).join(', ')))}</div>`:'';
}
function _tcTypes(s){return bikeTypeOpts(_ownOffered(s),_noCarbon(s)).filter(x=>x!=='Any');}
// ── Places per bike type (2026-11-11), optional, on a session that counts its bikes as a total ──
// Each number is that type's own places, saved as bike_slots[type] beside _total (the shape the database's _type_places and
// the desk's _n6rTypePlaces read; the database holds each type to it, 20261111180600). Empty: no limit of its own, as
// before; 0: the type takes no place, every booking of it waits (the user, 2026-12-22). The total still caps the session: more than it in all is said under the fields. A type staff closed is not
// asked (its number, if any, is kept); a new session asks every bike type. State: newSessTypeCaps / editSessTypeCaps.
function _tcapTypes(s){return(s?_tcTypes(s):N6R_TYPES).filter(x=>x!=='Own'&&!(s&&_typeClosed(s,x)));}
function _tcapOf(sl){const o={};N6R_TYPES.forEach(ty=>{if(typeof sl[ty]==='number'&&sl[ty]>=0)o[ty]=String(sl[ty]);});return o;}
function _tcapSlot(o){const r={};Object.keys(o||{}).forEach(ty=>{const n=parseInt(o[ty],10);if(N6R_TYPES.includes(ty)&&n>=0)r[ty]=Math.min(500,n);});return r;}
function _tcapKey(pre){return pre==='es'?'editSessTypeCaps':'newSessTypeCaps';}
function _tcapOver(pre){
  const n=Object.values(_tcapSlot(S[_tcapKey(pre)])).reduce((a,x)=>a+x,0),tot=parseInt(document.getElementById(pre+'-total')?.value||(pre==='es'?S.editSessTotal:S.newSessTotal)||'10')||10;
  return n>tot?_tnk('tcapOver',tot,1).replace('{0}',n).replace('{1}',tot):'';
}
function _tcapHtml(pre,s){
  const k=_tcapKey(pre),o=S[k]=S[k]||{};
  return`<fieldset class="form-group ss-tcap"><legend>${t('tcapLabel')}</legend><div class="ss-tcap-row">${_tcapTypes(s).map(ty=>{const id=pre+'-tcap-'+ty.replace(/\W/g,'');
    return`<span class="ss-tcap-f"><label for="${id}">${esc(typeLabel(ty))}</label><input type="text" data-num id="${id}" min="0" max="500" inputmode="numeric" value="${esc(o[ty]||'')}" placeholder="${esc(t('tcapNone'))}" data-on-input="${_on('_tcapIn',_EL,pre,ty)}"></span>`;}).join('')}</div><p class="ss-hint">${esc(t('tcapHint'))}</p><p class="ss-tcap-over" id="${pre}-tcap-over" role="status">${esc(_tcapOver(pre))}</p></fieldset>`;
}
function _tcapIn(el,pre,ty){const k=_tcapKey(pre);S[k]=S[k]||{};S[k][ty]=el.value;_tcapSync(pre);}
function _tcapSync(pre){const o=document.getElementById(pre+'-tcap-over');if(o)o.textContent=_tcapOver(pre);}
// The Sessions detail: "Places per bike type: Road 2 · Hybrid 4" on a session that counts its types (not an approval ride).
function _tcapLine(s){
  if(!s||!_needsBike(s)||s.needs_approval)return'';
  const l=N6R_TYPES.map(ty=>[ty,_n6rTypePlaces(s,ty)]).filter(x=>x[1]!=null&&x[1]>=0);
  return l.length?`<div class="sess-detail-tc sess-detail-tcap">${esc(t('tcapLine').replace('{0}',l.map(([ty,n])=>typeLabel(ty)+' '+(n>0?n:t('tcapWl'))).join(' · ')))}</div>`:'';
}
function showTypeClose(sid){
  const s=_sessDisp(sid),m=document.getElementById('confirm-modal');
  if(!s||!m||(m.style.display!=='none'&&m.innerHTML))return;
  const closed=_typesClosed(s).slice(),when=`${dayLabel(s.day)||''} ${shortDate(s.session_date||sid)}`.trim();
  S._tc={sid,closed};
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_confirmDialog_1",_EV,_EL)}">
    <div class="confirm-box" id="tc-box" role="dialog" aria-modal="true" aria-labelledby="tc-title">
      <div class="chrome-dh10"><div class="chrome-dt" id="tc-title">${esc(t('closeTypesBtn'))} · ${esc(when)}</div>
        <button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody">${esc(t('closeTypesSub')+(_rideKind(s)==='jcc'?' '+t('closeTypesDay'):''))}</div>
      <div class="tc-types">${_tcTypes(s).map(ty=>`<button type="button" class="toggle-btn${closed.includes(ty)?' active':''}" aria-pressed="${closed.includes(ty)}" data-on-click="${_on("_tcPick",_EL,ty)}">${esc(typeLabel(ty))}<span class="tc-state" aria-hidden="true">${esc(t('typeClosedPill'))}</span></button>`).join('')}</div>
      <div id="tc-last" class="tc-last" role="status" hidden>${esc(t('closeTypesLast'))}</div>
      <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${esc(t('cancelBtn'))}</button>
        <button type="button" id="tc-save" class="btn-primary chrome-mw100" data-on-click="${_on("saveTypeClose")}">${esc(t('saveBtn'))}</button></div>
    </div></div>`;
  _tcSync();
}
function _tcPick(el,ty){
  const d=S._tc;if(!d)return;
  d.closed=d.closed.includes(ty)?d.closed.filter(x=>x!==ty):[...d.closed,ty];
  const on=d.closed.includes(ty);
  el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));
  _tcSync();
}
function _tcSync(){
  const d=S._tc,s=d&&_sessDisp(d.sid),save=document.getElementById('tc-save'),last=document.getElementById('tc-last');
  if(!s||!save||!last)return;
  const all=_tcTypes(s).every(ty=>d.closed.includes(ty));
  save.disabled=all;last.hidden=!all;
}
async function saveTypeClose(){
  const d=S._tc,s=d&&_sessDisp(d.sid);if(!s)return;
  const types=_tcTypes(s),next=types.filter(ty=>d.closed.includes(ty));
  if(next.length>=types.length)return;
  S._tc=null;closeConfirm();
  await _tcWrite(d.sid,next);
}
async function _tcWrite(id,next){
  try{
    const prevS=_sessDisp(id),prev=_typesClosed(prevS);
    if(next.length===prev.length&&next.every(ty=>prev.includes(ty)))return;
    if(_writeErr(await sb.from('sessions').update({closed_types:next}).eq('id',id),'closed bike types',()=>_tcWrite(id,next)))return;
    await _sessReload([id]);
    toast(t('typesClosedSaved'));
    pushUndo(_lgw(()=>`${t('undoTypesClosed')} ${shortDate(prevS?.session_date||id)} → ${next.length?next.map(typeLabel).join(', '):'-'}`),async()=>{
      if(_writeErr(await sb.from('sessions').update({closed_types:prev}).eq('id',id),'undo closed bike types'))return false;
      await _sessReload([id]);renderSessions();
    });
    renderSessions();
  }catch(e){toast(t('errServerError'),'error');}
}

async function deleteSession(id){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  // Live bookings: the session is cancelled first, its money and codes given back (Cancel session, 2026-11-10), and can be
  // deleted after. A night already past is closed out instead.
  const _live=(_qBySession().get(id)||[]).filter(e=>e.status!=='removed'&&e.status!=='cancelled'&&e.status!=='noshow'&&e.status!=='done').length;
  if(_live>0&&_cnCanCancel(_sessDisp(id))){showCancelNight(id);return;}
  if(!await _pinApprove(t('delSessionBtn')))return;
  try{
    const bookings=(_qBySession().get(id)||[]).filter(e=>e.status!=='removed'&&e.status!=='cancelled'&&e.status!=='noshow').length;
    if(bookings>0){toast(t('errHasBookings'),'error');return;}
    // A night older than the booking window this device holds: its done rides are not here, and staff_delete_session
    // refuses only live ones, so the server is asked how many it has (bug hunt 2026-11-11).
    const _ds=_sessGet(id);
    if(_ds&&!_n6sMoneyOk(_ds)){
      let h;try{h=await sb.from('queue_entries').select('id',{count:'exact',head:true}).eq('session_id',id).not('status','in','(removed,cancelled,noshow)');}catch(e){h={error:e};}
      if(!h||h.error){toast(t('errConnection'),'error');return;}
      if((h.count||0)>0){toast(t('errHasBookings'),'error');return;}
    }
    // Don't orphan sales: block delete if the session has any non-refunded cashier rows
    const sales=(S.cashSales||[]).filter(r=>r.session_id===id&&r.pay!=='refunded'&&r.category!=='__cardmeta__'&&r.category!=='__discount__').length;
    if(sales>0){toast(t('errHasSales'),'error');return;}

    // staff_delete_session: admin and PIN checked where they cannot be skipped, the bookings and
    // the sales counted on the server too; a database before it takes the plain update.
    let _dr=await _gatedRpc(t('delSessionBtn'),a=>sb.rpc('staff_delete_session',{p_id:id,...a}));
    if(_dr===null)return;
    if(_dr.error&&_rpcAbsent(_dr.error))_dr=await sb.from('sessions').update({status:'deleted'}).eq('id',id);
    if(_writeErr(_dr,'delete session',()=>deleteSession(id)))return;
    await _sessReload([id]);
    toast(t('sessDeleted'));
    renderSessions();
  }catch(e){toast(t('errDeleteSession'),'error');}
}

async function restoreSession(id){
  try{
    const _rs=_sessDisp(id),_rsFb=!!(_rs&&(parseSlots(_rs.bike_slots)||{})._fbk); // back as plain closed, not shown as full (_sessFb)
    if(_writeErr(await sb.from('sessions').update({status:'closed',...(_rsFb?{bike_slots:JSON.stringify(_fbkSlots(_rs,false))}:{})}).eq('id',id),'restore session',()=>restoreSession(id)))return;
    await _sessReload([id]);
    toast(t('sessRestored'));
    renderSessions();
  }catch(e){toast(t('errConnection'),'error');}
}

// Permanently delete a session that is already in Deleted Sessions (the owner, 2026-09-28). Only
// one nothing points at: queue_entries and cashier_sales carry session_id with no foreign key, and
// rider_registrations' is ON DELETE SET NULL, so a session with any booking, sale or registration
// on record - cancelled ones included - would leave rows naming a session that no longer exists.
// Those stay in Deleted Sessions. staff_purge_session (20261004120000) decides all of it on the
// server - admins only, the operator's PIN approval, status still 'deleted', no row naming it -
// so a session restored meanwhile, or a booking this device never loaded, is left alone.
async function _sessPurge(ids){
  const out={gone:[],kept:[],err:null,stop:false};
  for(const id of ids){
    const r=await _gatedRpc(t('sessPurgeBtn'),a=>sb.rpc('staff_purge_session',{p_id:id,...a}));
    if(r===null){out.stop=true;break;} // the keypad was cancelled
    if(r.error){out.err=r;break;}
    const d=r.data||{};
    if(d.purged===true)out.gone.push(id);
    else if(d.reason==='IN_USE')out.kept.push(id); // NOT_DELETED / NOT_FOUND: restored or gone meanwhile, and the reload shows which
  }
  return out;
}
async function _sessPurgeRun(ids){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  let r;try{r=await _sessPurge(ids);}catch(e){r={gone:[],kept:[],err:{error:e}};}
  if(r.gone.length){
    const byId=new Map(allSessions().map(x=>[x.id,x]));
    r.gone.forEach(id=>{const x=byId.get(id);logAction(_lgw(()=>`${t('sessPurgeBtn')}: ${shortDate((x&&x.session_date)||id)}${x&&x.title?' - '+x.title:''}`));});
    await loadData();
    toast(ids.length===1?t('sessPurged'):t('sessPurgedN').replace('{0}',String(r.gone.length)),'success');
  }
  if(r.kept.length)toast(ids.length===1?t('sessPurgeKept'):t('sessPurgeKeptN').replace('{0}',String(r.kept.length)),'warning');
  if(r.err)_writeErr(r.err,'purge session',()=>_sessPurgeRun(ids.filter(id=>!r.gone.includes(id))));
  renderSessions();
}
function purgeSession(id){
  const x=_sessDisp(id);if(!x)return;
  confirmDialog({
    title:t('sessPurgeTitle'),
    body:`<strong>${esc(shortDate(x.session_date||x.id))}${x.title?' - '+esc(x.title):''}</strong><br>${esc(t('sessPurgeBody'))}`, // confirmDialog's body is HTML
    confirmLabel:t('sessPurgeBtn'),confirmClass:'btn-red',
    onConfirm:()=>_sessPurgeRun([id]),
  });
}
function purgeDeletedSessions(){
  const ids=allSessions().filter(s=>s.status==='deleted').map(s=>s.id);if(!ids.length)return;
  confirmDialog({
    title:t('sessPurgeTitle'),
    body:esc(t('sessPurgeAllBody').replace('{0}',String(ids.length))),
    confirmLabel:t('sessPurgeAllBtn'),confirmClass:'btn-red',
    onConfirm:()=>_sessPurgeRun(ids),
  });
}
