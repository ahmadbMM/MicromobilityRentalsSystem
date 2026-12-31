function _apAge(a){try{return a.birth_date?_sxAgeAt(a.birth_date):null;}catch(e){return null;}}
function _apAcct(k,a){
  if(k==='la')return a.customer_id?_laAcctOf(a):(a.status==='pending'?_caAcct(a):null);
  return a.status==='pending'?_caAcct(a):(a.customer_id?_custById(a.customer_id)||null:null);
}
function _apSpent(k,a){const c=_apAcct(k,a);return c?_spentOf(c.id):null;}
function _apFix(a){return a.fix_done_at?'done':a.fix_token?'wait':'never';}
function _apYn(v){return v===true?'yes':v===false?'no':'unset';}
function _apTxt(v){return String(v||'').trim();}
function _apDistinct(k,get){return[...new Set(((k==='la'?S._laApps:S._caApps)||[]).map(a=>_apTxt(get(a))).filter(Boolean))].sort((x,y)=>x.localeCompare(y));}
// The filters, each [key, label, options [[value,label]], test(a, value)]. '' (All) is no filter.
function _apDefs(k,lite){ // lite: the tests alone (_apTests), without the lists of answers the panel's selects offer
  const un=['unset',t('acrUnknown')],yn=[['yes',t('caYes')],['no',t('caNo')]];
  const today=_ksaDaysAgo(0),days=n=>[String(n),_tn('cntLastDays',n)];
  const cm=n=>t('caHeightCm').replace('{0}',n);
  const age=a=>{const n=_apAge(a);return n==null?'unset':n<18?'u18':n<30?'18-29':n<45?'30-44':'45';};
  const ht=a=>{const h=Number(a.height)||0;return !h?'unset':h<150?'u150':h<165?'150':h<180?'165':'180';};
  const dist=(get,lbl)=>lite?[]:_apDistinct(k,get).map(v=>[v,lbl?lbl(v):v]);
  const txt=f=>(a,v)=>v==='unset'?!_apTxt(a[f]):_apTxt(a[f])===v;
  const defs=[
    // Staff comments on the application (the user, 2026-11-10: "add a way to filter and show only applications that
    // contain a comment"): the thread _scCardHtml shows on the card, read by _scEnsure as the list paints.
    ['cmt',t('scTitle'),[['yes',t('apCmtYes')],['no',t('apCmtNo')]],(a,v)=>(_scOf(k==='la'?'learn_app':'community_app',a.id).length>0)===(v==='yes')],
    ['sent',t('apSent'),[['today',t('bdKpiToday')],days(7),days(30),days(90)],(a,v)=>{const d=_ksaDayOf(a.created_at);return v==='today'?d===today:d>=_ksaDaysAgo(+v);}],
    ['wait',t('zvFWait'),[30,55,90].map(n=>[String(n),t('stlDays').replace('{0}',_tn('cntDays',n))]),(a,v)=>_ksaDayOf(a.created_at)<=_ksaDaysAgo(+v)],
    ['spent',t('spLbl'),_spOpts(),(a,v)=>{const s=_apSpent(k,a);return s!=null&&_spIn(v,s);}],
    ['acct',t('gsKindAccount'),[['yes',t('apAcctYes')],['no',t('apAcctNo')]],(a,v)=>!!_apAcct(k,a)===(v==='yes')],
    ['gender',t('genderLabel'),[['male',t('genderMale')],['female',t('genderFemale')],un],(a,v)=>v==='unset'?!a.gender:a.gender===v],
    ['age',t('acrFilterAge'),[['u18',t('acrAgeU18')],['18-29',t('acrAge1829')],['30-44',t('acrAge3044')],['45',t('acrAge45')],un],(a,v)=>age(a)===v],
    ['height',t('caLblHeight'),[['u150',t('rngUnder').replace('{0}',cm(150))],['150',t('rngBetween').replace('{0}',cm(150)).replace('{1}',cm(164))],['165',t('rngBetween').replace('{0}',cm(165)).replace('{1}',cm(179))],['180',t('rngOver').replace('{0}',cm(180))],un],(a,v)=>ht(a)===v],
    ['nat',t('nationalityLabel'),[un,...(lite?[]:_saTwice(_apDistinct(k,a=>a.nationality)).map(v=>[v,nationalityLabel(v)]))],txt('nationality')],
  ];
  // Sent through a community member's invitation to a Saturday social ride (the user, 2026-11-12: "add a filter for
  // saturday social ride for applications that were referred by a community member"): the inviter _caInviterHtml names.
  if(k==='ca'&&!S._caNoStl)defs.push(['still',t('stlLbl'),[['yes',t('caYes')],['no',t('caNo')],['wait',t('bdCkNone')],['never',t('apFixNever')]],(a,v)=>(a.still_answer||(a.still_asked_at?'wait':'never'))===v]);
  if(k==='ca')defs.push(
    ['ref',t('caInvitedBy'),yn,(a,v)=>!!(a.invited_by||_apTxt(a.invited_by_name))===(v==='yes')],
    ['ownBike',t('caLblOwnBike'),[...yn,un],(a,v)=>_apYn(a.own_bike)===v],
    ['bike',t('caLblBike'),[...dist(a=>a.bike_type,typeLabel),un],txt('bike_type')]);
  if(k==='la'){
    const L=_laLearners;
    defs.push(
      ['prio',t('laPrioLbl'),[...Object.keys(LA_PRIO).map(p=>[p,t(LA_PRIO[p])]),un],(a,v)=>v==='unset'?!_own(LA_PRIO,a.priority):a.priority===v],
      ['lesson',t('apLesson'),[['today',t('bdKpiToday')],['up',t('ahUpcoming')],['past',t('apPast')],un],(a,v)=>{const d=a.lesson_at?_ksaDayOf(a.lesson_at):'';return v==='unset'?!d:!!d&&(v==='today'?d===today:v==='up'?d>today:d<today);}],
      ['learners',t('apLearners'),[1,2,3,4,5].map(n=>[String(n),String(n)]),(a,v)=>L(a).length===+v],
      ['who',t('apLearnerIs'),Object.keys(LA_WHO_TAG).map(w=>[w,t(LA_WHO_TAG[w])]),(a,v)=>L(a).some(l=>l&&l.who===v)],
      ['level',t('apLevel'),Object.keys(LA_LEVEL).map(l=>[l,t(LA_LEVEL[l])]),(a,v)=>L(a).some(l=>l&&l.level===v)],
      ['lgender',t('apLearnerGender'),[['male',t('genderMale')],['female',t('genderFemale')]],(a,v)=>L(a).some(l=>l&&l.gender===v)]);
  }
  defs.push(
    ['fix',t('caFixBtn'),[['wait',t('apFixWait')],['done',t('apFixDone')],['never',t('apFixNever')]],(a,v)=>_apFix(a)===v],
    ['sx',t('sxFilterBtn'),yn,(a,v)=>(k==='la'?_laSx(a):_caSx(a)).length>0===(v==='yes')],
    ['twice',t('apTwice'),yn,(a,v)=>((+a.submissions||1)>1)===(v==='yes')],
    ['wa',t('waLabel'),[['same',t('waSame')],['other',t('apWaOther')],un],(a,v)=>v==='same'?a.whatsapp_same===true:v==='other'?a.whatsapp_same===false:a.whatsapp_same!==true&&a.whatsapp_same!==false],
    ['ig',t('socInstagram'),[['yes',t('apGiven')],['no',t('caNoAnswer')]],(a,v)=>!!_apTxt(a.instagram)===(v==='yes')],
    ['li',t('socLinkedin'),[['yes',t('apGiven')],['no',t('caNoAnswer')]],(a,v)=>!!_apTxt(a.linkedin)===(v==='yes')],
    ['prof',t('caLblProf'),[...dist(a=>a.profession),un],txt('profession')],
    ['work',t('caLblWork'),[...dist(a=>a.workplace),un],txt('workplace')],
    ['heard',t('heardLabel'),[...dist(a=>a.heard_from,heardLabel),un],txt('heard_from')],
    ['news',t('caLblNews'),[...yn,un],(a,v)=>_apYn(a.ride_news)===v],
    ['lang',t('caLblLang'),[...dist(a=>a.lang,v=>(LANGS.find(l=>l.code===v)||{}).label||v),un],txt('lang')],
    ['by',t('apDecidedBy'),dist(a=>a.decided_by,v=>v==='applicant'?t('stlApplicant'):v),txt('decided_by')]);
  return defs;
}
// Built once per paint of a list, not once per card.
function _apTests(k){
  const f=_apF(k),on=Object.keys(f).filter(x=>f[x]);if(!on.length)return null;
  const defs=_apDefs(k,1);
  return on.map(x=>{const d=defs.find(y=>y[0]===x);return d?a=>d[3](a,f[x]):null;}).filter(Boolean);
}
function _apPass(tests,a){return !tests||tests.every(fn=>fn(a));}
// The sorts: [value, label, the value sorted on (null = none, goes last), 1 ascending | -1 descending].
// Times are compared as times (Date.parse): a card staff just decided carries the browser's ISO text, the
// rest the database's, and the two do not sort as text.
function _apTm(v){const n=v?Date.parse(v):NaN;return isNaN(n)?null:n;}
// When the applicant last changed it: answered Ask for changes (fix_done_at), or, still pending, sent the
// form again (submissions, updated_at). Never updated goes last.
function _apUpd(a){
  const f=_apTm(a.fix_done_at),r=a.status==='pending'&&(+a.submissions||1)>1?_apTm(a.updated_at):null;
  return f==null?r:r==null?f:Math.max(f,r);
}
function _apSorts(k){
  const s=[
    ['new',t('acrSortJoined'),a=>_apTm(a.created_at),-1],
    ['old',t('apSortOld'),a=>_apTm(a.created_at),1],
    ['az',t('apSortAZ'),a=>_apTxt(a.name)||null,1],
    ['za',t('apSortZA'),a=>_apTxt(a.name)||null,-1],
    ['spentHi',t('spMost'),a=>_apSpent(k,a),-1],
    ['spentLo',t('spLeast'),a=>_apSpent(k,a),1],
    ['young',t('apSortYoung'),_apAge,1],
    ['eld',t('apSortEld'),_apAge,-1],
    ['tall',t('apSortTall'),a=>Number(a.height)||null,-1],
    ['short',t('apSortShort'),a=>Number(a.height)||null,1],
    ['sent',t('apSortSent'),a=>+a.submissions||1,-1],
    ['decided',t('apSortDecided'),a=>a.status!=='pending'?_apTm(a.decided_at):null,-1],
    ['updated',t('apSortUpdated'),_apUpd,-1],
  ];
  if(k==='la')s.push(
    ['prio',t('laPrioLbl'),a=>_own(LA_PRIO,a.priority)?_laPrioRank(a):null,1],
    ['lessonSoon',t('apSortLessonSoon'),a=>_apTm(a.lesson_at),1],
    ['lessonLate',t('apSortLessonLate'),a=>_apTm(a.lesson_at),-1],
    ['learners',t('apSortLearners'),a=>_laLearners(a).length,-1]);
  return s;
}
function _apSortList(k,list,so){
  const d=_apSorts(k).find(x=>x[0]===(so||(S._apSort||{})[k]));if(!d)return list;
  const key=new Map(list.map(a=>[a,d[2](a)])),dir=d[3];
  const tie=(x,y)=>(_apTm(y.created_at)||0)-(_apTm(x.created_at)||0);
  return list.sort((x,y)=>{
    const a=key.get(x),b=key.get(y),an=a==null||a==='',bn=b==null||b==='';
    if(an||bn)return an&&bn?tie(x,y):an?1:-1;
    return(typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b)))*dir||tie(x,y);
  });
}
function _apFSet(k,key,v){_apF(k)[key]=v;renderCommunity();}
function _apSortSet(k,v){(S._apSort=S._apSort||{})[k]=v;renderCommunity();}
function _apReset(k){(S._apF=S._apF||{})[k]={};renderCommunity();}
// The account's money on each card while staff filter or sort by it.
function _apSpOn(k){return !!_apF(k).spent||/^spent/.test((k==='ca'?_caView().sort:(S._apSort||{})[k])||'');}
function _apOnN(k){const f=_apF(k);return Object.keys(f).filter(x=>f[x]).length;}
// The Filter button's panel: Learn to ride's sort first (the community list's Sort sits in its toolbar,
// _caToolbar, with the saved views), then every filter, and Reset while one is on.
const AP_MAIN=['wait','still','cmt','ref','gender','age','nat','prio','lesson'];
function _apPanel(k){
  const f=_apF(k),cur=(S._apSort||{})[k]||'';
  const sel=(lbl,opts,val,h,all)=>{const on=_selOnce(val);return _fField(esc(lbl),`<select class="filter-select" aria-label="${esc(lbl)}" data-on-change="${h}">${all?`<option value="">${esc(all)}</option>`:''}${opts.map(([v,l])=>`<option value="${esc(v)}"${on(v)?' selected':''}>${esc(l)}</option>`).join('')}</select>`);};
  const defs=_apDefs(k),one=l=>l.map(([key,lbl,opts])=>sel(lbl,opts,f[key]||'',_on("_apFSet",k,key,_P("value")),t('filterAll'))).join('');
  const cb=k==='ca'?_caPanelBits():['','']; // Applications: Sort, Cards or Table, card details and Customize live here (item 17)
  return _fPanel(k+'ap',cb[0]+
    (k==='la'?sel(t('sortBy'),_apSorts(k),cur,_on("_apSortSet",k,_P("value")),t('apSortSuggested')):'')
    +one(defs.filter(d=>AP_MAIN.includes(d[0])))
    +(_apOnN(k)?`<button type="button" class="btn-sm btn-secondary ap-reset" data-on-click="${_on("_apReset",k)}">${t('resetFiltersBtn')}</button>`:''),
    cb[1]+one(defs.filter(d=>!AP_MAIN.includes(d[0]))),defs.flatMap(d=>_fS(f,d[0],!AP_MAIN.includes(d[0]))));
}
// The applications the list shows, as a sheet (staff round s10, item 30; every answer since 2026-12-17): exactly the list as
// staff have it (_appSorted: its status pill, search, every filter and its order), all of it, not only the page drawn.
// Report beside it (_aprOpen): the period's figures.
function _apCsvBtn(k){return`<button type="button" class="btn-sm btn-secondary apr-btn" data-on-click="${_on('_aprOpen',k)}">${esc(t('aprBtn'))}</button>`+(_can('export')?`<button type="button" class="btn-sm btn-secondary ap-csv" data-on-click="${_on('_apCsv',k)}">${ICON_EXPORT} CSV</button>`:'');}
function _apCsvName(k){return`applications-${k==='la'?'learn':k==='va'?'volunteers':'community'}-${_ksaYmd(Date.now())}.csv`;}
function _apCsv(k){
  if(!_can('export'))return;
  const L=_appSorted(k);if(!L.length){toast(t('catNoMatch'),'warning');return;}
  const d=v=>v?fmtStamp(v):'',lang=a=>(LANGS.find(l=>l.code===a.lang)||{}).label||a.lang||'';
  const wa=a=>a.whatsapp_same===true?t('waSame'):a.whatsapp_same===false?a.whatsapp||'':'';
  const yn=v=>v==null?'':t(v?'caYes':'caNo');
  const head=[t('colDate'),t('nameLabel'),t('colStatus'),t('aprColTimes'),t('caLblPhone'),t('waLabel'),t('caLblEmail'),t('caLblBorn')],tail=[t('aprColDecided'),t('apDecidedBy'),t('aprColAcct')];
  const who=a=>[d(a.created_at),a.name||'',_apPillLbl(k,_apSt(k,a))+(k==='ca'&&_apSt(k,a)==='invited'&&_caInvSt(a)!=='invited'?' · '+t(CA_INV_ST[_caInvSt(a)].k):''),+a.submissions||1,a.phone||'',wa(a),a.email||'',a.birth_date||''];
  const end=a=>[a.status!=='pending'?d(a.decided_at):'',a.status!=='pending'?(a.decided_by==='applicant'?t('stlApplicant'):a.decided_by||''):'',a.customer_id||''];
  const person=a=>[_caGender(a.gender),a.nationality?nationalityLabel(a.nationality):'',a.height||''];
  const work=a=>[a.profession||'',a.workplace||'',heardLabel(a.heard_from),a.instagram||'',a.linkedin||'',_caNews(a.ride_news),lang(a)];
  const workH=[t('caLblProf'),t('caLblWork'),t('heardLabel'),t('amLblInsta'),'LinkedIn',t('caLblNews'),t('caLblLang')];
  let rows;
  if(k==='la'){
    const lr=(a,l)=>[_laName(a,l),t(LA_WHO_TAG[l.who]||'laOtherTag'),l.age!=null&&l.age!==''?_tnk('caAgeYears',l.age).replace('{0}',l.age):'',_caGender(l.gender),l.height?t('caHeightCm').replace('{0}',l.height):'',l.level?t(LA_LEVEL[l.level]||'')||l.level:''].filter(Boolean).join(', ');
    rows=[[...head,t('caLblGender'),t('caLblNat'),t('caLblHeight'),...workH,t('aprColLearners'),t('laLblNotes'),t('aprColLesson'),t('laLblPlace'),...tail],
      ...L.map(a=>[...who(a),...person(a),...work(a),_laLearners(a).map(l=>lr(a,l)).join(' | '),a.notes||'',a.lesson_at?d(a.lesson_at):'',a.lesson_place||'',...end(a)])];
  }else{
    const gd=a=>{const g=a.guardian&&typeof a.guardian==='object'?a.guardian:null;return g?[g.name,g.relation==='parent'?t('caGdParent'):g.relation==='guardian'?t('caGdGuardian'):'',g.phone].filter(Boolean).join(' · '):'';};
    const ride=a=>{if(!a.invited_session)return'';const s=_caInvSess(a);return[s?shortDate(s.session_date||s.id):'',a.invited_session].filter(Boolean).join(' · ');};
    rows=[[...head,t('caLblGuardian'),t('caLblGender'),t('caLblNat'),t('caLblHeight'),t('caLblOwnBike'),t('caLblBike'),...workH,t('caInvitedBy'),t('aprColRide'),...tail],
      ...L.map(a=>[...who(a),gd(a),...person(a),yn(a.own_bike),a.bike_type?typeLabel(a.bike_type):'',...work(a),a.invited_by_name||'',ride(a),...end(a)])];
  }
  _downloadCsv(_apCsvName(k),rows,t(k==='la'?'laTitle':'caTitle'),L.length);
}
// ── The applications report (the user, 2026-12-17) ────────────────────────────────────────────────────────────────────
// Report beside the list's CSV: a centred dialog over the applications sent in a period (30 / 90 / 365 days or all, on
// created_at; merged duplicates and hidden ones left out), from what this device holds, with PDF and CSV of what it shows.
// Community: applied, approved, rejected, still pending, invited, came to the invited ride, didn't show, came back (a
// later completed booking on the account, from the bookings this device holds: a note says from when), the median days to
// a decision and the approval rate (approved of those decided); by how they heard of us and by who decided. Learn to
// ride: sign-ups, scheduled, done, cancelled, still new, the median days to scheduling (the scheduled ones' decided_at),
// by how they heard of us.
const APR_DAYS=[30,90,365,0];
function _aprOpen(k){S._apr={k:k==='la'?'la':'ca',days:90};_aprRender();}
function _aprClose(){S._apr=null;closeConfirm();}
function _on__aprRender_1(event,el){if(event.target===el)_aprClose();}
function _aprDays(n){const R=S._apr;if(!R)return;R.days=+n||0;_aprRender();}
function _aprMed(L){if(!L.length)return null;L.sort((a,b)=>a-b);const m=L.length>>1;return L.length%2?L[m]:(L[m-1]+L[m])/2;}
function _aprPct(x,y){return y?Math.round(x/y*100)+'%':'–';}
function _aprDaysTxt(v){return v==null?'–':String(Math.round(v*10)/10);}
// {stats:[[label,value]], tables:[{h, head, rows}], note, n}
function _aprData(R){
  const from=R.days?Date.now()-R.days*864e5:0;
  const L=((R.k==='la'?S._laApps:S._caApps)||[]).filter(a=>a&&!a.merged_into&&!a.hidden_at&&(!from||(_apTm(a.created_at)||0)>=from));
  const n=f=>L.filter(f).length,gap=a=>(_apTm(a.decided_at)-_apTm(a.created_at))/864e5;
  const heard=(ok,cols)=>{const m=new Map();L.forEach(a=>{const h=heardLabel(a.heard_from)||t('caNoAnswer'),x=m.get(h)||m.set(h,[0,0,0]).get(h);x[0]++;if(ok(a))x[1]++;if(a.status!=='pending')x[2]++;});
    return{h:t('aprByHeard'),head:cols,rows:[...m].sort((a,b)=>b[1][0]-a[1][0]||a[0].localeCompare(b[0])).map(([h,x])=>R.k==='la'?[h,x[0],x[1]]:[h,x[0],x[1],_aprPct(x[1],x[2])])};};
  if(R.k==='la'){
    const sch=L.filter(a=>a.status==='scheduled'&&a.decided_at).map(gap).filter(v=>v>=0);
    return{n:L.length,stats:[[t('aprSignups'),L.length],[t('laScheduled'),n(a=>a.status==='scheduled')],[t('laDone'),n(a=>a.status==='done')],[t('laCancelled'),n(a=>a.status==='cancelled')],[t('aprStillPending'),n(a=>a.status==='pending')],[t('aprMedSched'),_aprDaysTxt(_aprMed(sch))]],
      tables:[heard(a=>a.status==='scheduled'||a.status==='done',[t('aprSource'),t('aprSignups'),t('laScheduled')])]};
  }
  const ap=L.filter(a=>a.status==='approved'),rj=n(a=>a.status==='rejected'),inv=ap.filter(a=>a.invited_session);
  const st=new Map(inv.map(a=>[a,_caInvSt(a)])),came=inv.filter(a=>st.get(a)==='completed');
  // Came back: a completed booking on the account after the invited ride, on another ride.
  const done=new Map();(typeof getQueue==='function'?getQueue():[]).forEach(e=>{if(e&&e.status==='done'&&e.customerId){const x=done.get(e.customerId)||done.set(e.customerId,[]).get(e.customerId);x.push(e);}});
  const back=came.filter(a=>{const s=_caInvSess(a),day=String((s&&s.session_date)||a.invited_session||'').slice(0,10);return _caCids(a).some(id=>(done.get(id)||[]).some(e=>e.sessionId!==a.invited_session&&String(e.sessionDate||'').slice(0,10)>day));}).length;
  const dec=L.filter(a=>(a.status==='approved'||a.status==='rejected')&&a.decided_at).map(gap).filter(v=>v>=0);
  const by=new Map();L.forEach(a=>{if(a.status!=='approved'&&a.status!=='rejected')return;const w=a.decided_by==='applicant'?t('stlApplicant'):String(a.decided_by||'').trim()||'–',x=by.get(w)||by.set(w,[0,0]).get(w);x[a.status==='approved'?0:1]++;});
  const cut=typeof _qWindowCut==='function'?_qWindowCut():'',early=from?_ksaYmd(from):(L.reduce((m,a)=>{const c=String(a.created_at||'').slice(0,10);return c&&(!m||c<m)?c:m;},'')||'');
  return{n:L.length,stats:[[t('aprApplied'),L.length],[t('caApproved'),ap.length],[t('caRejected'),rj],[t('aprStillPending'),n(a=>a.status==='pending')],[t('caInvited'),inv.length],[t('aprCame'),came.length],[t('caInvNoShow'),inv.filter(a=>st.get(a)==='noshow').length],[t('aprBack'),back],[t('aprMedDec'),_aprDaysTxt(_aprMed(dec))],[t('aprRate'),_aprPct(ap.length,ap.length+rj)]],
    tables:[heard(a=>a.status==='approved',[t('aprSource'),t('aprApplied'),t('caApproved'),t('aprRate')]),
      {h:t('aprByStaff'),head:[t('aprStaff'),t('caApproved'),t('caRejected')],rows:[...by].sort((a,b)=>(b[1][0]+b[1][1])-(a[1][0]+a[1][1])||a[0].localeCompare(b[0])).map(([w,x])=>[w,x[0],x[1]])}],
    note:cut&&early&&early<cut?t('aprBkNote').replace('{0}',shortDate(cut)):''};
}
function _aprPeriod(R){return R.days?_tn('cntDays',R.days):t('aprAll');}
function _aprTbl(T,cls){return`<table class="${cls}"><thead><tr>${T.head.map((c,i)=>`<th${i?' class="cfn-num"':''}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${T.rows.map(r=>`<tr>${r.map((v,i)=>i?`<td class="cfn-num">${esc(String(v))}</td>`:`<td><bdi>${esc(String(v))}</bdi></td>`).join('')}</tr>`).join('')}</tbody></table>`;}
function _aprBody(D){
  if(!D)return _ldg();
  const stats=`<div class="cfn-stats apr-stats">${D.stats.map(([l,v])=>`<div class="cfn-stat"><b>${esc(String(v))}</b><span>${esc(l)}</span></div>`).join('')}</div>`;
  if(!D.n)return stats+`<p class="cfn-note">${esc(t('aprNone'))}</p>`;
  const max=T=>Math.max(1,...T.rows.map(r=>+r[1]||0));
  return stats+D.tables.map(T=>`<h3 class="cfn-h">${esc(T.h)}</h3>${T.rows.length?_aprTbl({head:T.head,rows:T.rows},'t-cards analytics-trend-table cfn-t apr-t'):`<p class="cfn-note">${esc(t('aprNone'))}</p>`}`
    +(T.rows.length>1&&T===D.tables[0]?`<div class="apr-bars" aria-hidden="true">${T.rows.slice(0,8).map(r=>`<div class="apr-bar"><span><bdi>${esc(String(r[0]))}</bdi></span><i data-cssv="${_cssv({'--apr-w':Math.round((+r[1]||0)/max(T)*100)+'%'})}"></i><b>${esc(String(r[1]))}</b></div>`).join('')}</div>`:'')).join('')
    +(D.note?`<p class="cfn-note apr-note">${esc(D.note)}</p>`:'');
}
function _aprRender(){
  const R=S._apr,host=document.getElementById('confirm-modal');if(!R||!host)return;
  const D=Array.isArray(R.k==='la'?S._laApps:S._caApps)?_aprData(R):null;R.d=D;
  const x=_can('export')&&D&&D.n?`<div class="ca-actions apr-x"><button type="button" class="btn-sm btn-secondary apr-pdf" data-on-click="${_on('_aprPdf')}">${_artIcon('download',12)} PDF</button><button type="button" class="btn-sm btn-secondary apr-csv" data-on-click="${_on('_aprCsv')}">${ICON_EXPORT} CSV</button></div>`:'';
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__aprRender_1",_EV,_EL)}">
    <div class="modal-box ca-msg-box cfn-box apr-box" role="dialog" aria-modal="true" aria-labelledby="apr-title">
      <div class="ca-msg-head">
        <div class="modal-title cmy-m0" id="apr-title">${esc(t('aprTitle'))} · ${esc(t(R.k==='la'?'appsLearn':'appsCommunity'))}</div>
        <button type="button" class="ca-x x-close" data-on-click="${_on("_aprClose")}" aria-label="${esc(t('closeBtn'))}">&times;</button>
      </div>
      <div class="cfn-range" role="group" aria-label="${esc(t('cfnRange'))}">${APR_DAYS.map(n=>`<button type="button" class="filter-pill${R.days===n?' active':''}" aria-pressed="${R.days===n?'true':'false'}" data-apr-days="${n}" data-on-click="${_on("_aprDays",n)}">${esc(n?_tn('cntDays',n):t('aprAll'))}</button>`).join('')}</div>
      <div class="cfn-body apr-body">${_aprBody(D)}</div>${x}
    </div></div>`;
}
function _aprCsv(){
  const R=S._apr,D=R&&R.d;if(!D||!_can('export'))return;
  const rows=[[t('aprTitle'),t(R.k==='la'?'appsLearn':'appsCommunity'),_aprPeriod(R)],[],...D.stats.map(([l,v])=>[l,v])];
  D.tables.forEach(T=>{rows.push([],[T.h],T.head,...T.rows);});
  if(D.note)rows.push([],[D.note]);
  _downloadCsv(`applications-report-${R.k==='la'?'learn':'community'}-${_ksaYmd(Date.now())}.csv`,rows,t('aprTitle'),D.n);
}
function _aprPdf(){
  const R=S._apr,D=R&&R.d;if(!D||!_can('export'))return;
  const tl=([l,v])=>`<div class="total-item"><span class="total-num">${esc(String(v))}</span><span class="total-lbl">${esc(l)}</span></div>`;
  const body=`<div class="totals">${D.stats.map(tl).join('')}</div>${D.tables.map(T=>`<h2>${esc(T.h)}</h2>${T.rows.length?_aprTbl(T,''):`<div class="rp-none">${esc(t('aprNone'))}</div>`}`).join('')}${D.note?`<p>${esc(D.note)}</p>`:''}`;
  const html=_reportShell({rid:'apps',kind:esc(t('aprTitle')),title:esc(t(R.k==='la'?'appsLearn':'appsCommunity')),subtitle:esc(_aprPeriod(R)),maxWidth:'900px',body});
  logAction(_lgw(()=>t('logPrintedReport')));
  S._rxAuto={until:Date.now()+60000,tab:''}; // saved as a PDF, not shown (as a Reports card's PDF button)
  if(_openReport(html,1000,760,null)===null){S._rxAuto=null;toast(t('repPopupBlocked'),'info');}
}
function _appQv(k){return S[k==='la'?'_laQ':'_caQ']||'';}
// ── Hide (the owner, 2026-11-06: "add a button on applications both learn and community and call it hide that
// hides applications in a new section called hidden") ──
// A hidden card leaves its list, the pending counts and the bell, and waits under the Hidden pill, its status
// kept: Unhide puts it back where it was. hidden_at and hidden_by on both tables (20261106160000), a plain staff
// update as priority; until the database has them the button says so.
function _apSt(k,a){return a.hidden_at?'hidden':k==='la'?a.status:_caSt(a);}
function _apPillLbl(k,st){return t(st==='hidden'?'apHidden':(k==='la'?LA_STATUS:CA_STATUS)[st].k);}
// A call, or a WhatsApp chat on the number they gave for it (20261007200000), on every application, community
// and learn, whatever its status (the owner, 2026-11-08; pending community cards only since 2026-09-29).
// Icons, as the Bookings table's contact cell; the words are their labels.
function _apContact(a){
  const dial=_waDigits(a.phone),waDial=_waDigits(_waNum(a));
  return(dial?`<a class="ca-ic ca-call" href="tel:+${esc(dial)}" title="${esc(t('callLabel'))}" aria-label="${esc(t('callLabel'))}"${_piiAttrs('call',a.customer_id,'app:'+a.id)}>${_artIcon('phone',16)}</a>`:'')
    +(waDial?`<a class="ca-ic ca-chat" href="https://wa.me/${esc(waDial)}" target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="WhatsApp"${_piiAttrs('whatsapp',a.customer_id,'app:'+a.id,'whatsapp')}>${_artIcon('whatsapp',16)}</a>`:'');
}
function _apHideBtn(k,a){return`<button type="button" class="btn-secondary btn-sm ap-hide" data-on-click="${_on("_apHide",k,a.id,!a.hidden_at)}">${t(a.hidden_at?'apUnhideBtn':'apHideBtn')}</button>`;}
function _apHideLine(a){return a.hidden_at?[t('apHiddenOn').replace('{0}',esc(fmtStamp(a.hidden_at)))+(a.hidden_by?' · '+t('flgBy').replace('{0}',esc(a.hidden_by)):'')]:[];}
async function _apHidePut(k,a,on){
  const upd=on?{hidden_at:new Date().toISOString(),hidden_by:_opName()||null}:{hidden_at:null,hidden_by:null},prev={hidden_at:a.hidden_at||null,hidden_by:a.hidden_by||null};
  Object.assign(a,upd);if(on&&S._caAppSel)S._caAppSel.delete(a.id);renderCommunity(); // paint first
  if(await _wr(sb.from(k==='la'?'learn_applications':'community_applications').update(upd).eq('id',a.id),'application hide')){Object.assign(a,prev);renderCommunity();return false;}
  return true;
}
async function _apHide(k,id,on){
  const a=(k==='la'?_laFind:_caFind)(id);if(!a||!!a.hidden_at===!!on)return;
  if(!(await _apHidePut(k,a,on)))return;
  const msg=_lgw(()=>t(on?'apHiddenToast':'apUnhiddenToast').replace('{0}',k==='la'?_laWho(a):a.name||''));
  // The row as the list holds it when Undo runs (bug hunt 2026-11-18, as _laUndoTo): a reload meanwhile replaced the one kept
  // above, and the undo wrote the database but left the card as it was.
  pushUndo(msg,async()=>{const cur=(k==='la'?_laFind:_caFind)(id)||a;if(!!cur.hidden_at===!on)return;if(!(await _apHidePut(k,cur,!on)))return false;});
  toast(msg,'success');
}
function _appIn(k,a,tests){
  const f=S[k==='la'?'_laFilter':'_caFilter']||'pending';
  if(tests===undefined)tests=_apTests(k);
  return _appHit(a,_appQv(k))&&_apPass(tests,a)&&_apSt(k,a)===f&&(k==='la'||f!=='invited'||_caInvSt(a)===_caInvSub()); // Invited: the list its pill below picks
}
function _appN(k,st){const q=_appQv(k),tests=_apTests(k);return(k==='la'?S._laApps:S._caApps).filter(a=>_apSt(k,a)===st&&_appHit(a,q)&&_apPass(tests,a)).length;}
// The list as staff have it: its status pill, search, every filter and the order (all of it, not only the page drawn); the
// list's cards and its CSV (_apCsv) both take it from here.
function _appSorted(k){
  const tests=_apTests(k);
  let list=((k==='la'?S._laApps:S._caApps)||[]).filter(a=>_appIn(k,a,tests));
  // Learn to ride: the scheduled ones by their lesson, the soonest first; New by priority, Critical
  // first (newest first within one); every other list newest first.
  if(k==='la'&&S._laFilter==='scheduled')list.sort((x,y)=>String(x.lesson_at||'').localeCompare(String(y.lesson_at||'')));
  if(k==='la'&&(S._laFilter||'pending')==='pending')list.sort((x,y)=>_laPrioRank(x)-_laPrioRank(y));
  // Invited riders by their ride: still to come, the soonest first; completed and didn't show, the latest first.
  if(k==='ca'&&S._caFilter==='invited'&&!_caView().sort){
    // Each card's ride date once, not twice per comparison (2026-10-05).
    const dk=new Map(list.map(a=>{const s=_caInvSess(a);return[a,String((s&&(s.session_date||s.id))||'')];})),up=_caInvSub()==='invited';
    list.sort((x,y)=>up?dk.get(x).localeCompare(dk.get(y)):dk.get(y).localeCompare(dk.get(x)));
  }
  if(k==='ca'&&(S._caFilter!=='invited'||_caView().sort))_caSortList(list); // a picked Sort orders Invited too (2026-10-11)
  if(k==='la')_apSortList('la',list); // the community list's order is its toolbar's Sort (_caSortList)
  // Pending ones the applicant has updated after Ask for changes go to the top, the latest update
  // first (the owner, 2026-10-09), in the Suggested order only: a Sort staff pick orders the whole
  // list (2026-10-17: with 25 updated cards pinned above it, every Sort and filter looked dead).
  // Asking again clears fix_done_at.
  if((S[k==='la'?'_laFilter':'_caFilter']||'pending')==='pending'&&!(k==='la'?(S._apSort||{}).la:_caView().sort))
    { // and those who said they still want to join, with them (2026-12-31)
      const up=a=>Math.max(_apTm(a.fix_done_at)||0,a.still_answer==='yes'?_apTm(a.still_at)||0:0);
      list.sort((x,y)=>up(y)-up(x));
    }
  return list;
}
function _appList(k){
  const list=_appSorted(k);
  if(k==='ca'&&!S.igRows&&list.some(a=>a.status==='pending'))_igForReport(_caListPaint); // the checks' Instagram outcomes: asked once per paint, not once per card
  const cap=_apCap(k),page=list.length>cap?list.slice(0,cap):list,rest=list.length-page.length;
  const more=rest>0?`<div class="cmy-more"><button type="button" class="btn-secondary ap-more" data-on-click="${_on("_apMore",k)}">${t('amShowMore').replace('{0}',Math.min(rest,AP_PAGE))}</button><div class="am-meta cmy-mt6">${esc(t('amShowingOf').replace('{0}',page.length).replace('{1}',list.length))}</div></div>`:'';
  if(k==='ca'&&_caView().tbl&&page.length)return _caTable(page)+more;
  return(page.map(k==='la'?_laRow:_caRow).join('')||_emptyState(t(_appQv(k).trim()?'gsNone':k==='la'?'laEmpty':'caEmpty')))+more;
}
// The cards a page at a time, as the accounts list (2026-10-31): 259 pending applications drew ~25,000 elements at
// once, and every tick, filter and search drew them all again. Another list, search, filter or sort starts at the top.
const AP_PAGE=40;
function _apSig(k){return[S[k==='la'?'_laFilter':'_caFilter']||'pending',_appQv(k),JSON.stringify(_apF(k)),k==='ca'?_caView().sort+'|'+_caInvSub():(S._apSort||{})[k]||''].join('|');}
function _apCap(k){const sh=S._apShow||(S._apShow={}),sig=_apSig(k);if(!sh[k]||sh[k].sig!==sig)sh[k]={sig,n:AP_PAGE};return sh[k].n;}
function _apMore(k){const sh=S._apShow&&S._apShow[k];if(sh)sh.n+=AP_PAGE;const l=document.getElementById(k+'-list');if(l)l.innerHTML=_appList(k);}
function _appSrch(k){
  const v=_appQv(k);
  return`<div class="${_srchCls(k+'q',v)} apps-srch" data-srch="${k}q">${_artIcon('search',13)}<input class="search-input" id="${k}-q" type="text" autocomplete="off" value="${esc(v)}" placeholder="${esc(t('amSearchPh'))}" aria-label="${esc(t('amSearchPh'))}" data-on-input="${_on("_appQ",k,_P("value"))}">${_srchBtn()}</div>`;
}
// Typing repaints the counts and the list only: the box keeps its focus and a phone its keyboard.
function _appQ(k,v){
  S[k==='la'?'_laQ':'_caQ']=v;
  _debRender('appq',()=>_apRepaint(k));
}
// The list, its pills' counts, the Invited sub-pills and the toolbar, in place: a field being typed in keeps its focus.
// bg (a background read, _appsCountSync): waits while someone types on a card, and repaints the two lists' switch too.
function _apRepaint(k,bg){
  if(bg){
    const c=S.communityTab,f=document.activeElement,el=document.getElementById(k+'-list');
    if(f&&el&&el.contains(f)&&/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)){clearTimeout(S._apSyncT);S._apSyncT=setTimeout(()=>_apRepaint(k,1),3000);return;}
    const w=document.querySelector('.apps-kinds');if(w)w.outerHTML=_appsKinds(c);
    if((c==='learning')!==(k==='la'))return;
  }
  const l=document.getElementById(k+'-list');if(!l)return;
  l.innerHTML=_appList(k);
  document.querySelectorAll(`[data-${k}-filter]`).forEach(b=>{const st=b.getAttribute(`data-${k}-filter`);b.innerHTML=`${_apPillLbl(k,st)}${_cnt(_appN(k,st))}`;});
  if(k==='ca')document.querySelectorAll('[data-ca-inv]').forEach(b=>{const st=b.getAttribute('data-ca-inv');b.innerHTML=`${t(CA_INV_ST[st].k)}${_cnt(_caInvN(st))}`;});
  if(k==='ca'){const tb=document.getElementById('ca-tb');if(tb)tb.outerHTML=_caToolbar(S._caFilter||'pending');} // Select all (N) and the bulk counts follow the search (bug hunt 2026-12-09)
}
function _caRpcErr(res){return !!(res&&res.error)||!res||!res.data;}
// Approving and rejecting ask first, and on the way let staff tag the rider (the owner, 2026-09-29).
// Approving offers every tag but the blacklist (it contradicts the approval), the Community tag
// ticked to start with but free to untick (the owner, 2026-09-29: "dont force the community tag
// selection ... pre select it but give the staff the choice to unselect it"), and can put the
// rider straight onto the Final list of a
// Saturday social ride. Rejecting offers every tag but Community, the blacklist included, and
// only for an account the applicant already has: a rejection makes none, so without one there is
// nothing to tag.
// The rides offered: Saturday social rides still live, today or later, the soonest first.
function _caRides(){return allSessions().filter(s=>_rideKind(s)==='saturday'&&_sessLive(s)&&!_sessPastDay(s)).sort(_sessOrder);}
// A tag the account holds already (a grant not yet started counts, a lapsed one does not), as the
// Accounts picker reads it: it shows ticked and cannot be picked.
function _caTagHeld(cid,tid){return !!cid&&_ctRowsFor(cid).some(ct=>ct.tag_id===tid&&!_tagLapsed(ct));}
function _caBooked(cid,sid){return !!cid&&(_qBySession().get(sid)||[]).some(e=>e.customerId===cid&&['waiting','active','waitlist'].includes(e.status));}
function _caApOpen(id,kind){
  const a=_caFind(id);if(!a||S._caWorking||(kind==='reinvite'?!_caReOk(a):a.status!=='pending'))return;
  if(kind!=='reinvite'&&!_apClmGate('ca',id,()=>_caApOpen(id,kind)))return;
  S._caAp={id,kind,tags:kind==='approve'?_caDefaultTags(a):[],ride:'',dropComm:true}; // the admins' default tags, and those a rule adds (2026-10-07)
  _caApRender();
}
function _caApprove(id){_caApOpen(id,'approve');}
function _caReject(id){_caApOpen(id,'reject');}
// Invite to ride (the owner, 2026-09-30: "doesn't give them the community tag automatically but
// gives the option to give tags with no pre selected tags, and opens the live saturday sessions and
// makes the staff choose a session and then generate a message that they have been invited to the
// saturday social ride"). The approval's dialog with no tag ticked, Community included, and a ride
// to pick with no "Not now": Invite waits for one. It approves without the Community tag (unless
// staff tick it), puts the rider on that ride's Final list, and writes the invitation.
function _caInvite(id){_caApOpen(id,'invite');}
// Invite again (the owner, 2026-10-23: "invited people to saturday social ride can be invited
// multiple times"): an invited rider, whatever came of the last ride (still to come, completed,
// didn't show), is invited to another one from their card. The Invite dialog, kind 'reinvite': no
// approval this time (the application is approved already), the rider goes on the picked ride's
// Final list on the bike staff choose, any tags picked are given, and the application then names
// the new ride, so its card, lists and invitation message follow it. The earlier ride's booking
// stays as it is.
function _caReOk(a){return !!a&&_caSt(a)==='invited'&&!!a.customer_id;}
function _caReinvite(id){_caApOpen(id,'reinvite');}
function _caApTag(tid){
  const st=S._caAp;if(!st)return;
  const i=st.tags.indexOf(tid);if(i>=0)st.tags.splice(i,1);else st.tags.push(tid);
  _caApRender();
}
function _caApRide(sid){if(!S._caAp)return;S._caAp.ride=sid||'';_caApRender();}
function _caApRg(g){if(!S._caAp)return;S._caAp.rg=g;_caApRender();}
// An invitation asks staff the bike to put the rider on (the owner, 2026-10-09: "ask the staff for
// what type of bike to assign to him"): the types the picked ride offers, Own only where it takes
// owners, Road Carbon only where it has it; none on a ride without bikes.
function _caApTypes(sess){return sess&&_needsBike(sess)?bikeTypeOpts(_ownOffered(sess),_noCarbon(sess)):[];}
function _caApTy(ty){if(!S._caAp)return;S._caAp.ty=ty;_caApRender();}
function _caApSet(k,v){if(S._caAp)S._caAp[k]=v;}
function _caApClose(){S._caAp=null;closeConfirm();}
function _caApRender(){
  const st=S._caAp,a=st&&_caFind(st.id),m=document.getElementById('confirm-modal');if(!a||!m)return;
  const rej=st.kind==='reject',re=st.kind==='reinvite',inv=st.kind==='invite'||re;
  const acct=_caAcct(a),cid=acct&&acct.id;
  const banned=!rej&&!!acct&&_isBlacklisted(acct.id); // the account carries the blacklist tag: say so, and Approve turns red
  const tags=_tagsShown().filter(tg=>tg.id!==(rej?TAG_COMMUNITY:TAG_BLACKLIST));
  const chips=tags.map(tg=>{
    const fixed=_caTagHeld(cid,tg.id),on=fixed||st.tags.includes(tg.id);
    return `<button type="button" class="am-pick${on?' on':''}" data-ca-tag="${esc(tg.id)}" aria-pressed="${on?'true':'false'}"${fixed?' disabled':` data-on-click="${_on("_caApTag",tg.id)}"`} data-cssv="${_cssv({'--tc':_tagColor(tg)})}" title="${esc(tg.name)}">${on?_tk()+' ':'+ '}${_tagFace(tg)}</button>`;
  }).join('');
  const tagSec=rej&&!acct?`<div class="ca-ap-none">${t('caRejNoAcct')}</div>`:`<div class="ca-ap-tags">${chips||`<span class="am-meta">${t('amNoTags')}</span>`}</div>`;
  // Blacklisting a Community member takes the Community tag away too, unless unticked, as the tag grant dialog does.
  const dropOpt=rej&&st.tags.includes(TAG_BLACKLIST)&&_hasTagNow(cid,TAG_COMMUNITY)?`<label class="tag-ban-opt"><input type="checkbox"${st.dropComm?' checked':''} data-on-change="${_on("_caApSet","dropComm",_P("checked"))}">${esc(t('tagBlacklistDropComm'))}</label>`:'';
  let rideSec='';
  if(!rej){
    const rides=_caRides();
    if(st.ride&&!rides.some(s=>s.id===st.ride&&!_caBooked(cid,s.id)))st.ride='';
    // Every available Saturday session is a choice on screen, with "Not now" first (the owner,
    // 2026-09-29: "give the staff the option to choose from the available saturday sessions"; it was
    // a select). A session names itself only when it has a title of its own: the label says
    // Saturday Social Ride already. One the account is booked on is shown, not pickable.
    const opt=s=>{
      const id=s?s.id:'',on=!!s&&_caBooked(cid,s.id),pick=st.ride===id;
      const face=s?`<b>${esc(dayLabel(s.day))} ${esc(shortDate(s.session_date||s.id))}${s.title?' · '+esc(s.title):''}</b><span class="ca-ap-rt">${_ltrH(esc(sessionTime(s)))}</span><span class="ca-ap-rl${on?'':spotsLeft(s.id)>0?'':' full'}">${esc(on?t('caRideOn'):spotsLeftLabel(spotsLeft(s.id)))}</span>`:`<b>${t('caRideNone')}</b>`;
      return `<button type="button" role="radio" class="ca-ap-ride${pick?' on':''}" data-ca-ride="${esc(id)}" aria-checked="${pick?'true':'false'}"${on?' disabled':` data-on-click="${_on("_caApRide",id)}"`}>${face}</button>`;};
    rideSec=`<div class="form-group ca-ap-sec"><label id="ca-ap-ride-l">${t('caRideLbl')}</label>
        ${rides.length?`<div class="ca-ap-rides" role="radiogroup" aria-labelledby="ca-ap-ride-l">${(inv?rides:[null,...rides]).map(opt).join('')}</div>`
          :`<div class="ca-ap-none">${t('caRideNoOpen')}</div>`}</div>`;
    const _rs=st.ride&&rides.find(s=>s.id===st.ride);
    if(_rs&&_hasRideGroups(_rs))rideSec+=_rgField(st.rg,'_caApRg',_rs);
    if(inv){
      const tys=_caApTypes(_rs);
      if(st.ty&&!tys.includes(st.ty))st.ty=''; // a ride switched to one without that type asks again
      if(tys.length)rideSec+=`<div class="form-group ca-ap-ty"><label>${t('bikeTypeLabel')} *</label><div class="ca-ap-tys">${tys.map(ty=>{const on=st.ty===ty;
        return`<button type="button" class="toggle-btn${on?' active':''}" aria-pressed="${on?'true':'false'}" data-ca-ty="${esc(ty)}" data-on-click="${_on("_caApTy",ty)}">${typeLabel(ty)}</button>`;}).join('')}</div></div>`;
    }
  }
  const comm=st.tags.includes(TAG_COMMUNITY)||_caTagHeld(cid,TAG_COMMUNITY); // the body says whether the tag comes with it
  const rival=_caApRival(st,cid); // the Community tag and the Petromin tag both on: said, and the button waits (2026-10-12)
  const body=rej?t('caRejectBody')
    :re?t('caReinviteBody').replace('{0}',a.name)
    :inv?(acct?t('caInviteBodyExisting').replace('{0}',acct.name||acct.email||''):t('caInviteBody'))
    :acct?t(comm?'caApproveBodyExisting':'caApproveBodyExistingNoComm').replace('{0}',acct.name||acct.email||''):t(comm?'caApproveBody':'caApproveBodyNoComm');
  const _rgRide=st.ride&&_sessDisp(st.ride);
  const wait=(inv&&(!st.ride||(_caApTypes(_rgRide).length>0&&!st.ty)))||(!rej&&!!_rgRide&&_hasRideGroups(_rgRide)&&!_rgFor(_rgRide,st.rg)); // Invite waits for a ride and its bike type; a Saturday ride for its group
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_backdropOnly",_EV,_EL,"_caApClose")}">
    <div class="confirm-box ca-ap-box" role="dialog" aria-modal="true" aria-labelledby="ca-ap-title" data-ca-kind="${esc(st.kind)}">
      <div class="chrome-dh10">
        <div class="chrome-dt" id="ca-ap-title">${esc(t(rej?'caRejectTitle':re?'caReinviteTitle':inv?'caInviteTitle':'caApproveTitle').replace('{0}',a.name))}</div>
        <button type="button" data-on-click="${_on("_caApClose")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button>
      </div>
      <div class="chrome-dbody">${esc(body)}${banned?_tagBanWarn():''}</div>
      <div class="form-group ca-ap-sec"><label>${t('amTagsTitle')}</label>${tagSec}</div>
      ${rival?`<div class="tag-ban-warn tag-rival-warn" role="alert"><span>${esc(t((st.tags.includes(TAG_VLAP)||_caTagHeld(cid,TAG_VLAP))?'tagOneOfTwoVl':'tagOneOfTwo'))}</span></div>`:''}
      ${dropOpt}
      ${rideSec}
      <div class="chrome-dact">
        <button type="button" class="btn-secondary" data-on-click="${_on("_caApClose")}">${t('cancelBtn')}</button>
        <button type="button" class="${rej||banned?'btn-red':'btn-primary'} chrome-mw100 ca-ap-go"${wait||rival?' disabled':''} data-on-click="${_on("_caApGo")}">${t(rej?'caRejectBtn':re?'caReinviteBtn':inv?'caInviteBtn':'caApproveBtn')}</button>
      </div>
    </div>
  </div>`;
}
// The approval would leave the account with the Community tag and the Petromin tag (picked here, or
// held already): never on a rejection, which gives no Community tag.
function _caApRival(st,cid){
  if(!st||st.kind==='reject')return false;
  const on=tid=>st.tags.includes(tid)||_caTagHeld(cid,tid);
  return on(TAG_COMMUNITY)&&(on(TAG_PETROMIN)||on(TAG_VLAP));
}
async function _caApGo(){
  const st=S._caAp,a=st&&_caFind(st.id);if(!a||S._caWorking||(st.kind==='reinvite'?!_caReOk(a):a.status!=='pending'))return;
  if(_caApRival(st,(_caAcct(a)||{}).id)){toast(t((st.tags.includes(TAG_VLAP)||_caTagHeld((_caAcct(a)||{}).id,TAG_VLAP))?'tagOneOfTwoVl':'tagOneOfTwo'),'error');return;}
  const pickTags=st.tags.slice(),rideId=st.ride,rg=st.rg,dropComm=st.dropComm!==false,inv=st.kind==='invite'||st.kind==='reinvite';
  if(inv&&!_caRides().some(s=>s.id===rideId))return; // an invitation is to a ride: the button waits for one
  const ty=inv?(st.ty||null):null;
  const tys=inv?_caApTypes(_sessGet(rideId)):[];
  if(tys.length&&!tys.includes(ty))return; // and for the bike staff put them on
  if(st.kind==='reject'){
    const acct=_caAcct(a); // found before the decision, the way the dialog found it
    _caApClose();
    if(!(await _caDecide(a,'rejected')))return;
    logAction(_lgw(()=>t('caRejectedToast').replace('{0}',a.name)));
    toast(t('caRejectedToast').replace('{0}',a.name));
    if(acct)try{await _caGiveTags(acct.id,a.name,pickTags,dropComm);}catch(e){toast((e&&e.message)||t('errServerError'),'error');}
    renderCommunity();
    _caMsgShow(a,'reject',{});
    return;
  }
  _caApClose();
  if(st.kind==='reinvite'){await _caReGo(a,pickTags,rideId,rg,ty);return;}
  // Community unticked: the server leaves the tag out (p_community, 20260929150000). A database
  // from before that takes the call without it and gives the tag, which comes off again below -
  // only when the account had no Community row at all, so an old grant of theirs is left alone.
  const comm=pickTags.includes(TAG_COMMUNITY),pre=_caAcct(a);
  const hadRow=!!pre&&(S.customerTags||[]).some(ct=>ct.customer_id===pre.id&&ct.tag_id===TAG_COMMUNITY);
  let strip=false;
  S._caWorking=true;
  const args={p_id:a.id,p_by:_opName()||null};if(!comm)args.p_community=false;
  let res;try{res=await sb.rpc('staff_community_approve',args);}catch(e){res={error:e};}
  if(!comm&&res&&res.error&&_rpcAbsent(res.error)){
    try{res=await sb.rpc('staff_community_approve',{p_id:a.id,p_by:_opName()||null});}catch(e){res={error:e};}
    strip=!hadRow;
  }
  S._caWorking=false;
  if(_caRpcErr(res)){toast(t('caErr'),'error');return;}
  const d=res.data;
  if(!d.ok){toast(t('caErrDecided'),'warning');_caLoad();return;}
  Object.assign(a,{status:'approved',decided_at:new Date().toISOString(),decided_by:_opName()||null,customer_id:d.customer_id,existing_account:!!d.existing,account_oauth:!!d.oauth});
  if(inv){
    // The ride goes on the application, so its card and its message remember it. A database
    // without the column (before 20260930140000) refuses it; the invitation goes on regardless.
    a.invited_session=rideId;
    let r;try{r=await sb.from('community_applications').update({invited_session:rideId}).eq('id',a.id);}catch(e){r={error:e};}
    if(r&&r.error&&!/invited_session/.test(String(r.error.message||'')))_writeErr(r,'application invite');
  }
  const done=_lgw(()=>t(inv?'caInvitedToast':'caApprovedToast').replace('{0}',a.name));
  logAction(done);
  toast(done,'success');
  // The tags and the ride come after the approval, on the account it landed on. Neither may keep
  // the welcome message from showing: a new account's password is handed back only this once.
  let booked=null;
  try{booked=await _caApExtras(a,d,pickTags.filter(tid=>tid!==TAG_BLACKLIST),rideId,comm,strip,rg,ty);}catch(e){toast((e&&e.message)||t('errServerError'),'error');booked=rideId?'failed':null;}
  // No place saved on the ride (2026-10-05): the message said one was all the same. An invitation is
  // to a ride, so without its booking there is no invitation to send, and the application stops
  // naming the ride (it stays approved, as the server has it); an approval goes out without the
  // ride. The refused booking has said why on the error bar. A password an approval has just made
  // is handed back only this once, so a failed invitation still shows it, in its own message.
  if(booked==='failed'){
    if(inv&&a.invited_session===rideId){
      a.invited_session=null;
      let r;try{r=await sb.from('community_applications').update({invited_session:null}).eq('id',a.id).eq('invited_session',rideId);}catch(e){r={error:e};}
      if(r&&r.error&&!/invited_session/.test(String(r.error.message||'')))_writeErr(r,'application invite');
    }
    renderCommunity();
    if(!inv)_caMsgShow(a,d.existing?'existing':'new',d);
    else if(d.password)_caMsgShow(a,'temp',d);
    return;
  }
  renderCommunity();
  _caMsgShow(a,inv?'invite':d.existing?'existing':'new',rideId?{...d,sid:rideId}:d); // the ride picked, invited or approved, goes in the message
}
// Invite again, once the dialog has a ride and a bike (_caReinvite). Nothing is approved: the
// Community tag, when ticked, is given here the way Add to Community gives it (a lapsed grant giving
// way), the other tags and the booking as an invitation's. Only a place saved on the ride moves the
// application to it, guarded on the ride this desk saw, and then the new invitation is shown.
async function _caReGo(a,pickTags,rideId,rg,ty){
  const cid=a.customer_id,old=a.invited_session;
  S._caWorking=true;
  // The application is claimed for the new ride first, guarded on the ride this desk saw, and only then booked
  // (bug hunt 2026-12-09): booked first, a guard lost to another desk's revoke left a place on the ride that
  // no application named. A booking refused puts the old ride back.
  let r;try{r=await sb.from('community_applications').update({invited_session:rideId}).eq('id',a.id).eq('status','approved').eq('invited_session',old).select('id');}catch(e){r={error:e};}
  if(_writeErr(r,'application invite')){S._caWorking=false;renderCommunity();return;}
  if(!_landed(r)){S._caWorking=false;toast(t('caErrDecided'),'warning');_caLoad();return;}
  let booked=null;
  try{
    if(pickTags.includes(TAG_COMMUNITY)&&!_caTagHeld(cid,TAG_COMMUNITY)){
      const lapsed=(S.customerTags||[]).some(ct=>ct.customer_id===cid&&ct.tag_id===TAG_COMMUNITY&&_tagLapsed(ct));
      const row={customer_id:cid,tag_id:TAG_COMMUNITY,added_by:_opName()||'staff',added_at:Date.now(),note:'Community application'};
      if(!((lapsed&&await _wr(sb.from('customer_tags').delete().eq('customer_id',cid).eq('tag_id',TAG_COMMUNITY),'application tags'))
        ||await _wr(sb.from('customer_tags').insert([row]),'application tags')))_ctMerge([row]);
    }
    booked=await _caApExtras(a,{customer_id:cid,existing:a.existing_account,oauth:a.account_oauth},pickTags.filter(tid=>tid!==TAG_BLACKLIST),rideId,false,false,rg,ty);
  }catch(e){toast((e&&e.message)||t('errServerError'),'error');booked='failed';}
  if(booked==='failed'){ // the refused booking has said why; the card keeps its ride
    if(rideId!==old){let u;try{u=await sb.from('community_applications').update({invited_session:old}).eq('id',a.id).eq('invited_session',rideId);}catch(e){u={error:e};}
      _writeErr(u,'application invite');}
    S._caWorking=false;renderCommunity();return;}
  S._caWorking=false;
  a.invited_session=rideId;
  const s=_sessGet(rideId),done=_lgw(()=>t('caReinvitedToast').replace('{0}',a.name));
  logAction(_lgw(()=>_lgwV(done)+(s?' · '+dayLabel(s.day)+' '+shortDate(s.session_date||s.id):'')));
  toast(done,'success');
  renderCommunity();
  _caMsgOpen(a.id,'invite'); // the invitation card's message, now naming the new ride
}
// Give an account the tags picked in the dialog: permanent grants, the row saveTagGrant writes, a
// lapsed grant of the same tag giving way first. Community is never given here (approval gives it).
async function _caGiveTags(cid,name,pickTags,dropComm){
  let tids=pickTags.filter(tid=>tid!==TAG_COMMUNITY&&!_caTagHeld(cid,tid)&&(S.tags||[]).some(tg=>tg.id===tid));
  // Petromin on a Community member (a rejection's tags): said and left out, never one insert the database refuses whole (2026-10-12)
  if(tids.some(tid=>_tagRivalHeld(cid,tid))){const _rt=tids.find(tid=>_tagRivalHeld(cid,tid));toast(t(_tagOneOfTwoKey(_rt,_tagRivalHeld(cid,_rt))),'error');tids=tids.filter(tid=>!_tagRivalHeld(cid,tid));}
  if(!tids.length)return;
  const _wasVip=_houseTier({id:cid});
  // VIP and VVIP through the on-the-house approval (the staff review, 2026-10-28, S07-community2-01; VVIP 2026-12-06);
  // refused or cancelled, the other tags still go.
  let vipRows=null;const vipDone=[];
  for(const vt of [TAG_VIP,TAG_VVIP,TAG_STAFF,TAG_BBG]){
    if(!tids.includes(vt))continue;
    const got=await _scYVipSet([cid],true,null,vt);
    if(got===null)tids=tids.filter(tid=>tid!==vt);
    else if(got!=='absent'){vipRows=[...(vipRows||[]),...(Array.isArray(got.rows)?got.rows:[])];vipDone.push(vt);tids=tids.filter(tid=>tid!==vt);}
  }
  const lapsed=tids.filter(tid=>(S.customerTags||[]).some(ct=>ct.customer_id===cid&&ct.tag_id===tid&&_tagLapsed(ct)));
  const rows=tids.map(tid=>({customer_id:cid,tag_id:tid,added_by:(_opName()||'staff').slice(0,60),added_at:Date.now()})); // who gave it: the operator, as the tag dialog writes
  const bad=tids.length&&((lapsed.length&&await _wr(sb.from('customer_tags').delete().eq('customer_id',cid).in('tag_id',lapsed),'application tags'))
    ||await _wr(sb.from('customer_tags').insert(rows),'application tags'));
  if(vipRows)_ctMerge(vipRows);
  if(bad){if(vipRows)await _vipChanged(cid,_wasVip);return;}
  _ctMerge(rows);
  if(vipRows||tids.some(_houseTid))await _vipChanged(cid,_wasVip);
  if(tids.includes(TAG_BLACKLIST)&&dropComm&&_hasTagNow(cid,TAG_COMMUNITY)
    &&!(await _wr(sb.from('customer_tags').delete().eq('customer_id',cid).eq('tag_id',TAG_COMMUNITY),'application tags')))
    S.customerTags=(S.customerTags||[]).filter(ct=>!(ct.customer_id===cid&&ct.tag_id===TAG_COMMUNITY));
  logAction(_lgw(()=>t('amTagsTitle')+': '+name+' · '+[...tids,...vipDone].map(tid=>((S.tags||[]).find(tg=>tg.id===tid)||{}).name||tid).join(', ')));
}
// Answers what came of the ride (2026-10-05): 'booked', 'dup' (on it already, so the place stands),
// 'failed' (no place saved: the message must not say there is one), or null with no ride picked.
async function _caApExtras(a,d,pickTags,rideId,comm=true,strip=false,rg=null,ty=null){
  const cid=d.customer_id;if(!cid)return rideId?'failed':null;
  // The approval gave the Community tag; this device learns it now rather than at the next sync.
  // (An old grant on file stays as it is: the server adds the tag with on conflict do nothing.)
  // A LAPSED grant stayed lapsed that way, so the approved rider was still no member (2026-10-07):
  // it gives way to a permanent one, as Add to Community does (_caInvTag).
  if(comm){
    const old=(S.customerTags||[]).find(ct=>ct.customer_id===cid&&ct.tag_id===TAG_COMMUNITY);
    const row={customer_id:cid,tag_id:TAG_COMMUNITY,added_by:_opName()||'staff',added_at:Date.now(),note:'Community application'};
    if(!old)_ctMerge([row]);
    else if(_tagLapsed(old)&&!(await _wr(sb.from('customer_tags').delete().eq('customer_id',cid).eq('tag_id',TAG_COMMUNITY),'application tags')
      ||await _wr(sb.from('customer_tags').insert([row]),'application tags')))_ctMerge([row]);
  }
  // Unticked, on a database that gave the tag anyway: take off the row that approval just added.
  if(strip&&!(await _wr(sb.from('customer_tags').delete().eq('customer_id',cid).eq('tag_id',TAG_COMMUNITY),'application tags')))
    S.customerTags=(S.customerTags||[]).filter(ct=>!(ct.customer_id===cid&&ct.tag_id===TAG_COMMUNITY));
  await _caGiveTags(cid,a.name,pickTags,false);
  const sess=rideId&&_sessGet(rideId);
  if(!sess)return rideId?'failed':null;
  // The account as the booking needs it: this device's copy when it has one, else what the
  // application said (a new account is made from exactly that).
  const c=(S.customers||[]).find(x=>x.id===cid)||{};
  const who={id:cid,name:c.name||d.name||a.name,email:c.email||d.email||a.email,phone:c.phone||d.phone||a.phone,
    height:c.height||a.height||null,type_preference:ty||c.type_preference||a.bike_type||'Any'};
  // A bike owner rides their own bike (2026-10-05): the account's Bike owner (type 'Own', which the
  // form's own-bike answer sets) or that answer itself books Own where the ride takes one, as the
  // Add rider dialog's own-bike box does. Left out, _commBook booked them as Any, a rental.
  // An invitation books the type staff picked in the dialog (ty), Own included; only an approval
  // falls back to the account's own answer.
  const own=(ty?ty==='Own':(who.type_preference==='Own'||a.own_bike===true))&&_needsBike(sess)&&_ownOffered(sess);
  if(_sgRefuse(sess,[{name:who.name,gender:c.gender||a.gender}]))return'failed'; // men only or women only (2026-10-27)
  const b=await _commBook(sess,[who],{rideGroup:rg,own});
  if(b.dup){toast(t('commAddDup'),'warning');return'dup';}
  if(!b.entries.length||_writeErr(b.res,'add rider'))return'failed';
  logAction(_lgw(()=>t('commAddBtn')+': '+who.name+' ('+t('commAddDestList')+' · '+dayLabel(sess.day)+' '+shortDate(sess.session_date||sess.id)+')'));
  toast(t('commAddedToast').replace('{0}',who.name));
  loadDataLight().then(()=>renderStaffQueue()).catch(()=>{}); // not awaited: the welcome message waits for nothing
  return'booked';
}
async function _caDecide(a,status){
  S._caWorking=true;
  let res;try{res=await sb.rpc('staff_community_decide',{p_id:a.id,p_status:status,p_by:_opName()||null});}catch(e){res={error:e};}
  S._caWorking=false;
  if(_caRpcErr(res)){toast(t('caErr'),'error');return false;}
  if(!res.data.ok){toast(t('caErrDecided'),'warning');_caLoad();return false;}
  Object.assign(a,{status,decided_at:status==='pending'?null:new Date().toISOString(),decided_by:status==='pending'?null:(_opName()||null)});
  return true;
}
// An approved application whose account has since been deleted: the link is cleared with the
// account, so the row promises a password for something that is not there any more.
function _caGone(a){return !!a&&a.status==='approved'&&!a.existing_account&&!a.customer_id;}
// After the ride, an invited rider is taken into the community or blacklisted (the owner,
// 2026-09-30: "add an option for the invited to ride applications to either add him to the
// community by tagging him with the community tag or blacklist them with the already created
// blacklist tag"). Buttons on the Invited card: Add to Community while they are not in it, Blacklist
// until they are (a member can still be blacklisted, which takes the Community tag off, as
// _caGiveTags does on an approval). The card then says which, with the tag's mark.
function _caInvTagBtns(a,acct){
  if(!acct||_isBlacklisted(acct.id))return'';
  const comm=_hasTagNow(acct.id,TAG_COMMUNITY);
  return `${comm?'':`<button type="button" class="btn-primary btn-sm ca-inv-comm" data-on-click="${_on("_caInvTag",a.id,"comm")}">${esc(t('caInvCommBtn'))}</button>`}<button type="button" class="btn-red btn-sm ca-inv-ban" data-on-click="${_on("_caInvTag",a.id,"ban")}">${esc(t('caInvBanBtn'))}</button>`;
}
function _caInvOut(acct){
  if(!acct)return'';
  const ban=_isBlacklisted(acct.id),tid=ban?TAG_BLACKLIST:_hasTagNow(acct.id,TAG_COMMUNITY)?TAG_COMMUNITY:null;
  const tg=tid&&(S.tags||[]).find(x=>x.id===tid);
  return tid?`<div class="ca-inv-out" data-out="${ban?'ban':'comm'}">${tg?_tagChip(tg):''}<span>${esc(t(ban?'caInvBanned':'caInvInComm'))}</span></div>`:'';
}
async function _caInvTag(id,which){
  const a=_caFind(id);if(!a||S._caWorking||_caSt(a)!=='invited'||!a.customer_id)return;
  const cid=a.customer_id,ban=which==='ban';
  if(ban?_isBlacklisted(cid):_hasTagNow(cid,TAG_COMMUNITY))return;
  if(!ban&&_tagRivalHeld(cid,TAG_COMMUNITY)){toast(t(_tagOneOfTwoKey(TAG_COMMUNITY,_tagRivalHeld(cid,TAG_COMMUNITY))),'error');return;} // Community or Petromin, never both (2026-10-12): the database refuses it with a bare error
  const ok=await askConfirm({title:t(ban?'caInvBanTitle':'caInvCommTitle').replace('{0}',a.name),body:esc(t(ban?'caInvBanBody':'caInvCommBody')),
    confirmLabel:t(ban?'caInvBanBtn':'caInvCommBtn'),confirmClass:ban?'btn-red':'btn-primary'});
  if(!ok)return;
  S._caWorking=true;
  try{
    if(ban)await _caGiveTags(cid,a.name,[TAG_BLACKLIST],true);
    else{
      const lapsed=(S.customerTags||[]).some(ct=>ct.customer_id===cid&&ct.tag_id===TAG_COMMUNITY&&_tagLapsed(ct));
      const row={customer_id:cid,tag_id:TAG_COMMUNITY,added_by:(_opName()||'staff').slice(0,60),added_at:Date.now(),note:'Community application'};
      const bad=(lapsed&&await _wr(sb.from('customer_tags').delete().eq('customer_id',cid).eq('tag_id',TAG_COMMUNITY),'application tags'))
        ||await _wr(sb.from('customer_tags').insert([row]),'application tags');
      if(!bad){_ctMerge([row]);logAction(_lgw(()=>t('caInvCommToast').replace('{0}',a.name)));}
    }
  }finally{S._caWorking=false;}
  if(ban?_isBlacklisted(cid):_hasTagNow(cid,TAG_COMMUNITY))toast(t(ban?'caInvBanToast':'caInvCommToast').replace('{0}',a.name),'success');
  renderCommunity();
}
// Revoke an invitation (the owner, 2026-10-04: "a feature that [re]vokes an invitation for an
// invited rider for saturday ride that removes him from the saturday ride he was registered for"),
// while the ride is still to come and they are not checked in. Their booking on it is cancelled as
// the desk's Cancel does it (the number gap closes, the longest waiting on the waitlist moves up),
// with the reason 'invite_revoked', and the application goes back to Pending, where staff invite
// them to another ride, approve it or reject it. The account and its tags stay as they are. Like
// the other decisions on an application it has no Undo: inviting again is the way back.
async function _caRevoke(id){
  const a=_caFind(id);if(!a||S._caWorking||_caSt(a)!=='invited'||_caInvSt(a)!=='invited')return;
  const sid=a.invited_session,s=_caInvSess(a),bk=_caInvBks(a)[0];
  const day=s?dayLabel(s.day)+' '+shortDate(s.session_date||s.id):bk?shortDate(bk.sessionDate):'';
  const ok=await askConfirm({title:t('caRevokeTitle').replace('{0}',a.name),body:esc(t('caRevokeBody').replace('{0}',a.name).replace('{1}',day)),confirmLabel:t('caRevokeBtn'),confirmClass:'btn-red'});
  if(!ok)return;
  // Read again after the question: a rider checked in (or an application decided) while it was open stays as it is.
  if(S._caWorking||a.invited_session!==sid||_caInvSt(a)!=='invited'){toast(t('errChangedElsewhere'),'warning');renderCommunity();return;}
  const live=_caInvBks(a).filter(e=>e.status==='waiting'||e.status==='waitlist');
  let done=false;
  S._caWorking=true;
  try{
    let cancelled=true;
    // A refused or overtaken cancel has said so; the invitation then stands.
    for(const e of live)if(!(await _staffCancelNow(e.id,{cancel_reason:'invite_revoked'},{noUndo:true}))){cancelled=false;break;}
    if(cancelled){
      // Guarded on what this desk saw: an application decided again elsewhere is left alone.
      const r=await sb.from('community_applications').update({status:'pending',invited_session:null,decided_at:null,decided_by:null})
        .eq('id',a.id).eq('status','approved').eq('invited_session',sid).select('id');
      if(!_writeErr(r,'revoke invitation')){
        if(_landed(r)){Object.assign(a,{status:'pending',invited_session:null,decided_at:null,decided_by:null});done=true;}
        else{toast(t('caErrDecided'),'warning');_caLoad();}
      }
    }
  }finally{S._caWorking=false;}
  if(done){
    const msg=_lgw(()=>t('caRevokedToast').replace('{0}',a.name));
    logAction(_lgw(()=>_lgwV(msg)+(day?' · '+day:'')));
    toast(msg,'success');
  }
  renderCommunity();
}
async function _caReopen(id){
  const a=_caFind(id);if(!a||S._caWorking||!(a.status==='rejected'||_caGone(a)))return;
  if(_caGone(a)){
    // staff_community_decide refuses every approved application ('decided'), so Back to pending on
    // one whose account is gone always said "already decided on another device" (2026-10-07). It
    // goes back the way Revoke does: a write guarded on what this desk saw, approved and accountless.
    const upd={status:'pending',decided_at:null,decided_by:null};if(a.invited_session)upd.invited_session=null;
    S._caWorking=true;
    let r;try{r=await sb.from('community_applications').update(upd).eq('id',a.id).eq('status','approved').is('customer_id',null).select('id');}catch(e){r={error:e};}
    S._caWorking=false;
    if(_writeErr(r,'application reopen'))return;
    if(!_landed(r)){toast(t('caErrDecided'),'warning');_caLoad();return;}
    Object.assign(a,upd);
  }else if(!(await _caDecide(a,'pending')))return;
  toast(t('caReopenedToast'));renderCommunity();
}
async function _caNewPwd(id){
  const a=_caFind(id);if(!a||a.status!=='approved'||a.existing_account||S._caWorking)return;
  const ok=await askConfirm({title:t('caNewPwdTitle'),body:esc(t('caNewPwdBody')),confirmLabel:t('caNewPwdBtn'),confirmClass:'btn-primary'});
  if(!ok)return;
  S._caWorking=true;
  let res;try{res=await sb.rpc('staff_community_new_password',{p_id:id});}catch(e){res={error:e};}
  S._caWorking=false;
  if(_caRpcErr(res)){toast(t('caErr'),'error');return;}
  if(!res.data.ok){
    // The server's own words, not "check the connection": a rider who has chosen their own
    // password, or an account that is not there any more, is neither a network fault nor a save.
    const gone=res.data.error==='not_new'||res.data.error==='missing';
    const msg=res.data.error==='chosen'?t('caErrChosen'):gone?t('caErrNoAccount'):t('caErr');
    toast(msg,(res.data.error==='chosen'||gone)?'warning':'error');
    if(gone){await _caLoad();renderCommunity();} // read again, the row redraws as what it is now: the local copy alone drew it as before (bug hunt 2026-11-11)
    return;
  }
  // An invited rider was never welcomed as a member: their new password goes in the account
  // message (the account editor's), not the community welcome.
  _caMsgShow(a,'temp',res.data); // the password message: a welcome carries no account details
}
// The welcome (or reply, or invitation) again, later: the details come from the account as it is now.
function _caMsgOpen(id,kind){
  const a=_caFind(id);if(!a)return;
  const c=(S.customers||[]).find(x=>x.id===a.customer_id)||{};
  _caMsgShow(a,kind,{name:c.name||a.name,email:c.email||a.email,phone:c.phone||a.phone,oauth:a.account_oauth,existing:a.existing_account,sid:a.invited_session});
}
