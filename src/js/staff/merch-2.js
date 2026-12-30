function _mrvDef(){return{show:Object.fromEntries(MRV_SHOW.map(k=>[k,1])),compact:0,sort:'new',group:'none',ps:40};}
function _mrvNorm(v){const d=_mrvDef();v=v&&typeof v==='object'?v:{};return{...d,...v,show:{...d.show,...(v.show||{})},ps:[20,40,80,200].includes(+v.ps)?+v.ps:40};}
function _mrvStore(){let s=null;try{s=JSON.parse(localStorage.getItem('cq_merch_views')||'null');}catch(_){}return s&&typeof s==='object'?s:{};}
function _mrvKeep(list){const s=_mrvStore();s.cur=_mrcV().vw;if(list)s.list=list;try{localStorage.setItem('cq_merch_views',JSON.stringify(s));}catch(_){}}
function _mrvPs(){return _mrcV().vw.ps;}
// The Filters panel's own (tier, colour, size, proof, dates, total) beside collection and item.
function _mrvOk(x,W){
  const L=x.lines||[],d=W.from||W.to?_ksaDayOf(x.created_at):'',tt=+x.total||0;
  return(!W.tr||x.tier===W.tr)&&(!W.co||L.some(l=>l&&l.color===W.co))&&(!W.sz||L.some(l=>l&&l.size===W.sz))&&(!W.pf||(W.pf==='yes')===!!x.has_proof)
    &&(!W.from||d>=W.from)&&(!W.to||d<=W.to)&&(W.tmin===''||tt>=+W.tmin)&&(W.tmax===''||tt<=+W.tmax);
}
function _mrvFields(){
  const W=_mrcV(),all=['',t('filterAll')],sel=(k,l,L)=>_fField(esc(l),`<select aria-label="${esc(l)}" data-on-change="${_on('_mrcSet',k,_P('value'))}">${L.map(([v,x])=>`<option value="${esc(v)}"${W[k]===v?' selected':''}>${esc(x)}</option>`).join('')}</select>`);
  const inp=(k,l,ty,x)=>_fField(esc(l),`<input type="${ty}" class="filter-select" aria-label="${esc(l)}" value="${esc(W[k]||'')}"${x||''} data-on-change="${_on('_mrcSet',k,_P('value'))}">`);
  return sel('tr',t('mrcTier'),[all,...Object.keys(MRC_TIER).map(k=>[k,t(MRC_TIER[k])])])+sel('co',t('mrbColor'),[all,...MRC_COLORS.map(k=>[k,_mrbCo(k)])])
    +sel('sz',t('mrbSize'),[all,...MRC_SIZES.map(z=>[z,z])])+sel('pf',t('mrbHasProof'),[all,['yes',t('mrbProofYes')],['no',t('mrbProofNo')]])
    +inp('from',t('zvFrom'),'date')+inp('to',t('zvTo'),'date')+inp('tmin',t('mrbFMin'),'number',' min="0" inputmode="decimal"')+inp('tmax',t('mrbFMax'),'number',' min="0" inputmode="decimal"');
}
function _mrvBtns(){return`<button type="button" class="btn-sm btn-muted mrv-btn" data-on-click="${_on('_mrvOpen')}">${esc(t('mrvBtn'))}</button>${_can('export')?`<button type="button" class="btn-sm btn-secondary mrb-btn" data-on-click="${_on('_mrbOpen')}">${ICON_EXPORT} ${esc(t('mrbBtn'))}</button>`:''}`;}
function _mrvSort(L){
  const s=_mrcV().vw.sort;if(s==='new')return L; // the server's order: the newest first
  const coll=new Intl.Collator(S.lang||'en',{sensitivity:'base'}),ms=x=>Date.parse(x.created_at||'')||0,P=Object.keys(MRC_PK);
  return L.slice().sort((a,b)=>s==='old'?ms(a)-ms(b):s==='total'?(+b.total||0)-(+a.total||0):s==='name'?coll.compare(a.name||'',b.name||''):_mrbIx(P,a.pickup)-_mrbIx(P,b.pickup));
}
function _mrvList(P){
  const g=_mrcV().vw.group;if(g==='none')return P.map(_mrcRow).join('');
  const G=_mrbGroups(P.map(x=>({x,L:(x.lines||[]).filter(Boolean),day:x.created_at?_ksaDayOf(x.created_at):''})),g);
  return G.map(y=>`<h3 class="mrc-grp">${esc(y.lbl)} · ${y.rows.length}</h3>${y.rows.map(r=>_mrcRow(r.x)).join('')}`).join('');
}
function _mrvOpen(){S._mrvOn=1;_mrvPaint();}
function _mrvClose(){S._mrvOn=0;_closePrintOpts();}
function _mrvBd(ev,el){if(ev.target===el)_mrvClose();}
function _mrvDo(){const W=_mrcV();W.n=W.vw.ps;_mrvKeep();renderMerch();_mrvPaint();}
function _mrvSet(k,v){const V=_mrcV().vw;V[k]=k==='ps'?+v:k==='compact'?+v:String(v);if(k==='ps')Object.assign(V,_mrvNorm(V));_mrvDo();}
function _mrvTog(k){const V=_mrcV().vw;V.show[k]=V.show[k]?0:1;_mrvDo();}
function _mrvReset(){_mrcV().vw=_mrvDef();S._mrvSel='';_mrvDo();}
async function _mrvSave(){
  const name=String(await promptDialog({title:t('mrvSave'),body:t('mrvName'),placeholder:t('mrvName'),confirmLabel:t('saveBtn')})||'').trim().slice(0,40);if(!name)return;
  const W=_mrcV(),list=(_mrvStore().list||[]).filter(v=>v&&v.name!==name),f={};MRV_F.forEach(k=>{f[k]=W[k];});
  list.push({name,vw:JSON.parse(JSON.stringify(W.vw)),f});_mrvKeep(list.slice(-30));S._mrvSel=name;toast(t('mrvSavedT').replace('{0}',name),'success');if(S._mrvOn)_mrvPaint();
}
function _mrvUse(name){
  const v=(_mrvStore().list||[]).find(x=>x&&x.name===name);S._mrvSel=v?name:'';if(!v){_mrvPaint();return;}
  const W=_mrcV();W.vw=_mrvNorm(v.vw);MRV_F.forEach(k=>{if(v.f&&v.f[k]!=null)W[k]=String(v.f[k]);});_mrvDo();
}
function _mrvDel(){const n=S._mrvSel;if(!n)return;_mrvKeep((_mrvStore().list||[]).filter(v=>v&&v.name!==n));S._mrvSel='';_mrvPaint();}
function _mrvPaint(){
  if(!S._mrvOn)return;
  const m=document.getElementById('print-opts-modal'),V=_mrcV().vw,L=_mrvStore().list||[],sv=S._mrvSel||'';
  const fld=(l,h)=>`<label class="rpt-fld">${esc(l)}${h}</label>`;
  const sel=(k,l,A,h)=>fld(l,`<select class="filter-select rpt-w100" aria-label="${esc(l)}" data-on-change="${h||_on('_mrvSet',k,_P('value'))}">${A.map(([v,x])=>`<option value="${esc(String(v))}"${String(k?V[k]:sv)===String(v)?' selected':''}>${esc(x)}</option>`).join('')}</select>`);
  const btn=(on,h,l)=>`<button type="button" class="btn-sm ${on?'btn-primary':'btn-secondary'}" aria-pressed="${!!on}" data-on-click="${h}">${esc(l)}</button>`;
  const lbl={phone:'wsLblPhone',total:'mrcTotal',tier:'mrcTier',pickup:'mrcPickup',lines:'mrbLines',proof:'mrcProofT',reply:'mrcReplyL',by:'mrbDecBy'};
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_mrvBd',_EV,_EL)}">
    <div class="modal-box rpt-w640 mrv-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-mrv">
      <div class="modal-title" id="dlgt-mrv">${esc(t('mrvTitle'))}</div>
      <div class="rpt-gridf8">${sel('',t('mrvSaved'),[['',t('mrvPick')],...L.map(v=>[v.name,v.name])],_on('_mrvUse',_P('value')))}</div>
      <div class="rr-presets"><button type="button" class="btn-sm btn-secondary mrv-save" data-on-click="${_on('_mrvSave')}">${esc(t('mrvSave'))}</button>${sv?`<button type="button" class="btn-sm btn-muted mrv-del" data-on-click="${_on('_mrvDel')}">${esc(t('mrvDel'))}</button>`:''}</div>
      <div class="rpt-lbl4">${esc(t('mrvShow'))}</div>
      <div class="rpt-gridf2">${MRV_SHOW.map(k=>`<button type="button" class="rpt-row-b" data-rep="show:${k}" aria-pressed="${!!V.show[k]}" data-on-click="${_on('_mrvTog',k)}">${_artIcon(V.show[k]?'boxOn':'boxOff',15)}<span>${esc(t(lbl[k]))}</span></button>`).join('')}</div>
      <div class="rpt-lbl4">${esc(t('mrvCards'))}</div>
      <div class="rr-presets">${btn(!V.compact,_on('_mrvSet','compact',0),t('mrvFull'))}${btn(V.compact,_on('_mrvSet','compact',1),t('mrvCompact'))}</div>
      <div class="rpt-gridf8">${sel('sort',t('acrSortLabel'),[['new',t('mrbSNew')],['old',t('mrbSOld')],['total',t('mrbSHi')],['name',t('vrbSortName')],['place',t('mrcPickup')]])}
        ${sel('group',t('vrbGroup'),[['none',t('vrbGNone')],['status',t('colStatus')],['place',t('mrcPickup')],['item',t('mrcItem')],['tier',t('mrcTier')],['day',t('dateLabel')]])}
        ${sel('ps',t('mrvPage'),[20,40,80,200].map(n=>[n,String(n)]))}</div>
      <div class="rpt-acts"><div class="rpt-pair"><button class="btn-secondary rpt-flex1" data-on-click="${_on('_mrvReset')}">${esc(t('mrvReset'))}</button><button class="btn-secondary rpt-flex1" data-on-click="${_on('_mrvClose')}">${t('closeBtn')}</button></div></div>
    </div>
  </div>`;
}
function _mrcReplyIn(id,el){_mrcV().reply[id]=el.value;}
function _mrcAskOff(id){delete _mrcV().ask[id];renderMerch();}
// Each answer asks a second tap (the row says what the tap will do); a reject's note is typed in between.
async function _mrcDecide(id,act){
  const x=_mrcGet(id),W=_mrcV();if(!x||S._mrcWr)return;
  if(!_editOk('merch')){_roRefusal();return;}
  if(W.ask[id]!==act){W.ask[id]=act;renderMerch();if(act==='reject'){const i=document.getElementById('mrc-reply-'+id);if(i)try{i.focus();}catch(_){}}return;}
  const reply=act==='reject'?String(W.reply[id]||'').trim().slice(0,140):null;
  S._mrcWr=true;renderMerch();
  let r;try{r=await sb.rpc('staff_merch_decide',{p_id:Number(id),p_action:act,p_reply:reply||null});}catch(e){r={error:e};}
  S._mrcWr=false;
  if(r&&r.error){_writeErr(r,'merch order '+act);renderMerch();return;} // not answered: the typed note and the second tap stay (full review 2026-12-22)
  delete W.ask[id];delete W.reply[id];
  const d=r&&r.data;
  if(!d||!d.ok){toast(t(d&&d.error==='state'?'mrcStateErr':'mrcGone'),'error');_mrcLoad(true);return;}
  const now=new Date().toISOString();
  if(act==='handed')Object.assign(x,{status:'handed',handed_at:now,handed_by:d.by||''});
  else Object.assign(x,{status:d.status||(act==='approve'?'approved':'rejected'),decided_at:now,decided_by:d.by||'',reply:act==='reject'?reply||null:x.reply});
  _mrcCounted();
  const msg=_lgw(()=>t(act==='approve'?'mrcDoneApprove':act==='handed'?'mrcDoneHanded':'mrcDoneReject').replace('{0}',x.ref));
  logAction(msg,{k:'merch',e:'merch_orders',id:String(x.id)});toast(msg,'success');
  if(act==='reject')S._mrcCfg=null; // the stock came back
  renderMerch();
}
// A proof, read when staff open it: a picture shown here, a PDF opened in a tab of its own (the badge requests' way).
function _mrcPfUrl(u){if(S._mrcPfU)try{URL.revokeObjectURL(S._mrcPfU);}catch(_){}S._mrcPfU=u||null;}
function _mrcPfClose(){S._mrcPfTok=(S._mrcPfTok||0)+1;_mrcPfUrl(null);closeConfirm();}
function _on_mrcPf(event,el){if(event.target===el)_mrcPfClose();}
async function _mrcProof(id){
  const x=_mrcGet(id),m=document.getElementById('confirm-modal');if(!x||!m)return;
  const tok=S._mrcPfTok=(S._mrcPfTok||0)+1;
  const paint=inner=>{m.style.display='block';m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_mrcPf',_EV,_EL)}"><div class="confirm-box vt-rc-box mrc-pf" role="dialog" aria-modal="true" aria-labelledby="mrc-pf-title">
    <div class="cmy-rej-head"><div class="cmy-minw0"><div id="mrc-pf-title" class="chrome-dt">${esc(t('mrcProofT'))}</div><div class="vl-st-sub"><bdi dir="ltr">${esc(x.ref)}</bdi> · <bdi>${esc(x.name||'')}</bdi> · ${_money(x.total)}</div></div>
      <button type="button" data-on-click="${_on('_mrcPfClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-x x-close">&times;</button></div>${inner}</div></div>`;};
  _mrcPfUrl(null);
  paint(_ldg());
  let r;try{r=await sb.rpc('staff_merch_proof',{p_id:Number(id)});}catch(e){r={error:e};}
  if(S._mrcPfTok!==tok||!m.querySelector('.mrc-pf'))return;
  if(!r||r.error){paint(`<div class="vt-rc-wait">${esc(t('errConnection'))}</div>`);return;}
  const u=String((r.data&&r.data.proof)||''),nm=String((r.data&&r.data.proof_name)||'').replace(/[\\/:*?"<>|]+/g,'_')||x.ref;
  if(/^data:image\/(jpeg|png|webp);base64,/.test(u)){paint(`<img class="vt-rc-img" src="${esc(u)}" alt="${esc(t('mrcProofT'))}"><div class="vt-rc-act"><a class="btn-secondary" href="${esc(u)}" download="${esc(nm)}">${esc(t('mrcSave'))}</a></div><div data-dmo-tw="merch" data-id="${esc(id)}"></div>`);_dmoTwins('merch',id);return;}
  let href='';
  if(/^data:application\/pdf;base64,/.test(u))try{const s=atob(u.slice(u.indexOf(',')+1)),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);href=URL.createObjectURL(new Blob([a],{type:'application/pdf'}));}catch(_){}
  if(!href){paint(`<div class="vt-rc-wait">${esc(t('mrcProofGone'))}</div>`);return;}
  _mrcPfUrl(href);
  paint(`<div class="bdr-pf-doc">${_cuIc('doc',40)}<bdi>${esc(nm)}</bdi></div><div class="vt-rc-act"><a class="btn-primary" href="${esc(href)}" target="_blank" rel="noopener">${esc(t('mrcOpenPdf'))}</a><a class="btn-secondary" href="${esc(href)}" download="${esc(/\.pdf$/i.test(nm)?nm:nm+'.pdf')}">${esc(t('mrcSave'))}</a></div><div data-dmo-tw="merch" data-id="${esc(id)}"></div>`);
  _dmoTwins('merch',id);
}
// ── Merch, the Page tab: the riders' page as staff set it (the user, 2026-12-03: "include customizationn as much as
// possible ... in the merch page too"; migration 20261203120000) ─────────────────────────────────────────────────────
// merch_settings.look and merch_items.look (shape: AGENTS.md "Merch page look"), read and written straight through the
// tables' RLS (_staff_mod('merch', true)), with each item's three prices, On sale and order. The draft S._mlkD holds every
// edit; Save writes only the rows and fields that changed (blank words, empty maps and pictures off the allow-list dropped);
// Reset puts a word back to the built-in one; the home card above repaints as staff type (_mchCardHtml with the draft), and
// Preview page opens the rider page (rider-merch.js) with the unsaved look. Read-only without the section's edit right.
// Names _mlk*, keys mlk*, classes .mlk-*.
const MLK_TX=[['title','mlkTxTitle',0],['intro','mlkTxIntro',1],['card_title','mlkTxCardT',0],['card_text','mlkTxCardP',1],['badge','mlkTxBadge',0],['popup_title','mlkTxPopT',0],['popup_text','mlkTxPopP',1],['returns','mlkTxReturns',1],['collect_note','mlkTxCollect',1]];
const MLK_SHOW=[['home_card','mlkShHome'],['popup','mlkShPop'],['size_chart','mlkShChart'],['returns','mlkShRet'],['vat','mlkShVat'],['seller','mlkShSeller']];
const MLK_ACC={green:'mlkAccGreen',black:'mlkAccBlack',orange:'mlkAccOrange',blue:'mlkAccBlue',red:'mlkAccRed',purple:'mlkAccPurple'};
// the pictures riders may see: the photos bucket's public files, or micromobility.sa / experiences.micromobility.sa
const MLK_IMG=/^https:\/\/([a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/photos\/[^\s"'<>]+|(experiences\.)?micromobility\.sa\/[^\s"'<>]*)$/;
function _mlkImgOk(u){return typeof u==='string'&&u.length<=600&&MLK_IMG.test(u);}
function _mlkObj(o){return o&&typeof o==='object'&&!Array.isArray(o)?o:{};}
function _mlkCp(o){return JSON.parse(JSON.stringify(_mlkObj(o)));}
// fresh: after a save, the draft is the saved page. Otherwise what was typed and not saved is laid over the fresh copy.
async function _mlkLoad(force,fresh){
  if(!sb||S._mlkBusy||(S._mlk&&!force))return;
  S._mlkBusy=true;
  let a,b,c;try{[a,b,c]=await Promise.all([sb.from('merch_items').select('*').order('sort').order('id'),sb.from('merch_settings').select('*').eq('id',1).maybeSingle(),sb.from('merch_stock').select('item_id,color')]);}catch(e){a=b=c={error:e};}
  S._mlkBusy=false;
  if(a&&!a.error&&Array.isArray(a.data)&&b&&!b.error){
    const has=(i,x)=>((c&&c.data)||[]).some(r=>r.item_id===i&&r.color===x);
    const L0=S._mlk,D0=fresh?null:S._mlkD;
    S._mlk={items:a.data,look:_mlkObj(b.data&&b.data.look),at:(b.data&&b.data.updated_at)||null,cols:Object.fromEntries(a.data.map(i=>[i.id,MRC_COLORS.filter(x=>has(i.id,x))]))};
    S._mlkErr=false;_mlkDiscard(true);
    if(L0&&D0)_mlkKeep(L0,D0);
  }else S._mlkErr=true;
  _mrcPaint();
}
function _mlkDiscard(quiet){
  const L=S._mlk;if(!L)return;
  S._mlkD={look:_mlkCp(L.look),items:Object.fromEntries(L.items.map(i=>[i.id,{look:_mlkCp(i.look),price_full:i.price_full,price_member:i.price_member,price_event:i.price_event,active:i.active,sort:i.sort}]))};
  if(!quiet)renderMerch();
}
// A fresh read under an unsaved draft: each part of the page and of an item that staff changed stays as typed, the rest
// is the fresh copy (full review 2026-12-22: a tab tap or a refused save threw the whole draft away).
function _mlkKeep(L0,D0){
  const D=S._mlkD,same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const lay=(to,d,o)=>{new Set([...Object.keys(d),...Object.keys(o)]).forEach(k=>{if(same(d[k],o[k]))return;if(d[k]===undefined)delete to[k];else to[k]=d[k];});};
  lay(D.look,_mlkObj(D0.look),_mlkObj(L0.look));
  L0.items.forEach(i=>{const d=(D0.items||{})[i.id],n=D.items[i.id];if(!d||!n)return;lay(n.look,_mlkObj(d.look),_mlkObj(i.look));['price_full','price_member','price_event','active','sort'].forEach(k=>{if(String(d[k])!==String(i[k]))n[k]=d[k];});});
}
// A word's languages in the draft: s.<key> (the page), p.<place> (a collection place), i.<item>.<name|desc|badge>,
// c.<item>.<colour>.
function _mlkMap(p,mk){
  const D=S._mlkD,[k,a,b]=p.split('.'),L=k==='s'||k==='p'?D.look:D.items[a].look;
  const o=k==='s'?(L.text=_mlkObj(L.text)):k==='p'?(L.pickup_text=_mlkObj(L.pickup_text)):k==='i'?(L.text=_mlkObj(L.text)):(L.colors=_mlkObj(L.colors));
  const key=k==='s'||k==='p'?a:b;
  if(mk&&!(o[key]&&typeof o[key]==='object'&&!Array.isArray(o[key])))o[key]={};
  return _mlkObj(o[key]);
}
function _mlkTxIn(p,lg,el){_mlkMap(p,true)[lg]=String(el.value||'').slice(0,1000);_mlkPrevPaint();}
function _mlkTxReset(p){const m=_mlkMap(p,true);Object.keys(m).forEach(k=>delete m[k]);renderMerch();}
function _mlkTxHtml(p,lbl,long,ro){
  const m=_mlkMap(p),off=ro?' disabled':'',id='mlk-'+p.replace(/\./g,'-');
  const inp=lg=>{const L=_langOf(lg),v=esc(String(m[lg]||'')),a=`id="${id}-${lg}" dir="${L.rtl?'rtl':'auto'}" lang="${lg}" maxlength="1000"${off} data-on-input="${_on('_mlkTxIn',p,lg,_EL)}"`,al=esc(lbl+' · '+L.label);
    return`<div class="mlk-ln"><span class="mlk-lg">${esc(L.short)}</span>${long?`<textarea rows="2" aria-label="${al}" ${a}>${v}</textarea>`:`<input type="text" aria-label="${al}" ${a} value="${v}">`}</div>`;};
  const more=LANGS_ST.filter(L=>L.code!=='en'&&L.code!=='ar');
  return`<div class="mlk-tx" data-mlk="${esc(p)}"><div class="mlk-tx-h"><b>${esc(lbl)}</b>${ro?'':`<button type="button" class="btn-sm btn-secondary mlk-reset" data-on-click="${_on('_mlkTxReset',p)}">${esc(t('mlkReset'))}</button>`}</div>
    ${inp('en')}${inp('ar')}<details class="mlk-more"${more.some(L=>m[L.code])?' open':''}><summary>${esc(t('mlkMoreLangs'))}</summary>${more.map(L=>inp(L.code)).join('')}</details></div>`;
}
function _mlkShowIn(k,el){const L=S._mlkD.look,s=(L.show=_mlkObj(L.show));if(el.checked)delete s[k];else s[k]=false;_mlkPrevPaint();}
function _mlkPkIn(k,el){const L=S._mlkD.look,s=(L.pickups=_mlkObj(L.pickups));if(el.checked)delete s[k];else s[k]=false;}
function _mlkAcc(a){const L=S._mlkD.look;if(a&&MLK_ACC[a])L.accent=a;else delete L.accent;renderMerch();}
function _mlkItIn(id,k,el){S._mlkD.items[id][k]=el.value;}
function _mlkItAct(id,el){S._mlkD.items[id].active=!!el.checked;}
// Pictures: 'hero' (one) or ph.<item>.<colour> (a list, eight at most, in the order riders see them).
function _mlkPh(k){if(k==='hero'){const u=S._mlkD.look.hero;return u?[u]:[];}const[,id,c]=k.split('.'),L=S._mlkD.items[id].look,P=(L.photos=_mlkObj(L.photos));if(!Array.isArray(P[c]))P[c]=[];return P[c];}
function _mlkImgAdd(k,u){
  if(!_mlkImgOk(u)){toast(t('mlkUrlBad'),'error');return;}
  if(k==='hero')S._mlkD.look.hero=u;else{const a=_mlkPh(k);if(a.length>=8){toast(t('mlkPhMax'),'error');return;}a.push(u);}
  renderMerch();
}
function _mlkUrlAdd(k){const el=document.getElementById('mlk-url-'+k.replace(/\./g,'-')),u=String((el&&el.value)||'').trim();if(u)_mlkImgAdd(k,u);}
function _mlkImgRm(k,n){if(k==='hero')delete S._mlkD.look.hero;else _mlkPh(k).splice(n,1);renderMerch();}
function _mlkImgMv(k,n,d){const a=_mlkPh(k),m=n+d;if(m<0||m>=a.length)return;[a[n],a[m]]=[a[m],a[n]];renderMerch();}
function _mlkPick(k){
  const inp=document.createElement('input');inp.type='file';inp.accept='image/jpeg,image/png,image/webp,image/avif';
  inp.onchange=()=>{const f=inp.files&&inp.files[0];if(f)_mlkUpload(f,k);};
  inp.click();
}
// The photos bucket's p/ folder, as the bike photos and the Petromin invitation (_pmInvUpload): any staffer may add there.
async function _mlkUpload(file,k){
  if(!_editOk('merch')){_roRefusal();return;}
  if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)){toast(t('webEdUploadType'),'error');return;}
  S._mlkUp=k;renderMerch();
  let u='';
  try{
    const{blob,type,ext,bmp}=await _webShrink(file);
    try{bmp&&bmp.close();}catch(_){}
    if(!blob||blob.size>5*1024*1024){toast(t('webEdUploadBig'),'error');return;}
    const path='p/merch-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
    const{error}=await sb.storage.from('photos').upload(path,blob,{contentType:type,upsert:false,cacheControl:'31536000'});
    if(error)throw error;
    u=sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
  }catch(e){toast(t('webEdUploadErr'),'error');try{_logError('merch page upload: '+((e&&e.message)||e),'merch',true);}catch(_){}}
  finally{S._mlkUp=null;if(u)_mlkImgAdd(k,u);else renderMerch();}
}
function _mlkImgsHtml(k,ro){
  const a=_mlkPh(k),one=k==='hero',id=k.replace(/\./g,'-'),off=ro||S._mlkUp?' disabled':'';
  const li=a.map((u,n)=>`<li class="mlk-ph">${_mlkImgOk(u)?`<img src="${esc(u)}" alt="" loading="lazy" decoding="async">`:''}${ro?'':`<span class="mlk-ph-act">${one?'':`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('mlkUp'))}"${n?'':' disabled'} data-on-click="${_on('_mlkImgMv',k,n,-1)}">&uarr;</button><button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('mlkDown'))}"${n<a.length-1?'':' disabled'} data-on-click="${_on('_mlkImgMv',k,n,1)}">&darr;</button>`}<button type="button" class="btn-sm btn-secondary mlk-ph-rm" aria-label="${esc(t('mlkRemove'))}" data-on-click="${_on('_mlkImgRm',k,n)}">&times;</button></span>`}</li>`).join('');
  return`<div class="mlk-imgs" data-mlk="${esc(k)}">${a.length?`<ul class="mlk-phs">${li}</ul>`:''}${ro?'':`<div class="mlk-add"><button type="button" class="btn-sm btn-secondary mlk-up"${off} data-on-click="${_on('_mlkPick',k)}">${esc(t(S._mlkUp===k?'mlkUploading':'mlkUpload'))}</button>
    <input type="url" id="mlk-url-${id}" dir="ltr" inputmode="url" placeholder="${esc(t('mlkUrlPh'))}" aria-label="${esc(t('mlkUrlPh'))}"><button type="button" class="btn-sm btn-secondary mlk-url-add" data-on-click="${_on('_mlkUrlAdd',k)}">${esc(t('mlkAdd'))}</button></div>`}</div>`;
}
function _mlkPrevHtml(){return _mchCardHtml(S._mlkD.look,'_mlkPreview');}
function _mlkPrevPaint(){const h=document.getElementById('mlk-prev');if(h&&S._mlkD)h.innerHTML=_mlkPrevHtml();}
function _mlkPreview(){const D=S._mlkD;if(D)_mchOpen({look:_mlkClean(D.look),items:Object.fromEntries(Object.entries(D.items).map(([k,v])=>[k,_mlkClean(v.look)]))});}
// What is saved: blank words, empty maps and lists, and pictures off the allow-list dropped.
function _mlkClean(o){
  if(Array.isArray(o))return o.filter(_mlkImgOk);
  const r={};
  for(const[k,v]of Object.entries(_mlkObj(o))){
    let x=v;
    if(typeof x==='string'){x=x.trim();if(!x||(k==='hero'&&!_mlkImgOk(x)))continue;}
    else if(x&&typeof x==='object'){x=_mlkClean(x);if(!Object.keys(x).length)continue;}
    else if(typeof x!=='boolean')continue;
    r[k]=x;
  }
  return r;
}
async function _mlkSave(){
  if(!_editOk('merch')){_roRefusal();return;}
  const L=S._mlk,D=S._mlkD;if(S._mrcWr||!L||!D)return;
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),look=_mlkClean(D.look),ups=[];
  if(_jsonbLen(look)>29000){toast(t('mlkBig'),'error');return;}
  if(!same(look,_mlkClean(L.look)))ups.push(['merch_settings',1,{look,updated_at:new Date().toISOString()}]);
  for(const i of L.items){
    const d=D.items[i.id],up={},lk=_mlkClean(d.look);
    if(!same(lk,_mlkClean(i.look))){if(_jsonbLen(lk)>7800){toast(t('mlkBig'),'error');return;}up.look=lk;}
    for(const k of['price_full','price_member','price_event']){const v=_asciiDigits(String(d[k]??'')).trim();if(!/^\d{1,6}(\.\d{1,2})?$/.test(v)){toast(t('mlkPriceBad'),'error');return;}if(Number(v)!==Number(i[k]))up[k]=Number(v);}
    const so=_asciiDigits(String(d.sort??'')).trim();if(!/^-?\d{1,4}$/.test(so)){toast(t('mlkSortBad'),'error');return;}
    if(Number(so)!==Number(i.sort))up.sort=Number(so);
    if(!!d.active!==!!i.active)up.active=!!d.active;
    if(Object.keys(up).length)ups.push(['merch_items',i.id,up]);
  }
  if(!ups.length){toast(t('mrcNoChange'),'info');return;}
  S._mrcWr=true;renderMerch();let bad=false,none='';
  // The page's row and each item's are written over the updated_at they were read with (as Surveys; an item carries one
  // since 20261225200200): a peer's save meanwhile writes nothing here. A write that reached no row is a refusal, never
  // Saved (full review 2026-12-22).
  const at=(X,tb,id)=>tb==='merch_settings'?X.at:(X.items.find(i=>i.id===id)||{}).updated_at;
  try{for(const[tb,id,up]of ups){let q=sb.from(tb).update(up).eq('id',id);const was=at(L,tb,id);if(was)q=q.eq('updated_at',was);const w=await q.select('id');if(_writeErr(w,'merch page')){bad=true;break;}if(!w.data||!w.data.length){bad=true;none=[tb,id];break;}}}
  finally{S._mrcWr=false;}
  // refused part way: read again with the draft kept (_mlkKeep), so a retry sends only what is still unsaved
  if(bad){await _mlkLoad(true);if(none){if(S._mlk&&at(L,...none)&&at(S._mlk,...none)!==at(L,...none))toast(t('mlkPeer'),'error');else _roRefusal();}return;}
  const msg=_lgw(()=>t('mlkSaved'));logAction(msg,{k:'merch',e:'merch_page'});toast(msg,'success');
  await _mlkLoad(true,true);
}
// The size the database checks: octet_length(jsonb::text), UTF-8 bytes with a space after every key and every comma
// (full review 2026-12-22: counted in characters, a long Arabic or Hindi text passed here and was refused there).
function _jsonbLen(v){let n=0;(function w(x){if(x&&typeof x==='object'){const K=Array.isArray(x)?x:Object.values(x);n+=(Array.isArray(x)?0:K.length)+Math.max(0,K.length-1);K.forEach(w);}})(v);return new TextEncoder().encode(JSON.stringify(v)||'').length+n;}
function _mlkBody(){
  if(!S._mlk||!S._mlkD){if(!S._mlkErr)_mlkLoad();return S._mlkErr?_loadErr(esc(t('mrcLoadErr')),_on('_mlkLoad',true)):skeletonList();}
  const L=S._mlk,D=S._mlkD,ro=!_editOk('merch'),off=ro?' disabled':'',lk=D.look,sh=_mlkObj(lk.show),pks=_mlkObj(lk.pickups),acc=lk.accent||'';
  const sw=(id,on,lbl,fn,k)=>`<label class="vm-switch mlk-sw"><input type="checkbox" class="web-toggle" role="switch" id="${id}"${on?' checked':''}${off} data-on-change="${_on(fn,k,_EL)}"><span>${esc(lbl)}</span></label>`;
  const sws=`<div class="mlk-acc" role="group" aria-label="${esc(t('mlkAccT'))}">${['',...Object.keys(MLK_ACC)].map(a=>`<button type="button" class="mlk-swc${acc===a?' on':''}${a?' mch-acc-'+a:''}" aria-pressed="${acc===a}" aria-label="${esc(t(a?MLK_ACC[a]:'mlkAccNone'))}" data-acc="${a}"${off} data-on-click="${_on('_mlkAcc',a)}">${a?'':esc(t('mlkAccNone'))}</button>`).join('')}</div>`;
  const pk=['ktri','branch','jcc','saturday'].map(k=>`<div class="mlk-pk">${sw('mlk-pk-'+k,pks[k]!==false,t(MRC_PK[k]),'_mlkPkIn',k)}${_mlkTxHtml('p.'+k,t('mlkPkLbl'),0,ro)}</div>`).join('');
  const items=L.items.map(i=>{
    const d=D.items[i.id],nm=MRC_ITEMS.includes(i.id)?_mrcItemName(i.id):i.name;
    const num=(k,lbl,st)=>`<div class="form-group"><label for="mlk-${i.id}-${k}">${esc(t(lbl))}</label><input id="mlk-${i.id}-${k}" type="text" inputmode="${st}" dir="ltr" value="${esc(String(d[k]??''))}"${off} data-on-input="${_on('_mlkItIn',i.id,k,_EL)}"></div>`;
    return`<section class="mlk-item" data-item="${esc(i.id)}"><h4 class="mrc-h3">${esc(nm)}</h4>
      ${sw('mlk-'+i.id+'-active',!!d.active,t('mlkActive'),'_mlkItAct',i.id)}
      <div class="mrc-grid2">${num('price_full','mlkPFull','decimal')}${num('price_member','mlkPMember','decimal')}${num('price_event','mlkPEvent','decimal')}${num('sort','mlkSort','numeric')}</div>
      ${_mlkTxHtml('i.'+i.id+'.name',t('mlkName'),0,ro)}${_mlkTxHtml('i.'+i.id+'.desc',t('mlkDesc'),1,ro)}${_mlkTxHtml('i.'+i.id+'.badge',t('mlkBadge'),0,ro)}
      ${(L.cols[i.id]||[]).map(c=>`<div class="mlk-col"><h5 class="mlk-h5">${esc(t(c==='white'?'mrcWhite':'mrcBlack'))}</h5>${_mlkTxHtml('c.'+i.id+'.'+c,t('mlkColLbl'),0,ro)}<b class="mlk-sub">${esc(t('mlkPhotos'))}</b>${_mlkImgsHtml('ph.'+i.id+'.'+c,ro)}</div>`).join('')}
    </section>`;
  }).join('');
  return`<div class="mlk-top"><div id="mlk-prev" class="mlk-prev">${_mlkPrevHtml()}</div><button type="button" class="btn-secondary mlk-pv" data-on-click="${_on('_mlkPreview')}">${esc(t('mlkPreview'))}</button></div>
    <h3 class="mrc-h3">${esc(t('mlkShowT'))}</h3><div class="mlk-sws">${MLK_SHOW.map(([k,l])=>sw('mlk-sh-'+k,sh[k]!==false,t(l),'_mlkShowIn',k)).join('')}</div>
    <h3 class="mrc-h3">${esc(t('mlkAccT'))}</h3>${sws}
    <h3 class="mrc-h3">${esc(t('mlkHeroT'))}</h3>${_mlkImgsHtml('hero',ro)}
    <h3 class="mrc-h3">${esc(t('mlkTextT'))}</h3>${MLK_TX.map(([k,l,g])=>_mlkTxHtml('s.'+k,t(l),g,ro)).join('')}
    <h3 class="mrc-h3">${esc(t('mlkPkT'))}</h3>${pk}
    <h3 class="mrc-h3">${esc(t('mlkItemsT'))}</h3>${items}
    ${ro?'':`<div class="ca-actions mlk-act"><button type="button" class="btn-secondary mlk-discard"${S._mrcWr?' disabled':''} data-on-click="${_on('_mlkDiscard')}">${esc(t('mlkDiscard'))}</button><button type="button" class="btn-primary mlk-save"${S._mrcWr?' disabled':''} data-on-click="${_on('_mlkSave')}">${esc(t('mrcSave'))}</button></div>`}`;
}
// Stock and Settings: the tables read under the section's right (RLS _staff_mod('merch')).
async function _mrcCfgLoad(force){
  if(!sb||S._mrcCfgBusy||(S._mrcCfg&&!force))return;
  S._mrcCfgBusy=true;
  let a,b;try{[a,b]=await Promise.all([sb.from('merch_stock').select('item_id,color,size,qty'),sb.from('merch_settings').select('*').eq('id',1).maybeSingle()]);}catch(e){a=b={error:e};}
  S._mrcCfgBusy=false;
  if(a&&!a.error&&Array.isArray(a.data)&&b&&!b.error){
    // typed and not saved stays over the fresh copy: a count whose row did not move, a setting that still differs (full review 2026-12-22)
    const D0=S._mrcDraft||{},E0=S._mrcSetD,was={};Object.keys(D0).forEach(k=>{const[i,c,z]=k.split('|');was[k]=_mrcQtyOf(i,c,z);});
    S._mrcCfg={stock:a.data,set:b.data||{}};S._mrcCfgErr=false;
    const N={};Object.keys(D0).forEach(k=>{const[i,c,z]=k.split('|');if(_mrcQtyOf(i,c,z)===was[k]&&String(D0[k]).trim()!==String(was[k]))N[k]=D0[k];});S._mrcDraft=N;
    let E=null;if(E0)Object.keys(E0).forEach(k=>{if(!_mrcSame(E0[k],S._mrcCfg.set[k]))(E=E||{})[k]=E0[k];});S._mrcSetD=E;
  }
  else S._mrcCfgErr=true;
  _mrcPaint();
}
function _mrcQtyOf(i,c,z){const r=((S._mrcCfg&&S._mrcCfg.stock)||[]).find(x=>x.item_id===i&&x.color===c&&x.size===z);return r?Number(r.qty)||0:0;}
function _mrcQtyIn(k,el){(S._mrcDraft=S._mrcDraft||{})[k]=el.value;}
function _mrcStockHtml(){
  const ro=!_editOk('merch'),D=S._mrcDraft||{};
  const W=_mrcRows();
  const tbl=W.rows.map(({i,c,sizes})=>`<tr><th scope="row">${esc(_mrcItemName(i))} · ${esc(t(c==='white'?'mrcWhite':'mrcBlack'))}</th>${W.sizes.map(z=>{if(!sizes.includes(z))return'<td></td>';const k=`${i}|${c}|${z}`,v=D[k]!=null?D[k]:_mrcQtyOf(i,c,z);return`<td><input type="text" data-num class="mrc-qty" min="0" max="9999" step="1" inputmode="numeric" aria-label="${esc(_mrcItemName(i)+' '+t(c==='white'?'mrcWhite':'mrcBlack')+' '+z)}" value="${esc(String(v))}"${ro?' disabled':''} data-on-input="${_on('_mrcQtyIn',k,_EL)}"></td>`;}).join('')}</tr>`).join('');
  return`<p class="am-meta">${esc(t('mrcStockSub'))}</p>
    <div class="mrc-tblwrap"><table class="mrc-stock"><thead><tr><th scope="col"></th>${W.sizes.map(z=>`<th scope="col" dir="ltr">${z}</th>`).join('')}</tr></thead><tbody>${tbl}</tbody></table></div>
    ${ro?'':`<div class="ca-actions"><button type="button" class="btn-primary mrc-stock-save"${S._mrcWr?' disabled':''} data-on-click="${_on('_mrcStockSave')}">${esc(t('mrcSave'))}</button></div>`}`;
}
// Only the counts that changed, each written over the count staff saw: an order taken since then leaves the row as it is,
// and the counts are read again with a word that says so.
async function _mrcStockSave(){
  if(!_editOk('merch')){_roRefusal();return;}
  if(S._mrcWr||!S._mrcCfg)return;
  const D=S._mrcDraft||{},ch=[];
  for(const k of Object.keys(D)){const[i,c,z]=k.split('|'),v=String(D[k]).trim();if(!/^\d{1,4}$/.test(v)){toast(t('mrcQtyBad'),'error');return;}const n=Number(v),old=_mrcQtyOf(i,c,z);if(n!==old)ch.push({i,c,z,n,old});}
  if(!ch.length){toast(t('mrcNoChange'),'info');return;}
  S._mrcWr=true;let moved=0,failed=false;
  try{
    for(const x of ch){
      const w=await sb.from('merch_stock').update({qty:x.n}).eq('item_id',x.i).eq('color',x.c).eq('size',x.z).eq('qty',x.old).select('qty');
      if(_writeErr(w,'merch stock')){failed=true;break;}
      if(!w.data||!w.data.length)moved++;
    }
  }finally{S._mrcWr=false;}
  // a write that failed part way: the counts already written are read again, so a retry sends only the rest (bug hunt 2026-12-09)
  if(failed){const D0=S._mrcDraft||{};await _mrcCfgLoad(true);if(S._mrcCfg){const N={};Object.keys(D0).forEach(k=>{const[i,c,z]=k.split('|');if(Number(String(D0[k]).trim())!==_mrcQtyOf(i,c,z))N[k]=D0[k];});S._mrcDraft=N;_mrcPaint();}return;}
  const msg=_lgw(()=>t('mrcStockSaved').replace('{0}',ch.length-moved));
  logAction(msg,{k:'merch',e:'merch_stock'});toast(moved?t('mrcStockMoved'):msg,moved?'error':'success');
  S._mrcDraft={};await _mrcCfgLoad(true);
}
function _mrcSetIn(k,el){const d=S._mrcSetD||(S._mrcSetD={});d[k]=el.type==='checkbox'?!!el.checked:el.value;}
function _mrcSettingsHtml(){
  const ro=!_editOk('merch'),s=(S._mrcCfg&&S._mrcCfg.set)||{},d=S._mrcSetD||{},v=k=>d[k]!=null?d[k]:s[k]!=null?s[k]:'',off=ro?' disabled':'';
  const fld=(k,lbl,attrs)=>`<div class="form-group"><label for="mrc-s-${k}">${esc(t(lbl))}</label><input id="mrc-s-${k}" type="text"${attrs||''} value="${esc(String(v(k)))}"${off} data-on-input="${_on('_mrcSetIn',k,_EL)}"></div>`;
  const ch=d.size_chart||s.size_chart||{};
  const W=_mrcRows(),cs=W.sizes;
  const chart=MRC_ITEMS.filter(i=>_mrcItemSizes(i).length).map(i=>{const own=_mrcItemSizes(i);return`<tr><th scope="row">${esc(_mrcItemName(i))}</th>${cs.map(z=>!own.includes(z)?'<td></td>':`<td><input type="text" maxlength="60" dir="auto" aria-label="${esc(_mrcItemName(i)+' '+z)}" value="${esc(String((ch[i]||{})[z]||''))}"${off} data-on-input="${_on('_mrcChartIn',i,z,_EL)}"></td>`).join('')}</tr>`;}).join('');
  const open=d.open!=null?!!d.open:!!s.open;
  return`<div class="form-group"><label class="vm-switch"><input type="checkbox" class="web-toggle" role="switch" id="mrc-s-open"${open?' checked':''}${off} data-on-change="${_on('_mrcSetIn','open',_EL)}"><span><b>${esc(t('mrcOpenL'))}</b><span class="am-meta vm-block">${esc(t('mrcOpenHint'))}</span></span></label></div>
    <div class="mrc-grid2">${fld('bank_name','mrcBankName',' maxlength="80"')}${fld('bank_name_ar','mrcBankNameAr',' maxlength="80" dir="rtl"')}${fld('beneficiary','mrcBenef',' maxlength="120"')}${fld('beneficiary_ar','mrcBenefAr',' maxlength="120" dir="rtl"')}${fld('iban','mrcIban',' maxlength="34" dir="ltr" autocapitalize="characters"')}${fld('account_no','mrcAcct',' maxlength="30" dir="ltr" inputmode="numeric"')}${fld('vat_no','mrcVat',' maxlength="30" dir="ltr"')}${fld('cr_no','mrcCr',' maxlength="30" dir="ltr"')}
      <div class="form-group"><label for="mrc-s-ktri_until">${esc(t('mrcKtriUntil'))}</label><input id="mrc-s-ktri_until" type="date" value="${esc(String(v('ktri_until')||''))}"${off} data-on-input="${_on('_mrcSetIn','ktri_until',_EL)}"></div></div>
    <p class="am-meta">${esc(t('mrcVatHint'))}</p>
    <h3 class="mrc-h3">${esc(t('mrcChartT'))}</h3><p class="am-meta">${esc(t('mrcChartHint'))}</p>
    <div class="mrc-tblwrap"><table class="mrc-stock mrc-chart"><thead><tr><th scope="col"></th>${cs.map(z=>`<th scope="col" dir="ltr">${z}</th>`).join('')}</tr></thead><tbody>${chart}</tbody></table></div>
    ${ro?'':`<div class="ca-actions"><button type="button" class="btn-primary mrc-set-save"${S._mrcWr?' disabled':''} data-on-click="${_on('_mrcSetSave')}">${esc(t('mrcSave'))}</button></div>`}`;
}
function _mrcChartIn(i,z,el){const d=S._mrcSetD||(S._mrcSetD={}),s=(S._mrcCfg&&S._mrcCfg.set)||{};const ch=d.size_chart||(d.size_chart=JSON.parse(JSON.stringify(s.size_chart||{})));(ch[i]=ch[i]||{})[z]=String(el.value||'').slice(0,60);}
async function _mrcSetSave(){
  if(!_editOk('merch')){_roRefusal();return;}
  const d=S._mrcSetD||{};if(S._mrcWr||!S._mrcCfg)return;
  const up={};
  for(const k of Object.keys(d)){
    let v=d[k];
    if(k==='open')up.open=!!v;
    else if(k==='size_chart'){const o={};MRC_ITEMS.forEach(i=>{const r={};MRC_SIZES.forEach(z=>{const x=String(((v||{})[i]||{})[z]||'').trim();if(x)r[z]=x;});if(Object.keys(r).length)o[i]=r;});up.size_chart=Object.keys(o).length?o:null;}
    else if(k==='ktri_until'){if(!/^\d{4}-\d\d-\d\d$/.test(String(v))){toast(t('mrcDateBad'),'error');return;}up.ktri_until=v;}
    else{v=String(v||'').trim();if(k==='iban')v=v.replace(/\s+/g,'').toUpperCase();if(k==='account_no')v=_asciiDigits(v).replace(/\s+/g,'');up[k]=v||null;}
  }
  if(up.iban&&!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(up.iban)){toast(t('mrcIbanBad'),'error');return;}
  if(up.account_no&&!/^\d{6,30}$/.test(up.account_no)){toast(t('mrcAcctBad'),'error');return;}
  if(!Object.keys(up).length){toast(t('mrcNoChange'),'info');return;}
  up.updated_at=new Date().toISOString();
  S._mrcWr=true;renderMerch();
  const w=await sb.from('merch_settings').update(up).eq('id',1).select('*');
  S._mrcWr=false;
  if(_writeErr(w,'merch settings')){renderMerch();return;}
  if(!w.data||!w.data.length){_roRefusal();renderMerch();return;} // no row was written (the edit right was taken away meanwhile): never Saved, the draft stays (full review 2026-12-22)
  S._mrcCfg.set=w.data[0];
  // The Page tab writes the same row over its updated_at: the new stamp is taken only while the page's own words are still
  // the ones it read, else a colleague's page saved in between would be written over unsaid (full review 2026-12-25, app-06#5).
  if(S._mlk&&JSON.stringify(_mlkObj(w.data[0].look))===JSON.stringify(S._mlk.look))S._mlk.at=w.data[0].updated_at||S._mlk.at;
  S._mrcSetD=null;
  const msg=_lgw(()=>t('mrcSetSaved'));logAction(msg,{k:'merch',e:'merch_settings'});toast(msg,'success');
  renderMerch();
}
function renderMerch(){
  const el=document.getElementById('tab-merch');if(!el)return;
  _draftReg('mrc','merch',_mrcDirty,_mrcDrop); // Stock, Settings or Page typed and not saved: leaving the section asks first (full review 2026-12-22)
  _mrcLoad();
  const W=_mrcV(),a=document.activeElement,fid=a&&a.id&&el.contains(a)&&/^(mrc-(q|reply-\d+)|mrl-(q|who))$/.test(a.id)?a.id:'',pos=fid?[a.selectionStart,a.selectionEnd]:null;
  const seg=['orders','releases','stock','settings','page'].map(k=>`<button type="button" class="filter-pill${W.tab===k?' active':''}" aria-pressed="${W.tab===k}" data-on-click="${_on('_mrcTab',k)}">${esc(t(k==='orders'?'mrcOrders':k==='releases'?'mrlTab':k==='stock'?'mrcStock':k==='page'?'mlkTab':'mrcSettings'))}</button>`).join('');
  let body;
  if(W.tab==='orders'){
    if(!S._mrc)body=S._mrcErr?_loadErr(esc(t('mrcLoadErr')),_on('_mrcLoad',true)):skeletonList();
    else{
      const pill=(f,l)=>`<button type="button" class="filter-pill${W.f===f?' active':''}" aria-pressed="${W.f===f}" data-on-click="${_on('_mrcSetF',f)}">${esc(l)}${_cnt(_mrcShown(f).length)}</button>`;
      const opt=(k,v,l)=>`<option value="${esc(v)}"${W[k]===v?' selected':''}>${esc(l)}</option>`;
      const main=_fField(esc(t('mrcPickup')),`<select aria-label="${esc(t('mrcPickup'))}" data-on-change="${_on('_mrcSet','pk',_P('value'))}">${opt('pk','',t('filterAll'))+Object.keys(MRC_PK).map(k=>opt('pk',k,t(MRC_PK[k]))).join('')}</select>`)
        +_fField(esc(t('mrcItem')),`<select aria-label="${esc(t('mrcItem'))}" data-on-change="${_on('_mrcSet','it',_P('value'))}">${opt('it','',t('filterAll'))+MRC_ITEMS.map(k=>opt('it',k,_mrcItemName(k))).join('')}</select>`);
      body=`<div class="filter-bar">${listToolbar({key:'mrc',q:{v:W.q,fn:_on('_mrcQ',_P('value')),ph:t('mrcSearch')},
          pills:pill('pending',t('mrcStPending'))+pill('approved',t('mrcStApproved'))+pill('handed',t('mrcStHanded'))+pill('rejected',t('mrcStRejected'))+pill('cancelled',t('mrcStCancelled'))+pill('all',t('filterAll')),
          f:[main+_mrvFields(),'',_fS(_mrcV,'pk it tr co sz pf from to tmin tmax'),renderMerch],extra:_mrvBtns()})}</div>
        <div class="ca-list" id="mrc-list">${_mrcListHtml()}</div>`;
    }
  }else if(W.tab==='releases')body=_mrlHtml(); // Releases (20261230170000): its own read
  else{
    if(W.tab==='page')body=_mlkBody(); // the Page tab (20261203120000): its own read
    else if(!S._mrcCfg){_mrcCfgLoad();body=S._mrcCfgErr?_loadErr(esc(t('mrcLoadErr')),_on('_mrcCfgLoad',true)):skeletonList();}
    else body=W.tab==='stock'?_mrcStockHtml():_mrcSettingsHtml();
  }
  el.innerHTML=`${_secHead(esc(t('mrcTitle')))}${_secFoldRow('merch')}<div class="form-section mrc-sec"><div class="mrc-seg mrc-tabs" role="group" aria-label="${esc(t('mrcTitle'))}">${seg}</div>${body}</div>`;
  const f=fid&&document.getElementById(fid);if(f){try{f.focus({preventScroll:true});if(pos!=null)f.setSelectionRange(pos[0],pos[1]);}catch(_){}}
}
