// ── Where new riders come from (Analytics > Where new riders come from; 2026-12-31) ─────────────
// A name for each link, poster or QR code that is given out (source_links, 20261231170600): the address carries the name's one
// word (?from=...), the sign-up keeps which link the new account came by, and nothing else about the visitor. Admins only, here
// and in the database. The list starts empty: the names are the owner's to give. First rides and money are counted from the
// bookings this device holds, by the functions the rest of Analytics counts with.
const SLK_DEST=[['book','smTopicApp'],['/','slkHome'],['/experiences','slkExp'],['/community','slkComm'],['/lockers','slkLock'],['/signup','slkSign']];
function _slk(){return S._slk||(S._slk={at:0,busy:false,err:'',v:null});}
function _slkUrl(l){return(l.dest==='book'?CA_SITE+'/':SITE_URL+l.dest)+'?from='+encodeURIComponent(l.key);}
function _slkLoad(force){
  const K=_slk();if(K.busy||(!force&&Date.now()-K.at<(K.err?15000:300000)))return;
  K.busy=true;
  (async()=>{let r;try{r=await sb.rpc('staff_source_links');}catch(e){r={error:e};}
    K.busy=false;K.at=Date.now();K.err=r&&!r.error&&r.data&&r.data.ok?'':r&&r.error&&_rpcAbsent(r.error)?'absent':'err';if(!K.err)K.v=r.data;_slkPaint();})();
}
function _slkAgain(){_slk().at=0;_slk().err='';_slkPaint();}
// What a set of accounts did: how many of them have ridden, and the money of their bookings and purchases.
function _slkSum(cids,byC,sales){
  let first=0,money=0;
  cids.forEach(c=>{const q=byC.get(c)||[];if(q.some(_isRide))first++;
    money+=_revenueOf(q)+(Number(_salesTotals([...q.flatMap(e=>entryPurchases(e)),...(sales.get(c)||[]).map(r=>({cat:r.category,qty:r.qty,price:r.price,pay:r.pay}))]).collected)||0);});
  return{n:cids.length,first,money:Math.round(money*100)/100};
}
function _slkPaint(){
  const h=document.getElementById('an-sources-host');if(!h||S.anView!=='sources'||!isAdmin())return;
  _slkLoad();const K=_slk(),L=_ntLoaded();let body='';
  const add=`<button type="button" class="btn-primary slk-add" aria-haspopup="dialog" data-on-click="${_on('_slkEdit','')}">${esc(t('slkAdd'))}</button>`;
  if(!K.v)body=K.err==='absent'?`<div class="tm-note">${esc(t('dbPending'))}</div>`:K.err?_loadErr(esc(t('errConnection')),_on('_slkAgain')):skeletonList();
  else if(!K.v.links.length)body=_emptyState(esc(t('slkEmpty')),{act:add});
  else if(!L.year||!L.riders)body=skeletonList(); // the whole window first: part of it is not what a link brought
  else{
    const byC=new Map(),sales=new Map(),put=(m,k,x)=>{if(k)(m.get(k)||m.set(k,[]).get(k)).push(x);};
    getQueue().forEach(e=>put(byC,e.customerId&&String(e.customerId),e));(S.cashSales||[]).forEach(r=>put(sales,r.customer_id&&String(r.customer_id),r));
    const from=K.v.links.reduce((a,l)=>!a||l.at<a?l.at:a,''),named=new Set(K.v.rows.map(r=>r.c)),since=Date.parse(from);
    const rest=(S.customers||[]).filter(c=>c&&!c.merged_into&&!c.archived_at&&Date.parse(c.created_at)>=since&&!named.has(String(c.id))).map(c=>String(c.id));
    const cell=(k,v)=>`<span class="ncs-c"><i>${esc(t(k))}</i><bdi class="num">${v}</bdi></span>`,cells=x=>cell('spAnAccounts',x.n)+cell('n6pStFirst',x.first)+cell('ssCMoney',x.money.toLocaleString('en-US',{maximumFractionDigits:2}));
    const rows=K.v.links.map(l=>({l,x:_slkSum(K.v.rows.filter(r=>r.l===l.key).map(r=>String(r.c)),byC,sales)})).sort((a,b)=>(b.l.active-a.l.active)||b.x.n-a.x.n);
    body=`<div class="ncs-list slk-list"><div class="ncs-hd" aria-hidden="true">${['slkLink','spAnAccounts','n6pStFirst','ssCMoney'].map(k=>`<span>${esc(t(k))}</span>`).join('')}</div>
      ${rows.map(({l,x})=>`<div class="ncs-row${l.active?'':' slk-off'}" data-slk="${esc(l.key)}"><div class="ncs-r"><span class="ncs-nm"><bdi>${esc(l.name)}</bdi>${l.active?'':` <span class="slk-chip">${esc(t('vndInactive'))}</span>`}<small dir="ltr">${esc(_slkUrl(l).replace(/^https:\/\//,''))}</small></span>${cells(x)}</div>
        <div class="slk-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_slkCopy',l.key)}" aria-label="${esc(t('ssCopyLink')+' · '+l.name)}">${esc(t('ssCopyLink'))}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_slkQr',l.key)}" aria-label="${esc(t('askScrQr')+' · '+l.name)}">${esc(t('askScrQr'))}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_slkEdit',l.key)}" aria-label="${esc(t('editBtn2')+' · '+l.name)}">${esc(t('editBtn2'))}</button></div></div>`).join('')}
      <div class="ncs-row"><div class="ncs-r"><span class="ncs-nm">${esc(t('slkNone'))}<small>${esc(t('slkSince').replace('{0}',shortDate(_ksaYmd(from))))}</small></span>${cells(_slkSum(rest,byC,sales))}</div></div></div>`;
  }
  h.innerHTML=`<div class="analytics-section-title slk-hd"><span>${esc(t('slkTitle'))}</span>${K.v&&K.v.links.length?add:''}</div>${body}`;
}
function _slkOf(k){return((_slk().v||{}).links||[]).find(l=>l.key===k)||null;}
async function _slkCopy(k){const l=_slkOf(k);if(!l)return;const u=_slkUrl(l);try{await navigator.clipboard.writeText(u);toast(t('ssLinkCopied'),'success');}catch(_){toast(u,'info');}}
async function _slkQr(k){
  const l=_slkOf(k);if(!l)return;await _loadQrcode();if(!window.qrcode){toast(t('errSomethingWrong'),'error');return;}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([QR.svg(_slkUrl(l),{size:768,margin:4,logo:false,pad:36,label:l.name})],{type:'image/svg+xml'}));
  a.download='qr-'+l.key+'.svg';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000);
}
function _slkEdit(k){
  const l=k?_slkOf(k):{name:'',dest:'book',active:true};if(!l||!isAdmin())return;
  S._slkE={k:k||null,busy:false};
  const ds=SLK_DEST.some(d=>d[0]===l.dest)?SLK_DEST:[...SLK_DEST,[l.dest,'']];
  _wsDlg(t(k?'slkEditT':'slkAdd'),'',`<div class="form-group"><label for="slk-name">${esc(t('slkName'))}</label><input id="slk-name" type="text" maxlength="60" autocomplete="off" value="${esc(l.name)}"></div>
    <div class="form-group"><label for="slk-dest">${esc(t('slkOpens'))}</label><select id="slk-dest" class="filter-select">${ds.map(([v,lk])=>`<option value="${esc(v)}"${v===l.dest?' selected':''}>${esc(lk?t(lk):v)}</option>`).join('')}</select></div>
    ${k?`<label class="slk-tog"><input type="checkbox" id="slk-on"${l.active?' checked':''}><span>${esc(t('slkOn'))}</span></label>`:''}`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary" id="slk-save" data-on-click="${_on('_slkSave')}">${esc(t('saveBtn'))}</button>`);
}
async function _slkSave(){
  const E=S._slkE;if(!E||E.busy)return;
  const er=document.getElementById('ws-dlg-err'),nm=_wsVal('slk-name'),on=document.getElementById('slk-on'),b=document.getElementById('slk-save'),say=m=>{if(S._slkE===E&&er&&document.contains(er))er.textContent=m;else toast(m,'error');};
  if(er)er.textContent='';
  if(nm.length<2){say(t('slkNameErr'));const f=document.getElementById('slk-name');if(f)f.focus();return;}
  E.busy=true;if(b)b.disabled=true;
  let r;try{r=await sb.rpc('staff_source_link_set',{p_key:E.k,p_name:nm,p_dest:_wsVal('slk-dest')||'book',p_active:on?on.checked:true});}catch(e){r={error:e};}
  E.busy=false;if(b)b.disabled=false;
  if(r&&r.error){say(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error));return;}
  if(!r||!r.data||!r.data.ok){say(t(r&&r.data&&r.data.error==='name_taken'?'slkTaken':'errSomethingWrong'));return;}
  if(S._slkE===E){S._slkE=null;closeConfirm();}
  toast(t('setSaved'),'success');_slkLoad(true);_slkPaint();
}
