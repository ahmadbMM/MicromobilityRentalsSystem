// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__tagEditForm_1(event,el){_tgSideClose();}
// The tag editor opens as a side sheet over the Tags list (the user, 2026-12-22: "i want the tags page when i click on
// edit to open a side page not a page below all the tags"). It is drawn in a host of its own on <body>, so the list
// behind it is not moved, and a redraw of the page draws the sheet again with its scroll and focus kept (_popStill).
// From the end edge on a desk; on a phone the row sheet's own rule makes it a centred card.
function _tgSidePaint(){
  let h=document.getElementById('tgx-side-host');
  if(S.tagEdit===null||S.tagEdit===undefined){if(h)h.remove();return;}
  const fresh=!h;if(fresh){h=document.createElement('div');h.id='tgx-side-host';}
  const tg=S.tagEdit||{};
  h.innerHTML=`<div class="modal-backdrop row-sheet-bg tgx-side-bg" data-on-click="${_on('_on_tgSideBd',_EV,_EL)}"><div class="row-sheet tgx-side" role="dialog" aria-modal="true" aria-labelledby="tgx-side-t" tabindex="-1">
    <div class="row-sheet-head"><div class="row-sheet-title" id="tgx-side-t">${esc(tg.id?t('amEditTag'):t('amNewTag'))}</div><button type="button" class="row-sheet-close" aria-label="${esc(t('closeBtn'))}" data-on-click="${_on('_tgSideClose')}">&times;</button></div>
    ${_tagEditForm()}</div></div>`;
  if(fresh){document.body.appendChild(h);try{h.querySelector('.tgx-side').focus({preventScroll:true});}catch(_){}}
  if(!document._tgsEsc){document._tgsEsc=1;document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented||!document.getElementById('tgx-side-host'))return; // a dialog over the sheet used it
    const ms=_visibleModals(),top=ms[ms.length-1];if(top&&top.closest('#tgx-side-host'))_tgSideAsk();});}
}
function _on_tgSideBd(event,el){if(event.target===el)_tgSideAsk();}
// Escape or a tap beside the sheet: something typed is asked about before it is dropped.
let _tgAsking=false;
async function _tgSideAsk(){
  if(_tgAsking)return;
  if(S._tgd&&S._tgd0!=null&&JSON.stringify(S._tgd)!==S._tgd0){
    _tgAsking=true;let ok=false;
    try{ok=await askConfirm({title:t('accDiscardQ'),confirmLabel:t('accDiscard'),confirmClass:'btn-red'});}finally{_tgAsking=false;}
    if(!ok)return;
  }
  _tgSideClose();
}
function _tgSideClose(){S.tagEdit=null;S._tgd=null;const h=document.getElementById('tgx-side-host');if(h)h.remove();}
// ── The tag editor (the user, 2026-12-20: "make as customizable as possible ... a show it in reports button and other
// things you ask me when you create tags for me") ──────────────────────────────────────────────────────────────────
// Three kinds of tag get three sets of settings: one staff made gets everything (Arabic name, mark, finish, where it
// shows, a list its holders pick from, a default length, who gives it); a built-in work tag (PRO_TAGS: Lawyer, Doctor,
// PIF ...) keeps its look and gets where it shows, the length and who gives it; any other built-in tag (Community, VIP,
// Influencer ...) has its places built in, so only the reports, the length and who gives it. The draft (S._tgd) holds
// what is typed, so a tap that draws the form again keeps it; only the form and its preview are drawn again.
function _tgKind(tg){if(!tg||!tg.id||_tgCustom(tg))return'cx';return PRO_BASE.some(p=>p.id===tg.id)?'pro':'fixed';}
function _tgDraft(tg){
  tg=tg||{};const id=tg.id||'';if(S._tgd&&S._tgd._id===id)return S._tgd;
  const st=_tgCfg(tg),show={};TG_SHOW.forEach(k=>{show[k]=tg.id?_tgShow(tg,k):k!=='tint';});
  S._tgd={_id:id,name:tg.name||'',color:tg.color||'#00e585',desc:tg.description||'',ar:st.ar||'',show,
    mark:st.mark||'letters',wd:st.wd||'',fin:TG_FINISH.includes(st.fin)?st.fin:'solid',
    cosOn:Array.isArray(st.cos)&&st.cos.length>0,cosLabel:st.cosLabel||'',cosText:(Array.isArray(st.cos)?st.cos:[]).join('\n'),
    dur:st.dur&&TG_DAYS[st.dur]?st.dur:'',give:st.give==='admin'?'admin':'staff',free:st.free==='all'||st.free==='bikes'?st.free:''};
  S._tgd0=JSON.stringify(S._tgd);return S._tgd; // as it opened: what _tgSideAsk compares with
}
// The settings the draft says to save, or null (and a toast) when something is missing.
function _tgDraftSettings(tg,d){
  const kind=_tgKind(tg),prev=_tgCfg(tg),out={...prev},show={};
  (kind==='fixed'?['rep']:TG_SHOW).forEach(k=>{show[k]=!!d.show[k];});out.show=show;
  if(kind==='cx'){
    out.ar=String(d.ar||'').trim().slice(0,40);out.mark=d.mark==='none'||d.mark==='letters'||TGX_ICONS[d.mark]?d.mark:'letters';
    out.wd=String(d.wd||'').trim().slice(0,6);out.fin=TG_FINISH.includes(d.fin)?d.fin:'solid';
    const cos=d.cosOn?[...new Set(String(d.cosText||'').split('\n').map(x=>x.trim().slice(0,60)).filter(Boolean))].slice(0,60):[];
    if(d.cosOn&&!cos.length){toast(t('tgcListNeed'),'error');return null;}
    out.cos=cos;out.cosLabel=d.cosOn?String(d.cosLabel||'').trim().slice(0,30):'';
  }
  out.dur=d.dur&&TG_DAYS[d.dur]?d.dur:'';out.give=d.give==='admin'?'admin':'staff';
  if(!_isVipTid(tg.id))out.free=d.free==='all'||d.free==='bikes'?d.free:'';
  return out;
}
function _tgdSet(k,v,paint){const d=S._tgd;if(!d)return;if(k.startsWith('show.'))d.show[k.slice(5)]=!!v;else d[k]=v;if(paint==='pv')_tgEdPreviewPaint();else if(paint)_tgEdPaint();}
function _tgdType(k,v){_tgdSet(k,v,(k==='name'||k==='wd'||k==='color'||k==='ar')?'pv':0);}
function _tgEdPaint(){const el=document.getElementById('tg-ed');if(el)el.outerHTML=_tagEditForm();}
function _tgEdPreviewPaint(){const el=document.getElementById('tg-ed-pv');if(el)el.outerHTML=_tgEdPreview();}
// The preview: the tag's chip, and a booking's name with the mark after it (in the tag's colour when Tint is on).
function _tgEdPreview(){
  const d=S._tgd||{},tg=S.tagEdit||{},kind=_tgKind(tg);
  const fake={...tg,id:tg.id||'tag_preview',name:d.name||t('amTagNamePh'),color:/^#[0-9a-f]{6}$/i.test(d.color)?d.color:'#00e585',settings:{..._tgCfg(tg),mark:d.mark,wd:d.wd,ar:d.ar,fin:d.fin}};
  let chip,mk='';
  if(kind==='cx'){
    const c=fake.color,f=d.fin,m=_tgMarkHtml(fake);
    const v=f==='outline'?{'--pv-bg':'#fff','--pv-fg':c,'--pv-sh':'inset 0 0 0 1px '+c}:f==='dark'?{'--pv-bg':'#121212','--pv-fg':_tgLight(c,.35),'--pv-sh':'none'}:{'--pv-bg':c,'--pv-fg':'#fff','--pv-sh':'none'};
    const mkh=m?`<span class="pro-mk tgx-pv-mk" data-cssv="${_cssv(v)}" aria-hidden="true">${m}</span>`:'';
    chip=`<span class="am-chip tag-chip cmy-tc cmy-tcf" data-cssv="${_cssv({'--cmy-tbg':c+'22','--cmy-tbd':c+'66','--cmy-tfg':c})}">${mkh?mkh.replace('pro-mk tgx-pv-mk','pro-mk tgx-pv-mk cx-mk'):''}${esc(_tgName(fake))}</span>`;
    mk=d.show.book?mkh:'';
  }else chip=_tagChip(tg,null,1);
  const tint=kind!=='fixed'&&d.show.tint?{'--tgx-nm':kind==='cx'?fake.color:_tagColor(tg)}:null;
  return`<div class="tgx-pv" id="tg-ed-pv"><span class="label-hint">${esc(t('tgcPreview'))}</span>${chip}
    ${kind==='cx'?`<span class="tgx-pv-row"><span class="tgx-pv-nm${tint?' tgx-pv-tint':''}"${tint?` data-cssv="${_cssv(tint)}"`:''}>${esc(t('tgcSampleName'))}</span>${mk}</span>`:''}</div>`;
}
function _tgSw(k,lbl,on,hint){const id='tgx-sw-'+k.replace(/\W/g,'');return`<label class="vm-switch tgx-sw" for="${id}"><input type="checkbox" class="web-toggle" role="switch" id="${id}"${on?' checked':''} data-on-change="${_on('_tgdSet',k,_P('checked'),1)}"><span><b>${esc(lbl)}</b>${hint?`<span class="am-meta">${esc(hint)}</span>`:''}</span></label>`;}
function _tagEditForm(){
  const tg=S.tagEdit||{},d=_tgDraft(tg),kind=_tgKind(tg),adm=isAdmin();
  const DURS=['1d','3d','1w','2w','1m','3m','6m','1y'];
  const seg=(k,val,lbl,cur)=>`<button type="button" class="toggle-btn${cur===val?' active':''}" aria-pressed="${cur===val?'true':'false'}" data-on-click="${_on('_tgdSet',k,val,1)}">${lbl}</button>`;
  const marks=['none','letters',...Object.keys(TGX_ICONS)].map(m=>`<button type="button" class="tgx-mark${d.mark===m?' active':''}" aria-pressed="${d.mark===m?'true':'false'}" aria-label="${esc(m==='none'?t('tgcMarkNone'):m==='letters'?t('tgcMarkLetters'):t('tgcIc_'+m))}" title="${esc(m==='none'?t('tgcMarkNone'):m==='letters'?t('tgcMarkLetters'):t('tgcIc_'+m))}" data-on-click="${_on('_tgdSet','mark',m,1)}">${m==='none'?'&ndash;':m==='letters'?'<span class="pro-wd">ABC</span>':TGX_ICONS[m]}</button>`).join('');
  const shows=kind==='fixed'?_tgSw('show.rep',t('tgcShowRep'),d.show.rep,t('tgcFixedNote'))
    :TG_SHOW.map(k=>_tgSw('show.'+k,t('tgcShow'+k[0].toUpperCase()+k.slice(1)),d.show[k])).join('');
  return `<div class="inline-form tgx-ed" id="tg-ed">
    <div class="form-row">
      <div class="form-group"><label for="tag-name">${t('amTagName')}</label><input id="tag-name" type="text" maxlength="40" value="${esc(d.name)}" placeholder="${esc(t('amTagNamePh'))}" data-on-input="${_on('_tgdType','name',_P('value'))}"></div>
      ${kind==='cx'?`<div class="form-group"><label for="tag-ar">${t('tgcArName')} &nbsp;<span class="label-hint">(${t('optionalLabel')})</span></label><input id="tag-ar" type="text" dir="rtl" maxlength="40" value="${esc(d.ar)}" placeholder="${esc(t('tgcArPh'))}" data-on-input="${_on('_tgdType','ar',_P('value'))}"></div>`:''}
    </div>
    <div class="form-row">
      <div class="form-group"><label for="tag-color">${t('amTagColor')}</label><input id="tag-color" type="color" value="${esc(d.color)}" class="cmy-tag-color" data-on-input="${_on('_tgdType','color',_P('value'))}"></div>
      <div class="form-group"><label for="tag-desc">${t('amTagDesc')} &nbsp;<span class="label-hint">(${t('optionalLabel')})</span></label><input id="tag-desc" type="text" maxlength="120" value="${esc(d.desc)}" placeholder="${esc(t('amTagDescPh'))}" data-on-input="${_on('_tgdType','desc',_P('value'))}"></div>
    </div>
    ${_tgEdPreview()}
    ${kind==='cx'?`<h3 class="tgx-h">${t('tgcLook')}</h3>
    <div class="form-group"><span class="tgx-lbl">${t('tgcMark')}</span><div class="tgx-marks" role="group" aria-label="${esc(t('tgcMark'))}">${marks}</div></div>
    ${d.mark==='letters'?`<div class="form-group"><label for="tag-wd">${t('tgcLetters')}</label><input id="tag-wd" type="text" maxlength="6" value="${esc(d.wd)}" placeholder="${esc(t('tgcLettersPh'))}" data-on-input="${_on('_tgdType','wd',_P('value'))}"></div>`:''}
    ${d.mark!=='none'?`<div class="form-group"><span class="tgx-lbl">${t('tgcFinish')}</span><div class="cmy-tg-toggles" role="group" aria-label="${esc(t('tgcFinish'))}">${seg('fin','solid',t('tgcFinSolid'),d.fin)}${seg('fin','outline',t('tgcFinOutline'),d.fin)}${seg('fin','dark',t('tgcFinDark'),d.fin)}</div></div>`:''}`:''}
    <h3 class="tgx-h">${t('tgcShows')}</h3>
    <div class="tgx-shows">${shows}</div>
    ${kind==='cx'?`<div class="tgx-list">${_tgSw('cosOn',t('tgcList'),d.cosOn,t('tgcListHint'))}</div>
    ${d.cosOn?`<div class="form-row"><div class="form-group"><label for="tag-coslbl">${t('tgcListLabel')}</label><input id="tag-coslbl" type="text" maxlength="30" value="${esc(d.cosLabel)}" placeholder="${esc(t('tgcListLabelPh'))}" data-on-input="${_on('_tgdType','cosLabel',_P('value'))}"></div></div>
    <div class="form-group"><label for="tag-cos">${t('tgcListItems')}</label><textarea id="tag-cos" rows="5" data-on-input="${_on('_tgdType','cosText',_P('value'))}">${esc(d.cosText)}</textarea></div>`:''}`:''}
    <h3 class="tgx-h">${t('tgcGiving')}</h3>
    <div class="form-row">
      <div class="form-group"><label for="tag-dur">${t('tgcDur')}</label><select id="tag-dur" data-on-change="${_on('_tgdSet','dur',_P('value'))}"><option value=""${!d.dur?' selected':''}>${esc(t('tgcDurPerm'))}</option>${DURS.map(x=>`<option value="${x}"${d.dur===x?' selected':''}>${esc(t('tagDur'+x))}</option>`).join('')}</select></div>
      ${_isVipTid(tg.id)?'':`<div class="form-group"><span class="tgx-lbl">${t('tgcFree')}</span><div class="cmy-tg-toggles${adm?'':' cmy-o55'}" role="group" aria-label="${esc(t('tgcFree'))}">${adm?seg('free','',t('tgcFreeNone'),d.free)+seg('free','bikes',t('tgcFreeBikes'),d.free)+seg('free','all',t('tgcFreeAll'),d.free):`<button type="button" class="toggle-btn active" disabled>${esc(t(d.free==='all'?'tgcFreeAll':d.free==='bikes'?'tgcFreeBikes':'tgcFreeNone'))}</button>`}</div><span class="am-meta">${esc(t(d.free?'tgcFreeHint':'tgcFreeHintOff'))}</span></div>`}
    </div>
    <div class="form-row">
      <div class="form-group"><span class="tgx-lbl">${t('tgcGive')}</span><div class="cmy-tg-toggles${adm?'':' cmy-o55'}" role="group" aria-label="${esc(t('tgcGive'))}">${adm&&!d.free?seg('give','staff',t('tgcGiveStaff'),d.give)+seg('give','admin',t('tgcGiveAdmin'),d.give):d.free?`<button type="button" class="toggle-btn active" disabled>${esc(t('tgcGiveAdmin'))}</button>`:`<button type="button" class="toggle-btn active" disabled>${esc(t(d.give==='admin'?'tgcGiveAdmin':'tgcGiveStaff'))}</button>`}</div>${d.free?`<span class="am-meta">${esc(t('tgcFreeGive'))}</span>`:adm?'':`<span class="am-meta">${esc(t('tgcGiveAdminOnly'))}</span>`}</div>
    </div>
    <div class="cmy-tag-acts">
      <button class="btn-secondary" data-on-click="${_on("_on__tagEditForm_1",_EV,_EL)}">${t('cancelBtn')}</button>
      <button class="btn-primary" data-on-click="${_on("saveTag")}">${t('saveBtn')}</button>
    </div>
  </div>`;
}
