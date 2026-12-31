// ── Merch, the staff section (2026-12-02, migration 20261202120000) ──────────────────────────────────────────────────
// /merch-orders, in Money after Custom bikes (the part staff-parts/merch.js). The MMC x KAUST collection the riders order
// on the booking app and micromobility.sa (rider-merch.js): three parts on one switch.
//   Orders: the reference, the buyer (a WhatsApp link), the lines, the total and the tier the server priced, where it is
//     collected, the proof (a picture shown, a PDF opened in a tab), and Approve / Reject (with a note the rider reads) /
//     Handed over through staff_merch_decide. Approve says, beside it, that a screenshot is not proof: approve only once
//     the exact total with the reference is in MicroMobility's bank app. Reject gives the stock back. Status pills, a
//     search, and Filters (collection, item) behind the Filters button.
//   Stock: the 20 counts (item x colour x size), saved only where they changed and only over the count staff saw (an
//     order taken meanwhile is said, and the counts read again).
//   Settings: the open switch, the bank details, the VAT and CR numbers (each hidden from riders while empty), the
//     KAUST Triathlon collection's last day, and the size chart (free text per item and size).
// The database's right is _staff_mod('merch'): the section's own id, which staff_set_access knows since the migration.
// Names _mrc*, keys mrc*, classes .mrc-*.
const MRC_ST={pending:'mrcStPending',approved:'mrcStApproved',handed:'mrcStHanded',rejected:'mrcStRejected',cancelled:'mrcStCancelled'};
const MRC_TONE={pending:'warning',approved:'success',handed:'muted',rejected:'danger',cancelled:'muted'};
const MRC_PK={ktri:'mrcPkKtri',branch:'mrcPkBranch',jcc:'mrcPkJcc',saturday:'mrcPkSat'}; // saturday: the Saturday Social Ride (2026-12-03, migration 20261203140000)
const MRC_TIER={full:'mrcTierFull',member:'mrcTierMember',attendee:'mrcTierAttendee',participant:'mrcTierParticipant',bbg:'mrcTierBbg'};
const MRC_SIZES=['XS','S','M','L','XL','2XL','3XL'],MRC_COLORS=['black','white'],MRC_ITEMS=['tee','hoodie']; // the canonical orders; what exists is merch_stock's rows (20261202220000: T-shirt black and white XS-2XL, hoodie black S-3XL)
// The rows that exist, in the canonical orders: [{i,c,sizes}] per item and colour, and every size any of them has.
function _mrcRows(){const st=(S._mrcCfg&&S._mrcCfg.stock)||[],has=(i,c,z)=>st.some(x=>x.item_id===i&&x.color===c&&x.size===z);
  const rows=MRC_ITEMS.flatMap(i=>MRC_COLORS.map(c=>({i,c,sizes:MRC_SIZES.filter(z=>has(i,c,z))}))).filter(r=>r.sizes.length);
  return{rows,sizes:MRC_SIZES.filter(z=>rows.some(r=>r.sizes.includes(z)))};}
function _mrcItemSizes(i){const R=_mrcRows().rows.filter(r=>r.i===i);return MRC_SIZES.filter(z=>R.some(r=>r.sizes.includes(z)));}
function _mrcV(){if(!S._mrcV){const vw=_mrvNorm(_mrvStore().cur);S._mrcV={tab:'orders',f:'pending',q:'',pk:'',it:'',tr:'',co:'',sz:'',pf:'',from:'',to:'',tmin:'',tmax:'',n:vw.ps,vw,ask:{},reply:{}};}return S._mrcV;}
async function _mrcLoad(force){
  if(!sb||S._mrcBusy||(!force&&S._mrcAt&&Date.now()-S._mrcAt<6e4))return;
  S._mrcBusy=true;S._mrcAt=Date.now();
  let r;try{r=await sb.rpc('staff_merch_orders',{p_status:null});}catch(e){r={error:e};}
  S._mrcBusy=false;
  const was=S._mrcSig;
  if(r&&!r.error&&Array.isArray(r.data)){
    // 1,000 at a time: the older ones are read page after page (staff_merch_orders p_offset, 20261225200200). A database
    // before that, or a page that failed: the orders still waiting for a check or to be collected are asked for by name,
    // so none of them drops out of the list (full review 2026-12-22 and 2026-12-25)
    if(r.data.length>=1000){
      S._mrcBusy=true;
      const have=new Set(r.data.map(x=>String(x.id))),add=L=>L.forEach(x=>{if(!have.has(String(x.id))){have.add(String(x.id));r.data.push(x);}});
      try{
        let all=false;
        for(let off=1000;!S._mrcNoOff&&off<50000;off+=1000){
          const y=await sb.rpc('staff_merch_orders',{p_status:null,p_offset:off});
          if(y&&y.error&&_rpcAbsent(y.error)){S._mrcNoOff=true;break;}
          if(!y||y.error||!Array.isArray(y.data))break;
          add(y.data);if(y.data.length<1000){all=true;break;}
        }
        if(!all)(await Promise.all(['pending','approved'].map(st=>sb.rpc('staff_merch_orders',{p_status:st})))).forEach(y=>{if(y&&!y.error&&Array.isArray(y.data))add(y.data);});
      }catch(_){}
      S._mrcBusy=false;
    }
    S._mrc=r.data;S._mrcErr=false;S._mrcGone=false;_mrcCounted();}
  else{S._mrcErr=true;if(r&&r.error&&_rpcAbsent(r.error))S._mrcGone=true;}
  S._mrcSig=JSON.stringify([S._mrc||null,!!S._mrcErr]);
  if(force||S._mrcSig!==was)_mrcPaint();
}
function _mrcCounted(){S._mrcN=(S._mrc||[]).filter(x=>x.status==='pending').length;S._mrcCAt=Date.now();_mrcRailSync();}
function _mrcGet(id){return(S._mrc||[]).find(x=>String(x.id)===String(id))||null;}
function _mrcPaint(){if(S.view==='staff'&&S.staffTab==='merch')renderMerch();}
function _mrcTab(k){_mrcV().tab=k;if((k==='stock'||k==='settings')&&!_mrcCfgDirty())_mrcCfgLoad(true);if(k==='page'&&!_mlkDirty())_mlkLoad(true);renderMerch();} // typed and not saved: no fresh read over it (full review 2026-12-22)
// Typed and not saved in Stock, Settings or Page: leaving the section asks first (_draftReg), and a fresh read keeps it.
function _mrcSame(a,b){const n=x=>x==null?'':typeof x==='object'?JSON.stringify(x):String(x).trim();return n(a)===n(b);}
function _mrcCfgDirty(){const D=S._mrcDraft||{},E=S._mrcSetD||{},s=(S._mrcCfg&&S._mrcCfg.set)||{};return Object.keys(D).some(k=>{const[i,c,z]=k.split('|');return String(D[k]).trim()!==String(_mrcQtyOf(i,c,z));})||Object.keys(E).some(k=>!_mrcSame(E[k],s[k]));}
function _mlkDirty(){
  const L=S._mlk,D=S._mlkD;if(!L||!D)return false;const j=x=>JSON.stringify(_mlkClean(x));
  return j(D.look)!==j(L.look)||L.items.some(i=>{const d=D.items[i.id];return !!d&&(j(d.look)!==j(i.look)||['price_full','price_member','price_event','sort'].some(k=>{const v=_asciiDigits(String(d[k]??'')).trim();return v===''||i[k]==null||isNaN(Number(v))?v!==String(i[k]??''):Number(v)!==Number(i[k]);})||!!d.active!==!!i.active);});
}
function _mrcDirty(){return _mrcCfgDirty()||_mlkDirty();}
function _mrcDrop(){S._mrcDraft={};S._mrcSetD=null;_mlkDiscard(true);}
function _mrcSetF(f){const W=_mrcV();W.f=f;W.n=_mrvPs();renderMerch();}
function _mrcSet(k,v){const W=_mrcV();W[k]=String(v||'');W.n=_mrvPs();renderMerch();}
function _mrcQ(v){const W=_mrcV();W.q=String(v||'');W.n=_mrvPs();const h=document.getElementById('mrc-list');if(h)h.innerHTML=_mrcListHtml();else renderMerch();}
function _mrcMore(){_mrcV().n+=_mrvPs();renderMerch();}
function _mrcShown(f){
  const W=_mrcV(),q=W.q.trim().toLowerCase();f=f==null?W.f:f;
  return(S._mrc||[]).filter(x=>(f==='all'||x.status===f)&&(!W.pk||x.pickup===W.pk)&&(!W.it||(x.lines||[]).some(l=>l&&l.item===W.it))
    &&_mrvOk(x,W)&&(!q||_sxHit([x.ref,x.name,x.email],q)||String(x.ref||'').toLowerCase().replace(/-/g,'').includes(q.replace(/-/g,''))||_phoneHit(x.phone,W.q))); // MK-ABCD (before 2026-12-03) is found as MKABCD, and MKABCD as MK-ABCD
}
function _mrcItemName(id){return t(id==='hoodie'?'mrcHoodie':'mrcTee');}
function _mrcLine(l){return`${l.qty} × ${esc(_mrcItemName(l.item))} · ${esc(t(l.color==='white'?'mrcWhite':'mrcBlack'))} · <bdi dir="ltr">${esc(l.size)}</bdi> <span class="am-meta">(${_money(l.unit)})</span>`;}
function _mrcRow(x){
  const W=_mrcV(),id=x.id,sid=esc(String(id)),ro=!_editOk('merch'),wa=_waDigits(x.phone),ask=W.ask[id]||'',V=W.vw.show;
  const kv=(k,v)=>`<div class="ca-kv"><span>${esc(k)}</span><b>${v}</b></div>`;
  const by=x.status==='handed'&&x.handed_by?t('mrcHandedBy').replace('{0}',x.handed_by).replace('{1}',fmtStamp(x.handed_at)):x.decided_by&&x.status!=='pending'?t('mrcDecidedBy').replace('{0}',x.decided_by==='customer'?t('mrcByRider'):x.decided_by).replace('{1}',fmtStamp(x.decided_at)):'';
  const proof=x.has_proof?`<button type="button" class="btn-sm btn-secondary mrc-proof" data-on-click="${_on('_mrcProof',id)}">${esc(t('mrcProofBtn'))}</button>`:`<span class="am-meta">${esc(t(x.proof_kind?'mrcProofGone':'mrcProofNone'))}</span>`;
  let acts='';
  if(!ro&&(x.status==='pending'||x.status==='approved')){
    const rej=ask==='reject'?`<div class="form-group mrc-rej"><label for="mrc-reply-${sid}">${esc(t('mrcReplyL'))}</label><input id="mrc-reply-${sid}" type="text" maxlength="140" dir="auto" value="${esc(W.reply[id]||'')}" data-on-input="${_on('_mrcReplyIn',id,_EL)}"></div>`:'';
    acts=`${x.status==='pending'?`<p class="mrc-check">${esc(t('mrcCheckLine').replace('{0}',_money(x.total,{isolate:false})).replace('{1}',x.ref))}</p>`:''}${rej}
      <div class="ca-actions">
        ${x.status==='pending'?`<button type="button" class="btn-sm btn-green mrc-approve"${S._mrcWr?' disabled':''} data-on-click="${_on('_mrcDecide',id,'approve')}">${esc(t(ask==='approve'?'mrcApproveSure':'mrcApprove'))}</button>`:''}
        ${x.status==='approved'?`<button type="button" class="btn-sm btn-green mrc-handed"${S._mrcWr?' disabled':''} data-on-click="${_on('_mrcDecide',id,'handed')}">${esc(t(ask==='handed'?'mrcHandedSure':'mrcHanded'))}</button>`:''}
        <button type="button" class="btn-sm btn-red mrc-reject"${S._mrcWr?' disabled':''} data-on-click="${_on('_mrcDecide',id,'reject')}">${esc(t(ask==='reject'?'mrcRejectSure':'mrcReject'))}</button>
        ${ask?`<button type="button" class="btn-sm btn-muted mrc-nvm" data-on-click="${_on('_mrcAskOff',id)}">${esc(t('cancelBtn'))}</button>`:''}
      </div>`;
  }
  const grid=(V.phone?kv(t('wsLblPhone'),wa?`<a class="mrc-wa" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer">${_artIcon('whatsapp',13)}<bdi dir="ltr">${esc(fmtPhone(String(x.phone)))}</bdi></a>`:'—'):'')
    +(V.total?kv(t('mrcTotal'),_money(x.total)):'')+(V.tier?kv(t('mrcTier'),esc(t(MRC_TIER[x.tier]||'mrcTierFull'))):'')+(V.pickup?kv(t('mrcPickup'),_mrcPkHtml(x,ro)):'');
  return`<div class="ca-row mrc-row${W.vw.compact?' mrc-cmp':''}" data-mrc="${sid}" data-status="${esc(x.status)}">
    <div class="ca-head"><div class="mrc-grow"><div class="ca-name"><bdi dir="ltr" class="mrc-ref">${esc(x.ref||'')}</bdi> <bdi>${esc(x.name||'—')}</bdi></div><div class="ca-when">${esc(fmtStamp(x.created_at))}</div></div>${_pill(MRC_TONE[x.status],esc(t(MRC_ST[x.status]||'mrcStPending')),'mrc-pill')}</div>
    ${grid?`<div class="ca-grid">${grid}</div>`:''}
    ${V.lines?`<ul class="mrc-lines">${(x.lines||[]).map(l=>`<li>${_mrcLine(l)}</li>`).join('')}</ul>`:''}
    ${V.reply&&x.reply?`<div class="am-meta mrc-reply">${esc(t('mrcReplyL'))}: <bdi>${esc(x.reply)}</bdi></div>`:''}
    ${V.proof||V.by&&by?`<div class="mrc-proofrow">${V.proof?proof:''}${V.by&&by?`<span class="am-meta">${esc(by)}</span>`:''}</div>`:''}
    ${acts}
  </div>`;
}
// Where it is collected: staff with the edit right change it on an order waiting for a check or reserved (the user,
// 2026-12-03: "allow staff to edit the collection place of the merch"), saved at once through staff_merch_pickup; the
// rider reads the new place on their order. Any other order, or a read-only account, reads it as text.
function _mrcPkHtml(x,ro){
  const lbl=esc(t(MRC_PK[x.pickup]||'mrcPkBranch'));
  if(ro||(x.status!=='pending'&&x.status!=='approved'))return lbl;
  return`<select class="mrc-pk" aria-label="${esc(t('mrcPickup')+' · '+(x.ref||''))}"${S._mrcWr?' disabled':''} data-on-change="${_on('_mrcPickup',x.id,_P('value'))}">${Object.keys(MRC_PK).map(k=>`<option value="${k}"${k===x.pickup?' selected':''}>${esc(t(MRC_PK[k]))}</option>`).join('')}</select>`;
}
async function _mrcPickup(id,pk){
  const x=_mrcGet(id);if(!x||S._mrcWr||!MRC_PK[pk]||pk===x.pickup)return;
  if(!_editOk('merch')){_roRefusal();renderMerch();return;}
  const was=x.pickup;
  S._mrcWr=true;renderMerch();
  let r;try{r=await sb.rpc('staff_merch_pickup',{p_id:Number(id),p_pickup:pk});}catch(e){r={error:e};}
  S._mrcWr=false;
  if(r&&r.error){_writeErr(r,'merch order pickup');renderMerch();return;}
  const d=r&&r.data;
  if(!d||!d.ok){toast(t(d&&d.error==='state'?'mrcStateErr':'mrcGone'),'error');_mrcLoad(true);return;}
  x.pickup=d.pickup||pk;
  const msg=_lgw(()=>t('mrcPkDone').replace('{0}',x.ref).replace('{1}',t(MRC_PK[was]||'mrcPkBranch')).replace('{2}',t(MRC_PK[x.pickup])));
  logAction(msg,{k:'merch',e:'merch_orders',id:String(x.id)});toast(msg,'success');
  renderMerch();
}
function _mrcListHtml(){
  const W=_mrcV(),L=_mrvSort(_mrcShown());
  if(!L.length)return _emptyState(esc(t(W.q.trim()||W.pk||W.it||MRV_F.some(k=>k!=='f'&&W[k])||W.f!=='all'?'mrcNoMatch':'mrcEmpty')));
  return _mrvList(L.slice(0,W.n))
    +_nOfM(Math.min(W.n,L.length),L.length,_on('_mrcMore'),_mrvPs(),'mrc-more');
}
// ── Merch: the report builder and the Orders view (the user, 2026-12-03: "add a way to extract a report builder for merch
// and include customizationn as much as possible in the report builder and in the merch page too") ─────────────────────
// The report builder (_mrbOpen, Report builder in the Orders toolbar with the export right, and a card on Reports): the
// orders staff_merch_orders gave, a row an order, an item line or a person (their orders summed), with every field an order
// carries and every account field this device holds for the buyer (never an ID number), a Signature and a Collected column
// for a sign-off sheet. Columns picked, ordered (up / down) and renamed; five starting sets; sections (summary, units by
// item x colour x size, by collection place, by day, by price, the list); filters, sorts and groups; a title, a subtitle,
// the page's way round and the money with or without SAR; PDF, Excel (the list, the summary, the matrix and the tables),
// CSV and Copy as text, each carrying personal data on the personal-data line (_piiExport). Choices stay on this device
// (cq_merch_rep_opts) or in a saved setup (report 'merch', _rbBar). Names _mrb*, keys mrb*, classes .mrb-*.
// [key, label key, Excel width, the rows it is offered for: o an order, l a line, p a person]
const MRB_COLS=[['seq','repColSeq',6,'olp'],['ref','mrbRef',12,'ol'],['status','colStatus',14,'olp'],['created','mrbCreated',17,'ol'],
  ['decAt','mrbDecAt',17,'ol'],['decBy','mrbDecBy',16,'olp'],['reply','mrcReplyL',24,'ol'],['handAt','mrbHandAt',17,'ol'],['handBy','mrbHandBy',16,'olp'],
  ['tier','mrcTier',18,'olp'],['total','mrcTotal',11,'olp'],['nLines','mrbNLines',7,'op'],['units','mrbUnits',7,'olp'],['items','mrbItems',22,'op'],
  ['linesTxt','mrbLines',36,'op'],['item','mrcItem',12,'l'],['color','mrbColor',10,'l'],['size','mrbSize',7,'l'],['qty','mrbQty',6,'l'],['unit','mrbUnit',10,'l'],
  ['lTotal','mrbLTotal',11,'l'],['pickup','mrcPickup',20,'olp'],['proofKind','mrbProofKind',10,'ol'],['hasProof','mrbHasProof',8,'ol'],
  ['name','nameLabel',24,'olp'],['phone','repColPhone',17,'olp'],['wa','waLabel',17,'olp'],['email','repColEmail',26,'olp'],['gender','genderLabel',9,'olp'],
  ['age','acrColAge',6,'olp'],['dob','birthDateLabel',11,'olp'],['nat','nationalityLabel',16,'olp'],['country','countryLabel',14,'olp'],['city','cityLabel',14,'olp'],
  ['height','heightLabel',8,'olp'],['prof','accProfession',16,'olp'],['work','accWorkplace',16,'olp'],['ig','socInstagram',16,'olp'],['member','askByMember',9,'olp'],
  ['tags','acrColTags',22,'olp'],['joined','acrColJoined',11,'olp'],['emName','emTitle',20,'olp'],['emPhone','emPhone',17,'olp'],['acct','mrbAcct',12,'olp'],
  ['orders','mrbOrders',7,'p'],['refs','mrbRefs',22,'p'],['first','mrbFirst',17,'p'],['last','mrbLast',17,'p'],['sign','mrbSign',22,'olp'],['got','mrbGot',10,'olp']];
const MRB_MONEY=['total','unit','lTotal'],MRB_JOIN=['status','decBy','handBy','tier','pickup'],MRB_SECS=['summary','matrix','place','day','tier','list'];
const MRB_SETS={collect:{lay:'o',cols:['seq','ref','name','phone','linesTxt','status','sign','got'],fSt:['approved'],sort:'name',group:'place',secs:['place','list']},
  pay:{lay:'o',cols:['seq','ref','name','total','tier','status','hasProof','decAt','decBy'],sort:'new',group:'status',secs:['summary','tier','list']},
  stock:{lay:'l',cols:['seq','item','color','size','qty','ref','name','pickup','status'],fSt:['pending','approved'],sort:'item',group:'itemc',secs:['matrix','list']},
  contacts:{lay:'p',cols:['seq','name','phone','wa','email','orders','units','total'],sort:'name',group:'none',secs:['list']},
  all:{lay:'o',cols:MRB_COLS.filter(c=>c[3].includes('o')&&c[0]!=='sign'&&c[0]!=='got').map(c=>c[0]),sort:'new',group:'none',secs:MRB_SECS}};
const MRB_SETKEYS={collect:'mrbSetCollect',pay:'mrbSetPay',stock:'mrbSetStock',contacts:'mrbSetContacts',all:'mrbSetAll'};
const MRB_SECKEYS={summary:'repOptSummary',matrix:'mrbSecMatrix',place:'mrbSecPlace',day:'mrbSecDay',tier:'mrbSecTier',list:'mrbSecList'};
const MRB_SORTS=[['new','mrbSNew'],['old','mrbSOld'],['ref','mrbRef'],['name','vrbSortName'],['hi','mrbSHi'],['lo','mrbSLo'],['status','colStatus'],['place','mrcPickup'],['item','mrbSItem']];
const MRB_GROUPS=[['none','vrbGNone'],['status','colStatus'],['place','mrcPickup'],['item','mrcItem'],['itemc','mrbGItemC'],['size','mrbSize'],['tier','mrcTier'],['day','dateLabel'],['by','mrbDecBy']];
function _mrbDefaults(set){
  const k=MRB_SETS[set]?set:'collect',D=MRB_SETS[k];
  return{set:k,lay:D.lay,cols:[...D.cols],lbl:{},secs:[...D.secs],fSt:[...(D.fSt||[])],fPk:[],fIt:'',fCo:'',fSz:'',fTier:'',fFrom:'',fTo:'',fMin:'',fMax:'',fProof:'all',fBy:'',fQ:'',
    sort:D.sort,group:D.group,title:'',sub:'',orient:'auto',sar:1};
}
function _mrbNorm(sv){
  const d=_mrbDefaults(sv&&sv.set);if(!sv||typeof sv!=='object')return d;
  const o={...d,...sv},K=MRB_COLS.map(c=>c[0]),A=(v,ok)=>Array.isArray(v)?v.filter(ok):null;
  o.cols=A(sv.cols,k=>K.includes(k))||d.cols;o.secs=A(sv.secs,k=>MRB_SECS.includes(k))||d.secs;
  o.fSt=A(sv.fSt,k=>!!MRC_ST[k])||d.fSt;o.fPk=A(sv.fPk,k=>!!MRC_PK[k])||[];
  o.lbl=sv.lbl&&typeof sv.lbl==='object'?sv.lbl:{};if(!['o','l','p'].includes(o.lay))o.lay='o';
  return o;
}
function _mrbOpts(){if(!S._mrbO){let sv=null;try{sv=JSON.parse(localStorage.getItem('cq_merch_rep_opts')||'null');}catch(_){}S._mrbO=_mrbNorm(sv);}return S._mrbO;}
function _mrbSave(){try{localStorage.setItem('cq_merch_rep_opts',JSON.stringify(_mrbOpts()));}catch(_){}}
function _mrbCo(c){return t(c==='white'?'mrcWhite':'mrcBlack');}
function _mrbIx(A,v){const i=A.indexOf(v);return i<0?99:i;}
function _mrbLbl(k,o){const c=MRB_COLS.find(x=>x[0]===k);return String((o.lbl||{})[k]||'').trim()||t(c?c[1]:k);}
// An order with its buyer: the account this device holds under the order's own name, mobile and email.
function _mrbRec(x){
  const c={...(_custById(x.customer_id)||{})};['name','phone','email'].forEach(k=>{if(x[k])c[k]=x[k];});
  const L=(x.lines||[]).filter(Boolean),live=x.customer_id?_ctRowsFor(String(x.customer_id)).filter(_tagActive):[],tm=_tagsById();
  const a=c.birth_date?_sxAgeAt(String(c.birth_date).slice(0,10)):null;
  return{x,c,L,units:L.reduce((n,l)=>n+(+l.qty||0),0),tot:+x.total||0,day:x.created_at?_ksaDayOf(x.created_at):'',ms:Date.parse(x.created_at||'')||0,
    age:a!=null&&a>=0&&a<130?a:null,member:live.some(ct=>ct.tag_id===TAG_COMMUNITY),tags:live.filter(ct=>tm[ct.tag_id]).map(ct=>tm[ct.tag_id].name)};
}
// l: a line, for a line a row (it must match the item, colour and size filters itself).
function _mrbOk(r,o,l){
  const x=r.x,q=String(o.fQ||'').trim().toLowerCase(),lm=y=>(!o.fIt||y.item===o.fIt)&&(!o.fCo||y.color===o.fCo)&&(!o.fSz||y.size===o.fSz);
  return(!o.fSt.length||o.fSt.includes(x.status))&&(!o.fPk.length||o.fPk.includes(x.pickup))&&(!o.fTier||x.tier===o.fTier)
    &&(o.fProof==='all'||(o.fProof==='yes')===!!x.has_proof)&&(!o.fBy||(x.decided_by||'')===o.fBy)&&(!o.fFrom||r.day>=o.fFrom)&&(!o.fTo||r.day<=o.fTo)
    &&(o.fMin===''||r.tot>=+o.fMin)&&(o.fMax===''||r.tot<=+o.fMax)&&(l?lm(l):!(o.fIt||o.fCo||o.fSz)||r.L.some(lm))
    &&(!q||_sxHit([x.ref,x.name,x.email,x.reply],q)||_phoneHit(x.phone,o.fQ));
}
// [order, label] of a row's group: an order with several items, colours or sizes reads them all ("T-shirt + Hoodie").
function _mrbGrp(r,g){
  const x=r.x,ns=t('vrbNotSet'),ls=r.l?[r.l]:r.L,u=f=>[...new Set(ls.map(f))],K=Object.keys;
  const many=(v,A,nm)=>v.length?[_mrbIx(A,v[0])+(v.length>1?50:0),v.map(nm).join(' + ')]:[999,ns];
  switch(g){
    case'status':return[_mrbIx(K(MRC_ST),x.status),t(MRC_ST[x.status]||'mrcStPending')];
    case'place':return[_mrbIx(K(MRC_PK),x.pickup),t(MRC_PK[x.pickup]||'mrcPkBranch')];
    case'tier':return[_mrbIx(K(MRC_TIER),x.tier),t(MRC_TIER[x.tier]||'mrcTierFull')];
    case'day':return r.day?[Date.parse(r.day)/864e5,shortDate(r.day)]:[1e9,ns];
    case'by':return x.decided_by?[0,x.decided_by==='customer'?t('mrcByRider'):x.decided_by]:[1,ns];
    case'item':return many(u(l=>l.item),MRC_ITEMS,_mrcItemName);
    case'itemc':return many(u(l=>l.item+'|'+l.color),MRC_ITEMS.flatMap(i=>MRC_COLORS.map(c=>i+'|'+c)),k=>{const[i,c]=k.split('|');return _mrcItemName(i)+' · '+_mrbCo(c);});
    case'size':return many(u(l=>l.size),MRC_SIZES,z=>z);
  }
  return[0,''];
}
function _mrbGroups(rows,g){
  if(!g||g==='none')return[{lbl:'',rows}];
  const m=new Map();rows.forEach(r=>{const[ord,lbl]=_mrbGrp(r,g),k=ord+'|'+lbl;if(!m.has(k))m.set(k,{ord,lbl,rows:[]});m.get(k).rows.push(r);});
  const coll=new Intl.Collator(S.lang||'en',{sensitivity:'base'});return[...m.values()].sort((a,b)=>a.ord-b.ord||coll.compare(a.lbl,b.lbl));
}
function _mrbSort(rows,s){
  const coll=new Intl.Collator(S.lang||'en',{numeric:true,sensitivity:'base'}),K=Object.keys;
  const key=r=>{const x=r.x,l=r.l||r.L[0]||{};switch(s){case'old':return r.ms0||r.ms;case'ref':return x.ref||'';case'name':return r.c.name||'';case'hi':return-r.tot;case'lo':return r.tot;
    case'status':return _mrbIx(K(MRC_ST),x.status);case'place':return _mrbIx(K(MRC_PK),x.pickup);
    case'item':return _mrbIx(MRC_ITEMS,l.item)*1e4+_mrbIx(MRC_COLORS,l.color)*100+_mrbIx(MRC_SIZES,l.size);}return-r.ms;};
  return rows.sort((a,b)=>{const x=key(a),y=key(b);return(typeof x==='string'?coll.compare(x,String(y)):x-y)||(b.ms-a.ms);});
}
// What goes on the sheet: O the orders the filters keep (what the sections count), LL their lines the item filters keep,
// rows the list's rows (orders, lines or people), sorted, grouped and numbered 1..N down the sheet.
function _mrbBuild(o){
  const all=(S._mrc||[]).map(_mrbRec),O=all.filter(r=>_mrbOk(r,o,null)),lay=o.lay;
  const LL=O.flatMap(r=>r.L.filter(l=>_mrbOk(r,o,l)).map(l=>({...r,l,units:+l.qty||0})));
  let rows=lay==='l'?LL:O;
  if(lay==='p'){const m=new Map();O.forEach(r=>{const k=String(r.x.customer_id||r.x.phone||r.x.name||r.x.id);let p=m.get(k);
    if(!p)m.set(k,p={...r,os:[],L:[],units:0,tot:0,ms0:r.ms});p.os.push(r);p.L=p.L.concat(r.L);p.units+=r.units;p.tot+=r.tot;p.ms0=Math.min(p.ms0,r.ms);});rows=[...m.values()];}
  const groups=_mrbGroups(_mrbSort(rows.slice(),o.sort),o.group);let n=0;groups.forEach(g=>g.rows.forEach(r=>{r.seq=++n;}));
  let cols=o.cols.filter(k=>(MRB_COLS.find(c=>c[0]===k)||[])[3].includes(lay));if(!cols.length)cols=['name'];
  const tot=lay==='l'?all.reduce((s,r)=>s+r.L.length,0):lay==='p'?new Set(all.map(r=>String(r.x.customer_id||r.x.phone||r.x.name||r.x.id))).size:all.length;
  return{O,LL,groups,rows:groups.flatMap(g=>g.rows),cols,tot,lay};
}
function _mrbLine(l){return`${l.qty} × ${_mrcItemName(l.item)} · ${_mrbCo(l.color)} · ${l.size}`;}
function _mrbCell(k,r){
  const x=r.x,c=r.c,l=r.l||{},P=!!r.os,yn=v=>t(v?'acrYes':'acrNo'),so=c.socials&&typeof c.socials==='object'?c.socials:{},st=v=>v?fmtStamp(v):'';
  if(P&&MRB_JOIN.includes(k))return[...new Set(r.os.map(y=>_mrbCell(k,y)).filter(v=>v!==''))].join(', ');
  switch(k){
    case'seq':return r.seq;case'ref':return x.ref||'';case'status':return t(MRC_ST[x.status]||'mrcStPending');case'created':return st(x.created_at);
    case'decAt':return st(x.decided_at);case'decBy':return x.decided_by==='customer'?t('mrcByRider'):x.decided_by||'';case'reply':return x.reply||'';
    case'handAt':return st(x.handed_at);case'handBy':return x.handed_by||'';case'tier':return t(MRC_TIER[x.tier]||'mrcTierFull');case'total':return r.tot;
    case'nLines':return r.L.length;case'units':return r.units;
    case'items':{const m=new Map();r.L.forEach(y=>m.set(y.item,(m.get(y.item)||0)+(+y.qty||0)));return[...m].map(([i,n])=>n+' × '+_mrcItemName(i)).join(', ');}
    case'linesTxt':return r.L.map(_mrbLine).join(' / ');case'item':return l.item?_mrcItemName(l.item):'';case'color':return l.color?_mrbCo(l.color):'';
    case'size':return l.size||'';case'qty':return+l.qty||0;case'unit':return+l.unit||0;case'lTotal':return Math.round((+l.qty||0)*(+l.unit||0)*100)/100;
    case'pickup':return t(MRC_PK[x.pickup]||'mrcPkBranch');case'proofKind':return x.proof_kind||'';case'hasProof':return yn(x.has_proof);
    case'name':return c.name||'';case'phone':return c.phone||'';case'wa':return c.whatsapp_same?(c.phone||''):(c.whatsapp||'');case'email':return c.email||'';
    case'gender':return c.gender==='female'?t('genderFemale'):c.gender==='male'?t('genderMale'):'';case'age':return r.age==null?'':r.age;
    case'dob':return c.birth_date?String(c.birth_date).slice(0,10).split('-').reverse().join('/'):'';case'nat':return c.nationality?nationalityLabel(String(c.nationality).trim()):'';
    case'country':return String(c.country||'').trim();case'city':return String(c.city||'').trim();case'height':return c.height?c.height+' '+t('cmUnit'):'';
    case'prof':return c.profession||'';case'work':return c.workplace||'';case'ig':return so.instagram||'';case'member':return yn(r.member);case'tags':return r.tags.join(', ');
    case'joined':return c.created_at?shortDate(_ksaDayOf(c.created_at)):'';case'emName':return c.emergency_phone?c.emergency_name||'':'';case'emPhone':return c.emergency_phone||'';
    case'acct':return x.customer_id||'';case'orders':return P?r.os.length:1;case'refs':return P?r.os.map(y=>y.x.ref).join(', '):x.ref||'';
    case'first':return st(P?r.os[r.os.length-1].x.created_at:x.created_at);case'last':return st(x.created_at);
  }
  return'';
}
// The personal data a sheet carries, by its columns (their names can be changed, so not by the heading).
function _mrbPii(cols){const m={phone:'phone',wa:'whatsapp',email:'email',dob:'birth_date',emName:'emergency',emPhone:'emergency'};return[...new Set(cols.map(k=>m[k]).filter(Boolean))];}
function _mrbAmt(v,o){const n=Math.round((+v||0)*100)/100;return o.sar?_money(n,{fixed:true,isolate:false}):n.toFixed(2);}
// [label, orders, units, total] by one of the groupings, over the orders kept.
function _mrbBy(O,g){return _mrbGroups(O,g).map(G=>[G.lbl,G.rows.length,G.rows.reduce((s,r)=>s+r.units,0),Math.round(G.rows.reduce((s,r)=>s+r.tot,0)*100)/100]);}
function _mrbTally(b){
  const O=b.O,sum=f=>O.reduce((s,r)=>s+f(r),0),paid=sum(r=>/^(approved|handed)$/.test(r.x.status)?r.tot:0);
  const pairs=MRC_ITEMS.flatMap(i=>MRC_COLORS.map(c=>[i,c])).filter(([i,c])=>b.LL.some(l=>l.l.item===i&&l.l.color===c));
  const zs=MRC_SIZES.filter(z=>b.LL.some(l=>l.l.size===z)),q=(i,c,z)=>b.LL.reduce((s,l)=>s+(l.l.item===i&&l.l.color===c&&(!z||l.l.size===z)?l.units:0),0);
  const mx=pairs.map(([i,c])=>[_mrcItemName(i)+' · '+_mrbCo(c),...zs.map(z=>q(i,c,z)||''),q(i,c)]);
  if(mx.length)mx.push([t('mrcTotal'),...zs.map(z=>b.LL.reduce((s,l)=>s+(l.l.size===z?l.units:0),0)||''),b.LL.reduce((s,l)=>s+l.units,0)]);
  return{tiles:[[O.length,t('mrbOrders'),0],[sum(r=>r.units),t('mrbUnits'),0],[sum(r=>r.tot),t('mrcTotal'),1],[paid,t('mrbTPaid'),1]],
    byHead:[t('mrbOrders'),t('mrbUnits'),t('mrcTotal')],status:_mrbBy(O,'status'),place:_mrbBy(O,'place'),day:_mrbBy(O,'day'),tier:_mrbBy(O,'tier'),
    mxHead:['',...zs,t('mrcTotal')],mx};
}
const MRB_BYSEC={place:['place','mrbSecPlace'],day:['day','mrbSecDay'],tier:['tier','mrbSecTier']}; // [grouping, heading]
function _mrbHtml(b,o){
  const T=_mrbTally(b),on=k=>o.secs.includes(k),out=[],amt=v=>`<span class="rp-amt">${esc(_mrbAmt(v,o))}</span>`;
  const cell=(v,m)=>m?amt(v):`<bdi>${esc(String(v))||'—'}</bdi>`;
  const tbl=(head,rows,mi)=>`<table><thead><tr>${head.map(h=>`<th>${esc(String(h))}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td${i===0?' class="rp-name"':''}>${cell(v,i===mi)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const by=(h,L,lbl)=>`<h2>${esc(h)}</h2>${tbl([lbl,...T.byHead],L,3)}`;
  if(on('summary'))out.push(`<div class="totals">${T.tiles.map(([v,l,m])=>`<div class="total-item"><span class="total-num">${m?amt(v):esc(String(v))}</span><span class="total-lbl">${esc(l)}</span></div>`).join('')}</div>`+by(t('mrbByStatus'),T.status,t('colStatus')));
  if(on('matrix')&&T.mx.length)out.push(`<h2>${esc(t('mrbSecMatrix'))}</h2>${tbl(T.mxHead,T.mx,-1)}`);
  Object.keys(MRB_BYSEC).forEach(k=>{if(on(k)&&T[k].length)out.push(by(t(MRB_BYSEC[k][1]),T[k],t(MRB_GROUPS.find(g=>g[0]===k)[1])));});
  if(on('list')){
    const cls=k=>k==='seq'?' class="rp-seq"':k==='name'?' class="rp-name"':k==='sign'||k==='got'?' class="rp-sign"':'';
    const head=`<thead><tr>${b.cols.map(k=>`<th>${esc(_mrbLbl(k,o))}</th>`).join('')}</tr></thead>`;
    b.groups.forEach(g=>{if(!g.rows.length)return;out.push(`${g.lbl?`<h2>${esc(g.lbl)} · ${g.rows.length}</h2>`:out.length?`<h2>${esc(t('mrbSecList'))} · ${g.rows.length}</h2>`:''}<table>${head}<tbody>${g.rows.map(r=>`<tr>${b.cols.map(k=>`<td${cls(k)}>${k==='sign'||k==='got'?'':cell(_mrbCell(k,r),MRB_MONEY.includes(k))}</td>`).join('')}</tr>`).join('')}</tbody></table>`);});
  }
  return out.join('\n')||`<div class="rp-none">${esc(t('vrbNoRows'))}</div>`;
}
// The title line: the set's name unless staff wrote their own; the subtitle the filters in words unless written.
function _mrbHead(o){
  const f=[o.fSt.map(k=>t(MRC_ST[k])).join(', '),o.fPk.map(k=>t(MRC_PK[k])).join(', '),o.fFrom||o.fTo?[o.fFrom&&shortDate(o.fFrom),o.fTo&&shortDate(o.fTo)].filter(Boolean).join(' – '):''].filter(Boolean);
  return{title:String(o.title||'').trim()||t(MRB_SETKEYS[o.set]||'mrbTitle'),sub:String(o.sub||'').trim()||f.join(' · ')};
}
function _mrbPrint(){
  const o=_mrbOpts(),b=_mrbBuild(o),what=t('mrbTitle'),h=_mrbHead(o);
  let html=_reportShell({rid:'merch',kind:esc(what),title:esc(h.title),subtitle:esc(h.sub),maxWidth:b.cols.length>9?'1500px':'1180px',body:_mrbHtml(b,o)});
  if(o.orient==='l'||o.orient==='p')html=html.replace('<html ',`<html data-or="${o.orient}" `);
  logAction(_lgw(()=>t('logPrintedReport')));_piiExport(what,b.rows.length,_mrbPii(b.cols),'print');
  if(_openReport(html,1300,760,null)===null)toast(t('repPopupBlocked'),'info');
}
// The list as text rows (CSV, Copy): the group first when grouped, the money as on the sheet.
function _mrbRows(b,o){
  const g=o.group!=='none',rows=[[...(g?[t('vrbGroup')]:[]),...b.cols.map(k=>_mrbLbl(k,o))]];
  b.groups.forEach(G=>G.rows.forEach(r=>rows.push([...(g?[G.lbl]:[]),...b.cols.map(k=>{const v=_mrbCell(k,r);return MRB_MONEY.includes(k)?_mrbAmt(v,o):v;})])));
  return rows;
}
function _mrbFile(o,ext){return`merch-${o.set||'report'}_${_ksaDayOf(Date.now())}.${ext}`;}
function _mrbDone(b,via){const what=_lgw(()=>t('mrbTitle'));_piiExport(what,b.rows.length,_mrbPii(b.cols),via);try{logAction(_lgw(()=>_tnk('logCsvExport',b.rows.length,1).replace('{0}',_lgwV(what)).replace('{1}',String(b.rows.length))));}catch(_){}}
function _mrbXlsx(){
  const o=_mrbOpts(),b=_mrbBuild(o),T=_mrbTally(b),g=o.group!=='none',sh=[],on=k=>o.secs.includes(k);
  if(!b.rows.length&&!b.O.length){toast(t('vrbNoRows'),'warning');return;}
  const plain=(name,head,rows,w)=>sh.push({name,head,widths:head.map((_,i)=>i?w||12:28),rows,st:rows.map(()=>0)});
  const L=[];b.groups.forEach(G=>G.rows.forEach(r=>L.push([...(g?[G.lbl]:[]),...b.cols.map(k=>_mrbCell(k,r))])));
  // a sheet a ticked section, as the PDF (full review 2026-12-22: Summary and Matrix came whatever the boxes said)
  if(on('list'))sh.push({name:t('mrbSecList'),head:[...(g?[t('vrbGroup')]:[]),...b.cols.map(k=>_mrbLbl(k,o))],widths:[...(g?[24]:[]),...b.cols.map(k=>MRB_COLS.find(c=>c[0]===k)[2])],rows:L,st:L.map(()=>0),filter:1});
  if(on('summary'))plain(t('repOptSummary'),[t('repOptSummary'),''],[...T.tiles.map(([v,l])=>[l,v]),[''],[t('colStatus'),...T.byHead],...T.status],14);
  if(on('matrix')&&T.mx.length)plain(t('mrbSecMatrix'),T.mxHead,T.mx,8);
  Object.keys(MRB_BYSEC).forEach(k=>{if(on(k)&&T[k].length)plain(t(MRB_BYSEC[k][1]),[t(MRB_GROUPS.find(x=>x[0]===k)[1]),...T.byHead],T[k]);});
  if(!sh.length){toast(t('vrbNoRows'),'warning');return;}
  _vrbXlsx(sh,_mrbFile(o,'xlsx'));_mrbDone(b,'export');
}
function _mrbCsv(){
  const o=_mrbOpts(),b=_mrbBuild(o);if(!b.rows.length){toast(t('vrbNoRows'),'warning');return;}
  const csv=[..._mrbRows(b,o),[_takenBy(b.rows.length)]].map(r=>r.map(_csvCell).join(',')).join('\n'),url=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=_mrbFile(o,'csv');a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},4000);
  _mrbDone(b,'export');
}
async function _mrbCopy(){
  const o=_mrbOpts(),b=_mrbBuild(o);if(!b.rows.length){toast(t('vrbNoRows'),'warning');return;}
  const h=_mrbHead(o),txt=[h.title,h.sub,'',..._mrbRows(b,o).map(r=>r.map(v=>String(v).replace(/[\t\n]+/g,' ')).join('\t'))].filter((v,i)=>v||i>1).join('\n');
  try{await navigator.clipboard.writeText(txt);}catch(_){toast(t('errSomethingWrong'),'error');return;}
  _mrbDone(b,'copy');toast(_tnk('mrbCopied',b.rows.length).replace('{0}',b.rows.length),'success');
}
// The dialog. From the Orders toolbar, or a Reports card (the section opened first; the orders read when not yet).
function _mrbOpen(){
  if(!_can('export')){toast(t('adminOnlyMsg'),'error');return;}
  if(S.staffTab!=='merch')setStaffTab('merch');
  // The orders not read yet: the tapped button shows it is at work until they land (the promise), no "Loading" bar.
  return new Promise(done=>{
    const go=n=>{if(S._mrc){S._mrbOn=1;_mrbPaint();done();}else if(n<60&&!S._mrcErr)setTimeout(()=>go(n+1),250);else done();};
    if(!S._mrc)_mrcLoad(true);
    go(0);
  });
}
function _mrbClose(){S._mrbOn=0;_closePrintOpts();}
function _mrbBd(ev,el){if(ev.target===el)_mrbClose();}
function _mrbCountTxt(){const b=_mrbBuild(_mrbOpts());return`${t('vrbCountLbl')}: <span class="rpt-c-text">${b.rows.length}</span> / ${b.tot}`;}
function _mrbCount(){const el=document.getElementById('mrb-count');if(el)el.innerHTML=_mrbCountTxt();try{_rbPreview('merch');}catch(_){}}
function _mrbSet(k,v){const o=_mrbOpts();o[k]=k==='sar'?(o.sar?0:1):String(v==null?'':v);if(k==='fMin'||k==='fMax')o[k]=o[k]!==''&&isFinite(+o[k])?String(+o[k]):'';_mrbSave();
  if(['lay','sar','orient'].includes(k)||k.startsWith('f'))_mrbPaint();else _mrbCount();}
function _mrbTog(kind,k){
  const o=_mrbOpts(),A=o[kind],i=A.indexOf(k);if(i<0)A.push(k);else A.splice(i,1);
  if(kind==='cols'||kind==='secs')o.set='';_mrbSave();_mrbPaint();
}
function _mrbMove(k,d){ // past the columns this layout hides, to the next one shown (full review 2026-12-22: a tap swapped with a hidden column and nothing moved)
  const o=_mrbOpts(),A=o.cols,i=A.indexOf(k),shown=x=>{const c=MRB_COLS.find(c=>c[0]===x);return !!c&&c[3].includes(o.lay);};let j=i+d;
  while(j>=0&&j<A.length&&!shown(A[j]))j+=d;
  if(i<0||j<0||j>=A.length)return;A.splice(i,1);A.splice(j,0,k);o.set='';_mrbSave();_mrbPaint();}
function _mrbRen(k,v){const o=_mrbOpts();v=String(v||'').trim().slice(0,60);if(v&&v!==t((MRB_COLS.find(c=>c[0]===k)||[])[1]))o.lbl[k]=v;else delete o.lbl[k];_mrbSave();_mrbCount();}
function _mrbUseSet(k){const o=_mrbOpts();S._mrbO={..._mrbDefaults(k),lbl:o.lbl,title:o.title,sub:o.sub,orient:o.orient,sar:o.sar};_mrbSave();_mrbPaint();}
function _mrbReset(){S._mrbO=_mrbDefaults();_mrbSave();_mrbPaint();}
function _mrbPaint(){
  if(!S._mrbOn)return;
  const m=document.getElementById('print-opts-modal'),o=_mrbOpts(),lay=o.lay,K=Object.keys,all=['',t('filterAll')];
  const tog=(kind,k,l)=>{const on=o[kind].includes(k);return`<button type="button" class="rpt-row-b" data-rep="${kind}:${esc(k)}" aria-pressed="${on}" data-on-click="${_on('_mrbTog',kind,k)}">${_artIcon(on?'boxOn':'boxOff',15)}<span>${esc(l)}</span></button>`;};
  const fld=(l,h)=>`<label class="rpt-fld">${esc(l)}${h}</label>`;
  const sel=(k,l,L)=>fld(l,`<select class="filter-select rpt-w100" aria-label="${esc(l)}" data-on-change="${_on('_mrbSet',k,_P('value'))}">${L.map(([v,x])=>`<option value="${esc(v)}"${String(o[k])===v?' selected':''}>${esc(x)}</option>`).join('')}</select>`);
  const inp=(k,l,ty,x)=>fld(l,`<input type="${ty}" class="filter-select rpt-w100" aria-label="${esc(l)}" value="${esc(String(o[k]||''))}"${x||''} data-on-change="${_on('_mrbSet',k,_P('value'))}">`);
  const btn=(on,h,l,x)=>`<button type="button" class="btn-sm ${on?'btn-primary':'btn-secondary'}" aria-pressed="${!!on}"${x||''} data-on-click="${h}">${esc(l)}</button>`;
  const offer=c=>c[3].includes(lay),picked=o.cols.filter(k=>offer(MRB_COLS.find(c=>c[0]===k)));
  const colRow=(k,i)=>{const nm=t(MRB_COLS.find(c=>c[0]===k)[1]);return`<div class="mrb-col" data-col="${k}"><button type="button" class="rpt-row-b" data-rep="cols:${k}" aria-pressed="true" aria-label="${esc(nm)}" data-on-click="${_on('_mrbTog','cols',k)}">${_artIcon('boxOn',15)}</button><input type="text" class="filter-select" maxlength="60" dir="auto" aria-label="${esc(t('mrbColLbl')+' · '+nm)}" value="${esc(_mrbLbl(k,o))}" data-on-change="${_on('_mrbRen',k,_P('value'))}">
    <button type="button" class="btn-sm btn-muted" aria-label="${esc(t('mrbUp'))}"${i?'':' disabled'} data-on-click="${_on('_mrbMove',k,-1)}">&uarr;</button><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('mrbDown'))}"${i<picked.length-1?'':' disabled'} data-on-click="${_on('_mrbMove',k,1)}">&darr;</button></div>`;};
  const bys=[...new Set((S._mrc||[]).map(x=>x.decided_by).filter(v=>v&&v!=='customer'))].sort();
  const adv=sel('fIt',t('mrcItem'),[all,...MRC_ITEMS.map(k=>[k,_mrcItemName(k)])])+sel('fCo',t('mrbColor'),[all,...MRC_COLORS.map(k=>[k,_mrbCo(k)])])
    +sel('fSz',t('mrbSize'),[all,...MRC_SIZES.map(z=>[z,z])])+sel('fTier',t('mrcTier'),[all,...K(MRC_TIER).map(k=>[k,t(MRC_TIER[k])])])
    +inp('fFrom',t('zvFrom'),'date')+inp('fTo',t('zvTo'),'date')+inp('fMin',t('mrbFMin'),'number',' min="0" inputmode="decimal"')+inp('fMax',t('mrbFMax'),'number',' min="0" inputmode="decimal"')
    +sel('fProof',t('mrbHasProof'),[['all',t('filterAll')],['yes',t('mrbProofYes')],['no',t('mrbProofNo')]])+sel('fBy',t('mrbDecBy'),[all,['customer',t('mrcByRider')],...bys.map(v=>[v,v])])
    +inp('fQ',t('mrcSearch'),'search');
  const keep=m.querySelector('.modal-box'),sc=keep?keep.scrollTop:0;
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_mrbBd',_EV,_EL)}">
    <div class="modal-box rpt-w640 mrb-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-mrb">
      <div class="modal-title" id="dlgt-mrb">${esc(t('mrbTitle'))}</div>
      ${_rbBar('merch',{get:()=>_mrbOpts(),set:v=>{S._mrbO=_mrbNorm(v);_mrbSave();_mrbPaint();},print:()=>_mrbPrint(),reopen:()=>_mrbPaint()})}
      <div class="rpt-lbl4">${esc(t('mrbLay'))}</div>
      <div class="rr-presets">${[['o','mrbLayO'],['l','mrbLayL'],['p','mrbLayP']].map(([v,l])=>btn(lay===v,_on('_mrbSet','lay',v),t(l),` data-mrb-lay="${v}"`)).join('')}</div>
      <div class="rpt-lbl4">${t('vrbStartFrom')}</div>
      <div class="rr-presets">${K(MRB_SETS).map(k=>btn(o.set===k,_on('_mrbUseSet',k),t(MRB_SETKEYS[k]),` data-mrb-set="${k}"`)).join('')}</div>
      <div class="rpt-lbl4">${esc(t('mrbColsPicked'))}</div>
      <div class="mrb-cols">${picked.map(colRow).join('')}</div>
      <div class="rpt-lbl4">${esc(t('mrbMore'))}</div>
      <div class="rpt-gridf2">${MRB_COLS.filter(c=>offer(c)&&!o.cols.includes(c[0])).map(c=>tog('cols',c[0],t(c[1]))).join('')}</div>
      <div class="rpt-lbl4">${t('repOptSections')}</div>
      <div class="rpt-gridf2">${MRB_SECS.map(k=>tog('secs',k,t(MRB_SECKEYS[k]))).join('')}</div>
      <div class="rpt-lbl6">${t('repOptFilters')}</div>
      <div class="rpt-lbl4">${esc(t('colStatus'))}</div><div class="rpt-gridf2">${K(MRC_ST).map(k=>tog('fSt',k,t(MRC_ST[k]))).join('')}</div>
      <div class="rpt-lbl4">${esc(t('mrcPickup'))}</div><div class="rpt-gridf2">${K(MRC_PK).map(k=>tog('fPk',k,t(MRC_PK[k]))).join('')}</div>
      ${_fAdv('mrb',adv,'rpt-gridf8',_fS(o,'fIt fCo fSz fTier fFrom fTo fMin fMax fProof fBy fQ'))}
      <div class="rpt-gridf8">${sel('sort',t('acrSortLabel'),MRB_SORTS.map(([v,k])=>[v,t(k)]))}${sel('group',t('vrbGroup'),MRB_GROUPS.map(([v,k])=>[v,t(k)]))}</div>
      <div class="rpt-gridf8">${inp('title',t('mrbTitleL'),'text',' maxlength="120" dir="auto"')}${inp('sub',t('mrbSubL'),'text',' maxlength="160" dir="auto"')}
        ${sel('orient',t('mrbOrient'),[['auto',t('mrbOrAuto')],['p',t('mrbOrP')],['l',t('mrbOrL')]])}</div>
      <button type="button" class="rpt-row-b" data-rep="sar" aria-pressed="${!!o.sar}" data-on-click="${_on('_mrbSet','sar')}">${_artIcon(o.sar?'boxOn':'boxOff',15)}<span>${esc(t('mrbSar'))}</span></button>
      <div id="mrb-count" class="rpt-count" role="status">${_mrbCountTxt()}</div>
      <div class="rpt-acts">
        <button class="btn-primary rpt-w100" data-on-click="${_on('_mrbPrint')}">${ICON_PRINT} ${t('expPdf')}</button>
        <div class="rpt-pair"><button class="btn-secondary rpt-flex1 mrb-xlsx" data-on-click="${_on('_mrbXlsx')}">${ICON_EXPORT} Excel</button><button class="btn-secondary rpt-flex1 mrb-csv" data-on-click="${_on('_mrbCsv')}">${ICON_EXPORT} CSV</button></div>
        <button class="btn-secondary rpt-w100 mrb-copy" data-on-click="${_on('_mrbCopy')}">${esc(t('mrbCopy'))}</button>
        <div class="rpt-pair"><button class="btn-secondary rpt-flex1" data-on-click="${_on('_mrbReset')}">${t('repOptReset')}</button><button class="btn-secondary rpt-flex1" data-on-click="${_on('_mrbClose')}">${t('closeBtn')}</button></div>
      </div>
    </div>
  </div>`;
  const nb=m.querySelector('.modal-box');if(nb&&sc)nb.scrollTop=sc;
}
