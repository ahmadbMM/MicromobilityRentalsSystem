const CHS_F={all:'chsAll',flag:'chsFlagged',gone:'chsDeleted',edit:'chsEditedF',mute:'chsMuted'};
const CHS_BY={self:'chsBySelf',staff:'chsByStaff',reports:'chsByReports'};
function _chsState(){return S._chs||(S._chs={rows:null,by:new Map(),low:0,end:false,maxCh:0,old:false,busy:false,again:false,err:false,missing:false,mutes:[],f:'all',q:'',who:'all',shown:'all',ed:null,hist:{},pick:'',draft:'',found:null,foundQ:'',finding:false,live:false,ch:null,t:0,tickT:0,tickGap:0,tickNext:0,readAt:0,selfAt:0,paintAt:0,fresh:0,sig:null,ppl:null,saving:false});}
function _chsOn(){return S.view==='staff'&&S.staffTab==='chat'&&!!document.getElementById('chs-log');}
function _chsFlag(x){return(Number(x.reports)||0)>0&&!x.checked_at;}
function _chsOld(x){return Date.now()-Date.parse(x.created_at)>CHS_KEEP_MS;}
function _chsNorm(s){return String(s||'').toLocaleLowerCase();}
function _chsCut(s){s=String(s||'').replace(/\s+/g,' ');return s.length>60?s.slice(0,59)+'…':s;}
function _chsDay(at){return new Date(Date.parse(at)+108e5).toISOString().slice(0,10);} // Riyadh's day (UTC+3, no summer time)
function _chsTime(at){return _riderClock(at);} // the clock the rest of staff shows, each language's own (owner rule D8; ui30, 2026-11-30)
function _chsPerson(uid){const C=_chsState(),p=S._people&&S._people[uid];return!uid?'':(C.ppl&&C.ppl[uid])||(p&&(p.name||p.email))||'';}
// the staff accounts' names, read once for this page (its own read: Team's loader lives in another part)
function _chsPeople(){
  const C=_chsState();if(C.ppl||!sb)return;C.ppl={};
  Promise.resolve(sb.rpc('staff_people')).then(r=>{if(r&&!r.error&&Array.isArray(r.data)){C.ppl=Object.fromEntries(r.data.map(p=>[p.user_id,p.name||p.email||'']));if(_chsOn())_chsPaint();}},()=>{});
}
function _chsWhoName(x){if(!x.customer_id)return t('chsTeam');const c=_custById(x.customer_id);return(c&&c.name)||String(x.customer_id);}
function _chsWho(cid){
  const c=_custById(cid);
  return c?`<button type="button" class="ca-link chs-who" data-on-click="${_on('openAccountHistory',String(c.id))}"><bdi>${esc(c.name||'—')}</bdi></button>`:`<span class="am-meta">${esc(String(cid||'—'))}</span>`;
}
// The rows the page holds: the newest pages read (ids from C.low up) and every reported one nobody has looked at.
function _chsRowsSet(){
  const C=_chsState();
  C.rows=[...C.by.values()].filter(x=>x.id>=C.low||_chsFlag(x)).sort((a,b)=>a.id-b.id);
  S._chsRep=[...C.by.values()].filter(_chsFlag);S._chsN=S._chsRep.length;S._chsCAt=Date.now();_chsRailSync();
}
function _chsPut(r){
  const C=_chsState();if(!r||r.id==null)return;
  C.by.set(r.id,{...(C.by.get(r.id)||{}),...r});
  const x=Date.parse(r.changed_at);if(x>C.maxCh)C.maxCh=x;
  _chsRowsSet();
}
// mode: 'first' (the newest page and the reported ones), 'new' (what changed since the last read), 'older' (the page before)
async function _chsLoad(mode,viaTick){
  const C=_chsState();if(!sb)return;
  if(C.busy){if(mode==='new')C.again=true;return;}
  const first=mode==='first'||C.rows===null;
  if(!first&&mode==='older'&&(C.end||!C.low))return;
  C.busy=true;
  const cols=C.old?CHS_COLS0:CHS_COLS,since=!C.old&&C.maxCh?new Date(C.maxCh-5e3).toISOString():'';
  let q=sb.from('hub_chat').select(cols);
  if(mode==='older'&&!first)q=q.lt('id',C.low).order('id',{ascending:false}).limit(CHS_PAGE);
  else if(!first&&since)q=q.gte('changed_at',since).order('changed_at',{ascending:true}).limit(1000);
  else q=q.order('id',{ascending:false}).limit(CHS_PAGE);
  let a,b,w;
  try{[a,b,w]=await Promise.all([q,
    mode==='older'&&!first?null:sb.from('hub_chat_members').select('customer_id,muted_until,muted_at').not('muted_until','is',null),
    first?sb.from('hub_chat').select(cols).gt('reports',0).is('checked_at',null).order('id',{ascending:false}).limit(100):null]);}catch(e){a={error:e||{message:'failed'}};}
  C.busy=false;C.readAt=Date.now();
  const code=String(a&&a.error&&a.error.code||'');
  if(code==='42703'&&!C.old){C.old=true;return _chsLoad('first');} // a database before 20261120233000: no changed_at, no edits
  C.missing=code==='PGRST205'||code==='42P01';
  let got=false;
  if(a&&!a.error&&Array.isArray(a.data)){
    C.err=false;
    const hi=C.rows&&C.rows.length?C.rows[C.rows.length-1].id:0,rows=[...a.data,...((w&&!w.error&&Array.isArray(w.data))?w.data:[])];
    for(const r of rows){
      const was=C.by.get(r.id);
      if(!was||JSON.stringify(was)!==JSON.stringify({...was,...r})){C.by.set(r.id,{...(was||{}),...r});got=true;if(!first&&!was&&r.id>hi&&r.customer_id)C.fresh++;}
      const x=Date.parse(r.changed_at);if(x>C.maxCh)C.maxCh=x;
    }
    if(first||mode==='older'){const ids=a.data.map(r=>r.id);if(ids.length)C.low=C.low&&!first?Math.min(C.low,...ids):Math.min(...ids);if(a.data.length<CHS_PAGE)C.end=true;}
    if(first&&!a.data.length)C.low=0;
    if(!first&&mode==='new'&&!C.old&&a.data.length>=1000)C.again=true; // a burst over a thousand changes: read on
    _chsRowsSet();
  }else if(!C.missing)C.err=true;
  if(b&&!b.error&&Array.isArray(b.data)&&JSON.stringify(b.data)!==JSON.stringify(C.mutes)){C.mutes=b.data;got=true;}
  if(viaTick){C.tickGap=got||Date.now()-C.selfAt<4e3?0:Math.min(3e4,Math.max(1500,C.tickGap*2));C.tickNext=Date.now()+C.tickGap;}
  if(S.view==='staff'&&S.staffTab==='chat'){if(first||C.missing||!document.getElementById('chs-log'))renderChat();else if(got||mode==='older')_chsPaint();}
  if(C.again){C.again=false;_chsLoad('new');}
}
function _chsOlder(){const C=_chsState();C.keepPos=true;_chsLoad('older');}
function _chsRetry(){const C=_chsState();C.err=false;_chsLoad('first');renderChat();} // a first read that failed, asked again (ui30)
// 'open' = until lifted, a time = until then, null = not muted (or the time has passed).
function _chsMutedOf(cid){
  const m=(_chsState().mutes||[]).find(x=>String(x.customer_id)===String(cid));if(!m||!m.muted_until)return null;
  return m.muted_until==='infinity'?'open':Date.parse(m.muted_until)>Date.now()?m.muted_until:null;
}
function _chsMuteRows(){return(_chsState().mutes||[]).filter(m=>_chsMutedOf(m.customer_id));}
function _chsShownNow(x){return!x.removed_at&&!_chsOld(x);}
function _chsShownRows(){
  const C=_chsState(),f=CHS_F[C.f]?C.f:'all',q=_chsNorm(String(C.q||'').trim());
  let R=C.rows||[];
  if(q&&C.found&&C.foundQ===String(C.q||'').trim()){const m=new Map(R.map(x=>[x.id,x]));C.found.forEach(x=>{if(!m.has(x.id))m.set(x.id,x);});R=[...m.values()].sort((a,b)=>a.id-b.id);}
  return R.filter(x=>(f==='all'||(f==='flag'?_chsFlag(x):f==='gone'?!!x.removed_at:!!x.edited_at))
    &&(C.who==='all'||(C.who==='team')===!x.customer_id)
    &&(C.shown==='all'||(C.shown==='yes')===_chsShownNow(x))
    &&(!q||_sxHit([x.body,_chsWhoName(x)],q)));
}
function _chsPills(){
  const C=_chsState(),f=CHS_F[C.f]?C.f:'all',R=C.rows||[];
  const n={all:R.length,flag:R.filter(_chsFlag).length,gone:R.filter(x=>x.removed_at).length,edit:R.filter(x=>x.edited_at).length,mute:_chsMuteRows().length};
  return Object.keys(CHS_F).filter(k=>k!=='edit'||!C.old).map(k=>`<button type="button" class="filter-pill${f===k?' active':''}" aria-pressed="${f===k}" data-on-click="${_on('_chsFilter',k)}">${esc(t(CHS_F[k]))}${_cnt(n[k])}</button>`).join('');
}
function _chsBar(){
  const C=_chsState(),sel=(k,lbl,opts)=>`<select id="chs-f-${k}" aria-label="${esc(t(lbl))}" data-on-change="${_on('_chsSet',k,_EL)}">${opts.map(([v,l])=>`<option value="${v}"${C[k]===v?' selected':''}>${esc(t(l))}</option>`).join('')}</select>`;
  const main=`<div class="filter-adv-in">${_fField(esc(t('chsWho')),sel('who','chsWho',[['all','chsWhoAll'],['mem','chsWhoMem'],['team','chsWhoTeam']]))}${_fField(esc(t('chsShown')),sel('shown','chsShown',[['all','chsAll'],['yes','chsShownYes'],['no','chsShownNo']]))}</div>`;
  return listToolbar({key:'chs',q:{v:C.q,fn:_on('_chsQ',_EL),ph:t('chsSearch'),id:'chs-q'},
    pills:`<span id="chs-pills" class="chs-pills" role="group" aria-label="${esc(t('chsRail'))}">${_chsPills()}</span>`,f:[main,'',_fS(()=>S._chs,'who shown'),renderChat]});
}
function renderChat(){
  const el=document.getElementById('tab-chat');if(!el)return;
  const C=_chsState();
  if(S._chsWantF){C.f=S._chsWantF;S._chsWantF=null;} // the bell's reported line opens the Reported filter (ui30)
  if(C.rows===null&&!C.busy&&!C.missing&&!C.err)_chsLoad('first'); // a failed read waits for Try again or the 15-second poll (it read again on every paint)
  _chsPeople();
  const head=_secHead(esc(t('chsTitle')),'',`<span id="chs-live" class="chs-live${C.live?' on':''}">${esc(t(C.live?'chsLive':'chsPoll'))}</span>`,'chs-head','chs-title')+_pplDeskHead('chat');
  if(C.missing){el.innerHTML=`${head}<div class="form-section ws-mt0 chs">${_emptyState(t('chsNoDb'))}</div>`;_chsLeave();return;}
  const can=_editOk('community');
  el.innerHTML=`${head}<div class="form-section ws-mt0 chs">${_chsBar()}
    <div class="chs-logw"><div id="chs-log" class="chs-log" role="log" aria-labelledby="chs-title" tabindex="0">${C.rows===null?(C.err?_loadErr(esc(t('chsErr')),_on('_chsRetry')):_skelHtml(4,'chs-skel')):''}</div>
    <button type="button" id="chs-new" class="chs-new" hidden data-on-click="${_on('_chsDown')}">${esc(t('chsNew'))} ${_artIcon('download',12)}</button></div>
    ${can?`<div class="chs-foot"><label for="chs-text" class="sr-only">${esc(t('chsWrite'))}</label><textarea id="chs-text" maxlength="500" rows="2" dir="auto" placeholder="${esc(t('chsWrite'))}" data-on-input="${_on('_chsType',_EL)}" data-on-keydown="${_on('_chsKey',_EV)}">${esc(C.draft||'')}</textarea><button type="button" class="btn-primary" id="chs-go" data-on-click="${_on('_chsSend')}">${esc(t('chsSend'))}</button></div>`:''}</div>`;
  C.sig=null;
  const L=document.getElementById('chs-log');
  if(L)L.addEventListener('scroll',()=>{if(C.fresh&&_chsNear(L)){C.fresh=0;_chsNewSync();}},{passive:true});
  if(C.rows!==null){_chsPaint();_chsDown();}
  _chsJoin();_chsWatch();
}
function _chsItems(){
  const C=_chsState(),out=[],none=()=>[['none',`<div class="chs-none" data-k="none">${_emptyState(t('chsNone'))}</div>`]];
  if(C.f==='mute'){const mu=_chsMuteRows();return mu.length?mu.map(m=>['u:'+m.customer_id,_chsMuteCard(m)]):none();}
  const R=_chsShownRows(),q=String(C.q||'').trim();
  if(!C.end)out.push(['more',`<div class="chs-more-w" data-k="more"><button type="button" class="btn-sm btn-secondary chs-more" data-on-click="${_on('_chsOlder')}">${esc(t('chsMore'))}</button></div>`]);
  if(q.length>=2&&!C.end&&C.foundQ!==q)out.push(['sall',`<div class="chs-more-w" data-k="sall"><button type="button" class="btn-sm btn-secondary"${C.finding?' disabled':''} data-on-click="${_on('_chsFind')}">${esc(t('chsSearchAll'))}</button></div>`]);
  let day='';
  for(const x of R){
    const d=_chsDay(x.created_at);
    if(d!==day){day=d;out.push(['d:'+d,`<div class="chs-day" data-k="d:${d}"><span>${esc(_dayWord(d)||shortDate(d))}</span></div>`]);}
    out.push(['m:'+x.id,_chsRowHtml(x)]);
  }
  return R.length?out:[...out,...none()];
}
function _chsByTxt(x){
  if(x.removed_by==='staff'&&x.removed_user&&_chsPerson(x.removed_user))return t('chsByStaffN').replace('{0}',_chsPerson(x.removed_user));
  return t(CHS_BY[x.removed_by]||'chsDeleted');
}
function _chsMuteLine(cid){const m=_chsMutedOf(cid);return m?_pill('muted',esc(m==='open'?t('chsMutedOpen'):t('chsMutedTill').replace('{0}',fmtStamp(m)))):'';}
// One action per message and ⋯ (ui30, 2026-11-30, the house rule "one action per row + ⋯"): the one shown is the likely
// next one - Keep on a reported message, Put back on a deleted one, none on the rest; Edit, Delete, the three Mute lengths
// and Lift mute are in the menu (_rowMenu).
function _chsActs(x){
  const C=_chsState(),id=x.id,team=!x.customer_id,cid=String(x.customer_id||''),mu=!team&&_chsMutedOf(cid),it=(l,act,d)=>({label:esc(t(l)),act,danger:!!d});
  const main=x.removed_at?(x.removed_by==='self'?'':'chsBack'):_chsFlag(x)?'chsKeep':''; // the member's own deletion stays (CHAT_SELF)
  const items=[C.old?null:it('chsEdit',()=>_chsEdit(id)),x.removed_at?null:it('chsDelete',()=>_chsSetRm(id,true),1),
    ...(team?[]:mu?[it('chsLift',()=>_chsMute(cid,-1))]:[[1,'chsMuteD1'],[7,'chsMuteD7'],[0,'chsMuteDOpen']].map(([d,l])=>it(l,()=>_chsMute(cid,d))))];
  const who=_chsWhoName(x);
  return`<div class="chs-acts">${main?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_chsSetRm',id,false)}">${esc(t(main))}</button>`:''}${_rowMenu('chs:'+id,items,who,who)}</div>`;
}
function _chsRowHtml(x){
  const C=_chsState(),id=String(x.id),team=!x.customer_id,flag=_chsFlag(x),n=Number(x.reports)||0,can=_editOk('community'),ed=!!C.ed&&String(C.ed.id)===id,h=C.hist[id];
  const by=x.edited_user&&_chsPerson(x.edited_user),sp=team&&_chsPerson(x.staff_user);
  const who=team?`<strong class="chs-who chs-who-team">${esc(t('chsTeam'))}</strong>${sp?`<span class="am-meta">· <bdi>${esc(sp)}</bdi></span>`:''}`:_chsWho(x.customer_id);
  const chips=(n?_pill(flag?'warning':'neutral',esc(t('chsReports').replace('{0}',n))):'')
    +(x.removed_at?_pill('muted',esc(_chsByTxt(x)),'chs-gone'):_chsOld(x)?_pill('muted',esc(t('chsOld')),'chs-old'):'')
    +(x.edited_at?`<button type="button" class="st-pill st-neutral chs-edtag" aria-expanded="${!!h}" data-on-click="${_on('_chsHist',x.id)}">${esc(by?t('chsEditedBy').replace('{0}',by):t('chsEdited'))}</button>`:'')
    +(team?'':_chsMuteLine(x.customer_id));
  const hist=!h?'':h==='load'?`<div class="chs-hist am-meta">${t('mbLoading')}</div>`:h==='err'?`<div class="chs-hist">${_loadErr(esc(t('chsErr')),_on('_chsHist',x.id,1))}</div>`
    :`<div class="chs-hist"><div class="chs-hist-h">${esc(t('chsHist'))}</div>${h.map(e=>`<div class="chs-hist-r"><span class="am-meta">${esc(fmtStamp(e.created_at))}${_chsPerson(e.staff_user)?` · <bdi>${esc(_chsPerson(e.staff_user))}</bdi>`:''}</span><p class="chs-hist-b" dir="auto">${esc(e.body_before||'')}</p></div>`).join('')}</div>`;
  const acts=can&&!ed?_chsActs(x):'';
  return`<article class="chs-msg${team?' chs-team':''}${flag?' warn':''}${x.removed_at?' off':''}" data-k="m:${id}" data-ch="${esc(id)}"><div class="chs-h">${who}<span class="chs-at">${esc(_chsTime(x.created_at))}</span>${chips}</div>${ed?_chsEdHtml(x):`<p class="chs-body" dir="auto">${esc(x.body||'')}</p>`}${hist}${acts}</article>`;
}
function _chsMuteCard(m){
  return`<article class="chs-msg" data-k="u:${esc(String(m.customer_id))}" data-chm="${esc(String(m.customer_id))}"><div class="chs-h">${_chsWho(m.customer_id)}${_chsMuteLine(m.customer_id)}</div>${_editOk('community')?`<div class="chs-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_chsMute',String(m.customer_id),-1)}">${esc(t('chsLift'))}</button></div>`:''}</article>`;
}
function _chsEdHtml(x){
  const E=_chsState().ed,v=E.text;
  return`<div class="chs-ed"><label for="chs-ed" class="chs-ed-l am-meta">${esc(t('chsEditLbl'))}</label>
    <div id="chs-ed-warn" class="chs-warn" role="alert" hidden><span>${esc(t('chsChanged'))}</span> <q id="chs-ed-now" dir="auto"></q></div>
    <textarea id="chs-ed" maxlength="500" rows="3" dir="auto" data-on-input="${_on('_chsEdType',_EL)}" data-on-keydown="${_on('_chsEdKey',_EV)}">${esc(v)}</textarea>
    <div class="chs-ed-f"><span class="am-meta" id="chs-ed-n">${v.length}/500</span><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_chsEdit',0)}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-sm btn-primary" id="chs-ed-go" data-on-click="${_on('_chsEdSave')}">${esc(t('saveBtn'))}</button></div></div>`;
}
// Draws only what changed: each item is keyed (m<id>, d<day>, more...), one whose markup is the same is left as it is,
// and the message being edited keeps its box (and the caret) whatever else is drawn. force = an item key drawn again anyway.
function _chsPaint(force){
  const L=document.getElementById('chs-log');if(!L){if(_chsOn())renderChat();return;}
  const C=_chsState();if(C.rows===null)return;
  const near=_chsNear(L),h0=L.scrollHeight,t0=L.scrollTop,items=_chsItems(),keys=items.map(x=>x[0]),ek=C.ed?'m:'+C.ed.id:'';
  const ae=document.activeElement,keep=ek&&force!==ek?L.querySelector(`[data-k="${ek}"]`):null,box=keep&&keep.querySelector('#chs-ed');
  const s0=box&&ae===box?[box.selectionStart,box.selectionEnd]:null,kids=L.children,was=C.sig;
  if(was&&kids.length===keys.length&&keys.every((k,i)=>kids[i].dataset.k===k)){
    items.forEach(([k,h],i)=>{if(k===ek&&box)return;if(was.get(k)!==h||k===force){const tp=document.createElement('template');tp.innerHTML=h;kids[i].replaceWith(tp.content.firstElementChild);}});
  }else{
    L.innerHTML=items.map(x=>x[1]).join('');
    if(box){const n=L.querySelector(`[data-k="${ek}"]`);if(n)n.replaceWith(keep);if(s0){box.focus({preventScroll:true});try{box.setSelectionRange(s0[0],s0[1]);}catch(_){}}}
  }
  // the message being edited keeps its box; its line on top (reports, deleted, edited by, muted) still follows what came
  if(box&&keep.isConnected){const it=items.find(x=>x[0]===ek),tp=document.createElement('template');if(it){tp.innerHTML=it[1];const nh=tp.content.querySelector('.chs-h'),oh=keep.querySelector('.chs-h');if(nh&&oh&&nh.outerHTML!==oh.outerHTML)oh.replaceWith(nh);}}
  C.sig=new Map(items);C.paintAt=Date.now();
  if(C.ed)_chsEdSync();
  const p=document.getElementById('chs-pills');if(p){const h=_chsPills();if(p.dataset.h!==h){p.innerHTML=h;p.dataset.h=h;}}
  if(C.keepPos){C.keepPos=false;L.scrollTop=t0+(L.scrollHeight-h0);}
  else if(near)_chsDown();
  _chsNewSync();
}
function _chsNear(L){L=L||document.getElementById('chs-log');return!L||L.scrollHeight-L.scrollTop-L.clientHeight<80;}
function _chsDown(){const C=_chsState(),L=document.getElementById('chs-log');if(L)L.scrollTop=L.scrollHeight;C.fresh=0;_chsNewSync();}
function _chsNewSync(){const b=document.getElementById('chs-new');if(b)b.hidden=!(_chsState().fresh>0);}
function _chsLiveSync(){const C=_chsState(),e=document.getElementById('chs-live');if(e){e.classList.toggle('on',!!C.live);e.textContent=t(C.live?'chsLive':'chsPoll');}}
// ── live ──
function _chsJoin(){
  const C=_chsState();if(C.ch||!sb||!sb.channel)return;
  try{
    const ch=C.ch=sb.channel('hub-chat');
    ch.on('broadcast',{event:'tick'},_chsTick).on('broadcast',{event:'staff'},_chsTick).subscribe(st=>{
      if(C.ch!==ch)return;
      const live=st==='SUBSCRIBED';
      if(live&&!C.live&&C.rows!==null)_chsLoad('new'); // joined, or joined again: what changed meanwhile
      C.live=live;_chsLiveSync();
    });
  }catch(_){C.ch=null;C.live=false;}
}
function _chsLeave(){
  const C=_chsState(),ch=C.ch;C.ch=null;C.live=false;
  if(ch)try{sb.removeChannel(ch);}catch(_){}
  if(C.t){clearInterval(C.t);C.t=0;}
  if(C.tickT){clearTimeout(C.tickT);C.tickT=0;}
}
function _chsTick(){
  const C=_chsState();if(C.tickT||!_chsOn())return;
  C.tickT=setTimeout(()=>{C.tickT=0;if(_chsOn()&&!_sbCooling())_chsLoad('new',true);},Math.max(300,C.tickNext-Date.now()));
}
function _chsWatch(){
  const C=_chsState();if(C.t)return;
  C.t=setInterval(()=>{
    if(!_chsOn()){_chsLeave();return;}
    if(Date.now()-C.paintAt>6e4)_chsPaint(); // a message that turned six hours old says so
    if(document.visibilityState!=='visible'||C.busy||C.missing||_sbCooling())return;
    if(Date.now()-C.readAt>=(C.live&&C.rows!==null?6e4:15e3))_chsLoad(C.rows===null?'first':'new'); // a first read that failed is asked again
  },5e3);
}
// ── the toolbar ──
function _chsQ(el){
  const C=_chsState();C.q=String(el&&el.value||'');if(C.foundQ!==C.q.trim()){C.found=null;C.foundQ='';}
  clearTimeout(C.qT);C.qT=setTimeout(()=>{_chsPaint();_chsDown();},150);
}
function _chsSet(k,el){const C=_chsState();C[k]=String(el&&el.value||'all');renderChat();}
function _chsFilter(k){const C=_chsState();C.f=k;C.pick='';_chsPaint();_chsDown();}
// Search all messages: the words (ilike) and the accounts whose name matches, the newest 300 of each, beside the page's own.
async function _chsFind(){
  const C=_chsState(),q=String(C.q||'').trim();if(q.length<2||!sb||C.finding)return;
  C.finding=true;_chsPaint();
  const nq=_chsNorm(q),ids=(S.customers||[]).filter(c=>_sxHit(c.name,nq)).slice(0,100).map(c=>String(c.id)),cols=C.old?CHS_COLS0:CHS_COLS;
  let a,b;
  try{[a,b]=await Promise.all([sb.from('hub_chat').select(cols).ilike('body','%'+q.replace(/[\\%_]/g,m=>'\\'+m)+'%').order('id',{ascending:false}).limit(CHS_PAGE),
    ids.length?sb.from('hub_chat').select(cols).in('customer_id',ids).order('id',{ascending:false}).limit(CHS_PAGE):null]);}catch(e){a={error:e||{message:'failed'}};}
  C.finding=false;
  if(!a||a.error){toast(t('chsErr'),'error');_chsPaint();return;}
  const m=new Map();[...(a.data||[]),...((b&&!b.error&&Array.isArray(b.data))?b.data:[])].forEach(r=>m.set(r.id,{...(C.by.get(r.id)||{}),...r}));
  C.found=[...m.values()];C.foundQ=q;_chsPaint();_chsDown();
}
// ── edit ──
function _chsEdit(id){
  const C=_chsState(),was=C.ed?'m:'+C.ed.id:'';
  if(!id){C.ed=null;if(was)_chsPaint(was);return;}
  const x=C.by.get(Number(id));if(!x||C.old)return;
  C.ed={id:x.id,text:x.body||'',was:x.body||'',cur:x.body||''};C.pick='';
  if(was&&was!=='m:'+x.id)_chsPaint(was);
  _chsPaint('m:'+x.id);
  const box=document.getElementById('chs-ed');if(box){box.focus();try{box.setSelectionRange(box.value.length,box.value.length);}catch(_){}}
}
function _chsEdType(el){const E=_chsState().ed;if(!E)return;E.text=String(el&&el.value||'');const n=document.getElementById('chs-ed-n');if(n)n.textContent=E.text.length+'/500';}
function _chsEdKey(ev){if(ev.key==='Escape'){ev.preventDefault();_chsEdit(0);}else if(ev.key==='Enter'&&(ev.ctrlKey||ev.metaKey)){ev.preventDefault();_chsEdSave();}}
// Another staffer changed the message while this one edits it: say so, with its words now; the next Save replaces them.
function _chsEdSync(force){
  const C=_chsState(),E=C.ed;if(!E)return;
  const x=C.by.get(E.id),w=document.getElementById('chs-ed-warn'),q=document.getElementById('chs-ed-now');if(!x||!w)return;
  if(force||x.body!==E.was){w.hidden=false;if(q)q.textContent=x.body||'';E.cur=x.body||'';}
}
async function _chsEdSave(){
  const C=_chsState(),E=C.ed;if(!E||C.saving)return;
  const box=document.getElementById('chs-ed'),v=String(box?box.value:E.text).trim(),x=C.by.get(E.id);
  if(!x)return;
  if(!v){if(box)box.focus();return;}
  if(v===x.body){_chsEdit(0);return;}
  C.saving=true;const go=document.getElementById('chs-ed-go');if(go)go.disabled=true;
  let r;try{r=await sb.rpc('staff_chat_edit',{p_mid:x.id,p_body:v,p_was:E.cur});}catch(e){r={error:e||{message:'failed'}};}
  C.saving=false;if(go)go.disabled=false;
  if(r&&r.error&&/CHANGED/.test(String(r.error.message||''))){
    // The message itself is read here: _chsLoad answers at once while a watcher's read is out, and the warning then
    // quoted the old words and the next Save was refused again (full review 2026-12-22, app72-10).
    let one;try{one=await sb.from('hub_chat').select(C.old?CHS_COLS0:CHS_COLS).eq('id',x.id);}catch(e){one=null;}
    const row=one&&!one.error&&Array.isArray(one.data)?one.data.find(z=>z&&z.id===x.id):null;
    if(row){_chsPut(row);if(S.view==='staff'&&S.staffTab==='chat'&&document.getElementById('chs-log'))_chsPaint();}else await _chsLoad('new');
    _chsEdSync(true);return;}
  if(_writeErr(r,'chat edit'))return;
  C.selfAt=Date.now();
  const before=x.body;
  if(r.data&&r.data.id!=null)_chsPut(r.data);
  if(C.ed&&C.ed.id===E.id)C.ed=null;
  logAction(_lgw(()=>`${t('chsRail')}: ${_chsWhoName(x)} · ${t('chsEdit')} · ${_chsCut(before)} → ${_chsCut(v)}`));
  _chsPaint('m:'+x.id);
}
async function _chsHist(id,again){
  const C=_chsState(),k=String(id);if(!sb)return;
  if(C.hist[k]&&!again){delete C.hist[k];_chsPaint('m:'+k);return;}
  C.hist[k]='load';_chsPaint('m:'+k);
  let r;try{r=await sb.from('hub_chat_edits').select('id,msg_id,body_before,body_after,staff_user,created_at').eq('msg_id',Number(id)).order('id',{ascending:false}).limit(50);}catch(e){r={error:e};}
  if(!C.hist[k])return; // closed meanwhile
  C.hist[k]=r&&!r.error&&Array.isArray(r.data)?r.data.filter(e=>String(e.msg_id)===k):'err';
  _chsPaint('m:'+k);
}
// ── the team's box, Delete / Put back / Keep, Mute ──
function _chsType(el){_chsState().draft=String(el&&el.value||'');}
function _chsKey(ev){if(ev.key==='Enter'&&(ev.ctrlKey||ev.metaKey)){ev.preventDefault();_chsSend();}}
async function _chsSend(){
  const C=_chsState(),el=document.getElementById('chs-text'),v=String(el?el.value:C.draft||'').trim();
  if(!v){if(el)el.focus();return;}
  if(C.saving)return;
  C.saving=true;const go=document.getElementById('chs-go');if(go)go.disabled=true;
  let r;try{r=await sb.rpc('staff_chat_send',{p_body:v});}catch(e){r={error:e||{message:'failed'}};}
  C.saving=false;if(go)go.disabled=false;
  if(_writeErr(r,'chat message'))return;
  C.selfAt=Date.now();C.draft='';if(el)el.value='';
  if(r.data&&r.data.id!=null)_chsPut(r.data);
  logAction(_lgw(()=>`${t('chsRail')}: ${t('chsTeam')} · ${_chsCut(v)}`));
  _chsPaint();_chsDown();
}
async function _chsSetRm(id,removed){
  const C=_chsState(),x=C.by.get(Number(id));if(!x||C.saving)return;
  const what=removed?'chsDelete':x.removed_at?'chsBack':'chsKeep';
  C.saving=true;let r;try{r=await sb.rpc('staff_chat_set',{p_mid:x.id,p_removed:!!removed});}catch(e){r={error:e||{message:'failed'}};}
  C.saving=false;
  if(_writeErr(r,'chat message'))return;
  C.selfAt=Date.now();
  if(r.data&&r.data.id!=null)_chsPut(r.data);
  logAction(_lgw(()=>`${t('chsRail')}: ${_chsWhoName(x)} · ${t(what)} · ${_chsCut(x.body)}`));
  _chsPaint('m:'+x.id);
}
// days: -1 lifts the mute, 0 = until lifted, 1 or 7 = that many days.
async function _chsMute(cid,days){
  const C=_chsState();if(C.saving)return;
  const d=Number(days)>=0?Number(days):null;
  C.saving=true;let r;try{r=await sb.rpc('staff_chat_mute',{p_customer:String(cid),p_days:d});}catch(e){r={error:e||{message:'failed'}};}
  C.saving=false;
  if(_writeErr(r,'chat mute'))return;
  C.selfAt=Date.now();
  C.mutes=(C.mutes||[]).filter(m=>String(m.customer_id)!==String(cid));
  if(r.data&&r.data.muted_until)C.mutes.push({customer_id:String(cid),muted_until:r.data.muted_until,muted_at:r.data.muted_at});
  C.pick='';
  const c=_custById(cid);
  logAction(_lgw(()=>`${t('chsRail')}: ${(c&&c.name)||cid} · ${d===null?t('chsLift'):t('chsMute')+' ('+t(d===0?'chsMuteOpen':d===1?'chsMute1':'chsMute7')+')'}`));
  _chsPaint();
}
