// ── The editor finds a sentence, takes a whole selection of photos, and says which languages are older (2026-12-30) ──
// Everything here goes by the schema the editor itself reads (SITE_SCHEMA_URL): no page, section or field is named by hand.
// A photo list: its items open with a photo and it takes many of them (the Gallery, Home's photo wall).
function _webPhF(f){return!!f&&f.type==='list'&&f.maxItems>=8&&!!(f.item||[])[0]&&f.item[0].type==='image';}
// One field of the page's schema and what it holds, list items one by one: cb(key,field,value,item index or -1,item field id).
function _webEach(pg,cb,saved){
  (pg.sections||[]).forEach(s=>(s.fields||[]).forEach(f=>{
    const k=pg.page+'.'+s.id+'.'+f.id,row=_web().rows[k],v=saved?(row?row.value:undefined):_webEdCur(k);if(v===undefined||v===null)return;
    if(f.type!=='list')return cb(k,f,v,-1,'',s);
    if(Array.isArray(v))v.forEach((it,i)=>(f.item||[]).forEach(x=>{if(it&&typeof it==='object')cb(k,x,it[x.id]!==undefined?it[x.id]:_webDefStored(x),i,x.id,s);}));
  }));
}
function _webFid(k,i,fid,lang){return`we-${k.replace(/\./g,'-')}${i>=0?'-'+i+'-'+fid:''}${lang&&lang!=='en'?'-'+lang:''}`;}
// ── Find a sentence: over what the form shows now, typed and not saved included, in English and Arabic ──
const WEB_FIND_N=30;
function _webFindRows(q){
  const E=_webEd(),A=[],B=[];
  (E.schema||[]).forEach(pg=>_webEach(pg,(k,f,v,i,fid,s)=>{
    if(f.type!=='text'&&f.type!=='longtext')return;
    const where=[_webLbl(pg.label),_webLbl(s.label),i>=0?t('webEdItem').replace('{0}',String(i+1)):'',_webLbl(f.label)].filter(Boolean).join(' · ');
    const L=['en','ar'].find(l=>_sxHit([v[l]],q)),row={k,i,fid,lang:L||'en',txt:v[L||'en']||'',where,f};
    if(L)A.push(row);else if(_sxHit([(f.label||{}).en,(f.label||{}).ar],q))B.push(row);
  }));
  SITE_TEXTS.forEach(f=>{const v=_webShown(f),L=['en','ar'].find(l=>_sxHit([v[l]],q));if(L)A.push({k:f.key,cs:1,i:-1,fid:'',lang:L,txt:v[L],where:t('webCsCard')+' · '+t(f.label)});});
  return A.concat(B);
}
function _webSnip(txt,q){
  const s=String(txt||'').replace(/\s+/g,' ').trim();if(s.length<=110)return s;
  const at=Math.max(0,s.toLowerCase().indexOf(String(q||'').trim().toLowerCase().split(/\s+/)[0]||'')),from=Math.max(0,at-35);
  return(from?'…':'')+s.slice(from,from+110).trim()+(from+110<s.length?'…':'');
}
function _webFindOut(){
  const q=String(_webEd().find||'').trim();if(q.length<2)return'';
  const L=_webFindRows(q);if(!L.length)return`<div class="web-muted" role="status">${esc(t('catNoMatch'))}</div>`;
  return L.slice(0,WEB_FIND_N).map(r=>`<button type="button" class="web-find-r" data-on-click="${_on('_webGo',r.k,r.i,r.fid,r.lang,!!r.cs)}"><span class="web-find-w">${esc(r.where)}</span><span dir="auto">${esc(_webSnip(r.txt,q))||'—'}</span></button>`).join('')
    +(L.length>WEB_FIND_N?`<div class="web-muted" role="status">${esc(t('webFindMore').replace('{0}',String(L.length-WEB_FIND_N)))}</div>`:'');
}
function _webFind(v){_webEd().find=v;const el=document.getElementById('web-find-out');if(el)el.innerHTML=_webFindOut();}
function _webFindHtml(){return`<div class="web-find"><label for="web-find">${esc(t('webFind'))}</label><input id="web-find" type="search" autocomplete="off" value="${esc(_webEd().find||'')}" placeholder="${esc(t('webFindPh'))}" data-on-input="${_on('_webFind',_P('value'))}"><div id="web-find-out" class="web-find-out">${_webFindOut()}</div></div>`;}
// Opens a field: its page, its section, its other languages if it is one of them, and the box itself.
function _webGo(k,i,fid,lang,cs){
  const E=_webEd();let el;
  if(!cs){const[page,sid]=k.split('.');E.page=page;E.open[page+'.'+sid]=true;renderWebsite();el=document.getElementById(_webFid(k,i,fid,lang));}
  else el=document.querySelector(`[data-web-key="${k}"][data-web-lang="${lang}"]`);
  if(!el)return;
  const d=el.closest('details');if(d)d.open=true;
  el.focus({preventScroll:true});el.scrollIntoView({block:'center'});
}
// ── Older than the English: a language's text is older when the English it was written beside is not today's. Read from the
// changes the site already keeps (site_content_history, admins): the earliest known version with that very text says which
// English it went with. The day is when today's English came. Not in the kept changes: nothing is said.
async function _wlgLoad(){
  const E=_webEd();if(E.hx||E.hxB||!isAdmin())return;E.hxB=true;
  let r;try{r=await sb.from('site_content_history').select('id,key,old_value,new_value,changed_at').not('key','in','('+WEB_HIST_OTHER.map(k=>'"'+k+'"').join(',')+')').order('id',{ascending:false}).limit(400);}catch(e){r={error:e};}
  E.hx=r.error||!Array.isArray(r.data)?[]:r.data; // refused or unread: no mark
  if(E.hx.length&&S.view==='staff'&&S.staffTab==='website')renderWebsite();
}
// A key's versions, oldest first: [{v,at}]. The newest changes are the ones _webLoad reads after every save.
function _wlgVers(k){
  const m=new Map();[...(_webEd().hx||[]),...(_web().hist||[])].forEach(h=>{if(h.key===k)m.set(Number(h.id),h);});
  const L=[...m.values()].sort((a,b)=>a.id-b.id);if(!L.length)return[];
  const f=_webEd().fields[k];
  // Before its first saved change a key had the design's own text.
  return[{v:L[0].old_value??(f?_webDefStored(f):null),at:''},...L.map(h=>({v:h.new_value??(f?_webDefStored(f):null),at:h.changed_at}))];
}
function _wlgSince(k,fid,lang,txt,en){
  txt=String(txt||'').trim();en=String(en||'').trim();if(!txt||!en)return'';
  const leaf=v=>fid?(Array.isArray(v)?v.map(it=>it&&it[fid]):[]):[v];
  let first=null,since='';
  for(const{v,at}of _wlgVers(k)){
    const E=leaf(v).filter(x=>x&&typeof x==='object'&&String(x[lang]||'').trim()===txt).map(x=>String(x.en||'').trim());if(!E.length)continue;
    if(!first){first=E;if(E.includes(en))return'';} // written beside today's English
    else if(E.includes(en)){if(!since)since=at;}else since='';
  }
  return since;
}
function _wlgLangs(f){return f.mono?[]:f.enArOnly?[['ar','العربية']]:[['ar','العربية'],...WEB_TX_LANGS];}
function _wlgMark(d){return d?`<span class="web-old">${_pill('warning',esc(t('wlgOld')))} <span>${esc(t('wlgSince').replace('{0}',shortDate(d)))}</span></span>`:'';}
function _wlgOf(pg){ // the page's saved texts: the languages behind, in the order of the page
  const out=[];if(!(_webEd().hx||[]).length&&!(_web().hist||[]).length)return out;
  _webEach(pg,(k,f,v,i,fid,s)=>{if(f.type!=='text'&&f.type!=='longtext')return;
    _wlgLangs(f).forEach(([c,name])=>{const d=v&&v[c]?_wlgSince(k,fid,c,v[c],v.en):'';if(d)out.push({k,i,fid,c,name,d,where:[_webLbl(s.label),i>=0?t('webEdItem').replace('{0}',String(i+1)):'',_webLbl(f.label)].filter(Boolean).join(' · ')});});},true);
  return out;
}
function _wlgPageHtml(L){
  if(!L.length)return'';
  return`<details class="web-old-list"${_webEd().oldOpen?' open':''}>
    <summary data-on-click="${_on('_wlgTog')}">${_artIcon('warn',13)} ${esc(t('wlgOldN').replace('{0}',String(L.length)))}</summary>
    ${L.map(x=>`<button type="button" class="web-find-r" data-on-click="${_on('_webGo',x.k,x.i,x.fid,x.c,false)}"><span class="web-find-w">${esc(x.where)}</span><span><b>${esc(x.name)}</b> · ${esc(t('wlgSince').replace('{0}',shortDate(x.d)))}</span></button>`).join('')}</details>`;
}
function _wlgTog(){const E=_webEd();E.oldOpen=!E.oldOpen;}
// ── Photos, many at once ──
// They go up one after another by the same steps as one photo (_webPhPut), and land together at the front in the order they
// were chosen. One refused is named with its reason; the others stay.
function _webPhFoot(k,f,n){
  const E=_webEd(),P=(E.ph||{})[k];if(!_webPhF(f))return'';
  return`<div class="web-ph"><button type="button" class="btn-sm btn-primary" ${n>=f.maxItems||(P&&P.on)||E.busy[k]?'disabled':''} data-on-click="${_on('_webPhPick',k)}">${_artIcon('camera',12)} ${esc(t('webPhAdd'))}</button><div id="web-ph-${k.replace(/\./g,'-')}" class="web-ph-st" role="status">${_webPhSt(k)}</div></div>`;
}
function _webPhSt(k){
  const P=(_webEd().ph||{})[k];if(!P)return'';
  return(P.on?`<span>${esc(t('webPhProg').replace('{0}',String(P.i)).replace('{1}',String(P.n)))}</span>`:'')
    +(P.bad.length?`<div class="web-ph-bad"><b>${esc(t('webPhFail'))}</b><ul>${P.bad.map(b=>`<li><bdi>${esc(b.name)}</bdi>: ${esc(t(b.why))}</li>`).join('')}</ul></div>`:'');
}
function _webPhPaint(k){const el=document.getElementById('web-ph-'+k.replace(/\./g,'-'));if(el)el.innerHTML=_webPhSt(k);}
function _webPhPick(k){
  const inp=document.createElement('input');inp.type='file';inp.multiple=true;inp.accept='image/jpeg,image/png,image/webp,image/avif';inp.id='web-ph-in';
  inp.onchange=()=>{const L=[...(inp.files||[])];if(L.length)_webPhAdd(k,L);};
  inp.click();
}
async function _webPhAdd(k,files){
  const E=_webEd(),f=E.fields[k],sk=k.split('.').slice(0,2).join('.');if(!_webPhF(f))return;
  if(_roNow()){_roRefusal();return;}
  if(E.busy[k]||E.busy[sk]){toast(t('webEdUploading'),'info');return;} // one photo on its way to an item: the items may not move
  const P=(E.ph=E.ph||{})[k]={on:true,i:0,n:0,bad:[]},got=[],len=()=>(_webEdCur(k)||[]).length;
  const room=Math.max(0,f.maxItems-len()),take=files.slice(0,room);
  files.slice(room).forEach(x=>P.bad.push({name:x.name,why:'webPhFull'}));P.n=take.length;
  E.busy[k]=(E.busy[k]||0)+1;renderWebsite();
  try{
    for(const file of take){
      P.i++;_webPhPaint(k);
      const r=await _webPhPut(file,k.split('.')[0]);
      if(r.path)got.push({p:r.path,name:file.name});else{P.bad.push({name:file.name,why:r.why});_webPhPaint(k);}
    }
    for(let n=0;_web().busy&&n<150;n++)await new Promise(r=>setTimeout(r,100)); // as one photo waits for a reload on its way
    const over=got.splice(Math.max(0,f.maxItems-len())); // items added by hand meanwhile took the room
    over.forEach(x=>P.bad.push({name:x.name,why:'webPhFull'}));
    if(over.length)_webPhDrop(over.map(x=>x.p));
    if(got.length){
      const cur=JSON.parse(JSON.stringify(_webEdCur(k)||[]));
      E.edits[k]=got.map(x=>{const it={};f.item.forEach(d=>{it[d.id]=_webDefStored(d);});it[f.item[0].id]={url:'/media/'+x.p};return it;}).concat(cur);
      E.nf=(E.nf||[]).concat(got.map(x=>x.p));
    }
  }finally{P.on=false;E.busy[k]=Math.max(0,(E.busy[k]||0)-1);}
  // A caption being typed moved down with its photo: the caret goes with it.
  const a=document.activeElement,pre='we-'+k.replace(/\./g,'-')+'-',m=got.length&&a&&a.id&&a.id.startsWith(pre)&&/^(\d+)(-.+)$/.exec(a.id.slice(pre.length));
  const sel=m?[a.selectionStart,a.selectionEnd]:null;if(m)a.blur();
  if(S.view==='staff'&&S.staffTab==='website')renderWebsite();
  if(m){const el=document.getElementById(pre+(Number(m[1])+got.length)+m[2]);if(el){el.focus({preventScroll:true});try{el.setSelectionRange(sel[0],sel[1]);}catch(_){}}}
  _webEdSyncSave(sk);
  if(got.length)toast(t('webPhDone').replace('{0}',String(got.length)),P.bad.length?'warning':'success');
  else if(P.bad.length)toast(t('webPhFail'),'error');
}
async function _webPhDrop(L){try{await sb.storage.from('site').remove(L.flatMap(p=>[p,...[640,1280].map(w=>p.replace(/\.(jpg|png)$/,'.w'+w+'.webp'))]));}catch(_){}}
