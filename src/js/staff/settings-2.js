// ── Ctrl K as a command bar (2026-11-06, ST06) ──
// Empty, the bar lists the last eight things opened from it on this device and the actions; typed, the sections and
// actions whose name matches come first, then what the search finds (volunteers and applications too). Each is offered
// only where the account may open its section, and an action only where it may also change it (the Owner preset reads).
const _N6T_REC='cq_gs_recent',_N6T_KIND_TAB={booking:'queue',acct:'community',bike:'inventory',item:'inventory',ws:'workshop',vol:'volunteers',ca:'community',la:'community',bdr:'badgereq',ven:'vendors',amb:'ambassadors',tag:'community',ttl:'community',tm:'team',sm:'messages',cat:'catalog',ord:'store',pay:'payments',lk:'lockers'};
// Every command says its keyboard shortcut (when this device has them on) and answers to its name in English and Arabic
// whatever the language on screen (s10, item 29).
const GS_AKA={dashboard:'لوحة القيادة',queue:'الحجوزات',satride:'جولة السبت',waitlist:'قائمة الانتظار',sessions:'الجلسات',lockers:'الخزائن',cashier:'المبيعات till',store:'المتجر',payments:'المدفوعات',custombikes:'الدراجات المخصّصة',merch:'المنتجات',care:'رعاية العملاء',
  inventory:'المخزون',workshop:'الورشة',community:'الأشخاص accounts',badgereq:'طلبات الأوسمة',ask:'اسأل',testimonials:'الشهادات',surveys:'الاستبيانات',results:'النتائج',market:'السوق',ambassadors:'السفراء',volunteers:'المتطوعون',vendors:'الموردون',website:'الموقع',
  catalog:'كتالوج الدراجات',messages:'الرسائل',analytics:'التحليلات',history:'السجل',team:'الفريق',settings:'الإعدادات',reports:'التقارير',safety:'ملاحظات السلامة',forgotpw:'نسيت كلمة المرور',chat:'الدردشة',next:'تسجيل دخول التالي',walkin:'زيارة مباشرة',scan:'مسح التذكرة',newsess:'جلسة جديدة',closeout:'إنهاء الليلة'};
function _gsAka(k,lk){return(GS_AKA[k]||'')+' '+((LANG.en||{})[lk]||'');}
// Ctrl K opens every sub-view too ("People › Applications", "Analytics › Ratings"): one per SUB_PATHS entry named here
// (a section's own page is its Go to), each only where this account may open it.
const GS_SUBS={queue:'petromin:ridersTitle collect:coTitle',satride:'requests:sr2Requests list:sr2List morning:sr2Morning after:sr2After',waitlist:'Hybrid:typeHybrid Mountain:typeMountain Road:typeRoad other:wlPageOther',sessions:'table:ssLayTable cal:calViewCal sum:shSummary',lockers:'reservations:lkViewRes units:lkViewUnits items:lkItems report:lkViewReport history:lkViewHist',
  store:'products:stoProducts stock:stoLowStock returns:stoReturns requests:stoRequests reviews:stoReviews codes:stoCodes cards:stoCards quotes:stoQuotes claims:stoClaims moves:stoVMoves suppliers:stoVSuppliers categories:spcVCats collections:spcVColls reports:spcVReports settings:spcVSettings',payments:'refunds:payOwed xp:payKXp settings:paySettings',history:'log:logsTitle audit:auTitle exceptions:exTitle till:tillTitle access:piiTitle incidents:incdTitle',
  inventory:'supplements:invSecSupplements equipment:invSecEquipment',
  community:'accounts:commTabAccounts applications:commTabApplications learning:appsLearn volapps:aprVolApps flagged:commTabFlagged tags:amTagsTitle badges:mrBadgesTitle titles:ttTab activities:acTab birthdays:commTabBirthdays mentors:mtsTitle wallets:cwTabWallets referrals:commTabReferrals activity:custTabActivity followups:afuTab atrisk:arTab companies:cochsTab nationalities:nnTab tidy:ansTab sugtags:sgtTab duplicates:commTabDuplicates',
  catalog:'categories:catViewCats fields:catViewFields',vendors:'requests:vndVReq venues:vndVVen tiers:vndVTier feedback:vndVFb',
  analytics:'week:anLastWeek highlights:anHighlights revenue:anRevenue ridership:anRidership operations:anOperations fleet:anFleetSection waited:a6WtT months:anNavMonths ratings:anRatingsNav customers:anNavCustomers growth:anNavGrowth leaderboard:commTabLeaderboard distances:anNavDistances community:anNavCommunity cx:anNavCx reports:anNavReports volunteers:tabVolunteers team:anNavTeam nights:ncsTitle sources:slkTitle',
  team:'rota:rtaTab parttimers:ptTab idbadges:ibgTab sportsdays:sdyTab',volunteers:'applications:zaTab roster:tabPeople sessions:zvTabSessions hours:zrTabHours activity:zvTabActivity settings:zvTabSettings',settings:'business:setTabBusiness pricing:setTabPricing places:setTabPlaces personal:pdrTab shown:setTabShown links:setTabLinks companies:cpyTab renewals:setTabRenewals errors:setTabErrors down:setTabDown',
  market:'needs:mkVNeeds held:mkVHeld reports:mkVReports sellers:mkVSellers stolen:mkVStolen shops:mkVShops ours:mkVOurs commission:mkVCom checks:mkVChecks settings:mkVSet cats:mkVCats'}; // the Marketplace: the first half's views (MK-S1), then the second half's (MK-S2)
// The views only some open, as their sections offer them: the admins' alone, History's money views by role, Analytics'
// volunteers with the Volunteers section.
function _gsSubOk(k,v){
  const a=isAdmin(),c=a||_viewOk('cashier'),x={'history.audit':a,'history.exceptions':c,'history.till':c,'history.access':a||S.staffRole==='owner','community.duplicates':a,'store.products':a,'payments.settings':a,'analytics.team':a,'analytics.nights':a,'analytics.sources':a,'analytics.volunteers':_deskTabOk('volunteers'),'community.volapps':_deskTabOk('volunteers'),'market.ours':!(S._mkCounts&&S._mkCounts.company_on===false),'market.stolen':!(S._mk&&S._mk.sn&&S._mk.sn.gone),
    // the views added to the palette in the UX round (2026-12-08), each where its section shows it
    'history.incidents':a,'settings.renewals':a,'settings.errors':a,'team.sportsdays':!!(S._sdy&&S._sdy.d&&S._sdy.d.see),'analytics.cx':a||_deskTabOk('care'),'sessions.sum':_ssBlk('figs'),'settings.personal':_pdrCan(),'settings.shown':_shwCan()}[k+'.'+v];
  return x!==false&&!!SUB_PATHS[k]&&_own(SUB_PATHS[k],v);
}
function _n6tCmds(){
  const out=[],okQ=_deskTabOk('queue'),edQ=okQ&&_editOk('queue'),act=(l,go,m,sc)=>out.push({k:'gsKindAction',l,m:m||'',go,sc,a:_gsAka(go[1])});
  if(edQ)act(t('dashCheckinNext'),['_n6tCmd','next'],'','N');
  if(edQ)act(String(t('addWalkin')).replace(/^\+\s*/,''),['_n6tCmd','walkin'],'','W');
  if(edQ)act(t('scanBtn'),['_n6tCmd','scan'],'','T');
  if(_deskTabOk('sessions')&&_editOk('sessions'))act(String(t('newSession')).replace(/^\+\s*/,''),['_n6tCmd','newsess']);
  if(edQ){const sid=_currentSessId(),s=sid&&sid!=='all'?_sessGet(sid):null;if(s&&String(s.session_date||s.id).slice(0,10)===todayStr()&&_coCount(sid))act(t('gsCmdCloseOut'),['_n6tCmd','closeout',sid],_evName(s));}
  [..._staffSections(),'reports','settings'].filter(_deskTabOk).forEach(k=>{ // Reports sits on the rail but outside _staffSections() (scripts/check-staff-sections.mjs)
    const nm=k==='settings'?t('tabSettings'):_sectionName(k),lk=k==='settings'?'tabSettings':SECTION_KEY[k],g=_n6uGoKey(k);
    const par=PPL_DESK.includes(k)?'community':_own(SEC_FOLD,k)?SEC_FOLD[k]:''; // a folded view says where it lives: "People › Chat", "Store › Merch"
    out.push({k:'gsKindGo',l:par?_sectionName(par)+' › '+nm:nm,go:['_n6tCmd','go',k],sc:g?'G '+g.toUpperCase():'',a:_gsAka(k,lk)});
    String(GS_SUBS[k]||'').split(' ').forEach(p=>{const[v,vk]=p.split(':');if(vk&&_gsSubOk(k,v))out.push({k:'gsKindGo',l:nm+' › '+t(vk),go:['_n6tCmd','sub',k,v],sub:1,a:_gsAka(k,lk)});});
  });
  out.push(..._bzgCmds()); // each business setting by its own name
  return out;
}
function _n6tCmd(key,arg,v){
  _gsClose();
  if(key==='biz'){_bzgGo(arg,v);return;}
  if(key==='go')setStaffTab(arg);
  else if(key==='sub'){_setSub(arg,SUB_PATHS[arg][v]);setStaffTab(arg);} // a sub-view: its state, then the section drawn on it
  else if(key==='next')_kbCheckInNext();
  else if(key==='walkin')_sr3kWalk(); // a Saturday ride open: its own walk-in (2026-12-13)
  else if(key==='scan')openScanModal();
  else if(key==='newsess'){if(S.staffTab!=='sessions')setStaffTab('sessions');const f=globalThis['_n6r'+'NsOpen'];if(typeof f==='function')f(todayStr());else{S.showAddSession=true;S.editSessionId=null;S._nsTplId=null;S.newSessDate=todayStr();renderSessions();}} // by name: the form's reset lives in the sessions part
  else if(key==='closeout'){S.queueView='bookings';_n6tToRide(arg);closeOutSession(arg);}
}
// A kept line is offered again only while this account may still open what it points at.
function _n6tGoOk(go){
  if(!Array.isArray(go))return false;
  if(go[0]==='_gsGo')return go[1]==='sess'?(_deskTabOk('sessions')||_deskTabOk('queue')):_deskTabOk(_N6T_KIND_TAB[go[1]]||'-');
  if(go[0]==='_n6tCmd'){const j=JSON.stringify(go);return _n6tCmds().some(c=>JSON.stringify(c.go)===j);}
  return false;
}
function _n6tRecent(){try{const v=JSON.parse(localStorage.getItem(_N6T_REC)||'[]');return Array.isArray(v)?v.filter(x=>x&&typeof x.l==='string'&&typeof x.k==='string'&&Array.isArray(x.go)):[];}catch(_){return[];}}
function _n6tRemember(i){
  const h=(S._gsLast||[])[i];if(!h||!Array.isArray(h.go))return;
  const j=JSON.stringify(h.go),list=_n6tRecent().filter(x=>JSON.stringify(x.go)!==j);
  list.unshift({k:h.k,l:h.l,m:h.m||'',go:h.go,sc:h.sc||''});
  try{localStorage.setItem(_N6T_REC,JSON.stringify(list.slice(0,8)));}catch(_){}
}
function _n6tIdle(){
  const rec=_n6tRecent().filter(x=>_n6tGoOk(x.go)).map((x,i)=>({...x,hd:i?'':'gsRecent'}));
  const cmds=_n6tCmds().filter(x=>!x.sub).map((x,i)=>({...x,hd:i?'':'gsCommands'})); // the sub-views come when typed for
  const r=[...rec,...cmds];return r.length?r:null;
}
// Volunteers (once the section has read them) and membership and learn-to-ride applications, for an account with those sections.
function _n6tMoreHits(raw,has,out){
  const V=S.vm;
  if(_deskTabOk('volunteers')&&V&&Array.isArray(V.rows))V.rows.filter(v=>v.status!=='removed').map(v=>({v,c:_custById(v.customer_id)||{}})).filter(({c})=>has(c.name)||has(c.email)||_phoneHit(c.phone,raw)).slice(0,3)
    .forEach(({v,c})=>out.push({k:'gsKindVolunteer',l:c.name||c.email||'',m:(v.tags||[]).join(', '),go:['_gsGo','vol',v.customer_id]}));
  if(_deskTabOk('community'))[['ca',S._caApps],['la',S._laApps]].forEach(([k,list])=>{
    if(!Array.isArray(list))return;
    list.filter(a=>has(a.name)||has(a.email)||has(a.learner_name)||_phoneHit(a.phone,raw)).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))).slice(0,3)
      .forEach(a=>out.push({k:k==='la'?'gsKindLearn':'gsKindApp',l:a.learner_name||a.name||a.email||'',m:a.created_at?shortDate(_ksaYmd(a.created_at)):'',go:['_gsGo',k,a.id]}));
  });
}
// The office's records (s10, item 29): badge requests, venues, ambassadors, tags, titles, team accounts, website messages,
// catalogue models, store orders, payments and locker rentals, from the lists this device already holds. A list not read yet
// is never read for this (each is a whole list): its section's Go to comes last instead, under "Look in".
function _gsOffHits(raw,has,out){
  const look=[],nm=id=>{const c=_custById(id);return c?c.name||c.email||'':'';},V=S._vendor,T=S._tm,L=S._lk;
  const K=[['badgereq','bdr',S._bdrRows,r=>[nm(r.customer_id),r.comment]],
    ['vendors','ven',V&&V.at?V.venues:null,v=>[v.name]],
    ['ambassadors','amb',S._amb&&S._amb.rows,a=>[a.name,a.code||'',a.phone,a.instagram]],
    ['community','tag',S.tags,x=>[x.name,t('amTagsTitle')]],['community','ttl',S.titles,x=>[x.name,t('ttTab')]],
    ['team','tm',T&&T.accts,a=>{const n=T.more&&T.more[a.user_id]&&T.more[a.user_id].name;return[n||a.email,n?a.email:'',a.email];}],
    ['messages','sm',S._sm&&S._sm.rows,m=>[m.name||m.email,m.topic||m.company,m.email,m.phone,m.message]],
    ['catalog','cat',S.cat&&S.cat.loaded?S.cat.models:null,m=>[m.name,m.brand]],
    ['store','ord',S._sto&&S._sto.orders,o=>['MM-'+o.no+' '+(o.name||''),o.phone]],
    ['payments','pay',S._pay&&S._pay.rows,p=>[p.description||p.ref,p.ref]],
    ['lockers','lk',L&&L.days?Object.values(L.days).flat():null,r=>[r.name||nm(r.customer_id),shortDate(r.day)]]];
  K.forEach(([sec,k,list,f])=>{
    if(!_deskTabOk(sec))return;
    if(!Array.isArray(list)){if(!look.includes(sec))look.push(sec);return;}
    list.map(x=>[x,f(x)]).filter(([,v])=>v.some(w=>has(w)||(/^\+?\d{7,}$/.test(String(w||''))&&_phoneHit(w,raw)))).slice(0,3)
      .forEach(([x,v])=>out.push({k:SECTION_KEY[sec],l:String(v[0]||'—'),m:String(v[1]||''),go:['_gsGo',k,x.id]}));
  });
  look.slice(0,6).forEach((k,i)=>out.push({k:'gsKindGo',l:_sectionName(k),go:['_n6tCmd','go',k],hd:i?'':'gsLookIn'}));
}
// The lists those results come from are read when the bar opens, once, as the bell reads the applications.
function _n6tGsWarm(){
  const re=()=>{const p=document.getElementById('gs-panel');if(p&&p.style.display==='block'&&S._gsQ)_gsPaint();};
  if(_deskTabOk('community')){
    if(!S._caApps&&!S._caBusy&&!S._caErr)Promise.resolve(_caLoad()).then(re,()=>{});
    if(!S._laApps&&!S._laBusy&&!S._laErr)Promise.resolve(_laLoad()).then(re,()=>{});
  }
  if(_deskTabOk('volunteers')&&!(S.vm&&S.vm.rows)){const f=globalThis['_vm'+'Load'];if(typeof f==='function')Promise.resolve(f()).then(re,()=>{});}
}
