// A value as its column holds it: blank is null, the year a whole number in range.
function _bkPrivVal(k,v){
  const s=String(v==null?'':v).trim();if(!s)return null;
  if(k==='year'){const n=parseInt(_asciiDigits(s),10);return n>=1990&&n<=2100?n:null;}
  return k==='tag'?(_bkTagNorm(s)||null):s; // nothing left of it (':' alone) is no tag: '' was saved as one, and the next such bike refused as a duplicate
}
// A model year typed out of that range is said on its field (the bug hunt, 2026-11-10): read as blank, a typo such as
// 202 saved the bike with no year, over the one it had. Only a year typed in this form: one read as it is stays as it is.
function _bkYearOk(){const P=S._bkPriv||{},y=String(P.year??'').trim();if(y&&P.typed&&'year' in P.typed&&_bkPrivVal('year',y)==null){_formErr('bk-year',t('bkYearRange'));return false;}return true;}
// A tag id as staff_resolve_bike and staff_link_tag read one: letters and digits, upper-case.
// A UID pasted as a phone NFC app shows it (04:A3:2B:...) was saved with its colons and never
// matched a tap or a reader, which the resolver strips before comparing.
// Arabic-Indic digits read as ASCII first (bug hunt 2026-11-11): typed on an Arabic keyboard they were dropped.
function _bkTagNorm(v){return _asciiDigits(v).replace(/[^0-9A-Za-z]/g,'').toUpperCase();}
// The columns to write: every field for a new bike; for an edit, those that changed from what
// was read, or only those typed when the read failed. prev holds what an undo puts back.
function _bkPrivPatch(isNew){
  const P=S._bkPriv||{},patch={},prev={};
  Object.keys(BK_PRIV).forEach(k=>{
    const col=BK_PRIV[k],now=_bkPrivVal(k,P[k]);
    if(isNew){if(now!=null)patch[col]=now;return;}
    if(P.orig){const was=_bkPrivVal(k,P.orig[k]);if(now!==was){patch[col]=now;prev[col]=was;}}
    else if(P.typed&&k in P.typed){patch[col]=now;}
  });
  return{patch,prev};
}
// A tag already on another bike: the database's unique index says so.
function _bkTagTaken(err){return !!err&&String(err.code||'')==='23505'&&/tag_uid/.test(String(err.message||'')+String(err.details||''));}
function _resetBikeForm(){S._bkCost=null;S._bkPriv=null;S._bkCountsAs='';S._bkWheel='';S._bkBrake='';S._bkWeight='';S._bkWheelAdd=false;S._bkBrakeAdd=false;S.showAddBike=false;S.editBikeId=null;S.addBikeType=null;S.addBikeSize='M';S.addBikeColors=['#6ee89a'];S.addBikeColorNames=[''];S._bkName='';S._bkNameMode='auto';S._bkBrand='';S._bkModel='';S._bkGroupset='';S._bkSpeeds='';S._bkRentalPrice='';S._bkBrandAdd=false;S._bkModelAdd=false;S._bkGroupsetAdd=false;S._bkFrame='';S._bkNumber='';S._bkStartDate=_todayISO();S._bkPhoto='';}

function _bkWeightVal(){const v=parseFloat(document.getElementById('bk-weight')?.value??S._bkWeight);return isNaN(v)||v<=0?null:Math.round(v*10)/10;}
function _bkSpecsLine(b){return [b.wheel_size,b.brake_type,b.weight_kg!=null?`${b.weight_kg} kg`:''].filter(Boolean).map(x=>esc(String(x))).join(' · ');}
function _bkNumberTaken(num,exceptId){const n=Number(num);if(!n)return null;return getBikes().find(b=>b.id!==exceptId&&Number(b.bike_number)===n)||null;}
function _bkNumberHint(v){
  const h=document.getElementById('bk-number-hint'),el=document.getElementById('bk-number');if(!h)return;
  const taken=_bkNumberTaken(v,S.editBikeId||null);
  h.textContent=taken?t('bikeNumberTaken').replace('{0}',taken.name):t('bikeNumberEditHint');
  h.style.color=taken?'var(--red)':'var(--muted)';if(el)el.style.borderColor=taken?'var(--red)':'';
}
function _updateBkNamePreview(){
  const el=document.getElementById('bk-name');if(!el)return;
  const num=document.getElementById('bk-number')?.value||S._bkNumber;
  const size=document.getElementById('bk-size')?.value||S.addBikeSize;
  if(S._bkNameMode==='person')return; // a person's name does not follow the number, frame or size
  const auto=genBikeName(S.addBikeType,S._bkFrame,num,size);
  el.placeholder=auto;el.value=auto;
}

function setBkRentalPrice(v){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  if(v==='custom'){
    _showCustomPriceModal();
  }else{
    S._bkRentalPrice=v;
    renderBikes();
  }
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__showCustomPriceModal_1(event,el){if(event.target===el){var _m=document.getElementById('confirm-modal');_m.style.display='none';_m.innerHTML='';renderBikes();}}
function _on__showCustomPriceModal_2(event,el){document.getElementById('confirm-modal').style.display='none';document.getElementById('confirm-modal').innerHTML='';renderBikes()}
function _on__showCustomPriceModal_3(event,el){el.style.color='var(--text)'}
function _on__showCustomPriceModal_4(event,el){el.style.color='var(--muted)'}
function _on__showCustomPriceModal_5(event,el){el.style.borderColor='var(--green)'}
function _on__showCustomPriceModal_6(event,el){el.style.borderColor='rgba(var(--tint-rgb),.12)'}
function _on__showCustomPriceModal_7(event,el){if(event.key==='Enter')_submitCustomPrice()}
function _on__showCustomPriceModal_8(event,el){document.getElementById('confirm-modal').style.display='none';document.getElementById('confirm-modal').innerHTML='';renderBikes()}
function _showCustomPriceModal(cur){
  const m=document.getElementById('confirm-modal');
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__showCustomPriceModal_1",_EV,_EL)}">
    <div class="confirm-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-bikeCustomPrice">
      <div class="iv-cp-head">
        <div class="chrome-dt" id="dlgt-bikeCustomPrice">${t('bikeCustomPrice')}</div>
        <button data-on-click="${_on("_on__showCustomPriceModal_2",_EV,_EL)}" aria-label="${t('closeBtn')}" class="chrome-x x-close" data-on-mouseover="${_on("_on__showCustomPriceModal_3",_EV,_EL)}" data-on-mouseout="${_on("_on__showCustomPriceModal_4",_EV,_EL)}">&times;</button>
      </div>
      <div class="iv-mb20">
        <label class="iv-cp-lbl" for="custom-price-inp">${t('repPriceSar')}</label>
        <input id="custom-price-inp" type="text" data-num inputmode="decimal" min="1" step="0.5" placeholder="${t('phHeightEg')}"
          class="iv-cp-inp"
          data-on-focus="${_on("_on__showCustomPriceModal_5",_EV,_EL)}" data-on-blur="${_on("_on__showCustomPriceModal_6",_EV,_EL)}"
          data-on-keydown="${_on("_on__showCustomPriceModal_7",_EV,_EL)}">
      </div>
      <div class="chrome-dact">
        <button class="btn-secondary" data-on-click="${_on("_on__showCustomPriceModal_8",_EV,_EL)}">${t('closeBtn')}</button>
        <button class="btn-primary chrome-mw100" data-on-click="${_on("_submitCustomPrice")}">${t('setPriceBtn')}</button>
      </div>
    </div>
  </div>`;
  setTimeout(()=>{const inp=document.getElementById('custom-price-inp');if(inp){if(cur===1&&S._bkRentalPrice&&!inp.value)inp.value=S._bkRentalPrice;inp.focus();}},60);
}
function _submitCustomPrice(){
  const inp=document.getElementById('custom-price-inp');
  if(!inp)return;
  const p=parseFloat(inp.value);
  if(isNaN(p)||p<=0){inp.style.borderColor='var(--red)';setTimeout(()=>{inp.style.borderColor='rgba(var(--tint-rgb),.12)';},1500);return;}
  S._bkRentalPrice=String(p);
  const m=document.getElementById('confirm-modal');m.style.display='none';m.innerHTML='';
  renderBikes();
}
// Smoothly bring the bike add/edit form into view (offset for the 64px sticky topbar)
function _scrollToBikeForm(){
  setTimeout(()=>{
    const f=document.getElementById('bk-add-form');if(!f)return;
    const top=f.getBoundingClientRect().top+window.pageYOffset-80;
    try{window.scrollTo({top:Math.max(0,top),behavior:_sb()});}catch(e){window.scrollTo(0,Math.max(0,top));}
    const first=f.querySelector('input:not([readonly]),select');if(first)try{first.focus({preventScroll:true});}catch(e){}
  },60);
}
function toggleAddBike(){_resetBikeForm();S._bkNumber=String(_nextBikeNumber());S.showAddBike=true;renderBikes();_scrollToBikeForm();}
function cancelBikeForm(){_resetBikeForm();renderBikes();}
function setBkSearch(v){S.bkSearch=v;const _k=document.activeElement&&document.activeElement.id==='bk-search-input';_debRender('bkSearch',()=>{renderBikes(_k);if(_k)return;const inp=document.getElementById('bk-search-input');if(inp){inp.focus();const l=(S.bkSearch||'').length;inp.setSelectionRange(l,l);}});}
