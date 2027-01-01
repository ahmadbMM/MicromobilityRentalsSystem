function updateColorPreview(){const p=document.getElementById('color-prev');if(p)p.innerHTML=S.addBikeColors.map(c=>`<span class="flt-cdot" data-cssv="${_cssv({'--flt-bg':_bkHex(c)})}"></span>`).join('');}
function addColorSlot(){if(S.addBikeColors.length>=4)return;S.addBikeColors.push('#ffffff');S.addBikeColorNames.push('');renderBikes();}
function removeColor(i){if(S.addBikeColors.length<=1)return;S.addBikeColors.splice(i,1);S.addBikeColorNames.splice(i,1);renderBikes();}

// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderBikes_1(event,el,a0){S.addBikeType=a0;renderBikes()}
function _bkCountsSet(v){S._bkCountsAs=v==='Road'||v==='Hybrid'?v:'';renderBikes();}
function _bkCountsVal(){return S.addBikeType==='Gravel'&&(S._bkCountsAs==='Road'||S._bkCountsAs==='Hybrid')?S._bkCountsAs:null;}
function _on_renderBikes_2(event,el,a0){S.addBikeColors[a0]=el.value;updateColorPreview()}
function _on_renderBikes_3(event,el,a0){S.addBikeColorNames[a0]=el.value}
function _on_renderBikes_4(event,el){S._bkFrame=el.value;_updateBkNamePreview()}
function _on_renderBikes_5(event,el){S._bkNumber=el.value;_updateBkNamePreview();_bkNumberHint(el.value)}
function _on_renderBikes_6(event,el){if(S._bkNameMode==='person')S._bkName=el.value;}
function _bkNameModeSet(m){S._bkNameMode=m==='person'?'person':'auto';if(S._bkNameMode==='person'&&_bkNameIsCode(S._bkName))S._bkName='';renderBikes();if(S._bkNameMode==='person')document.getElementById('bk-name')?.focus();}
function _on_renderBikes_7(event,el){S.addBikeSize=el.value;_updateBkNamePreview()}
function _on_renderBikes_8(event,el){S._bkStartDate=el.value}
function _on_renderBikes_9(event,el){S._bkWeight=el.value}
function _on_renderBikes_10(event,el){S._bkSpeeds=el.value}
function _on_renderBikes_11(event,el){pickImage(el,u=>{S._bkPhoto=u;renderBikes();},480)}
function _on_renderBikes_12(event,el){S._bkPhoto='';renderBikes()}
function _on_renderBikes_13(event,el,a0,a1){S.bkSortDir=(S.bkSortCol===a0&&S.bkSortDir===1)?-1:1;S.bkSortCol=a1;renderBikes()}
// "+ Road", "+ Hybrid"...: a new bike starts from an empty form, as "+ Add bike" does (2026-10-05) -
// the last bike edited or cloned left its serial, tag and notes (and its brand, price...) in it.
function _on_renderBikes_14(event,el,a0){_resetBikeForm();S.showAddBike=true;S.addBikeType=a0;S.editBikeId=null;S.addBikeSize='M';S.addBikeColors=['#03ff89'];S.addBikeColorNames=[''];S._bkName='';S._bkFrame='';S._bkNumber=String(_nextBikeNumber());renderBikes();_scrollToBikeForm()}
function _on_renderBikes_15(event,el,a0){_resetBikeForm();S.showAddBike=true;S.addBikeType=a0;S.editBikeId=null;S.addBikeSize='M';S.addBikeColors=['#03ff89'];S.addBikeColorNames=[''];S._bkName='';S._bkFrame='';S._bkNumber=String(_nextBikeNumber());renderBikes();_scrollToBikeForm()}
function _on_renderBikes_16(event,el){S.bkShowRetired=!S.bkShowRetired;renderBikes()}
function _on_renderBikes_17(event,el){el.style.borderColor='rgba(var(--tint-rgb),.15)'}
function _on_renderBikes_18(event,el){el.style.borderColor='rgba(var(--tint-rgb),.07)'}
function _on_renderBikes_19(event,el){S.bkView='grid';renderBikes()}
function _on_renderBikes_20(event,el){S.bkView='table';renderBikes()}
function _on_renderBikes_21(event,el){if(event.key==='Enter'||event.key===' '){event.preventDefault();setBkStatus('maintenance');}}
function _on_renderBikes_22(event,el){S.bkSearch='';S.bkTypeFilter='all';S.bkStatus='all';S.bkSize='all';S.bkBrand='all';S.bkModel='all';renderBikes()}
function _on_renderBikes_23(event,el){S.bkTypeFilter=el.value;renderBikes()}
function _on_renderBikes_24(event,el){S.bkBrand=el.value;S.bkModel='all';renderBikes()}
function _on_renderBikes_25(event,el){S.bkModel=el.value;renderBikes()}
function renderBikes(_resultsOnly){
  if(!_resultsOnly&&document.activeElement&&document.activeElement.id==='bk-search-input'&&document.getElementById('bk-results'))_resultsOnly=true;
  if(!document.getElementById('tab-bikes'))return; // Bikes UI now lives inside the Inventory > Bikes section
  _stLoad('bikes');_bsvNeed();_repLoad();
  const bikes=getBikes();
  // "Total" is the fleet, and a retired bike is not in the fleet — it is kept only so the
  // bookings that went out on it still name it. It is counted in its own section below,
  // which says how many there are; counting it here too would inflate the one number staff
  // read as "how many bikes do we have". A bike in for maintenance IS still ours, and has
  // its own card beside this one, so it stays in.
  const live=bikes.filter(b=>b.status!=='retired');
  const total=live.length,nAvail=live.filter(b=>b.status==='available').length,
        nUse=live.filter(b=>b.status==='in-use').length,
        nMaint=live.filter(b=>b.status==='maintenance').length;
  const bkTypeOpts=['all','Road','Hybrid','Mountain','Kids','Gravel'].map(ty=>
    `<option value="${ty}"${S.bkTypeFilter===ty?' selected':''}>${ty==='all'?t('filterAll'):typeLabel(ty)}</option>`).join('');
  const bkStatusOpts=['all','available','in-use','check','maintenance','missing','retired'].map(s=>{
    const l={all:t('filterAll'),available:t('availLabel'),'in-use':t('inUseLabel'),check:t('checkLabel'),maintenance:t('maintLabel'),missing:t('missingLabel'),retired:t('retiredLabel')}[s];
    return`<option value="${s}"${S.bkStatus===s?' selected':''}>${l}</option>`;}).join('');
  const bkSizeOpts=['all',...BIKE_SIZES].map(sz=>
    `<option value="${sz}"${S.bkSize===sz?' selected':''}>${sz==='all'?t('filterAll'):sz}</option>`).join('');
  // Brand and model come from the fleet itself; a model list follows the chosen brand.
  const _bkBrand=S.bkBrand||'all',_bkModel=S.bkModel||'all';
  const _uniq=a=>[...new Set(a.filter(Boolean).map(v=>String(v).trim()).filter(Boolean))].sort((x,y)=>x.localeCompare(y,undefined,{numeric:true}));
  const bkBrandOpts=['all',..._uniq(bikes.map(b=>b.brand))].map(v=>`<option value="${esc(v)}"${_bkBrand===v?' selected':''}>${v==='all'?t('filterAll'):esc(v)}</option>`).join('');
  const bkModelOpts=['all',..._uniq(bikes.filter(b=>_bkBrand==='all'||String(b.brand||'').trim()===_bkBrand).map(b=>b.model))].map(v=>`<option value="${esc(v)}"${_bkModel===v?' selected':''}>${v==='all'?t('filterAll'):esc(v)}</option>`).join('');
  const bkSearch=S.bkSearch||'';
  const isEdit=!!S.editBikeId;const editBike=isEdit?bikes.find(b=>b.id===S.editBikeId):null;
  const curSize=(isEdit&&editBike)?(S.addBikeSize||editBike.size):S.addBikeSize;
  const sizeOpts=BIKE_SIZES.map(v=>`<option value="${v}"${curSize===v?' selected':''}>${v}</option>`).join('');
  const bkTypeBtns=['Road','Hybrid','Mountain','Kids','Gravel'].map(ty=>
    `<button class="toggle-btn${S.addBikeType===ty?' active':''}" aria-pressed="${(S.addBikeType===ty)?'true':'false'}" data-on-click="${_on("_on_renderBikes_1",_EV,_EL,ty)}">${typeLabel(ty)}</button>`).join('');
  // Gravel only: which type's amounts the bike adds to ('' = Gravel's own)
  const bkCountsField=S.addBikeType==='Gravel'?`<div class="form-row"><div class="form-group flt-fgtype"><label>${t('bkCountsAs')}</label><div class="toggle-group" role="group" aria-label="${esc(t('bkCountsAs'))}">${['','Road','Hybrid'].map(v=>`<button type="button" class="toggle-btn${(S._bkCountsAs||'')===v?' active':''}" aria-pressed="${(S._bkCountsAs||'')===v?'true':'false'}" data-on-click="${_on("_bkCountsSet",v)}">${v?typeLabel(v):t('bkCountsNone')}</button>`).join('')}</div></div></div>`:'';
  const colorSlots=S.addBikeColors.map((c,i)=>`
    <div class="color-slot flt-cslot">
      <input aria-label="${esc(t('colorWord'))} ${i+1}" type="color" value="${_bkHex(c)}" data-on-input="${_on("_on_renderBikes_2",_EV,_EL,i)}">
      <input aria-label="${esc(t('colorNameLabel'))}" type="text" placeholder="${t('colorNameLabel')}" value="${esc(S.addBikeColorNames[i]||'')}"
        data-on-input="${_on("_on_renderBikes_3",_EV,_EL,i)}"
        class="flt-cname">
      ${S.addBikeColors.length>1?`<button class="color-del" data-on-click="${_on("removeColor",i)}" type="button" aria-label="${esc(t('removeBtn'))}">&#x2715;</button>`:''}</div>`).join('');
  const addColorBtn=S.addBikeColors.length<4?`<button class="add-color-slot" data-on-click="${_on("addColorSlot")}" type="button">+<br>${t('colorWord')}</button>`:'';
  const frameField=`<select id="bk-frame" data-on-change="${_on("_on_renderBikes_4",_EV,_EL)}">
      <option value=""${!S._bkFrame?' selected':''}>—</option>
      ${_bkFrameList().map(f=>`<option value="${esc(f)}"${S._bkFrame===f?' selected':''}>${esc(_frameLabel(f))}</option>`).join('')}
    </select>`;
  
  // The next free number is suggested; staff may type another. A number already on a live
  // bike is called out under the field and refused at save.
  const formNum=isEdit?(S._bkNumber||''):(S._bkNumber||_nextBikeNumber());
  S._bkNumber=String(Number(formNum)||'');
  const _numTaken=_bkNumberTaken(formNum,isEdit?S.editBikeId:null);
  const numField=`<input id="bk-number" type="text" data-num inputmode="numeric" min="1" max="9999" step="1" value="${Number(formNum)||''}" data-on-input="${_on("_on_renderBikes_5",_EV,_EL)}"${_numTaken?` data-cssv="${_cssv({'border-color':'var(--red)'})}"`:''}><div id="bk-number-hint" class="${_numTaken?'flt-nhint-bad':'flt-nhint'}">${_numTaken?esc(t('bikeNumberTaken').replace('{0}',_numTaken.name)):t('bikeNumberEditHint')}</div>`;
  const _autoNm=genBikeName(S.addBikeType,S._bkFrame,formNum,curSize);
  const _byPerson=S._bkNameMode==='person';
  const _nameVal=_byPerson?(S._bkName||''):_autoNm;
  const autoNamePreview=`<div class="form-group full flt-mb16"><label for="bk-name">${t('bikeNameLabel')}</label>
    <div class="toggle-group flt-namemode" role="group" aria-label="${esc(t('bikeNameLabel'))}">${['auto','person'].map(m=>`<button type="button" class="toggle-btn${(_byPerson?'person':'auto')===m?' active':''}" aria-pressed="${(_byPerson?'person':'auto')===m?'true':'false'}" data-on-click="${_on("_bkNameModeSet",m)}">${t(m==='auto'?'bkNameAutoOpt':'bkPersonPh')}</button>`).join('')}</div>
    <div class="flt-namerow">
      <input id="bk-name" type="text" value="${esc(_nameVal)}" placeholder="${esc(_byPerson?t('bkPersonPh'):_autoNm)}" maxlength="60"
        class="flt-name"${_byPerson?'':' readonly aria-readonly="true"'}
        data-on-input="${_on("_on_renderBikes_6",_EV,_EL)}">
    </div></div>`;
  const addForm=(S.showAddBike||isEdit)?`<div class="inline-form" id="bk-add-form">
    <h2 class="form-title">${isEdit?t('editBikeTitle'):t('addBikeTitle')}</h2>
    <div class="form-row">
      <div class="form-group flt-fgtype"><label>${t('bikeCategoryLabel')}</label><div class="toggle-group">${bkTypeBtns}</div></div>
      <div class="form-group"><label for="bk-frame">${t('bikeFrameTypeLabel')} ${_optEditBtn('frames')}</label>${frameField}</div>
      <div class="form-group flt-fgsize"><label for="bk-size">${t('walkinSize')}</label><select id="bk-size" data-on-change="${_on("_on_renderBikes_7",_EV,_EL)}">${sizeOpts}</select></div>
    </div>
    ${bkCountsField}
    <div class="form-row">
      <div class="form-group"><label for="bk-number">${t('bikeNumberLabel')}</label>${numField}</div>
    </div>
    ${autoNamePreview}
    <div class="form-row">
      <div class="form-group"><label for="bk-start">${t('bikeStartDate')}</label><input id="bk-start" type="date" value="${esc(S._bkStartDate||'')}" data-on-change="${_on("_on_renderBikes_8",_EV,_EL)}"></div>
      ${isEdit&&editBike&&(_bkOut(editBike))&&editBike.retired_date?`<div class="form-group"><label>${t('bikeEndDate')}</label><input aria-label="${esc(t('bikeEndDate'))}" type="date" value="${esc(editBike.retired_date)}" readonly class="flt-ro"></div>`:''}
    </div>
    <div class="form-row">
      <div class="form-group"><label>${t('bikeBrand')} ${_optEditBtn('brands')}</label>${_bkFieldHtml('bk-brand',S._bkBrand,S._bkBrandAdd,_bkBrandNames())}</div>
      <div class="form-group"><label for="bk-model">${t('bikeModel')} ${S._bkBrand?_optEditBtn('models'):''}</label>${S._bkBrand?_bkFieldHtml('bk-model',S._bkModel,S._bkModelAdd,_bkModelsFor(S._bkBrand)):`<select id="bk-model" disabled aria-disabled="true"><option value="">${t('bkChooseBrandFirst')}</option></select>`}</div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>${t('bikeGroupset')} ${_optEditBtn('groupsets')}</label>${_bkFieldHtml('bk-groupset',S._bkGroupset,S._bkGroupsetAdd,_bkGroupsetList())}</div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>${t('bikeWheelSize')} ${_optEditBtn('wheels')}</label>${_bkFieldHtml('bk-wheel',S._bkWheel,S._bkWheelAdd,_bkWheelList())}</div>
      <div class="form-group"><label>${t('bikeBrakes')} ${_optEditBtn('brakes')}</label>${_bkFieldHtml('bk-brake',S._bkBrake,S._bkBrakeAdd,_bkBrakeList())}</div>
      <div class="form-group"><label for="bk-weight">${t('bikeWeight')}</label><input id="bk-weight" type="text" data-num inputmode="decimal" min="0" step="0.1" value="${esc(S._bkWeight)}" placeholder="—" data-on-input="${_on("_on_renderBikes_9",_EV,_EL)}" class="flt-mw120"></div>
      <div class="form-group"><label for="bk-speeds">${t('bikeSpeeds')}</label><select id="bk-speeds" class="flt-mw140" data-on-change="${_on("_on_renderBikes_10",_EV,_EL)}"><option value="">—</option>${Array.from({length:50},(_,i)=>i+1).map(n=>`<option value="${n}"${S._bkSpeeds===String(n)?' selected':''}>${n}</option>`).join('')}</select></div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label>${t('bikeRentalPrice')} (SAR)</label>
        ${!isAdmin()?`<div class="flt-pricero">${S._bkRentalPrice?`${_money(S._bkRentalPrice)}`:'—'} <span class="flt-fs11">(${t('adminOnlyMsg')})</span></div>`:(()=>{
          const presets=['57.5','75','95','105','175','250'];
          const isCustom=S._bkRentalPrice&&!presets.includes(S._bkRentalPrice);
          const sel=isCustom?'custom':S._bkRentalPrice;
          const opts=[
            `<option value="">${t('notSetOpt')}</option>`,
            `<option value="57.5"${sel==='57.5'?' selected':''}>SAR 57.5</option>`,
            `<option value="75"${sel==='75'?' selected':''}>SAR 75</option>`,
            `<option value="95"${sel==='95'?' selected':''}>SAR 95</option>`,
            `<option value="105"${sel==='105'?' selected':''}>SAR 105</option>`,
            `<option value="175"${sel==='175'?' selected':''}>SAR 175 - ${t('priceVipDiscount')}</option>`,
            `<option value="250"${sel==='250'?' selected':''}>SAR 250</option>`,
            `<option value="custom"${sel==='custom'?' selected':''}>${t('priceCustomOpt')}</option>`,
          ].join('');
          return`<select aria-label="${esc(t('bikeRentalPrice'))}" id="bk-rental-price" data-on-change="${_on("setBkRentalPrice",_P("value"))}">${opts}</select>`
            +(isCustom?`<button type="button" class="btn-sm btn-secondary flt-pricecus" data-on-click="${_on('_showCustomPriceModal',1)}">${t('customWord')}: ${_money(S._bkRentalPrice)}</button>`:''); // a tap opens the amount again: re-picking Custom fires no change (full review 2026-12-22, app59-3)
        })()}
      </div>
    </div>
    <div class="form-group flt-mb16">
      <label>${t('bikeColorsLabel')} &nbsp;<span class="label-hint">${t('colorsHint')}</span></label>
      <div class="color-builder">
        <div id="color-prev" class="flt-cprev">${S.addBikeColors.map(c=>`<span class="flt-cdot" data-cssv="${_cssv({'--flt-bg':_bkHex(c)})}"></span>`).join('')}</div>
        <div class="color-slots">${colorSlots}${addColorBtn}</div>
      </div>
    </div>
    <div class="form-group flt-mb16">
      <label>${t('bikePhotoLabel')}</label>
      <div class="flt-photorow">
        ${S._bkPhoto?`<img loading="lazy" decoding="async" src="${esc(S._bkPhoto)}" alt="" class="flt-photo54">`:''}
        <label class="btn-secondary flt-upload">${t('uploadPhotoBtn')}<input type="file" accept="image/*" class="flt-hide" data-on-change="${_on("_on_renderBikes_11",_EV,_EL)}"></label>
        ${S._bkPhoto?`<button class="btn-secondary flt-rmphoto" data-on-click="${_on("_on_renderBikes_12",_EV,_EL)}">${t('removePhotoBtn')}</button>`:''}
      </div>
    </div>
    ${_bkCostHtml()}
    ${_bkPrivHtml(isEdit)}
    ${isEdit&&editBike?_bkPageHtml(editBike):''}
    <div class="flt-g8">
      <button class="btn-secondary" data-on-click="${_on("cancelBikeForm")}">${t('cancelBtn')}</button>
      <button class="btn-primary" data-on-click="${_on(isEdit?'saveBikeEdit':'addBike')}"> ${isEdit?t('saveBikeBtn'):t('addBikeBtn')}</button>
    </div>
  </div>`:'';
  
  const sortOrder={available:0,'in-use':1,maintenance:2,retired:3};
  const sizeOrder={XS:0,S:1,M:2,L:3};

  
  const bikeUserMap={};
  getQueue().filter(e=>e.status==='active').forEach(e=>{
    getAssignedBikeIds(e).forEach(bid=>{if(!bikeUserMap[bid])bikeUserMap[bid]=e;});
  });

  // Edit (and Found for a missing bike) stay on the row; the rest are in its ⋯ menu (2026-10-03): up to
  // six buttons stacked in the cell made every row 100-180px tall and ran off the right of a laptop.
  // One ⋯ menu for a bike, on its table row and on its grid card (full review 2026-12-22): the card had a shorter set of
  // its own, so a bike waiting for its check could not be cleared, or sent to maintenance, from the grid. The two check
  // actions only for staff who may use them, as on the bike's profile: _bkCheckClear turns the others away in silence.
  function bikeMenu(b,orphaned){
    const isRetired=_bkOut(b),isMaint=b.status==='maintenance',can=_bpFleetCan();
    return _rowMenu('bike:'+b.id,[
      {label:t('cloneBtn'),act:()=>startClone(b.id)},
      b.status==='check'&&can?{label:t('chkOkBtn'),act:()=>_bkCheckClear(b.id,'available')}:null,
      b.status==='check'&&can?{label:t('chkMaintBtn'),act:()=>_bkCheckClear(b.id,'maintenance')}:null,
      b.status==='available'?{label:t('maintBtn'),act:()=>setMaintenance(b.id)}:null,
      b.status==='available'?{label:t('missingBtn'),act:()=>setMissing(b.id)}:null,
      !isRetired&&_bsvCan()?{label:t('bsvBtn'),act:()=>_bsvOpen(b.id)}:null,
      !isRetired&&_bsvCan()&&_bkSvcNext(b.id)?{label:t('bsvCancel'),act:()=>_bsvCancel(b.id)}:null,
      orphaned?{label:t('releaseBikeBtn'),act:()=>releaseBike(b.id)}:{label:isRetired?t('restoreBtn'):t('retireBtn'),act:()=>isMaint?setMaintenance(b.id):toggleRetire(b.id)},
      (b.status!=='in-use'&&!isRetired)?{label:t('deleteBtn'),danger:true,act:()=>delBike(b.id)}:null],b.name);
  }
  function renderBikeRow(b){
    const isRetired=_bkOut(b);
    const isMaint=b.status==='maintenance',amber=isMaint||b.status==='check';
    const sel=(S.bkSelected||[]).includes(b.id);
    const dot=b.status==='available'?'dot-green':b.status==='in-use'?'dot-blue':amber?'dot-orange':'dot-red';
    const slbl=_bkStatusLabel(b);
    const scls=b.status==='available'?'flt-st-green':b.status==='in-use'?'flt-st-orange':amber?'flt-st-orange':'flt-st-red';
    const colors=b.colors&&b.colors.length?b.colors:['#03ff89'];
    const colorSwatches=colors.map((c,ci)=>{
      const cn=b.color_names&&b.color_names[ci]?b.color_names[ci]:'';
      return`<div class="flt-sw">
        <span title="${esc(cn)}" class="flt-sw13" data-cssv="${_cssv({'--flt-bg':_bkHex(c)})}"></span>
        ${cn?`<span class="flt-swname">${esc(cn)}</span>`:''}
      </div>`;
    }).join('');
    
    const user=bikeUserMap[b.id];
    const orphaned=b.status==='in-use'&&!user;
    const el=b.status==='in-use'&&user?rideElapsed(user.id):null;
    const riderCell=user
      ?`<div class="flt-rider">${esc(user.name)}</div>
        <div class="flt-riderq">#${user.queueNum}${el?` &nbsp;·&nbsp; <span class="flt-ml">${el}</span>`:''}</div>`
      :orphaned
        ?`<div class="flt-norider">${t('noRiderAssigned')}</div>`
        :`<span class="flt-mu">—</span>`;
    const rowBorderCls=orphaned?'flt-trb-warn':b.status==='available'?'flt-trb-green':b.status==='in-use'?'flt-trb-blue':'flt-trb-red';
    const rowBgCls=orphaned?' flt-bg-warn':b.status==='in-use'?' flt-bg-blue':isRetired?' flt-bg-out':'';
    return`<tr class="${rowBorderCls}${rowBgCls}${sel?' flt-bg-sel':''}">
      <td class="bk-cell-sel flt-tc"><input type="checkbox" aria-label="${esc(b.name)}" ${sel?'checked':''} data-on-click="${_on("_bkToggleSel",b.id)}"></td>
      <td class="bk-cell-name"><div class="flt-ac10">${b.photo?`<img loading="lazy" decoding="async" src="${esc(b.photo)}" alt="" class="flt-photo38">`:''}<button type="button" data-on-click="${_on("openBikeProfile",b.id)}" title="${esc(b.name)}" class="flt-namebtn"><span class="rider-name flt-ul">${esc(b.name)}</span></button></div><div class="flt-g4c flt-namesw">${colorSwatches}</div></td>
      <td data-label="${esc(t('bikeBrand'))} · ${esc(t('bikeModel'))}" class="flt-w7s13">${b.brand?esc(b.brand):`<span class="flt-mu">—</span>`}${b.model?`<div class="flt-sub2">${esc(b.model)}</div>`:''}</td>
      <td data-label="${esc(t('bikeGroupset'))} · ${esc(t('bikeSpeeds'))}" class="flt-w7s13">${b.groupset?esc(b.groupset):`<span class="flt-mu">—</span>`}${b.speeds?`<span class="flt-speeds"> · ${esc(b.speeds)}</span>`:''}${_bkSpecsLine(b)?`<div class="flt-specs">${_bkSpecsLine(b)}</div>`:''}</td>
      <td data-label="${esc(t('bikeTypeLabel'))} · ${esc(t('frameSizeLabel'))}" class="flt-typesz">${typeBadge(b.type)}<span class="flt-size">${esc(b.size)}</span></td>
      <td data-label="${esc(t('bikeRentalPrice'))}" class="flt-w7nw">${b.rental_price!=null?`${_money(b.rental_price)}`:`<span class="flt-mu">—</span>`}</td>
      <td data-label="${esc(t('colStatus'))}">
        <div class="flt-ac6">
          <span class="avail-dot ${dot} flt-ib"></span>
          <span class="${scls}">${slbl}</span>
        </div>${_bkSvcLine(b)}
      </td>
      <td data-label="${esc(t('colRider'))}">${riderCell}</td>
      <td><div class="actions-cell flt-acts">
        <button class="btn-sm btn-green" data-on-click="${_on("startEdit",b.id)}">${t('editBtn')}</button>
        ${b.status==='missing'?`<button class="btn-sm btn-green" data-on-click="${_on("setMissing",b.id)}">${t('foundBtn')}</button>`:''}
        ${bikeMenu(b,orphaned)}
      </div></td>
    </tr>`;
  }

  function sortDir(col){return S.bkSortCol===col?S.bkSortDir:0;}
  // Two orders in one header cell, for the columns folded together so the table fits (2026-10-27).
  function sortHdr2(a,b){
    const on=[a,b].find(([c])=>sortDir(c));const d=on?sortDir(on[0]):0;
    const btn=([c,l])=>{const dd=sortDir(c),arr=dd===1?' ↑':dd===-1?' ↓':'';return`<button type="button" class="q-sort-btn" data-on-click="${_on("_on_renderBikes_13",_EV,_EL,c,c)}">${l}${arr?`<span aria-hidden="true">${arr}</span>`:''}</button>`;};
    return`<th class="flt-sh${d?' flt-sh-on':''}"${d?` aria-sort="${d===1?'ascending':'descending'}"`:''}>${btn(a)}<span class="th-sep"> · </span>${btn(b)}</th>`;
  }
  function sortHdr(col,label){
    const d=sortDir(col);
    const arrow=d===1?' ↑':d===-1?' ↓':'';
    return`<th class="flt-sh${d?' flt-sh-on':''}"${d?` aria-sort="${d===1?'ascending':'descending'}"`:''}><button type="button" class="q-sort-btn" data-on-click="${_on("_on_renderBikes_13",_EV,_EL,col,col)}">${label}${arrow?`<span aria-hidden="true">${arrow}</span>`:''}</button></th>`;
  }

  function renderBikeGrid(typeBikes,ty){
    if(!typeBikes.length)return _emptyState(noneOf(ty));
    return`<div class="bike-grid">${typeBikes.map(b=>{
      const isMaintG=b.status==='maintenance'||b.status==='check';
      const dot=b.status==='available'?'dot-green':b.status==='in-use'?'dot-blue':isMaintG?'dot-orange':'dot-red';
      const user=bikeUserMap[b.id];
      const orphaned=b.status==='in-use'&&!user;
      const scls=b.status==='available'?'flt-st-green':b.status==='in-use'?'flt-st-orange':isMaintG?'flt-st-orange':'flt-st-red';
      const borderCls=orphaned?'flt-gcb-warn':b.status==='available'?'flt-gcb-green':b.status==='in-use'?'flt-gcb-blue':'flt-gcb-red';
      const isRetiredG=_bkOut(b);
      const bgCls=orphaned?' flt-bg-warn':b.status==='in-use'?' flt-bg-blue':isRetiredG?' flt-bg-out':'';
      const colors=b.colors&&b.colors.length?b.colors:['#03ff89'];
      const dots=colors.map((c,ci)=>`<span class="flt-dot11"${_swA(b,ci)} data-cssv="${_cssv({'--flt-bg':_bkHex(c)})}"></span>`).join('');
      const el=b.status==='in-use'&&user?rideElapsed(user.id):null;
      return`<div class="bike-grid-card ${borderCls}${bgCls}">
        ${b.photo?`<img loading="lazy" decoding="async" src="${esc(b.photo)}" alt="" class="flt-gphoto">`:''}
        <div class="flt-ghead">
          <button type="button" data-on-click="${_on("openBikeProfile",b.id)}" class="flt-gname"><span class="flt-ul">${esc(b.name)}</span></button>
          <div class="flt-gdots">${dots}</div>
        </div>
        <div class="flt-gtags">
          ${typeBadge(b.type)}
          <span class="flt-gsize">${esc(b.size)}</span>
        </div>
        <div class="flt-gst${(user||orphaned)?' flt-gst-mb':''}">
          <span class="avail-dot ${dot} flt-ib"></span>
          <span class="${scls}">${_bkStatusLabel(b)}</span>
          ${el?`<span class="flt-gel"> ${el}</span>`:''}
        </div>
        ${user?`<div class="flt-grider">#${user.queueNum} ${esc(user.name)}</div>`:orphaned?`<div class="flt-norider">${t('noRiderAssigned')}</div>`:''}
        <div class="flt-gacts">
          <div class="flt-g4">
            <button class="btn-sm btn-green flt-f1" data-on-click="${_on("startEdit",b.id)}">${t('editBtn')}</button>
            ${b.status==='missing'?`<button class="btn-sm btn-green flt-f1" data-on-click="${_on("setMissing",b.id)}">${t('foundBtn')}</button>`:''}
            ${bikeMenu(b,orphaned)}
          </div>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  // The size, brand, model and search cuts, for the type sections and for the out-of-service section below them
  // (full review 2026-12-22): that one listed every such bike whatever was searched or picked.
  function bkCut(l){
    if(S.bkSize!=='all')   l=l.filter(b=>b.size===S.bkSize);
    if(_bkBrand!=='all')   l=l.filter(b=>String(b.brand||'').trim()===_bkBrand);
    if(_bkModel!=='all')   l=l.filter(b=>String(b.model||'').trim()===_bkModel);
    if(bkSearch){
      const q=bkSearch.toLowerCase();
      l=l.filter(b=>_sxHit([b.name,b.brand,b.model,b.groupset,b.size,b.type],q));
    }
    return l;
  }
  // What a type with no row says: nothing matches the search and filters, or its bikes are all out of service. Both read
  // "Add your first bike above" (2026-12-30).
  const bkFiltered=!!bkSearch||S.bkStatus!=='all'||S.bkSize!=='all'||_bkBrand!=='all'||_bkModel!=='all';
  function noneOf(ty){const out=bikes.filter(b=>b.type===ty&&_bkOut(b)).length;return bkFiltered?t('noResultsLabel'):out?`${t('lkOutSvc')}: ${out}`:t('noBikes');}
  function renderTypeSection(ty,color){
    if(S.bkTypeFilter!=='all'&&S.bkTypeFilter!==ty) return '';
    // A type with zero bikes ever added gets a compact one-line prompt instead of a full
    // empty header+table, so a fresh fleet doesn't force scrolling past several blank tables.
    if(!bkSearch&&S.bkStatus==='all'&&S.bkSize==='all'&&_bkBrand==='all'&&!bikes.some(b=>_bkIs(b,ty))){
      return`<div class="flt-tp">
        <div class="flt-ac10">
          <div class="flt-tbar20" data-cssv="${_cssv({'--flt-type':color})}"></div>
          <div class="flt-tpname">${typeLabel(ty)}</div>
          <div class="flt-s12mu">${t('noBikes')}</div>
        </div>
        <button class="btn-secondary flt-addty"
          data-on-click="${_on("_on_renderBikes_14",_EV,_EL,ty)}">
          + ${typeLabel(ty)}
        </button>
      </div>`;
    }
    let typeBikes=bikes.filter(b=>b.type===ty);
    // Status-aware: 'all' hides retired+maintenance; a specific status (incl. maintenance/retired) shows only that
    if(S.bkStatus==='all') typeBikes=typeBikes.filter(b=>!_bkOut(b));
    else                   typeBikes=typeBikes.filter(b=>b.status===S.bkStatus);
    typeBikes=bkCut(typeBikes);
    const col=S.bkSortCol||'name';const dir=S.bkSortDir||1;
    typeBikes.sort((a,b)=>{
      let v=0;
      if(col==='name')    v=a.name.localeCompare(b.name);
      else if(col==='brand')   v=(a.brand||'').localeCompare(b.brand||'');
      else if(col==='model')   v=(a.model||'').localeCompare(b.model||'');
      else if(col==='groupset')v=(a.groupset||'').localeCompare(b.groupset||'');
      else if(col==='speeds')  v=(a.speeds||0)-(b.speeds||0);
      else if(col==='size')    v=(sizeOrder[a.size]??9)-(sizeOrder[b.size]??9);
      else if(col==='status')  v=(sortOrder[a.status]??9)-(sortOrder[b.status]??9);
      else if(col==='type')    v=(a.type||'').localeCompare(b.type||'');
      else if(col==='price')   v=(a.rental_price??-1)-(b.rental_price??-1);
      else if(col==='color')   v=String(((a.color_names||[]).filter(Boolean).length?a.color_names:a.colors||[]).join(' ')).localeCompare(String(((b.color_names||[]).filter(Boolean).length?b.color_names:b.colors||[]).join(' ')));
      else if(col==='rider')   v=String((bikeUserMap[a.id]||{}).name||'').localeCompare(String((bikeUserMap[b.id]||{}).name||''));
      return v!==0?v*dir:a.name.localeCompare(b.name);
    });
    const all=bikes.filter(b=>_bkIs(b,ty)&&!_bkOut(b)); // a Gravel bike counted as this type adds to its amounts
    const tyGravel=ty==='Gravel'?0:all.filter(b=>b.type==='Gravel').length;
    const gvAs=ty==='Gravel'?['Road','Hybrid'].map(x=>[x,bikes.filter(b=>b.type==='Gravel'&&b.counts_as===x&&!_bkOut(b)).length]).filter(x=>x[1]):[];
    const tyAvail=all.filter(b=>b.status==='available').length;
    const tyUse  =all.filter(b=>b.status==='in-use').length;
    const headCount=S.bkStatus==='all'?all.length:typeBikes.length;
    const _vis=typeBikes.map(b=>b.id);
    const _allSel=_vis.length>0&&_vis.every(id=>(S.bkSelected||[]).includes(id));
    const _selHdr=`<th class="flt-selth"><input type="checkbox" aria-label="${t('bkSelectAll')}" title="${t('bkSelectAll')}" ${_allSel?'checked':''} data-on-click="${_on("_bkSelectMany",_vis,_P("checked"))}"></th>`;
    const typeContent=S.bkView==='grid'
      ?renderBikeGrid(typeBikes,ty)
      :`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper flt-tw"><table class="queue-table bk-table flt-tmin"><caption class="sr-only">${t('bikesTitle')}</caption>
        <thead><tr>
          ${_selHdr}
          ${sortHdr2(['name',t('bikeNameLabel')],['color',t('colorWord')])}
          ${sortHdr2(['brand',t('bikeBrand')],['model',t('bikeModel')])}
          ${sortHdr2(['groupset',t('bikeGroupset')],['speeds',t('bikeSpeeds')])}
          ${sortHdr2(['type',t('bikeTypeLabel')],['size',t('frameSizeLabel')])}
          ${sortHdr('price',t('bikeRentalPrice'))}
          ${sortHdr('status',t('colStatus'))}
          ${sortHdr('rider',t('colRider'))}
          <th>${t('colManageBike')}</th>
        </tr></thead>
        <tbody>${typeBikes.length?typeBikes.map(renderBikeRow).join(''):`<tr><td colspan="9" class="flt-tnone">${emptyIllustration(ILLUS_BIKE_OK,noneOf(ty))}</td></tr>`}</tbody>
      </table></div>`;
    return`<div class="flt-sec">
      <div class="flt-sechead">
        <div class="flt-ac10">
          <div class="flt-tbar32" data-cssv="${_cssv({'--flt-type':color})}"></div>
          <div>
            <div class="flt-secname">${typeLabel(ty)}</div>
            <div class="flt-secsub">
              <bdi>${_nBikes(all.length)}</bdi> &nbsp;·&nbsp;
              <bdi class="flt-gr">${tyAvail} ${t('availLabel').toLowerCase()}</bdi>
              ${tyUse>0?` &nbsp;·&nbsp; <bdi class="flt-ml">${tyUse} ${t('inUseLabel').toLowerCase()}</bdi>`:''}
              ${tyGravel?` &nbsp;·&nbsp; <bdi>${esc(t('bkInclGravel').replace('{0}',String(tyGravel)))}</bdi>`:''}
              ${gvAs.map(([x,n])=>` &nbsp;·&nbsp; <bdi>${esc(t('bkGravelAs').replace('{0}',String(n)).replace('{1}',typeLabel(x)))}</bdi>`).join('')}
            </div>
          </div>
        </div>
        <button class="btn-secondary flt-addty"
          data-on-click="${_on("_on_renderBikes_15",_EV,_EL,ty)}">
          + ${typeLabel(ty)}
        </button>
      </div>
      ${typeContent}
    </div>`;
  }

  const typeColorMap={Road:'#0c7a3d',Hybrid:'#0c7a3d',Mountain:'#0c7a3d',Kids:'#0c7a3d',Gravel:'#0c7a3d'}; // one accent: section markers are all brand green
  const typeRows=['Road','Hybrid','Mountain','Kids','Gravel'].map(ty=>renderTypeSection(ty,typeColorMap[ty])),noneYet=h=>h.startsWith('<div class="flt-tp">');
  const typeSections=typeRows.filter(h=>!noneYet(h)).join(''),typesNone=typeRows.filter(noneYet).join(''); // a type without bikes: one line with its Add, after everything else (sp170, 138)
  const retiredBikes=bkCut(bikes.filter(b=>_bkOut(b)&&(S.bkTypeFilter==='all'||b.type===S.bkTypeFilter)));
  const outOpen=S.bkShowRetired||(!!bkSearch&&retiredBikes.length>0); // a search that finds one there opens it
  // The section holds both; each bike says which it is - a bike in for a repair is coming back,
  // and every one of them read "Retired".
  const _bkOutLabel=_bkStatusLabel;
  // Only show the collapsed graveyard in the default 'all' view — a specific status filter shows those bikes inline instead
  const retiredSection=(retiredBikes.length&&S.bkStatus==='all')?`<div class="flt-sec">
    <button data-on-click="${_on("_on_renderBikes_16",_EV,_EL)}" class="flt-outbtn" data-on-mouseover="${_on("_on_renderBikes_17",_EV,_EL)}" data-on-mouseout="${_on("_on_renderBikes_18",_EV,_EL)}">
      <div class="flt-ac10">
        <div class="flt-outbar"></div>
        <div class="flt-outname">${t('retiredLabel')} &amp; ${t('maintLabel')} &amp; ${t('missingLabel')}</div>
        <div class="flt-outn">${retiredBikes.length}</div>
      </div>
      <span class="flt-outarr">${outOpen?'▲':'▼'}</span>
    </button>
    ${outOpen?`<div class="flt-mt10">
      ${S.bkView==='grid'
        ?`<div class="bike-grid flt-op75">${retiredBikes.map(b=>{
          const colors=b.colors&&b.colors.length?b.colors:['#03ff89'];
          const dots=colors.map((c,ci)=>`<span class="flt-dot11"${_swA(b,ci)} data-cssv="${_cssv({'--flt-bg':_bkHex(c)})}"></span>`).join('');
          return`<div class="bike-grid-card flt-obc">
            <div class="flt-ghead">
              <div class="flt-oname">${esc(b.name)}</div>
              <div class="flt-gdots">${dots}</div>
            </div>
            <div class="flt-gtags">
              ${typeBadge(b.type)}
              <span class="flt-gsize">${esc(b.size)}</span>
            </div>
            <div class="flt-ost">
              <span class="avail-dot ${b.status==='maintenance'?'dot-orange':'dot-red'} flt-ib"></span>
              <span class="flt-ostl">${_bkOutLabel(b)}</span>
            </div>
            <div class="flt-mb10">
              <div class="flt-olbl">${t('lifespanLabel')}</div>
              <div class="flt-olife">${esc(_bikeLifespan(b))}</div>
            </div>
            <div class="flt-g4">
              <button class="btn-sm btn-green flt-f1" data-on-click="${_on("startEdit",b.id)}">${t('editBtn')}</button>
              <button class="btn-sm btn-green flt-f1" data-on-click="${_on("toggleRetire",b.id)}">${t('restoreBtn')}</button>
              <button class="btn-sm btn-muted flt-f1" data-on-click="${_on("startClone",b.id)}">${t('cloneBtn')}</button>
            </div>
          </div>`;
        }).join('')}</div>`
        :`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper"><table class="queue-table bk-table"><caption class="sr-only">${t('bikesTitle')}</caption><thead><tr>
          <th>${t('bikeNameLabel')}</th><th>${t('bikeBrand')}</th><th>${t('bikeModel')}</th>
          <th>${t('bikeTypeLabel')}</th><th>${t('frameSizeLabel')}</th><th>${t('lifespanLabel')}</th><th>${t('colStatus')}</th><th>${t('colManageBike')}</th>
        </tr></thead><tbody>${retiredBikes.map(b=>`<tr class="flt-op7">
          <td class="bk-cell-name"><div class="flt-ac10">${b.photo?`<img loading="lazy" decoding="async" src="${esc(b.photo)}" alt="" class="flt-photo38">`:''}<div class="rider-name">${esc(b.name)}</div></div></td>
          <td data-label="${esc(t('bikeBrand'))}" class="flt-w7s13">${b.brand?esc(b.brand):`<span class="flt-mu">—</span>`}</td>
          <td data-label="${esc(t('bikeModel'))}" class="flt-w7s13">${b.model?esc(b.model):`<span class="flt-mu">—</span>`}</td>
          <td data-label="${esc(t('bikeTypeLabel'))}">${typeBadge(b.type)}</td>
          <td data-label="${esc(t('frameSizeLabel'))}" class="flt-w8">${esc(b.size)}</td>
          <td data-label="${esc(t('lifespanLabel'))}" class="flt-olifec">${esc(_bikeLifespan(b))}</td>
          <td data-label="${esc(t('colStatus'))}"><span class="flt-ostl">${_bkOutLabel(b)}</span></td>
          <td><div class="actions-cell">
            <button class="btn-sm btn-green" data-on-click="${_on("startEdit",b.id)}">${t('editBtn')}</button>
            <button class="btn-sm btn-green" data-on-click="${_on("toggleRetire",b.id)}">${t('restoreBtn')}</button>
            <button class="btn-sm btn-muted" data-on-click="${_on("startClone",b.id)}">${t('cloneBtn')}</button>
          </div></td>
        </tr>`).join('')}</tbody></table></div>`}
    </div>`:''}
  </div>`:''

  const _selIds=(S.bkSelected||[]).filter(id=>bikes.some(b=>b.id===id));
  if(_selIds.length!==(S.bkSelected||[]).length)S.bkSelected=_selIds; // drop stale ids
  const bulkBar=_selIds.length?`<div class="bk-bulk-bar">
      <span class="bk-bulk-count">${t('bkSelectedN').replace('{0}',_selIds.length)}</span>
      <button class="btn-sm btn-muted" data-on-click="${_on("bkBulkMaintenance")}">${t('bkBulkMaint')}</button>
      <button class="btn-sm btn-muted" data-on-click="${_on("bkBulkRetire")}">${t('bkBulkRetire')}</button>
      <span class="bk-bulk-group">
      </span>
      ${isAdmin()?`<span class="bk-bulk-group">
        <input id="bk-bulk-price" type="text" data-num inputmode="decimal" min="0" step="0.5" aria-label="${esc(t('bkBulkPricePh'))}" placeholder="${t('bkBulkPricePh')}" class="filter-select flt-bulkprice">
        <button class="btn-sm btn-green" data-on-click="${_on("bkBulkPrice")}">${t('bkBulkSetPrice')}</button>
      </span>`:''}
      <button class="btn-sm btn-secondary" data-on-click="${_on("bkBulkExport")}">${ICON_EXPORT} ${t('bkBulkExport')}</button>
      <button class="btn-sm btn-muted" data-on-click="${_on("bkClearSel")}">${_artIcon('close',11)} ${t('clearWord')}</button>
    </div>`:'';

  if(!_resultsOnly)document.getElementById('tab-bikes').innerHTML=`
    <div class="section-header flt-head">
      <div class="flt-mw0">
        <h1 class="page-title">${t('bikesTitle')}</h1>
      </div>
      <div class="flt-headr">
        ${_shTools('sh:inv',{title:t('bikesTitle'),fold:1,visH:'invSecBikes',pri:`<div class="view-toggle flt-f00">
          <button class="view-toggle-btn${S.bkView==='grid'?' active':''}" aria-pressed="${!!(S.bkView==='grid')}" data-on-click="${_on("_on_renderBikes_19",_EV,_EL)}" title="${t('gridViewBtn')}">${_artIcon('grid',13)}</button>
          <button class="view-toggle-btn${S.bkView==='table'?' active':''}" aria-pressed="${!!(S.bkView==='table')}" data-on-click="${_on("_on_renderBikes_20",_EV,_EL)}" title="${t('tableViewBtn')}">${_artIcon('rows',13)}</button>
        </div>
        <button class="btn-primary flt-addbtn" data-on-click="${_on("toggleAddBike")}">${t('addBike')}</button>`,
          vis:`<button class="btn-secondary" data-on-click="${_on("_fleetReport")}">${t('fleetRepBtn')}</button>`,
          // Import CSV and the template in More (staff round s10); the file field stays on the page, so its change is heard
          grp:[['shGrpImport',isAdmin()?`<button class="btn-secondary flt-import" data-on-click="${_on("_bkCsvOpen")}">${_artIcon('upload',13)} ${t('bkImportBtn')}</button><button class="btn-secondary flt-tplbtn" data-on-click="${_on("_bkCsvTemplate")}">${t('bkTemplateBtn')}</button>`:'']]})}
        ${isAdmin()?`<input type="file" id="bk-csv-in" accept=".csv,text/csv" class="flt-hide" aria-label="${esc(t('bkImportBtn'))}" data-on-change="${_on("_bkCsvPicked",_EL)}">`:''}
      </div>
    </div>
    ${(()=>{const sv=_bkSvcEveryHtml();return sv?`<div class="flt-svc-row">${sv}</div>`:'';})()}
    ${addForm}
    ${_bkAttnHtml(bikes)}
    <div class="stats-row flt-mb20">
      <div class="stat-card"><div class="stat-num">${total}</div><div class="stat-label">${t('totalStat')}</div></div>
      <div class="stat-card"><div class="stat-num flt-gr">${nAvail}</div><div class="stat-label">${t('availLabel')}</div></div>
      <div class="stat-card"><div class="stat-num flt-tx">${nUse}</div><div class="stat-label">${t('inUseLabel')}</div></div>
      <div class="stat-card${nMaint>0?' stat-card-clickable flt-cp':''}"${nMaint>0?` role="button" tabindex="0" data-on-click="${_on("setBkStatus","maintenance")}" data-on-keydown="${_on("_on_renderBikes_21",_EV,_EL)}"`:''}><div class="stat-num flt-or">${nMaint}</div><div class="stat-label">${t('maintLabel')}</div></div>
    </div>
    <div class="filter-bar flt-mb20">
      ${listToolbar({key:'bk',q:{v:bkSearch,fn:_on("setBkSearch",_P("value")),ph:t('phBikeSearch'),id:'bk-search-input'},
        pre:bkSearch||S.bkTypeFilter!=='all'||S.bkStatus!=='all'||S.bkSize!=='all'||_bkBrand!=='all'||_bkModel!=='all'?`<button class="btn-secondary flt-clear" data-on-click="${_on("_on_renderBikes_22",_EV,_EL)}">${_artIcon('close',11)} ${t('clearWord')}</button>`:'',
        views:'bikes',f:[_fField(t('filterType'),`<select class="filter-select" aria-label="${esc(t('filterType'))}" data-on-change="${_on("_on_renderBikes_23",_EV,_EL)}">${bkTypeOpts}</select>`)
        +_fField(t('filterStatus'),`<select class="filter-select" aria-label="${esc(t('filterStatus'))}" data-on-change="${_on("setBkStatus",_P("value"))}">${bkStatusOpts}</select>`)
        +_fField(t('sizeWord'),`<select class="filter-select" aria-label="${esc(t('sizeWord'))}" data-on-change="${_on("setBkSize",_P("value"))}">${bkSizeOpts}</select>`),
        _fField(t('bikeBrand'),`<select class="filter-select" aria-label="${esc(t('bikeBrand'))}" data-on-change="${_on("_on_renderBikes_24",_EV,_EL)}">${bkBrandOpts}</select>`)
        +_fField(t('bikeModel'),`<select class="filter-select" aria-label="${esc(t('bikeModel'))}" data-on-change="${_on("_on_renderBikes_25",_EV,_EL)}">${bkModelOpts}</select>`),[..._fS(S,'bkTypeFilter=all bkStatus=all bkSize=all'),..._fS(S,'bkBrand bkModel',1)]]})}
    </div>
    <div id="bk-results"></div>`;
  // Results in their own host so typing in the search never destroys the focused input
  // (a destroyed input closes the phone keyboard — focus() can't reopen it).
  const _bkResults=`${bulkBar}${typeSections}${retiredSection}${typesNone?`<div class="flt-none">${typesNone}</div>`:''}`;
  const _bkHost=document.getElementById('bk-results');
  if(_bkHost)_bkHost.innerHTML=_bkResults;
  if(!_resultsOnly)_figFit(document.getElementById('tab-bikes'));
}

// ── A fleet bike's page and its private details (2026-09-28) ─────────────────────────────
// The page a bike's sticker opens - its NFC tag and its QR code - is the website's fleet page,
// micromobility.sa/bikes/<number> (owner: /bikes, not /b; the old /b/<number> redirects). The
// edit form shows it with the QR, to copy onto a new tag or print, for the number the bike is
// SAVED under: that is what a sticker already on the frame says.
function _bkPageUrl(n){return SITE_URL+'/bikes/'+Number(n);}
function _bkQrSvg(u,px){return QR.svg(u,{size:px,margin:4,pad:6,label:t('bkPageTitle')});}
function _bkPageHtml(b){
  if(b.bike_number==null)return'';
  const u=_bkPageUrl(b.bike_number);
  // The QR library loads on demand (_loadQrcode): until it is here the box waits, then fills.
  if(!window.qrcode)_loadQrcode().then(()=>{const el=document.querySelector('.bk-page-qr[data-u]');if(el&&window.qrcode)el.innerHTML=_bkQrSvg(el.getAttribute('data-u'),112);});
  return`<div class="bk-page">
      <div class="bk-page-qr" data-u="${esc(u)}"${_qrTap(u,t('bkPageTitle'))}>${window.qrcode?_bkQrSvg(u,112):''}</div>
      <div class="bk-page-info">
        <div class="bk-page-h">${t('bkPageTitle')}</div>
        <a class="bk-page-url" href="${esc(u)}" target="_blank" rel="noopener noreferrer" dir="ltr">${esc(u.replace(/^https:\/\//,''))}</a>
        <div class="bk-page-btns"><button type="button" class="btn-secondary btn-sm bk-page-copy" title="${esc(t('bkPageSub'))}" data-on-click="${_on("_bkCopyPageUrl",b.bike_number)}">${t('bkPageCopy')}</button><button type="button" class="btn-secondary btn-sm bk-page-qrdl" data-on-click="${_on("_bkDownloadQr",b.bike_number)}">${t('bkPageQrBtn')}</button></div>
      </div>
    </div>`;
}
async function _bkCopyPageUrl(n){
  const u=_bkPageUrl(n);
  try{await navigator.clipboard.writeText(u);toast(t('bkPageCopied'),'success');}catch(e){toast(u,'info');}
}
// The QR as a file to print on the sticker: a large svg with its own white margin.
async function _bkDownloadQr(n){
  await _loadQrcode();
  if(!window.qrcode){toast(t('errSomethingWrong'),'error');return;}
  const svg=QR.svg(_bkPageUrl(n),{size:512,margin:4,pad:24,label:t('bkPageTitle')});
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  a.download=`bike-${Number(n)}-qr.svg`;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000); // revoked at once, Safari cancelled the download
}
// The columns nobody outside staff may read (the tag's chip id, the serial number, the model
// year, the pedals, the condition and the notes): a plain read of bikes does not return them,
// so the edit form asks staff_bike_private for this one bike when it opens. What staff type
// while that answer is on its way wins over it. A save writes only what changed from what was
// read - or, when the read failed, only what was typed - so a failed read never blanks them.
const BK_PRIV={serial:'serial_number',tag:'tag_uid',year:'model_year',pedal:'pedal_type',cond:'condition',notes:'notes'};
// What a bike cost and when it was bought (bike_costs, 20261226100000): admins only, on the add and edit form, read when it opens.
// A database without the table draws nothing.
async function _bkCostLoad(id){
  const C=S._bkCost={id,price:'',bought:'',was:null,ok:false};
  let r;try{r=await sb.from('bike_costs').select('price,bought_on').eq('bike_id',id).limit(1);}catch(e){r={error:e};}
  if(!r||r.error){if(r&&_flxAbsent(r.error))S._bkCostNo=true;return;}
  const x=(r.data||[])[0]||{};C.price=x.price==null?'':String(Number(x.price));C.bought=x.bought_on||'';C.was=C.price+'|'+C.bought;C.ok=true;
  const el=document.getElementById('bk-cost');if(el&&S._bkCost===C)el.outerHTML=_bkCostHtml();
}
function _bkCostHtml(){
  const id=S.editBikeId||'-';if(isAdmin()&&!S._bkCostNo&&sb&&!(S._bkCost&&S._bkCost.id===id))_bkCostLoad(id);
  const C=S._bkCost;if(!C||!C.ok||!isAdmin())return'<div id="bk-cost" hidden></div>';
  return`<div class="form-row" id="bk-cost"><div class="form-group"><label for="bk-bought">${t('bikeBought')}</label><input id="bk-bought" type="date" max="${todayStr()}" value="${esc(C.bought)}" data-on-change="${_on('_bkCostSet','bought',_P('value'))}"></div>
    <div class="form-group"><label for="bk-paid">${t('bikePaid')}</label><input id="bk-paid" type="text" data-num inputmode="decimal" min="0" max="1000000" step="1" value="${esc(C.price)}" data-on-input="${_on('_bkCostSet','price',_P('value'))}"></div></div>`;
}
function _bkCostSet(k,v){if(S._bkCost)S._bkCost[k]=String(v||'').trim();}
function _bkCostBad(){const C=S._bkCost,n=C&&C.ok&&C.price!==''?Number(C.price):0;if(n>=0&&n<=1000000)return false;_formErr('bk-paid',t('bizRangeErr').replace('{0}',0).replace('{1}',1000000));return true;}
async function _bkCostSave(id,C){
  if(!C||!C.ok||C.price+'|'+C.bought===C.was)return;
  await _wr(sb.from('bike_costs').upsert({bike_id:id,price:C.price===''?null:Number(C.price),bought_on:C.bought||null,updated_at:new Date().toISOString()},{onConflict:'bike_id'}),'save bike cost');
}
