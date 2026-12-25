// PP11: what needs staff today, at the top of People's overview.
function _n6qNeedsHtml(){
  const cs=_custLiveRows(S.customers),now=Date.now(),rows=[],day=864e5;
  cs.filter(c=>c.deletion_requested_at).map(c=>({c,left:30-Math.floor((now-Date.parse(c.deletion_requested_at))/day)})).sort((a,b)=>a.left-b.left).slice(0,4)
    .forEach(({c,left})=>rows.push(_pplRow(c.name||'—',t('n6qNeedDel'),t(left<0?'amDelOverN':'n6qDaysLeft').replace('{0}',String(Math.abs(left))),['_amGo','amDelReq'])));
  if(Array.isArray(S._caApps))_caPending().slice().sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))).slice(0,4)
    .forEach(a=>rows.push(_pplRow(String(a.name||a.email||'—'),t('commTabApplications'),t('n6qWaited').replace('{0}',String(Math.max(0,Math.floor((now-Date.parse(a.created_at||now))/day)))),['_pplGo','community','applications'])));
  if(Array.isArray(S._flags)){const byId=new Map(cs.map(c=>[String(c.id),c]));
    S._flags.filter(r=>r.status==='answered'&&r.answered_at&&now-Date.parse(r.answered_at)<3*day).slice(0,4)
      .forEach(r=>{const c=byId.get(String(r.customer_id))||{};rows.push(_pplRow(c.name||'—',t('n6qNeedFix'),_n6qAgo(r.answered_at),['_pplGo','community','flagged','answered']));});}
  _bdTodayOpen().slice(0,4).forEach(r=>rows.push(_pplRow(r.c.name||'—',t('n6qNeedBd'),t('bdToday'),['_pplGo','community','birthdays'])));
  // the follow-ups due or late that are this staffer's or nobody's (as the bell counts them), and how many are at risk
  // (people round, item 21: this is the one to-do list)
  if(_deskTabOk('community')){_fupNeed('due',3e5);const me=_prdMe(),d=todayStr();
    _fupDueRows().filter(r=>!r.assignee||String(r.assignee)===me).slice(0,4)
      .forEach(r=>rows.push(_pplRow(_fupWho(r),String(r.note||'').slice(0,60)||t('afuTab'),String(r.due_on)<d?t('afuLate').replace('{0}',shortDate(String(r.due_on))):t('afuDueToday'),['openAccountHistory',String(r.customer_id)])));
    const ar=_arRows().filter(x=>!x.hand).length;if(ar)rows.push(_pplRow(t('arTab'),t('pplNeedRisk'),String(ar),['_pplGo','community','atrisk']));}
  const off=cs.filter(c=>_sxOf(c)).length;
  if(off)rows.push(_pplRow(t('sxFilterBtn'),t('n6qNeedOff'),String(off),['_amGo','amSuspect']));
  return`<div class="form-section dash-card n6q-needs"><h2 class="form-title">${t('n6qNeeds')}${rows.length?` <span class="ah-n">${rows.length}</span>`:''}</h2>${rows.join('')||_emptyState(t('n6qNeedsNone'))}</div>`;
}

// PP12: the find box. Arrows move, Enter opens; a hit says the tags, the last ride and the wallet; a booking number
// (today's, or the roster's picked ride) or a scanned MMC- reference finds the booking.
function _n6qFindRes(){
  const q=String(S._pplQ||'').trim();
  if(q!==S._n6qLastQ){S._n6qLastQ=q;S._n6qFi=0;}
  if(!q){S._n6qHits=[];return'';}
  const hits=[],num=/^#?\d{1,4}$/.test(q)?q.replace('#',''):'',ref=_tcdBase(q).match(/^MMC-(?:(\d+)-)?([0-9a-zA-Z][0-9a-zA-Z-]{3,7})$/i);
  if(num||ref){
    const today=todayStr(),sid=S.sfSession||'';
    getQueue().filter(e=>e.status!=='removed'&&(ref?String(e.id).toLowerCase().startsWith(ref[2].toLowerCase()):String(e.queueNum)===num&&(String(e.sessionDate||'')===today||(!!sid&&e.sessionId===sid))))
      .slice(0,4).forEach(e=>hits.push({e,c:e.customerId?_custById(e.customerId):null}));
  }
  _pplAcctFind(_custLiveRows(S.customers),q,Math.max(0,8-hits.length)).forEach(c=>hits.push({c})); // best first (item 1)
  S._n6qHits=hits;
  const sel=Math.max(0,Math.min(S._n6qFi||0,hits.length-1));S._n6qFi=sel;
  return hits.length?`<div class="n6q-hits" role="listbox" aria-label="${esc(t('pplFind'))}">${hits.map((h,i)=>_n6qHitHtml(h,i,i===sel)).join('')}</div>`
    :`<div class="am-meta ppl-none">${esc(t('commNoMatch'))}</div>`;
}
function _n6qHitHtml(h,i,on){
  const c=h.c,e=h.e,tm=_tagsById();
  const tags=c?_ctRowsFor(c.id).filter(ct=>tm[ct.tag_id]&&_tagActive(ct)).slice(0,2).map(ct=>`<span class="n6q-tag" data-cssv="${_cssv({'--tc':_tagColor(tm[ct.tag_id])})}">${esc(tm[ct.tag_id].name)}</span>`).join(''):'';
  const st=c?_amStOf(c):null,bal=c&&_cwOk()?_cwBal(c.id):0;
  const extra=[st&&st.lastRide?`${t('acrColLastRide')}: ${shortDate(st.lastRide)}`:'',bal>0?`${t('cwTitle')}: ${_money(bal,{isolate:false})}`:''].filter(Boolean).map(x=>`<span class="am-meta">${esc(x)}</span>`).join('');
  const bk=e?`<span class="n6q-bk">#${esc(String(e.queueNum??''))} · ${esc(shortDate(String(e.sessionDate||'')))} · ${esc(e.name||'')}</span>`:'';
  const who=c?`<strong>${c.name?_pplHl(c.name,S._pplQ):'—'}</strong><span class="am-meta"><bdi>${_piiTxt('phone',c.phone,c.id)||_piiTxt('email',c.email,c.id)||''}</bdi></span>${_hasTagNow(c.id,TAG_COMMUNITY)?`<span class="ppl-mem">${esc(t('pplMember'))}</span>`:''}`:`<strong>${esc(e.name||'—')}</strong>`;
  return`<button type="button" id="n6q-hit-${i}" role="option" aria-selected="${on?'true':'false'}" class="ppl-hit${on?' n6q-on':''}" data-on-click="${_on("_n6qHitGo",i)}">${bk}${who}${tags}${extra}</button>`;
}
function _n6qHitGo(i){
  const h=(S._n6qHits||[])[i];if(!h)return;
  if(h.c&&!h.e){_pplPick(h.c.id);return;}
  S._pplQ='';const inp=document.getElementById('ppl-q');if(inp)inp.value='';_pplFind('');
  if(h.e)openCustomerProfile(h.e.id);
}
function _n6qFindKey(ev){
  const k=ev&&ev.key;
  if((k==='Enter'||k==='ArrowDown'||k==='ArrowUp')&&String(S._pplQ||'').trim()!==S._n6qLastQ){const r=document.getElementById('ppl-res');if(r)r.innerHTML=_pplFindRes();} // a key before the pause: the hits for what is typed now
  const n=(S._n6qHits||[]).length;
  if(k==='Escape'){if(S._pplQ){ev.preventDefault();S._pplQ='';const i=document.getElementById('ppl-q');if(i)i.value='';_pplFind('');}return;}
  if(!n)return;
  if(k==='ArrowDown'||k==='ArrowUp'){
    ev.preventDefault();S._n6qFi=((S._n6qFi||0)+(k==='ArrowDown'?1:n-1))%n;
    const r=document.getElementById('ppl-res');if(r)r.innerHTML=_pplFindRes();
    const inp=document.getElementById('ppl-q');if(inp)inp.setAttribute('aria-activedescendant','n6q-hit-'+S._n6qFi);
    const el=document.getElementById('n6q-hit-'+S._n6qFi);if(el&&el.scrollIntoView)el.scrollIntoView({block:'nearest'});
  }else if(k==='Enter'){ev.preventDefault();_n6qHitGo(S._n6qFi||0);}
}

// PP13: one dated list of everything about a person. Drawn on demand under the account window (_n6qTlHost); it reads
// what the device holds, and asks the server only for the wallet's lines.
const N6Q_TL_PAGE=40;
// The Timeline's kinds (item 28, 2026-12-17): each line is in one, and the chips over the list show one kind or all.
// A wallet line and a badge say their kind where they are added; an application, a message sent and the rider's own
// activity are under All only.
const TL_G={bk:'bk',in:'bk',bad:'bk',pay:'bk',note:'note',fup:'note',tag:'edit',flag:'edit'};
const TL_GS=[['bk','tlKBk'],['wal','cwTitle'],['bdg','mrBadgesTitle'],['note','tlKNote'],['edit','tlKEdit']];
function _tlKind(k){S._tlK=k||'';if(S._n6qTl)S._n6qTl.show=N6Q_TL_PAGE;
  document.querySelectorAll('#cust-modal [data-tl-k]').forEach(b=>{const on=b.dataset.tlK===S._tlK;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false');});
  _n6qTlPaint();}
function _tlKinds(){
  const cur=S._tlK||'',pill=(k,l)=>`<button type="button" class="filter-pill${cur===k?' active':''}" aria-pressed="${cur===k?'true':'false'}" data-tl-k="${k}" data-on-click="${_on('_tlKind',k)}">${esc(t(l))}</button>`;
  return`<div class="filter-row tl-kinds" role="group" aria-label="${esc(t('tlKLbl'))}">${pill('','filterAll')}${TL_GS.filter(([k])=>k!=='wal'||_cwOk()).map(([k,l])=>pill(k,l)).join('')}</div>`;
}
function _n6qTlHost(cid){
  const on=S._n6qTl&&S._n6qTl.cid===String(cid);
  if(on)setTimeout(()=>{if(S._n6qTl&&S._n6qTl.cid===String(cid))_n6qTlShow(cid,true);},0);
  return`<div class="n6q-sec">${t('n6qTl')}</div><div id="n6q-tl"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_n6qTlShow",String(cid))}">${t('n6qTlShow')}</button></div>`;
}
async function _n6qTlShow(cid,repaint){
  cid=String(cid);let T=S._n6qTl;
  if(!T||T.cid!==cid){T=S._n6qTl={cid,show:N6Q_TL_PAGE,wal:null,busy:false};repaint=false;}
  _n6qTlPaint();
  _n6qCtLoad();_scEnsure();
  // The wallet's lines are read again when the timeline is opened again half a minute on, at once after a wallet write
  // (_cwLoad(true) clears walAt), and a failed read is tried again: they were read once per account and never again
  // (full review 2026-12-22, app70-7).
  if(T.busy||!sb||!_cwOk()||(T.walAt&&Date.now()-T.walAt<(T.wal?3e4:8e3)))return;
  T.busy=true;T.walAt=Date.now();
  let r;try{r=await sb.rpc('staff_wallet',{p_customer:cid});}catch(e){r={error:e};}
  T.busy=false;if(r&&!r.error&&r.data&&Array.isArray(r.data.rows))T.wal=r.data.rows;
  if(S._n6qTl===T)_n6qTlPaint();
}
// How a booking was paid, in words as the report has it (full review 2026-12-22, app70-10: the stored code was printed).
function _n6qTlHow(e){const k={cash:'cashCash',card:'cashCard',bank:'cwTransfer',transfer:'vtColPaid',wallet:'cwTitle',online:'payOnline',split:'splitWord'}[e.pay_method];return k?t(k):'';}
function _n6qTlMore(){const T=S._n6qTl;if(!T)return;T.show+=N6Q_TL_PAGE;_n6qTlPaint();}
function _n6qTlItems(cid){
  const c=_custById(cid)||{},out=[],add=(at,kind,txt,sub,full,g)=>{const ms=typeof at==='number'?at:Date.parse(at||'');if(!isNaN(ms)&&ms>0)out.push({ms,kind,txt,sub:sub||'',full:full||'',g:g||TL_G[kind]||''});};
  const rows=(_ahByCust().get(cid)||[]).concat(_ahOlder.get(cid)||[]),seen=new Set();
  rows.forEach(e=>{
    if(seen.has(e.id))return;seen.add(e.id);
    const s=_sessGet(e.sessionId),what=`#${e.queueNum??''} · ${s?_evName(s):''} ${shortDate(String(e.sessionDate||''))}`.trim();
    add(e.registeredAt,'bk',t('n6qTlBooked'),what);
    if(e.checkedInAt)add(e.checkedInAt,'in',t('n6qTlIn'),what);
    if(e.checkedOutAt)add(e.checkedOutAt,'in',t('n6qTlOut'),what);
    if(e.noshowAt)add(e.noshowAt,'bad',t('statusNoshow'),what);
    if(e.cancelledAt)add(e.cancelledAt,'bad',t('statusCancelled'),what+(e.cancelledBy?' · '+t(e.cancelledBy==='customer'?'n6qByRider':'n6qByStaff'):''));
    if(e.paidAt&&e.paid)add(e.paidAt,'pay',t('paidLabel'),`${what} · ${_money(_bookingAmount(e),{isolate:false})}${_n6qTlHow(e)?' · '+_n6qTlHow(e):''}`);
    if(e.ratedAt)add(e.ratedAt,'in',t('n6qTlRated'),`${what} · ${e.ratingExp||e.ratingBike||''}/10`);
  });
  (S._n6qTl&&S._n6qTl.cid===cid&&S._n6qTl.wal||[]).forEach(x=>{const a=Number(x.amount)||0;add(x.created_at,'pay',t(CW_KIND[x.kind]||'cwKAdjust'),`${a>0?'+':'−'}${_money(Math.abs(a),{isolate:false})}${x.by_name?' · '+x.by_name:''}`,'','wal');});
  const tm=_tagsById(true);_ctRowsFor(cid).forEach(ct=>{const tg=tm[ct.tag_id];if(tg)add(Number(ct.added_at)||0,'tag',t('n6qTlTag'),tg.name+(ct.added_by?' · '+ct.added_by:''));});
  if(typeof _bdgHeld==='function')_bdgHeld(cid).forEach(x=>{const b=_bdgById(x.badge_id);if(b)add(x.awarded_at,'tag',t('n6qTlBadge'),_bdgName(b)+(x.awarded_by?' · '+x.awarded_by:''),'','bdg');});
  (S._caApps||[]).filter(a=>a&&String(a.customer_id||'')===cid).forEach(a=>add(a.created_at,'app',t('n6qTlApplied'),a.status||''));
  (S._laApps||[]).filter(a=>a&&String(a.customer_id||'')===cid).forEach(a=>add(a.created_at,'app',t('n6qTlLearn'),a.status||''));
  (Array.isArray(S._flags)?S._flags:[]).filter(r=>String(r.customer_id)===cid).forEach(r=>{
    const f=(Array.isArray(r.fields)?r.fields:[]).map(k=>{const x=FIX_FIELDS.find(y=>y.k===k);return x?t(x.key):k;}).join(', ');
    add(r.flagged_at,'flag',t('n6qTlFlag'),f);if(r.answered_at&&r.status==='answered')add(r.answered_at,'flag',t('n6qTlFixed'),f);});
  _scOf('customer',cid).forEach(n=>add(n.created_at,'note',t('n6qTlNote'),`${n.author_name||''}: ${String(n.body||'').slice(0,400)}`,String(n.body||''))); // the whole note searched (ui30, item 31)
  // follow-ups set on the account and done (ui30, item 31): the ones this device has read (the window reads its open ones)
  [..._fup().rows.values()].filter(r=>String(r.customer_id)===cid).forEach(r=>{
    add(r.created_at,'fup',t('tlFupSet'),`${_fupWhen(r)} · ${String(r.note||'').slice(0,200)}${r.created_by_name?' · '+r.created_by_name:''}`);
    if(r.done_at)add(r.done_at,'fup',t('tlFupDone'),String(r.note||'').slice(0,200));});
  (S._n6qCtAll&&S._n6qCtAll.get(cid)||[]).forEach(x=>add(x.at,'msg',x.by_hand?t('arContacted')+' · '+t(AR_HOW[x.channel]||'arHowCall'):t('n6qTlMsg'),[x.by_name||'',x.note||''].filter(Boolean).join(' · '),x.note||'')); // a Contacted from At risk names how
  if(S._ahAct&&S._ahAct.cid===cid)(S._ahAct.rows||[]).forEach(r=>add(r.at,'self',_cactLabel(r),r.origin||''));
  if(c.created_at)add(c.created_at,'app',t('n6qTlMade'),'');
  return out.sort((a,b)=>b.ms-a.ms);
}
function _n6qTlPaint(){
  const T=S._n6qTl,h=document.getElementById('n6q-tl');if(!T||!h)return;
  const qq=String(S._tlQ||'').trim().toLowerCase(),kk=S._tlK||'',all=_n6qTlItems(T.cid).filter(x=>(!kk||x.g===kk)&&(!qq||_sxHit([x.txt,x.sub,x.full],qq))),list=all.slice(0,T.show);
  const fmt=ms=>_fmtD(new Date(ms),{timeZone:KSA_TZ,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  let cur='',html='';
  list.forEach(x=>{const d=_ksaDayOf(x.ms);if(d!==cur){cur=d;html+=`<div class="lg-day">${esc(shortDate(d))}</div>`;}
    html+=`<div class="lg-row n6q-tl-row n6q-k-${x.kind}"><span class="lg-time">${esc(fmt(x.ms))}</span><span class="ca-text"><span class="ca-lbl">${esc(x.txt)}</span>${x.sub?`<span class="ca-det">${esc(x.sub)}</span>`:''}</span></div>`;});
  h.innerHTML=(html||`<div class="ah-empty">${t(qq||kk?'commNoMatch':'n6qTlNone')}</div>`)+(all.length>list.length?`<div class="ah-act-foot"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_n6qTlMore")}">${t('cactMore')}</button></div>`:'');
}

// ── The account window's Timeline tab (staff round ui30, item 31; the user, 2026-11-30: "do them all") ──
// One dated list of staff notes and what happened (bookings, check-ins, payments, tags, badges, follow-ups, the WhatsApp
// messages sent: _n6qTlItems), a search over all of it (the notes' whole text too), and a note written in place with
// @mentions. A mention names a staffer who can open People (staff_mention_list, migration 20261201160000); their own
// bell rings for it (_menBell), only while their account can open the section the note lives in. Read lazily: the list
// is drawn when the tab is opened (_tlFill), never for a window opened on another tab.
function _tlPane(c){
  const cid=String(c.id),a=S._ah;
  if(a&&a.tab==='tl')setTimeout(()=>{if(S._ah&&S._ah.custId===cid&&S._ah.tab==='tl')_tlFill(cid);},0);
  const men=!S._scNoMen&&!S._menOff;
  if(men)_menLoad('community');
  return`<div class="tl-pane">
    <div class="tl-new"><label for="tl-new" class="sc-lbl">${esc(t('scNewLbl'))}</label>
      <textarea id="tl-new" rows="2" maxlength="2000" placeholder="${esc(t(men?'tlNotePh':'scPh'))}" data-on-input="${_on('_tlInput',_EV,_EL)}" data-on-keydown="${_on('_tlKey',_EV,_EL)}">${esc(S._tlDraft&&S._tlDraft.cid===cid?S._tlDraft.v:'')}</textarea>
      <div id="tl-men" class="tl-men" hidden></div>
      <div class="tl-new-foot"><span class="tl-err" id="tl-err" role="alert"></span><button type="button" class="btn-sm btn-primary" data-on-click="${_on('_tlSave',cid)}">${esc(t('scAddBtn'))}</button></div></div>
    <div class="tl-srch">${_artIcon('search',13)}<input id="tl-q" type="search" class="search-input" autocomplete="off" value="${esc(S._tlQ||'')}" placeholder="${esc(t('tlSearchPh'))}" aria-label="${esc(t('tlSearchPh'))}" data-on-input="${_on('_tlSearch',_P('value'))}"></div>
    ${_tlKinds()}
    <div id="n6q-tl"><span class="am-meta">${esc(t('loadingLabel'))}</span></div></div>`;
}
function _tlFill(cid){cid=String(cid);_n6qTlShow(cid,!!(S._n6qTl&&S._n6qTl.cid===cid));}
function _tlSearch(v){S._tlQ=String(v||'');if(S._n6qTl)S._n6qTl.show=N6Q_TL_PAGE;_debRender('tlq',_n6qTlPaint);}
// The staff a note can mention: who can open the section, once every ten minutes. A database without the function
// offers nobody (the note is still written).
async function _menLoad(sec){
  const L=S._menL||(S._menL={}),o=L[sec];if(!sb||S._menOff||(o&&(o.busy||Date.now()-o.at<6e5)))return;
  L[sec]={at:Date.now(),busy:true,rows:o?o.rows:[]};
  let r;try{r=await sb.rpc('staff_mention_list',{p_section:sec});}catch(e){r={error:e};}
  if(r&&r.error){L[sec].busy=false;if(/PGRST202|42883/.test(String(r.error.code||'')))S._menOff=true;return;}
  L[sec]={at:Date.now(),busy:false,rows:(r&&Array.isArray(r.data)?r.data:[]).filter(x=>x&&x.user_id&&x.name)};
}
function _menRows(sec){return((S._menL||{})[sec]||{}).rows||[];}
// The word being typed after an @, and the staff whose name starts with it.
function _tlInput(ev,el){
  const cid=S._ah&&S._ah.custId;if(cid)S._tlDraft={cid,v:el.value};
  const box=document.getElementById('tl-men');if(!box)return;
  const pre=el.value.slice(0,el.selectionStart==null?el.value.length:el.selectionStart),m=pre.match(/(?:^|\s)@([^\s@]{0,30})$/);
  const hits=m?_menRows('community').filter(x=>String(x.name).toLowerCase().startsWith(m[1].toLowerCase())).slice(0,6):[];
  box.hidden=!hits.length;
  box.innerHTML=hits.map(x=>`<button type="button" class="btn-sm btn-secondary tl-men-b" data-on-click="${_on('_tlMention',String(x.user_id))}">@${esc(x.name)}</button>`).join('');
}
function _tlMention(uid){
  const el=document.getElementById('tl-new'),x=_menRows('community').find(y=>String(y.user_id)===String(uid));if(!el||!x)return;
  const at=el.selectionStart==null?el.value.length:el.selectionStart,pre=el.value.slice(0,at).replace(/@([^\s@]{0,30})$/,'@'+x.name+' ');
  el.value=pre+el.value.slice(at);el.focus();try{el.setSelectionRange(pre.length,pre.length);}catch(_){}
  const box=document.getElementById('tl-men');if(box){box.hidden=true;box.innerHTML='';}
  if(S._ah)S._tlDraft={cid:S._ah.custId,v:el.value};
}
function _tlKey(ev,el){
  if(ev.key==='Escape'){const box=document.getElementById('tl-men');if(box&&!box.hidden){ev.preventDefault();box.hidden=true;}return;}
  if(ev.key==='Enter'&&(ev.ctrlKey||ev.metaKey)){ev.preventDefault();if(S._ah)_tlSave(S._ah.custId);}
}
// The staff a note names: every "@Name" in it that is one of the people offered, longest names first.
function _menIn(body){
  // A name matched is taken out of the text, and a name ends where a letter or digit does not follow: "@Ali Hassan" also
  // named Ali, "@Sarah" Sara (bug hunt 2026-12-09, app65-2).
  const rows=_menRows('community').slice().sort((a,b)=>String(b.name).length-String(a.name).length),out=[];
  let rest=String(body||'');
  rows.forEach(x=>{
    const m='@'+String(x.name||'');if(m.length<2)return;let i=0,hit=false;
    while((i=rest.indexOf(m,i))>=0){
      if(/[\p{L}\p{N}]/u.test(rest.charAt(i+m.length))){i+=m.length;continue;}
      hit=true;rest=rest.slice(0,i)+' '.repeat(m.length)+rest.slice(i+m.length);i+=m.length;
    }
    if(hit&&!out.includes(String(x.user_id)))out.push(String(x.user_id));
  });
  return out.slice(0,20);
}
async function _tlSave(cid){
  cid=String(cid);const el=document.getElementById('tl-new'),err=document.getElementById('tl-err');
  const body=String((el&&el.value)||'').trim().slice(0,2000);if(!body){if(el)el.focus();return;}
  if(S._tlBusy)return;S._tlBusy=true;
  const res=await _scWrite('customer',cid,body,_menIn(body));
  S._tlBusy=false;
  const why=res&&res.error?(_scMissingErr(res.error)||/23514|kind_check/.test(String(res.error.code||'')+String(res.error.message||''))?t('dbPending'):_errMessage(res.error)):'';
  if(why){if(err)err.textContent=why;return;} // said on the note, not on a bar
  _scTake('customer',cid,body,res);S._tlDraft=null;if(el)el.value='';if(err)err.textContent='';
  _scRepaint();_n6qTlPaint();
}
// The bell of a mentioned staffer (NT_KINDS 'mention'): notes of the last 14 days that name this account, written by
// someone else, for the sections this account can open (a booking's: Bookings; a person's or an application's: People).
function _menBell(add){
  _scEnsure();
  const me=_scMe(),m=S._scMap;if(!me||!m)return;
  const since=new Date(Date.now()-14*864e5).toISOString(),items=[];
  m.forEach(l=>l.forEach(c=>{
    if(!Array.isArray(c.mentions)||!c.mentions.map(String).includes(me)||String(c.author_id||'')===me||String(c.created_at||'')<since)return;
    if(!_deskTabOk(c.kind==='booking'?'queue':'community'))return;
    const go=c.kind==='customer'?['openAccountHistory',String(c.target_id),false,'tl']:['_scOpen',c.kind,String(c.target_id)];
    items.push({id:String(c.id),txt:t('ntiMention').replace('{0}',c.author_name||t('scStaff')).replace('{1}',_scWhat(c.kind,c.target_id)||'—'),at:c.created_at,go});
  }));
  add('mention',items,'ntMention','green',['setStaffTab','community'],!!m);
}

// ── Suggestions in the account window, apart from what staff entered (ui30, item 32) ──
// Worked out on the page from what the device holds, never written until a staffer accepts: a likely duplicate
// account (the same mobile's last nine digits, or the same name and birth date; admins, as merging is theirs), the
// height from the rider's own latest booking where the account has none (with the size the size chart gives it), and
// a profession tag (Doctor, Lawyer, Banker, HR, Marketing) from a word in the profession, workplace or staff notes.
// Accept does it through the usual write; Dismiss asks a reason and keeps it in account_suggestion_dismissals
// (migration 20261201160000) so nobody is offered it again; before that table exists, on this device only.
const SG_PRO=[['tag_doctor',/\b(doctor|physician|surgeon|dentist|dr\.?|md)\b|طبيب|دكتور|جراح/i],['tag_lawyer',/\b(lawyer|attorney|advocate|legal counsel|solicitor)\b|محامي|محامية/i],
  ['tag_banker',/\b(bank|banker|banking)\b|بنك|مصرف/i],['tag_hr',/\b(hr|human resources|recruiter|talent acquisition)\b|موارد بشرية/i],['tag_marketing',/\b(marketing|marketer|brand manager)\b|تسويق/i]];
const SG_NOTE_SKIP=/\b(bank|wire)\s+transfers?\b|\btransfer(red|s)?\s+(by|via|through|to|from)\s+(the\s+)?bank\b|\bpaid\s+(by|via|through)\s+(the\s+)?bank\b|\b\d+(\.\d+)?\s*hrs?\b|تحويل\s*(بنكي|مصرفي)|حوال[ةه]\s*(بنكي[ةه]|مصرفي[ةه])|عبر\s+البنك/gi;
const SG_LS='cq_sg_dis';
function _sgKey(cid,kind,key){return cid+'|'+kind+'|'+key;}
function _sgDis(){return S._sgDis||(S._sgDis=new Set((()=>{try{return JSON.parse(localStorage.getItem(SG_LS)||'[]');}catch(_){return[];}})()));}
async function _sgLoad(cid){
  if(!sb||S._sgOff||S._sgGot===cid||S._sgBusy===cid)return;S._sgBusy=cid;
  let r;try{r=await sb.from('account_suggestion_dismissals').select('customer_id,kind,key').eq('customer_id',cid);}catch(e){r={error:e};}
  if(S._sgBusy===cid)S._sgBusy=null;
  if(!r||r.error){if(r&&/PGRST205|42P01/.test(String(r.error.code||'')))S._sgOff=true;return;}
  const D=_sgDis();(r.data||[]).forEach(x=>D.add(_sgKey(x.customer_id,x.kind,x.key)));S._sgGot=cid;
  if(S._ah&&S._ah.custId===cid){S._sgV=(S._sgV||0)+1;_ahRender(true);}
}
function _sgNorm(v){return String(v||'').trim().toLowerCase().replace(/\s+/g,' ');}
function _sgList(c){
  const cid=String(c.id),out=[],D=_sgDis(),put=(kind,key,txt,why,go)=>{if(!D.has(_sgKey(cid,kind,key)))out.push({kind,key:String(key),txt,why,go});};
  if(isAdmin()){
    const ph=_amPhKey(c.phone),nm=_sgNorm(c.name),bd=String(c.birth_date||'').slice(0,10);
    _custLiveRows(S.customers).forEach(o=>{
      if(!o||String(o.id)===cid||o.archived_at)return;
      const byPh=ph&&_amPhKey(o.phone)===ph,byNb=!byPh&&nm&&bd&&_sgNorm(o.name)===nm&&String(o.birth_date||'').slice(0,10)===bd;
      if(byPh||byNb)put('dup',o.id,t('sgDup').replace('{0}',o.name||o.email||String(o.id)),t(byPh?'sgWhyPhone':'sgWhyNameBorn'),['_sgDupGo',cid,String(o.id)]);
    });
  }
  if(_editOk('community')){
    if(!(Number(c.height)>0)){
      const own=(_ahByCust().get(cid)||[]).filter(e=>Number(e.height)>0&&_sgNorm(e.name)===_sgNorm(c.name)).sort((a,b)=>String(b.sessionDate||'').localeCompare(String(a.sessionDate||'')))[0];
      if(own){const h=Math.round(Number(own.height)),z=bikeFit(h,c.type_preference&&c.type_preference!=='Any'?c.type_preference:resolvedType(own));
        put('height',h,t('sgHeight').replace('{0}',String(h)).replace('{1}',z?sizeName(z):'—'),t('sgWhyBooking').replace('{0}',shortDate(String(own.sessionDate||''))),['_sgHeightGo',cid,h]);}
    }
    // A note's payment words are no profession: "paid by bank transfer" offered Banker, "1 hr late" HR (bug hunt 2026-12-09, app65-3).
    const notes=_scOf('customer',cid).map(n=>String(n.body||'').replace(SG_NOTE_SKIP,' '));
    const words=[c.profession,c.workplace,...notes].filter(x=>x&&String(x).trim()).join(' \n ');
    if(words)SG_PRO.forEach(([tid,re])=>{
      const tg=(S.tags||[]).find(x=>x.id===tid&&!_tagHidden(x)),m=tg&&!_hasTagNow(cid,tid)&&words.match(re);
      if(m)put('tag',tid,t('sgTag').replace('{0}',tg.name),t('sgWhyWord').replace('{0}',m[0].trim()),['_sgTagGo',cid,tid]);
    });
  }
  return out;
}
function _sgAhSec(c){
  const cid=String(c.id);_sgLoad(cid);
  const L=_sgList(c);if(!L.length)return'';
  const ask=S._sgAsk;
  return`<div class="bdg-strip-sec sg-sec" aria-labelledby="sg-h"><div class="bdg-strip-h" id="sg-h">${_artIcon('info',13)} ${esc(t('sgTitle'))}</div><ul class="sg-list">${L.map(x=>{
    const k=_sgKey(cid,x.kind,x.key),open=ask===k;
    return`<li class="sg-li" data-sg="${esc(x.kind)}"><div class="sg-main"><span class="sg-txt">${esc(x.txt)}</span><span class="am-meta sg-why">${esc(x.why)}</span><span class="sg-err" role="alert">${esc(S._sgErr&&S._sgErr.k===k?S._sgErr.m:'')}</span></div>
      ${open?`<div class="sg-dis"><input id="sg-why" type="text" maxlength="300" placeholder="${esc(t('sgReasonPh'))}" aria-label="${esc(t('sgReasonPh'))}" data-on-keydown="${_on('_sgWhyKey',_EV,cid,x.kind,x.key)}"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_sgDismiss',cid,x.kind,x.key)}">${esc(t('sgDismiss'))}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_sgAskOff')}">${esc(t('cancelBtn'))}</button></div>`
        :`<div class="sg-acts"><button type="button" class="btn-sm btn-primary" data-on-click="${_on(...x.go)}">${esc(t('sgAccept'))}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_sgAskOn',k)}">${esc(t('sgDismiss'))}</button></div>`}</li>`;}).join('')}</ul></div>`;
}
function _sgAskOn(k){S._sgAsk=k;S._sgV=(S._sgV||0)+1;_ahRender(true);setTimeout(()=>{const i=document.getElementById('sg-why');if(i)i.focus();},0);}
function _sgAskOff(){S._sgAsk=null;S._sgV=(S._sgV||0)+1;_ahRender(true);}
function _sgWhyKey(ev,cid,kind,key){if(ev.key==='Enter'){ev.preventDefault();_sgDismiss(cid,kind,key);}else if(ev.key==='Escape'){ev.preventDefault();_sgAskOff();}}
async function _sgDismiss(cid,kind,key){
  const i=document.getElementById('sg-why'),reason=String((i&&i.value)||'').trim().slice(0,300),k=_sgKey(cid,kind,key);
  if(!reason){if(i)i.focus();return;}
  if(!S._sgOff&&sb){
    let r;try{r=await sb.from('account_suggestion_dismissals').insert({customer_id:cid,kind,key:String(key),reason});}catch(e){r={error:e};}
    if(r&&r.error&&/PGRST205|42P01/.test(String(r.error.code||'')))S._sgOff=true;
    else if(!(r&&r.error&&String(r.error.code||'')==='23505')){S._wrRow=m=>{S._sgErr={k,m};};if(_writeErr(r,'dismiss suggestion')){_ahRender(true);return;}} // said on the suggestion, never on a bar; 23505: dismissed already
  }
  const D=_sgDis();D.add(k);if(S._sgOff){try{localStorage.setItem(SG_LS,JSON.stringify([...D].slice(-500)));}catch(_){}}
  logAction(`${t('sgDismissed')}: ${(_custById(cid)||{}).name||cid} · ${reason}`);
  S._sgAsk=null;S._sgErr=null;S._sgV=(S._sgV||0)+1;_ahRender(true);
}
function _sgDupGo(cid,oid){closeCustomerProfile();S._mgA=String(cid);S._mgB=String(oid);S._mgQa='';_pplGo('community','duplicates');}
// A field open in place on the same account stays open with what was typed (full review 2026-12-22, app70-8): the
// write borrows its state (_ieWrite), and clearing it closed the box and dropped the text.
async function _sgHeightGo(cid,h){
  cid=String(cid);const had=S._ie&&S._ie.cid===cid?S._ie:null,was=had?had.err:'';
  if(had)had.err='';
  const ok=await _ieWrite(cid,'height',Number(h));
  if(!ok&&S._ie)S._sgErr={k:_sgKey(cid,'height',h),m:S._ie.err};
  const keep=had&&S._ie===had,inp=keep?document.getElementById('ie-in'):null,txt=inp?inp.value:null,foc=!!inp&&document.activeElement===inp;
  if(keep)had.err=was;else S._ie=null;
  S._sgV=(S._sgV||0)+1;_ahRender(true);
  if(txt!=null){const i=document.getElementById('ie-in');if(i){i.value=txt;if(foc)try{i.focus();}catch(_){}}}
}
async function _sgTagGo(cid,tid){await toggleCustTag(String(cid),tid);S._sgV=(S._sgV||0)+1;_ahRender(true);}

// ── One field edited in place in the account window (ui30): the name, mobile and nationality, and a note ──
// Click (or Enter on) the value, type, Enter saves, Esc puts it back. It writes as the account editor writes the same
// field (the customers row, the rider's own live bookings carrying the new name or mobile, the log) and a refusal is
// said on the field itself, never on a bar. People's edit right, as the editor's Save.
const IE_F={name:'nameLabel',phone:'ieMobile',nationality:'nationalityLabel'};
function _ieOk(){return _editOk('community');}
function _ieCell(c,f,shown){
  const cid=String(c.id),E=S._ie,on=E&&E.cid===cid&&E.f===f;
  if(!_ieOk())return shown;
  if(!on)return`<button type="button" class="ie-val" data-ie="${f}" data-on-click="${_on('_ieOpen',cid,f)}"><span class="sr-only">${esc(t('ieEdit').replace('{0}',t(IE_F[f]||'n6pNoteAdd')))}: </span><span>${shown||`<span class="am-meta">${esc(t('caNoAnswer'))}</span>`}</span>${_artIcon('pencil',12)}</button>`;
  const v=f==='phone'?String(c.phone||''):f==='nationality'?String(c.nationality||''):f==='name'?String(c.name||''):'';
  const k=`data-on-keydown="${_on('_ieKey',_EV)}"`,lbl=esc(t(IE_F[f]||'n6pNoteAdd'));
  const inp=f==='nationality'?`<select id="ie-in" class="ie-in" aria-label="${lbl}" ${k}><option value="">${esc(t('selectNationalityOpt'))}</option>${nationalityOpts(v)}</select>`
    :f==='note'?`<textarea id="ie-in" class="ie-in" rows="2" maxlength="2000" aria-label="${lbl}" placeholder="${esc(t('scPh'))}" ${k}></textarea>`
    :`<input id="ie-in" class="ie-in" type="${f==='phone'?'tel':'text'}" dir="${f==='phone'?'ltr':'auto'}" maxlength="${f==='phone'?20:80}" value="${esc(v)}" aria-label="${lbl}" ${k}>`;
  return`<span class="ie-box">${inp}<span class="ie-foot"><span class="ie-err" role="alert">${esc(E.err||'')}</span><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ieCancel')}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-sm btn-primary"${E.busy?' disabled':''} data-on-click="${_on('_ieSave')}">${esc(t('saveBtn'))}</button></span></span>`;
}
function _ieFocus(){setTimeout(()=>{const i=document.getElementById('ie-in');if(i){try{i.focus();if(i.select&&i.tagName==='INPUT')i.select();}catch(_){}}},0);}
function _ieOpen(cid,f){if(!_ieOk())return;S._ie={cid:String(cid),f,err:'',busy:false};S._sgV=(S._sgV||0)+1;_ahRender(true);_ieFocus();}
function _ieCancel(){const f=S._ie&&S._ie.f;S._ie=null;S._sgV=(S._sgV||0)+1;_ahRender(true);setTimeout(()=>{const b=document.querySelector(`#cust-modal .ie-val[data-ie="${f}"]`);if(b)b.focus();},0);}
function _ieKey(ev){
  if(ev.key==='Escape'){ev.preventDefault();_ieCancel();return;}
  if(ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing){ev.preventDefault();_ieSave();}
}
function _ieFail(m){if(S._ie){S._ie.err=m;S._ie.busy=false;}S._sgV=(S._sgV||0)+1;_ahRender(true);_ieFocus();return false;}
// The write itself, shared with the height suggestion: true when the server took it.
async function _ieWrite(cid,f,v){
  const c=_custById(cid);if(!c||!sb)return false;
  if(!S._ie||S._ie.cid!==cid)S._ie={cid,f,err:'',busy:true};
  if(f==='phone'&&v&&v!==String(c.phone||'')){
    let dup=null;try{dup=await sb.from('customers').select('id').eq('phone',v).neq('id',cid).limit(1);}catch(_){}
    if(dup&&Array.isArray(dup.data)&&dup.data.length&&!(await _cfPhShareOk(v))){S._ie.err=t('errPhoneExists');return false;}
  }
  let r;try{r=await sb.from('customers').update({[f]:v}).eq('id',cid).select('id');}catch(e){r={error:e};}
  if(r&&r.error&&r.error.code==='23505'){S._ie.err=t('errPhoneExists');return false;}
  S._wrRow=m=>{if(S._ie)S._ie.err=m;};if(_writeErr(r||{error:{message:'failed'}},'inline edit'))return false; // said on the field, never on a bar
  if(Array.isArray(r.data)&&!r.data.length){S._ie.err=t('ieRefused');return false;} // the row policy said no
  const was=String(c.name||'');
  // the rider's own live bookings take a new name or mobile, matched by the name they were booked under (as the editor)
  if((f==='name'||f==='phone')&&was)await _wr(sb.from('queue_entries').update(f==='name'?{name:v}:{phone:v}).eq('customer_id',cid).eq('name',was).in('status',['waiting','waitlist','active']),'update bookings');
  if(f==='name'||f==='phone')getQueue().forEach(e=>{if(String(e.customerId)===cid&&e.name===was&&['waiting','waitlist','active'].includes(e.status))e[f]=v;});
  c[f]=v;if(S._ah&&S._ah.custId===cid&&f==='name')S._ah.name=v;if(S._ah&&S._ah.custId===cid&&f==='phone')S._ah.phone=v;
  logAction(`${t('naEditTitle')}: ${f==='name'?was+' → '+v:(c.name||'')} · ${t(f==='height'?'heightLabel':IE_F[f])}`);
  return true;
}
async function _ieSave(){
  const E=S._ie;if(!E||E.busy)return;
  const i=document.getElementById('ie-in'),raw=String((i&&i.value)||'').trim(),cid=E.cid;
  let v=raw;
  if(E.f==='note'){
    if(!raw)return _ieFail(t('ieEmpty'));
    E.busy=true;const res=await _scWrite('customer',cid,raw.slice(0,2000),null);E.busy=false;
    if(res&&res.error)return _ieFail(_scMissingErr(res.error)?t('dbPending'):_errMessage(res.error));
    _scTake('customer',cid,raw,res);S._ie=null;_scRepaint();return true;
  }
  if(E.f==='name'){v=raw.replace(/\s+/g,' ');if(v.length<2)return _ieFail(t('ieEmpty'));
    // The name rule the account editor keeps (letters and spaces, no dashes, no one-letter parts): the server lets staff
    // past it, so a name saved here kept "Al-Harbi 2" (bug hunt 2026-12-09, app65-1). An unchanged name is not checked.
    const was=(_custById(cid)||{}).name;
    if(v!==String(was||'')){if(!_nameCharsOk(v))return _ieFail(t('errNameChars'));if(!_namePartsOk(v))return _ieFail(t('errNameShort'));}}
  if(E.f==='phone'){v=_normPhone(raw,'+966');if(String(v).replace(/\D/g,'').length<9)return _ieFail(t('errPhoneRequired'));}
  if(E.f==='nationality')v=raw||null;
  const c=_custById(cid);if(c&&String(c[E.f]??'')===String(v??'')){_ieCancel();return true;}
  E.busy=true;E.err='';
  const ok=await _ieWrite(cid,E.f,v);
  if(!ok)return _ieFail(S._ie?S._ie.err:t('errConnection'));
  S._ie=null;S._sgV=(S._sgV||0)+1;_ahRender(true);
  if(S.view==='staff'&&S.staffTab==='community')renderCommunity();
  return true;
}

// ── People > At risk (ui30, item 33; people round 2026-12-17, items 5, 24 and 26) ──
// Regulars, three rides or more in their whole record (the server's staff_customer_stats laid over the device's count:
// _amStOf, which the Summary's stages read too, so the two agree), with nothing booked, whose time since their last ride
// is well above their own usual gap (twice it, and at least 21 days) or who have not ridden in 60 days. The usual gap is
// the middle gap between the ride days this device holds when it holds three or more, else the record's average gap.
// A to-do list grouped by how many days overdue (AR_GROUPS). Contacted (a call, in person, a WhatsApp written by hand)
// clears the rider for AR_CLEAR_DAYS, or until they ride again: a customer_contacts row with by_hand (migration
// 20261217130000), which the account's timeline reads (_n6qTlItems). Without that column the button is not offered.
const AR_CLEAR_DAYS=30,AR_GROUPS=[[14,'arG1'],[60,'arG2'],[Infinity,'arG3']];
const AR_HOW={call:'arHowCall',in_person:'arHowPerson',whatsapp:'arHowWa'};
let _arMemo=null;
// The newest Contacted on the account since its last ride and within AR_CLEAR_DAYS, or null.
function _arHandOf(cid,last){
  const l=S._n6qCtAll&&S._n6qCtAll.get(String(cid));if(!l)return null;
  const from=Math.max(Date.now()-AR_CLEAR_DAYS*864e5,Date.parse(String(last||'').slice(0,10)+'T23:59:59+03:00')||0);
  let best=null;l.forEach(x=>{const at=Date.parse(x.at||'')||0;if(x.by_hand&&at>=from&&(!best||at>Date.parse(best.at)))best=x;});
  return best;
}
function _arRows(){
  const q=S.queue,n=q?q.length:0,d=todayStr(),cs=S.customers,cn=cs?cs.length:0,v=S._n6pCsV||0,ct=S._n6qCtSig||'';
  // a minute at most: a booking's status changes in place, which none of these keys sees (full review 2026-12-22, app70-6)
  if(_arMemo&&_arMemo.q===q&&_arMemo.n===n&&_arMemo.d===d&&_arMemo.cn===cn&&_arMemo.v===v&&_arMemo.ct===ct&&Date.now()-_arMemo.at<6e4)return _arMemo.rows;
  const today=Date.parse(d+'T12:00:00Z'),day=s=>Date.parse(String(s).slice(0,10)+'T12:00:00Z'),by=_ahByCust(),rows=[];
  (cs||[]).forEach(c=>{
    if(!c||c.merged_into||c.archived_at)return;
    const cid=String(c.id),st=_amStOf(c);
    if(st.rides<3||!st.lastRide)return;
    const list=by.get(cid)||[];
    if(st.upcoming||list.some(_ahIsAhead))return; // booked again (or on a bike now)
    const ds=[...new Set(list.filter(e=>e.status==='done').map(e=>String(e.sessionDate||'').slice(0,10)).filter(x=>/^\d{4}-\d\d-\d\d$/.test(x)&&x<=d))].sort();
    let usual=0;
    if(ds.length>=3){
      const gaps=[];for(let i=1;i<ds.length;i++)gaps.push(Math.round((day(ds[i])-day(ds[i-1]))/864e5));
      gaps.sort((a,b)=>a-b);
      usual=gaps.length%2?gaps[(gaps.length-1)/2]:Math.round((gaps[gaps.length/2-1]+gaps[gaps.length/2])/2);
    }else{const srv=_n6pCsOf(cid),f=String((srv&&srv.f)||st.firstRide||'').slice(0,10);if(f&&f<st.lastRide)usual=Math.round((day(st.lastRide)-day(f))/864e5/Math.max(1,st.rides-1));}
    const last=String(st.lastRide).slice(0,10),since=Math.round((today-day(last))/864e5);
    const due=usual>0?Math.min(60,Math.max(2*usual,21)):60;
    if(since<due)return;
    const over=since-due;
    rows.push({c,cid,rides:st.rides,usual,since,last,over,g:AR_GROUPS.findIndex(x=>over<=x[0]),why:since>=60?'quiet':'gap',score:since/Math.max(usual,1),member:_hasTagNow(cid,TAG_COMMUNITY),hand:_arHandOf(cid,last)});
  });
  rows.sort((a,b)=>a.g-b.g||b.score-a.score||b.since-a.since);
  _arMemo={q,n,d,cn,v,ct,rows,at:Date.now()};return rows;
}
function _arCount(){return _deskTabOk('community')?_arRows().filter(x=>!x.hand).length:0;}
function _arMore(){_capMore('ar',300);renderCommunity();}
function _arView(k){S._arV=k;_pbS('ar').sel=new Set();renderCommunity();}
function _arHandTxt(h){return[t('arContacted'),t(AR_HOW[h.channel]||'arHowCall'),h.by_name||'',shortDate(_ksaDayOf(h.at))].filter(Boolean).join(' · ');}
function _arList(){
  _fupNeed('open',6e4);_n6qCtLoad();
  if(!S.dataLoaded)return skeletonList();
  const all=_arRows(),done=all.filter(x=>x.hand),todo=all.filter(x=>!x.hand),v=S._arV==='done'?'done':'todo',L=v==='done'?done:todo,ed=_editOk('community'),o=_fup(),hand=ed&&!S._arHandOff;
  const pill=(k,l,n)=>`<button type="button" class="filter-pill${v===k?' active':''}" aria-pressed="${v===k?'true':'false'}" data-on-click="${_on('_arView',k)}">${esc(l)}${_cnt(n)}</button>`;
  const head=`<div class="filter-row ar-pills">${pill('todo',t('arToDo'),todo.length)}${S._arHandOff?'':pill('done',t('arContactedV'),done.length)}${_pbBar('ar',L.map(x=>x.cid),'_arCsv')}</div>`;
  if(!L.length)return head+_emptyState(esc(t(v==='done'?'arNoneDone':'arNone')),{icon:'people'});
  const fu=new Map();_fupOpenRows().forEach(r=>{const k=String(r.customer_id);if(!fu.has(k))fu.set(k,r);});
  const P=_pbS('ar'),page=L.slice(0,_capN('ar',300)),groups=[];
  page.forEach(x=>{const g=v==='done'?-1:x.g,last=groups[groups.length-1];if(last&&last.g===g)last.l.push(x);else groups.push({g,l:[x]});});
  const row=x=>{
    const f=fu.get(x.cid);
    const act=x.hand?`<span class="am-meta ar-done">${_artIcon('check',12)} ${esc(_arHandTxt(x.hand))}</span>`
      :`${hand?`<button type="button" class="btn-sm btn-primary ar-hand" data-on-click="${_on('_arHandOpen',x.cid)}" aria-label="${esc(t('arContacted')+' · '+(x.c.name||''))}">${esc(t('arContacted'))}</button>`:''}${f?`<span class="am-meta">${_artIcon('clock',12)} ${esc(_fupWhen(f))}</span>`:o.miss||!ed?'':`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_fupOpen',x.cid)}" aria-label="${esc(t('arAddFup')+' · '+(x.c.name||''))}">${esc(t('arAddFup'))}</button>`}`;
    return`<tr data-cust="${esc(x.cid)}"><td>${P.on?_pbBox('ar',x.cid,x.c.name):''}<button type="button" class="ar-who" data-on-click="${_on('openAccountHistory',x.cid)}">${esc(x.c.name||x.c.email||'—')}</button>${x.member?` <span class="ppl-mem">${esc(t('pplMember'))}</span>`:''}</td>
      <td>${x.rides}</td><td>${x.usual?esc(t('arEvery').replace('{0}',String(x.usual))):'—'}</td>
      <td>${esc(shortDate(x.last))} <span class="am-meta${x.why==='quiet'?' ar-hot':''}">${esc(t('arAgo').replace('{0}',String(x.since)))}</span></td>
      <td><span class="ar-over">${esc(t('arOverN').replace('{0}',String(x.over)))}</span></td>
      <td class="ar-acts">${act}</td></tr>`;};
  const thead=`<thead><tr><th scope="col">${esc(t('nameLabel'))}</th><th scope="col">${esc(t('custTotalRides'))}</th><th scope="col">${esc(t('arUsual'))}</th><th scope="col">${esc(t('acrColLastRide'))}</th><th scope="col">${esc(t('arOver'))}</th><th scope="col">${esc(t('afuTab'))}</th></tr></thead>`;
  return head+`<div class="ar-wrap">${groups.map(G=>`${G.g>=0?`<h3 class="ar-gh">${esc(t(AR_GROUPS[G.g][1]))} <span class="ar-gn">${todo.filter(x=>x.g===G.g).length}</span></h3>`:''}<table class="t-cards ar-tbl">${thead}<tbody>${G.l.map(row).join('')}</tbody></table>`).join('')}</div>${_nOfM(page.length,L.length,_on('_arMore'),300)}`;
}
function _arCsv(){
  const m=new Map(_arRows().map(x=>[x.cid,x]));
  _pbCsvGo('ar','at_risk',t('arTab'),[t('nameLabel'),t('repColPhone'),t('custTotalRides'),t('arUsual'),t('acrColLastRide'),t('arOver'),t('arContacted')],id=>{const x=m.get(id);if(!x)return null;
    return[x.c.name||'',x.c.phone||'',x.rides,x.usual||'',x.last,x.over,x.hand?_arHandTxt(x.hand):''];});
}
// Contacted: how (call, in person, a WhatsApp written by hand) and a short note, in a centred pop-up.
function _arHandOpen(cid){
  const c=_custById(cid),m=document.getElementById('confirm-modal');if(!c||!m||S._arHandOff)return;
  S._arHand={cid:String(cid)};
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_confirmDialog_1",_EV,_EL)}">
    <div class="confirm-box ar-box" role="dialog" aria-modal="true" aria-labelledby="ar-h-t">
      <div class="chrome-dh10"><h2 class="chrome-dt" id="ar-h-t">${esc(t('arContacted')+' · '+(c.name||c.email||''))}</h2>
        <button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody fup-form">
        <div class="ar-how" role="radiogroup" aria-label="${esc(t('arHow'))}">${[['call','phone'],['in_person','person'],['whatsapp','whatsapp']].map(([k,ic],i)=>`<label class="ar-how-o"><input type="radio" name="ar-how" value="${k}"${i?'':' checked'}>${_artIcon(ic,16)}<span>${esc(t(AR_HOW[k]))}</span></label>`).join('')}</div>
        <label class="fup-lbl" for="ar-note">${esc(t('arNote'))}</label><textarea id="ar-note" rows="2" maxlength="280"></textarea>
        <div id="ar-err" class="fup-err" role="alert"></div>
      </div>
      <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary" id="ar-save" data-on-click="${_on("_arHandSave")}">${esc(t('saveBtn'))}</button></div>
    </div></div>`;
}
async function _arHandSave(){
  const H=S._arHand;if(!H||H.busy)return;
  const ch=String((document.querySelector('input[name="ar-how"]:checked')||{}).value||'call'),note=String((document.getElementById('ar-note')||{}).value||'').trim().slice(0,280);
  if(!AR_HOW[ch])return;
  H.busy=true;let r;
  try{r=await sb.from('customer_contacts').insert(note?{customer_id:H.cid,channel:ch,by_hand:true,note}:{customer_id:H.cid,channel:ch,by_hand:true}).select('id,customer_id,channel,at,by_name,by_hand,note');}catch(e){r={error:e};}
  H.busy=false;
  if(r&&r.error&&/42703|PGRST204|23514/.test(String(r.error.code||''))){S._arHandOff=true;S._arHand=null;closeConfirm();toast(t('dbPending'),'error');renderCommunity();return;}
  if(_writeErr(r,'contacted'))return;
  const k=H.cid,got=r&&Array.isArray(r.data)&&r.data[0],row={customer_id:k,channel:ch,by_hand:true,note,by_name:S._meName||_opName()||'',...(got||{})};
  if(!row.at)row.at=new Date().toISOString(); // the database stamps it; an answer without it is taken as now
  if(!S._n6qCtAll)S._n6qCtAll=new Map();if(!S._n6qCtAll.has(k))S._n6qCtAll.set(k,[]);S._n6qCtAll.get(k).push(row);
  S._n6qCtSig=String(S._n6qCtSig||'')+'+'+(row.id||''); // the list's memo moves
  S._arHand=null;closeConfirm();
  const who=_fupWho({customer_id:k});
  logAction(`${t('arContacted')}: ${who} · ${t(AR_HOW[ch])}${note?' · '+note.slice(0,60):''}`,{k:'followup',e:'customer',id:k});
  toast(t('arContactedToast').replace('{0}',who),'success');
  if(S.view==='staff'&&S.staffTab==='community')renderCommunity();
  if(S._ah&&S._ah.custId===k){S._ah.sig=null;try{_ahRender(true);}catch(_){}if(S._n6qTl&&S._n6qTl.cid===k)_n6qTlPaint();}
}

// ── Select several and act on them, or take them as a sheet (people round 2026-12-17, item 26) ──
// At risk, Birthdays, Flagged, Follow-ups and Wallets: Select puts a box on each row; the bar counts the ticks and
// offers Select all, Clear, Act on these (openSegmentActions: tags, badges, export, a message, as from Accounts) and CSV.
// CSV is behind the export capability and the operator's PIN, as the account report's; it takes the ticked rows, or
// the whole list when none is ticked. A tick redraws its box and the bar only. State per list in S._pb[k].
function _pbS(k){const o=S._pb||(S._pb={});return o[k]||(o[k]={on:false,sel:new Set(),ids:[],csv:''});}
function _pbBar(k,ids,csv){const P=_pbS(k);P.ids=[...new Set((ids||[]).map(String))];P.csv=csv||'';return`<span class="pb-bar" id="pb-bar-${k}">${_pbBarIn(k)}</span>`;}
function _pbSel(k){const P=_pbS(k),have=new Set(P.ids);return[...P.sel].filter(id=>have.has(id));}
function _pbBarIn(k){
  const P=_pbS(k),ex=!!P.csv&&_can('export'),none=P.ids.length?'':' disabled';
  const csv=lbl=>ex?`<button type="button" class="btn-sm btn-secondary pb-csv" data-on-click="${_on(P.csv)}"${none}>${_artIcon('download',13)} ${esc(lbl)}</button>`:'';
  if(!P.on)return`<button type="button" class="btn-sm btn-secondary pb-sel" data-on-click="${_on('_pbOn',k,true)}"${none}>${_artIcon('boxOn',13)} ${esc(t('amSelBtn'))}</button>${csv(t('pbCsv'))}`;
  const n=_pbSel(k).length,off=n?'':' disabled';
  return`<span class="am-seln">${esc(t('amSelCount').replace('{0}',String(n)))}</span>
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_pbAll',k)}">${esc(t('pbAllN').replace('{0}',String(P.ids.length)))}</button>
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_pbClear',k)}"${off}>${esc(t('amSelClear'))}</button>
    <button type="button" class="btn-sm btn-primary pb-act" data-on-click="${_on('_pbAct',k)}"${off}>${esc(t('segActBtn').replace('{0}',String(n)))}</button>
    ${csv(n?t('pbCsvN').replace('{0}',String(n)):t('pbCsv'))}
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_pbOn',k,false)}">${esc(t('doneBtn'))}</button>`;
}
function _pbPaint(k){const b=document.getElementById('pb-bar-'+k);if(b)b.innerHTML=_pbBarIn(k);}
function _pbOn(k,on){const P=_pbS(k);P.on=!!on;if(!on)P.sel=new Set();renderCommunity();}
function _pbAll(k){const P=_pbS(k);P.sel=new Set(P.ids);renderCommunity();}
function _pbClear(k){_pbS(k).sel=new Set();renderCommunity();}
function _pbAct(k){const l=_pbSel(k);if(l.length)openSegmentActions(l);}
function _pbTog(k,id){
  const P=_pbS(k);id=String(id);if(P.sel.has(id))P.sel.delete(id);else P.sel.add(id);
  const on=P.sel.has(id);
  document.querySelectorAll(`.pb-box[data-pb="${k}"]`).forEach(b=>{if(b.getAttribute('data-pb-id')!==id)return;b.setAttribute('aria-pressed',on?'true':'false');b.innerHTML=_artIcon(on?'boxOn':'boxOff',18);});
  _pbPaint(k);
}
function _pbBox(k,id,name){
  const P=_pbS(k);if(!P.on)return'';id=String(id);const on=P.sel.has(id);
  return`<button type="button" class="am-sel pb-box" data-pb="${k}" data-pb-id="${esc(id)}" aria-pressed="${on?'true':'false'}" aria-label="${esc(t('amSelBtn')+' · '+(name||''))}" data-on-click="${_on('_pbTog',k,id)}">${_artIcon(on?'boxOn':'boxOff',18)}</button>`;
}
async function _pbCsvGo(k,file,title,head,rowOf){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const P=_pbS(k),sel=P.on?_pbSel(k):[],ids=sel.length?sel:P.ids;
  if(!ids.length){toast(t('pbNone'),'warning');return;}
  if(!await _pinApprove(title))return;
  const rows=ids.map(rowOf).filter(Boolean);
  _downloadCsv(`${file}_${todayStr()}.csv`,[head,...rows],title,rows.length);
}
// Wallets' and Follow-ups' sheets (their lists live in this part).
function _cwCsv(){_pbCsvGo('cw','wallets',t('cwTabWallets'),[t('nameLabel'),t('repColPhone'),t('repColEmail'),t('cwTitle')],id=>{const c=_custById(id);return c?[c.name||'',c.phone||'',c.email||'',_cwBal(id)]:null;});}
function _fupCsv(){
  const by=new Map();[..._fup().rows.values()].forEach(r=>{const k=String(r.customer_id);if(!by.has(k))by.set(k,[]);by.get(k).push(r);});
  _pbCsvGo('fup','follow_ups',t('afuTab'),[t('nameLabel'),t('repColPhone'),t('afuDue'),t('afuNote'),t('afuFor'),t('colStatus')],id=>{const c=_custById(id),l=by.get(id)||[];if(!c)return null;
    const r=l.filter(x=>!x.done_at).sort((a,b)=>String(a.due_on).localeCompare(String(b.due_on)))[0]||l[0]||{};
    return[c.name||'',c.phone||'',r.due_on||'',r.note||'',r.assignee?_prdName(r.assignee)||'':'',r.done_at?t('afuDoneV'):_fupWhen(r)];});
}
function _flgCsv(){
  const m=new Map();(Array.isArray(S._flags)?S._flags:[]).forEach(r=>{const k=String(r.customer_id);if(!m.has(k))m.set(k,r);});
  _pbCsvGo('fl','flagged',t('commTabFlagged'),[t('nameLabel'),t('repColPhone'),t('repColEmail'),t('colStatus'),t('fixDlgFields')],id=>{const c=_custById(id)||{},r=m.get(id);if(!r)return null;
    return[c.name||'',c.phone||'',c.email||'',r.status||'',(r.fields||[]).map(_fixLabel).join(', ')];});
}
