// The check-in keypad, the NFC/QR resolver and staff_resolve_bike() read a code as a bike
// number only when it is ^\d{1,4}$, so a longer number is a bike nobody can ever scan.
const BIKE_NUM_MAX=9999;
function _bkNumOk(n){
  if(!n||n<1){_formErr('bk-number',t('errBikeNumberReq'));return false;}
  if(n>BIKE_NUM_MAX){_formErr('bk-number',t('errBikeNumberMax'));return false;}
  return true;
}
// ── Fleet import from a CSV (2026-09-28): a new fleet in one file ──────────────────────────
// The first row names the columns (any order, aliases allowed: "bike"/"no" for number, "make"
// for brand, "purchase" for in_service...). Every row is checked before anything is written -
// number 1-9999 and unique in the fleet and the file, a known type, size and status, a
// YYYY-MM-DD date - and shown in a preview with its problems; the good rows are inserted in
// chunks with one Undo, and the brands, models and groupsets the file names join the form's lists.
const BK_CSV_COLS=['number','type','counts_as','size','frame','brand','model','groupset','speeds','serial','tag','color','color_name','in_service','model_year','wheel','brake','pedal','weight_kg','price','status','name','notes'];
const _BK_HEAD_ALIASES={number:['number','no','num','bike','bike_number','#'],type:['type','category'],counts_as:['counts_as','count_as','counts','counted_as'],size:['size','frame_size'],frame:['frame','frame_type','material'],brand:['brand','make'],model:['model'],groupset:['groupset','drivetrain'],speeds:['speeds','gears'],serial:['serial','serial_number','sn'],tag:['tag','tag_uid','nfc','uid'],color:['color','colour','hex'],color_name:['color_name','colour_name'],in_service:['in_service','in_service_date','purchase','purchase_date','date','start'],model_year:['model_year','year'],wheel:['wheel','wheel_size'],brake:['brake','brake_type','brakes'],pedal:['pedal','pedal_type','pedals'],weight_kg:['weight_kg','weight'],price:['price','rental_price'],status:['status'],name:['name'],notes:['notes','note']};
const BK_CSV_TYPES=['Road','Hybrid','Mountain','Kids','Gravel'],BK_CSV_STATUSES=['available','maintenance','missing','retired'];
function _bkCsvOpen(){const i=document.getElementById('bk-csv-in');if(i){i.value='';i.click();}} // the header's More (s10)
function _bkCsvTemplate(){
  const ex=['42','Hybrid','','M','Aluminum','Alvas','Cross 21S','Shimano Altus','21','SN-000042','','#03ff89','Green','2026-10-01','2026','700c','Disc','Flat','12.5','','available','',''];
  _downloadCsv('bikes-import-template.csv',[BK_CSV_COLS,ex],'bikes import template',0);
}
// Quotes, doubled quotes, CR LF, a BOM; the delimiter is whichever of , ; and tab the first line uses most.
function _csvParse(text){
  text=String(text||'').replace(/^﻿/,'');
  const first=text.split(/\r?\n/,1)[0]||'';
  const delim=[',',';','\t'].map(d=>[d,first.split(d).length-1]).sort((a,b)=>b[1]-a[1])[0][0];
  // Each row keeps the file line it starts on (row.line): blank lines are left out, so the
  // preview's line numbers could not be counted from a row's place in the list (2026-10-07).
  const rows=[];let row=[],cell='',q=false,ln=1,at=1;
  const end=()=>{row.push(cell);cell='';if(row.some(x=>String(x).trim()!=='')){row.line=at;rows.push(row);}row=[];};
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else{if(c==='\n')ln++;cell+=c;}continue;}
    // A quote opens a quoted cell only as its first character (bug hunt 2026-11-11): an inch mark typed unquoted
    // (29", 27.5") opened one mid-cell, and the rows after it folded into that cell and were lost without a word.
    if(c==='"'&&cell===''){q=true;continue;}
    if(c===delim){row.push(cell);cell='';continue;}
    if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;end();at=++ln;continue;}
    cell+=c;
  }
  if(cell!==''||row.length)end();
  // a sheet exported here and read back in: its last line says who took it (_takenBy), and is no row
  const z=rows.length>1&&rows[0].length>1?rows[rows.length-1].filter(x=>String(x).trim()):[];
  if(z.length===1&&/MicroMobility/.test(z[0])&&/\d/.test(z[0]))rows.pop();
  return rows;
}
// A real calendar day, not just the shape of one: 2026-13-01 is refused.
function _ymdReal(v){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v||''));if(!m)return false;const y=+m[1],mo=+m[2],d=+m[3],dt=new Date(Date.UTC(y,mo-1,d));return dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d;}
function _bkCsvHeaderMap(head){
  const norm=h=>String(h||'').trim().toLowerCase().replace(/[\s-]+/g,'_');
  const map={};
  head.forEach((h,i)=>{const n=norm(h);for(const k in _BK_HEAD_ALIASES)if(_BK_HEAD_ALIASES[k].includes(n)&&map[k]==null)map[k]=i;});
  return map;
}
function _bkCsvRows(text){
  const rows=_csvParse(text);if(rows.length<2)return{rows:[],err:'empty'};
  const map=_bkCsvHeaderMap(rows[0]);if(map.number==null||map.type==null)return{rows:[],err:'head'};
  // every bike's number, a retired bike's too (2026-10-05): it still wears its number, and the form
  // and the database refuse it, so the preview passed a row the import then lost
  const fleetNums=new Set(getBikes().filter(b=>b.bike_number!=null).map(b=>Number(b.bike_number)));
  const seen=new Set(),seenTags=new Set(),seenNames=new Set(),frames=_bkFrameList();
  const numOr=(v,int)=>{v=_asciiDigits(String(v||'').trim()).replace(',','.');if(!v)return null;const n=int?parseInt(v,10):parseFloat(v);return isNaN(n)?null:n;};
  const out=rows.slice(1).map((r,i)=>{
    const g=k=>map[k]==null?'':String(r[map[k]]??'').trim();
    const errs=[];
    const num=parseInt(_asciiDigits(g('number')),10);
    if(!(num>=1&&num<=9999))errs.push('bkImportErrNum');else if(fleetNums.has(num))errs.push('bkImportErrDup');else if(seen.has(num))errs.push('bkImportErrDupFile');
    if(num>=1)seen.add(num);
    const tyRaw=g('type').toLowerCase(),type=BK_CSV_TYPES.find(x=>x.toLowerCase()===tyRaw)||(tyRaw==='mtb'?'Mountain':null);
    if(!type)errs.push('bkImportErrType');
    // A Gravel bike counted as Road or Hybrid (bikes.counts_as); empty is Gravel's own, and any other type refuses a value
    const caRaw=g('counts_as').toLowerCase(),countsAs=caRaw==='road'?'Road':caRaw==='hybrid'?'Hybrid':null;
    if(caRaw&&(!countsAs||(type&&type!=='Gravel')))errs.push('bkImportErrCounts');
    const szRaw=g('size').toUpperCase(),size=BIKE_SIZES.includes(szRaw)?szRaw:(szRaw?null:'M');
    if(!size)errs.push('bkImportErrSize');
    const frRaw=g('frame'),frame=frames.find(f=>f.toLowerCase()===frRaw.toLowerCase())||frRaw||(frames.includes('Aluminum')?'Aluminum':frames[0]||'Aluminum');
    const stRaw=g('status').toLowerCase(),status=!stRaw?'available':BK_CSV_STATUSES.includes(stRaw)?stRaw:null;
    if(!status)errs.push('bkImportErrStatus');
    // The tag as the form and the resolver read it; one tag on two rows of the file is refused here
    // (one already on a fleet bike is not visible to this read, and is refused by the insert).
    const tag=_bkTagNorm(g('tag'))||null;
    if(tag){if(seenTags.has(tag))errs.push('bkTagTaken');seenTags.add(tag);}
    const dRaw=g('in_service'),inSvc=!dRaw?_todayISO():(_ymdReal(dRaw)?dRaw:null);
    if(!inSvc)errs.push('bkImportErrDate');
    // The model year as the form reads it (1990-2100): one out of range is said, not saved (full review 2026-12-22)
    const yRaw=g('model_year'),year=_bkPrivVal('year',yRaw);
    if(yRaw&&year==null)errs.push('bkYearRange');
    const hex=g('color'),colors=/^#?[0-9a-f]{6}$/i.test(hex)?[hex.startsWith('#')?hex:'#'+hex]:['#03ff89'];
    const bike={id:uid(),bike_number:num>=1?num:null,type:type||g('type'),counts_as:type==='Gravel'?countsAs:null,size:size||g('size'),frame_type:frame,brand:g('brand')||null,model:g('model')||null,groupset:g('groupset')||null,speeds:numOr(g('speeds'),true),
      serial_number:g('serial')||null,tag_uid:tag,colors,color_names:[g('color_name')||''],in_service_date:inSvc||null,model_year:year,wheel_size:g('wheel')||null,brake_type:g('brake')||null,
      pedal_type:g('pedal')||null,weight_kg:numOr(g('weight_kg')),rental_price:numOr(g('price')),status:status||'available',notes:g('notes')||null,retired_date:(status&&status!=='available')?_todayISO():null};
    bike.name=g('name')||genBikeName(bike.type,bike.frame_type,num>=1?num:0,bike.size);
    // A name typed in the file (a bike named after a person): one name on one bike still in the fleet, and once in the file,
    // as the form asks (full review 2026-12-22, app59-6; any bike may carry a person's name since the bike name choice)
    {const pn=String(g('name')||'').trim().toLowerCase();if(pn){if(_bkPersonTaken(g('name'))||seenNames.has(pn))errs.push('bkPersonTaken');seenNames.add(pn);}}
    return{line:r.line||i+2,bike,errs};
  });
  return{rows:out,err:null};
}
let _bkCsvPending=null;
async function _bkCsvPicked(el){
  const f=el&&el.files&&el.files[0];if(!f)return;
  let text='';try{text=await f.text();}catch(e){toast(t('bkImportBad'),'error');return;}
  try{el.value='';}catch(_){}
  _bkCsvPreview(text);
}
function _bkCsvPreview(text){
  const{rows,err}=_bkCsvRows(text);
  if(err||!rows.length){toast(err==='head'?t('bkImportHead'):t('bkImportNone'),'error');return;}
  const ok=rows.filter(r=>!r.errs.length),bad=rows.filter(r=>r.errs.length);
  _bkCsvPending=ok.map(r=>r.bike);
  const li=r=>`<tr${r.errs.length?' class="flt-rd"':''}><td>${r.line}</td><td>${esc(r.bike.bike_number??'')}</td><td>${esc(r.bike.name)}</td><td>${esc(r.bike.type)} · ${esc(r.bike.size)}</td><td>${esc([r.bike.brand,r.bike.model].filter(Boolean).join(' '))}</td><td>${r.errs.length?r.errs.map(k=>esc(t(k).replace('{0}',r.bike.name||''))).join(', '):esc(t('bkImportOk'))}</td></tr>`;
  confirmDialog({title:t('bkImportTitle'),
    body:`<div id="bk-import-sum">${esc(t('bkImportReady').replace('{0}',ok.length).replace('{1}',bad.length))}</div><div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper flt-csvwrap"><table class="queue-table bk-import-table flt-fs12"><thead><tr><th>#</th><th>${t('bikeNumberLabel')}</th><th>${t('bikeNameLabel')}</th><th>${t('bikeTypeLabel')}</th><th>${t('bikeBrand')}</th><th><span class="sr-only">${t('colActions')}</span></th></tr></thead><tbody>${rows.map(li).join('')}</tbody></table></div>`,
    confirmLabel:_tnk('bkImportGo',ok.length).replace('{0}',ok.length),confirmClass:'btn-green',onConfirm:()=>_bkCsvImport()});
  if(!ok.length){const b=document.querySelector('#confirm-modal .btn-green');if(b)b.disabled=true;}
}
async function _bkCsvImport(){
  const bikes=_bkCsvPending||[];_bkCsvPending=null;if(!bikes.length)return;
  const ids=[],refused=[];
  for(let i=0;i<bikes.length;i+=50){
    const chunk=bikes.slice(i,i+50);
    const r=await sb.from('bikes').insert(chunk);
    if(!r.error){ids.push(...chunk.map(b=>b.id));continue;}
    // One refused row refuses its whole chunk - a tag already on a fleet bike, which the preview
    // cannot see - and the import used to stop there. The chunk goes again a row at a time, so
    // only that row stays out; a refusal that is not a clash (a permission, the connection) ends it.
    let stop=false;
    for(const b of chunk){
      const r1=await sb.from('bikes').insert(b);
      if(!r1.error){ids.push(b.id);continue;}
      refused.push(r1);
      if(String(r1.error.code||'')!=='23505'){stop=true;break;}
    }
    if(stop)break;
  }
  if(refused.length)_writeErr(refused,'import bikes');
  const seenBM=new Set();
  for(const b of bikes){if(!ids.includes(b.id))continue;const k=(b.brand||'')+'|'+(b.model||'')+'|'+(b.groupset||'');if(seenBM.has(k))continue;seenBM.add(k);try{await _autoSaveBkOpts(b.brand,b.model,b.groupset);}catch(_){}}
  await loadData();
  if(!ids.length){renderBikes();return;}
  const msg=_lgw(()=>_tnk('bkImportDone',ids.length).replace('{0}',ids.length));
  toast(msg);
  pushUndo(msg,async()=>{
    const r=await sb.from('bikes').delete().in('id',ids);
    if(_writeErr(r,'undo import'))return false;
    await loadData();renderBikes();
  });
  renderBikes();
}
async function addBike(){if(_bkSaving)return;_bkSaving=true;try{await _addBikeNow();}finally{_bkSaving=false;}}
// The form's rental price as a number, 0 included (2026-10-05): parseFloat(...)||null read a bike set
// to 0 (by Set price on several bikes, or an import) as not set, and its next save wiped the 0.
function _bkRentalVal(){const v=parseFloat(S._bkRentalPrice);return Number.isFinite(v)?v:null;}
async function _addBikeNow(){
  const size=document.getElementById('bk-size').value||'M';
  const brandRaw=document.getElementById('bk-brand')?.value.trim();
  const brand=(brandRaw&&brandRaw!=='__add__')?brandRaw:null;
  const modelRaw=document.getElementById('bk-model')?.value.trim();
  const model=(modelRaw&&modelRaw!=='__add__')?modelRaw:null;
  const groupsetRaw=document.getElementById('bk-groupset')?.value.trim();
  const groupset=(groupsetRaw&&groupsetRaw!=='__add__')?groupsetRaw:null;
  const speedsRaw=document.getElementById('bk-speeds')?.value.trim();
  const speeds=speedsRaw?parseInt(speedsRaw)||null:null;
  if(!S.addBikeType){toast(t('errBikeTypeReq'),'error');return;}
  if(!S._bkFrame){toast(t('errBikeFrameReq'),'error');return;}
  const bikeNum=parseInt(document.getElementById('bk-number')?.value||S._bkNumber||'');
  if(!_bkNumOk(bikeNum))return;
  if(getBikes().some(b=>Number(b.bike_number)===bikeNum)){_formErr('bk-number',t('errBikeNumberDup'));return;}
  if(!_bkYearOk())return;
  const customName=S._bkNameMode==='person'?(document.getElementById('bk-name')?.value||'').trim():'';
  if(S._bkNameMode==='person'&&!_bkPersonNameOk(customName,null,'bk-name'))return;
  const name=customName||genBikeName(S.addBikeType,S._bkFrame,bikeNum,size);
  const wheel=_bkAddTyped('bk-wheel',S._bkWheelAdd,S._bkWheel),brake=_bkAddTyped('bk-brake',S._bkBrakeAdd,S._bkBrake);
  _autoSaveBkOpts(brand,model,groupset,S._bkWheelAdd?wheel:'',S._bkBrakeAdd?brake:'');
  const colorNames=S.addBikeColorNames.slice(0,S.addBikeColors.length).map(n=>n||'');
  const rentalPrice=_bkRentalVal();
  const startDate=(document.getElementById('bk-start')?.value||S._bkStartDate||_todayISO());
  const bike={id:uid(),name,size,type:S.addBikeType,counts_as:_bkCountsVal(),colors:[...S.addBikeColors],color_names:colorNames,status:'available',brand,model,groupset,speeds,rental_price:rentalPrice,frame_type:S._bkFrame,bike_number:bikeNum,in_service_date:startDate,retired_date:null,wheel_size:wheel||null,brake_type:brake||null,weight_kg:_bkWeightVal(),..._bkPrivPatch(true).patch};
  const ins=await sb.from('bikes').insert(bike);
  if(ins.error){
    // Another device took this number between the check above and the insert. It used to be
    // swapped for the next free one and saved anyway, under a name still carrying the old
    // number - but the number is the sticker on the frame, so the desk picks it, not the code:
    // the fleet reloads, the form stays open with the number flagged as taken.
    const e=ins.error,dup=String(e.code||'')==='23505'||/duplicate|unique/i.test(e.message||'');
    if(_bkTagTaken(e)){toast(t('bkTagTaken'),'error');return;} // the NFC tag, not the number: the form stays as it is
    if(dup){await loadData();renderBikes();toast(t('errBikeNumberDup'),'error');return;}
    _writeErr(ins,'add bike');return;
  }
  // The photo is written separately; a refusal is said and never undoes the bike
  if(S._bkPhoto)await _wr(sb.from('bikes').update({photo:S._bkPhoto}).eq('id',bike.id),'save bike photo');
  await _bkCostSave(bike.id,S._bkCost);
  await loadData();
  _resetBikeForm();
  toast(`${bike.name} ${t('toastAddedToFleet')}`);
  pushUndo(_lgw(()=>`${t('undoAddBike')} ${name}`),async()=>{
    const r=await sb.from('bikes').delete().eq('id',bike.id);
    if(_writeErr(r,'undo add bike'))return false;
    await loadData();renderBikes();
  });
  renderBikes();
}
