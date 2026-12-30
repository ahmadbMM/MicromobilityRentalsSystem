const SPS_COL_ALIAS={colour_en:'color_en',colour_ar:'color_ar',colour_hex:'color_hex',colour:'color_en',color:'color_en',name:'name_en',title:'name_en',qty:'stock',quantity:'stock'};
function _stoExportOpen(){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  _stoProdLoad();_spsLoad();
  _spsDlgOpen({k:'exp'});
}
function _spsExpBody(){
  const O=_sto(),all=(O.prods||[]).length,shown=_spsShown().length,b=(fn,arg,l,cls)=>`<button type="button" class="btn-secondary sps-wb${cls?' '+cls:''}" data-on-click="${_on(fn,arg)}">${esc(l)}</button>`;
  return{t:t('spsCsvT'),body:`<div class="sps-wbs">${b('_spsExport','all',t('spsExpAll').replace('{0}',all))}
      ${_spsFiltOn()&&shown<all?b('_spsExport','shown',t('spsExpShown').replace('{0}',shown)):''}
      ${b('_spsExport','tpl',t('spsExpTpl'))}${_stoCan()?b('_stoImportOpen','',t('spsImpQ'),'btn-primary'):''}</div>`};
}
function _spsYes(v){return v?'yes':'no';}
function _spsCsvRows(L){
  const X=_spsX(),sup=new Map((X.sup||[]).map(s=>[Number(s.id),s.name])),n=v=>v==null||v===''?'':v;
  const out=[];
  for(const p of L){
    const pr=X.priv&&X.priv.get(p.id),vs=_stoVarsOf(p.id);
    const base=[p.slug,p.name_en,n(p.name_ar),p.category,n(p.brand),Number(p.price),p.compare_at==null?'':Number(p.compare_at),_spsYes(p.published),_spsYes(p.preview),n(p.tagline_en),n(p.tagline_ar),n(p.description_en),n(p.description_ar),
      (p.tags||[]).join('|'),n(p.badge),n(p.badge_en),n(p.badge_ar),n(p.max_per_order),_spsYes(p.preorder),n(p.ships_on),n(p.weight_g),_spsYes(p.ship_ksa),n(p.warranty_months),n(p.condition),
      n(p.seo_title_en),n(p.seo_title_ar),n(p.seo_desc_en),n(p.seo_desc_ar),pr&&pr.cost!=null?Number(pr.cost):'',pr&&pr.supplier_id!=null?sup.get(Number(pr.supplier_id))||'':'',pr&&pr.supplier_sku||''];
    if(!vs.length){out.push(base.concat(['','','','','','','','','','']));continue;}
    for(const v of vs)out.push(base.concat([n(v.sku),n(v.barcode),n(v.size),n(v.color_en),n(v.color_ar),n(v.color_hex),v.price==null?'':Number(v.price),Number(v.stock)||0,_spsYes(v.active),X.vcost&&X.vcost.has(v.id)?X.vcost.get(v.id):'']));
  }
  return out;
}
async function _spsExport(which){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const O=_sto();if(!O.prods&&which!=='tpl'){toast(t('errConnection'),'error');return;}
  // the costs and suppliers are read first: a file made before they arrived, or after their read failed, had those columns blank
  if(which!=='tpl'){
    const X=_spsX();if(X.expBusy)return;X.expBusy=true;
    try{await _spsLoad(!X.priv||!X.vcost);if(X.busy&&X.lp)await X.lp;}catch(_){}finally{X.expBusy=false;}
    if(X.plus!==false&&(!X.priv||!X.vcost)){toast(t('errConnection'),'error');return;}
  }
  const L=which==='shown'?_spsShown():(O.prods||[]).slice().sort((a,b)=>(Number(a.sort)||0)-(Number(b.sort)||0)||String(a.name_en).localeCompare(String(b.name_en)));
  const rows=which==='tpl'?[]:_spsCsvRows(L.filter(p=>p.kind!=='gift_card'));
  _downloadCsv(which==='tpl'?'store-products-template.csv':`store-products-${todayStr()}.csv`,[which==='tpl'?SPS_COLS_IN:SPS_COLS,...rows],which==='tpl'?t('spsExpTpl'):t('stoProducts'),rows.length);
  if(S._spsD&&S._spsD.k==='exp'){S._spsD=null;_spsDlgDraw();} // the blank template asked from Import leaves Import and its checked file open
}
// Import: a file read here (quotes, commas and line breaks inside quotes, a BOM, ; or , between cells: _csvParse), its
// columns found by name whatever their case, a preview, the database's dry run with each refused line said in words, then the
// real run (all or nothing).
function _stoImportOpen(){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  if(_roNow()){_roRefusal();return;}
  _stoProdLoad();_spsLoad();
  _spsDlgOpen({k:'imp',file:'',rows:null,lines:[],cols:[],unknown:[],res:null,done:false});
}
function _spsImpPick(){
  const inp=document.createElement('input');inp.type='file';inp.accept='.csv,text/csv,text/plain';
  inp.onchange=async()=>{const f=inp.files&&inp.files[0];if(!f)return;let txt='';try{txt=await f.text();}catch(_){_spsDlgErr('spsImpRead');return;}_spsImpText(txt,f.name);};
  inp.click();
}
function _spsImpParse(text){
  const rows=_csvParse(text);if(rows.length<2)return{err:'spsImpEmpty'};
  const norm=h=>String(h||'').replace(/^﻿/,'').trim().toLowerCase().replace(/[\s-]+/g,'_'),head=rows[0].map(norm);
  const cols=head.map(h=>SPS_COLS_IN.includes(h)?h:SPS_COL_ALIAS[h]||null),unknown=rows[0].filter((h,i)=>!cols[i]&&String(h).trim()).map(String);
  if(!cols.includes('slug'))return{err:'spsImpNoSlug'};
  const data=rows.slice(1);if(data.length>2000)return{err:'spsImpMany'};
  const out=[],lines=[];
  for(const r of data){
    const o={};cols.forEach((c,i)=>{if(!c||o[c]!=null)return;let v=String(r[i]==null?'':r[i]).trim();if(/^'[=+\-@]/.test(v))v=v.slice(1);if(v!=='')o[c]=v;});
    if(!Object.keys(o).length)continue;
    out.push(o);lines.push(r.line||0);
  }
  if(!out.length)return{err:'spsImpEmpty'};
  return{rows:out,lines,cols:[...new Set(cols.filter(Boolean))],unknown};
}
async function _spsImpText(text,name){
  const D=S._spsD;if(!D||D.k!=='imp')return;
  const r=_spsImpParse(text);
  Object.assign(D,{file:String(name||''),rows:r.rows||null,lines:r.lines||[],cols:r.cols||[],unknown:r.unknown||[],res:null,done:false,err:r.err?t(r.err):''});
  _spsDlgDraw();
  if(r.rows)await _spsImpRun(true);
}
async function _spsImpRun(dry){
  const D=S._spsD;if(!D||D.k!=='imp'||!D.rows||D.busy)return;
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  if(!dry&&_roNow()){_roRefusal();return;}
  D.busy=true;D.err='';_spsDlgDraw();
  let r;try{r=await sb.rpc('staff_store_import',{p_rows:D.rows,p_dry:!!dry});}catch(e){r={error:e};}
  D.busy=false;
  if(r.error){D.err=_spsSay(r.error);D.res=null;_spsDlgDraw();return;}
  const res=r.data&&typeof r.data==='object'?r.data:{ok:false,errors:[]};
  D.res=res;
  if(!dry&&res.ok!==false&&!(res.errors||[]).length){
    D.done=true;_spsDlgDraw();
    const pc=res.products||{};
    toast(_tnk('spsImpDone',(Number(pc.created)||0)+(Number(pc.updated)||0)).replace('{0}',(Number(pc.created)||0)+(Number(pc.updated)||0)));
    logAction(_lgw(()=>`${t('spsImpQ')}: ${D.file} (${D.rows.length})`),{k:'store',e:'store_product',id:'import'});
    await Promise.all([_stoProdLoad(true),_spsLoad(true)]);
    return;
  }
  _spsDlgDraw();
}
// A refusal's code in words: staff_store_import's own row codes (DB results 6) by name, a constraint's by what it names
const SPS_IE_CODE={STORE_ROW:'spsIeRow',STORE_REQUIRED:'spsIeReq',STORE_NUMBER:'spsIeNum',STORE_INT:'spsIeInt',STORE_BOOL:'spsIeBool',STORE_DATE:'spsIeDate',STORE_CAT:'spsIeCat',STORE_STOCK:'spsIeStock',
  STORE_SKU:'spsIeSku',STORE_LICENCE:'stoErrLicence',STORE_KIND:'stoErrKind',STORE_BUNDLE:'stoErrBundle',STORE_IMPORT:'spsIeBad'};
const SPS_IE=[[/LICEN/i,'stoErrLicence'],[/KIND|gift/i,'stoErrKind'],[/barcode/i,'spsIeBarcode'],[/sku/i,'spsIeSku'],[/slug/i,'spsIeSlug'],[/categor|STORE_CAT/i,'spsIeCat'],[/supplier/i,'spsIeSup'],
  [/REQUIRED|not_null|null_value|23502/i,'spsIeReq'],[/compare/i,'spsIeCompare'],[/price/i,'spsIePrice'],[/stock/i,'spsIeStock'],[/date|ships_on|badge_until|22007|22008/i,'spsIeDate'],
  [/badge/i,'spsIeBadge'],[/tags?_/i,'spsIeTags'],[/hex/i,'spsIeHex'],[/warranty/i,'stoErrWarranty'],[/BOOL|yes_no/i,'spsIeBool'],[/NUM|22P02|integer|numeric/i,'spsIeNum']];
function _spsIeTxt(e){
  const code=String((e&&e.code)||''),col=String((e&&e.col)||''),f=x=>x?(SPS_IE.find(([re])=>re.test(x))||[])[1]:null;
  const k=SPS_IE_CODE[code.split(':')[0].trim()]||f(code)||f(col)||(/check|_key|23505|23514/i.test(code)?'spsIeBad':null); // store_products_check: its column says which
  return k?t(k).replace('{0}',k==='stoErrWarranty'?'24':col):t('spsIeOther').replace('{0}',code);
}
function _spsImpBody(D){
  const res=D.res,errs=res&&Array.isArray(res.errors)?res.errors:[],ok=res&&res.ok!==false&&!errs.length;
  const prev=D.rows?`<div class="sto-muted">${esc(`${D.file}: ${_tn('cntLines',D.rows.length)} · ${_tn('cntProducts',new Set(D.rows.map(r=>r.slug).filter(Boolean)).size)}`)}</div>
    ${D.unknown.length?`<div class="sto-muted">${esc(t('spsImpSkip').replace('{0}',D.unknown.join(', ')))}</div>`:''}
    <div class="sps-tbl-w"><table class="sps-tbl"><thead><tr><th scope="col">${esc(t('spsLine'))}</th>${['slug','name_en','category','price','sku','size','color_en','stock'].map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${D.rows.slice(0,8).map((r,i)=>`<tr><td>${D.lines[i]||i+2}</td>${['slug','name_en','category','price','sku','size','color_en','stock'].map(c=>`<td><bdi>${esc(r[c]||'')}</bdi></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${D.rows.length>8?`<div class="sto-muted">${esc(t('spsImpMore').replace('{0}',D.rows.length-8))}</div>`:''}`:'';
  const sum=res?(()=>{const pc=res.products||{},vc=res.variants||{},sc=res.suppliers||{},nn=x=>Number(x)||0;
    return`<div class="sps-imp-sum${ok?' sps-ok':''}" role="status"><b>${esc(_tnk(D.done?'spsImpDoneH':ok?'spsImpReady':'spsImpErrs',errs.length).replace('{0}',errs.length))}</b>
      <span>${esc(t('spsImpCounts').replace('{0}',nn(pc.created)).replace('{1}',nn(pc.updated)).replace('{2}',nn(vc.created)).replace('{3}',nn(vc.updated)))}${nn(sc.created)?' · '+esc(t('spsImpSups').replace('{0}',nn(sc.created))):''}</span>
      ${nn(res.stock_kept)?`<span id="sps-imp-kept">${esc(_tnk('spsImpKept',nn(res.stock_kept)).replace('{0}',nn(res.stock_kept)))}</span>`:''}</div>`;})():'';
  const el=errs.slice(0,60).map(e=>{const i=Number(e.row)-1,ln=D.lines[i]||(i+2);return`<li><b>${esc(t('spsLineN').replace('{0}',ln))}</b>${e.col?` · <bdi dir="ltr">${esc(e.col)}</bdi>`:''}: ${esc(_spsIeTxt(e))}</li>`;}).join('');
  return{t:t('spsImpQ'),wide:1,
    body:`<div class="sto-bulk-row"><button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_spsImpPick")}"${_spsBusyAttr(D)}>${esc(t(D.rows?'spsImpOther':'spsImpPick'))}</button>
        <button type="button" class="btn-muted btn-sm" data-on-click="${_on("_spsExport",'tpl')}"${_spsBusyAttr(D)}>${esc(t('spsExpTpl'))}</button></div>
      ${D.busy?`<div class="sto-muted" role="status">${esc(t('spsImpChecking'))}</div>`:''}${prev}${sum}
      ${el?`<ul class="sps-ie">${el}</ul>${errs.length>60?`<div class="sto-muted">${esc(t('spsImpMore').replace('{0}',errs.length-60))}</div>`:''}`:''}`,
    acts:D.done?'':`<button type="button" class="btn-primary" data-on-click="${_on("_spsImpRun",false)}"${ok&&!D.busy&&!D.done?'':' disabled'}${D.busy?' aria-busy="true"':''}>${esc(_tnk('spsImpGo',D.rows?D.rows.length:0).replace('{0}',D.rows?D.rows.length:0))}</button>`};
}
// ── Bulk edit: the price change by % or SAR (as before, with its Undo) and the database's staff_store_bulk actions ──
const SPS_BULK=[['publish','spsBkPublish'],['unpublish','spsBkUnpublish'],['preview_on','spsBkPrevOn'],['preview_off','spsBkPrevOff'],['schedule','spsBkSchedule'],['category','spsBkCategory'],
  ['tags_add','spsBkTagsAdd'],['tags_remove','spsBkTagsRem'],['badge','spsBkBadge'],['collection_add','spsBkCollAdd'],['collection_remove','spsBkCollRem'],['max_per_order','spsBkMax'],
  ['preorder','spsBkPreorder'],['ship_ksa','spsBkShip'],['low_stock_at','spsBkLow'],['supplier','spsBkSupplier'],['delete','spsBkDelete']];
function _spsBulkOpts(B){
  if(!_spsPlus())return'';
  const colls=_spsManColls().length;
  return SPS_BULK.filter(([k])=>colls||!/^collection_/.test(k)).map(([k,l])=>`<option value="${k}"${B.mode===k?' selected':''}>${esc(t(l))}</option>`).join('');
}
function _spsBulkMode(v){const B=_sto().bulk;if(!B)return;B.mode=String(v||'pct');renderStore();}
function _spsBulkIn(k,v){const B=_sto().bulk;if(!B)return;B[k]=typeof v==='boolean'?v:String(v??'');if(k==='bd')renderStore();}
function _spsBulkCtl(B){
  const m=B.mode,X=_spsX(),g=k=>B[k]||'',opt=(v,l,cur)=>`<option value="${esc(v)}"${cur===v?' selected':''}>${esc(l)}</option>`;
  const dt=(k,l,tm)=>`<input type="date" id="sps-bk-${k}" dir="ltr" aria-label="${esc(t(l))}" value="${esc(g(k))}" data-on-change="${_on("_spsBulkIn",k,_P("value"))}">${tm?`<input type="time" id="sps-bk-${k}t" dir="ltr" aria-label="${esc(t(l)+' · '+t('spsTime'))}" value="${esc(g(k+'t'))}" data-on-change="${_on("_spsBulkIn",k+'t',_P("value"))}">`:''}`;
  const num=(k,l,ph)=>`<input type="text" data-num id="sps-bk-${k}" inputmode="numeric" min="0" step="1" aria-label="${esc(t(l))}" placeholder="${esc(ph||'')}" value="${esc(g(k))}" data-on-input="${_on("_spsBulkIn",k,_P("value"))}">`;
  const yn=(k,l)=>`<select id="sps-bk-${k}" aria-label="${esc(t(l))}" data-on-change="${_on("_spsBulkIn",k,_P("value"))}">${opt('yes',t('spsYes'),g(k)||'yes')}${opt('no',t('spsNo'),g(k)||'yes')}</select>`;
  if(m==='category')return`<select id="sps-bk-cat" aria-label="${esc(t('stoCategory'))}" data-on-change="${_on("_spsBulkIn","cat",_P("value"))}"><option value="">${esc(t('stoCategory'))}</option>${_spsCatList().filter(c=>c.slug!=='gift').map(c=>opt(c.slug,_spsCatLbl(c.slug),g('cat'))).join('')}</select>`;
  if(m==='tags_add'||m==='tags_remove')return`<input type="text" id="sps-bk-tags" class="sps-bk-wide" maxlength="200" dir="auto" aria-label="${esc(t('spsTagsComma'))}" placeholder="${esc(t('spsTagsComma'))}" value="${esc(g('tags'))}" data-on-input="${_on("_spsBulkIn","tags",_P("value"))}">`;
  if(m==='badge')return`<select id="sps-bk-bd" aria-label="${esc(t('spsBadge'))}" data-on-change="${_on("_spsBulkIn","bd",_P("value"))}">${opt('',t('stoCatNone'),g('bd'))}${Object.keys(SPS_BADGE).map(k=>opt(k,t(SPS_BADGE[k]),g('bd'))).join('')}</select>${g('bd')?dt('until','spsBadgeUntil'):''}
    ${g('bd')==='custom'?`<input type="text" id="sps-bk-ben" maxlength="24" aria-label="${esc(t('spsBadgeEn'))}" placeholder="${esc(t('spsBadgeEn'))}" value="${esc(g('ben'))}" data-on-input="${_on("_spsBulkIn","ben",_P("value"))}"><input type="text" id="sps-bk-bar" maxlength="24" dir="rtl" aria-label="${esc(t('spsBadgeAr'))}" placeholder="${esc(t('spsBadgeAr'))}" value="${esc(g('bar'))}" data-on-input="${_on("_spsBulkIn","bar",_P("value"))}">`:''}`;
  if(m==='collection_add'||m==='collection_remove')return`<select id="sps-bk-coll" aria-label="${esc(t('spsColl'))}" data-on-change="${_on("_spsBulkIn","coll",_P("value"))}"><option value="">${esc(t('spsColl'))}</option>${_spsManColls().map(c=>opt(c.slug,_spsCollName(c),g('coll'))).join('')}</select>`;
  if(m==='max_per_order')return num('num','spsMaxPer',t('spsNoLimit'));
  if(m==='low_stock_at')return num('num','spsLowAt',String(_stoLowAt()));
  if(m==='preorder')return yn('on','spsPreorderQ')+(g('on')!=='no'?dt('date','spsShipsOn'):'');
  if(m==='ship_ksa')return yn('on','stoShipKsa');
  if(m==='supplier')return`<select id="sps-bk-sup" aria-label="${esc(t('spsSupplier'))}" data-on-change="${_on("_spsBulkIn","sup",_P("value"))}">${opt('',t('stoCatNone'),g('sup'))}${(X.sup||[]).map(s=>opt(String(s.id),s.name,g('sup'))).join('')}</select>`;
  if(m==='schedule')return`<span class="sps-dt" role="group" aria-label="${esc(t('spsPubAt'))}">${dt('pd','spsPubAt',1)}</span><span class="sps-dt" role="group" aria-label="${esc(t('spsUnpubAt'))}">${dt('ud','spsUnpubAt',1)}</span>`;
  return'';
}
// The value staff_store_bulk takes for the action chosen, or the error's key
function _spsBulkVal(B){
  const m=B.mode,g=k=>String(B[k]||'').trim();
  if(['publish','unpublish','preview_on','preview_off','delete'].includes(m))return{v:null};
  if(m==='category')return g('cat')?{v:g('cat')}:{err:'spsErrPick'};
  if(m==='collection_add'||m==='collection_remove')return g('coll')?{v:g('coll')}:{err:'spsErrPick'};
  if(m==='tags_add'||m==='tags_remove'){const L=[...new Set(g('tags').split(/[,،|]/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean))];if(!L.length||L.length>12||L.some(x=>x.length>30))return{err:'spsErrTags'};return{v:L};}
  if(m==='badge'){const b=g('bd');if(!b)return{v:null};if(b==='custom'&&!g('ben')&&!g('bar'))return{err:'spsErrBadge'};return{v:{badge:b,en:b==='custom'?g('ben')||null:null,ar:b==='custom'?g('bar')||null:null,until:g('until')||null}};}
  if(m==='max_per_order'||m==='low_stock_at'){const z=g('num');if(!z)return{v:null};const n=Number(z),hi=m==='max_per_order'?99:1000,lo=m==='max_per_order'?1:0;return Number.isInteger(n)&&n>=lo&&n<=hi?{v:n}:{err:m==='max_per_order'?'spsErrMax':'spsErrLow'};}
  if(m==='preorder'){const on=g('on')!=='no';return{v:on&&g('date')?{on,ships_on:g('date')}:{on}};} // on with no date keeps each product's own ships-on date (off clears it, as the editor does)
  if(m==='ship_ksa')return{v:g('on')!=='no'};
  if(m==='supplier')return{v:g('sup')?Number(g('sup')):null};
  if(m==='schedule'){if((g('pdt')&&!g('pd'))||(g('udt')&&!g('ud')))return{err:'spsErrWhen'}; // a time with no date, as the product editor refuses it
    const pa=_spsIso(g('pd'),g('pdt')),ua=_spsIso(g('ud'),g('udt'));if((g('pd')&&!pa)||(g('ud')&&!ua))return{err:'spsErrWhen'};if(pa&&ua&&Date.parse(ua)<=Date.parse(pa))return{err:'spsErrSched'};
    return{v:pa&&!ua?{publish_at:pa}:ua&&!pa?{unpublish_at:ua}:{publish_at:pa,unpublish_at:ua}};} // one end alone: each product keeps its other one
  return{err:'spsErrBulk'};
}
async function _spsBulkGo(){
  const O=_sto(),B=O.bulk;if(!B||B.busy)return;
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const ids=B.sel.slice();if(!ids.length)return; // sent in parts of 500 (the server's most), every one selected
  const val=_spsBulkVal(B);if(val.err){toast(t(val.err),'error');return;}
  const lbl=(SPS_BULK.find(([k])=>k===B.mode)||[])[1]||'spsBkPublish',mode=B.mode;
  const imgsOf=L=>mode==='delete'?(O.prods||[]).filter(p=>L.includes(p.id)).flatMap(p=>p.images||[]):[];
  // One end alone, where a product has the other: 'schedule_part', which a database before 20261225200300 refuses; its
  // 'schedule' would erase the end that is not sent
  const kept=mode==='schedule'&&!('publish_at' in val.v&&'unpublish_at' in val.v)?('publish_at' in val.v?'unpublish_at':'publish_at'):'';
  const act=kept&&(O.prods||[]).some(p=>p&&p[kept]&&ids.includes(p.id))?'schedule_part':mode;
  const go=async()=>{
    B.busy=true;renderStore();
    let n=0,done=0,er=null;const imgs0=imgsOf(ids);
    for(let i=0;i<ids.length&&!er;i+=500){
      const part=ids.slice(i,i+500);let r;try{r=await sb.rpc('staff_store_bulk',{p_ids:part,p_action:act,p_value:val.v});}catch(e){r={error:e};}
      if(r.error)er=r.error;else{n+=Number.isInteger(r.data)?r.data:part.length;done=i+part.length;}
    }
    B.busy=false;
    if(er){ // the parts already done leave the selection; what is left stays selected to try again
      const dn=new Set(ids.slice(0,done));B.sel=B.sel.filter(id=>!dn.has(id));toast(act==='schedule_part'&&/^STORE_BULK/.test(String(er.message||''))?t('dbPending'):_spsSay(er),'error');
      if(done){const im=imgsOf(ids.slice(0,done));await Promise.all([_stoProdLoad(true),_spsLoad(true)]);if(im.length)_stoImgFree(im).then(_catStorageRemove);}
      renderStore();return;}
    const imgs=imgs0;
    if(O.bulk===B)O.bulk=null;
    toast(_tnk('spsBulkDone',n,1).replace('{0}',t(lbl)).replace('{1}',n));
    logAction(_lgw(()=>`${t('stoProducts')}: ${t(lbl)} · ${n}`),{k:'store',e:'store_product',id:ids[0]});
    await Promise.all([_stoProdLoad(true),_spsLoad(true)]);
    if(imgs.length)_stoImgFree(imgs).then(_catStorageRemove);
  };
  if(mode==='delete')confirmDialog({title:_tnk('spsBkDelQ',ids.length).replace('{0}',ids.length),body:esc(t('stoDeleteBody')),confirmLabel:t('spsBkDelete'),confirmClass:'btn-red',cancelLabel:t('stoKeepProduct'),onConfirm:go});
  // Schedule with both dates empty takes the schedule off every ticked product: asked first, it was done at once
  else if(mode==='schedule'&&val.v&&!val.v.publish_at&&!val.v.unpublish_at)confirmDialog({title:_tnk('spsBkSchedClrQ',ids.length).replace('{0}',ids.length),confirmLabel:esc(t('removeBtn')),confirmClass:'btn-red',onConfirm:go});
  else await go();
}
// ── Barcodes by the camera, where the browser has BarcodeDetector (the button is not drawn elsewhere; scanner guns type) ──
function _spsCamOk(){try{return typeof window!=='undefined'&&'BarcodeDetector' in window&&!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);}catch(_){return false;}}
let _spsCamGen=0,_spsCamSt=null,_spsCamT=null;
function _spsCamStop(){_spsCamGen++;if(_spsCamT){clearTimeout(_spsCamT);_spsCamT=null;}if(_spsCamSt){try{_spsCamSt.getTracks().forEach(tr=>tr.stop());}catch(_){}_spsCamSt=null;}}
function _spsCamClose(){_spsCamStop();S._spsCam=null;_spsCamDraw();}
function _on__spsCamBg(event,el){if(event.target===el)_spsCamClose();}
function _spsCamDraw(){
  const C=S._spsCam;let m=document.getElementById('sps-cam');
  if(!C){if(m){m.style.display='none';m.innerHTML='';}return;}
  if(!m){m=document.createElement('div');m.id='sps-cam';}
  if(m.parentNode!==document.body||m.nextSibling)document.body.appendChild(m);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__spsCamBg',_EV,_EL)}"><div class="confirm-box sps-dlg-box" role="dialog" aria-modal="true" aria-labelledby="sps-cam-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="sps-cam-t">${esc(t('spsScan'))}</div><button type="button" data-on-click="${_on('_spsCamClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody"><video id="sps-cam-v" class="sps-cam-v" playsinline muted></video>${C.err?`<div class="sto-err" role="alert">${esc(C.err)}</div>`:''}</div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_spsCamClose')}">${esc(t('closeBtn'))}</button></div></div></div>`;
}
async function _spsCamOpen(target){
  if(!_spsCamOk())return;
  _spsCamStop();const gen=_spsCamGen;S._spsCam={target,err:''};_spsCamDraw();
  try{
    const want=['ean_13','ean_8','upc_a','upc_e','code_128','code_39','itf','qr_code'];
    let fm=want;try{const have=await BarcodeDetector.getSupportedFormats();fm=want.filter(f=>have.includes(f));}catch(_){}
    const det=new BarcodeDetector(fm.length?{formats:fm}:undefined);
    const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});
    if(gen!==_spsCamGen){try{st.getTracks().forEach(tr=>tr.stop());}catch(_){}return;}
    _spsCamSt=st;const v=document.getElementById('sps-cam-v');if(!v){_spsCamClose();return;}
    v.srcObject=st;await v.play();
    const tick=async()=>{
      if(gen!==_spsCamGen)return;
      let code='';try{if(v.readyState>=2){const L=await det.detect(v);if(L&&L.length)code=String(L[0].rawValue||'').trim();}}catch(_){}
      if(gen!==_spsCamGen)return;
      if(code){const tg=S._spsCam&&S._spsCam.target;_spsCamClose();_spsScanned(tg,code);return;}
      _spsCamT=setTimeout(tick,200);
    };
    tick();
  }catch(err){
    if(gen!==_spsCamGen)return;
    if(S._spsCam){S._spsCam.err=t(err&&(err.name==='NotAllowedError'||err.name==='SecurityError')?'scanCamDenied':'scanCamError');_spsCamDraw();}
    _spsCamStop();
  }
}
function _spsScanned(target,code){
  const hit=_spsByCode(code);
  if(target==='rcv'){if(hit)_spsRcvAdd(hit.v.id);else toast(t('spsNoCode').replace('{0}',code),'error');return;}
  if(hit&&isAdmin()){_stoPeOpen(hit.p.id);return;}
  _spsX().q=code;renderStore();
  if(!hit)toast(t('spsNoCode').replace('{0}',code),'error');
}

// ── SPM-S1: the store's catalogue screens (2026-11-19, rentals migrations 20261119400000 and 20261119400100) ──────────
// The user, 2026-11-19: "how can we add products to the store? ... allow customizability as much as possible for the
// staff", "i want to be able to add to the store from the current staff website" and "i dont want the store to become
// live". Production holds the catalogue alone and staging the whole store: staff_store_mode() answers 'catalog' or 'full'
// (the core's _stoProbe). In catalog mode the Store offers its catalogue views only (STO_CATALOG), opens on the products,
// reads no order or payment table, and Payments is not a section at all. Here: the views' helpers (_spcView, _spcShown,
// _spcHead), Categories (two levels, photo, SEO, the filters a category page offers, the template a new product of it
// starts from; deleted with "move its products to"), Collections (manual, newest, on sale, best sellers; a section of the
// store page, a schedule, a product list), Settings (every store.* key the website reads, moved here from Payments >
// Settings, with the same checks and the same value shapes) and Reports (staff_store_report, each table as a CSV). The
// stock history and suppliers views and the Import / Export / Receive delivery / New supplier buttons are the stock
// block's: called by name (globalThis), so a build without that block leaves them out.
const STO_CATALOG=['products','stock','categories','collections','moves','suppliers','reports','settings']; // what a catalogue-only database offers
const SPC_G={moves:'_stoMovesHtml',suppliers:'_stoSupHtml'}; // views the stock block draws: shown only when it is there
const SPC_GL={moves:'_stoMovesLoad',suppliers:'_stoSupLoad'};
const SPC_FILTERS=['brand','size','colour','price','instock','sale','condition','tags'];
const SPC_FL={brand:'spcFBrand',size:'spcFSize',colour:'spcFColour',price:'spcFPrice',instock:'spcFInStock',sale:'spcFSale',condition:'spcFCond',tags:'spcFTags'};
const SPC_FDEF=['brand','size','colour','price','instock'];
const SPC_SLUG_RES=['cart','checkout','order','track','saved','category','collection','gift-card','preview'];
const SPC_KINDS=[['manual','spcKManual'],['new','spcKNew'],['sale','spcKSale'],['best','spcKBest']];
const SPC_TONES=[['brand','spcToneBrand'],['dark','spcToneDark'],['sale','spcToneSale'],['info','spcToneInfo']];
const SPC_SORTS=[['featured','spcSortFeat'],['newest','spcSortNew'],['price_asc','spcSortUp'],['price_desc','spcSortDown']];
const SPC_RS={receive:'spcRsReceive',count:'spcRsCount',damaged:'spcRsDamaged',lost:'spcRsLost',return:'spcRsReturn',order:'spcRsOrder',cancel:'spcRsCancel',edit:'spcRsEdit',import:'spcRsImport',other:'spcRsOther',sync:'spcRsSync'};
// The database's refusals (CONTRACT.md section 3), in the desk's words
const SPC_ERR={STORE_CAT_GIFT:'spcErrGift',STORE_CAT_BIKES:'spcErrBikes',STORE_CAT_CHILDREN:'spcErrChildren',STORE_CAT_MOVE:'spcErrMove',STORE_CAT:'spcErrGone'};
// Categories the database keeps as they are (STORE_CAT_GIFT, STORE_CAT_BIKES): never deleted, never another address or a
// parent; their names, photo, order and the rest change as any other's. The store's bike rules ask for 'bikes' by name.
const SPC_FIXED=['gift','bikes'];
const _SPC_ARR=d=>`<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.89" stroke-linecap="round" stroke-linejoin="round"><path d="${d?'M6 9l6 6 6-6':'M6 15l6-6 6 6'}"/></svg>`;
function _spc(){return S._spc||(S._spc={cats:null,cBusy:false,cErr:false,cGone:false,cAt:0,colls:null,lBusy:false,lErr:false,lGone:false,lAt:0,set:null,rp:{p:'30',from:'',to:''},rep:null,repKey:'',rBusy:false,rErr:false,rGone:false,sortQ:{}});}
function _spcG(n,...a){const f=globalThis[n];return typeof f==='function'?f(...a):undefined;}
function _spcHas(n){return typeof globalThis[n]==='function';}
// A view this database and this build offer (the account's own limits are renderStore's)
function _spcShown(k){if(S._storeMode==='catalog'&&!STO_CATALOG.includes(k))return false;return !SPC_G[k]||_spcHas(SPC_G[k]);}
// The view on show: the one asked for when the mode and the account allow it, else the first they do (catalog: the products)
function _spcView(){
  const adm=isAdmin(),ok=k=>STO_VIEWS.includes(k)&&(adm||!STO_ADM.includes(k))&&_spcShown(k);
  return ok(S.stoView)?S.stoView:(S._storeMode==='catalog'?STO_CATALOG:STO_VIEWS).find(ok)||'orders';
}
// Admins write the catalogue; everyone else with the Store reads it
function _spcRo(){return _roNow()||!_editOk('store')||!isAdmin();}
// The section header's buttons of the new views (and the stock block's, when it is there)
function _spcHead(v){
  if(_roNow()||!_editOk('store'))return'';
  const adm=isAdmin(),g=(n,l,cls)=>_spcHas(n)?`<button type="button" class="${cls||'btn-secondary'} btn-sm" data-on-click="${_on('_spcG',n)}">${esc(t(l))}</button>`:'';
  const nb=(fn,l)=>adm?`<button type="button" class="btn-primary btn-sm" data-on-click="${_on(fn,'')}">${esc(t(l))}</button>`:'';
  return v==='products'?(adm?g('_stoImportOpen','stoImport')+g('_stoExportOpen','stoExport'):''):v==='stock'||v==='moves'?g('_stoReceiveOpen','stoReceive')
    :v==='suppliers'?(adm?g('_stoSupOpen','stoSupNew','btn-primary'):''):v==='categories'?nb('_spcCatOpen','spcCatNew'):v==='collections'?nb('_spcCollOpen','spcCollNew'):'';
}
// The new views' bodies; the stock block's read their lists first (its loaders, by name)
function _spcBodies(){
  const gv=k=>()=>{_spcG(SPC_GL[k]);return _spcG(SPC_G[k])||'';};
  return{categories:_spcCatsHtml,collections:_spcCollsHtml,settings:_spcSetHtml,reports:_spcRepHtml,moves:gv('moves'),suppliers:gv('suppliers')};
}
function _spcAfter(el,v){if(v==='reports')_figFit(el);}
function _spcPaint(){_stoRepaint();if(S._stoPe)_stoPeDraw();if(S._spcD)_spcDlgDraw();}
function _spcSay(e){const m=String((e&&e.message)||''),k=Object.keys(SPC_ERR).find(c=>m.indexOf(c)===0&&!/[A-Z_]/.test(m.charAt(c.length)));return k?t(SPC_ERR[k]):/^STORE_CAT_/.test(m)?t('spcErrParent'):_stoSay(e);}
function _spcSlug(s){const v=_stoSlug(s).slice(0,41).replace(/-+$/,'');return v.length>1?v:'';}
function _spcSlugOk(s){return /^[a-z][a-z0-9-]{1,40}$/.test(s)&&!SPC_SLUG_RES.includes(s);}
function _spcPill(cls,l){return`${_pill(_stTone(cls),esc(t(l)),'sto-pill '+cls)}`;}
function _spcProdN(slug){const P=_sto().prods;return P?P.filter(p=>p.category===slug).length:null;}
function _spcOrdBtns(fn,key,i,n,lbl){return`<span class="spc-ord"><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('spcUp').replace('{0}',lbl))}"${i?'':' disabled'} data-on-click="${_on(fn,key,-1)}">${_SPC_ARR(0)}</button><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('spcDown').replace('{0}',lbl))}"${i<n-1?'':' disabled'} data-on-click="${_on(fn,key,1)}">${_SPC_ARR(1)}</button></span>`;}
function _spcThumb(u){return`<span class="spc-thumb">${u?`<img src="${esc(_payImgSrc(u,320))}" alt="" loading="lazy">`:_artIcon('grid',18)}</span>`;}

// ── Categories: store_categories (admins write under RLS), two levels; the six built-ins while the table is read or absent ──
// A read asked for while one runs waits for it (the promise is shared); a forced one is made again after it, so a caller
// that awaits _stoCategoriesLoad(true) (the product editor's save) has a list read after it asked.
async function _stoCategoriesLoad(force){
  const Q=_spc();if(!sb)return;
  if(Q.cBusy){if(force)Q.cAgain=true;return Q.cP;}
  if((Q.cGone&&!force)||(!force&&Q.cAt&&Date.now()-Q.cAt<6e4))return;
  Q.cBusy=true;Q.cAt=Date.now();
  Q.cP=(async()=>{
    let r;try{r=await sb.from('store_categories').select('*').order('sort').order('name_en');}catch(e){r={error:e};}
    Q.cBusy=false;
    if(r.error){Q.cErr=true;if(_stoMissing(r.error))Q.cGone=true;}else{Q.cErr=false;Q.cGone=false;Q.cats=Array.isArray(r.data)?r.data:[];}
    _spcPaint();
    if(Q.cAgain){Q.cAgain=false;await _stoCategoriesLoad(true);}
  })();
  return Q.cP;
}
// The categories: [{slug, parent, name_en, name_ar, visible, sort, template, filters, ...}], or the six built-ins while the
// table is read, absent or empty
function _stoCats(){
  const L=_spc().cats;if(Array.isArray(L)&&L.length)return L;
  return STO_CATS.map((slug,i)=>({slug,parent:null,name_en:t(STO_CAT[slug]),name_ar:null,visible:true,sort:(i+1)*10,template:{},filters:SPC_FDEF.slice(),builtin:true}));
}
function _spcCatName(c){return c?(S.lang==='ar'&&c.name_ar?c.name_ar:c.name_en)||c.slug:'';}
// A category's name in the staff language, a sub-category's after its parent's ("Bikes › Road")
function _stoCatLabel(slug){
  const L=_spc().cats,c=Array.isArray(L)?L.find(x=>x.slug===slug):null;
  if(!c)return STO_CAT[slug]?t(STO_CAT[slug]):String(slug||'');
  const p=c.parent?L.find(x=>x.slug===c.parent):null;
  return p?_spcCatName(p)+' › '+_spcCatName(c):_spcCatName(c);
}
// Parents in their order, each followed by its sub-categories
function _spcCatTree(){
  const L=_stoCats(),by=(a,b)=>(Number(a.sort)||0)-(Number(b.sort)||0)||String(a.name_en||'').localeCompare(String(b.name_en||''));
  const top=x=>!x.parent||!L.some(p=>p.slug===x.parent);
  return L.filter(top).sort(by).flatMap(p=>[p,...L.filter(c=>!top(c)&&c.parent===p.slug).sort(by)]);
}
// The product editor's category picker and its check before a save
function _stoCatOpts(cur){
  _stoCategoriesLoad();
  const L=_spcCatTree(),o=L.map(c=>`<option value="${esc(c.slug)}"${cur===c.slug?' selected':''}>${esc(_stoCatLabel(c.slug)+(c.visible===false?' · '+t('spcHidden'):''))}</option>`);
  if(cur&&!L.some(c=>c.slug===cur))o.push(`<option value="${esc(cur)}" selected>${esc(_stoCatLabel(cur))}</option>`);
  return o.join('');
}
function _stoCatOk(s){const Q=_spc();return Array.isArray(Q.cats)&&Q.cats.length?Q.cats.some(c=>c.slug===s):Q.cGone||Array.isArray(Q.cats)?STO_CATS.includes(s):/^[a-z][a-z0-9-]{1,40}$/.test(String(s||''));}
function _stoCatDef(){const L=_stoCats();return(L.find(c=>c.slug==='accessories')||L.find(c=>c.slug!=='gift')||{slug:'accessories'}).slug;}
function _spcCatsHtml(){
  _stoCategoriesLoad();_stoProdLoad();
  const Q=_spc();
  if(Q.cGone)return _emptyState(esc(t('spcCatNoDb')));
  if(!Q.cats)return Q.cErr?_loadErr(esc(t('errConnection')),_on('_stoCategoriesLoad',true)):skeletonList();
  if(!Q.cats.length)return _emptyState(esc(t('spcCatNone')),_spcRo()?{}:_stoEmptyAct('_spcCatOpen','spcCatNew',1));
  const ed=!_spcRo(),T=_spcCatTree(),top=x=>!x.parent||!T.some(p=>p.slug===x.parent);
  return`<div class="spc-list">${T.map(c=>{
    const sib=T.filter(x=>top(c)?top(x):x.parent===c.parent),i=sib.indexOf(c),n=_spcProdN(c.slug),kids=top(c)?T.filter(x=>x.parent===c.slug):[];
    const tot=n==null?null:n+kids.reduce((a,k)=>a+(_spcProdN(k.slug)||0),0);
    return`<div class="spc-row${top(c)?'':' spc-kid'}">${ed?_spcOrdBtns('_spcCatMove',c.slug,i,sib.length,_spcCatName(c)):''}${_spcThumb(c.image)}
      <span class="spc-n"><b dir="auto">${esc(c.name_en||c.slug)}</b>${c.name_ar?`<span class="sto-muted" dir="rtl">${esc(c.name_ar)}</span>`:''}<span class="sto-muted"><bdi dir="ltr">${esc(c.slug)}</bdi></span></span>
      <span class="spc-meta">${tot==null?'':esc(_tn('spcProdN',kids.length?tot:n))}${kids.length?`<span class="sto-muted">${esc(_tn('spcSubN',kids.length))}</span>`:''}</span>
      <span class="sto-pills-r">${c.visible===false?_spcPill('sto-p-draft','spcHidden'):''}</span>
      ${ed?`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('spcEditN').replace('{0}',_spcCatName(c)))}" data-on-click="${_on('_spcCatOpen',c.slug)}">${esc(t('spcEdit'))}</button>`:''}</div>`;}).join('')}</div>`;
}
// Up or down among its siblings; the whole order is saved a moment later (staff_store_sort 'categories')
function _spcCatMove(slug,d){
  if(_spcRo()){if(_roNow())_roRefusal();return;}
  const Q=_spc();if(!Array.isArray(Q.cats))return;
  const T=_spcCatTree(),c=T.find(x=>x.slug===slug);if(!c)return;
  const top=x=>!x.parent||!T.some(p=>p.slug===x.parent),sib=T.filter(x=>top(c)?top(x):x.parent===c.parent),i=sib.indexOf(c),j=i+d;
  if(j<0||j>=sib.length)return;
  sib.splice(j,0,sib.splice(i,1)[0]);
  const flat=(top(c)?sib:T.filter(top)).flatMap(p=>[p,...(!top(c)&&p.slug===c.parent?sib:T.filter(x=>!top(x)&&x.parent===p.slug))]);
  flat.forEach((x,k)=>{x.sort=(k+1)*10;});
  renderStore();_spcSortLater('categories',flat.map(x=>x.slug));
}
function _spcSortLater(kind,keys){const Q=_spc();Q.sortQ[kind]=keys;clearTimeout(Q.sortT);Q.sortT=setTimeout(_spcSortGo,500);}
async function _spcSortGo(){
  // one order in flight at a time, the newest sent after it (as the products list's _spsMove): two at once could land the older one last
  const Q=_spc();if(Q.sortRun)return;Q.sortRun=true;
  try{
    while(Object.keys(Q.sortQ).length){
      const P=Q.sortQ;Q.sortQ={};
      for(const kind of Object.keys(P)){
        let r;try{r=await sb.rpc('staff_store_sort',{p_kind:kind,p_keys:P[kind]});}catch(e){r={error:e};}
        if(r.error){delete Q.sortQ[kind];toast(_spcSay(r.error),'error');if(kind==='categories')await _stoCategoriesLoad(true);else await _stoCollsLoad(true);continue;}
        logAction(_lgw(()=>`${t(kind==='categories'?'spcVCats':'spcVColls')}: ${t('spcOrderLog')}`),{k:'store',e:kind==='categories'?'store_category':'store_collection',id:kind});
      }
    }
  }finally{Q.sortRun=false;}
}

// ── One centred pop-up for a category or a collection (#spc-dlg) ──
function _spcDlgOpen(o,focus){
  S._spcD={busy:false,err:'',up:0,added:[],ret:document.activeElement,...o};
  let m=document.getElementById('spc-dlg');
  if(!m){m=document.createElement('div');m.id='spc-dlg';}
  document.body.appendChild(m);
  _spcDlgDraw();if(focus)_stoFocusLater('spc-dlg',focus);
}
function _spcDlgClose(){
  const D=S._spcD;if(D&&(D.busy||D.up))return;
  S._spcD=null;_spcDlgDraw();
  if(D&&D.added.length)_catStorageRemove(D.added); // a photo uploaded for an edit that was not saved
  if(D&&D.ret&&D.ret.focus&&document.contains(D.ret))try{D.ret.focus();}catch(_){}
}
function _on__spcDlgBg(event,el){if(event.target===el)_spcDlgClose();}
function _spcDlgIn(k,v){const D=S._spcD;if(D)D[k]=typeof v==='boolean'?v:String(v??'');}
function _spcErr(k,focus,raw){const D=S._spcD;if(!D)return;D.err=raw||t(k);_spcDlgDraw();const b=document.querySelector('#spc-dlg .chrome-dbody');if(b)b.scrollTop=0;if(focus){const i=document.getElementById(focus);if(i)try{i.focus();}catch(_){}}}
// A refusal the dialog can say itself: a category rule, an address taken, a row still used; else the error bar's
function _spcRefused(r){
  const e=r&&r.error;if(!e)return false;
  const m=String(e.message||''),c=String(e.code||'');
  if(/^STORE_/.test(m)){_spcErr('','',_spcSay(e));return true;}
  if(c==='23505'){_spcErr('spcErrSlugTaken','spc-slug');return true;}
  if(c==='23503'){_spcErr('spcErrInUse');return true;}
  if(c==='23514'){_spcErr('spcErrCheck');return true;}
  return false;
}
function _spcDlgDraw(){
  const D=S._spcD,m=document.getElementById('spc-dlg');if(!m)return;
  if(!D){m.style.display='none';m.innerHTML='';return;}
  const x=(D.k==='coll'?_spcCollBody:_spcCatBody)(D);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__spcDlgBg',_EV,_EL)}"><div class="confirm-box spc-dlg-box" role="dialog" aria-modal="true" aria-labelledby="spc-dlg-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="spc-dlg-t">${esc(x.t)}</div>
      <button type="button" data-on-click="${_on('_spcDlgClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close"${D.busy||D.up?' disabled':''}>&times;</button></div>
    <div class="chrome-dbody">${D.err?`<div class="sto-err" role="alert">${esc(D.err)}</div>`:''}${x.body}</div>
    <div class="chrome-dact">${x.acts}</div>
  </div></div>`;
}
// A field of the pop-up: the address follows the English name until it is typed; a counter and the rename note follow
function _spcIn(k,v){
  const D=S._spcD;if(!D)return;
  D.f[k]=typeof v==='boolean'?v:String(v??'');
  if(k==='slug')D.slugTouched=true;
  if(k==='name_en'&&!D.slugTouched){D.f.slug=_spcSlug(D.f.name_en);const s=document.getElementById('spc-slug');if(s)s.value=D.f.slug;}
  const c=document.getElementById('spc-cnt-'+k);if(c)c.textContent=String(D.f[k]).length+'/'+c.getAttribute('data-max');
  const w=document.getElementById('spc-slugw');if(w)w.hidden=D.isNew||String(D.f.slug||'').trim().toLowerCase()===D.slug0;
  if(typeof v==='boolean'||k==='kind'||k==='parent')_spcDlgDraw();
}
// The pop-up's fields, written once for both kinds
function _spcF(D){
  const f=D.f;
  const lbl=(k,l,max,cnt)=>`<label for="spc-${k}">${esc(t(l))}${cnt?` <span class="spc-cnt" id="spc-cnt-${k}" data-max="${max}">${String(f[k]||'').length}/${max}</span>`:''}</label>`;
  return{
    inp:(k,l,max,o)=>{o=o||{};return`<div class="form-group">${lbl(k,l,max,o.cnt)}<input id="spc-${k}" type="${o.type||'text'}"${o.type==='number'?` inputmode="numeric" min="${o.min||1}" max="${o.max||9999}" step="1"`:o.type==='date'?'':` maxlength="${max}"`}${o.dir?` dir="${o.dir}"`:''}${o.off?' disabled':''} autocomplete="off" value="${esc(f[k])}" data-on-input="${_on('_spcIn',k,_P('value'))}"></div>`;},
    area:(k,l,max,o)=>{o=o||{};return`<div class="form-group">${lbl(k,l,max,o.cnt)}<textarea id="spc-${k}" rows="${o.rows||3}" maxlength="${max}"${o.dir?` dir="${o.dir}"`:''} data-on-input="${_on('_spcIn',k,_P('value'))}">${esc(f[k])}</textarea></div>`;},
    chk:(k,l)=>`<label class="sto-chk" for="spc-${k}"><input type="checkbox" id="spc-${k}"${f[k]?' checked':''} data-on-change="${_on('_spcIn',k,_P('checked'))}"> <span>${esc(t(l))}</span></label>`,
    sel:(k,l,opts)=>`<div class="form-group"><label for="spc-${k}">${esc(t(l))}</label><select id="spc-${k}" data-on-change="${_on('_spcIn',k,_P('value'))}">${opts.map(([v,w])=>`<option value="${esc(v)}"${String(f[k])===String(v)?' selected':''}>${esc(w)}</option>`).join('')}</select></div>`,
    names:()=>`<div class="sto-grid2">${_spcF(D).inp('name_en','stoNameEn',60,{dir:'ltr'})}${_spcF(D).inp('name_ar','stoNameAr',60,{dir:'rtl'})}</div>`,
    slug:()=>`${_spcF(D).inp('slug','stoSlug',41,{dir:'ltr',off:SPC_FIXED.includes(D.slug0)})}<div class="spc-warn" id="spc-slugw" role="note"${D.isNew||String(f.slug||'').trim().toLowerCase()===D.slug0?' hidden':''}>${esc(t('spcSlugWarn'))}</div>`,
    blurb:()=>`<div class="sto-grid2">${_spcF(D).area('blurb_en','spcBlurbEn',400,{dir:'ltr'})}${_spcF(D).area('blurb_ar','spcBlurbAr',400,{dir:'rtl'})}</div>`,
    img:()=>`<div class="sto-h" id="spc-img-h">${esc(t('spcImg'))}</div><div class="spc-img" role="group" aria-labelledby="spc-img-h">${D.image?`<img src="${esc(_payImgSrc(D.image,640))}" alt="">`:`<span class="sto-muted">${esc(t('spcImgNone'))}</span>`}
      <span class="spc-img-acts"><button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_spcImgUp')}"${D.up?' disabled aria-busy="true"':''}>${esc(t(D.up?'stoUploading':D.image?'spcImgChange':'spcImgAdd'))}</button>${D.image&&!D.up?`<button type="button" class="btn-muted btn-sm" data-on-click="${_on('_spcImgDel')}">${esc(t('stoImgRemove'))}</button>`:''}</span></div>`,
    seo:()=>{const F=_spcF(D);return`<div class="sto-h">${esc(t('spcSeoH'))}</div><div class="sto-grid2">${F.inp('seo_title_en','spcSeoTitleEn',70,{cnt:1,dir:'ltr'})}${F.inp('seo_title_ar','spcSeoTitleAr',70,{cnt:1,dir:'rtl'})}${F.area('seo_desc_en','spcSeoDescEn',170,{cnt:1,rows:2,dir:'ltr'})}${F.area('seo_desc_ar','spcSeoDescAr',170,{cnt:1,rows:2,dir:'rtl'})}</div>`;}
  };
}
function _spcImgUp(){
  const D=S._spcD;if(!D||D.up||D.busy)return;
  const dir='store/'+(D.k==='coll'?'coll':'cat')+'/'+(_spcSlug(D.f.slug)||D.k);
  _stoPick(async fs=>{
    if(S._spcD!==D||!fs[0])return;
    D.up=1;_spcDlgDraw();
    try{
      const u=await _catUploadImage(fs[0],dir,STO_IMG_W);
      if(S._spcD===D){if(D.image&&D.added.includes(D.image)){_catStorageRemove([D.image]);D.added=D.added.filter(x=>x!==D.image);}D.image=u;D.added.push(u);}else _catStorageRemove([u]);
    }catch(e){_catUploadToast(e);}
    D.up=0;if(S._spcD===D)_spcDlgDraw();
  });
}
function _spcImgDel(){const D=S._spcD;if(!D||!D.image)return;if(D.added.includes(D.image)){_catStorageRemove([D.image]);D.added=D.added.filter(x=>x!==D.image);}D.image='';_spcDlgDraw();}
// The bilingual and SEO columns as the table keeps them (blank is null)
function _spcCols(D){
  const f=D.f,s=(k,n)=>String(f[k]??'').trim().slice(0,n)||null;
  return{name_en:String(f.name_en||'').trim().slice(0,60),name_ar:s('name_ar',60),blurb_en:s('blurb_en',400),blurb_ar:s('blurb_ar',400),image:D.image||null,visible:!!f.visible,
    seo_title_en:s('seo_title_en',70),seo_title_ar:s('seo_title_ar',70),seo_desc_en:s('seo_desc_en',170),seo_desc_ar:s('seo_desc_ar',170)};
}
function _spcBase(c){const g=k=>(c&&c[k])||'';return{name_en:g('name_en'),name_ar:g('name_ar'),slug:g('slug'),blurb_en:g('blurb_en'),blurb_ar:g('blurb_ar'),visible:c?c.visible!==false:true,
  seo_title_en:g('seo_title_en'),seo_title_ar:g('seo_title_ar'),seo_desc_en:g('seo_desc_en'),seo_desc_ar:g('seo_desc_ar')};}

// ── A category's pop-up: names, address, parent, blurb, photo, shown, SEO, its page's filters, the new product's template ──
function _spcCatOpen(slug){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  if(_roNow()){_roRefusal();return;}
  const c=slug?(_spc().cats||[]).find(x=>x.slug===slug):null;if(slug&&!c)return;
  const T=c&&c.template&&typeof c.template==='object'&&!Array.isArray(c.template)?c.template:{},arr=x=>Array.isArray(x)?x:[];
  _stoProdLoad();
  _spcDlgOpen({k:'cat',isNew:!c,slug0:c?c.slug:'',slugTouched:!!c,f:{..._spcBase(c),parent:(c&&c.parent)||''},image:(c&&c.image)||'',img0:(c&&c.image)||'',mode:'',moveTo:'',
    filters:c?arr(c.filters).filter(x=>SPC_FILTERS.includes(x)):SPC_FDEF.slice(),
    tpl:{specs:arr(T.specs).map(x=>({en:_stoStr(x,'en'),ar:_stoStr(x,'ar')})),keys:arr(T.keys).filter(x=>STO_KS_IC[x]),box:arr(T.box).filter(x=>STO_BOX_IC[x]),
      warranty:Number.isInteger(T.warranty_months)?String(T.warranty_months):'',ship:T.ship_ksa===true?'yes':T.ship_ksa===false?'no':''}},c?'':'spc-name_en');
}
function _spcCatBody(D){
  const L=_spc().cats||[],fixed=!D.isNew&&SPC_FIXED.includes(D.slug0),kids=D.isNew?[]:L.filter(c=>c.parent===D.slug0),F=_spcF(D),nm=D.f.name_en||D.slug0;
  if(D.mode==='del'){
    const n=_spcProdN(D.slug0),opts=_spcCatTree().filter(c=>c.slug!==D.slug0&&c.slug!=='gift');
    return{t:t('spcCatDelQ').replace('{0}',nm),
      body:kids.length?`<div class="sto-err" role="alert">${esc(t('spcErrChildren'))}</div>`:(n?`<div>${esc(_tnk('spcCatDelN',n).replace('{0}',n))}</div>`:'')+(n===0?`<div>${esc(t('spcCatDelNone'))}</div>`
        :`<div class="form-group"><label for="spc-move">${esc(t('spcCatMoveTo'))}</label><select id="spc-move" data-on-change="${_on('_spcDlgIn','moveTo',_P('value'))}"><option value="">${esc(t('spcCatMovePick'))}</option>${opts.map(c=>`<option value="${esc(c.slug)}"${D.moveTo===c.slug?' selected':''}>${esc(_stoCatLabel(c.slug))}</option>`).join('')}</select></div>`),
      acts:`<button type="button" class="btn-secondary" data-on-click="${_on('_spcCatDelAsk')}"${D.busy?' disabled':''}>${esc(t('stoBack'))}</button>${kids.length?'':`<button type="button" class="btn-red" id="spc-del-go" data-on-click="${_on('_spcCatDel')}"${D.busy?' disabled aria-busy="true"':''}>${esc(t('spcCatDel'))}</button>`}`};
  }
  const parents=L.filter(c=>!c.parent&&c.slug!==D.slug0&&c.slug!=='gift').sort((a,b)=>(Number(a.sort)||0)-(Number(b.sort)||0));
  const icSel=(list,M,i,x,lk)=>`<div class="spc-tr"><select aria-label="${esc(t(lk).replace('{0}',i+1))}" data-on-change="${_on('_spcTpl',list,i,'icon',_P('value'))}">${Object.keys(M).map(k=>`<option value="${k}"${x===k?' selected':''}>${esc(t(M[k]))}</option>`).join('')}</select>${_spcTplDelBtn(list,i)}</div>`;
  const tp=D.tpl,add=(list,max)=>tp[list].length>=max?'':`<button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_spcTplAdd',list)}">${esc(t('stoRowAdd'))}</button>`;
  const specs=tp.specs.map((x,i)=>`<div class="spc-tr"><input type="text" maxlength="40" aria-label="${esc(t('stoRowEn').replace('{0}',i+1))}" placeholder="${esc(t('stoSpecKeyPh'))}" value="${esc(x.en)}" data-on-input="${_on('_spcTpl','specs',i,'en',_P('value'))}"><input type="text" maxlength="40" dir="rtl" aria-label="${esc(t('stoRowAr').replace('{0}',i+1))}" value="${esc(x.ar)}" data-on-input="${_on('_spcTpl','specs',i,'ar',_P('value'))}">${_spcTplDelBtn('specs',i)}</div>`).join('');
  const flt=SPC_FILTERS.map(k=>`<label class="sto-chk" for="spc-fl-${k}"><input type="checkbox" id="spc-fl-${k}"${D.filters.includes(k)?' checked':''} data-on-change="${_on('_spcFlt',k,_P('checked'))}"> <span>${esc(t(SPC_FL[k]))}</span></label>`).join('');
  const body=`${F.names()}<div class="sto-grid2"><div>${F.slug()}</div>
      ${fixed||kids.length?'':F.sel('parent','spcParent',[['',t('spcParentNone')],...parents.map(c=>[c.slug,_spcCatName(c)])])}</div>
      ${F.blurb()}${F.img()}${F.chk('visible','spcVisible')}${F.seo()}
      <div class="sto-h" id="spc-fl-h">${esc(t('spcFiltersH'))}</div><div class="spc-chks" role="group" aria-labelledby="spc-fl-h">${flt}</div>
      <div class="sto-h">${esc(t('spcTplH'))}</div>
      <div class="spc-tpl"><div class="sto-kl" id="spc-tp-s">${esc(t('stoSpecs'))}</div><div class="spc-trs" role="group" aria-labelledby="spc-tp-s">${specs}</div>${add('specs',20)}
        <div class="sto-kl" id="spc-tp-k">${esc(t('stoKeySpecs'))}</div><div class="spc-trs spc-ics" role="group" aria-labelledby="spc-tp-k">${tp.keys.map((x,i)=>icSel('keys',STO_KS_IC,i,x,'stoKsIcon')).join('')}</div>${add('keys',6)}
        <div class="sto-kl" id="spc-tp-b">${esc(t('stoBox'))}</div><div class="spc-trs spc-ics" role="group" aria-labelledby="spc-tp-b">${tp.box.map((x,i)=>icSel('box',STO_BOX_IC,i,x,'stoBoxIcon')).join('')}</div>${add('box',12)}
        <div class="sto-grid2"><div class="form-group"><label for="spc-tw">${esc(t('stoWarranty'))}</label><input id="spc-tw" type="text" data-num inputmode="numeric" min="12" max="120" step="1" value="${esc(tp.warranty)}" data-on-input="${_on('_spcTplIn','warranty',_P('value'))}"></div>
          <div class="form-group"><label for="spc-ts">${esc(t('spcTplShip'))}</label><select id="spc-ts" data-on-change="${_on('_spcTplIn','ship',_P('value'))}">${[['',t('spcNotSet')],['yes',t('spcYes')],['no',t('spcNo')]].map(([v,w])=>`<option value="${v}"${tp.ship===v?' selected':''}>${esc(w)}</option>`).join('')}</select></div></div></div>`;
  return{t:D.isNew?t('spcCatNew'):t('spcCatEdit').replace('{0}',nm),body,
    acts:`${D.isNew||fixed?'':`<button type="button" class="btn-muted spc-del" data-on-click="${_on('_spcCatDelAsk')}"${D.busy?' disabled':''}>${esc(t('spcCatDel'))}</button>`}<button type="button" class="btn-secondary" data-on-click="${_on('_spcDlgClose')}"${D.busy||D.up?' disabled':''}>${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary" id="spc-save" data-on-click="${_on('_spcCatSave')}"${D.busy||D.up?' disabled aria-busy="true"':''}>${esc(t('saveBtn'))}</button>`};
}
function _spcTplDelBtn(list,i){return`<button type="button" class="btn-sm btn-muted" aria-label="${esc(t('stoRowDel').replace('{0}',i+1))}" data-on-click="${_on('_spcTplDel',list,i)}">&times;</button>`;}
function _spcTpl(list,i,k,v){const D=S._spcD;if(!D)return;const L=D.tpl[list];if(list==='specs'){if(L[i])L[i][k]=String(v??'');}else if(i<L.length)L[i]=String(v??'');}
function _spcTplAdd(list){const D=S._spcD;if(!D)return;const L=D.tpl[list];if(L.length>={specs:20,keys:6,box:12}[list])return;L.push(list==='specs'?{en:'',ar:''}:list==='keys'?'weight':'bike');_spcDlgDraw();}
function _spcTplDel(list,i){const D=S._spcD;if(!D)return;D.tpl[list].splice(i,1);_spcDlgDraw();}
function _spcTplIn(k,v){const D=S._spcD;if(D)D.tpl[k]=String(v??'');}
function _spcFlt(k,on){const D=S._spcD;if(!D)return;D.filters=D.filters.filter(x=>x!==k);if(on)D.filters.push(k);}
async function _spcCatSave(){
  const D=S._spcD;if(!D||D.k!=='cat'||D.busy||D.up)return;
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin())return _spcErr('adminOnlyMsg');
  const f=D.f,s=x=>String(x??'').trim(),L=_spc().cats||[],fixed=!D.isNew&&SPC_FIXED.includes(D.slug0),slug=fixed?D.slug0:s(f.slug).toLowerCase();
  if(!s(f.name_en))return _spcErr('spcErrName','spc-name_en');
  if(!_spcSlugOk(slug))return _spcErr(SPC_SLUG_RES.includes(slug)?'stoErrSlugRes':'stoErrSlug','spc-slug');
  if(slug!==D.slug0&&L.some(c=>c.slug===slug))return _spcErr('spcErrSlugTaken','spc-slug');
  const kids=D.isNew?[]:L.filter(c=>c.parent===D.slug0),par=fixed||kids.length?null:(s(f.parent)||null);
  if(par&&(par===D.slug0||par==='gift'||!L.some(c=>c.slug===par&&!c.parent)))return _spcErr('spcErrParent');
  const specs=[];
  for(const x of D.tpl.specs){const en=s(x.en),ar=s(x.ar);if(!en&&!ar)continue;if(!en)return _spcErr('stoErrRowEn');specs.push({en:en.slice(0,40),ar:ar.slice(0,40)||null});}
  const w=s(D.tpl.warranty),wm=w===''?null:Number(w);
  if(wm!=null&&!(Number.isInteger(wm)&&wm>=12&&wm<=120))return _spcErr('spcErrWarranty','spc-tw');
  const template={specs:specs.slice(0,20),keys:D.tpl.keys.filter(x=>STO_KS_IC[x]).slice(0,6),box:D.tpl.box.filter(x=>STO_BOX_IC[x]).slice(0,12),warranty_months:wm,ship_ksa:D.tpl.ship==='yes'?true:D.tpl.ship==='no'?false:null};
  if(new TextEncoder().encode(JSON.stringify(template)).length>5800)return _spcErr('spcErrBig');
  const row={slug,parent:par,..._spcCols(D),template,filters:SPC_FILTERS.filter(k=>D.filters.includes(k))};
  if(D.isNew)row.sort=Math.max(0,...L.map(c=>Number(c.sort)||0))+10;
  D.busy=true;D.err='';_spcDlgDraw();
  let r;try{r=D.isNew?await sb.from('store_categories').insert(row):await sb.from('store_categories').update(row).eq('slug',D.slug0);}catch(e){r={error:e};}
  D.busy=false;
  if(_spcRefused(r)||_writeErr(r,'store category')){if(S._spcD===D)_spcDlgDraw();return;}
  if(D.img0&&D.img0!==D.image)_catStorageRemove([D.img0]); // the photo it let go
  D.added=[];
  logAction(_lgw(()=>`${t('spcVCats')}: ${row.name_en}${!D.isNew&&slug!==D.slug0?' ('+D.slug0+' → '+slug+')':''}`),{k:'store',e:'store_category',id:slug});
  toast(t('spcSaved'));
  if(S._spcD===D){S._spcD=null;_spcDlgDraw();}
  await _stoCategoriesLoad(true);
  if(!D.isNew&&slug!==D.slug0)_stoProdLoad(true); // its products moved with it (on update cascade)
}
function _spcCatDelAsk(){const D=S._spcD;if(!D||D.k!=='cat'||D.isNew||D.busy||SPC_FIXED.includes(D.slug0))return;D.mode=D.mode==='del'?'':'del';D.err='';D.moveTo='';_spcDlgDraw();}
async function _spcCatDel(){
  const D=S._spcD;if(!D||D.k!=='cat'||D.isNew||D.busy||SPC_FIXED.includes(D.slug0))return;
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin())return _spcErr('adminOnlyMsg');
  if(_spcProdN(D.slug0)&&!D.moveTo)return _spcErr('spcErrMove','spc-move');
  D.busy=true;D.err='';_spcDlgDraw();
  let r;try{r=await sb.rpc('staff_store_category_delete',{p_slug:D.slug0,p_move_to:D.moveTo||null});}catch(e){r={error:e};}
  D.busy=false;
  if(r.error){if(S._spcD===D){D.err=_spcSay(r.error);_spcDlgDraw();}return;}
  const n=Number(r.data)||0;
  if(D.img0)_catStorageRemove([D.img0]);
  logAction(_lgw(()=>`${t('spcCatDel')}: ${D.f.name_en||D.slug0}${n?' → '+D.moveTo+' ('+n+')':''}`),{k:'store',e:'store_category',id:D.slug0});
  toast(_tnk('spcCatDeleted',n).replace('{0}',n));
  if(S._spcD===D){S._spcD=null;_spcDlgDraw();}
  await _stoCategoriesLoad(true);if(n)_stoProdLoad(true);
}

// ── Collections: store_collections and store_collection_items (admins write under RLS) ──
async function _stoCollsLoad(force){
  const Q=_spc();if(!sb||Q.lBusy||(Q.lGone&&!force)||(!force&&Q.lAt&&Date.now()-Q.lAt<6e4))return;
  Q.lBusy=true;Q.lAt=Date.now();
  let a,b;try{[a,b]=await Promise.all([sb.from('store_collections').select('*').order('sort').order('name_en'),_pagedAll(()=>sb.from('store_collection_items').select('collection,product_id,sort').order('sort').order('collection').order('product_id'))]);}catch(e){a={error:e};}
  Q.lBusy=false;
  const er=(a&&a.error)||(b&&b.error);
  if(er){Q.lErr=true;if(_stoMissing(er))Q.lGone=true;}
  else{const it={};(b.data||[]).forEach(x=>{(it[x.collection]=it[x.collection]||[]).push(x.product_id);});Q.lErr=false;Q.lGone=false;Q.colls=(a.data||[]).map(c=>({...c,items:it[c.slug]||[]}));}
  _spcPaint();
}
// The collections, each with its products' ids in their order (items); [] while they are read
function _stoColls(){return _spc().colls||[];}
function _spcCollKind(c){const k=SPC_KINDS.find(x=>x[0]===c.kind)||SPC_KINDS[0];return t(k[1]);}
function _spcCollsHtml(){
  _stoCollsLoad();_stoProdLoad();
  const Q=_spc();
  if(Q.lGone)return _emptyState(esc(t('spcCollNoDb')));
  if(!Q.colls)return Q.lErr?_loadErr(esc(t('errConnection')),_on('_stoCollsLoad',true)):skeletonList();
  if(!Q.colls.length)return _emptyState(esc(t('spcCollNone')),_spcRo()?{}:_stoEmptyAct('_spcCollOpen','spcCollNew',1));
  const ed=!_spcRo(),L=Q.colls,td=todayStr();
  return`<div class="spc-list">${L.map((c,i)=>{
    const what=c.kind==='manual'?_tn('spcProdN',(c.items||[]).length):c.kind==='sale'?t('spcUpToN').replace('{0}',c.max_items):_tn('cntLastDays',c.days);
    const when=c.starts_on||c.ends_on?[c.starts_on,c.ends_on].map(d=>d?shortDate(d):'…').join(' – '):'',off=(c.ends_on&&c.ends_on<td)||(c.starts_on&&c.starts_on>td);
    return`<div class="spc-row">${ed?_spcOrdBtns('_spcCollMove',c.slug,i,L.length,c.name_en):''}${_spcThumb(c.image)}
      <span class="spc-n"><b dir="auto">${esc(c.name_en||c.slug)}</b>${c.name_ar?`<span class="sto-muted" dir="rtl">${esc(c.name_ar)}</span>`:''}<span class="sto-muted"><bdi dir="ltr">${esc(c.slug)}</bdi></span></span>
      <span class="spc-meta">${esc(_spcCollKind(c))}<span class="sto-muted">${esc(what)}</span>${when?`<span class="sto-muted">${esc(when)}</span>`:''}</span>
      <span class="sto-pills-r">${c.on_store?_spcPill('sto-p-pub','spcOnStore'):''}${c.visible===false?_spcPill('sto-p-draft','spcHidden'):off?_spcPill('sto-p-draft','spcOutOfDates'):''}</span>
      ${ed?`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('spcEditN').replace('{0}',c.name_en||c.slug))}" data-on-click="${_on('_spcCollOpen',c.slug)}">${esc(t('spcEdit'))}</button>`:''}</div>`;}).join('')}</div>`;
}
function _spcCollMove(slug,d){
  if(_spcRo()){if(_roNow())_roRefusal();return;}
  const L=_spc().colls;if(!L)return;
  const i=L.findIndex(c=>c.slug===slug),j=i+d;if(i<0||j<0||j>=L.length)return;
  L.splice(j,0,L.splice(i,1)[0]);L.forEach((c,k)=>{c.sort=(k+1)*10;});
  renderStore();_spcSortLater('collections',L.map(c=>c.slug));
}
function _spcCollOpen(slug){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  if(_roNow()){_roRefusal();return;}
  const c=slug?_stoColls().find(x=>x.slug===slug):null;if(slug&&!c)return;
  _stoProdLoad();
  _spcDlgOpen({k:'coll',isNew:!c,slug0:c?c.slug:'',slugTouched:!!c,image:(c&&c.image)||'',img0:(c&&c.image)||'',q:'',items0:c?(c.items||[]).slice():[],items:c?(c.items||[]).slice():[],
    f:{..._spcBase(c),kind:c&&SPC_KINDS.some(k=>k[0]===c.kind)?c.kind:'manual',days:String(c?c.days:30),max_items:String(c?c.max_items:12),on_store:c?!!c.on_store:false,starts_on:(c&&c.starts_on)||'',ends_on:(c&&c.ends_on)||''}},c?'':'spc-name_en');
}
function _spcCollBody(D){
  const F=_spcF(D),f=D.f,nm=f.name_en||D.slug0,man=f.kind==='manual',last=D.items.length-1;
  const items=D.items.map((id,i)=>{const p=_stoProdById(id),n=p?_stoProdName(p):id;return`<div class="spc-it">${_spcThumb(p&&(p.images||[])[0])}<span class="spc-n"><b dir="auto">${esc(n)}</b>${p&&!p.published?`<span class="sto-muted">${esc(t('stoDraft'))}</span>`:''}</span>
    <span class="spc-ord"><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('spcUp').replace('{0}',n))}"${i?'':' disabled'} data-on-click="${_on('_spcItMove',i,-1)}">${_SPC_ARR(0)}</button><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('spcDown').replace('{0}',n))}"${i<last?'':' disabled'} data-on-click="${_on('_spcItMove',i,1)}">${_SPC_ARR(1)}</button></span>
    <button type="button" class="btn-sm btn-muted" aria-label="${esc(t('spcItDel').replace('{0}',n))}" data-on-click="${_on('_spcItDel',i)}">&times;</button></div>`;}).join('');
  const body=`${F.names()}${F.slug()}${F.blurb()}${F.img()}
    <div class="sto-grid3">${F.sel('kind','spcKind',SPC_KINDS.map(([k,l])=>[k,t(l)]))}${f.kind==='new'||f.kind==='best'?F.inp('days','spcDays',3,{type:'number',min:1,max:365}):''}${F.inp('max_items','spcMax',2,{type:'number',min:1,max:48})}</div>
    <div class="sto-grid2">${F.inp('starts_on','spcFrom',10,{type:'date',dir:'ltr'})}${F.inp('ends_on','spcTo',10,{type:'date',dir:'ltr'})}</div>
    <div class="spc-chks">${F.chk('on_store','spcOnStoreQ')}${F.chk('visible','spcVisible')}</div>
    ${man?`<div class="sto-h" id="spc-it-h">${esc(t('stoProducts'))} <span class="tab-badge">${D.items.length}</span></div>
      <div class="spc-its" role="group" aria-labelledby="spc-it-h">${items||`<div class="sto-muted">${esc(t('spcCollNoItems'))}</div>`}</div>
      <div class="search-wrap spc-q">${_artIcon('search',13)}<input id="spc-q" class="search-input" type="search" autocomplete="off" aria-label="${esc(t('spcCollSearch'))}" placeholder="${esc(t('spcCollSearch'))}" value="${esc(D.q)}" data-on-input="${_on('_spcCollQ',_P('value'))}"></div>
      <div id="spc-res" class="spc-res">${_spcCollRes(D)}</div>`:''}
    ${F.seo()}`;
  return{t:D.isNew?t('spcCollNew'):t('spcCollEdit').replace('{0}',nm),body,
    acts:`${D.isNew?'':`<button type="button" class="btn-muted spc-del" data-on-click="${_on('_spcCollDel')}"${D.busy?' disabled':''}>${esc(t('spcCollDel'))}</button>`}<button type="button" class="btn-secondary" data-on-click="${_on('_spcDlgClose')}"${D.busy||D.up?' disabled':''}>${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary" id="spc-save" data-on-click="${_on('_spcCollSave')}"${D.busy||D.up?' disabled aria-busy="true"':''}>${esc(t('saveBtn'))}</button>`};
}
// Products to add: what the search names (name, address, brand), not already in, the first 20
function _spcCollRes(D){
  const ws=String(D.q||'').trim().toLowerCase().split(/\s+/).filter(Boolean);if(!ws.length)return'';
  const P=(_sto().prods||[]).filter(p=>!D.items.includes(p.id)&&(h=>_sxHit(h,ws))([p.name_en,p.name_ar,p.slug,p.brand].filter(Boolean).join(' ').toLowerCase())).slice(0,20);
  if(!P.length)return`<div class="sto-muted">${esc(t('spcCollNoMatch'))}</div>`;
  return P.map(p=>`<button type="button" class="spc-add" data-on-click="${_on('_spcItAdd',p.id)}">${_spcThumb((p.images||[])[0])}<span class="spc-n"><b dir="auto">${esc(_stoProdName(p))}</b><span class="sto-muted">${esc(_stoCatLabel(p.category))}</span></span><span class="spc-plus">${esc(t('spcAdd'))}</span></button>`).join('');
}
function _spcCollQ(v){const D=S._spcD;if(!D)return;D.q=String(v??'');const h=document.getElementById('spc-res');if(h)h.innerHTML=_spcCollRes(D);}
function _spcItAdd(id){const D=S._spcD;if(!D||D.items.includes(id)||D.items.length>=200)return;D.items.push(id);_spcDlgDraw();_stoFocusLater('spc-dlg','spc-q');}
function _spcItDel(i){const D=S._spcD;if(!D)return;D.items.splice(i,1);_spcDlgDraw();}
function _spcItMove(i,d){const D=S._spcD;if(!D)return;const j=i+d;if(j<0||j>=D.items.length)return;D.items.splice(j,0,D.items.splice(i,1)[0]);_spcDlgDraw();}
async function _spcCollSave(){
  const D=S._spcD;if(!D||D.k!=='coll'||D.busy||D.up)return;
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin())return _spcErr('adminOnlyMsg');
  const f=D.f,s=x=>String(x??'').trim(),L=_stoColls(),slug=s(f.slug).toLowerCase(),int=x=>Number(s(x)),ymd=x=>/^\d{4}-\d\d-\d\d$/.test(x);
  if(!s(f.name_en))return _spcErr('spcErrName','spc-name_en');
  if(!_spcSlugOk(slug))return _spcErr(SPC_SLUG_RES.includes(slug)?'stoErrSlugRes':'stoErrSlug','spc-slug');
  if(slug!==D.slug0&&L.some(c=>c.slug===slug))return _spcErr('spcErrSlugTaken','spc-slug');
  const kind=SPC_KINDS.some(k=>k[0]===f.kind)?f.kind:'manual',days=kind==='new'||kind==='best'?int(f.days):int(f.days)||30,max=int(f.max_items);
  if(!(Number.isInteger(days)&&days>=1&&days<=365))return _spcErr('spcErrDays','spc-days');
  if(!(Number.isInteger(max)&&max>=1&&max<=48))return _spcErr('spcErrMax','spc-max_items');
  const fr=s(f.starts_on),to=s(f.ends_on);
  if((fr&&!ymd(fr))||(to&&!ymd(to))||(fr&&to&&to<fr))return _spcErr('spcErrDates','spc-ends_on');
  const row={slug,..._spcCols(D),kind,days,max_items:max,on_store:!!f.on_store,starts_on:fr||null,ends_on:to||null};
  if(D.isNew)row.sort=Math.max(0,...L.map(c=>Number(c.sort)||0))+10;
  D.busy=true;D.err='';_spcDlgDraw();
  let r;try{r=D.isNew?await sb.from('store_collections').insert(row):await sb.from('store_collections').update(row).eq('slug',D.slug0);}catch(e){r={error:e};}
  if(_spcRefused(r)||_writeErr(r,'store collection')){D.busy=false;if(S._spcD===D)_spcDlgDraw();return;}
  if(D.img0&&D.img0!==D.image)_catStorageRemove([D.img0]);
  D.added=[];D.img0=D.image;D.isNew=false;D.slug0=slug; // the row is saved: a refused product list below is saved again as an edit
  // a manual collection's products: those taken off, those added, then their order (staff_store_sort 'collection:<slug>')
  if(kind==='manual'){
    const gone=D.items0.filter(id=>!D.items.includes(id)),add=D.items.filter(id=>!D.items0.includes(id)),kept=D.items0.filter(id=>D.items.includes(id)),ctx='store collection items';
    // each step that lands is noted at once (items0, sortOwed): a save tried again after a later step failed does not insert the same rows twice
    let bad=!!gone.length&&await _wr(sb.from('store_collection_items').delete().eq('collection',slug).in('product_id',gone),ctx);
    if(!bad&&gone.length)D.items0=D.items0.filter(id=>!gone.includes(id));
    if(!bad&&add.length){bad=await _wr(sb.from('store_collection_items').insert(add.map(id=>({collection:slug,product_id:id,sort:(D.items.indexOf(id)+1)*10}))),ctx);if(!bad){D.items0=D.items0.concat(add);D.sortOwed=true;}}
    if(!bad&&D.items.length>1&&(D.sortOwed||add.length||kept.join()!==D.items.filter(id=>kept.includes(id)).join())){
      D.sortOwed=true;
      let o;try{o=await sb.rpc('staff_store_sort',{p_kind:'collection:'+slug,p_keys:D.items});}catch(e){o={error:e};}
      if(o.error){bad=true;D.err=_spcSay(o.error);}else D.sortOwed=false;
    }
    if(!bad)D.items0=D.items.slice();
    else{D.busy=false;if(S._spcD===D)_spcDlgDraw();await _stoCollsLoad(true);return;}
  }
  D.busy=false;
  logAction(_lgw(()=>`${t('spcVColls')}: ${row.name_en}`),{k:'store',e:'store_collection',id:slug});
  toast(t('spcSaved'));
  if(S._spcD===D){S._spcD=null;_spcDlgDraw();}
  await _stoCollsLoad(true);
}
function _spcCollDel(){
  const D=S._spcD;if(!D||D.k!=='coll'||D.isNew||D.busy)return;
  if(_roNow()){_roRefusal();return;}
  const slug=D.slug0,nm=D.f.name_en||slug;
  confirmDialog({title:t('spcCollDelQ').replace('{0}',nm),body:esc(t('spcCollDelBody')),confirmLabel:t('spcCollDel'),confirmClass:'btn-red',cancelLabel:t('stoBack'),onConfirm:async()=>{
    const r=await sb.from('store_collections').delete().eq('slug',slug);
    if(_writeErr(r,'store collection delete'))return;
    if(D.img0)_catStorageRemove([D.img0]);
    logAction(_lgw(()=>`${t('spcCollDel')}: ${nm}`),{k:'store',e:'store_collection',id:slug});
    toast(t('spcCollDeleted'));
    if(S._spcD===D){D.added=[];S._spcD=null;_spcDlgDraw();}
    await _stoCollsLoad(true);
  }});
}

// ── Settings: every store.* key the website and the database read (site_content), here since 2026-11-19 (it was Payments >
// Settings'). Admins change them; the others with the Store read them. Saved as the Website editor saves (_webRestore:
// site_content_history keeps each change), with an Undo. store.open only where orders exist (catalog mode never writes it).
function _spcSetLoad(){const Wb=_web();if(!Wb.loaded&&!Wb.busy)Promise.resolve(_webLoad()).then(()=>{_spc().set=null;_stoRepaint();},()=>{});}
function _spcSetVals(){
  const R=_web().rows,v=k=>R[k]?R[k].value:undefined,num=(k,d)=>{const x=v(k);return typeof x==='number'?String(x):String(d);};
  const ob=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{},str=x=>typeof x==='string'?x:'';
  // X02: delivery as the database charges it: Jeddah and the Kingdom offered only when "on" is true, pickup unless it is
  // false (X01); a fee not set is blank (the database charges 0), never a figure of the form's own
  const D=ob(v('store.delivery')),g=(z,k)=>ob(D[z])[k],fee=z=>typeof g(z,'fee')==='number'?String(g(z,'fee')):'';
  const lic=v('store.discountLicence'),sl=ob(v('store.slots')),ds=ob(v('store.districts')),cd=v('store.complaintsDays');
  const hd=ob(v('store.heading')),bn=ob(v('store.banner')),seo=ob(v('store.seo')),ss=ob(v('store.showStock')),nb=ob(v('store.newBadge')),so=v('store.sort'),pos=x=>typeof x==='number'&&x>0?String(x):'';
  return{open:v('store.open')===true,omin:num('store.orderMinutes',30),lic:typeof lic==='string'?lic:'',
    puOn:g('pickup','on')!==false,puDays:str(g('pickup','days')),jOn:g('jeddah','on')===true,jFee:fee('jeddah'),jDays:str(g('jeddah','days')),
    kOn:g('ksa','on')===true,kFee:fee('ksa'),kDays:str(g('ksa','days')),free:typeof D.freeOver==='number'&&D.freeOver>0?String(D.freeOver):'',
    low:num('store.lowStock',3),cdays:Number.isInteger(cd)?String(cd):'',tabby:v('store.tabby.on')===true,smsa:v('store.smsa.on')===true,look:v('store.addressLookup.on')===true,
    slOn:sl.on===true,slAhead:String(Number.isInteger(sl.ahead)?sl.ahead:6),slLead:String(Number.isInteger(sl.lead)?sl.lead:1),
    slSkip:(Array.isArray(sl.skip)?sl.skip:[5]).filter(d=>Number.isInteger(d)&&d>=0&&d<=6).sort(),
    slTimes:(Array.isArray(sl.times)?sl.times:[{id:'am',from:'09:00',to:'13:00'},{id:'pm',from:'16:00',to:'21:00'}]).map(x=>({id:str(ob(x).id),from:str(ob(x).from),to:str(ob(x).to)})),
    dsOn:ds.on===true,dsList:(Array.isArray(ds.list)?ds.list:[]).map(x=>({en:str(ob(x).en),ar:str(ob(x).ar)})),..._paySetVals2(v,ob,str),
    // the catalogue build's keys (CONTRACT.md section 10), as the website reads a key that is absent
    hTe:str(hd.title_en),hTa:str(hd.title_ar),hIe:str(hd.intro_en),hIa:str(hd.intro_ar),
    bnOn:bn.on===true,bnEn:str(bn.en),bnAr:str(bn.ar),bnLink:str(bn.link),bnTone:SPC_TONES.some(x=>x[0]===bn.tone)?bn.tone:'brand',bnFrom:str(bn.from),bnTo:str(bn.to),
    seoTe:str(seo.title_en),seoTa:str(seo.title_ar),seoDe:str(seo.desc_en),seoDa:str(seo.desc_ar),sort:SPC_SORTS.some(x=>x[0]===so)?so:'featured',
    ssOn:ss.on===true,ssUnder:String(Number.isInteger(ss.under)&&ss.under>0?ss.under:5),nbOn:nb.on===true,nbDays:String(Number.isInteger(nb.days)&&nb.days>0?nb.days:30),
    minO:pos(v('store.minOrder')),maxP:pos(v('store.maxPerOrder')),
    // round 2 (20261201235000): the Tabby line under bike prices (the Store's free delivery lines read freeOver above)
    tline:v('store.tabby_line')===true};
}
function _spcSetD(){return _setDraft(_spc(),'set',_spcSetVals);}
function _spcSetHtml(){
  _spcSetLoad();
  _draftReg('stoset','store',()=>{const Q=_spc();return !!Q.set&&_stoJs(Q.set)!==_stoJs(_spcSetVals());},()=>{_spc().set=null;}); // typed and not saved (s10, item 40)
  const Wb=_web();
  if(!Wb.loaded||Wb.busy&&!Object.keys(Wb.rows||{}).length)return Wb.err?_loadErr(esc(t('errConnection')),_on('_spcSetReload')):skeletonList();
  if(Wb.missing)return _emptyState(esc(t('stoNoDb')));
  if(Wb.err&&!Object.keys(Wb.rows||{}).length)return _loadErr(esc(t('errConnection')),_on('_spcSetReload'));
  const D=_spcSetD(),ro=_spcRo(),dis=ro?' disabled':'',full=S._storeMode!=='catalog';
  const chk=(id,k,l)=>`<label class="sto-chk" for="${id}"><input type="checkbox" id="${id}"${D[k]?' checked':''}${dis} data-on-change="${_on('_spcSetIn',k,_P('checked'))}"> <span>${esc(t(l))}</span></label>`;
  const num=(id,k,l,min,max,unit)=>`<div class="form-group pay-set-n"><label for="${id}">${esc(t(l))}${unit?` <span class="sto-muted">(${esc(t(unit))})</span>`:''}</label><input id="${id}" type="text" data-num inputmode="numeric" min="${min}" max="${max}" step="1" value="${esc(D[k])}"${dis} data-on-input="${_on('_spcSetIn',k,_P('value'))}"></div>`;
  const txt=(id,k,l,max,ph,dir,cnt)=>`<div class="form-group pay-set-n"><label for="${id}">${esc(t(l))}${cnt?` <span class="spc-cnt" id="spc-cnt-${k}" data-max="${max}">${String(D[k]).length}/${max}</span>`:''}</label><input id="${id}" type="text" maxlength="${max}" autocomplete="off"${dir?` dir="${dir}"`:''} value="${esc(D[k])}"${ph?` placeholder="${esc(ph)}"`:''}${dis} data-on-input="${_on('_spcSetIn',k,_P('value'))}"></div>`;
  const area=(id,k,l,max,dir,cnt)=>`<div class="form-group pay-set-n"><label for="${id}">${esc(t(l))}${cnt?` <span class="spc-cnt" id="spc-cnt-${k}" data-max="${max}">${String(D[k]).length}/${max}</span>`:''}</label><textarea id="${id}" rows="2" maxlength="${max}"${dir?` dir="${dir}"`:''}${dis} data-on-input="${_on('_spcSetIn',k,_P('value'))}">${esc(D[k])}</textarea></div>`;
  const sel=(id,k,l,opts)=>`<div class="form-group pay-set-n"><label for="${id}">${esc(t(l))}</label><select id="${id}"${dis} data-on-change="${_on('_spcSetIn',k,_P('value'))}">${opts.map(([v,w])=>`<option value="${v}"${D[k]===v?' selected':''}>${esc(t(w))}</option>`).join('')}</select></div>`;
  const date=(id,k,l)=>`<div class="form-group pay-set-n"><label for="${id}">${esc(t(l))}</label><input id="${id}" type="date" dir="ltr" value="${esc(D[k])}"${dis} data-on-input="${_on('_spcSetIn',k,_P('value'))}"></div>`;
  const rm=(list,i,l)=>ro?'':`<button type="button" class="btn-sm btn-muted" aria-label="${esc(l)}" data-on-click="${_on('_spcSetRowDel',list,i)}">&times;</button>`;
  const wd=d=>{try{return _fmtD(new Date(Date.UTC(2026,0,4+d)),{weekday:'short',timeZone:'UTC'});}catch(_){return String(d);}}; // 2026-01-04 is a Sunday
  const tms=list=>D[list].map((x,i)=>`<div class="pay-set-tm"><input type="time" aria-label="${esc(t('paySetSlFrom').replace('{0}',i+1))}" value="${esc(x.from)}"${dis} data-on-input="${_on('_spcSetRow',list,i,'from',_P('value'))}"><span aria-hidden="true">–</span><input type="time" aria-label="${esc(t('paySetSlTo').replace('{0}',i+1))}" value="${esc(x.to)}"${dis} data-on-input="${_on('_spcSetRow',list,i,'to',_P('value'))}">${rm(list,i,t('stoRowDel').replace('{0}',i+1))}</div>`).join('');
  const dists=D.dsList.map((x,i)=>`<div class="pay-set-tm"><input type="text" maxlength="60" aria-label="${esc(t('paySetDistEn').replace('{0}',i+1))}" value="${esc(x.en)}"${dis} data-on-input="${_on('_spcSetRow','dsList',i,'en',_P('value'))}"><input type="text" maxlength="60" dir="rtl" aria-label="${esc(t('paySetDistAr').replace('{0}',i+1))}" value="${esc(x.ar)}"${dis} data-on-input="${_on('_spcSetRow','dsList',i,'ar',_P('value'))}">${rm('dsList',i,t('stoRowDel').replace('{0}',i+1))}</div>`).join('');
  const addRow=(list,l,max)=>ro||D[list].length>=max?'':`<button type="button" class="btn-secondary btn-sm pay-set-add" data-on-click="${_on('_spcSetRowAdd',list)}">${esc(t(l))}</button>`;
  const days=(k,idp,l)=>`<div class="lk-ci-lbl" id="${idp}-l">${esc(t(l))}</div><div class="pay-set-days" role="group" aria-labelledby="${idp}-l">${[0,1,2,3,4,5,6].map(d=>`<label class="sto-chk" for="${idp}${d}"><input type="checkbox" id="${idp}${d}"${D[k].includes(d)?' checked':''}${dis} data-on-change="${_on('_spcSetSkip',d,_P('checked'),k)}"> <span>${esc(wd(d))}</span></label>`).join('')}</div>`;
  const sec=(n,l,body)=>`<section class="pay-set-sec" aria-labelledby="ss-h${n}"><h2 id="ss-h${n}">${esc(t(l))}</h2>${body}</section>`;
  const hist=(Wb.hist||[]).filter(h=>/^store\./.test(String(h.key||''))).slice(0,12);
  return`<div class="pay-set spc-set">
    ${sec(1,'spcSetPage',`${full?chk('ps-open','open','paySetStoreOpen'):''}
      <h3>${esc(t('spcHeading'))}</h3>
      <div class="pay-set-row">${txt('ss-hte','hTe','spcTitleEn',60,'','ltr')}${txt('ss-hta','hTa','spcTitleAr',60,'','rtl')}</div>
      <div class="pay-set-row">${area('ss-hie','hIe','spcIntroEn',300,'ltr')}${area('ss-hia','hIa','spcIntroAr',300,'rtl')}</div>
      <h3>${esc(t('spcBanner'))}</h3>
      ${chk('ss-bn','bnOn','spcBannerOn')}
      <div class="pay-set-row">${txt('ss-bne','bnEn','spcBannerEn',140,'','ltr')}${txt('ss-bna','bnAr','spcBannerAr',140,'','rtl')}</div>
      <div class="pay-set-row">${txt('ss-bnl','bnLink','spcBannerLink',300,'/store/…','ltr')}${sel('ss-bnt','bnTone','spcBannerTone',SPC_TONES)}</div>
      <div class="pay-set-row">${date('ss-bnf','bnFrom','spcFrom')}${date('ss-bnt2','bnTo','spcTo')}</div>
      <div class="spc-bn spc-bn-${esc(D.bnTone)}" id="spc-bnprev" role="img" aria-label="${esc(t('spcBannerPrev'))}"><span dir="auto">${esc((S.lang==='ar'&&D.bnAr?D.bnAr:D.bnEn)||t('spcBannerPrev'))}</span></div>
      <h3>${esc(t('spcSeoH'))}</h3>
      <div class="pay-set-row">${txt('ss-ste','seoTe','spcSeoTitleEn',70,'','ltr',1)}${txt('ss-sta','seoTa','spcSeoTitleAr',70,'','rtl',1)}</div>
      <div class="pay-set-row">${area('ss-sde','seoDe','spcSeoDescEn',170,'ltr',1)}${area('ss-sda','seoDa','spcSeoDescAr',170,'rtl',1)}</div>
      <h3>${esc(t('spcListing'))}</h3>
      <div class="pay-set-row">${sel('ss-sort','sort','spcSort',SPC_SORTS)}</div>
      ${chk('ss-ss','ssOn','spcShowStock')}<div class="pay-set-row">${num('ss-ssu','ssUnder','spcShowUnder',1,50,'')}</div>
      ${chk('ss-nb','nbOn','spcNewBadge')}<div class="pay-set-row">${num('ss-nbd','nbDays','spcNewDays',1,365,'paySetDays')}</div>`)}
    ${sec(2,'spcSetOrdering',`<div class="pay-set-row">${num('ss-min','minO','spcMinOrder',1,100000,'')}${num('ss-max','maxP','spcMaxPer',1,99,'')}</div>
      <div class="pay-set-row">${num('ps-omin','omin','paySetOrderMins',10,120,'paySetMins')}${num('ps-qd','qDays','paySetQDays',1,30,'paySetDays')}</div>`)}
    ${sec(3,'spcSetDelivery',`<h3>${esc(t('paySetDelivery'))}</h3>
      ${chk('ps-pu','puOn','stoFPickup')}<div class="pay-set-row">${txt('ps-pudays','puDays','paySetPuDays',5,'1-2','ltr')}</div>
      ${chk('ps-j','jOn','stoFJeddah')}<div class="pay-set-row">${num('ps-jfee','jFee','paySetJFee',0,1000,'')}${txt('ps-jdays','jDays','paySetJDays',10,'1-2','ltr')}</div>
      ${chk('ps-k','kOn','stoFKsa')}<div class="pay-set-row">${num('ps-kfee','kFee','paySetKFee',0,1000,'')}${txt('ps-kdays','kDays','paySetKDays',10,'4-7','ltr')}</div>
      <div class="pay-set-row">${num('ps-free','free','paySetFreeOver',0,100000,'')}</div>
      <h3>${esc(t('paySetSlots'))}</h3>
      ${chk('ps-sl','slOn','paySetSlotsOn')}
      <div class="pay-set-row">${num('ps-sla','slAhead','paySetSlAhead',1,14,'paySetDays')}${num('ps-sll','slLead','paySetSlLead',0,7,'paySetDays')}</div>
      ${days('slSkip','ps-sk','paySetSlSkip')}
      <div class="pay-set-list">${tms('slTimes')}</div>${addRow('slTimes','paySetSlAdd',4)}
      <h3>${esc(t('paySetDist'))}</h3>
      ${chk('ps-ds','dsOn','paySetDistOn')}
      <div class="pay-set-list">${dists}</div>${addRow('dsList','paySetDistAdd',150)}
      <h3 id="ps-h6">${esc(t('paySetHo'))}</h3>
      ${chk('ps-ho','hoOn','paySetHoOn')}
      <div class="pay-set-row">${num('ps-hom','hoMin','paySetHoMin',10,60,'paySetMins')}${num('ps-hoc','hoCap','paySetHoCap',1,10,'')}${num('ps-hoa','hoAhead','paySetSlAhead',1,14,'paySetDays')}</div>
      ${days('hoSkip','ps-hsk','paySetHoSkip')}
      <div class="pay-set-list" role="group" aria-labelledby="ps-h6">${tms('hoHrs')}</div>${addRow('hoHrs','paySetSlAdd',4)}
      <h3>${esc(t('paySetRm'))}</h3>
      ${chk('ps-rm','rmOn','paySetRmOn')}
      <div class="pay-set-row">${date('ps-rmf','rmFrom','paySetRmFrom')}${date('ps-rmt','rmTo','paySetRmTo')}</div>
      <div class="lk-ci-lbl" id="ps-rmt-l">${esc(t('paySetRmTimes'))}</div><div class="pay-set-list" role="group" aria-labelledby="ps-rmt-l">${tms('rmTimes')}</div>${addRow('rmTimes','paySetSlAdd',4)}
      <div class="lk-ci-lbl" id="ps-rmh-l">${esc(t('paySetRmHrs'))}</div><div class="pay-set-list" role="group" aria-labelledby="ps-rmh-l">${tms('rmHrs')}</div>${addRow('rmHrs','paySetSlAdd',4)}
      <h3>${esc(t('paySetOb'))}</h3>
      <div class="pay-set-row">${txt('ps-obe','obEn','paySetObEn',40,'','ltr')}${txt('ps-oba','obAr','paySetObAr',40,'','rtl')}${date('ps-obd','obDay','paySetObDay')}</div>
      <div class="pay-set-row">${date('ps-obp','obPu','paySetObPu')}${date('ps-obj','obJ','paySetObJ')}${date('ps-obk','obK','paySetObK')}</div>
      ${ro||!['obEn','obAr','obDay','obPu','obJ','obK'].some(k=>D[k])?'':`<button type="button" class="btn-secondary btn-sm pay-set-add" data-on-click="${_on('_spcSetObClear')}">${esc(t('clearWord'))}</button>`}
      <h3>${esc(t('spcChanges'))}</h3>
      ${chk('ps-sc','scOn','paySetSc')}<div class="pay-set-row">${num('ps-sch','scH','paySetScH',1,168,'')}${num('ps-scm','scMax','paySetScMax',1,5,'')}</div>
      ${chk('ps-sh','shOn','paySetSh')}<div class="pay-set-row">${num('ps-shd','shDays','paySetShDays',1,60,'paySetDays')}</div>
      ${chk('ps-pin','pinOn','paySetPin')}`)}
    ${sec(4,'spcSetDisc',`<div class="pay-set-row">${txt('ps-lic','lic','paySetLicence',60,'')}</div><div class="sto-muted">${esc(t('paySetLicenceNote'))}</div>`)}
    ${sec(5,'spcSetStock',`<div class="pay-set-row">${num('ps-low','low','paySetLow',1,50,'')}</div>`)}
    ${sec(6,'spcSetAfter',`<div class="pay-set-row">${num('ps-cdays','cdays','paySetCDays',1,30,'paySetDays')}</div>
      ${chk('ps-ck','ckOn','paySetCk')}<div class="pay-set-row">${num('ps-ckw','ckW','paySetCkW',1,52,'')}</div>`)}
    ${sec(7,'spcSetSwitches',`${chk('ps-co','coOn','paySetCompany')}${chk('ps-gcw','gcw','paySetGcw')}${chk('ps-lrn','lrnOn','paySetLearn')}${chk('ps-push','push','paySetPush')}
      ${chk('ps-tabby','tabby','paySetTabby')}${chk('ps-tline','tline','r2TabbyLine')}${chk('ps-smsa','smsa','paySetSmsa')}${chk('ps-look','look','paySetLookup')}`)}
    ${ro?'':`<div class="pay-set-acts"><button type="button" class="btn-secondary" data-on-click="${_on('_spcSetDiscard')}">${esc(t('paySetDiscard'))}</button><button type="button" class="btn-primary" id="ss-save" data-on-click="${_on('_spcSetSave')}">${esc(t('saveBtn'))}</button></div>`}
    ${hist.length?sec(8,'paySetHist',`<ul class="sto-tl">${hist.map(h=>`<li><span class="sto-muted">${esc(_stoWhen(h.changed_at))}</span> <b><bdi dir="ltr">${esc(h.key)}</bdi></b> <bdi dir="ltr">${esc(JSON.stringify(h.new_value===undefined?null:h.new_value).slice(0,140))}</bdi></li>`).join('')}</ul>`):''}
  </div>`;
}
// A field typed: the counters and the banner's preview follow without drawing the page again
function _spcSetIn(k,v){
  const D=_spcSetD();D[k]=typeof v==='boolean'?v:String(v??'');
  const c=document.getElementById('spc-cnt-'+k);if(c)c.textContent=String(D[k]).length+'/'+c.getAttribute('data-max');
  if(/^bn/.test(k)){const p=document.getElementById('spc-bnprev');if(p){p.className='spc-bn spc-bn-'+(SPC_TONES.some(x=>x[0]===D.bnTone)?D.bnTone:'brand');const s=p.firstElementChild;if(s)s.textContent=(S.lang==='ar'&&D.bnAr?D.bnAr:D.bnEn)||t('spcBannerPrev');}}
}
function _spcSetRow(list,i,k,v){const x=_spcSetD()[list][i];if(x)x[k]=String(v??'');}
function _spcSetRowAdd(list){const L=_spcSetD()[list];if(list==='dsList'){if(L.length<150)L.push({en:'',ar:''});}else if(L.length<4)L.push({id:'',from:'',to:''});renderStore();}
function _spcSetRowDel(list,i){_spcSetD()[list].splice(i,1);renderStore();}
function _spcSetSkip(d,on,k){k=k==='hoSkip'?k:'slSkip';const D=_spcSetD();D[k]=D[k].filter(x=>x!==d);if(on)D[k].push(d);D[k].sort();}
function _spcSetObClear(){const D=_spcSetD();['obEn','obAr','obDay','obPu','obJ','obK'].forEach(k=>{D[k]='';});renderStore();}
function _spcSetDiscard(){_spc().set=null;renderStore();}
function _spcSetReload(){const Wb=_web();Wb.loaded=false;Wb.err=null;_spcSetLoad();renderStore();}
// What the form says, as the website reads each key; an Error names the field (the checks Payments > Settings made)
function _spcSetNext(D,V0,full){
  const moved=(...ks)=>ks.some(k=>_stoJs(D[k])!==_stoJs(V0[k])),s=k=>String(D[k]||'').trim(),ymd=x=>/^\d{4}-\d\d-\d\d$/.test(x);
  const days=x=>{const v=String(x||'').trim();if(v&&!/^[0-9]{1,2}(-[0-9]{1,2})?$/.test(v))throw new Error(t('paySetDaysBad'));return v?{days:v}:{};}; // F28: pickup's too (working days until it is ready)
  const fee=(x,lbl)=>String(x??'').trim()===''?{}:{fee:_paySetInt(x,0,1000,lbl)}; // a fee left blank stays unset (the database charges 0)
  if(full&&D.open&&!D.puOn&&!D.jOn&&!D.kOn)throw new Error(t('paySetNoWay'));
  // Every key is written only when changed here, these three too (fix round 2026-11-19: the first save on a database without
  // them wrote the form's defaults for store.delivery and store.orderMinutes although nobody touched them; a key absent
  // stays absent, read as the website's and the database's default)
  const next={};
  if(full&&moved('open'))next['store.open']=!!D.open;
  if(moved('omin'))next['store.orderMinutes']=_paySetInt(D.omin,10,120,'paySetOrderMins');
  if(moved('lic'))next['store.discountLicence']=s('lic').slice(0,60)||null;
  if(moved('puOn','puDays','jOn','jFee','jDays','kOn','kFee','kDays','free')){
    const free=String(D.free).trim()===''||Number(D.free)===0?null:_paySetInt(D.free,0,100000,'paySetFreeOver');
    next['store.delivery']={pickup:{on:!!D.puOn,fee:0,...days(D.puDays)},jeddah:{on:!!D.jOn,...fee(D.jFee,'paySetJFee'),...days(D.jDays)},
      ksa:{on:!!D.kOn,...fee(D.kFee,'paySetKFee'),...days(D.kDays)},freeOver:free};
  }
  // the store build's keys: written only when changed here (a key the site reads as its default is left unset)
  if(moved('low'))next['store.lowStock']=_paySetInt(D.low,1,50,'paySetLow');
  if(moved('cdays'))next['store.complaintsDays']=String(D.cdays).trim()===''?null:_paySetInt(D.cdays,1,30,'paySetCDays');
  [['tabby','store.tabby.on'],['smsa','store.smsa.on'],['look','store.addressLookup.on'],['coOn','store.company.on'],['pinOn','store.pin.on'],['lrnOn','store.learning.on'],['push','store.push.on'],['gcw','store.giftCardWallet.on']].forEach(([k,key])=>{if(moved(k))next[key]=!!D[k];});
  if(moved('slOn','slAhead','slLead','slSkip','slTimes'))next['store.slots']=_paySetSlots(D);
  if(moved('dsOn','dsList'))next['store.districts']=_paySetDists(D);
  if(moved('ckOn','ckW'))next['store.checkup']={on:!!D.ckOn,weeks:_paySetInt(D.ckW,1,52,'paySetCkW')};
  if(moved('shOn','shDays'))next['store.sessionHandover']={on:!!D.shOn,days:_paySetInt(D.shDays,1,60,'paySetShDays')};
  if(moved('qDays'))next['store.quoteDays']=_paySetInt(D.qDays,1,30,'paySetQDays');
  if(moved('scOn','scH','scMax'))next['store.slotChange']={on:!!D.scOn,hours:_paySetInt(D.scH,1,168,'paySetScH'),max:_paySetInt(D.scMax,1,5,'paySetScMax')};
  if(moved('hoOn','hoMin','hoCap','hoAhead','hoSkip','hoHrs')){
    const hours=_paySetWin(D.hoHrs),skip=[...new Set(D.hoSkip)].sort();if(D.hoOn&&(!hours.length||skip.length>=7))throw new Error(t('paySetHoNone'));
    next['store.handover']={on:!!D.hoOn,minutes:_paySetInt(D.hoMin,10,60,'paySetHoMin'),cap:_paySetInt(D.hoCap,1,10,'paySetHoCap'),ahead:_paySetInt(D.hoAhead,1,14,'paySetSlAhead'),skip,hours};
  }
  if(moved('rmOn','rmFrom','rmTo','rmTimes','rmHrs')){
    const fr=s('rmFrom'),to=s('rmTo');if((fr||to||D.rmOn)&&!(ymd(fr)&&ymd(to)&&fr<=to))throw new Error(t('paySetRmBad'));
    next['store.ramadan']={on:!!D.rmOn,...(fr?{from:fr,to}:{}),times:_paySetWin(D.rmTimes,1),hours:_paySetWin(D.rmHrs)};
  }
  if(moved('obEn','obAr','obDay','obPu','obJ','obK')){
    const en=s('obEn'),dy=s('obDay'),by={};
    if(!['obEn','obAr','obDay','obPu','obJ','obK'].some(k=>s(k)))next['store.orderBy']=null;
    else{
      if(!en||!ymd(dy))throw new Error(t('paySetObBad'));
      for(const[w,k]of[['pickup','obPu'],['jeddah','obJ'],['ksa','obK']]){const x=s(k);if(!x)continue;if(!ymd(x)||x>dy)throw new Error(t('paySetObBad'));by[w]=x;}
      next['store.orderBy']={en:en.slice(0,40),ar:(s('obAr')||en).slice(0,40),day:dy,by};
    }
  }
  // the catalogue build's keys (CONTRACT.md section 10): a value left blank is null, an object with nothing in it is no key
  const some=o=>Object.values(o).some(x=>x!=null&&x!=='');
  if(moved('hTe','hTa','hIe','hIa')){const o={title_en:s('hTe').slice(0,60)||null,title_ar:s('hTa').slice(0,60)||null,intro_en:s('hIe').slice(0,300)||null,intro_ar:s('hIa').slice(0,300)||null};next['store.heading']=some(o)?o:null;}
  if(moved('bnOn','bnEn','bnAr','bnLink','bnTone','bnFrom','bnTo')){
    const en=s('bnEn'),lk=s('bnLink'),fr=s('bnFrom'),to=s('bnTo');
    if(D.bnOn&&!en)throw new Error(t('spcErrBanner'));
    if(lk&&!(/^\/(?!\/)\S{0,299}$/.test(lk)||/^https:\/\/\S{1,290}$/i.test(lk)))throw new Error(t('spcErrLink'));
    if((fr&&!ymd(fr))||(to&&!ymd(to))||(fr&&to&&to<fr))throw new Error(t('spcErrBnDates'));
    const o={on:!!D.bnOn,en:en.slice(0,140)||null,ar:s('bnAr').slice(0,140)||null,link:lk||null,tone:SPC_TONES.some(x=>x[0]===D.bnTone)?D.bnTone:'brand',from:fr||null,to:to||null};
    next['store.banner']=o.on||o.en||o.ar||o.link||o.from||o.to?o:null;
  }
  if(moved('seoTe','seoTa','seoDe','seoDa')){const o={title_en:s('seoTe').slice(0,70)||null,title_ar:s('seoTa').slice(0,70)||null,desc_en:s('seoDe').slice(0,170)||null,desc_ar:s('seoDa').slice(0,170)||null};next['store.seo']=some(o)?o:null;}
  if(moved('sort'))next['store.sort']=SPC_SORTS.some(x=>x[0]===D.sort)?D.sort:'featured';
  if(moved('ssOn','ssUnder'))next['store.showStock']={on:!!D.ssOn,under:_paySetInt(D.ssUnder,1,50,'spcShowUnder')};
  if(moved('nbOn','nbDays'))next['store.newBadge']={on:!!D.nbOn,days:_paySetInt(D.nbDays,1,365,'spcNewDays')};
  if(moved('minO'))next['store.minOrder']=s('minO')===''?null:_paySetInt(D.minO,1,100000,'spcMinOrder');
  if(moved('maxP'))next['store.maxPerOrder']=s('maxP')===''?null:_paySetInt(D.maxP,1,99,'spcMaxPer');
  if(moved('tline'))next['store.tabby_line']=!!D.tline;
  return next;
}
async function _spcSetSave(){
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  let next;try{const D=_spcSetD();next=_spcSetNext(D,_spc().set0||_spcSetVals(),S._storeMode!=='catalog');}catch(e){toast(String((e&&e.message)||e),'error');return;}
  const R=_web().rows,cur=k=>R[k]&&R[k].value!==undefined?R[k].value:null;
  const ch=Object.keys(next).filter(k=>_stoJs(next[k])!==_stoJs(cur(k)));
  if(!ch.length){toast(t('paySetNothing'),'info');return;}
  const prev=ch.map(k=>({key:k,value:cur(k)}));
  const b=document.getElementById('ss-save');if(b)b.disabled=true;
  const ok=await _webRestore(ch.map(k=>({key:k,value:next[k]})));
  if(!ok){if(b)b.disabled=false;return;}
  _spc().set=null;_sto().kAt=0;_stoKeysLoad(true); // the Store reads its keys again
  pushUndo(_lgw(()=>t('spcSetLog').replace('{0}',ch.join(', '))),async()=>{const r=await _webRestore(prev);_spc().set=null;_sto().kAt=0;_stoRepaint();return r;});
  logAction(_lgw(()=>`${t('spcSetLogT')}: ${ch.join(', ')}`),{k:'settings',e:'site_content',id:'store'});
  toast(t('paySetSaved'));
  _stoRepaint();
}

// ── Reports: staff_store_report over a period (products by state, stock and its value, by category, the stock moves, and
// where orders exist the sales), each table as a CSV ──
function _spcRepRange(){
  const R=_spc().rp,td=todayStr();
  if(R.p==='custom')return{from:R.from,to:R.to};
  if(R.p==='month')return{from:td.slice(0,8)+'01',to:td};
  return{from:_payDayBack((Number(R.p)||30)-1),to:td};
}
async function _spcRepLoad(force){
  const Q=_spc(),g=_spcRepRange(),key=g.from+'|'+g.to;
  if(!sb||Q.rBusy||Q.rGone||!g.from||!g.to||g.from>g.to||(!force&&Q.repKey===key&&(Q.rep||Q.rErr)))return;
  Q.rBusy=true;
  let r;try{r=await sb.rpc('staff_store_report',{p_from:g.from,p_to:g.to});}catch(e){r={error:e};}
  Q.rBusy=false;Q.repKey=key;
  if(r.error){Q.rErr=true;Q.rep=null;Q.rGone=_rpcAbsent(r.error);}else{Q.rErr=false;Q.rep=r.data&&typeof r.data==='object'&&!Array.isArray(r.data)?r.data:{};}
  _stoRepaint();
}
function _spcRepP(p){const R=_spc().rp;R.p=String(p);if(p==='custom'&&!R.from){R.from=_payDayBack(29);R.to=todayStr();}renderStore();}
function _spcRepD(k,v){_spc().rp[k]=String(v||'');renderStore();}
function _spcN(x){return Number(x)||0;}
function _spcR2(x){return Math.round(_spcN(x)*100)/100;}
function _spcCatOf(r){if(!r)return'';if(_spc().cats)return _stoCatLabel(r.slug);return(S.lang==='ar'&&r.name_ar?r.name_ar:r.name_en)||_stoCatLabel(r.slug);}
// The tables, as rows (the screen's and the CSV's): [header, ...lines]
function _spcRepRows(k){
  const d=_spc().rep||{},a=x=>Array.isArray(x)?x:[],sl=d.sales&&typeof d.sales==='object'?d.sales:null;
  if(k==='cat')return[[t('stoCategory'),t('stoSlug'),t('stoProducts'),t('spcUnits'),t('spcRetail'),t('spcCost')],...a(d.by_category).map(r=>[_spcCatOf(r),r.slug,_spcN(r.products),_spcN(r.units),_spcR2(r.retail),_spcR2(r.cost)])];
  if(k==='moves'){const m=d.moves&&typeof d.moves==='object'?d.moves:{};return[[t('spcReason'),t('spcUnits')],...Object.keys(SPC_RS).filter(x=>_spcN(m[x])).map(x=>[t(SPC_RS[x]),_spcN(m[x])])];}
  if(!sl)return[[]];
  if(k==='prod')return[[t('spcProduct'),t('spcUnits'),t('spcRevenue'),t('spcCost'),t('spcMargin')],...a(sl.by_product).map(r=>[String(r.name||_stoProdName(_stoProdById(r.product_id))||r.product_id||''),_spcN(r.units),_spcR2(r.revenue),r.cost==null?'':_spcR2(r.cost),r.cost==null?'':_spcR2(_spcN(r.revenue)-_spcN(r.cost))])];
  if(k==='scat')return[[t('stoCategory'),t('spcUnits'),t('spcRevenue')],...a(sl.by_category).map(r=>[_stoCatLabel(r.slug),_spcN(r.units),_spcR2(r.revenue)])];
  if(k==='day')return[[t('spcDay'),t('spcOrders'),t('spcRevenue')],...a(sl.by_day).map(r=>[String(r.day||''),_spcN(r.orders),_spcR2(r.revenue)])];
  return[[]];
}
function _spcRepCsv(k){
  const g=_spcRepRange(),rows=_spcRepRows(k);if(rows.length<2)return;
  _downloadCsv(`store-${k}-${g.from}-${g.to}.csv`,rows,t('spcVReports')+' · '+k);
}
function _spcRepTbl(k,l,money){
  const rows=_spcRepRows(k),h=rows[0]||[],L=rows.slice(1),csv=L.length&&_can('export')?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_spcRepCsv',k)}">${ICON_EXPORT} ${esc(t('spcCsv'))}</button>`:'';
  return`<section class="spc-sec" aria-labelledby="spc-r-${k}"><div class="spc-sh"><h2 id="spc-r-${k}">${esc(t(l))}</h2>${csv}</div>
    ${L.length?`<div class="table-wrapper"><table class="spc-tbl"><thead><tr>${h.map((x,i)=>`<th${i?' class="spc-num"':''}>${esc(x)}</th>`).join('')}</tr></thead>
      <tbody>${L.map(r=>`<tr>${r.map((x,i)=>i?`<td class="spc-num">${money&&money.includes(i)&&x!==''?_money(x):esc(String(x))}</td>`:`<td dir="auto">${esc(String(x))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    :`<div class="sto-muted">${esc(t('spcRepNone'))}</div>`}</section>`;
}
function _spcRepHtml(){
  _spcRepLoad();_stoCategoriesLoad();
  const Q=_spc(),R=Q.rp,g=_spcRepRange(),key=g.from+'|'+g.to;
  const pill=(k,l)=>`<button type="button" class="filter-pill${R.p===k?' active':''}" aria-pressed="${R.p===k}" data-on-click="${_on('_spcRepP',k)}">${esc(t(l))}</button>`;
  const head=`<div class="filter-bar"><div class="filter-row sto-pills">${pill('7','spc7d')}${pill('30','spc30d')}${pill('90','spc90d')}${pill('month','spcMonth')}${pill('custom','spcCustom')}</div>
    ${R.p==='custom'?`<div class="filter-row spc-range">${_fField(esc(t('payFrom')),`<input type="date" id="spc-rf" dir="ltr" aria-label="${esc(t('payFrom'))}" value="${esc(R.from)}" data-on-change="${_on('_spcRepD','from',_P('value'))}">`)}${_fField(esc(t('payTo')),`<input type="date" id="spc-rt" dir="ltr" aria-label="${esc(t('payTo'))}" value="${esc(R.to)}" data-on-change="${_on('_spcRepD','to',_P('value'))}">`)}</div>`:''}</div>`;
  if(Q.rGone)return head+_emptyState(esc(t('spcRepNoDb')));
  if(!g.from||!g.to||g.from>g.to)return head+_emptyState(esc(t('spcRepPick')));
  const d=Q.repKey===key?Q.rep:null;
  if(!d)return head+(Q.repKey===key&&Q.rErr?_loadErr(esc(t('errConnection')),_on('_spcRepLoad',true)):skeletonList());
  const ob=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{},P=ob(d.products),St=ob(d.stock),sl=d.sales&&typeof d.sales==='object'?d.sales:null;
  const card=(v,l,cls)=>`<div class="stat-card${cls?' '+cls:''}"><div class="stat-num">${v}</div><div class="stat-label">${esc(l)}</div></div>`;
  const retail=_spcN(St.retail),cost=_spcN(St.cost),mg=retail-cost,pct=x=>retail>0?' · '+Math.round(x/retail*1000)/10+'%':'',miss=_spcN(St.missing_cost);
  const days=sl&&Array.isArray(sl.by_day)?sl.by_day:[],top=Math.max(0,...days.map(x=>_spcN(x.revenue)));
  const bars=days.length?`<div class="spc-bars" role="list">${days.map(x=>`<div class="spc-bar-r" role="listitem"><span class="spc-bar-d">${esc(shortDate(String(x.day||'')))}</span><span class="spc-bar"><span class="spc-bar-f" data-cssv="${_cssv({'--w':(top?Math.max(1,Math.round(_spcN(x.revenue)/top*100)):0)+'%'})}"></span></span><span class="spc-bar-v">${_money(x.revenue)}<span class="sto-muted">${esc(_tn('spcOrdersN',_spcN(x.orders)))}</span></span></div>`).join('')}</div>`:'';
  const sr=sl?ob(sl):null,srev=sr?_spcN(sr.revenue):0;
  return head+`<div class="spc-rep">
    <section class="spc-sec" aria-labelledby="spc-r-p"><div class="spc-sh"><h2 id="spc-r-p">${esc(t('spcRepProducts'))}</h2></div>
      <div class="stats-row">${card(_spcN(P.total),t('spcAll'))}${card(_spcN(P.live),t('spcLive'))}${card(_spcN(P.preview),t('spcPreview'))}${card(_spcN(P.draft),t('stoDraft'))}${card(_spcN(P.scheduled),t('spcScheduled'))}</div></section>
    <section class="spc-sec" aria-labelledby="spc-r-s"><div class="spc-sh"><h2 id="spc-r-s">${esc(t('spcRepStock'))}</h2></div>
      <div class="stats-row">${card(_spcN(d.variants),t('spcVariants'))}${card(_spcN(d.units),t('spcUnits'))}${card(_spcN(d.low),t('stoLowStock'))}${card(_spcN(d.out),t('stoSoldOut'))}</div>
      <div class="stats-row">${card(_money(retail),t('spcRetail'))}${card(_money(cost),t('spcCost'))}${card(_money(mg)+esc(pct(mg)),t('spcMargin'))}${card(miss,t('spcNoCost'),miss?'spc-warn-c':'')}</div></section>
    ${_spcRepTbl('cat','spcRepByCat',[4,5])}
    ${_spcRepTbl('moves','spcRepMoves')}
    ${sr?`<section class="spc-sec" aria-labelledby="spc-r-sl"><div class="spc-sh"><h2 id="spc-r-sl">${esc(t('spcRepSales'))}</h2></div>
      <div class="stats-row">${card(_spcN(sr.orders),t('spcOrders'))}${card(_spcN(sr.units),t('spcUnitsSold'))}${card(_money(srev),t('spcRevenue'))}${card(_money(sr.cost),t('spcCost'))}${card(_money(sr.margin)+esc(srev>0?' · '+Math.round(_spcN(sr.margin)/srev*1000)/10+'%':''),t('spcMargin'))}</div></section>
      ${_spcRepTbl('prod','spcRepByProd',[2,3,4])}${_spcRepTbl('scat','spcRepSalesCat',[2])}
      <section class="spc-sec" aria-labelledby="spc-r-day"><div class="spc-sh"><h2 id="spc-r-day">${esc(t('spcRepByDay'))}</h2>${days.length&&_can('export')?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_spcRepCsv','day')}">${ICON_EXPORT} ${esc(t('spcCsv'))}</button>`:''}</div>
        ${bars||`<div class="sto-muted">${esc(t('spcRepNone'))}</div>`}</section>`:''}
  </div>`;
}
