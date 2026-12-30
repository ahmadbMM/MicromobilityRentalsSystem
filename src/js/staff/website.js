// Keys of site_content other sections own and save their own way (an updated_at compare, or a server function): their
// changes are not the Website history's to list or put back (full review 2026-12-22, app64-3). They filled its 40 rows
// with raw key names, and Put back on one whose old value was empty deleted the key (the message templates).
const WEB_HIST_OTHER=['msg.templates','booking.window','community.form','biz.public','testimonials.on','t100.on','t100.at','t100.prices','t100.countdown','t100.bikes','t100.train','experiences.learn.taking','experiences.learn.on'];
// keys (full review 2026-12-22, app64-2): after a switch, a save or a put back only the keys written are read again and
// merged; every such tap read the whole table (the other sections' values with it). The first read pages, in key order:
// one request stops at 1000 rows without a word, and a dropped site.coming_soon read as "closed".
async function _webLoad(keys){
  const W=_web();if(W.busy)return;W.busy=true;
  const part=Array.isArray(keys)&&keys.length>0&&keys.length<=100&&W.loaded&&!W.missing&&!W.err;
  // The newest read wins (bug hunt 2026-11-18, app44-3): a save reads again at once, also while an earlier read is out,
  // and that older read landing last put the rows from before the second save back in the form. One left behind stops.
  const gen=W.loadGen=(W.loadGen||0)+1;
  try{
    // No updated_by (2026-10-07, migration 20261007233000): the row names nobody since, as anyone may read it; who
    // saved what is site_content_history's changed_by, which only admins read (below).
    const r=part?await sb.from('site_content').select('key,value,updated_at').in('key',keys):await _pagedAll(()=>sb.from('site_content').select('key,value,updated_at').order('key'));
    if(gen!==W.loadGen)return;
    if(r.error)throw r.error;
    if(part){keys.forEach(k=>{delete W.rows[k];});(r.data||[]).forEach(x=>{W.rows[x.key]=x;});}
    else W.rows=Object.fromEntries((r.data||[]).map(x=>[x.key,x]));
    const h=await sb.from('site_content_history').select('id,key,old_value,new_value,changed_at,changed_by').not('key','in','('+WEB_HIST_OTHER.map(k=>'"'+k+'"').join(',')+')').order('id',{ascending:false}).limit(40);
    if(gen!==W.loadGen)return;
    W.hist=h.error?[]:(h.data||[]);
    W.missing=false;W.err=null;
  }catch(e){
    if(gen!==W.loadGen)return;
    const msg=String((e&&e.message)||'');
    // Before the migration is applied the table is simply not there: say so, not "failed".
    W.missing=(e&&(e.code==='PGRST205'||e.code==='42P01'))||(/site_content/.test(msg)&&/could not find|does not exist/i.test(msg));
    W.err=W.missing?null:e;
    if(!W.missing)try{_logError('website load: '+msg,'website',true);}catch(_){}
  }
  W.loaded=true;W.busy=false;
  if(S.view==='staff'&&S.staffTab==='website')renderWebsite();
}
// What is stored for a text (or its default), and what the form shows (the draft if typed).
function _webStored(f){const v=(_web().rows[f.key]||{}).value;return{en:(v&&typeof v.en==='string')?v.en:f.def.en,ar:(v&&typeof v.ar==='string')?v.ar:f.def.ar};}
function _webShown(f){const d=_web().draft[f.key]||{},st=_webStored(f);return{en:d.en??st.en,ar:d.ar??st.ar};}
function _webDirty(){return SITE_TEXTS.some(f=>{const a=_webShown(f),b=_webStored(f);return a.en!==b.en||a.ar!==b.ar;});}
// Anything but an explicit false keeps the site closed - the website reads it the same way.
function _webComingSoon(){const r=_web().rows['site.coming_soon'];return !(r&&r.value===false);}
function _webPageOn(k){const r=_web().rows['page.'+k+'.visible'];return !!(r&&r.value===true);}
function _webDraft(key,lang,val){
  const W=_web();W.draft[key]=Object.assign({},W.draft[key],{[lang]:val});
  _webSyncActions();
}
// Typing does not repaint (the field would lose the caret); only the buttons follow along.
function _webSyncActions(){
  const W=_web(),dirty=_webDirty();
  const s=document.getElementById('web-save'),d=document.getElementById('web-discard');
  if(s){s.disabled=!dirty||W.saving;s.textContent=W.saving?t('webSaving'):t('saveBtn');}
  if(d)d.disabled=!dirty||W.saving;
}
function _webDiscard(){_web().draft={};renderWebsite();}
async function _webSaveTexts(){
  const W=_web();if(W.saving)return;
  const changes=[];
  for(const f of SITE_TEXTS){
    const next=_webShown(f),cur=_webStored(f);
    const v={en:String(next.en).trim(),ar:String(next.ar).trim()};
    if(!v.en||!v.ar){toast(t('webErrEmpty').replace('{0}',t(f.label)),'error');return;}
    if(v.en.length>f.max||v.ar.length>f.max){toast(t('webErrLong').replace('{0}',t(f.label)).replace('{1}',String(f.max)),'error');return;}
    if(v.en===cur.en&&v.ar===cur.ar)continue;
    changes.push({key:f.key,value:v,prev:W.rows[f.key]?W.rows[f.key].value:null});
  }
  if(!changes.length){W.draft={};renderWebsite();return;}
  W.saving=true;_webSyncActions();
  const bad=await _wr(sb.from('site_content').upsert(changes.map(c=>({key:c.key,value:c.value,updated_by:_opName()||null}))),'website save');
  W.saving=false;
  if(bad){_webSyncActions();return;}
  W.draft={};
  const names=_lgw(()=>changes.map(c=>t((SITE_TEXTS.find(f=>f.key===c.key)||{}).label||'')).join(', '));
  pushUndo(_lgw(()=>t('webSavedLog').replace('{0}',_lgwV(names))),()=>_webRestore(changes.map(c=>({key:c.key,value:c.prev}))));
  toast(t('webSaved'));
  W.busy=false;await _webLoad(changes.map(c=>c.key));
}
// Puts values back. A value of null means the key did not exist before: it is removed, and the
// website shows its default again.
async function _webRestore(items){
  const up=items.filter(i=>i.value!==null&&i.value!==undefined),del=items.filter(i=>i.value===null||i.value===undefined).map(i=>i.key);
  if((up.length&&await _wr(sb.from('site_content').upsert(up.map(i=>({key:i.key,value:i.value,updated_by:_opName()||null}))),'website restore'))
    ||(del.length&&await _wr(sb.from('site_content').delete().in('key',del),'website restore'))){_web().busy=false;await _webLoad(items.map(i=>i.key));return false;}
  _web().busy=false;await _webLoad(items.map(i=>i.key));
  return true; // doUndo reads false as "nothing was reversed"
}
function _webSetComingSoon(on){
  const home=SITE_PAGES.find(p=>p.key==='home');
  if(!on&&!(home&&home.built)){renderWebsite();return;} // nothing behind it yet
  renderWebsite(); // the switch shows what is saved until the choice is confirmed
  confirmDialog({
    title:on?t('webCsOnTitle'):t('webCsOffTitle'),
    body:esc(on?t('webCsOnBody'):t('webCsOffBody')),
    confirmLabel:on?t('webCsOnBtn'):t('webCsOffBtn'),
    confirmClass:on?'btn-primary':'btn-red',
    onConfirm:async()=>{
      const prev=(_web().rows['site.coming_soon']||{}).value;
      if(!(await _webRestore([{key:'site.coming_soon',value:on}])))return; // refused: nothing to undo
      pushUndo(_lgw(()=>on?t('webCsOnLog'):t('webCsOffLog')),()=>_webRestore([{key:'site.coming_soon',value:prev===undefined?null:prev}]));
    }
  });
}
// A built page is switched on or off at once, with undo - one page is not the whole site, so
// no confirmation is asked (the Coming Soon switch asks). Until Coming Soon is off, a page that
// is on opens together with the site.
async function _webSetPage(key,on){
  const p=SITE_PAGES.find(x=>x.key===key);
  if(!p||!p.built||key==='home'){renderWebsite();return;}
  const k='page.'+key+'.visible',prev=(_web().rows[k]||{}).value,nm=S.lang==='ar'?p.ar:p.en;
  const msg=_lgw(()=>(on?t('webPageOnLog'):t('webPageOffLog')).replace('{0}',nm));
  if(!(await _webRestore([{key:k,value:!!on}])))return;
  pushUndo(msg,()=>_webRestore([{key:k,value:prev===undefined?null:prev}]));
  toast(msg);
}
function _webPutBack(id){
  const h=(_web().hist||[]).find(x=>x.id===id);if(!h||WEB_HIST_OTHER.includes(h.key))return;
  confirmDialog({
    title:t('webPutBackTitle'),
    body:esc(t('webPutBackBody').replace('{0}',_webKeyName(h.key)).replace('{1}',_webValText(h.old_value,h.key))),
    confirmLabel:t('webPutBack'),confirmClass:'btn-primary',
    onConfirm:()=>_webRestore([{key:h.key,value:h.old_value}])
  });
}
function _webKeyName(k){
  const f=SITE_TEXTS.find(x=>x.key===k);if(f)return t(f.label);
  if(k==='site.coming_soon')return t('webCsSwitch');
  const m=/^page\.([a-z_]+)\.visible$/.exec(k),p=m&&SITE_PAGES.find(x=>x.key===m[1]);
  if(p)return(S.lang==='ar'?p.ar:p.en)+' · '+t('webColVisible');
  const E=_webEd(),ef=E.fields[k];
  if(ef){const [pg,sid]=k.split('.');const P=(E.schema||[]).find(x=>x.page===pg),Sec=P&&(P.sections||[]).find(x=>x.id===sid);return[P&&_webLbl(P.label),Sec&&_webLbl(Sec.label),_webLbl(ef.label)].filter(Boolean).join(' · ');}
  return k;
}
function _webValText(v,key){
  if(v===null||v===undefined)return /^(site|page)\./.test(String(key||''))?t('webValNotSet'):t('webValDefault');
  if(v===true)return t('webValOn');if(v===false)return t('webValOff');
  if(Array.isArray(v))return _tn('webValItems',v.length);
  if(typeof v==='object'&&typeof v.url==='string')return v.url?t('webValPhoto')+' '+String(v.url).split('/').pop():t('webValDefault');
  if(typeof v==='object'&&typeof v.href==='string')return v.href||'—';
  if(typeof v==='number')return String(v);
  if(typeof v==='object'&&(typeof v.en==='string'||typeof v.ar==='string')){const x=S.lang==='ar'?(v.ar||v.en):(v.en||v.ar);return String(x).length>60?String(x).slice(0,57)+'…':String(x);}
  return String(JSON.stringify(v)).slice(0,60);
}
