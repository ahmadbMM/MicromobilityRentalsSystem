function _catSlugify(s){
  let v=String(s||'').normalize('NFD').replace(_CAT_MARKS,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  if(/^[0-9]/.test(v))v='bike-'+v;
  return v.slice(0,80).replace(/-+$/,'');
}
// The catalog's own words for the refusals it knows (an address taken, a category still in use),
// or '' for anything else, which _writeErr says through the error bar and writes to the error log.
function _catErrText(e){
  const code=e&&e.code,msg=String((e&&e.message)||'');
  if(code==='23505'&&/slug/.test(msg))return t('catErrSlugTaken');
  if(code==='23503'||code==='23001'||/violates foreign key|restrict/i.test(msg))return t('catCatInUse');
  return '';
}
// ── Files: photos get 640 and 1280 px WebP copies, spec sheets are PDFs ─────
function _catPick(accept,multiple,cb){
  const inp=document.createElement('input');inp.type='file';inp.accept=accept;inp.multiple=!!multiple;
  inp.onchange=()=>{const fs=[...(inp.files||[])];if(fs.length)cb(fs);};
  inp.click();
}
async function _catDraw(bmp,max,type,q){
  const sc=Math.min(1,max/Math.max(bmp.width,bmp.height));
  const w=Math.max(1,Math.round(bmp.width*sc)),h=Math.max(1,Math.round(bmp.height*sc));
  const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(bmp,0,0,w,h);
  return new Promise(r=>c.toBlob(r,type,q));
}
const _catStamp=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
// Any see-through pixel in the picture drawn at up to max px; a picture that cannot be read keeps its PNG.
function _catSeeThrough(bmp,max){
  try{
    const sc=Math.min(1,max/Math.max(bmp.width,bmp.height)),w=Math.max(1,Math.round(bmp.width*sc)),h=Math.max(1,Math.round(bmp.height*sc));
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bmp,0,0,w,h);
    const d=x.getImageData(0,0,w,h).data;for(let i=3;i<d.length;i+=4)if(d[i]<255)return true;
    return false;
  }catch(_){return true;}
}
// opt (2026-11-18): max, the longest side (2000); w, the copies (1280 and 640; a copy over 1280 only of a photo bigger than
// that); base, a photo already stored, whose copies alone are written (the store's back-fill of w320 / w1600).
async function _catUploadImage(file,folder,opt){
  opt=opt||{};
  if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type))throw new Error('type');
  const bmp=await createImageBitmap(file);
  try{ // the decoded photo is let go of however this ends: a batch of photos held each at full size
  let base=opt.base,ext='';
  if(!base){
  // PNG keeps a cut-out background. A PNG is read whole, at the size it is drawn, and an opaque one goes as a JPEG
  // (bug hunt 2026-11-18, app44-2, as _webShrink since app40-2): kept a PNG, a photo came out over the 10 MB limit.
  // A WebP or AVIF cut-out is read the same way (full review 2026-12-22, app64-9), not on a 64 px copy that missed a thin gap.
  const png=file.type!=='image/jpeg'&&_catSeeThrough(bmp,2000),type=png?'image/png':'image/jpeg',ext0=png?'png':'jpg';
  const main=await _catDraw(bmp,opt.max||2000,type,.85);
  if(!main||main.size>10*1024*1024)throw new Error('big');
  base=folder+'/'+_catStamp();ext='.'+ext0;
  const r=await sb.storage.from('site').upload(base+ext,main,{contentType:type,upsert:false,cacheControl:'31536000'});
  if(r.error)throw r.error;
  }
  // The smaller copies the site serves to phones (<name>.w640.webp, <name>.w1280.webp). A
  // browser that cannot write WebP answers toBlob with a PNG instead; those copies are skipped
  // and the site serves the photo itself, as it does for a photo uploaded before this existed.
  for(const w of opt.w||[1280,640]){
    if(w>1280&&Math.max(bmp.width,bmp.height)<=1280)continue;
    try{const b=await _catDraw(bmp,w,'image/webp',.82);if(b&&b.type==='image/webp')await sb.storage.from('site').upload(base+'.w'+w+'.webp',b,{contentType:'image/webp',upsert:false,cacheControl:'31536000'});}catch(_){}
  }
  return'/media/'+base+ext;
  }finally{try{bmp.close();}catch(_){}}
}
async function _catUploadPdf(file,folder){
  if(file.type!=='application/pdf'&&!/\.pdf$/i.test(file.name))throw new Error('type');
  if(file.size>10*1024*1024)throw new Error('big');
  const path=folder+'/'+_catStamp()+'.pdf';
  const r=await sb.storage.from('site').upload(path,file,{contentType:'application/pdf',upsert:false,cacheControl:'31536000'});
  if(r.error)throw r.error;
  return'/media/'+path;
}
// Files the catalogue no longer points at go from the bucket too, copies included. Best effort:
// a file left behind costs a little storage, a failed removal must never undo a saved edit.
// A draft left unsaved takes the files uploaded into it (x.nf) from the bucket (full review 2026-12-22, app64-8): Cancel,
// Leave without saving and a swap to another form kept every photo, spec sheet and cover of the abandoned edit.
function _catDrop(x){if(x&&x.nf&&x.nf.length){const u=x.nf;x.nf=[];_catStorageRemove(u);}}
// The files a save sends leave the draft's list before the request, not after its answer (full review 2026-12-25, app-13#1):
// an answer lost on the way, or a later step that failed, left them listed, and Cancel took the files of saved rows from the
// bucket. What was taken is answered, and goes back on the list only when the database surely refused it (_errSure).
function _catNfTake(x,urls){const nf=x.nf||[],mine=nf.filter(u=>urls.includes(u));x.nf=nf.filter(u=>!urls.includes(u));return mine;}
function _errSure(e){return['perm','rule','dup','ref'].includes(_errKind(e));} // nothing was written; any other failure may have landed
async function _catStorageRemove(urls){
  const paths=[];
  (urls||[]).forEach(u=>{const m=/^\/media\/((?:catalog|store|store-builds)\/.+)$/.exec(String(u||''));if(!m)return;paths.push(m[1]);const b=m[1].replace(/\.(jpe?g|png|webp)$/i,'');if(b!==m[1])paths.push(b+'.w640.webp',b+'.w1280.webp',b+'.w320.webp',b+'.w1600.webp');});
  if(!paths.length)return;
  try{await sb.storage.from('site').remove(paths);}catch(_){}
}
function _catUploadToast(e){
  const m=e&&e.message;
  toast(m==='type'?t('catUploadType'):m==='pdf'?t('catUploadPdfType'):m==='big'?t('catUploadBig'):t('catUploadErr'),'error');
  if(m!=='type'&&m!=='big'&&m!=='pdf')try{_logError('catalog upload: '+(m||e),'catalog',true);}catch(_){}
}
// ── The model editor ────────────────────────────────────────────────────────
// One model, its colours and its photos, edited together and saved together. A new model gets
// its id here, so its photos can be uploaded under catalog/<id>/ before the row exists.
// Focus a field of an editor just drawn, a moment later (the phone's keyboard and the scroll settle
// first) - unless the staffer has already gone on into another field. The bare timer pulled the
// caret back mid-word: Brand "Alvas", then "Sprint 2" typed into Name landed in Brand, and the
// address came out alvassprint-2 (2026-10-01, the catalogue spec failing one run in thirty).
function _catFocusLater(id){
  const was=document.activeElement;
  setTimeout(()=>{
    const i=document.getElementById(id);if(!i)return;
    const a=document.activeElement;
    if(a&&a!==was&&a!==document.body&&a.matches('input,textarea,select'))return;
    i.focus();
  },60);
}
function _catEdit(id){
  const C=_cat();
  // A model being edited is not swapped for another without asking (bug hunt 2026-11-18, app44-1), as Cancel asks: its
  // typed text, colours and photos were dropped. Its own Edit again keeps the draft; a save under way is not swapped out.
  if(C.ed){
    if(C.ed.busy)return;
    if(C.ed.dirty||C.ed.up>0){
      if(id&&C.ed.id===id)return;
      confirmDialog({title:t('catUnsaved'),confirmLabel:t('leaveNoSaveBtn'),confirmClass:'btn-primary',onConfirm:()=>{_catDrop(_cat().ed);_cat().ed=null;_catEdit(id);}});
      return;
    }
  }
  const m=id?C.models.find(x=>x.id===id):null;
  const top=_catTop();
  C.ed={id:m?m.id:_catUuid(),isNew:!m,slugAuto:!m,busy:false,dirty:false,err:'',
    d:m?JSON.parse(JSON.stringify(m)):{brand:'',name:'',slug:'',category_id:top.length?top[0].id:null,subtype_id:null,model_year:null,ride_type:null,tagline_en:'',tagline_ar:'',description_en:'',description_ar:'',specs:{},spec_sheet:null,sort:0,published:false},
    colors:m?C.colors.filter(c=>c.model_id===m.id).map(c=>Object.assign({},c)):[],
    photos:m?C.photos.filter(p=>p.model_id===m.id).map(p=>Object.assign({},p)):[],
    gone:{colors:[],photos:[],files:[]}};
  if(!C.ed.d.specs||typeof C.ed.d.specs!=='object'||Array.isArray(C.ed.d.specs))C.ed.d.specs={};
  C.view='models';
  renderCatalog();
  if(C.ed.isNew)_catFocusLater('ce-brand');
}
function _catEdClose(){const C=_cat();if(!C.ed||C.ed.busy)return;if(!C.ed.dirty){_catDrop(C.ed);C.ed=null;renderCatalog();return;}confirmDialog({title:t('catUnsaved'),confirmLabel:t('leaveNoSaveBtn'),confirmClass:'btn-primary',onConfirm:()=>{_catDrop(_cat().ed);_cat().ed=null;renderCatalog();}});}
function _catDirty(){const C=_cat();if(!C.ed)return;C.ed.dirty=true;C.ed.err='';_catSyncSave();}
function _catSyncSave(){
  const C=_cat(),ed=C.ed,b=document.getElementById('ce-save'),e=document.getElementById('ce-err');
  if(b&&ed)b.disabled=ed.busy||ed.up>0||!ed.dirty;
  const cx=document.getElementById('ce-cancel');if(cx&&ed)cx.disabled=!!ed.busy; // a save under way cannot be left as unsaved (bug hunt 2026-12-09)
  if(e&&ed){e.textContent=ed.err||'';e.hidden=!ed.err;}
}
function _catErr(msg){const ed=_cat().ed;if(!ed)return;ed.err=msg;_catSyncSave();}
// One keystroke: the draft changes, nothing is repainted (the caret stays), Save follows.
function _catIn(field,v){
  const ed=_cat().ed;if(!ed)return;
  ed.d[field]=v;
  if(field==='slug')ed.slugAuto=false;
  if(ed.slugAuto&&(field==='brand'||field==='name')){ed.d.slug=_catSlugify((ed.d.brand||'')+' '+(ed.d.name||''));const s=document.getElementById('ce-slug');if(s)s.value=ed.d.slug;_catSlugHint();}
  if(field==='slug'||field==='subtype_id')_catSlugHint(); // the address shows the sub-type too
  _catDirty();
}
function _catSlugHint(){const ed=_cat().ed,h=document.getElementById('ce-slug-hint');if(ed&&h)h.textContent=t('catSlugHint').replace('{0}',_catPath(Object.assign({},ed.d,{slug:_catSlugify(ed.d.slug)||'…'})));}
function _catCatIn(v){const ed=_cat().ed;if(!ed)return;ed.d.category_id=v||null;ed.d.subtype_id=null;_catDirty();renderCatalog();}
function _catSpecIn(key,lang,v){
  const ed=_cat().ed;if(!ed)return;
  const cur=Object.assign({},ed.d.specs[key]||{});cur[lang]=v;
  if(!(cur.en||'').trim()&&!(cur.ar||'').trim())delete ed.d.specs[key];else ed.d.specs[key]=cur;
  _catDirty();
}
function _catColAdd(){const ed=_cat().ed;if(!ed)return;ed.colors.push({id:_catUuid(),_new:true,model_id:ed.id,name_en:'',name_ar:'',hex:'#1a1919',sort:ed.colors.length});_catDirty();renderCatalog();_catFocusLater('ce-col-'+(ed.colors.length-1)+'-en');}
function _catColIn(i,field,v){const ed=_cat().ed;if(!ed||!ed.colors[i])return;ed.colors[i][field]=v;_catDirty();}
function _catColDel(i){
  const ed=_cat().ed;if(!ed||!ed.colors[i])return;
  const c=ed.colors[i];if(!c._new)ed.gone.colors.push(c.id);
  ed.photos.forEach(p=>{if(p.color_id===c.id)p.color_id=null;});
  ed.colors.splice(i,1);_catDirty();renderCatalog();
}
function _catColMove(i,d){const ed=_cat().ed;if(!ed)return;const j=i+d;if(j<0||j>=ed.colors.length)return;[ed.colors[i],ed.colors[j]]=[ed.colors[j],ed.colors[i]];_catDirty();renderCatalog();}
function _catPhotoIn(i,field,v){const ed=_cat().ed;if(!ed||!ed.photos[i])return;ed.photos[i][field]=field==='color_id'?(v||null):v;_catDirty();}
function _catPhotoCover(i){const ed=_cat().ed;if(!ed||!ed.photos[i])return;ed.photos.forEach((p,k)=>{p.is_cover=k===i;});_catDirty();renderCatalog();}
function _catPhotoDel(i){
  const ed=_cat().ed;if(!ed||ed.busy||!ed.photos[i])return; // a save under way is publishing it (full review 2026-12-25, app-13#2's twin)
  const p=ed.photos[i];if(!p._new)ed.gone.photos.push(p.id);ed.gone.files.push(p.url);
  ed.photos.splice(i,1);if(ed.photos.length&&!ed.photos.some(x=>x.is_cover))ed.photos[0].is_cover=true;
  _catDirty();renderCatalog();
}
function _catPhotoMove(i,d){const ed=_cat().ed;if(!ed)return;const j=i+d;if(j<0||j>=ed.photos.length)return;[ed.photos[i],ed.photos[j]]=[ed.photos[j],ed.photos[i]];_catDirty();renderCatalog();}
// The uploads under way are counted (ed.up), apart from the save's own ed.busy: one shared flag let a spec sheet
// started during a batch of photos land first and clear it, Save ran mid-batch, and the batch then found its editor
// gone and removed from storage the photos the save had just written (bug hunt 2026-11-10). Save waits for every
// upload, and no upload starts while it saves (a photo that landed mid-save went the same way).
function _catPhotosPick(){
  _catPick('image/jpeg,image/png,image/webp,image/avif',true,async files=>{
    const ed=_cat().ed;if(!ed||ed.busy)return;
    ed.up=(ed.up||0)+1;renderCatalog();toast(t('catUploading'),'info');
    let n=0;const up=[];
    try{
      for(const f of files){
        // The editor closed (Cancel) or another model opened while uploading: the photos went into a
        // discarded editor, "uploaded" was said and the files stayed in storage (bug hunt 2026-10-28).
        if(_cat().ed!==ed){_catStorageRemove(up);return;}
        try{const url=await _catUploadImage(f,'catalog/'+ed.id);up.push(url);if(_cat().ed!==ed){_catStorageRemove(up);return;}ed.photos.push({id:_catUuid(),_new:true,model_id:ed.id,color_id:null,url,alt_en:'',alt_ar:'',sort:ed.photos.length,is_cover:!ed.photos.some(p=>p.is_cover)});(ed.nf=ed.nf||[]).push(url);n++;}
        catch(e){_catUploadToast(e);}
      }
    }finally{ed.up--;}
    if(n){ed.dirty=true;toast(t('catUploaded'),'success');}
    renderCatalog();
  });
}
function _catSheetPick(){
  _catPick('application/pdf',false,async files=>{
    const ed=_cat().ed;if(!ed||ed.busy)return;
    ed.up=(ed.up||0)+1;renderCatalog();toast(t('catUploading'),'info');
    try{
      const url=await _catUploadPdf(files[0],'catalog/'+ed.id);
      // Closed or swapped for another model meanwhile, as for photos: the file goes again and nothing says "uploaded".
      if(_cat().ed!==ed){_catStorageRemove([url]);return;}
      if(ed.d.spec_sheet)ed.gone.files.push(ed.d.spec_sheet);ed.d.spec_sheet=url;(ed.nf=ed.nf||[]).push(url);ed.dirty=true;toast(t('catUploaded'),'success');
    }
    catch(e){_catUploadToast(e.message==='type'?new Error('pdf'):e);}
    finally{ed.up--;}
    renderCatalog();
  });
}
function _catSheetRemove(){const ed=_cat().ed;if(!ed||ed.busy||!ed.d.spec_sheet)return;ed.gone.files.push(ed.d.spec_sheet);ed.d.spec_sheet=null;_catDirty();renderCatalog();}
async function _catSave(){
  const C=_cat(),ed=C.ed;if(!ed||ed.busy||ed.up>0)return;
  const d=ed.d;
  d.name=String(d.name||'').trim();d.brand=String(d.brand||'').trim();d.slug=_catSlugify(d.slug||'');
  if(!d.name){_catErr(t('catErrName'));return;}
  const cat=d.category_id?_catById(d.category_id):null;
  if(!cat||cat.parent_id){_catErr(t('catErrCategory'));return;}
  if(!CAT_SLUG.test(d.slug)){_catErr(t('catErrSlug'));return;}
  if(C.models.some(m=>m.slug===d.slug&&m.id!==ed.id)){_catErr(t('catErrSlugTaken'));return;}
  if(ed.colors.some(c=>!String(c.name_en||'').trim())){_catErr(t('catErrColour'));return;}
  const st=d.subtype_id?_catById(d.subtype_id):null;
  if(d.subtype_id&&(!st||st.parent_id!==d.category_id))d.subtype_id=null;
  const year=d.model_year===''||d.model_year==null?null:Number(d.model_year);
  if(year!=null&&!(Number.isInteger(year)&&year>=1990&&year<=2100)){_catErr(t('catErrYear'));return;} // the table's own range: refused there as "could not save" (2026-10-07)
  ed.busy=true;ed.err='';_catSyncSave();
  // A model not yet on the website goes on it last, once its colours and photos are in (full review 2026-12-22, app64-4):
  // the steps are separate requests, and one failing after the first left a published model with no photos. One already
  // published stays so throughout. A save that stopped part-way reads the list again (wrote), so the model shows in it.
  const was=C.models.find(m=>m.id===ed.id),late=!!d.published&&!(was&&was.published);
  let r=null,wrote=false,sent=[];
  try{
    const row={id:ed.id,category_id:d.category_id,subtype_id:d.subtype_id||null,slug:d.slug,brand:d.brand,name:d.name,
      model_year:Number.isFinite(year)?year:null,ride_type:CAT_RIDE_TYPES.includes(d.ride_type)?d.ride_type:null,
      tagline_en:String(d.tagline_en||'').trim(),tagline_ar:String(d.tagline_ar||'').trim(),
      description_en:String(d.description_en||'').trim(),description_ar:String(d.description_ar||'').trim(),
      specs:d.specs||{},spec_sheet:d.spec_sheet||null,sort:Number(d.sort)||0,published:late?false:!!d.published};
    sent=_catNfTake(ed,[row.spec_sheet]); // the row points at the sheet: no longer the draft's to remove
    r=await sb.from('catalog_models').upsert(row,{onConflict:'id'});if(r.error)throw r.error;
    wrote=true;sent=[];
    // Colours: the removed ones go, the kept ones are written with their order, the new ones are
    // inserted and get their ids back in the order they were sent - which the photos need.
    if(ed.gone.colors.length){r=await sb.from('catalog_colors').delete().in('id',ed.gone.colors);if(r.error)throw r.error;}
    const colRow=(c,i)=>({model_id:ed.id,name_en:String(c.name_en||'').trim(),name_ar:String(c.name_ar||'').trim(),hex:/^#[0-9a-fA-F]{6}$/.test(c.hex||'')?c.hex.toLowerCase():null,sort:i});
    const oldC=[],newC=[];ed.colors.forEach((c,i)=>{(c._new?newC:oldC).push([c,i]);});
    if(oldC.length){r=await sb.from('catalog_colors').upsert(oldC.map(([c,i])=>Object.assign({id:c.id},colRow(c,i))),{onConflict:'id'});if(r.error)throw r.error;}
    if(newC.length){
      r=await sb.from('catalog_colors').insert(newC.map(([c,i])=>colRow(c,i))).select('id');if(r.error)throw r.error;
      newC.forEach(([c],k)=>{const real=(r.data||[])[k];if(!real)return;ed.photos.forEach(p=>{if(p.color_id===c.id)p.color_id=real.id;});c.id=real.id;delete c._new;});
    }
    if(ed.gone.photos.length){r=await sb.from('catalog_photos').delete().in('id',ed.gone.photos);if(r.error)throw r.error;}
    if(ed.photos.length&&!ed.photos.some(p=>p.is_cover))ed.photos[0].is_cover=true;
    const phRow=(p,i)=>({model_id:ed.id,color_id:p.color_id||null,url:p.url,alt_en:String(p.alt_en||'').trim(),alt_ar:String(p.alt_ar||'').trim(),sort:i,is_cover:!!p.is_cover});
    // All of them in one write, under the ids the draft gave the new ones, and from here on as saved photos (full review
    // 2026-12-25, app-13#1): inserted without ids and still "new" when the last step failed, Save again showed each twice.
    if(ed.photos.length){
      sent=_catNfTake(ed,ed.photos.map(p=>p.url));ed.photos.forEach(p=>{delete p._new;});
      r=await sb.from('catalog_photos').upsert(ed.photos.map((p,i)=>Object.assign({id:p.id},phRow(p,i))),{onConflict:'id'});if(r.error)throw r.error;
      sent=[];
    }
    if(late){r=await sb.from('catalog_models').update({published:true}).eq('id',ed.id);if(r.error)throw r.error;}
    _catStorageRemove(ed.gone.files);
    toast(t('catSaved'),'success');
    if(C.ed===ed)C.ed=null;C.loaded=false;renderCatalog();await _catLoad(); // another model opened meanwhile stays open
  }catch(e){
    ed.busy=false;if(_errSure(e))ed.nf=ed.nf.concat(sent);if(_cat().ed!==ed)_catDrop(ed); // the form was left while it saved: what never went is tidied now
    const known=_catErrText(e);_catErr(known||t('catSaveErr')); // said in the form either way
    if(known&&_cat().ed!==ed)toast(known,'error'); // the form is gone meanwhile: said all the same
    if(!known)_writeErr(r&&r.error===e?r:{error:e},'catalog save'); // and anything else through the error bar, which logs it
    if(wrote)_catLoad();
  }
}
function _catDelete(id){
  const C=_cat(),m=C.models.find(x=>x.id===id);if(!m)return;
  confirmDialog({title:t('catDeleteModelTitle'),body:esc(t('catDeleteModelBody')),confirmLabel:t('deleteBtn'),confirmClass:'btn-red',onConfirm:async()=>{
    try{
      const files=C.photos.filter(p=>p.model_id===id).map(p=>p.url).concat(m.spec_sheet?[m.spec_sheet]:[]);
      const r=await sb.from('catalog_models').delete().eq('id',id);
      if(r.error&&_catErrText(r.error)){toast(_catErrText(r.error),'error');return;}
      if(_writeErr(r,'catalog delete'))return;
      _catStorageRemove(files);
      if(C.ed&&C.ed.id===id){_catDrop(C.ed);C.ed=null;}
      toast(t('catDeleted'),'success');C.loaded=false;renderCatalog();await _catLoad();
    }catch(e){toast(t('catSaveErr'),'error');try{_logError('catalog delete: '+((e&&e.message)||e),'catalog',true);}catch(_){}}
  }});
}
async function _catTogglePub(id){
  const C=_cat(),m=C.models.find(x=>x.id===id);if(!m||m._pubBusy)return; // a second tap before the first landed could reach the server first and leave the opposite saved
  const on=!m.published;m.published=on;m._pubBusy=true;renderCatalog(); // shown at once, put back if refused
  try{if(await _wr(sb.from('catalog_models').update({published:on}).eq('id',id),'catalog publish')){m.published=!on;renderCatalog();}
    // The open editor of this model holds its own copy: its Save wrote the old state back (bug hunt 2026-10-28).
    else{const ed=_cat().ed;if(ed&&ed.id===id&&ed.d){ed.d.published=on;renderCatalog();}}}finally{m._pubBusy=false;}
}
// ── Categories and sub-types ────────────────────────────────────────────────
function _catCatEdit(id,parentId){
  const C=_cat();
  // A category or spec field being typed is not swapped for another without asking, as a model is (bug hunt 2026-12-09, app60-1).
  if(C.ced&&C.ced.busy)return; // a save under way is not swapped out, as the model editor's (full review 2026-12-22, app64-5)
  if(C.ced&&(C.ced.dirty||C.ced.up>0)){
    if(id&&C.ced.id===id)return;
    confirmDialog({title:t('catUnsaved'),confirmLabel:t('leaveNoSaveBtn'),confirmClass:'btn-primary',onConfirm:()=>{_catDrop(_cat().ced);_cat().ced=null;_catCatEdit(id,parentId);}});
    return;
  }
  const c=id?_catById(id):null;
  C.ced={id:c?c.id:_catUuid(),isNew:!c,slugAuto:!c,busy:false,err:'',
    d:c?JSON.parse(JSON.stringify(c)):{parent_id:parentId||null,slug:'',name_en:'',name_ar:'',blurb_en:'',blurb_ar:'',cover:null,sort:(parentId?_catSubs(parentId):_catTop()).length,published:true}};
  C.view='categories';renderCatalog();
  _catFocusLater('cc-name-en');
}
// A save under way cannot be left or swapped for another form, in the category and spec-field forms as in the model editor
// (full review 2026-12-22, app64-5): the save landing closed whichever form was open by then, with what was typed in it.
function _catCatClose(){const E=_cat().ced;if(E&&E.busy)return;if(E&&E.dirty){confirmDialog({title:t('catUnsaved'),confirmLabel:t('leaveNoSaveBtn'),confirmClass:'btn-primary',onConfirm:()=>{_catDrop(_cat().ced);_cat().ced=null;renderCatalog();}});return;}_catDrop(E);_cat().ced=null;renderCatalog();}
function _catFedDirty(){const F=_cat().fed;return !!(F&&F.dirty);}
function _catFormBusy(p,on){['save','cancel'].forEach(k=>{const b=document.getElementById(p+'-'+k);if(b)b.disabled=!!on;});}
function _catCatIn2(field,v){
  const E=_cat().ced;if(!E)return;
  E.d[field]=v;E.err='';E.dirty=true;
  if(field==='slug')E.slugAuto=false;
  if(E.slugAuto&&field==='name_en'){E.d.slug=_catSlugify(v);const s=document.getElementById('cc-slug');if(s)s.value=E.d.slug;}
  const e=document.getElementById('cc-err');if(e){e.hidden=true;}
}
// The category's Save waits for its cover (E.up), and a form closed or swapped for another meanwhile gets nothing:
// the cover went into the discarded form, "uploaded" was said and the file stayed in storage (bug hunt 2026-11-10).
function _catCatCoverPick(){
  _catPick('image/jpeg,image/png,image/webp,image/avif',false,async files=>{
    const E=_cat().ced;if(!E||E.busy)return;
    E.up=(E.up||0)+1;renderCatalog();toast(t('catUploading'),'info');
    try{
      const url=await _catUploadImage(files[0],'catalog/categories/'+E.id);
      if(_cat().ced!==E){_catStorageRemove([url]);return;}
      _catCatCoverGone(E);E.d.cover=url;(E.nf=E.nf||[]).push(url);E.dirty=true;toast(t('catUploaded'),'success');
    }
    catch(e){_catUploadToast(e);}
    finally{E.up--;}
    renderCatalog();
  });
}
// The cover being replaced or removed leaves the bucket only once the category is saved: the saved
// row still points at it, so removing it at once left the live /bikes page with a broken picture
// whenever the edit was then cancelled (or its save refused).
function _catCatCoverGone(E){if(E.d.cover)(E.gone=E.gone||[]).push(E.d.cover);}
function _catCatCoverRemove(){const E=_cat().ced;if(!E||!E.d.cover)return;_catCatCoverGone(E);E.d.cover=null;E.dirty=true;renderCatalog();}
async function _catCatSave(){
  const C=_cat(),E=C.ced;if(!E||E.busy||E.up>0)return;
  const d=E.d;d.name_en=String(d.name_en||'').trim();d.name_ar=String(d.name_ar||'').trim();d.slug=_catSlugify(d.slug||d.name_en);
  const err=m=>{E.err=m;const e=document.getElementById('cc-err');if(e){e.textContent=m;e.hidden=false;}};
  if(!d.name_en){err(t('catErrCatName'));return;}
  if(!CAT_SLUG.test(d.slug)||d.slug.length>60){err(t('catErrSlug'));return;}
  if(C.cats.some(c=>c.slug===d.slug&&(c.parent_id||null)===(d.parent_id||null)&&c.id!==E.id)){err(t('catErrCatTaken'));return;}
  E.busy=true;_catFormBusy('cc',true);
  let r=null;const sent=_catNfTake(E,[d.cover]); // as the model's files (_catNfTake)
  try{
    const row={id:E.id,parent_id:d.parent_id||null,slug:d.slug,name_en:d.name_en,name_ar:d.name_ar,blurb_en:String(d.blurb_en||'').trim(),blurb_ar:String(d.blurb_ar||'').trim(),cover:d.cover||null,sort:Number(d.sort)||0,published:d.published!==false};
    r=await sb.from('catalog_categories').upsert(row,{onConflict:'id'});if(r.error)throw r.error;
    _catStorageRemove((E.gone||[]).filter(u=>u&&u!==row.cover));
    toast(t('catSaved'),'success');if(C.ced===E)C.ced=null;C.loaded=false;renderCatalog();await _catLoad();
  }catch(e){
    E.busy=false;if(_errSure(e))E.nf=E.nf.concat(sent);if(C.ced!==E)_catDrop(E);_catFormBusy('cc',false);const taken=!!e&&e.code==='23505';err(taken?t('catErrCatTaken'):t('catSaveErr')); // said in the form either way
    if(!taken)_writeErr(r&&r.error===e?r:{error:e},'catalog category save'); // and anything else through the error bar, which logs it
  }
}
function _catCatDelete(id){
  const C=_cat(),c=_catById(id);if(!c)return;
  if(_catSubs(id).length||_catModelsIn(id).length){toast(t('catCatInUse'),'error');return;}
  confirmDialog({title:t('catDeleteCatTitle'),body:esc(t('catDeleteCatBody')),confirmLabel:t('deleteBtn'),confirmClass:'btn-red',onConfirm:async()=>{
    try{
      const r=await sb.from('catalog_categories').delete().eq('id',id);
      if(r.error&&_catErrText(r.error)){toast(_catErrText(r.error),'error');return;} // still in use
      if(_writeErr(r,'catalog category delete'))return;
      _catStorageRemove(c.cover?[c.cover]:[]);toast(t('catDeleted'),'success');C.loaded=false;renderCatalog();await _catLoad();
    }catch(e){toast(t('catSaveErr'),'error');try{_logError('catalog category delete: '+((e&&e.message)||e),'catalog',true);}catch(_){}}
  }});
}
// Up or down among its siblings. Every sibling is numbered by its new place: writing positions
// into the two swapped rows alone tied them with the stored values of the rest (the seeds are
// 1..5), and the name then decided - Hybrid moved down landed Gravel above Mountain.
async function _catCatMove(id,dir){
  const C=_cat(),c=_catById(id);if(!c)return;
  const sib=(c.parent_id?_catSubs(c.parent_id):_catTop()).slice();
  const i=sib.indexOf(c),j=i+dir;if(i<0||j<0||j>=sib.length)return;
  [sib[i],sib[j]]=[sib[j],sib[i]];
  const rows=sib.map((x,k)=>({id:x.id,sort:k,was:Number(x.sort)})).filter(rw=>rw.was!==rw.sort);
  try{
    for(const rw of rows){if(await _wr(sb.from('catalog_categories').update({sort:rw.sort}).eq('id',rw.id),'catalog category move'))break;} // said; the list is read back as it now stands
    C.loaded=false;await _catLoad();
  }catch(e){toast(t('catSaveErr'),'error');try{_logError('catalog category move: '+((e&&e.message)||e),'catalog',true);}catch(_){}}
}
async function _catCatTogglePub(id){
  const C=_cat(),c=_catById(id);if(!c||c._pubBusy)return; // as _catTogglePub: one change at a time
  const on=!c.published;c.published=on;c._pubBusy=true;renderCatalog();
  try{if(await _wr(sb.from('catalog_categories').update({published:on}).eq('id',id),'catalog category publish')){c.published=!on;renderCatalog();}
    // The open form of this category holds its own copy, as a model's editor does: its Save wrote the old state back (full review 2026-12-22, app64-1).
    else{const E=_cat().ced;if(E&&E.id===id&&E.d)E.d.published=on;}}finally{c._pubBusy=false;}
}
// ── Specification fields ────────────────────────────────────────────────────
function _catFldEdit(key){
  const C=_cat();
  if(C.fed&&C.fed.busy)return;
  if(_catFedDirty()){
    if(key&&C.fed.key0===key)return;
    confirmDialog({title:t('catUnsaved'),confirmLabel:t('leaveNoSaveBtn'),confirmClass:'btn-primary',onConfirm:()=>{_cat().fed=null;_catFldEdit(key);}});
    return;
  }
  const f=key?C.fields.find(x=>x.key===key):null;
  C.fed={isNew:!f,key0:f?f.key:null,busy:false,dirty:false,err:'',d:f?JSON.parse(JSON.stringify(f)):{key:'',label_en:'',label_ar:'',group_en:'',group_ar:'',unit_en:'',unit_ar:'',sort:(C.fields.length+1)*10}};
  C.view='fields';renderCatalog();
  _catFocusLater(f?'cf-label-en':'cf-key');
}
function _catFldClose(){if(_cat().fed&&_cat().fed.busy)return;if(_catFedDirty()){confirmDialog({title:t('catUnsaved'),confirmLabel:t('leaveNoSaveBtn'),confirmClass:'btn-primary',onConfirm:()=>{_cat().fed=null;renderCatalog();}});return;}_cat().fed=null;renderCatalog();}
function _catFldIn(field,v){const F=_cat().fed;if(!F)return;F.d[field]=v;F.dirty=true;const e=document.getElementById('cf-err');if(e)e.hidden=true;}
async function _catFldSave(){
  const C=_cat(),F=C.fed;if(!F||F.busy)return;
  const d=F.d;d.key=String(d.key||'').trim().toLowerCase().replace(/[^a-z0-9_]+/g,'_').replace(/^_+|_+$/g,'');d.label_en=String(d.label_en||'').trim();
  const err=m=>{F.err=m;const e=document.getElementById('cf-err');if(e){e.textContent=m;e.hidden=false;}};
  if(!CAT_KEY.test(d.key)){err(t('catErrFieldKey'));return;}
  if(!d.label_en){err(t('catErrFieldLabel'));return;}
  if(F.isNew&&C.fields.some(f=>f.key===d.key)){err(t('catErrFieldTaken'));return;}
  F.busy=true;_catFormBusy('cf',true);
  try{
    const row={key:d.key,label_en:d.label_en,label_ar:String(d.label_ar||'').trim(),group_en:String(d.group_en||'').trim(),group_ar:String(d.group_ar||'').trim(),unit_en:String(d.unit_en||'').trim(),unit_ar:String(d.unit_ar||'').trim(),sort:Number(d.sort)||0};
    if(await _wr(sb.from('catalog_spec_fields').upsert(row,{onConflict:'key'}),'catalog field save')){F.busy=false;_catFormBusy('cf',false);err(t('catSaveErr'));return;} // said in the form too
    toast(t('catSaved'),'success');if(C.fed===F)C.fed=null;C.loaded=false;renderCatalog();await _catLoad();
  }catch(e){F.busy=false;_catFormBusy('cf',false);err(t('catSaveErr'));try{_logError('catalog field save: '+((e&&e.message)||e),'catalog',true);}catch(_){}}
}
function _catFldDelete(key){
  const C=_cat();if(!C.fields.some(f=>f.key===key))return;
  confirmDialog({title:t('catDeleteFieldTitle'),body:esc(t('catDeleteFieldBody')),confirmLabel:t('deleteBtn'),confirmClass:'btn-red',onConfirm:async()=>{
    try{if(await _wr(sb.from('catalog_spec_fields').delete().eq('key',key),'catalog field delete'))return;toast(t('catDeleted'),'success');C.loaded=false;renderCatalog();await _catLoad();}
    catch(e){toast(t('catSaveErr'),'error');try{_logError('catalog field delete: '+((e&&e.message)||e),'catalog',true);}catch(_){}}
  }});
}
// ── Rendering ───────────────────────────────────────────────────────────────
const _catImg=(u,w)=>u?esc(_webAbs(u))+(/^\/media\//.test(u)?'?w='+(w||640):''):'';
function _on_catInNull(f,v){_catIn(f,v||null);} // a select's empty choice is no value, not ''
function _catBiField(id,label,enV,arV,onEn,onAr,opts){
  opts=opts||{};const tag=opts.long?'textarea':'input',max=opts.max||140;
  const one=(lang,dir,v,on,sfx)=>tag==='textarea'
    ?`<textarea aria-label="${esc(label+' - '+(lang==='en'?'English':'العربية'))}" id="${id}${sfx}" dir="${dir}" lang="${lang}" rows="${opts.rows||4}" maxlength="${max}" placeholder="${lang==='en'?'English':'العربية'}" data-on-input="${_on(...on)}">${esc(v||'')}</textarea>`
    :`<input aria-label="${esc(label+' - '+(lang==='en'?'English':'العربية'))}" id="${id}${sfx}" type="text" dir="${dir}" lang="${lang}" maxlength="${max}" placeholder="${lang==='en'?'English':'العربية'}" value="${esc(v||'')}" data-on-input="${_on(...on)}">`;
  return`<div class="web-ed-field"><label class="web-ed-lbl" for="${id}">${esc(label)}</label>${opts.hint?`<div class="web-hint">${esc(opts.hint)}</div>`:''}<div class="web-ed-bi">${one('en','ltr',enV,onEn,'')}${one('ar','rtl',arV,onAr,'-ar')}</div></div>`;
}
function _catEditorHtml(){
  const C=_cat(),ed=C.ed,d=ed.d;
  const top=_catTop(),subs=d.category_id?_catSubs(d.category_id):[];
  const sel=(id,opts,cur,on,extra)=>`<select id="${id}" data-on-change="${_on(...on)}"${extra||''}>${opts.map(o=>`<option value="${esc(o.v)}"${o.v===(cur==null?'':String(cur))?' selected':''}>${esc(o.l)}</option>`).join('')}</select>`;
  const catOpts=top.map(c=>({v:c.id,l:_catBi(c.name_en,c.name_ar)}));
  const subOpts=[{v:'',l:t('catNoSubtype')}].concat(subs.map(c=>({v:c.id,l:_catBi(c.name_en,c.name_ar)})));
  const rideOpts=[{v:'',l:t('catRideNone')}].concat(CAT_RIDE_TYPES.map(x=>({v:x,l:typeLabel(x)})));
  // The specification fields, by group, in their order.
  const groups=[];C.fields.forEach(f=>{const g=_catBi(f.group_en,f.group_ar);let G=groups.find(x=>x.name===g);if(!G){G={name:g,fields:[]};groups.push(G);}G.fields.push(f);});
  const specs=groups.map(G=>`${G.name?`<div class="cat-spec-group">${esc(G.name)}</div>`:''}${G.fields.map(f=>{const v=d.specs[f.key]||{};const unit=_catBi(f.unit_en,f.unit_ar);
    return`<div class="cat-spec"><div class="cat-spec-lbl">${esc(_catBi(f.label_en,f.label_ar))}${unit?` <small>(${esc(unit)})</small>`:''}</div>
      <input type="text" dir="ltr" lang="en" maxlength="200" placeholder="English" value="${esc(v.en||'')}" aria-label="${esc(f.label_en)} (English)" data-on-input="${_on("_catSpecIn",f.key,"en",_P("value"))}">
      <input type="text" dir="rtl" lang="ar" maxlength="200" placeholder="العربية" value="${esc(v.ar||'')}" aria-label="${esc(f.label_en)} (العربية)" data-on-input="${_on("_catSpecIn",f.key,"ar",_P("value"))}"></div>`;}).join('')}`).join('');
  const colours=ed.colors.map((c,i)=>`<div class="cat-row">
      <input id="ce-col-${i}-en" type="text" dir="ltr" lang="en" maxlength="40" placeholder="${esc(t('catColourName'))} (English)" aria-label="${esc(t('catColourName'))} (English)" value="${esc(c.name_en||'')}" data-on-input="${_on("_catColIn",i,"name_en",_P("value"))}">
      <input type="text" dir="rtl" lang="ar" maxlength="40" placeholder="${esc(t('catColourName'))} (العربية)" aria-label="${esc(t('catColourName'))} (العربية)" value="${esc(c.name_ar||'')}" data-on-input="${_on("_catColIn",i,"name_ar",_P("value"))}">
      <input type="color" aria-label="${esc(t('catColourHex'))}" value="${esc(/^#[0-9a-fA-F]{6}$/.test(c.hex||'')?c.hex:'#1a1919')}" data-on-input="${_on("_catColIn",i,"hex",_P("value"))}">
      <button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('webEdUp'))}" ${i===0?'disabled':''} data-on-click="${_on("_catColMove",i,-1)}">↑</button>
      <button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('webEdDown'))}" ${i===ed.colors.length-1?'disabled':''} data-on-click="${_on("_catColMove",i,1)}">↓</button>
      <button type="button" class="btn-sm btn-red" data-on-click="${_on("_catColDel",i)}">${t('removeBtn')}</button></div>`).join('');
  const colOpts=[{v:'',l:t('catAnyColour')}].concat(ed.colors.map(c=>({v:c.id,l:c.name_en||'—'})));
  const photos=ed.photos.map((p,i)=>`<div class="cat-photo${p.is_cover?' cover':''}">
      <img src="${_catImg(p.url,640)}" alt="${esc(p.alt_en||'')}" loading="lazy">
      <div class="cat-photo-tools">
        <button type="button" class="cat-pub${p.is_cover?' on':''}" aria-pressed="${!!p.is_cover}" data-on-click="${_on("_catPhotoCover",i)}">${t('catCover')}</button>
        ${sel('ce-ph-col-'+i,colOpts,p.color_id||'',['_catPhotoIn',i,'color_id',_P('value')],` aria-label="${esc(t('catPhotoColour'))}"`)}
      </div>
      <input type="text" dir="ltr" lang="en" maxlength="140" placeholder="${esc(t('catAlt'))} (English)" aria-label="${esc(t('catAlt'))} (English)" value="${esc(p.alt_en||'')}" data-on-input="${_on("_catPhotoIn",i,"alt_en",_P("value"))}">
      <input type="text" dir="rtl" lang="ar" maxlength="140" placeholder="${esc(t('catAlt'))} (العربية)" aria-label="${esc(t('catAlt'))} (العربية)" value="${esc(p.alt_ar||'')}" data-on-input="${_on("_catPhotoIn",i,"alt_ar",_P("value"))}">
      <div class="cat-photo-tools">
        <button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('webEdUp'))}" ${i===0?'disabled':''} data-on-click="${_on("_catPhotoMove",i,-1)}">↑</button>
        <button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('webEdDown'))}" ${i===ed.photos.length-1?'disabled':''} data-on-click="${_on("_catPhotoMove",i,1)}">↓</button>
        <button type="button" class="btn-sm btn-red" data-on-click="${_on("_catPhotoDel",i)}">${t('removeBtn')}</button></div>
    </div>`).join('');
  const upOff=ed.busy||ed.up>0?' disabled':''; // an upload under way, or the save: no other upload starts
  const sheet=d.spec_sheet?`<a href="${esc(_webAbs(d.spec_sheet))}" target="_blank" rel="noopener noreferrer" class="cat-slug">${esc(d.spec_sheet.split('/').pop())}</a> <button type="button" class="btn-sm btn-secondary"${upOff} data-on-click="${_on("_catSheetPick")}">${t('catUploadSheet')}</button> <button type="button" class="btn-sm btn-red" data-on-click="${_on("_catSheetRemove")}">${t('removeBtn')}</button>`
    :`<span class="web-muted">—</span> <button type="button" class="btn-sm btn-secondary"${upOff} data-on-click="${_on("_catSheetPick")}">${t('catUploadSheet')}</button>`;
  return`<div class="card web-card" id="cat-editor">
    <div class="section-label">${ed.isNew?t('catAddModel').replace(/^\+\s*/,''):esc((d.brand?d.brand+' ':'')+d.name)}</div>
    <div class="cat-grid2">
      <div class="web-ed-field"><label class="web-ed-lbl" for="ce-brand">${t('catBrand')}</label><input id="ce-brand" type="text" dir="ltr" maxlength="60" value="${esc(d.brand||'')}" data-on-input="${_on("_catIn","brand",_P("value"))}"></div>
      <div class="web-ed-field"><label class="web-ed-lbl" for="ce-name">${t('catName')}</label><input id="ce-name" type="text" dir="ltr" maxlength="80" value="${esc(d.name||'')}" data-on-input="${_on("_catIn","name",_P("value"))}"></div>
    </div>
    <div class="web-ed-field"><label class="web-ed-lbl" for="ce-slug">${t('catSlug')}</label><input id="ce-slug" type="text" dir="ltr" maxlength="80" value="${esc(d.slug||'')}" data-on-input="${_on("_catIn","slug",_P("value"))}"><div class="web-hint" id="ce-slug-hint">${esc(t('catSlugHint').replace('{0}',_catPath(Object.assign({},d,{slug:d.slug||'…'}))))}</div></div>
    <div class="cat-grid4">
      <div class="web-ed-field"><label class="web-ed-lbl" for="ce-cat">${t('catCategory')}</label>${sel('ce-cat',catOpts,d.category_id,['_catCatIn',_P('value')])}</div>
      <div class="web-ed-field"><label class="web-ed-lbl" for="ce-sub">${t('catSubtype')}</label>${sel('ce-sub',subOpts,d.subtype_id||'',['_on_catInNull','subtype_id',_P('value')],subs.length?'':' disabled')}</div>
      <div class="web-ed-field"><label class="web-ed-lbl" for="ce-year">${t('catYear')}</label><input id="ce-year" type="text" data-num inputmode="numeric" min="1990" max="2100" step="1" value="${d.model_year==null?'':esc(d.model_year)}" data-on-input="${_on("_catIn","model_year",_P("value"))}"></div>
      <div class="web-ed-field"><label class="web-ed-lbl" for="ce-ride">${t('catRideType')}</label>${sel('ce-ride',rideOpts,d.ride_type||'',['_on_catInNull','ride_type',_P('value')])}<div class="web-hint">${t('catRideTypeHint')}</div></div>
    </div>
    ${_catBiField('ce-tag',t('catTagline'),d.tagline_en,d.tagline_ar,['_catIn','tagline_en',_P('value')],['_catIn','tagline_ar',_P('value')],{max:140})}
    ${_catBiField('ce-desc',t('catDescription'),d.description_en,d.description_ar,['_catIn','description_en',_P('value')],['_catIn','description_ar',_P('value')],{long:true,rows:6,max:4000,hint:t('catDescHint')})}
    <div class="web-ed-field"><div class="web-ed-lbl">${t('catSpecs')}</div><div class="web-hint">${t('catSpecsHint')}</div>${specs||`<div class="web-muted">${t('catFieldsEmpty')}</div>`}</div>
    <div class="web-ed-field"><div class="web-ed-lbl">${t('catColours')}</div>${colours}<div class="web-ed-list-foot"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_catColAdd")}">${t('catAddColour')}</button></div></div>
    <div class="web-ed-field"><div class="web-ed-lbl">${t('catPhotos')} <span class="web-muted num">${ed.photos.length}</span></div><div class="web-hint">${t('catPhotosHint')}</div>
      ${ed.photos.length?`<div class="cat-photos">${photos}</div>`:''}
      <div class="web-ed-list-foot"><button type="button" class="btn-sm btn-secondary"${upOff} data-on-click="${_on("_catPhotosPick")}">${t('catUploadPhotos')}</button></div></div>
    <div class="web-ed-field"><div class="web-ed-lbl">${t('catSheet')}</div><div class="cat-row">${sheet}</div></div>
    <label class="web-switch"><input type="checkbox" class="web-toggle" role="switch" id="ce-pub" ${d.published?'checked':''} data-on-change="${_on("_catIn","published",_P("checked"))}"><span>${t('catPublished')}</span></label>
    <div class="cat-err" id="ce-err" role="alert" ${ed.err?'':'hidden'}>${esc(ed.err||'')}</div>
    <div class="web-actions">
      ${ed.isNew?'':`<button type="button" class="btn-red" data-on-click="${_on("_catDelete",ed.id)}">${t('deleteBtn')}</button>`}
      <button type="button" class="btn-secondary" id="ce-cancel" data-on-click="${_on("_catEdClose")}" ${ed.busy?'disabled':''}>${t('cancelBtn')}</button>
      <button type="button" class="btn-primary" id="ce-save" data-on-click="${_on("_catSave")}" ${ed.dirty&&!ed.busy&&!(ed.up>0)?'':'disabled'}>${t('saveBtn')}</button>
    </div>
  </div>`;
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
// A keystroke redraws the list alone: drawing the whole tab replaced the field being typed in, so
// the search stopped after its first letter (2026-10-07).
function _catF(k,v){_cat()[k]=String(v||'');renderCatalog();}
function _on__catModelsHtml_1(event,el){_cat().q=el.value;const l=document.getElementById('cat-models-list');if(l)l.innerHTML=_catModelsListHtml();else renderCatalog();}
function _catShown(){
  const C=_cat(),q=String(C.q||'').trim().toLowerCase();
  return C.models.filter(m=>(!q||_sxHit([m.brand,m.name,m.slug],q))&&(!C.fc||String(m.category_id)===C.fc||String(m.subtype_id)===C.fc)&&(!C.fp||(C.fp==='pub')===!!m.published));
}
function _catCsv(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const C=_cat(),L=_catShown();if(!L.length)return;
  const nm=id=>{const c=id&&_catById(id);return c?_catBi(c.name_en,c.name_ar):'';};
  _downloadCsv('catalogue.csv',[[t('catColModel'),t('catColCategory'),t('catColRide'),t('catColPhotos'),t('catColPublished'),t('catColUpdated')],
    ...L.map(m=>[(m.brand?m.brand+' ':'')+m.name,[nm(m.category_id),nm(m.subtype_id)].filter(Boolean).join(' › '),m.ride_type?typeLabel(m.ride_type):'',C.photos.filter(p=>p.model_id===m.id).length,t(m.published?'catPublishedShort':'catDraft'),fmtStamp(m.updated_at)])],t('tabCatalog'));
}
function _catModelsListHtml(){
  const C=_cat();
  const rows=_catShown();
  return rows.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper"><table class="t-cards web-table cat-table"><thead><tr><th><span class="sr-only">${t('colPhoto')}</span></th><th>${t('catColModel')}</th><th>${t('catColCategory')}</th><th>${t('catColRide')}</th><th>${t('catColPhotos')}</th><th>${t('catColPublished')}</th><th>${t('catColUpdated')}</th><th><span class="sr-only">${t('colActions')}</span></th></tr></thead><tbody>
    ${rows.map(m=>{const c=_catById(m.category_id),s=m.subtype_id?_catById(m.subtype_id):null;const ph=C.photos.filter(p=>p.model_id===m.id);const cover=ph.find(p=>p.is_cover)||ph[0];
      return`<tr data-model="${esc(m.slug)}"><td>${cover?`<img class="cat-thumb" src="${_catImg(cover.url,640)}" alt="" loading="lazy">`:'<span class="cat-thumb-empty" aria-hidden="true"></span>'}</td>
      <td data-sort="${esc((m.brand+' '+m.name).trim())}"><strong>${esc((m.brand?m.brand+' ':'')+m.name)}</strong><div class="cat-slug">${esc(_catPath(m))}</div></td>
      <td>${esc(c?_catBi(c.name_en,c.name_ar):'—')}${s?` › ${esc(_catBi(s.name_en,s.name_ar))}`:''}</td>
      <td>${m.ride_type?typeLabel(m.ride_type):'—'}</td><td class="num">${ph.length}</td>
      <td data-sort="${m.published?1:0}"><button type="button" class="cat-pub${m.published?' on':''}" aria-pressed="${!!m.published}" data-on-click="${_on("_catTogglePub",m.id)}">${m.published?t('catPublishedShort'):t('catDraft')}</button></td>
      <td class="num">${esc(fmtStamp(m.updated_at))}</td>
      <td><span class="cat-tools"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_catEdit",m.id)}">${t('editBtn')}</button>${m.published?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_webPreview",_catPath(m))}">${t('catPreview')}</button>`:''}</span></td></tr>`;}).join('')}
    </tbody></table></div>`:_emptyState(C.models.length?t('catNoMatch'):t('catEmptyModels'),{icon:'bike'});
}
function _catModelsHtml(){
  const C=_cat();
  // The shared list toolbar (staff round s10, item 30): the search, and Filters by category and by whether it is on the site.
  const sel=(k,lbl,opts)=>_fField(esc(lbl),`<select class="filter-select" aria-label="${esc(lbl)}" data-on-change="${_on('_catF',k,_P('value'))}"><option value="">${esc(t('filterAll'))}</option>${opts.map(([v,l])=>`<option value="${esc(v)}"${C[k]===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`);
  const bar=`<div class="cat-bar">${listToolbar({key:'cat',q:{v:C.q,fn:_on("_on__catModelsHtml_1",_EV,_EL),ph:t('catSearchPh')},
    f:[sel('fc',t('catColCategory'),C.cats.map(c=>[String(c.id),(c.parent_id?_catBi((_catById(c.parent_id)||{}).name_en,(_catById(c.parent_id)||{}).name_ar)+' › ':'')+_catBi(c.name_en,c.name_ar)]))+sel('fp',t('catColPublished'),[['pub',t('catPublishedShort')],['draft',t('catDraft')]]),'',_fS(C,'fc fp'),renderCatalog],csv:C.models.length?_on('_catCsv'):'',
    extra:`<button type="button" class="btn-primary btn-sm" data-on-click="${_on("_catEdit",null)}" ${_catTop().length?'':'disabled'}>${t('catAddModel')}</button>`})}</div>`;
  const note=_catTop().length?'':`<div class="web-hint">${t('catNoCats')}</div>`;
  return`${C.ed?_catEditorHtml():''}<div class="card web-card">${bar}${note}<div id="cat-models-list">${_catModelsListHtml()}</div></div>`;
}
function _catCatFormHtml(){
  const E=_cat().ced,d=E.d,parent=d.parent_id?_catById(d.parent_id):null;
  return`<div class="web-ed-item" id="cat-cat-editor">
    <div class="web-ed-item-head"><strong>${parent?esc(_catBi(parent.name_en,parent.name_ar))+' › ':''}${E.isNew?t(parent?'catAddSub':'catAddCat').replace(/^\+\s*/,''):esc(_catBi(d.name_en,d.name_ar))}</strong></div>
    <div class="web-ed-field"><label class="web-ed-lbl" for="cc-name-en">${t('catCatName')}</label><div class="web-ed-bi">
      <input id="cc-name-en" type="text" dir="ltr" lang="en" maxlength="60" placeholder="English" value="${esc(d.name_en||'')}" data-on-input="${_on("_catCatIn2","name_en",_P("value"))}">
      <input aria-label="${esc(t('catCatName'))} - العربية" id="cc-name-ar" type="text" dir="rtl" lang="ar" maxlength="60" placeholder="العربية" value="${esc(d.name_ar||'')}" data-on-input="${_on("_catCatIn2","name_ar",_P("value"))}"></div></div>
    <div class="web-ed-field"><label class="web-ed-lbl" for="cc-slug">${t('catCatSlug')}</label><input id="cc-slug" type="text" dir="ltr" maxlength="60" value="${esc(d.slug||'')}" data-on-input="${_on("_catCatIn2","slug",_P("value"))}"><div class="web-hint">/bikes/${parent?esc(parent.slug)+'/':''}…</div></div>
    ${_catBiField('cc-blurb',t('catCatBlurb'),d.blurb_en,d.blurb_ar,['_catCatIn2','blurb_en',_P('value')],['_catCatIn2','blurb_ar',_P('value')],{long:true,rows:3,max:300})}
    <div class="web-ed-field"><div class="web-ed-lbl">${t('catCatCover')}</div><div class="web-ed-img">${d.cover?`<img src="${_catImg(d.cover,640)}" alt="" loading="lazy">`:'<span class="web-muted">—</span>'}
      <button type="button" class="btn-sm btn-secondary"${E.up>0?' disabled':''} data-on-click="${_on("_catCatCoverPick")}">${t('webEdUpload')}</button>${d.cover?`<button type="button" class="btn-sm btn-red" data-on-click="${_on("_catCatCoverRemove")}">${t('removeBtn')}</button>`:''}</div></div>
    <label class="web-switch"><input type="checkbox" class="web-toggle" role="switch" ${d.published!==false?'checked':''} data-on-change="${_on("_catCatIn2","published",_P("checked"))}"><span>${t('catCatPublished')}</span></label>
    <div class="cat-err" id="cc-err" role="alert" ${E.err?'':'hidden'}>${esc(E.err||'')}</div>
    <div class="web-actions"><button type="button" class="btn-secondary" id="cc-cancel"${E.busy?' disabled':''} data-on-click="${_on("_catCatClose")}">${t('cancelBtn')}</button><button type="button" class="btn-primary" id="cc-save"${E.up>0||E.busy?' disabled':''} data-on-click="${_on("_catCatSave")}">${t('saveBtn')}</button></div>
  </div>`;
}
function _catCatsHtml(){
  const C=_cat(),E=C.ced;
  const row=(c,sib,i)=>{const nM=_catModelsIn(c.id).length,nS=c.parent_id?0:_catSubs(c.id).length;
    return`<li class="${c.parent_id?'sub':''}" data-cat="${esc(c.slug)}"><strong>${esc(_catBi(c.name_en,c.name_ar))}</strong><span class="cat-slug">/${esc(c.slug)}</span>
      <span class="web-muted">${_tn('catCatModels',nM)}${nS?' · '+_tn('catCatSubs',nS):''}</span>
      <button type="button" class="cat-pub${c.published?' on':''}" aria-pressed="${!!c.published}" data-on-click="${_on("_catCatTogglePub",c.id)}">${c.published?t('catPublishedShort'):t('catHidden')}</button>
      <span class="cat-tools">
        <button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('webEdUp'))}" ${i===0?'disabled':''} data-on-click="${_on("_catCatMove",c.id,-1)}">↑</button>
        <button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('webEdDown'))}" ${i===sib.length-1?'disabled':''} data-on-click="${_on("_catCatMove",c.id,1)}">↓</button>
        ${c.parent_id?'':`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_catCatEdit",null,c.id)}">${t('catAddSub')}</button>`}
        <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_catCatEdit",c.id)}">${t('editBtn')}</button>
        <button type="button" class="btn-sm btn-red" ${nM||nS?'disabled':''} data-on-click="${_on("_catCatDelete",c.id)}">${t('deleteBtn')}</button></span></li>
      ${E&&!E.isNew&&E.id===c.id?`<li>${_catCatFormHtml()}</li>`:''}`;};
  const top=_catTop();
  const list=top.map((c,i)=>{const subs=_catSubs(c.id);return row(c,top,i)+subs.map((s,k)=>row(s,subs,k)).join('')+(E&&E.isNew&&E.d.parent_id===c.id?`<li class="sub">${_catCatFormHtml()}</li>`:'');}).join('');
  return`<div class="card web-card"><div class="section-label">${t('catViewCats')}</div><div class="page-sub web-card-sub">${t('catCatsSub')}</div>
    ${list?`<ul class="cat-tree">${list}</ul>`:`<div class="web-muted">${t('catCatEmpty')}</div>`}
    ${E&&E.isNew&&!E.d.parent_id?_catCatFormHtml():''}
    <div class="web-ed-list-foot"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_catCatEdit",null,null)}">${t('catAddCat')}</button></div></div>`;
}
function _catFldFormHtml(){
  const F=_cat().fed,d=F.d;
  return`<div class="web-ed-item" id="cat-field-editor">
    <div class="cat-grid2">
      <div class="web-ed-field"><label class="web-ed-lbl" for="cf-key">${t('catFieldKey')}</label><input id="cf-key" type="text" dir="ltr" maxlength="40" value="${esc(d.key||'')}" ${F.isNew?'':'readonly'} data-on-input="${_on("_catFldIn","key",_P("value"))}"><div class="web-hint">${t('catFieldKeyHint')}</div></div>
      <div class="web-ed-field"><label class="web-ed-lbl" for="cf-sort">${t('catFieldSort')}</label><input id="cf-sort" type="text" data-num inputmode="numeric" step="1" value="${esc(d.sort==null?'':d.sort)}" data-on-input="${_on("_catFldIn","sort",_P("value"))}"></div>
    </div>
    ${_catBiField('cf-label',t('catFieldLabel'),d.label_en,d.label_ar,['_catFldIn','label_en',_P('value')],['_catFldIn','label_ar',_P('value')],{max:60})}
    ${_catBiField('cf-group',t('catFieldGroup'),d.group_en,d.group_ar,['_catFldIn','group_en',_P('value')],['_catFldIn','group_ar',_P('value')],{max:60})}
    ${_catBiField('cf-unit',t('catFieldUnit'),d.unit_en,d.unit_ar,['_catFldIn','unit_en',_P('value')],['_catFldIn','unit_ar',_P('value')],{max:12})}
    <div class="cat-err" id="cf-err" role="alert" ${F.err?'':'hidden'}>${esc(F.err||'')}</div>
    <div class="web-actions"><button type="button" class="btn-secondary" id="cf-cancel"${F.busy?' disabled':''} data-on-click="${_on("_catFldClose")}">${t('cancelBtn')}</button><button type="button" class="btn-primary" id="cf-save"${F.busy?' disabled':''} data-on-click="${_on("_catFldSave")}">${t('saveBtn')}</button></div>
  </div>`;
}
function _catFieldsHtml(){
  const C=_cat(),F=C.fed;
  const used=key=>C.models.filter(m=>m.specs&&m.specs[key]).length;
  const table=C.fields.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper"><table class="t-cards web-table"><thead><tr><th>${t('catFieldKey')}</th><th>${t('catFieldLabel')}</th><th>${t('catFieldGroup')}</th><th>${t('catFieldUnit')}</th><th>${t('catFieldSort')}</th><th>${t('catFieldUsed')}</th><th><span class="sr-only">${t('colActions')}</span></th></tr></thead><tbody>
    ${C.fields.map(f=>`<tr data-field="${esc(f.key)}"><td class="cat-slug">${esc(f.key)}</td><td>${esc(f.label_en)}${f.label_ar?` <span class="web-muted" lang="ar">${esc(f.label_ar)}</span>`:''}</td><td>${esc(_catBi(f.group_en,f.group_ar))}</td><td>${esc(_catBi(f.unit_en,f.unit_ar))}</td><td class="num">${f.sort}</td><td class="num">${used(f.key)}</td>
      <td><span class="cat-tools"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_catFldEdit",f.key)}">${t('editBtn')}</button><button type="button" class="btn-sm btn-red" data-on-click="${_on("_catFldDelete",f.key)}">${t('deleteBtn')}</button></span></td></tr>`).join('')}
    </tbody></table></div>`:`<div class="web-muted">${t('catFieldsEmpty')}</div>`;
  return`<div class="card web-card"><div class="section-label">${t('catViewFields')}</div><div class="page-sub web-card-sub">${t('catFieldsSub')}</div>${table}
    ${F?_catFldFormHtml():''}
    <div class="web-ed-list-foot"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_catFldEdit",null)}">${t('catAddField')}</button></div></div>`;
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderCatalog_1(event,el){_cat().err=null;renderCatalog()}
function _on_renderCatalog_2(event,el,a0){_cat().view=a0;renderCatalog()}
function renderCatalog(){
  _pushNav(); // the address follows the view (Models / Categories / Fields)
  const el=document.getElementById('tab-catalog');if(!el)return;
  _draftReg('cat','catalog',()=>{const C=_cat();return !!((C.ed&&C.ed.dirty)||(C.ced&&C.ced.dirty)||(C.fed&&C.fed.dirty));},()=>{const C=_cat();[C.ed,C.ced].forEach(x=>{if(x&&!x.busy)_catDrop(x);});C.ed=null;C.ced=null;C.fed=null;}); // a model's edits not saved (s10, item 40); a save under way still sends its files (app-13#1)
  const C=_cat();
  if(!C.loaded&&!C.busy&&!C.err)_catLoad();
  const head=`<div class="section-header"><div><h1 class="page-title">${t('tabCatalog')}</h1><div class="page-sub">${t('catSub')}</div></div>
    <div class="web-head-btns"><button type="button" class="btn-primary btn-sm" data-on-click="${_on("_webPreview","/bikes")}">${t('catOpenSite')}</button></div></div>`;
  if(!C.loaded&&!C.err){el.innerHTML=head+`<div class="card web-card" role="status">${t('loadingLabel')}…</div>`;return;}
  if(C.err&&!C.loaded){
    const missing=C.err.code==='PGRST205'||C.err.code==='42P01';
    el.innerHTML=head+`<div class="card web-card web-note" role="alert">${missing?t('webNotSetUp'):t('catLoadErr')} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_on_renderCatalog_1",_EV,_EL)}">${t('retryBtn')}</button></div>`;return;
  }
  const pill=(k,l,n)=>`<button type="button" class="filter-pill${C.view===k?' active':''}" aria-pressed="${C.view===k}" data-on-click="${_on("_on_renderCatalog_2",_EV,_EL,k)}">${l}${n!=null?` <span class="num">${n}</span>`:''}</button>`;
  const pills=`<div class="cat-pills" role="group" aria-label="${esc(t('tabCatalog'))}">${pill('models',t('catViewModels'),C.models.length)}${pill('categories',t('catViewCats'),C.cats.length)}${pill('fields',t('catViewFields'),C.fields.length)}</div>`;
  _webPaint(el,head+pills+(C.view==='categories'?_catCatsHtml():C.view==='fields'?_catFieldsHtml():_catModelsHtml()));
}
