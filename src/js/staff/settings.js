// ── Search operators (staff round s10, second batch "extras", 2026-11-11) ──
// For desktop staff, in Ctrl K and the list searches (Bookings, People and its pickers, the office lists' box): tag:vip,
// type:road, status:waiting|onbike|done|noshow|waitlist|late|runninglate, paid:yes|no, size:m, session:<date or title>, phone:, email:,
// beside any words; each must match. A value with spaces goes in quotes (session:"social ride"). A word before a colon
// that is no operator stays text (10:30), and an operator still empty while it is typed asks nothing. Arabic names: وسم
// نوع حالة مدفوع مقاس جلسة هاتف/جوال بريد; ينتظر راكب انتهى غائب احتياط; نعم/لا; session:today or اليوم. An account
// answers a booking's operator (type, status, paid, size, session) through its own bookings: People with status:noshow
// session:2026-11-14 lists who did not come that night. The core asks for this by a built name (_sqOf), so it rides in
// Settings' part, which every account fetches; until it is in, a query is plain text. Never on a rider's screen.
const SQ_K={tag:'tag',type:'type',bike:'type',status:'status',paid:'paid',size:'size',session:'session',ride:'session',phone:'phone',mobile:'phone',email:'email',
  'وسم':'tag','نوع':'type','حالة':'status','مدفوع':'paid','مقاس':'size','جلسة':'session','هاتف':'phone','جوال':'phone','بريد':'email'};
const SQ_ST={waiting:'waiting',onbike:'active',active:'active',riding:'active',done:'done',returned:'done',noshow:'noshow',waitlist:'waitlist',cancelled:'cancelled',canceled:'cancelled',
  'ينتظر':'waiting','راكب':'active','انتهى':'done','غائب':'noshow','احتياط':'waitlist','ملغى':'cancelled',late:'late','متأخر':'late',runninglate:'rlsaid','saidlate':'rlsaid','سيتأخر':'rlsaid'};
const SQ_YN={yes:1,y:1,true:1,'نعم':1,no:0,n:0,false:0,'لا':0};
function _sqFold(o){const m={};for(const k in o)m[_dkXF(k).replace(/[\s_-]/g,'')]=o[k];return m;}
function _sqParse(q){
  q=String(q||'');if(S.view!=='staff'||q.indexOf(':')<0)return null;
  const C=_sqParse.c||(_sqParse.c=new Map());if(C.has(q))return C.get(q);
  const K=_sqParse.k||(_sqParse.k=_sqFold(SQ_K)),ops=[];let hit=0;
  const txt=q.replace(/(^|\s)([^\s:"]+):(?:"([^"]*)"?|(\S*))/g,(m,sp,k,v1,v2)=>{const o=K[_dkXF(k)];if(!o)return m;hit=1;const v=_dkXF(String(v1??v2??'').trim());if(v)ops.push([o,v]);return sp;}).replace(/\s+/g,' ').trim();
  const P=hit?{q:txt,ops,b:e=>!!e&&ops.every(([k,v])=>_sqB1(k,v,e)),a:c=>_sqA(ops,c),r:o=>_sqR(ops,o||{})}:null;
  if(C.size>60)C.clear();C.set(q,P);return P;
}
// A tag by its name or its id (tag_vip is vip), held now.
function _sqTag(cid,v){
  if(!cid)return false;const tm=_tagsById(1);
  const is=(id,g)=>_dkXF(id).replace(/^tag_/,'').startsWith(v)||!!(g&&_dkXF(g.name).includes(v));
  return _ctRowsFor(cid).some(ct=>_tagActive(ct)&&is(ct.tag_id,tm[ct.tag_id]))||(_hasTagNow(cid,TAG_BBG)&&(S.tags||[]).some(g=>g.id!==TAG_BLACKLIST&&is(g.id,g)));
}
function _sqDay(v,d){if(!d)return false;if(v==='today'||v===_dkXF('اليوم'))return d===todayStr();return d.includes(v)||_dkXF(shortDate(d)).includes(v);}
function _sqB1(k,v,e){
  const n=x=>_dkXF(x).replace(/[\s_-]/g,''),w=v.replace(/[\s_-]/g,'');
  if(k==='tag')return _sqTag(e.customerId,v);
  if(k==='type'){const ty=e.typePreference||'';return n(ty).includes(w)||n(typeLabel(ty)).includes(w);}
  if(k==='status'){const s=(_sqParse.s||(_sqParse.s=_sqFold(SQ_ST)))[w];return s==='late'?_ltrMin(e)!=null:s==='rlsaid'?e.status==='waiting'&&(!!_rlMin(e)||_srlOn(e)):e.status===(s||w);} // late: checked in late (Late arrivals)
  if(k==='paid'){const y=(_sqParse.y||(_sqParse.y=_sqFold(SQ_YN)))[w];return y===1?!!e.paid:y===0?_brOwes(e):true;}
  if(k==='size')return n(e.size)===w;
  if(k==='session'){const s=_sessGet(e.sessionId);return _sqDay(v,String(e.sessionDate||(s&&s.session_date)||'').slice(0,10))||!!(s&&(_dkXF(s.title).includes(v)||_dkXF(_evName(s)).includes(v)));}
  if(k==='phone')return _phoneHit(e.phone,v);
  if(k==='email')return _dkXF(e.email).includes(v)||(_isRelay(e.email)&&_dkXF(_bookEmail(e)).includes(v));
  return true;
}
// An account: its tags, its numbers and emails; any other operator through one of its bookings that answers them all.
function _sqA(ops,c){
  if(!c)return false;const bo=[];
  for(const[k,v]of ops){
    if(k==='tag'){if(!_sqTag(c.id,v))return false;}
    else if(k==='phone'){if(!_phoneHit(c.phone,v)&&!(c.whatsapp&&_phoneHit(c.whatsapp,v)))return false;}
    else if(k==='email'){if(![c.email,c.apple_email].some(x=>x&&_dkXF(x).includes(v)))return false;}
    else bo.push([k,v]);
  }
  return !bo.length||_sqOfC(c.id).some(e=>bo.every(([k,v])=>_sqB1(k,v,e)));
}
function _sqOfC(cid){
  const Q=getQueue(),o=_sqOfC;
  if(o.q!==Q||o.n!==Q.length){o.m=new Map();Q.forEach(e=>{const k=e.customerId&&String(e.customerId);if(k){if(!o.m.has(k))o.m.set(k,[]);o.m.get(k).push(e);}});o.q=Q;o.n=Q.length;}
  return o.m.get(String(cid))||[];
}
// A list's own row: {ph: numbers, em: emails, cid: its account, st: its status}; what the row lacks, its account answers.
function _sqR(ops,o){
  const c=o.cid?_custById(o.cid):null;
  return ops.every(([k,v])=>k==='phone'&&o.ph?o.ph.some(p=>_phoneHit(p,v)):k==='email'&&o.em?o.em.some(x=>x&&_dkXF(x).includes(v))
    :k==='status'&&o.st!=null?_dkXF(o.st).replace(/[\s_-]/g,'').includes(v.replace(/[\s_-]/g,'')):!!c&&_sqA([[k,v]],c));
}
// A WhatsApp chat opened to a rider (s10b, extras): one line in the shared log (logAction, with its client id), kind
// 'whatsapp', on the booking it was about (a roster row, a reminder, a waitlist offer, the Saturday envelope) or else the
// account, labelled "WhatsApp: <the template, or message> · <name>". src: the link tapped - its _piiUse arguments, a
// data-wa-t (a template id from TPL or a language key) / data-wa-c (account) / data-wa-b (booking) on it or around it, the
// roster row it sits in - or {t, c, b} from a helper that opens the chat itself. Neither: the account holding the number.
// A share with no number (wa.me/?text=) is not a message to a rider and is not logged.
function _waLog(url,src){
  if(S.view!=='staff')return;
  const m=String(url||'').match(/^https:\/\/wa\.me\/\+?(\d{6,16})/);if(!m)return;
  const ph=m[1];let o={};
  if(src&&src.nodeType===1){
    const g=k=>{const x=src.closest('[data-wa-'+k+']');return x?x.getAttribute('data-wa-'+k):'';};
    o={t:g('t'),c:g('c'),b:g('b')};
    try{const a=JSON.parse(src.getAttribute('data-on-click')||'[]'),p=Array.isArray(a[0])?a.find(x=>Array.isArray(x)&&x[0]==='_piiUse'):a[0]==='_piiUse'?a:null;if(p){o.c=o.c||p[3];o.b=o.b||p[4];}}catch(_){} // the link's own record of the tap
    if(!o.b&&!o.c){const r=src.closest('[data-id]');if(r&&_qGet(r.getAttribute('data-id')))o.b=r.getAttribute('data-id');}
  }else o=src||{};
  const e=o.b?_qGet(o.b):null,c=e?null:(o.c&&_custById(o.c))||(S.customers||[]).find(x=>x&&!x.merged_into&&(_waDigits(_waNum(x))===ph||_waDigits(x.phone)===ph))||null;
  const tp=o.t?_tplDef(o.t):null,nm=(e&&e.name)||(c&&(c.name||c.email))||'+'+ph;
  if(e)_wamSet(e); // the booking keeps who messaged last, and when (bkx 22)
  logAction(_lgw(()=>`WhatsApp: ${tp?t(tp[1]):o.t?t(o.t):t('walMsg')} · ${nm}`),e?{k:'whatsapp',e:'booking',id:e.id}:c?{k:'whatsapp',e:'account',id:c.id}:{k:'whatsapp'});
  if(S._ah)setTimeout(()=>{if(S._ah){S._ah.sig=null;_ahRender();}},0); // its Messages sent, once the tap has opened the chat
}
// The WhatsApp mark (bkx 22, 2026-12-08): the booking keeps who last opened its rider's chat and when (queue_entries.wa_by /
// wa_at, 20261208237000), so two desks do not message the same rider. Written from _waLog, which every wa.me tap and every
// helper that opens a chat passes through; the row's icon and the ⋯ pop-up say it (_wamTxt), and the live channel carries
// it to the other devices as any column. Nothing is written before the column is on the database.
function _wamSet(e){
  if(!sb||e.waAt===undefined||(_qCols&&!_qCols.includes('wa_at')))return;
  const was=[e.waAt,e.waBy],at=new Date().toISOString(),by=_opName()||null,back=()=>{if(e.waAt===at){e.waAt=was[0];e.waBy=was[1];}};
  e.waAt=at;e.waBy=by;
  setTimeout(()=>{if(S.view==='staff'&&S.staffTab==='queue')_qPaintSoon();},0); // once the tap has opened the chat
  try{sb.from('queue_entries').update({wa_at:at,wa_by:by}).eq('id',e.id).then(r=>{if(r&&r.error)back();},back);}catch(_){back();} // fire-and-forget: a mark that could not be saved is taken back, without a word
}
function _wamTxt(e){return e&&e.waAt?[t('wamDone'),e.waBy,fmtStamp(e.waAt)].filter(Boolean).join(' · '):'';}
function _gsHits(q){
  const raw=String(q||'').trim();
  // A command bar too (2026-11-06, ST06): empty, it lists the last things opened and the actions; one letter on, the sections
  // and actions whose name matches come first. Only what this account may open or change is offered.
  if(!raw)return _n6tIdle();
  const P=_sqParse(raw); // search operators (s10b): bookings and accounts only, each answering them all and the words beside them
  const cmds=P?[]:_n6tCmds().filter(c=>_dkXF(c.l+' '+(c.a||'')).includes(_dkXF(raw))).slice(0,8); // its name, or an alias (s10: the other language's name)
  if(raw.length<2)return cmds.length?cmds:null;
  const ql=_dkXF(raw),qn=ql.replace(/^#/,''),adm=isAdmin(),out=cmds.slice(),today=todayStr(); // folded both sides (the staff review, 2026-10-28)
  const has=v=>v!=null&&_sxHit(v,ql);
  const dayOf=e=>String(e.sessionDate||'').slice(0,10);
  // bookings: tonight's first, then the newest night. Front Desk never sees the Saturday side (the
  // roster's rule, 2026-10-05): those bookings are not found here either. Each kind is searched only
  // where the account has the section it opens in (2026-10-07): a role without Bookings (mechanic,
  // cashier) was offered bookings, and a pick sent it to its first section with nothing open.
  // Accounts, bikes, items and sessions follow the sections the account has, not the admin role (2026-11-06, ST01): a manager
  // with People and Inventory found no account, bike or item.
  const okQ=_deskTabOk('queue'),okInv=_deskTabOk('inventory'),okPpl=_deskTabOk('community'),okSs=_deskTabOk('sessions');
  if(okQ)getQueue().filter(e=>e.status!=='removed'&&!(!adm&&_apprSessIds.has(e.sessionId))&&(P?_searchHit(e,raw):(_sxHit([e.name,e.email],ql)||_phoneHit(e.phone,raw)||String(e.queueNum)===qn||_matchesRef(e,ql))))
    .sort((a,b)=>((dayOf(b)===today)-(dayOf(a)===today))||dayOf(b).localeCompare(dayOf(a))||(a.queueNum-b.queueNum))
    .slice(0,P?8:5).forEach(e=>out.push({k:'gsKindBooking',l:`#${e.queueNum} ${e.name||''}`,m:[shortDate(dayOf(e)),_own(STATUS_KEY,e.status)?t(_stKey(e)):''].filter(Boolean).join(' · '),go:['_gsGo','booking',e.id]}));
  {
    if(okPpl)_sxTop((S.customers||[]).filter(c=>(!P||!c.merged_into)&&_dkXAcctHit(c,raw)),P?P.q:raw,P?6:4)
      .forEach(c=>out.push({k:'gsKindAccount',l:c.name||c.email||'',m:(_piiShown(c.id)?fmtPhone(c.phone)||c.email:_piiMask('phone',c.phone)||_piiMask('email',c.email))||'',go:['_gsGo','acct',c.id]}));
    if(P)return out;
    if(okInv)getBikes().filter(b=>b.status!=='retired'&&(has(b.name)||String(b.bike_number??'')===qn||has(b.brand)||has(b.model))).slice(0,4)
      .forEach(b=>out.push({k:'gsKindBike',l:b.name||'',m:[typeLabel(b.type),b.size].filter(Boolean).join(' · '),go:['_gsGo','bike',b.id]}));
    if(okInv)(S.inventory||[]).filter(it=>has(it.name)||has(it.brand)).slice(0,4)
      .forEach(it=>out.push({k:'gsKindItem',l:it.name||'',m:`${Number(it.qty)||0} ${t('stockLeft')}`,go:['_gsGo','item',it.id]}));
    if(okQ||okSs)allSessions().filter(x=>x.status!=='deleted'&&!(!adm&&_apprSessIds.has(x.id))&&(has(x.title)||has(_evName(x))||String(x.session_date||x.id).includes(ql)||has(shortDate(x.session_date||x.id))))
      .sort((a,b)=>String(b.session_date||b.id).localeCompare(String(a.session_date||a.id))).slice(0,3)
      .forEach(x=>out.push({k:'gsKindSession',l:_evName(x),m:`${dayLabel(x.day)} · ${shortDate(x.session_date||x.id)}${_sgDot(x)}`,go:['_gsGo','sess',x.id]}));
  }
  _n6tMoreHits(raw,has,out);_gsOffHits(raw,has,out);
  const W=S._ws;
  if(W&&W.jobs&&_deskTabOk('workshop'))W.jobs.filter(j=>has(j.name)||_phoneHit(j.phone,raw)||has(j.bike)).slice(0,3)
    .forEach(j=>out.push({k:'gsKindWorkshop',l:j.name||'',m:[j.bike,j.service_label||j.service].filter(Boolean).join(' · '),go:['_gsGo','ws',j.id]}));
  return out;
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__gsOpen_1(event,el){S._gsQ=el.value;_gsXLbl();_debRender('gs',_gsPaint)}
function _gsOpen(){
  _ntClose();
  // focus goes back where it was when the search closes (it joins the dialogs' focus trap, 2026-10-09)
  {const ae=document.activeElement;if(ae&&ae!==document.body&&!(ae.closest&&ae.closest('#gs-panel')))S._gsRet=ae;}
  let p=document.getElementById('gs-panel');
  if(!p){p=document.createElement('div');p.id='gs-panel';document.body.appendChild(p);}
  p.innerHTML=`<div class="gs-scrim" data-on-click="${_on("_gsClose")}"></div>
    <div class="gs-box" role="dialog" aria-modal="true" aria-label="${esc(t('gsOpenBtn'))}">
      <div class="gs-field">${_artIcon('search',15)}<input id="gs-input" type="search" autocomplete="off" enterkeyhint="go" placeholder="${esc(t('gsPh'))}" aria-label="${esc(t('gsPh'))}" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="gs-results" value="${esc(S._gsQ||'')}" data-on-input="${_on("_on__gsOpen_1",_EV,_EL)}" data-on-keydown="${_on("_gsKey",_EV)}">
        <button type="button" class="gs-x" aria-label="${esc(t(S._gsQ?'clearWord':'closeBtn'))}" data-on-click="${_on("_gsX")}">&times;</button></div>
      <div id="gs-results" class="gs-results" role="listbox" aria-label="${esc(t('gsOpenBtn'))}"></div>
      <div id="gs-tips" class="gs-note gs-tips">${esc(t('sqTips'))}</div>
    </div>`;
  p.style.display='block';
  _gsXLbl();_gsPaint();_n6tGsWarm();
  setTimeout(()=>{const i=document.getElementById('gs-input');if(i){i.focus();try{i.select();}catch(_){}}},20);
}
