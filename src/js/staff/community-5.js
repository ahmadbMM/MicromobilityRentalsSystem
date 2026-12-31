// Gender for an account that has none, straight from the Community row. Only that row is drawn again.
async function _amSetGender(cid,g){
  const c=(S.customers||[]).find(x=>x.id===cid);if(!c||(g!=='male'&&g!=='female'))return;
  try{
    if(await _wr(sb.from('customers').update({gender:g}).eq('id',cid),'set gender'))return;
    c.gender=g;
    if(!_amRepaintRow(cid)){const w=document.getElementById('am-cust-rows');if(w)w.innerHTML=_amCustRows();}
    toast(t('amGenderSaved'),'success');
  }catch(e){toast((e&&e.message)||t('errServerError'),'error');}
}
// The row's Male / Female ask a second tap (the staff review, 2026-10-28, S07-community2-04): gender decides who may
// book a men-only or women-only session, so the first tap only says what a second one saves; it lapses after 4 s.
// The database records every gender change (customers_audit_upd, 20261029150000).
let _scYGenT=null,_scYTagT=null;
function _scYGenTap(cid,g){
  const k=cid+'|'+g,was=S._scYGen;
  if(was===k){S._scYGen=null;clearTimeout(_scYGenT);_amSetGender(cid,g);return;}
  S._scYGen=k;clearTimeout(_scYGenT);
  _scYGenT=setTimeout(()=>{if(S._scYGen===k){S._scYGen=null;_amRepaintRow(cid);}},4000);
  _scYUnarm(was,cid);
  if(!_amRepaintRow(cid))renderCommunity();
}
// A held tag comes off on a second tap (the staff review, 2026-10-28, S07-community2-03): the first turns its chip red
// and says so; it lapses after 4 s or when another chip is tapped.
function _scYTagArm(cid,tid){
  const k=cid+'|'+tid,was=S._scYTagSure;S._scYTagSure=k;clearTimeout(_scYTagT);
  _scYTagT=setTimeout(()=>{if(S._scYTagSure===k){S._scYTagSure=null;_amRepaintRow(cid);}},4000);
  _scYUnarm(was,cid);
  if(!_amRepaintRow(cid))renderCommunity();
}
// The row an earlier arm was drawn on, when it is another one, is drawn again without it.
function _scYUnarm(was,cid){const p=was?String(was).split('|')[0]:'';if(p&&p!==String(cid))_amRepaintRow(p);}
// Put customer_tags rows into the list by (customer, tag), replacing what is there: a grant can
// arrive twice (our own write, then its staff-ref echo) and must still count once.
// VIP and VVIP are never held together (the user, 2026-12-06): a grant of one takes the other off the account here, as the
// database's customer_tags_vip_one_tier does (20261206150000). A lapsed grant takes nothing off.
function _ctMerge(rows){
  const key=x=>x.customer_id+'\u0000'+x.tag_id,k=new Set((rows||[]).map(key));
  const off=new Set((rows||[]).filter(x=>(x.tag_id===TAG_VIP||x.tag_id===TAG_VVIP)&&!_tagLapsed(x)).map(x=>x.customer_id+'\u0000'+(x.tag_id===TAG_VIP?TAG_VVIP:TAG_VIP)));
  S.customerTags=[...(S.customerTags||[]).filter(x=>!k.has(key(x))&&!off.has(key(x))),...(rows||[])];
}
// A temporary grant whose window has closed. It stays on file (the chip reads "expired"), but it
// is not a tag the rider holds: the picker shows it off, and tapping it grants the tag afresh
// instead of deleting the old row. A grant that has not started yet still counts as held there,
// so it can be taken back before it starts.
function _tagLapsed(ct){return !!ct&&ct.expires_at!=null&&ct.expires_at<=Date.now();}
async function toggleCustTag(cid,tid){
  const has=(S.customerTags||[]).some(ct=>ct.customer_id===cid&&ct.tag_id===tid&&!_tagLapsed(ct));
  if(!has){const was=S._scYTagSure;S._scYTagSure=null;_scYUnarm(was,'');showTagGrantModal(cid,tid);return;} // adding (or renewing a lapsed grant) asks permanent vs temporary first
  if(S._scYTagSure!==cid+'|'+tid){_scYTagArm(cid,tid);return;} // the first tap on a held tag only asks
  S._scYTagSure=null;clearTimeout(_scYTagT);
  await _scYTagOff(cid,tid);
}
// Takes a tag off an account: the second tap in the picker, or Remove under a tag's holders once confirmed. VIP goes
// through the on-the-house approval (_scYVipSet); the other tags are a plain delete, as before.
async function _scYTagOff(cid,tid){
  try{
    const _wasVip=_houseTier({id:cid});
    const vip=_isVipTid(tid)?await _scYVipSet([cid],false,null,tid):'absent';
    if(vip===null)return;
    if(vip==='absent'&&await _wr(sb.from('customer_tags').delete().eq('customer_id',cid).eq('tag_id',tid),'remove tag'))return;
    S.customerTags=(S.customerTags||[]).filter(ct=>!(ct.customer_id===cid&&ct.tag_id===tid));
    if(_houseTid(tid))await _vipChanged(cid,_wasVip);
    if(!_amRepaintRow(cid))renderCommunity(); // one row, not all 2,609
  }catch(e){toast((e&&e.message)||t('errServerError'),'error');}
}
// VIP given or taken through the on-the-house approval (the staff review, 2026-10-28, S07-community2-01): staff_set_vip
// asks the operator's PIN and, for a grant over Settings' limit, a manager (the amount is the dearest fare, as a VIP rides
// every type free); the database refuses a desk account's own write of the tag (20261029150000). Answers what the
// server wrote ({rows} given, {ids} taken), 'absent' (no function yet: the PIN was asked and the caller writes the
// table as before) or null (refused or cancelled, said). Absence is asked each time: VIP is given rarely, and a page
// open when the migration lands must not keep writing the table the database now refuses.
// tid: TAG_VIP (when left out), TAG_VVIP, whose own door is staff_set_vvip (2026-12-06), TAG_STAFF (staff_set_staff_tag, 2026-12-30) or TAG_BBG (staff_set_bbg, admins only, 2026-12-31).
async function _scYVipSet(cids,on,win,tid){
  const what=_tierTag(tid||TAG_VIP).name,fn=tid===TAG_VVIP?'staff_set_vvip':tid===TAG_STAFF?'staff_set_staff_tag':tid===TAG_BBG?'staff_set_bbg':'staff_set_vip',opt=on?{kind:'house',amount:_scYDearest(null)}:undefined;
  const r=await _gatedRpc(what,a=>sb.rpc(fn,{p_customers:cids,p_on:!!on,p_starts_at:win&&win.starts_at!=null?win.starts_at:null,p_expires_at:win&&win.expires_at!=null?win.expires_at:null,...a}),opt);
  if(r===null)return null;
  if(r.error&&_rpcAbsent(r.error))return'absent';
  if(r.error){if(r.error.code!=='READONLY')toast(_scYSay(r.error),'error');return null;}
  return(r.data&&typeof r.data==='object'&&!Array.isArray(r.data))?r.data:{};
}
// The dearest fare among some bike types (all of them when none are named): the amount a standing free ride is
// judged by against Settings' manager limit, as the server does.
function _scYDearest(types){const all=Object.keys(RIDE_PRICES).filter(ty=>ty!=='Own'),L=Array.isArray(types)?types.filter(ty=>all.includes(ty)):all;return Math.max(0,...L.map(ty=>Number(RIDE_PRICES[ty])||0));}
// A refusal in the desk's words: a role the server turns away, else what _gatedRpc made of it.
function _scYSay(err){return /ROLE_REFUSED/.test(String((err&&err.message)||''))?t('scYRoleNo'):((err&&err.said)||_rpcSay(err));}
// ── Tag grant dialog: permanent, or temporary via a duration / an explicit date range ──
function showTagGrantModal(cid,tid){
  // PIF and Banker: the company picker starts on the one a lapsed grant named, else on none (2026-11-19, 2026-11-26).
  const cp=_proCoTag(tid),old=cp?(S.customerTags||[]).find(ct=>ct.customer_id===cid&&ct.tag_id===tid):null;
  // A tag with a default length (settings.dur, 2026-12-20) opens on Temporary with that length.
  const dd=_tgCfg(_tgById(tid)).dur,dk=dd&&TG_DAYS[dd]?dd:'';
  S._tg={cid,tid,kind:dk?'temp':'perm',mode:'dur',dur:dk||'1w',start:todayStr(),today:true,end:'',dropComm:true,...(cp?_proCoState(cp,old&&old.note):{co:'',coOther:''})};
  renderTagGrantModal();
}
function _tgSet(k,v){if(!S._tg)return;S._tg[k]=v;renderTagGrantModal();if(k==='co'&&v==='_other'){const i=document.getElementById('pif-co-other');if(i)try{i.focus();}catch(_){}}}
function _tgCoType(v){if(S._tg)S._tg.coOther=v;}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderTagGrantModal_1(event,el){if(event.target===el){S._tg=null;closeConfirm();}}
function _on_renderTagGrantModal_2(event,el){S._tg=null;closeConfirm()}
function _on_renderTagGrantModal_3(event,el){_tgRivalFlip(st=>{st.dur=el.value;});}
function _on_renderTagGrantModal_4(event,el){_tgRivalFlip(st=>{st.start=el.value;});}
function _on_renderTagGrantModal_5(event,el){_tgRivalFlip(st=>{st.end=el.value;});}
// The days a temporary grant lasts, by its duration pill.
const TG_DAYS={'1d':1,'3d':3,'1w':7,'2w':14,'1m':30,'3m':90,'6m':180,'1y':365};
// The new grant's window as saveTagGrant writes it (ms; none for a permanent one), for the rival check: a Community grant and
// a Petromin or Victory Lap one may follow each other, never overlap (_tag_one_of_two, bug hunt 2026-11-10).
function _tgWin(st){
  if(!st||st.kind!=='temp')return null;
  const now=Date.now();
  if(st.mode==='dur')return{starts_at:now,expires_at:now+(TG_DAYS[st.dur]||7)*864e5};
  const s=st.today?now:Date.parse(String(st.start)+'T00:00:00+03:00'),e=st.end?Date.parse(String(st.end)+'T23:59:59.999+03:00'):NaN;
  return{starts_at:isNaN(s)?now:s,expires_at:isNaN(e)?null:e};
}
// A date or a duration changed: the dialog is drawn again only when that turns the rival warning on or off.
function _tgRivalFlip(fn){const st=S._tg;if(!st)return;const was=!!_tagRivalHeld(st.cid,st.tid,_tgWin(st));fn(st);if(was!==!!_tagRivalHeld(st.cid,st.tid,_tgWin(st)))renderTagGrantModal();}
function _on_renderTagGrantModal_6(event,el){S._tg=null;closeConfirm()}
function renderTagGrantModal(){
  const st=S._tg;if(!st)return;
  const m=document.getElementById('confirm-modal');if(!m)return;
  const tg=(S.tags||[]).find(x=>x.id===st.tid)||{};
  const cust=(S.customers||[]).find(c=>c.id===st.cid)||{};
  const DURS=['1d','3d','1w','2w','1m','3m','6m','1y'];
  const temp=st.kind==='temp';
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_renderTagGrantModal_1",_EV,_EL)}">
    <div class="confirm-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-tagAddTitle">
      <div class="chrome-dh10">
        <div class="chrome-dt" id="dlgt-tagAddTitle">${t('tagAddTitle')}</div>
        <button data-on-click="${_on("_on_renderTagGrantModal_2",_EV,_EL)}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button>
      </div>
      <div class="cmy-tg-who">
        ${_tagChip(tg,null,1)}
        <span class="cmy-tg-name">${esc(cust.name||'')}</span>
      </div>
      ${_proCoTag(st.tid)?_proCoPick(_proCoTag(st.tid),st,'_tgSet','_tgCoType'):''}
      ${st.tid===TAG_COMMUNITY&&_isBlacklisted(st.cid)?_tagBanWarn():''}
      ${_tagRivalHeld(st.cid,st.tid,_tgWin(st))?_tagOneOfTwoWarn(st.cid,st.tid,_tgWin(st)):''}
      ${st.tid===TAG_BLACKLIST&&_hasTagNow(st.cid,TAG_COMMUNITY)?`<label class="tag-ban-opt"><input type="checkbox"${st.dropComm?' checked':''} data-on-change="${_on("_tgSet","dropComm",_P("checked"))}">${esc(t('tagBlacklistDropComm'))}</label>`:''}
      <div class="cmy-tg-toggles">
        <button type="button" class="toggle-btn${!temp?' active':''} cmy-f1" aria-pressed="${(!temp)?'true':'false'}" data-on-click="${_on("_tgSet","kind","perm")}">${t('tagPermLabel')}</button>
        <button type="button" class="toggle-btn${temp?' active':''} cmy-f1" aria-pressed="${(temp)?'true':'false'}" data-on-click="${_on("_tgSet","kind","temp")}">${t('tagTempLabel')}</button>
      </div>
      ${temp?`
      <div class="cmy-tg-toggles">
        <button type="button" class="toggle-btn${st.mode==='dur'?' active':''} cmy-f1" aria-pressed="${(st.mode==='dur')?'true':'false'}" data-on-click="${_on("_tgSet","mode","dur")}">${t('tagDurationLabel')}</button>
        <button type="button" class="toggle-btn${st.mode==='dates'?' active':''} cmy-f1" aria-pressed="${(st.mode==='dates')?'true':'false'}" data-on-click="${_on("_tgSet","mode","dates")}">${t('tagDatesLabel')}</button>
      </div>
      ${st.mode==='dur'?`
      <div class="form-group cmy-mb14">
        <label>${t('tagDurationLabel')}</label>
        <select aria-label="${esc(t('tagDurationLabel'))}" data-on-change="${_on("_on_renderTagGrantModal_3",_EV,_EL)}">${DURS.map(d=>`<option value="${d}"${st.dur===d?' selected':''}>${t('tagDur'+d)}</option>`).join('')}</select>
      </div>`:`
      <div class="form-group cmy-mb12">
        <label>${t('tagStartDate')}</label>
        <input aria-label="${esc(t('tagStartDate'))}" type="date" value="${esc(st.today?todayStr():st.start)}"${st.today?' disabled class="cmy-o55"':''} data-on-change="${_on("_on_renderTagGrantModal_4",_EV,_EL)}">
        <label class="cmy-tg-today">
          <input type="checkbox"${st.today?' checked':''} data-on-change="${_on("_tgSet","today",_P("checked"))}" class="cmy-tg-cb">${t('tagTodayLabel')}
        </label>
      </div>
      <div class="form-group cmy-mb14">
        <label>${t('tagEndDate')}</label>
        <input aria-label="${esc(t('tagEndDate'))}" type="date" value="${esc(st.end)}" min="${esc(st.today||!st.start||String(st.start)<todayStr()?todayStr():st.start)}" data-on-change="${_on("_on_renderTagGrantModal_5",_EV,_EL)}">
      </div>`}`:''}
      <div class="chrome-dact">
        <button class="btn-secondary" data-on-click="${_on("_on_renderTagGrantModal_6",_EV,_EL)}">${t('cancelBtn')}</button>
        <button class="btn-primary chrome-mw100" data-on-click="${_on("saveTagGrant")}"${_tagRivalHeld(st.cid,st.tid,_tgWin(st))?' disabled':''}>${t('tagAddTitle')}</button>
      </div>
    </div>
  </div>`;
}
async function saveTagGrant(){
  const st=S._tg;if(!st||st.busy)return; // a second tap while the first is on its way inserted the row twice: the second was refused (duplicate key) and said so in red (2026-10-07)
  // Temporary grants fill the starts_at / expires_at window; a permanent one writes it empty, as the row goes in on
  // the table's key and takes the place of one of the same tag this device has not heard of (2026-11-10).
  const row={customer_id:st.cid,tag_id:st.tid,added_by:(_opName()||'staff').slice(0,60),added_at:Date.now()}; // who gave it: the operator (the staff review, 2026-10-28, S07-community2-01)
  if(st.kind==='temp'){
    if(st.mode==='dur'){
      row.starts_at=Date.now();row.expires_at=row.starts_at+(TG_DAYS[st.dur]||7)*864e5;
    }else{
      // The days are Riyadh's, the clock the chip prints them on and the one the rides run on.
      // Read on the device's clock, a grant made from a desk set to another timezone opened and
      // closed hours off (UTC+5: "until 30 Sep" ended at 21:59 on the 30th, before the evening ride).
      const start=st.today?Date.now():Date.parse(String(st.start)+'T00:00:00+03:00');
      if(!st.end){toast(t('tagEndRequired'),'error');return;}
      const end=Date.parse(String(st.end)+'T23:59:59.999+03:00'); // end date is inclusive
      if(isNaN(start)||isNaN(end)){toast(t('tagEndRequired'),'error');return;}
      if(end<=start){toast(t('tagEndAfterStart'),'error');return;}
      if(end<=Date.now()){toast(t('tagEndPast'),'error');return;} // a grant over before it is given (app68-6)
      row.starts_at=start;row.expires_at=end;
    }
  }
  // PIF and Banker: the company or bank the holder works at, or none (customer_tags.note; 2026-11-19, 2026-11-26).
  {const cp=_proCoTag(st.tid);if(cp){const co=_pifCoVal(st);if(co===null){toast(t(cp.ck+'CoNeed'),'error');return;}row.note=co||null;}}
  // Community or Petromin / Victory Lap, never both at once (2026-10-12, 2026-10-17): a rival grant is refused only when its
  // window and this one's share a moment from now on, as the database's _tag_one_of_two does (bug hunt 2026-11-10).
  if(_tagRivalHeld(st.cid,st.tid,row)){toast(t(_tagOneOfTwoKey(st.tid,_tagRivalHeld(st.cid,st.tid,row))),'error');return;}
  st.busy=true;
  try{
    const _wasVip=_houseTier({id:st.cid});
    // VIP, VVIP and Staff go through the on-the-house approval; the server writes it (a lapsed grant giving way there too).
    const vip=_isVipTid(st.tid)?await _scYVipSet([st.cid],true,row.starts_at!=null?{starts_at:row.starts_at,expires_at:row.expires_at}:null,st.tid):'absent';
    if(vip===null)return;
    if(vip!=='absent')_ctMerge(Array.isArray(vip.rows)?vip.rows:[]);
    else{
      // A lapsed grant of the same tag is still on file under the same key; the upsert, which writes the whole row, takes its
      // place in one write (app68-7: a delete first lost the lapsed grant when the second write did not land).
      const up={starts_at:null,expires_at:null,...row};
      if(await _wr(sb.from('customer_tags').upsert(up,{onConflict:'customer_id,tag_id'}),'grant tag'))return;
      _ctMerge([up]);
    }
    if(_houseTid(st.tid))await _vipChanged(st.cid,_wasVip);
    // Blacklisting a Community member takes the Community tag away too, unless the box was unticked.
    // A refused removal is said by _wr; the blacklist is given all the same, so the dialog closes and the
    // row shows it (it used to stay open, and a second tap was refused as a duplicate grant).
    if(st.tid===TAG_BLACKLIST&&st.dropComm&&_hasTagNow(st.cid,TAG_COMMUNITY)){
      if(!await _wr(sb.from('customer_tags').delete().eq('customer_id',st.cid).eq('tag_id',TAG_COMMUNITY),'grant tag'))
        S.customerTags=(S.customerTags||[]).filter(ct=>!(ct.customer_id===st.cid&&ct.tag_id===TAG_COMMUNITY));
    }
    S._tg=null;closeConfirm();
    if(!_amRepaintRow(st.cid))renderCommunity();
  }catch(e){toast((e&&e.message)||t('errServerError'),'error');}
  finally{st.busy=false;}
}
