function _askCan(){return _editOk('community');} // People's own right: the database lets only those who may change People write Ask
function _askPaint(){if(S.view==='staff'&&S.staffTab==='ask')renderAsk();}
function _askPg(){const C=_ask().cur;return C?((C.det&&C.det.page)||C.row):null;}
// A page's or a question's text for the person reading: Arabic first to an Arabic reader, English first to everyone else.
function _askT(o){return o?(S.lang==='ar'?(o.title_ar||o.title_en):(o.title_en||o.title_ar))||'':'';}
function _askUrl(slug){return SITE_URL+'/ask/'+slug;}
// Draft, Open, Opens <date> or Closed: a live page is open inside its window.
function _askState(p){
  if(!p||p.status==='draft'||!p.status)return['draft',t('askStDraft')];
  const now=Date.now(),o=Date.parse(p.opens_at||''),c=Date.parse(p.closes_at||'');
  if(p.status==='ended'||(c&&now>=c))return['closed',t('askStClosed')];
  if(o&&now<o)return['soon',t('askStSoon').replace('{0}',fmtStamp(p.opens_at))];
  return['open',t('askStOpen')];
}
// My interests (2026-11-18, migration 20261118210300): the one list of keys, in its order, and each one's name; the same
// keys as the database's _interest_keys() and member-hub.js's INT_KEYS.
const INT_K={saturday:'intSaturday',circuit:'intCircuit',road:'intRoad',petromin:'intPetromin',women:'intWomen',learn:'intLearn',runs:'intRuns',races:'intRaces',swim:'intSwim',yoga:'intYoga',farm:'intFarm',charity:'intCharity'};
function _intName(k){return INT_K[k]?t(INT_K[k]):String(k||'');}
function _askTagName(id){const g=(S.tags||[]).find(x=>x.id===id);return g?g.name:id;}
function _askAudTxt(p){return p.audience==='interests'?t('askAudInt')+': '+((p.interest_keys||[]).map(_intName).join(', ')||'-'):p.audience==='tags'?t('askAudTags')+': '+((p.tag_ids||[]).map(_askTagName).join(', ')||'-'):t(p.audience==='accounts'?'askAudAcc':'askAudLink');}
// Times are entered and shown in Saudi time (UTC+3) and stored as timestamptz: a datetime-local field's value both ways.
function _askLocal(iso){const ms=Date.parse(iso||'');return isNaN(ms)?'':new Date(ms+108e5).toISOString().slice(0,16);}
function _askIso(v){const m=/^\d{4}-\d\d-\d\dT\d\d:\d\d/.exec(String(v||'')),ms=m?Date.parse(m[0]+':00+03:00'):NaN;return isNaN(ms)?null:new Date(ms).toISOString();}
function _askSlugOf(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40).replace(/-+$/,'');}
// Refused for want of the right (a function's FORBIDDEN, row-level security on a table): the database lets those who may
// open People read Ask and those who may change People write it. Said in Ask's own words, not as a session that ran out.
function _askRefused(e){return!!e&&(String(e.code)==='42501'||/FORBIDDEN|row-level security/i.test(String(e.message||'')));}
function _askNo(res){if(!res||!_askRefused(res.error))return false;toast(t('askNoRight'),'error');return true;}
// A read. Sent past the read-only guard, which takes any rpc for a write: an account that opens Ask without changing it reads too.
async function _askGet(fn,args){
  let r;try{r=await _roFree(()=>sb.rpc(fn,args||{}));}catch(e){r={error:e};}
  if(r&&r.error&&_rpcAbsent(r.error))S._askGone=true;
  _ask().no=!!(r&&_askRefused(r.error));
  return r;
}
// What a read that failed leaves on screen: the account may not open Ask, or the connection (with Try again).
function _askErrHtml(retry){return _ask().no?_emptyState(esc(t('askNoOpen'))):_loadErr(esc(t('errConnection')),retry);}
// A change a function makes (staff_ask_review, staff_ask_control): true when it was done; a refusal is said.
async function _askDo(fn,args,ctx){let r;try{r=await sb.rpc(fn,args);}catch(e){r={error:e};}return!(_askNo(r)||_writeErr(r,ctx));}
async function _askCtl(act,qid){const C=_ask().cur;if(!C||!C.id)return false;const ok=await _askDo('staff_ask_control',qid==null?{p_page:C.id,p_action:act}:{p_page:C.id,p_action:act,p_question:qid},'ask '+act);C.dq=(C.dq|0)+1;return ok;} // C.dq: a read already on its way is older (_askDetail)
async function _askCopy(slug){const u=_askUrl(slug);try{await navigator.clipboard.writeText(u);toast(t('askCopied'));}catch(e){toast(u,'info');}}

// ── The list of pages ──
async function _askLoad(force){
  const A=_ask();
  if(!sb||A.busy||S._askGone||(!force&&A.at&&Date.now()-A.at<(A.err?8000:30000)))return;
  A.busy=true;A.at=Date.now();
  const was=JSON.stringify(A.pages);
  const r=await _askGet('staff_ask_pages');
  A.busy=false;
  if(r&&!r.error){A.pages=Array.isArray(r.data)?r.data:[];A.err=false;}
  else if(!S._askGone)A.err=true;
  if(!A.cur&&(A.err||S._askGone||JSON.stringify(A.pages)!==was))_askPaint();
}
function _askReload(){const A=_ask();A.err=false;A.at=0;_askLoad(true);_askPaint();}
function _askF(v){_ask().f.st=String(v||'');renderAsk();}
function _askShown(){const A=_ask(),f=A.f.st;return(A.pages||[]).filter(p=>!f||_askState(p)[0]===f);}
function _askLinkHtml(slug){
  const l=_askUrl(slug).replace(/^https?:\/\//,'');
  return`<span class="ask-link"><bdi dir="ltr">${esc(l)}</bdi><button type="button" class="btn-sm btn-muted ask-copy" aria-label="${esc(t('askCopy')+' '+l)}" data-on-click="${_on('_askCopy',slug)}">${_artIcon('copy',13)} ${esc(t('askCopy'))}</button></span>`;
}
function _askRowHtml(p){
  const st=_askState(p),n=p.pending|0;
  return`<div class="ask-pg" data-ask-pg="${esc(String(p.id))}">
    <div class="ask-pg-head"><button type="button" class="ask-pg-t" data-on-click="${_on('_askOpen',p.id)}"><bdi>${esc(_askT(p)||p.slug)}</bdi></button><span class="ask-st ask-st-${st[0]}">${esc(st[1])}</span></div>
    ${_askLinkHtml(p.slug)}
    <div class="am-meta ask-pg-meta">${esc(_askAudTxt(p))} · ${esc(p.closes_at?t('askClosesAt').replace('{0}',fmtStamp(p.closes_at)):t('askNoEnd'))} · ${esc(t('askAnswers'))} <bdi>${p.answers|0}</bdi> · ${esc(t('askPeople'))} <bdi>${p.people|0}</bdi></div>
    ${n?`<button type="button" class="ask-pend" data-on-click="${_on('_askOpen',p.id,'answers')}">${esc(t('askWaiting'))} <b>${n}</b></button>`:''}
  </div>`;
}
function _askListHtml(){
  const A=_ask();
  let body;
  if(S._askGone)body=_emptyState(esc(t('askNoDb')));
  else if(!A.pages)body=A.err&&!A.busy?_askErrHtml(_on('_askReload')):skeletonList();
  else{
    const L=_askShown(),opt=(v,l)=>`<option value="${v}"${A.f.st===v?' selected':''}>${esc(t(l))}</option>`;
    const sel=`<select class="filter-select" aria-label="${esc(t('colStatus'))}" data-on-change="${_on('_askF',_P('value'))}">${opt('','filterAll')}${opt('draft','askStDraft')}${opt('open','askStOpen')}${opt('soon','askFSoon')}${opt('closed','askStClosed')}</select>`;
    body=`<div class="filter-bar">${listToolbar({key:'ask',f:[_fField(esc(t('colStatus')),sel),'',_fS(A.f,'st')],
        extra:_askCan()?`<button type="button" class="btn-sm btn-primary ask-new" data-on-click="${_on('_askNew')}">${_askIc('plus',13)} ${esc(t('askNew'))}</button>`:''})}</div>
      <div class="ask-list" id="ask-list">${L.map(_askRowHtml).join('')||_emptyState(esc(t(A.pages.length?'askNoMatch':'askEmpty')))}</div>`;
  }
  return`${_secHead(esc(t('tabAsk')))}${_pplDeskHead('ask')}<div class="form-section ws-mt0">${body}</div>`;
}

// ── One page: its setup, its answers, its results ──
// The page on screen. Its answers are a window on the round shown: ans the rows read so far (newest first), lo the last
// id received, end once nothing older is left, pend the ones waiting, whole, while the window is not all of them. rnd is
// an older round on screen (null: the one the page is on), old that round's page and results; st the numbers, sg a
// question's breakdown.
function _askCur(p,tab){return{id:p?p.id:null,row:p||null,tab,d:null,d0:'',det:null,detSig:'',detErr:false,ans:null,ansSig:'',ansErr:false,pend:null,end:false,lo:null,seq:0,wr:0,errs:{},at:'pending',aq:'',an:60,wn:50,q:null,saving:false,
  rnd:null,old:null,oldErr:false,st:null,stSig:'',stErr:false,stAt:0,sgQ:'',sgBy:'gender',sg:null,sgErr:false,up:''};}
function _askTop(){try{const m=document.getElementById('staff-main');if(m)m.scrollTop=0;window.scrollTo(0,0);}catch(_){}}
function _askOpen(id,tab){
  const A=_ask(),p=(A.pages||[]).find(x=>String(x.id)===String(id));if(!p)return;
  A.want=null;
  A.cur=_askCur(p,['setup','answers','results','stats'].includes(tab)?tab:p.status==='draft'?'setup':'results');
  const s=_lsSel('askA');if(s)s.clear();
  _askDetail();_askAnswers();if(A.cur.tab==='stats')_askStats();renderAsk();_askTop();
}
// New question: the editor with one word cloud ready, so the common case is a title and Start.
function _askNew(){
  if(!_askCan())return;
  const A=_ask(),C=A.cur=_askCur(null,'setup');
  A.want=null;
  C.d=_askDraft(null,[_askQNew('cloud')]);C.d0=JSON.stringify(C.d);
  renderAsk();_askTop();
  const f=document.getElementById('ask-title-en');if(f)f.focus();
}
function _askBackGo(){const A=_ask();A.cur=null;A.at=0;renderAsk();_askTop();}
function _askBack(){if(_askDirty()&&_draftAsk('ask',_askBackGo))return;_askBackGo();}
function _askTab(k){
  const C=_ask().cur;if(!C||!C.id)return;
  C.tab=['answers','results','stats'].includes(k)?k:'setup';
  if(C.tab!=='setup'){_askAnswers();if(C.tab==='results'){_askDetail();if(C.rnd&&!C.old)_askOldGet();}else if(C.tab==='stats'){_askStats();_askSeg();}}
  renderAsk();
}
// The detail of the round on screen: the page's own (the round it is on), or an older round's once it has been read.
function _askRoundDet(){const C=_ask().cur;return C?(C.rnd?C.old:C.det):null;}
// Another round on screen: its answers, its results and its numbers. A page's rounds are 1 to page.round; an older one
// takes no new answers, so it is read once and not again every ten seconds.
function _askRound(v){
  const C=_ask().cur,p=_askPg();if(!C||!p)return;
  const n=Math.round(Number(v)),rnd=n>=1&&n<(p.round|0)?n:null;
  if(rnd===C.rnd)return;
  Object.assign(C,{rnd,old:null,oldErr:false,ans:null,ansSig:'',ansErr:false,pend:null,end:false,lo:null,an:60,wn:50,st:null,stSig:'',stErr:false,sg:null,sgErr:false});C.seq++;
  const s=_lsSel('askA');if(s)s.clear();
  if(rnd)_askOldGet();
  _askAnswers();if(C.tab==='stats'){_askStats();_askSeg();}
  renderAsk();
  const f=document.getElementById('ask-round');if(f)f.focus();
}
async function _askOldGet(){
  const C=_ask().cur;if(!C||!C.id||!C.rnd||C.oldB)return;
  C.oldB=true;const rnd=C.rnd;
  const r=await _askGet('staff_ask_page',{p_page:C.id,p_round:rnd});
  C.oldB=false;
  if(_ask().cur!==C)return;
  if(C.rnd!==rnd){_askOldGet();return;}
  if(r&&!r.error&&r.data&&r.data.page){C.old=r.data;C.oldErr=false;}else C.oldErr=true;
  _askPaint();
}
function _askRoundHtml(){
  const C=_ask().cur,p=_askPg(),n=p?p.round|0:1;if(n<2||C.tab==='setup')return'';
  const cur=C.rnd||n;
  return`<div class="ask-rnd"><label for="ask-round">${esc(t('askRoundPick'))}</label><select id="ask-round" class="filter-select" data-on-change="${_on('_askRound',_P('value'))}">${Array.from({length:n},(_,i)=>n-i).map(r=>`<option value="${r}"${r===cur?' selected':''}>${esc(t(r===n?'askRoundNow':'askRound').replace('{0}',r))}</option>`).join('')}</select></div>`;
}
// The page as the database holds it (staff_ask_page: the row, its questions with their counts and results). The draft is
// made from it, and made again from a newer answer only while nothing in it is unsaved.
async function _askDetail(){
  const C=_ask().cur;if(!C||!C.id||C.dBusy||C.hid)return; // a Hide on its way reads it again itself once it is done
  C.dBusy=true;const dq=C.dq|0;
  const r=await _askGet('staff_ask_page',{p_page:C.id});
  C.dBusy=false;
  if(_ask().cur!==C||C.hid)return;
  if((C.dq|0)!==dq){_askDetail();return;} // a save or a switch made here landed while this was read: it is older than that, read again (bug hunt 2026-11-18, app18-2)
  if(r&&!r.error&&r.data&&r.data.page){
    const sig=JSON.stringify(r.data),chg=sig!==C.detSig||C.detErr;
    C.det=r.data;C.detSig=sig;C.detErr=false;
    if(!C.d||!_askDirty()){C.d=_askDraft(r.data.page,r.data.questions||[]);C.d0=JSON.stringify(C.d);}
    if(chg){if(C.tab==='results')_askAnswers();_askPaint();}
  }else{const was=C.detErr;C.detErr=true;if(!C.det&&!was)_askPaint();}
}
// The answers of the round on screen, with who wrote each (staff_ask_answers: newest first, ASK_PAGE at a time). Every
// read brings the newest page; rows read further down with Show more stay under it. When the newest page is not all of
// them, the ones waiting are read whole beside it, so approval never works from a cut list. A read that crossed a change
// made here is dropped and asked again.
async function _askAnswers(){
  const C=_ask().cur;if(!C||!C.id||C.aBusy)return;
  C.aBusy=true;const seq=C.seq,rnd=C.rnd,arg=(st,lim)=>({p_page:C.id,p_status:st,p_round:rnd,p_before:null,p_limit:lim});
  let r=await _askGet('staff_ask_answers',arg(null,ASK_PAGE)),pend=null;
  const full=!!(r&&!r.error&&Array.isArray(r.data)&&r.data.length>=ASK_PAGE);
  if(full&&_ask().cur===C){const w=await _askGet('staff_ask_answers',arg('pending',3000));if(w&&!w.error)pend=Array.isArray(w.data)?w.data:[];else r=w;}
  C.aBusy=false;
  if(_ask().cur!==C)return;
  if(C.seq!==seq||C.wr||C.rnd!==rnd){if(!C.wr)_askAnswers();return;} // changed here meanwhile: this answer is older than the change
  if(r&&!r.error){
    const rows=Array.isArray(r.data)?r.data:[],sig=JSON.stringify([rows,pend]);C.ansErr=false;
    if(sig!==C.ansSig||!C.ans){
      const w=_askWaitN();
      if(!full){C.ans=rows;C.end=true;C.lo=null;C.pend=null;}
      else{
        const min=rows[rows.length-1].id,keep=!!(C.ans&&C.ans.length&&C.ans[0].id>=min); // the rows under this page are still the ones under it
        C.ans=keep?rows.concat(C.ans.filter(a=>a.id<min)):rows;
        if(!keep){C.end=false;C.lo=min;}else if(C.lo==null||C.lo>min)C.lo=C.end?null:min;
        C.pend=pend;
      }
      C.ansSig=sig;_askPaint();if(_askWaitN()!==w)_askCount(true);
    }
  }else{const was=C.ansErr;C.ansErr=true;if(!C.ans&&!was)_askPaint();}
}
// Show more, past the rows read so far: the next ASK_PAGE older answers (p_before: the last id received).
async function _askOlder(){
  const C=_ask().cur;if(!C||!C.ans||C.end||C.lo==null||C.oBusy)return;
  C.oBusy=true;const rnd=C.rnd,lo=C.lo;
  const r=await _askGet('staff_ask_answers',{p_page:C.id,p_status:null,p_round:rnd,p_before:lo,p_limit:ASK_PAGE});
  C.oBusy=false;
  if(_ask().cur!==C||C.rnd!==rnd||!C.ans)return;
  if(!r||r.error){errorBar(t('errConnection'));return;}
  const rows=Array.isArray(r.data)?r.data:[],have=new Set(C.ans.map(a=>String(a.id)));
  C.ans=C.ans.concat(rows.filter(a=>!have.has(String(a.id))));
  if(rows.length)C.lo=rows[rows.length-1].id;
  if(rows.length<ASK_PAGE)C.end=true;
}
// While a page's answers, results or numbers are on screen and the tab is in view they are read again every ten seconds
// (the numbers every thirty), so a new answer shows without a reload (no realtime channel).
function _askTick(){
  const A=_ask(),C=A.cur;
  if(A.tm||!C||!C.id||C.tab==='setup')return;
  A.tm=setInterval(()=>{
    const X=A.cur;
    if(S.view!=='staff'||S.staffTab!=='ask'||!X||!X.id||X.tab==='setup'){clearInterval(A.tm);A.tm=0;return;}
    if(document.hidden||_sbCooling()||X.rnd)return; // an older round takes no new answers
    if(X.tab==='answers')_askProbe(X);else if(X.tab==='stats'){if(Date.now()-X.stAt>=3*ASK_LIVE_MS-500)_askStats();}else _askResProbe(X);
  },ASK_LIVE_MS);
}
// The ten-second read of the answers asks first whether anything changed (staff_ask_live: a few numbers for the page's
// round, compared as they come), and reads the answers only when it did: the whole newest page and every answer waiting
// came down six times a minute on every open screen (full review 2026-12-22, app32-2). A database without the function,
// a read that failed, or a change made here: the answers are read as before.
async function _askProbe(C){
  if(S._askNoLive||!C.ans||C.ansErr||!C.ansSig){_askAnswers();return;}
  if(C.lvBusy||C.aBusy)return;
  C.lvBusy=true;
  let r;try{r=await _roFree(()=>sb.rpc('staff_ask_live',{p_page:C.id}));}catch(e){r={error:e};}
  C.lvBusy=false;
  if(_ask().cur!==C)return;
  const d=r&&!r.error?r.data:null;
  if(!d||typeof d!=='object'||Array.isArray(d)){
    const e=r&&r.error,c=String((e&&e.code)||'').toUpperCase();
    if(!e||c==='PGRST202'||c==='42883'||/could not find the function/i.test(String((e&&e.message)||'')))S._askNoLive=true; // not in this database yet
    _askAnswers();return;
  }
  const sig=JSON.stringify(d);
  if(sig===C.lvSig&&C.ansSig&&!C.ansErr)return;
  if(C.aBusy)return; // a read already on its way may be older than this: not marked as seen, so the next tick asks again (full review 2026-12-25)
  C.lvSig=sig;_askAnswers();
}
// The results asked the same way: the page, its questions and every answer's results came down six times a minute on each open
// screen. Only a database whose numbers cover the page and its questions too (p: 20261225230000) can say that nothing changed.
async function _askResProbe(C){
  if(S._askNoLive||S._askNoLiveP||!C.det||C.detErr){_askDetail();return;}
  if(C.lvBusy||C.dBusy)return;
  C.lvBusy=true;
  let r;try{r=await _roFree(()=>sb.rpc('staff_ask_live',{p_page:C.id}));}catch(e){r={error:e};}
  C.lvBusy=false;
  if(_ask().cur!==C)return;
  const d=r&&!r.error?r.data:null;
  if(!d||typeof d!=='object'||d.p==null){if(d)S._askNoLiveP=true;_askDetail();return;}
  const sig=JSON.stringify(d);
  if(sig===C.lvResSig||C.dBusy)return; // a read on its way may be older than this: the next tick asks again
  C.lvResSig=sig;_askDetail();
}
function _askWaitN(){
  const C=_ask().cur;if(!C)return 0;
  if(C.ans)return _askPendRows().length;
  if(C.rnd)return 0;
  if(C.det)return(C.det.questions||[]).reduce((s,q)=>s+(q.pending|0),0);
  return C.row?C.row.pending|0:0;
}
function _askPageHtml(){
  const C=_ask().cur,p=_askPg(),st=_askState(p),n=_askWaitN();
  const tab=(k,l,b)=>`<button type="button" class="filter-pill${C.tab===k?' active':''}" aria-pressed="${C.tab===k}" data-ask-tab="${k}" data-on-click="${_on('_askTab',k)}">${esc(t(l))}${b?` <span class="tab-badge">${b}</span>`:''}</button>`;
  let body;
  if(S._askGone)body=_emptyState(esc(t('askNoDb')));
  else if(!C.d)body=C.detErr&&!C.dBusy?_askErrHtml(_on('_askDetail')):skeletonList();
  else body=C.tab==='answers'?_askAnsHtml():C.tab==='results'?_askResHtml():C.tab==='stats'?_askStatsHtml():_askSetupHtml();
  const rb=C.id&&C.det&&_can('export')?`<button type="button" class="btn-sm btn-secondary ask-rb" data-on-click="${_on('_akrOpen')}">${ICON_PRINT} ${esc(t('rrBuilderBtn'))}</button>`:''; // the answers report builder
  return`<div class="ask-top"><button type="button" class="btn-sm btn-muted ask-back" data-on-click="${_on('_askBack')}">${_askIc('back',13)} ${esc(t('askBack'))}</button>${rb}</div>
    <div class="ask-title"><h1 class="page-title"><bdi>${esc(C.id?(_askT(p)||(p&&p.slug)||''):t('askNew'))}</bdi></h1><span class="ask-st ask-st-${st[0]}">${esc(st[1])}</span></div>
    ${C.id&&p&&p.slug?_askLinkHtml(p.slug):''}
    ${C.id?`<div class="filter-bar ask-tabs"><div class="filter-row">${tab('setup','askTabSetup')}${tab('answers','askAnswers',n)}${tab('results','askTabResults')}${tab('stats','askTabStats')}</div>${_askRoundHtml()}</div>`:''}
    <div class="form-section ws-mt0 ask-body">${body}</div>`;
}

// ── The draft ──
let _askSeq=0;
function _askCfgDef(k){
  return k==='cloud'?{per_person:10}:k==='open'?{per_person:1,votes:false}:k==='qa'?{per_person:10,votes:true}
    :k==='choice'?{options:[],max_picks:1,change:false}:k==='scales'?{options:[],min:1,max:5,lo_en:'',lo_ar:'',hi_en:'',hi_ar:'',skip:false}
    :k==='ranking'?{options:[]}:k==='points'?{options:[],total:100}:k==='number'?{min:0,max:100,step:1,unit_en:'',unit_ar:''}
    :k==='grid'?{options:[],x_en:'',x_ar:'',y_en:'',y_ar:'',max:10}:k==='form'?{fields:[{id:'f1',en:'',ar:'',type:'text',required:true}]}
    :k==='quiz'?{options:[],correct:[],seconds:20,speed:true}:k==='quiz_text'?{accept:[],seconds:30,speed:true,max_len:40}:{};
}
// A new option's or field's id on a saved question is never one it had before: answers name their pick by it, so an id a
// delete freed and the next add took again counted the old answers for the new one (bug hunt 2026-11-18, app18-1). A question
// not saved yet has no answers: the next number. The database takes ^[a-z0-9]{1,12}$.
function _askNewId(Q,p,L){
  if(!Q||Q.v.id==null)return p.concat((L||[]).reduce((m,o)=>Math.max(m,+(new RegExp('^'+p+'(\\d+)$').exec(String(o&&o.id))||[])[1]||0),0)+1);
  let id;do id=p.concat(Date.now().toString(36).slice(-5),Math.random().toString(36).slice(2,7));while((L||[]).some(o=>String(o&&o.id)===id));return id;
}
function _askOptsNew(n){return Array.from({length:n},(_,i)=>({id:'a'.concat(i+1),en:'',ar:''}));} // .concat, not a plus: the build reads a quoted word joined with a plus as the start of string keys, and every string starting with that letter would follow it into the desk's core
// A question's settings as the database takes them (the contract's section 2, _ask_config_err in the migration): each
// number inside its range, the options trimmed, a right answer only where it is one, and whatever else they already
// held kept. err: what must be fixed first, said in words before anything is written.
function _askCfgNorm(k,c){
  c=c&&typeof c==='object'&&!Array.isArray(c)?c:{};
  const typed=v=>v!=null&&String(v).trim()!=='',o={},own=['correct'];let err=''; // own: set here or left out, never carried over as it came
  const opts=L=>(Array.isArray(L)?L:[]).map(x=>({id:String((x&&x.id)||''),en:String((x&&x.en)||'').trim().slice(0,80),ar:String((x&&x.ar)||'').trim().slice(0,80)}));
  const int=(v,lo,hi,df)=>{const n=Math.round(Number(v));return typed(v)&&Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):df;};
  const num=(v,df)=>{const n=Number(v);return typed(v)&&Number.isFinite(n)?n:df;};
  // a written answer takes any length (the user, 2026-11-14: "allow me to write unlimited amount of characters not
  // limited"): max_len is no longer read for these three kinds (20261114210000_ask_answers_any_length), and goes
  if(k==='cloud'){own.push('max_len');o.per_person=int(c.per_person,1,10,3);}
  else if(k==='open'||k==='qa'){own.push('max_len');o.per_person=int(c.per_person,1,10,k==='qa'?3:1);o.votes=c.votes==null?k==='qa':!!c.votes;}
  if(ASK_OPTS[k]){
    o.options=opts(c.options);
    if(o.options.some(x=>!x.en&&!x.ar))err='askOptEmpty';else if(o.options.length<ASK_OPTS[k][0])err='askNeedOpts';
  }
  if(k==='choice'||k==='quiz'){ // the right option or options: a quiz needs one, a multiple choice may have none (the key is then left out: the database takes no empty list)
    const ok=(Array.isArray(c.correct)?c.correct:[]).filter((id,i,L)=>L.indexOf(id)===i&&o.options.some(x=>x.id===id));
    if(ok.length)o.correct=ok;else if(k==='quiz')err=err||'askNeedRight';
  }
  if(k==='choice'){o.max_picks=int(c.max_picks,1,Math.max(1,o.options.length),1);o.change=!!c.change;}
  else if(k==='quiz'){o.seconds=int(c.seconds,5,120,20);o.speed=c.speed==null?true:!!c.speed;}
  else if(k==='quiz_text'){
    // a line that is nothing once the database has taken out its marks, spaces and Arabic vowel signs (_ask_norm) is refused there: left out here
    o.accept=[...new Set((Array.isArray(c.accept)?c.accept:[]).map(x=>String(x==null?'':x).replace(/\s+/g,' ').trim().slice(0,80)).filter(x=>x.replace(/[\u064B-\u0652\u0640]/g,'').replace(/[\p{P}\p{S}\s]+/gu,'')))];
    if(!o.accept.length)err='askNeedAccept';else if(o.accept.length>10)err='askAcceptMany';
    o.seconds=int(c.seconds,5,120,30);o.speed=c.speed==null?true:!!c.speed;o.max_len=int(c.max_len,5,80,40);
  }
  else if(k==='grid'){
    o.max=int(c.max,3,10,10);for(const x of['x_en','x_ar','y_en','y_ar'])o[x]=String(c[x]||'').trim().slice(0,40);
    if(!(o.x_en||o.x_ar)||!(o.y_en||o.y_ar))err=err||'askGridAxes';
  }
  else if(k==='pin'){ // the right area, if one was marked: its centre as shares of the picture's width and height, its radius as a share of the width
    const r=c.correct&&typeof c.correct==='object'?c.correct:null,f=(v,lo,hi)=>+Math.min(hi,Math.max(lo,Number(v)||0)).toFixed(3);
    if(r&&[r.x,r.y,r.r].every(v=>typed(v)&&Number.isFinite(Number(v))))o.correct={x:f(r.x,0,1),y:f(r.y,0,1),r:f(r.r,.01,.5)};
  }
  else if(k==='form'){
    o.fields=(Array.isArray(c.fields)?c.fields:[]).map(f=>{
      f=f&&typeof f==='object'?f:{};
      const g={id:String(f.id||''),en:String(f.en||'').trim().slice(0,80),ar:String(f.ar||'').trim().slice(0,80),type:['number','choice'].includes(f.type)?f.type:'text',required:f.required!==false};
      if(g.type==='choice')g.options=opts(f.options);
      return g;
    });
    if(!o.fields.length)err='askNeedField';
    else if(o.fields.some(f=>!f.en&&!f.ar))err='askFieldEmpty';
    else if(o.fields.some(f=>f.type==='choice'&&(f.options.length<2||f.options.some(x=>!x.en&&!x.ar))))err='askFieldOpts';
  }
  else if(k==='scales'){o.min=int(c.min,0,1,1);o.max=int(c.max,3,10,5);for(const x of['lo_en','lo_ar','hi_en','hi_ar'])o[x]=String(c[x]||'').trim().slice(0,40);o.skip=!!c.skip;}
  else if(k==='points')o.total=int(c.total,10,1000,100);
  else if(k==='number'){
    // inside what the database takes (_ask_config_err): the two ends within a thousand million either way, the step from 0.001 to a million
    const lim=v=>Math.min(1e9,Math.max(-1e9,v));
    o.min=lim(num(c.min,0));o.max=lim(num(c.max,100));o.step=num(c.step,1);if(!(o.step>0))o.step=1;o.step=Math.min(1e6,Math.max(.001,o.step));o.unit_en=String(c.unit_en||'').trim().slice(0,12);o.unit_ar=String(c.unit_ar||'').trim().slice(0,12);if(!(o.max>o.min))err=err||'askNumOrder';
    if(typed(c.correct)&&Number.isFinite(Number(c.correct))){o.correct=Number(c.correct);if(o.correct<o.min||o.correct>o.max)err=err||'askRightRange';}
  }
  for(const x of Object.keys(c))if(!(x in o)&&!own.includes(x))o[x]=c[x];
  return{cfg:o,err};
}
function _askQNew(k){
  const c=_askCfgDef(k);if(ASK_OPTS[k])c.options=_askOptsNew(2);
  return{id:null,k:'n'.concat(++_askSeq),kind:k,title_en:'',title_ar:'',help_en:'',help_ar:'',config:c,moderated:true,results:'live',open:true,look:{},image:null};
}
function _askQOf(q){
  const known=ASK_KINDS.includes(q.kind),obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
  return{id:q.id,k:'q'.concat(q.id),kind:q.kind,title_en:q.title_en||'',title_ar:q.title_ar||'',help_en:q.help_en||'',help_ar:q.help_ar||'',
    config:known?_askCfgNorm(q.kind,q.config).cfg:obj(q.config),moderated:q.moderated!==false,results:['answered','closed','staff'].includes(q.results)?q.results:'live',open:q.open!==false,look:obj(q.look),image:q.image||null};
}
function _askDraft(p,qs){
  p=p||{};const arr=x=>Array.isArray(x)?x.slice():[];
  return{title_en:p.title_en||'',title_ar:p.title_ar||'',intro_en:p.intro_en||'',intro_ar:p.intro_ar||'',slug:p.slug||'',auto:!p.id,
    audience:['accounts','tags','interests'].includes(p.audience)?p.audience:'link',tag_ids:arr(p.tag_ids),
    interest_keys:arr(p.interest_keys).filter(k=>INT_K[k]),hasInt:!!p.id&&Array.isArray(p.interest_keys), // a database before My interests has no such column: it is not written there
    not_tag_ids:arr(p.not_tag_ids),only_gender:p.only_gender==='male'||p.only_gender==='female'?p.only_gender:'',min_age:p.min_age==null?'':String(p.min_age),max_age:p.max_age==null?'':String(p.max_age),
    oOn:!!p.opens_at,opens:_askLocal(p.opens_at),cOn:!!p.closes_at,closes:_askLocal(p.closes_at),
    after_close:p.after_close==='hidden'?'hidden':'results',listed:p.id?!!p.listed:true,notes:p.notes||'',pace:p.pace==='live'?'live':'self',
    look:p.look&&typeof p.look==='object'&&!Array.isArray(p.look)?JSON.parse(JSON.stringify(p.look)):{}, // its own copy: the look is changed in place
    block_words:arr(p.block_words).map(String),qs:qs.map(q=>q.k?q:_askQOf(q)),del:[]};
}
function _askDirty(){const C=_ask().cur;return!!(C&&C.d&&JSON.stringify(C.d)!==C.d0);}
function _askMark(){const n=document.getElementById('ask-dirty');if(n)n.hidden=!_askDirty();}
// A field typed in: the draft takes it and nothing is drawn again, except to take away the error it answered.
function _askIn(k,v){
  const C=_ask().cur,d=C&&C.d;if(!d)return;
  d[k]=v;
  let re=false;
  if(k==='title_en'&&d.auto){d.slug=_askSlugOf(v);const s=document.getElementById('ask-slug');if(s)s.value=d.slug;if(C.errs.slug){delete C.errs.slug;re=true;}}
  const e=k==='title_en'||k==='title_ar'?'title':k;
  if(C.errs[e]){delete C.errs[e];re=true;}
  if(re)renderAsk();else _askMark();
}
function _askSlugIn(el){
  const C=_ask().cur,d=C&&C.d;if(!d)return;
  const v=String(el.value||'').toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/-{2,}/g,'-').slice(0,40);
  if(v!==el.value)el.value=v;
  d.slug=v;d.auto=false;
  if(C.errs.slug){delete C.errs.slug;renderAsk();}else _askMark();
}
// A choice that changes what the form shows (who sees it, a date instead of Now): the draft takes it and the form is drawn again.
function _askSet(k,v){
  const C=_ask().cur,d=C&&C.d;if(!d||!_askCan())return;
  d[k]=v;
  if(k==='oOn'&&v&&!d.opens)d.opens=_askLocal(new Date().toISOString());
  if(k==='cOn'&&v&&!d.closes)d.closes=_askLocal(new Date(Date.now()+7*864e5).toISOString());
  delete C.errs.tags;delete C.errs.ints;delete C.errs.opens;delete C.errs.closes;
  renderAsk();
}
// Members by interest (ask_pages.interest_keys): only an active member who picked one of these sees the page.
function _askInt(k){
  const C=_ask().cur,d=C&&C.d;if(!d||!_askCan()||!INT_K[k])return;
  const on=d.interest_keys.includes(k);
  d.interest_keys=on?d.interest_keys.filter(x=>x!==k):Object.keys(INT_K).filter(x=>x===k||d.interest_keys.includes(x));
  delete C.errs.ints;renderAsk();
}
function _askTag(id){
  const C=_ask().cur,d=C&&C.d;if(!d||!_askCan())return;
  const on=d.tag_ids.includes(id);if(!on&&d.tag_ids.length>=20)return;
  d.tag_ids=on?d.tag_ids.filter(x=>x!==id):[...d.tag_ids,id];
  if(!on)d.not_tag_ids=d.not_tag_ids.filter(x=>x!==id); // a tag is asked for or left out, never both
  delete C.errs.tags;renderAsk();
}
// An account holding one of these tags never sees the page (ask_pages.not_tag_ids, 20 at most).
function _askNotTag(id){
  const C=_ask().cur,d=C&&C.d;if(!d||!_askCan())return;
  const on=d.not_tag_ids.includes(id);if(!on&&d.not_tag_ids.length>=20)return;
  d.not_tag_ids=on?d.not_tag_ids.filter(x=>x!==id):[...d.not_tag_ids,id];
  if(!on)d.tag_ids=d.tag_ids.filter(x=>x!==id);
  renderAsk();
}
// The youngest and the oldest age, typed: the line that says who an age rule leaves out shows with the first digit, and
// the error the field answered goes without the form being drawn again.
function _askAgeIn(k,v){
  const C=_ask().cur,d=C&&C.d;if(!d)return;
  d[k]=String(v==null?'':v).trim();
  const n=document.getElementById('ask-age-note');if(n)n.hidden=!(d.min_age||d.max_age);
  if(C.errs.age){delete C.errs.age;const e=document.getElementById('ask-age-e');if(e)e.remove();document.querySelectorAll('#tab-ask .ask-ages input').forEach(f=>{f.removeAttribute('aria-invalid');f.removeAttribute('aria-describedby');});}
  _askMark();
}
// Closes in 1 day, 3 days or a week: counted from when it opens, or from now.
function _askCloseIn(n){
  const C=_ask().cur,d=C&&C.d;if(!d||!_askCan())return;
  const o=d.oOn?Date.parse(_askIso(d.opens)||''):NaN,base=o>Date.now()?o:Date.now();
  d.cOn=true;d.closes=_askLocal(new Date(base+n*864e5).toISOString());
  delete C.errs.closes;renderAsk();
}

// ── The setup, in groups ──
function _askG(id,title,inner){return`<section class="ask-g" aria-labelledby="ask-g-${id}"><h2 id="ask-g-${id}">${esc(title)}</h2>${inner}</section>`;}
// One text field with its label: o.ltr / o.ar its direction, o.area a textarea, o.err the key of what is wrong with it.
function _askInp(id,label,val,on,o){
  o=o||{};
  const e=o.err?t(o.err):'',dir=o.ar?'dir="rtl" lang="ar"':o.ltr?'dir="ltr"':'dir="auto"',bad=e?` aria-invalid="true" aria-describedby="${id}-e"`:'',dis=o.ro?' disabled':'';
  return`<div class="form-group ask-f"><label for="${id}">${esc(label)}</label>${o.area
    ?`<textarea id="${id}" ${dir} rows="${o.rows||2}" maxlength="${o.max||300}"${dis}${bad} data-on-input="${on}">${esc(val)}</textarea>`
    :`<input type="text" id="${id}" ${dir} autocomplete="off" maxlength="${o.max||120}"${dis}${bad} value="${esc(val)}" data-on-input="${on}">`}${e?`<div class="ask-err" id="${id}-e" role="alert">${esc(e)}</div>`:''}</div>`;
}
function _askSetupHtml(){
  const ro=!_askCan();
  return`<div class="ask-setup">${ro?'':_askActsHtml()}${_askGText(ro)}${_askGQs(ro)}${_askGWho(ro)}${_askGWhen(ro)}${_askGPace(ro)}${_askGLook(ro)}${_askGWords(ro)}${_askGMore(ro)}</div>`;
}
// Start (or End on a live page), Save and Delete, above the form: the common case is a title and Start.
function _askActsHtml(){
  const C=_ask().cur,live=!!C.id&&(_askPg()||{}).status==='live',dis=C.saving?' disabled':'';
  const save=pr=>`<button type="button" class="${pr?'btn-primary':'btn-secondary'} ask-save" id="ask-save"${dis} data-on-click="${_on('_askSave',false)}">${esc(t('saveBtn'))}</button>`;
  return`<div class="ask-acts">${live?save(1)+`<button type="button" class="btn-secondary ask-end"${dis} data-on-click="${_on('_askEnd')}">${esc(t('askEnd'))}</button>`
      :`<button type="button" class="btn-primary ask-start"${dis} data-on-click="${_on('_askSave',true)}">${esc(t('askStart'))}</button>`+save(0)}
    <span class="am-meta ask-dirty" id="ask-dirty"${_askDirty()?'':' hidden'}>${esc(t('askUnsaved'))}</span>
    ${C.id?`<span class="ask-acts-end"><button type="button" class="btn-sm btn-muted ask-dup"${dis} data-on-click="${_on('_askDup')}">${esc(t('askDup'))}</button><button type="button" class="btn-sm btn-muted ask-del"${dis} data-on-click="${_on('_askDelPage')}">${esc(t('askDelPage'))}</button></span>`:''}</div>`;
}
// The pace: every question at once, each person in their own time, or one question at a time, put on screen by staff
// (the presenter's strip on Results).
function _askGPace(ro){
  const d=_ask().cur.d,dis=ro?' disabled':'';
  const b=(v,l)=>`<button type="button" class="toggle-btn${d.pace===v?' active':''}" aria-pressed="${d.pace===v}"${dis} data-on-click="${_on('_askSet','pace',v)}">${esc(t(l))}</button>`;
  return _askG('pace',t('askGPace'),`<div class="ask-opts" role="group" aria-labelledby="ask-g-pace">${b('self','askPaceSelf')}${b('live','askPaceLive')}</div>`);
}
function _askGText(ro){
  const C=_ask().cur,d=C.d,E=C.errs,f=(k,l,o)=>_askInp('ask-'+k.replace('_','-'),t(l),d[k],_on('_askIn',k,_P('value')),{ro,...o});
  return _askG('page',t('askGPage'),`<div class="ask-two">${f('title_en','askTitleEn',{ltr:1,err:E.title})}${f('title_ar','askTitleAr',{ar:1})}</div>
    <div class="ask-two">${f('intro_en','askIntroEn',{ltr:1,area:1,max:600,rows:3})}${f('intro_ar','askIntroAr',{ar:1,area:1,max:600,rows:3})}</div>
    <div class="form-group ask-f"><label for="ask-slug">${esc(t('askSlug'))}</label><div class="ask-slug" dir="ltr"><span class="ask-slug-pre">micromobility.sa/ask/</span><input type="text" id="ask-slug" dir="ltr" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="40"${ro?' disabled':''}${E.slug?' aria-invalid="true" aria-describedby="ask-slug-e"':''} value="${esc(d.slug)}" data-on-input="${_on('_askSlugIn',_EL)}"></div>${E.slug?`<div class="ask-err" id="ask-slug-e" role="alert">${esc(t(E.slug))}</div>`:''}</div>`);
}
function _askQTitle(q){return _askT(q)||_askT(_ask().cur.d)||'';}
function _askQStat(id){const C=_ask().cur;return id!=null&&C.det?(C.det.questions||[]).find(x=>x.id===id)||null:null;}
function _askGQs(ro){
  const C=_ask().cur,L=C.d.qs;
  const row=(q,i)=>{
    const s=q.kind==='info'?null:_askQStat(q.id),known=ASK_KINDS.includes(q.kind),nm=known?t('askK'+q.kind):String(q.kind||''),own=_askQTitle(q),ti=own||nm;
    const ib=(fn,ic,l,off,arg)=>`<button type="button" class="btn-sm btn-muted ask-ib ask-ib-${ic}"${off?' disabled':''} aria-label="${esc(t(l)+': '+ti)}" title="${esc(t(l))}" data-on-click="${_on(fn,i,arg)}">${_askIc(ic,15)}</button>`;
    return`<div class="ask-q" data-ask-q="${esc(q.k)}"><span class="ask-q-ic">${_askIc(known?q.kind:'info',20)}</span>
      <div class="ask-q-txt"><b><bdi>${esc(ti)}</bdi></b>${own||s?`<span class="am-meta">${[own?esc(nm):'',s?`${esc(t('askAnswers'))} <bdi>${s.answers|0}</bdi>`:'',s&&s.pending?`${esc(t('askWaiting'))} <bdi>${s.pending|0}</bdi>`:''].filter(Boolean).join(' · ')}</span>`:''}</div>
      ${q.kind==='info'?'':`<label class="web-switch ask-sw"><input type="checkbox" class="web-toggle" role="switch"${q.open?' checked':''}${ro?' disabled':''} data-on-change="${_on('_askQTake',i,_P('checked'))}"><span>${esc(t('askTaking'))}</span></label>`}
      ${ro?'':`<div class="ask-q-acts">${known?`<button type="button" class="btn-sm btn-secondary ask-q-ed" aria-label="${esc(t('editBtn')+': '+ti)}" data-on-click="${_on('_askQOpen',i)}">${esc(t('editBtn'))}</button>`:''}${ib('_askQMove','up','askUp',i===0,-1)}${ib('_askQMove','down','askDown',i===L.length-1,1)}${ib('_askQDel','trash','deleteBtn',false,0)}</div>`}</div>`;
  };
  return _askG('qs',t('askQs'),`<div class="ask-qs">${L.map(row).join('')}</div>${C.errs.qs?`<div class="ask-err" role="alert">${esc(t(C.errs.qs))}</div>`:''}
    ${ro?'':`<div><button type="button" class="btn-sm btn-secondary ask-add" data-on-click="${_on('_askQOpen',-1)}">${_askIc('plus',13)} ${esc(t('askAddQ'))}</button></div>`}`);
}
function _askGWho(ro){
  const C=_ask().cur,d=C.d,E=C.errs,dis=ro?' disabled':'';
  const b=(v,l)=>`<button type="button" class="toggle-btn${d.audience===v?' active':''}" aria-pressed="${d.audience===v}"${dis} data-on-click="${_on('_askSet','audience',v)}">${esc(t(l))}</button>`;
  const tags=(S.tags||[]).filter(g=>g.id!==TAG_BLACKLIST),all=[...tags,...d.tag_ids.filter(id=>id!==TAG_BLACKLIST&&!tags.some(g=>g.id===id)).map(id=>({id,name:id}))];
  const pills=(L,on,fn)=>L.map(g=>{const p=on.includes(g.id);return`<button type="button" class="filter-pill${p?' active':''}" aria-pressed="${p}"${dis} data-on-click="${_on(fn,g.id)}">${esc(g.name)}</button>`;}).join('');
  let rules='';
  if(d.audience!=='link'){ // the database takes these only on a page for accounts (ask_pages_rules), so a link page is not offered them
    const every=[...(S.tags||[]),...d.not_tag_ids.filter(id=>!(S.tags||[]).some(g=>g.id===id)).map(id=>({id,name:id}))]; // the Blacklist too: it is a tag to leave out
    const g=(v,l)=>`<button type="button" class="toggle-btn${d.only_gender===v?' active':''}" aria-pressed="${d.only_gender===v}"${dis} data-on-click="${_on('_askSet','only_gender',v)}">${esc(t(l))}</button>`;
    const age=(k,l)=>`<div class="form-group ask-f"><label for="ask-${k}">${esc(t(l))}</label><input type="text" data-num inputmode="numeric" id="ask-${k}" min="1" max="120" step="1"${dis}${E.age?' aria-invalid="true" aria-describedby="ask-age-e"':''} value="${esc(d[k])}" data-on-input="${_on('_askAgeIn',k,_P('value'))}"></div>`;
    rules=`${every.length?`<div class="form-group ask-f"><div class="ask-lbl" id="ask-l-nt">${esc(t('askNotTags'))}</div><div class="ask-opts ask-not" role="group" aria-labelledby="ask-l-nt">${pills(every,d.not_tag_ids,'_askNotTag')}</div></div>`:''}
      <div class="form-group ask-f"><div class="ask-lbl" id="ask-l-g">${esc(t('askGender'))}</div><div class="ask-opts ask-gen" role="group" aria-labelledby="ask-l-g">${g('','askGenAll')}${g('male','genderMale')}${g('female','genderFemale')}</div></div>
      <div class="ask-ages">${age('min_age','askMinAge')}${age('max_age','askMaxAge')}</div>
      ${E.age?`<div class="ask-err" id="ask-age-e" role="alert">${esc(t(E.age))}</div>`:''}
      <div class="am-meta ask-age-note" id="ask-age-note"${d.min_age||d.max_age?'':' hidden'}>${esc(t('askAgeNote'))}</div>`;
  }
  const ints=d.audience==='interests'?`<div class="ask-opts ask-ints" role="group" aria-label="${esc(t('intTitle'))}">${pills(Object.keys(INT_K).map(k=>({id:k,name:t(INT_K[k])})),d.interest_keys,'_askInt')}</div>${E.ints?`<div class="ask-err" role="alert">${esc(t(E.ints))}</div>`:''}`:'';
  return _askG('who',t('askAud'),`<div class="ask-opts" role="group" aria-labelledby="ask-g-who">${b('link','askAudLink')}${b('accounts','askAudAcc')}${b('tags','askAudTags')}${b('interests','askAudInt')}</div>${ints}
    ${d.audience==='tags'?`<div class="ask-opts ask-tags" role="group" aria-label="${esc(t('askTags'))}">${pills(all,d.tag_ids,'_askTag')}</div>${E.tags?`<div class="ask-err" role="alert">${esc(t(E.tags))}</div>`:''}`:''}${rules}`);
}
function _askGWhen(ro){
  const C=_ask().cur,d=C.d,E=C.errs,dis=ro?' disabled':'';
  const b=(k,v,l)=>`<button type="button" class="toggle-btn${d[k]===v?' active':''}" aria-pressed="${d[k]===v}"${dis} data-on-click="${_on('_askSet',k,v)}">${esc(t(l))}</button>`;
  const q=(n,l)=>`<button type="button" class="btn-sm btn-muted ask-in"${dis} data-on-click="${_on('_askCloseIn',n)}">${esc(t(l))}</button>`;
  const err=(id,e)=>e?`<div class="ask-err" id="${id}-e" role="alert">${esc(t(e))}</div>`:'';
  const tz=`<span class="am-meta ask-tz">${esc(t('askSaudi'))}</span>`;
  return _askG('when',t('askGWhen'),`<div class="form-group ask-f"><div class="ask-lbl" id="ask-l-o">${esc(t('askOpens'))}</div><div class="ask-opts" role="group" aria-labelledby="ask-l-o">${b('oOn',false,'askNow')}${b('oOn',true,'askAt')}</div>
      ${d.oOn?`<div class="ask-when"><input type="datetime-local" id="ask-opens" aria-label="${esc(t('askOpens')+', '+t('askSaudi'))}" value="${esc(d.opens)}"${dis}${E.opens?' aria-invalid="true" aria-describedby="ask-opens-e"':''} data-on-input="${_on('_askIn','opens',_P('value'))}">${tz}</div>${err('ask-opens',E.opens)}`:''}</div>
    <div class="form-group ask-f"><div class="ask-lbl" id="ask-l-c">${esc(t('askCloses'))}</div><div class="ask-opts" role="group" aria-labelledby="ask-l-c">${b('cOn',false,'askNoEnd')}${b('cOn',true,'askAt')}${q(1,'askIn1d')}${q(3,'askIn3d')}${q(7,'askIn1w')}</div>
      ${d.cOn?`<div class="ask-when"><input type="datetime-local" id="ask-closes" aria-label="${esc(t('askCloses')+', '+t('askSaudi'))}" value="${esc(d.closes)}"${dis}${E.closes?' aria-invalid="true" aria-describedby="ask-closes-e"':''} data-on-input="${_on('_askIn','closes',_P('value'))}">${tz}</div>${err('ask-closes',E.closes)}`:''}</div>
    <div class="form-group ask-f"><div class="ask-lbl" id="ask-l-a">${esc(t('askAfter'))}</div><div class="ask-opts" role="group" aria-labelledby="ask-l-a">${b('after_close','results','askAfterShow')}${b('after_close','hidden','askAfterHide')}</div></div>`);
}
// ── The page's look, its pictures and its blocked words ──
function _askLk(){const d=_ask().cur.d;return d.look&&typeof d.look==='object'&&!Array.isArray(d.look)?d.look:(d.look={});}
// What the big screen shows, each at its value or at what the pages take when nothing is said.
function _askScr(L){const s=L.screen&&typeof L.screen==='object'&&!Array.isArray(L.screen)?L.screen:{},r=Math.round(Number(s.rotate));return{qr:s.qr!==false,count:s.count!==false,rotate:r>0?r:0};}
function _askPagePal(){const p=_askLk().palette;return ASK_PALETTES[p]?p:'brand';}
// A theme as a small page (its ground, two lines of its ink, its mark) and a palette as its six colours, on the white
// card the website's charts are drawn on. Colours go in as attributes, which the security policy lets a drawing carry.
function _askThSvg(k){const c=ASK_THEMES[k];return`<svg aria-hidden="true" class="ask-sw-pic" viewBox="0 0 56 36" width="56" height="36"><rect width="56" height="36" rx="5" fill="${c[0]}"/><rect x="7" y="8" width="24" height="4" rx="2" fill="${c[1]}"/><rect x="7" y="16" width="16" height="3" rx="1.5" fill="${c[1]}" opacity=".55"/><rect x="7" y="24" width="20" height="6" rx="3" fill="${c[2]}"/><circle cx="43" cy="14" r="6" fill="${c[2]}"/></svg>`;}
function _askPlSvg(k){return`<svg aria-hidden="true" class="ask-sw-pic" viewBox="0 0 74 20" width="74" height="20"><rect width="74" height="20" rx="4" fill="#fff"/>${ASK_PALETTES[k].map((c,i)=>`<rect x="${5+i*11}" y="4" width="9" height="12" rx="2" fill="${c}"/>`).join('')}</svg>`;}
// A choice of the page's look. The first of each list is what the pages take when nothing is said, so it is not
// written; a key these screens do not know stays as it was.
function _askLookSet(k,v){
  const C=_ask().cur;if(!C||!C.d||!_askCan())return;
  const L=_askLk(),first={theme:'light',palette:'brand',layout:'stack'}[k];
  if(first===undefined)return;
  if(v===first||!(k==='theme'?ASK_THEMES[v]:k==='palette'?ASK_PALETTES[v]:v==='steps'))delete L[k];else L[k]=v;
  renderAsk();
}
// A switch of the page's look that is off when nothing is said (the reaction buttons under each question): true, or not written.
function _askLookFlag(k,on){
  const C=_ask().cur;if(!C||!C.d||!_askCan())return;
  const L=_askLk();if(on)L[k]=true;else delete L[k];
  _askMark();
}
// The line shown after an answer, in English and in Arabic (120 characters; an empty one is not written).
function _askLookIn(k,v){
  const C=_ask().cur;if(!C||!C.d)return;
  const L=_askLk(),s=String(v||'').slice(0,120);
  if(s.trim())L[k]=s;else delete L[k];
  _askMark();
}
// What the big screen shows: the QR, the count, and the seconds before it moves to the next question by itself.
function _askScrSet(k,v){
  const C=_ask().cur;if(!C||!C.d||!_askCan())return;
  const L=_askLk(),s={...(L.screen&&typeof L.screen==='object'&&!Array.isArray(L.screen)?L.screen:{}),..._askScr(L)};
  if(k==='rotate'){const n=Math.round(Number(v));s.rotate=n>0?Math.min(600,Math.max(5,n)):0;}else s[k]=!!v;
  if(s.qr&&s.count&&!s.rotate&&Object.keys(s).length===3)delete L.screen;else L.screen=s;
  _askMark();
}
// The look as it is written: the thanks lines trimmed, an empty one left out.
function _askLookOut(look){
  const L={...(look&&typeof look==='object'&&!Array.isArray(look)?look:{})};
  for(const k of['thanks_en','thanks_ar'])if(k in L){const s=String(L[k]||'').replace(/\s+/g,' ').trim().slice(0,120);if(s)L[k]=s;else delete L[k];}
  return L;
}
// A picture's field: what is there now, Upload (or Replace) and Remove. where: 'cover' the page's, 'q' the text slide open in the pop-up.
function _askPicSrc(u){return/\/media\/[^?#]+$/.test(u)?u+'?w=640':u;} // one of the website's own uploads: its smaller copy
function _askPicHtml(where,url,ro,lbl){
  const C=_ask().cur,busy=C.up===where,ok=/^https:\/\//i.test(url||''),name=t(where==='q'?'askPic':'askCover');
  return`<div class="ask-pic" role="group" aria-labelledby="${lbl}">${ok?`<img class="ask-pic-img" src="${esc(_askPicSrc(url))}" alt="${esc(name)}" decoding="async">`:''}
    ${ro?'':`<button type="button" class="btn-sm btn-secondary ask-pic-up"${busy?' disabled':''} data-on-click="${_on('_askPicPick',where)}">${esc(t(busy?'webEdUploading':ok?'askPicNew':'askPicUp'))}</button>${ok&&!busy?`<button type="button" class="btn-sm btn-muted ask-pic-rm" aria-label="${esc(t('removeBtn')+': '+name)}" data-on-click="${_on('_askPicDel',where)}">${esc(t('removeBtn'))}</button>`:''}`}</div>`;
}
function _askPicPaint(where){if(where==='q')_askQDraw();else _askPaint();}
function _askPicDel(where){
  const C=_ask().cur;if(!C||!C.d||!_askCan())return;
  if(where==='q'){if(C.q)C.q.v.image=null;}else delete _askLk().cover;
  _askPicPaint(where);
  const b=document.querySelector((where==='q'?'#ask-pop':'#tab-ask')+' .ask-pic-up');if(b)b.focus();
}
function _askPicPick(where){
  if(!_askCan())return;
  const inp=document.createElement('input');inp.type='file';inp.accept='image/jpeg,image/png,image/webp,image/avif';
  inp.onchange=()=>{const f=inp.files&&inp.files[0];if(f)_askPicUp(f,where);};
  inp.click();
}
// A 640 and a 1280 px WebP beside the picture, as the website editor saves them: the website asks for a picture at the
// size it draws it (/media/...?w=640). A browser that cannot write WebP saves none, and the picture itself is sent.
async function _askPicCopy(bmp,w){
  if(!bmp||bmp.width<=w)return null;
  const c=document.createElement('canvas');c.width=w;c.height=Math.max(1,Math.round(bmp.height*w/bmp.width));
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  const b=await new Promise(r=>c.toBlob(r,'image/webp',.78));
  return b&&b.type==='image/webp'?b:null;
}
// A picture goes up the way the website editor's do (G5): shrunk, into the site bucket under ask/, and kept by its
// address on the website (https://micromobility.sa/media/ask/...), which loads on the website's pages and here. The
// bucket takes a picture from an admin only; anyone else is told so.
async function _askPicUp(file,where){
  const C=_ask().cur,Q=C&&C.q;if(!C||!C.d||(where==='q'&&!Q))return;
  if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)){toast(t('webEdUploadType'),'error');return;}
  C.up=where;_askPicPaint(where);
  try{
    const{blob,type,ext,bmp}=await _webShrink(file);
    if(!blob||blob.size>5*1024*1024){toast(t('webEdUploadBig'),'error');return;}
    const path='ask/'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
    const{error}=await sb.storage.from('site').upload(path,blob,{contentType:type,upsert:false,cacheControl:'31536000'});
    if(error)throw error;
    for(const w of[640,1280]){try{const v=await _askPicCopy(bmp,w);if(v)await sb.storage.from('site').upload(path.replace(/\.(jpg|png)$/,'.w'+w+'.webp'),v,{contentType:'image/webp',upsert:false,cacheControl:'31536000'});}catch(_){}}
    try{bmp.close();}catch(_){}
    if(_ask().cur!==C||(where==='q'&&C.q!==Q))return;
    if(where==='q')Q.v.image=SITE_URL+'/media/'+path;else _askLk().cover=SITE_URL+'/media/'+path;
  }catch(e){
    const no=e&&(String(e.statusCode||e.status||'')==='403'||/row-level security|unauthori[sz]ed|not allowed/i.test(String(e.message||e.error||'')));
    toast(t(no?'askPicAdmin':'webEdUploadErr'),'error');
  }finally{if(C.up===where)C.up='';if(_ask().cur===C)_askPicPaint(where);}
}
function _askGLook(ro){
  const C=_ask().cur,L=_askLk(),dis=ro?' disabled':'',th=ASK_THEMES[L.theme]?L.theme:'light',pal=_askPagePal(),lay=L.layout==='steps'?'steps':'stack',sc=_askScr(L);
  const sw=(k,v,on,pic,name)=>`<button type="button" class="ask-swb${on?' on':''}" aria-pressed="${on}" data-ask-${k}="${v}"${dis} data-on-click="${_on('_askLookSet',k,v)}">${pic}<span>${esc(name)}</span></button>`;
  const lb=(v,l)=>`<button type="button" class="toggle-btn${lay===v?' active':''}" aria-pressed="${lay===v}"${dis} data-on-click="${_on('_askLookSet','layout',v)}">${esc(t(l))}</button>`;
  const tx=(k,l,ar)=>`<div class="form-group ask-f"><label for="ask-${k}">${esc(t(l))}</label><input type="text" id="ask-${k}" ${ar?'dir="rtl" lang="ar"':'dir="ltr"'} autocomplete="off" maxlength="120"${dis} value="${esc(typeof L[k]==='string'?L[k]:'')}" data-on-input="${_on('_askLookIn',k,_P('value'))}"></div>`;
  const on=(k,l)=>`<label class="web-switch ask-sw"><input type="checkbox" class="web-toggle" role="switch" id="ask-scr-${k}"${sc[k]?' checked':''}${dis} data-on-change="${_on('_askScrSet',k,_P('checked'))}"><span>${esc(t(l))}</span></label>`;
  const secs=[...new Set([0,10,15,20,30,45,60,90,120,sc.rotate])].sort((a,b)=>a-b);
  return _askG('look',t('askGLook'),`<div class="form-group ask-f"><div class="ask-lbl" id="ask-l-th">${esc(t('askTheme'))}</div><div class="ask-sws" role="group" aria-labelledby="ask-l-th">${Object.keys(ASK_THEMES).map(k=>sw('theme',k,th===k,_askThSvg(k),t('askTh'+k))).join('')}</div></div>
    <div class="form-group ask-f"><div class="ask-lbl" id="ask-l-pl">${esc(t('askPalette'))}</div><div class="ask-sws" role="group" aria-labelledby="ask-l-pl">${Object.keys(ASK_PALETTES).map(k=>sw('palette',k,pal===k,_askPlSvg(k),t('askPl'+k))).join('')}</div></div>
    <div class="form-group ask-f"><div class="ask-lbl" id="ask-l-cv">${esc(t('askCover'))}</div>${_askPicHtml('cover',typeof L.cover==='string'?L.cover:'',ro,'ask-l-cv')}</div>
    <div class="ask-two">${tx('thanks_en','askThanksEn',0)}${tx('thanks_ar','askThanksAr',1)}</div>
    <div class="form-group ask-f"><div class="ask-lbl" id="ask-l-lay">${esc(t('askLayout'))}</div><div class="ask-opts" role="group" aria-labelledby="ask-l-lay">${lb('stack','askLayStack')}${lb('steps','askLaySteps')}</div></div>
    <label class="web-switch ask-sw"><input type="checkbox" class="web-toggle" role="switch" id="ask-react"${L.reactions===true?' checked':''}${dis} data-on-change="${_on('_askLookFlag','reactions',_P('checked'))}"><span>${esc(t('askReact'))}</span></label>
    <div class="form-group ask-f"><div class="ask-lbl" id="ask-l-scr">${esc(t('askScr'))}</div><div class="ask-opts ask-scr" role="group" aria-labelledby="ask-l-scr">${on('qr','askScrQr')}${on('count','askScrCount')}</div></div>
    <div class="ask-two"><div class="form-group ask-f"><label for="ask-scr-rot">${esc(t('askRotate'))}</label><select id="ask-scr-rot"${dis} data-on-change="${_on('_askScrSet','rotate',_P('value'))}">${secs.map(n=>`<option value="${n}"${n===sc.rotate?' selected':''}>${esc(n?_tnk('askSecs',n).replace('{0}',n):t('askOff'))}</option>`).join('')}</select></div></div>`);
}
// Blocked words (ask_pages.block_words, 200 of 40 characters): a written answer that holds one waits for approval with a
// Flagged mark, whatever its question says. A chip takes its word away; several words go in at once with commas.
function _askGWords(ro){
  const C=_ask().cur,L=C.d.block_words,E=C.errs;
  return _askG('bw',t('askGWords'),`${L.length?`<div class="ask-chips" role="group" aria-labelledby="ask-g-bw">${L.map(w=>ro?`<span class="ask-wchip"><bdi>${esc(w)}</bdi></span>`:`<button type="button" class="ask-wchip" aria-label="${esc(t('removeBtn')+': '+w)}" title="${esc(t('removeBtn'))}" data-on-click="${_on('_askBwDel',w)}"><bdi>${esc(w)}</bdi>${_artIcon('close',12)}</button>`).join('')}</div>`:''}
    ${ro?'':`<div class="ask-addw"><input type="text" id="ask-bw" dir="auto" autocomplete="off" maxlength="9000" aria-label="${esc(t('askBwAdd'))}" placeholder="${esc(t('askBwAdd'))}"${E.bw?' aria-invalid="true" aria-describedby="ask-bw-e"':''} data-on-keydown="${_on('_askBwKey',_EV)}"><button type="button" class="btn-sm btn-secondary ask-bw-add" data-on-click="${_on('_askBwAdd')}">${_askIc('plus',13)} ${esc(t('askBwAddBtn'))}</button></div>${E.bw?`<div class="ask-err" id="ask-bw-e" role="alert">${esc(t(E.bw))}</div>`:''}`}`);
}
function _askBwKey(ev){if(ev.key==='Enter'){ev.preventDefault();_askBwAdd();}}
function _askBwAdd(){
  const C=_ask().cur,d=C&&C.d,f=document.getElementById('ask-bw');if(!d||!f||!_askCan())return;
  const key=w=>w.toLowerCase().replace(/\s+/g,' ');
  let full=false;
  for(const raw of String(f.value||'').split(/[,\u060c;\n]+/)){
    const w=raw.replace(/\s+/g,' ').trim().slice(0,40).trim();if(!w||d.block_words.some(x=>key(x)===key(w)))continue;
    if(d.block_words.length>=200){full=true;break;}
    d.block_words.push(w);
  }
  if(full)C.errs.bw='askBwFull';else delete C.errs.bw;
  renderAsk();
  const n=document.getElementById('ask-bw');if(n)n.focus();
}
function _askBwDel(w){
  const C=_ask().cur,d=C&&C.d;if(!d||!_askCan())return;
  d.block_words=d.block_words.filter(x=>x!==w);delete C.errs.bw;renderAsk();
  const n=document.getElementById('ask-bw');if(n)n.focus();
}
function _askGMore(ro){
  const d=_ask().cur.d,dis=ro?' disabled':'';
  return _askG('more',t('askGMore'),`<label class="web-switch ask-sw"><input type="checkbox" class="web-toggle" role="switch" id="ask-listed"${d.listed?' checked':''}${dis} data-on-change="${_on('_askIn','listed',_P('checked'))}"><span>${esc(t('askListed'))}</span></label>
    <div class="form-group ask-f"><label for="ask-notes">${esc(t('askNotes'))}</label><textarea id="ask-notes" dir="auto" rows="2" maxlength="2000"${dis} data-on-input="${_on('_askIn','notes',_P('value'))}">${esc(d.notes)}</textarea></div>`);
}

// ── The questions of the draft ──
function _askQMove(i,dir){
  const C=_ask().cur,L=C&&C.d&&C.d.qs,j=i+dir;if(!L||!L[i]||!L[j]||!_askCan())return;
  const q=L[i];L[i]=L[j];L[j]=q;renderAsk();
  const r=document.querySelector(`#tab-ask .ask-q[data-ask-q="${CSS.escape(q.k)}"]`),b=r&&(r.querySelector(`.ask-ib-${dir<0?'up':'down'}:not([disabled])`)||r.querySelector('.ask-ib:not([disabled])'));if(b)b.focus();
}
async function _askQDel(i){
  const C=_ask().cur,d=C&&C.d,q=d&&d.qs[i];if(!q||!_askCan())return;
  const s=_askQStat(q.id),n=s?s.answers|0:0;
  if(n&&!await askConfirm({title:_tnk('askQDelAsk',n).replace('{0}',n),body:esc(_askQTitle(q)),confirmLabel:t('deleteBtn'),confirmClass:'btn-red'}))return;
  if(_ask().cur!==C||d.qs[i]!==q)return;
  d.qs.splice(i,1);if(q.id!=null)d.del.push(q.id);renderAsk();
}
// Taking answers: a saved question opens or closes at once (staff_ask_control), a new one takes it with its first save.
async function _askQTake(i,on){
  const C=_ask().cur,d=C&&C.d,q=d&&d.qs[i];if(!q)return;
  on=!!on;
  if(q.id==null){q.open=on;_askMark();return;}
  if(!await _askCtl(on?'open':'close',q.id)){_askPaint();return;} // refused: the switch goes back
  q.open=on;if(on)q.reveal=false; // opened again, the server hides the answer (20261222210300)
  try{const b=JSON.parse(C.d0),x=(b.qs||[]).find(y=>y.id===q.id);if(x){x.open=on;if(on)x.reveal=false;C.d0=JSON.stringify(b);}}catch(_){}
  _askDetail();
}
function _askQ(){const C=_ask().cur;return C&&C.q;}
function _askQOpen(i){
  const C=_ask().cur;if(!C||!C.d||!_askCan())return;
  const q=i>=0?C.d.qs[i]:null;if(i>=0&&!q)return;
  const v=q?JSON.parse(JSON.stringify(q)):_askQNew('cloud');
  C.q={i,v,v0:JSON.stringify(v),err:''};
  _askQDraw();
  const b=document.querySelector('#ask-pop .ask-kind.on');if(b)b.focus(); // the kind it is, not the Close the dialog layer would pick
}
function _askQClose(){const C=_ask().cur;if(C)C.q=null;_askQDraw();}
function _askQBg(ev,el){const Q=_askQ();if(ev.target===el&&Q&&JSON.stringify(Q.v)===Q.v0)_askQClose();} // outside the box (or Escape): only while nothing was typed
// The question pop-up: its kind, its words in both languages, the settings its kind takes, who sees the results.
function _askQDraw(){
  const Q=_askQ();let m=document.getElementById('ask-pop');
  if(!Q){if(m&&m.innerHTML){m.style.display='none';m.innerHTML='';}return;}
  if(!m){m=document.createElement('div');m.id='ask-pop';document.body.appendChild(m);}
  const v=Q.v,k=v.kind,s=_askQStat(v.id),locked=!!(s&&(s.answers|0)); // a question people have answered keeps its kind
  const kb=x=>`<button type="button" class="ask-kind${k===x?' on':''}" aria-pressed="${k===x}" data-ask-kind="${x}"${locked&&k!==x?' disabled':''} data-on-click="${_on('_askQKind',x)}">${_askIc(x,22)}<span>${esc(t('askK'+x))}</span></button>`;
  const f=(key,l,o)=>_askInp('ask-q-'+key.replace('_','-'),t(l),v[key],_on('_askQIn',key,_P('value')),{max:300,...o});
  // drawn again over itself (another chart, an option added): the body stays where it was scrolled, and so does the focus
  const sc=m.querySelector('.chrome-dbody'),top=sc?sc.scrollTop:0,fk=_askFocusKey(m);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_askQBg',_EV,_EL)}"><div class="confirm-box ask-box" role="dialog" aria-modal="true" aria-labelledby="ask-q-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="ask-q-t">${esc(t(Q.i>=0?'askEditQ':'askAddQ'))}</div><button type="button" class="chrome-xt x-close" aria-label="${esc(t('closeBtn'))}" data-on-click="${_on('_askQClose')}">${_artIcon('close',16)}</button></div>
    <div class="chrome-dbody">
      <div class="form-group ask-f"><div class="ask-lbl" id="ask-q-kl">${esc(t('askType'))}</div><div class="ask-kinds" role="group" aria-labelledby="ask-q-kl">${ASK_KINDS.map(kb).join('')}</div></div>
      <div class="ask-two">${f('title_en','askQTitleEn',{ltr:1})}${f('title_ar','askQTitleAr',{ar:1})}</div>
      <div class="ask-two">${f('help_en','askHelpEn',{ltr:1,area:1})}${f('help_ar','askHelpAr',{ar:1,area:1})}</div>
      ${_askCfgHtml(v)}
      ${k==='info'||k==='pin'?`<div class="form-group ask-f"><div class="ask-lbl" id="ask-q-pl">${esc(t('askPic'))}</div>${_askPicHtml('q',v.image||'',false,'ask-q-pl')}</div>`:''}
      ${k==='pin'?_askPinHtml(v):''}
      ${k==='info'?'':_askQRules(v)}
      ${_askQLookHtml(v)}
      ${Q.err?`<div class="ask-err" id="ask-q-err" role="alert">${esc(Q.err)}</div>`:''}
    </div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_askQClose')}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary" id="ask-q-done" data-on-click="${_on('_askQDone')}">${esc(t('doneBtn'))}</button></div>
  </div></div>`;
  const now=m.querySelector('.chrome-dbody');if(now&&top)now.scrollTop=top;
  _askFocusBack(m,fk);_askPinFit(m);
}
// The control the keyboard is on, named so it can be found again once its markup has been written anew: by its id, or
// by what it does (its click). A paint that follows a choice, or a read every ten seconds, then leaves the focus on it.
function _askFocusKey(root){
  const a=document.activeElement;if(!a||a===document.body||!root.contains(a))return null;
  const k=a.id?['id',a.id]:a.getAttribute('data-on-click')?['data-on-click',a.getAttribute('data-on-click')]:null;
  if(k){try{k.push(a.selectionStart,a.selectionEnd);}catch(_){}}
  return k;
}
function _askFocusBack(root,k){
  if(!k)return;
  const n=root.querySelector(`[${k[0]}="${CSS.escape(k[1])}"]`);if(!n||n===document.activeElement||n.disabled)return;
  try{n.focus({preventScroll:true});if(k[2]!=null)n.setSelectionRange(k[2],k[3]);}catch(_){}
}
// The charts as small drawings, in the colours they will take on the website's white card: one colour where the chart
// is of one thing (bars, columns, a track), the palette's six only where the chart needs them (G4).
function _askVizSvg(x,c){
  const R=(x,y,w,h,f,r,o)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}"${r?` rx="${r}"`:''} fill="${f}"${o?` opacity="${o}"`:''}/>`,
    O=(x,y,r,f,o)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${o?` opacity="${o}"`:''}/>`,
    arcs=(r,w)=>{let at=0;return[.42,.27,.19,.12].map((p,i)=>{const d=`<circle cx="30" cy="20" r="${r}" fill="none" stroke="${c[i]}" stroke-width="${w}" stroke-dasharray="${(p*6.283*r-1.4).toFixed(1)} 999" transform="rotate(${Math.round(at*360-90)} 30 20)"/>`;at+=p;return d;}).join('');},
    a=c[0],n='#1a1919',row=(y,w)=>R(6,y,48,9,n,3,.1)+R(10,y+3,w,3,n,1.5,.5);
  const D={
    cloud:()=>R(15,14,30,10,a,2)+R(6,5,16,5,c[2],2)+R(26,4,12,5,c[3],2)+R(42,6,12,4,c[4],2)+R(5,29,14,5,c[5],2)+R(22,28,18,6,c[1],2)+R(44,27,10,5,c[2],2)+R(49,13,4,11,c[3],2)+R(7,13,4,12,c[4],2),
    bubbles:()=>O(23,21,13,a)+O(44,14,9,c[1])+O(44,31,5,c[2])+O(8,9,5,c[3])+O(32,6,3.5,c[4]),
    bars:()=>[46,34,24,13].map((w,i)=>R(6,4+i*9,w,6,a,1.5)).join(''),
    tiles:()=>R(4,4,30,32,a,2)+R(36,4,20,18,c[1],2)+R(36,24,11,12,c[2],2)+R(49,24,7,12,c[3],2),
    list:()=>[34,26,18].map((w,i)=>O(9,9+i*11,3,a)+R(16,7+i*11,w,4,n,2,.45)).join(''),
    cards:()=>[[4,4],[32,4],[4,22],[32,22]].map(([x,y])=>R(x,y,24,14,n,3,.1)+R(x+4,y+4,14,2.5,n,1,.5)+R(x+4,y+8.5,9,2,n,1,.3)).join(''),
    wall:()=>[[5,4,3],[23,6,0],[41,4,4],[5,23,2],[23,24,5],[41,22,1]].map(([x,y,i])=>R(x,y,14,13,c[i],2,.85)).join(''),
    spotlight:()=>R(6,4,48,21,n,4,.1)+R(12,10,30,4,a,2)+R(12,17,20,3,n,1.5,.45)+R(14,29,32,3,n,1.5,.25)+R(20,34,20,2,n,1,.18),
    stream:()=>row(3,26)+row(15,34)+row(27,20),
    columns:()=>[[8,14],[20,28],[32,20],[44,9]].map(([x,h])=>R(x,35-h,8,h,a,1.5)).join('')+R(4,35,52,1,n,0,.3),
    donut:()=>arcs(12,7),
    pie:()=>arcs(8,16),
    dots:()=>Array.from({length:40},(_,i)=>O(9+(i%8)*6,6+Math.floor(i/8)*7,2,c[i<17?0:i<28?1:i<35?2:3])).join(''),
    tracks:()=>[[8,40],[19,24],[30,34]].map(([y,x])=>R(6,y,48,2,n,1,.25)+O(x,y+1,3.5,a)).join(''),
    radar:()=>`<polygon points="30,4 46,16 40,34 20,34 14,16" fill="none" stroke="${n}" stroke-opacity=".3"/><polygon points="30,10 41,17 36,30 22,27 19,17" fill="${a}" fill-opacity=".3" stroke="${a}" stroke-width="1.5"/>`,
    stacked:()=>[[6,14,22],[17,22,12],[28,9,18]].map(([y,p,q])=>R(6,y,p,7,a,1)+R(8+p,y,q,7,c[1],1)+R(10+p+q,y,44-p-q,7,c[2],1)).join(''),
    heat:()=>[.2,.45,.9,.6,.3,.35,.8,.5,.25,.15,.15,.3,.55,.95,.7].map((o,i)=>R(4+(i%5)*11,4+Math.floor(i/5)*11,9,9,a,1.5,o)).join(''),
    podium:()=>R(8,18,14,18,a,1.5,.7)+R(23,8,14,28,a,1.5)+R(38,24,14,12,a,1.5,.45),
    ladder:()=>R(8,3,2,34,n,1,.35)+R(50,3,2,34,n,1,.35)+R(10,8,40,4,a,1)+R(10,18,40,4,a,1,.7)+R(10,28,40,4,a,1,.45),
    histogram:()=>[6,14,24,30,22,12,5].map((h,i)=>R(6+i*7,36-h,6,h,a,1)).join(''),
    gauge:()=>`<path d="M10 32a20 20 0 0 1 40 0" fill="none" stroke="${n}" stroke-opacity=".2" stroke-width="6"/><path d="M10 32a20 20 0 0 1 30-17.3" fill="none" stroke="${a}" stroke-width="6"/>`+O(30,32,3,n),
    strip:()=>R(6,19,48,2,n,1,.3)+O(12,20,3,n,.5)+O(48,20,3,n,.5)+O(33,20,5,a),
    scatter:()=>R(9,5,42,30,n,2,.08)+R(29.5,5,1,30,n,0,.25)+R(9,19.5,42,1,n,0,.25)+O(18,12,3.5,a)+O(41,10,3.5,a)+O(36,27,3.5,a)+O(17,28,3.5,a),
    pins:()=>R(6,5,48,30,n,3,.1)+`<path d="M6 35 22 17l10 9 8-6 14 15Z" fill="${n}" opacity=".14"/>`+O(19,13,2.6,a)+O(33,11,2.6,a)+O(42,22,2.6,a)+O(28,23,2.6,a)+O(47,13,2.6,a),
  };
  return`<svg aria-hidden="true" class="ask-viz-pic" viewBox="0 0 60 40" width="60" height="40"><rect width="60" height="40" rx="4" fill="#fff"/>${D[x]?D[x]():''}</svg>`;
}
function _askLookHas(k,viz){const m=ASK_LOOKS[k];return typeof m==='string'?m:(m&&m[viz])||'';}
// A question's own look (the contract's section A): the chart its results are drawn with, picked from small drawings of
// each, the colours (the page's, or its own), then only the choices that kind and chart take.
function _askQLookHtml(v){
  const k=v.kind,V=ASK_VIZ[k];if(!V)return'';
  const L=v.look&&typeof v.look==='object'&&!Array.isArray(v.look)?v.look:(v.look={}),viz=V.includes(L.viz)?L.viz:V[0],has=_askLookHas(k,viz),pal=ASK_PALETTES[L.palette]?L.palette:'',cols=ASK_PALETTES[pal||_askPagePal()];
  const vb=x=>`<button type="button" class="ask-viz${viz===x?' on':''}" aria-pressed="${viz===x}" data-ask-viz="${x}" data-on-click="${_on('_askQLook','viz',x)}">${_askVizSvg(k==='pin'&&x==='dots'?'pins':x,cols)}<span>${esc(t('askVz'+x))}</span></button>`;
  const pb=x=>`<button type="button" class="ask-swb${pal===x?' on':''}" aria-pressed="${pal===x}" data-ask-palette="${x}" data-on-click="${_on('_askQLook','palette',x)}">${_askPlSvg(x||_askPagePal())}<span>${esc(x?t('askPl'+x):t('askPalPage'))}</span></button>`;
  const sel=(c,key,l,name)=>has.includes(c)?`<div class="form-group ask-f"><label for="ask-l-${key}">${esc(t(l))}</label><select id="ask-l-${key}" data-on-change="${_on('_askQLook',key,_P('value'))}">${ASK_LOOK_OPTS[key].map(x=>`<option value="${x}"${(ASK_LOOK_OPTS[key].includes(L[key])?L[key]:ASK_LOOK_OPTS[key][0])===x?' selected':''}>${esc(name(x))}</option>`).join('')}</select></div>`:'';
  const most={cloud:60,bars:10,list:10}[viz]||''; // what the pages show when nothing is said (the contract's)
  const more=[sel('s','sort','askSort',x=>t('askSo'+x)),sel('v','values','askValues',x=>t('askVa'+x)),
    has.includes('n')?`<div class="form-group ask-f"><label for="ask-l-limit">${esc(t('askLimit'))}</label><input type="text" data-num inputmode="numeric" id="ask-l-limit" min="10" max="150" step="1" placeholder="${most}" value="${esc(L.limit==null?'':L.limit)}" data-on-input="${_on('_askQLook','limit',_P('value'))}"></div>`:'',
    sel('c','case','askCase',x=>t('askCa'+x)),sel('a','angle','askAngle',x=>t('askAn'+x)),sel('z','size','askSize',x=>t('askSz'+x))].filter(Boolean);
  return`<div class="ask-look"><div class="ask-look-t" id="ask-q-lk">${esc(t('askGLook'))}</div>
    ${V.length?`<div class="form-group ask-f"><div class="ask-lbl" id="ask-q-vl">${esc(t('askChart'))}</div><div class="ask-vizs" role="group" aria-labelledby="ask-q-vl">${V.map(vb).join('')}</div></div>
    <div class="form-group ask-f"><div class="ask-lbl" id="ask-q-pll">${esc(t('askPalette'))}</div><div class="ask-sws" role="group" aria-labelledby="ask-q-pll">${['',...Object.keys(ASK_PALETTES)].map(pb).join('')}</div></div>`:''}
    ${more.length?`<div class="ask-two ask-look-more">${more.join('')}</div>`:''}
    ${has.includes('t')?`<label class="web-switch ask-sw"><input type="checkbox" class="web-toggle" role="switch" id="ask-l-total"${L.total===false?'':' checked'} data-on-change="${_on('_askQLook','total',_P('checked'))}"><span>${esc(t('askTotalOn'))}</span></label>`:''}</div>`;
}
// A choice of the question's look. The first of each list is not written (the pages take it when nothing is said); the
// colours are the page's until the question picks its own.
function _askQLook(k,v){
  const Q=_askQ();if(!Q)return;
  const L=Q.v.look&&typeof Q.v.look==='object'&&!Array.isArray(Q.v.look)?Q.v.look:(Q.v.look={}),V=ASK_VIZ[Q.v.kind]||[],O=ASK_LOOK_OPTS[k];
  if(k==='viz'){if(v===V[0]||!V.includes(v))delete L.viz;else L.viz=v;}
  else if(k==='palette'){if(ASK_PALETTES[v])L.palette=v;else delete L.palette;}
  else if(k==='total'){if(v)delete L.total;else L.total=false;}
  else if(k==='limit'){const n=Math.round(Number(v));if(String(v==null?'':v).trim()!==''&&Number.isFinite(n))L.limit=n;else delete L.limit;}
  else if(O){if(v===O[0]||!O.includes(v))delete L[k];else L[k]=v;}
  if(k==='viz'||k==='palette')_askQDraw(); // the choices under a chart follow it, and the drawings take the colours
}
// What a question's look keeps when it goes into the draft: its chart only if its kind has it, each choice only where
// that chart takes it, the count inside 10 to 150. Anything else it held is left alone.
function _askLookTidy(v){
  const L=v.look&&typeof v.look==='object'&&!Array.isArray(v.look)?v.look:{},V=ASK_VIZ[v.kind]||[];
  if(!V.includes(L.viz)||L.viz===V[0])delete L.viz;
  const has=_askLookHas(v.kind,L.viz||V[0]||'');
  for(const[c,key]of ASK_LOOK_KEYS)if(!has.includes(c))delete L[key];
  if(!V.length||!ASK_PALETTES[L.palette])delete L.palette;
  if(L.limit!=null){const n=Math.round(Number(L.limit));if(Number.isFinite(n))L.limit=Math.min(150,Math.max(10,n));else delete L.limit;}
  v.look=L;
}
// The settings of a kind (the contract's section 2), each kind its own few fields.
function _askCfgHtml(v){
  const k=v.kind,c=v.config||{};
  const num=(key,l,lo,hi,step)=>`<div class="form-group ask-f"><label for="ask-c-${key}">${esc(t(l))}</label><input type="text" data-num inputmode="decimal" id="ask-c-${key}" min="${lo}" max="${hi}" step="${step||1}" value="${esc(c[key]==null?'':c[key])}" data-on-input="${_on('_askCfgIn',key,_P('value'))}"></div>`;
  const pick=(key,l,lo,hi)=>`<div class="form-group ask-f"><label for="ask-c-${key}">${esc(t(l))}</label><select id="ask-c-${key}" data-on-change="${_on('_askCfgIn',key,_P('value'))}">${Array.from({length:hi-lo+1},(_,i)=>`<option value="${lo+i}"${Number(c[key])===lo+i?' selected':''}>${lo+i}</option>`).join('')}</select></div>`;
  const sw=(key,l)=>`<label class="web-switch ask-sw"><input type="checkbox" class="web-toggle" role="switch" id="ask-c-${key}"${c[key]?' checked':''} data-on-change="${_on('_askCfgIn',key,_P('checked'))}"><span>${esc(t(l))}</span></label>`;
  const txt=(key,l,ar,max)=>`<div class="form-group ask-f"><label for="ask-c-${key}">${esc(t(l))}</label><input type="text" id="ask-c-${key}" ${ar?'dir="rtl" lang="ar"':'dir="ltr"'} autocomplete="off" maxlength="${max}" value="${esc(c[key]||'')}" data-on-input="${_on('_askCfgIn',key,_P('value'))}"></div>`;
  if(k==='cloud')return`<div class="ask-two">${num('per_person','askPerPerson',1,10)}</div>`;
  if(k==='open'||k==='qa')return`<div class="ask-two">${num('per_person','askPerPerson',1,10)}</div>${sw('votes','askVotes')}`;
  if(k==='choice')return`${_askOptsHtml(v)}<div class="ask-two">${num('max_picks','askMaxPicks',1,12)}</div>${sw('change','askChange')}`;
  if(k==='quiz')return`${_askOptsHtml(v)}<div class="ask-two">${num('seconds','askSeconds',5,120)}</div>${sw('speed','askSpeed')}`;
  if(k==='quiz_text')return`<div class="form-group ask-f"><label for="ask-c-accept">${esc(t('askAccept'))}</label><textarea id="ask-c-accept" dir="auto" rows="3" maxlength="900" data-on-input="${_on('_askAcceptIn',_P('value'))}">${esc((Array.isArray(c.accept)?c.accept:[]).join('\n'))}</textarea></div>
    <div class="ask-two">${num('seconds','askSeconds',5,120)}${num('max_len','askMaxLen',5,80)}</div>${sw('speed','askSpeed')}`;
  if(k==='grid')return`${_askOptsHtml(v)}<div class="ask-two">${txt('x_en','askXEn',0,40)}${txt('x_ar','askXAr',1,40)}</div><div class="ask-two">${txt('y_en','askYEn',0,40)}${txt('y_ar','askYAr',1,40)}</div><div class="ask-two">${pick('max','askGridMax',3,10)}</div>`;
  if(k==='form')return _askFieldsHtml(v);
  if(k==='scales')return`${_askOptsHtml(v)}<div class="ask-two">${pick('min','askMin',0,1)}${pick('max','askMax',3,10)}</div><div class="ask-two">${txt('lo_en','askLoEn',0,40)}${txt('lo_ar','askLoAr',1,40)}</div><div class="ask-two">${txt('hi_en','askHiEn',0,40)}${txt('hi_ar','askHiAr',1,40)}</div>`;
  if(k==='ranking')return _askOptsHtml(v);
  if(k==='points')return`${_askOptsHtml(v)}<div class="ask-two">${num('total','askTotal',10,1000)}</div>`;
  if(k==='number')return`<div class="ask-two">${num('min','askNumMin',-1e9,1e9,'any')}${num('max','askNumMax',-1e9,1e9,'any')}</div><div class="ask-two">${num('step','askStep',0,1e9,'any')}${num('correct','askRightNum',-1e9,1e9,'any')}</div><div class="ask-two">${txt('unit_en','askUnitEn',0,12)}${txt('unit_ar','askUnitAr',1,12)}</div>`;
  return'';
}
// The options (or a scale's statements): each in English and Arabic, added, removed and put in order. An option keeps the
// id it was given (a1, a2...), which is what an answer names.
function _askOptsHtml(v){
  const L=v.config.options||[],lim=ASK_OPTS[v.kind],right=v.kind==='choice'||v.kind==='quiz',R=Array.isArray(v.config.correct)?v.config.correct:[];
  const ok=(o,i)=>{const on=R.includes(o.id);return`<button type="button" class="btn-sm btn-muted ask-ok-b${on?' on':''}" aria-pressed="${on}" aria-label="${esc(t('askRightOpt').replace('{0}',i+1))}" data-on-click="${_on('_askOptRight',i)}">${esc(t('askRightMark'))}</button>`;};
  const ib=(fn,ic,l,i,off,arg)=>`<button type="button" class="btn-sm btn-muted ask-ib ask-ib-${ic}"${off?' disabled':''} aria-label="${esc(t(l)+' '+(i+1))}" title="${esc(t(l))}" data-on-click="${_on(fn,i,arg)}">${_askIc(ic,15)}</button>`;
  return`<div class="form-group ask-f"><div class="ask-lbl" id="ask-o-l">${esc(t(v.kind==='scales'?'askStatements':v.kind==='grid'?'askItems':'askOptions'))}</div><div class="ask-os" role="group" aria-labelledby="ask-o-l">${L.map((o,i)=>`<div class="ask-o" data-ask-o="${esc(o.id)}">
      <input type="text" id="ask-o-en-${i}" dir="ltr" autocomplete="off" maxlength="80" aria-label="${esc(t('askOptEn').replace('{0}',i+1))}" placeholder="${esc(t('askEn'))}" value="${esc(o.en||'')}" data-on-input="${_on('_askOptIn',i,'en',_P('value'))}">
      <input type="text" id="ask-o-ar-${i}" dir="rtl" lang="ar" autocomplete="off" maxlength="80" aria-label="${esc(t('askOptAr').replace('{0}',i+1))}" placeholder="${esc(t('askAr'))}" value="${esc(o.ar||'')}" data-on-input="${_on('_askOptIn',i,'ar',_P('value'))}">
      <span class="ask-o-acts">${right?ok(o,i):''}${ib('_askOptMove','up','askUp',i,i===0,-1)}${ib('_askOptMove','down','askDown',i,i===L.length-1,1)}${ib('_askOptDel','trash','removeBtn',i,L.length<=lim[0],0)}</span></div>`).join('')}</div>
    <div><button type="button" class="btn-sm btn-secondary ask-add" id="ask-o-add"${L.length>=lim[1]?' disabled':''} data-on-click="${_on('_askOptAdd')}">${_askIc('plus',13)} ${esc(t('askAddOpt'))}</button></div></div>`;
}
// A short form's fields (1 to 8): each a label in English and Arabic, what it takes (text, a number, one of 2 to 12
// options) and whether it must be filled. A field keeps the id it was given (f1, f2...), which is what an answer names.
function _askFieldsHtml(v){
  const F=v.config.fields||[];
  const ib=(act,ic,l,n,off,i,a)=>`<button type="button" class="btn-sm btn-muted ask-ib ask-ib-${ic}"${off?' disabled':''} aria-label="${esc(t(l)+' '+n)}" title="${esc(t(l))}" data-on-click="${_on('_askField',act,i,a)}">${_askIc(ic,15)}</button>`;
  const tx=(id,ar,lbl,val,on)=>`<input type="text" id="${id}" ${ar?'dir="rtl" lang="ar"':'dir="ltr"'} autocomplete="off" maxlength="80" aria-label="${esc(lbl)}" placeholder="${esc(t(ar?'askAr':'askEn'))}" value="${esc(val||'')}" data-on-input="${on}">`;
  return`<div class="form-group ask-f"><div class="ask-lbl" id="ask-ff-l">${esc(t('askFields'))}</div><div class="ask-ffs" role="group" aria-labelledby="ask-ff-l">${F.map((f,i)=>{
      const n=i+1,O=f.options||[];
      return`<div class="ask-ff" data-ask-ff="${esc(f.id)}"><div class="ask-o">${tx('ask-ff-en-'+i,0,t('askFieldEn').replace('{0}',n),f.en,_on('_askField','in',i,'en',_P('value')))}${tx('ask-ff-ar-'+i,1,t('askFieldAr').replace('{0}',n),f.ar,_on('_askField','in',i,'ar',_P('value')))}
        <span class="ask-o-acts">${ib('move','up','askUp',n,i===0,i,-1)}${ib('move','down','askDown',n,i===F.length-1,i,1)}${ib('del','trash','removeBtn',n,F.length<2,i,0)}</span></div>
        <div class="ask-ff-row"><select id="ask-ff-ty-${i}" aria-label="${esc(t('askFieldType').replace('{0}',n))}" data-on-change="${_on('_askField','type',i,_P('value'))}">${['text','number','choice'].map(x=>`<option value="${x}"${f.type===x?' selected':''}>${esc(t('askFt'+x))}</option>`).join('')}</select>
          <label class="web-switch ask-sw"><input type="checkbox" class="web-toggle" role="switch"${f.required!==false?' checked':''} data-on-change="${_on('_askField','in',i,'required',_P('checked'))}"><span>${esc(t('askRequired'))}</span></label></div>
        ${f.type==='choice'?`<div class="ask-ffo">${O.map((o,j)=>`<div class="ask-o">${tx('ask-ff-'+i+'-en-'+j,0,t('askFieldOptEn').replace('{0}',n).replace('{1}',j+1),o.en,_on('_askField','oin',i,j,'en',_P('value')))}${tx('ask-ff-'+i+'-ar-'+j,1,t('askFieldOptAr').replace('{0}',n).replace('{1}',j+1),o.ar,_on('_askField','oin',i,j,'ar',_P('value')))}
          <span class="ask-o-acts"><button type="button" class="btn-sm btn-muted ask-ib ask-ib-trash"${O.length<3?' disabled':''} aria-label="${esc(t('removeBtn')+' '+n+'.'+(j+1))}" title="${esc(t('removeBtn'))}" data-on-click="${_on('_askField','odel',i,j)}">${_askIc('trash',15)}</button></span></div>`).join('')}
          <div><button type="button" class="btn-sm btn-muted ask-ffo-add"${O.length>=12?' disabled':''} aria-label="${esc(t('askAddOpt')+' '+n)}" data-on-click="${_on('_askField','oadd',i)}">${_askIc('plus',13)} ${esc(t('askAddOpt'))}</button></div></div>`:''}</div>`;}).join('')}</div>
    <div><button type="button" class="btn-sm btn-secondary ask-ff-add" id="ask-ff-add"${F.length>=8?' disabled':''} data-on-click="${_on('_askField','add')}">${_askIc('plus',13)} ${esc(t('askAddField'))}</button></div></div>`;
}
// What staff do to a form's fields: in / oin take what was typed (nothing is drawn again), the rest change the list.
function _askField(act,i,a,b,c){
  const Q=_askQ();if(!Q)return;
  const F=Q.v.config.fields||(Q.v.config.fields=[]),f=F[i],next=(L,p)=>_askNewId(Q,p,L);
  if(act==='add'){if(F.length>=8)return;F.push({id:next(F,'f'),en:'',ar:'',type:'text',required:true});}
  else if(!f)return;
  else if(act==='in'){f[a]=b;return;}
  else if(act==='oin'){const o=(f.options||[])[a];if(o)o[b]=c;return;}
  else if(act==='type'){f.type=['number','choice'].includes(a)?a:'text';if(f.type==='choice'&&!(f.options||[]).length){f.options=[];for(let n=0;n<2;n++)f.options.push({id:next(f.options,'a'),en:'',ar:''});}} // ids never used before on a saved question, as an added option gets (app32-5: a1 and a2 again counted the old answers for the new options)
  else if(act==='del'){if(F.length<2)return;F.splice(i,1);}
  else if(act==='move'){if(!F[i+a])return;F[i]=F[i+a];F[i+a]=f;}
  else if(act==='oadd'){const L=f.options||(f.options=[]);if(L.length>=12)return;L.push({id:next(L,'a'),en:'',ar:''});}
  else if(act==='odel'){if((f.options||[]).length<3)return;f.options.splice(a,1);}
  else return;
  Q.err='';_askQDraw();
  const g=act==='add'?document.getElementById('ask-ff-en-'+(F.length-1)):act==='oadd'?document.getElementById('ask-ff-'+i+'-en-'+(f.options.length-1)):act==='move'?document.querySelector(`#ask-pop .ask-ff[data-ask-ff="${CSS.escape(String(f.id))}"] .ask-ib:not([disabled])`):null;
  if(g)g.focus();
}
// A pin's right area, marked on its picture: a tap puts its centre there, and three sliders move it and size it (the
// keyboard's way to the same thing; they run left to right in every language, as the picture does). x and y are shares of the picture's width and height from its top left corner,
// r a share of its width (0.01 to 0.5). It is optional: with none, no place is "right".
function _askPinHtml(v){
  if(!/^https:\/\//i.test(v.image||''))return''; // no picture yet: nothing to mark it on
  const c=v.config||{},k=c.correct&&typeof c.correct==='object'?c.correct:null,pc=n=>Math.round((+n||0)*100);
  const rg=(key,l,lo,hi)=>`<div class="form-group ask-f"><label for="ask-pin-${key}">${esc(t(l))}</label><input type="range" id="ask-pin-${key}" dir="ltr" min="${lo}" max="${hi}" step="1" value="${pc(k[key])}" data-on-input="${_on('_askPin','set',key,_P('value'))}"></div>`;
  return`<div class="form-group ask-f"><div class="ask-lbl" id="ask-pin-l">${esc(t('askPinRight'))}</div>
    <div class="ask-pin" id="ask-pin" dir="ltr" data-on-click="${_on('_askPin','at',_EV,_EL)}"><img src="${esc(_askPicSrc(v.image))}" alt="${esc(t('askPic'))}" draggable="false">${k?`<span class="ask-pin-ring" id="ask-pin-ring" data-cssv="${_cssv({'--x':pc(k.x)+'%','--y':pc(k.y)+'%','--d':pc(k.r)*2+'%'})}"></span>`:''}</div>
    ${k?`<div class="ask-two">${rg('x','askPinX',0,100)}${rg('y','askPinY',0,100)}</div><div class="ask-two">${rg('r','askPinR',1,50)}<div class="ask-pin-rm"><button type="button" class="btn-sm btn-muted" id="ask-pin-clear" data-on-click="${_on('_askPin','clear')}">${esc(t('askPinNone'))}</button></div></div>`
      :`<div><button type="button" class="btn-sm btn-secondary" id="ask-pin-add" data-on-click="${_on('_askPin','add')}">${esc(t('askPinAdd'))}</button></div>`}</div>`;
}
// A pin's picture is drawn whole and never taller than the screen has room for: its box takes the picture's own
// proportions (--ar, known once the picture has come), so a place on the box is the same place on the picture.
function _askPinFit(root){
  root.querySelectorAll('.ask-pin img').forEach(i=>{
    const fit=()=>{if(i.naturalWidth&&i.naturalHeight)i.parentNode.style.setProperty('--ar',(i.naturalWidth/i.naturalHeight).toFixed(4));};
    if(i.complete)fit();else i.addEventListener('load',fit,{once:true});
  });
}
function _askPin(act,a,b){
  const Q=_askQ();if(!Q)return;
  const c=Q.v.config||(Q.v.config={}),k=c.correct&&typeof c.correct==='object'?c.correct:null,lim=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  if(act==='at'){const r=b.getBoundingClientRect();if(!r.width||!r.height)return;c.correct={x:+lim((a.clientX-r.left)/r.width,0,1).toFixed(2),y:+lim((a.clientY-r.top)/r.height,0,1).toFixed(2),r:k?k.r:.1};}
  else if(act==='add')c.correct={x:.5,y:.5,r:.1};
  else if(act==='clear')delete c.correct;
  else if(act==='set'&&k){ // a slider moved: the ring follows it, and nothing else is drawn again
    k[a]=lim(Math.round(Number(b))||0,a==='r'?1:0,a==='r'?50:100)/100;
    const g=document.getElementById('ask-pin-ring');
    if(g){g.style.setProperty('--x',k.x*100+'%');g.style.setProperty('--y',k.y*100+'%');g.style.setProperty('--d',k.r*200+'%');}
    return;
  }
  else return;
  Q.err='';_askQDraw();
  const f=document.getElementById(act==='clear'?'ask-pin-add':act==='add'?'ask-pin-x':'');if(f)f.focus();
}
// Approve before they show (written answers only) and who sees the results.
function _askQRules(v){
  const opt=(x,l)=>`<option value="${x}"${v.results===x?' selected':''}>${esc(t(l))}</option>`;
  return`${ASK_TEXT.includes(v.kind)?`<label class="web-switch ask-sw"><input type="checkbox" class="web-toggle" role="switch" id="ask-q-mod"${v.moderated?' checked':''} data-on-change="${_on('_askQIn','moderated',_P('checked'))}"><span>${esc(t('askModerated'))}</span></label>`:''}
    <div class="form-group ask-f"><label for="ask-q-res">${esc(t('askResWho'))}</label><select id="ask-q-res" data-on-change="${_on('_askQIn','results',_P('value'))}">${opt('live','askResLive')}${opt('answered','askResAnswered')}${opt('closed','askResClosed')}${opt('staff','askResStaff')}</select></div>`;
}
function _askQKind(k){
  const Q=_askQ();if(!Q||!ASK_KINDS.includes(k)||Q.v.kind===k)return;
  const v=Q.v,o=v.config&&v.config.options,c=_askCfgDef(k);
  if(ASK_OPTS[k])c.options=Array.isArray(o)&&o.length?o.slice(0,ASK_OPTS[k][1]):_askOptsNew(2);
  v.kind=k;v.config=c;Q.err='';
  if(k!=='info'&&k!=='pin')v.image=null; // a picture is a text slide's, or a pin's
  if(v.look)delete v.look.viz; // a chart is its kind's
  _askQDraw();
  const b=document.querySelector(`#ask-pop .ask-kind[data-ask-kind="${k}"]`);if(b)b.focus();
}
function _askQIn(k,v){const Q=_askQ();if(Q)Q.v[k]=v;}
// The right option, marked or unmarked (a multiple choice may have none, a quiz needs one; several may be right).
function _askOptRight(i){
  const Q=_askQ(),c=Q&&Q.v.config,o=c&&(c.options||[])[i];if(!o)return;
  const R=Array.isArray(c.correct)?c.correct:[];
  c.correct=R.includes(o.id)?R.filter(x=>x!==o.id):[...R,o.id];
  Q.err='';_askQDraw();
}
// The answers a typed quiz accepts, one a line (1 to 10, compared with case, spaces and punctuation ignored).
function _askAcceptIn(v){const Q=_askQ();if(Q)Q.v.config.accept=String(v||'').split('\n');}
function _askCfgIn(k,v){const Q=_askQ();if(Q)Q.v.config[k]=v;}
function _askOptIn(i,k,v){const Q=_askQ(),o=Q&&(Q.v.config.options||[])[i];if(o)o[k]=v;}
function _askOptAdd(){
  const Q=_askQ(),lim=Q&&ASK_OPTS[Q.v.kind];if(!lim)return;
  const L=Q.v.config.options||(Q.v.config.options=[]);if(L.length>=lim[1])return;
  L.push({id:_askNewId(Q,'a',L),en:'',ar:''});
  Q.err='';_askQDraw();
  const f=document.getElementById('ask-o-en-'+(L.length-1));if(f)f.focus();
}
function _askOptDel(i){
  const Q=_askQ(),L=Q&&Q.v.config.options;if(!L||!L[i])return;
  const gone=L[i].id,c=Q.v.config;if(Array.isArray(c.correct))c.correct=c.correct.filter(x=>x!==gone); // its Right mark goes with it
  L.splice(i,1);Q.err='';_askQDraw();
  const f=document.getElementById('ask-o-add');if(f)f.focus();
}
function _askOptMove(i,dir){
  const Q=_askQ(),L=Q&&Q.v.config.options,j=i+dir;if(!L||!L[i]||!L[j])return;
  const o=L[i];L[i]=L[j];L[j]=o;_askQDraw();
  const r=document.querySelector(`#ask-pop .ask-o[data-ask-o="${CSS.escape(String(o.id))}"]`),b=r&&(r.querySelector(`.ask-ib-${dir<0?'up':'down'}:not([disabled])`)||r.querySelector('.ask-ib:not([disabled])'));if(b)b.focus();
}
// Done: the settings are checked and the question goes into the draft (the page's Save writes it).
function _askQDone(){
  const C=_ask().cur,Q=C&&C.q;if(!Q)return;
  const v=Q.v,r=_askCfgNorm(v.kind,v.config);
  const err=r.err||(v.kind==='pin'&&!/^https:\/\//i.test(v.image||'')?'askPinNeedsPic':''); // the database refuses a pin with no picture
  if(err){{const mn=(ASK_OPTS[v.kind]||[2])[0];Q.err=_tnk(err,mn).replace('{0}',mn);};_askQDraw();const e=document.getElementById('ask-q-err');if(e)e.scrollIntoView({block:'nearest'});return;}
  for(const k of['title_en','title_ar','help_en','help_ar'])v[k]=String(v[k]||'').trim();
  v.config=r.cfg;_askLookTidy(v);
  if(Q.i>=0)C.d.qs[Q.i]=v;else C.d.qs.push(v);
  delete C.errs.qs;C.q=null;_askQDraw();renderAsk();
  const b=document.querySelector(`#tab-ask .ask-q[data-ask-q="${CSS.escape(v.k)}"] .ask-q-ed`);if(b)b.focus();
}

// ── Saving the draft ──
// What stops a save, said on the field: a title, a link name, a tag for a tagged page, a real window.
function _askCheck(start){
  const C=_ask().cur,d=C.d,E=C.errs={};
  d.slug=String(d.slug||'').replace(/^-+|-+$/g,'');
  if(d.auto&&d.slug.length<3)d.slug=((d.slug||'ask')+'-'+String(Date.now()).slice(-5)).slice(0,40); // a title with no Latin letters: a name to start from
  if(!d.title_en.trim()&&!d.title_ar.trim())E.title='askNeedTitle';
  if(d.slug.length<3||d.slug.length>40||!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug))E.slug='askSlugBad';
  if(d.audience==='tags'&&!d.tag_ids.length)E.tags='askAudPick';
  if(d.audience==='interests'&&!d.interest_keys.length)E.ints='askIntPick';
  if(d.audience!=='link'){ // whole years, 1 to 120, the youngest not above the oldest (ask_pages' own checks)
    const lo=d.min_age===''?null:Number(d.min_age),hi=d.max_age===''?null:Number(d.max_age),ok=v=>v==null||(Number.isInteger(v)&&v>=1&&v<=120);
    if(!ok(lo)||!ok(hi)||(lo!=null&&hi!=null&&hi<lo))E.age='askAgeBad';
  }
  const o=d.oOn?_askIso(d.opens):null,c=d.cOn?_askIso(d.closes):null;
  if(d.oOn&&!o)E.opens='askWhenBad';
  if(d.cOn&&!c)E.closes='askWhenBad';else if(c&&o&&Date.parse(c)<=Date.parse(o))E.closes='askCloseBad';
  else if(start&&c&&Date.parse(c)<=Date.now())E.closes='askClosePast'; // started with a closing time already gone, it would stay closed
  if(start&&!d.qs.length)E.qs='askNeedQ';
  const k=Object.keys(E)[0];if(!k)return true;
  C.tab='setup';renderAsk();
  const f=document.getElementById({title:'ask-title-en',slug:'ask-slug',opens:'ask-opens',closes:'ask-closes',age:'ask-min_age'}[k]||'')||document.querySelector('#tab-ask .ask-err');
  if(f){try{f.focus();}catch(_){}f.scrollIntoView({block:'center'});}
  return false;
}
// The database's own refusals in Ask's words: an account that may look but not change (FORBIDDEN, row-level security),
// a link name another page has (23505 on the page), settings the question's kind does not take (ASK_CONFIG), another
// kind for a question people have answered in any round (ASK_KIND_LOCKED). True when it said so; anything else is
// _writeErr's to say.
function _askSaid(res,page){
  const e=res&&res.error;if(!e)return false;
  if(_askNo(res))return true;
  const m=String(e.message||'');
  if(/ASK_KIND_LOCKED/.test(m)){toast(t('askKindLocked'),'error');return true;}
  if(page&&String(e.code)==='23505'&&!/_code\b|\(code\)/.test(m)){
    const C=_ask().cur;
    if(C){C.errs.slug='askSlugTaken';C.tab='setup';renderAsk();const f=document.getElementById('ask-slug');if(f)f.focus();}
    toast(t('askSlugTaken'),'error');return true;
  }
  if(/ASK_CONFIG/.test(m)){toast(t('askCfgBad'),'error');return true;}
  return false;
}
// An update that changed no row was refused (the database lets only those who may change People write): said like any refusal.
function _askNone(res){return res&&!res.error&&Array.isArray(res.data)&&!res.data.length?{error:{code:'42501',message:'no row changed'}}:res;}
// Writes the draft: the page, then its questions in order (one deleted, added, changed or moved), every write checked.
// False as soon as one is refused: what was written stays written, and the draft keeps the rest for the next Save.
async function _askWrite(C){
  const d=C.d,b0=C.d0?JSON.parse(C.d0):null,pg=x=>JSON.stringify({...x,qs:0,del:0,auto:0});
  if(C.id==null||!b0||pg(d)!==pg(b0)){
    // who else a page for accounts leaves out goes only with such a page: the database refuses the rules on a link page
    const acc=d.audience!=='link',age=v=>String(v).trim()===''?null:Math.round(Number(v));
    const body={title_en:d.title_en.trim(),title_ar:d.title_ar.trim(),intro_en:d.intro_en.trim(),intro_ar:d.intro_ar.trim(),slug:d.slug,audience:d.audience,tag_ids:d.audience==='tags'?d.tag_ids.slice():[],
      not_tag_ids:acc?d.not_tag_ids.slice():[],only_gender:acc&&d.only_gender?d.only_gender:null,min_age:acc?age(d.min_age):null,max_age:acc?age(d.max_age):null,
      opens_at:d.oOn?_askIso(d.opens):null,closes_at:d.cOn?_askIso(d.closes):null,after_close:d.after_close,listed:!!d.listed,notes:d.notes.trim(),look:_askLookOut(d.look),block_words:d.block_words.slice(),pace:d.pace};
    if(d.audience==='interests'||d.hasInt)body.interest_keys=d.audience==='interests'?d.interest_keys.slice():[];
    let res;
    if(C.id!=null){try{res=await sb.from('ask_pages').update(body).eq('id',C.id).select('id');}catch(e){res={error:e};}res=_askNone(res);}
    else{try{res=await sb.from('ask_pages').insert({...body,status:'draft'}).select();}catch(e){res={error:e};}}
    if(_askSaid(res,true)||_writeErr(res,'ask page'))return false;
    if(C.id==null){const row=res.data&&res.data[0];if(!row||row.id==null){errorBar(t('errSomethingWrong'));return false;}C.id=row.id;C.row=row;}
  }
  for(const id of d.del.slice()){
    if(await _wr(sb.from('ask_questions').delete().eq('id',id),'ask question'))return false;
    d.del=d.del.filter(x=>x!==id);
  }
  // a question with no words of its own takes the page's title
  const qb=(q,i,pt)=>{const own=q.title_en||q.title_ar;return{kind:q.kind,pos:i+1,title_en:own?q.title_en:pt.title_en.trim(),title_ar:own?q.title_ar:pt.title_ar.trim(),help_en:q.help_en,help_ar:q.help_ar,config:q.config,moderated:!!q.moderated,results:q.results,look:q.look||{},image:q.image||null};};
  const was=new Map(((b0&&b0.qs)||[]).map((q,i)=>[q.id,JSON.stringify(qb(q,i,b0))]));
  for(let i=0;i<d.qs.length;i++){
    const q=d.qs[i],body=qb(q,i,d);
    let res;
    if(q.id!=null){
      if(was.get(q.id)===JSON.stringify(body))continue;
      try{res=await sb.from('ask_questions').update(body).eq('id',q.id).select('id');}catch(e){res={error:e};}
      res=_askNone(res);
    }else{try{res=await sb.from('ask_questions').insert({...body,page_id:C.id,open:q.open!==false}).select();}catch(e){res={error:e};}}
    if(_askSaid(res,false)||_writeErr(res,'ask question'))return false;
    if(q.id==null){const row=res.data&&res.data[0];if(row&&row.id!=null)q.id=row.id;}
  }
  return true;
}
// Save keeps a draft a draft; Start saves and puts the page live (staff_ask_control).
async function _askSave(start){
  const A=_ask(),C=A.cur;if(!C||!C.d||C.saving||!_askCan())return false;
  if(!_askCheck(start))return false;
  // every control, not only the buttons: what was typed while the writes were out was taken for saved and then replaced by the server's copy (full review 2026-12-22, app32-4); the paint at the end gives them back
  C.saving=true;document.querySelectorAll('#tab-ask button,#tab-ask input,#tab-ask textarea,#tab-ask select').forEach(b=>{b.disabled=true;});
  let ok=false;
  try{ok=await _askWrite(C);}catch(e){_writeErr({error:e||{message:'failed'}},'ask save');}
  C.dq=(C.dq|0)+1; // a read of the page already on its way is older than this write (_askDetail)
  if(ok){
    C.d0=JSON.stringify(C.d);
    if(start)ok=await _askCtl('start');
    if(ok)toast(t(start?'askStarted':'askSaved'));
    A.at=0;_askLoad(true);_askCount(true);
    if(A.cur===C)await _askDetail();
  }
  C.saving=false;
  if(A.cur===C)_askPaint();
  return ok;
}
function _askAfterCtl(){const A=_ask();A.at=0;_askLoad(true);_askCount(true);_askDetail();}
async function _askEnd(){
  const C=_ask().cur;if(!C||!C.id||!_askCan())return;
  if(!await askConfirm({title:t('askEndAsk'),body:esc(_askT(_askPg())),confirmLabel:t('askEnd'),confirmClass:'btn-primary'}))return;
  if(_ask().cur===C&&await _askCtl('end'))_askAfterCtl();
}
async function _askDelPage(){
  const A=_ask(),C=A.cur;if(!C||!C.id||!_askCan())return;
  const p=_askPg()||{},n=((C.det&&C.det.questions)||[]).reduce((s,q)=>s+(q.answers|0),0);
  if(!await askConfirm({title:t('askDelAsk'),body:esc(_askT(p)||p.slug||'')+(n?`<div>${esc(t('askAnswers'))} <bdi>${n}</bdi></div>`:''),confirmLabel:t('deleteBtn'),confirmClass:'btn-red'}))return;
  if(A.cur!==C||await _wr(sb.from('ask_pages').delete().eq('id',C.id),'ask page'))return;
  A.cur=null;A.pages=(A.pages||[]).filter(x=>x.id!==C.id);A.at=0;renderAsk();_askCount(true);
}
// Duplicate: a draft copy of the page as it is saved. Its titles say (copy), its link name ends -copy (made its own: the
// database refuses a name another page has, and the next number is tried); every question comes with its settings, its
// look and its picture; the look, who sees it and the blocked words come too. No answers, round 1, not started, and no
// window: a copy is for another day. The page first, then its questions in order, every write checked.
async function _askDup(){
  const A=_ask(),C=A.cur;if(!C||!C.id||!C.det||C.saving||!_askCan())return;
  if(_askDirty()){toast(t('askDupSave'),'error');return;}
  const p=C.det.page,arr=x=>Array.isArray(x)?x.slice():[],obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{},cut=(v,add)=>v?String(v).slice(0,120-add.length)+add:'';
  const body={title_en:cut(p.title_en,' (copy)'),title_ar:cut(p.title_ar,' (نسخة)'),intro_en:p.intro_en||'',intro_ar:p.intro_ar||'',audience:p.audience,tag_ids:arr(p.tag_ids),not_tag_ids:arr(p.not_tag_ids),
    only_gender:p.only_gender||null,min_age:p.min_age==null?null:p.min_age,max_age:p.max_age==null?null:p.max_age,opens_at:null,closes_at:null,after_close:p.after_close,listed:!!p.listed,notes:p.notes||'',
    look:obj(p.look),block_words:arr(p.block_words),pace:p.pace==='live'?'live':'self',status:'draft'};
  if(Array.isArray(p.interest_keys))body.interest_keys=p.interest_keys.slice();
  C.saving=true;_askPaint();
  const name=n=>{const end='-copy'.concat(n>1?'-'+n:'');return String(p.slug||'ask').slice(0,40-end.length).replace(/-+$/,'')+end;},taken=new Set((A.pages||[]).map(x=>x.slug));
  let res=null,row=null,n=1;
  for(let tries=0;tries<6;tries++){
    let slug=name(n);while(taken.has(slug))slug=name(++n);
    try{res=await sb.from('ask_pages').insert({...body,slug}).select();}catch(e){res={error:e};}
    if(!(res&&res.error&&String(res.error.code)==='23505'))break;
    taken.add(slug); // another page took the name meanwhile: the next one
  }
  let ok=!(_askNo(res)||_writeErr(res,'ask copy'));
  if(ok){row=res.data&&res.data[0];if(!row||row.id==null){errorBar(t('errSomethingWrong'));ok=false;}}
  if(ok){
    const qs=(C.det.questions||[]).slice().sort((a,b)=>(a.pos|0)-(b.pos|0)||a.id-b.id);
    for(let i=0;ok&&i<qs.length;i++){
      const q=qs[i];let r;
      try{r=await sb.from('ask_questions').insert({page_id:row.id,pos:i+1,kind:q.kind,title_en:q.title_en||'',title_ar:q.title_ar||'',help_en:q.help_en||'',help_ar:q.help_ar||'',config:obj(q.config),moderated:q.moderated!==false,results:q.results||'live',look:obj(q.look),image:q.image||null,open:true}).select('id');}catch(e){r={error:e};}
      ok=!(_askSaid(r,false)||_writeErr(r,'ask copy'));
    }
  }
  C.saving=false;
  if(_ask().cur!==C)return;
  if(!row){_askPaint();return;}
  // the copy, such as it was written, on its Setup (a question the database refused is said above, and the rest is there to finish)
  A.pages=[{...row,questions:0,answers:0,people:0,pending:0,open:false},...(A.pages||[])];A.at=0;_askLoad(true);
  _askOpen(row.id,'setup');
}

// ── The answers, and their approval ──
function _askQMap(){const C=_ask().cur,m=new Map();((C.det&&C.det.questions)||[]).forEach(q=>m.set(String(q.id),q));return m;}
function _askBody(a){return a.body!=null&&a.body!==''?String(a.body):String((a.value&&a.value.t)||'');}
function _askOptName(q,id){const o=((q.config&&q.config.options)||[]).find(x=>x.id===id);return(o&&(S.lang==='ar'?(o.ar||o.en):(o.en||o.ar)))||String(id);}
// What a person answered, in words: the text they wrote, or the options by their names.
function _askSum(a,q,bare){
  const v=a.value&&typeof a.value==='object'?a.value:{},k=q?q.kind:'',c=(q&&q.config)||{};
  if(ASK_TEXT.includes(k))return _askBody(a);
  if(k==='choice')return(Array.isArray(v.o)?v.o:[]).map(id=>_askOptName(q,id)).join(', ');
  if(k==='quiz')return(Array.isArray(v.o)?v.o:[]).map(id=>_askOptName(q,id)).join(', ')+(bare?'':_askPts(a));
  if(k==='quiz_text')return _askBody(a)+(bare?'':_askPts(a));
  if(k==='grid'){const g=v.g||{};return(c.options||[]).filter(o=>Array.isArray(g[o.id])).map(o=>_askOptName(q,o.id)+': '+g[o.id][0]+', '+g[o.id][1]).join(' · ');}
  if(k==='pin')return v.x==null||v.y==null?'':Math.round(v.x*100)+'%, '+Math.round(v.y*100)+'%';
  if(k==='form')return _askFormCells(a,q).filter(x=>x[1]!=='').map(x=>x[0]+': '+x[1]).join(' · ');
  if(k==='ranking')return(Array.isArray(v.r)?v.r:[]).map((id,i)=>(i+1)+'. '+_askOptName(q,id)).join(', ');
  if(k==='scales'||k==='points'){const m=(k==='scales'?v.s:v.p)||{};return(c.options||[]).filter(o=>m[o.id]!=null).map(o=>_askOptName(q,o.id)+': '+m[o.id]).join(', ');}
  if(k==='number'){const u=S.lang==='ar'?(c.unit_ar||c.unit_en):(c.unit_en||c.unit_ar);return v.n==null?'':String(v.n)+(u?' '+u:'');}
  return'';
}
// A form answer as its fields, in the form's order: [[the field's label, what was given, in words]].
function _askFormCells(a,q){
  const f=(a.value&&a.value.f)||{},ar=S.lang==='ar',nm=x=>(ar?(x.ar||x.en):(x.en||x.ar))||'';
  return((q&&q.config&&q.config.fields)||[]).map(x=>{const v=f[x.id],o=x.type==='choice'&&v!=null?(x.options||[]).find(y=>y.id===v):null;return[nm(x)||String(x.id),v==null?'':o?nm(o)||String(v):String(v)];});
}
// A quiz answer's points, and the time it took when its question was on the clock.
function _askPts(a){return a.score==null?'':' · '+_tnk('askPts',a.score).replace('{0}',a.score)+(a.ms==null?'':' · '+t('askSecN').replace('{0}',(a.ms/1000).toFixed(1)));}
// A question with a right answer to reveal: a quiz always, a multiple choice, a number or a pin when one was set.
function _askHasRight(q){const c=(q&&q.config)||{};return ASK_QUIZ.includes(q.kind)||(q.kind==='choice'&&Array.isArray(c.correct)&&c.correct.length>0)||(q.kind==='number'&&typeof c.correct==='number')||(q.kind==='pin'&&!!c.correct&&typeof c.correct==='object');}
function _askStTxt(s){return t(s==='pending'?'askAWait':s==='approved'?'askAOk':'askANo');}
// The answers these screens draw: those of the nine kinds (another kind's are left alone). The rows read so far, and
// the ones waiting: all of them, from their own read while the rows read so far are not every answer.
function _askARows(L){
  const C=_ask().cur,Q=_askQMap();
  return(L||C.ans||[]).filter(a=>{const q=Q.get(String(a.question_id));return!!q&&ASK_KINDS.includes(q.kind);});
}
function _askPendRows(){const C=_ask().cur;return _askARows(C.pend||C.ans).filter(a=>a.status==='pending');}
function _askAFind(id){const C=_ask().cur;return C&&[...(C.ans||[]),...(C.pend||[])].find(x=>String(x.id)===String(id));}
function _askAShown(){
  const C=_ask().cur,f=C.at,q=a=>!C.aq||String(a.question_id)===C.aq;
  if(f==='pending')return _askPendRows().filter(q).reverse(); // waiting: the longest wait first, so a new answer never moves the row under a finger
  return _askARows().filter(a=>(f==='all'||a.status===f)&&q(a));
}
// Show more under a list of answers: the rows read but not yet shown, then older ones from the database until some more
// of this list have come (a list of the few not approved may sit pages apart) or none are left.
async function _askMore(who){
  const C=_ask().cur;if(!C||!C.ans||C.mBusy)return;
  const k=who?'wn':'an',step=who?50:60,n=()=>(who?_askARows():_askAShown()).length;
  if(C[k]>=n()&&!C.end&&(who||C.at!=='pending')){
    C.mBusy=true;renderAsk();
    for(let i=0;i<10&&_ask().cur===C&&!C.end&&C[k]>=n();i++){const lo=C.lo;await _askOlder();if(C.lo===lo&&!C.end)break;}
    C.mBusy=false;
    if(_ask().cur!==C)return;
  }
  C[k]+=step;C.ansSig='';renderAsk();
}
function _askMoreHtml(who,len){
  const C=_ask().cur,shown=who?C.wn:C.an,older=!C.end&&(who||C.at!=='pending');
  if(len<=shown&&!older)return'';
  return`<div><button type="button" class="btn-secondary btn-sm ask-more"${C.mBusy?' disabled':''} data-on-click="${_on('_askMore',!!who)}">${esc(len>shown?t('amShowMore').replace('{0}',Math.min(who?50:60,len-shown)):t('askOlder'))}</button></div>`;
}
function _askARowHtml(a,Q,can){
  const q=Q.get(String(a.question_id)),txt=_askSum(a,q),st=a.status;
  const B=(cls,l,fn,pr)=>`<button type="button" class="btn-sm ${pr?'btn-primary':'btn-secondary'} ${cls}" data-on-click="${_on(...fn)}">${esc(t(l))}</button>`;
  const who=[a.name?`<b><bdi>${esc(a.name)}</bdi></b>`:'',a.phone?_piiLink('phone',a.phone,a.customer_id,'ask:'+a.id,'tel:'+a.phone,'call'):'',`<bdi class="ask-nw">${esc(fmtStamp(a.created_at))}</bdi>`,`<bdi>${esc(_askT(q))}</bdi>`].filter(Boolean).join(' · ');
  return`<div class="ask-a" data-ask-a="${esc(String(a.id))}" data-status="${esc(st)}">${can?_lsBox('askA',a.id,txt.slice(0,40)):''}
    <div class="ask-a-main"><div class="ask-a-txt"><bdi>${esc(txt)}</bdi></div><div class="am-meta ask-a-by">${who}</div></div>
    <div class="ask-a-marks"><span class="ask-chip ask-c-${esc(st)}">${esc(_askStTxt(st))}</span>${a.flagged?`<span class="ask-chip ask-c-flag">${esc(t('askFlagged'))}</span>`:''}${ASK_QUIZ.includes(q.kind)&&a.score!=null?`<span class="ask-chip ${a.score>0?'ask-c-done':'ask-c-rejected'}">${esc(t(a.score>0?'askRightMark':'askWrong'))}</span>`:''}${q.kind==='qa'&&a.answered?`<span class="ask-chip ask-c-done">${esc(t('askAnswered'))}</span>`:''}</div>
    ${can?`<div class="ask-a-acts">${st!=='approved'?B('ask-ok','askApprove',['_askReview',[a.id],'approved'],st==='pending'):''}${st==='pending'?`<button type="button" class="btn-sm btn-secondary ask-hide-w" aria-label="${esc(t('askHideOf').replace('{0}',txt.slice(0,80)))}" data-on-click="${_on('_askHideW',a.id)}">${_askIc('hide',14)} ${esc(t('askHideA'))}</button>`:st!=='rejected'?B('ask-no','askReject',['_askReview',[a.id],'rejected']):''}${st!=='pending'?B('ask-wait','askToWait',['_askReview',[a.id],'pending']):''}${ASK_TEXT.includes(q.kind)?B('ask-edit','askEditText',['_askEditText',a.id]):''}${q.kind==='qa'?B('ask-ans',a.answered?'askNotAnswered':'askMarkAnswered',['_askAnswered',a.id,!a.answered]):''}${B('ask-adel','deleteBtn',['_askDelA',a.id])}</div>`:''}
  </div>`;
}
function _askAnsHtml(){
  const C=_ask().cur,can=_askCan();
  if(!C.ans)return C.ansErr&&!C.aBusy?_askErrHtml(_on('_askAnswers')):skeletonList();
  const mine=a=>!C.aq||String(a.question_id)===C.aq,all=_askARows().filter(mine),wait=_askPendRows().filter(mine).length,L=_askAShown(),Q=_askQMap(),D=_askRoundDet();
  // how many of each: exact once every answer has been read; until then the ones waiting (read whole) and all of them
  // (the page's own counts) are, and the rest say "at least" with a plus
  const n=k=>k==='pending'?wait+(C.pend&&C.pend.length>=3000?'+':''):C.end?(k==='all'?all.length:all.filter(a=>a.status===k).length)
    :k==='all'&&D?(D.questions||[]).filter(q=>ASK_KINDS.includes(q.kind)&&(!C.aq||String(q.id)===C.aq)).reduce((s,q)=>s+(q.answers|0),0):(k==='all'?all.length:all.filter(a=>a.status===k).length)+'+';
  const pill=(k,l)=>`<button type="button" class="filter-pill${C.at===k?' active':''}" aria-pressed="${C.at===k}" data-ask-at="${k}" data-on-click="${_on('_askATab',k)}">${esc(t(l))}${_cnt(n(k))}</button>`;
  const qs=((C.det&&C.det.questions)||[]).filter(q=>ASK_KINDS.includes(q.kind)&&q.kind!=='info');
  const f=qs.length>1?[_fField(esc(t('askQuestion')),`<select class="filter-select" aria-label="${esc(t('askQuestion'))}" data-on-change="${_on('_askAQ',_P('value'))}"><option value="">${esc(t('filterAll'))}</option>${qs.map(q=>`<option value="${esc(String(q.id))}"${C.aq===String(q.id)?' selected':''}>${esc(_askT(q))}</option>`).join('')}</select>`),'',_fS(C,'aq')]:null;
  return`<div class="filter-bar">${listToolbar({key:'askA',pills:pill('pending','askAWait')+pill('approved','askAOk')+pill('rejected','askANo')+pill('all','filterAll'),f,
      sel:can?{ids:L.map(a=>a.id),acts:(m,ids)=>`<button type="button" class="btn-sm btn-primary ask-ok-n" data-on-click="${_on('_askReview',ids,'approved')}">${esc(t('askApproveN').replace('{0}',m))}</button><button type="button" class="btn-sm btn-secondary ask-no-n" data-on-click="${_on('_askReview',ids,'rejected')}">${esc(t('askRejectN').replace('{0}',m))}</button>`}:null,
      extra:can&&wait?`<button type="button" class="btn-sm btn-secondary ask-ok-all" data-on-click="${_on('_askApproveAll')}">${esc(t('askApproveAll'))}</button>`:''})}</div>
    <div class="ask-as" id="ask-as">${L.slice(0,C.an).map(a=>_askARowHtml(a,Q,can)).join('')||_emptyState(esc(t(all.length||wait?'askNoneHere':'askNoAnswers')))}</div>
    ${_askMoreHtml(false,L.length)}`;
}
function _askATab(k){const C=_ask().cur;if(!C)return;C.at=['approved','rejected','all'].includes(k)?k:'pending';C.an=60;const s=_lsSel('askA');if(s)s.clear();renderAsk();}
function _askAQ(v){const C=_ask().cur;if(!C)return;C.aq=String(v||'');C.an=60;const s=_lsSel('askA');if(s)s.clear();renderAsk();}
// A change to the answers held here, then the write: the row moves at once and comes back if the database refuses.
// what(a) answers the changed row, or nothing to leave it; write() is true when it was done.
async function _askAEdit(ids,what,write,again){
  const C=_ask().cur;if(!C||!C.ans||!_askCan())return false;
  // both lists hold the row while the ones waiting are read beside the rest: each keeps what it held, to put back
  const set=new Set([].concat(ids).map(String)),olds=[new Map(),new Map()],old=new Map();
  const edit=(L,o)=>L&&L.map(a=>{if(!set.has(String(a.id)))return a;const b=what(a);if(b===undefined)return a;o.set(String(a.id),a);old.set(String(a.id),a);return b;}).filter(Boolean);
  C.ans=edit(C.ans,olds[0]);C.pend=edit(C.pend,olds[1]);
  if(!old.size)return false;
  C.seq++;C.wr++;C.ansSig='';
  const s=_lsSel('askA');if(s)old.forEach(a=>s.delete(a.id));
  _askPaint();
  let ok=false;try{ok=await write([...old.values()].map(a=>a.id));}catch(e){_writeErr({error:e||{message:'failed'}},'ask answer');}
  C.wr--;C.seq++;
  if(ok)_askCount(true);
  if(_ask().cur!==C||!C.ans)return ok;
  if(!ok){ // back as they were, each in its place
    const back=(L,o)=>{if(!L||!o.size)return L;const have=new Set(L.map(a=>String(a.id)));return L.map(a=>o.get(String(a.id))||a).concat([...o.values()].filter(a=>!have.has(String(a.id)))).sort((x,y)=>y.id-x.id);};
    C.ans=back(C.ans,olds[0]);C.pend=back(C.pend,olds[1]);
    C.ansSig='';_askPaint();
  }else if(C.pend&&again)_askAnswers(); // the ones waiting are a read of their own: asked again when one was sent back to Waiting, so it shows there. Any other change is already on screen, and the next ten-second read confirms it (app33-7)
  return ok;
}
// Approve, Reject or back to Waiting, one answer or many (staff_ask_review).
function _askReview(ids,st){return _askAEdit(ids,a=>a.status===st?undefined:{...a,status:st},done=>_askDo('staff_ask_review',{p_ids:done,p_status:st},'ask review'),st==='pending');}
// Hide on an answer still waiting (the user, 2026-11-15: "add a hide button for non approved answers in asks"), in the
// place of Reject: hidden is Not approved, as Hide in Results is, so it never reaches the page, the big screen or the
// booking app, and Approve brings it back. It leaves Waiting at once (the write's own paint) and the keyboard moves to
// the next Hide.
function _askHideW(id){
  const sel='#ask-as .ask-hide-w',at=[...document.querySelectorAll(sel)].indexOf(document.activeElement);
  const done=_askReview([id],'rejected');
  if(at>=0){const B=[...document.querySelectorAll(sel)],n=B[Math.min(at,B.length-1)];if(n)n.focus({preventScroll:true});}
  return done;
}
async function _askApproveAll(){
  const C=_ask().cur;if(!C||!C.ans)return;
  const ids=_askPendRows().filter(a=>!C.aq||String(a.question_id)===C.aq).map(a=>a.id);if(!ids.length)return;
  if(!await askConfirm({title:t('askApproveAllAsk').replace('{0}',ids.length),body:'',confirmLabel:t('askApprove'),confirmClass:'btn-primary'}))return;
  if(_ask().cur===C)_askReview(ids,'approved');
}
// A written answer's text, corrected by staff (the body column: what others read).
async function _askEditText(id){
  const C=_ask().cur,a=_askAFind(id);if(!a||!_askCan())return;
  const v=await promptDialog({title:t('askEditText'),value:_askBody(a),confirmLabel:t('saveBtn')});
  if(v==null||_ask().cur!==C)return;
  const body=String(v).replace(/\s+/g,' ').trim();if(!body||body===_askBody(a))return;
  _askAEdit([id],x=>({...x,body}),async()=>{let res;try{res=await sb.from('ask_answers').update({body}).eq('id',id).select('id');}catch(e){res={error:e};}res=_askNone(res);return!(_askNo(res)||_writeErr(res,'ask answer'));});
}
// A question from the audience, marked answered (or not).
function _askAnswered(id,on){
  on=!!on;
  return _askAEdit([id],x=>({...x,answered:on}),async()=>{let res;try{res=await sb.from('ask_answers').update({answered:on}).eq('id',id).select('id');}catch(e){res={error:e};}res=_askNone(res);return!(_askNo(res)||_writeErr(res,'ask answer'));});
}
async function _askDelA(id){
  const C=_ask().cur,a=_askAFind(id);if(!a||!_askCan())return;
  if(!await askConfirm({title:t('askDelAAsk'),body:esc(_askSum(a,_askQMap().get(String(a.question_id)))),confirmLabel:t('deleteBtn'),confirmClass:'btn-red'}))return;
  if(_ask().cur!==C)return;
  // a delete the database let through for no row was refused, as the two edits above say it (app33-3)
  _askAEdit([id],()=>null,async()=>{let res;try{res=await sb.from('ask_answers').delete().eq('id',id).select('id');}catch(e){res={error:e};}res=_askNone(res);return!(_askNo(res)||_writeErr(res,'ask answer'));});
}

// ── The results ──
// Small drawing pieces any view can use. Bars: rows [{l: label, v: number, x: what is written at the end}] against max
// (the largest value when none is given).
function _askVBars(rows,max){
  if(!rows.length)return'';
  const m=max||Math.max(1,...rows.map(r=>r.v));
  return`<div class="ask-bars">${rows.map(r=>`<div class="ask-bar"><span class="ask-bar-l"><bdi>${esc(r.l)}</bdi>${r.m?` <span class="ask-chip ask-c-done">${esc(t('askRightMark'))}</span>`:''}</span><span class="ask-bar-t"><span class="ask-bar-f" data-cssv="${_cssv({'--w':Math.max(0,Math.min(100,r.v/m*100)).toFixed(1)+'%'})}"></span></span><bdi class="ask-bar-x">${esc(r.x==null?r.v:r.x)}</bdi></div>`).join('')}</div>`;
}
// Words with how often each was sent, the most sent largest: [{w, n}]. hq: the question's id when each word has its Hide.
function _askVWords(ws,hq){
  const m=Math.max(1,...ws.map(w=>w.n|0));
  return`<div class="ask-words">${ws.slice(0,150).map(w=>`<span class="ask-word ask-w${w.n>=m*.66?3:w.n>=m*.33?2:1}"><span class="ask-word-in"><bdi>${esc(w.w)}</bdi> <bdi class="ask-word-n">${w.n|0}</bdi></span>${hq==null?'':_askHideBtn(hq,w.w,w.w,true)}</span>`).join('')}</div>`;
}
// Figures side by side: [[label, value]].
function _askVStats(L){return`<div class="ask-stats">${L.map(([l,v])=>`<div class="ask-stat"><span class="am-meta">${esc(l)}</span><bdi>${esc(v==null?'-':v)}</bdi></div>`).join('')}</div>`;}
// Columns over ranges: [{lo, hi, n}].
function _askVCols(bins){
  const m=Math.max(1,...bins.map(b=>b.n|0));
  return bins.length?`<div class="ask-cols">${bins.map(b=>`<div class="ask-col"><bdi class="ask-col-n">${b.n|0}</bdi><span class="ask-col-b" data-cssv="${_cssv({'--h':Math.max(2,(b.n|0)/m*100).toFixed(1)+'%'})}"></span><bdi class="ask-col-l">${esc(b.lo)}-${esc(b.hi)}</bdi></div>`).join('')}</div>`:'';
}
// Written answers with their votes: [{id, t, v, a}]. hq: the question's id when each answer has its Hide.
function _askVTexts(items,qa,hq){
  return`<ul class="ask-texts">${items.slice(0,100).map(x=>`<li><bdi>${esc(x.t)}</bdi>${x.v?` <bdi class="ask-chip">${esc(t('askVotesN').replace('{0}',x.v))}</bdi>`:''}${qa&&x.a?` <span class="ask-chip ask-c-done">${esc(t('askAnswered'))}</span>`:''}${hq!=null&&x.id!=null?_askHideBtn(hq,x.id,x.t):''}</li>`).join('')}</ul>`;
}
// Hide on a word or an answer in Results: the eye with a line through it, and "Hide" beside it on a written answer.
function _askHideBtn(qid,what,txt,ic){
  return`<button type="button" class="ask-hide${ic?' ask-hide-ic':' btn-sm btn-muted'}" aria-label="${esc(t('askHideOf').replace('{0}',String(txt||'').slice(0,80)))}"${ic?` title="${esc(t('askHideA'))}"`:''} data-on-click="${_on('_askHide',qid,what)}">${_askIc('hide',14)}${ic?'':` ${esc(t('askHideA'))}`}</button>`;
}
// One result as a drawing, by its question's kind: what staff_ask_page gives a question, and staff_ask_segment each
// group of a breakdown. few: a small card's worth of words or answers. hide: each word or written answer has its Hide.
function _askResViz(q,r,few,hide){
  r=r&&typeof r==='object'?r:{};
  const k=q.kind,c=q.config||{},opts=c.options||[],nm=o=>_askOptName(q,o.id),n=r.n|0,hq=hide?q.id:null;
  if(k==='cloud')return _askVWords((r.words||[]).slice(0,few?24:150),hq);
  if(k==='open'||k==='qa')return _askVTexts((r.items||[]).slice(0,few?5:100),k==='qa',hq);
  if(k==='choice'||k==='quiz'){ // the right option or options marked in words; how many were right where each person picks one
    const R=Array.isArray(r.correct)?r.correct:[],cn=id=>(r.counts||{})[id]|0;
    return(R.length&&(k==='quiz'||(+c.max_picks||1)===1)?`<div class="am-meta ask-r-right">${esc(t('askRightOf').replace('{0}',R.reduce((s,id)=>s+cn(id),0)).replace('{1}',n))}</div>`:'')
      +_askVBars(opts.map(o=>{const v=cn(o.id);return{l:nm(o),v,m:R.includes(o.id),x:v+(n?' · '+Math.round(v/n*100)+'%':'')};}),n);
  }
  if(k==='quiz_text'){ // how many were right, the answers taken as right, and what people typed most (staff only: nobody approved it)
    const acc=Array.isArray(r.correct)?r.correct:[],key=x=>String(x||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,''),ok=new Set(acc.map(key));
    return`<div class="am-meta ask-r-right">${esc(t('askRightOf').replace('{0}',r.right|0).replace('{1}',n))}${acc.length?` · ${esc(t('askAccepted'))} <bdi>${esc(acc.join(', '))}</bdi>`:''}</div>`
      +_askVBars((r.top||[]).slice(0,few?5:20).map(w=>({l:w.w,v:w.n|0,m:ok.has(key(w.w))})));
  }
  if(k==='grid')return _askVGrid(q,r);
  if(k==='pin')return _askVPins(q,r);
  if(k==='form')return few?'':`<div><button type="button" class="btn-sm btn-secondary ask-see" data-on-click="${_on('_askSee',q.id)}">${esc(t('askSeeAnswers'))}</button></div>`;
  if(k==='scales')return _askVBars(opts.map(o=>{const v=(r.avg||{})[o.id];return{l:nm(o),v:v==null?0:v-(+c.min||0),x:v==null?'-':v};}),(+c.max||5)-(+c.min||0)||1);
  if(k==='ranking')return _askVBars(opts.map(o=>{const p=(r.pos||{})[o.id];return{l:nm(o),v:+(r.score||{})[o.id]||0,x:p==null?'-':t('askPlace').replace('{0}',p)};}).sort((a,b)=>b.v-a.v));
  if(k==='points')return _askVBars(opts.map(o=>{const v=+(r.avg||{})[o.id]||0;return{l:nm(o),v,x:v};}),+c.total||100);
  if(k==='number')return _askVStats([[t('askAvg'),r.avg],[t('askMin'),r.min],[t('askMax'),r.max],...(r.correct==null?[]:[[t('askRight'),r.correct]])])+_askVCols(r.bins||[]);
  return'';
}
// A grid's result: every item's average place on the square, a numbered mark each, and the same numbers in a key
// (the item's name and its two averages). The square reads left to right in every language: 0 is at its bottom left.
function _askVGrid(q,r){
  const c=q.config||{},m=+c.max||10,opts=c.options||[],P=r.pts||{},ar=S.lang==='ar',at=v=>8+Math.min(m,Math.max(0,+v||0))/m*84;
  return`<div class="ask-grid"><div class="ask-grid-plot" dir="ltr"><bdi class="am-meta ask-grid-y">${esc((ar?(c.y_ar||c.y_en):(c.y_en||c.y_ar))||'')}</bdi>
      <svg class="ask-grid-svg" viewBox="0 0 100 100" role="img" aria-label="${esc(_askT(q))}"><rect class="ask-grid-box" x="8" y="8" width="84" height="84" rx="2"/><path class="ask-grid-mid" d="M50 8v84M8 50h84"/>${opts.map((o,i)=>{const p=P[o.id];return Array.isArray(p)?`<circle class="ask-grid-dot" cx="${at(p[0]).toFixed(1)}" cy="${(100-at(p[1])).toFixed(1)}" r="5.5"/><text class="ask-grid-n" x="${at(p[0]).toFixed(1)}" y="${(100-at(p[1])+2.2).toFixed(1)}" font-size="6" text-anchor="middle">${i+1}</text>`:'';}).join('')}</svg>
      <bdi class="am-meta ask-grid-x">${esc((ar?(c.x_ar||c.x_en):(c.x_en||c.x_ar))||'')}</bdi></div>
    <ol class="ask-grid-key">${opts.map(o=>{const p=P[o.id];return`<li><bdi>${esc(_askOptName(q,o.id))}</bdi> <bdi class="am-meta" dir="ltr">${Array.isArray(p)?esc(p[0]+', '+p[1]):'-'}</bdi></li>`;}).join('')}</ol></div>`;
}
// A pin question's result: every pin a dot on the picture (the database sends 400 at most), the right area ringed.
function _askVPins(q,r){
  const k=r.correct&&typeof r.correct==='object'?r.correct:null,pc=n=>((+n||0)*100).toFixed(1)+'%';
  return`<div class="ask-pin ask-pin-res" dir="ltr">${/^https:\/\//i.test(q.image||'')?`<img src="${esc(_askPicSrc(q.image))}" alt="${esc(t('askPic'))}">`:''}<svg class="ask-pin-dots" aria-hidden="true">${(Array.isArray(r.pins)?r.pins:[]).map(p=>`<circle cx="${pc(p[0])}" cy="${pc(p[1])}" r="4"/>`).join('')}</svg>${k?`<span class="ask-pin-ring" data-cssv="${_cssv({'--x':pc(k.x),'--y':pc(k.y),'--d':pc(k.r*2)})}"></span>`:''}</div>`;
}
// A form's answers are read where every answer is: the Answers tab, on this question.
function _askSee(qid){const C=_ask().cur;if(!C)return;C.aq=String(qid);C.at='all';C.an=60;_askTab('answers');}
// Hide in Results (the user, 2026-11-15: "add a hide button for ask answers to hide unwanted answers"). An open answer or
// a question from people is hidden by its id; a cloud's word is every approved answer of the round on screen that makes
// the word (the database groups a cloud by norm, so "BBQ" and "bbq" go together). Hidden is Not approved: the page, the
// big screen and the booking app drop it at their next look (the page's ver moves) and Approve in Answers brings it
// back. It leaves the drawing at once; the drawing is read again once the last Hide on its way is done, so one the
// database refused comes back.
async function _askHide(qid,what){
  const C=_ask().cur,D=_askRoundDet();if(!C||!C.id||!D||!_askCan())return;
  const q=(D.questions||[]).find(x=>String(x.id)===String(qid)),r=q&&q.result;if(!r||!ASK_TEXT.includes(q.kind))return;
  const cloud=q.kind==='cloud',L=(cloud?r.words:r.items)||[],i=L.findIndex(x=>cloud?x.w===what:String(x.id)===String(what));if(i<0)return;
  const rnd=C.rnd||(D.page&&D.page.round)||1,gone=L[i],sel=`[data-ask-r="${CSS.escape(String(q.id))}"] .ask-hide`;
  const at=[...document.querySelectorAll(sel)].indexOf(document.activeElement);
  L.splice(i,1);r.n=Math.max(0,(r.n|0)-(cloud?gone.n|0:1));
  C.hid=(C.hid|0)+1;_askPaint();
  if(at>=0){const B=[...document.querySelectorAll(sel)],n=B[Math.min(at,B.length-1)];if(n)n.focus({preventScroll:true});} // the keyboard stays on the list: the next Hide
  let ok=false;
  try{
    if(!cloud)ok=await _askDo('staff_ask_review',{p_ids:[what],p_status:'rejected'},'ask hide');
    else{
      // the word's key: from one of its answers read here, else from the database by the words it shows
      const a=_askARows().find(x=>String(x.question_id)===String(q.id)&&x.round===rnd&&x.status==='approved'&&x.body===what);
      let res=await(a?sb.from('ask_answers').select('norm').eq('id',a.id)
        :sb.from('ask_answers').select('norm').eq('question_id',q.id).eq('round',rnd).eq('status','approved').eq('body',what)).limit(1);
      const nm=!res.error&&Array.isArray(res.data)&&res.data[0]?res.data[0].norm:null;
      if(res.error)ok=!(_askNo(res)||_writeErr(res,'ask hide'));
      else if(!nm)ok=true; // nothing of it is approved any more
      else{res=await sb.from('ask_answers').update({status:'rejected'}).eq('question_id',q.id).eq('round',rnd).eq('status','approved').eq('norm',nm).select('id');ok=!(_askNo(res)||_writeErr(res,'ask hide'));}
    }
  }catch(e){_writeErr({error:e||{message:'failed'}},'ask hide');}
  C.hid--;
  if(_ask().cur!==C)return;
  if(ok){_askCount(true);C.seq++;C.ansSig='';_askAnswers();}
  if(C.hid)return;
  if(C.rnd){for(let j=0;C.oldB&&j<100;j++)await new Promise(z=>setTimeout(z,50));if(_ask().cur===C&&C.rnd)_askOldGet();}
  else{for(let j=0;C.dBusy&&j<100;j++)await new Promise(z=>setTimeout(z,50));if(_ask().cur===C){C.detSig='';_askDetail();}} // a read already on its way is older than the change
}
// One question's results, drawn by its kind from what staff_ask_page answers. A question with a right answer can have it
// revealed to the audience from here, or hidden again (staff_ask_control; revealing also stops it taking answers).
function _askResOf(q){
  const C=_ask().cur,k=q.kind,n=((q.result&&q.result.n)|0)||(q.answers|0),id=esc(String(q.id)),can=_askCan()&&!C.rnd&&_askHasRight(q);
  return`<section class="ask-r" data-ask-r="${id}" aria-labelledby="ask-r-${id}"><h2 id="ask-r-${id}"><span class="ask-q-ic">${_askIc(k,18)}</span><bdi>${esc(_askT(q))}</bdi></h2>
    <div class="am-meta">${esc(t('askK'+k))} · ${esc(t('askAnswers'))} <bdi>${q.answers|0}</bdi>${q.pending?` · ${esc(t('askWaiting'))} <bdi>${q.pending|0}</bdi>`:''}${q.open===false?` · ${esc(t('askStClosed'))}`:''}${q.reveal?` · ${esc(t('askRevealed'))}`:''}</div>
    ${n?_askResViz(q,q.result,false,_askCan()):`<div class="am-meta ask-r-none">${esc(t('askNoAnswers'))}</div>`}
    ${can?`<div><button type="button" class="btn-sm btn-secondary ask-reveal"${C.ctl?' disabled':''} data-on-click="${_on('_askLive',q.reveal?'hide':'reveal',q.id)}">${esc(t(q.reveal?'askHide':'askReveal'))}</button></div>`:''}</section>`;
}
// The board of a page with quiz questions (staff_ask_page's board: the fifty with the most points, by name; staff only).
function _askBoardHtml(D){
  const B=Array.isArray(D.board)?D.board:[];if(!B.length)return'';
  const th=l=>`<th scope="col">${esc(t(l))}</th>`;
  return`<section class="ask-who ask-board" aria-labelledby="ask-board-t"><h2 id="ask-board-t">${esc(t('askBoard'))}</h2>
    <div class="ask-tbl ask-tbl-s"><table><thead><tr>${th('askPlaceCol')}${th('nameLabel')}${th('askPoints')}${th('askAnswers')}</tr></thead><tbody>${B.map((b,i)=>`<tr><td><bdi>${i+1}</bdi></td><td><bdi>${esc(b.name||'')}</bdi></td><td><bdi>${b.score|0}</bdi></td><td><bdi>${b.answers|0}</bdi></td></tr>`).join('')}</tbody></table></div></section>`;
}
// ── A page staff lead (pace live): the presenter's strip ──
// The question on screen with its clock, Previous and Next (the one before or after it by its place), Close or Open and
// Reveal or Hide for the question on screen, and every question with whether it has been shown and its own Show now.
// Each control asks the database (staff_ask_control) and the strip is drawn again only from what the database then
// holds: nothing is shown as done before it is.
function _askLiveHtml(D,can){
  const C=_ask().cur,p=D.page,L=(D.questions||[]).filter(q=>ASK_KINDS.includes(q.kind)),i=L.findIndex(q=>q.id===p.current_q),cur=i<0?null:L[i],dis=C.ctl?' disabled':'';
  const B=(cls,l,act,qid,pr,off)=>`<button type="button" class="btn-sm ${pr?'btn-primary':'btn-secondary'} ${cls}"${off||C.ctl?' disabled':''} data-on-click="${_on('_askLive',act,qid)}">${esc(t(l))}</button>`;
  const st=q=>q.id===p.current_q?['on','askOnScreen']:q.started_at?['was','askShown']:['not','askNotShown'];
  return`<section class="ask-live" aria-labelledby="ask-live-t"><h2 id="ask-live-t">${esc(t('askLive'))}</h2>
    <div class="ask-live-now" id="ask-live-now">${cur?`<span class="ask-q-ic">${_askIc(cur.kind,18)}</span><b><bdi>${esc(_askT(cur)||t('askK'+cur.kind))}</bdi></b>${_askClockHtml(cur)}`:`<span class="am-meta">${esc(t('askNoneShown'))}</span>`}</div>
    ${can?`<div class="ask-live-acts">${B('ask-prev','askPrev','show',i>0?L[i-1].id:null,0,i<1)}${B('ask-next','askNext','show',i<L.length-1?L[i+1].id:null,1,i>=L.length-1)}${cur&&cur.kind!=='info'?B('ask-lv-open',cur.open===false?'askOpenQ':'askCloseQ',cur.open===false?'open':'close',cur.id):''}${cur&&_askHasRight(cur)?B('ask-lv-rev',cur.reveal?'askHide':'askReveal',cur.reveal?'hide':'reveal',cur.id):''}</div>`:''}
    <ol class="ask-run">${L.map(q=>{const x=st(q);return`<li class="ask-run-q" data-ask-run="${esc(String(q.id))}"><span class="ask-run-t"><bdi>${esc(_askT(q)||t('askK'+q.kind))}</bdi></span><span class="ask-chip ask-run-${x[0]}">${esc(t(x[1]))}</span>${can&&q.id!==p.current_q?`<button type="button" class="btn-sm btn-muted ask-show"${dis} aria-label="${esc(t('askShowNow')+': '+(_askT(q)||t('askK'+q.kind)))}" data-on-click="${_on('_askLive','show',q.id)}">${esc(t('askShowNow'))}</button>`:''}</li>`;}).join('')}</ol></section>`;
}
async function _askLive(act,qid){
  const C=_ask().cur;if(!C||!C.id||qid==null||C.ctl||C.rnd||!_askCan())return;
  C.ctl=true;_askPaint();
  const at=Date.now(),ok=await _askCtl(act,qid),mid=(at+Date.now())/2;
  if(ok&&_ask().cur===C){
    for(let i=0;C.dBusy&&i<100;i++)await new Promise(r=>setTimeout(r,50)); // a read already on its way is older than the change
    await _askDetail();
    const q=_ask().cur===C&&act==='show'?((C.det&&C.det.questions)||[]).find(x=>x.id===qid):null;
    if(q&&q.started_at)C.off=Date.parse(q.started_at)-mid; // the database's clock against this device's, as of the moment it answered
  }
  C.ctl=false;
  if(_ask().cur===C)_askPaint();
}
// A quiz question's clock once it has been put on screen: what is left of its seconds, counted from started_at. That
// is the database's time; cur.off is how far this device's clock is from it, known once a question was shown from here.
function _askClockHtml(q){
  if(!ASK_QUIZ.includes(q.kind)||!q.started_at)return'';
  const end=Date.parse(q.started_at)+(+((q.config||{}).seconds)||(q.kind==='quiz'?20:30))*1000-(_ask().cur.off||0);
  return`<bdi class="ask-clock" id="ask-clock" role="timer" dir="ltr" data-end="${end}">${esc(_askClockTxt(end))}</bdi>`;
}
function _askClockTxt(end){const s=Math.ceil((end-Date.now())/1000);return s>0?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):t('askTimeUp');}
function _askClock(){
  const A=_ask();if(A.ck||!document.getElementById('ask-clock'))return;
  A.ck=setInterval(()=>{
    const n=document.getElementById('ask-clock');
    if(!n||S.view!=='staff'||S.staffTab!=='ask'){clearInterval(A.ck);A.ck=0;return;} // gone, or the section left: the next paint starts it again
    const x=_askClockTxt(+n.getAttribute('data-end'));if(n.textContent!==x)n.textContent=x;
  },250);
}
// The page's QR, the big screen and the preview (both open with the page's screen key), the CSV and Reset.
function _askShareHtml(p,can){
  const C=_ask().cur,u=_askUrl(p.slug),k=p.screen_key?'?k='+encodeURIComponent(p.screen_key):'';
  const tot=((_askRoundDet()||C.det).questions||[]).reduce((s,q)=>s+(q.answers|0),0),ppl=C.ans&&C.end?new Set(C.ans.map(a=>a.customer_id)).size:null; // the round on screen; the people are counted from the answers, so only once every one of them has been read
  const a=(href,ic,l,cls)=>`<a class="btn-sm btn-secondary ${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${_askIc(ic,14)} ${esc(t(l))}</a>`;
  return`<div class="ask-share"><canvas class="ask-qr" id="ask-qr" width="132" height="132" role="img" aria-label="${esc(t('askQr'))}" data-u="${esc(u)}"></canvas>
    <div class="ask-share-txt">
      <div class="am-meta ask-share-n">${esc(t('askRound').replace('{0}',p.round||1))} · ${esc(t('askAnswers'))} <bdi>${tot}</bdi>${ppl==null?'':` · ${esc(t('askPeople'))} <bdi>${ppl}</bdi>`}</div>
      <div class="ask-share-acts">${k?a(u+'/screen'+k,'screen','askScreen','ask-screen')+a(u+k,'eye','askPreview','ask-preview'):''}${_can('export')?`<button type="button" class="btn-sm btn-secondary ask-csv" data-on-click="${_on('_askCsv')}">${ICON_EXPORT} ${esc(t('exportBtn'))}</button><button type="button" class="btn-sm btn-secondary ask-rb2" data-on-click="${_on('_akrOpen')}">${ICON_PRINT} ${esc(t('rrBuilderBtn'))}</button>`:''}${can?`<button type="button" class="btn-sm btn-muted ask-reset" data-on-click="${_on('_askReset')}">${esc(t('askReset'))}</button>`:''}</div></div></div>`;
}
// Who answered what: every answer of the round with its person, in full (staff screens show personal data unmasked).
function _askWhoHtml(){
  const C=_ask().cur;
  if(!C.ans)return C.ansErr&&!C.aBusy?_askErrHtml(_on('_askAnswers')):skeletonList();
  const L=_askARows(),Q=_askQMap();if(!L.length&&C.end)return'';
  const row=a=>{const q=Q.get(String(a.question_id));return`<tr><td><bdi>${esc(a.name||'')}</bdi></td><td class="ask-nw">${a.phone?_piiLink('phone',a.phone,a.customer_id,'ask:'+a.id,'tel:'+a.phone,'call'):''}</td><td><bdi>${esc(_askT(q))}</bdi></td><td><bdi>${esc(_askSum(a,q))}</bdi></td><td>${esc(_askStTxt(a.status))}</td><td class="ask-nw"><bdi>${esc(fmtStamp(a.created_at))}</bdi></td></tr>`;};
  const th=l=>`<th scope="col">${esc(t(l))}</th>`;
  return`<section class="ask-who" aria-labelledby="ask-who-t"><h2 id="ask-who-t">${esc(t('askWho'))}</h2>
    <div class="ask-tbl" role="region" aria-labelledby="ask-who-t" tabindex="0"><table><thead><tr>${th('nameLabel')}${th('wsLblPhone')}${th('askQuestion')}${th('askAnswer')}${th('colStatus')}${th('askTime')}</tr></thead><tbody>${L.slice(0,C.wn).map(row).join('')}</tbody></table></div>
    ${_askMoreHtml(true,L.length)}</section>`;
}
function _askResHtml(){
  const C=_ask().cur,D=_askRoundDet();
  if(!D)return C.oldErr&&!C.oldB?_askErrHtml(_on('_askOldGet')):skeletonList(); // an older round, on its way
  const qs=(D.questions||[]).filter(q=>ASK_KINDS.includes(q.kind)&&q.kind!=='info');
  return`${D.page.pace==='live'&&!C.rnd?_askLiveHtml(D,_askCan()):''}${_askShareHtml(C.rnd?{...D.page,round:C.rnd}:D.page,_askCan()&&!C.rnd)}<div class="ask-rs">${qs.map(q=>_askResOf(q)).join('')}</div>${_askBoardHtml(D)}${_askWhoHtml()}`;
}
function _askQrPaint(){
  const cv=document.getElementById('ask-qr');if(!cv)return;
  _loadQrcode().then(()=>{if(window.qrcode&&cv.isConnected)try{QR.paint(cv,cv.getAttribute('data-u'),{size:132,margin:2,pad:6});}catch(_){}});
}
// The CSV holds every answer of the round on screen: the rows read so far when they are all of them, else read anew,
// 3000 at a time (staff_ask_answers p_before), so nothing is cut.
async function _askCsv(){
  const C=_ask().cur;if(!C||!C.ans||C.csvB)return;
  let rows=C.ans;
  if(!C.end){
    C.csvB=true;
    const rnd=C.rnd;let before=null,ok=true;rows=[];
    for(let i=0;i<400;i++){
      const r=await _askGet('staff_ask_answers',{p_page:C.id,p_status:null,p_round:rnd,p_before:before,p_limit:3000});
      if(!r||r.error){ok=false;break;}
      const got=Array.isArray(r.data)?r.data:[];rows=rows.concat(got);
      if(got.length<3000)break;
      before=got[got.length-1].id;
    }
    C.csvB=false;
    if(_ask().cur!==C)return;
    if(!ok){errorBar(t('errConnection'));return;}
  }
  const L=_askARows(rows),Q=_askQMap(),p=_askPg()||{},name=(p.slug||C.id)+(C.rnd?'-r'+C.rnd:'');
  if(!L.length){toast(t('askNoAnswers'),'info');return;}
  // a page with quiz questions carries each answer's points and seconds; a form, a column for each of its fields
  const qs=[...Q.values()],quiz=qs.some(q=>ASK_QUIZ.includes(q.kind)),forms=qs.filter(q=>q.kind==='form'&&((q.config||{}).fields||[]).length),ar=S.lang==='ar';
  const cols=forms.flatMap(q=>q.config.fields.map(f=>(forms.length>1?_askT(q)+': ':'')+((ar?(f.ar||f.en):(f.en||f.ar))||f.id)));
  _downloadCsv(`ask-${name}.csv`,[[t('nameLabel'),t('wsLblPhone'),t('askQuestion'),t('askAnswer'),t('colStatus'),t('askTime'),...(quiz?[t('askPoints'),t('askSecCol')]:[]),...cols],
    ...L.map(a=>{const q=Q.get(String(a.question_id));return[a.name||'',a.phone||'',_askT(q),_askSum(a,q,true),_askStTxt(a.status),fmtStamp(a.created_at),
      ...(quiz?[a.score==null?'':a.score,a.ms==null?'':a.ms/1000]:[]),...forms.flatMap(f=>f===q?_askFormCells(a,q).map(x=>x[1]):f.config.fields.map(()=>''))];})],t('tabAsk')+': '+name);
}
// Reset results: a new round. The answers so far stay stored; the results and the lists show the new round.
async function _askReset(){
  const C=_ask().cur;if(!C||!C.id||!_askCan())return;
  if(!await askConfirm({title:t('askResetAsk'),body:esc(t('askResetBody')),confirmLabel:t('askReset'),confirmClass:'btn-red'}))return;
  if(_ask().cur!==C||!await _askCtl('reset'))return;
  Object.assign(C,{rnd:null,old:null,ans:null,ansSig:'',pend:null,end:false,lo:null,st:null,stSig:'',sg:null});C.seq++;_askAfterCtl();_askAnswers();_askPaint();
}
// ── The numbers (staff_ask_stats) and one question group by group (staff_ask_segment) ──
async function _askStats(){
  const C=_ask().cur;if(!C||!C.id||C.stB)return;
  C.stB=true;C.stAt=Date.now();const rnd=C.rnd;
  const r=await _askGet('staff_ask_stats',{p_page:C.id,p_round:rnd});
  C.stB=false;
  if(_ask().cur!==C)return;
  if(C.rnd!==rnd){_askStats();return;}
  if(r&&!r.error&&r.data&&typeof r.data==='object'){
    const sig=JSON.stringify(r.data),chg=sig!==C.stSig||C.stErr;
    C.st=r.data;C.stSig=sig;C.stErr=false;
    if(chg){if(C.sg)_askSeg(true);_askPaint();} // new answers: the breakdown on screen is read again with them
  }else{const was=C.stErr;C.stErr=true;if(!C.st&&!was)_askPaint();}
}
function _askSegKey(C){return[C.sgQ,C.sgBy,C.rnd||''].join('|');}
async function _askSeg(again){
  const C=_ask().cur;if(!C||!C.id||!C.sgQ)return;
  const key=_askSegKey(C);if(C.sgB===key||(!again&&C.sg&&C.sg.key===key))return;
  C.sgB=key;
  const r=await _askGet('staff_ask_segment',{p_question:Number(C.sgQ),p_by:C.sgBy,p_round:C.rnd});
  if(C.sgB===key)C.sgB='';
  if(_ask().cur!==C||_askSegKey(C)!==key)return;
  if(r&&!r.error&&r.data&&typeof r.data==='object'){C.sg={key,data:r.data};C.sgErr=false;}
  else{C.sg=null;C.sgErr=true;}
  _askPaint();
}
function _askSegSet(k,v){
  const C=_ask().cur;if(!C)return;
  if(k==='q'){C.sgQ=String(v||'');if(C.sgBy==='q:'.concat(C.sgQ))C.sgBy='gender';}else C.sgBy=String(v||'gender');
  C.sgErr=false;renderAsk();_askSeg();
}
function _askDay(d){try{return _dtf(_locale(),{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));}catch(_){return String(d||'');}}
function _askLangName(k){const l=LANGS.find(x=>x.code===k);return l?l.label:String(k||'')||t('askNotGiven');}
// A nationality as the stats name it: the account's own, in capitals (accounts hold the country's English name), or
// 'none' / 'other'. Shown as the country lists show it, in the language on screen.
function _askNat(code){
  const c=String(code||'');if(c==='none')return t('askNotGiven');if(c==='other')return t('askOther');
  const h=NATIONALITIES.find(x=>x[1].toUpperCase()===c||x[0]===c);return h?nationalityLabel(h[1]):c;
}
// Columns over time, one colour: [{l: what stands under it, v, x: what a pointer over it reads}], a label under every
// `every`-th, the largest value written on the top line. The numbers themselves are in the table under the chart.
function _askVTime(rows,every,label){
  const m=Math.max(1,...rows.map(r=>r.v));
  return`<div class="ask-time" role="img" aria-label="${esc(label)}"><div class="ask-time-max"><bdi>${m}</bdi></div><div class="ask-tcols">${rows.map((r,i)=>`<div class="ask-tcol" title="${esc(r.x)}"><span class="ask-tcol-b" data-cssv="${_cssv({'--h':(r.v/m*100).toFixed(1)+'%'})}"></span></div>`).join('')}</div>
    <div class="ask-tlbls" aria-hidden="true">${rows.map((r,i)=>`<bdi>${i%every?'':esc(r.l)}</bdi>`).join('')}</div></div>`;
}
// The same numbers as a table, folded under the chart.
function _askVTable(head,rows){
  return`<details class="ask-tv"><summary>${esc(t('askTable'))}</summary><div class="ask-tbl ask-tbl-s"><table><thead><tr>${head.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td><bdi>${esc(c)}</bdi></td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
// One question group by group: the question's own drawing, once for each group (small multiples), by gender, age,
// Community membership, the answer's language or the option picked in another multiple-choice question of the page.
function _askSegHtml(){
  const C=_ask().cur,Q=_askQMap(),qs=((C.det&&C.det.questions)||[]).filter(q=>ASK_KINDS.includes(q.kind)&&q.kind!=='info'),q=Q.get(C.sgQ),by=C.sgBy||'gender';
  const o=(v,l,cur)=>`<option value="${esc(v)}"${cur===v?' selected':''}>${esc(l)}</option>`;
  const head=`<div class="ask-two ask-seg-pick"><div class="form-group ask-f"><label for="ask-sg-q">${esc(t('askQuestion'))}</label><select id="ask-sg-q" data-on-change="${_on('_askSegSet','q',_P('value'))}">${o('',t('askSegPick'),C.sgQ)}${qs.filter(x=>x.kind!=='form').map(x=>o(String(x.id),_askT(x),C.sgQ)).join('')}</select></div>
    <div class="form-group ask-f"><label for="ask-sg-by">${esc(t('askSegBy'))}</label><select id="ask-sg-by" data-on-change="${_on('_askSegSet','by',_P('value'))}">${o('gender',t('askGender'),by)}${o('age',t('askByAge'),by)}${o('member',t('askByMember'),by)}${o('lang',t('askByLang'),by)}${qs.filter(x=>(x.kind==='choice'||x.kind==='quiz')&&String(x.id)!==C.sgQ).map(x=>o('q:'.concat(x.id),_askT(x),by)).join('')}</select></div></div>`;
  if(!q)return head;
  const D=C.sg&&C.sg.key===_askSegKey(C)?C.sg.data:null;
  if(!D)return head+(C.sgErr&&!C.sgB?_askErrHtml(_on('_askSeg',true)):skeletonList());
  const oq=by.startsWith('q:')?Q.get(by.slice(2)):null,none=t('askNotGiven');
  const name=k=>by==='gender'?(k==='male'?t('genderMale'):k==='female'?t('genderFemale'):none):by==='age'?(k==='none'?none:k):by==='member'?t(k==='member'?'askMembers':'askOther'):by==='lang'?_askLangName(k):k==='none'?t('askSegNone'):oq?_askOptName(oq,k):k;
  const ord=by==='gender'?['male','female','none']:by==='age'?ASK_AGES:by==='member'?['member','other']:oq?[...((oq.config&&oq.config.options)||[]).map(x=>x.id),'none']:null;
  const at=k=>{const i=ord.indexOf(k);return i<0?99:i;},segs=(Array.isArray(D.segments)?D.segments:[]).slice().sort((a,b)=>ord?at(a.key)-at(b.key):(b.n|0)-(a.n|0));
  return head+(segs.length?`<div class="ask-mult">${segs.map(s=>`<div class="ask-mult-c" data-ask-seg="${esc(String(s.key))}"><h3><bdi>${esc(name(String(s.key)))}</bdi> <span class="am-meta">${esc(t('askPeople'))} <bdi>${s.n|0}</bdi></span></h3>${_askResViz(q,s.result,true)}</div>`).join('')}</div>`:`<div class="am-meta ask-r-none">${esc(t('askNoAnswers'))}</div>`);
}
// The Stats tab: how many, how far it reached, when, who by group (people, never one person's answers), each question,
// who answered most, and one question group by group. Headline numbers are tiles, parts are bars in one colour with
// their numbers written, time is columns with a table under them.
function _askStatsHtml(){
  const C=_ask().cur,s=C.st;
  if(!s)return C.stErr&&!C.stB?_askErrHtml(_on('_askStats')):skeletonList();
  const N=x=>Math.max(0,Math.round(Number(x))||0),O=x=>x&&typeof x==='object'?x:{},A=x=>Array.isArray(x)?x:[],ppl=N(s.people),ans=N(s.answers),none=t('askNotGiven');
  const card=(id,title,inner,wide)=>`<section class="chart-card ask-sc${wide?' ask-sc-w':''}" data-ask-s="${id}" aria-labelledby="ask-s-${id}"><h2 class="chart-card-title" id="ask-s-${id}">${esc(title)}</h2>${inner}</section>`;
  const pct=(v,of)=>of?' · '+Math.round(v/of*100)+'%':'',bars=(rows,of)=>_askVBars(rows.map(([l,v])=>({l,v:N(v),x:N(v)+pct(N(v),of)})))||`<div class="am-meta">${esc(t('askNoAnswers'))}</div>`;
  let h=_askVStats([[t('askAnswers'),ans],[t('askPeople'),ppl],[t('askAOk'),N(s.approved)],[t('askAWait'),N(s.pending)],[t('askANo'),N(s.rejected)],[t('askFlagged'),N(s.flagged)]]);
  if(s.first_at)h+=`<div class="am-meta ask-s-when">${esc(t('askFirst'))} <bdi>${esc(fmtStamp(s.first_at))}</bdi> · ${esc(t('askLast'))} <bdi>${esc(fmtStamp(s.last_at))}</bdi></div>`;
  const G=[];
  if(s.audience!=null){const a=N(s.audience);G.push(card('reach',t('askReach'),_askVBars([{l:t('askPeople'),v:ppl,x:_tnk('askReachOf',a,1).replace('{0}',ppl).replace('{1}',a)+pct(ppl,a)}],Math.max(a,ppl,1)),1));}
  if(ans){
    const days=A(s.by_day).slice(-90),hrs=A(s.by_hour),hh=i=>String(i).padStart(2,'0'),g=O(s.by_gender),ag=O(s.by_age),mb=O(s.by_member),Q=_askQMap();
    if(days.length)G.push(card('day',t('askByDay'),_askVTime(days.map(d=>({l:_askDay(d.d),v:N(d.n),x:_askDay(d.d)+' · '+N(d.n)})),Math.ceil(days.length/6),t('askByDay'))+_askVTable([t('askDay'),t('askAnswers'),t('askPeople')],days.map(d=>[_askDay(d.d),N(d.n),N(d.people)])),1));
    if(hrs.length)G.push(card('hour',t('askByHour'),_askVTime(hrs.map((n,i)=>({l:hh(i),v:N(n),x:hh(i)+':00 · '+N(n)})),3,t('askByHour'))+_askVTable([t('askHour'),t('askAnswers')],hrs.map((n,i)=>[hh(i)+':00',N(n)])),1));
    G.push(card('gender',t('askGender'),bars([[t('genderMale'),g.male],[t('genderFemale'),g.female],[none,g.none]],ppl)));
    G.push(card('age',t('askByAge'),bars(ASK_AGES.map(k=>[k==='none'?none:k,ag[k]]),ppl)));
    G.push(card('member',t('askByMember'),bars([[t('askMembers'),mb.member],[t('askOther'),mb.other]],ppl)));
    G.push(card('nat',t('askByNat'),bars(A(s.by_nationality).map(x=>[_askNat(x.code),x.n]),ppl)));
    G.push(card('lang',t('askByLang'),bars(Object.entries(O(s.by_lang)).sort((x,y)=>y[1]-x[1]).map(([k,n])=>[_askLangName(k),n]),ans)));
    G.push(card('q',t('askByQ'),_askVBars(A(s.by_question).filter(x=>{const q=Q.get(String(x.id));return q&&q.kind!=='info'&&ASK_KINDS.includes(q.kind);}).map(x=>({l:_askT(Q.get(String(x.id))),v:N(x.answers),x:N(x.answers)+' · '+t('askPeople')+' '+N(x.people)}))),1));
    const top=A(s.top_people),th=l=>`<th scope="col">${esc(t(l))}</th>`;
    if(top.length)G.push(card('top',t('askTop'),`<div class="ask-tbl ask-tbl-s"><table><thead><tr>${th('nameLabel')}${th('askAnswers')}${th('askAOk')}</tr></thead><tbody>${top.map(p=>`<tr><td><bdi>${esc(p.name||'')}</bdi></td><td><bdi>${N(p.answers)}</bdi></td><td><bdi>${N(p.approved)}</bdi></td></tr>`).join('')}</tbody></table></div>`));
    G.push(card('seg',t('askSeg'),_askSegHtml(),1));
  }
  return`<div class="ask-stt">${h}${ans?'':`<div class="am-meta ask-r-none">${esc(t('askNoAnswers'))}</div>`}${G.length?`<div class="ask-sgrid">${G.join('')}</div>`:''}</div>`;
}
// ── The answers report builder (the user, 2026-11-14: "let me be able to extract a report with the answers for each ask
// question with a report builder with all possible fields to include in the report") ── One page's answers on a PDF or an
// Excel workbook, from the page's top bar and its Results (beside Export). Each row is an answer (who wrote it, to which
// question, what, its status, points, seconds, votes, language and review) or a person (their account, one column per
// question, their points and how many they got right). Every field an answer or its account carries is a column, with a
// column per question and per form field besides; the sections are the summary, each question's results counted from the
// answers the filters keep, the same results group by group, the quiz board and the list; 17 filters, 15 sorts, 13 groups.
// The answers are read whole (staff_ask_answers, 3000 at a time, the round on screen, another or all of them) with the
// accounts (both emergency contacts, through _emFetch) and their sports, and kept a minute, so the live preview does not
// read them again at each change. Choices stay on this device (cq_ask_rep_opts) or in a saved setup (report 'ask'); the
// round, the question and the picked option belong to the page and stay with the dialog. Built on the other builders'
// pieces: the rpt-* rows, _rbBar, _reportShell and _vrbXlsx. Keys askRb*.
// L: the rows a column is offered for, 'a' an answer, 'p' a person.
const ASK_RB_COLS=[
  {k:'seq',key:'repColSeq',w:6,L:'ap'},{k:'name',key:'nameLabel',w:26,L:'ap'},{k:'phone',key:'repColPhone',w:18,L:'ap'},
  {k:'wa',key:'waLabel',w:18,L:'ap'},{k:'email',key:'repColEmail',w:30,L:'ap'},{k:'gender',key:'genderLabel',w:10,L:'ap'},
  {k:'age',key:'acrColAge',w:7,L:'ap'},{k:'band',key:'askRbBand',w:10,L:'ap'},{k:'dob',key:'birthDateLabel',w:12,L:'ap'},
  {k:'nat',key:'nationalityLabel',w:16,L:'ap'},{k:'country',key:'countryLabel',w:16,L:'ap'},{k:'city',key:'cityLabel',w:16,L:'ap'},
  {k:'height',key:'heightLabel',w:9,L:'ap'},{k:'prof',key:'accProfession',w:18,L:'ap'},{k:'work',key:'accWorkplace',w:18,L:'ap'},
  {k:'ig',key:'socInstagram',w:18,L:'ap'},{k:'x',key:'socX',w:16,L:'ap'},{k:'tiktok',key:'socTiktok',w:16,L:'ap'},
  {k:'linkedin',key:'socLinkedin',w:22,L:'ap'},{k:'member',key:'askByMember',w:10,L:'ap'},{k:'tags',key:'acrColTags',w:22,L:'ap'},
  {k:'sports',key:'acrColSports',w:24,L:'ap'},{k:'heard',key:'heardLabel',w:18,L:'ap'},{k:'joined',key:'acrColJoined',w:12,L:'ap'},
  {k:'emName',key:'emTitle',w:22,L:'ap'},{k:'emPhone',key:'emPhone',w:18,L:'ap'},{k:'emRel',key:'selaColRel',w:12,L:'ap'},
  {k:'em2',key:'em2Title',w:32,L:'ap'},{k:'acct',key:'askRbAcct',w:14,L:'ap'},
  {k:'qno',key:'askRbQNo',w:7,L:'a'},{k:'q',key:'askQuestion',w:34,L:'a'},{k:'kind',key:'askRbKind',w:16,L:'a'},
  {k:'ans',key:'askAnswer',w:40,L:'a'},{k:'qcols',key:'askRbQCols',w:30,L:'p'},{k:'form',key:'askRbForm',w:18,L:'ap'},
  {k:'right',key:'askRbRight',w:10,L:'ap'},{k:'pts',key:'askPoints',w:8,L:'ap'},{k:'secs',key:'askSecCol',w:8,L:'ap'},
  {k:'place',key:'askPlaceCol',w:7,L:'p'},{k:'votes',key:'askRbVotes',w:7,L:'ap'},{k:'status',key:'colStatus',w:12,L:'a'},
  {k:'flag',key:'askFlagged',w:8,L:'a'},{k:'answered',key:'askAnswered',w:9,L:'a'},{k:'lang',key:'askRbLang',w:12,L:'ap'},
  {k:'at',key:'askTime',w:18,L:'a'},{k:'n',key:'askAnswers',w:8,L:'p'},{k:'first',key:'askFirst',w:18,L:'p'},
  {k:'last',key:'askLast',w:18,L:'p'},{k:'revBy',key:'askRbRevBy',w:18,L:'a'},{k:'revAt',key:'askRbRevAt',w:18,L:'a'},
  {k:'round',key:'askRoundPick',w:7,L:'ap'},{k:'aid',key:'askRbAid',w:9,L:'a'},
];
// The starting sets: the layout, the columns and a few choices of their own (put back as they start on leaving the set).
const ASK_RB_SETS={
  answers:{lay:'a',cols:['seq','name','phone','q','ans','status','at']},
  people:{lay:'p',cols:['seq','name','phone','gender','age','nat','qcols','n']},
  profile:{lay:'a',cols:['seq','name','gender','age','nat','city','member','tags','sports','q','ans']},
  contacts:{lay:'p',cols:['seq','name','phone','wa','email','emName','emPhone','emRel','em2','n']},
  quiz:{lay:'p',cols:['seq','place','name','phone','pts','right','secs'],sort:'pts',group:'none',board:1},
  review:{lay:'a',cols:['seq','name','q','ans','status','flag','lang','at','revBy','revAt'],fSt:'all',sort:'last',group:'status'},
};
const ASK_RB_SETKEYS={answers:'askRbSetAnswers',people:'askRbSetPeople',profile:'zbSetProfile',contacts:'vrbSetContacts',quiz:'askRbSetQuiz',review:'askRbSetReview'};
const ASK_RB_SECS=[{k:'summary',key:'repOptSummary'},{k:'qs',key:'askRbSecQs'},{k:'cross',key:'askRbSecCross'},{k:'board',key:'askBoard'},{k:'list',key:'askRbSecList'}];
// [value, label key, the layouts it is offered for]
const ASK_RB_SORTS=[['q','askRbSortQ','a'],['last','askRbSortNew','ap'],['first','askRbSortOld','ap'],['name','vrbSortName','ap'],['nameZ','vrbSortNameZ','ap'],
  ['ans','askRbSortAns','a'],['pts','askRbSortPts','ap'],['fast','askRbSortFast','ap'],['votes','askRbSortVotes','ap'],['n','askRbSortN','p'],
  ['status','colStatus','a'],['young','vrbSortYoung','ap'],['eldest','vrbSortOld','ap'],['nat','nationalityLabel','ap']];
const ASK_RB_GROUPS=[['none','vrbGNone','ap'],['q','askQuestion','a'],['person','nameLabel','a'],['ans','askAnswer','a'],['status','colStatus','a'],
  ['gender','genderLabel','ap'],['age','askRbBand','ap'],['nat','nationalityLabel','ap'],['member','askByMember','ap'],['lang','askRbLang','a'],
  ['city','cityLabel','ap'],['day','dateLabel','ap'],['round','askRoundPick','ap']];
const ASK_RB_SPLIT=[['gender','genderLabel'],['age','askRbBand'],['nat','nationalityLabel'],['member','askByMember'],['lang','askRbLang'],['city','cityLabel']];
const ASK_RB_ST=['pending','approved','rejected'];
function _akrDefaults(set){
  const s=ASK_RB_SETS[set]?set:'answers',D=ASK_RB_SETS[s],cols={};ASK_RB_COLS.forEach(c=>{cols[c.k]=D.cols.includes(c.k)?1:0;});
  return{set:s,lay:D.lay,cols,secs:{summary:1,qs:1,cross:0,board:D.board?1:0,list:1},
    fSt:D.fSt||'approved',fGender:'all',fMember:'all',fAge:'all',fNat:'all',fCity:'all',fTag:'all',fLang:'all',fFlag:'all',fRight:'all',fQa:'all',fVotes:'all',fMiss:'all',fFrom:'',fTo:'',
    sort:D.sort||(D.lay==='p'?'name':'q'),group:D.group||(D.lay==='p'?'none':'q'),split:'gender'};
}
function _akrNorm(sv){const d=_akrDefaults();return sv&&typeof sv==='object'?{...d,...sv,cols:{...d.cols,...(sv.cols||{})},secs:{...d.secs,...(sv.secs||{})}}:d;}
function _akrOpts(){
  if(!S._akrO){let sv=null;try{sv=JSON.parse(localStorage.getItem('cq_ask_rep_opts')||'null');}catch(_){}S._akrO=_akrNorm(sv);}
  return S._akrO;
}
function _akrSave(){try{localStorage.setItem('cq_ask_rep_opts',JSON.stringify(_akrOpts()));}catch(_){}}
function _akrNm(x){return x?(S.lang==='ar'?(x.ar||x.en):(x.en||x.ar))||'':'';}
function _akrQn(q){return`${q.i+1}. ${_askT(q)}`;}
function _akrAvg(vs){const L=vs.filter(v=>isFinite(v));return L.length?Math.round(L.reduce((a,b)=>a+b,0)/L.length*100)/100:'';}
function _akrMed(vs){const L=vs.filter(v=>isFinite(v)).sort((a,b)=>a-b),n=L.length;return n?(n%2?L[(n-1)/2]:Math.round((L[n/2-1]+L[n/2])/2*100)/100):'';}
function _akrBand(a){return a==null?'none':a<18?'<18':a<=24?'18-24':a<=34?'25-34':a<=44?'35-44':a<=54?'45-54':a<=64?'55-64':'65+';} // staff_ask_stats' bands
function _akrAx(c,ax){return S.lang==='ar'?(c[ax+'_ar']||c[ax+'_en']):(c[ax+'_en']||c[ax+'_ar']);}
// A form field's value in words: a list field's option by its name.
function _akrFv(f,v){if(v==null||v==='')return'';if(f.type==='choice'){const o=(f.options||[]).find(y=>y.id===v);return o?_akrNm(o)||String(v):String(v);}return String(v);}
// A picture's height over its width (a pin's right area is round on the picture: r a share of its width), or null.
function _akrAspect(url){
  const M=S._akrAsp||(S._akrAsp=new Map());if(M.has(url))return Promise.resolve(M.get(url));
  return new Promise(res=>{const im=new Image(),tm=setTimeout(()=>res(null),5000);
    im.onload=()=>{clearTimeout(tm);const a=im.naturalWidth?im.naturalHeight/im.naturalWidth:null;M.set(url,a);res(a);};
    im.onerror=()=>{clearTimeout(tm);res(null);};im.src=_askPicSrc(url);});
}
// Right or wrong (null: the question has no right answer, or nothing to judge): a quiz by its points, as the database scores
// it; a multiple choice when every right option and nothing else was picked; a number when it is the number; a pin inside
// the right area.
function _akrRight(a,q,asp){
  const c=q.config||{},v=a.value&&typeof a.value==='object'?a.value:{};
  if(ASK_QUIZ.includes(q.kind))return a.score==null?null:a.score>0;
  if(q.kind==='choice'&&Array.isArray(c.correct)&&c.correct.length){const o=Array.isArray(v.o)?v.o:[];return o.length===c.correct.length&&o.every(x=>c.correct.includes(x));}
  if(q.kind==='number'&&typeof c.correct==='number')return v.n==null?null:Number(v.n)===c.correct;
  if(q.kind==='pin'&&c.correct&&typeof c.correct==='object'&&asp){if(v.x==null||v.y==null)return null;return Math.hypot(v.x-c.correct.x,(v.y-c.correct.y)*asp)<=c.correct.r;}
  return null;
}
// Every answer of the round(s) with its account, as rows. A read the database refuses ends it (said unless quiet); the
// sports are an extra, and a read of them that fails leaves their column empty.
async function _akrLoad(st,quiet){
  const n=st.page.round|0||1,rounds=st.rnd==='all'?Array.from({length:n},(_,i)=>i+1):[st.rnd||null];
  let ans=[];
  for(const rnd of rounds){
    let before=null;
    for(let i=0;i<400;i++){
      const r=await _askGet('staff_ask_answers',{p_page:st.pid,p_status:null,p_round:rnd,p_before:before,p_limit:3000});
      if(!r||r.error){if(!quiet)toast(t('errConnection'),'error');return null;}
      const got=Array.isArray(r.data)?r.data:[];ans=ans.concat(got);
      if(got.length<3000)break;
      before=got[got.length-1].id;
    }
  }
  const Q=new Map(st.qs.map(q=>[String(q.id),q]));ans=ans.filter(a=>Q.has(String(a.question_id)));
  const ids=[...new Set(ans.map(a=>a.customer_id).filter(Boolean))],acc=new Map(),sp=new Map();
  // Both reads of a chunk together, four chunks at a time (full review 2026-12-22: 3,000 accounts were 40 round trips, one after another)
  const parts=[];for(let i=0;i<ids.length;i+=150)parts.push(ids.slice(i,i+150));
  let bad=false;
  const one=async part=>{
    const[r,s]=await Promise.all([
      _emFetch('id,name,email,phone,whatsapp_same,whatsapp,birth_date,gender,nationality,country,city,height,profession,workplace,socials,created_at,heard_from',cols=>sb.from('customers').select(cols).in('id',part)),
      (async()=>{try{return await sb.from('customers').select('id,sport_competes,sport_federations,sport_other').in('id',part);}catch(_){return null;}})()]);
    if(r.error){bad=true;return;}
    (r.data||[]).forEach(x=>acc.set(String(x.id),x));
    if(s&&!s.error)(s.data||[]).forEach(x=>sp.set(String(x.id),x));
  };
  for(let i=0;i<parts.length&&!bad;i+=4)await Promise.all(parts.slice(i,i+4).map(one));
  if(bad){if(!quiet)toast(t('errConnection'),'error');return null;}
  try{_spOptsLoad();}catch(_){} // the sports staff added to the list, by their names
  const asp=new Map();
  await Promise.all(st.qs.filter(q=>q.kind==='pin'&&q.image&&q.config&&q.config.correct&&typeof q.config.correct==='object').map(q=>_akrAspect(q.image).then(a=>asp.set(String(q.id),a))));
  const tm=_tagsById(),coll=new Intl.Collator(S.lang||'en',{sensitivity:'base'});
  const rows=ans.map(a=>{
    const q=Q.get(String(a.question_id)),id=String(a.customer_id),c={...(_custById(id)||{}),...(acc.get(id)||{})};
    if(!c.name)c.name=a.name||'';if(!c.phone)c.phone=a.phone||'';
    const live=_ctRowsFor(id).filter(ct=>_tagActive(ct)),age=c.birth_date?_sxAgeAt(String(c.birth_date).slice(0,10)):null,ok=age!=null&&age>=0&&age<130;
    const ms=Date.parse(a.created_at||'')||0;
    return{a,q,qi:q.i,cid:id,c,sp:sp.get(id)||null,g:c.gender==='male'||c.gender==='female'?c.gender:'',age:ok?age:null,band:_akrBand(ok?age:null),
      nat:String(c.nationality||'').trim(),city:String(c.city||'').trim(),member:live.some(ct=>ct.tag_id===TAG_COMMUNITY),
      tagIds:live.map(ct=>ct.tag_id).filter(x=>tm[x]),tags:live.filter(ct=>tm[ct.tag_id]).map(ct=>tm[ct.tag_id].name).sort(coll.compare),
      ms,day:a.created_at?_ksaDayOf(a.created_at):'',txt:_askSum(a,q,true),right:_akrRight(a,q,asp.get(String(q.id))||null)};
  });
  return{rows,at:Date.now()};
}
// The rows read for the dialog: kept a minute (a print after that reads them again), one read on the wire at a time.
async function _akrData(fresh){
  const st=S._akr;if(!st)return null;
  if(st.d&&(S._rxPrev||!fresh||Date.now()-st.d.at<60000))return st.d;
  if(!st.p){const tok=st.tok,pr=st.p=_akrLoad(st,!!S._rxPrev).then(d=>{if(S._akr===st&&st.tok===tok&&d){st.d=d;st.pk='';}return d;}).finally(()=>{if(st.p===pr)st.p=null;});}
  return st.p;
}
// The people who picked an option (Picked: '<question>:<option>'), by account and round; their answers waiting count too.
function _akrPicked(st){
  if(!st.fPick||!st.d)return null;
  if(st.pk===st.fPick&&st.pkSet)return st.pkSet;
  const[qid,oid]=st.fPick.split(':'),s=new Set();
  st.d.rows.forEach(r=>{const v=r.a.value||{};if(String(r.a.question_id)===qid&&r.a.status!=='rejected'&&Array.isArray(v.o)&&v.o.includes(oid))s.add(r.cid+'|'+r.a.round);});
  st.pk=st.fPick;st.pkSet=s;return s;
}
// noSt: every filter but Status (what the summary counts).
function _akrOk(r,o,st,pk,noSt){
  const a=r.a;
  if(st.fQ&&String(a.question_id)!==st.fQ)return false;
  if(!noSt&&o.fSt!=='all'&&(o.fSt==='kept'?a.status==='rejected':a.status!==o.fSt))return false;
  if(o.fGender!=='all'&&(o.fGender==='none'?!!r.g:r.g!==o.fGender))return false;
  if(o.fMember!=='all'&&(o.fMember==='yes')!==r.member)return false;
  if(o.fAge!=='all'&&r.band!==o.fAge)return false;
  if(o.fNat!=='all'){const sa=/^saudi/i.test(r.nat);if(o.fNat==='sa'?!sa:o.fNat==='nonsa'?(sa||!r.nat):o.fNat==='none'?!!r.nat:r.nat!==o.fNat)return false;}
  if(o.fCity!=='all'&&(o.fCity==='none'?!!r.city:r.city!==o.fCity))return false;
  if(o.fTag!=='all'&&!r.tagIds.includes(o.fTag))return false;
  if(o.fLang!=='all'&&a.lang!==o.fLang)return false;
  if(o.fFlag!=='all'&&(o.fFlag==='yes')!==!!a.flagged)return false;
  if(st.hasR&&o.fRight!=='all'&&r.right!==(o.fRight==='yes'))return false;
  if(st.hasQa&&o.fQa!=='all'&&(r.q.kind!=='qa'||(o.fQa==='yes')!==!!a.answered))return false;
  if(st.hasTx&&o.fVotes!=='all'&&(!ASK_TEXT.includes(r.q.kind)||(o.fVotes==='yes')!==((a.votes|0)>0)))return false;
  if(o.fFrom&&r.day<o.fFrom)return false;
  if(o.fTo&&r.day>o.fTo)return false;
  if(o.fMiss!=='all'){const c=r.c,m={em:!c.emergency_phone,dob:!c.birth_date,nat:!r.nat,gender:!r.g};if(o.fMiss==='any'?!Object.values(m).some(Boolean):!m[o.fMiss])return false;}
  if(pk&&!pk.has(r.cid+'|'+a.round))return false;
  return true;
}
// A person's row: their account from their first answer, every answer of theirs the filters keep, and the sums. With every
// round in the report, a person is a row in each round they answered.
function _akrPeople(A,all){
  const m=new Map();
  A.forEach(r=>{
    const k=all?r.cid+'|'+r.a.round:r.cid;let p=m.get(k);
    if(!p){p={...r,a:null,rnd:r.a.round,list:[],byQ:new Map(),n:0,pts:null,qms:null,right:0,of:0,votes:0,langs:new Set(),firstMs:Infinity,lastMs:0,firstAt:'',lastAt:''};m.set(k,p);}
    p.list.push(r);p.n++;const qk=String(r.q.id);if(!p.byQ.has(qk))p.byQ.set(qk,[]);p.byQ.get(qk).push(r);
    if(r.a.score!=null)p.pts=(p.pts||0)+r.a.score;
    if(ASK_QUIZ.includes(r.q.kind)&&r.a.ms!=null)p.qms=(p.qms||0)+r.a.ms;
    if(r.right!=null){p.of++;if(r.right)p.right++;}
    if(ASK_TEXT.includes(r.q.kind))p.votes+=r.a.votes|0;
    p.langs.add(r.a.lang);
    if(r.ms<p.firstMs){p.firstMs=r.ms;p.firstAt=r.a.created_at;p.day=r.day;}
    if(r.ms>p.lastMs){p.lastMs=r.ms;p.lastAt=r.a.created_at;}
  });
  const L=[...m.values()];
  L.forEach(p=>p.byQ.forEach(x=>x.sort((a,b)=>a.ms-b.ms)));
  // the place on the board: the most points, then the quickest
  L.filter(p=>p.pts!=null).sort((a,b)=>b.pts-a.pts||(a.qms||0)-(b.qms||0)).forEach((p,i)=>{p.place=i+1;});
  return L;
}
function _akrSort(rows,s,lay){
  const coll=new Intl.Collator(S.lang||'en',{numeric:true,sensitivity:'base'}),nm=r=>r.c.name||'',P=lay==='p';
  const dir=['last','nameZ','pts','votes','eldest','n'].includes(s)?-1:1;
  const key=r=>{switch(s){
    case'last':return P?r.lastMs:r.ms;case'first':return P?r.firstMs:r.ms;case'q':return r.qi;case'name':case'nameZ':return nm(r);
    case'ans':return r.txt||null;case'pts':return P?r.pts:r.a.score;case'fast':return P?r.qms:(ASK_QUIZ.includes(r.q.kind)?r.a.ms:null);
    case'votes':return P?(r.votes||null):(ASK_TEXT.includes(r.q.kind)?r.a.votes|0:null);case'n':return r.n;
    case'status':return ASK_RB_ST.indexOf(r.a.status);case'young':case'eldest':return r.age;case'nat':return r.nat?nationalityLabel(r.nat):null;}
    return null;};
  return rows.sort((a,b)=>{
    const x=key(a),y=key(b),bx=x==null||x==='',by=y==null||y==='';
    const c=bx||by?(bx===by?0:bx?1:-1):(typeof x==='string'?coll.compare(x,String(y)):x-y)*dir;
    return c||(P?0:(a.qi-b.qi)||(b.ms-a.ms))||coll.compare(nm(a),nm(b));
  });
}
// [order, label] of a row's group (a list's heading, a split's column).
function _akrGroupOf(r,g,lay,many){
  const ns=t('vrbNotSet');
  switch(g){
    case'q':return[r.qi,_akrQn(r.q)];
    case'person':return[0,r.c.name||r.cid,r.cid]; // the account is the group: two people of one name stay two
    case'ans':return[r.qi,(many?_askT(r.q)+' · ':'')+(r.txt||t('askNotGiven'))];
    case'status':return[ASK_RB_ST.indexOf(r.a.status),_askStTxt(r.a.status)];
    case'gender':return r.g==='female'?[0,t('genderFemale')]:r.g==='male'?[1,t('genderMale')]:[2,ns];
    case'age':return r.band==='none'?[99,ns]:[ASK_AGES.indexOf(r.band),r.band];
    case'nat':return r.nat?[/^saudi/i.test(r.nat)?0:1,nationalityLabel(r.nat)]:[2,ns];
    case'member':return r.member?[0,t('askMembers')]:[1,t('askRbNotMember')];
    case'lang':{const l=lay==='p'?[...r.langs][0]:r.a.lang;return[0,_askLangName(l)];}
    case'city':return r.city?[0,r.city]:[1,ns];
    case'day':return r.day?[Date.parse(r.day)/864e5,shortDate(r.day)]:[1e9,ns];
    case'round':{const n=lay==='p'?r.rnd:r.a.round;return[n,t('askRound').replace('{0}',n)];}
  }
  return[0,''];
}
function _akrGroups(rows,f){
  const gs=new Map();rows.forEach(r=>{const[ord,lbl,id]=f(r),k=ord+'|'+(id==null?lbl:'\u0001'+id);if(!gs.has(k))gs.set(k,{ord,lbl,rows:[]});gs.get(k).rows.push(r);});
  const coll=new Intl.Collator(S.lang||'en',{sensitivity:'base'});
  return[...gs.values()].sort((a,b)=>a.ord-b.ord||coll.compare(a.lbl,b.lbl));
}
// The columns on the sheet: the picked ones, then a column for each form field and, a person a row, for each question.
function _akrCols(o,qs,lay){
  const out=ASK_RB_COLS.filter(c=>c.L.includes(lay)&&o.cols[c.k]&&c.k!=='qcols'&&c.k!=='form');
  const forms=o.cols.form?qs.filter(q=>q.kind==='form'&&((q.config||{}).fields||[]).length):[];
  const fc=q=>q.config.fields.map(f=>({k:'f:'+q.id+':'+f.id,lbl:(forms.length>1||lay==='p'?_akrQn(q)+' · ':'')+(_akrNm(f)||f.id),w:18,q,f}));
  if(lay==='a')forms.forEach(q=>out.push(...fc(q)));
  else if(o.cols.qcols)qs.forEach(q=>{if(forms.includes(q))out.push(...fc(q));else out.push({k:'q:'+q.id,lbl:_akrQn(q),w:30,q});});
  else forms.forEach(q=>out.push(...fc(q)));
  return out.length?out:ASK_RB_COLS.filter(c=>c.k==='name');
}
function _akrCl(c){return c.lbl||t(c.key);}
// What goes on the sheet. all: the answers every filter but Status keeps (the summary's); A: the answers the list and the
// results count; rows: those answers, or their people, sorted, grouped and numbered 1..N down the whole sheet.
function _akrBuild(d,o,st){
  const lay=o.lay==='p'?'p':'a',qs=st.qs.filter(q=>!st.fQ||String(q.id)===st.fQ),pk=_akrPicked(st);
  const all=d.rows.filter(r=>_akrOk(r,o,st,pk,true)),A=all.filter(r=>o.fSt==='all'||(o.fSt==='kept'?r.a.status!=='rejected':r.a.status===o.fSt));
  const many=st.rnd==='all'&&(st.page.round|0)>1,ppl=lay==='p'?_akrPeople(A,many):null;
  const okG=ASK_RB_GROUPS.some(([k,,L])=>k===o.group&&L.includes(lay))?o.group:'none',multi=qs.length>1;
  const rows=_akrSort((ppl||A).slice(),ASK_RB_SORTS.some(([k,,L])=>k===o.sort&&L.includes(lay))?o.sort:'name',lay);
  const groups=okG==='none'?[{ord:0,lbl:'',rows}]:_akrGroups(rows,r=>_akrGroupOf(r,okG,lay,multi));
  let n=0;groups.forEach(g=>g.rows.forEach(r=>{r.seq=++n;}));
  return{lay,qs,all,A,ppl:ppl||_akrPeople(A,many),groups,rows:groups.flatMap(g=>g.rows),cols:_akrCols(o,qs,lay),grp:okG,qmap:new Map(st.qs.map(q=>[String(q.id),q]))};
}
function _akrCell(c,r,lay){
  const k=c.k,x=r.c||{},a=r.a,P=lay==='p';
  if(k.startsWith('q:'))return(r.byQ.get(String(c.q.id))||[]).map(y=>y.txt).filter(Boolean).join(' / ');
  if(k.startsWith('f:')){const L=P?(r.byQ.get(String(c.q.id))||[]):String(a.question_id)===String(c.q.id)?[r]:[];return L.map(y=>_akrFv(c.f,((y.a.value||{}).f||{})[c.f.id])).filter(Boolean).join(' / ');}
  const so=x.socials&&typeof x.socials==='object'?x.socials:{};
  switch(k){
    case'seq':return r.seq;
    case'name':return x.name||'';
    case'phone':return x.phone||'';
    case'wa':return x.whatsapp_same?(x.phone||''):(x.whatsapp||'');
    case'email':return x.email||'';
    case'gender':return r.g==='female'?t('genderFemale'):r.g==='male'?t('genderMale'):'';
    case'age':return r.age==null?'':r.age;
    case'band':return r.band==='none'?'':r.band;
    case'dob':return x.birth_date?String(x.birth_date).slice(0,10).split('-').reverse().join('/'):'';
    case'nat':return r.nat?nationalityLabel(r.nat):'';
    case'country':return String(x.country||'').trim();
    case'city':return r.city;
    case'height':return x.height?x.height+' '+t('cmUnit'):'';
    case'prof':return x.profession||'';
    case'work':return x.workplace||'';
    case'ig':return so.instagram||'';
    case'x':return so.x||'';
    case'tiktok':return so.tiktok||'';
    case'linkedin':return so.linkedin||'';
    case'member':return t(r.member?'acrYes':'acrNo');
    case'tags':return r.tags.join(', ');
    case'sports':return r.sp?_spText(r.sp.sport_competes,r.sp.sport_federations,r.sp.sport_other):'';
    case'heard':return x.heard_from?heardLabel(x.heard_from):'';
    case'joined':return x.created_at?shortDate(_ksaDayOf(x.created_at)):'';
    case'emName':return x.emergency_phone?x.emergency_name||'':'';
    case'emPhone':return x.emergency_phone||'';
    case'emRel':return x.emergency_phone&&EM_RELS.includes(x.emergency_relation)?t('emRel_'+x.emergency_relation):'';
    case'em2':return x.emergency2_phone?[x.emergency2_name||'',x.emergency2_phone,EM_RELS.includes(x.emergency2_relation)?t('emRel_'+x.emergency2_relation):''].filter(Boolean).join(' · '):'';
    case'acct':return r.cid;
    case'qno':return r.qi+1;
    case'q':return _askT(r.q);
    case'kind':return t('askK'+r.q.kind);
    case'ans':return r.txt;
    case'right':return P?(r.of?t('askRbRightN').replace('{0}',r.right).replace('{1}',r.of):''):r.right==null?'':t(r.right?'askRightMark':'askWrong');
    case'pts':{const v=P?r.pts:a.score;return v==null?'':v;}
    case'secs':{const v=P?r.qms:(ASK_QUIZ.includes(r.q.kind)?a.ms:null);return v==null?'':Math.round(v/100)/10;}
    case'place':return r.place||'';
    case'votes':return P?(r.votes||''):ASK_TEXT.includes(r.q.kind)?a.votes|0:'';
    case'status':return _askStTxt(a.status);
    case'flag':return a.flagged?t('acrYes'):'';
    case'answered':return r.q.kind==='qa'?t(a.answered?'acrYes':'acrNo'):'';
    case'lang':return P?[...r.langs].map(_askLangName).join(', '):_askLangName(a.lang);
    case'at':return fmtStamp(a.created_at);
    case'n':return r.n;
    case'first':return r.firstAt?fmtStamp(r.firstAt):'';
    case'last':return r.lastAt?fmtStamp(r.lastAt):'';
    case'revBy':return a.reviewed_by||'';
    case'revAt':return a.reviewed_at?fmtStamp(a.reviewed_at):'';
    case'round':return P?r.rnd:a.round;
    case'aid':return a.id;
  }
  return'';
}
// A word as the database counts it (_ask_norm: no Arabic marks or tatweel, alef / ya / ta marbuta folded, no punctuation or
// spaces, lower case), so the report's word rows are the Results tab's (full review 2026-12-22).
function _askNormJs(s){return String(s||'').replace(/[\u064B-\u0652\u0640]/g,'').replace(/[\u0623\u0625\u0622\u0671]/g,'\u0627').replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647').replace(/[\p{P}\p{S}\s]+/gu,'').toLowerCase();}
// A question's results, counted from the answers kept (L): {head, rows}.
function _akrRes(q,L){
  const c=q.config||{},n=L.length,opts=c.options||[],nm=o=>_askOptName(q,o.id),pct=v=>n?Math.round(v*100/n)+'%':'',V=r=>r.a.value||{};
  switch(q.kind){
    case'choice':case'quiz':{const ok=Array.isArray(c.correct)?c.correct:[];
      return{head:[t('askAnswer'),t('askAnswers'),'%',...(ok.length?[t('askRight')]:[])],rows:opts.map(o=>{const k=L.filter(r=>(V(r).o||[]).includes(o.id)).length;return[nm(o),k,pct(k),...(ok.length?[ok.includes(o.id)?t('askRightMark'):'']:[])];})};}
    case'cloud':case'quiz_text':{const m=new Map(),qt=q.kind==='quiz_text';
      L.forEach(r=>{const w=_askBody(r.a).trim(),k=r.a.norm||_askNormJs(w);if(!k)return;const e=m.get(k)||{w,n:0,ok:0};e.n++;if(r.right)e.ok++;m.set(k,e);});
      return{head:[t('askAnswer'),t('askAnswers'),'%',...(qt?[t('askRight')]:[])],rows:[...m.values()].sort((a,b)=>b.n-a.n||a.w.localeCompare(b.w)).map(e=>[e.w,e.n,pct(e.n),...(qt?[e.ok?t('askRightMark'):t('askWrong')]:[])])};}
    case'open':case'qa':return{head:[t('askAnswer'),t('nameLabel'),t('askRbVotes'),...(q.kind==='qa'?[t('askAnswered')]:[])],
      rows:L.slice().sort((a,b)=>(b.a.votes|0)-(a.a.votes|0)||b.ms-a.ms).map(r=>[_askBody(r.a),r.c.name||'',r.a.votes|0,...(q.kind==='qa'?[t(r.a.answered?'acrYes':'acrNo')]:[])])};
    case'scales':{const lo=c.min==null?1:+c.min,hi=c.max==null?5:+c.max,steps=[];for(let i=lo;i<=hi;i++)steps.push(i);
      return{head:[t('askStatements'),t('askAvg'),t('askAnswers'),...steps.map(String)],rows:opts.map(o=>{const vs=L.map(r=>(V(r).s||{})[o.id]).filter(v=>v!=null).map(Number);return[nm(o),_akrAvg(vs),vs.length,...steps.map(s=>vs.filter(v=>v===s).length)];})};}
    case'ranking':{const pl=new Map();
      L.forEach(r=>{const R=Array.isArray(V(r).r)?V(r).r:[];R.forEach((id,i)=>{const e=pl.get(id)||{s:0,p:[]};e.s+=R.length-i;e.p.push(i+1);pl.set(id,e);});});
      return{head:[t('askAnswer'),t('askRbAvgPlace'),t('askPoints')],rows:opts.map(o=>{const e=pl.get(o.id);return[nm(o),e?_akrAvg(e.p):'',e?e.s:0];}).sort((a,b)=>b[2]-a[2])};}
    case'points':return{head:[t('askAnswer'),t('repTotal'),t('askAvg')],rows:opts.map(o=>{const s=L.reduce((a,r)=>a+(Number((V(r).p||{})[o.id])||0),0);return[nm(o),s,n?Math.round(s/n*10)/10:''];})};
    case'grid':return{head:[t('askAnswer'),_akrAx(c,'x')||t('askPinX'),_akrAx(c,'y')||t('askPinY'),t('askAnswers')],
      rows:opts.map(o=>{const vs=L.map(r=>(V(r).g||{})[o.id]).filter(Array.isArray);return[nm(o),_akrAvg(vs.map(v=>+v[0])),_akrAvg(vs.map(v=>+v[1])),vs.length];})};
    case'number':{const vs=L.map(r=>V(r).n).filter(v=>v!=null).map(Number).filter(isFinite).sort((a,b)=>a-b),has=typeof c.correct==='number',u=S.lang==='ar'?(c.unit_ar||c.unit_en):(c.unit_en||c.unit_ar);
      return{head:[t('askAnswers'),t('askAvg'),t('askRbMedian'),t('askMin'),t('askMax'),...(has?[t('askRight')+': '+c.correct+(u?' '+u:'')]:[])],
        rows:[[vs.length,_akrAvg(vs),_akrMed(vs),vs.length?vs[0]:'',vs.length?vs[vs.length-1]:'',...(has?[L.filter(r=>r.right).length]:[])]]};}
    case'pin':{const has=!!(c.correct&&typeof c.correct==='object')&&L.some(r=>r.right!=null);return{head:[t('askAnswers'),...(has?[t('askRbInArea')]:[])],rows:[[n,...(has?[L.filter(r=>r.right).length]:[])]]};}
    case'form':{const rows=[];
      (c.fields||[]).forEach(f=>{const vs=L.map(r=>(V(r).f||{})[f.id]).filter(v=>v!=null&&v!==''),fl=_akrNm(f)||f.id;
        if(f.type==='choice')(f.options||[]).forEach(o=>rows.push([fl,_akrNm(o)||o.id,vs.filter(v=>v===o.id).length]));
        else if(f.type==='number'){const ns=vs.map(Number).filter(isFinite);rows.push([fl,ns.length?`${t('askAvg')} ${_akrAvg(ns)} · ${t('askMin')} ${Math.min(...ns)} · ${t('askMax')} ${Math.max(...ns)}`:'',ns.length]);}
        else rows.push([fl,'',vs.length]);});
      return{head:[t('askFields'),t('askAnswer'),t('askAnswers')],rows};}
  }
  return null;
}
// [order, label] of a person's group for Split results by: a field of the account, or the option they picked in another
// multiple choice question of the page ('q:<its id>').
function _akrSplitOf(r,k,b,pick){
  if(k.startsWith('q:')){const v=pick.get(r.cid+'|'+r.a.round);if(v==null)return[99,t('askNotGiven')];const q=b.qmap.get(k.slice(2)),i=((q&&q.config&&q.config.options)||[]).findIndex(o=>o.id===v);return[i<0?98:i,q?_askOptName(q,v):v];}
  return _akrGroupOf(r,k,'a',false);
}
function _akrSplitOk(k,st){return k.startsWith('q:')?st.qs.some(q=>'q:'+q.id===k&&(q.kind==='choice'||q.kind==='quiz')):ASK_RB_SPLIT.some(([x])=>x===k);}
// A question's results group by group: {head, rows} with a column for each group.
function _akrCross(q,L,G){
  const c=q.config||{},opts=c.options||[],nm=o=>_askOptName(q,o.id),V=r=>r.a.value||{},gh=G.map(g=>`${g.lbl} (${g.rows.length})`);
  const pc=(k,n)=>n?`${k} (${Math.round(k*100/n)}%)`:'';
  const right=G.some(g=>g.rows.some(r=>r.right!=null))?[[t('askRight'),...G.map(g=>{const j=g.rows.filter(r=>r.right!=null);return j.length?pc(j.filter(r=>r.right).length,j.length):'';})]]:[];
  switch(q.kind){
    case'choice':case'quiz':return{head:[t('askAnswer'),...gh],rows:[...opts.map(o=>[nm(o),...G.map(g=>pc(g.rows.filter(r=>(V(r).o||[]).includes(o.id)).length,g.rows.length))]),...right]};
    case'scales':return{head:[t('askStatements'),...gh],rows:opts.map(o=>[nm(o),...G.map(g=>_akrAvg(g.rows.map(r=>(V(r).s||{})[o.id]).filter(v=>v!=null).map(Number)))])};
    case'points':return{head:[t('askAnswer'),...gh],rows:opts.map(o=>[nm(o),...G.map(g=>g.rows.length?Math.round(g.rows.reduce((a,r)=>a+(Number((V(r).p||{})[o.id])||0),0)/g.rows.length*10)/10:'')])};
    case'ranking':return{head:[t('askAnswer'),...gh],rows:opts.map(o=>[nm(o),...G.map(g=>_akrAvg(g.rows.map(r=>{const R=Array.isArray(V(r).r)?V(r).r:[],i=R.indexOf(o.id);return i<0?NaN:i+1;})))])};
    case'number':return{head:[t('vrbGroup'),t('askAnswers'),t('askAvg'),t('askRbMedian'),t('askMin'),t('askMax')],
      rows:G.map(g=>{const vs=g.rows.map(r=>V(r).n).filter(v=>v!=null).map(Number).filter(isFinite).sort((a,b)=>a-b);return[g.lbl,vs.length,_akrAvg(vs),_akrMed(vs),vs.length?vs[0]:'',vs.length?vs[vs.length-1]:''];})};
  }
  return{head:[t('vrbGroup'),t('askAnswers'),t('askPeople'),...(right.length?[t('askRight')]:[])],
    rows:G.map((g,i)=>[g.lbl,g.rows.length,new Set(g.rows.map(r=>r.cid)).size,...(right.length?[right[0][i+1]]:[])])};
}
// The tables the sections and the Excel sheets share.
function _akrTally(b,o,st){
  const n=(rs,f)=>rs.filter(f).length,all=b.all,quiz=b.qs.some(q=>ASK_QUIZ.includes(q.kind)),ppl=new Set(all.map(r=>r.cid)).size;
  const days=all.map(r=>r.day).filter(Boolean).sort(),j=b.A.filter(r=>r.right!=null);
  const scored=b.ppl.filter(p=>p.pts!=null);
  const tiles=[[all.length,t('askAnswers')],[ppl,t('askPeople')],[n(all,r=>r.a.status==='approved'),t('askAOk')],[n(all,r=>r.a.status==='pending'),t('askAWait')],
    [n(all,r=>r.a.status==='rejected'),t('askANo')],...(all.some(r=>r.a.flagged)?[[n(all,r=>r.a.flagged),t('askFlagged')]]:[]),
    ...(quiz&&scored.length?[[_akrAvg(scored.map(p=>p.pts)),t('askRbAvgPts')]]:[]),...(j.length?[[Math.round(n(j,r=>r.right)*100/j.length)+'%',t('askRbRightPct')]]:[]),
    ...(days.length?[[shortDate(days[0]),t('askFirst')],[shortDate(days[days.length-1]),t('askLast')]]:[])];
  const by=new Map();b.A.forEach(r=>{const k=String(r.q.id);if(!by.has(k))by.set(k,[]);by.get(k).push(r);});
  const res=b.qs.map(q=>{const L=by.get(String(q.id))||[];return{q,n:L.length,people:new Set(L.map(r=>r.cid)).size,t:L.length?_akrRes(q,L):null};});
  let cross=[],splitLbl='';
  if(o.secs.cross){
    const k=_akrSplitOk(o.split,st)?o.split:'gender',pick=new Map();
    splitLbl=k.startsWith('q:')?_akrQn(b.qmap.get(k.slice(2))):t((ASK_RB_SPLIT.find(x=>x[0]===k)||[])[1]||'genderLabel');
    if(k.startsWith('q:'))st.d.rows.filter(r=>'q:'+r.q.id===k&&r.a.status!=='rejected').sort((x,y)=>x.ms-y.ms).forEach(r=>{const v=r.a.value||{};if(Array.isArray(v.o)&&v.o.length)pick.set(r.cid+'|'+r.a.round,v.o[0]);});
    cross=b.qs.filter(q=>'q:'+q.id!==k).map(q=>{const L=by.get(String(q.id))||[];return{q,n:L.length,t:L.length?_akrCross(q,L,_akrGroups(L,r=>_akrSplitOf(r,k,b,pick))):null};});
  }
  const board=scored.slice().sort((a,z)=>a.place-z.place).map(p=>[p.place,p.c.name||'',p.pts,p.of?t('askRbRightN').replace('{0}',p.right).replace('{1}',p.of):'',p.qms==null?'':Math.round(p.qms/100)/10]);
  return{tiles,res,cross,splitLbl,board,boardHead:[t('askPlaceCol'),t('nameLabel'),t('askPoints'),t('askRbRight'),t('askSecCol')]};
}
function _akrQHead(x){return`${_akrQn(x.q)} · ${t('askK'+x.q.kind)} · ${t('askAnswers')} ${x.n}${x.people!=null?' · '+t('askPeople')+' '+x.people:''}`;}
function _akrHtml(b,o,st){
  const tile=(v,l)=>`<div class="total-item"><span class="total-num">${esc(String(v))}</span><span class="total-lbl">${esc(l)}</span></div>`;
  const cell=v=>`<bdi>${esc(String(v))||'—'}</bdi>`;
  const tbl=(head,rows)=>`<table><thead><tr>${head.map(h=>`<th>${esc(String(h))}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td${i===0?' class="rp-name"':''}>${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const T=_akrTally(b,o,st),out=[],none=`<div class="rp-none">${esc(t('askNoAnswers'))}</div>`;
  if(o.secs.summary)out.push(`<div class="totals">${T.tiles.map(([v,l])=>tile(v,l)).join('')}</div>`);
  if(o.secs.qs)T.res.forEach(x=>out.push(`<h2>${esc(_akrQHead(x))}</h2>${x.t&&x.t.rows.length?tbl(x.t.head,x.t.rows):none}`));
  if(o.secs.cross)T.cross.forEach(x=>out.push(`<h2>${esc(_akrQn(x.q))} · ${esc(T.splitLbl)}</h2>${x.t&&x.t.rows.length?tbl(x.t.head,x.t.rows):none}`));
  if(o.secs.board&&T.board.length)out.push(`<h2>${esc(t('askBoard'))} · ${T.board.length}</h2>${tbl(T.boardHead,T.board)}`);
  if(o.secs.list){
    const cls=k=>k==='seq'?' class="rp-seq"':k==='name'?' class="rp-name"':'';
    const tr=r=>`<tr>${b.cols.map(c=>`<td${cls(c.k)}>${cell(_akrCell(c,r,b.lay))}</td>`).join('')}</tr>`;
    b.groups.forEach(g=>{if(!g.rows.length)return;out.push(`${g.lbl?`<h2>${esc(g.lbl)} · ${g.rows.length}</h2>`:(out.length?`<h2>${esc(t('askRbSecList'))} · ${g.rows.length}</h2>`:'')}<table><thead><tr>${b.cols.map(c=>`<th>${esc(_akrCl(c))}</th>`).join('')}</tr></thead><tbody>${g.rows.map(tr).join('')}</tbody></table>`);});
  }
  return out.join('\n')||`<div class="rp-none">${esc(t('vrbNoRows'))}</div>`;
}
// The round in the report's title line: the one on screen, another or all of them (a page reset at least once).
function _akrRndTxt(st){const n=st.page.round|0||1;return n<2?'':st.rnd==='all'?t('askRbAllRounds'):t('askRound').replace('{0}',st.rnd||n);}
async function printAskReport(){
  const st=S._akr;if(!st)return;
  const cx=_rxCtx(),o=_akrOpts(),d=await _akrData(true);if(!d||S._akr!==st)return;
  return _rxIn(cx,()=>{ // a preview's own, or the staffer's (bug hunt 2026-11-18)
  const b=_akrBuild(d,o,st),what=t('askRbTitle'),rt=_akrRndTxt(st);
  const html=_reportShell({rid:'ask',kind:esc(what),title:esc(_askT(st.page)||st.page.slug||''),subtitle:esc([_askUrl(st.page.slug).replace(/^https?:\/\//,''),rt].filter(Boolean).join(' · ')),
    maxWidth:b.cols.length>10?'1500px':'1180px',body:_akrHtml(b,o,st)});
  logAction(_lgw(()=>t('logPrintedReport')));_piiExport(what,b.rows.length,_piiCols(b.cols.map(_akrCl)),'print');
  if(_openReport(html,1300,760,null)===null)toast(t('repPopupBlocked'),'info');
  });
}
async function exportAskXlsx(){
  const st=S._akr;if(!st)return;
  const o=_akrOpts(),d=await _akrData(true);if(!d||S._akr!==st)return;
  const b=_akrBuild(d,o,st),T=_akrTally(b,o,st),what=_lgw(()=>t('askRbTitle')),grp=b.grp!=='none',sheets=[];
  // a sheet of question blocks: each question's line (amber), its table's head (bold) and rows, and a blank line between
  const blocks=(name,L,head)=>{const rows=[],s=[];let w=1;L.forEach(x=>{if(rows.length){rows.push(['']);s.push(0);}rows.push([head(x)]);s.push(2);
    if(x.t&&x.t.rows.length){rows.push(x.t.head);s.push(5);x.t.rows.forEach(r=>{rows.push(r);s.push(0);});w=Math.max(w,x.t.head.length);}else{rows.push([t('askNoAnswers')]);s.push(0);}});
    if(rows.length)sheets.push({name,head:[t('askQuestion')],widths:Array.from({length:w},(_,i)=>i?16:44),rows,st:s});};
  if(o.secs.list||!(o.secs.summary||o.secs.qs||o.secs.cross||o.secs.board)){
    const rows=[];b.groups.forEach(g=>g.rows.forEach(r=>rows.push([...(grp?[g.lbl]:[]),...b.cols.map(c=>_akrCell(c,r,b.lay))])));
    sheets.push({name:t('askRbSecList'),head:[...(grp?[t('vrbGroup')]:[]),...b.cols.map(_akrCl)],widths:[...(grp?[28]:[]),...b.cols.map(c=>c.w)],rows,st:rows.map(()=>0),filter:1});
  }
  if(o.secs.summary)sheets.push({name:t('repOptSummary'),head:[t('repOptSummary'),''],widths:[30,16],rows:T.tiles.map(([v,l])=>[l,v]),st:T.tiles.map(()=>0)});
  if(o.secs.qs)blocks(t('askRbSecQs'),T.res,_akrQHead);
  if(o.secs.cross)blocks(t('askRbSecCross'),T.cross,x=>`${_akrQn(x.q)} · ${T.splitLbl}`);
  if(o.secs.board&&T.board.length)sheets.push({name:t('askBoard'),head:T.boardHead,widths:[8,28,10,12,10],rows:T.board,st:T.board.map(()=>0)});
  if(!b.rows.length&&!b.A.length){toast(t('vrbNoRows'),'warning');return;}
  _piiExport(what,b.rows.length,_piiCols(b.cols.map(_akrCl)),'export');
  const rn=st.rnd==='all'?'-all':st.rnd?'-r'+st.rnd:'';
  _vrbXlsx(sheets,`ask-${st.page.slug||st.pid}${rn}_${o.set||'report'}.xlsx`);
  try{logAction(_lgw(()=>_tnk('logCsvExport',b.rows.length,1).replace('{0}',_lgwV(what)).replace('{1}',String(b.rows.length))));}catch(_){}
}
// The builder's dialog, for the page on screen: its questions as they are now, the round on screen.
function _akrOpen(){
  const C=_ask().cur,p=_askPg();if(!C||!C.id||!p)return;
  if(!C.det){ // not read yet: the button shows it is at work, and the dialog opens when the page lands (no "Loading" bar)
    return (async()=>{for(let i=0;i<40&&_ask().cur===C&&!C.det;i++){await _askDetail();if(!C.det)await new Promise(r=>setTimeout(r,250));}if(_ask().cur===C&&C.det)_akrOpen();})();
  }
  const qs=(C.det.questions||[]).filter(q=>ASK_KINDS.includes(q.kind)&&q.kind!=='info').map((q,i)=>({...q,i}));
  S._akr={pid:C.id,page:{...p,...(C.det.page||{})},qs,rnd:C.rnd||'',d:null,p:null,tok:0,fQ:'',fPick:'',pk:'',pkSet:null,
    hasR:qs.some(_askHasRight),hasQa:qs.some(q=>q.kind==='qa'),hasTx:qs.some(q=>ASK_TEXT.includes(q.kind))};
  _akrPaint();_akrRead();
}
function _akrRead(){
  const st=S._akr;if(!st)return;st.tok++;st.d=null;st.p=null;st.pkSet=null;_akrCount();
  _akrData().then(()=>{if(S._akr===st&&document.getElementById('akr-count'))_akrPaint();});
}
function _akrBd(event,el){if(event.target===el)_akrClose();}
function _akrClose(){S._akr=null;_closePrintOpts();}
function _akrCountTxt(){
  const st=S._akr;if(!st)return'';
  if(!st.d)return`${t('vrbCountLbl')}: …`;
  const o=_akrOpts(),b=_akrBuild(st.d,o,st),tot=o.lay==='p'?new Set(st.d.rows.map(r=>st.rnd==='all'?r.cid+'|'+r.a.round:r.cid)).size:st.d.rows.length;
  return`${t('vrbCountLbl')}: <span class="rpt-c-text">${b.rows.length}</span> / ${tot}`;
}
function _akrCount(){const el=document.getElementById('akr-count');if(el)el.innerHTML=_akrCountTxt();try{_rbPreview('ask');}catch(_){}}
function _akrToggle(kind,k){
  const o=_akrOpts();o[kind][k]=o[kind][k]?0:1;
  if(kind==='cols'){o.set='';document.querySelectorAll('#print-opts-modal [data-akr-set]').forEach(x=>{x.className='btn-sm btn-secondary';x.setAttribute('aria-pressed','false');});}
  _akrSave();if(kind==='secs'&&k==='cross')_akrPaint();else{_repPaintRow(kind,k,o[kind][k],_akrPaint);_akrCount();}
}
function _akrSet(k,v){
  const o=_akrOpts();o[k]=v;
  if(k==='lay'){const ok=(L,x)=>L.some(([y,,w])=>y===x&&w.includes(v));if(!ok(ASK_RB_SORTS,o.sort))o.sort=v==='p'?'name':'q';if(!ok(ASK_RB_GROUPS,o.group))o.group=v==='p'?'none':'q';}
  _akrSave();if(k==='lay')_akrPaint();else _akrCount();
}
function _akrStSet(k,v){const st=S._akr;if(!st)return;st[k]=String(v||'');if(k==='fQ')_akrPaint();else _akrCount();}
function _akrRnd(v){const st=S._akr;if(!st)return;const x=v==='all'?'all':(+v>=1?+v:'');if(x===st.rnd)return;st.rnd=x;_akrPaint();_akrRead();}
function _akrUseSet(k){
  const o=_akrOpts(),D=_akrDefaults(k);
  Object.assign(o,{set:D.set,lay:D.lay,cols:D.cols,sort:D.sort,group:D.group,fSt:D.fSt});o.secs.board=D.secs.board;
  _akrSave();_akrPaint();
}
function _akrReset(){S._akrO=_akrDefaults();const st=S._akr;if(st){st.fQ='';st.fPick='';}_akrSave();_akrPaint();}
// The filters: [option, label, choices, held by the dialog (the page's own) rather than the saved choices]. The
// nationalities, cities, tags and languages come from the people once they are read.
function _akrFilterDefs(st){
  const all=['all',t('filterAll')],ns=t('vrbNotSet'),rs=(st.d&&st.d.rows)||[],coll=new Intl.Collator(S.lang||'en',{sensitivity:'base'}),qs=st.qs;
  const uniq=f=>[...new Set(rs.flatMap(f).filter(Boolean))],tm=_tagsById();
  const nats=uniq(r=>[r.nat]).sort((a,b)=>coll.compare(nationalityLabel(a),nationalityLabel(b))),cities=uniq(r=>[r.city]).sort(coll.compare);
  const tags=uniq(r=>r.tagIds).map(id=>[id,(tm[id]||{}).name||id]).sort((a,b)=>coll.compare(a[1],b[1])),langs=uniq(r=>[r.a.lang]);
  const picks=qs.filter(q=>q.kind==='choice'||q.kind==='quiz').flatMap(q=>((q.config||{}).options||[]).map(op=>[q.id+':'+op.id,`${q.i+1}. ${_askOptName(q,op.id)}`]));
  return[
    ['fQ',t('askQuestion'),[['',t('filterAll')],...qs.map(q=>[String(q.id),_akrQn(q)])],1],
    ['fSt',t('colStatus'),[['approved',t('askAOk')],['pending',t('askAWait')],['rejected',t('askANo')],['kept',t('askRbStKept')],['all',t('filterAll')]]],
    ['fGender',t('genderLabel'),[all,['female',t('genderFemale')],['male',t('genderMale')],['none',ns]]],
    ['fMember',t('askByMember'),[all,['yes',t('askMembers')],['no',t('askRbNotMember')]]],
    ['fAge',t('askRbBand'),[all,...ASK_AGES.map(x=>[x,x==='none'?ns:x])]],
    ['fNat',t('nationalityLabel'),[all,['sa',t('zbSaudi')],['nonsa',t('zbNonSaudi')],...nats.map(x=>[x,nationalityLabel(x)]),['none',ns]]],
    ['fCity',t('cityLabel'),[all,...cities.map(x=>[x,x]),['none',ns]]],
    ['fTag',t('zvFTag'),[all,...tags]],
    ['fLang',t('askRbLang'),[all,...langs.map(x=>[x,_askLangName(x)])]],
    ['fFlag',t('askFlagged'),[all,['yes',t('askFlagged')],['no',t('askRbFlagNo')]]],
    ...(st.hasR?[['fRight',t('askRbRight'),[all,['yes',t('askRightMark')],['no',t('askWrong')]]]]:[]),
    ...(st.hasQa?[['fQa',t('askKqa'),[all,['yes',t('askAnswered')],['no',t('askRbQaNo')]]]]:[]),
    ...(st.hasTx?[['fVotes',t('askRbVotes'),[all,['yes',t('askRbVotesYes')],['no',t('askRbVotesNo')]]]]:[]),
    ...(picks.length?[['fPick',t('askRbPick'),[['',t('filterAll')],...picks],1]]:[]),
    ['fMiss',t('vrbFMiss'),[all,['any',t('vrbMissAny')],['em',t('emTitle')],['dob',t('birthDateLabel')],['nat',t('nationalityLabel')],['gender',t('genderLabel')]]],
  ];
}
function _akrPaint(){
  const st=S._akr;if(!st)return;
  const m=document.getElementById('print-opts-modal'),o=_akrOpts(),lay=o.lay==='p'?'p':'a',got=!!st.d;
  const box=(on,label)=>`${_artIcon(on?'boxOn':'boxOff',15)}<span>${esc(label)}</span>`;
  const row=(kind,k,label)=>`<button type="button" data-rep="${kind}:${esc(k)}" aria-pressed="${o[kind][k]?'true':'false'}" data-on-click="${_on('_akrToggle',kind,k)}" class="rpt-row-b">${box(o[kind][k],label)}</button>`;
  // a pick the list no longer has (a question of another page, a tag nobody holds) falls back to the first: the lists that
  // come from the people only once they are read
  const sel=(k,opts,lbl,mine,fixed)=>{const x=mine?st:o;if((got||fixed)&&!opts.some(([v])=>v===x[k]))x[k]=opts[0][0];
    return`<select class="filter-select rpt-w100" aria-label="${esc(lbl)}" data-on-change="${_on(mine?'_akrStSet':'_akrSet',k,_P('value'))}">${opts.map(([v,l])=>`<option value="${esc(v)}"${x[k]===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;};
  const fld=(lbl,html)=>`<label class="rpt-fld">${esc(lbl)}${html}</label>`;
  const date=(k,lbl)=>fld(lbl,`<input type="date" class="filter-select rpt-w100" aria-label="${esc(lbl)}" value="${esc(o[k]||'')}" data-on-change="${_on('_akrSet',k,_P('value'))}">`);
  const defs=_akrFilterDefs(st),main=['fQ','fSt','fGender','fMember'],adv=defs.filter(x=>!main.includes(x[0]));
  const fl=L=>L.map(([k,l,opts,mine])=>fld(l,sel(k,opts,l,mine))).join('');
  const spec=[...adv.flatMap(x=>_fS(x[3]?st:o,x[0])),..._fS(o,'fFrom fTo')];
  const n=st.page.round|0||1,rnd=n>1?fld(t('askRoundPick'),`<select class="filter-select rpt-w100" aria-label="${esc(t('askRoundPick'))}" data-on-change="${_on('_akrRnd',_P('value'))}">${[['',t('askRoundNow').replace('{0}',n)],...Array.from({length:n-1},(_,i)=>[String(n-1-i),t('askRound').replace('{0}',n-1-i)]),['all',t('askRbAllRounds')]].map(([v,l])=>`<option value="${v}"${String(st.rnd)===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`):'';
  const splits=[...ASK_RB_SPLIT.map(([k,l])=>[k,t(l)]),...st.qs.filter(q=>q.kind==='choice'||q.kind==='quiz').map(q=>['q:'+q.id,_akrQn(q)])];
  const lb=(v,l)=>`<button type="button" class="btn-sm ${lay===v?'btn-primary':'btn-secondary'}" aria-pressed="${lay===v}" data-on-click="${_on('_akrSet','lay',v)}">${esc(t(l))}</button>`;
  const keep=m.querySelector('.modal-box'),sc=keep?keep.scrollTop:0;
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_akrBd',_EV,_EL)}">
    <div class="modal-box rpt-w640" role="dialog" aria-modal="true" aria-labelledby="dlgt-akr">
      <div class="modal-title" id="dlgt-akr">${esc(t('askRbTitle'))} · <bdi>${esc(_askT(st.page)||st.page.slug||'')}</bdi></div>
      ${_rbBar('ask',{get:()=>_akrOpts(),set:v=>{S._akrO=_akrNorm(v);_akrSave();_akrPaint();},print:()=>printAskReport(),reopen:()=>_akrPaint()})}
      ${rnd?`<div class="rpt-gridf8">${rnd}</div>`:''}
      <div class="rpt-lbl4">${esc(t('askRbLay'))}</div>
      <div class="rr-presets">${lb('a','askRbLayA')}${lb('p','askRbLayP')}</div>
      <div class="rpt-lbl4">${t('vrbStartFrom')}</div>
      <div class="rr-presets">${Object.keys(ASK_RB_SETS).map(k=>`<button type="button" data-akr-set="${k}" class="btn-sm ${o.set===k?'btn-primary':'btn-secondary'}" aria-pressed="${o.set===k?'true':'false'}" data-on-click="${_on('_akrUseSet',k)}">${esc(t(ASK_RB_SETKEYS[k]))}</button>`).join('')}</div>
      <div class="rpt-lbl4">${t('repOptCols')}</div>
      <div class="rpt-gridf2">${ASK_RB_COLS.filter(c=>c.L.includes(lay)).map(c=>row('cols',c.k,t(c.key))).join('')}</div>
      <div class="rpt-lbl4">${t('repOptSections')}</div>
      <div class="rpt-gridf2">${ASK_RB_SECS.filter(s=>s.k!=='board'||st.qs.some(q=>ASK_QUIZ.includes(q.kind))).map(s=>row('secs',s.k,t(s.key))).join('')}</div>
      <div class="rpt-lbl6">${t('repOptFilters')}</div>
      <div class="rpt-gridf8">${fl(defs.filter(x=>main.includes(x[0])))}</div>${_fAdv('akr',fl(adv)+date('fFrom',t('zvFrom'))+date('fTo',t('zvTo')),'rpt-gridf8',spec)}
      <div class="rpt-gridf8">
        ${fld(t('acrSortLabel'),sel('sort',ASK_RB_SORTS.filter(x=>x[2].includes(lay)).map(([v,k])=>[v,t(k)]),t('acrSortLabel'),0,1))}
        ${fld(t('vrbGroup'),sel('group',ASK_RB_GROUPS.filter(x=>x[2].includes(lay)).map(([v,k])=>[v,t(k)]),t('vrbGroup'),0,1))}
        ${o.secs.cross?fld(t('askRbSplit'),sel('split',splits,t('askRbSplit'),0,1)):''}
      </div>
      <div id="akr-count" class="rpt-count" role="status">${_akrCountTxt()}</div>
      <div class="rpt-acts">
        <button class="btn-primary rpt-w100" data-on-click="${_on('printAskReport')}">${ICON_PRINT} ${t('expPdf')}</button>
        <button class="btn-secondary rpt-w100" data-on-click="${_on('exportAskXlsx')}">${ICON_EXPORT} Excel</button>
        <div class="rpt-pair">
          <button class="btn-secondary rpt-flex1" data-on-click="${_on('_akrReset')}">${t('repOptReset')}</button>
          <button class="btn-secondary rpt-flex1" data-on-click="${_on('_akrClose')}">${t('closeBtn')}</button>
        </div>
      </div>
    </div>
  </div>`;
  const nb=m.querySelector('.modal-box');if(nb&&sc)nb.scrollTop=sc;
}
function renderAsk(){
  const el=document.getElementById('tab-ask');if(!el)return;
  const A=_ask();
  if(!A.reg){
    A.reg=1;_draftReg('ask','ask',_askDirty,()=>{A.cur=null;}); // leaving the section with an unsaved draft asks first
    // an address that names a page (/ask?ask=12.answers, see _askAddr): opened once the list has come
    const m=/^(\d{1,15})(?:\.(answers|results|stats))?$/.exec(new URLSearchParams(location.search).get('ask')||'');if(m)A.want=[m[1],m[2]||'setup'];
  }
  _askCount(); // the rail's number, at most once a minute
  if(!A.cur)_askLoad();
  if(A.want&&A.pages&&!A.cur){const w=A.want;A.want=null;if(A.pages.some(p=>String(p.id)===w[0])){_askOpen(w[0],w[1]);return;}}
  if(!_askQ())_askQDraw();
  const fk=_askFocusKey(el); // a paint that follows a choice, or a read, leaves the keyboard where it was
  el.innerHTML=A.cur?_askPageHtml():_askListHtml();
  _askFocusBack(el,fk);_askPinFit(el);
  _askQrPaint();_askTick();_askClock();_askAddr();
}
