// Instagram followers, staff only (the owner, 2026-10-03; migration 20261003220000). A count sits
// beside the rider's Instagram link in Community > Accounts; tapping it opens a small dialog to
// check it now or type it. The number is counted by functions/api/ig-followers.js (Instagram's
// Business Discovery, which answers for Business and Creator accounts only; dormant until the Meta
// keys are set) or typed by a staffer for a personal account. A row counted for an older handle is
// not shown. Loaded with the badges when Accounts opens (at most every five minutes); a database
// without the table leaves S.igRows unset and nothing is drawn. A read that failed otherwise is
// S._igErr, said in the dialog and tried again after BDG_RETRY_MS, as the badges (2026-10-05).
async function _igLoad(force){
  if(!sb||S._igBusy||(!force&&S._igAt&&Date.now()-S._igAt<(S._igErr?BDG_RETRY_MS:_rrTtl())))return;
  const was=_igSig();
  await _igFetch(); // the read itself is shared with the report builders
  if(S.view==='staff'&&(_pplOn('accounts')||_pplOn('applications')||_pplOn('learning'))&&_igSig()!==was)renderCommunity();
  if(S._igDlg)_igDlgPaint();
  _igNudge();
}
function _igSig(){return S.igRows?[...S.igRows.values()].map(x=>[x.customer_id,x.handle,x.followers,x.status].join()).join('|'):'';}
// Keeps the numbers fresh without a cron: at most every three hours a staff device asks the server
// to count the accounts that are due (it counts up to 22, inside Cloudflare's subrequest limit, and refuses a second pass within 20 minutes).
async function _igNudge(){
  if(!S.igRows||S._igOff)return;
  try{const at=+localStorage.getItem('cq_ig_nudge')||0;if(Date.now()-at<108e5)return;localStorage.setItem('cq_ig_nudge',String(Date.now()));}catch(e){return;}
  const r=await _igCall({stale:true});
  if(r&&r.checked)_igLoad(true);
}
async function _igCall(body){
  try{
    const{data:sess}=await sb.auth.getSession();
    const tok=sess&&sess.session&&sess.session.access_token;if(!tok)return null;
    const res=await fetch('/api/ig-followers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({staffToken:tok,...body})});
    const j=await res.json().catch(()=>null);
    if(j&&j.skipped)S._igOff=true;
    return j;
  }catch(e){return null;}
}
function _igHandle(c){const v=c&&c.socials&&typeof c.socials==='object'?c.socials:null;const h=String((v&&v.instagram)||'').trim().replace(/^@+/,'');return /^[A-Za-z0-9._]{1,30}$/.test(h)?h:'';}
// The row for the account's CURRENT handle, else null.
function _igRow(c){const h=_igHandle(c),r=h&&S.igRows&&S.igRows.get(c.id);return r&&r.handle===h?r:null;}
function _igFmt(n,compact){try{return _fmtN(Number(n),compact?{notation:'compact',maximumFractionDigits:1}:{});}catch(e){return String(n);}}
// The chip wears the account's place against the community's average (the owner, 2026-10-09: "green and greener
// when their followers is above the community members average and red and redder when its below"): see _igTone.
function _igChipHtml(c){
  if(!S.igRows||!_igHandle(c))return'';
  const r=_igRow(c),n=r&&r.followers!=null?r.followers:null;
  const lbl=n!=null?_tnk('igFollowers',_igFmt(n,true)).replace('{0}',_igFmt(n,true)):t('igAsk');
  const av=n!=null?_igAvg():null,tone=av?_igTone(n,av.avg):null,vs=tone?_igVsTxt(tone,av.avg):'';
  return`<button type="button" class="soc-link ig-chip${n!=null?'':' ig-none'}${tone?' ig-tone':''}"${tone?` data-cssv="${_cssv({'--igh':String(tone.hue),'--iga':String(tone.alpha)})}" title="${esc(vs)}"`:''} data-on-click="${_on("_igOpen",c.id)}" aria-label="${esc(t('igTitle'))} · ${esc(c.name||'')}${n!=null?' · '+esc(lbl):''}${vs?' · '+esc(vs):''}">${tone?_igArrow(tone):_artIcon('people',12)}<span${n!=null?` data-short="${esc(_igFmt(n,true))}"`:''}>${esc(lbl)}</span></button>`;
}
// The community's average: the followers of every member (a live Community tag) whose count is on file, over how
// many members have one - a member not counted yet does not pull it down (the owner's pick, 2026-10-09). null
// while nobody is counted. Kept until the counts, the tags or the accounts change (S._igV moves on a save).
let _igAvgKey=null,_igAvgVal=null;
function _igAvg(){
  if(!S.igRows)return null;
  const key=[S.igRows,S._igV||0,S.customerTags,S.customers];
  if(_igAvgKey&&key.every((x,i)=>x===_igAvgKey[i]))return _igAvgVal;
  const ids=new Set((S.customerTags||[]).filter(ct=>ct.tag_id===TAG_COMMUNITY&&_tagActive(ct)).map(ct=>ct.customer_id));
  const tot=_igTotal([...ids]);
  _igAvgKey=key;_igAvgVal=tot.counted?{avg:tot.sum/tot.counted,counted:tot.counted,members:ids.size,sum:tot.sum}:null;
  return _igAvgVal;
}
function _igIsMember(cid){return(S.customerTags||[]).some(ct=>ct.customer_id===cid&&ct.tag_id===TAG_COMMUNITY&&_tagActive(ct));}
// Where a count sits against the average, as a ratio: the average itself is yellow, half of it or less full red,
// double or more full green, smooth between on a log scale (so one 50k account does not wash everyone else out).
// hue 0 red -> 50 yellow -> 135 green; the tint deepens with the distance.
function _igTone(n,avg){
  if(n==null||!(avg>0))return null;
  const r=Math.max(Number(n)||0,0)/avg,x=Math.max(-1,Math.min(1,Math.log2(Math.max(r,1e-6))));
  return{x,r,hue:Math.round(x<0?50+x*50:50+x*85),alpha:Math.round((0.14+0.2*Math.abs(x))*100)/100};
}
function _igVsTxt(tone,avg){
  const p=Math.round(Math.abs(tone.r-1)*100),a=_igFmt(Math.round(avg));
  return p===0?t('igVsAt').replace('{0}',a):t(tone.r>1?'igVsAbove':'igVsBelow').replace('{0}',String(p)).replace('{1}',a);
}
// A small triangle, up above the average and down below it, so the colour is never the only sign.
function _igArrow(tone){return`<svg class="ig-arw" aria-hidden="true" width="9" height="9" viewBox="0 0 10 10" fill="currentColor"><path d="${tone.r>=1?'M5 1.5 9 8.5H1z':'M5 8.5 1 1.5h8z'}"/></svg>`;}
function _igOpen(cid){S._igDlg={cid,typed:'',msg:'',busy:false};_igLoad(!!S._igErr);_igDlgPaint(true);} // as _bdgOpen: Loading first, a retry after a failed read
function _igClose(){S._igDlg=null;closeConfirm();}
function _igBackdrop(event,el){if(event.target===el)_igClose();}
function _igTyped(event,el){if(S._igDlg)S._igDlg.typed=el.value;}
function _igDlgPaint(open){
  const d=S._igDlg,m=document.getElementById('confirm-modal');if(!d||!m)return;
  if(!open&&!m.querySelector('.ig-dlg')){S._igDlg=null;return;}
  const c=_custById(d.cid)||{},h=_igHandle(c),r=_igRow(c);
  const day=x=>x?shortDate(fmtDate(new Date(x))):'';
  let now;
  if(!S.igRows)now=`<div class="am-meta">${t(S._igBusy?'loadingLabel':S._igErr?'errConnection':'igNoDb')}</div>`;
  else{
    const n=r&&r.followers!=null?`<div class="ig-num">${esc(_tnk('igFollowers',_igFmt(r.followers)).replace('{0}',_igFmt(r.followers)))}</div><div class="am-meta">${esc(r.source==='auto'?t('igByAuto').replace('{0}',day(r.counted_at)):t('igByStaff').replace('{0}',r.updated_by||'—').replace('{1}',day(r.counted_at)))}</div>`:`<div class="am-meta">${t('igNone')}</div>`;
    const why=r&&r.status==='unavailable'?t('igUnavail'):r&&r.status==='error'?t('igErr'):'';
    now=n+(why?`<div class="am-meta ig-why">${esc(why)}</div>`:'');
  }
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_igBackdrop",_EV,_EL)}"><div class="confirm-box ig-dlg" role="dialog" aria-modal="true" aria-label="${esc(t('igTitle'))} · ${esc(c.name||'')}">
    <div class="bdg-head"><div class="bdg-title">${t('igTitle')} · ${esc(c.name||'')}</div><button type="button" class="bdg-x x-close" data-on-click="${_on("_igClose")}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    ${h?`<div class="soc-links">${_socLinkHtml('instagram','socInstagram',h)}</div>`:''}
    <div class="ig-now">${now}</div>
    ${d.msg||(S._igOff&&S.igRows)?`<div class="am-meta ig-why" role="status">${esc(d.msg||t('igOff'))}</div>`:''}
    ${S.igRows&&h?`<div class="form-group ig-typef"><label for="ig-typed">${t('igTypeLabel')}</label><input id="ig-typed" type="text" inputmode="numeric" dir="ltr" maxlength="14" placeholder="12400" value="${esc(d.typed)}" data-on-input="${_on("_igTyped",_EV,_EL)}"></div>`:''}
    <div class="bdg-foot">
      ${r?`<button type="button" class="btn-secondary" data-on-click="${_on("_igClear")}">${t('igClear')}</button>`:''}
      ${S.igRows&&h&&!S._igOff?`<button type="button" class="btn-secondary" data-on-click="${_on("_igCheck")}"${d.busy?' disabled':''}>${t(d.busy?'igChecking':'igCheck')}</button>`:''}
      ${S.igRows&&h?`<button type="button" class="btn-primary" data-on-click="${_on("_igSave")}">${t('saveBtn')}</button>`:''}
    </div>
  </div></div>`;
}
// "12,400", "12.4k", "1.2m", Arabic-Indic digits too.
function _igParse(v){
  let s=_asciiDigits(v||'').replace(/[\s٬]/g,'').replace('٫','.');
  // es/pt/fr write 12400 as "12.400" (as _igFmt shows it there), which read as 12, and "12,4k" lost its comma and read as 124k (bug hunt 2026-10-28)
  if(/^\d{1,3}([.,]\d{3})+$/.test(s))s=s.replace(/[.,]/g,'');else if(/^\d+,\d+[kKmM]$/.test(s))s=s.replace(',','.');else s=s.replace(/,/g,'');
  const m=s.match(/^(\d+(?:\.\d+)?)([kKmM])?$/);if(!m)return null;
  const n=Math.round(parseFloat(m[1])*(m[2]?(/k/i.test(m[2])?1e3:1e6):1));
  return n>=0&&n<=2e9?n:null;
}
async function _igSave(){
  const d=S._igDlg;if(!d||d.busy)return;
  const c=_custById(d.cid)||{},h=_igHandle(c),n=_igParse(d.typed);
  if(!h)return;
  if(n==null){toast(t('igTypeBad'),'warning');return;}
  const prev=S.igRows&&S.igRows.get(d.cid);
  const row={customer_id:d.cid,handle:h,followers:n,source:'staff',counted_at:new Date().toISOString(),status:prev&&prev.handle===h?prev.status:'ok',tried_at:prev&&prev.handle===h?prev.tried_at:null,updated_by:(_opName()||'Staff').slice(0,60)};
  d.busy=true;
  const bad=await _wr(sb.from('customer_ig_followers').upsert(row,{onConflict:'customer_id'}),'save instagram followers');
  d.busy=false;
  if(bad){_igDlgPaint();return;}
  S.igRows.set(d.cid,row);d.typed='';d.msg='';
  const msg=_lgw(()=>`${t('igSaved')}: ${c.name||''}`);toast(msg);logAction(msg);
  _igAfter(d.cid);
}
async function _igClear(){
  const d=S._igDlg;if(!d||d.busy)return;
  const c=_custById(d.cid)||{};
  if(await _wr(sb.from('customer_ig_followers').delete().eq('customer_id',d.cid),'clear instagram followers'))return;
  S.igRows&&S.igRows.delete(d.cid);d.msg='';
  logAction(_lgw(()=>`${t('igClear')}: ${c.name||''}`));
  _igAfter(d.cid);
}
async function _igCheck(){
  const d=S._igDlg;if(!d||d.busy)return;
  d.busy=true;d.msg='';_igDlgPaint();
  const j=await _igCall({customerIds:[d.cid]});
  d.busy=false;
  // The counts that came back are kept even when the dialog was closed meanwhile (they were dropped).
  (j&&Array.isArray(j.results)?j.results:[]).forEach(x=>{if(x&&x.customer_id&&!x.error&&S.igRows)S.igRows.set(x.customer_id,x);});
  if(S._igDlg!==d){_igAfter(d.cid);return;}
  if(!j)d.msg=t('errConnection');
  else if(j.skipped)d.msg=t('igOff');
  else if(j.stopped==='rate')d.msg=t('igRate');
  else if(j.stopped==='token')d.msg=t('igToken');
  else if(j.error)d.msg=t('errConnection');
  _igAfter(d.cid);
}
// After a change: the dialog and the rider's row.
// A member's count moves the community's average, so every chip's colour may change: the whole list is drawn
// again. Anyone else's changes their own row (the applications' cards are drawn again either way).
function _igAfter(cid){
  S._igV=(S._igV||0)+1;
  if(S._igDlg)_igDlgPaint();
  if(S.view!=='staff'||!_pplOpen())return;
  if(_pplOn('accounts')&&!_igIsMember(cid)&&_amRepaintRow(cid))return;
  renderCommunity();
}
// Customers and Community are two sections (the owner, 2026-10-07: "make a separate customer management/dashboard page
// and a separate community management dashboard page"; "i want the community management to include a tag management
// page, customer info and flagging management page, badges and giving them to customers page, applications management").
// People (2026-11-06; Customers and Community were two sections from 2026-10-07): an overview, every account
// (everyone, members or the rest: the Member filter), applications, the correction requests, tags, badges,
// titles, activities, birthdays, wallets, the activity log (from History) and, for admins, duplicates. The
// leaderboard and statistics are Analytics views. One section, id 'community' (old /customers and /community
// addresses open here); renderCommunity stays the name every write repaints with.
function _pplOpen(){return S.staffTab==='community';}
function _pplSub(){return S.communityTab||'overview';}
function _pplOn(k){return _pplOpen()&&_pplSub()===k;}
function _amScope(){return S.amMember==='yes'?'members':S.amMember==='no'?'non':'all';} // Accounts and Flagged: everyone, members or the rest
function renderCommunity(){
  _ahRefresh(); // an open account window follows every People write (wallet, tags, badges, community: PP03)
  _tgSideOff();
  if(S.staffTab==='analytics'){if(S.anView==='leaderboard'||S.anView==='community')renderAnalytics();return;} // its view repaints there (_anBoardPaint)
  _renderPeople();
}
function renderCustomers(){_renderPeople();}
// From an overview figure: the view (and the requests' filter). 'members' is Accounts with members only;
// the first argument is the section's name from before People, kept so old callers read the same.
function _pplGo(sec,sub,ff){
  if(ff)S._flagFilter=ff;
  if(sub==='members'){sub='accounts';S.amMember='yes';}else if(sub==='accounts')S.amMember='';
  S.communityTab=sub;if(sub==='applications'||sub==='learning'||sub==='volapps')S._appsKind=sub;
  if(S.staffTab!=='community')setStaffTab('community');else renderCommunity();
}
// the Filter panel's picks and the search go too, so the list matches the figure, counted over every customer (bug hunt 2026-10-28)
function _amGo(k){AM_FKEYS.forEach(f=>{S[f]='';});S.amSearch='';S.amTagFilter='';S.amMissing=S.amFixing=S.amSuspect=S.amDelReq=false;S[k]=true;S.amShow=AM_PAGE;_pplGo('community','accounts');}
// Everyone / Members / Not members, above Accounts and Flagged. It is the Member filter, so saved views keep it.
function _pplScope(v){S.amMember=v;S.amShow=AM_PAGE;renderCommunity();}
function _pplScopeBar(){
  const v=S.amMember||'',b=(k,l)=>`<button type="button" class="toggle-btn${v===k?' active':''}" aria-pressed="${v===k?'true':'false'}" data-on-click="${_on("_pplScope",k)}">${esc(l)}</button>`;
  return`<div class="ppl-scope seg-switch" role="group" aria-label="${esc(t('pplScope'))}">${b('',t('pplEveryone'))}${b('yes',t('commTabMembers'))}${b('no',t('pplNonMembers'))}</div>`;
}
// Find anyone from any of People's views (name, phone, email, WhatsApp, Instagram); a pick opens the account.
function _pplFindRes(){return _n6qFindRes();} // keys, richer hits and booking numbers (PP12)
// Typing draws the hits once it pauses (120 ms); clearing the box empties them at once.
function _pplFind(v){S._pplQ=String(v||'');const go=()=>{const r=document.getElementById('ppl-res');if(r)r.innerHTML=_pplFindRes();};if(!S._pplQ.trim())go();else _debRender('pplq',go,120);}
function _pplPick(id){S._pplQ='';const i=document.getElementById('ppl-q');if(i)i.value='';_pplFind('');openAccountHistory(id);}
