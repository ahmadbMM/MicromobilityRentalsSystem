// ── Custom bikes, the staff section (2026-12-01, migration 20261201235500) ─────────────────────────────────────────
// /custom-bikes, in Money after the Store on the rail (the part staff-parts/custombike.js). The website's custom bike
// designer (micromobility.sa/custom-bike) sends a rider's design of a road bike through custom_bike_request; staff read
// and work the requests here. Sales' right in the database (_staff_mod('cashier')), so the section is derived from Sales
// (_modIds, _MOD_PARENT) and staff_set_access never hears of it. A request: its reference (CB-0001), when it came
// (Riyadh), the customer and their mobile (a WhatsApp link), the two totals and their sum, the status. Details opens
// the two orders apart - Factory order (what the manufacturer builds, each line with its Pantone code where it has
// one) and MicroMobility order (the accessories supplied here) - the customer's note, the team's note and the status,
// each saved through staff_custom_bike_set and logged. The lines are the English snapshot the website wrote, so staff
// read what the customer read. Open design opens the design on the website; the two Copy buttons put a plain-text
// sheet on the clipboard (the factory's without prices or the customer's details). Names _cbk*, keys cbk*, classes
// .cbk-*. A database without the functions draws the could-not-load state with Try again.
const CBK_ST={new:'cbkStNew',contacted:'cbkStContacted',quoted:'cbkStQuoted',ordered:'cbkStOrdered',delivered:'cbkStDelivered',cancelled:'cbkStCancelled'};
const CBK_TONE={new:'warning',contacted:'info',quoted:'info',ordered:'success',delivered:'muted',cancelled:'muted'};
function _cbkV(){return S._cbkV||(S._cbkV={q:'',st:'',n:40,open:{}});}
async function _cbkLoad(force){
  if(!sb||S._cbkBusy||(!force&&S._cbkAt&&Date.now()-S._cbkAt<6e4))return;
  S._cbkBusy=true;S._cbkAt=Date.now();
  let r;try{r=await sb.rpc('staff_custom_bike_list',{p_status:null});
    // the list comes 300 at a time, newest first: the pages after it are read by p_before (the last id of the page
    // before; bug hunt 2026-12-09, r2stg). A database still on the one-page function refuses p_before: then the
    // requests still being worked are read by status too, so open ones past the newest 300 stay in the list.
    let all=null;
    if(r&&!r.error&&Array.isArray(r.data)&&r.data.length>=300){
      all=r.data.slice();let pg=r.data;
      for(let i=0;i<60&&pg.length>=300;i++){
        const q=await sb.rpc('staff_custom_bike_list',{p_status:null,p_before:pg[pg.length-1].id});
        if(!q||q.error||!Array.isArray(q.data)){all=null;break;}
        pg=q.data;all=all.concat(pg);
      }
      if(all)r={data:all};
    }
    if(!all&&r&&!r.error&&Array.isArray(r.data)&&r.data.length>=300){
      const more=await Promise.all(['new','contacted','quoted','ordered'].map(k=>sb.rpc('staff_custom_bike_list',{p_status:k})));
      const by=new Map(r.data.map(x=>[String(x.id),x]));more.forEach(m=>{if(m&&!m.error&&Array.isArray(m.data))m.data.forEach(x=>{if(!by.has(String(x.id)))by.set(String(x.id),x);});});
      r={data:[...by.values()].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))||(Number(b.id)-Number(a.id)))};
    }}catch(e){r={error:e};}
  S._cbkBusy=false;
  const was=S._cbkSig;
  if(r&&!r.error&&Array.isArray(r.data)){S._cbk=r.data;S._cbkErr=false;S._cbkGone=false;_cbkCounted();}
  else{S._cbkErr=true;if(r&&r.error&&_rpcAbsent(r.error))S._cbkGone=true;}
  S._cbkSig=JSON.stringify([S._cbk||null,!!S._cbkErr]);
  if(S.view==='staff'&&S.staffTab==='custombikes'&&(force||S._cbkSig!==was))renderCustomBikes();
}
// The rail's number from the list in hand.
function _cbkCounted(){S._cbkN=(S._cbk||[]).filter(x=>x.status==='new').length;S._cbkCAt=Date.now();_cbkRailSync();}
function _cbkGet(id){return(S._cbk||[]).find(x=>String(x.id)===String(id))||null;}
function _cbkPaint(){if(S.view==='staff'&&S.staffTab==='custombikes')renderCustomBikes();}
function _cbkSet(k,v){const W=_cbkV();W[k]=String(v||'');W.n=40;renderCustomBikes();}
function _cbkQ(v){const W=_cbkV();W.q=String(v||'');W.n=40;const h=document.getElementById('cbk-list');if(h)h.innerHTML=_cbkListHtml();else renderCustomBikes();}
function _cbkMore(){_cbkV().n+=40;renderCustomBikes();}
function _cbkOpen(id){const o=_cbkV().open;o[id]=!o[id];_cbkPaint();const b=document.querySelector(`#tab-custombikes .cbk-row[data-cbk="${CSS.escape(String(id))}"] .cbk-open`);if(b)try{b.focus({preventScroll:true});}catch(_){}}
function _cbkShown(){
  const W=_cbkV(),q=W.q.trim().toLowerCase();
  return(S._cbk||[]).filter(x=>(!W.st||x.status===W.st)&&(!q||_sxHit([x.ref,x.name],q)||_phoneHit(x.phone,W.q)));
}
function _cbkSar(n){return _money(Number(n)||0);}
// An order's lines: the label, the value with its Pantone code under it, the price.
function _cbkLines(L){
  L=Array.isArray(L)?L:[];
  if(!L.length)return`<div class="am-meta cbk-none">${esc(t('cbkNoLines'))}</div>`;
  return`<table class="cbk-lines"><tbody>${L.map(l=>`<tr><th scope="row"><bdi>${esc(l&&l.k||'')}</bdi></th><td><bdi>${esc(l&&l.v||'')}</bdi>${l&&l.pantone?`<span class="cbk-pan">${esc(t('cbkPantone'))}: <bdi dir="ltr">${esc(l.pantone)}</bdi></span>`:''}</td><td class="cbk-p">${_cbkSar(l&&l.p)}</td></tr>`).join('')}</tbody></table>`;
}
function _cbkRow(x){
  const W=_cbkV(),id=x.id,sid=esc(String(id)),ro=!_editOk('custombikes'),open=!!W.open[id],wa=_waDigits(x.phone);
  const kv=(k,v)=>`<div class="ca-kv"><span>${esc(k)}</span><b>${v}</b></div>`;
  const grp=(cls,k,tot,L)=>`<section class="cbk-grp ${cls}" aria-labelledby="${cls}-${sid}"><h2 class="cbk-gh" id="${cls}-${sid}"><span>${esc(t(k))}</span><b>${_cbkSar(tot)}</b></h2>${_cbkLines(L)}</section>`;
  const txt=(k,v)=>v?`<div class="cbk-txt"><span class="cbk-k">${esc(t(k))}</span><p dir="auto">${esc(v)}</p></div>`:'';
  const D=(S._cbkDraft||{})[id];
  const det=open?`<div class="cbk-det" id="cbk-det-${sid}">
      <div class="cbk-grps">${grp('cbk-fac','cbkFactory',x.factory_total,x.factory)}${grp('cbk-shop','cbkShop',x.shop_total,x.shop)}</div>
      ${txt('cbkNote',x.notes)}
      ${ro?txt('cbkStaffNote',x.staff_note):`<div class="form-group cbk-ed"><label for="cbk-note-${sid}">${esc(t('cbkStaffNote'))}</label><textarea id="cbk-note-${sid}" rows="2" maxlength="1000" dir="auto" data-on-input="${_on('_cbkDraftIn',id,_EL)}">${esc(D!=null?D:x.staff_note||'')}</textarea><button type="button" class="btn-sm btn-secondary cbk-save" data-on-click="${_on('_cbkSaveNote',id)}">${esc(t('saveBtn'))}</button></div>
      <div class="form-group cbk-stf"><label for="cbk-st-${sid}">${esc(t('colStatus'))}</label><select id="cbk-st-${sid}" data-on-change="${_on('_cbkStatus',id,_P('value'))}">${Object.keys(CBK_ST).map(k=>`<option value="${k}"${x.status===k?' selected':''}>${esc(t(CBK_ST[k]))}</option>`).join('')}</select></div>`}
    </div>`:'';
  return`<div class="ca-row cbk-row" data-cbk="${sid}" data-status="${esc(x.status)}">
    <div class="ca-head"><div class="cbk-grow"><div class="ca-name"><bdi dir="ltr" class="cbk-ref">${esc(x.ref||'')}</bdi> <bdi>${esc(x.name||'')}</bdi></div><div class="ca-when">${esc(fmtStamp(x.created_at))}</div></div>${_pill(CBK_TONE[x.status],esc(t(CBK_ST[x.status]||'cbkStNew')),'cbk-pill')}</div>
    <div class="ca-grid">
      ${kv(t('wsLblPhone'),wa?`<a class="cbk-wa" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer">${_artIcon('whatsapp',13)}<bdi dir="ltr">${esc(fmtPhone(String(x.phone)))}</bdi></a>`:'—')}
      ${kv(t('cbkFactory'),_cbkSar(x.factory_total))}${kv(t('cbkShop'),_cbkSar(x.shop_total))}${kv(t('cbkTotal'),_cbkSar((Number(x.factory_total)||0)+(Number(x.shop_total)||0)))}
    </div>
    ${det}
    <div class="ca-actions"><button type="button" class="btn-sm btn-secondary cbk-open" aria-expanded="${open}" data-on-click="${_on('_cbkOpen',id)}">${esc(t(open?'cbkHide':'cbkDetails'))}</button>
      <a class="btn-sm btn-secondary cbk-design" href="${esc(SITE_URL+'/custom-bike?d='+encodeURIComponent(x.code||''))}" target="_blank" rel="noopener noreferrer">${esc(t('cbkOpenDesign'))}</a>
      <button type="button" class="btn-sm btn-secondary cbk-copy-f" data-on-click="${_on('_cbkCopy',id,'f')}">${esc(t('cbkCopyF'))}</button>
      <button type="button" class="btn-sm btn-secondary cbk-copy-s"${Array.isArray(x.shop)&&x.shop.length?'':' disabled'} data-on-click="${_on('_cbkCopy',id,'s')}">${esc(t('cbkCopyS'))}</button></div>
  </div>`;
}
function _cbkCsv(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const L=_cbkShown(),ls=a=>(Array.isArray(a)?a:[]).filter(Boolean).map(l=>`${l.k||''}: ${l.v||''}`).join('; ');if(!L.length)return;
  _downloadCsv('custom_bikes.csv',[['#',t('colDate'),t('colStatus'),t('nameLabel'),t('wsLblPhone'),t('catColModel'),t('cbkFactory')+' (SAR)',t('cbkShop')+' (SAR)',t('cbkTotal')+' (SAR)',t('cbkFactory'),t('cbkShop'),t('cbkNote'),t('cbkStaffNote')],
    ...L.map(x=>[x.ref,fmtStamp(x.created_at),t(CBK_ST[x.status]||'cbkStNew'),x.name,x.phone,x.model,Number(x.factory_total)||0,Number(x.shop_total)||0,(Number(x.factory_total)||0)+(Number(x.shop_total)||0),ls(x.factory),ls(x.shop),x.notes,x.staff_note])],t('cbkTitle'));
}
function _cbkListHtml(){
  const W=_cbkV(),L=_cbkShown();
  if(!L.length)return _emptyState(esc(t(W.q.trim()||W.st?'cbkNoMatch':'cbkEmpty')));
  return L.slice(0,W.n).map(_cbkRow).join('')
    +_nOfM(Math.min(W.n,L.length),L.length,_on('_cbkMore'),40,'cbk-more');
}
function _cbkDraftIn(id,el){(S._cbkDraft=S._cbkDraft||{})[id]=el.value;}
// One write: the status or the note (null keeps either). The row comes back as the database holds it.
async function _cbkWrite(x,args,ctx){
  if(S._cbkWr)return null;S._cbkWr=true;
  let r;try{r=await sb.rpc('staff_custom_bike_set',{p_id:Number(x.id),p_status:null,p_note:null,...args});}catch(e){r={error:e};}
  S._cbkWr=false;
  if(r&&r.error){_writeErr(r,ctx);return null;}
  const d=r&&r.data;
  if(!d||!d.ok||!d.row){toast(t('cbkGone'),'error');_cbkLoad(true);return null;}
  Object.assign(x,d.row);_cbkCounted();
  return d.row;
}
async function _cbkStatus(id,st){
  const x=_cbkGet(id);if(!x)return;
  if(!_editOk('custombikes')){_roRefusal();_cbkPaint();return;}
  if(!CBK_ST[st]||x.status===st)return;
  if(!(await _cbkWrite(x,{p_status:st},'custom bike status'))){_cbkPaint();return;}
  const msg=_lgw(()=>t('cbkDoneSt').replace('{0}',x.ref).replace('{1}',t(CBK_ST[st])));
  logAction(msg,{k:'custombikes',e:'custom_bike_requests',id:String(x.id)});toast(msg,'success');
  _cbkPaint();
}
// The team's note, as typed ('' clears it).
async function _cbkSaveNote(id){
  const x=_cbkGet(id);if(!x)return;
  if(!_editOk('custombikes')){_roRefusal();return;}
  const D=(S._cbkDraft||{})[id];if(D==null)return;
  const note=String(D).trim();
  if(note!==(x.staff_note||'')){
    if(!(await _cbkWrite(x,{p_note:note},'custom bike note')))return;
    const msg=_lgw(()=>t('cbkDoneNote').replace('{0}',x.ref));
    logAction(msg,{k:'custombikes',e:'custom_bike_requests',id:String(x.id)});toast(msg,'success');
  }
  delete S._cbkDraft[id];_cbkPaint();
}
// The sheets are plain text in English, as the lines the website wrote are. The factory's has no price and nothing
// about the customer; ours has the accessories with their prices.
function _cbkSheet(x,which){
  const f=which==='f',L=((f?x.factory:x.shop)||[]).filter(Boolean);
  const head=f?['MicroMobility custom bike: factory order','Reference: '+x.ref,'Model: '+String(x.model||'').toUpperCase()]:['MicroMobility order: accessories','Reference: '+x.ref];
  const rows=L.map(l=>f?`${l.k}: ${l.v}${l.pantone?' (Pantone: '+l.pantone+')':''}`:`${l.k}: ${l.v}, ${_money(l.p,_NOISO)}`);
  return[...head,'',...rows,...(f?[]:['','Total: '+_money(x.shop_total,_NOISO)])].join('\n');
}
async function _cbkCopy(id,which){
  const x=_cbkGet(id);if(!x)return;
  try{await navigator.clipboard.writeText(_cbkSheet(x,which));toast(t('cbkCopied'),'success');}catch(_){toast(t('errSomethingWrong'),'error');}
}
function renderCustomBikes(){
  const el=document.getElementById('tab-custombikes');if(!el)return;
  _cbkLoad();
  const W=_cbkV(),a=document.activeElement,fid=a&&a.id&&el.contains(a)&&/^cbk-(q|note-\d+)$/.test(a.id)?a.id:'',pos=fid?[a.selectionStart,a.selectionEnd]:null; // a search or a note in use
  let body;
  if(!S._cbk)body=S._cbkErr?_loadErr(esc(t('cbkLoadErr')),_on('_cbkLoad',true)):skeletonList();
  else{
    const opt=(v,l)=>`<option value="${esc(v)}"${W.st===v?' selected':''}>${esc(l)}</option>`;
    const main=_fField(esc(t('colStatus')),`<select aria-label="${esc(t('colStatus'))}" data-on-change="${_on('_cbkSet','st',_P('value'))}">${opt('',t('filterAll'))+Object.keys(CBK_ST).map(k=>opt(k,t(CBK_ST[k]))).join('')}</select>`);
    body=`<div class="filter-bar">${listToolbar({key:'cbk',q:{v:W.q,fn:_on('_cbkQ',_P('value')),ph:t('cbkSearch')},f:[main,'',_fS(_cbkV,'st'),renderCustomBikes],csv:_cbkShown().length?_on('_cbkCsv'):''})}</div>
      <div class="ca-list" id="cbk-list">${_cbkListHtml()}</div>`;
  }
  el.innerHTML=`${_secHead(esc(t('cbkTitle')))}${_secFoldRow('custombikes')}<div class="form-section cbk-sec">${body}</div>`;
  const f=fid&&document.getElementById(fid);if(f){try{f.focus({preventScroll:true});if(pos!=null)f.setSelectionRange(pos[0],pos[1]);}catch(_){}}
}
