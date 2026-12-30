async function _webEdLoad(){
  const E=_webEd();if(E.loading)return;E.loading=true;E.err=null;
  try{
    const r=await fetch(SITE_SCHEMA_URL,{cache:'no-store'});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const j=await r.json();
    if(!j||!Array.isArray(j.pages))throw new Error('bad schema');
    E.schema=j.pages;E.fields={};
    j.pages.forEach(p=>(p.sections||[]).forEach(s=>(s.fields||[]).forEach(f=>{E.fields[p.page+'.'+s.id+'.'+f.id]=f;})));
    if(!j.pages.some(p=>p.page===E.page))E.page=(j.pages[0]||{}).page||'';
  }catch(e){E.err=e;}
  E.loading=false;
  if(S.view==='staff'&&S.staffTab==='website')renderWebsite();
}
// The website's own names come in English and Arabic: Arabic on the Arabic page only. _isRtl() is true
// in Urdu too, where it showed the editor's pages and fields in Arabic (2026-10-05).
const _webLbl=l=>(l&&typeof l==='object')?((S.lang==='ar'?l.ar:l.en)||l.en||''):String(l||'');
function _webDefStored(f){
  switch(f.type){
    case 'text':case 'longtext':return{en:(f.def&&f.def.en)||'',ar:(f.def&&f.def.ar)||''};
    case 'image':return{url:f.def||''};
    case 'link':return{href:f.def||''};
    case 'list':return JSON.parse(JSON.stringify(f.def||[]));
    default:return f.def;
  }
}
// What the form shows: the unsaved edit, else what is saved, else the design's default. An edit
// of null is "back to the original" (the row goes on save).
function _webEdCur(k){
  const E=_webEd(),f=E.fields[k];if(!f)return undefined;
  if(E.edits[k]!==undefined&&E.edits[k]!==null)return E.edits[k];
  if(E.edits[k]===null)return _webDefStored(f);
  const row=_web().rows[k];
  return row?row.value:_webDefStored(f);
}
function _webEdApply(f,cur,lang,v){
  switch(f.type){
    case 'text':case 'longtext':{const o=Object.assign({en:'',ar:''},(cur&&typeof cur==='object')?cur:{});o[lang]=String(v);if(lang!=='en'&&lang!=='ar'&&!o[lang].trim())delete o[lang];return o;}
    case 'link':return{href:String(v).trim()};
    case 'image':return{url:String(v)};
    case 'number':return v===''?NaN:Number(v); // empty is refused as a bad number (null is "back to Original": the row went)
    case 'toggle':return !!v;
  }
  return v;
}
// One keystroke: the edit is kept, nothing is repainted (the caret stays), the Save button follows.
function _webEdInput(k,i,fid,lang,v){
  const E=_webEd(),f=E.fields[k];if(!f)return;
  let cur=JSON.parse(JSON.stringify(_webEdCur(k)??null));
  if(i<0)cur=_webEdApply(f,cur,lang,v);
  else{
    const itf=(f.item||[]).find(x=>x.id===fid);if(!itf||!Array.isArray(cur)||!cur[i])return;
    cur[i]=Object.assign({},cur[i]);
    cur[i][fid]=_webEdApply(itf,cur[i][fid]!==undefined?cur[i][fid]:_webDefStored(itf),lang,v);
  }
  E.edits[k]=cur;
  _webEdSyncSave(k.split('.').slice(0,2).join('.'));
}
// A list put back to its original moves its items as a removal does: not while a photo is on its way to one of them.
function _webEdOriginal(k){const E=_webEd(),f=E.fields[k];if(E.busy[k]&&f&&f.type==='list'){toast(t('webEdUploading'),'info');return;}E.edits[k]=null;_webEdSweep();renderWebsite();}
// A photo uploaded into a section and then left unsaved (discarded, put back to Original, its item removed, another photo
// put over it) goes from the bucket with its two copies (full review 2026-12-22, app64-8). E.nf holds the uploads no save
// has taken yet. A photo that was saved stays, also once replaced: Undo and the history's Put back can still point at it.
async function _webEdSweep(){
  const E=_webEd();if(!E.nf||!E.nf.length)return;
  const held=JSON.stringify(E.edits),gone=E.nf.filter(p=>!held.includes('/media/'+p));
  if(!gone.length)return;
  E.nf=E.nf.filter(p=>!gone.includes(p));
  try{await sb.storage.from('site').remove(gone.flatMap(p=>[p,...[640,1280].map(w=>p.replace(/\.(jpg|png)$/,'.w'+w+'.webp'))]));}catch(_){}
}
function _webEdList(k,op,i){
  const E=_webEd(),f=E.fields[k];if(!f||f.type!=='list')return;
  // A photo on its way up lands on item i as it was picked: moving or removing items before it lands
  // put it on another item, or dropped it after "uploaded" (bug hunt 2026-10-28). Adding at the end moves nothing.
  if(E.busy[k]&&op!=='add'){toast(t('webEdUploading'),'info');return;}
  const cur=JSON.parse(JSON.stringify(_webEdCur(k)||[]));
  if(op==='add'){if(cur.length>=f.maxItems)return;const it={};(f.item||[]).forEach(x=>{it[x.id]=_webDefStored(x);});cur.push(it);}
  else if(op==='del')cur.splice(i,1);
  else if(op==='top'&&i>0)cur.unshift(...cur.splice(i,1));
  else if(op==='up'&&i>0)[cur[i-1],cur[i]]=[cur[i],cur[i-1]];
  else if(op==='down'&&i<cur.length-1)[cur[i+1],cur[i]]=[cur[i],cur[i+1]];
  E.edits[k]=cur;if(op==='del')_webEdSweep();renderWebsite();
}
function _webEdSecKeys(page,sec){return(sec.fields||[]).map(f=>page+'.'+sec.id+'.'+f.id);}
function _webEdDirty(page,sec){const E=_webEd();return _webEdSecKeys(page,sec).some(k=>E.edits[k]!==undefined);}
// A photo of the section still on its way up (E.busy[field] counts them): its Save and Discard wait for it.
function _webEdUploading(page,sec){const E=_webEd();return _webEdSecKeys(page,sec).some(k=>E.busy[k]>0);}
function _webEdSyncSave(secKey){
  const E=_webEd();const [page,sid]=secKey.split('.');
  const pg=(E.schema||[]).find(p=>p.page===page),sec=pg&&(pg.sections||[]).find(s=>s.id===sid);if(!sec)return;
  const dirty=_webEdDirty(page,sec),busy=!!E.busy[secKey],held=busy||_webEdUploading(page,sec);
  document.querySelectorAll(`[data-web-save="${secKey}"]`).forEach(b=>{b.disabled=!dirty||held;b.textContent=busy?t('webSaving'):t('publishBtn');});
  document.querySelectorAll(`[data-web-discard="${secKey}"]`).forEach(b=>{b.disabled=!dirty||held;});
}
function _webEdDiscard(secKey){
  const E=_webEd();const [page,sid]=secKey.split('.');
  const pg=(E.schema||[]).find(p=>p.page===page),sec=pg&&(pg.sections||[]).find(s=>s.id===sid);if(!sec)return;
  _webEdSecKeys(page,sec).forEach(k=>{delete E.edits[k];});_webEdSweep();renderWebsite();
}
// A value is checked against its field before anything is sent: the website checks again and
// shows its default for anything malformed, but staff should hear about it here.
function _webSafeUrl(u){return u===''||/^\/(?!\/)/.test(u)||/^https:\/\//i.test(u)||/^(mailto|tel):/i.test(u);}
function _webEdCheck(f,v){
  switch(f.type){
    case 'text':case 'longtext':
      if(!v||typeof v!=='object')return t('webEdBad');
      if(String(v.en||'').length>f.max||String(v.ar||'').length>f.max)return t('webErrLong').replace('{0}',_webLbl(f.label)).replace('{1}',String(f.max));
      return '';
    case 'link':return _webSafeUrl(String((v&&v.href)||''))?'':t('webEdBadLink').replace('{0}',_webLbl(f.label));
    case 'image':return _webSafeUrl(String((v&&v.url)||''))?'':t('webEdBad');
    case 'number':
      if(v===null||!Number.isFinite(v))return t('webEdBadNumber').replace('{0}',_webLbl(f.label));
      if((f.min!==undefined&&v<f.min)||(f.max!==undefined&&v>f.max))return t('webEdBadNumber').replace('{0}',_webLbl(f.label));
      return '';
    case 'toggle':return typeof v==='boolean'?'':t('webEdBad');
    case 'date':return v===''||/^\d{4}-\d\d-\d\d$/.test(String(v))?'':t('webEdBad');
    case 'list':{
      if(!Array.isArray(v)||v.length>f.maxItems)return t('webEdBad');
      for(const it of v)for(const x of (f.item||[])){const m=_webEdCheck(x,it[x.id]!==undefined?it[x.id]:_webDefStored(x));if(m)return m;}
      return '';
    }
  }
  return '';
}
async function _webEdSave(secKey){
  const E=_webEd();if(E.busy[secKey])return;
  const [page,sid]=secKey.split('.');
  const pg=(E.schema||[]).find(p=>p.page===page),sec=pg&&(pg.sections||[]).find(s=>s.id===sid);if(!sec)return;
  // Not while one of its photos is on its way up: it landed mid-save and the save's tidy-up below dropped it,
  // after "Photo uploaded" and "Saved" both showed (bug hunt 2026-11-10).
  if(_webEdUploading(page,sec)){toast(t('webEdUploading'),'info');return;}
  const keys=_webEdSecKeys(page,sec).filter(k=>E.edits[k]!==undefined);if(!keys.length)return;
  for(const k of keys){if(E.edits[k]===null)continue;const m=_webEdCheck(E.fields[k],E.edits[k]);if(m){toast(m,'error');return;}}
  const rows=_web().rows,prev=keys.map(k=>({key:k,value:rows[k]?rows[k].value:null}));
  const up=keys.filter(k=>E.edits[k]!==null).map(k=>({key:k,value:E.edits[k],updated_by:_opName()||null}));
  const del=keys.filter(k=>E.edits[k]===null&&rows[k]);
  const sent=Object.fromEntries(keys.map(k=>[k,E.edits[k]]));
  E.busy[secKey]=true;_webEdSyncSave(secKey);
  // The photos sent leave E.nf before the request (full review 2026-12-25, app-13#2): Original, a removed item or leaving the
  // section while it saved swept them from the bucket, and the save then put them live. Back on it when surely refused.
  const sv=JSON.stringify(sent),mine=(E.nf||[]).filter(p=>sv.includes('/media/'+p));E.nf=(E.nf||[]).filter(p=>!mine.includes(p));
  let r={error:null};
  try{
    if(up.length)r=await sb.from('site_content').upsert(up);
    if(r.error&&_errSure(r.error)){E.nf=E.nf.concat(mine);_webEdSweep();}
    if(!r.error&&del.length)r=await sb.from('site_content').delete().in('key',del);
  }catch(e){r={error:e};}
  E.busy[secKey]=false;
  if(r.error&&/value_size/.test(String(r.error.message||''))){toast(t('webEdTooLong'),'error');_webEdSyncSave(secKey);return;}
  if(_writeErr(r,'website editor save')){_webEdSyncSave(secKey);return;}
  // Only what was sent is done with: an edit made while it saved (typed, or a photo that landed) stays unsaved.
  keys.forEach(k=>{if(E.edits[k]===sent[k])delete E.edits[k];});
  pushUndo(t('webSavedLog').replace('{0}',_webLbl(pg.label)+' · '+_webLbl(sec.label)),()=>_webRestore(prev));
  toast(t('webSaved'));
  _web().busy=false;await _webLoad(keys);
}
function _webEdPick(k,i,fid){
  const inp=document.createElement('input');inp.type='file';inp.accept='image/jpeg,image/png,image/webp,image/avif';
  inp.onchange=()=>{const f=inp.files&&inp.files[0];if(f)_webEdUpload(f,k,i,fid);};
  inp.click();
}
async function _webShrink(file){
  const bmp=await createImageBitmap(file);
  const sc=Math.min(1,2000/Math.max(bmp.width,bmp.height));
  const w=Math.max(1,Math.round(bmp.width*sc)),h=Math.max(1,Math.round(bmp.height*sc));
  const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(bmp,0,0,w,h);
  // Keeps a transparent background (the hero bike). A PNG is read whole, so a small cut-out is not missed; an opaque PNG
  // photo goes as a JPEG (bug hunt 2026-11-11, app40-2): kept a PNG it came out over the 5 MB limit. A WebP or AVIF is
  // read the same way (full review 2026-12-22, app64-9): on a 64 px copy a thin see-through part was missed, and
  // drawn into a JPEG it came out black.
  let png=false;
  if(file.type!=='image/jpeg'){try{const d=c.getContext('2d').getImageData(0,0,w,h).data;for(let i=3;i<d.length;i+=4)if(d[i]<255){png=true;break;}}catch(_){png=true;}}
  const type=png?'image/png':'image/jpeg';
  const blob=await new Promise(r=>c.toBlob(r,type,.85));
  return{blob,type,ext:png?'png':'jpg',bmp};
}
// The website asks for a photo at the size it draws it (mm-platform lib/img.ts, /media/...?w=640):
// a 640 and a 1280 px WebP are saved beside the photo, named <photo>.w640.webp. A browser that
// cannot write WebP hands back a PNG instead; then no copy is saved and the website shows the photo.
async function _webVariant(bmp,w){
  if(!bmp||bmp.width<=w)return null;
  const c=document.createElement('canvas');c.width=w;c.height=Math.max(1,Math.round(bmp.height*w/bmp.width));
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  const b=await new Promise(r=>c.toBlob(r,'image/webp',.78));
  return b&&b.type==='image/webp'?b:null;
}
// One photo into the site's bucket with its two smaller copies: {path}, or {why} it was not taken. For one photo and for many.
async function _webPhPut(file,page){
  if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type))return{why:'webEdUploadType'};
  try{
    const{blob,type,ext,bmp}=await _webShrink(file);
    if(!blob||blob.size>5*1024*1024){try{bmp.close();}catch(_){}return{why:'webEdUploadBig'};}
    const path=page+'/'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
    const{error}=await sb.storage.from('site').upload(path,blob,{contentType:type,upsert:false,cacheControl:'31536000'});
    if(error)throw error;
    // The smaller copies are a convenience: one that fails to save only means the full photo is sent.
    for(const w of [640,1280]){try{const v=await _webVariant(bmp,w);if(v)await sb.storage.from('site').upload(path.replace(/\.(jpg|png)$/,'.w'+w+'.webp'),v,{contentType:'image/webp',upsert:false,cacheControl:'31536000'});}catch(_){}}
    try{bmp.close();}catch(_){} // the decoded photo held its full size in memory until collected
    return{path};
  }catch(e){try{_logError('website upload: '+((e&&e.message)||e),'website',true);}catch(_){}return{why:'webEdUploadErr'};}
}
async function _webEdUpload(file,k,i,fid){
  const E=_webEd(),page=k.split('.')[0],sk=k.split('.').slice(0,2).join('.');
  if((E.ph||{})[k]&&E.ph[k].on){toast(t('webEdUploading'),'info');return;} // many on their way: they move this item when they land
  if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)){toast(t('webEdUploadType'),'error');return;}
  // Counted, not a flag: of two photos on their way up in one list, the first to land let items be moved or
  // removed under the second, which then went on another item (bug hunt 2026-11-10). Save and Discard wait too.
  E.busy[k]=(E.busy[k]||0)+1;_webEdSyncSave(sk);toast(t('webEdUploading'),'info');
  try{
    const{path,why}=await _webPhPut(file,page);
    if(!path){toast(t(why),'error');return;}
    // A reload still on its way (a Save just ended) holds the rows from before that save: the photo waits for it,
    // or it was put on the text from before the save, and on a new item it was dropped (bug hunt 2026-11-10).
    for(let n=0;_web().busy&&n<150;n++)await new Promise(r=>setTimeout(r,100));
    const was=E.edits[k];_webEdInput(k,i,fid,'','/media/'+path);
    if(E.edits[k]===was){ // its item is no longer there: not "uploaded", and the file goes again
      toast(t('webEdUploadErr'),'error');
      try{await sb.storage.from('site').remove([path,...[640,1280].map(w=>path.replace(/\.(jpg|png)$/,'.w'+w+'.webp'))]);}catch(_){}
      return;
    }
    (E.nf=E.nf||[]).push(path);_webEdSweep(); // the unsaved photo this one went over goes
    renderWebsite();
    toast(t('webEdUploaded'));
  }catch(e){toast(t('webEdUploadErr'),'error');try{_logError('website upload: '+((e&&e.message)||e),'website',true);}catch(_){}}
  finally{E.busy[k]=Math.max(0,(E.busy[k]||0)-1);_webEdSyncSave(sk);}
}
// The words typed and not published yet, kept for this admin's own preview (site_draft_put, 20261231171700): the website lays
// them over the live ones there alone. '' = the preview shows the live words (nothing typed, or a database without it).
async function _webDraftPut(){
  const E=_webEd(),p={};
  Object.keys(E.edits||{}).forEach(k=>{const f=(E.fields||{})[k],v=E.edits[k];if(f&&v!==undefined&&(v===null||!_webEdCheck(f,v)))p[k]=v;});
  if(!Object.keys(p).length)return'';
  let r;try{r=await sb.rpc('site_draft_put',{p});}catch(e){r={error:e};}
  if(r&&r.error&&!_rpcAbsent(r.error))toast(t('errConnection'),'error');
  return r&&!r.error&&r.data&&r.data.ok===true?'&draft=1':'';
}
const _webTyped=()=>Object.keys(_webEd().edits||{}).length>0;
// Opens the website as staff see it before visitors do; `to` ('/club') opens that page instead
// of Home (the website accepts only a plain page path there).
async function _webPreview(to){
  // with words to send first, the tab opens on the tap itself: Safari refuses one opened after a wait
  let w=null;if(_webTyped()){w=window.open('','_blank');if(w)try{w.opener=null;}catch(_){}}
  try{
    const r=await sb.auth.getSession();const tok=r&&r.data&&r.data.session&&r.data.session.access_token;
    if(!tok){if(w)w.close();toast(t('webPreviewNoSession'),'error');return;}
    const u=_webPreviewUrl(tok,to)+await _webDraftPut();
    if(w)w.location.replace(u);else window.open(u,'_blank','noopener');
  }catch(e){if(w)w.close();toast(t('webPreviewNoSession'),'error');}
}
function _webPreviewUrl(tok,to){return SITE_URL+'/'+(S.lang==='ar'?'ar':'en')+'/preview#t='+encodeURIComponent(tok)+(to?'&to='+encodeURIComponent(to):'');}
// The same preview on an iPhone's screen (390 x 844 CSS pixels, an iPhone 14/15/16): the website
// draws its phone layout inside the frame, and the frame is scaled down whole when the window is
// shorter than the phone, so the site still sees a 390-pixel-wide screen. The website lets
// staff.micromobility.sa frame it (mm-platform next.config.ts frame-ancestors).
function _on__webPhonePreview_1(event,el){if(event.target===el)closeConfirm()}
function _on__webPhonePreview_2(event,el){const to=el.getAttribute('data-to')||'';closeConfirm();_webPreview(to);}
async function _webPhonePreview(to){
  let tok='';
  try{const r=await sb.auth.getSession();tok=r&&r.data&&r.data.session&&r.data.session.access_token;}catch(_){}
  if(!tok){toast(t('webPreviewNoSession'),'error');return;}
  const dr=await _webDraftPut(),m=document.getElementById('confirm-modal');if(!m)return;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__webPhonePreview_1",_EV,_EL)}">
    <div class="confirm-box web-phone-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-webphone">
      <div class="chrome-dh12">
        <div class="chrome-dt" id="dlgt-webphone">${t('webPhoneTitle')}</div>
        <button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button>
      </div>
      <div class="web-phone-fit"><div class="web-phone"><iframe class="web-phone-screen" title="${esc(t('webPhoneTitle'))}" referrerpolicy="strict-origin-when-cross-origin"></iframe></div></div>
      <div class="chrome-dact">
        <button type="button" class="btn-secondary" data-to="${esc(to||'')}" data-on-click="${_on("_on__webPhonePreview_2",_EV,_EL)}">${t('webPhoneFull')}</button>
        <button type="button" class="btn-primary" data-on-click="${_on("closeConfirm")}">${t('closeBtn')}</button>
      </div>
    </div>
  </div>`;
  const fr=m.querySelector('.web-phone-screen');if(fr)fr.src=_webPreviewUrl(tok,to)+dr;
  _webPhoneFit();
  if(!_webPhonePreview._rs){_webPhonePreview._rs=true;window.addEventListener('resize',_webPhoneFit);}
}
function _webPhoneFit(){
  const fit=document.querySelector('#confirm-modal .web-phone-fit');if(!fit)return;
  // the phone with its bezel is 414 x 868; room is left for the title, the buttons and the margins
  const s=Math.min(1,(window.innerHeight-170)/868,(window.innerWidth-48)/414);
  fit.style.setProperty('--wpp-s',String(Math.max(.4,s)));
}
// A redraw of the whole section keeps the field being typed in, with its caret (full review 2026-12-22, app64-6): a photo
// landing mid-word redrew the editor, and the caret went to the field's end or the keyboard closed.
function _webPaint(el,html){
  const a=document.activeElement,id=a&&a.id&&el.contains(a)&&/^(INPUT|TEXTAREA)$/.test(a.tagName)?a.id:'';let sel=null;
  if(id)try{if(typeof a.selectionStart==='number')sel=[a.selectionStart,a.selectionEnd];}catch(_){}
  el.innerHTML=html;
  if(!id)return;
  const n=document.getElementById(id);
  if(n&&n!==document.activeElement)try{n.focus({preventScroll:true});if(sel&&n.setSelectionRange)n.setSelectionRange(sel[0],sel[1]);}catch(_){}
}
const _webAbs=u=>/^\//.test(String(u||''))?SITE_URL+u:String(u||'');
// The website's other fourteen languages (mm-platform src/i18n/locales.ts). Staff may write a text
// in any of them; one left empty shows the website's own translation of the English. Not offered
// for a field that is one value in every language (mono) or English and Arabic only (enArOnly).
const WEB_TX_LANGS=[['id','Bahasa Indonesia','ltr'],['ms','Bahasa Melayu','ltr'],['de','Deutsch','ltr'],['es','Español','ltr'],['fr','Français','ltr'],['pt','Português','ltr'],['tl','Tagalog','ltr'],['ru','Русский','ltr'],['ur','اردو','rtl'],['hi','हिन्दी','ltr'],['ne','नेपाली','ltr'],['bn','বাংলা','ltr'],['zh','简体中文','ltr'],['ja','日本語','ltr']];
function _webMoreLangs(f,v,id,call,tag,k,fid){
  const old=Object.fromEntries(WEB_TX_LANGS.map(([c])=>[c,v&&v[c]?_wlgSince(k,fid,c,v[c],v.en):''])),oldN=Object.values(old).filter(Boolean).length;
  const filled=WEB_TX_LANGS.filter(([c])=>v&&typeof v[c]==='string'&&v[c].trim()).length;
  const box=([c,name,dir])=>{const val=esc((v&&v[c])||'');const lid=id+'-'+c;
    return`<label class="web-ed-lang" for="${lid}"><span>${esc(name)}${old[c]?' '+_wlgMark(old[c]):''}</span>${tag==='textarea'
      ?`<textarea id="${lid}" dir="${dir}" lang="${c}" rows="3" maxlength="${f.max}" data-on-input="${_on(...call(c,'value'))}">${val}</textarea>`
      :`<input id="${lid}" type="text" dir="${dir}" lang="${c}" maxlength="${f.max}" value="${val}" data-on-input="${_on(...call(c,'value'))}">`}</label>`;};
  return`<details class="web-ed-more"${filled?' open':''}><summary>${esc(t('webEdMoreLangs').replace('{0}',String(filled)).replace('{1}',String(WEB_TX_LANGS.length)))}${oldN?` · ${esc(t('wlgOldN').replace('{0}',String(oldN)))}`:''}</summary>
    <div class="web-hint">${esc(t('webEdMoreHint'))}</div><div class="web-ed-langs">${WEB_TX_LANGS.map(box).join('')}</div></details>`;
}
function _webFieldHtml(k,f,v,i,fid){
  const id=`we-${k.replace(/\./g,'-')}${i>=0?'-'+i+'-'+fid:''}`;
  const call=(lang,prop)=>['_webEdInput',k,i,fid||'',lang,_P(prop)];
  const lbl=`<label class="web-ed-lbl" for="${id}">${esc(_webLbl(f.label))}</label>`+(f.hint?`<div class="web-hint">${esc(_webLbl(f.hint))}</div>`:'');
  switch(f.type){
    case 'text':case 'longtext':{
      const tag=f.type==='longtext'?'textarea':'input';
      const one=(lang,dir)=>tag==='textarea'
        ?`<textarea aria-label="${esc(_webLbl(f.label)+' - '+(lang==='en'?'English':'العربية'))}" id="${lang==='en'?id:id+'-ar'}" dir="${dir}" lang="${lang}" rows="${f.max>=1000?14:3}" maxlength="${f.max}" placeholder="${lang==='en'?'English':'العربية'}" data-on-input="${_on(...call(lang,'value'))}">${esc((v&&v[lang])||'')}</textarea>`
        :`<input aria-label="${esc(_webLbl(f.label)+' - '+(lang==='en'?'English':'العربية'))}" id="${lang==='en'?id:id+'-ar'}" type="text" dir="${dir}" lang="${lang}" maxlength="${f.max}" placeholder="${lang==='en'?'English':'العربية'}" value="${esc((v&&v[lang])||'')}" data-on-input="${_on(...call(lang,'value'))}">`;
      return`<div class="web-ed-field">${lbl}<div class="web-ed-bi">${one('en','ltr')}${one('ar','rtl')}</div>${f.mono||!v?'':(d=>d?`<div class="web-old-ar">العربية ${_wlgMark(d)}</div>`:'')(_wlgSince(k,fid,'ar',v.ar,v.en))}${f.mono||f.enArOnly?'':_webMoreLangs(f,v,id,call,tag,k,fid)}</div>`;
    }
    case 'link':return`<div class="web-ed-field">${lbl}<input id="${id}" type="text" dir="ltr" inputmode="url" value="${esc((v&&v.href)||'')}" placeholder="https://" data-on-input="${_on(...call('','value'))}"></div>`;
    case 'number':return`<div class="web-ed-field">${lbl}<input id="${id}" type="text" data-num inputmode="decimal" dir="ltr" value="${v===null||v===undefined||Number.isNaN(v)?'':esc(String(v))}"${f.min!==undefined?` min="${f.min}"`:''}${f.max!==undefined?` max="${f.max}"`:''}${f.step!==undefined?` step="${f.step}"`:''} data-on-input="${_on(...call('','value'))}"></div>`;
    case 'date':return`<div class="web-ed-field">${lbl}<input id="${id}" type="date" value="${esc(typeof v==='string'?v:'')}" data-on-input="${_on(...call('','value'))}"></div>`;
    case 'toggle':return`<div class="web-ed-field"><label class="web-switch"><input id="${id}" type="checkbox" class="web-toggle" role="switch" ${v?'checked':''} data-on-change="${_on(...call('','checked'))}"><span>${esc(_webLbl(f.label))}</span></label></div>`;
    case 'image':{
      const u=(v&&v.url)||'';
      return`<div class="web-ed-field">${lbl}<div class="web-ed-img">${u?`<img src="${esc(_webAbs(u))}${/^\/media\//.test(u)?'?w=640':''}" alt="" loading="lazy">`:'<span class="web-muted">—</span>'}
        <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_webEdPick",k,i,fid||'')}">${t('webEdUpload')}</button></div></div>`;
    }
  }
  return'';
}
// An item of a list whose last day has passed (the field's `over` names its dates, the first one filled says the day).
function _webEdOver(f,it){const d=(f.over||[]).map(x=>it&&it[x]).find(x=>/^\d{4}-\d\d-\d\d$/.test(String(x||'')));return!!d&&d<todayStr();}
function _webEdFieldBlock(k,f){
  const E=_webEd(),v=_webEdCur(k),changed=E.edits[k]!==undefined,saved=!!_web().rows[k];
  const orig=(saved||changed)&&E.edits[k]!==null?`<button type="button" class="web-ed-orig" data-on-click="${_on("_webEdOriginal",k)}">${t('webEdOriginal')}</button>`:'';
  if(f.type!=='list')return`<div class="web-ed-row${changed?' web-ed-changed':''}">${_webFieldHtml(k,f,v,-1,'')}${orig}</div>`;
  const items=Array.isArray(v)?v:[];
  return`<div class="web-ed-row web-ed-list${changed?' web-ed-changed':''}">
    <div class="web-ed-lbl">${esc(_webLbl(f.label))} <span class="web-muted num">${items.length} / ${f.maxItems}</span></div>
    ${f.hint?`<div class="web-hint">${esc(_webLbl(f.hint))}</div>`:''}${_webPhFoot(k,f,items.length)}
    ${items.length?items.map((it,i)=>{const ov=_webEdOver(f,it);return`<div class="web-ed-item${ov?' web-ed-over':''}">
      <div class="web-ed-item-head"><strong>${t('webEdItem').replace('{0}',String(i+1))}${ov?` · ${esc(t('zvSwEnded'))}`:''}</strong>
        <span>${_webPhF(f)?`<button type="button" class="btn-sm btn-secondary" ${i===0?'disabled':''} data-on-click="${_on("_webEdList",k,"top",i)}">${esc(t('webPhTop'))}</button>`:''}<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('webEdUp'))}" ${i===0?'disabled':''} data-on-click="${_on("_webEdList",k,"up",i)}">↑</button>
        <button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('webEdDown'))}" ${i===items.length-1?'disabled':''} data-on-click="${_on("_webEdList",k,"down",i)}">↓</button>
        <button type="button" class="btn-sm btn-red" data-on-click="${_on("_webEdList",k,"del",i)}">${t('webEdRemove')}</button></span></div>
      ${(f.item||[]).map(x=>_webFieldHtml(k,x,it[x.id]!==undefined?it[x.id]:_webDefStored(x),i,x.id)).join('')}
    </div>`;}).join(''):`<div class="web-muted">${t('webEdEmptyList')}</div>`}
    <div class="web-ed-list-foot"><button type="button" class="btn-sm btn-secondary" ${items.length>=f.maxItems?'disabled':''} data-on-click="${_on("_webEdList",k,"add")}">+ ${t('webEdAdd')}</button>${orig}</div>
  </div>`;
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__webEditorHtml_1(event,el){_webEd().err=null;_webEdLoad()}
function _on__webEditorHtml_2(event,el,a0){_webEd().page=a0;renderWebsite()}
function _on__webEditorHtml_3(event,el,a0,a1){_webEd().open[a0]=a1;renderWebsite()}
function _webEditorHtml(){
  const E=_webEd();
  if(!E.schema&&!E.loading&&!E.err)_webEdLoad();
  if(!E.schema)return`<div class="card web-card"><div class="section-label">${t('webEditor')}</div>${E.err?`<div class="web-note" role="alert">${t('webEdErr')} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_on__webEditorHtml_1",_EV,_EL)}">${t('retryBtn')}</button></div>`:`<div role="status">${t('loadingLabel')}…</div>`}</div>`;
  _wlgLoad();const old=new Map(E.schema.map(p=>[p.page,_wlgOf(p)]));
  const pg=E.schema.find(p=>p.page===E.page)||E.schema[0];
  const tabs=E.schema.map(p=>`<button type="button" class="filter-pill${p.page===pg.page?' active':''}" aria-pressed="${p.page===pg.page}" data-on-click="${_on("_on__webEditorHtml_2",_EV,_EL,p.page)}">${esc(_webLbl(p.label))}${old.get(p.page).length?` <span class="web-old-n" title="${esc(t('wlgOld'))}"><span class="sr-only">${esc(t('wlgOldN').replace('{0}',''))}</span>${old.get(p.page).length}</span>`:''}</button>`).join('');
  const secs=(pg.sections||[]).map((s,si)=>{
    const sk=pg.page+'.'+s.id,open=E.open[sk]!==undefined?E.open[sk]:si===0,dirty=_webEdDirty(pg.page,s);
    const saving=!!E.busy[sk],held=saving||_webEdUploading(pg.page,s); // saving, or a photo of it on its way up
    return`<div class="web-ed-sec${open?' open':''}">
      <button type="button" class="web-ed-sec-head" aria-expanded="${open}" data-on-click="${_on("_on__webEditorHtml_3",_EV,_EL,sk,!open)}">
        <span>${esc(_webLbl(s.label))}${dirty?` <span class="web-ed-dot" title="${esc(t('webEdUnsaved'))}"></span>`:''}</span><span aria-hidden="true">${open?'−':'+'}</span></button>
      ${open?`<div class="web-ed-sec-body">${s.hint?`<div class="web-hint">${esc(_webLbl(s.hint))}</div>`:''}
        ${(s.fields||[]).map(f=>_webEdFieldBlock(sk+'.'+f.id,f)).join('')}
        <div class="web-actions"><button type="button" class="btn-secondary" data-web-discard="${esc(sk)}" data-on-click="${_on("_webEdDiscard",sk)}" ${dirty&&!held?'':'disabled'}>${t('webDiscard')}</button>
          <button type="button" class="btn-primary" data-web-save="${esc(sk)}" data-on-click="${_on("_webEdSave",sk)}" ${dirty&&!held?'':'disabled'}>${saving?t('webSaving'):t('publishBtn')}</button></div>
      </div>`:''}
    </div>`;
  }).join('');
  return`<div class="card web-card"><div class="section-label">${t('webEditor')}</div><div class="page-sub web-card-sub">${t('webEditorSub')}</div>
    ${_webFindHtml()}
    <div class="web-ed-tabs" role="group" aria-label="${esc(t('webEditor'))}">${tabs}</div>${_wlgPageHtml(old.get(pg.page))}${secs}</div>`;
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderWebsite_1(event,el){_web().loaded=false;renderWebsite()}
// The passkey sign-in on micromobility.sa (N06, B7; migration 20261119300100, staging): its switch, site_content
// account.passkeys {on} (anything but on:true is off), here with the site's other switches. Shown only where the database
// has the passkey functions: asked once a page (staff_passkeys, which answers whatever the switch says), and only where the
// database has the store at all, so production never asks.
function _pkWebCard(){
  if(!S._storeReady||!sb)return'';
  const P=S._pkW||(S._pkW={});
  if(P.ok===undefined&&!P.busy){P.busy=1;Promise.resolve(sb.rpc('staff_passkeys',{p_customer:''})).then(r=>{P.busy=0;P.ok=!r.error?true:_rpcAbsent(r.error)?false:undefined;if(P.ok!==undefined&&S.view==='staff'&&S.staffTab==='website')renderWebsite();},()=>{P.busy=0;});}
  if(P.ok!==true)return'';
  const v=(_web().rows['account.passkeys']||{}).value,on=!!(v&&typeof v==='object'&&v.on===true);
  return`<div class="card web-card"><div class="section-label">${esc(t('pkTitle'))}</div>
    <label class="web-switch"><input type="checkbox" class="web-toggle" role="switch" id="web-pk-switch" ${on?'checked':''} data-on-change="${_on("_pkWebSet",_P("checked"))}"><span>${esc(t('pkWebSwitch'))}</span></label></div>`;
}
async function _pkWebSet(on){
  if(_roNow()){_roRefusal();renderWebsite();return;}
  const k='account.passkeys',prev=(_web().rows[k]||{}).value,msg=t(on?'pkWebOnLog':'pkWebOffLog');
  if(!(await _webRestore([{key:k,value:{on:!!on}}]))){renderWebsite();return;}
  pushUndo(msg,()=>_webRestore([{key:k,value:prev===undefined?null:prev}]));
  logAction(msg,{k:'settings',e:'site_content',id:k});
  toast(msg);renderWebsite();
}
function renderWebsite(){
  _pushNav(); // the address follows the view (the page being edited)
  const el=document.getElementById('tab-website');if(!el)return;
  _draftReg('web','website',()=>_webDirty()||Object.keys(_webEd().edits).length>0,()=>{_web().draft={};_webEd().edits={};_webEdSweep();}); // its texts and sections typed, not saved (s10, item 40)
  const W=_web();
  if(!W.loaded&&!W.busy)_webLoad();
  const head=`<div class="section-header"><div><h1 class="page-title">micromobility.sa</h1><div class="page-sub">${t('webSub')}</div></div>
    <div class="web-head-btns"><button type="button" class="btn-primary btn-sm" data-on-click="${_on("_webPreview")}">${t('webPreview')}</button>
    <button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_webPhonePreview")}">${t('webPhonePreview')}</button>
    <a class="btn-secondary btn-sm web-open" href="${SITE_URL}" target="_blank" rel="noopener noreferrer">${t('webOpenSite')}</a></div></div>`;
  if(!W.loaded){el.innerHTML=head+`<div class="card web-card" role="status">${t('loadingLabel')}…</div>`;return;}
  if(W.missing){el.innerHTML=head+`<div class="card web-card web-note" role="status">${t('webNotSetUp')}</div>`;return;}
  if(W.err){el.innerHTML=head+`<div class="card web-card web-note" role="alert">${t('webLoadErr')} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_on_renderWebsite_1",_EV,_EL)}">${t('retryBtn')}</button></div>`;return;}
  const cs=_webComingSoon(),home=SITE_PAGES.find(p=>p.key==='home'),canOpen=!!(home&&home.built);
  const status=`<div class="card web-card">
    <div class="section-label">${t('webStatus')}</div>
    <div class="web-status"><span class="web-dot ${cs?'web-dot-soon':'web-dot-live'}" aria-hidden="true"></span>${esc(cs?t('webCsOnNow'):t('webCsOffNow'))}</div>
    <label class="web-switch"><input type="checkbox" class="web-toggle" role="switch" id="web-cs-switch" ${cs?'checked':''} ${cs&&!canOpen?'disabled':''} data-on-change="${_on("_webSetComingSoon",_P("checked"))}"><span>${t('webCsSwitch')}</span></label>
    ${cs&&!canOpen?`<div class="web-hint">${t('webCsLocked')}</div>`:''}
  </div>`;
  const texts=`<div class="card web-card">
    <div class="section-label">${t('webCsCard')}</div>
    <div class="page-sub web-card-sub">${t('webCsCardSub')}</div>
    <div class="web-grid" role="group" aria-label="${esc(t('webCsCard'))}">
      <div class="web-grid-h" aria-hidden="true"></div><div class="web-grid-h">English</div><div class="web-grid-h" lang="ar">العربية</div>
      ${SITE_TEXTS.map(f=>{const v=_webShown(f);return`<div class="web-lbl">${t(f.label)}</div>
        <input type="text" dir="ltr" lang="en" maxlength="${f.max}" value="${esc(v.en)}" data-web-key="${esc(f.key)}" data-web-lang="en" placeholder="English" data-on-input="${_on("_webDraft",f.key,"en",_P("value"))}" aria-label="${esc(t(f.label))} (English)">
        <input type="text" dir="rtl" lang="ar" maxlength="${f.max}" value="${esc(v.ar)}" data-web-key="${esc(f.key)}" data-web-lang="ar" placeholder="العربية" data-on-input="${_on("_webDraft",f.key,"ar",_P("value"))}" aria-label="${esc(t(f.label))} (العربية)">`;}).join('')}
    </div>
    <div class="web-actions">
      <button type="button" class="btn-secondary" id="web-discard" data-on-click="${_on("_webDiscard")}" disabled>${t('webDiscard')}</button>
      <button type="button" class="btn-primary" id="web-save" data-on-click="${_on("_webSaveTexts")}" disabled>${t('saveBtn')}</button>
    </div>
  </div>`;
  const pages=`<div class="card web-card">
    <div class="section-label">${t('webPages')}</div>
    <div class="page-sub web-card-sub">${t('webPagesSub')}</div>
    <div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper"><table class="t-cards web-table web-pages"><thead><tr><th>${t('webColPage')}</th><th>${t('colStatus')}</th><th>${t('webColVisible')}</th><th><span class="sr-only">${t('colActions')}</span></th></tr></thead><tbody>
      ${SITE_PAGES.map(p=>{
        const nm=S.lang==='ar'?p.ar:p.en,home=p.key==='home';
        // Home is shown by the Coming Soon switch above; every other built page by its own switch.
        const on=p.built&&(home?!cs:_webPageOn(p.key));
        const st=!p.built?`<span class="web-muted">${t('webPageNotBuilt')}</span>`:home?(cs?esc(t('webCsSwitch')):t('webPageLive')):on?(cs?t('webPageReady'):t('webPageLive')):t('webPageHidden');
        return`<tr><td>${esc(nm)}</td><td>${st}</td>
        <td><input type="checkbox" class="web-toggle" role="switch" data-web-page="${esc(p.key)}" ${on?'checked':''} ${p.built&&!home?`data-on-change="${_on("_webSetPage",p.key,_P("checked"))}"`:'disabled'} aria-label="${esc(nm+' · '+t('webColVisible'))}"></td>
        <td>${p.built?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_webPreview",home?'':'/'+p.key)}" aria-label="${esc(t('webPreviewPage')+' · '+nm)}">${t('webPreviewPage')}</button>`:''}</td></tr>`;}).join('')}
    </tbody></table></div>
  </div>`;
  const hist=(W.hist||[]).filter(h=>!WEB_HIST_OTHER.includes(h.key));
  const history=`<div class="card web-card">
    <div class="section-label">${t('webHistory')}</div>
    ${hist.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper web-hist-wrap"><table class="t-cards web-table web-hist"><thead><tr><th>${t('webColWhen')}</th><th>${t('webColWhat')}</th><th>${t('webColNow')}</th><th>${t('webColBefore')}</th><th>${t('webColBy')}</th><th><span class="sr-only">${t('colActions')}</span></th></tr></thead><tbody>
      ${hist.map(h=>`<tr><td class="num">${esc(fmtStamp(h.changed_at))}</td><td>${esc(_webKeyName(h.key))}</td>
        <td>${esc(_webValText(h.new_value,h.key))}</td><td class="web-muted">${esc(_webValText(h.old_value,h.key))}</td><td>${esc(h.changed_by||'')}</td>
        <td>${h.old_value!==null||!/^(site|page)\./.test(h.key)?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_webPutBack",Number(h.id))}">${t('webPutBack')}</button>`:''}</td></tr>`).join('')}
    </tbody></table></div>`:`<div class="web-muted">${t('webHistoryEmpty')}</div>`}
  </div>`;
  _webPaint(el,head+_webEditorHtml()+status+_pkWebCard()+texts+pages+history);
  _webSyncActions();
}
