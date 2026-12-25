function _bkFrameList(){const l=_optList('bike_frames').filter(x=>typeof x==='string');return l.length?l:FRAME_TYPES;}
function _frameLabel(f){return FRAME_TYPES.includes(f)?t('frame'+f):f;}
const _srt=a=>[...a].sort((x,y)=>String(x).localeCompare(String(y)));
async function _optAddBrand(name){return _optMerge('bike_brands',l=>l.some(b=>b&&b.name===name)?null:[...l,{name,models:[]}].sort((a,b)=>String(a&&a.name).localeCompare(String(b&&b.name))));}
async function _optAddModel(brand,model){
  if(!brand)return false;
  return _optMerge('bike_brands',items=>{
    const l=items.map(b=>({...b,models:Array.isArray(b&&b.models)?b.models:[]}));
    let b=l.find(x=>x.name===brand);if(b&&b.models.includes(model))return null;
    if(!b){b={name:brand,models:[]};l.push(b);}
    b.models=_srt([...b.models,model]);
    return l.sort((a,c)=>String(a.name).localeCompare(String(c.name)));
  });
}
async function _optAddGroupset(g){return _optMerge('bike_groupsets',items=>{const l=items.filter(x=>typeof x==='string');return l.includes(g)?null:_srt([...l,g]);});}
// The list editor: rename in place, ✕ to drop, add at the bottom. 'models' edits the chosen brand's.
function showOptListModal(kind){
  if(kind==='models'&&!S._bkBrand){toast(t('bkChooseBrandFirst'),'warning');return;}
  if(S._optEdit&&S._optEdit.kind===kind&&S._optEdit.brand===(S._bkBrand||''))return; // already open: keep what is being edited
  const items=kind==='brands'?_bkBrandNames():kind==='models'?_bkModelsFor(S._bkBrand):kind==='groupsets'?_bkGroupsetList():kind==='wheels'?_bkWheelList():kind==='brakes'?_bkBrakeList():_bkFrameList();
  S._optEdit={kind,brand:S._bkBrand||'',items:items.map(v=>({v,orig:v})),add:'',orig0:items.slice()}; // orig: which row this was, so a rename keeps what hangs off it
  renderOptListModal();
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderOptListModal_1(event,el){if(event.target===el)closeOptListModal()}
function _on_renderOptListModal_2(event,el,a0){S._optEdit.items[a0].v=el.value}
function _on_renderOptListModal_3(event,el,a0){S._optEdit.items.splice(a0,1);renderOptListModal()}
function _on_renderOptListModal_4(event,el){S._optEdit.add=el.value}
function _on_renderOptListModal_5(event,el){if(event.key==='Enter'){event.preventDefault();_optListAdd();}}
function renderOptListModal(){
  const m=document.getElementById('optlist-modal'),o=S._optEdit;if(!m)return;
  if(!o){m.style.display='none';m.innerHTML='';return;}
  const title=o.kind==='brands'?t('bikeBrand'):o.kind==='models'?t('optModelsOf').replace('{0}',S._bkBrand):o.kind==='groupsets'?t('bikeGroupset'):o.kind==='wheels'?t('bikeWheelSize'):o.kind==='brakes'?t('bikeBrakes'):t('bikeFrameTypeLabel');
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_renderOptListModal_1",_EV,_EL)}">
    <div class="modal-box flt-obox" role="dialog" aria-modal="true" aria-labelledby="dlgt-optListTitle">
      <div class="modal-title" id="dlgt-optListTitle">${t('optListTitle').replace('{0}',esc(title))}</div>
      <div class="flt-onote">${t('optNote')}</div>
      <div id="optlist-rows" class="flt-orows">
        ${o.items.length?o.items.map((it,i)=>`<div class="flt-orow"><input type="text" value="${esc(o.kind==='frames'?_frameLabel(it.v):it.v)}" aria-label="${esc(it.orig||it.v)}" class="flt-f1" data-on-input="${_on("_on_renderOptListModal_2",_EV,_EL,i)}"><button type="button" class="btn-sm btn-muted" aria-label="${t('deleteBtn')||'Delete'} ${esc(it.orig||it.v)}" data-on-click="${_on("_on_renderOptListModal_3",_EV,_EL,i)}">✕</button></div>`).join(''):`<div class="flt-oempty">${t('optEmpty')}</div>`}
      </div>
      <div class="flt-oadd"><input aria-label="${esc(t('optAddItem'))}" id="optlist-add" type="text" placeholder="${esc(t('optAddItem'))}" value="${esc(o.add)}" class="flt-f1" data-on-input="${_on("_on_renderOptListModal_4",_EV,_EL)}" data-on-keydown="${_on("_on_renderOptListModal_5",_EV,_EL)}"><button type="button" class="btn-secondary" data-on-click="${_on("_optListAdd")}" aria-label="${esc(t('optAddItem'))}">+</button></div>
      <div class="modal-footer">
        <button class="btn-secondary" data-on-click="${_on("closeOptListModal")}">${t('cancelBtn')}</button>
        <button id="optlist-save" class="btn-primary" data-on-click="${_on("_optListSave")}">${t('saveBtn')}</button>
      </div>
    </div></div>`;
}
function _optListAdd(){const o=S._optEdit;if(!o)return;const v=String(o.add||'').trim();if(!v)return;if(!o.items.some(it=>it.v===v))o.items.push({v,orig:null});o.add='';renderOptListModal();setTimeout(()=>document.getElementById('optlist-add')?.focus(),60);}
function closeOptListModal(){S._optEdit=null;renderOptListModal();}
async function _optListSave(){
  const o=S._optEdit;if(!o)return;
  const seen=new Set();const rows=o.items.map(it=>({v:String(it.v||'').trim(),orig:it.orig})).filter(it=>it.v&&!seen.has(it.v)&&seen.add(it.v));
  const items=rows.map(it=>it.v);
  // The form's own pick follows a rename (2026-10-07): it was cleared like a removed entry, and the
  // bike open in the form then saved with no brand (and no model), or no groupset, wheel, brake, frame.
  const ren=v=>{const r=v?rows.find(it=>it.orig===v):null;return r?r.v:v;};
  // Cleared only when it was in the list and is gone from it (the bug hunt, 2026-11-10): a value the list never held - shown
  // all the same (_bkFieldHtml), as an imported brake 'Disc' - was cleared too, and the bike saved with no brake or wheel.
  // The list as it opened (bug hunt 2026-11-11): read from the rows left, an entry dropped with the cross was not
  // in it, so the form kept it and the bike's save put it back on the list.
  const before=new Set((o.orig0||o.items.map(it=>it.orig)).filter(Boolean)),gone=v=>!!v&&before.has(v)&&!items.includes(v);
  let ok=true;
  // Written onto the list as the database holds it now (bug hunt 2026-12-09): a blind write of the list as it opened wiped
  // the entries another device had added meanwhile. Those (not in the list as it opened, not typed here) are kept.
  const extra=cur=>cur.filter(x=>typeof x==='string'&&!before.has(x)&&!items.includes(x));
  const flat=(key,sort)=>_optMerge(key,cur=>{const l=[...items,...extra(cur)];return sort?_srt(l):l;});
  const mods=b=>b&&Array.isArray(b.models)?b.models:[];
  if(o.kind==='brands'){
    const prev=_optList('bike_brands');
    ok=await _optMerge('bike_brands',cur=>{
      const l=rows.map(it=>{const was=it.orig?(cur.find(b=>b&&b.name===it.orig)||prev.find(b=>b&&b.name===it.orig)):null;return{name:it.v,models:mods(was)};});
      cur.forEach(b=>{if(b&&b.name&&!before.has(b.name)&&!items.includes(b.name))l.push({...b,models:mods(b)});});
      return l.sort((a,b)=>String(a.name).localeCompare(String(b.name)));
    });
    if(!ok)return;
    S._bkBrand=ren(S._bkBrand);
    if(gone(S._bkBrand)){S._bkBrand='';S._bkModel='';}
  }else if(o.kind==='models'){
    const brand=S._bkBrand;
    ok=await _optMerge('bike_brands',cur=>{
      const b0=cur.find(b=>b&&b.name===brand),ms=_srt([...items,...extra(mods(b0))]);
      const l=cur.map(b=>b&&b.name===brand?{...b,models:ms}:b);
      // a brand the list does not hold (the form shows it anyway, _bkFieldHtml) joins it with these
      // models: they were dropped and the editor closed as if saved (2026-10-07)
      if(!b0)l.push({name:brand,models:ms}),l.sort((a,c)=>String(a&&a.name).localeCompare(String(c&&c.name)));
      return l;
    });
    if(!ok)return;
    S._bkModel=ren(S._bkModel);
    if(gone(S._bkModel))S._bkModel='';
  }else if(o.kind==='groupsets'){ok=await flat('bike_groupsets',true);if(!ok)return;S._bkGroupset=ren(S._bkGroupset);if(gone(S._bkGroupset))S._bkGroupset='';}
  else if(o.kind==='wheels'){ok=await flat('bike_wheels');if(!ok)return;S._bkWheel=ren(S._bkWheel);if(gone(S._bkWheel))S._bkWheel='';}
  else if(o.kind==='brakes'){ok=await flat('bike_brakes');if(!ok)return;S._bkBrake=ren(S._bkBrake);if(gone(S._bkBrake))S._bkBrake='';}
  else{ok=await flat('bike_frames');if(!ok)return;S._bkFrame=ren(S._bkFrame);if(gone(S._bkFrame))S._bkFrame='';}
  if(!ok)return;
  closeOptListModal();renderBikes();
}
function _optEditBtn(kind){return`<button type="button" class="opt-edit" title="${esc(t('optEditList'))}" aria-label="${esc(t('optEditList'))}" data-on-click="${_on("showOptListModal",kind)}">✎</button>`;}
function _bkSelChange(id,val){
  if(val==='__add__'){
    // What the field held, for Cancel to put back (2026-10-07): it used to come back empty, and a
    // bike edited past a mistaken "+ Add new" was saved without its brand / model / groupset.
    S._bkAddWas={...(S._bkAddWas||{}),[id]:{'bk-brand':S._bkBrand,'bk-model':S._bkModel,'bk-groupset':S._bkGroupset,'bk-wheel':S._bkWheel,'bk-brake':S._bkBrake}[id]||''};
    if(id==='bk-brand'){S._bkBrand='';S._bkBrandAdd=true;}
    else if(id==='bk-model'){S._bkModel='';S._bkModelAdd=true;}
    else if(id==='bk-groupset'){S._bkGroupset='';S._bkGroupsetAdd=true;}
    else if(id==='bk-wheel'){S._bkWheel='';S._bkWheelAdd=true;}
    else if(id==='bk-brake'){S._bkBrake='';S._bkBrakeAdd=true;}
    renderBikes();
    setTimeout(()=>document.getElementById(id)?.focus(),50);
  }else{
    if(id==='bk-brand'){if(S._bkBrand!==val){S._bkModel='';if(S._bkAddWas)S._bkAddWas['bk-model']='';}S._bkBrand=val;renderBikes();} // models hang off the brand
    else if(id==='bk-model')S._bkModel=val;
    else if(id==='bk-groupset')S._bkGroupset=val;
    else if(id==='bk-wheel')S._bkWheel=val;
    else if(id==='bk-brake')S._bkBrake=val;
  }
}
async function _bkOptSave(id){
  const el=document.getElementById(id);
  const v=(el?el.value:'').trim();
  if(!v)return;
  if(id==='bk-brand'){if(!await _optAddBrand(v))return;S._bkBrand=v;S._bkModel='';S._bkBrandAdd=false;}
  else if(id==='bk-model'){if(!S._bkBrand){toast(t('bkChooseBrandFirst'),'warning');return;}if(!await _optAddModel(S._bkBrand,v))return;S._bkModel=v;S._bkModelAdd=false;}
  else if(id==='bk-groupset'){if(!await _optAddGroupset(v))return;S._bkGroupset=v;S._bkGroupsetAdd=false;}
  else if(id==='bk-wheel'){if(!await _optAddSimple('bike_wheels',_bkWheelList(),v))return;S._bkWheel=v;S._bkWheelAdd=false;}
  else if(id==='bk-brake'){if(!await _optAddSimple('bike_brakes',_bkBrakeList(),v))return;S._bkBrake=v;S._bkBrakeAdd=false;}
  renderBikes();
}
function _bkOptCancel(id){
  const was=(S._bkAddWas||{})[id]||''; // the value before "+ Add new" (_bkSelChange)
  if(id==='bk-brand'){S._bkBrandAdd=false;S._bkBrand=was;}
  else if(id==='bk-model'){S._bkModelAdd=false;S._bkModel=was;}
  else if(id==='bk-groupset'){S._bkGroupsetAdd=false;S._bkGroupset=was;}
  else if(id==='bk-wheel'){S._bkWheelAdd=false;S._bkWheel=was;}
  else if(id==='bk-brake'){S._bkBrakeAdd=false;S._bkBrake=was;}
  renderBikes();
}
