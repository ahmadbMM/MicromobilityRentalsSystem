function _n6qCtOf(cid){return(S._n6qCt&&S._n6qCt.get(String(cid)))||null;}
async function _n6qCtLoad(force){
  if(!sb||S._n6qCtOff||S._n6qCtBusy)return;
  if(!force&&Date.now()-(S._n6qCtAt||0)<N6Q_CT_TTL)return;
  const t0=Date.now();
  S._n6qCtBusy=true;S._n6qCtAt=t0;
  const since=new Date(Date.now()-120*864e5).toISOString();
  // Only the rows after the last one read; whole once an hour, which drops the ones past 120 days and those deleted
  // (full review 2026-12-22, app70-11: all 120 days were read again every five minutes on every staff device).
  const inc=!force&&!!S._n6qCtAll&&S._n6qCtMax!=null&&t0-(S._n6qCtFull||0)<36e5;
  // by_hand / note (a Contacted from At risk, 20261217130000): asked for once; a database without them is read as before
  const cols=S._arHandOff?'id,customer_id,channel,at,by_name':'id,customer_id,channel,at,by_name,by_hand,note';
  let r;try{r=await _pagedAll(()=>{let q=sb.from('customer_contacts').select(cols).gte('at',since);if(inc)q=q.gt('id',S._n6qCtMax);return q.order('id');});}catch(e){r={error:e};}
  S._n6qCtBusy=false;
  if(r&&r.error&&!S._arHandOff&&/42703|PGRST204/.test(String(r.error.code||''))){S._arHandOff=true;return _n6qCtLoad(true);}
  if(!r||r.error){if(r&&_n6qMissing(r.error))S._n6qCtOff=true;return;}
  // The rows this device holds stay beside the answer: all of them on a read of the new rows, and on a whole read the
  // ones added here while it was on its way (a Contacted saved then was dropped, and the rider was back under To do).
  const got=r.data||[],ids=new Set(got.map(x=>String(x.id))),top=got.reduce((m,x)=>Math.max(m,Number(x.id)||0),0),old=[];
  (S._n6qCtAll||new Map()).forEach(l=>l.forEach(x=>old.push(x)));
  const twin=x=>got.some(y=>String(y.customer_id)===String(x.customer_id)&&y.channel===x.channel&&!y.by_hand&&Math.abs(Date.parse(y.at)-Date.parse(x.at))<12e4);
  const fresh=x=>inc||Date.parse(x.at)>=t0-5000;
  const kept=old.filter(x=>fresh(x)&&(x.id==null?!twin(x):!ids.has(String(x.id))&&(inc||Number(x.id)>top)));
  const rows=kept.concat(got);
  const last=new Map(),all=new Map();
  rows.forEach(x=>{const k=String(x.customer_id),p=last.get(k);if(!x.by_hand&&(!p||String(x.at)>String(p.at)))last.set(k,x);if(!all.has(k))all.set(k,[]);all.get(k).push(x);});
  const max=rows.reduce((m,x)=>Math.max(m,Number(x.id)||0),0);
  if(!inc)S._n6qCtFull=t0;
  S._n6qCtMax=Math.max(top,inc?S._n6qCtMax||0:0); // from the answer alone: a row saved here may sit above one another desk saved meanwhile
  const sig=rows.length+':'+max,changed=sig!==S._n6qCtSig;
  S._n6qCt=last;S._n6qCtAll=all;S._n6qCtSig=sig;
  if(!changed||S.view!=='staff')return;
  if(_pplOpen())renderCommunity();
  if(S._ah)_ahRender(true);
}
function _n6qContact(cid,ch){
  if(!cid||!sb||S._n6qCtOff)return;
  const k=String(cid),D=S._n6qCtSent||(S._n6qCtSent=new Map());if(Date.now()-(D.get(k)||0)<60000)return;D.set(k,Date.now());
  const row={customer_id:k,channel:ch||'whatsapp',at:new Date().toISOString(),by_name:S._meName||_opName()||''};
  if(!S._n6qCt)S._n6qCt=new Map();S._n6qCt.set(k,row);
  if(!S._n6qCtAll)S._n6qCtAll=new Map();if(!S._n6qCtAll.has(k))S._n6qCtAll.set(k,[]);S._n6qCtAll.get(k).push(row);
  Promise.resolve(sb.from('customer_contacts').insert({customer_id:k,channel:row.channel})).then(r=>{if(r&&r.error&&_n6qMissing(r.error))S._n6qCtOff=true;},()=>{}); // fire-and-forget
}
function _n6qCtText(cid){const r=_n6qCtOf(cid);return r?t('n6qMsgAgo').replace('{0}',_n6qAgo(r.at)).replace('{1}',r.by_name||t('scStaff')):'';}
function _n6qCtLine(cid){const s=_n6qCtText(cid);return s?`<div class="am-meta n6q-ct">${_artIcon('whatsapp',12)} ${esc(s)}</div>`:'';}

// PP15: how complete a profile is: gender, birth date, nationality, height, WhatsApp (when the list carries it), and
// Instagram for community members.
function _n6qPctParts(c){
  const p=[['gender',!!c.gender],['birth_date',!!c.birth_date],['nationality',!!_amTv(c.nationality)],['height',Number(c.height)>0]];
  if('whatsapp_same' in c)p.push(['whatsapp',c.whatsapp_same===true||(c.whatsapp_same===false&&!!c.whatsapp)]);
  if(_hasTagNow(c.id,TAG_COMMUNITY))p.push(['instagram',!!_igHandle(c)]);
  return p;
}
function _n6qPct(c){const p=_n6qPctParts(c);return Math.round(p.filter(x=>x[1]).length/p.length*100);}
function _n6qMissKeys(c){return _n6qPctParts(c).filter(x=>!x[1]).map(x=>x[0]);}
async function _n6qAskComplete(){
  const cs=[...(S.amSel||[])].map(id=>_custById(id)).filter(Boolean).map(c=>({c,miss:_n6qMissKeys(c)})).filter(x=>x.miss.length);
  if(!cs.length){toast(t('n6qAskNone'),'info');return;}
  if(!await askConfirm({title:t('n6qAskBtn'),body:esc(t('n6qAskQ').replace('{0}',String(cs.length))),confirmLabel:t('n6qAskGo'),confirmClass:'btn-primary'}))return;
  // A centred pop-up shows how far it has got, with Stop (people round 2026-12-17, item 27): four at a time, and Stop
  // lets the four on their way finish and sends no more.
  const J=S._n6qAsk={n:cs.length,i:0,done:0,stop:false,end:false,bad:0};
  _n6qAskPaint();
  let bad=null;
  for(let i=0;i<cs.length&&!J.stop;i+=4){
    await Promise.all(cs.slice(i,i+4).map(async({c,miss})=>{
      const list=_fixClean([..._flagFieldsOf(c),...miss]);
      let res;try{res=await sb.rpc('staff_flag_customer',{p_customer_id:c.id,p_fields:list,p_by:_opName()||null});}catch(e){res={error:e||{message:'failed'}};}
      J.i++;
      if(res&&res.error){bad=bad||res;J.bad++;return;}
      c.fix_fields=list;J.done++;
    }));
    _n6qAskPaint();
  }
  J.end=true;_n6qAskPaint();
  if(bad)_writeErr(bad,'ask to complete');
  if(J.done){const msg=_lgw(()=>_tnk('n6qAskDone',J.done).replace('{0}',String(J.done)));logAction(msg);toast(msg,'success');}
  S._flags=null;renderCommunity();
}
function _n6qAskStop(){const J=S._n6qAsk;if(J&&!J.end){J.stop=true;_n6qAskPaint();}}
function _n6qAskClose(){const J=S._n6qAsk;if(J&&!J.end)J.stop=true;S._n6qAsk=null;closeConfirm();}
function _n6qAskPaint(){
  const J=S._n6qAsk,m=document.getElementById('confirm-modal');if(!J||!m)return;
  const pct=J.n?Math.round(J.i/J.n*100):100;
  const line=J.end?_tnk(J.stop&&J.i<J.n?'n6qAskStopped':'n6qAskDone',J.done).replace('{0}',String(J.done)):t('n6qAskProg').replace('{0}',String(J.i)).replace('{1}',String(J.n));
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop">
    <div class="confirm-box n6q-ask-box" role="dialog" aria-modal="true" aria-labelledby="n6q-ask-t">
      <div class="chrome-dh10"><h2 class="chrome-dt" id="n6q-ask-t">${esc(t('n6qAskBtn'))}</h2></div>
      <div class="chrome-dbody"><div class="n6q-ask-line" role="status" aria-live="polite">${esc(line)}</div>
        <div class="n6q-ask-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${J.n}" aria-valuenow="${J.i}" aria-label="${esc(t('n6qAskBtn'))}"><span data-cssv="${_cssv({'--w':pct+'%'})}"></span></div>
        ${J.bad?`<div class="fup-err">${esc(t('n6qAskBad').replace('{0}',String(J.bad)))}</div>`:''}</div>
      <div class="chrome-dact">${J.end?`<button type="button" class="btn-primary" data-on-click="${_on('_n6qAskClose')}">${esc(t('closeBtn'))}</button>`:`<button type="button" class="btn-red" data-on-click="${_on('_n6qAskStop')}"${J.stop?' disabled':''}>${esc(t('n6qAskStop'))}</button>`}</div>
    </div></div>`;
}

// PP16: the Filter button's tests built once per accounts list, language, day and tag list, not on every keystroke;
// the pills' counts in one pass.
let _n6qDefKey=null,_n6qDefOut=null;
function _n6qDefsFor(){
  const cs=S.customers,key=[cs,cs?cs.length:-1,S.lang,todayStr(),S.tags,_bdgOk(),!!S._n6qCtOff,_n6qStrikeOn(),_pref('state.watch',null)]; // the watch list too: Watching's test holds it (app68-3)
  if(_n6qDefOut&&_n6qDefKey&&key.every((v,i)=>v===_n6qDefKey[i]))return _n6qDefOut;
  _n6qDefKey=key;_n6qDefOut=_amDefs();return _n6qDefOut;
}
function _n6qAmCounts(){
  const o={missing:0,fixing:0,sx:0,del:0,tags:new Map()};
  (S.customers||[]).forEach(c=>{if(!c)return;if(_amMissingOf(c).length)o.missing++;if(_flagFieldsOf(c).length)o.fixing++;if(_sxOf(c))o.sx++;if(c.deletion_requested_at)o.del++;});
  (S.customerTags||[]).forEach(ct=>{if(_tagActive(ct))o.tags.set(ct.tag_id,(o.tags.get(ct.tag_id)||0)+1);});
  return o;
}
// The Filter button's extra tests (pushed by _amDefs): last messaged, profile completeness, no-show strikes.
function _n6qDefs(){
  const out=[];
  if(!S._n6qCtOff)out.push(['n6qCt',t('n6qCtF'),[['7',t('n6qCt7')],['30',t('n6qCt30')],['no30',t('n6qCtNo30')]],(c,v)=>{
    if(!S._n6qCt){_n6qCtLoad();return true;} // until the answer comes, nobody is held back
    const r=_n6qCtOf(c.id),d=r?_ksaDayOf(r.at):'';return v==='no30'?(!d||d<_ksaDaysAgo(30)):!!d&&d>=_ksaDaysAgo(+v);}]);
  out.push(['n6qPct',t('n6qPctF'),[['lt60',t('n6qPctLt60')],['part',t('n6qPctPart')],['full',t('n6qPctFull')]],(c,v)=>{const p=_n6qPct(c);return v==='lt60'?p<60:v==='full'?p===100:p<100;}]);
  if(_n6qStrikeOn())out.push(['n6qStrike',t('n6qStrikes'),[['hit',t('n6qStrikesHit')],['any',t('n6qStrikesAny')]],(c,v)=>{const n=_n6qStrikes(c.id);return v==='hit'?n>=_n6qStrikeN():n>0;}]);
  return out;
}

// PP17: more for a selection, as tabs of the selection's dialog (_segPaint): a note on every account (staff_comments,
// kind 'customer'), wallet credit for every account (admins, the PIN once, one reason), an invitation to a Saturday ride.
function _n6qSegTabs(tab){return tab('n6qNote',t('n6qSegNote'))+(isAdmin()&&_cwOk()&&_editOk(S.staffTab)?tab('n6qWal',t('n6qSegWal')):'')+tab('n6qInv',t('n6qSegInv'));} // view-only: no Wallet tab, as the account's own wallet dialog (app46-2)
function _n6qInvSessions(){
  const today=todayStr(),up=allSessions().filter(s=>s&&String(s.session_date||s.id||'').slice(0,10)>=today&&s.status!=='closed'&&s.status!=='cancelled'&&s.status!=='deleted');
  const sat=up.filter(s=>_isCommunity(s));
  return(sat.length?sat:up).sort((a,b)=>String(a.session_date||a.id).localeCompare(String(b.session_date||b.id))).slice(0,12);
}
function _n6qSegBody(g){
  const n=g.ids.length;
  if(g.tab==='n6qNote')return`<div class="form-group"><label for="n6q-seg-note">${t('n6qSegNoteL')}</label><textarea id="n6q-seg-note" rows="3" maxlength="2000" data-on-input="${_on("_n6qSegType",'n6qNoteTxt',_P("value"))}">${esc(g.n6qNoteTxt||'')}</textarea></div>
    <div class="am-meta">${t('scHint')}</div>
    <div class="seg-acts"><button type="button" class="btn-primary" data-on-click="${_on("_n6qSegNote")}"${g.busy?' disabled':''}>${esc(t('n6qSegNoteGo').replace('{0}',n))}</button></div>`;
  if(g.tab==='n6qWal')return`<div class="form-group"><label for="n6q-seg-amt">${t('cwAmount')}</label><input id="n6q-seg-amt" type="text" data-num inputmode="decimal" min="1" max="10000" step="0.5" dir="ltr" value="${esc(g.n6qAmt||'')}" data-on-input="${_on("_n6qSegType",'n6qAmt',_P("value"))}"></div>
    <div class="form-group"><label for="n6q-seg-why">${t('cwNoteReq')}</label><input id="n6q-seg-why" type="text" maxlength="280" value="${esc(g.n6qWhy||'')}" data-on-input="${_on("_n6qSegType",'n6qWhy',_P("value"))}"></div>
    <div class="am-meta">${t('n6qSegWalHint')}</div>
    ${g.n6qLeft?`<div class="fup-err" role="alert">${esc(_tnk('n6qSegWalFail',n).replace('{0}',n))} <bdi>${esc(g.ids.map(id=>(_custById(id)||{}).name||String(id)).join(', '))}</bdi></div>`:''}
    <div class="seg-acts"><button type="button" class="btn-primary" data-on-click="${_on("_n6qSegWallet")}"${g.busy?' disabled':''}>${esc(_tnk('n6qSegWalGo',n).replace('{0}',n))}</button></div>`;
  const ss=_n6qInvSessions();
  return ss.length?`<label class="rpt-fld">${t('n6qSegInvL')}${_spk(`<select id="n6q-sess-sel" class="filter-select rpt-w100" aria-label="${esc(t('n6qSegInvL'))}" data-on-change="${_on("_n6qSegType",'n6qSess',_P("value"))}">${ss.map(s=>`<option value="${esc(s.id)}"${g.n6qSess===s.id?' selected':''}>${esc(_sessLabel(s))}</option>`).join('')}</select>`)}</label>
    <div class="am-meta">${t('n6qSegInvHint')}</div>
    <div class="seg-acts"><button type="button" class="btn-primary" data-on-click="${_on("_n6qSegInvite")}">${esc(t('n6qSegInvGo'))}</button></div>`
    :`<div class="am-meta">${t('n6qSegInvNone')}</div>`;
}
function _n6qSegType(k,v){const g=S._seg;if(g)g[k]=String(v==null?'':v);}
async function _n6qSegNote(){
  const g=S._seg;if(!g||g.busy)return;
  const body=String(g.n6qNoteTxt||'').trim().slice(0,2000);if(!body){const el=document.getElementById('n6q-seg-note');if(el)el.focus();return;}
  const k='n:'+g.ids.length;if(g.sure!==k){g.sure=k;g.sureTxt=_tnk('n6qSegNoteQ',g.ids.length).replace('{0}',g.ids.length);_segPaint();return;}
  g.sure=null;g.busy=true;_segPaint();
  let done=0;
  for(let i=0;i<g.ids.length;i+=200){
    const rows=g.ids.slice(i,i+200).map(id=>({kind:'customer',target_id:String(id),body}));
    let res;try{res=await sb.from('staff_comments').insert(rows).select('id');}catch(e){res={error:e};}
    // An older database only (bug hunt 2026-11-11, app46-6): any error naming the table, a refusal too, said "update pending"
    if(res&&res.error&&(/^(23514|PGRST205|42P01)$/.test(String(res.error.code||''))||/kind_check|staff_comments.*(does not exist|schema cache)/.test(String(res.error.message||'')))){toast(t('dbPending'),'error');break;}
    if(_writeErr(res,'bulk note'))break;
    done+=rows.length;
  }
  g.busy=false;
  if(done){g.n6qNoteTxt='';const msg=_lgw(()=>_tnk('n6qSegNoteDone',done).replace('{0}',done));logAction(msg);toast(msg,'success');S._scAt=0;_scEnsure();}
  _segPaint();
}
async function _n6qSegWallet(){
  const g=S._seg;if(!g||g.busy)return;
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  if(_roNow()){_roRefusal();return;} // view-only here (app46-2): the calls below pass the write guard (_rpcOp's free)
  const amt=Math.round(Number(g.n6qAmt)*100)/100,why=String(g.n6qWhy||'').trim();
  if(!(amt>0)||amt>10000){toast(t('cwErrAmount'),'error');return;}
  if(!why){toast(t('cwErrNote'),'error');return;}
  if(_isOffline()){toast(t('cwErrOffline'),'error');return;}
  const k='w:'+amt+':'+g.ids.length;if(g.sure!==k){g.sure=k;g.sureTxt=_tnk('n6qSegWalQ',g.ids.length,1).replace('{0}',_money(amt,{isolate:false})).replace('{1}',g.ids.length);_segPaint();return;}
  g.sure=null;g.busy=true;_segPaint();
  let done=0,failed=0,stop=false;
  // Each account's call keeps its own id for this amount and reason, so one sent again is answered as the first was;
  // the accounts credited leave the list, and the ones left are named (full review 2026-12-22, app70-2: a second
  // run after "3 failed" credited the other 47 twice).
  const ok=new Set(),ops=g.n6qOps&&g.n6qOps.k===amt+'|'+why?g.n6qOps:(g.n6qOps={k:amt+'|'+why,m:{}});
  // One approval for the whole credit (bug hunt 2026-11-11, app46-3): asked per account, a manager's limit never met the total.
  // Its answer goes with every call; one the server no longer takes (a long list) is asked again through _gatedRpc.
  const what=t('n6qSegWal'),opt={kind:'refund',amount:Math.round(amt*g.ids.length*100)/100};
  let held=null;
  for(const id of g.ids){
    if(stop)break;
    const fn=a=>{held=a;return _rpcOp('staff_wallet_change',{p_customer:id,p_amount:amt,p_method:'none',p_note:why,p_session:null,...a,p_op_id:ops.m[id]||(ops.m[id]=_opId())},true);};
    let r=null;
    if(held){try{r=await fn(held);}catch(e){r={error:e};}if(r&&r.error&&/PIN_REQUIRED|MANAGER_REQUIRED/.test(String(r.error.message||''))){held=null;r=null;}}
    if(!r)r=await _gatedRpc(what,fn,opt);
    if(r===null){stop=true;break;}
    if(r.error){failed++;if(_rpcAbsent(r.error)||/ADMIN_ONLY|CAP_REFUND/.test(String(r.error.message||''))){toast(_cwSay(r.error),'error');stop=true;}continue;}
    done++;ok.add(id);
  }
  g.busy=false;
  const left=g.ids.filter(id=>!ok.has(id));
  if(done&&left.length){g.ids=left;g.n6qLeft=true;}else if(!left.length){g.n6qOps=null;g.n6qLeft=false;}
  if(done){const msg=_lgw(()=>_tnk('n6qSegWalDone',done,1).replace('{0}',_money(amt,{isolate:false})).replace('{1}',done));logAction(_lgw(()=>`${_lgwV(msg)} · ${why}`),{k:'wallet',e:'customer',amt:amt*done});toast(msg,'success');if(!left.length){g.n6qAmt='';g.n6qWhy='';}}
  if(failed)toast(_tnk('n6qSegWalFail',failed).replace('{0}',failed),'error');
  _cwLoad(true).catch(()=>{});_segPaint();
}
// The invitation is written into the selection's message tab, in each rider's language, and sent from there one chat at a time.
// The ride's name, day and time are written in the message's language too (bug hunt 2026-11-11, app46-4): they were the
// staffer's, an English date inside an Arabic message. A language whose text is not on this device is sent in English, whole.
function _n6qInvText(s,lang){
  const K='n6qInvMsg',own=(LANG[lang]&&LANG[lang][K])||(typeof LANG_STAFF!=='undefined'&&LANG_STAFF[lang]&&LANG_STAFF[lang][K]),use=own?lang:'en';
  const was=S.lang;let nm,dt,tm;
  try{S.lang=use;nm=_evName(s);dt=shortDate(String(s.session_date||s.id).slice(0,10));tm=sessionTime(s)||'';}finally{S.lang=was;}
  return String(own||LANG.en[K]||'').replace('{0}',nm).replace('{1}',dt).replace('{2}',tm).replace('{3}',CA_SITE+'/reserve');
}
async function _n6qSegInvite(){
  const g=S._seg;if(!g||g.busy)return;
  const ss=_n6qInvSessions(),s=ss.find(x=>x.id===g.n6qSess)||ss[0];if(!s)return;
  const langs=new Set([S.lang||'en',..._segReach().to.map(x=>_segLang(x.c))]);
  // Each language's strings first: a staff device holds only its own language's, and the others' came out in English.
  g.busy=true;try{await Promise.all([...langs].map(l=>Promise.resolve(loadLangPack(l)).catch(()=>false)));}finally{g.busy=false;}
  if(S._seg!==g)return;
  // An invitation to a session they have not booked is marketing: news, which goes only to riders who agreed to hear it
  // (ride_news, PDPL), with the way to stop it (2026-11-10: sent as an update about their ride, it reached everyone).
  g.kind='news';g.texts={};
  langs.forEach(l=>{g.texts[l]=_bkFirst(_n6qInvText(s,l));}); // the booking app's link is its first link (app49-1), as every prepared message's
  g.tab='msg';_segPaint();
}

// PP18: Members shows what a member is: member since, community rides, followers and the Saturday ladder's level.
const N6Q_SAT_LADDER=[1,2,3,5,10,25,50,100];
function _n6qMemCell(c){
  const ct=_ctRowsFor(c.id).find(x=>x.tag_id===TAG_COMMUNITY&&_tagActive(x)),since=ct&&Number(ct.added_at)>_TS_FLOOR?shortDate(_ksaDayOf(Number(ct.added_at))):'—';
  const comm=_amStOf(c).commRides,lvl=N6Q_SAT_LADDER.filter(n=>comm>=n).length,ig=_igNum(c.id);
  return`<div class="n6q-mem"><span class="am-meta">${esc(t('n6qMemSince').replace('{0}',since))}</span><span class="am-meta">${esc(t('n6qCommRides').replace('{0}',String(comm)))}</span><span class="am-meta">${esc(t('n6qSatLvl').replace('{0}',String(lvl)).replace('{1}',String(N6Q_SAT_LADDER.length)))}</span>${_igChipHtml(c)}</div>`; // the coloured followers chip, as on every account row (against the community average)
}

// PP19: clearer figures in the account window: the no-show rate over the last rides and rides booked for others apart.
function _n6qAhFacts(rows,a){
  const nm=String(a&&a.name||'').trim().toLowerCase(),done=rows.filter(x=>x.status==='done');
  const forOthers=done.filter(x=>String(x.name||'').trim().toLowerCase()!==nm).length;
  const last=rows.filter(x=>x.status==='done'||x.status==='noshow').sort((p,q)=>String(q.sessionDate||'').localeCompare(String(p.sessionDate||''))).slice(0,10);
  const ns=last.filter(x=>x.status==='noshow').length;
  return[
    last.length?t('n6qNsRate').replace('{0}',String(ns)).replace('{1}',String(last.length)):'',
    forOthers?t('n6qOwnOthers').replace('{0}',String(done.length-forOthers)).replace('{1}',String(forOthers)):'',
  ];
}

// OT03: no-show strikes (Settings > Business, off until switched on): the no-shows in the last N days, against the limit.
function _n6qStrikeOn(){return _biz('ns_strikes_on',false)===true;}
function _n6qStrikeN(){return _bizN('ns_strikes_n',3,1,20);}
function _n6qStrikeDays(){return _bizN('ns_strikes_days',90,7,365);}
function _n6qStrikes(cid){const from=_ksaDaysAgo(_n6qStrikeDays());return(_ahByCust().get(String(cid))||[]).filter(x=>x.status==='noshow'&&String(x.sessionDate||'')>=from).length;}

// OT09: a late cancel or a no-show can cost a set amount from the wallet (Settings > Business, off until switched on),
// never a card. Staff charge it from the account window, and give it back (waive) the same way; nothing is taken by itself.
function _n6qFeeOn(){return _biz('late_fee_on',false)===true;}
function _n6qFeeAmt(kind){return _bizN(kind==='noshow'?'late_fee_noshow':'late_fee_cancel',0,0,1000);}
function _n6qFeeHours(){return _bizN('late_fee_hours',24,1,72);}
function _n6qStartMs(e){
  const s=_sessGet(e.sessionId),d=String(e.sessionDate||(s&&s.session_date)||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;
  const m=String((parseSlots(s&&s.bike_slots)||{})._time||'').match(/(\d{1,2}):(\d{2})/);
  return Date.parse(`${d}T${m?m[1].padStart(2,'0'):'18'}:${m?m[2]:'00'}:00+03:00`);
}
function _n6qFeeKind(e){
  if(e.status==='noshow')return'noshow';
  if(e.status==='cancelled'&&e.cancelledBy==='customer'&&e.cancelledAt){const st=_n6qStartMs(e);if(st&&Date.parse(e.cancelledAt)>=st-_n6qFeeHours()*36e5)return'late_cancel';}
  return'';
}
function _n6qFeeRetry(cid){_n6qFeeLoad(String(cid),true);if(S._ah)_ahRender(true);}
async function _n6qFeeLoad(cid,force){
  const F=S._n6qFee;if(!sb||(F&&F.cid===cid&&(F.busy||(!force&&Date.now()-F.at<6e4))))return;
  const cur=S._n6qFee={cid,at:Date.now(),busy:true,map:(F&&F.cid===cid&&F.map)||null,off:!!(F&&F.off)};
  let r;try{r=await sb.rpc('staff_wallet_fees',{p_customer:cid});}catch(e){r={error:e};}
  cur.busy=false;
  if(r&&r.error){if(_n6qMissing(r.error))cur.off=true;else cur.err=true;} // said on the row with Try again: it stayed on Loading (full review 2026-12-22, app70-9)
  else cur.map=new Map((Array.isArray(r.data)?r.data:[]).map(x=>[String(x.booking_id),Number(x.held)||0]));
  // Read for every account window now (a fee taken shows whatever became of its booking): drawn again only when there
  // is a fee to show, or the fees' lines are up waiting for it.
  if(S._n6qFee===cur&&S._ah&&S._ah.custId===cid&&((cur.map&&cur.map.size)||document.querySelector('.n6q-fees')))_ahRender(true);
}
function _n6qFeeHtml(cid){
  if(!_cwOk())return'';
  // Charge keeps every condition (fees on, the last 30 days, a price, still a no-show or a late cancel, a fee set). A fee
  // taken stays given back from here whatever became of the booking since (2026-11-10: checked in after all, the switch
  // turned off, made free or a month gone, its Waive went with it and the money stayed taken): those rows offer Waive alone.
  const from=_ksaDaysAgo(30),mine=_ahByCust().get(cid)||[];
  const due=_n6qFeeOn()?mine.filter(e=>String(e.sessionDate||'')>=from&&!_isRace(_sessGet(e.sessionId))&&_bookingAmount(e)>0).map(e=>({e,k:_n6qFeeKind(e)})).filter(x=>x.k&&_n6qFeeAmt(x.k)>0):[];
  if(mine.length)_n6qFeeLoad(cid);
  const F=S._n6qFee&&S._n6qFee.cid===cid?S._n6qFee:null,adm=isAdmin();
  const dueIds=new Set(due.map(x=>String(x.e.id)));
  const list=[...due,...(F&&F.map?mine.filter(e=>!dueIds.has(String(e.id))&&(F.map.get(String(e.id))||0)>0).map(e=>({e,k:_n6qFeeKind(e)})):[])];
  if(!list.length)return'';
  const line=({e,k})=>{const held=F&&F.map?F.map.get(String(e.id))||0:0,amt=_n6qFeeAmt(k);
    return`<div class="cw-sec-row n6q-fee"><span>#${esc(String(e.queueNum??''))} · ${esc(shortDate(String(e.sessionDate||'')))}${k?` · ${esc(t(k==='noshow'?'statusNoshow':'n6qLateCancel'))}`:''}${held>0?` · <strong>${esc(t('n6qFeeTaken').replace('{0}',_money(held,{isolate:false})))}</strong>`:''}</span>
      ${!adm?'':F&&F.off?`<span class="am-meta">${t('dbPending')}</span>`:F&&F.err&&!F.map&&!F.busy?`<span class="am-meta" role="alert">${t('errConnection')}</span> <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_n6qFeeRetry",cid)}">${t('retryBtn')}</button>`:!F||!F.map?`<span class="am-meta">${t('loadingLabel')}</span>`
        :held>0?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_n6qFeeGo",e.id,true)}">${t('n6qFeeWaive')}</button>`
        :!k?'':`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_n6qFeeGo",e.id,false)}">${esc(t('n6qFeeCharge').replace('{0}',_money(amt,{isolate:false})))}</button>`}</div>`;};
  return`<div class="bdg-strip-sec n6q-fees"><div class="bdg-strip-h">${t('n6qFees')}</div>${list.map(line).join('')}</div>`;
}
async function _n6qFeeGo(id,waive){
  const e=_qGet(id);if(!e)return;
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  if(_roNow()){_roRefusal();return;}
  if(_isOffline()){toast(t('cwErrOffline'),'error');return;}
  // A waive gives back what was taken (the approval asks on that amount); today's fee setting may differ, or not apply any more.
  const k=_n6qFeeKind(e),F=S._n6qFee,held=F&&F.cid===String(e.customerId)&&F.map?F.map.get(String(id))||0:0,amt=waive?held:_n6qFeeAmt(k);
  const r=await _gatedRpc(t(waive?'n6qFeeWaive':'n6qFees'),a=>sb.rpc('staff_wallet_fee',{p_booking_id:id,p_waive:!!waive,...a}),{kind:'refund',amount:amt});
  if(r===null)return;
  if(r.error){const m=String(r.error.message||'');toast(_n6qMissing(r.error)?t('dbPending'):/FEE_/.test(m)?t('n6qFeeRefused'):_cwSay(r.error),'error');return;}
  const took=Number(r.data&&r.data.amount)||0;
  logAction(_lgw(()=>`${t(waive?'n6qFeeWaive':'n6qFees')}: #${e.queueNum} ${e.name} · ${_money(took,{isolate:false})}`),{k:'wallet',e:'booking',id,amt:waive?took:-took});
  haptic();toast(t(waive?'n6qFeeWaived':'n6qFeeDone').replace('{0}',_money(took,{isolate:false})),'success');
  if(S._n6qFee)S._n6qFee.at=0;
  _cwLoad(true).catch(()=>{});
  if(S._ah&&e.customerId){S._n6qFee=null;_n6qFeeLoad(String(e.customerId));}
}
// The account window's lines from this round, under the community line: last messaged, profile completeness, strikes, fees.
function _n6qAhExtra(c){
  if(!c)return'';
  _n6qCtLoad();
  const ct=_n6qCtText(c.id),p=_n6qPct(c),miss=_n6qMissKeys(c);
  const str=_n6qStrikeOn()?(()=>{const n=_n6qStrikes(c.id),lim=_n6qStrikeN();return`<div class="cw-sec-row n6q-strk${n>=lim?' n6q-hot':''}"><span>${esc(_tnk('n6qStrikesLine',_n6qStrikeDays(),2).replace('{0}',String(n)).replace('{1}',String(lim)).replace('{2}',String(_n6qStrikeDays())))}</span>${n>=lim?`<span class="n6q-chip">${esc(t('n6qStrikesHit'))}</span>`:''}</div>`;})():'';
  return`<div class="bdg-strip-sec n6q-ahx">
    ${ct?`<div class="cw-sec-row n6q-ct">${_artIcon('whatsapp',13)} <span>${esc(ct)}</span></div>`:''}
    <div class="cw-sec-row n6q-pct"><span>${esc(t('n6qPctLine').replace('{0}',String(p)))}</span>${miss.length?`<span class="am-meta">${esc(miss.map(k=>{const x=FIX_FIELDS.find(y=>y.k===k);return x?t(x.key):k;}).join(', '))}</span>`:''}</div>
    ${str}
  </div>${_n6qFeeHtml(String(c.id))}`;
}
