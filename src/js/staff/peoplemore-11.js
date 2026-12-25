function _acImgPut(){const M=S._acImg||{};for(const el of document.querySelectorAll('img[data-acph]')){const v=M[el.getAttribute('data-acph')];if(v&&/^data:image\/jpeg;/.test(v)&&!el.getAttribute('src'))el.src=v;}}
async function _acImgRead(ids){
  const M=S._acImg=S._acImg||{};
  ids=[...new Set(ids)].filter(id=>id&&!(id in M)&&!_acImgGo.has(id));
  for(let i=0;i<ids.length;i+=6){
    const part=ids.slice(i,i+6);part.forEach(id=>_acImgGo.add(id));
    let r;try{r=await sb.from('hub_photos').select('id,img').in('id',part);}catch(e){r=null;}
    part.forEach(id=>_acImgGo.delete(id));
    if(r&&!r.error){const got=new Map((r.data||[]).map(x=>[String(x.id),x.img||'']));part.forEach(id=>{M[id]=got.get(String(id))||'';});_acImgPut();} // a failed read is not kept: the next pass asks again
  }
}
function _acImgs(){
  S._acImg=S._acImg||{};
  _acImgPut();
  if(_acImgIo){try{_acImgIo.disconnect();}catch(e){}_acImgIo=null;}
  const els=[...document.querySelectorAll('img[data-acph]')].filter(el=>!(el.getAttribute('data-acph') in S._acImg));
  const lazy=window.IntersectionObserver?els.filter(el=>!el.hasAttribute('data-acnow')):[];
  _acImgRead(els.filter(el=>!lazy.includes(el)).map(el=>el.getAttribute('data-acph')));
  if(!lazy.length)return;
  const io=_acImgIo=new IntersectionObserver(es=>{const ids=[];es.forEach(e=>{if(e.isIntersecting){io.unobserve(e.target);ids.push(e.target.getAttribute('data-acph'));}});if(ids.length)_acImgRead(ids);},{rootMargin:'200px'});
  lazy.forEach(el=>io.observe(el));
}
async function _acPhotoOk(id){
  const r=await sb.from('hub_photos').update({status:'approved',reported_at:null,report_reason:null,decided_by:(_opName()||'Staff').slice(0,60),decided_at:new Date().toISOString()}).eq('id',id);
  if(_writeErr(r,'approve photo'))return;
  const p=S._ac.photos.find(x=>x.id===id);if(p){p.status='approved';p.reported_at=null;}renderCommunity();
}
async function _acPhotoNo(id){
  if(!_acArm('ph'+id))return;
  const r=await sb.from('hub_photos').update({status:'rejected',img:null,decided_by:(_opName()||'Staff').slice(0,60),decided_at:new Date().toISOString()}).eq('id',id); // the picture itself is deleted
  if(_writeErr(r,'reject photo'))return;
  S._ac.photos=S._ac.photos.filter(x=>x.id!==id);if(S._acImg)delete S._acImg[id];renderCommunity();
}
// ── the welcome
function _acWelcomeHtml(){
  const from=Date.now()-30*864e5,members=(S.customers||[]).filter(c=>_ttIsMember(c.id)).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
  const byId=new Map((S.customers||[]).map(c=>[c.id,c]));
  const fresh=(S.customerTags||[]).filter(ct=>ct.tag_id==='tag_saturday'&&_tagActive(ct)&&Number(ct.added_at)>from).map(ct=>byId.get(ct.customer_id)).filter(Boolean);
  const buddy=cid=>(S._ac.welcome.find(w=>w.customer_id===cid)||{}).buddy_id||'';
  // A closed list holds its own buddy alone; every member is written into it when it is first touched (_acBudFill).
  // Each new member's list held every member, so a big intake drew new members x members options on every repaint
  // (full review 2026-12-22, app72-8).
  _acBudList=members;const isM=new Set(members.map(m=>m.id));
  const list=c=>{const b=buddy(c.id),m=b&&b!==c.id&&isM.has(b)?byId.get(b):null;return m?`<option value="${esc(m.id)}" selected>${esc(m.name||'—')}</option>`:'';};
  const can=_editOk('community'); // app72-6: a view-only account reads the buddy's name
  return`<div class="tg-sub">${t('acNewMembers')}</div>`+(fresh.map(c=>`<div class="tg-row" data-new="${esc(c.id)}"><span class="tg-who"><strong>${esc(c.name||'—')}</strong></span>
    ${can?`<select aria-label="${esc(t('acBuddy'))}" data-acbud="${esc(c.id)}" data-on-focus="${_on('_acBudFill',_EL)}" data-on-mousedown="${_on('_acBudFill',_EL)}" data-on-change="${_on('_acBuddySet',c.id,_P('value'))}"><option value="">${t('acNoBuddy')}</option>${list(c)}</select>`:`<span class="am-meta">${esc(buddy(c.id)?(byId.get(buddy(c.id))||{}).name||'—':t('acNoBuddy'))}</span>`}</div>`).join('')||_emptyState(t('acNone')));
}
let _acBudList=[];
function _acBudFill(sel){
  if(!sel||sel.tagName!=='SELECT'||sel._acOn)return;sel._acOn=1;
  const me=sel.getAttribute('data-acbud'),cur=sel.value;
  sel.innerHTML=`<option value="">${t('acNoBuddy')}</option>`+_acBudList.map(m=>m.id===me?'':`<option value="${esc(m.id)}">${esc(m.name||'—')}</option>`).join('');
  sel.value=cur;
}
async function _acBuddySet(cid,bid){
  if(!bid){const r=await sb.from('member_welcome').delete().eq('customer_id',cid);if(_writeErr(r,'clear buddy'))return;S._ac.welcome=S._ac.welcome.filter(w=>w.customer_id!==cid);return;}
  const row={customer_id:cid,buddy_id:bid,assigned_by:(_opName()||'Staff').slice(0,60),assigned_at:new Date().toISOString()};
  const r=await sb.from('member_welcome').upsert(row,{onConflict:'customer_id'});if(_writeErr(r,'set buddy'))return;
  S._ac.welcome=[...S._ac.welcome.filter(w=>w.customer_id!==cid),row];
}
// Hide / Unhide a tag (2026-11-08): it moves to Hidden with every holder kept, and back. A plain staff update, as its
// name; until the database has the column (20261108100000) the button says so.
function _tagHideOk(){const ts=S.tags||[];return !ts.length||ts.some(tg=>'hidden_at' in tg);}
async function _tagHidePut(id,on){
  const tg=(S.tags||[]).find(x=>x.id===id);if(!tg)return false;
  const upd=on?{hidden_at:new Date().toISOString(),hidden_by:_opName().slice(0,120)||null}:{hidden_at:null,hidden_by:null},prev={hidden_at:tg.hidden_at||null,hidden_by:tg.hidden_by||null};
  const put=v=>{S.tags=(S.tags||[]).map(x=>x.id===id?{...x,...v}:x);};
  put(upd);renderCommunity(); // paint first
  if(await _wr(sb.from('tags').update(upd).eq('id',id),'tag hide')){put(prev);renderCommunity();return false;}
  return true;
}
async function _tagHide(id,on){
  const tg=(S.tags||[]).find(x=>x.id===id);if(!tg||_tagHidden(tg)===!!on)return;
  if(!_tagHideOk()){toast(t('auNoDb'),'warning');return;}
  if(on&&S.amTagFilter===id)S.amTagFilter='';
  if(!(await _tagHidePut(id,on)))return;
  const msg=t(on?'tgArchivedToast':'tgRestoredToast').replace('{0}',()=>tg.name||'');
  pushUndo(msg,async()=>{if(!(await _tagHidePut(id,!on)))return false;});
  toast(msg,'success');
}
function _tgHidOpen(){S._tgHidOpen=!S._tgHidOpen;renderCommunity();}
function _commTags(){
  const ord=(a,b)=>(b.auto_grant?1:0)-(a.auto_grant?1:0)||String(a.name).localeCompare(String(b.name));
  const tagRow=tg=>{
    const cnt=(S.customerTags||[]).filter(ct=>ct.tag_id===tg.id&&_tagActive(ct)).length,hid=_tagHidden(tg);
    const hidLine=hid?t('apHiddenOn').replace('{0}',()=>esc(fmtStamp(tg.hidden_at)))+(tg.hidden_by?' · '+t('flgBy').replace('{0}',()=>esc(tg.hidden_by)):'')+' · ':'';
    // The row is the Holders button (people round 2026-12-17, item 18); Edit, Archive (was Hide) and Delete are in its ⋯.
    const open=S._tgOpenId===tg.id,more=_rowMenu('tag:'+tg.id,[hid?null:{label:esc(t('editBtn')),act:()=>openTagEdit(tg.id),cls:'tg-edit'},
      {label:esc(t(hid?'tgRestore':'tgArchive')),act:()=>_tagHide(tg.id,!hid),cls:'tg-hide'},
      tg.locked||(!isAdmin()&&_tgAdminOnly(tg))?null:{label:esc(t('deleteBtn')),act:()=>deleteTag(tg.id),danger:true,cls:'tg-del'}],tg.name,tg.name);
    return `<div class="am-tag-row tg-rowbtn${open?' tg-open':''}">
      <button type="button" class="tg-main" aria-expanded="${open?'true':'false'}" aria-label="${esc(t('tgHoldersBtn')+' · '+(tg.name||''))}" data-on-click="${_on("_tgOpen",tg.id)}">${_tagChip(tg)}
      <span class="am-meta">${tg.auto_grant?t('amAutoTag')+' · ':''}${hidLine}${t('amHolders').replace('{0}',cnt)}${_tgShow(tg,'rep')?'':' · '+t('tgcNotInRep')}${_tgFree(tg.id)?' · '+t(_tgFree(tg.id)==='all'?'tgcFreeAllRow':'tgcFreeBikesRow'):''}${_tgAdminOnly(tg)?' · '+t('tgcAdminGives'):''}</span></button>
      <div class="cmy-am-tacts">${more}</div>
    </div>${open?_tgHoldersHtml(tg):''}`;
  };
  const tagRows=_tagsShown().sort(ord).map(tagRow).join('')||_emptyState(t('amNoTags'));
  // The hidden ones under a button of their own, closed until asked for.
  const hidden=(S.tags||[]).filter(_tagHidden).sort(ord);
  const hidRows=hidden.length?`<button type="button" class="btn-sm ${S._tgHidOpen?'btn-primary':'btn-secondary'} cmy-mt12" aria-expanded="${S._tgHidOpen?'true':'false'}" data-on-click="${_on("_tgHidOpen")}">${t('tgArchived')} (${hidden.length})</button>${S._tgHidOpen?hidden.map(tagRow).join(''):''}`:'';
  const tagPanel=`<div class="form-section cmy-mt0">
    <h2 class="form-title">${t('amTagsTitle')}</h2>
    ${tagRows}
    ${hidRows}
    <button class="btn-secondary cmy-mt12" data-on-click="${_on("openTagEdit","")}">+ ${t('amNewTag')}</button>
  </div>`;
  _tgSidePaint();
  return tagPanel;
}
