const _amPic={at:0,busy:false,src:new Map(),inl:new Set(),asked:new Set()};
function _amPicSrc(c){
  const v=_amPic.src.get(String(c.id))||c.photo||'';
  return /^(https:\/\/|data:image\/)/.test(v)?v:'';
}
function _amAvHtml(c){
  const src=_piiShown(c.id)?_amPicSrc(c):'';
  return src?`<img class="am-av" src="${esc(src)}" alt="${esc(c.name||'')}" loading="lazy" decoding="async" referrerpolicy="no-referrer" role="button" tabindex="0" data-on-click="${_on("_photoZoom",_EL)}" data-on-keydown="${_on("_amAvKey",_EV,_EL)}" data-on-error="${_on("_amAvBroken",_EL)}">`
    :`<span class="am-av am-av-none" aria-hidden="true">${esc(_setInitials(c.name))}</span>`;
}
function _amAvKey(event,el){if(event.key==='Enter'||event.key===' '){event.preventDefault();_photoZoom(el);}}
// A link that no longer opens (a Google photo changed) goes back to the initials, and is not asked again until the next read.
function _amAvBroken(el){
  const row=el&&el.closest('.am-row');if(!row)return;
  const id=row.getAttribute('data-cust');_amPic.src.set(String(id),'-');
  const s=document.createElement('span');s.className='am-av am-av-none';s.setAttribute('aria-hidden','true');s.textContent=_setInitials(el.alt);
  el.replaceWith(s);
}
// Called with every paint of the rows; reads after the markup is in place.
function _amPicEnsure(){
  if(!sb)return;
  setTimeout(()=>{
    if(_amPic.busy||Date.now()-_amPic.at<AM_PIC_TTL){_amPicInline();return;}
    _amPic.busy=true;
    Promise.all([
      _pagedAll(()=>sb.from('customers').select('id,photo').like('photo','https://%').order('id')),
      _pagedAll(()=>sb.from('customers').select('id').like('photo','data:%').order('id'))
    ]).then(([a,b])=>{
      // a failed read is asked again after 30 s, not on every paint of the rows (each search keystroke) (bug hunt 2026-10-28)
      if(!a||a.error||!a.data||!b||b.error||!b.data){_amPic.at=Date.now()-AM_PIC_TTL+3e4;return;}
      const src=new Map(),inl=new Set(b.data.map(r=>String(r.id)));
      a.data.forEach(r=>src.set(String(r.id),r.photo));
      _amPic.src.forEach((v,k)=>{if(inl.has(k)&&v&&v!=='-')src.set(k,v);});
      _amPic.src=src;_amPic.inl=inl;_amPic.at=Date.now();
    }).catch(()=>{_amPic.at=Date.now()-AM_PIC_TTL+3e4;}).finally(()=>{_amPic.busy=false;_amPicPaint();_amPicInline();});
  },0);
}
function _amPicRows(){return [...document.querySelectorAll('#am-cust-rows .am-row[data-cust]')];}
async function _amPicInline(){
  const ids=_amPicRows().map(r=>r.getAttribute('data-cust')).filter(id=>_amPic.inl.has(id)&&!_amPic.src.has(id)&&!_amPic.asked.has(id));
  if(!ids.length||!sb)return;
  ids.forEach(id=>_amPic.asked.add(id));
  let r;try{r=await sb.from('customers').select('id,photo').in('id',ids);}catch(e){r={error:e};}
  if(!r||r.error||!r.data){ids.forEach(id=>_amPic.asked.delete(id));return;}
  r.data.forEach(x=>{if(x.photo)_amPic.src.set(String(x.id),x.photo);});
  _amPicPaint();
}
// Swaps the initials for the photo on the rows on screen, nothing else.
function _amPicPaint(){
  _amPicRows().forEach(row=>{
    const av=row.querySelector('.am-av-none');if(!av)return;
    const c=_custById(row.getAttribute('data-cust'));if(!c||!_amPicSrc(c)||!_piiShown(c.id))return;
    av.outerHTML=_amAvHtml(c);
  });
}
// One action on a row and the rest under its ⋯ (ui30, 2026-11-30: "do them all"; the house rule of one action per row): Edit,
// or Done while the row's tag picker is open; Tags, Bookings & history (with how many are ahead), Ask to correct (how many
// fields are asked), Wallet (its balance), Badges and Save contact in the menu, named with the account.
function _amRowActs(c,picking){
  const id=c.id,who=c.name||'',n=_ahUpcoming(id),nf=_flagFieldsOf(c).length,L=(ic,txt)=>`${_artIcon(ic,16)} ${esc(txt)}`;
  const menu=_rowMenu('am:'+id,[
    {label:L('pencil',t('editBtn')),act:()=>showEditCustomerModal(id)}, // Edit is in the ⋯ and a tap on the row opens the account (people round, item 13)
    {label:L('tag',t('amEditTags')),act:()=>_amPickTags(id)},
    {label:L('clock',t('ahBtn')+(n?` · ${t('ahUpcoming')} ${n}`:'')),act:()=>openAccountHistory(id,false,'stats')},
    {label:L('flag',t('fixFlagBtn')+(nf?` (${nf})`:'')),act:()=>showFlagFieldsModal(id)},
    _cwOk()?{label:L('wallet',t('cwTitle')+' · '+_money(_cwBal(id),{isolate:false})),act:()=>_cwOpen(id)}:null,
    _bdgOk()?{label:L('medal',t('mrBadgesTitle')),act:()=>_bdgOpen(id)}:null,
    {label:L('contact',t('amSaveContact')),act:()=>saveCustomerContact(id)},
    S.igRows&&_igHandle(c)&&!(_igRow(c)&&_igRow(c).followers!=null)?{label:L('people',t('igTitle')),act:()=>_igOpen(id)}:null, // the row shows a count or nothing; a count to take is here
  ],who,who);
  const one=picking?`<button type="button" class="btn-sm btn-green am-one" data-on-click="${_on("_amPickTags",id)}">${t('doneBtn')}</button>`:'';
  return one+menu;
}
function _amRowInner(c){
  {
    const myHeld=new Set(_ctRowsFor(c.id).filter(ct=>!_tagLapsed(ct)).map(ct=>ct.tag_id)); // a hidden tag too: the picker offers it while held
    const _tm=_tagsById();
    const myCT=_ctRowsFor(c.id).filter(ct=>_tm[ct.tag_id]);
    const chips=myCT.length?myCT.map(ct=>_tagChip(_tm[ct.tag_id],ct)).join(''):'<span class="am-none">—</span>';
    const picking=S.tagCustId===c.id;
    // a held chip tapped once is armed: red, saying a second tap takes it off (_scYTagArm)
    const picker=picking?`<div class="am-picker">${_tagsPickable(c.id).map(tg=>{const on=myHeld.has(tg.id),sure=on&&S._scYTagSure===c.id+'|'+tg.id;return `<button class="am-pick${on?' on':''}${sure?' scy-sure':''}" aria-pressed="${!!(on)}" data-on-click="${_on("toggleCustTag",c.id,tg.id)}" data-cssv="${_cssv({'--tc':_tagColor(tg)})}" title="${esc(tg.name)}">${on?_tk()+' ':'+ '}${_tagFace(tg)}${sure?` <span class="scy-sure-t">${esc(t('scYTapRemove'))}</span>`:''}</button>`;}).join('')||`<span class="am-meta">${t('amNoTags')}</span>`}</div>`:'';
    // One line per account, in columns that line up down the list (2026-10-10, the owner: "make the accounts and
    // members pages look like a list ... very aligned and organized and equally space"): the name (with the sorted-on
    // value or the money spent under it), the email with its sign-in marks, the phone, the social accounts, the tags
    // (badges stay behind the Badges button, not in the tags column: the owner, 2026-10-11). Whatever asks for staff action (missing details, a correction asked for, a deletion request, a
    // look-off check, no gender) is a strip under the row, the full width, so the rows stay one height.
    const email=c.email?`<bdi>${_pii('email',c.email,c.id)}</bdi>${_siSlot(c.id)}`:'<span class="am-none">—</span>';
    const phone=c.phone?`<bdi>${_pii('phone',c.phone,c.id)}</bdi>`:'<span class="am-none">—</span>';
    // when the account was made, on every row (2026-11-09, the user: "show on customers when did they create their
    // accounts"): the Riyadh day, the time on hover
    const joined=c.created_at&&_ksaDayOf(c.created_at)?`<div class="am-meta am-joined" title="${esc(fmtStamp(c.created_at))}">${esc(t('acrColJoined'))}: ${esc(shortDate(_ksaDayOf(c.created_at)))}</div>`:'';
    const sub=[`<div class="am-meta">${_pplStageChip(c)}${_fupClock(c.id)}</div>`,joined,c.heard_from?`<div class="am-meta am-heard">${esc(heardLabel(c.heard_from))}</div>`:'',S.amSpent||/^spent/.test(S.amSort||'')?_spLine(c.id):'',_amSortLine(c),_lsSlot(c.id)].filter(Boolean).join('');
    // Accounts made before signup asked for a gender have none; offer it on the row, saved on a second tap (_scYGenTap).
    const gBtn=(g,l)=>{const sure=S._scYGen===c.id+'|'+g;return`<button type="button" class="am-pick${sure?' scy-sure':''}" data-on-click="${_on("_scYGenTap",c.id,g)}">${sure?esc(t('scYTapSave').replace('{0}',l)):l}</button>`;};
    const genderAsk=c.gender?'':`<div class="am-gender" role="group" aria-label="${esc(t('genderLabel'))} · ${esc(c.name||'')}"><span>${t('amGenderAsk')}:</span>${gBtn('male',t('genderMale'))}${gBtn('female',t('genderFemale'))}</div>`;
    const selBox=S.amSel?(on=>`<button type="button" class="am-sel" aria-pressed="${on?'true':'false'}" aria-label="${esc(t('amSelBtn'))} · ${esc(c.name||'')}" data-on-click="${_on("_amSelToggle",c.id)}">${_artIcon(on?'boxOn':'boxOff',18)}</button>`)(_amSelOn(c.id)):'';
    const extras=[S.amMissing&&_amMissingOf(c).length?`<div class="am-meta am-missing">${t('amMissingLine').replace('{0}',_amMissingOf(c).join(', '))}</div>`:'',
      _fixPendingLine(c),_delReqLine(c),S.amSuspect?_sxLineHtml(c):'',genderAsk].filter(Boolean).join('');
    const st=_amStOf(c),lr=st.lastRide?shortDate(String(st.lastRide).slice(0,10)):'';
    const rideCells=`<div class="am-c-rn"><span class="am-rn-l">${esc(t('commStatRides'))} </span>${st.rides?esc(String(st.rides)):'<span class="am-none">—</span>'}</div><div class="am-c-lr${lr?'':' am-lr-none'}"><span class="am-lr-l">${esc(t('acrColLastRide'))}: </span>${lr?esc(lr):'<span class="am-none">—</span>'}</div>`;
    return `<div class="am-cust am-tap${S.amSel?' am-selmode':''}" data-on-click="${_on("_amRowTap",_EV,_EL)}">${selBox}
      <div class="am-cust-main">
        <div class="am-c-name">${_amAvHtml(c)}<div class="am-c-nm">${(nb=>{const fc=_foodChip({customerId:c.id})+_fwkChip({customerId:c.id})+_proAcct(c.id);return fc?`<div class="food-nm">${nb}${fc}</div>`:nb;})(`<button type="button" class="am-cust-name n6p-name" dir="auto" data-on-click="${_on("openAccountHistory",c.id)}">${esc(c.name||'—')}</button>`)}${sub?`<div class="am-c-sub">${sub}</div>`:''}</div></div>
        <div class="am-cust-contact"><span class="am-c-email" dir="auto">${email}</span><span class="am-c-phone" dir="ltr">${phone}</span></div>
        <div class="am-c-soc">${S.amMember==='yes'?_n6qMemCell(c):_amSocCell(c)}</div>
        <div class="am-c-tags"><div class="am-chips">${chips}</div></div>
        ${rideCells}
      </div>
      <div class="am-cust-actions">${_amRowActs(c,picking)}</div>
      ${extras?`<div class="am-extras">${extras}</div>`:''}
    </div>${picker}`;
  }
}
// A tap anywhere on an account's row opens its window (people round, item 13); its own buttons, links, the tag picker and
// the strips under it keep their own taps, and in select mode a tap picks the row.
function _amRowTap(ev,el){
  const x=ev&&ev.target&&ev.target.closest?ev.target.closest('button,a,input,select,textarea,label,.am-picker,.am-extras,.am-av'):null;
  if(x&&el.contains(x))return;
  const r=el.closest('.am-row'),id=r&&r.dataset.cust;if(!id)return;
  if(S.amSel){_amSelToggle(id);return;}
  openAccountHistory(id);
}
// Search handler: update ONLY the results container + count, leaving the input untouched so
// typing is never interrupted by a re-render.
function _amSearchInput(v){
  S.amSearch=v;S.amShow=AM_PAGE; // a new search starts at the top of a fresh page
  _debRender('am',()=>{
    const w=document.getElementById('am-cust-rows');if(w)w.innerHTML=_amCustRows();
    const c=document.getElementById('am-cust-count');if(c)c.textContent=String(S._amShownCount||0);
    _amSelPaint(); // its Select all count follows the search
  });
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__commAccounts_1(event,el){_amFilter('amMissing',!S.amMissing)}
function _on__commAccounts_2(event,el){_amFilter('amSuspect',!S.amSuspect)}
function _on__commAccounts_3(event,el){_amFilter('amDelReq',!S.amDelReq)}
function _on__commAccounts_4(event,el){_amFilter('amFixing',!S.amFixing)}
function _on__commAccounts_5(event,el){S._amFocused=true}
function _on__commAccounts_6(event,el){S._amFocused=false}
// Accounts' buttons, at the end of its view's head (_pplView): New account, Select and the ⋯ (reports, archive).
// A phone has Select and the reports in the list's own More, after Saved views (sp170, 131).
function _amPhTools(){const b=(f,h)=>`<button type="button" class="btn-sm" data-on-click="${_on(f)}">${h}</button>`;
  return b('_accOpenBuilder',`${ICON_EXPORT} ${esc(t('acrTitle'))}`)+b('printDefaultAccountReport',`${ICON_PRINT} ${esc(t('acrPrintDefault'))}`)+(isAdmin()?b('_accEditDefault',esc(t('acrEditDefault')))+b('_arcOpen',esc(t('arcBtn'))):'');}
function _amHeadActs(){return`<button type="button" class="btn-sm btn-primary am-new" data-on-click="${_on("showNewAcctModal")}">+ ${t('naBtn')}</button>${_srchPhone()&&!S.amSel?'':`<button type="button" class="btn-sm ${S.amSel?'btn-green':'btn-secondary'}" aria-pressed="${S.amSel?'true':'false'}" data-on-click="${_on("_amSelMode")}">${_artIcon(S.amSel?'boxOn':'boxOff',13)} ${S.amSel?t('doneBtn'):t('amSelBtn')}</button>`}${_srchPhone()?'':_rowMenu('am:tools',[
      {label:`${ICON_EXPORT} ${esc(t('acrTitle'))}`,act:()=>_accOpenBuilder()},
      {label:`${ICON_PRINT} ${esc(t('acrPrintDefault'))}`,act:()=>printDefaultAccountReport()},
      isAdmin()?{label:esc(t('acrEditDefault')),act:()=>_accEditDefault()}:null,
      isAdmin()?{label:esc(t('arcBtn')),act:()=>_arcOpen()}:null,
    ],t('commTabAccounts'),t('commTabAccounts'))}`;}
function _commAccounts(){
  const rows=_amCustRows();
  // Tag filter pills: All + one per tag (in the tag's colour), with live holder counts.
  _loadPhoneRules();
  const _n6=_n6qAmCounts(),_nMissing=_n6.missing; // the pills' counts in one pass (PP16)
  const missingPill=`<button class="am-pick${S.amMissing?' on':''} cmy-tc-orange" aria-pressed="${S.amMissing?'true':'false'}" data-on-click="${_on("_on__commAccounts_1",_EV,_EL)}">${t('amMissingBtn')}${_cnt(_nMissing)}</button>`;
  const _nFixing=_n6.fixing;
  const _nSx=_n6.sx;
  const sxPill=`<button id="am-sx-pill" class="am-pick${S.amSuspect?' on':''} cmy-tc-red" aria-pressed="${S.amSuspect?'true':'false'}" data-on-click="${_on("_on__commAccounts_2",_EV,_EL)}">${t('sxFilterBtn')}${_cnt(_nSx)}</button>`;
  // Deletion requests: shown only while there is one to act on (or the filter is on).
  const _nDelReq=_n6.del;
  const delReqPill=(_nDelReq||S.amDelReq)?`<button class="am-pick${S.amDelReq?' on':''} cmy-tc-red" aria-pressed="${S.amDelReq?'true':'false'}" data-on-click="${_on("_on__commAccounts_3",_EV,_EL)}">${t('amDelReqFilter')}${_cnt(_nDelReq)}</button>`:'';
  const fixingPill=(_nFixing||S.amFixing)?`<button class="am-pick${S.amFixing?' on':''} cmy-tc-orange" aria-pressed="${S.amFixing?'true':'false'}" data-on-click="${_on("_on__commAccounts_4",_EV,_EL)}">${t('fixFilterBtn')}${_cnt(_nFixing)}</button>`:'';
  const filterPills=`<div class="cmy-am-pills">
    ${_tagsShown().length?`<button class="am-pick${S.amTagFilter?'':' on'} cmy-tc-green" aria-pressed="${S.amTagFilter?'false':'true'}" data-on-click="${_on("_amFilter","amTagFilter","")}">${t('amFilterAll')}</button>`:''}
    ${_tagsShown().sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(tg=>{
      const cnt=_n6.tags.get(tg.id)||0;
      const on=S.amTagFilter===tg.id;
      return `<button class="am-pick${on?' on':''}" aria-pressed="${!!(on)}" data-cssv="${_cssv({'--tc':_tagColor(tg)})}" title="${esc(tg.name)}" data-on-click="${_on("_amFilter","amTagFilter",on?'':tg.id)}">${_tagFace(tg)}${_cnt(cnt)}</button>`;
    }).join('')}
    ${delReqPill}${missingPill}${fixingPill}${sxPill}
  </div>`;
  const custPanel=`<div class="form-section">
    ${filterPills}
    ${listToolbar({key:'am',cls:'cmy-am-frow',q:{v:S.amSearch,fn:_on("_amSearchInput",_P("value")),ph:t('amSearchPh'),id:'am-search',cls:'cmy-am-srch',
      at:`type="text" data-on-focus="${_on("_on__commAccounts_5",_EV,_EL)}" data-on-blur="${_on("_on__commAccounts_6",_EV,_EL)}"`},f:_amPanel(),views:'accounts',..._srchPhone()?{selFn:S.amSel?'':_on('_amSelMode'),extra:_amPhTools()}:{}})}
    ${S.amSel?`<div id="am-sel-bar" class="am-selbar" role="group" aria-label="${esc(t('amSelBtn'))}">${_amSelBarInner()}</div>`:''}
    <div class="am-list">
      <div class="am-head${S.amSel?' am-selmode':''}" aria-hidden="true">${S.amSel?'<span class="am-sel"></span>':''}
        <div class="am-cust-main"><div>${t('nameLabel')}</div><div class="am-cust-contact"><span>${t('emailAddr')}</span><span>${t('phoneNum')}</span></div><div>${t(S.amMember==='yes'?'n6qMemFacts':'socialsLabel')}</div><div>${t('amTagsTitle')}</div><div>${t('commStatRides')}</div><div>${t('acrColLastRide')}</div></div>
        <div class="am-cust-actions"></div>
      </div>
      <div id="am-cust-rows">${rows}</div>
    </div>
  </div>`;
  return custPanel;
}
