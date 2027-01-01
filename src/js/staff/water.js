// ── The water of a session (the user, 2027-01-01: "add the amount of water bottles and cartons to each session make it
// collapsable on sessions editor and allow me to edit and add in the booking page too, number of cartons and the brand make
// it as a list every selection needs to have an image and name ... 2 cartons 1 40 pieces 330ml 1 20 pieces 500ml ... allow
// there to be presets") ── A session holds lines: a brand from the list (picture and name), cartons, bottles a carton and a
// bottle's size; once its day has come, the bottles that came back, so what was drunk is known. One pop-up (_wtrOpen)
// edits it from Bookings' head, a session's detail and the session forms' folded Water group; a new session's lines wait
// in S._wtrNew and are saved onto every date the form makes, a copied or cloned session starts with its source's. Presets
// lay a whole set in one tap. Everything is the database's (20270101120000): staff_water_book reads, the save settles
// Inventory's bottles on the session's day. A database without it shows none of this (W.ok).
function _wtrD(){return S._wtr||(S._wtr={ok:false,gone:false,busy:false,at:0,sig:'',brands:[],presets:[],rows:new Map(),stock:new Map(),can:{}});}
function _wtrStockSet(l){_wtrD().stock=new Map((Array.isArray(l)?l:[]).map(x=>[x.b+'|'+x.ml,x]));}
function _wtrTake(d){
  const W=_wtrD();W.ok=true;W.brands=d.brands;W.presets=Array.isArray(d.presets)?d.presets:[];
  W.rows=new Map((Array.isArray(d.rows)?d.rows:[]).map(r=>[r.s,r]));_wtrStockSet(d.stock);W.can=d.can&&typeof d.can==='object'?d.can:{};
}
async function _wtrLoad(force){
  const W=_wtrD();if(W.busy||W.gone||(!force&&Date.now()-W.at<300000))return;
  W.busy=true;const was=W.sig;
  try{
    const r=await sb.rpc('staff_water_book',{p_from:null});
    if(!r.error&&r.data&&Array.isArray(r.data.brands)){_wtrTake(r.data);W.sig=JSON.stringify(r.data);}
    else if(r.error&&_rpcAbsent(r.error))W.gone=true; // an older database: not asked again on this page
  }catch(_){}
  finally{W.busy=false;W.at=Date.now();}
  if(W.ok&&W.sig!==was)_wtrRepaint();
}
// The page under the pop-up says the new figures; never under a box being typed in (the next draw shows them).
function _wtrRepaint(){
  if(S.view!=='staff')return;
  const ae=document.activeElement;if(ae&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)&&!ae.closest('.wtr-box'))return;
  if(S.staffTab==='queue')renderStaffQueue();else if(S.staffTab==='sessions')renderSessions();
}
function _wtrCanEdit(){return !!_wtrD().can.edit&&(_editOk('queue')||_editOk('sessions'));}
function _wtrBrand(id){return _wtrD().brands.find(b=>b.id===id)||null;}
function _wtrBName(b){return b?(S.lang==='ar'&&b.name_ar?b.name_ar:b.name):t('wtrBrandGone');}
function _wtrIc(px){return`<svg aria-hidden="true" class="wtr-ic" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5h4v3l1.6 2.4V19.5a2 2 0 0 1-2 2h-3.2a2 2 0 0 1-2-2V7.9L10 5.5z"/><path d="M8.4 12.5h7.2"/></svg>`;}
// A brand's picture: a file of the app or one uploaded to the photos bucket (the database lets no other address in).
function _wtrImg(b,px){
  const u=b&&/^(\/assets\/water\/|https:\/\/)/.test(b.image||'')?b.image:'';
  return u?`<img class="wtr-img" src="${esc(u)}" alt="" width="${px}" height="${px}" loading="lazy" decoding="async">`:`<span class="wtr-img wtr-img-0" data-cssv="${_cssv({'--wtr-px':px+'px'})}">${_wtrIc(Math.round(px*.55))}</span>`;
}
function _wtrNum(n){return Number(n||0).toLocaleString('en-US',{maximumFractionDigits:1});}
function _wtrTot(lines){
  let c=0,b=0,ml=0,left=0,cnt=false;
  (lines||[]).forEach(l=>{const n=(Number(l.c)||0)*(Number(l.p)||0);c+=Number(l.c)||0;b+=n;ml+=n*(Number(l.ml)||0);if(l.left!=null){cnt=true;left+=Number(l.left)||0;}});
  return{c,b,l:ml/1000,left,cnt,used:b-left};
}
function _wtrSum(lines){
  const x=_wtrTot(lines);if(!x.b)return t('nsfNone');
  return t('wtrSumLine').replace('{0}',_wtrNum(x.c)).replace('{1}',_wtrNum(x.b))+(x.cnt?' · '+t('wtrSumUsed').replace('{0}',_wtrNum(x.used)).replace('{1}',_wtrNum(x.left)):'');
}
function _wtrLineTxt(l){return`${_wtrNum(l.c)} × ${_wtrNum(l.p)} × ${t('wtrMl').replace('{0}',_wtrNum(l.ml))}`;}
// The lines as a list to read (the session forms' group, a session's detail).
function _wtrListHtml(lines){
  return`<ul class="wtr-read">${(lines||[]).map(l=>{const b=_wtrBrand(l.b);
    return`<li>${_wtrImg(b,36)}<span class="wtr-read-n">${esc(_wtrBName(b))}</span><bdi class="wtr-read-q">${esc(_wtrLineTxt(l))}</bdi></li>`;}).join('')}</ul>`;
}
// Bookings' head and a session's detail: the button says the cartons and bottles the session holds.
function _wtrBtn(sid,cls){
  const W=_wtrD();_wtrLoad();if(!W.ok||!sid)return'';
  const x=_wtrTot((W.rows.get(sid)||{}).lines);if(!x.b&&!_wtrCanEdit())return'';
  return`<button type="button" class="btn-sm btn-muted wtr-btn${cls?' '+cls:''}" aria-haspopup="dialog" data-on-click="${_on('_wtrOpen',sid)}">${_wtrIc(13)} ${esc(t('wtrTitle'))}${x.b?` <bdi class="wtr-btn-n">${esc(t('wtrSumLine').replace('{0}',_wtrNum(x.c)).replace('{1}',_wtrNum(x.b)))}</bdi>`:''}</button>`;
}
// The folded Water group of the two session forms. new: the lines wait in S._wtrNew; edit: the session's own, saved by the pop-up.
function _wtrGrp(mode,sid){
  const W=_wtrD();_wtrLoad();if(!W.ok||!_wtrCanEdit())return'';
  const nw=mode==='new',lines=nw?S._wtrNew||[]:(W.rows.get(sid)||{}).lines||[];
  return _nsfGrp(nw?'water':'wtre',t('wtrTitle'),`
    ${lines.length?_wtrListHtml(lines)+`<p class="wtr-tot">${esc(_wtrSum(lines))}</p>`:`<p class="wtr-none">${esc(t('wtrNone'))}</p>`}
    ${nw&&W.presets.length?`<div class="wtr-chips" role="group" aria-label="${esc(t('wtrPresets'))}">${W.presets.map(p=>`<button type="button" class="flx-chip" data-on-click="${_on('_wtrNewPreset',p.id)}">${esc(p.name)}</button>`).join('')}</div>`:''}
    <div class="wtr-grp-acts"><button type="button" class="btn-sm btn-secondary" aria-haspopup="dialog" data-on-click="${_on('_wtrOpen',nw?'':sid)}">${_wtrIc(13)} ${esc(t(lines.length?'wtrEdit':'wtrAdd'))}</button>${nw&&lines.length?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_wtrNewPreset','')}">${esc(t('wtrClear'))}</button>`:''}</div>
    ${nw?`<p class="label-hint wtr-hint">${esc(t('wtrNewHint'))}</p>`:''}`);
}
function _wtrPlain(lines){return(lines||[]).map(l=>({b:l.b,c:l.c,p:l.p,ml:l.ml}));} // a set to lay on another date: without what came back
function _wtrNewPreset(id){const p=_wtrD().presets.find(x=>x.id===id);S._wtrNew=p?_wtrPlain(p.lines):null;renderSessions();}
function _wtrGrpSum(k){return _wtrSum(k==='water'?S._wtrNew:(_wtrD().rows.get(S.editSessionId)||{}).lines);}
// A session made from another starts with its water: the row Copy a week and Fast clone insert remembers its source's lines.
const _wtrFrom=new WeakMap();
function _wtrCarry(row,s){const r=s&&_wtrD().rows.get(s.id);if(r&&r.lines&&r.lines.length)_wtrFrom.set(row,r.lines);}
function _wtrCarried(row){return _wtrFrom.get(row)||null;}
function _wtrOf(sid){const r=_wtrD().rows.get(sid);return r&&r.lines&&r.lines.length?_wtrPlain(r.lines):null;}
async function _wtrPut(id,lines){
  const l=_wtrPlain(lines);if(!l.length||!_wtrD().ok||!id)return;
  let r;try{r=await sb.rpc('staff_session_water_save',{p_session:id,p_lines:l,p_note:null,p_by:_opName()||null});}catch(e){r={error:e};}
  if(!_writeErr(r,'session water')&&r.data&&r.data.ok===true)_wtrD().rows.set(id,{s:id,lines:r.data.lines,note:null});
}
// A session that took a new id (its date moved) keeps its water.
async function _wtrMoved(from,to){
  const W=_wtrD(),r=W.rows.get(from);if(!W.ok||!r||from===to)return;
  let a;try{a=await sb.rpc('staff_session_water_move',{p_from:from,p_to:to});}catch(e){a={error:e};}
  if(!_writeErr(a,'move session water')&&a.data&&a.data.ok===true){W.rows.delete(from);W.rows.set(to,{...r,s:to});}
}

// ── The pop-up ──
const WTR_PIECES=[6,12,20,24,30,40,48],WTR_ML=[200,250,330,500,600,750,1500];
function _wtrE(){return S._wtrE||null;}
function _wtrCopy(l){return JSON.parse(JSON.stringify(l||[]));}
function _wtrOpen(sid){
  const W=_wtrD();if(!W.ok)return;
  const r=sid?W.rows.get(sid):null;
  S._wtrE={sid:sid||'',lines:_wtrCopy(sid?r&&r.lines:S._wtrNew),note:sid?(r&&r.note)||'':'',view:'main',pick:-1,dirty:false,busy:false,err:'',pname:'',pdel:false,bed:null,bedit:false};
  _wtrPaint();
  _wtrLoad(true).then(()=>{ // another desk's save since this device last read: shown, unless this one has begun editing
    const E=_wtrE();if(!E||E.sid!==(sid||''))return;
    if(sid&&!E.dirty){const n=_wtrD().rows.get(sid);E.lines=_wtrCopy(n&&n.lines);E.note=(n&&n.note)||'';}
    _wtrPaint();
  });
}
function _wtrClose(){S._wtrE=null;closeConfirm();}
function _wtrBg(ev,el){const E=_wtrE();if(ev.target===el&&E&&!E.dirty&&!E.busy)_wtrClose();} // edits are not lost to a tap beside the box
function _wtrSess(){const E=_wtrE();return E&&E.sid?_sessGet(E.sid):null;}
function _wtrCounted(){const s=_wtrSess();return !!s&&_ssDay(s)<=todayStr();} // its day has come: what came back is asked
function _wtrRO(){return !_wtrCanEdit();}
function _wtrDefaults(bid){ // the carton this brand last came in, on this session first, then on the newest other one
  const E=_wtrE(),own=E&&E.lines.filter(l=>l.b===bid).pop();if(own)return{p:own.p,ml:own.ml};
  let best=null;_wtrD().rows.forEach(r=>(r.lines||[]).forEach(l=>{if(l.b===bid&&(!best||String(r.at||'')>best.at))best={at:String(r.at||''),p:l.p,ml:l.ml};}));
  return best?{p:best.p,ml:best.ml}:{p:24,ml:330};
}
function _wtrLineBad(l,counted){
  const i=v=>Number.isInteger(v),n=l.c*l.p;
  return !(i(l.c)&&l.c>=1&&l.c<=500&&i(l.p)&&l.p>=1&&l.p<=200&&i(l.ml)&&l.ml>=50&&l.ml<=20000&&(!counted||l.left==null||(i(l.left)&&l.left>=0&&l.left<=n)));
}
function _wtrStockHtml(l){
  const W=_wtrD(),x=W.stock.get(l.b+'|'+l.ml);
  if(x)return`<span class="wtr-st">${esc(t('wtrStock').replace('{0}',_wtrNum(x.qty)))}</span>`;
  if(!Number.isInteger(l.ml)||l.ml<50||!_wtrBrand(l.b))return'';
  return`<span class="wtr-st wtr-st-0">${esc(t('wtrNoStock'))}${W.can.inv&&_editOk('inventory')?` <button type="button" class="ca-link wtr-track" data-on-click="${_on('_wtrTrack',l.b,l.ml)}">${esc(t('wtrTrack'))}</button>`:''}</span>`;
}
function _wtrEqHtml(l,counted){
  const n=(Number(l.c)||0)*(Number(l.p)||0);
  return esc(t('wtrLineEq').replace('{0}',_wtrNum(n)).replace('{1}',_wtrNum(n*(Number(l.ml)||0)/1000))+(counted&&l.left!=null?' · '+t('wtrSumUsed').replace('{0}',_wtrNum(n-l.left)).replace('{1}',_wtrNum(l.left)):''));
}
function _wtrLineHtml(l,i,counted,ro){
  const b=_wtrBrand(l.b),nm=_wtrBName(b),dis=ro?' disabled':'';
  const f=(k,lbl,v,list)=>`<div class="wtr-f"><label for="wtr-${k}-${i}">${esc(lbl)}</label><input type="text" data-num inputmode="numeric" autocomplete="off" id="wtr-${k}-${i}" value="${esc(v==null?'':String(v))}"${list?` list="${list}"`:''}${dis} data-on-input="${_on('_wtrSet',i,k,_P('value'))}" data-on-change="${_on('_wtrLeft',i)}"></div>`;
  return`<li class="wtr-line">
    <button type="button" class="wtr-pick" aria-haspopup="listbox" aria-label="${esc(t('wtrBrand')+': '+nm)}"${dis} data-on-click="${_on('_wtrPick',i)}">${_wtrImg(b,48)}<span class="wtr-pick-n">${esc(nm)}</span>${ro?'':_cuIc('go',14)}</button>
    ${ro?'':`<button type="button" class="wtr-x" aria-label="${esc(t('wtrRemove').replace('{0}',nm))}" title="${esc(t('wtrRemove').replace('{0}',nm))}" data-on-click="${_on('_wtrDel',i)}">${_artIcon('close',14)}</button>`}
    <div class="wtr-fs">
      <div class="wtr-f"><label for="wtr-c-${i}">${esc(t('wtrCartons'))}</label><div class="wtr-step">
        <button type="button" class="wtr-sb" aria-label="${esc(t('wtrLess'))}"${dis} data-on-click="${_on('_wtrStep',i,-1)}">${_artIcon('minus',14)}</button>
        <input type="text" data-num inputmode="numeric" autocomplete="off" id="wtr-c-${i}" value="${esc(String(l.c??''))}"${dis} data-on-input="${_on('_wtrSet',i,'c',_P('value'))}" data-on-change="${_on('_wtrLeft',i)}">
        <button type="button" class="wtr-sb" aria-label="${esc(t('wtrMore'))}"${dis} data-on-click="${_on('_wtrStep',i,1)}">${_artIcon('plus',14)}</button></div></div>
      ${f('p',t('wtrPieces'),l.p,'wtr-dl-p')}${f('ml',t('wtrSize'),l.ml,'wtr-dl-ml')}${counted?f('left',t('wtrLeft'),l.left,''):''}
    </div>
    <div class="wtr-meta"><bdi class="wtr-eq" id="wtr-eq-${i}">${_wtrEqHtml(l,counted)}</bdi><span id="wtr-st-${i}">${_wtrStockHtml(l)}</span></div>
  </li>`;
}
function _wtrMainHtml(E){
  const W=_wtrD(),ro=_wtrRO(),counted=_wtrCounted(),adm=isAdmin()&&!!W.can.admin&&!ro;
  const pre=W.presets.length||adm?`<div class="wtr-sec"><div class="wtr-sec-h"><span id="wtr-pre-l">${esc(t('wtrPresets'))}</span>${adm&&W.presets.length?`<button type="button" class="ca-link" aria-pressed="${E.pdel}" data-on-click="${_on('_wtrPdel')}">${esc(t(E.pdel?'ssDoneBtn':'editBtn2'))}</button>`:''}</div>
    <div class="wtr-chips" role="group" aria-labelledby="wtr-pre-l">${W.presets.map(p=>E.pdel?`<button type="button" class="flx-chip wtr-chip-x" aria-label="${esc(t('wtrPresetDel').replace('{0}',p.name))}" data-on-click="${_on('_wtrPresetDel',p.id)}">${esc(p.name)} ${_artIcon('close',10)}</button>`
      :`<button type="button" class="flx-chip"${ro?' disabled':''} data-on-click="${_on('_wtrPreset',p.id)}">${esc(p.name)} <bdi class="wtr-chip-n">${esc(_wtrNum(_wtrTot(p.lines).c))}</bdi></button>`).join('')||`<span class="wtr-none">${esc(t('wtrPresetNone'))}</span>`}</div>
</div>`:'';
  // these lines kept as a preset: under them, admins only
  const psave=adm&&E.lines.length?`<div class="wtr-psave"><label class="sr-only" for="wtr-pname">${esc(t('wtrPresetName'))}</label><input type="text" id="wtr-pname" maxlength="60" autocomplete="off" placeholder="${esc(t('wtrPresetName'))}" value="${esc(E.pname)}" data-on-input="${_on('_wtrSetP',_P('value'))}"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_wtrPresetSave')}">${esc(t('wtrPresetSave'))}</button></div>`:'';
  const x=_wtrTot(E.lines);
  return`${pre}
    <datalist id="wtr-dl-p">${WTR_PIECES.map(n=>`<option value="${n}"></option>`).join('')}</datalist><datalist id="wtr-dl-ml">${WTR_ML.map(n=>`<option value="${n}"></option>`).join('')}</datalist>
    ${E.lines.length?`<ul class="wtr-lines">${E.lines.map((l,i)=>_wtrLineHtml(l,i,counted,ro)).join('')}</ul>`:`<p class="wtr-none">${esc(t('wtrNone'))}</p>`}
    ${ro||E.lines.length>=20?'':`<button type="button" class="btn-sm btn-secondary wtr-add" aria-haspopup="listbox" data-on-click="${_on('_wtrPick',-1)}">${_artIcon('plus',13)} ${esc(t('wtrAdd'))}</button>`}
    <p class="wtr-tot" id="wtr-tot">${x.b?esc(_wtrSum(E.lines)+' · '+t('wtrLitres').replace('{0}',_wtrNum(x.l))):''}</p>
    ${E.sid?`<div class="form-group wtr-note"><label for="wtr-note">${esc(t('wtrNote'))}</label><textarea id="wtr-note" rows="2" maxlength="300"${ro?' disabled':''} data-on-input="${_on('_wtrSetNote',_P('value'))}">${esc(E.note)}</textarea></div>`:''}
    ${W.stock.size&&E.sid?`<p class="label-hint wtr-hint">${esc(t('wtrStockHint'))}</p>`:''}
    ${psave}`;
}
// The brand list: every choice a picture and a name. Admins add a brand, or switch to editing them.
function _wtrPickHtml(E){
  const W=_wtrD(),cur=E.pick>=0&&E.lines[E.pick]?E.lines[E.pick].b:'',adm=isAdmin()&&!!W.can.admin;
  const list=W.brands.filter(b=>E.bedit||b.active||b.id===cur);
  return`<div class="wtr-sec-h"><span id="wtr-pick-l">${esc(t(E.bedit?'wtrBrandsEdit':'wtrPickTitle'))}</span>${adm?`<button type="button" class="ca-link" aria-pressed="${E.bedit}" data-on-click="${_on('_wtrBedit')}">${esc(t(E.bedit?'ssDoneBtn':'wtrBrandsEdit'))}</button>`:''}</div>
    <div class="wtr-opts" role="listbox" aria-labelledby="wtr-pick-l">${list.map(b=>`<button type="button" role="option" class="wtr-opt${b.active?'':' wtr-opt-off'}" aria-selected="${b.id===cur}" data-on-click="${_on(E.bedit?'_wtrBrandEd':'_wtrChoose',b.id)}">${_wtrImg(b,64)}<span class="wtr-opt-n">${esc(_wtrBName(b))}</span>${E.bedit?`<span class="wtr-opt-e">${_artIcon('pencil',12)} ${esc(t(b.active?'editBtn2':'wtrHidden'))}</span>`:''}</button>`).join('')}
    ${adm?`<button type="button" class="wtr-opt wtr-opt-new" data-on-click="${_on('_wtrBrandEd','')}"><span class="wtr-img wtr-img-0" data-cssv="${_cssv({'--wtr-px':'64px'})}">${_artIcon('plus',24)}</span><span class="wtr-opt-n">${esc(t('wtrBrandNew'))}</span></button>`:''}</div>
    ${list.length?'':`<p class="wtr-none">${esc(t('wtrBrandNone'))}</p>`}`;
}
function _wtrBrandHtml(E){
  const B=E.bed,pv={image:B.image};
  return`<div class="wtr-bed">
    <div class="form-group"><label for="wtr-bn">${esc(t('wtrNameEn'))}</label><input type="text" id="wtr-bn" maxlength="60" autocomplete="off" value="${esc(B.name)}" data-on-input="${_on('_wtrBset','name',_P('value'))}"></div>
    <div class="form-group"><label for="wtr-ba">${esc(t('wtrNameAr'))}</label><input type="text" id="wtr-ba" maxlength="60" dir="rtl" lang="ar" autocomplete="off" value="${esc(B.name_ar)}" data-on-input="${_on('_wtrBset','name_ar',_P('value'))}"></div>
    <div class="form-group"><span class="wtr-lbl" id="wtr-bp-l">${esc(t('wtrPhoto'))}</span><div class="wtr-bph">${_wtrImg(pv,72)}<button type="button" class="btn-sm btn-secondary" aria-describedby="wtr-bp-l"${B.up?' disabled':''} data-on-click="${_on('_wtrPhPick')}">${esc(t(B.up?'webEdUploading':B.image?'pmInvReplace':'plPhotoAdd'))}</button></div></div>
    ${B.id?`<label class="wtr-chk"><input type="checkbox"${B.active?' checked':''} data-on-change="${_on('_wtrBset','active',_P('checked'))}"> <span>${esc(t('wtrShown'))}</span></label>`:''}
  </div>`;
}
function _wtrPaint(){
  const E=_wtrE(),host=document.getElementById('confirm-modal');if(!E||!host)return;
  const s=_wtrSess(),ro=_wtrRO(),v=E.view;
  const title=esc(t('wtrTitle'))+(s?' · '+esc(_evName(s))+' · '+esc(shortDate(_ssDay(s))):'');
  const body=v==='pick'?_wtrPickHtml(E):v==='brand'?_wtrBrandHtml(E):_wtrMainHtml(E);
  const dis=E.busy?' disabled':'';
  const foot=v==='pick'?`<button type="button" class="btn-secondary" data-on-click="${_on('_wtrBack')}">${esc(t('wtrBack'))}</button>`
    :v==='brand'?`<button type="button" class="btn-secondary"${dis} data-on-click="${_on('_wtrBack')}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary"${dis||(E.bed.up?' disabled':'')} data-on-click="${_on('_wtrBrandSave')}">${esc(t('saveBtn'))}</button>`
    :ro?`<button type="button" class="btn-primary" data-on-click="${_on('_wtrClose')}">${esc(t('closeBtn'))}</button>`
    :`<button type="button" class="btn-secondary"${dis} data-on-click="${_on('_wtrClose')}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary" id="wtr-save"${dis} data-on-click="${_on('_wtrSave')}">${esc(t('saveBtn'))}</button>`;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_wtrBg',_EV,_EL)}"><div class="modal-box wtr-box" role="dialog" aria-modal="true" aria-labelledby="wtr-t">
    <div class="modal-title" id="wtr-t">${title}</div>
    <div class="wtr-body">${body}</div>
    ${E.err?`<p class="wtr-err" role="alert">${esc(E.err)}</p>`:''}
    <div class="modal-footer">${foot}</div></div></div>`;
  _cssvApply(host);
}
// A figure typed: kept as it is read, the line's sum said at once; the whole box is drawn again when the field is left.
function _wtrSet(i,k,v){
  const E=_wtrE(),l=E&&E.lines[i];if(!l)return;
  const s=_asciiDigits(String(v==null?'':v)).replace(/[^\d]/g,'');
  if(k==='left'){if(s==='')delete l.left;else l.left=parseInt(s,10);}else l[k]=s===''?null:parseInt(s,10);
  E.dirty=true;E.err='';
  const eq=document.getElementById('wtr-eq-'+i);if(eq)eq.innerHTML=_wtrEqHtml(l,_wtrCounted());
  const x=_wtrTot(E.lines),tt=document.getElementById('wtr-tot');if(tt)tt.textContent=x.b?_wtrSum(E.lines)+' · '+t('wtrLitres').replace('{0}',_wtrNum(x.l)):'';
}
// A field left: that line's stock note alone is written again (a whole redraw would take Save from under the tap that left it).
function _wtrLeft(i){const E=_wtrE(),l=E&&E.lines[i],el=document.getElementById('wtr-st-'+i);if(l&&el){const h=_wtrStockHtml(l);if(el.innerHTML!==h)el.innerHTML=h;}}
function _wtrStep(i,d){const E=_wtrE(),l=E&&E.lines[i];if(!l)return;l.c=Math.max(1,Math.min(500,(Number(l.c)||0)+d));if(l.left!=null)l.left=Math.min(l.left,l.c*(Number(l.p)||0));E.dirty=true;E.err='';_wtrPaint();}
function _wtrDel(i){const E=_wtrE();if(!E)return;E.lines.splice(i,1);E.dirty=true;E.err='';_wtrPaint();}
function _wtrSetNote(v){const E=_wtrE();if(E){E.note=String(v||'').slice(0,300);E.dirty=true;}}
function _wtrSetP(v){const E=_wtrE();if(E)E.pname=String(v||'').slice(0,60);}
function _wtrPdel(){const E=_wtrE();if(E){E.pdel=!E.pdel;_wtrPaint();}}
function _wtrPick(i){const E=_wtrE();if(!E||_wtrRO())return;E.view='pick';E.pick=i;E.bedit=false;E.err='';_wtrPaint();}
function _wtrBack(){const E=_wtrE();if(!E)return;if(E.view==='brand'){E.view='pick';E.bed=null;}else{E.view='main';E.bedit=false;}E.err='';_wtrPaint();}
function _wtrBedit(){const E=_wtrE();if(E){E.bedit=!E.bedit;_wtrPaint();}}
function _wtrChoose(bid){
  const E=_wtrE();if(!E||!_wtrBrand(bid))return;
  if(E.pick>=0&&E.lines[E.pick])E.lines[E.pick].b=bid;
  else if(E.lines.length<20){const d=_wtrDefaults(bid);E.lines.push({b:bid,c:1,p:d.p,ml:d.ml});}
  E.dirty=true;E.view='main';_wtrPaint();
  const el=document.getElementById('wtr-c-'+(E.pick>=0?E.pick:E.lines.length-1));if(el){el.focus();el.select();}
}
function _wtrPreset(id){
  const E=_wtrE(),p=_wtrD().presets.find(x=>x.id===id);if(!E||!p||_wtrRO())return;
  E.lines=_wtrPlain(p.lines).filter(l=>_wtrBrand(l.b));E.dirty=true;E.err='';_wtrPaint();
}
function _wtrErrOf(r,fallback){
  const m=String((r&&r.error&&r.error.message)||'');
  return /NAME_TAKEN/.test(m)?t('wtrNameTaken'):/BAD_LINES/.test(m)?t('wtrErrLine'):/BAD_NAME/.test(m)?t('wtrErrName'):/FORBIDDEN/.test(m)?t('errStaffAuthExpired'):fallback||t('wtrErrSave');
}
async function _wtrRpc(fn,args){let r;try{r=await sb.rpc(fn,args);}catch(e){r={error:e};}return r&&(r.error||(r.data&&r.data.ok===true))?r:{error:{message:'no answer'}};}
async function _wtrPresetSave(){
  const E=_wtrE();if(!E||E.busy)return;
  const nm=E.pname.replace(/\s+/g,' ').trim();
  if(!nm){E.err=t('wtrErrName');_wtrPaint();const el=document.getElementById('wtr-pname');if(el)el.focus();return;}
  if(!E.lines.length||E.lines.some(l=>_wtrLineBad(l,false))){E.err=t('wtrErrLine');_wtrPaint();return;}
  E.busy=true;_wtrPaint();
  const old=_wtrD().presets.find(p=>p.name.toLowerCase()===nm.toLowerCase()); // the same name again is that preset, set anew
  const r=await _wtrRpc('staff_water_preset_save',{p_id:old?old.id:null,p_name:nm,p_lines:_wtrPlain(E.lines)});
  if(_wtrE()!==E)return;E.busy=false;
  if(r.error){E.err=_wtrErrOf(r);_wtrPaint();return;}
  E.pname='';await _wtrLoad(true);toast(t('wtrPresetSaved'));if(_wtrE()===E)_wtrPaint();
}
async function _wtrPresetDel(id){
  const E=_wtrE();if(!E||E.busy)return;E.busy=true;
  const r=await _wtrRpc('staff_water_preset_delete',{p_id:id});
  if(_wtrE()!==E)return;E.busy=false;
  if(r.error)E.err=_wtrErrOf(r);
  await _wtrLoad(true);if(_wtrE()===E){if(!_wtrD().presets.length)E.pdel=false;_wtrPaint();}
}
// ── A brand: its two names, its picture, and whether the list shows it ──
function _wtrBrandEd(id){
  const E=_wtrE(),b=id?_wtrBrand(id):null;if(!E||!isAdmin())return;
  E.bed={id:b?b.id:'',name:b?b.name:'',name_ar:b?b.name_ar||'':'',image:b?b.image||'':'',active:b?!!b.active:true,up:false};E.view='brand';E.err='';_wtrPaint();
  const el=document.getElementById('wtr-bn');if(el)el.focus();
}
function _wtrBset(k,v){const E=_wtrE(),B=E&&E.bed;if(!B)return;B[k]=k==='active'?!!v:String(v||'').slice(0,60);E.err='';}
function _wtrPhPick(){
  const i=document.createElement('input');i.type='file';i.accept='image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif';
  i.onchange=()=>{const f=i.files&&i.files[0];if(f)_wtrPhUp(f);};i.click();
}
// The picture as the list shows it: a square on white, the whole product inside, a JPEG of some tens of KB.
async function _wtrShrink(file){
  const im=await createImageBitmap(file),z=480,c=document.createElement('canvas');c.width=c.height=z;
  const x=c.getContext('2d'),k=Math.min(1,(z-32)/Math.max(im.width,im.height)),w=Math.round(im.width*k),h=Math.round(im.height*k);
  x.fillStyle='#fff';x.fillRect(0,0,z,z);x.drawImage(im,Math.round((z-w)/2),Math.round((z-h)/2),w,h);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));if(!b)throw new Error('blob');return b;
}
async function _wtrPhUp(file){
  const E=_wtrE(),B=E&&E.bed;if(!B||B.up)return;
  B.up=true;E.err='';_wtrPaint();
  let b=null;try{b=await _wtrShrink(file);}catch(e){E.err=t('webEdUploadType');}
  if(b)try{
    const path='p/water-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'.jpg';
    const{error}=await sb.storage.from('photos').upload(path,b,{contentType:'image/jpeg',upsert:false,cacheControl:'31536000'});if(error)throw error;
    B.image=sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
  }catch(e){E.err=t('webEdUploadErr');}
  B.up=false;if(_wtrE()===E&&E.bed===B)_wtrPaint();
}
async function _wtrBrandSave(){
  const E=_wtrE(),B=E&&E.bed;if(!B||E.busy||B.up)return;
  const nm=B.name.replace(/\s+/g,' ').trim();
  if(!nm){E.err=t('wtrErrName');_wtrPaint();const el=document.getElementById('wtr-bn');if(el)el.focus();return;}
  E.busy=true;_wtrPaint();
  const r=await _wtrRpc('staff_water_brand_save',{p_id:B.id||null,p_name:nm,p_name_ar:B.name_ar.trim()||null,p_image:B.image||null,p_active:B.active});
  if(_wtrE()!==E)return;E.busy=false;
  if(r.error){E.err=_wtrErrOf(r);_wtrPaint();return;}
  await _wtrLoad(true);if(_wtrE()!==E)return;
  toast(t('wtrBrandSaved'));E.bed=null;E.view='pick';_wtrPaint();
}
// This brand and size is counted in Inventory from now on (the item that holds it already, or a new one).
async function _wtrTrack(bid,ml){
  const E=_wtrE();if(!E||E.busy)return;E.busy=true;
  const r=await _wtrRpc('staff_water_stock_item',{p_brand:bid,p_ml:ml,p_by:_opName()||null});
  if(_wtrE()!==E)return;E.busy=false;
  if(r.error){E.err=_wtrErrOf(r);_wtrPaint();return;}
  _wtrStockSet(r.data.stock);toast(t('wtrTracked'));_wtrPaint();
  try{if(typeof loadDataLight==='function')loadDataLight();}catch(_){} // Inventory's list gains the item
}
async function _wtrSave(){
  const E=_wtrE();if(!E||E.busy||_wtrRO())return;
  const counted=_wtrCounted(),bad=E.lines.findIndex(l=>!_wtrBrand(l.b)||_wtrLineBad(l,counted));
  if(bad>=0){
    E.err=t('wtrErrLine');_wtrPaint();
    const l=E.lines[bad],k=!(l.c>=1&&l.c<=500)?'c':!(l.p>=1&&l.p<=200)?'p':!(l.ml>=50&&l.ml<=20000)?'ml':'left',el=document.getElementById(`wtr-${k}-${bad}`);
    if(el){el.setAttribute('aria-invalid','true');el.focus();}
    return;
  }
  const lines=E.lines.map(l=>({b:l.b,c:l.c,p:l.p,ml:l.ml,...(counted&&l.left!=null?{left:l.left}:{})}));
  if(!E.sid){S._wtrNew=lines.length?lines:null;_wtrClose();renderSessions();return;} // a session not made yet: kept for its save
  E.busy=true;_wtrPaint();
  const r=await _wtrRpc('staff_session_water_save',{p_session:E.sid,p_lines:lines,p_note:E.note.trim()||null,p_by:_opName()||null});
  if(_wtrE()!==E)return;E.busy=false;
  if(r.error){E.err=_wtrErrOf(r);_wtrPaint();return;}
  const W=_wtrD(),d=r.data,s=_wtrSess(),x=_wtrTot(d.lines);
  if((d.lines||[]).length||d.note)W.rows.set(E.sid,{s:E.sid,lines:d.lines||[],note:d.note||null,at:new Date().toISOString(),by:_opName()||null});else W.rows.delete(E.sid);
  _wtrStockSet(d.stock);W.sig='';
  try{logAction(_lgw(()=>t('wtrLog').replace('{0}',s?_evName(s)+' '+shortDate(_ssDay(s)):E.sid).replace('{1}',_wtrNum(x.c)).replace('{2}',_wtrNum(x.b))));}catch(_){}
  toast(t('wtrSaved'),'success');_wtrClose();_wtrRepaint();
}

// ── Reports > Water: what each session took, what came back, by brand; a date range, a CSV ──
function _wtrRepD(){
  if(!S._wtrRep){const d=todayStr();S._wtrRep={from:d.slice(0,8)+'01',to:d,rows:null,busy:false,err:false};}
  return S._wtrRep;
}
function _wtrReport(){S._wtrE=null;const R=_wtrRepD();R.rows=null;_wtrRepPaint();_wtrRepLoad();}
async function _wtrRepLoad(){
  const R=_wtrRepD();if(R.busy)return;R.busy=true;R.err=false;
  let r;try{r=await sb.rpc('staff_water_book',{p_from:R.from});}catch(e){r={error:e};}
  R.busy=false;
  if(r.error||!r.data||!Array.isArray(r.data.brands)){R.err=true;R.rows=[];}
  else{const W=_wtrD();if(!W.ok){_wtrTake(r.data);W.at=0;}else W.brands=r.data.brands;R.rows=Array.isArray(r.data.rows)?r.data.rows:[];}
  if(S._wtrRep===R&&document.getElementById('wtr-rep-t'))_wtrRepPaint();
}
function _wtrRepSet(k,v){const R=_wtrRepD();v=String(v||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||R[k]===v)return;R[k]=v;if(k==='from'){R.rows=null;_wtrRepPaint();_wtrRepLoad();}else _wtrRepPaint();}
// The sessions of the range that hold water, oldest first, and the brands' sums. A session this device does not hold is named by its id.
function _wtrRepBuild(){
  const R=_wtrRepD(),list=[],by=new Map();
  (R.rows||[]).forEach(r=>{
    const s=_sessGet(r.s),day=s?_ssDay(s):String(r.s).slice(0,10);if(day<R.from||day>R.to||!(r.lines||[]).length)return;
    const x=_wtrTot(r.lines);list.push({day,name:s?_evName(s):r.s,x,note:r.note||''});
    r.lines.forEach(l=>{const k=l.b+'|'+l.ml,o=by.get(k)||{b:l.b,ml:l.ml,lines:[]};o.lines.push(l);by.set(k,o);});
  });
  list.sort((a,b)=>a.day<b.day?-1:a.day>b.day?1:0);
  const brands=[...by.values()].map(o=>({name:_wtrBName(_wtrBrand(o.b)),ml:o.ml,x:_wtrTot(o.lines)})).sort((a,b)=>b.x.b-a.x.b);
  return{list,brands,all:_wtrTot((R.rows||[]).filter(r=>{const s=_sessGet(r.s),day=s?_ssDay(s):String(r.s).slice(0,10);return day>=R.from&&day<=R.to;}).flatMap(r=>r.lines||[]))};
}
function _wtrRepCells(x){return[_wtrNum(x.c),_wtrNum(x.b),_wtrNum(x.l),x.cnt?_wtrNum(x.left):'',x.cnt?_wtrNum(x.used):''];}
function _wtrRepPaint(){
  const R=_wtrRepD(),host=document.getElementById('confirm-modal');if(!host)return;
  const B=R.rows?_wtrRepBuild():null,H=[t('wtrCartons'),t('wtrColBottles'),t('wtrColLitres'),t('wtrColLeft'),t('wtrColUsed')];
  const th=H.map(h=>`<th scope="col" class="wtr-num">${esc(h)}</th>`).join(''),td=x=>_wtrRepCells(x).map(c=>`<td class="wtr-num">${esc(c)}</td>`).join('');
  const body=!B?`<p class="wtr-none" role="status">${esc(t('loadingLabel'))}</p>`:R.err?`<p class="wtr-err" role="alert">${esc(t('wtrErrLoad'))}</p>`:!B.list.length?`<p class="wtr-none">${esc(t('wtrRepNone'))}</p>`:`
    <div class="wtr-tw"><table class="wtr-tbl"><caption>${esc(t('wtrRepBrand'))}</caption><thead><tr><th scope="col">${esc(t('wtrBrand'))}</th>${th}</tr></thead>
      <tbody>${B.brands.map(b=>`<tr><th scope="row">${esc(b.name)} <bdi>${esc(t('wtrMl').replace('{0}',_wtrNum(b.ml)))}</bdi></th>${td(b.x)}</tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">${esc(t('totalStat'))}</th>${td(B.all)}</tr></tfoot></table></div>
    <div class="wtr-tw"><table class="wtr-tbl"><caption>${esc(t('wtrRepSess'))}</caption><thead><tr><th scope="col">${esc(t('colDate'))}</th><th scope="col">${esc(t('wtrRepSessCol'))}</th>${th}</tr></thead>
      <tbody>${B.list.map(r=>`<tr><td><bdi>${esc(shortDate(r.day))}</bdi></td><th scope="row">${esc(r.name)}</th>${td(r.x)}</tr>`).join('')}</tbody></table></div>`;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_wtrRepBg',_EV,_EL)}"><div class="modal-box wtr-box wtr-rep" role="dialog" aria-modal="true" aria-labelledby="wtr-rep-t">
    <div class="modal-title" id="wtr-rep-t">${esc(t('wtrReport'))}</div>
    <div class="wtr-range"><div class="form-group"><label for="wtr-rf">${esc(t('wtrFrom'))}</label><input type="date" id="wtr-rf" value="${esc(R.from)}" max="${esc(R.to)}" data-on-change="${_on('_wtrRepSet','from',_P('value'))}"></div>
      <div class="form-group"><label for="wtr-rt">${esc(t('wtrTo'))}</label><input type="date" id="wtr-rt" value="${esc(R.to)}" min="${esc(R.from)}" data-on-change="${_on('_wtrRepSet','to',_P('value'))}"></div></div>
    <div class="wtr-body">${body}</div>
    <div class="modal-footer">${B&&B.list.length&&_can('export')?`<button type="button" class="btn-secondary" data-on-click="${_on('_wtrRepCsv')}">${ICON_EXPORT} CSV</button>`:''}<button type="button" class="btn-primary" data-on-click="${_on('closeConfirm')}">${esc(t('ssDoneBtn'))}</button></div></div></div>`;
}
function _wtrRepBg(ev,el){if(ev.target===el)closeConfirm();}
function _wtrRepCsv(){
  const R=_wtrRepD(),B=_wtrRepBuild();if(!B.list.length)return;
  const H=[t('colDate'),t('wtrRepSessCol'),t('wtrCartons'),t('wtrColBottles'),t('wtrColLitres'),t('wtrColLeft'),t('wtrColUsed'),t('wtrNote')];
  const n=x=>[x.c,x.b,Math.round(x.l*10)/10,x.cnt?x.left:'',x.cnt?x.used:''];
  _downloadCsv(`water-${R.from}-${R.to}.csv`,[H,...B.list.map(r=>[r.day,r.name,...n(r.x),r.note])],t('wtrReport'),B.list.length);
}
