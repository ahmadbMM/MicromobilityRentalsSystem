// Each member's step: the path title held and not ended. A device still holding two takes the one given last.
function _hpStepMap(){
  const P=new Map(_hpTitles().map(x=>[x.id,x.path_step])),M=new Map();
  (S.custTitles||[]).forEach(ct=>{const s=P.get(ct.title_id);if(!s||!_ttLive(ct))return;
    const k=String(ct.customer_id),at=Date.parse(ct.given_at)||0,c=M.get(k);if(!c||at>=c.at)M.set(k,{s,at});});
  return M;
}
// The device's copy after a path title is given: the member's other path titles are gone, as the database's are.
function _hpOneLocal(cid,tid){
  const ids=_hpTitles().map(x=>x.id);if(!ids.includes(tid))return;
  S.custTitles=(S.custTitles||[]).filter(ct=>!(String(ct.customer_id)===String(cid)&&ct.title_id!==tid&&ids.includes(ct.title_id)));
}
// The search keeps the focus and the caret across its own repaint, as the page's other search boxes do.
function _hpQInput(v){S._hpQ=v;_debRender('hpq',()=>{const on=(document.activeElement||{}).id==='hp-q';renderCommunity();const el=on&&document.getElementById('hp-q');if(el){el.focus();const x=el.value;el.value='';el.value=x;}});}
// The focus goes back to the member's step select after the list is drawn again (a keyboard is not left at the page's top).
function _hpFocus(cid){const r=[...document.querySelectorAll('#hp-staff [data-hp]')].find(e=>e.dataset.hp===String(cid)),s=r&&r.querySelector('select');if(s)s.focus();}
function _hpMore(){S._hpCap=(S._hpCap||50)+100;renderCommunity();}
function _hpStaffHtml(){
  if(_hpTitles().length<3)return'';
  const SM=_hpStepMap(),D=S._hpDays||null,can=_editOk('community'),q=(S._hpQ||'').trim().toLowerCase(),find=q.length>=2;
  const stepOf=c=>(SM.get(String(c.id))||{s:0}).s,daysOf=c=>(D&&D.get(String(c.id)))||0;
  const hit=c=>_dkXAcctM(q)(c); // People's one account matcher (item 1)
  // Members on the path or with helper days; a search reaches every member, so a rider can be given a first step.
  const list=(S.customers||[]).filter(c=>(find?hit(c):(stepOf(c)>0||daysOf(c)>0))&&_ttIsMember(c.id))
    .sort((a,b)=>stepOf(b)-stepOf(a)||daysOf(b)-daysOf(a)||String(a.name||'').localeCompare(String(b.name||'')));
  const cap=S._hpCap||50;
  const rows=list.slice(0,cap).map(c=>{const s=stepOf(c),nm=c.name||'—';
    return`<div class="tg-row" data-hp="${esc(c.id)}"><span class="tg-who"><strong>${esc(nm)}</strong><small>${c.phone?_pii('phone',c.phone,c.id):_pii('email',c.email,c.id)}</small></span>${D?`<span class="hp-dn" title="${esc(t('hpSub'))}">${esc(t('hpDaysN').replace('{0}',daysOf(c)))}</span>`:''}
      ${can?`<select class="hp-sel" aria-label="${esc(t('hpStepFor').replace('{0}',nm))}" data-on-change="${_on('_hpSet',c.id,_P('value'))}">${HP_STEP_KEYS.map((k,i)=>`<option value="${i}"${i===s?' selected':''}>${esc(t(k))}</option>`).join('')}</select>`
        :`<span class="am-meta hp-step-ro">${esc(t(HP_STEP_KEYS[s]))}</span>`}</div>`;}).join('');
  return`<div class="form-section" id="hp-staff"><h2 class="form-title">${t('hpTitle')}</h2>
    <div class="form-group"><label for="hp-q">${t('ttSearch')}</label><div class="search-wrap">${_artIcon('search',13)}<input id="hp-q" type="text" class="search-input" autocomplete="off" placeholder="${esc(t('ttSearch'))}" value="${esc(S._hpQ||'')}" data-on-input="${_on('_hpQInput',_P('value'))}"></div></div>
    <div class="tg-holders">${rows||_emptyState(t(find?'commAddNoMatch':'hpNone'))}
    ${list.length>cap?`<div class="cmy-more"><button type="button" class="btn-secondary" data-on-click="${_on('_hpMore')}">${t('amShowMore').replace('{0}',String(Math.min(list.length-cap,100)))}</button></div>`:''}</div></div>`;
}
// Moves a member to a step: the step's title given (the database takes the others back), or for Rider every path title
// taken back. A checked write; a write refused puts the select back on the step held.
async function _hpSet(cid,step){
  const n=Math.floor(Number(step)||0),P=_hpTitles(),x=P.find(y=>y.path_step===n),ids=P.map(y=>y.id);
  if((n&&!x)||S._hpSetBusy){renderCommunity();_hpFocus(cid);return;}
  S._hpSetBusy=true;
  const row=x?{customer_id:cid,title_id:x.id,expires_on:null,given_by:(_opName()||'Staff').slice(0,60),given_at:new Date().toISOString()}:null;
  const r=row?await sb.from('customer_titles').upsert(row,{onConflict:'customer_id,title_id'}):await sb.from('customer_titles').delete().eq('customer_id',cid).in('title_id',ids);
  S._hpSetBusy=false;
  if(_writeErr(r,'helper path step')){renderCommunity();_hpFocus(cid);return;}
  S.custTitles=[...(S.custTitles||[]).filter(ct=>!(String(ct.customer_id)===String(cid)&&ids.includes(ct.title_id))),...(row?[row]:[])];
  const msg=_lgw(()=>`${t('hpLogStep')}: ${t(HP_STEP_KEYS[n])}`);toast(msg);logAction(msg,{k:'title',e:'customer',id:cid});renderCommunity();_hpFocus(cid);
}
function _ttEditForm(){
  const e=S._ttEd,f=(k,lbl,rtl)=>`<div class="form-group"><label for="tt-f-${k}">${t(lbl)}</label><input id="tt-f-${k}" type="text" maxlength="40" value="${esc(e[k]||'')}"${rtl?' dir="rtl"':' dir="ltr"'}></div>`;
  return`<div class="inline-form bdg-form tt-form"><h2 class="form-title">${t(e.id?'editBtn':'ttNew')}</h2>
    <div class="form-row">${f('name','bdgNameEn')}${f('name_ar','bdgNameAr',1)}</div>
    <div class="form-group"><label>${t('amTagColor')}</label><div class="bdg-colors" role="group" aria-label="${esc(t('amTagColor'))}">${BDG_COLORS.map(c=>`<button type="button" class="bdg-sw bdc-${c}${(e.color||'green')===c?' on':''}" aria-label="${esc(c)}" aria-pressed="${(e.color||'green')===c}" data-on-click="${_on('_ttColor',c)}"></button>`).join('')}</div></div>
    ${e.path_step?'':`<div class="form-group"><label for="tt-f-auto">${t('ttAuto')}</label><input id="tt-f-auto" type="text" data-num inputmode="numeric" min="1" max="1000" step="1" value="${esc(e.auto_rides==null?'':String(e.auto_rides))}"><div class="am-meta">${t('ttAutoHint')}</div></div>`}
    <div class="bdg-foot"><button type="button" class="btn-secondary" data-on-click="${_on('_ttEditClose')}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_ttSave')}">${t('saveBtn')}</button></div></div>`;
}
function _ttPull(){const e=S._ttEd;if(!e)return;const g=id=>document.getElementById(id);if(g('tt-f-name'))e.name=g('tt-f-name').value;if(g('tt-f-name_ar'))e.name_ar=g('tt-f-name_ar').value;if(g('tt-f-auto'))e.auto_rides=g('tt-f-auto').value===''?null:g('tt-f-auto').value;}
function _ttEdit(id){
  const e=id?{...(S.titles||[]).find(x=>x.id===id)}:{color:'green'};
  // Written in one language (both columns hold the same words): only that box opens filled, so correcting it cannot leave the old words in the other.
  if(id&&e.name===e.name_ar)e[/[؀-ۿ]/.test(e.name)?'name':'name_ar']='';
  S._ttEd=e;renderCommunity();
}
function _ttEditClose(){S._ttEd=null;renderCommunity();}
function _ttColor(c){_ttPull();S._ttEd.color=c;renderCommunity();}
async function _ttSave(){
  const e=S._ttEd;if(!e||e.busy)return;_ttPull();
  // One language is enough: the other column takes the same words, so every reader still finds a name in the language it asks for.
  const typed=String(e.name||'').trim(),typedAr=String(e.name_ar||'').trim(),name=typed||typedAr,name_ar=typedAr||typed;
  if(!name){toast(t('ttNameReq'),'error');return;}
  const au=e.auto_rides==null||e.auto_rides===''?null:Number(e.auto_rides);
  if(au!==null&&!(Number.isInteger(au)&&au>=1&&au<=1000)){toast(t('ttAutoBad'),'error');return;}
  const row={name,name_ar,color:BDG_COLORS.includes(e.color)?e.color:'green',auto_rides:au},id=e.id||('ttl_'+uid());
  if(!e.id)Object.assign(row,{id,sort:500+(S.titles||[]).length});
  e.busy=true;
  const r=e.id?await sb.from('titles').update(row).eq('id',id):await sb.from('titles').insert(row);
  e.busy=false;
  if(_writeErr(r,'save title'))return;
  S.titles=[...(S.titles||[]).filter(x=>x.id!==id),{retired:false,...((S.titles||[]).find(x=>x.id===id)||{}),...row,id}];
  S._ttEd=null;S._ttAuto=null;_ttAutoAgain();const msg=_lgw(()=>`${t('ttLogSaved')}: ${name}`);toast(msg);logAction(msg);renderCommunity();
}
// An automatic title's holders open below it are read again (2026-11-10): emptied by a save, or never read while it
// was retired, the panel said Loading until it was closed and opened again.
function _ttAutoAgain(){const o=S._ttOpenId&&(S.titles||[]).find(y=>y.id===S._ttOpenId);if(o&&o.auto_rides&&!o.retired)_ttAutoLoad(o.id);}
async function _ttRetire(id,on){
  const x=(S.titles||[]).find(y=>y.id===id);if(!x)return;
  const r=await sb.from('titles').update({retired:!!on}).eq('id',id);if(_writeErr(r,'retire title'))return;
  x.retired=!!on;if(!on&&S._ttOpenId===id)_ttAutoAgain();logAction(_lgw(()=>`${t(on?'ttRetiredMeta':'ttRestore')}: ${x.name}`));renderCommunity();
}
async function _ttDelete(id){
  const x=(S.titles||[]).find(y=>y.id===id);if(!x)return;
  if(S._ttSure!==id){S._ttSure=id;S._ttSureAt=performance.now();clearTimeout(S._ttSureT); // as _acArm: not a double tap, and not for ever
    S._ttSureT=setTimeout(()=>{if(S._ttSure!==id)return;S._ttSure=null;if(S.view==='staff'&&_pplOn('titles')&&!_staffTypingIn('community')&&!_pplFormOn())renderCommunity();},4000);
    renderCommunity();return;}
  if(performance.now()-(S._ttSureAt||0)<400)return;
  S._ttSure=null;clearTimeout(S._ttSureT);
  const r=await sb.from('titles').delete().eq('id',id);if(_writeErr(r,'delete title')){renderCommunity();return;}
  S.titles=S.titles.filter(y=>y.id!==id);const msg=_lgw(()=>`${t('ttLogDeleted')}: ${x.name}`);toast(msg);logAction(msg);renderCommunity();
}
function _ttOpen(id){
  S._ttOpenId=S._ttOpenId===id?null:id;S._ttQ='';S._ttUntil='';
  const x=(S.titles||[]).find(y=>y.id===id);
  if(S._ttOpenId&&x&&x.auto_rides&&!x.retired)_ttAutoLoad(id);
  renderCommunity();
}
async function _ttAutoLoad(id){
  S._ttAuto=null;
  let r;try{r=await sb.rpc('staff_title_auto_holders',{p_title:id});}catch(e){r={error:e};}
  if(S._ttOpenId!==id)return;
  S._ttAuto=r&&!r.error&&Array.isArray(r.data)?{id,rows:r.data}:{id,rows:null};
  if(_pplOn('titles'))renderCommunity();
}
function _ttQInput(v){S._ttQ=v;_debRender('ttq',renderCommunity);}
function _ttUntilInput(v){S._ttUntil=v;}
function _ttIsMember(cid){return _ctRowsFor(cid).some(ct=>ct.tag_id==='tag_saturday'&&_tagActive(ct));}
function _ttHoldersHtml(x){
  const byId=new Map((S.customers||[]).map(c=>[String(c.id),c]));
  const who=(c,sub)=>`<span class="tg-who"><strong>${esc(c.name||'—')}</strong><small>${sub}</small></span>`;
  if(x.auto_rides){
    const a=S._ttAuto&&S._ttAuto.id===x.id?S._ttAuto:null;
    if(x.retired)return`<div class="tg-holders">${_emptyState(t('ttRetiredMeta'))}</div>`;
    if(!a)return`<div class="tg-holders"><div class="am-meta">${t('mbLoading')}</div></div>`;
    if(!a.rows)return`<div class="tg-holders">${_emptyState(t('ttLoadErr'))}</div>`;
    const rows=a.rows.map(r=>({r,c:byId.get(String(r.customer_id))})).filter(o=>o.c);
    return`<div class="tg-holders"><div class="tg-sub">${_tn('amHolders',String(rows.length))}</div>
      ${rows.map(({r,c})=>`<div class="tg-row">${who(c,esc(t('ttNights').replace('{0}',r.nights)))}</div>`).join('')||_emptyState(t('tgNoHolders'))}</div>`;
  }
  const q=(S._ttQ||'').trim().toLowerCase();
  const hit=c=>!q||_dkXAcctM(q)(c); // People's one account matcher (item 1)
  const held=(S.custTitles||[]).filter(ct=>ct.title_id===x.id&&_ttLive(ct)).map(ct=>({ct,c:byId.get(String(ct.customer_id))})).filter(o=>o.c);
  const ids=new Set(held.map(o=>String(o.c.id)));
  const can=_editOk('community'); // a view-only account sees who holds it: the database takes the write from the edit right alone (app72-5)
  const give=can&&q.length>=2&&!x.retired?(S.customers||[]).filter(c=>!ids.has(String(c.id))&&hit(c)&&_ttIsMember(c.id)).slice(0,8).map(c=>`<div class="tg-row tg-give">${who(c,c.phone?_pii('phone',c.phone,c.id):_pii('email',c.email,c.id))}
      <button type="button" class="btn-sm btn-primary" data-on-click="${_on('_ttGive',c.id,x.id)}">${t('ttGive')}</button></div>`).join(''):'';
  return`<div class="tg-holders">
    ${x.retired?'':`<div class="form-row"><div class="form-group"><label for="tt-q">${t('ttSearch')}</label><div class="search-wrap">${_artIcon('search',13)}<input id="tt-q" type="text" class="search-input" autocomplete="off" placeholder="${esc(t('ttSearch'))}" value="${esc(S._ttQ||'')}" data-on-input="${_on('_ttQInput',_P('value'))}"></div></div>
    ${x.path_step||!can?'':`<div class="form-group"><label for="tt-until">${t('ttLastDay')}</label><input id="tt-until" type="date" min="${todayStr()}" value="${esc(S._ttUntil||'')}" data-on-input="${_on('_ttUntilInput',_P('value'))}"></div>`}</div>`}
    ${give?`<div class="tg-sub">${t('tgGiveTo')}</div>${give}`:''}
    <div class="tg-sub">${_tn('amHolders',String(held.length))}</div>
    ${held.filter(o=>hit(o.c)).map(({ct,c})=>`<div class="tg-row">${who(c,ct.expires_on?esc(t('ttUntil').replace('{0}',shortDate(String(ct.expires_on).slice(0,10)))):esc(ct.given_by||''))}
      ${can?`<button type="button" class="btn-sm btn-red" data-on-click="${_on('_ttTake',c.id,x.id)}">${t('removeBtn')}</button>`:''}</div>`).join('')||_emptyState(t('tgNoHolders'))}
  </div>`;
}
async function _ttGive(cid,tid){
  // A last day before today gave a title that had already ended, and a path step with any last day takes the member's
  // own step away for good (_title_path_one): a past day is refused, a step is never dated (full review 2026-12-22, app72-9).
  const tx=(S.titles||[]).find(y=>y.id===tid),until=!(tx&&tx.path_step)&&/^\d{4}-\d\d-\d\d$/.test(S._ttUntil||'')?S._ttUntil:null;
  if(until&&until<todayStr()){toast(t('ttPastDay'),'error');const i=document.getElementById('tt-until');if(i)try{i.focus();}catch(_){}return;}
  const row={customer_id:cid,title_id:tid,expires_on:until,given_by:(_opName()||'Staff').slice(0,60),given_at:new Date().toISOString()};
  const r=await sb.from('customer_titles').upsert(row,{onConflict:'customer_id,title_id'}); // an ended one is given again
  if(_writeErr(r,'give title'))return;
  S.custTitles=[...(S.custTitles||[]).filter(ct=>!(ct.customer_id===cid&&ct.title_id===tid)),row];
  _hpOneLocal(cid,tid); // a Helper path title replaces the member's other one
  const x=(S.titles||[]).find(y=>y.id===tid);const msg=_lgw(()=>`${t('ttLogGiven')}: ${x?x.name:tid}`);toast(msg);logAction(msg);renderCommunity();
}
async function _ttTake(cid,tid){
  const r=await sb.from('customer_titles').delete().eq('customer_id',cid).eq('title_id',tid);
  if(_writeErr(r,'take title'))return;
  S.custTitles=(S.custTitles||[]).filter(ct=>!(ct.customer_id===cid&&ct.title_id===tid));
  const x=(S.titles||[]).find(y=>y.id===tid);const msg=_lgw(()=>`${t('ttLogTaken')}: ${x?x.name:tid}`);toast(msg);logAction(msg);renderCommunity();
}
