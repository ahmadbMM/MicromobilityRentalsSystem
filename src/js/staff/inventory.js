// Inventory category/brand dropdowns with a custom-add button
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__invSelHtml_1(event,el,a0){if(event.key==='Enter'){event.preventDefault();_invOptSave(a0)}}
// aria: the field's name. Its label above is not tied to it (one label serves the select and the
// text box that replaces it), so both were unnamed for a screen reader (2026-10-05).
function _invSelHtml(id,value,addMode,options,addLabel,aria){
  if(addMode){
    return`<div class="iv-row6">
      <input id="${id}" type="text" value="${esc(value==='__pending__'?'':value)}" placeholder="${addLabel}" class="iv-f1" aria-label="${esc(addLabel)}"
        data-on-keydown="${_on("_on__invSelHtml_1",_EV,_EL,id)}">
      <button class="btn-primary iv-ok" data-on-click="${_on("_invOptSave",id)}" aria-label="${esc(t('saveBtn'))}">${_tk(16)}</button>
      <button class="btn-secondary iv-no" data-on-click="${_on("_invOptCancel",id)}" aria-label="${t('cancelBtn')}">${_artIcon('close',11)}</button>
    </div>`;
  }
  return`<select id="${id}" aria-label="${esc(aria||addLabel)}" data-on-change="${_on("_invSelChange",id,_P("value"))}">
    ${options.map(o=>`<option value="${esc(o.v)}"${o.v===value?' selected':''}>${esc(o.l)}</option>`).join('')}
    <option value="__add__">+ ${addLabel}</option>
  </select>`;
}
function _invSelChange(id,val){
  if(val==='__add__'){
    if(id==='inv-cat'){S._invCatAdd=true;S._invCat='__pending__';}
    else if(id==='inv-flav'){S._invFlavAdd=true;S._invFlav='__pending__';}
    else if(id==='inv-subtype'){S._invSubtypeAdd=true;S._invSubtype='__pending__';}
    else{S._invBrandAdd=true;S._invBrand='__pending__';}
    renderInventory();setTimeout(()=>document.getElementById(id)?.focus(),50);return;
  }
  if(id==='inv-cat'){S._invCat=val;if(val==='ProteinSnacks'&&!S._invSubtype)S._invSubtype=_defaultSubtype();renderInventory();} // picking Protein Snacks reveals the Type dropdown; pre-select a type
  else if(id==='inv-subtype'){S._invSubtype=val;}
  else if(id==='inv-flav'){S._invFlav=val;}
  else{S._invBrand=val;const _list=((S.invFlavoursByBrand||{})[val||''])||[];if(S._invFlav&&!_list.includes(S._invFlav))S._invFlav='';renderInventory();} // flavours are per-brand: refresh the list, drop a flavour that doesn't belong to the new brand
}
function _defaultSubtype(){return[...PROTEIN_SUBTYPES,...(S.proteinSubtypes||[])][0]||'';}
function _invOptSave(id){
  const v=(document.getElementById(id)?.value||'').trim();
  if(!v){_invOptCancel(id);return;}
  const isSupp=(S.invSection==='supplements');
  if(id==='inv-cat'){
    const listKey=isSupp?'invCatsSupp':'invCatsEquip',presets=isSupp?SUPP_CATS:EQUIP_CATS;
    if(!presets.includes(v)&&!(S[listKey]||[]).includes(v)){S[listKey]=[...(S[listKey]||[]),v];_devOptSave(listKey);}
    S._invCat=v;S._invCatAdd=false;
  }else if(id==='inv-flav'){
    if(_badFlav(v)){_invOptCancel(id);return;}
    const _bk=S._invBrand||'';const _m=S.invFlavoursByBrand||{};if(!((_m[_bk]||[]).includes(v))){_m[_bk]=[...(_m[_bk]||[]),v];S.invFlavoursByBrand=_m;_devOptSave('invFlavoursByBrand');}
    S._invFlav=v;S._invFlavAdd=false;
  }else if(id==='inv-subtype'){
    if(!_subtypeKey(v)){_formErr(id,t('invTypeLatin'));return;} // stored as Protein<Type>: English letters only (_invResolveCat)
    _rememberSubtype(v);S._invSubtype=v;S._invSubtypeAdd=false;
  }else{
    const listKey=isSupp?'invBrandsSupp':'invBrandsEquip';
    if(!(S[listKey]||[]).includes(v)){S[listKey]=[...(S[listKey]||[]),v];_devOptSave(listKey);}
    S._invBrand=v;S._invBrandAdd=false;
    if(S._invFlav&&!(((S.invFlavoursByBrand||{})[v]||[]).includes(S._invFlav)))S._invFlav=''; // new brand has its own flavour list
  }
  renderInventory();
}
function _invOptCancel(id){
  if(id==='inv-cat'){S._invCatAdd=false;if(S._invCat==='__pending__')S._invCat=(S.invSection==='supplements'?'ProteinSnacks':'Helmet');}
  else if(id==='inv-flav'){S._invFlavAdd=false;if(S._invFlav==='__pending__')S._invFlav='';}
  else if(id==='inv-subtype'){S._invSubtypeAdd=false;if(S._invSubtype==='__pending__')S._invSubtype=_defaultSubtype();}
  else{S._invBrandAdd=false;if(S._invBrand==='__pending__')S._invBrand='';}
  renderInventory();
}
// Share the reorder list (low / out-of-stock items with suggested amounts) via WhatsApp so staff can send it straight to a supplier.
// sec: the section whose reorder card was tapped, so the supplements supplier is not sent the helmets (bug hunt 2026-11-10,
// app40-11), in the card's order; none: every section, as before.
function _shareReorderList(sec){
  const sold=(typeof _itemSoldUnits==='function')?_itemSoldUnits():{};
  const ro=(S.inventory||[]).filter(i=>!sec||_isSuppCat(i.category)===(sec==='supplements')).filter(i=>{const q=Number(i.qty)||0,lo=Number(i.low_threshold)||0;return q<=0||(lo>0&&q<=lo);})
    .filter(i=>!_inoOf(i.id).length) // ordered already, and on its way (2026-12-30)
    .map(i=>{const q=Number(i.qty)||0,lo=Number(i.low_threshold)||0,s=sold[i.id]||0;const need=_reorderNeed(q,lo,s);return{i,q,s,need};})
    .sort((a,b)=>sec?(b.s-a.s||a.q-b.q):(b.need-a.need));
  if(!ro.length){toast(t('reorderNone'),'info');return;}
  const lines=ro.map(({i,q,need})=>`- ${i.name}${i.brand?' ('+i.brand+')':''}: ${t('invQty')} ${q} → +${need}`);
  const txt=t('reorderShareTitle')+'\n\n'+lines.join('\n');
  try{window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank');}catch(e){}
  _inoAsk(ro);
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderInventory_1(event,el){S._invName=el.value}
function _on_renderInventory_2(event,el){S._invMl=el.value}
function _on_renderInventory_3(event,el){S._invQty=el.value}
function _on_renderInventory_4(event,el){S._invLow=el.value}
function _on_renderInventory_5(event,el){S._invPrice=el.value}
function _on_renderInventory_6(event,el){S._invFree=!S._invFree;renderInventory()}
function _on_renderInventory_7(event,el){S._invCost=el.value}
function _on_renderInventory_8(event,el){pickImage(el,u=>{S._invPhoto=u;renderInventory();},400,true)}
function _on_renderInventory_9(event,el){S._invPhoto='';renderInventory()}
function _on_renderInventory_10(event,el){S._invNutriOpen=!S._invNutriOpen;renderInventory()}
function _on_renderInventory_11(event,el){S._invNutri.serving=el.value}
function _on_renderInventory_12(event,el,a0){S._invNutri[a0]=el.value}
function _on_renderInventory_13(event,el){S._invNutri.ingredients=el.value}
function _on_renderInventory_14(event,el,a0){S.invCounts[a0]=el.value}
function _on_renderInventory_15(event,el){S.invSearch=el.value;_debRender('inv',renderInventory)}
function _on_renderInventory_16(event,el){S.invSort=el.value;renderInventory()}
function _on_renderInventory_17(event,el){S.invStock=el.value;renderInventory()}
function _on_renderInventory_18(event,el){S.invBrand=el.value;renderInventory()}
function _invSupIn(v){S._invSup=v;}
function renderInventory(){
  _stLoad('inventory');
  _pushNav(); // the address follows the view (Bikes / Supplements / Equipment)
  _inoLoad(); // what was ordered and is on its way, at most once a minute
  _invXLoad(); // cost, supplier and expiry (staff_inventory_extras), at most once a minute
  _keepScroll(); // keep scroll position across the in-place rebuild
  const el=document.getElementById('tab-inventory');if(!el)return;
  try{_sanitizeFlavours();}catch(e){}
  const items=[...(S.inventory||[])].sort((a,b)=>(a.category||'').localeCompare(b.category||'')||(a.name||'').localeCompare(b.name||''));
  const lowItems=items.filter(i=>(Number(i.qty)||0)<=(Number(i.low_threshold)||0));
  const isEdit=!!S.editInvId;
  const sec=S.invSection||'bikes';
  const isSupp=sec==='supplements';
  const presetCats=isSupp?SUPP_CATS:EQUIP_CATS;
  // Options = this device's saved lists PLUS whatever the data already uses, so custom categories/brands created on another device still appear
  const secItems=(S.inventory||[]).filter(i=>_isSuppCat(i.category)===isSupp);
  // Protein sub-type leaves (ProteinCookies…) never appear as their own category option — they live in the Type dropdown under "Protein Snacks"
  const customCats=[...new Set([...(isSupp?(S.invCatsSupp||[]):(S.invCatsEquip||[])),...secItems.map(i=>i.category).filter(c=>c&&!presetCats.includes(c)&&_catParent(c)!=='ProteinSnacks')])];
  const brandList=[...new Set([...(isSupp?(S.invBrandsSupp||[]):(S.invBrandsEquip||[])),...secItems.map(i=>i.brand).filter(Boolean)])];
  const catOptions=[...presetCats.map(c=>({v:c,l:_invCatLabel(c)})),...customCats.map(c=>({v:c,l:c}))];
  const brandOptions=[{v:'',l:t('invNoBrand')},...brandList.map(b=>({v:b,l:b}))];
  const catField=_invSelHtml('inv-cat',S._invCat,S._invCatAdd,catOptions,t('addCustomCatLabel'),t('invCategory'));
  const brandField=_invSelHtml('inv-brand',S._invBrand,S._invBrandAdd,brandOptions,t('addCustomBrandLabel'),t('invBrand'));
  // Type dropdown (only under Protein Snacks): defaults + this device's list + any Type already used in the data
  const subtypeList=[...new Set([...PROTEIN_SUBTYPES,...(S.proteinSubtypes||[]),...(S.inventory||[]).map(i=>_leafSubtype(i.category)).filter(Boolean)])];
  // An item in the bare Protein Snacks (no Type) opens on "No type": it opened on the first Type, and any save of the
  // item then moved it there (bug hunt 2026-11-10).
  const subtypeField=_invSelHtml('inv-subtype',S._invSubtype,S._invSubtypeAdd,[...(S._invSubtype===''?[{v:'',l:t('invNoType')}]:[]),...subtypeList.map(s=>({v:s,l:s}))],t('addCustomTypeLabel'),t('invProteinType'));
  const showSubtype=isSupp&&S._invCat==='ProteinSnacks';
  const flavOptions=[{v:'',l:t('invNoFlavour')},...[...new Set([...((S.invFlavoursByBrand||{})[S._invBrand||'']||[]),...(S.inventory||[]).filter(i=>(i.brand||'')===(S._invBrand||'')&&i.flavour).map(i=>i.flavour)])].filter(f=>!_badFlav(f)).map(f=>({v:f,l:f}))];
  const flavourField=_invSelHtml('inv-flav',S._invFlav,S._invFlavAdd,flavOptions,t('addCustomFlavLabel'),t('invFlavour'));
  const addForm=(S.showAddInv||isEdit)?`<div class="inline-form">
    <h2 class="form-title">${isEdit?t('editBtn'):t('invAddBtn')}</h2>
    <div class="form-row">
      <div class="form-group"><label for="inv-name">${t('invItemName')}</label><input type="text" id="inv-name" value="${esc(S._invName)}" data-on-input="${_on("_on_renderInventory_1",_EV,_EL)}" placeholder="${t('phInvName')}"></div>
      <div class="form-group"><label>${t('invBrand')}</label>${brandField}</div>
    </div>
    ${isSupp?`<div class="form-row"><div class="form-group${_isDrinkCat(S._invCat)?'':' full'}"><label>${t('invFlavour')}</label>${flavourField}</div>${_isDrinkCat(S._invCat)?`<div class="form-group"><label for="inv-ml">${t('invVolumeMl')}</label><input id="inv-ml" type="text" data-num inputmode="numeric" min="0" step="1" value="${esc(S._invMl)}" data-on-input="${_on("_on_renderInventory_2",_EV,_EL)}" placeholder="${t('invVolumeMlPh')}"></div>`:''}</div>`:''}
    <div class="form-row">
      <div class="form-group"><label>${t('invCategory')}</label>${catField}</div>
      <div class="form-group"><label for="inv-qty">${t('invQty')}</label><input id="inv-qty" type="text" data-num inputmode="numeric" min="0" value="${esc(S._invQty)}" data-on-input="${_on("_on_renderInventory_3",_EV,_EL)}"></div>
    </div>
    ${showSubtype?`<div class="form-row"><div class="form-group full"><label>${t('invProteinType')}</label>${subtypeField}</div></div>`:''}
    <div class="form-row">
      <div class="form-group"><label for="inv-low">${t('invLowAt')}</label><input id="inv-low" type="text" data-num inputmode="numeric" min="0" value="${esc(S._invLow)}" data-on-input="${_on("_on_renderInventory_4",_EV,_EL)}" placeholder="0"></div>
      <div class="form-group"><label for="inv-price">${t('invPrice')}</label><div class="iv-row6"><input id="inv-price" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${esc(S._invPrice)}" data-on-input="${_on("_on_renderInventory_5",_EV,_EL)}" placeholder="${S._invFree?t('invFree'):'0'}" ${S._invFree?'disabled':''} class="${S._invFree?'iv-f1-dim':'iv-f1'}"><button type="button" data-on-click="${_on("_on_renderInventory_6",_EV,_EL)}" aria-pressed="${S._invFree}" class="${S._invFree?'iv-free-on':'iv-free'}">${t('invFree')}</button></div></div>
    </div>
    ${_can('costs')?`<div class="form-row"><div class="form-group full"><label for="inv-cost">${t('invCost')} <span class="iv-hint">${t('invCostHint')}</span></label><input id="inv-cost" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${esc(S._invCost)}" data-on-input="${_on("_on_renderInventory_7",_EV,_EL)}" placeholder="0"></div></div>`:''}
    ${_invX().ok?`<div class="form-row"><div class="form-group full"><label for="inv-sup">${t('invSupplier')}</label><input id="inv-sup" type="text" maxlength="120" value="${esc(S._invSup||'')}" data-on-input="${_on("_invSupIn",_P("value"))}"></div></div>`:''}
    <div class="form-row">
      <div class="form-group"><label>${t('profilePhotoLabel')}</label>
        <div class="iv-ac10">
          ${S._invPhoto?`<img loading="lazy" decoding="async" src="${esc(S._invPhoto)}" alt="" class="iv-photo">`:''}
          <label class="btn-secondary iv-upload">${t('uploadPhotoBtn')}<input type="file" accept="image/*" class="iv-none" data-on-change="${_on("_on_renderInventory_8",_EV,_EL)}"></label>
          ${S._invPhoto?`<button class="btn-secondary iv-rmphoto" data-on-click="${_on("_on_renderInventory_9",_EV,_EL)}">${t('removePhotoBtn')}</button>`:''}
        </div>
      </div>
    </div>
    ${isSupp?`<div class="iv-nu">
      <button type="button" data-on-click="${_on("_on_renderInventory_10",_EV,_EL)}" class="iv-nu-btn"><span class="iv-fs11">${S._invNutriOpen?'▾':'▸'}</span> ${t('nuTitle')} <span class="iv-m600">(${t('nuOptional')})</span></button>
      ${S._invNutriOpen?`<div class="iv-nu-body">
        <div class="form-group"><label>${t('servingSize')}</label><input aria-label="${esc(t('servingSize'))}" type="text" value="${esc(S._invNutri.serving||'')}" data-on-input="${_on("_on_renderInventory_11",_EV,_EL)}" placeholder="${t('nuServingPh')}"></div>
        <div class="iv-nu-grid">
          ${NUTRI_FIELDS.map(([k,lbl,unit])=>`<div class="form-group"><label>${t(lbl)} (${unit})</label><input aria-label="${esc(t(lbl))}" type="text" data-num inputmode="decimal" min="0" step="any" value="${esc(S._invNutri[k]==null?'':S._invNutri[k])}" data-on-input="${_on("_on_renderInventory_12",_EV,_EL,k)}"></div>`).join('')}
        </div>
        <div>
          <label class="iv-mc-lbl">${t('nuMicros')}</label>
          ${(Array.isArray(S._invNutri.micros)?S._invNutri.micros:[]).map((mc,i)=>`<div class="iv-mc-row">
            <input aria-label="${esc(t('nuMicroName'))}" type="text" value="${esc(mc.n||'')}" data-on-input="${_on("_nuMicroSet",i,"n",_P("value"))}" placeholder="${t('nuMicroName')}" class="iv-mc-n">
            <input aria-label="${esc(t('a11yAmount'))}" type="text" data-num inputmode="decimal" step="any" value="${esc(mc.a==null?'':mc.a)}" data-on-input="${_on("_nuMicroSet",i,"a",_P("value"))}" placeholder="0" class="iv-mc-a">
            <input aria-label="${esc(t('a11yUnit'))}" type="text" value="${esc(mc.u||'')}" data-on-input="${_on("_nuMicroSet",i,"u",_P("value"))}" placeholder="mg" class="iv-mc-u">
            <input aria-label="${esc(t('nuNrv'))}" type="text" data-num inputmode="decimal" step="any" value="${esc(mc.nrv==null?'':mc.nrv)}" data-on-input="${_on("_nuMicroSet",i,"nrv",_P("value"))}" placeholder="${t('nuNrv')}" class="iv-mc-nrv">
            <button type="button" data-on-click="${_on("_nuMicroDel",i)}" aria-label="${esc(t('removeBtn'))}" class="iv-mc-del">&times;</button>
          </div>`).join('')}
          <button type="button" class="btn-secondary iv-mc-add" data-on-click="${_on("_nuMicroAdd")}">+ ${t('nuAddMicro')}</button>
        </div>
        <div class="form-group"><label>${t('nuIngredients')}</label><textarea aria-label="${esc(t('nuIngredients'))}" data-on-input="${_on("_on_renderInventory_13",_EV,_EL)}" rows="2" class="iv-nu-ing">${esc(S._invNutri.ingredients||'')}</textarea></div>
      </div>`:''}
    </div>`:''}
    <div class="iv-row8">
      <button class="btn-secondary" data-on-click="${_on("cancelInvForm")}">${t('cancelBtn')}</button>
      <button class="btn-primary" data-on-click="${_on(isEdit?'saveInvEdit':'addInvItem')}">${isEdit?t('saveBtn'):t('invAddBtn')}</button>
    </div>
  </div>`:'';
  const stInput=(it,qty)=>{const v=(S.invCounts||{})[it.id];const diff=v!==undefined&&v!==''&&Math.max(0,parseInt(v)||0)!==qty;return`<input aria-label="${esc(it.name)}" type="text" data-num min="0" inputmode="numeric" value="${v!=null?esc(String(v)):''}" placeholder="${qty}" data-on-input="${_on("_on_renderInventory_14",_EV,_EL,it.id)}" data-on-change="${_on("renderInventory")}" class="${diff?'iv-st-diff':'iv-st'}">`;};
  // Stock in and an item's movements (2026-10-09): History once the database keeps movements.
  const invMore=it=>`${_editOk('inventory')?`<button class="btn-sm btn-muted" data-on-click="${_on("_invRecvOpen",it.id)}">${t('rcvBtn')}</button>`:''}${_invX().ok?`<button class="btn-sm btn-muted" data-on-click="${_on("_invHist",it.id)}">${t('mvHistBtn')}</button>`:''}`;
  const invRow=it=>{
    const qty=Number(it.qty)||0,low=Number(it.low_threshold)||0;
    const state=qty<=0?'out':qty<=low?'low':'in';
    const stTxt=state==='out'?t('invOutStock'):state==='low'?t('invLowStock'):t('invInStock');
    return`<tr>
      <td><div class="iv-ac10">
        ${it.photo?`<img loading="lazy" decoding="async" src="${esc(it.photo)}" alt="" class="iv-thumb">`:''}
        <div><div class="rider-name">${esc(it.name)}</div>${it.volume_ml?`<div class="iv-ml">${esc(it.volume_ml)} ml</div>`:''}${_priceLabel(it.price)?`<div class="iv-price">${_priceLabel(it.price)}</div>`:''}</div>
      </div></td>
      <td class="iv-td">${it.brand?esc(it.brand):'<span class="iv-muted">—</span>'}</td>
      ${isSupp?`<td class="iv-td">${(it.flavour&&!_badFlav(it.flavour))?esc(it.flavour):'<span class="iv-muted">—</span>'}</td>`:''}
      <td data-sort="${qty}"><div class="iv-ac8">
        ${S.invCount?stInput(it,qty):`<button class="btn-sm btn-muted" data-on-click="${_on("adjInv",it.id,-1)}" aria-label="${esc(t('invQtyDec').replace('{0}',it.name||''))}">-</button>
        <span class="iv-qty">${qty}</span>
        <button class="btn-sm btn-muted" data-on-click="${_on("adjInv",it.id,1)}" aria-label="${esc(t('invQtyInc').replace('{0}',it.name||''))}">+</button>`}
      </div></td>
      <td><span class="iv-stat iv-${state}">${stTxt}</span>${_inoTag(it.id)}</td>
      <td><div class="actions-cell">
        ${_hasNutri(it)?`<button class="btn-sm btn-muted" data-on-click="${_on("showNutrition",it.id)}">${t('nuButton')}</button>`:''}
        ${invMore(it)}
        <button class="btn-sm btn-green" data-on-click="${_on("startInvEdit",it.id)}">${t('editBtn')}</button>
        ${isAdmin()?`<button class="btn-sm btn-red" data-on-click="${_on("delInvItem",it.id)}">${t('deleteBtn')}</button>`:''}
      </div></td>
    </tr>${_invWhyHtml(it)?`<tr class="flx-why-tr"><td colspan="${isSupp?6:5}">${_invWhyHtml(it)}</td></tr>`:''}`;
  };
  const invTable=list=>`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper iv-tw"><table class="queue-table t-cards"><caption class="sr-only">${t('invTitle')}</caption><thead><tr>
      <th>${t('invItemName')}</th><th>${t('invBrand')}</th>${isSupp?`<th>${t('invFlavour')}</th>`:''}<th>${t('invQty')}</th><th>${t('colStatus')}</th><th><span class="sr-only">${t('colActions')}</span></th>
    </tr></thead><tbody>${list.length?list.map(invRow).join(''):`<tr><td colspan="${isSupp?6:5}" class="iv-empty">${t('invNoItems')}</td></tr>`}</tbody></table></div>`;
  const invCard=it=>{
    const qty=Number(it.qty)||0,low=Number(it.low_threshold)||0;
    const state=qty<=0?'out':qty<=low?'low':'in';
    const stTxt=state==='out'?t('invOutStock'):state==='low'?t('invLowStock'):t('invInStock');
    return`<div class="bike-grid-card iv-card iv-card-${state}">
      ${it.photo?`<img loading="lazy" decoding="async" src="${esc(it.photo)}" alt="" class="iv-cimg">`:`<div class="iv-cph">${_itemIcon(it)}</div>`}
      <div class="iv-chead">
        <div class="iv-minw0"><div class="iv-cname">${esc(it.name)}</div>${it.brand?`<div class="iv-cbrand">${esc(it.brand)}</div>`:''}${it.volume_ml?`<div class="iv-ml">${esc(it.volume_ml)} ml</div>`:''}${_priceLabel(it.price)?`<div class="iv-price">${_priceLabel(it.price)}</div>`:''}</div>
        <span class="iv-cstat iv-${state}">${stTxt}</span>
      </div>
      <div class="iv-cqty">
        ${S.invCount?stInput(it,qty):`<button class="btn-sm btn-muted" data-on-click="${_on("adjInv",it.id,-1)}" aria-label="${esc(t('invQtyDec').replace('{0}',it.name||''))}">-</button>
        <span class="iv-cqn">${qty}</span>
        <button class="btn-sm btn-muted" data-on-click="${_on("adjInv",it.id,1)}" aria-label="${esc(t('invQtyInc').replace('{0}',it.name||''))}">+</button>`}
      </div>
      ${_inoTag(it.id)}${_invWhyHtml(it)}
      ${_hasNutri(it)?`<button class="btn-sm btn-muted iv-w100" data-on-click="${_on("showNutrition",it.id)}">${t('nuButton')}</button>`:''}
      <div class="iv-row4 flx-more">${invMore(it)}</div>
      <div class="iv-row4">
        <button class="btn-sm btn-green iv-f1" data-on-click="${_on("startInvEdit",it.id)}">${t('editBtn')}</button>
        ${isAdmin()?`<button class="btn-sm btn-red iv-f1" data-on-click="${_on("delInvItem",it.id)}">${t('deleteBtn')}</button>`:''}
      </div>
    </div>`;
  };
  const invGrid=list=>list.length?`<div class="bike-grid iv-mt10">${list.map(invCard).join('')}</div>`:_emptyState(t('invNoItems'),{cls:'iv-mt10'});
  const invItems=list=>S.invView==='grid'?invGrid(list):invTable(list);
  const viewToggle=`<div class="view-toggle">
    <button class="view-toggle-btn${S.invView==='grid'?' active':''}" aria-pressed="${!!(S.invView==='grid')}" data-on-click="${_on("setInvView","grid")}" title="${t('gridViewBtn')}">${_artIcon('grid',13)}</button>
    <button class="view-toggle-btn${S.invView==='table'?' active':''}" aria-pressed="${!!(S.invView==='table')}" data-on-click="${_on("setInvView","table")}" title="${t('tableViewBtn')}">${_artIcon('rows',13)}</button>
  </div>`;
  const suppItems=items.filter(it=>_isSuppCat(it.category));
  const equipItems=items.filter(it=>!_isSuppCat(it.category));
  const navbtn=(k,label)=>`<button type="button" class="filter-pill inv-navbtn${sec===k?' active':''}" aria-current="${(sec===k)?'page':'false'}" data-on-click="${_on("setInvSection",k)}">${label}</button>`;
  const addBtn=`<button class="btn-primary" data-on-click="${_on("toggleAddInv")}">${t('invAddBtn')}</button>`;
  const secHead=(title,withAdd,withToggle)=>`<div class="iv-sechead"><h2 class="page-title iv-sectitle">${title}</h2><div class="iv-ac8">${withToggle?viewToggle:''}${withAdd?addBtn:''}</div></div>`;
  // Split a section's items into sub-sections by category (presets first, then any custom categories), each with its own heading.
  // Protein sub-types (ProteinCookies…) collapse under one "Protein Snacks" umbrella, then nest by sub-category.
  const invGroupedByCat=(list)=>{
    if(!list.length)return _emptyState(t('invNoItems'),{cls:'iv-mt10'});
    const presets=sec==='supplements'?SUPP_CATS:EQUIP_CATS;
    // Roll each present category up to its top-level group (a protein leaf → 'ProteinSnacks')
    const groups=[...new Set(list.map(it=>_catGroup(it.category||'Other')||(it.category||'Other')))];
    const ordered=[...presets.filter(g=>groups.includes(g)),...groups.filter(g=>!presets.includes(g)).sort((a,b)=>_invCatLabel(a).localeCompare(_invCatLabel(b)))];
    const heading=(label,count,sub)=>`<div class="${sub?'iv-subcat':'iv-cat'}">${esc(label)} <span class="iv-count">${count}</span></div>`; // a custom category is stored as typed: escaped, or "<img onerror>" ran on every staff device
    return ordered.map(g=>{
      const gItems=list.filter(it=>(_catGroup(it.category||'Other')||(it.category||'Other'))===g);
      if(!gItems.length)return'';
      if(g==='ProteinSnacks'){
        // Umbrella: one Protein Snacks heading, then a nested sub-section per protein sub-type
        const leaves=[...new Set(gItems.map(it=>it.category||'Other'))].sort((a,b)=>_invCatLabel(a).localeCompare(_invCatLabel(b)));
        const subs=leaves.map(lc=>{const its=gItems.filter(it=>(it.category||'Other')===lc);return`<div class="iv-mt12">${heading(_invCatLabel(lc),its.length,true)}${invItems(its)}</div>`;}).join('');
        return`<div class="iv-mt18">${heading(_invCatLabel('ProteinSnacks'),gItems.length,false)}${subs}</div>`;
      }
      return`<div class="iv-mt18">${heading(_invCatLabel(g),gItems.length,false)}${invItems(gItems)}</div>`;
    }).join('');
  };
  const _sold2=_itemSoldUnits();
  const _invQ=(S.invSearch||'').trim().toLowerCase();
  const _invStockOf=it=>{const q=Number(it.qty)||0,lo=Number(it.low_threshold)||0;return q<=0?'out':(lo>0&&q<=lo)?'low':'in';};
  // The brand filter offers this section's brands only: one chosen in the other section (or gone since) reads All, so it is All
  // (bug hunt 2026-11-10, app40-6). Kept, the select showed All, the Filters button no count, and the list stayed empty.
  const _secItems=sec==='supplements'?suppItems:equipItems,_invBrands=[...new Set(_secItems.map(it=>String(it.brand||'').trim()).filter(Boolean))];
  if(S.invBrand&&S.invBrand!=='all'&&_secItems.length&&!_invBrands.includes(S.invBrand))S.invBrand='all';
  const _invStock=S.invStock||'all',_invBrand=S.invBrand||'all';
  const _invMatch=it=>(_invStock==='all'||_invStockOf(it)===_invStock)&&(_invBrand==='all'||String(it.brand||'').trim()===_invBrand)
    &&(!_invQ||_sxHit([it.name,it.brand,it.flavour&&!_badFlav(it.flavour)?it.flavour:''],_invQ));
  const _invSorted=list=>{const m=S.invSort||'cat';const l=[...list];
    if(m==='name')l.sort((a,b)=>(a.name||'').localeCompare(b.name||''));
    else if(m==='stock')l.sort((a,b)=>((Number(a.qty)||0)-(Number(b.qty)||0))||(a.name||'').localeCompare(b.name||''));
    else if(m==='sales')l.sort((a,b)=>((_sold2[b.id]||0)-(_sold2[a.id]||0))||(a.name||'').localeCompare(b.name||''));
    return l;};
  // Search shows a flat result list (grouping is noise for 1-2 hits); the default category sort keeps the grouped view
  const invBody=list=>{const fl=_invSorted(list.filter(_invMatch));if(!fl.length)return _emptyState(t('invNoItems'),{cls:'iv-mt10'});return ((S.invSort||'cat')==='cat'&&!_invQ)?invGroupedByCat(fl):invItems(fl);};
  const _stD=_stockTakeDiffs();
  // Stock value, the list as CSV, the import (2026-10-09); on a phone they are in the list's More (sp170, 131).
  const invPh=_srchPhone(),invVal=_invValueOk()?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_invValueOpen")}">${t('valBtn')}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_invLossOpen")}">${t('invLossBtn')}</button>`:'',
    invTpl=isAdmin()?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_invCsvTemplate")}">${t('bkTemplateBtn')}</button>`:'';
  const invTools=invPh?'':`<div class="flx-tools">${invVal}<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_invCsvExport")}">${_artIcon('download',12)} ${t('invCsvBtn')}</button>${isAdmin()?`<label class="btn-sm btn-secondary flx-imp">${t('invImportBtn')}<input type="file" accept=".csv,text/csv" class="flx-file-in" aria-label="${esc(t('invImportBtn'))}" data-on-change="${_on("_invCsvPicked",_EL)}"></label>`:''}${invTpl}</div>`;
  const ctlBar=`${listToolbar({key:'inv',cls:'iv-ctl',q:{v:S.invSearch,fn:_on("_on_renderInventory_15",_EV,_EL),ph:t('invSearchPh'),id:'inv-search',cls:'iv-srch'},views:'inventory',
      f:[_fField(t('colStatus'),`<select class="filter-select" aria-label="${esc(t('colStatus'))}" data-on-change="${_on("_on_renderInventory_17",_EV,_EL)}">${[['all',t('filterAll')],['in',t('invInStock')],['low',t('invLowStock')],['out',t('invOutStock')]].map(([v,l])=>`<option value="${v}"${_invStock===v?' selected':''}>${l}</option>`).join('')}</select>`)
      +_fField(t('invBrand'),`<select class="filter-select" aria-label="${esc(t('invBrand'))}" data-on-change="${_on("_on_renderInventory_18",_EV,_EL)}">${['all',..._invBrands].sort((a,b)=>a==='all'?-1:b==='all'?1:a.localeCompare(b)).map(v=>`<option value="${esc(v)}"${_invBrand===v?' selected':''}>${v==='all'?t('filterAll'):esc(v)}</option>`).join('')}</select>`),'',_fS(S,'invStock invBrand')],
      extra:`<select class="filter-select" aria-label="${esc(t('sortBy'))}" data-on-change="${_on("_on_renderInventory_16",_EV,_EL)}">${[['cat',t('invSortCat')],['name',t('sortName')],['stock',t('invSortStock')],['sales',t('invSortSales')]].map(([v,l])=>`<option value="${v}"${(S.invSort||'cat')===v?' selected':''}>${l}</option>`).join('')}</select>
      <button class="btn-secondary ${S.invCount?'iv-stbtn-on':'iv-stbtn'}" data-on-click="${_on("toggleStockTake")}">${S.invCount?t('stCancelBtn'):t('stStartBtn')}</button>${invPh?invVal+(isAdmin()?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_invCsvAsk')}">${t('invImportBtn')}</button>`:'')+invTpl:''}`,...(invPh?{csv:_on('_invCsvExport'),csvAny:1}:{})})}
    ${S.invCount?`<div class="iv-stbar">
      <span class="iv-sthint">${t('stHint')}</span>
      <button class="btn-sm btn-green" data-on-click="${_on("applyStockTake")}" ${_stD.length?'':'disabled'}>${t('stApplyBtn').replace('{0}',_stD.length)}</button>
    </div>`:''}`;
  const _invHadFocus=document.activeElement&&document.activeElement.id==='inv-search';
  // Reorder suggestions render INSIDE the section they belong to (scoped to that
  // section's low-stock items), not as one banner above every section.
  const _sold=_sold2; // read once above
  const reorderCard=list=>{
    const ro=(list||[]).filter(i=>{const q=Number(i.qty)||0,lo=Number(i.low_threshold)||0;return q<=0||(lo>0&&q<=lo);})
      .map(i=>{const q=Number(i.qty)||0,lo=Number(i.low_threshold)||0,s=_sold[i.id]||0;const need=_reorderNeed(q,lo,s);return{i,q,s,need};})
      .sort((a,b)=>b.s-a.s||a.q-b.q);
    if(!ro.length)return'';
    return`<div class="card iv-ro">
      <div class="iv-ro-head">
        <div class="iv-ro-title">${t('reorderTitle')}</div>
        <button class="btn-sm btn-muted iv-ro-share" data-on-click="${_on("_shareReorderList",sec)}">${_artIcon('share',12)} ${t('reorderShareBtn')}</button>
      </div>
      ${ro.map(({i,q,s,need})=>`<div class="iv-ro-row">
        ${_itemThumb(i.id,32)||`<span class="sl-thi" aria-hidden="true" data-cssv="${_cssv({'--sl-th':'32px'})}"></span>`}
        <div class="iv-ro-main"><div class="iv-ro-name">${esc(i.name)}</div>
          <div class="iv-ro-sub"><span class="iv-ro-st iv-${q<=0?'out':'low'}">${q<=0?t('invOutStock'):t('invLowStock')}</span> · ${t('invQty')}: ${q}${s>0?` · ${s} ${t('reorderSold')}`:''}</div></div>
        ${_inoTag(i.id)||`<div class="iv-ro-end"><div class="iv-ro-sug">${t('reorderSuggest')}</div><div class="iv-ro-need"><bdi dir="ltr">+${need}</bdi></div></div>`}
      </div>`).join('')}
    </div>`;
  };
  let content;
  if(sec==='supplements')content=secHead(' '+t('invSecSupplements'),true,true)+addForm+ctlBar+invTools+_invExpiryCard(suppItems)+_inoCard(suppItems)+reorderCard(suppItems)+invBody(suppItems);
  else if(sec==='equipment')content=secHead(' '+t('invSecEquipment'),true,true)+addForm+ctlBar+invTools+_invExpiryCard(equipItems)+_inoCard(equipItems)+reorderCard(equipItems)+invBody(equipItems);
  else content=`<div id="tab-bikes"></div>`; // full Bikes management UI renders here
  el.innerHTML=`
    <h1 class="page-title">${t('invTitle')}</h1>
    <div class="filter-row inv-tabs">
      ${navbtn('bikes',t('invSecBikes'))}
      ${navbtn('equipment',t('invSecEquipment'))}
      ${navbtn('supplements',t('invSecSupplements'))}
    </div>
    <div class="inv-content">${content}</div>`;
  if(sec==='bikes')renderBikes();
  if(_invHadFocus){const inp=document.getElementById('inv-search');if(inp){inp.focus();const v=inp.value;inp.value='';inp.value=v;}}
}
function setInvSection(v){S.invSection=v;S.showAddInv=false;S.editInvId=null;S.invBrand='all';renderInventory();} // a brand is one section's (app40-6)
function setInvView(v){S.invView=(v==='table'?'table':'grid');try{localStorage.setItem('cq_inv_view',S.invView);}catch(e){}renderInventory();}
function toggleAddInv(){S.showAddInv=true;S.editInvId=null;S._invName='';S._invCat=(S.invSection==='supplements'?'ProteinSnacks':'Helmet');S._invSubtype=(S.invSection==='supplements'?_defaultSubtype():'');S._invSubtypeAdd=false;S._invQty='';S._invLow='';S._invPrice='';S._invFree=false;S._invCost='';S._invSup='';S._invSup0='';S._invBrand='';S._invPhoto='';S._invCatAdd=false;S._invBrandAdd=false;S._invFlav='';S._invFlavAdd=false;S._invMl='';S._invNutri={};S._invNutriOpen=false;renderInventory();}
function cancelInvForm(){S.showAddInv=false;S.editInvId=null;S._invCatAdd=false;S._invBrandAdd=false;renderInventory();}
function startInvEdit(id){
  const it=(S.inventory||[]).find(x=>x.id===id);if(!it)return;
  S.editInvId=id;S.showAddInv=false;S._invName=it.name||'';const _ic=it.category||'Helmet';const _ip=_catParent(_ic)==='ProteinSnacks';S._invCat=_ip?'ProteinSnacks':_ic;S._invSubtype=_ip?(_leafSubtype(_ic)||_defaultSubtype()):'';S._invSubtypeAdd=false;S._invQty=String(it.qty??'');S._invQty0=S._invQty;S._invLow=String(it.low_threshold??'');S._invFree=(Number(it.price)===0&&it.price!=null);S._invPrice=(it.price!=null&&Number(it.price)>0)?String(it.price):'';S._invCost=(it.cost!=null?String(it.cost):'');S._invCost0=S._invCost;S._invSup=_invXOf(it).supplier||'';S._invSup0=S._invSup;S._invBrand=it.brand||'';S._invFlav=it.flavour||'';S._invMl=it.volume_ml!=null?String(it.volume_ml):'';S._invNutri=_itemNutri(it)||{};S._invNutriOpen=false;S._invPhoto=it.photo||'';S._invCatAdd=false;S._invBrandAdd=false;S._invFlavAdd=false;
  S.invSection=_invSecOf(it.category);
  // Make sure a custom category/brand/flavour on this item appears in this section's dropdowns
  const isSupp=S.invSection==='supplements';
  const presets=isSupp?SUPP_CATS:EQUIP_CATS,catKey=isSupp?'invCatsSupp':'invCatsEquip',brandKey=isSupp?'invBrandsSupp':'invBrandsEquip';
  if(S._invCat&&!presets.includes(S._invCat)&&!(S[catKey]||[]).includes(S._invCat))S[catKey]=[...(S[catKey]||[]),S._invCat];
  if(S._invBrand&&!(S[brandKey]||[]).includes(S._invBrand))S[brandKey]=[...(S[brandKey]||[]),S._invBrand];
  if(S._invFlav){const _bk=S._invBrand||'';const _m=S.invFlavoursByBrand||{};if(!((_m[_bk]||[]).includes(S._invFlav))){_m[_bk]=[...(_m[_bk]||[]),S._invFlav];S.invFlavoursByBrand=_m;}}
  renderInventory();
}
// What the item form holds besides the row's own columns: the photo, the price (0 = free), the cost
// (only when typed on a new item, so a blank box does not zero it; on an edit only when the box was
// changed: this device may not hold the cost at all - a live update never carries it - and saving a
// price fix wrote that blank back over the real cost, 2026-10-05), the flavour (supplements only),
// the volume (drinks only) and the nutrition table.
function _invExtraCols(id,cat,isNew){
  const _p=parseFloat(S._invPrice),_c=parseFloat(S._invCost);
  const _fv=(document.getElementById('inv-flav')?.value||S._invFlav||'').trim();
  const more={photo:S._invPhoto||null,
    price:S._invFree?0:(isNew?((!isNaN(_p)&&_p>0)?_p:null):(isNaN(_p)?null:_p)),
    flavour:(S.invSection==='supplements'&&!_badFlav(_fv))?_fv:null,
    volume_ml:_isDrinkCat(cat)?(parseInt(document.getElementById('inv-ml')?.value||S._invMl||'')||null):null,
    nutrition:_invNutriJson()};
  if(isNew){if(!isNaN(_c)&&_c>=0)more.cost=_c;}else if(String(S._invCost??'')!==String(S._invCost0??''))more.cost=isNaN(_c)?null:_c;
  if(_invX().ok&&String(S._invSup??'')!==String(S._invSup0??''))more.supplier=String(S._invSup||'').trim().slice(0,120)||null; // a column only a migrated database has
  return more;
}
async function addInvItem(){
  // One save at a time (2026-10-07): the form stays up through the write and the reload, and a
  // second tap meanwhile inserted the item again under a new id.
  if(S._invBusy)return;S._invBusy=true;
  try{
  const name=(S._invName||'').trim();if(!name){_formErr('inv-name',t('errFieldRequired'));return;}
  const brand=(document.getElementById('inv-brand')?.value||S._invBrand||'').trim();
  const cat=_invResolveCat();if(!cat)return; // a Type it cannot store was said beside the field
  const id=uid();
  // The whole item in ONE checked write, extras included (photo, price, cost, flavour, volume,
  // nutrition; every column has existed since 20260922124000). They used to follow in a second
  // write, and when that one was refused the row was already in: a second Save made a duplicate.
  const item={id,name,brand:(brand&&brand!=='__add__')?brand:null,category:cat,qty:parseInt(S._invQty)||0,low_threshold:parseInt(S._invLow)||0,updated_at:new Date().toISOString(),..._invExtraCols(id,cat,true)};
  if(await _wr(sb.from('inventory').insert(item),'save item'))return;
  await loadData();S.showAddInv=false;toast(t('invSaved'));renderInventory();
  }finally{S._invBusy=false;}
}
async function saveInvEdit(){
  if(S._invBusy)return; // a second tap applied the typed stock change twice (2026-10-07)
  S._invBusy=true;
  try{
  const id=S.editInvId;if(!id)return;
  const name=(S._invName||'').trim();if(!name){_formErr('inv-name',t('errFieldRequired'));return;}
  // A negative price or cost is refused on an edit, as on a new item (full review 2026-12-22, app67-6).
  if(!S._invFree&&parseFloat(S._invPrice)<0){_formErr('inv-price',t('invImportErrPrice'));return;}
  if(String(S._invCost??'')!==String(S._invCost0??'')&&parseFloat(S._invCost)<0){_formErr('inv-cost',t('invImportErrPrice'));return;}
  const brand=(document.getElementById('inv-brand')?.value||S._invBrand||'').trim();
  const cat=_invResolveCat();if(!cat)return; // a Type it cannot store was said beside the field
  // The quantity is not written as a number. The form shows what was on the shelf when it opened;
  // writing the box back overwrote every sale rung up while it was open (open at 10, two gels sold,
  // save a price fix: the shelf read 10 again). A change typed into the box is applied as a
  // movement with its reason, like every other count change made by hand (_invMove: the item's
  // history shows it); an untouched box leaves the stock alone. Stock-take is the place to set an
  // absolute count.
  const upd={name,brand:(brand&&brand!=='__add__')?brand:null,category:cat,low_threshold:parseInt(S._invLow)||0,updated_at:new Date().toISOString()};
  if(await _wr(sb.from('inventory').update(upd).eq('id',id),'save item'))return;
  // A movement that landed moves the baseline with it (2026-10-07): when the write below was then
  // refused and the form saved again, the same change was applied a second time.
  {const q1=parseInt(S._invQty),q0=parseInt(S._invQty0);const d=(isNaN(q1)||isNaN(q0))?0:q1-q0; // no baseline, no guess
    // A change that did not land keeps the form open, and Save sends the same change again (2026-11-10: the form
    // closed with Saved beside the error and the typed change was dropped).
    if(d){const it=(S.inventory||[]).find(x=>x.id===id);if(!await _invMove(id,d,'correction'))return;S._invQty0=String(q1);logAction(_lgw(()=>t('logStockAdj').replace('{0}',it?it.name:name).replace('{1}',(d>0?'+':'')+d)));}}
  // The rest of the item in one checked write (see addInvItem).
  if(await _wr(sb.from('inventory').update(_invExtraCols(id,cat,false)).eq('id',id),'save item'))return;
  await loadData();S.editInvId=null;toast(t('invSaved'));renderInventory();
  }finally{S._invBusy=false;}
}
// ── Stock movements (2026-10-09, M9; migration 20261009170000) ─────────────────────────────────
// Every count change the desk makes by hand is a movement with a reason (inventory_moves): the +/-
// taps (correction until a reason chip says otherwise), stock-take counts (stock_take), stock in
// (received, at a unit cost: the item's cost becomes the weighted average), parts a mechanic takes
// (maintenance_part, workshop_part). A database before the migration moves the count alone, as before.
// Resolves {qty, moveId} or null when refused (said on the error bar).
const INV_REASONS=['received','damaged','expired','team_use','sold','correction'];
async function _invMove(id,delta,reason,opt){
  opt=opt||{};delta=Math.round(Number(delta)||0);if(!id||!delta)return null;
  let r;try{r=await sb.rpc('staff_inventory_move',{p_item:id,p_delta:delta,p_reason:reason,p_note:opt.note||null,p_ref:opt.ref||null,p_by:_opName()||null});}catch(e){r={error:e};}
  const d=r&&r.data,it=(S.inventory||[]).find(x=>x.id===id);
  if(d&&d.ok===true&&d.qty!=null){if(it)it.qty=Number(d.qty);return{qty:Number(d.qty),moveId:d.move_id||null};}
  if(r&&r.error&&!_rpcAbsent(r.error)){_writeErr(r,'stock move');return null;}
  // An older database: _invApplyDelta bets on the count on screen. A caller whose screen already shows this
  // change (the +/- taps) hands over the count the row was last known to hold (opt.base).
  if(it&&opt.base!=null)it.qty=opt.base;
  const next=await _invApplyDelta(id,delta);
  return next===null?null:{qty:next,moveId:null};
}
// A stock-take count. Resolves true when the count is on the row.
async function _invSetCount(id,to){
  let r;try{r=await sb.rpc('staff_inventory_set_count',{p_item:id,p_count:to,p_by:_opName()||null});}catch(e){r={error:e};}
  const d=r&&r.data;
  if(d&&d.ok===true)return true;
  if(r&&r.error&&!_rpcAbsent(r.error)){_writeErr(r,'stock-take');return false;}
  const res=await sb.from('inventory').update({qty:to,updated_at:new Date().toISOString()}).eq('id',id);
  return !_writeErr(res,'stock-take');
}
// Cost, supplier and expiry, which the table does not hand out (staff_inventory_extras). ok=false:
// the database is older, and the supplier and expiry fields stay hidden.
function _invX(){return S._invX||(S._invX={ok:false,busy:false,at:0,map:new Map()});}
async function _invXLoad(force){
  const X=_invX();if(X.busy||X.gone||(!force&&Date.now()-X.at<60000))return;X.busy=true;
  const was=X.ok?JSON.stringify([...X.map.values()]):'';let moved=false;
  try{const r=await sb.rpc('staff_inventory_extras');if(!r.error&&Array.isArray(r.data)&&(r.data.length||X.ok)){X.ok=true;X.map=new Map(r.data.map(x=>[x.id,x]));moved=JSON.stringify(r.data)!==was;}else if(r.error&&_rpcAbsent(r.error))X.gone=true;}catch(_){} // missing: not asked again on this page
  finally{X.busy=false;X.at=Date.now();}
  // Drawn again only when the answer changed something, and never under a box being typed in (full review 2026-12-22,
  // app67-5: the rebuild dropped the text and the keyboard); the next render shows it.
  const ae=document.activeElement,tab=document.getElementById('tab-inventory');
  if(moved&&X.ok&&S.view==='staff'&&S.staffTab==='inventory'&&!(tab&&ae&&tab.contains(ae)&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)))renderInventory();
}
function _invXOf(it){const x=_invX().map.get(it&&it.id);return x||{};}
// The reason chips under an item whose count was just moved by hand.
function _invWhyHtml(it){
  const w=(S._invWhy||{})[it.id];if(!w||!w.ids.length||!w.net)return'';
  return`<div class="flx-why" role="group" aria-label="${esc(t('mvWhy').replace('{0}',it.name||''))}"><span class="flx-why-l">${esc(t('mvWhyShort').replace('{0}',(w.net>0?'+':'')+w.net))}</span>
    ${INV_REASONS.filter(r=>r!=='correction').map(r=>`<button type="button" class="flx-chip" data-on-click="${_on("_invWhySet",it.id,r)}">${esc(t('mv_'+r))}</button>`).join('')}
    <button type="button" class="flx-chip flx-chip-x" aria-label="${esc(t('mvKeep'))}" data-on-click="${_on("_invWhySet",it.id,"")}">${_artIcon('close',10)}</button></div>`;
}
async function _invWhySet(id,reason){
  const w=(S._invWhy||{})[id];if(!w)return;delete S._invWhy[id];
  if(reason){const r=await sb.from('inventory_moves').update({reason}).in('id',w.ids);if(!_writeErr(r,'stock reason')){const it=(S.inventory||[]).find(x=>x.id===id);toast(t('mvSaved').replace('{0}',t('mv_'+reason)).replace('{1}',it?it.name:''));}}
  renderInventory();
}
// Stock in: quantity, unit cost, supplier and expiry date. The cost on the item becomes the weighted
// average of the shelf and the delivery (the server does it in one go; an older database gets the
// count and the averaged cost from here).
function _invRecvOpen(id){
  const it=(S.inventory||[]).find(x=>x.id===id);if(!it)return;const X=_invX(),x=_invXOf(it);
  {const o=_inoOf(id)[0];if(o){_inoRecvOpen(o.batch);return;}} // on its way: the delivery starts from its order
  const sups=[...new Set([...X.map.values()].map(v=>v.supplier).filter(Boolean))].sort();
  _wsDlg(t('rcvTitle').replace('{0}',it.name),esc(t('rcvSub').replace('{0}',Number(it.qty)||0)),`
    <div class="form-row ws-dlg-row">
      <div class="form-group"><label for="rcv-q">${t('rcvQty')}</label><input id="rcv-q" type="text" data-num min="1" max="100000" step="1" inputmode="numeric"></div>
      <div class="form-group"><label for="rcv-c">${t('rcvCost')}</label><input id="rcv-c" type="text" data-num min="0" max="100000" step="0.01" inputmode="decimal" value="${esc(it.cost!=null&&_can('costs')?it.cost:'')}"></div>
    </div>
    ${X.ok?`<div class="form-row ws-dlg-row">
      <div class="form-group"><label for="rcv-s">${t('invSupplier')}</label><input id="rcv-s" type="text" maxlength="120" list="rcv-s-list" value="${esc(x.supplier||'')}"><datalist id="rcv-s-list">${sups.map(s=>`<option value="${esc(s)}"></option>`).join('')}</datalist></div>
      <div class="form-group"><label for="rcv-e">${t('rcvExpiry')}</label><input id="rcv-e" type="date"></div>
    </div>`:''}
    <div class="form-group"><label for="rcv-n">${t('rcvNote')}</label><input id="rcv-n" type="text" maxlength="300"></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_invRecvSave",id)}">${t('rcvSave')}</button>`);
}
async function _invRecvSave(id){
  const it=(S.inventory||[]).find(x=>x.id===id);if(!it||S._invRecvBusy)return;
  const q=Math.round(_flxNum(_wsVal('rcv-q'))),cRaw=_wsVal('rcv-c'),c=cRaw===''?null:_flxNum(cRaw),exp=_wsVal('rcv-e'),sup=_wsVal('rcv-s'),note=_wsVal('rcv-n');
  if(!(q>=1&&q<=100000))return _wsDlgErr('rcvErrQty');
  if(c!==null&&!(c>=0&&c<=100000))return _wsDlgErr('svcErrCost');
  if(exp&&!/^\d{4}-\d{2}-\d{2}$/.test(exp))return _wsDlgErr('rcvErrDate'); // a date input's own value
  S._invRecvBusy=true;
  try{
    let r;try{r=await sb.rpc('staff_inventory_receive',{p_item:id,p_qty:q,p_unit_cost:c,p_supplier:sup||null,p_expires_on:exp||null,p_note:note||null,p_by:_opName()||null});}catch(e){r={error:e};}
    const d=r&&r.data;
    if(d&&d.ok===true){it.qty=Number(d.qty);if(d.cost!=null)it.cost=Number(d.cost);}
    else if(r&&r.error&&!_rpcAbsent(r.error)){_writeErr(r,'receive stock');return;}
    else{
      const was=Math.max(0,Number(it.qty)||0),c0=it.cost!=null?Number(it.cost):null;
      const next=await _invApplyDelta(id,q);if(next===null)return;
      if(c!==null){const nc=c0==null||!was?c:Math.round((was*c0+q*c)/(was+q)*100)/100;if(!await _wr(sb.from('inventory').update({cost:nc}).eq('id',id),'receive stock'))it.cost=nc;}
    }
    closeConfirm();
    const msg=_lgw(()=>t('rcvDone').replace('{0}',q).replace('{1}',it.name));logAction(_lgw(()=>_lgwV(msg)+(c!=null&&_can('costs')?` · ${_money(c,_NOISO)}`:'')+(sup?` · ${sup}`:'')));toast(msg);
    _invXLoad(true);renderInventory();
  }finally{S._invRecvBusy=false;}
}
// An item's movements (and the batches received with an expiry date). A batch's unit cost only for an account that may see
// costs (bug hunt 2026-11-11, app44-2), as the item form.
async function _invHist(id){
  const it=(S.inventory||[]).find(x=>x.id===id);if(!it)return;
  const cost=_can('costs');
  let r;try{r=await sb.from('inventory_moves').select('at,delta,reason,'+(cost?'unit_cost,':'')+'supplier,expires_on,note,qty_after,by_name').eq('item_id',id).order('at',{ascending:false}).limit(100);}catch(e){r={error:e};}
  if(r.error){toast(_flxAbsent(r.error)?t('dbPending'):t('wsLoadErr'),'warning');return;}
  const rows=r.data||[],x=_invXOf(it);
  _wsDlg(t('mvHistTitle').replace('{0}',it.name),esc([x.supplier?t('invSupplier')+': '+x.supplier:'',x.expires_on?t('invExpires').replace('{0}',shortDate(x.expires_on)):''].filter(Boolean).join(' · ')),
    rows.length?`<div class="table-wrapper flx-rep"><table class="t-cards queue-table"><thead><tr><th>${t('mvWhen')}</th><th>${t('mvChange')}</th><th>${t('mvReason')}</th><th>${t('mvAfter')}</th><th>${t('mvDetail')}</th></tr></thead><tbody>${rows.map(m=>`<tr>
      <td>${esc(fmtStamp(m.at))}</td><td class="${m.delta>0?'flx-up':'flx-down'}">${m.delta>0?'+':''}${esc(m.delta)}</td><td>${esc(t('mv_'+m.reason)||m.reason)}</td><td>${m.qty_after!=null?esc(m.qty_after):''}</td>
      <td>${esc([cost&&m.unit_cost!=null?_money(m.unit_cost,_NOISO):'',m.supplier||'',m.expires_on?t('invExpires').replace('{0}',shortDate(m.expires_on)):'',m.note||'',m.by_name||''].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table></div>`:`<div class="flx-none">${t('mvNone')}</div>`,
    `<span class="ws-flex1"></span><button type="button" class="btn-primary" data-on-click="${_on("closeConfirm")}">${t('closeBtn')}</button>`);
}
// Expiring soon: items on the shelf whose nearest expiry is within 30 days (or past).
function _invExpiryCard(list){
  if(!_invX().ok)return'';
  const lim=todayStr(),soon=new Date(Date.parse(lim+'T12:00:00+03:00')+30*864e5).toISOString().slice(0,10);
  const ex=(list||[]).map(i=>({i,e:_invXOf(i).expires_on})).filter(x=>x.e&&x.e<=soon&&(Number(x.i.qty)||0)>0).sort((a,b)=>String(a.e).localeCompare(String(b.e)));
  if(!ex.length)return'';
  return`<div class="card iv-ro flx-exp"><div class="iv-ro-head"><div class="iv-ro-title">${t('expSoonTitle')}</div></div>
    ${ex.map(({i,e})=>`<div class="iv-ro-row">${_itemThumb(i.id,32)||`<span class="sl-thi" aria-hidden="true" data-cssv="${_cssv({'--sl-th':'32px'})}"></span>`}<div class="iv-ro-main"><div class="iv-ro-name">${esc(i.name)}</div>
      <div class="iv-ro-sub"><span class="iv-ro-st iv-${e<lim?'out':'low'}">${esc(e<lim?t('expPast'):t('invExpires').replace('{0}',shortDate(e)))}</span> · ${t('invQty')}: ${esc(Number(i.qty)||0)}</div></div>
      ${_editOk('inventory')?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on("_invExpOut",i.id)}">${t('expRemove')}</button>`:''}</div>`).join('')}</div>`;
}
// Take expired stock off the shelf: a movement, reason expired. The count is the row's own, read to ask and again on the
// way (2026-11-10): this screen's copy has no live feed, and a desk hours behind sent its old figure as the move (loaded
// at 10, 4 sold since: the shelf read -4). What sold while the question was up is not taken twice; what came in
// meanwhile stays on the shelf.
// How many, and the expiry of what stays (bug hunt 2026-11-11, app44-1): the row keeps one date, the nearest, so fresh stock
// received onto an expired shelf read as expired and the whole shelf was written off; and the old date stayed on the row
// after it, so stock added later read as expired again. The shelf emptied has no date; what stays has the one typed, or none.
function _invExpLive(id){
  return(async()=>{let r;try{r=await sb.from('inventory').select('qty').eq('id',id).maybeSingle();}catch(e){r={error:e};}
    if(!r||r.error||!r.data){toast(t('errConnection'),'error');return null;}return Number(r.data.qty)||0;})();
}
async function _invExpOut(id){
  const it=(S.inventory||[]).find(x=>x.id===id);if(!it)return;
  const q=await _invExpLive(id);if(q===null)return;
  it.qty=q;if(q<=0){renderInventory();return;}
  _wsDlg(t('expRemove'),esc(`${it.name} · ${q}`),`
    <div class="form-row ws-dlg-row">
      <div class="form-group"><label for="exp-q">${t('expQty')}</label><input id="exp-q" type="text" data-num min="1" max="${q}" step="1" inputmode="numeric" value="${q}"></div>
      ${_invX().ok?`<div class="form-group"><label for="exp-e">${t('expNext')} <span class="label-hint">(${t('optionalLabel')})</span></label><input id="exp-e" type="date"></div>`:''}
    </div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-red" data-on-click="${_on("_invExpGo",id,q)}">${t('expRemove')}</button>`);
}
async function _invExpGo(id,asked){
  const it=(S.inventory||[]).find(x=>x.id===id);if(!it||S._invExpBusy)return;
  const want=_flxNum(_wsVal('exp-q')),nx=_wsVal('exp-e');
  if(!(Number.isInteger(want)&&want>=1&&want<=asked)){const e=document.getElementById('ws-dlg-err');if(e)e.textContent=t('expErrQty').replace('{0}',asked);return;}
  if(nx&&!/^\d{4}-\d{2}-\d{2}$/.test(nx))return _wsDlgErr('rcvErrDate'); // a date input's own value
  S._invExpBusy=true;
  try{
    const now=await _invExpLive(id);if(now===null)return;
    it.qty=now;const q=Math.min(want,now);if(q<=0){closeConfirm();renderInventory();return;}
    const res=await _invMove(id,-q,'expired');if(!res)return;
    if(_invX().ok){
      const exp=res.qty>0&&nx?nx:null;
      if(!await _wr(sb.from('inventory').update({expires_on:exp}).eq('id',id),'stock expiry')){const x=_invX().map.get(id);if(x)x.expires_on=exp;}
    }
    closeConfirm();
    logAction(_lgw(()=>t('logStockAdj').replace('{0}',it.name).replace('{1}',String(-q))+' · '+t('mv_expired')));toast(t('mvSaved').replace('{0}',t('mv_expired')).replace('{1}',it.name));
    renderInventory();
  }finally{S._invExpBusy=false;}
}
// Stock value (qty x cost, by category) and the whole list as CSV. Cost is staff-only data; the value
// report is for admins and the owner role.
function _invValueOk(){return isAdmin()||S.staffRole==='owner';}
function _invValueOpen(){
  const by={};let tot=0,noCost=0;
  (S.inventory||[]).forEach(i=>{const q=Math.max(0,Number(i.qty)||0),c=i.cost!=null?Number(i.cost):NaN;const g=_catGroup(i.category||'Other')||i.category||'Other';
    by[g]=by[g]||{qty:0,value:0,n:0};by[g].qty+=q;by[g].n++;if(isFinite(c)){by[g].value+=q*c;tot+=q*c;}else if(q)noCost++;});
  const rows=Object.entries(by).sort((a,b)=>b[1].value-a[1].value);
  _wsDlg(t('valTitle'),esc(t('valSub')),`<div class="flx-sum"><span>${t('valTotal')}: <b>${_money(Math.round(tot*100)/100)}</b></span>${noCost?`<span>${esc(t('valNoCost').replace('{0}',noCost))}</span>`:''}</div>
    <div class="table-wrapper flx-rep"><table class="t-cards queue-table"><thead><tr><th>${t('invCategory')}</th><th>${t('valItems')}</th><th>${t('invQty')}</th><th>${t('valValue')}</th></tr></thead><tbody>${rows.map(([g,v])=>`<tr><td>${esc(_invCatLabel(g))}</td><td>${v.n}</td><td>${v.qty}</td><td><b>${_money(Math.round(v.value*100)/100)}</b></td></tr>`).join('')}</tbody></table></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("_invCsvExport")}">${_artIcon('download',12)} ${t('anExportCsv')}</button><span class="ws-flex1"></span><button type="button" class="btn-primary" data-on-click="${_on("closeConfirm")}">${t('closeBtn')}</button>`);
}
const INV_CSV_COLS=['name','brand','category','qty','low_threshold','price','cost','supplier','expires_on'];
function _invCsvExport(){
  const cost=_invValueOk();
  const cols=cost?[...INV_CSV_COLS,'value']:INV_CSV_COLS.filter(c=>c!=='cost');
  const rows=[...(S.inventory||[])].sort((a,b)=>String(a.category||'').localeCompare(String(b.category||''))||String(a.name||'').localeCompare(String(b.name||''))).map(i=>{const x=_invXOf(i);
    const v={...i,supplier:x.supplier||'',expires_on:x.expires_on||'',value:i.cost!=null?Math.round(Math.max(0,Number(i.qty)||0)*Number(i.cost)*100)/100:''};return cols.map(c=>v[c]??'');});
  _downloadCsv(`inventory_${_todayISO()}.csv`,[cols,...rows],'inventory');
}
// Import a price list or a stock count from a CSV (2026-10-09, M20), the bikes import's way: a header
// row names the columns (name is required; brand tells two items of one name apart), every row is
// checked and previewed, and nothing is written until Import. A known item gets its price, cost and
// low mark, and its count as a stock-take; an unknown name is added (category Other unless given).
function _invCsvTemplate(){_downloadCsv('inventory-import-template.csv',[INV_CSV_COLS.slice(0,8),['Energy gel','Maurten','EnergyGels','24','6','12','7.5','Desert Sports']],'inventory import template',0);}
function _invCsvAsk(){const i=document.createElement('input');i.type='file';i.accept='.csv,text/csv';i.onchange=()=>_invCsvPicked(i);i.click();}
async function _invCsvPicked(el){
  const f=el&&el.files&&el.files[0];if(!f)return;let text='';
  try{text=await f.text();}catch(e){toast(t('bkImportBad'),'error');return;}
  try{el.value='';}catch(_){}
  const rows=_csvParse(text);if(rows.length<2){toast(t('bkImportNone'),'error');return;}
  const norm=h=>String(h||'').trim().toLowerCase().replace(/[\s-]+/g,'_'),head=rows[0].map(norm);
  const col=k=>{const al={name:['name','item','product'],brand:['brand','make'],category:['category','cat'],qty:['qty','count','quantity','stock'],low_threshold:['low_threshold','low','reorder_at'],price:['price','sell_price'],cost:['cost','unit_cost','buy_price'],supplier:['supplier','vendor']}[k]||[k];return head.findIndex(h=>al.includes(h));};
  const ci={};['name','brand','category','qty','low_threshold','price','cost','supplier'].forEach(k=>ci[k]=col(k));
  if(ci.name<0){toast(t('invImportHead'),'error');return;}
  const key=(n,b)=>String(n||'').trim().toLowerCase()+'\u0001'+String(b||'').trim().toLowerCase();
  const have=new Map((S.inventory||[]).map(i=>[key(i.name,i.brand),i]));const seen=new Set();
  // A row with no brand (no brand column, or a blank cell) is the one item of that name, whatever its brand: a plain price
  // list or stock count added a second, unbranded copy of every branded item (bug hunt 2026-12-09, app63-1). Several items
  // of that name: the row says to add a brand.
  const byName=new Map();(S.inventory||[]).forEach(i=>{const n=String(i.name||'').trim().toLowerCase();byName.set(n,[...(byName.get(n)||[]),i]);});
  // A decimal comma, as a comma-decimal Excel writes it (7,5 or 4,25), is a decimal point, not a thousands mark (bug hunt
  // 2026-11-18, app47-2: 7,5 came in as 75); 1,000 still reads as a thousand.
  const num=v=>{v=String(v==null?'':v).trim();if(v==='')return null;const a=_asciiDigits(v);if(/^-?\d+,\d{1,2}$/.test(a))v=a.replace(',','.');const n=_flxNum(v);return isFinite(n)?n:NaN;};
  const plan=rows.slice(1).map((r,i)=>{
    const g=k=>ci[k]<0?'':String(r[ci[k]]??'').trim(),errs=[];
    const name=g('name');if(!name)errs.push('invImportErrName');
    let item=have.get(key(name,g('brand')))||null;
    if(!item&&!g('brand')){const same=byName.get(name.toLowerCase())||[];if(same.length===1)item=same[0];else if(same.length>1)errs.push('invImportErrBrand');}
    const k=item?'\u0002'+item.id:key(name,g('brand'));if(seen.has(k))errs.push('bkImportErrDupFile');seen.add(k);
    const qty=num(g('qty')),price=num(g('price')),cost=num(g('cost')),low=num(g('low_threshold'));
    if(qty!==null&&!(Number.isInteger(qty)&&qty>=0&&qty<=100000))errs.push('invImportErrQty');
    [price,cost].forEach(v=>{if(v!==null&&!(v>=0&&v<=100000))errs.push('invImportErrPrice');});
    if(low!==null&&!(Number.isInteger(low)&&low>=0))errs.push('invImportErrQty');
    return{line:r.line||i+2,name,brand:g('brand')||(item&&item.brand)||null,cat:g('category')||null,qty,price,cost,low,supplier:g('supplier')||null,item,errs:[...new Set(errs)]};
  });
  const ok=plan.filter(p=>!p.errs.length),bad=plan.filter(p=>p.errs.length);
  // The count shown beside the file's is the database's now, as applyStockTake reads it (full review 2026-12-25, app-14#1):
  // this screen's copy can be behind. Not readable: the screen's.
  const now=new Map(),cids=ok.filter(p=>p.item&&p.qty!==null).map(p=>p.item.id);
  for(let i=0;i<cids.length;i+=100){
    let q;try{q=await sb.from('inventory').select('id,qty').in('id',cids.slice(i,i+100));}catch(_){q=null;}
    if(!q||q.error||!Array.isArray(q.data))break;
    q.data.forEach(x=>now.set(x.id,x.qty));
  }
  const held=it=>Number(now.has(it.id)?now.get(it.id):it.qty)||0;
  S._invCsv=ok;
  const cell=v=>v===null||v===undefined?'':esc(v);
  const tr=p=>`<tr${p.errs.length?' class="flt-rd"':''}><td>${p.line}</td><td>${esc(p.name)}${p.brand?' · '+esc(p.brand):''}</td><td>${p.item?t('invImportUpd'):t('invImportNew')}</td><td>${p.item&&p.qty!==null&&held(p.item)!==p.qty?`<bdi>${held(p.item)} &rarr; ${cell(p.qty)}</bdi>`:cell(p.qty)}</td><td>${cell(p.price)}</td><td>${cell(p.cost)}</td><td>${p.errs.map(e=>esc(t(e))).join(', ')}</td></tr>`;
  confirmDialog({title:t('invImportTitle'),body:`<div>${esc(t('bkImportReady').replace('{0}',ok.length).replace('{1}',bad.length))}</div><div class="table-wrapper flt-csvwrap"><table class="queue-table flt-fs12"><thead><tr><th>#</th><th>${t('invItemName')}</th><th></th><th>${t('invQty')}</th><th>${t('invPrice')}</th><th>${t('invCost')}</th><th></th></tr></thead><tbody>${plan.map(tr).join('')}</tbody></table></div>`,
    confirmLabel:_tnk('bkImportGo',ok.length).replace('{0}',ok.length),confirmClass:'btn-green',onConfirm:()=>_invCsvImport()});
  if(!ok.length){const b=document.querySelector('#confirm-modal .btn-green');if(b)b.disabled=true;}
}
async function _invCsvImport(){
  const plan=S._invCsv||[];S._invCsv=null;if(!plan.length)return;let n=0,stop=null;
  for(const p of plan){stop=p;
    const upd={};if(p.price!==null)upd.price=p.price;if(p.cost!==null)upd.cost=p.cost;if(p.low!==null)upd.low_threshold=p.low;
    if(p.supplier&&_invX().ok)upd.supplier=p.supplier;
    if(p.item){
      if(Object.keys(upd).length&&await _wr(sb.from('inventory').update(upd).eq('id',p.item.id),'inventory import'))break;
      if(p.qty!==null&&!await _invSetCount(p.item.id,p.qty))break; // every count is sent (app44-3, app-14#1): the server sets it against its own figure, and writes no movement when they are equal (app68-8)
    }else{
      const row={id:uid(),name:p.name,brand:p.brand,category:p.cat||'Other',qty:p.qty||0,low_threshold:p.low||0,updated_at:new Date().toISOString(),...upd};
      if(await _wr(sb.from('inventory').insert(row),'inventory import'))break;
    }
    n++;stop=null;
  }
  // A refusal part-way says how far it got and where it stopped (full review 2026-12-22, app68-9), not a plain "Imported n".
  if(stop){const m=_lgw(()=>t('invImportStopped').replace('{0}',n).replace('{1}',plan.length).replace('{2}',stop.line).replace('{3}',()=>stop.name||''));logAction(m);toast(m,'error');}
  else{logAction(_lgw(()=>t('invImported').replace('{0}',n)));toast(t('invImported').replace('{0}',n));}
  await loadData();_invXLoad(true);renderInventory();
}
let _invAdjPend={},_invAdjTimer=null;
// Debounced audit log: rapid +/- taps collapse into one net entry per item. Only movements the
// row actually took are logged.
function _invAdjLog(id,d){if(!d)return;_invAdjPend[id]=(_invAdjPend[id]||0)+d;clearTimeout(_invAdjTimer);_invAdjTimer=setTimeout(()=>{const pend=_invAdjPend;_invAdjPend={};Object.keys(pend).forEach(iid=>{const n=pend[iid];if(!n)return;const item=(S.inventory||[]).find(x=>x.id===iid);logAction(_lgw(()=>t('logStockAdj').replace('{0}',item?item.name:iid).replace('{1}',(n>0?'+':'')+n)));});},2500);}
// The +/- buttons. Each tap moves the count on screen at once; the row is then moved by the taps as
// a DELTA, read-and-compare like every other stock movement. The old write sent "the count this
// screen last loaded, plus one", which overwrote whatever a till had sold since (inventory has no
// live feed, so a desk could be hours behind). Taps made while a write is out are sent together
// once it lands, one write per item at a time.
const _invAdjQ={};
function adjInv(id,delta){
  const it=(S.inventory||[]).find(x=>x.id===id);if(!it)return;
  const cur=Number(it.qty)||0;
  // Nothing on the shelf to take away. An oversold item sits below zero on purpose (_invApplyDelta);
  // a - tap used to clamp it UP to 0 and log "+2" for pressing minus.
  if(delta<0&&cur<=0)return;
  it.qty=cur+delta;
  const q=_invAdjQ[id]||(_invAdjQ[id]={pend:0,busy:false});q.pend+=delta;
  renderInventory();
  if(!q.busy)_invAdjDrain(id);
}
async function _invAdjDrain(id){
  const q=_invAdjQ[id];q.busy=true;
  try{
    while(q.pend){
      const d=q.pend;q.pend=0;
      const it=(S.inventory||[]).find(x=>x.id===id),base=(Number(it&&it.qty)||0)-d; // the count the row was last known to hold
      // The screen keeps this write and every tap made while it is out (2026-11-10): rolled back to the last known count
      // during the write, the next tap read a figure short by it, and a minus tap passed the nothing-on-the-shelf guard.
      // Only an older database's fallback bets on the last known count, so _invMove is handed it (opt.base).
      const mv=await _invMove(id,d,'correction',{base}),next=mv?mv.qty:null;
      if(mv&&mv.moveId){const W=S._invWhy||(S._invWhy={}),w=W[id]||(W[id]={ids:[],net:0});w.ids.push(mv.moveId);w.net+=d;}
      const it2=(S.inventory||[]).find(x=>x.id===id);
      if(next===null){ // refused or unreadable (the error is already on screen): show what the row really holds
        q.pend=0;
        if(it2&&it2===it)it2.qty=base; // not this write, nor the taps made meanwhile (dropped with it); a reload since holds the row's own count
        try{const r=await sb.from('inventory').select('qty').eq('id',id).maybeSingle();if(r&&!r.error&&r.data&&it2)it2.qty=Number(r.data.qty)||0;}catch(_){}
        break;
      }
      if(it2){const v=next+q.pend;if(Number(it2.qty)!==v){it2.qty=v;if(S.view==='staff'&&S.staffTab==='inventory')renderInventory();}} // taps made while this one was out stay on screen; another till's sale since shows now
      _invAdjLog(id,d);
    }
  }finally{q.busy=false;if(S.view==='staff'&&S.staffTab==='inventory')renderInventory();}
}
function toggleStockTake(){S.invCount=!S.invCount;S.invCounts={};renderInventory();}
function _stockTakeDiffs(){
  return Object.entries(S.invCounts||{}).map(([id,v])=>{
    if(v===''||v==null)return null;
    const it=(S.inventory||[]).find(x=>x.id===id);if(!it)return null;
    const to=Math.max(0,parseInt(v)||0),from=Number(it.qty)||0;
    return to!==from?{it,from,to}:null;
  }).filter(Boolean);
}
async function applyStockTake(){
  // The counts are set against the shelf as the database holds it now (bug hunt 2026-11-11, app44-3): against this screen's copy,
  // which can be behind, a count equal to that copy was dropped as "No changes" though the shelf held another figure.
  const ids=Object.keys(S.invCounts||{}).filter(id=>{const v=S.invCounts[id];return v!==''&&v!=null;});
  for(let i=0;i<ids.length;i+=100){ // in hundreds: one long id list is one long address
    let r;try{r=await sb.from('inventory').select('id,qty').in('id',ids.slice(i,i+100));}catch(e){r={error:e};}
    if(!r||r.error||!Array.isArray(r.data)){toast(t('errConnection'),'error');return;}
    r.data.forEach(x=>{const it=(S.inventory||[]).find(y=>y.id===x.id);if(it)it.qty=Number(x.qty)||0;});
  }
  const diffs=_stockTakeDiffs();
  if(!diffs.length){toast(t('stNoChanges'),'warning');return;}
  confirmDialog({
    title:t('stStartBtn'),
    body:diffs.slice(0,10).map(d=>`${esc(d.it.name)}: ${d.from} → ${d.to}`).join('<br>')+(diffs.length>10?'<br>…':''),
    confirmLabel:t('stApplyBtn').replace('{0}',diffs.length),
    confirmClass:'btn-green',
    onConfirm:async()=>{
      let _failed=false;
      for(const d of diffs){
        // A count, as a stock_take movement where the database has them (_invSetCount).
        if(!await _invSetCount(d.it.id,d.to)){_failed=true;break;} // stop on the first failure; already-applied corrections stay logged
        d.it.qty=d.to;
        delete S.invCounts[d.it.id]; // applied: drop it so a retry only carries what is left
        logAction(_lgw(()=>t('logStockTake').replace('{0}',d.it.name).replace('{1}',d.from).replace('{2}',d.to)));
      }
      // Only a clean run ends stock-take mode. Wiping the counts on the first refusal threw
      // away every figure the staffer had typed for the rest of the shelf.
      if(!_failed){S.invCount=false;S.invCounts={};}
      renderInventory();
    }
  });
}
function delInvItem(id){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const it=(S.inventory||[]).find(x=>x.id===id);if(!it)return;
  // A booking stores its add-ons as {id,qty} and looks the price up live, so deleting the
  // product silently drops the charge to zero on every booking still carrying it - the roster
  // chip, the edit-price total and the close-out all lose the money at once. Sessions already
  // refuse to be deleted out from under their bookings; so does this.
  const _live=getQueue().filter(e=>['waiting','waitlist','active'].includes(e.status)&&entryAddons(e).some(a=>String((a&&typeof a==='object')?a.id:a)===String(id))).length;
  if(_live){toast(t('invDelInUse').replace('{0}',_live),'error');return;}
  // Nor while a ridden booking still reads its price from it (2026-10-05): one not paid yet (the
  // money owed would drop), or one whose add-on line was saved before lines kept the price they
  // were sold at (entryAddons' p): its amount, paid or not, would change in every report.
  const _priced=getQueue().filter(e=>e.status!=='cancelled'&&e.status!=='removed'&&entryAddons(e).some(a=>String(a.id)===String(id)&&((e.status==='done'&&!e.paid)||a.p===undefined))).length;
  if(_priced){toast(t('invDelPriced').replace('{0}',_priced),'error');return;}
  confirmDialog({title:t('deleteBtn'),body:esc(it.name),confirmLabel:t('deleteBtn'),confirmClass:'btn-red',onConfirm:async()=>{
    if(await _wr(sb.from('inventory').delete().eq('id',id),'delete item'))return;
    await loadData();renderInventory();
  }});
}
