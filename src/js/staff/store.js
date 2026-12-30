// ── The Store and Payments sections (2026-11-10, migration 20261110150000) ───────────────────────────
// The user, 2026-11-10: online payments (Moyasar, taken on the website) and an online store, "and a staff side in the
// staff app". The website takes the money; here staff fulfil the orders (Preparing, Ready for pickup, Shipped with the
// courier and tracking number, Delivered or Collected), cancel one (the PIN; its stock and wallet part go back and what
// the card paid is owed as a refund), edit the products and their variants (admins), see every online payment and decide
// the refunds owed: to the card through the website's server, which alone holds Moyasar's secret key (PAY_WEB
// /api/pay/refund with the staff session's token, the PIN and the manager limit as every refund), into the account's
// wallet, or declined with a reason. Both sections are in the staff part `store`; the rail counts and the probe
// (_stoProbe) are in the core. Nothing is drawn until the RPC answers.
const STO_ST={pending:'stoStPending',paid:'stoStPaid',preparing:'stoStPreparing',ready:'stoStReady',shipped:'stoStShipped',out:'stoStOut',delivered:'stoStDelivered',cancelled:'stoStCancelled',refunded:'stoStRefunded'};
const STO_OPEN=['paid','preparing','ready','shipped','out'];
const STO_F={pickup:'stoFPickup',jeddah:'stoFJeddah',ksa:'stoFKsa',digital:'stoFDigital'};
const STO_FILTERS=[['open','stoFOpen'],['paid','stoStPaid'],['preparing','stoStPreparing'],['ready','stoStReady'],['shipped','stoStShipped'],['out','stoStOut'],['delivered','stoStDelivered'],['cancelled','stoStCancelled'],['pending','stoStPending'],['all','filterAll']];
// The store build (2026-11-15): every staffer with the Store sees the orders, the return requests, the back-in-stock
// requests and the gift cards; the products, the low stock, the reviews and the promo codes are the admins'.
const STO_VIEWS=['orders','quotes','returns','requests','claims','cards','products','stock','moves','suppliers','categories','collections','reviews','codes','reports','settings']; // quotes and warranty claims: 2026-11-18; the catalogue's views: 2026-11-19 (spm-s1, STO_CATALOG)
const STO_ADM=['products','stock','reviews','codes'];
// The views in four named groups, as People and Analytics have them (staff UI round ui30, item 12: 16 pills took five rows on a
// phone before the first order): the group's own views in a second row. Paths, STO_VIEWS and _stoView are as they were.
const STO_GROUPS=[['sell','stoGSell',['orders','quotes','returns','requests','claims','cards']],['catalog','stoGCatalog',['products','stock','moves','suppliers','categories','collections']],
  ['marketing','stoGMarketing',['reviews','codes']],['admin','stoGAdmin',['reports','settings']]];
const STO_VL={orders:'stoOrders',quotes:'stoQuotes',claims:'stoClaims',returns:'stoReturns',requests:'stoRequests',cards:'stoCards',products:'stoProducts',stock:'stoLowStock',reviews:'stoReviews',codes:'stoCodes',
  categories:'spcVCats',collections:'spcVColls',reports:'spcVReports',settings:'spcVSettings',moves:'stoVMoves',suppliers:'stoVSuppliers'};
const STO_CATS=['bikes','accessories','apparel','parts','nutrition','gift'];
const STO_CAT={bikes:'stoCatBikes',accessories:'stoCatAccessories',apparel:'stoCatApparel',parts:'stoCatParts',nutrition:'stoCatNutrition',gift:'stoCatGift'};
const PAY_VIEWS=['all','refunds','xp','settings'];
const PAY_KINDS=[['','filterAll'],['order','payKOrder'],['booking','payKBooking'],['locker','payKLocker'],['topup','payKTopup'],['workshop','payKWorkshop'],['xp','payKXp']];
const PAY_KIND={order:'payKOrder',booking:'payKBooking',locker:'payKLocker',topup:'payKTopup',workshop:'payKWorkshop',xp:'payKXp'}; // xp: a gift or a lesson pack (B6, 2026-11-18)
const PAY_ST={initiated:'payStInit',paid:'payStPaid',expired:'payStExpired',cancelled:'payStCancelled',refunded:'payStRefunded',partly_refunded:'payStPartRef'};
const PAY_RF_ST={due:'payRfDue',pending:'payRfPending',done:'payRfDone',failed:'payRfFailed',declined:'payRfDeclined'};
const PAY_DEST={card:'payToCard',wallet:'payToWallet',gift:'payToGift',none:'payDestNone'};
// The website's answers (the database's codes, passed on), in the desk's words.
const PAY_RF_ERR={PAY_TOO_MUCH:'payErrTooMuch',PAY_NOT_PAID:'payErrNotPaid',WALLET_NO_ACCOUNT:'payErrNoAcc',PAY_REFUND_STATE:'payErrState',XP_CODE_IN_USE:'payErrCodeInUse',PAY_AMOUNT:'payErrAmount',PAY_DEST:'payErrAmount',WALLET_SHORT:'cwErrShort',SIGNED_OUT:'paySignedOut',NETWORK:'errNoInternet'};
function _sto(){return S._sto||(S._sto={orders:null,old:[],edge:'',oEdge:'',pg:{},pend:null,err:false,perr:false,gone:false,at:0,pat:0,busy:false,pbusy:false,f:'open',q:'',prods:null,vars:null,prErr:false,prAt:0,prBusy:false,L:{},keys:null,kAt:0,kBusy:false,cats:null,bulk:null});}
function _stoMissing(e){const c=String((e&&e.code)||''),m=String((e&&e.message)||'');return _rpcAbsent(e)||c==='PGRST205'||c==='42P01'||(/store_|payment/.test(m)&&/does not exist|schema cache/.test(m));}
// A field of a dialog just drawn, a moment later - unless the staffer is already in one of its fields (a caret pulled away
// mid-word sends the next keys to the wrong box, as the catalogue learned: _catFocusLater).
function _stoFocusLater(host,id){setTimeout(()=>{const h=document.getElementById(host),a=document.activeElement;if(h&&a&&a!==document.body&&h.contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return;const i=document.getElementById(id);if(i)try{i.focus();}catch(_){}},60);}
function _stoNo(o){return'MM-'+(o&&o.no);}
function _stoWhen(at){if(!at)return'';const d=_ksaDay(at);return d&&d!=='Invalid Date'?shortDate(d)+' · '+_ksaHm(at):'';}
function _stoStTxt(o){return t(o&&o.status==='delivered'&&o.fulfil==='pickup'?'stoStCollected':STO_ST[o&&o.status]||'stoStPending');}
function _stoSay(e){
  const m=String((e&&e.message)||'');
  if(/^STORE_STATUS/.test(m))return t('stoErrStatus');
  if(/^STORE_STOCK/.test(m))return t('stoErrStock');
  if(/^NOT_FOUND/.test(m))return t('stoErrGone');
  const k=Object.keys(STO_ERR).find(c=>m.indexOf(c)===0);if(k)return t(STO_ERR[k]);
  return(e&&e.said)||_rpcSay(e);
}
// The store build's refusals (CONTRACTS.md section 6), in the desk's words.
const STO_ERR={STORE_AFTER_STATE:'stoErrStatus',STORE_AFTER_PHOTOS:'stoErrPhotos',STORE_AFTER_TEXT:'stoErrText',STORE_QUOTE_ITEMS:'stoErrQItems',STORE_QUOTE_FULFIL:'stoErrQWay',STORE_QUOTE_USED:'stoErrQUsed',STORE_NAME:'stoErrQName',STORE_PHONE:'stoErrQPhone',STORE_LICENCE:'stoErrLicence',STORE_KIND:'stoErrKind',STORE_BUNDLE:'stoErrBundle',STORE_RETURN_STATE:'stoErrRetState',STORE_GIFT_AMOUNT:'stoErrGcAmt',STORE_GIFT_STATE:'stoErrGcState',STORE_GIFT_DATE:'stoErrGcDate',PAY_TOO_MUCH:'payErrTooMuch'};
// What can still be refunded of a payment: its amount less what the card got back (refunded), what is on its way to the
// card (pending) and what went into the wallet - the database's own sum (staff_pay_refund_begin).
function _payRoom(p,refunds){
  if(!p)return 0;
  const held=(refunds||[]).filter(r=>(r.status==='pending'&&r.dest==='card')||(r.status==='done'&&r.dest==='wallet')).reduce((a,r)=>a+(Number(r.amount)||0),0);
  return Math.max(0,Math.round(((Number(p.amount)||0)-(Number(p.refunded)||0)-held)*100)/100);
}
// A refund owed, as much of it as can still go back: a cancel's figure leaves out what the wallet and the card already got, so it
// was owed in full and the refund it opened with was refused (PAY_TOO_MUCH) until staff typed less (bug hunt 2026-11-10).
function _payOwed(due,p,refunds){const a=Number(due&&due.amount)||0;return p?Math.min(a,_payRoom(p,refunds)):a;}
function _payStTxt(s){return t(PAY_ST[s]||'payStInit');}
function _payImgSrc(u,w){u=String(u||'');return /^\/media\//.test(u)?PAY_WEB+u+(w?'?w='+w:''):u;}

// ── Orders ──
async function _stoLoad(force){
  const O=_sto();if(!sb||O.busy||(!force&&O.at&&Date.now()-O.at<3e4))return;
  O.busy=true;O.at=Date.now();
  // the 500 newest, and beside them every order still open however old (paid, preparing, ready, shipped): an open order older
  // than the 500 newest left the Open list and the number to prepare, and was never sent (bug hunt 2026-11-18, app16-2)
  // the second read only once the first is full (full review 2026-12-22: under 500 orders it fetched every open one twice, each 30 s)
  let r,ro;try{r=await sb.rpc('staff_store_orders',{p_status:null,p_limit:500});if(!r.error&&Array.isArray(r.data)&&r.data.length>=500)ro=await sb.rpc('staff_store_orders',{p_status:'open',p_limit:500});}catch(e){if(r&&!r.error)ro={error:e};else r={error:e};}
  O.busy=false;
  if(r.error){O.err=true;O.gone=_stoMissing(r.error);}
  else{
    const L=Array.isArray(r.data)?r.data:[],have=new Set(L.map(o=>o.id)),R=ro&&!ro.error&&Array.isArray(ro.data)?ro.data:null,old=R?R.filter(o=>o&&!have.has(o.id)):[];
    // where this copy ends, when it is cut: the older ones are read by the page (_stoOlder) and kept in O.old over a new read,
    // with the ones this read pushed out; one that was still open and is not in the open read any more has changed: read again
    const last=(A,n)=>A&&A.length>=n&&A[n-1]?String(A[n-1].created_at||''):'',was=(O.orders||[]).concat(O.old||[]),sh=S._stoSheet&&S._stoSheet.id;
    O.edge=last(L,500);O.oEdge=R?last(R,500):O.edge;O.orders=L.concat(old);O.orders.forEach(o=>o&&have.add(o.id));
    const stale=o=>!!R&&!O.oEdge&&STO_OPEN.includes(o.status),out=was.filter(o=>o&&!have.has(o.id));
    O.old=out.filter(o=>o.id===sh||(O.edge&&!stale(o)));if(!O.edge||out.some(stale))O.pg={};
    O.err=false;O.gone=false;S._stoWaitN=O.orders.filter(o=>o.status==='paid').length;_stoTabLabelSync();
    if(S._stoSheet)_stoFresh(S._stoSheet.id);
  }
  _stoRepaint();
  const id=S._stoOpenAfter;if(id&&_stoOrder(id)){S._stoOpenAfter=null;_stoOpen(id);}else if(id&&!r.error&&O.edge)_stoOne(id);
}
// ── The orders past the 500 newest (full review 2026-12-25, app26-6): staff_store_orders_page, by the list's status, way and
// search, asked for only where the copy above is cut. A database without it: the 500 newest, as before.
function _stoEdge(O){return O.pgGone||O.f==='pending'?'':O.f==='open'||STO_OPEN.includes(O.f)?O.oEdge:O.edge;}
function _stoPg(){
  const O=_sto(),e=_stoEdge(O);if(!e)return null;
  const p={status:O.f,fulfil:O.ff||null,q:_sxT(O.q).join(' ')||null},k=JSON.stringify(p);
  return O.pg[k]||(O.pg[k]={p,at:e,total:null,busy:false,err:false,end:false});
}
function _stoListPaint(){const h=document.getElementById('sto-list');if(h&&S.view==='staff'&&S.staffTab==='store')h.innerHTML=_stoListHtml();}
// The next page that brings something new; false when a read failed.
async function _stoOlder(){
  const O=_sto(),P=_stoPg();if(!sb||!P||P.end)return true;
  return P.busy?P.run:P.run=_stoOlderRun(O,P);
}
async function _stoOlderRun(O,P){
  P.busy=true;P.err=false;_stoListPaint();
  const n=200;
  for(;;){
    const was=new Set(O.old);let r;try{r=await sb.rpc('staff_store_orders_page',{p:{...P.p,before:P.at,limit:n}});}catch(e){r={error:e};}
    const d=r&&!r.error?r.data:null,L=d&&Array.isArray(d.items)?d.items:null;
    if(!L){if(r&&r.error&&_rpcAbsent(r.error))O.pgGone=true;else P.err=true;break;}
    const have=new Set((O.orders||[]).concat(O.old).map(o=>o.id)),add=L.filter(o=>o&&!have.has(o.id)),at=L.length?String(L[L.length-1].created_at||''):'';
    const by=new Map(L.map(o=>[o&&o.id,o]));O.old=O.old.map(o=>was.has(o)&&by.get(o.id)||o).concat(add); // a row held takes the newer copy, but not over one written during the read
    P.total=Number(d.total)||0;
    if(L.length<n||!at||at===P.at){P.end=true;break;}
    P.at=at;if(add.length)break;
  }
  P.busy=false;if(O===S._sto)_stoListPaint();
  return !P.err;
}
// For the file: every older order of the list's status and way, read anew each time (the first file's copies were hours old in the
// second one). One held that the server no longer has under that status has moved on, and is let go. False when a read failed.
async function _stoOlderAll(O){
  for(;;){
    const f=O.f,ff=O.ff||'',was=new Set(O.old),got=new Map();let at=_stoEdge(O);if(!at)return true;
    for(;;){
      let r;try{r=await sb.rpc('staff_store_orders_page',{p:{status:f,fulfil:ff||null,q:null,before:at,limit:500}});}catch(e){r={error:e};}
      const L=r&&!r.error&&r.data&&Array.isArray(r.data.items)?r.data.items:null;
      if(!L){if(r&&r.error&&_rpcAbsent(r.error)){O.pgGone=true;return true;}return false;}
      L.forEach(o=>o&&got.set(o.id,o));
      const nx=L.length?String(L[L.length-1].created_at||''):'';if(L.length<500||!nx||nx===at)break;
      at=nx;
    }
    if(O===S._sto&&(O.f!==f||(O.ff||'')!==ff))continue; // another filter meanwhile: the file is the list on the screen
    const sh=S._stoSheet&&S._stoSheet.id,keep=O.old.filter(o=>!was.has(o)||(!got.has(o.id)&&(o.id===sh||o.status==='pending'||!_stoFits(o,f,ff)))),have=new Set((O.orders||[]).concat(keep).map(o=>o.id));
    O.old=keep.concat([...got.values()].filter(o=>!have.has(o.id)));O.pg={};
    const P=O===S._sto?_stoPg():null;if(P){P.end=true;P.total=got.size;_stoListPaint();}
    return true;
  }
}
// A filter or a search that reaches past the copy asks for its first page a moment after the last key.
let _stoPgT=null;
function _stoPgKick(P){if(P&&P.total==null&&!P.busy&&!P.err){clearTimeout(_stoPgT);_stoPgT=setTimeout(()=>{if(S.view==='staff'&&S.staffTab==='store'&&_stoPg()===P&&P.total==null)_stoOlder();},300);}}
// One order the list does not hold (a payment's or a return's, older than the 500 newest), read to open it.
async function _stoOne(id){
  const O=_sto();let r;try{r=await sb.rpc('staff_store_orders_page',{p:{id}});}catch(e){r={error:e};}
  const o=r&&!r.error&&r.data&&Array.isArray(r.data.items)?r.data.items[0]:null;
  if(S._stoOpenAfter!==id||O!==S._sto)return;
  S._stoOpenAfter=null;if(!o){if(r&&r.error&&!_rpcAbsent(r.error))toast(t('errConnection'),'error');return;}
  if(!_stoOrder(id))O.old.push(o);
  if(S.view==='staff'&&S.staffTab==='store')_stoOpen(id);
}
// The lists' read carries an order past the 500 newest over as it was: its sheet reads it again by its id, as it opens and after
// each such read (a refund, a step another desk took). An answer older than a write to that order is dropped (_stoPut).
async function _stoFresh(id){
  const O=_sto();if(!sb||O.pgGone||!O.old.some(o=>o.id===id))return;
  const F=O.fr||(O.fr={}),n=F[id]=(F[id]||0)+1;
  let r;try{r=await sb.rpc('staff_store_orders_page',{p:{id}});}catch(e){return;}
  if(r&&r.error&&_rpcAbsent(r.error))O.pgGone=true;
  const o=r&&!r.error&&r.data&&Array.isArray(r.data.items)?r.data.items[0]:null;
  if(o&&O===S._sto&&F[id]===n)_stoPut(o);
}
async function _stoPendLoad(force){
  const O=_sto();if(!sb||O.pbusy||(!force&&O.pat&&Date.now()-O.pat<3e4))return;
  O.pbusy=true;O.pat=Date.now();
  let r;try{r=await sb.rpc('staff_store_orders',{p_status:'pending',p_limit:200});}catch(e){r={error:e};}
  O.pbusy=false;
  if(r.error)O.perr=true;else{O.perr=false;O.pend=Array.isArray(r.data)?r.data:[];}
  _stoRepaint();
}
function _stoRepaint(){if(S.view!=='staff')return;if(S.staffTab==='store')renderStore();if(S._stoSheet)_stoSheetDraw();}
function _stoOrder(id){const O=_sto();return(O.orders||[]).find(o=>o.id===id)||(O.pend||[]).find(o=>o.id===id)||(O.old||[]).find(o=>o.id===id)||null;}
// An order the server answered with (every staff_store_order_* answers the whole order): laid over the list.
function _stoPut(o){
  if(!o||!o.id)return;
  const O=_sto(),swap=l=>(l||[]).map(x=>x.id===o.id?o:x);if(O.fr&&O.fr[o.id])O.fr[o.id]++;
  const old=(O.old||[]).some(x=>x.id===o.id);O.old=swap(O.old);
  if(O.orders)O.orders=O.orders.some(x=>x.id===o.id)?swap(O.orders):o.status!=='pending'&&!old?[o,...O.orders]:O.orders;
  if(O.pend)O.pend=o.status==='pending'?swap(O.pend):O.pend.filter(x=>x.id!==o.id);
  if(O.orders)S._stoWaitN=O.orders.filter(x=>x.status==='paid').length;
  _stoTabLabelSync();_stoRepaint();
}
function renderStore(){
  const el=document.getElementById('tab-store');if(!el)return;
  const O=_sto(),adm=isAdmin(),v=_spcView(),full=S._storeMode!=='catalog'; // the view as the database's mode and the account allow (spm-s1)
  _stoKeysLoad();if(full){_stoLLoad('returns');_stoLLoad('requests');} // the pills' numbers; a catalogue-only database has no orders
  if(full)_stoAqTick(); // "I'm here" and the warranty claims (2026-11-18)
  if(v==='orders'){_stoLoad();if(O.f==='pending')_stoPendLoad();}else if(!['products','stock','returns','requests'].includes(v))_stoLLoad(v);
  if(v==='returns')_stoLoad(); // a request's refund is worked out from its order (_stoRtAmt: its discount, what it cost)
  // the low-stock pill's number and the names the lists show: on the other views an admin's copy is good for five minutes
  // (full review 2026-12-22: the whole catalogue, every column, was read again each minute on Orders for one number)
  if(v==='products'||v==='stock'||(adm&&(!O.prods||Date.now()-(O.prAt||0)>=3e5)))_stoProdLoad();
  if(v==='products'||v==='stock')_stoRateLoad(); // days of stock left (ui30)
  const a=document.activeElement,fid=a&&a.id&&el.contains(a)?a.id:'',sel=fid&&typeof a.selectionStart==='number'?[a.selectionStart,a.selectionEnd]:null;
  const low=adm&&O.prods?_stoLow().length:0,openN=k=>{const L=_stoL(k);return(L.rows||[]).filter(r=>r.status==='open').length;};
  const A=_stoA(),n={stock:low,returns:openN('returns'),requests:openN('requests'),claims:(A.cl||[]).length};
  const shown=k=>(adm||!STO_ADM.includes(k))&&_spcShown(k)&&!(k==='claims'&&A.gone)&&!(k==='quotes'&&_stoL('quotes').gone&&v!=='quotes');
  const tab=k=>`<button type="button" class="filter-pill${v===k?' active':''}" aria-pressed="${v===k}" data-on-click="${_on("_stoView",k)}">${esc(t(STO_VL[k]))}${n[k]?` <span class="tab-badge">${n[k]}</span>`:''}</button>`;
  const ro=_roNow()||!_editOk('store'),hb=(fn,l,cls)=>ro?'':`<button type="button" class="${cls||'btn-primary'} btn-sm" data-on-click="${_on(fn,'')}">${esc(t(l))}</button>`;
  // Products: New product and one More menu (Resize photos, Bulk edit, Import, Export), not five buttons (ui30, item 23)
  const head=v==='products'?(O.fill?`<span class="sto-muted" role="status">${esc(t('stoUploading'))}</span>`:'')+hb('_stoPeOpen','stoNewProduct')+(ro?'':_stoProdMore()):v==='codes'?hb('_stoCodeOpen','stoCodeNew'):v==='cards'?hb('_stoGcIssueOpen','stoGcIssue'):v==='quotes'?hb('_stoQeOpen','stoQeNew'):_spcHead(v);
  const body={quotes:()=>_stoLFrame('quotes','stoQtSearch'),claims:_stoClHtml,products:_stoProdsHtml,stock:_stoLowHtml,returns:_stoRetHtml,requests:_stoReqHtml,reviews:_stoRevHtml,codes:_stoCodeHtml,cards:_stoGcHtml,..._spcBodies()}[v]||_stoOrdersHtml;
  const G=S._stoNav=STO_GROUPS.map(([g,l,vs])=>[g,l,vs.filter(shown)]).filter(x=>x[2].length),grp=G.find(x=>x[2].includes(v))||G[0]; // S._stoNav: what the nav offers (specs read it)
  const gtab=([g,l,vs])=>{const on=grp&&grp[0]===g,c=vs.reduce((a,k)=>a+(Number(n[k])||0),0);return`<button type="button" class="filter-pill${on?' active':''}" aria-pressed="${!!on}" data-sto-grp="${g}" data-on-click="${_on("_stoView",vs[0])}">${esc(t(l))}${c?` <span class="tab-badge">${c}</span>`:''}</button>`;};
  el.innerHTML=`${_secHead(esc(t('tabStore')),'',head?`<div class="sto-head-acts">${head}</div>`:'','sto-head')}
    <div class="filter-bar sto-views"><div class="filter-row sec-tabs cmy-nav sto-grp">${_srchPhone()?G.map(x=>x[2].map(tab).join('')).join(''):G.map(gtab).join('')}${_secFoldPills('store')}</div>${grp&&grp[2].length>1&&!_srchPhone()?`<div class="filter-row sec-tabs cmy-nav sto-sub">${grp[2].map(tab).join('')}</div>`:''}</div>
    <div class="form-section ws-mt0">${body()}</div>`;
  const k=fid&&document.getElementById(fid);
  if(k){try{k.focus({preventScroll:true});if(sel!=null&&k.setSelectionRange)k.setSelectionRange(sel[0],sel[1]);}catch(_){}}
  _spcAfter(el,v);
}
function _stoView(k){S.stoView=STO_VIEWS.includes(k)?k:'orders';_pushNav();renderStore();}
// The Products header's More menu (ui30, item 23); Bulk edit says when it is on.
function _stoProdMore(){
  const O=_sto(),adm=isAdmin();
  return _rowMenu('sto:prodmore',[!O.fill?{label:esc(t('stoFillBtn')),act:()=>_stoImgFill()}:null,{label:esc(t(O.bulk?'stoBulkOff':'stoBulkQ')),act:()=>_stoBulkOn()},
    adm&&_spcHas('_stoImportOpen')?{label:esc(t('stoImport')),act:()=>_stoImportOpen()}:null,adm&&_spcHas('_stoExportOpen')?{label:esc(t('stoExport')),act:()=>_stoExportOpen()}:null],t('stoProducts'),t('stoProducts'));
}
function _stoF(k){const O=_sto();O.f=k;O.n=STO_PAGE;renderStore();}
function _stoFf(k){const O=_sto();O.ff=_own(STO_F,k)?k:'';O.n=STO_PAGE;renderStore();}
function _stoQ(v){const O=_sto();O.q=String(v||'');O.n=STO_PAGE;const h=document.getElementById('sto-list');if(h)h.innerHTML=_stoListHtml();}
// The list draws 100 at a time with "N of M" and Show more (ui30, item 17), not a silent cut at 300.
const STO_PAGE=100;
function _stoMore(){const O=_sto(),n=_stoShown().length;O.n=Math.min(O.n||STO_PAGE,Math.max(n,STO_PAGE))+STO_PAGE;if(n<O.n)_stoOlder().then(ok=>{if(!ok)toast(t('errConnection'),'error');});const h=document.getElementById('sto-list');if(h)h.innerHTML=_stoListHtml();else renderStore();}
// The file holds every order the filters name, the ones past the 500 newest too: read to the end first, and no file when that failed.
async function _stoCsv(){
  const O=_sto();if(O.csv)return;
  O.csv=true;
  try{if(!(await _stoOlderAll(O))){toast(t('errConnection'),'error');return;}}finally{O.csv=false;}
  if(O!==S._sto)return;
  const L=_stoShown();if(!L.length){toast(t('stoNone'),'warning');return;}
  _downloadCsv('store_orders.csv',[[t('stoOrderCol'),t('colDate'),t('nameLabel'),t('phoneNum'),t('emailAddr'),t('colStatus'),t('stoFulfilCol'),t('stoItems'),t('stoTotal')],
    ...L.map(o=>[_stoNo(o),fmtStamp(o.created_at),o.name||'',o.phone?'+'+o.phone:'',o.email||'',_stoStTxt(o),t(STO_F[o.fulfil]||'stoFPickup'),(o.items||[]).reduce((n,i)=>n+(Number(i.qty)||0),0),Number(o.total)||0])],t('tabStore'));
}
// A customer's name opens their account window when the order is theirs (ui30); a guest's stays text.
function _stoWho(o,cls){return o&&o.customer_id?`<button type="button" class="sto-who${cls?' '+cls:''}" dir="auto" data-on-click="${_on('_stoAcct',String(o.customer_id))}">${esc(o.name||'—')}</button>`:`<b dir="auto">${esc((o&&o.name)||'')}</b>`;}
function _on_stoWho(event){event.stopPropagation();}
function _stoAcct(cid){if(S._stoSheet)_stoClose();openAccountHistory(String(cid));}
function _stoHay(o){const ph=String(o.phone||''),d=ph.replace(/\D/g,'');return[_stoNo(o),String(o.no),o.name,o.email,ph,d.length>3?'0'+d.slice(3):''].filter(Boolean).join(' ').toLowerCase();}
function _stoFits(o,f,ff){return(f==='all'||f==='pending'||(f==='open'?STO_OPEN.includes(o.status):f==='cancelled'?(o.status==='cancelled'||o.status==='refunded'):o.status===f))&&(!ff||o.fulfil===ff);}
// The list: open orders first (to prepare, preparing, ready, shipped), the rest newest first.
function _stoShown(){
  const O=_sto(),f=O.f,ws=O.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const src=f==='pending'?(O.pend||[]):(O.orders||[]).concat((O.old||[]).filter(o=>o.status!=='pending'));
  const L=src.filter(o=>_stoFits(o,f,O.ff)&&(!ws.length||(h=>_sxHit(h,ws))(_stoHay(o))));
  const rank=o=>{const i=STO_OPEN.indexOf(o.status);return i<0?9:i;};
  return L.slice().sort((x,y)=>rank(x)-rank(y)||String(y.created_at||'').localeCompare(String(x.created_at||'')));
}
function _stoOrdersHtml(){
  const O=_sto();
  if(O.gone)return _emptyState(esc(t('stoNoDb')));
  const pend=O.f==='pending',rows=pend?O.pend:O.orders,err=pend?O.perr:O.err;
  const toPrep=(O.orders||[]).filter(o=>o.status==='paid').length;
  // Open, To prepare and All stay pills; every other status and the way it goes are behind Filters (ui30, item 12)
  const pill=([k,l])=>`<button type="button" class="filter-pill${O.f===k?' active':''}" aria-pressed="${O.f===k}" data-on-click="${_on("_stoF",k)}">${esc(t(l))}${k==='paid'&&toPrep?` <span class="tab-badge">${toPrep}</span>`:''}</button>`;
  const opt=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
  const main=_fField(esc(t('colStatus')),`<select id="sto-f-st" aria-label="${esc(t('colStatus'))}" data-on-change="${_on("_stoF",_P("value"))}">${STO_FILTERS.map(([k,l])=>opt(k,t(l),O.f===k)).join('')}</select>`)
    +_fField(esc(t('stoFulfilCol')),`<select id="sto-f-way" aria-label="${esc(t('stoFulfilCol'))}" data-on-change="${_on("_stoFf",_P("value"))}">${opt('',t('filterAll'),!O.ff)}${Object.keys(STO_F).map(k=>opt(k,t(STO_F[k]),O.ff===k)).join('')}</select>`);
  const spec=[{key:'f',kind:'select',isOn:()=>!['open','paid','all'].includes(_sto().f),clear:()=>{_sto().f='open';}},..._fS(()=>_sto(),'ff')];
  const head=`<div class="filter-bar">${listToolbar({key:'stoo',q:{v:O.q,fn:_on("_stoQ",_P("value")),ph:t('stoSearch'),id:'sto-q'},
    pills:`<span class="sto-pills">${STO_FILTERS.filter(([k])=>k==='open'||k==='paid'||k==='all').map(pill).join('')}</span>`,f:[main,'',spec],views:'store',csv:rows&&rows.length?_on('_stoCsv'):''})}</div>`;
  if(!rows)return _stoArrHtml()+head+(err?_loadErr(esc(t('errConnection')),pend?_on("_stoPendLoad",true):_on("_stoLoad",true)):skeletonList());
  return _stoArrHtml()+head+`<div id="sto-list">${_stoListHtml()}</div>`;
}
function _stoListHtml(){
  const O=_sto(),L=_stoShown(),N=O.n||STO_PAGE,P=_stoPg();_stoPgKick(P);
  const left=!!P&&!P.end,wait=left&&!P.err&&(P.busy||P.total==null),T=left&&!P.p.q?Math.max(L.length,P.total||0):L.length; // T: how many there are, the ones not read yet too
  if(!L.length&&!(left&&!wait&&!P.err))return wait?skeletonList():left?_loadErr(esc(t('errConnection')),_on('_stoMore')):_emptyState(esc(t(O.q.trim()||O.ff?'stoNoMatch':'stoNone')));
  return`<div class="sto-list">${L.slice(0,N).map(o=>{const n=(o.items||[]).reduce((a,i)=>a+(Number(i.qty)||0),0);return`<div class="sto-orow"><button type="button" class="sto-row sto-st-${esc(o.status)}" data-on-click="${_on("_stoOpen",o.id)}">
    <span class="sto-r-no"><b><bdi dir="ltr">${esc(_stoNo(o))}</bdi></b><span class="sto-muted">${esc(_stoWhen(o.created_at))}</span></span>
    <span class="sto-r-who"><b dir="auto">${esc(o.name||'')}</b><span class="sto-muted"><bdi dir="ltr">${esc(o.phone?fmtPhone('+'+o.phone):'')}</bdi></span></span>
    <span class="sto-r-what">${esc(_tn('stoItemsN',n))}<span class="sto-muted">${esc(t(STO_F[o.fulfil]||'stoFPickup')+(o.handover&&o.handover.day?' · '+_stoHoTxt(o.handover):''))}</span></span>
    <span class="sto-r-amt">${_money(o.total)}</span>
    ${_pill(_stTone('sto-p-'+esc(o.status)),esc(_stoStTxt(o)),'sto-pill sto-p-'+esc(o.status))}
  </button>${o.customer_id?`<button type="button" class="btn-sm btn-muted sto-acct" aria-label="${esc(t('stoOpenAcct').replace('{0}',o.name||''))}" title="${esc(t('stoOpenAcct').replace('{0}',o.name||''))}" data-on-click="${_on('_stoAcct',String(o.customer_id))}">${_artIcon('person',14)}</button>`:''}</div>`;}).join('')}</div>`
    +`<div class="am-meta sto-count">${esc(t('lsNofM').replace('{0}',Math.min(N,L.length)).replace('{1}',T))}${L.length>N||left?` · <button type="button" class="btn-sm btn-secondary sto-more" data-on-click="${_on('_stoMore')}"${L.length<=N&&wait?' disabled':''}>${esc(t('amShowMore').replace('{0}',Math.min(STO_PAGE,Math.max(T,L.length+(left?STO_PAGE:0))-Math.min(N,L.length))))}</button>`:''}</div>`;
}

// ── An order's sheet ──
function _stoOpen(id){S._stoSheet={id,mode:'',busy:false,courier:'',track:'',why:'',note:null,err:'',ret:document.activeElement};_stoSheetDraw();_stoAfLoad(id);_stoFresh(id);}
function _stoClose(){const P=S._stoSheet;_stoBDrop(P);S._stoSheet=null;_stoSheetDraw();if(P&&P.ret&&P.ret.focus)try{P.ret.focus();}catch(_){}}
function _on__stoBg(event,el){if(event.target===el)_stoClose();}
function _stoKv(l,v){return`<div class="sto-kv"><span>${esc(l)}</span><b>${v}</b></div>`;}
// Who a refund is by: one made at the provider itself (pay_refund_seen, 20261226020000) says where, in words.
function _stoByTxt(b){return b==='Moyasar dashboard'?t('stoByMoyasar'):b==='Tabby dashboard'?t('stoByTabby'):b;}
function _stoSheetDraw(){
  const P=S._stoSheet;let m=document.getElementById('sto-modal');
  if(!P){if(m){m.style.display='none';m.innerHTML='';}return;}
  if(!m){m=document.createElement('div');m.id='sto-modal';document.body.appendChild(m);}
  const o=_stoOrder(P.id);
  if(!o){S._stoSheet=null;m.style.display='none';m.innerHTML='';return;}
  const p=o.payment||null,rfs=o.refunds||[],A=o.address||{},pick=o.fulfil==='pickup',dig=o.fulfil==='digital',dlv=o.fulfil==='jeddah'||o.fulfil==='ksa',adm=isAdmin(),r2=n=>Math.round(n*100)/100;
  const due=rfs.find(r=>r.status==='due'||r.status==='failed'),room=_payRoom(p,rfs);
  // what Void cards and refund would void and refund now (staff copy, _store_gift_refund_plan); null: no gift cards
  const gr=o.gift_refund&&typeof o.gift_refund==='object'?o.gift_refund:null;
  if(P.mode==='gcref'&&!(gr&&Number(gr.cards)>0))P.mode=''; // nothing left to void (another desk did it meanwhile)
  const items=(o.items||[]).map(i=>`<div class="sto-it">${i.image?`<img class="sto-it-img" src="${esc(_payImgSrc(i.image,640))}" alt="" loading="lazy">`:''}<div class="sto-it-n"><b>${esc(i.name||'')}</b>${i.variant?`<span class="sto-muted">${esc(i.variant)}</span>`:''}${i.gift_card?`<span class="sto-muted">${esc(t('stoCatGift'))}</span>`:''}</div>
    <div class="sto-it-q"><bdi dir="ltr">${Number(i.qty)||0} × ${_money(i.unit_price,_NOISO)}</bdi></div><div class="sto-it-t">${_money((Number(i.qty)||0)*(Number(i.unit_price)||0))}</div></div>`).join('');
  // what the card paid: the total less the gift card's part and the wallet's (the store build: a bundle or a code takes
  // its discount off the subtotal before the delivery fee)
  const gp=Number(o.gift_paid)||0,wp=Number(o.wallet_paid)||0,card=Math.max(0,r2((Number(o.total)||0)-gp-wp));
  const less=x=>`<bdi dir="ltr">−${_money(x,_NOISO)}</bdi>`;
  const disc=(Array.isArray(o.discounts)?o.discounts:[]).filter(d=>Number(d&&d.amount)>0).map(d=>_stoKv(d.kind==='promo'?t('stoDiscCode').replace('{0}',d.ref||''):t('stoDiscBundle'),less(d.amount))).join('')
    ||(Number(o.discount)>0?_stoKv(t('stoDiscount'),less(o.discount)):'');
  const sums=_stoKv(t('stoSubtotal'),_money(o.subtotal))+disc+_stoKv(t('stoDelivery'),_money(o.delivery_fee))
    +`<div class="sto-kv sto-kv-tot"><span>${esc(t('stoTotal'))}</span><b>${_money(o.total)}</b></div><div class="sto-muted">${esc(t('stoVatIncl').replace('{0}',_money(o.vat,_NOISO)))}</div>`
    +(gp>0?_stoKv(t('stoFromGift'),_money(gp)):'')+(wp>0?_stoKv(t('stoFromWallet'),_money(wp)):'')+(gp>0||wp>0?_stoKv(t('stoByCard'),_money(card)):'');
  const pay=p?_stoKv(t('payMethod'),esc(_payCardTxt(p)||'—'))+_stoKv(t('colStatus'),esc(_payStTxt(p.status)))
    +(p.receipt_no!=null?_stoKv(t('payReceiptNo'),`<bdi dir="ltr">${esc(String(p.receipt_no))}</bdi>`):'')
    +(p.paid_at?_stoKv(t('payPaidAt'),esc(_stoWhen(p.paid_at))):'')
    +(Number(p.refunded)>0?_stoKv(t('payRefundedCol'),_money(p.refunded)):''):`<div class="sto-muted">${esc(t(Number(o.wallet_paid)>0?'stoWalletOnly':'stoNoPayment'))}</div>`;
  const ph=String(o.phone||'');
  // The name opens the account (when the order is one); the phone and WhatsApp are the desk's own buttons, joined only when
  // there (ui30, item 9: a stray dot stood alone, and the links were the browser's blue)
  const contact=`<div class="sto-contact">${_stoWho(o)}${ph?`<span class="sto-c-ph"><bdi dir="ltr">${esc(fmtPhone('+'+ph))}</bdi></span>
    <span class="sto-c-acts"><a class="btn-sm btn-secondary" href="tel:+${esc(ph)}">${_artIcon('phone',13)} ${esc(t('callLabel'))}</a><a class="btn-sm btn-secondary" href="https://wa.me/${esc(_waDigits(ph))}" target="_blank" rel="noopener noreferrer">${_artIcon('whatsapp',13)} WhatsApp</a></span>`:''}
    ${o.email?`<span class="sto-c-mail"><bdi dir="ltr">${esc(o.email)}</bdi></span>`:''}</div>`;
  const addr=pick?`<div class="sto-muted">${esc(t('stoPickupAt'))}</div>`:`<div class="sto-addr">${[[A.building,A.street].filter(Boolean).join(' '),A.district,[A.city,A.postal].filter(Boolean).join(' '),A.extra?t('stoAddrExtra').replace('{0}',A.extra):''].filter(Boolean).map(x=>`<div>${esc(x)}</div>`).join('')}
    ${A.short?`<div class="sto-short">${esc(t('stoShortAddr'))}: <b><bdi dir="ltr">${esc(A.short)}</bdi></b></div>`:''}${A.notes?`<div class="sto-muted">${esc(A.notes)}</div>`:''}</div>`;
  const addrHas=[A.building,A.street,A.district,A.city,A.postal,A.extra,A.short,A.notes].some(x=>x!=null&&String(x).trim()),wayMore=dig?'':_stoWayMore(o,_editOk('store'));
  const ship=(o.slot&&o.slot.day?_stoKv(t('stoSlot'),esc(_stoSlotTxt(o.slot))):'')
    +(o.courier||o.tracking_no?_stoKv(t('stoCourier'),esc(o.courier||'—'))+(o.tracking_no?_stoKv(t('stoTracking'),`<bdi dir="ltr">${esc(o.tracking_no)}</bdi>`):''):'');
  const evs=(o.events||[]).map(e=>`<li><span class="sto-muted">${esc(_stoWhen(e.at))}</span> <b>${esc(STO_ST[e.status]?t(STO_ST[e.status]):e.status==='refund'?t('payRefundEv'):e.status==='gift_void'?t('stoGcVoidEv'):String(e.status||''))}</b>${e.note?' · '+esc(e.note):''}${e.by?` <span class="sto-muted">· ${esc(_stoByTxt(e.by))}</span>`:''}</li>`).join('');
  const rfl=rfs.map(r=>`<li>${_money(r.amount)} · ${esc(t(PAY_DEST[r.dest]||'payRfDue'))} · <b>${esc(t(PAY_RF_ST[r.status]||'payRfDue'))}</b> <span class="sto-muted">${esc(_stoWhen(r.at))}</span></li>`).join('');
  const cns=(Array.isArray(o.credit_notes)?o.credit_notes:[]).map(c=>`<li><b><bdi dir="ltr">${esc(c.number)}</bdi></b> · ${_money(c.amount)} · ${esc(t('stoVatIncl').replace('{0}',_money(c.vat,_NOISO)))} <span class="sto-muted">${esc(_stoWhen(c.at))}</span></li>`).join('');
  const note=P.note!=null?P.note:(o.staff_note||'');
  const ed=_editOk('store'),smsa=_stoKey('store.smsa.on')===true;
  let form='',acts='';
  if(P.mode==='ship'){
    form=`<div class="sto-form" role="group" aria-labelledby="sto-ship-h"><div class="sto-h" id="sto-ship-h">${esc(t('stoShipH'))}</div>
      <div class="form-group"><label for="sto-courier">${esc(t('stoCourier'))}</label><input id="sto-courier" type="text" maxlength="30" autocomplete="off" value="${esc(P.courier)}" data-on-input="${_on("_stoIn","courier",_P("value"))}"></div>
      <div class="form-group"><label for="sto-track">${esc(t('stoTracking'))}</label><input id="sto-track" type="text" maxlength="60" autocomplete="off" spellcheck="false" value="${esc(P.track)}" data-on-input="${_on("_stoIn","track",_P("value"))}"></div>
      ${P.err?`<div class="sto-err" role="alert">${esc(P.err)}</div>`:''}</div>`;
    acts=`<button type="button" class="btn-secondary" data-on-click="${_on("_stoMode",'')}">${esc(t('stoBack'))}</button><button type="button" class="btn-primary" data-on-click="${_on("_stoSet",'shipped')}"${P.busy?' disabled aria-busy="true"':''}>${esc(t('stoMarkShipped'))}</button>`;
  }else if(P.mode==='build'&&P.b){
    form=_stoBuildForm(P);acts=_stoBuildActs(o,P); // N29: the build's photos and check sheet, then Ready for pickup
  }else if(P.mode==='gcref'){
    // Void cards and refund: the server's own figures (the staff copy's gift_refund, read again as the form opened)
    form=`<div class="sto-form" role="group" aria-labelledby="sto-gcr-h"><div class="sto-h" id="sto-gcr-h">${esc(t('stoGcRefBtn'))}</div>
      ${_stoKv(t('stoGcRefCards'),esc(String(Number(gr.cards)||0)))}${_stoKv(t('stoGcRefLeft'),_money(gr.unspent))}${_stoKv(t('stoGcRefAmt'),_money(gr.refund))}
      ${P.err?`<div class="sto-err" role="alert">${esc(P.err)}</div>`:''}</div>`;
    acts=`<button type="button" class="btn-secondary" data-on-click="${_on("_stoMode",'')}">${esc(t('stoBack'))}</button><button type="button" class="btn-red" data-on-click="${_on("_stoGcRefGo")}"${P.busy?' disabled aria-busy="true"':''}>${esc(t('stoGcRefBtn'))}</button>`;
  }else if(P.mode==='cancel'){
    form=`<div class="sto-form"><div class="form-group"><label for="sto-why">${esc(t('stoCancelWhy'))}</label><textarea id="sto-why" rows="2" maxlength="300" data-on-input="${_on("_stoIn","why",_P("value"))}">${esc(P.why)}</textarea></div>
      <div class="sto-muted">${esc(t('stoCancelBody'))}</div>${P.err?`<div class="sto-err" role="alert">${esc(P.err)}</div>`:''}</div>`;
    acts=`<button type="button" class="btn-secondary" data-on-click="${_on("_stoMode",'')}">${esc(t('stoKeepOrder'))}</button><button type="button" class="btn-red" data-on-click="${_on("_stoCancelGo")}"${P.busy?' disabled aria-busy="true"':''}>${esc(t('stoCancel'))}</button>`;
  }else{
    const b=(fn,arg,l,cls)=>({fn,arg,l,cls:cls||'btn-primary'}),bh=x=>`<button type="button" class="${x.cls}" data-on-click="${_on(x.fn,x.arg)}"${P.busy?' disabled aria-busy="true"':''}>${esc(t(x.l))}</button>`;
    const st=o.status,list=[];
    if(ed&&dig){
      if(st==='paid')list.push(b('_stoSet','delivered','stoMarkDelivered')); // a gift card order: delivered once its codes are out
      // a refund owed (Void cards and refund's card part): sent from here, never more than is owed
      if(adm&&due&&p&&(p.status==='paid'||p.status==='partly_refunded'))list.push(b('_stoRefund','','payRefundQ','btn-secondary'));
    }else if(ed){
      if(st==='paid')list.push(b('_stoSet','preparing','stoMarkPreparing'));
      if(st==='paid'||st==='preparing')list.push(pick?b('_stoSet','ready','stoMarkReady'):b('_stoMode','ship','stoMarkShippedQ'));
      if(smsa&&o.fulfil==='ksa'&&(st==='paid'||st==='preparing'))list.push(b('_stoSmsa','','stoSmsaBtn','btn-secondary')); // F108: the courier's label, which marks it shipped (a parcel across the kingdom: the website's route takes no other)
      if(dlv&&(st==='preparing'||st==='shipped'))list.push(b('_stoSet','out','stoMarkOut')); // F96: out for delivery today
      if(st==='ready'||st==='shipped'||st==='out')list.push(b('_stoSet','delivered',pick?'stoMarkCollected':'stoMarkDelivered'));
      if(adm&&p&&(p.status==='paid'||p.status==='partly_refunded')&&room>0)list.push(b('_stoRefund','','payRefundQ','btn-secondary'));
      if(!['delivered','cancelled','refunded'].includes(st))list.push(b('_stoMode','cancel','stoCancelQ','btn-muted'));
    }
    // Void cards and refund (the owner, 2026-11-15): an order whose bought cards still hold a balance, gift cards alone or
    // with goods; refunding its payment instead would leave the codes to spend
    if(ed&&_can('refund')&&gr&&Number(gr.cards)>0)list.push(b('_stoMode','gcref','stoGcRefQ','btn-secondary'));
    // one primary (the next step), the others in a More menu, then Close (ui30, item 9: four buttons wrapped to two rows)
    const pri=list.find(x=>x.cls==='btn-primary'),rest=list.filter(x=>x!==pri);
    const more=rest.length>1?_rowMenu('sto:sheet',rest.map(x=>({label:esc(t(x.l)),danger:x.fn==='_stoMode'&&x.arg==='cancel',act:()=>window[x.fn](x.arg)})),t('stoOrderNo').replace('{0}',_stoNo(o)),_stoNo(o)):rest.map(bh).join('');
    acts=`<button type="button" class="btn-secondary" data-on-click="${_on("_stoClose")}">${esc(t('closeBtn'))}</button>${more}${pri?bh(pri):''}`;
  }
  const body=`<div class="sto-sh-top">${_pill(_stTone('sto-p-'+esc(o.status)),esc(_stoStTxt(o)),'sto-pill sto-p-'+esc(o.status))} <span class="sto-muted">${esc(_stoWhen(o.created_at))} · ${esc(t(STO_F[o.fulfil]||'stoFPickup'))}</span>${_stoTopPills(o)}</div>
    ${due?`<div class="sto-due" role="status">${esc(t('stoRefundOwed').replace('{0}',_money(_payOwed(due,p,rfs),_NOISO)))}</div>`:''}
    ${P.err&&!P.mode?`<div class="sto-err" role="alert">${esc(P.err)}</div>`:''}
    ${form}
    <div class="sto-sec"><div class="sto-h">${esc(t('stoItems'))}</div>${items}<div class="sto-sums">${sums}</div></div>
    <div class="sto-sec"><div class="sto-h">${esc(t('stoContact'))}</div>${contact}</div>
    ${dig||(!pick&&!addrHas&&!ship&&!wayMore)?'':`<div class="sto-sec"><div class="sto-h">${esc(t(pick?'stoFPickup':'stoDeliverTo'))}</div>${pick||addrHas?addr:''}${ship}${wayMore}</div>`}
    ${_stoSheetMore(o,ed)}
    ${o.note?`<div class="sto-sec"><div class="sto-h">${esc(t('stoCustNote'))}</div><div>${esc(o.note)}</div></div>`:''}
    <div class="sto-sec"><div class="sto-h">${esc(t('stoPayment'))}</div>${pay}${rfl?`<ul class="sto-tl">${rfl}</ul>`:''}${cns?`<div class="sto-h">${esc(t('stoCreditNotes'))}</div><ul class="sto-tl">${cns}</ul>`:''}</div>
    ${evs?`<div class="sto-sec"><div class="sto-h">${esc(t('stoTimeline'))}</div><ul class="sto-tl">${evs}</ul></div>`:''}
    <div class="sto-sec"><label class="sto-h" for="sto-note">${esc(t('stoStaffNote'))}</label>
      <textarea id="sto-note" rows="2" maxlength="500"${ed?'':' disabled'} data-on-input="${_on("_stoIn","note",_P("value"))}">${esc(note)}</textarea>
      ${ed?`<button type="button" class="btn-secondary btn-sm sto-note-save" data-on-click="${_on("_stoNoteSave")}">${esc(t('stoNoteSave'))}</button>`:''}</div>`;
  m.style.display='block';
  _dlgKeepDraw(m,'.sto-sh-body',P,`<div class="modal-backdrop" data-on-click="${_on('_on__stoBg',_EV,_EL)}"><div class="confirm-box sto-box" role="dialog" aria-modal="true" aria-labelledby="sto-sh-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="sto-sh-t">${esc(t('stoOrderNo').replace('{0}',_stoNo(o)))}</div>
      <button type="button" data-on-click="${_on('_stoClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody sto-sh-body">${body}</div>
    <div class="chrome-dact sto-acts">${acts}</div>
  </div></div>`); // a read landing while the courier or a note is typed keeps the field and the place (_dlgKeepDraw)
  if(P.err&&P.err!==P.errAt)_stoSheetTop(); // a new error is said at the top: brought into view once
  P.errAt=P.err;
}
// Now, and again once _popStill has run (the microtask after a redraw): it gives a redrawn pop-up its old place back.
function _stoSheetTop(){const up=()=>{const b=document.querySelector('#sto-modal .sto-sh-body');if(b){b.scrollTop=0;b._popTop=0;}};up();queueMicrotask(up);}
function _stoIn(k,v){const P=S._stoSheet;if(P)P[k]=String(v??'');}
function _stoMode(k){
  const P=S._stoSheet;if(!P)return;
  if(k&&_roNow()){_roRefusal();return;}
  if(k==='build')_stoBInit(P);else _stoBDrop(P);
  P.mode=k||'';P.err='';_stoSheetDraw();_stoSheetTop(); // its form opens at the top of the sheet
  if(k==='gcref')_stoLoad(true); // the figures as the server has them now (another desk, a card spent meanwhile)
  const f=k==='ship'?'sto-courier':k==='cancel'?'sto-why':'';
  if(f)_stoFocusLater('sto-modal',f);
}
// Preparing, Ready for pickup, Shipped (the courier and its tracking number), Delivered or Collected: staff_store_order_set,
// which refuses a step the order cannot take (STORE_STATUS: another desk moved it meanwhile; the order is read again).
async function _stoSet(st){
  const P=S._stoSheet;if(!P||P.busy)return;
  const o=_stoOrder(P.id);if(!o)return;
  if(_roNow()){_roRefusal();return;}
  if(st==='shipped'&&!P.courier.trim()){P.err=t('stoCourierNeed');_stoSheetDraw();const i=document.getElementById('sto-courier');if(i)i.focus();return;}
  P.err='';P.busy=true;_stoSheetDraw();
  const ship=st==='shipped';
  let r;try{r=await sb.rpc('staff_store_order_set',{p_order:o.id,p_status:st,p_note:null,p_courier:ship?P.courier.trim():null,p_tracking:ship?(P.track.trim()||null):null});}catch(e){r={error:e};}
  P.busy=false;
  if(r.error){toast(_stoSay(r.error),'error');if(S._stoSheet===P)_stoSheetDraw();_stoLoad(true);return;}
  const n={...o,...(r.data&&r.data.id?r.data:{status:st})};
  if(S._stoSheet===P){P.mode='';P.courier='';P.track='';}
  haptic();toast(t('stoMoved').replace('{0}',_stoNo(o)).replace('{1}',_stoStTxt(n)));
  logAction(_lgw(()=>`${t('tabStore')} ${_stoNo(o)}: ${_stoStTxt(n)}`),{k:'store',e:'store_order',id:o.id});
  _stoPut(n);
  if(st==='ready'||st==='out')_stoPush(o.id,st); // N04: the customer who asked is told
}
// Cancel: the reason and the PIN (staff_store_order_cancel asks the refund right too). The stock and the wallet's part go
// back at once; what the card paid is owed (a refund 'due'), and the sheet then offers it.
async function _stoCancelGo(){
  const P=S._stoSheet;if(!P||P.busy)return;
  const o=_stoOrder(P.id);if(!o)return;
  if(_roNow()){_roRefusal();return;}
  const why=P.why.trim();
  if(!why){P.err=t('stoWhyNeed');_stoSheetDraw();const i=document.getElementById('sto-why');if(i)i.focus();return;}
  P.err='';P.busy=true;_stoSheetDraw();
  const r=await _gatedRpc(t('stoCancel'),a=>sb.rpc('staff_store_order_cancel',{p_order:o.id,p_reason:why,...a}));
  P.busy=false;
  if(r===null){if(S._stoSheet===P)_stoSheetDraw();return;}
  if(r.error){toast(_stoSay(r.error),'error');if(S._stoSheet===P)_stoSheetDraw();return;}
  if(S._stoSheet===P){P.mode='';P.why='';}
  haptic();toast(t('stoCancelled').replace('{0}',_stoNo(o)));
  logAction(_lgw(()=>`${t('stoCancel')} ${_stoNo(o)}: ${why}`),{k:'store',e:'store_order',id:o.id});
  _stoPut(r.data&&r.data.id?r.data:{...o,status:'cancelled'});
  _stoCounts(true);if(S._pay)S._pay.oat=0;
}
// Void cards and refund (staff_store_order_gift_refund, with the refund right, the PIN and a manager over the limit):
// every card the order bought that still holds a balance is voided and only what is left on them refunded, the card's
// part as a refund owed (the sheet then offers it), the wallet's at once. A second call changes nothing.
async function _stoGcRefGo(){
  const P=S._stoSheet;if(!P||P.busy)return;
  const o=_stoOrder(P.id);if(!o)return;
  if(_roNow()){_roRefusal();return;}
  const amt=Number(o.gift_refund&&o.gift_refund.refund)||0;
  P.err='';P.busy=true;_stoSheetDraw();
  const r=await _gatedRpc(t('stoGcRefBtn'),a=>sb.rpc('staff_store_order_gift_refund',{p_order:o.id,...a}),amt>0?{kind:'refund',amount:amt}:undefined);
  P.busy=false;
  if(r===null){if(S._stoSheet===P)_stoSheetDraw();return;}
  if(r.error){P.err=_stoSay(r.error);if(S._stoSheet===P)_stoSheetDraw();return;}
  if(S._stoSheet===P)P.mode='';
  haptic();toast(t('stoGcRefDone').replace('{0}',_stoNo(o)));
  logAction(_lgw(()=>`${t('stoGcRefBtn')} ${_stoNo(o)}: ${_money(amt,_NOISO)}`),{k:'store',e:'store_order',id:o.id});
  _stoPut(r.data&&r.data.id?r.data:o);
  _stoCounts(true);if(S._pay)S._pay.oat=0;
}
async function _stoNoteSave(){
  const P=S._stoSheet;if(!P||P.busy)return;
  const o=_stoOrder(P.id);if(!o)return;
  if(_roNow()){_roRefusal();return;}
  const v=String(P.note!=null?P.note:(o.staff_note||'')).trim().slice(0,500);
  let r;try{r=await sb.rpc('staff_store_order_note',{p_order:o.id,p_note:v||null});}catch(e){r={error:e};}
  if(r.error){toast(_stoSay(r.error),'error');return;}
  if(S._stoSheet===P)P.note=null;
  toast(t('stoNoteSaved'));
  _stoPut(r.data&&r.data.id?r.data:{...o,staff_note:v||null});
}
function _stoRefund(){
  const P=S._stoSheet,o=P&&_stoOrder(P.id);if(!o)return;
  const rfs=o.refunds||[],due=rfs.find(r=>r.status==='due'||r.status==='failed'),room=_payRoom(o.payment,rfs),owe=due?_payOwed(due,o.payment,rfs):room;
  _payRfOpen({payment:o.payment_id,refund:due?due.id:null,amount:owe,max:owe,wallet:!!o.customer_id,title:_stoNo(o),order:o.id});
}

// ── Products (admins: store_products and store_variants are written through RLS) ──
async function _stoProdLoad(force){
  const O=_sto();if(!sb||O.prBusy||(!force&&O.prAt&&Date.now()-O.prAt<6e4))return;
  O.prBusy=true;O.prAt=Date.now();
  // read whole, 1000 rows a page (the API's cap; a catalogue past it lost its last variants' stock, barcodes and costs)
  let a,b;try{[a,b]=await Promise.all([_pagedAll(()=>sb.from('store_products').select('*').order('sort').order('name_en').order('id')),_pagedAll(()=>sb.from('store_variants').select('*').order('sort').order('id'))]);}catch(e){a={error:e};}
  O.prBusy=false;
  const er=(a&&a.error)||(b&&b.error);
  if(er){O.prErr=true;if(_stoMissing(er))O.gone=true;}else{O.prErr=false;O.prods=a.data||[];O.vars=b.data||[];}
  if(S.view==='staff'&&S.staffTab==='store')renderStore();
  if(S._stoDlg)_stoDlgDraw(); // a quote's product picker drawn before the products came (SPM-S2)
  _spsLoad(force); // then the staff-only rows beside them (SPM-S2)
}
// A product's variants, from one index made per read of the variants (O.vars is replaced whole, never changed in place): the
// products list asks per product on every search, sort and row, which was a pass over every variant each time
function _stoVarsOf(pid){
  const O=_sto(),V=O.vars||[];
  if(O.vxOf!==V){const M=new Map();for(const v of V){const L=M.get(v.product_id);if(L)L.push(v);else M.set(v.product_id,[v]);}O.vx=M;O.vxOf=V;}
  return(O.vx.get(pid)||[]).slice();
}
function _stoProdById(id){return(_sto().prods||[]).find(p=>p.id===id)||null;}
function _stoProdName(p){return p?(S.lang==='ar'&&p.name_ar?p.name_ar:p.name_en)||'':'';}
function _stoVarTxt(v){return v?[v.size,S.lang==='ar'&&v.color_ar?v.color_ar:v.color_en].filter(Boolean).join(' · ')||v.sku||'':'';}
// F105: the variants on sale (active, of a published product that is not a gift card) with this many or fewer left
// (store.lowStock, 3 unless Payments > Settings says otherwise; a product's own low_stock_at first, SPM-S2), the emptiest
// first. Read from the products' own rows.
function _stoLow(){
  const O=_sto(),pub=new Map((O.prods||[]).filter(p=>p.published&&p.kind!=='gift_card').map(p=>[p.id,p]));
  return(O.vars||[]).filter(v=>v.active&&pub.has(v.product_id)&&(Number(v.stock)||0)<=_spsLowAt(pub.get(v.product_id))).map(v=>({v,p:pub.get(v.product_id)}))
    .sort((x,y)=>(Number(x.v.stock)||0)-(Number(y.v.stock)||0)||_stoProdName(x.p).localeCompare(_stoProdName(y.p)));
}
function _stoThumb(p){const img=p&&(p.images||[])[0];return`<span class="sto-thumb">${img?`<img src="${esc(_payImgSrc(img,640))}" alt="" loading="lazy">`:_artIcon('bag',22)}</span>`;}
function _stoProdsHtml(){
  const O=_sto(),B=O.bulk;
  if(O.gone)return _emptyState(esc(t('stoNoDb')));
  if(!O.prods)return O.prErr?_loadErr(esc(t('errConnection')),_on("_stoProdLoad",true)):skeletonList();
  if(!O.prods.length)return _emptyState(esc(t('stoNoProducts')),{act:(_stoEmptyAct('_stoPeOpen','stoNewProduct',1).act||'')+(isAdmin()&&!_roNow()&&!_spsS1()?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_stoImportOpen")}">${esc(t('spsImpQ'))}</button>`:'')});
  const now=Date.now(),L=_spsShown(),last=L.length-1; // SPM-S2: searched, filtered and sorted (_spsShown), each row with its state chips and menu
  const row=(p,i)=>{
    const vs=_stoVarsOf(p.id),stock=vs.filter(v=>v.active).reduce((n,v)=>n+(Number(v.stock)||0),0);
    const inner=`${_stoThumb(p)}
      <span class="sto-p-n"><b>${esc(_stoProdName(p))}</b><span class="sto-muted">${esc([_stoCatLabel(p.category),p.brand,p.condition==='certified'?t('stoCondCert'):''].filter(Boolean).join(' · '))}</span></span>
      <span class="sto-p-price">${_money(p.price)}${p.compare_at?` <s class="sto-muted">${_money(p.compare_at)}</s>`:''}</span>
      <span class="sto-p-stock">${esc(t('stoStockN').replace('{0}',stock))}<span class="sto-muted">${esc(_tn('stoVariantsN',vs.length))}</span>${(dl=>dl==null?'':`<span class="sto-muted sto-dleft">${esc(_stoDaysTxt(dl))}</span>`)(_stoDaysLeft(stock,_stoPerDay(vs.filter(v=>v.active).map(v=>v.id))))}</span>
      <span class="sto-pills-r">${(ro=>ro!=null&&stock<=ro?_pill(_stTone('sto-p-low'),esc(t('stoRoChip')),'sto-pill sto-p-low sto-p-ro'):'')(_stoRoAt(p))}${_spsChips(p,now)}</span>`;
    // choosing products for a price change: each row is a tick, not the editor's button (a gift card's price is its face
    // value, SAR 10 to 5,000, changed only in its editor)
    return B&&p.kind!=='gift_card'?`<label class="sto-prod sto-prod-pick" for="sto-bk-${esc(p.id)}"><input type="checkbox" id="sto-bk-${esc(p.id)}"${B.sel.includes(p.id)?' checked':''} data-on-change="${_on("_stoBulkPick",p.id,_P("checked"))}">${inner}</label>`
      :_spsRow(p,`<button type="button" class="sto-prod" data-on-click="${_on("_stoPeOpen",p.id)}">${inner}</button>`,i,last);
  };
  return(B?_stoBulkHtml():'')+_spsListHead()+(L.length?`<div class="sto-prods">${L.map(row).join('')}</div>`:_emptyState(esc(t('catNoMatch'))));
}
function _stoLowHtml(){
  const O=_sto();
  if(O.gone)return _emptyState(esc(t('stoNoDb')));
  if(!O.prods)return O.prErr?_loadErr(esc(t('errConnection')),_on("_stoProdLoad",true)):skeletonList();
  const L=_stoLow(),can=_spsPlus()&&_stoCan(); // SPM-S2: Receive delivery above, a variant's Adjust or count beside it
  const head=can&&!_spsS1()?`<div class="filter-bar"><div class="filter-row lt-row"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_stoReceiveOpen")}">${esc(t('spsReceive'))}</button></div></div>`:'';
  if(!L.length)return head+_emptyState(esc(t('stoLowNone').replace('{0}',_stoLowAt())));
  return head+`<div class="sto-prods">${L.map(({p,v})=>{const n=Number(v.stock)||0;return`<div class="sps-prow"><button type="button" class="sto-prod" data-on-click="${_on("_stoPeOpen",p.id)}">${_stoThumb(p)}
    <span class="sto-p-n"><b>${esc(_stoProdName(p))}</b><span class="sto-muted">${esc(_stoVarTxt(v))}</span></span>
    <span class="sto-p-stock"><b class="${n?'sto-low':'sto-zero'}">${esc(n?t('stoStockN').replace('{0}',n):t('stoSoldOut'))}</b>${(dl=>n&&dl!=null?`<span class="sto-muted sto-dleft">${esc(_stoDaysTxt(dl))}</span>`:'')(_stoDaysLeft(n,_stoPerDay([v.id])))}${(ro=>ro!=null?`<span class="sto-muted">${esc(t('stoRoAtN').replace('{0}',ro))}</span>`:'')(_stoRoAt(p))}</span></button>${can?`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('spsStockMore')+' · '+_spsVarLbl(v))}" data-on-click="${_on("_spsStkOpen",v.id)}">${esc(t('spsStockMore'))}</button>`:''}</div>`;}).join('')}</div>`;
}
// ── F106: a price change over several products at once: by a percentage (to whole riyals) or by an amount, on the price
// and on each variant's own price. Written a few at a time (_saveLane), with an Undo that puts the old prices back.
function _stoBulkOn(){if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}const O=_sto();O.bulk=O.bulk?null:{sel:[],mode:'pct',val:'',busy:false};renderStore();}
function _stoBulkPick(id,on){const B=_sto().bulk;if(!B)return;B.sel=B.sel.filter(x=>x!==id);if(on)B.sel.push(id);renderStore();}
function _stoBulkAll(){const O=_sto(),B=O.bulk;if(!B)return;const all=_spsShown().filter(p=>p.kind!=='gift_card').map(p=>p.id);B.sel=all.length&&all.every(id=>B.sel.includes(id))?[]:all;renderStore();} // the rows the search and filters show (SPM-S2)
function _stoBulkIn(k,v){const B=_sto().bulk;if(B)B[k]=String(v??'');}
function _stoBulkHtml(){
  const B=_sto().bulk,n=B.sel.length,price=B.mode==='pct'||B.mode==='amt'; // SPM-S2: and the database's bulk actions (_spsBulkOpts / _spsBulkCtl)
  return`<div class="sto-bulk" role="group" aria-labelledby="sto-bulk-h"><b id="sto-bulk-h">${esc(t('stoBulkH'))}</b>
    <div class="sto-bulk-row"><select id="sto-bulk-m" aria-label="${esc(t('stoBulkMode'))}" data-on-change="${_on("_spsBulkMode",_P("value"))}"><option value="pct"${B.mode==='pct'?' selected':''}>${esc(t('stoBulkPct'))}</option><option value="amt"${B.mode==='amt'?' selected':''}>${esc(t('stoBulkAmt'))}</option>${_spsBulkOpts(B)}</select>
      ${price?`<input id="sto-bulk-v" type="text" data-num inputmode="decimal" step="0.01" aria-label="${esc(t('stoBulkVal'))}" placeholder="-10" value="${esc(B.val)}" data-on-input="${_on("_stoBulkIn","val",_P("value"))}">`:_spsBulkCtl(B)}
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_stoBulkAll")}">${esc(t('stoBulkAll'))}</button>
      <button type="button" class="btn-sm ${B.mode==='delete'?'btn-red':'btn-primary'}" id="sto-bulk-go" data-on-click="${_on("_stoBulkGo")}"${!n||B.busy?' disabled':''}${B.busy?' aria-busy="true"':''}>${esc(t('stoBulkGo').replace('{0}',n))}</button>
      <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_stoBulkOn")}">${esc(t('cancelBtn'))}</button></div></div>`;
}
async function _stoBulkPut(list,ctx,each){const out=await _saveLane(list,async r=>r.v?await _wr(sb.from('store_variants').update({price:r.price}).eq('id',r.id),ctx):await _wr(sb.from('store_products').update({price:r.price}).eq('id',r.id),ctx));return each?out:out.filter(Boolean).length;} // each: every row's refusal (or none) in the list's order
async function _stoBulkGo(){
  const O=_sto(),B=O.bulk;if(!B||B.busy)return;
  if(B.mode!=='pct'&&B.mode!=='amt')return _spsBulkGo(); // SPM-S2: staff_store_bulk
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const s=String(B.val).trim(),x=Number(s),pct=B.mode!=='amt';
  if(!s||!Number.isFinite(x)||!x||(pct&&(x<=-100||x>500))){toast(t('stoBulkBad'),'error');return;}
  const nv=n=>pct?Math.round(n*(1+x/100)):Math.round((n+x)*100)/100,ok=n=>n>0&&n<=100000;
  const list=[];
  for(const p of(O.prods||[]).filter(q=>B.sel.includes(q.id)&&q.kind!=='gift_card')){
    const np=nv(Number(p.price));
    if(!ok(np)||(p.compare_at!=null&&np>=Number(p.compare_at))){toast(t('stoBulkRefused').replace('{0}',p.name_en),'error');return;} // a was price must stay above the price
    list.push({id:p.id,pid:p.id,price:np,old:Number(p.price)});
    for(const v of _stoVarsOf(p.id).filter(v=>v.price!=null)){const n2=nv(Number(v.price));if(!ok(n2)){toast(t('stoBulkRefused').replace('{0}',p.name_en),'error');return;}list.push({id:v.id,v:1,pid:p.id,price:n2,old:Number(v.price)});}
  }
  if(!list.length)return;
  B.busy=true;renderStore();
  const res=await _stoBulkPut(list,'store bulk price',true),done=list.filter((r,k)=>!res[k]),n=new Set(done.map(r=>r.pid)).size;
  B.busy=false;
  // What did change keeps its Undo, and the panel closes: Apply again worked the change out once more from the prices it had
  // already changed (two -10% made -19%) and the rows that landed had no way back (bug hunt 2026-11-18, app17-4). Nothing
  // landed: the panel stays for another try, as no price moved.
  if(done.length){
    O.bulk=null;
    const lbl=_lgw(()=>_tnk('stoBulkDone',n).replace('{0}',n));
    pushUndo(lbl,async()=>{const back=await _stoBulkPut(done.map(r=>({...r,price:r.old})),'store bulk price undo');await _stoProdLoad(true);return !back;});
    logAction(_lgw(()=>`${t('stoProducts')}: ${_lgwV(lbl)} (${pct?x+'%':_money(x,_NOISO)})`),{k:'store',e:'store_product',id:done[0].pid});
    if(done.length===list.length)toast(lbl);
  }
  await _stoProdLoad(true);
}
