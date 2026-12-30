// ── Accounts by ride code, a report builder (the user, 2026-12-09: "add a way to get the accounts of people registered
// using each saturday social ride code in a report make it a report builder") ── Every booking made with a Saturday ride
// code (queue_entries.ride_code), read from the server when the builder opens so rides past this device's year count too
// (this device's copy when the read fails), and the accounts behind them, read with the bookings. Staff pick the rides
// (every Saturday ride or one, and From / To), the codes, one row for each account under a code (its rides with that code
// counted, checked in, first and last) or one for each booking, the columns, which bookings count, gender, nationality
// and member filters, a sort, a grouping and the sections (summary, accounts per code, the list). PDF with the saved
// setups and the live preview (_rbBar), Excel and CSV. An account that booked with two codes is listed under each.
// Choices stay on this device (cq_codeacc_rep_opts). Names _scb*, keys scb*, its own part (codeacc). Opened from the Ride
// codes panel (Accounts by code) and Reports > Rides and bookings.
const SCB_COLS=[['seq','repColSeq',6,'ab'],['ride','scbColRide',24,'b'],['num','colBookingNum',9,'b'],['status','colStatus',14,'b'],['name','nameLabel',28,'ab'],
  ['code','satcF',22,'ab'],['phone','phoneNum',18,'ab'],['wa','scbColWa',18,'ab'],['email','repColEmail',30,'ab'],['gender','genderLabel',10,'ab'],
  ['age','scbColAge',8,'ab'],['nat','nationalityLabel',16,'ab'],['ig','scbColIg',20,'ab'],['work','scbColWork',22,'ab'],['member','colMember',10,'ab'],
  ['rides','scbColRides',10,'a'],['came','scbColCame',10,'a'],['first','scbColFirst',12,'a'],['last','scbColLast',12,'a'],['dates','scbColDates',40,'a'],
  ['booked','vrbColBooked',18,'b'],
  // More of the account (2026-12-09, the user: "add more fields as much as possible"): what the rider gave us, their tags and contacts
  ['dob','birthDateLabel',12,'ab'],['country','scbColCountry',16,'ab'],['city','scbColCity',16,'ab'],['prof','scbColProf',20,'ab'],['heard','scbColHeard',18,'ab'],
  ['joined','scbColJoined',12,'ab'],['igN','scbColIgN',12,'ab'],['tags','scbColTags',30,'ab'],['height','heightLabel',10,'ab'],
  ['emName','emTitle',24,'ab'],['emPhone','scbColEmPhone',18,'ab'],['emRel','scbColEmRel',14,'ab'],['em2','em2Title',34,'ab'],
  // the account's bookings under the code, counted; and the other codes it booked with
  ['ns','scbColNs',10,'a'],['cxN','scbColCxN',10,'a'],['wlN','scbColWlN',10,'a'],['other','scbColOther',24,'a'],
  // the booking itself (one row a booking)
  ['bike','scbColBike',14,'b'],['size','scbColSize',8,'b'],['bikeNo','scbColBikeNo',14,'b'],['rg','scbColRg',14,'b'],['inAt','scbColInAt',18,'b'],
  ['paid','scbColPaid',8,'b'],['price','scbColPrice',10,'b'],['promo','scbColPromo',14,'b'],['rating','scbColRating',10,'b'],['comment','scbColComment',34,'b'],
  ['riderNote','scbColRiderNote',30,'b'],['deskNote','scbColDeskNote',30,'b'],['cxWhy','scbColCxWhy',26,'b']];
const SCB_QE_COLS='id,name,email,phone,size,height,type_preference,paid,price,assigned_bike_id,session_id,session_day,session_date,queue_num,status,registered_at,customer_id,approval,cancel_reason,cancel_note,reserved_bike_no,desk_note,rider_note,rating_exp,feedback,checked_in_at,promo_code,ride_code,ride_group';
const SCB_MONEY=['price']; // a booking's fare: on the admins' sheets only
const SCB_SECS=[['summary','repOptSummary'],['codes','scbSecCodes'],['list','scbSecList']];
const SCB_SORTS=[['name','scbSortName'],['nameZ','scbSortNameZ'],['most','scbSortMost'],['first','scbSortFirst'],['last','scbSortLast'],['code','satcF']];
const SCB_GROUPS=[['code','satcF'],['ride','scbColRide'],['none','scbGNone']];
const SCB_ST=[['live','scbStLive'],['came','scbStCame'],['noshow','statusNoshow'],['wl','waitlistLabel'],['cx','statusCancelled'],['all','scbStAll']];
function _scbDefaults(){return{unit:'a',sid:'',from:'',to:'',cOff:{},cols:['seq','ride','status','name','code','phone','gender','age','nat','member','rides','came','first','last'],
  secs:SCB_SECS.map(x=>x[0]),fSt:'live',fGender:'all',fNat:'all',fMem:'all',sort:'name',group:'code'};}
function _scbFix(sv){
  const d=_scbDefaults(),o=sv&&typeof sv==='object'?{...d,...sv}:d,A=(v,ok)=>Array.isArray(v)?v.filter(ok):null;
  o.cols=A(o.cols,k=>SCB_COLS.some(c=>c[0]===k))||d.cols;o.secs=A(o.secs,k=>SCB_SECS.some(c=>c[0]===k))||d.secs;
  if(!o.cOff||typeof o.cOff!=='object'||Array.isArray(o.cOff))o.cOff={};
  if(o.unit!=='b')o.unit='a';if(!SCB_SORTS.some(x=>x[0]===o.sort))o.sort='name';if(!SCB_GROUPS.some(x=>x[0]===o.group))o.group='code';
  if(!SCB_ST.some(x=>x[0]===o.fSt))o.fSt='live';
  ['sid','from','to'].forEach(k=>{o[k]=typeof o[k]==='string'?o[k]:'';});
  return o;
}
function _scbOpts(){if(!S._scbO){let sv=null;try{sv=JSON.parse(localStorage.getItem('cq_codeacc_rep_opts')||'null');}catch(_){}S._scbO=_scbFix(sv);}return S._scbO;}
function _scbSave(){try{localStorage.setItem('cq_codeacc_rep_opts',JSON.stringify(_scbOpts()));}catch(_){}}
function _scbLbl(k){const c=SCB_COLS.find(x=>x[0]===k);return t(c?c[1]:k);}
// Every ride-code booking and its account: [{e, c, code, sid, day, st, ...}], and the codes' names.
async function _scbLoad(){
  const nm={};let es=null,cs=new Map();
  if(S._satc&&S._satc.ok)(S._satc.codes||[]).forEach(c=>{nm[c.code]=String(c.name||'').trim();});
  if(sb){
    if(!(S._satc&&S._satc.ok)){try{const r=await sb.from('saturday_codes').select('code,name');(r&&!r.error&&r.data||[]).forEach(c=>{nm[c.code]=String(c.name||'').trim();});}catch(_){}_satcLoad();}
    // Only the columns the builder prints (the whole row carries the waiver, the add-ons and the answers of every booking
    // ever made with a code); a database without one of them is read whole, as before (full review 2026-12-22).
    const ask=cols=>_pagedAll(()=>sb.from('queue_entries').select(cols).not('ride_code','is',null).order('id'),'id');
    let r;try{r=await ask(SCB_QE_COLS);}catch(e){r={error:e};}
    if(!r||r.error){try{r=await ask('*');}catch(e){r={error:e};}}
    if(r&&!r.error&&r.data)es=r.data.filter(x=>x&&x.ride_code&&x.status!=='removed').map(x=>({e:entryFromDB(x),code:String(x.ride_code)}));
  }
  const local=!es;
  if(local)es=getQueue().filter(e=>e.rideCode&&e.status!=='removed'&&(()=>{const s=_sessGet(e.sessionId);return!s||_rideKind(s)==='saturday';})()).map(e=>({e,code:e.rideCode}));
  const ids=[...new Set(es.map(x=>x.e.customerId).filter(Boolean))];
  if(sb&&!local)for(let i=0;i<ids.length;i+=150){
    const part=ids.slice(i,i+150),ask=cols=>sb.from('customers').select(cols).in('id',part);
    let r=await _emFetch('id,name,email,phone,whatsapp_same,whatsapp,birth_date,gender,nationality,socials,workplace,profession,heard_from,country,city,height,created_at',ask);
    if(r.error)r=await _emFetch('id,name,email,phone,whatsapp_same,whatsapp,birth_date,gender,nationality,socials,workplace,country,city,height,created_at',ask); // a database before profession / heard_from
    if(r.error)r=await _emFetch('id,name,email,phone,birth_date,gender,nationality,socials',ask); // a database before whatsapp / workplace
    if(r.error){cs=null;break;}
    (r.data||[]).forEach(x=>cs.set(x.id,x));
  }
  if(!cs||local){cs=new Map();getCustomers().forEach(x=>cs.set(x.id,x));}
  const today=todayStr();
  const rows=es.map(({e,code})=>{
    const c=cs.get(e.customerId)||{},s=_sessGet(e.sessionId),day=String(e.sessionDate||(s&&s.session_date)||e.sessionId||'').slice(0,10);
    return{e,c,s,code,sid:e.sessionId,day,st:{waiting:'bk',waitlist:'wl',active:'in',done:'done',noshow:'noshow',cancelled:'cx'}[e.status]||'bk',
      g:c.gender==='male'||c.gender==='female'?c.gender:'',nat:String(c.nationality||''),age:_runAgeOn(c.birth_date,today),ig:_igHandle(c),mem:_isSatMember(e)};
  });
  return{rows,nm,local,at:Date.now()};
}
function _scbName(d,code){return(d&&d.nm&&d.nm[code])||code;}
function _scbCodeTxt(d,code){const n=_scbName(d,code);return n!==code?n+' · '+code:code;}
// The codes the builder offers: the code list's, then any a booking holds that the list has lost.
function _scbCodes(d){
  const L=[],seen=new Set(),add=c=>{if(c&&!seen.has(c)){seen.add(c);L.push(c);}};
  ((S._satc&&S._satc.codes)||[]).forEach(c=>add(c.code));
  ((d&&d.rows)||[]).forEach(r=>add(r.code));
  return L;
}
// The Saturday rides any ride-code booking is on, the latest first.
function _scbRides(d){
  const m=new Map();((d&&d.rows)||[]).forEach(r=>{if(!m.has(r.sid))m.set(r.sid,{sid:r.sid,day:r.day,s:r.s});});
  return[...m.values()].sort((a,b)=>b.day.localeCompare(a.day));
}
function _scbRideTxt(x){return shortDate(x.day)+(x.s?' · '+_evName(x.s):'');}
function _scbStOk(st,f){return f==='all'?true:f==='live'?st!=='cx':f==='came'?(st==='in'||st==='done'):st===f;}
function _scbOk(r,o){
  if(o.cOff[r.code])return false;
  if(o.sid&&r.sid!==o.sid)return false;
  if(o.from&&r.day<o.from)return false;
  if(o.to&&r.day>o.to)return false;
  if(!_scbStOk(r.st,o.fSt))return false;
  if(o.fGender!=='all'&&(o.fGender==='none'?!!r.g:r.g!==o.fGender))return false;
  if(o.fNat!=='all'){const sa=/^saudi/i.test(r.nat);if(o.fNat==='sa'?!sa:o.fNat==='nonsa'?(sa||!r.nat):!!r.nat)return false;}
  if(o.fMem!=='all'&&(o.fMem==='yes')!==r.mem)return false;
  return true;
}
// One row for each account under a code: its bookings there in ride order, counted.
function _scbAt(r){const v=new Date((r&&r.e&&r.e.registeredAt)||0).getTime();return isFinite(v)?v:0;} // when the booking was made
function _scbAccts(bks){
  const m=new Map();
  bks.forEach(r=>{const e=r.e,who=e.customerId||(r.c.phone||e.phone?'p:'+(r.c.phone||e.phone):'n:'+String(r.c.name||e.name||'').trim().toLowerCase()),k=r.code+'|'+who;
    if(!m.has(k))m.set(k,{...r,bks:[]});m.get(k).bks.push(r);});
  return[...m.values()].map(a=>{a.bks.sort((x,y)=>x.day.localeCompare(y.day)||_scbAt(x)-_scbAt(y));const L=a.bks[a.bks.length-1];
    const n=f=>a.bks.filter(f).length;
    return{...a,e:L.e,first:a.bks[0].day,last:L.day,firstAt:_scbAt(a.bks[0]),lastAt:_scbAt(L),rides:a.bks.length,came:n(x=>x.st==='in'||x.st==='done'),ns:n(x=>x.st==='noshow'),cxN:n(x=>x.st==='cx'),wlN:n(x=>x.st==='wl')};});
}
// The other ride codes an account booked with, from every ride-code booking read (not only the ones the filters keep).
function _scbOther(d,r){
  const id=r.e.customerId;if(!id||!d||!d.rows)return'';
  if(!d.byCust){d.byCust=new Map();d.rows.forEach(x=>{const k=x.e.customerId;if(!k)return;if(!d.byCust.has(k))d.byCust.set(k,new Set());d.byCust.get(k).add(x.code);});}
  return[...(d.byCust.get(id)||[])].filter(c=>c!==r.code).map(c=>_scbCodeTxt(d,c)).join(', ');
}
function _scbTags(c){if(!c||!c.id)return'';try{return _custTagNames(c).join(', ');}catch(_){return'';}}
function _scbBuild(d,o){
  const bks=((d&&d.rows)||[]).filter(r=>_scbOk(r,o)),acct=o.unit!=='b';
  const items=acct?_scbAccts(bks):bks.slice();
  const codes=_scbCodes(d),ci=c=>{const i=codes.indexOf(c);return i<0?999:i;};
  const coll=new Intl.Collator(S.lang||'en',{numeric:true,sensitivity:'base'}),nmOf=r=>String(r.c.name||r.e.name||'');
  // Most riders share a Saturday and have one ride, so a sort on the day alone left nearly everyone tied and the name
  // decided the order: every sort looked like A to Z (the user, 2026-12-10: "when i am changing the sort by its still stuck
  // in alphabetical order"). Ties on the day go by when the booking was made, and the name only comes last.
  const byName=(a,b)=>coll.compare(nmOf(a),nmOf(b)),fD=r=>String(acct?r.first:r.day),lD=r=>String(acct?r.last:r.day);
  const fA=r=>acct?r.firstAt:_scbAt(r),lA=r=>acct?r.lastAt:_scbAt(r);
  const cmp={name:byName,nameZ:(a,b)=>byName(b,a),
    most:(a,b)=>(b.rides||1)-(a.rides||1)||(b.came||0)-(a.came||0)||lD(b).localeCompare(lD(a))||lA(b)-lA(a),
    first:(a,b)=>fD(a).localeCompare(fD(b))||fA(a)-fA(b),
    last:(a,b)=>lD(b).localeCompare(lD(a))||lA(b)-lA(a),
    code:(a,b)=>ci(a.code)-ci(b.code)||fD(a).localeCompare(fD(b))||fA(a)-fA(b)}[o.sort]||byName;
  items.sort((a,b)=>cmp(a,b)||byName(a,b)||String(a.day).localeCompare(String(b.day)));
  const gs=new Map();
  items.forEach(r=>{
    const[ord,lbl]=o.group==='code'?[ci(r.code),_scbCodeTxt(d,r.code)]:o.group==='ride'?[-Number(String(r.day).replace(/-/g,''))||0,_scbRideTxt(r)]:[0,''];
    const k=ord+'|'+lbl;if(!gs.has(k))gs.set(k,{ord,lbl,rows:[]});gs.get(k).rows.push(r);
  });
  const groups=[...gs.values()].sort((a,b)=>a.ord-b.ord||coll.compare(a.lbl,b.lbl));
  let n=0;groups.forEach(g=>g.rows.forEach(r=>{r.seq=++n;}));
  let cols=o.cols.filter(k=>(SCB_COLS.find(c=>c[0]===k)||[])[3].includes(o.unit==='b'?'b':'a'));
  if(o.group==='ride')cols=cols.filter(k=>k!=='ride'); // the group's heading names the ride
  if(!isAdmin())cols=cols.filter(k=>!SCB_MONEY.includes(k));
  if(!cols.length)cols=['name'];
  return{bks,groups,rows:groups.flatMap(g=>g.rows),cols,acct};
}
function _scbCell(k,r,d){
  const e=r.e,c=r.c;
  switch(k){
    case'seq':return r.seq;
    case'ride':return _scbRideTxt(r);
    case'num':return e.queueNum?'#'+e.queueNum:'';
    case'status':return e.status==='cancelled'?t('statusCancelled'):_rosterStatus(e);
    case'name':return c.name||e.name||'';
    case'code':return _scbCodeTxt(d,r.code);
    case'phone':return c.phone||e.phone||'';
    case'wa':return c.whatsapp_same?(c.phone||e.phone||''):(c.whatsapp||'');
    case'email':return c.email||e.email||'';
    case'gender':return r.g==='female'?t('genderFemale'):r.g==='male'?t('genderMale'):'';
    case'age':return r.age!=null?r.age:'';
    case'nat':return r.nat?nationalityLabel(r.nat):'';
    case'ig':return r.ig?'@'+r.ig:'';
    case'work':return c.workplace||'';
    case'member':return t(r.mem?'memberYes':'memberNo');
    case'rides':return r.rides!=null?r.rides:'';
    case'came':return r.came!=null?r.came:'';
    case'first':return r.first?shortDate(r.first):'';
    case'last':return r.last?shortDate(r.last):'';
    case'dates':return(r.bks||[]).map(x=>shortDate(x.day)).join(', ');
    case'booked':return e.registeredAt?fmtStamp(e.registeredAt):'';
    case'dob':return c.birth_date?String(c.birth_date).slice(0,10).split('-').reverse().join('/'):'';
    case'country':return c.country?nationalityLabel(c.country):'';
    case'city':return c.city?cityLabel(c.city,c.country):'';
    case'prof':return c.profession||'';
    case'heard':return c.heard_from?heardLabel(c.heard_from):'';
    case'joined':return c.created_at?shortDate(_ksaYmd(c.created_at)):'';
    case'igN':{const v=e.customerId?_igNum(e.customerId):null;return v!=null?v:'';}
    case'tags':return _scbTags(c);
    case'height':{const h=e.height||c.height;return h?h+' '+t('cmUnit'):'';}
    case'emName':return c.emergency_phone?c.emergency_name||'':'';
    case'emPhone':return c.emergency_phone||'';
    case'emRel':return c.emergency_phone&&EM_RELS.includes(c.emergency_relation)?t('emRel_'+c.emergency_relation):'';
    case'em2':return c.emergency2_phone?[c.emergency2_name||'',c.emergency2_phone,EM_RELS.includes(c.emergency2_relation)?t('emRel_'+c.emergency2_relation):''].filter(Boolean).join(' · '):'';
    case'ns':return r.ns!=null?r.ns:'';
    case'cxN':return r.cxN!=null?r.cxN:'';
    case'wlN':return r.wlN!=null?r.wlN:'';
    case'other':return _scbOther(d,r);
    case'bike':{const ty=resolvedType(e);return ty?typeLabel(ty):'';}
    case'size':return e.size?sizeName(e.size):'';
    case'bikeNo':return getAssignedBikes(e).map(x=>x.name).join(', ')||(e.reservedBikeNo?String(e.reservedBikeNo):'');
    case'rg':return _rgName(e.rideGroup);
    case'inAt':return e.checkedInAt?fmtStamp(e.checkedInAt):'';
    case'paid':return t(e.paid?'repYes':'repNo');
    case'price':return e.price!=null&&e.price!==''?(+e.price).toFixed(2):'';
    case'promo':return e.promoCode||'';
    case'rating':return e.ratingExp!=null?e.ratingExp:'';
    case'comment':return e.feedback||'';
    case'riderNote':return e.riderNote||'';
    case'deskNote':return e.deskNote||'';
    case'cxWhy':return e.status==='cancelled'?_cancelReasonText(e)||'':'';
  }
  return'';
}
// Accounts per code: each code's accounts, bookings, check-ins, first and last ride, with a total when there are two or more.
function _scbTally(d,b){
  const by=new Map();
  b.bks.forEach(r=>{if(!by.has(r.code))by.set(r.code,[]);by.get(r.code).push(r);});
  const codes=_scbCodes(d).filter(c=>by.has(c)),who=r=>r.e.customerId||r.c.phone||r.e.phone||r.c.name||r.e.name||r.e.id;
  const line=(lbl,L)=>{const days=L.map(r=>r.day).sort();return[lbl,new Set(L.map(who)).size,L.length,L.filter(r=>r.st==='in'||r.st==='done').length,days[0]?shortDate(days[0]):'',days.length?shortDate(days[days.length-1]):''];};
  const rows=codes.map(c=>line(_scbCodeTxt(d,c),by.get(c)));
  return{head:[t('satcF'),t('scbAccounts'),t('scbBookings'),t('scbColCame'),t('scbColFirst'),t('scbColLast')],rows,total:codes.length>1?line(t('repTotal'),b.bks):null};
}
function _scbSub(d,o){
  const r=o.sid?_scbRides(d).find(x=>x.sid===o.sid):null;
  const w=r?_scbRideTxt(r):o.from||o.to?[o.from&&shortDate(o.from),o.to&&shortDate(o.to)].filter(Boolean).join(' – '):t('scbRideAll');
  return[w,t((SCB_ST.find(x=>x[0]===o.fSt)||[])[1]||'scbStLive')].join(' · ');
}
function _scbHtml(d,o,b){
  const on=k=>o.secs.includes(k),out=[],cell=v=>`<bdi>${esc(String(v))||'—'}</bdi>`;
  const tile=(n,l)=>`<div class="total-item"><span class="total-num">${n}</span><span class="total-lbl">${esc(l)}</span></div>`;
  const who=new Set(b.bks.map(r=>r.e.customerId||r.c.phone||r.e.phone||r.e.name));
  if(on('summary'))out.push(`<div class="totals">${tile(who.size,t('scbAccounts'))}${tile(b.bks.length,t('scbBookings'))}${tile(b.bks.filter(r=>r.st==='in'||r.st==='done').length,t('scbColCame'))}${tile(new Set(b.bks.map(r=>r.code)).size,t('scbCodes'))}</div>`);
  if(on('codes')){const T=_scbTally(d,b);if(T.rows.length)out.push(`<h2>${esc(t('scbSecCodes'))}</h2><table><thead><tr>${T.head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${T.rows.map(r=>`<tr>${r.map((v,i)=>`<td${i===0?' class="rp-name"':''}>${cell(v)}</td>`).join('')}</tr>`).join('')}${T.total?`<tr class="rp-b8">${T.total.map((v,i)=>`<td${i===0?' class="rp-name"':''}>${cell(v)}</td>`).join('')}</tr>`:''}</tbody></table>`);}
  if(on('list')){
    const head=`<thead><tr>${b.cols.map(k=>`<th>${esc(_scbLbl(k))}</th>`).join('')}</tr></thead>`,cls=k=>k==='seq'?' class="rp-seq"':k==='name'?' class="rp-name"':'';
    const td=(k,r)=>{const v=_scbCell(k,r,d);return k==='phone'&&v?`<td><a href="tel:${esc(v)}"><bdi>${esc(v)}</bdi></a></td>`:`<td${cls(k)}>${cell(v)}</td>`;};
    const unit=t(b.acct?'scbAccounts':'scbBookings');
    b.groups.forEach(g=>out.push(`<h2>${esc(g.lbl||t('scbSecList'))} · ${esc(unit)}: ${g.rows.length}</h2><table>${head}<tbody>${g.rows.map(r=>`<tr>${b.cols.map(k=>td(k,r)).join('')}</tr>`).join('')}</tbody></table>`));
  }
  if(d.local)out.unshift(`<div class="rp-salesline">${esc(t('scbLocal'))}</div>`);
  return b.bks.length||!out.length?out.join('\n')||`<div class="rp-none">${esc(t('scbNone'))}</div>`:out.join('\n');
}
async function _scbPrint(){
  const cx=_rxCtx(),st=S._scb||(S._scb={d:null});
  if(!st.d)st.d=await _scbLoad();
  return _rxIn(cx,()=>{
    const d=st.d,o=_scbOpts(),b=_scbBuild(d,o),what=t('scbTitle');
    const body=b.bks.length?_scbHtml(d,o,b):`<div class="rp-none">${esc(t('scbNone'))}</div>`;
    const html=_reportShell({rid:'codeacc',kind:esc(what),title:esc(what),subtitle:esc(_scbSub(d,o)),maxWidth:b.cols.length>10?'1500px':'1180px',body});
    logAction(_lgw(()=>t('logPrintedReport')));_piiExport(what,b.rows.length,_piiCols(b.cols.map(_scbLbl)),'print');
    if(_openReport(html,1300,760,null)===null)toast(t('repPopupBlocked'),'info');
  });
}
function _scbListRows(d,b,o){
  const g=o.group!=='none';
  return[[...(g?[t(SCB_GROUPS.find(x=>x[0]===o.group)[1])]:[]),...b.cols.map(_scbLbl)],...b.groups.flatMap(G=>G.rows.map(r=>[...(g?[G.lbl]:[]),...b.cols.map(k=>_scbCell(k,r,d))]))];
}
function _scbFile(ext){return`ride-code-accounts_${todayStr()}.${ext}`;}
async function _scbXlsx(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const st=S._scb||(S._scb={d:null});if(!st.d)st.d=await _scbLoad();
  const d=st.d,o=_scbOpts(),b=_scbBuild(d,o),sh=[];
  if(!b.rows.length){toast(t('vrbNoRows'),'warning');return;}
  if(o.secs.includes('list')||!o.secs.includes('codes')){const L=_scbListRows(d,b,o),g=o.group!=='none';
    sh.push({name:t('scbSecList'),head:L[0],widths:[...(g?[26]:[]),...b.cols.map(k=>SCB_COLS.find(c=>c[0]===k)[2])],rows:L.slice(1),st:L.slice(1).map(()=>0),filter:1});}
  if(o.secs.includes('codes')){const T=_scbTally(d,b),rows=[...T.rows,...(T.total?[T.total]:[])];
    sh.push({name:t('scbSecCodes'),head:T.head,widths:[30,12,12,14,14,14],rows,st:rows.map((_,i)=>i===T.rows.length?5:0)});}
  _piiExport(t('scbTitle'),b.rows.length,_piiCols(b.cols.map(_scbLbl)),'export');
  _vrbXlsx(sh,_scbFile('xlsx'));
  try{logAction(_lgw(()=>_tnk('logCsvExport',b.rows.length,1).replace('{0}',t('scbTitle')).replace('{1}',String(b.rows.length))));}catch(_){}
}
async function _scbCsv(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const st=S._scb||(S._scb={d:null});if(!st.d)st.d=await _scbLoad();
  const d=st.d,o=_scbOpts(),b=_scbBuild(d,o);if(!b.rows.length){toast(t('vrbNoRows'),'warning');return;}
  _downloadCsv(_scbFile('csv'),_scbListRows(d,b,o),t('scbTitle'),b.rows.length);
}
// The dialog. code: open with that code alone ticked (a code's line on the Ride codes panel); sid: that ride alone.
function _scbOpen(sid,code){
  const o=_scbOpts();
  if(sid!==undefined){o.sid=sid&&sid!=='all'?String(sid):'';if(o.sid){o.from='';o.to='';}}
  if(code){o.cOff={};S._scbOnly=String(code);}else S._scbOnly='';
  _scbSave();_satcLoad();
  S._scb={d:null,busy:true};S._scbOn=1;_scbPaint();
  // Opened again within three minutes, the bookings and accounts just read are used again (each open read them all anew).
  const kept=S._scbKept,hit=!!(kept&&!kept.local&&Date.now()-kept.at<18e4);
  (hit?Promise.resolve(kept):_scbLoad()).then(d=>{
    if(!hit&&d&&!d.local)S._scbKept=d;
    const st=S._scb;if(!st||!S._scbOn)return; // closed meanwhile: the read must not reopen it or paint over another dialog
    st.d=d;st.busy=false;
    if(S._scbOnly){const O=_scbOpts();_scbCodes(d).forEach(c=>{if(c!==S._scbOnly)O.cOff[c]=1;});S._scbOnly='';_scbSave();}
    if(document.getElementById('scb-count'))_scbPaint();
  });
}
function _scbClose(){S._scbOn=0;_closePrintOpts();}
function _scbBd(ev,el){if(ev.target===el)_scbClose();}
function _scbSet(k,v){const o=_scbOpts();o[k]=String(v==null?'':v);if(k==='sid'&&o.sid){o.from='';o.to='';}if((k==='from'||k==='to')&&o[k])o.sid='';_scbSave();_scbPaint();}
function _scbTog(kind,k){const A=_scbOpts()[kind],i=A.indexOf(k);if(i<0)A.push(k);else A.splice(i,1);_scbSave();_scbPaint();}
function _scbTogCode(c){const o=_scbOpts();if(o.cOff[c])delete o.cOff[c];else o.cOff[c]=1;_scbSave();_scbPaint();}
function _scbAllCodes(on){const o=_scbOpts(),st=S._scb;o.cOff={};if(!on)_scbCodes(st&&st.d).forEach(c=>{o.cOff[c]=1;});_scbSave();_scbPaint();}
function _scbAllCols(on){const o=_scbOpts();o.cols=on?SCB_COLS.map(c=>c[0]):['name'];_scbSave();_scbPaint();}
function _scbReset(){S._scbO=_scbDefaults();_scbSave();_scbPaint();}
function _scbPaint(){
  if(!S._scbOn)return;
  const m=document.getElementById('print-opts-modal'),o=_scbOpts(),st=S._scb||{},d=st.d,b=d?_scbBuild(d,o):null;
  const box=(on,h,l,x)=>`<button type="button" class="rpt-row-b"${x||''} aria-pressed="${!!on}" data-on-click="${h}">${_artIcon(on?'boxOn':'boxOff',15)}<span>${esc(l)}</span></button>`;
  const btn=(on,h,l,x)=>`<button type="button" class="btn-sm ${on?'btn-primary':'btn-secondary'}" aria-pressed="${!!on}"${x||''} data-on-click="${h}">${esc(l)}</button>`;
  const fld=(l,h)=>`<label class="rpt-fld">${esc(l)}${h}</label>`;
  const sel=(k,opts,l)=>fld(l,`<select class="filter-select rpt-w100" aria-label="${esc(l)}" data-scb-f="${k}" data-on-change="${_on('_scbSet',k,_P('value'))}">${opts.map(([v,x])=>`<option value="${esc(v)}"${o[k]===v?' selected':''}>${esc(x)}</option>`).join('')}</select>`);
  const inp=(k,l)=>fld(l,`<input type="date" class="filter-select rpt-w100" aria-label="${esc(l)}" data-scb-f="${k}" value="${esc(String(o[k]||''))}" data-on-change="${_on('_scbSet',k,_P('value'))}">`);
  const cnt=new Map();if(d)d.rows.forEach(r=>{if(_scbOk({...r,code:''},{...o,cOff:{}}))cnt.set(r.code,(cnt.get(r.code)||0)+1);});
  const codes=_scbCodes(d),rides=_scbRides(d),unit=o.unit==='b'?'b':'a',all=['all',t('filterAll')];
  const keep=m.querySelector('.modal-box'),sc=keep?keep.scrollTop:0;
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_scbBd',_EV,_EL)}">
    <div class="modal-box rpt-w640 scb-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-scb">
      <div class="modal-title" id="dlgt-scb">${esc(t('scbTitle'))}</div>
      ${_rbBar('codeacc',{get:()=>_scbOpts(),set:v=>{S._scbO=_scbFix(v);_scbSave();_scbPaint();},print:()=>_scbPrint(),reopen:()=>_scbPaint()})}
      <div class="rpt-sub">${esc(t('scbSub'))}</div>
      <div class="rpt-lbl4">${esc(t('scbUnit'))}</div>
      <div class="rr-presets">${btn(unit==='a',_on('_scbSet','unit','a'),t('scbUnitA'),' data-scb-unit="a"')}${btn(unit==='b',_on('_scbSet','unit','b'),t('scbUnitB'),' data-scb-unit="b"')}</div>
      <div class="rpt-lbl4">${esc(t('scbRides'))}</div>
      <div class="rpt-gridf8">${sel('sid',[['',t('scbRideAll')],...rides.map(x=>[x.sid,_scbRideTxt(x)]),...(o.sid&&!rides.some(x=>x.sid===o.sid)?[[o.sid,shortDate(o.sid)]]:[])],t('scbRides'))}${inp('from',t('zvFrom'))}${inp('to',t('zvTo'))}</div>
      <div class="rpt-lbl4">${esc(t('scbCodes'))} <span class="rr-presets scb-all">${btn(false,_on('_scbAllCodes',1),t('scbAllOn'))}${btn(false,_on('_scbAllCodes',0),t('scbAllOff'))}</span></div>
      <div class="rpt-gridf2">${codes.length?codes.map(c=>box(!o.cOff[c],_on('_scbTogCode',c),_scbCodeTxt(d,c)+(d?' · '+(cnt.get(c)||0):''),` data-scb-code="${esc(c)}"`)).join(''):`<div class="rpt-sub">${esc(d?t('ptnNoCodes'):t('loadingLabel'))}</div>`}</div>
      <div class="rpt-lbl4">${t('repOptCols')} <span class="rr-presets scb-all">${btn(false,_on('_scbAllCols',1),t('scbAllOn'),' data-scb-cols="on"')}${btn(false,_on('_scbAllCols',0),t('scbAllOff'),' data-scb-cols="off"')}</span></div>
      <div class="rpt-gridf2">${SCB_COLS.filter(c=>c[3].includes(unit)&&(isAdmin()||!SCB_MONEY.includes(c[0]))).map(c=>box(o.cols.includes(c[0]),_on('_scbTog','cols',c[0]),t(c[1]),` data-scb="cols:${c[0]}"`)).join('')}</div>
      <div class="rpt-lbl4">${t('repOptSections')}</div>
      <div class="rpt-gridf2">${SCB_SECS.map(([k,l])=>box(o.secs.includes(k),_on('_scbTog','secs',k),t(l),` data-scb="secs:${k}"`)).join('')}</div>
      <div class="rpt-lbl6">${t('repOptFilters')}</div>
      <div class="rpt-gridf8">
        ${sel('fSt',SCB_ST.map(([v,l])=>[v,t(l)]),t('filterStatus'))}
        ${sel('fGender',[all,['female',t('genderFemale')],['male',t('genderMale')],['none',t('scbNotSet')]],t('genderLabel'))}
        ${sel('fNat',[all,['sa',t('scbSa')],['nonsa',t('scbNonSa')],['none',t('scbNotSet')]],t('nationalityLabel'))}
        ${sel('fMem',[all,['yes',t('memberYes')],['no',t('memberNo')]],t('colMember'))}
        ${sel('sort',SCB_SORTS.map(([v,l])=>[v,t(l)]),t('scbSort'))}
        ${sel('group',SCB_GROUPS.map(([v,l])=>[v,t(l)]),t('scbGroup'))}
      </div>
      <div id="scb-count" class="rpt-count" role="status">${b?`${esc(t('scbAccounts'))}: <span class="rpt-c-text">${new Set(b.bks.map(r=>r.e.customerId||r.c.phone||r.e.phone||r.e.name)).size}</span> · ${esc(t('scbBookings'))}: <span class="rpt-c-text">${b.bks.length}</span>`:esc(t('loadingLabel'))}</div>
      <div class="rpt-acts">
        <button class="btn-primary rpt-w100 scb-pdf" data-on-click="${_on('_scbPrint')}">${ICON_PRINT} ${t('expPdf')}</button>
        ${_can('export')?`<div class="rpt-pair"><button class="btn-secondary rpt-flex1 scb-xlsx" data-on-click="${_on('_scbXlsx')}">${ICON_EXPORT} Excel</button><button class="btn-secondary rpt-flex1 scb-csv" data-on-click="${_on('_scbCsv')}">${ICON_EXPORT} CSV</button></div>`:''}
        <div class="rpt-pair"><button class="btn-secondary rpt-flex1" data-on-click="${_on('_scbReset')}">${t('repOptReset')}</button><button class="btn-secondary rpt-flex1" data-on-click="${_on('_scbClose')}">${t('closeBtn')}</button></div>
      </div>
    </div>
  </div>`;
  const nb=m.querySelector('.modal-box');if(nb&&sc)nb.scrollTop=sc;
}
