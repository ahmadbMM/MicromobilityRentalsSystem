// ── Merch > Releases (the user, 2026-12-30: "add a new feature in merch to add something to a session for a release and in
// that release is specific sizes and if there were quantities for each size and colors and prices and then staff can add
// people to it with the amount and price for each customer and it gets linked to the customer and so we know who took what
// and when and create visualizations and reports for it"; migration 20261230170000) ────────────────────────────────────
// A release is a name, the session it belongs to (or none) and its items: an item in a colour and a size, how many there
// are (empty = not counted) and a price. Staff add people from the accounts (the session's riders are offered first): the
// item, how many and the price of one for that person; the server stamps when and by whom and refuses more than is left.
// A take is changed, taken back (kept, counted nowhere) or put back. Three views of a release: People, Stock (given / count
// per item, colour and size) and Charts (by size, colour, item, day, hour, who handed it, and how many of the session's
// riders took something). PDF, Excel and CSV with the export right. Find a person looks through every release.
// Everything goes through staff_merch_releases / _release_save / _release_take / _release_void / _release_delete.
// Names _mrl*, keys mrl*, classes .mrl-*.
const MRL_SIZES=['XXS','XS','S','M','L','XL','2XL','XXL','3XL','4XL','5XL'];
function _mrlV(){return S._mrlV||(S._mrlV={open:null,tab:'people',q:'',it:'',who:'',ask:null,voids:0});}
async function _mrlLoad(force){
  if(!sb||S._mrlBusy||(!force&&S._mrlAt&&Date.now()-S._mrlAt<6e4))return;
  S._mrlBusy=true;S._mrlAt=Date.now();
  let r;try{r=await sb.rpc('staff_merch_releases');}catch(e){r={error:e};}
  S._mrlBusy=false;
  const was=S._mrlSig;
  if(r&&!r.error&&Array.isArray(r.data)){S._mrl=r.data;S._mrlErr=false;}
  else{S._mrlErr=true;S._mrlGone=!!(r&&r.error&&_rpcAbsent(r.error));}
  S._mrlSig=JSON.stringify([S._mrl||null,!!S._mrlErr]);
  if(force||S._mrlSig!==was){_mrcPaint();_mrlTakePaint();}
}
function _mrlGet(id){return(S._mrl||[]).find(x=>String(x.id)===String(id))||null;}
function _mrlLive(R){return(R.takes||[]).filter(k=>!k.void_at);}
function _mrlItem(R,id){return(R.items||[]).find(i=>String(i.id)===String(id))||null;}
function _mrlItemTxt(i){return i?[i.item,i.color,i.size].filter(Boolean).join(' · '):'';}
function _mrlUsed(R,iid,but){return _mrlLive(R).reduce((n,k)=>n+(String(k.item_id)===String(iid)&&String(k.id)!==String(but)?+k.qty||0:0),0);}
function _mrlLeft(R,i,but){return i.qty==null?null:Math.max(0,(+i.qty||0)-_mrlUsed(R,i.id,but));}
function _mrlWho(k){const c=k.customer_id?_custById(k.customer_id):null;return k.name||(c&&c.name)||t('mrlNoAcct');}
function _mrlSum(k){return Math.round((+k.qty||0)*(+k.price||0)*100)/100;}
// Paid or to pay (2026-12-30, migration 20261231171100): each take is 'due', 'card', 'cash' or 'transfer'; one made before has
// no mark and reads Not marked, never unpaid. A take that costs nothing has none. Shown only once the database has the marks
// (R.pay_marks). The money stays the release's own: nothing goes to the till, no session's takings count it.
const MRL_PAY={due:'mrlDue',card:'mrlPaidCard',cash:'mrlPaidCash',transfer:'mrlPaidTransfer'};
function _mrlPaySt(R,k){return!R.pay_marks||k.void_at||!(_mrlSum(k)>0)?'':_own(MRL_PAY,k.pay)?k.pay:'none';}
function _mrlPayTxt(st){return st?t(st==='none'?'mrlNoMark':MRL_PAY[st]):'';}
function _mrlPayPill(st){return st?_pill(st==='due'?'warning':st==='none'?'muted':'success',esc(_mrlPayTxt(st)),'mrl-pill mrl-pay-'+(st==='due'||st==='none'?st:'paid')):'';}
function _mrlDueOf(R){return Math.round(_mrlLive(R).reduce((n,k)=>n+(_mrlPaySt(R,k)==='due'?_mrlSum(k):0),0)*100)/100;}
function _mrlPayAsk(kid){const W=_mrlV();W.payAsk=W.payAsk===kid?null:kid;W.ask=null;renderMerch();}
async function _mrlPaySet(rid,kid,pay){
  const R=_mrlGet(rid),k=R&&(R.takes||[]).find(x=>String(x.id)===String(kid));if(!k||S._mrlWr)return;
  if(!_editOk('merch')){_roRefusal();return;}
  S._mrlWr=true;renderMerch();
  let r;try{r=await sb.rpc('staff_merch_release_pay',{p_id:k.id,p_pay:pay});}catch(e){r={error:e};}
  S._mrlWr=false;
  if(r&&r.error){_writeErr(r,'merch release payment');renderMerch();return;}
  _mrlV().payAsk=null;
  if(!r.data||!r.data.ok){toast(t('mrlErrGone'),'error');await _mrlLoad(true);return;}
  const msg=_lgw(()=>t('mrlPaySaved').replace('{0}',_mrlWho(k)).replace('{1}',t(MRL_PAY[pay])).replace('{2}',R.name));
  logAction(msg,{k:'merch',e:'merch_release_takes',id:String(k.id)});toast(msg,'success');
  await _mrlLoad(true);
}
function _mrlStats(R){
  const L=_mrlLive(R),counted=(R.items||[]).filter(i=>i.qty!=null),units=L.reduce((n,k)=>n+(+k.qty||0),0);
  const stock=counted.length?counted.reduce((n,i)=>n+(+i.qty||0),0):null;
  const all=counted.length===(R.items||[]).length; // every item counted: given reads as given / count
  return{n:L.length,units,due:_mrlDueOf(R),money:Math.round(L.reduce((n,k)=>n+_mrlSum(k),0)*100)/100,people:new Set(L.map(k=>String(k.customer_id||'t'+k.id))).size,
    all,stock,left:stock==null?null:counted.reduce((n,i)=>n+_mrlLeft(R,i),0)};
}
function _mrlSessTxt(R){
  if(!R.session_id)return'';
  const s=_sessGet(R.session_id);
  return s?_sessLabel(s):[R.session_title,R.session_date?shortDate(String(R.session_date).slice(0,10)):''].filter(Boolean).join(' · ');
}
function _mrlSizeIx(z){const i=MRL_SIZES.indexOf(String(z||'').toUpperCase());return i<0?99:i;}
function _mrlNum(v){const s=_asciiDigits(String(v==null?'':v)).trim().replace(',','.');return s===''||!/^\d+(\.\d+)?$/.test(s)?NaN:Number(s);}
function _mrlOpen(id){const W=_mrlV();W.open=id;W.tab='people';W.q='';W.it='';W.pay='';W.payAsk=null;W.ask=null;renderMerch();}
function _mrlBack(){const W=_mrlV();W.open=null;W.ask=null;renderMerch();}
function _mrlTab(k){_mrlV().tab=k;renderMerch();}
function _mrlSet(k,v){const W=_mrlV();W[k]=String(v||'');W.ask=null;const h=document.getElementById('mrl-body');if(h&&k!=='it'&&k!=='pay')h.innerHTML=_mrlBodyHtml();else renderMerch();}
function _mrlVoids(){const W=_mrlV();W.voids=W.voids?0:1;renderMerch();}
// From a Reports card: Merch, on Releases.
function _mrlGo(){if(S.staffTab!=='merch')setStaffTab('merch');_mrcV().tab='releases';renderMerch();}

// ── The editor: a new release, or a changed one ──
function _mrlEdit(id){
  if(!_editOk('merch')){_roRefusal();return;}
  const R=id==null?null:_mrlGet(id);
  S._mrlE={id:R?R.id:null,name:R?R.name||'':'',session:R?R.session_id||'':'',note:R?R.note||'':'',
    rows:R?(R.items||[]).map(i=>({id:i.id,item:i.item||'',color:i.color||'',size:i.size||'',qty:i.qty==null?'':String(i.qty),price:String(+i.price||0),used:(R.takes||[]).some(k=>String(k.item_id)===String(i.id))})):[],
    gen:{item:'',colors:'',sizes:'S, M, L, XL, 2XL',qtys:{},price:''}};
  _mrlEditPaint();
}
function _mrlEditClose(){S._mrlE=null;_closePrintOpts();}
function _mrlEditBd(ev,el){if(ev.target===el)_mrlEditClose();}
function _mrlEIn(k,el){if(S._mrlE)S._mrlE[k]=el.value;}
function _mrlEGenIn(k,el){if(!S._mrlE)return;S._mrlE.gen[k]=el.value;if(k==='sizes'){const h=document.getElementById('mrl-g-qs');if(h)h.innerHTML=_mrlEGenQs();}}
// A count for each size of the item being added (the user, 2026-12-30: "make staff to be able to put a quantity for each
// size and each product"): one box a size as the sizes are typed, one box alone for an item with no sizes.
function _mrlCut(v,n){return[...new Set(String(v||'').split(/[,،;\n]+/).map(x=>x.trim().slice(0,n)).filter(Boolean))];}
function _mrlEGenQ(z,el){if(S._mrlE)S._mrlE.gen.qtys[z]=el.value;}
function _mrlEGenQs(){
  const g=S._mrlE.gen,zs=_mrlCut(g.sizes,12);
  return(zs.length?zs:['']).map(z=>`<label class="mrl-gq"><span dir="ltr">${esc(z||t('mrlCount'))}</span><input type="text" data-num class="filter-select" inputmode="numeric" maxlength="6" aria-label="${esc(t('mrlCount')+(z?' · '+z:''))}" placeholder="—" data-mrl-gq="${esc(z)}" value="${esc(g.qtys[z]==null?'':g.qtys[z])}" data-on-input="${_on('_mrlEGenQ',z,_EL)}"></label>`).join('');
}
function _mrlERowIn(i,k,el){const r=S._mrlE&&S._mrlE.rows[i];if(r)r[k]=el.value;}
function _mrlERm(i){const E=S._mrlE;if(!E||!E.rows[i]||E.rows[i].used)return;E.rows.splice(i,1);_mrlEditPaint();}
// The quick way in: one item, its colours and its sizes (commas between), one count and one price for each.
function _mrlEGen(){
  const E=S._mrlE;if(!E)return;
  const g=E.gen,item=String(g.item||'').trim().slice(0,60),cut=_mrlCut;
  if(!item){toast(t('mrlItemNeed'),'error');return;}
  const price=String(g.price||'').trim(),cs=cut(g.colors,30),zs=cut(g.sizes,12),qOf=z=>String(g.qtys[z]==null?'':g.qtys[z]).trim();
  if((zs.length?zs:['']).some(z=>qOf(z)!==''&&!(Number.isInteger(_mrlNum(qOf(z)))&&_mrlNum(qOf(z))<=100000))||(price!==''&&!(_mrlNum(price)<=100000))){toast(t('mrlNumBad'),'error');return;}
  const key=r=>[r.item,r.color,r.size].map(x=>String(x).trim().toLowerCase()).join('|');
  const have=new Set(E.rows.map(key));let n=0;
  (cs.length?cs:['']).forEach(c=>(zs.length?zs:['']).forEach(z=>{const r={item,color:c,size:z,qty:qOf(z)===''?'':String(_mrlNum(qOf(z))),price:price||'0'};if(have.has(key(r)))return;have.add(key(r));E.rows.push(r);n++;}));
  if(!n){toast(t('mrlGenNone'),'info');return;}
  g.item='';g.colors='';g.qtys={};_mrlEditPaint();
}
async function _mrlEditSave(){
  const E=S._mrlE;if(!E||S._mrlWr)return;
  if(!_editOk('merch')){_roRefusal();return;}
  const name=String(E.name||'').trim();
  if(!name){toast(t('mrlNameNeed'),'error');return;}
  const items=[];
  for(const r of E.rows){
    const item=String(r.item||'').trim(),q=String(r.qty||'').trim(),p=String(r.price||'').trim();
    if(!item){toast(t('mrlItemNeed'),'error');return;}
    if((q!==''&&!(Number.isInteger(_mrlNum(q))&&_mrlNum(q)<=100000))||(p!==''&&!(_mrlNum(p)<=100000))){toast(t('mrlNumBad'),'error');return;}
    items.push({id:r.id||null,item,color:String(r.color||'').trim(),size:String(r.size||'').trim(),qty:q===''?'':String(_mrlNum(q)),price:p===''?'0':String(_mrlNum(p))});
  }
  S._mrlWr=true;_mrlEditPaint();
  let r;try{r=await sb.rpc('staff_merch_release_save',{p_id:E.id,p_name:name,p_session:E.session||null,p_note:String(E.note||'').trim()||null,p_closed:null,p_items:items});}catch(e){r={error:e};}
  S._mrlWr=false;
  if(r&&r.error){
    const m=String(r.error.message||''),k=/MRL_DUP/.test(m)?'mrlErrDup':/MRL_USED/.test(m)?'mrlErrUsed':/MRL_BELOW/.test(m)?'mrlErrBelow':/MRL_BAD/.test(m)?'mrlNumBad':/MRL_GONE/.test(m)?'mrlErrGone':'';
    if(k)toast(t(k),'error');else _writeErr(r,'merch release');
    _mrlEditPaint();return;
  }
  const id=r&&r.data&&r.data.id,msg=_lgw(()=>t(E.id?'mrlSaved':'mrlMade').replace('{0}',name));
  logAction(msg,{k:'merch',e:'merch_releases',id:String(id||'')});toast(msg,'success');
  S._mrlE=null;_closePrintOpts();
  if(id!=null)_mrlV().open=id;
  await _mrlLoad(true);
}
function _mrlEditPaint(){
  const E=S._mrlE;if(!E)return;
  const m=document.getElementById('print-opts-modal'),g=E.gen,td=todayStr(),lo=_ssPlus(td,-45),hi=_ssPlus(td,60);
  const ss=(S.sessions||[]).filter(s=>s&&s.id&&(s.id===E.session||(_ssDay(s)>=lo&&_ssDay(s)<=hi&&s.status!=='deleted')));
  const fld=(l,h)=>`<label class="rpt-fld">${esc(l)}${h}</label>`;
  const rows=E.rows.map((r,i)=>`<tr data-mrl-row="${i}">
      <td><input type="text" class="filter-select mrl-e-item" maxlength="60" dir="auto" aria-label="${esc(t('mrcItem'))}" value="${esc(r.item)}" data-on-input="${_on('_mrlERowIn',i,'item',_EL)}"></td>
      <td><input type="text" class="filter-select mrl-e-co" maxlength="30" dir="auto" aria-label="${esc(t('mrbColor'))}" value="${esc(r.color)}" data-on-input="${_on('_mrlERowIn',i,'color',_EL)}"></td>
      <td><input type="text" class="filter-select mrl-e-sz" maxlength="12" dir="ltr" aria-label="${esc(t('mrbSize'))}" value="${esc(r.size)}" data-on-input="${_on('_mrlERowIn',i,'size',_EL)}"></td>
      <td><input type="text" data-num class="filter-select mrl-e-n" inputmode="numeric" maxlength="6" aria-label="${esc(t('mrlCount'))}" placeholder="—" value="${esc(r.qty)}" data-on-input="${_on('_mrlERowIn',i,'qty',_EL)}"></td>
      <td><input type="text" data-num class="filter-select mrl-e-n" inputmode="decimal" maxlength="9" aria-label="${esc(t('mrlPrice'))}" value="${esc(r.price)}" data-on-input="${_on('_mrlERowIn',i,'price',_EL)}"></td>
      <td><button type="button" class="btn-sm btn-muted mrl-e-rm" aria-label="${esc(t('mrlRowRm'))}" title="${esc(t(r.used?'mrlErrUsed':'mrlRowRm'))}"${r.used?' disabled':''} data-on-click="${_on('_mrlERm',i)}">&times;</button></td>
    </tr>`).join('');
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_mrlEditBd',_EV,_EL)}">
    <div class="modal-box rpt-w640 mrl-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-mrl-e">
      <div class="modal-title" id="dlgt-mrl-e">${esc(t(E.id?'mrlEditT':'mrlNew'))}</div>
      <div class="rpt-gridf8">
        ${fld(t('mrlName'),`<input type="text" id="mrl-e-name" class="filter-select rpt-w100" maxlength="80" dir="auto" aria-label="${esc(t('mrlName'))}" value="${esc(E.name)}" data-on-input="${_on('_mrlEIn','name',_EL)}">`)}
        <div class="rpt-fld"><span>${esc(t('colSession'))}</span>${_spk(`<select id="mrl-e-sess" aria-label="${esc(t('colSession'))}" data-on-change="${_on('_mrlEIn','session',_EL)}"><option value=""${E.session?'':' selected'}>${esc(t('mrlNoSess'))}</option>${ss.map(s=>`<option value="${esc(s.id)}"${E.session===s.id?' selected':''}>${esc(_sessLabel(s))}</option>`).join('')}</select>`)}</div>
      </div>
      ${fld(t('mrlNote'),`<input type="text" class="filter-select rpt-w100" maxlength="300" dir="auto" aria-label="${esc(t('mrlNote'))}" value="${esc(E.note)}" data-on-input="${_on('_mrlEIn','note',_EL)}">`)}
      <div class="rpt-lbl6">${esc(t('mrlItems'))}</div>
      <p class="am-meta">${esc(t('mrlGenSub'))}</p>
      <div class="mrl-gen">
        ${fld(t('mrcItem'),`<input type="text" id="mrl-g-item" class="filter-select rpt-w100" maxlength="60" dir="auto" aria-label="${esc(t('mrcItem'))}" value="${esc(g.item)}" data-on-input="${_on('_mrlEGenIn','item',_EL)}">`)}
        ${fld(t('mrlColors'),`<input type="text" id="mrl-g-colors" class="filter-select rpt-w100" maxlength="200" dir="auto" aria-label="${esc(t('mrlColors'))}" value="${esc(g.colors)}" data-on-input="${_on('_mrlEGenIn','colors',_EL)}">`)}
        ${fld(t('mrlSizes'),`<input type="text" id="mrl-g-sizes" class="filter-select rpt-w100" maxlength="200" dir="ltr" aria-label="${esc(t('mrlSizes'))}" value="${esc(g.sizes)}" data-on-input="${_on('_mrlEGenIn','sizes',_EL)}">`)}
        ${fld(t('mrlPrice'),`<input type="text" data-num id="mrl-g-price" class="filter-select rpt-w100" inputmode="decimal" maxlength="9" aria-label="${esc(t('mrlPrice'))}" value="${esc(g.price)}" data-on-input="${_on('_mrlEGenIn','price',_EL)}">`)}
      </div>
      <div class="rpt-lbl4">${esc(t('mrlCountBySize'))}</div>
      <div class="mrl-gqs" id="mrl-g-qs">${_mrlEGenQs()}</div>
      <div class="rr-presets"><button type="button" class="btn-sm btn-secondary mrl-gen-add" data-on-click="${_on('_mrlEGen')}">${esc(t('mrlGenAdd'))}</button></div>
      ${E.rows.length?`<div class="mrl-tblwrap"><table class="mrl-etbl"><thead><tr><th scope="col">${esc(t('mrcItem'))}</th><th scope="col">${esc(t('mrbColor'))}</th><th scope="col">${esc(t('mrbSize'))}</th><th scope="col">${esc(t('mrlCount'))}</th><th scope="col">${esc(t('mrlPrice'))}</th><th scope="col"></th></tr></thead><tbody>${rows}</tbody></table></div><p class="am-meta">${esc(t('mrlCountSub'))}</p>`:`<p class="am-meta mrl-e-none">${esc(t('mrlItemsNone'))}</p>`}
      <div class="rpt-acts">
        <button type="button" class="btn-primary rpt-w100 mrl-e-save"${S._mrlWr?' disabled':''} data-on-click="${_on('_mrlEditSave')}">${esc(t('mrcSave'))}</button>
        <button type="button" class="btn-secondary rpt-w100" data-on-click="${_on('_mrlEditClose')}">${esc(t('cancelBtn'))}</button>
      </div>
    </div>
  </div>`;
}
// Closed: nobody can be added until it is opened again. Deleted: only a release nobody took from.
async function _mrlShut(id,shut){
  const R=_mrlGet(id);if(!R||S._mrlWr)return;
  if(!_editOk('merch')){_roRefusal();return;}
  S._mrlWr=true;renderMerch();
  let r;try{r=await sb.rpc('staff_merch_release_save',{p_id:R.id,p_name:R.name,p_session:R.session_id||null,p_note:R.note||null,p_closed:!!shut,p_items:null});}catch(e){r={error:e};}
  S._mrlWr=false;
  if(r&&r.error){_writeErr(r,'merch release');renderMerch();return;}
  const msg=_lgw(()=>t(shut?'mrlShutDone':'mrlReopenDone').replace('{0}',R.name));
  logAction(msg,{k:'merch',e:'merch_releases',id:String(R.id)});toast(msg,'success');
  await _mrlLoad(true);
}
async function _mrlDelete(id){
  const R=_mrlGet(id),W=_mrlV();if(!R||S._mrlWr)return;
  if(!_editOk('merch')){_roRefusal();return;}
  if(W.ask!=='del'){W.ask='del';renderMerch();return;}
  W.ask=null;S._mrlWr=true;renderMerch();
  let r;try{r=await sb.rpc('staff_merch_release_delete',{p_id:R.id});}catch(e){r={error:e};}
  S._mrlWr=false;
  if(r&&r.error){_writeErr(r,'merch release delete');renderMerch();return;}
  if(!r.data||!r.data.ok){toast(t('mrlErrUsed'),'error');await _mrlLoad(true);return;}
  const msg=_lgw(()=>t('mrlDeleted').replace('{0}',R.name));
  logAction(msg,{k:'merch',e:'merch_releases',id:String(R.id)});toast(msg,'success');
  W.open=null;await _mrlLoad(true);
}

// ── A take: a person, the item, how many and the price of one ──
function _mrlTakeOpen(rid,kid){
  if(!_editOk('merch')){_roRefusal();return;}
  const R=_mrlGet(rid);if(!R)return;
  const k=kid==null?null:(R.takes||[]).find(x=>String(x.id)===String(kid));
  if(!k&&R.closed){toast(t('mrlErrClosed'),'error');return;}
  if(!k&&!(R.items||[]).length){toast(t('mrlItemsNone'),'info');return;}
  S._mrlT=k?{rid:R.id,id:k.id,cust:{id:k.customer_id,name:_mrlWho(k),phone:k.phone||''},q:'',item:String(k.item_id),qty:String(k.qty),price:String(+k.price||0),note:k.note||'',typed:1,pay:_own(MRL_PAY,k.pay)?k.pay:'',was:_mrlPaySt(R,k)}
    :{rid:R.id,id:null,cust:null,q:'',item:'',qty:'1',price:'',note:'',typed:0,pay:''};
  _mrlV().ask=null;_mrlTakePaint();
}
function _mrlTakeClose(){S._mrlT=null;_closePrintOpts();}
function _mrlTakeBd(ev,el){if(ev.target===el)_mrlTakeClose();}
function _mrlTQ(v){const T=S._mrlT;if(!T)return;T.q=String(v||'');const h=document.getElementById('mrl-t-hits');if(h)h.innerHTML=_mrlTHits();}
function _mrlTPick(id){const T=S._mrlT,c=_custById(id);if(!T||!c)return;T.cust={id:c.id,name:c.name||'',phone:c.phone||''};T.q='';_mrlTakePaint();}
function _mrlTUnpick(){const T=S._mrlT;if(!T)return;T.cust=null;_mrlTakePaint();}
function _mrlTItem(v){
  const T=S._mrlT,R=T&&_mrlGet(T.rid);if(!R)return;
  T.item=String(v||'');const i=_mrlItem(R,T.item);
  if(i&&!T.typed)T.price=String(+i.price||0);
  _mrlTakePaint();
}
function _mrlTIn(k,el){const T=S._mrlT;if(!T)return;T[k]=el.value;if(k==='price')T.typed=1;_mrlTSum();}
function _mrlTPay(v){const T=S._mrlT;if(!T)return;T.pay=v;document.querySelectorAll('#mrl-t-pay [data-mrl-pay]').forEach(b=>{const on=b.dataset.mrlPay===v;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);});}
function _mrlTStep(d){const T=S._mrlT;if(!T)return;const n=_mrlNum(T.qty);T.qty=String(Math.min(1000,Math.max(1,(Number.isInteger(n)?n:1)+d)));const el=document.getElementById('mrl-t-qty');if(el)el.value=T.qty;_mrlTSum();}
function _mrlTSum(){const T=S._mrlT,el=document.getElementById('mrl-t-sum');if(!T||!el)return;const q=_mrlNum(T.qty),p=_mrlNum(T.price),pw=document.getElementById('mrl-t-pay');if(pw)pw.hidden=!(p>0);el.innerHTML=q>0&&p>=0?_money(Math.round(q*p*100)/100):'—';}
// Who is offered: what was typed against every account; nothing typed and a session on the release, its riders (those who
// took nothing yet first).
function _mrlTHits(){
  const T=S._mrlT,R=T&&_mrlGet(T.rid);if(!R)return'';
  const q=T.q.trim(),took=new Set(_mrlLive(R).map(k=>String(k.customer_id)));
  let L=[],head='';
  if(q.length>=2)L=_custLiveRows(S.customers||[]).filter(c=>_dkXAcctHit(c,q.toLowerCase())).slice(0,8);
  else if(R.session_id){
    const seen=new Set();
    (_qBySession().get(R.session_id)||[]).forEach(e=>{if(!e.customerId||e.status==='cancelled'||seen.has(String(e.customerId)))return;seen.add(String(e.customerId));const c=_custById(e.customerId);if(c)L.push(c);});
    const coll=_sortColl();L.sort((a,b)=>(took.has(String(a.id))-took.has(String(b.id)))||coll.compare(a.name||'',b.name||''));
    head=L.length?`<div class="mrl-t-head">${esc(t('mrlSessRiders'))} · ${L.length}</div>`:'';
  }
  if(!L.length)return q.length>=2?`<div class="am-meta mrl-t-none">${esc(t('mrlNoHit'))}</div>`:'';
  return head+`<div class="mrl-t-list">${L.map(c=>`<button type="button" class="mrl-t-hit" data-cust="${esc(String(c.id))}" data-on-click="${_on('_mrlTPick',c.id)}"><span class="mrl-t-nm"><bdi>${esc(c.name||'—')}</bdi>${took.has(String(c.id))?` ${_pill('muted',esc(t('mrlTookAlready')),'mrl-took')}`:''}</span><span class="am-meta"><bdi dir="ltr">${esc(c.phone?fmtPhone(String(c.phone)):c.email||'')}</bdi></span></button>`).join('')}</div>`;
}
async function _mrlTakeSave(more){
  const T=S._mrlT,R=T&&_mrlGet(T.rid);if(!R||S._mrlWr)return;
  if(!_editOk('merch')){_roRefusal();return;}
  const i=_mrlItem(R,T.item),q=_mrlNum(T.qty),p=_mrlNum(T.price);
  if(!T.cust||!T.cust.id){toast(t('mrlPersonNeed'),'error');return;}
  if(!i){toast(t('mrlItemPick'),'error');return;}
  if(!Number.isInteger(q)||q<1||q>1000||!(p>=0)||p>100000){toast(t('mrlNumBad'),'error');return;}
  // How it was paid is asked for every new take that costs something; an old one with no mark may stay without.
  const pays=!!R.pay_marks&&p>0;
  if(pays&&!T.pay&&T.was!=='none'){toast(t('mrlPayNeed'),'error');return;}
  S._mrlWr=true;_mrlTakePaint();
  const args={p_release:R.id,p_item:i.id,p_customer:T.cust.id,p_qty:q,p_price:p,p_note:String(T.note||'').trim()||null,p_id:T.id};
  let r;try{r=await(pays&&T.pay?sb.rpc('staff_merch_release_give',{...args,p_pay:T.pay}):sb.rpc('staff_merch_release_take',args));}catch(e){r={error:e};}
  S._mrlWr=false;
  if(r&&r.error){_writeErr(r,'merch release take');_mrlTakePaint();return;}
  const d=r&&r.data;
  if(!d||!d.ok){
    const e=d&&d.error;
    toast(e==='stock'?t('mrlErrStock').replace('{0}',String(d.left||0)):t(e==='closed'?'mrlErrClosed':e==='customer'?'mrlErrCust':e==='bad'?'mrlNumBad':'mrlErrGone'),'error');
    await _mrlLoad(true);_mrlTakePaint();return;
  }
  const msg=_lgw(()=>t(T.id?'mrlTakeSaved':'mrlTook').replace('{0}',T.cust.name||'—').replace('{1}',q+' × '+_mrlItemTxt(i)).replace('{2}',R.name));
  logAction(msg,{k:'merch',e:'merch_release_takes',id:String(d.id||'')});toast(msg,'success');
  if(more&&!T.id)S._mrlT={rid:R.id,id:null,cust:null,q:'',item:T.item,qty:'1',price:String(+i.price||0),note:'',typed:0,pay:''};
  else{S._mrlT=null;_closePrintOpts();}
  await _mrlLoad(true);
}
function _mrlTakePaint(){
  const T=S._mrlT;if(!T)return;
  const R=_mrlGet(T.rid);if(!R){_mrlTakeClose();return;}
  const m=document.getElementById('print-opts-modal'),fld=(l,h)=>`<label class="rpt-fld">${esc(l)}${h}</label>`;
  if(!T.id&&T.item){const i0=_mrlItem(R,T.item);if(!i0||_mrlLeft(R,i0)===0)T.item='';} // a new take: the item kept from the last one, unless its last one just went
  const opts=(R.items||[]).map(i=>{const left=_mrlLeft(R,i,T.id),out=left===0&&String(i.id)!==T.item;return`<option value="${esc(String(i.id))}"${String(i.id)===T.item?' selected':''}${out?' disabled':''}>${esc(_mrlItemTxt(i)+(left==null?'':' — '+(left?t('mrlLeftN').replace('{0}',String(left)):t('mrlNoneLeft'))))}</option>`;}).join('');
  const who=T.cust?`<div class="mrl-t-who"><span><b><bdi>${esc(T.cust.name||'—')}</bdi></b>${T.cust.phone?` <span class="am-meta"><bdi dir="ltr">${esc(fmtPhone(String(T.cust.phone)))}</bdi></span>`:''}</span><button type="button" class="btn-sm btn-muted mrl-t-change" data-on-click="${_on('_mrlTUnpick')}">${esc(t('mrlChange'))}</button></div>`
    :`<input type="search" id="mrl-t-q" class="filter-select rpt-w100" autocomplete="off" dir="auto" aria-label="${esc(t('mrlFindAcct'))}" placeholder="${esc(t('mrlFindAcct'))}" value="${esc(T.q)}" data-on-input="${_on('_mrlTQ',_P('value'))}"><div id="mrl-t-hits">${_mrlTHits()}</div>`;
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_mrlTakeBd',_EV,_EL)}">
    <div class="modal-box rpt-w640 mrl-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-mrl-t">
      <div class="modal-title" id="dlgt-mrl-t">${esc(t(T.id?'mrlTakeEdit':'mrlAdd'))} · <bdi>${esc(R.name)}</bdi></div>
      <div class="rpt-lbl4">${esc(t('mrlPerson'))}</div>
      ${who}
      ${T.cust?`${fld(t('mrcItem'),`<select id="mrl-t-item" class="filter-select rpt-w100" aria-label="${esc(t('mrcItem'))}" data-on-change="${_on('_mrlTItem',_P('value'))}"><option value=""${T.item?'':' selected'}>${esc(t('mrlItemPick'))}</option>${opts}</select>`)}
      <div class="rpt-gridf8">
        <div class="rpt-fld"><span>${esc(t('mrbQty'))}</span><div class="mrl-qty"><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('qtyLess'))}" data-on-click="${_on('_mrlTStep',-1)}">−</button><input type="text" data-num id="mrl-t-qty" class="filter-select" inputmode="numeric" maxlength="4" aria-label="${esc(t('mrbQty'))}" value="${esc(T.qty)}" data-on-input="${_on('_mrlTIn','qty',_EL)}"><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('qtyMore'))}" data-on-click="${_on('_mrlTStep',1)}">+</button></div></div>
        ${fld(t('mrlPriceOne'),`<input type="text" data-num id="mrl-t-price" class="filter-select rpt-w100" inputmode="decimal" maxlength="9" aria-label="${esc(t('mrlPriceOne'))}" value="${esc(T.price)}" data-on-input="${_on('_mrlTIn','price',_EL)}">`)}
        <div class="rpt-fld"><span>${esc(t('mrcTotal'))}</span><b class="mrl-t-sum" id="mrl-t-sum">—</b></div>
      </div>
      ${R.pay_marks?`<div class="rpt-fld mrl-t-pay" id="mrl-t-pay" role="group" aria-label="${esc(t('mrlPay'))}"><span>${esc(t('mrlPay'))}</span><div class="mrl-t-pays">${[['card','cashCard'],['cash','cashCash'],['transfer','mrlTransfer'],['due','mrlDue']].map(([v,l])=>`<button type="button" class="filter-pill${T.pay===v?' active':''}" aria-pressed="${T.pay===v}" data-mrl-pay="${v}" data-on-click="${_on('_mrlTPay',v)}">${esc(t(l))}</button>`).join('')}</div></div>`:''}
      ${fld(t('mrlNote'),`<input type="text" id="mrl-t-note" class="filter-select rpt-w100" maxlength="200" dir="auto" aria-label="${esc(t('mrlNote'))}" value="${esc(T.note)}" data-on-input="${_on('_mrlTIn','note',_EL)}">`)}`:''}
      <div class="rpt-acts">
        ${T.cust?`<button type="button" class="btn-primary rpt-w100 mrl-t-save"${S._mrlWr?' disabled':''} data-on-click="${_on('_mrlTakeSave',0)}">${esc(t('mrcSave'))}</button>
        ${T.id?'':`<button type="button" class="btn-secondary rpt-w100 mrl-t-more"${S._mrlWr?' disabled':''} data-on-click="${_on('_mrlTakeSave',1)}">${esc(t('mrlSaveNext'))}</button>`}`:''}
        <button type="button" class="btn-secondary rpt-w100" data-on-click="${_on('_mrlTakeClose')}">${esc(t('cancelBtn'))}</button>
      </div>
    </div>
  </div>`;
  _mrlTSum();
}
// Taken back (a second tap), or put back.
async function _mrlVoid(rid,kid,back){
  const R=_mrlGet(rid),W=_mrlV(),k=R&&(R.takes||[]).find(x=>String(x.id)===String(kid));if(!k||S._mrlWr)return;
  if(!_editOk('merch')){_roRefusal();return;}
  if(!back&&W.ask!==kid){W.ask=kid;renderMerch();return;}
  W.ask=null;S._mrlWr=true;renderMerch();
  let r;try{r=await sb.rpc('staff_merch_release_void',{p_id:k.id,p_back:!!back});}catch(e){r={error:e};}
  S._mrlWr=false;
  if(r&&r.error){_writeErr(r,'merch release void');renderMerch();return;}
  const d=r&&r.data;
  if(!d||!d.ok){toast(d&&d.error==='stock'?t('mrlErrStock').replace('{0}',String(d.left||0)):t('mrlErrGone'),'error');await _mrlLoad(true);return;}
  const msg=_lgw(()=>t(back?'mrlPutBack':'mrlTakenBack').replace('{0}',_mrlWho(k)).replace('{1}',(+k.qty||0)+' × '+_mrlItemTxt(_mrlItem(R,k.item_id))).replace('{2}',R.name));
  logAction(msg,{k:'merch',e:'merch_release_takes',id:String(k.id)});toast(msg,'success');
  await _mrlLoad(true);
}
function _mrlAskOff(){_mrlV().ask=null;renderMerch();}

// ── What is drawn ──
function _mrlTiles(R){
  const s=_mrlStats(R),tile=(v,l)=>`<div class="mrl-tile"><strong>${v}</strong><span>${esc(l)}</span></div>`;
  return`<div class="mrl-tiles">${tile(s.units+(s.stock!=null&&s.all?` <small>/ ${s.stock}</small>`:''),t('mrlGiven'))}${tile(String(s.people),t('mrlPeople'))}${tile(_money(s.money),t('mrcTotal'))}${R.pay_marks?tile(_money(s.due),t('mrlToCollect')):''}${s.left==null?'':tile(String(s.left),t('mrlLeft'))}</div>`;
}
function _mrlTakeRow(R,k){
  const W=_mrlV(),ro=!_editOk('merch'),i=_mrlItem(R,k.item_id),wa=_waDigits(k.phone),ask=W.ask===k.id,st=_mrlPaySt(R,k),pa=!ro&&st&&W.payAsk===k.id,dis=S._mrlWr?' disabled':'';
  const payBtn=ro||!st?'':`<button type="button" class="btn-sm ${st==='due'||st==='none'?'btn-primary':'btn-muted'} mrl-paybtn" aria-expanded="${pa}"${dis} data-on-click="${_on('_mrlPayAsk',k.id)}">${esc(t(st==='due'||st==='none'?'mrlPaidNow':'mrlPayFix'))}</button>`;
  const payRow=pa?`<div class="mrl-payrow" role="group" aria-label="${esc(t('mrlPay')+' · '+_mrlWho(k))}">${[['card','cashCard'],['cash','cashCash'],['transfer','mrlTransfer'],['due','mrlDue']].filter(x=>x[0]!==st).map(([v,l])=>`<button type="button" class="btn-sm btn-secondary" data-mrl-pay="${v}"${dis} data-on-click="${_on('_mrlPaySet',R.id,k.id,v)}">${esc(t(l))}</button>`).join('')}</div>`:'';
  const acts=ro?'':k.void_at?`<button type="button" class="btn-sm btn-secondary mrl-back"${S._mrlWr?' disabled':''} data-on-click="${_on('_mrlVoid',R.id,k.id,1)}">${esc(t('mrlPutBackBtn'))}</button>`
    :`${payBtn}${R.closed?'':`<button type="button" class="btn-sm btn-secondary mrl-edit"${S._mrlWr?' disabled':''} data-on-click="${_on('_mrlTakeOpen',R.id,k.id)}">${esc(t('editBtn'))}</button>`}<button type="button" class="btn-sm btn-red mrl-void"${S._mrlWr?' disabled':''} data-on-click="${_on('_mrlVoid',R.id,k.id,0)}">${esc(t(ask?'mrlTakeBackSure':'mrlTakeBack'))}</button>${ask?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_mrlAskOff')}">${esc(t('cancelBtn'))}</button>`:''}`;
  return`<div class="ca-row mrl-row${k.void_at?' mrl-voided':''}" data-mrl-take="${esc(String(k.id))}">
    <div class="ca-head"><div class="mrc-grow"><div class="ca-name"><bdi>${esc(_mrlWho(k))}</bdi>${k.void_at?` ${_pill('muted',esc(t('mrlVoidPill')),'mrl-pill')}`:''}${st?' '+_mrlPayPill(st):''}</div>
      <div class="ca-when">${esc(fmtStamp(k.taken_at))}${k.taken_by?' · '+esc(k.taken_by):''}</div></div>
      <div class="mrl-amt"><b>${_money(_mrlSum(k))}</b><span class="am-meta">${(+k.qty||0)} × ${_money(k.price)}</span></div></div>
    <div class="mrl-what"><b>${(+k.qty||0)} ×</b> <bdi>${esc(_mrlItemTxt(i)||'—')}</bdi>${wa?` <a class="mrc-wa" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer">${_artIcon('whatsapp',13)}<bdi dir="ltr">${esc(fmtPhone(String(k.phone)))}</bdi></a>`:''}</div>
    ${k.note?`<div class="am-meta"><bdi>${esc(k.note)}</bdi></div>`:''}
    ${k.void_at?`<div class="am-meta">${esc(t('mrlVoidBy').replace('{0}',k.void_by||'—').replace('{1}',fmtStamp(k.void_at)))}</div>`:''}
    ${acts?`<div class="ca-actions">${acts}</div>`:''}${payRow}
  </div>`;
}
function _mrlPeopleHtml(R){
  const W=_mrlV(),q=W.q.trim().toLowerCase(),all=R.takes||[],nV=all.filter(k=>k.void_at).length;
  const L=all.filter(k=>(W.voids||!k.void_at)&&(!W.it||String(k.item_id)===W.it)&&(!W.pay||(s=>W.pay==='paid'?!!s&&s!=='due'&&s!=='none':s===W.pay)(_mrlPaySt(R,k)))&&(!q||_sxHit([_mrlWho(k),k.note,_mrlItemTxt(_mrlItem(R,k.item_id)),k.taken_by],q)||_phoneHit(k.phone,W.q)));
  if(!all.length)return _emptyState(esc(t('mrlNoTakes')));
  return(L.length?L.map(k=>_mrlTakeRow(R,k)).join(''):_emptyState(esc(t('mrcNoMatch'))))
    +(nV?`<div class="mrl-voids"><button type="button" class="btn-sm btn-muted mrl-voids-btn" aria-pressed="${!!W.voids}" data-on-click="${_on('_mrlVoids')}">${esc(t(W.voids?'mrlVoidsHide':'mrlVoidsShow').replace('{0}',String(nV)))}</button></div>`:'');
}
// item and colour down, the sizes across: given / count in each cell.
function _mrlMatrix(R){
  const I=R.items||[],zs=[...new Set(I.map(i=>i.size||''))].sort((a,b)=>_mrlSizeIx(a)-_mrlSizeIx(b)),rows=[],seen=new Map();
  I.forEach(i=>{const k=i.item+'|'+(i.color||'');if(!seen.has(k)){seen.set(k,{lbl:[i.item,i.color].filter(Boolean).join(' · '),by:{}});rows.push(seen.get(k));}seen.get(k).by[i.size||'']=i;});
  return{zs,rows,cell:i=>{const u=_mrlUsed(R,i.id);return{u,q:i.qty,left:_mrlLeft(R,i)};}};
}
// Stock: given / count for each item-colour and size. With the edit right each count is a box, typed in the grid and saved
// together (the user, 2026-12-30: "make staff to be able to put a quantity for each size and each product"); empty = not
// counted. The draft is S._mrlSD {rid, d:{item id: what was typed}}.
function _mrlSDraft(R){if(!S._mrlSD||String(S._mrlSD.rid)!==String(R.id))S._mrlSD={rid:R.id,d:{}};return S._mrlSD.d;}
function _mrlSIn(rid,iid,el){const R=_mrlGet(rid);if(R)_mrlSDraft(R)[iid]=el.value;}
function _mrlSDirty(){const D=S._mrlSD,R=D&&_mrlGet(D.rid);return !!R&&Object.keys(D.d).some(k=>{const i=_mrlItem(R,k);return !!i&&String(D.d[k]).trim()!==(i.qty==null?'':String(i.qty));});}
function _mrlSDrop(){S._mrlSD=null;}
async function _mrlStockSave(rid){
  const R=_mrlGet(rid);if(!R||S._mrlWr)return;
  if(!_editOk('merch')){_roRefusal();return;}
  const D=_mrlSDraft(R),items=[];let ch=0;
  for(const i of R.items||[]){
    const was=i.qty==null?'':String(i.qty),v=D[i.id]==null?was:String(D[i.id]).trim();
    if(v!==''&&!(Number.isInteger(_mrlNum(v))&&_mrlNum(v)<=100000)){toast(t('mrlNumBad'),'error');return;}
    const q=v===''?'':String(_mrlNum(v));if(q!==was)ch++;
    items.push({id:i.id,item:i.item,color:i.color||'',size:i.size||'',qty:q,price:String(+i.price||0)});
  }
  if(!ch){toast(t('mrcNoChange'),'info');return;}
  S._mrlWr=true;renderMerch();
  let r;try{r=await sb.rpc('staff_merch_release_save',{p_id:R.id,p_name:R.name,p_session:R.session_id||null,p_note:R.note||null,p_closed:null,p_items:items});}catch(e){r={error:e};}
  S._mrlWr=false;
  if(r&&r.error){
    const m=String(r.error.message||''),k=/MRL_BELOW/.test(m)?'mrlErrBelow':/MRL_USED|MRL_GONE|MRL_DUP|MRL_BAD/.test(m)?'mrlErrGone':'';
    if(k)toast(t(k),'error');else _writeErr(r,'merch release counts');
    if(k==='mrlErrGone'){S._mrlSD=null;await _mrlLoad(true);}else renderMerch();
    return;
  }
  const msg=_lgw(()=>t('mrlStockSaved').replace('{0}',R.name));
  logAction(msg,{k:'merch',e:'merch_release_items',id:String(R.id)});toast(msg,'success');
  S._mrlSD=null;await _mrlLoad(true);
}
function _mrlStockHtml(R){
  const M=_mrlMatrix(R),ed=_editOk('merch'),D=ed?_mrlSDraft(R):{};
  if(!M.rows.length)return _emptyState(esc(t('mrlItemsNone')));
  const body=M.rows.map(r=>{let u=0,q=0,cnt=false;
    const tds=M.zs.map(z=>{const i=r.by[z];if(!i)return'<td></td>';const c=M.cell(i);u+=c.u;if(c.q!=null){q+=+c.q||0;cnt=true;}
      const box=ed?` / <input type="text" data-num class="mrl-s-n" inputmode="numeric" maxlength="6" aria-label="${esc(t('mrlCount')+' · '+_mrlItemTxt(i))}" placeholder="—" data-mrl-s="${esc(String(i.id))}" value="${esc(D[i.id]!=null?String(D[i.id]):c.q==null?'':String(c.q))}" data-on-input="${_on('_mrlSIn',R.id,i.id,_EL)}">`:c.q==null?'':` / ${c.q}`;
      return`<td class="${c.left===0?'mrl-out':''}"><b>${c.u}</b>${box}<span class="am-meta">${_money(i.price)}</span></td>`;}).join('');
    return`<tr><th scope="row"><bdi>${esc(r.lbl)}</bdi></th>${tds}<td><b>${u}</b>${cnt?` / ${q}`:''}</td></tr>`;}).join('');
  return`<p class="am-meta">${esc(t(ed?'mrlStockEditSub':'mrlStockSub'))}</p><div class="mrl-tblwrap"><table class="mrl-stock"><thead><tr><th scope="col"></th>${M.zs.map(z=>`<th scope="col" dir="ltr">${esc(z||'—')}</th>`).join('')}<th scope="col">${esc(t('mrcTotal'))}</th></tr></thead><tbody>${body}</tbody></table></div>
    ${ed?`<div class="ca-actions"><button type="button" class="btn-primary mrl-s-save"${S._mrlWr?' disabled':''} data-on-click="${_on('_mrlStockSave',R.id)}">${esc(t('mrcSave'))}</button></div>`:''}`;
}
// [label, units, money] of the live takes, by a key; ord: the order of the labels (else most units first).
function _mrlBy(R,key,ord){
  const m=new Map();
  _mrlLive(R).forEach(k=>{const l=key(k,_mrlItem(R,k.item_id)||{});if(l==null||l==='')return;const a=m.get(l)||[l,0,0];a[1]+=+k.qty||0;a[2]=Math.round((a[2]+_mrlSum(k))*100)/100;m.set(l,a);});
  return[...m.values()].sort(ord||((a,b)=>b[1]-a[1]));
}
function _mrlCuts(R){
  const hr=k=>{const ms=Date.parse(k.taken_at||'');return isNaN(ms)?'':String(new Date(ms+_KSA_OFF_MS).getUTCHours()).padStart(2,'0')+':00';};
  const lex=(a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0;
  return{size:_mrlBy(R,(k,i)=>i.size,(a,b)=>_mrlSizeIx(a[0])-_mrlSizeIx(b[0])),color:_mrlBy(R,(k,i)=>i.color),item:_mrlBy(R,(k,i)=>i.item),
    day:_mrlBy(R,k=>_ksaDayOf(k.taken_at),lex),hour:_mrlBy(R,hr,lex),by:_mrlBy(R,k=>k.taken_by)};
}
// The session's riders (a booking not cancelled, with an account) and how many of them took something.
function _mrlReach(R){
  if(!R.session_id)return null;
  const ids=new Set();(_qBySession().get(R.session_id)||[]).forEach(e=>{if(e.customerId&&e.status!=='cancelled')ids.add(String(e.customerId));});
  if(!ids.size)return null;
  const took=new Set(_mrlLive(R).map(k=>String(k.customer_id)));
  return{all:ids.size,took:[...ids].filter(x=>took.has(x)).length};
}
function _mrlBars(title,L,fmt){
  if(!L.length)return'';
  const mx=Math.max(1,...L.map(r=>r[1]));
  return`<div class="mrl-chart"><h3 class="mrc-h3">${esc(title)}</h3>${L.map(r=>`<div class="mrl-bar-row"><span class="mrl-bar-l"><bdi>${esc(fmt?fmt(r[0]):r[0])}</bdi></span><span class="mrl-bar" role="img" aria-label="${esc((fmt?fmt(r[0]):r[0])+': '+r[1])}"><span data-cssv="${_cssv({'--w':Math.round(r[1]/mx*100)+'%'})}"></span></span><span class="mrl-bar-v"><b>${r[1]}</b> <span class="am-meta">${_money(r[2])}</span></span></div>`).join('')}</div>`;
}
function _mrlChartsHtml(R){
  if(!_mrlLive(R).length)return _emptyState(esc(t('mrlNoTakes')));
  const C=_mrlCuts(R),rc=_mrlReach(R),s=_mrlStats(R);
  const meter=(l,a,b)=>`<div class="mrl-chart"><h3 class="mrc-h3">${esc(l)}</h3><div class="mrl-bar-row"><span class="mrl-bar mrl-bar-wide" role="img" aria-label="${esc(l+': '+a+' / '+b)}"><span data-cssv="${_cssv({'--w':Math.round(a/Math.max(1,b)*100)+'%'})}"></span></span><span class="mrl-bar-v"><b>${a}</b> / ${b} · ${Math.round(a/Math.max(1,b)*100)}%</span></div></div>`;
  return`<div class="mrl-charts">${s.stock?meter(t('mrlChStock'),s.stock-s.left,s.stock):''}${rc?meter(t('mrlChReach'),rc.took,rc.all):''}
    ${_mrlBars(t('mrlChSize'),C.size.filter(r=>r[0]))}${C.color.length>1?_mrlBars(t('mrlChColor'),C.color):''}${C.item.length>1?_mrlBars(t('mrlChItem'),C.item):''}
    ${_mrlBars(t('mrlChDay'),C.day,shortDate)}${_mrlBars(t('mrlChHour'),C.hour)}${_mrlBars(t('mrlChBy'),C.by)}</div>`;
}
function _mrlBodyHtml(){
  const W=_mrlV(),R=_mrlGet(W.open);if(!R)return'';
  return W.tab==='stock'?_mrlStockHtml(R):W.tab==='charts'?_mrlChartsHtml(R):_mrlPeopleHtml(R);
}
function _mrlOneHtml(R){
  const W=_mrlV(),ro=!_editOk('merch'),sess=_mrlSessTxt(R),exp=_can('export'),dis=S._mrlWr?' disabled':'';
  const pill=(k,l)=>`<button type="button" class="filter-pill${W.tab===k?' active':''}" aria-pressed="${W.tab===k}" data-mrl-tab="${k}" data-on-click="${_on('_mrlTab',k)}">${esc(l)}</button>`;
  const its=R.items||[];
  return`<div class="mrl-one" data-mrl="${esc(String(R.id))}">
    <button type="button" class="btn-sm btn-muted mrl-backbtn" data-on-click="${_on('_mrlBack')}">&lsaquo; ${esc(t('mrlTab'))}</button>
    <div class="mrl-head"><h2 class="mrl-name"><bdi>${esc(R.name)}</bdi> ${_pill(R.closed?'muted':'success',esc(t(R.closed?'mrlClosed':'mrlOpenSt')),'mrl-pill')}</h2>
      ${sess?`<div class="am-meta mrl-sess">${esc(t('colSession'))}: <bdi>${esc(sess)}</bdi></div>`:''}${R.note?`<div class="am-meta"><bdi>${esc(R.note)}</bdi></div>`:''}</div>
    ${_mrlTiles(R)}
    <div class="ca-actions mrl-acts">
      ${ro||R.closed?'':`<button type="button" class="btn-primary mrl-add"${dis} data-on-click="${_on('_mrlTakeOpen',R.id,null)}">+ ${esc(t('mrlAdd'))}</button>`}
      ${ro?'':`<button type="button" class="btn-sm btn-secondary mrl-editbtn"${dis} data-on-click="${_on('_mrlEdit',R.id)}">${esc(t('mrlEditT'))}</button>
      <button type="button" class="btn-sm btn-secondary mrl-shut"${dis} data-on-click="${_on('_mrlShut',R.id,!R.closed)}">${esc(t(R.closed?'mrlReopen':'mrlShut'))}</button>
      ${(R.takes||[]).length?'':`<button type="button" class="btn-sm btn-red mrl-del"${dis} data-on-click="${_on('_mrlDelete',R.id)}">${esc(t(W.ask==='del'?'mrlDelSure':'mrlDel'))}</button>`}`}
      ${exp?`<button type="button" class="btn-sm btn-secondary mrl-pdf" data-on-click="${_on('_mrlPrint',R.id)}">${ICON_PRINT} ${esc(t('expPdf'))}</button><button type="button" class="btn-sm btn-secondary mrl-xlsx" data-on-click="${_on('_mrlXlsx',R.id)}">${ICON_EXPORT} Excel</button><button type="button" class="btn-sm btn-secondary mrl-csv" data-on-click="${_on('_mrlCsv',R.id)}">${ICON_EXPORT} CSV</button>`:''}
    </div>
    <div class="mrl-seg" role="group" aria-label="${esc(R.name)}">${pill('people',t('mrlPeople')+' · '+_mrlLive(R).length)}${pill('stock',t('mrcStock'))}${pill('charts',t('mrlCharts'))}</div>
    ${W.tab==='people'&&(R.takes||[]).length?`<div class="mrl-filter"><input type="search" id="mrl-q" class="filter-select" dir="auto" aria-label="${esc(t('mrcSearch'))}" placeholder="${esc(t('mrcSearch'))}" value="${esc(W.q)}" data-on-input="${_on('_mrlSet','q',_P('value'))}">
      ${its.length>1?`<select class="filter-select" aria-label="${esc(t('mrcItem'))}" data-on-change="${_on('_mrlSet','it',_P('value'))}"><option value="">${esc(t('filterAll'))}</option>${its.map(i=>`<option value="${esc(String(i.id))}"${W.it===String(i.id)?' selected':''}>${esc(_mrlItemTxt(i))}</option>`).join('')}</select>`:''}
      ${R.pay_marks?`<select id="mrl-pay-f" class="filter-select" aria-label="${esc(t('mrlPay'))}" data-on-change="${_on('_mrlSet','pay',_P('value'))}">${[['','mrlPay'],['due','mrlDue'],['paid','paidLabel'],['none','mrlNoMark']].map(([v,l])=>`<option value="${v}"${(W.pay||'')===v?' selected':''}>${v?esc(t(l)):esc(t('mrlPay')+': '+t('filterAll'))}</option>`).join('')}</select>`:''}</div>`:''}
    <div class="ca-list" id="mrl-body">${_mrlBodyHtml()}</div>
  </div>`;
}
// Find a person: every take of the accounts that match, over every release.
function _mrlWhoHtml(){
  const W=_mrlV(),q=W.who.trim().toLowerCase(),m=new Map();
  (S._mrl||[]).forEach(R=>(R.takes||[]).forEach(k=>{
    if(!(_sxHit([_mrlWho(k)],q)||_phoneHit(k.phone,W.who)))return;
    const id=String(k.customer_id||'t'+k.id);if(!m.has(id))m.set(id,{name:_mrlWho(k),phone:k.phone||'',L:[]});m.get(id).L.push([R,k]);}));
  if(!m.size)return _emptyState(esc(t('mrlNoHit')));
  return[...m.values()].map(p=>{const live=p.L.filter(x=>!x[1].void_at);
    return`<div class="ca-row mrl-person"><div class="ca-head"><div class="mrc-grow"><div class="ca-name"><bdi>${esc(p.name)}</bdi></div>${p.phone?`<div class="ca-when"><bdi dir="ltr">${esc(fmtPhone(String(p.phone)))}</bdi></div>`:''}</div>
      <div class="mrl-amt"><b>${_money(live.reduce((n,x)=>n+_mrlSum(x[1]),0))}</b><span class="am-meta">${live.reduce((n,x)=>n+(+x[1].qty||0),0)} ${esc(t('mrbUnits'))}</span></div></div>
      <ul class="mrc-lines">${p.L.map(([R,k])=>`<li${k.void_at?' class="mrl-voided"':''}><button type="button" class="mrl-link" data-on-click="${_on('_mrlOpen',R.id)}"><bdi>${esc(R.name)}</bdi></button> · ${(+k.qty||0)} × <bdi>${esc(_mrlItemTxt(_mrlItem(R,k.item_id))||'—')}</bdi> · ${_money(_mrlSum(k))} · <span class="am-meta">${esc(fmtStamp(k.taken_at))}${k.void_at?' · '+esc(t('mrlVoidPill')):''}</span>${(st=>st?' '+_mrlPayPill(st):'')(_mrlPaySt(R,k))}</li>`).join('')}</ul></div>`;}).join('');
}
function _mrlWhoIn(v){_mrlV().who=String(v||'');const h=document.getElementById('mrl-list');if(h)h.innerHTML=_mrlListHtml();}
function _mrlListHtml(){
  const W=_mrlV(),L=S._mrl||[];
  if(W.who.trim().length>=2)return _mrlWhoHtml();
  if(!L.length)return _emptyState(esc(t('mrlEmpty')));
  return L.map(R=>{const s=_mrlStats(R),sess=_mrlSessTxt(R),pct=s.stock?Math.round((s.stock-s.left)/s.stock*100):null;
    return`<div class="ca-row mrl-card" data-mrl="${esc(String(R.id))}">
      <div class="ca-head"><div class="mrc-grow"><div class="ca-name"><bdi>${esc(R.name)}</bdi></div><div class="ca-when">${sess?`<bdi>${esc(sess)}</bdi>`:esc(t('mrlNoSess'))}</div></div>${_pill(R.closed?'muted':'success',esc(t(R.closed?'mrlClosed':'mrlOpenSt')),'mrl-pill')}</div>
      <div class="ca-grid"><div class="ca-kv"><span>${esc(t('mrlGiven'))}</span><b>${s.units}${s.stock!=null&&s.all?' / '+s.stock:''}</b></div><div class="ca-kv"><span>${esc(t('mrlPeople'))}</span><b>${s.people}</b></div><div class="ca-kv"><span>${esc(t('mrcTotal'))}</span><b>${_money(s.money)}</b></div>${R.pay_marks?`<div class="ca-kv"><span>${esc(t('mrlToCollect'))}</span><b>${_money(s.due)}</b></div>`:''}</div>
      ${pct==null?'':`<span class="mrl-bar mrl-bar-wide" role="img" aria-label="${esc(t('mrlChStock')+': '+pct+'%')}"><span data-cssv="${_cssv({'--w':pct+'%'})}"></span></span>`}
      <div class="ca-actions"><button type="button" class="btn-sm btn-primary mrl-open" data-on-click="${_on('_mrlOpen',R.id)}">${esc(t('mrlOpenBtn'))}</button></div>
    </div>`;}).join('');
}
function _mrlHtml(){
  if(!S._mrl){_mrlLoad();return S._mrlErr?_loadErr(esc(t(S._mrlGone?'mrlNotYet':'mrcLoadErr')),_on('_mrlLoad',true)):skeletonList();}
  _mrlLoad();
  _draftReg('mrl','merch',_mrlSDirty,_mrlSDrop); // counts typed in Stock and not saved: leaving the section asks first
  const W=_mrlV(),R=W.open==null?null:_mrlGet(W.open);
  if(R)return _mrlOneHtml(R);
  W.open=null;
  return`<p class="am-meta">${esc(t('mrlSub'))}</p>
    <div class="mrl-filter"><input type="search" id="mrl-who" class="filter-select" dir="auto" aria-label="${esc(t('mrlFindWho'))}" placeholder="${esc(t('mrlFindWho'))}" value="${esc(W.who)}" data-on-input="${_on('_mrlWhoIn',_P('value'))}">
      ${_editOk('merch')?`<button type="button" class="btn-primary mrl-new" data-on-click="${_on('_mrlEdit',null)}">+ ${esc(t('mrlNew'))}</button>`:''}</div>
    <div class="ca-list" id="mrl-list">${_mrlListHtml()}</div>`;
}

// ── The report: PDF, Excel, CSV ──
function _mrlRepRows(R){
  return _mrlLive(R).slice().reverse().map((k,n)=>{const i=_mrlItem(R,k.item_id)||{};
    return[n+1,_mrlWho(k),k.phone||'',i.item||'',i.color||'',i.size||'',+k.qty||0,+k.price||0,_mrlSum(k),fmtStamp(k.taken_at),k.taken_by||'',k.note||'',...(R.pay_marks?[_mrlPayTxt(_mrlPaySt(R,k))]:[])];});
}
function _mrlRepHead(R){return[t('repColSeq'),t('nameLabel'),t('repColPhone'),t('mrcItem'),t('mrbColor'),t('mrbSize'),t('mrbQty'),t('mrlPriceOne'),t('mrcTotal'),t('mrlWhen'),t('mrlBy'),t('mrlNote'),...(R.pay_marks?[t('mrlPay')]:[])];}
function _mrlRepStock(R){
  const M=_mrlMatrix(R);
  return{head:['',...M.zs.map(z=>z||'—'),t('mrcTotal')],rows:M.rows.map(r=>{let u=0,q=0,cnt=false;
    const cells=M.zs.map(z=>{const i=r.by[z];if(!i)return'';const c=M.cell(i);u+=c.u;if(c.q!=null){q+=+c.q||0;cnt=true;}return c.q==null?String(c.u):c.u+' / '+c.q;});
    return[r.lbl,...cells,cnt?u+' / '+q:String(u)];})};
}
function _mrlRepDone(R,n,via){const what=_lgw(()=>t('mrlRepT')+' · '+R.name);_piiExport(what,n,['phone'],via);try{logAction(_lgw(()=>via==='print'?t('logPrintedReport'):_tnk('logCsvExport',n,1).replace('{0}',_lgwV(what)).replace('{1}',String(n))));}catch(_){}}
function _mrlFile(R,ext){return`merch-release-${String(R.name||'').trim().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,40)||R.id}_${_ksaDayOf(Date.now())}.${ext}`;}
function _mrlPrint(id){
  const R=_mrlGet(id);if(!R)return;
  if(!_can('export')){toast(t('adminOnlyMsg'),'error');return;}
  const s=_mrlStats(R),C=_mrlCuts(R),St=_mrlRepStock(R),L=_mrlRepRows(R),amt=v=>`<span class="rp-amt">${esc(_money(v,{fixed:true,isolate:false}))}</span>`;
  const tbl=(head,rows,money)=>`<table><thead><tr>${head.map(h=>`<th>${esc(String(h))}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td${i===0?' class="rp-name"':''}>${(money||[]).includes(i)?amt(v):`<bdi>${esc(String(v))||'—'}</bdi>`}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const by=(h,rows,f)=>rows.length?`<h2>${esc(h)}</h2>${tbl([h,t('mrbUnits'),t('mrcTotal')],rows.map(r=>[f?f(r[0]):r[0],r[1],r[2]]),[2])}`:'';
  const tiles=[[s.units+(s.stock!=null&&s.all?' / '+s.stock:''),t('mrlGiven'),0],[s.people,t('mrlPeople'),0],[s.money,t('mrcTotal'),1],...(R.pay_marks?[[s.due,t('mrlToCollect'),1]]:[]),...(s.left==null?[]:[[s.left,t('mrlLeft'),0]])];
  const body=`<div class="totals">${tiles.map(([v,l,m])=>`<div class="total-item"><span class="total-num">${m?amt(v):esc(String(v))}</span><span class="total-lbl">${esc(l)}</span></div>`).join('')}</div>
    ${St.rows.length?`<h2>${esc(t('mrcStock'))}</h2>${tbl(St.head,St.rows)}`:''}
    ${by(t('mrlChSize'),C.size.filter(r=>r[0]))}${C.color.length>1?by(t('mrlChColor'),C.color):''}${C.item.length>1?by(t('mrlChItem'),C.item):''}${by(t('mrlChDay'),C.day,shortDate)}${by(t('mrlChBy'),C.by)}
    <h2>${esc(t('mrlPeople'))} · ${L.length}</h2>${L.length?tbl(_mrlRepHead(R),L,[7,8]):`<div class="rp-none">${esc(t('mrlNoTakes'))}</div>`}`;
  const html=_reportShell({rid:'merch',kind:esc(t('mrlRepT')),title:esc(R.name),subtitle:esc(_mrlSessTxt(R)),maxWidth:'1300px',body});
  _mrlRepDone(R,L.length,'print');
  if(_openReport(html,1300,760,null)===null)toast(t('repPopupBlocked'),'info');
}
function _mrlXlsx(id){
  const R=_mrlGet(id);if(!R)return;
  if(!_can('export')){toast(t('adminOnlyMsg'),'error');return;}
  const s=_mrlStats(R),C=_mrlCuts(R),St=_mrlRepStock(R),L=_mrlRepRows(R),sh=[];
  const plain=(name,head,rows,w)=>sh.push({name,head,widths:head.map((_,i)=>i?w||12:28),rows,st:rows.map(()=>0)});
  sh.push({name:t('mrlPeople'),head:_mrlRepHead(R),widths:[6,26,17,18,12,8,7,10,11,18,16,28,18].slice(0,R.pay_marks?13:12),rows:L,st:L.map(()=>0),filter:1});
  const cut=(h,rows,f)=>rows.length?[[''],[h,t('mrbUnits'),t('mrcTotal')],...rows.map(r=>[f?f(r[0]):r[0],r[1],r[2]])]:[];
  plain(t('repOptSummary'),[R.name,_mrlSessTxt(R),''],[[t('mrlGiven'),s.units,''],...(s.stock==null?[]:[[t('mrlCount'),s.stock,''],[t('mrlLeft'),s.left,'']]),[t('mrlPeople'),s.people,''],[t('mrcTotal'),s.money,''],...(R.pay_marks?[[t('mrlToCollect'),s.due,'']]:[]),
    ...cut(t('mrlChSize'),C.size.filter(r=>r[0])),...cut(t('mrlChColor'),C.color),...cut(t('mrlChItem'),C.item),...cut(t('mrlChDay'),C.day,shortDate),...cut(t('mrlChHour'),C.hour),...cut(t('mrlChBy'),C.by)],14);
  if(St.rows.length)plain(t('mrcStock'),St.head,St.rows,10);
  _vrbXlsx(sh,_mrlFile(R,'xlsx'));_mrlRepDone(R,L.length,'export');
}
function _mrlCsv(id){
  const R=_mrlGet(id);if(!R)return;
  if(!_can('export')){toast(t('adminOnlyMsg'),'error');return;}
  const L=_mrlRepRows(R);if(!L.length){toast(t('mrlNoTakes'),'warning');return;}
  const csv=[_mrlRepHead(R),...L,[_takenBy(L.length)]].map(r=>r.map(_csvCell).join(',')).join('\n'),url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=_mrlFile(R,'csv');a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},4000);
  _mrlRepDone(R,L.length,'export');
}
