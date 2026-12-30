// A give never writes over another staffer's (2026-10-05): the rows go in with ignoreDuplicates and the
// database answers only the ones that went in. Those alone are merged here and taken back by the Undo; a
// badge another desk gave meanwhile keeps its note and its giver (a single give used to overwrite both,
// and its Undo then deleted the other desk's badge). An answer with no rows to compare keeps them all.
function _bdgWentIn(rows,r){const got=r&&Array.isArray(r.data)?new Set(r.data.map(_bdgKey)):null;return got?rows.filter(x=>got.has(_bdgKey(x))):rows;}
// Giving a ladder level gives every level under it with it (the owner, 2026-11-06: "giving a higher level badge
// of a series gives the lower badges with it automatically"): each lower level the rider was not given yet goes
// in as a row of its own, same note, giver and ride, and stays when the higher one is taken back. The Undo of
// the give takes them all back.
function _bdgWithLower(rows){const got=new Set((S.custBadges||[]).map(_bdgKey)),out=[];
  rows.forEach(r=>{out.push(r);got.add(_bdgKey(r));const b=_bdgById(r.badge_id),l=b&&b.system&&BDG_LADDER_OF.get(b.slug);if(!l)return;
    l[0].slice(0,l[1]).forEach(s=>{const x=(S.badges||[]).find(y=>y.system&&y.slug===s&&!y.retired);if(!x)return;const n={...r,badge_id:x.id};if(!got.has(_bdgKey(n))){got.add(_bdgKey(n));out.push(n);}});});
  return out;}
async function _bdgUngive(rows,ctx){const by=new Map();rows.forEach(x=>{if(!by.has(x.badge_id))by.set(x.badge_id,[]);by.get(x.badge_id).push(x.customer_id);});
  for(const[bid,ids]of by)for(let i=0;i<ids.length;i+=200){const x=await sb.from('customer_badges').delete().eq('badge_id',bid).in('customer_id',ids.slice(i,i+200));if(_writeErr(x,ctx))return false;}
  return true;}
// The ride badges this account has earned already, from the bookings this device holds, and Race
// Ready from the account's own profile (it read as never earned here before 2026-10-02).
function _bdgRideOn(cid){const all=getQueue().filter(e=>e.customerId===cid);return new Set(_mrBadges(all,all.filter(_bdgRode),(S.badges||[]).filter(b=>b.rule&&!b.retired),_bdgStaffRow(_custById(cid))).filter(r=>r.on).map(r=>r.s));}
// Every slug the account holds - given, earned by riding, and each level under a ladder level it holds
// (_bdgClimb). ride: _bdgRideOn's answer, when the caller has it.
function _bdgHasSlugs(cid,ride){const o=new Set(ride||_bdgRideOn(cid));_bdgHeld(cid).forEach(x=>{const b=_bdgById(x.badge_id);if(b&&b.system)o.add(b.slug);});return _bdgClimb(o);}
// The slug of a ladder's level above b that the account holds, the highest: the one b comes with.
function _bdgAbove(b,has){const l=b&&b.system&&BDG_LADDER_OF.get(b.slug);if(!l)return null;for(let i=l[0].length-1;i>l[1];i--)if(has.has(l[0][i]))return l[0][i];return null;}
// A staff device never holds a rider's photo (CUST_REF_COLS and staff_sync leave the column out on
// purpose), and Race Ready counts it, so here it was never earned by anyone (2026-10-05). On a staff
// row the photo is unknown and counted as there; the rider's own page, which has it, is unchanged.
function _bdgStaffRow(c){return c&&c.photo===undefined?{...c,photo:true}:c;}
// A dated badge's windows in a line: "12-01 – 02-29, 2027-02-08 – 2027-03-09 · Rides needed 6".
function _bdgRuleLine(r){return r&&Array.isArray(r.windows)?r.windows.map(w=>w.from+' – '+w.to).join(', ')+' · '+t('bdgRuleRides')+' '+r.rides:'';}
function _bdgLine(x){return t('bdgGivenLine').replace('{0}',_bdgDay(x.awarded_at)).replace('{1}',x.awarded_by||'—');}
// After a change: the open dialog, the rider's row in Accounts, the Badges tab.
function _bdgAfter(cid){if(S._bdgDlg)_bdgDlgPaint();_bdgStrips();_bdrRepaint();if(S.view!=='staff'||!_pplOpen())return;if(_pplOn('badges')||_pplOn('overview')||_pplOn('summary'))renderCommunity();else if(cid&&!_amRepaintRow(cid))renderCommunity();}
// A take-back or a delete asks once more on the same button: the second tap does it.
function _bdgArm(k){if(S._bdgSure===k)return true;S._bdgSure=k;return false;}
function _bdgTakeBtn(cid,bid){const on=S._bdgSure===cid+'|'+bid;return`<button type="button" class="btn-sm ${on?'btn-red':'btn-secondary'}" data-on-click="${_on("_bdgTake",cid,bid)}">${t(on?'bdgTakeSure':'bdgTake')}</button>`;}

// One account's badges in its history window and its editor (the owner, 2026-10-09: "i want to be able to see
// the badges each account has from the account info and/or edit"): what it holds, given or earned by riding, each
// medal with its name; a tap opens the badges dialog, where staff give or take one. Painted again in place
// (_bdgStrips) when the badges load or change, so a half-typed edit is never redrawn. The two windows are the desk's
// core and only hold the empty section (_bdgSecHtml); _bdgStrips, a stand-in into the Community part, fills it.
function _bdgStripHtml(cid){
  if(!_bdgOk())return`<div class="am-meta">${t(S._bdgBusy||!S._bdgAt?'loadingLabel':S._bdgErr?'errConnection':'bdgNoDb')}</div>`;
  const held=new Set(_bdgHeld(cid).map(x=>x.badge_id)),ride=_bdgRideOn(cid),has=_bdgHasSlugs(cid,ride);
  // A ladder shows once, at its top level held, with how many of its levels that is.
  const list=_bdgSorted().filter(b=>(held.has(b.id)||(b.auto&&ride.has(b.slug))||(b.system&&has.has(b.slug)))&&!_bdgAbove(b,has));
  const lv=b=>{const l=b.system&&BDG_LADDER_OF.get(b.slug);return l?` · ${esc(t('bdLevelOf').replace('{0}',l[1]+1).replace('{1}',l[0].length))}`:'';};
  return`<div class="bdg-strip">${list.map(b=>`<button type="button" class="bdg-chip" title="${esc(_bdgDesc(b))}" data-on-click="${_on("_bdgOpen",cid)}">${_bdgMedal(b.icon,_bdgCol(b))}<span>${esc(_bdgName(b))}${lv(b)}</span></button>`).join('')||`<span class="am-meta">${t('bdgNone')}</span>`}<button type="button" class="btn-sm btn-secondary bdg-strip-btn" data-on-click="${_on("_bdgOpen",cid)}">${_artIcon('medal',13)} ${t('bdgGiveTitle')}</button></div>`;
}
function _bdgStrips(){const hs=document.querySelectorAll('.bdg-strip-host');if(!hs.length)return;_bdgLoad();hs.forEach(h=>{h.innerHTML=_bdgStripHtml(h.dataset.cid);});}
// One rider's badges: what they hold (given, with who gave it and the note; or earned by riding) and
// the ones left to give, each with an optional note the rider reads beside it.
function _bdgOpen(cid){S._bdgDlg={cid,pick:[],note:''};S._bdgSure=null;_bdgLoad(!!S._bdgErr);_bdgDlgPaint(true);} // the read first, so the dialog opens on Loading; after a failed read, opening it is a retry
function _bdgDlgClose(){S._bdgDlg=null;S._bdgSure=null;closeConfirm();}
// Several badges may be picked and given together (the user, 2026-11-27: "allow to give multiple badges
// and select them at the same time"): a tap adds a badge to the pick, a second tap takes it out.
// A search over the badges to give (ui30): it hides the ones whose name does not match, the caret staying where it is.
function _bdgFind(v){const d=S._bdgDlg;if(!d)return;d.q=String(v||'');const q=d.q.trim().toLowerCase();let n=0;
  document.querySelectorAll('.bdg-dlg .bdg-pickw').forEach(w=>{const on=!q||_sxHit(w.dataset.n,q);w.hidden=!on;if(on)n++;const i=w.nextElementSibling;if(i&&i.classList.contains('bdg-info'))i.hidden=!on;});
  const e=document.getElementById('bdg-q-none');if(e)e.hidden=!!n;}
function _bdgPick(id){const d=S._bdgDlg;if(!d)return;const p=d.pick||(d.pick=[]),i=p.indexOf(id);if(i<0)p.push(id);else p.splice(i,1);_bdgDlgPaint();}
// Each badge's "i" (the owner, 2026-09-29), as beside a bike type: it opens, under the badge, what it
// means, how it is earned and a dated badge's windows; a second tap closes it.
function _bdgInfoTog(id){const d=S._bdgDlg;if(!d)return;d.info=d.info===id?null:id;_bdgDlgPaint();}
function _bdgInfoBtn(b){const on=!!S._bdgDlg&&S._bdgDlg.info===b.id;return`<button type="button" class="type-info-btn bdg-i${on?' on':''}" aria-expanded="${on}" aria-label="${esc(t('bdgInfoAria').replace('{0}',_bdgName(b)))}" data-on-click="${_on("_bdgInfoTog",b.id)}">${_artIcon('info',15)}</button>`;}
function _bdgInfoPanel(b){
  if(!S._bdgDlg||S._bdgDlg.info!==b.id)return'';const ab=_bdgAbout(b),how=_bdgDesc(b);
  return`<div class="bdg-info">${ab?`<div class="bdg-info-about">${esc(ab)}</div>`:''}${how?`<div class="bdg-info-how"><span>${t('bdHowTo')}</span>${esc(how)}</div>`:''}${b.rule?`<div class="am-meta">${esc(t('bdgSeasonal'))}: ${esc(_bdgRuleLine(b.rule))}</div>`:''}</div>`;
}
// Handlers of the markup below.
function _on__bdgDlg_1(event,el){if(event.target===el)_bdgDlgClose();}
function _on__bdgDlg_2(event,el){if(S._bdgDlg)S._bdgDlg.note=el.value;}
// open: the first paint. Any later one repaints only while the dialog is still up, so a load or an
// undo landing after Escape closed it does not bring it back.
function _bdgDlgPaint(open){
  _ahRefresh(); // the account window's badges follow a give or a take (PP03)
  const d=S._bdgDlg,m=document.getElementById('confirm-modal');if(!d||!m)return;
  const qa=document.activeElement,qf=qa&&qa.id==='bdg-q'?qa.selectionStart:null; // the search keeps its caret through a pick
  if(!open&&!m.querySelector('.bdg-dlg')){S._bdgDlg=null;return;}
  const c=_custById(d.cid)||{},held=_bdgHeld(d.cid),has=new Set(held.map(x=>x.badge_id)),ride=_bdgRideOn(d.cid),all=_bdgHasSlugs(d.cid,ride);
  const item=(b,meta,end)=>`<div class="bdg-item">${_bdgMedal(b.icon,_bdgCol(b))}<div class="bdg-txt"><b>${esc(_bdgName(b))}</b>${meta}</div>${end||''}</div>`;
  const rows=held.map(x=>{const b=_bdgById(x.badge_id);return b?item(b,`<span class="am-meta">${esc(_bdgLine(x))}</span>${x.note?`<span class="bdg-note"><bdi>${esc(x.note)}</bdi></span>`:''}`,_bdgInfoBtn(b)+_bdgTakeBtn(d.cid,b.id))+_bdgInfoPanel(b):'';}).join('')
    +_bdgSorted().filter(b=>b.auto&&!has.has(b.id)&&ride.has(b.slug)).map(b=>item(b,`<span class="am-meta">${t('bdgByRiding')}</span>`,_bdgInfoBtn(b))+_bdgInfoPanel(b)).join('')
    // the levels under a ladder level held, not given nor ridden themselves: they come with it
    +_bdgSorted().filter(b=>b.system&&!has.has(b.id)&&!ride.has(b.slug)&&all.has(b.slug)).map(b=>item(b,`<span class="am-meta">${t('bdgViaLevel')}</span>`,_bdgInfoBtn(b))+_bdgInfoPanel(b)).join('');
  // A badge with an earning rule comes from riding (the owner, 2026-10-02: "dont let staff give them
  // manually"); an admin may give any (_bdgCanGive). One already earned by riding is not offered again.
  const give=_bdgSorted().filter(b=>_bdgCanGive(b)&&!has.has(b.id)&&!(b.auto&&ride.has(b.slug))&&!(b.system&&all.has(b.slug)));
  const gIds=new Set(give.map(b=>b.id));d.pick=(d.pick||[]).filter(id=>gIds.has(id)); // one given meanwhile drops out of the pick
  const pk=d.pick,one=pk.length===1?_bdgById(pk[0]):null;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__bdgDlg_1",_EV,_EL)}"><div class="confirm-box bdg-dlg" role="dialog" aria-modal="true" aria-label="${esc(t('mrBadgesTitle'))} · ${esc(c.name||'')}">
    <div class="bdg-head"><div class="bdg-title">${t('mrBadgesTitle')} · ${esc(c.name||'')}</div><button type="button" class="bdg-x x-close" data-on-click="${_on("_bdgDlgClose")}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    ${!_bdgOk()?_bdgStateHtml():`
    <div class="bdg-list">${rows||_emptyState(t('bdgNone'),{icon:'star'})}</div>
    <h2 class="form-title bdg-sec">${t('bdgGiveTitle')}</h2>
    ${give.length>1?`<div class="search-wrap bdg-qw">${_artIcon('search',13)}<input type="search" id="bdg-q" class="search-input bdg-q" autocomplete="off" value="${esc(d.q||'')}" placeholder="${esc(t('bdgFind'))}" aria-label="${esc(t('bdgFind'))}" data-on-input="${_on("_bdgFind",_P("value"))}"></div><div id="bdg-q-none" class="am-meta" hidden>${esc(t('bdgFindNone'))}</div>`:''}
    ${give.length?`<div class="bdg-grid">${give.map(b=>`<div class="bdg-pickw" data-n="${esc(_bdgName(b).toLowerCase())}"${d.q&&!_sxHit(_bdgName(b),d.q)?' hidden':''}><button type="button" class="bdg-pick${pk.includes(b.id)?' on':''}" aria-pressed="${pk.includes(b.id)}" title="${esc(_bdgDesc(b))}" data-on-click="${_on("_bdgPick",b.id)}">${_bdgMedal(b.icon,_bdgCol(b))}<span>${esc(_bdgName(b))}</span></button>${_bdgInfoBtn(b)}</div>${_bdgInfoPanel(b)}`).join('')}</div>`:`<div class="am-meta">${t('bdgAllHeld')}</div>`}
    ${pk.length?`${one?`<div class="bdg-desc am-meta">${esc(_bdgDesc(one))}</div>`:''}<div class="form-group bdg-notef"><label for="bdg-note">${t('bdgNoteLabel')} <span class="label-hint">(${t('optionalLabel')})</span></label><input id="bdg-note" type="text" maxlength="140" value="${esc(d.note)}" placeholder="${esc(t('bdgNotePh'))}" data-on-input="${_on("_on__bdgDlg_2",_EV,_EL)}"></div>`:''}`}
    <div class="bdg-foot"><button type="button" class="btn-secondary" data-on-click="${_on("_bdgDlgClose")}">${t('closeBtn')}</button>${pk.length?`<button type="button" class="btn-primary" data-on-click="${_on("_bdgGive")}">${t(pk.length>1?'bdgGiveMany':'bdgGiveBtn')}</button>`:''}</div>
  </div></div>`;
  if(qf!=null){const q=document.getElementById('bdg-q');if(q){q.focus();try{q.setSelectionRange(qf,qf);}catch(_){}}}
}
async function _bdgGive(){
  const d=S._bdgDlg;if(!d||!d.pick||!d.pick.length||d.busy)return;
  const bs=d.pick.map(_bdgById).filter(b=>b&&_bdgCanGive(b)),c=_custById(d.cid)||{};if(!bs.length)return;
  const note=String(d.note||'').trim().slice(0,140)||null,by=(_opName()||'Staff').slice(0,60),at=new Date().toISOString();
  const mine=bs.map(b=>({customer_id:d.cid,badge_id:b.id,note,awarded_by:by,awarded_at:at}));
  const rows=_bdgWithLower(mine);
  d.busy=true;
  const r=await sb.from('customer_badges').upsert(rows,{onConflict:'customer_id,badge_id',ignoreDuplicates:true}).select('customer_id,badge_id');
  d.busy=false;
  if(_writeErr(r,'give badge'))return;
  d.pick=[];d.note='';
  const went=_bdgWentIn(rows,r);_bdgMerge(went);
  const gave=mine.filter(x=>went.includes(x));
  if(gave.length<mine.length)_bdgLoad(true); // some given meanwhile from another desk: theirs stand, read them
  if(!gave.length){_bdgAfter(d.cid);return;}
  const names=gave.map(x=>_bdgName(_bdgById(x.badge_id))).join(', ');
  const msg=_lgw(()=>t(gave.length>1?'bdgGivenMany':'bdgGiven').replace('{0}',names).replace('{1}',c.name||''));
  toast(msg);
  pushUndo(msg,async()=>{if(!await _bdgUngive(went,'undo badge'))return false;_bdgDrop(went);_bdgAfter(d.cid);});
  _bdgAfter(d.cid);
}
async function _bdgTake(cid,bid){
  const old=(S.custBadges||[]).find(x=>x.customer_id===cid&&x.badge_id===bid),b=_bdgById(bid),c=_custById(cid)||{};
  if(!old||!b)return;
  if(!_bdgArm(cid+'|'+bid)){_bdgAfter(cid);return;}
  S._bdgSure=null;
  const r=await sb.from('customer_badges').delete().eq('customer_id',cid).eq('badge_id',bid);
  if(_writeErr(r,'take badge back')){_bdgAfter(cid);return;}
  _bdgDrop([old]);
  const msg=_lgw(()=>t('bdgTaken').replace('{0}',_bdgName(b)).replace('{1}',c.name||''));
  toast(msg);
  pushUndo(msg,async()=>{const x=await sb.from('customer_badges').upsert(old,{onConflict:'customer_id,badge_id'});if(_writeErr(x,'undo badge'))return false;_bdgMerge([old]);_bdgAfter(cid);});
  _bdgAfter(cid);
}

// The badges earned by riding are worked out from the bookings and never stored (customer_badges holds only
// the ones staff give), so this page counted none of them: Carbon Club read 0 holders with 16 riders who
// had ridden carbon (the owner, 2026-10-02: "road carbon badge isnt awarded to anyone"), First Lap and the
// rest the same. Their holders are read off the bookings this device holds, as each rider's own page reads
// them (_mrBadges), once per change of what they are worked out from. {slug: Set of account ids}.
// That is more than the bookings (2026-10-05): the dated badges of the catalogue, the accounts (Race Ready
// reads the profile), badge_weeks (Perfect Week and Month), the sessions (a ride's kind, free or not) and
// the day. Keyed on the bookings alone, a catalogue or the weeks arriving after the first paint left every
// count as it was until the next booking.
let _bdgAutoKey=null,_bdgAutoMap=null;
function _bdgAutoHolders(){
  const q=getQueue(),seasons=(S.badges||[]).filter(b=>b.rule&&!b.retired);
  const key=[q,q.length,S.badges,seasons.map(b=>b.id).join(),S.customers,S._bdgWeeks,S.sessions,todayStr()]; // the ids too: a retire changes a badge in place
  if(_bdgAutoMap&&_bdgAutoKey&&key.every((v,i)=>v===_bdgAutoKey[i]))return _bdgAutoMap;
  const by=new Map();q.forEach(e=>{if(!e.customerId)return;let a=by.get(e.customerId);if(!a)by.set(e.customerId,a=[]);a.push(e);});
  const out=new Map();
  by.forEach((all,cid)=>{const c=_custById(cid);if(!c)return;
    _mrBadges(all,all.filter(_bdgRode),seasons,_bdgStaffRow(c)).forEach(r=>{if(!r.on)return;let st=out.get(r.s);if(!st)out.set(r.s,st=new Set());st.add(cid);});});
  _bdgAutoKey=key;_bdgAutoMap=out;return out;
}
// The accounts holding a badge: given by staff, and for a badge earned by riding, those who earned it.
// A ladder level is held too by everyone holding a level above it (_bdgClimb).
function _bdgOwnHolders(b){const ids=new Set((S.custBadges||[]).filter(x=>x.badge_id===b.id).map(x=>x.customer_id));if(b.auto)(_bdgAutoHolders().get(b.slug)||[]).forEach(id=>ids.add(id));return ids;}
function _bdgAllHolders(b){const ids=_bdgOwnHolders(b),l=b.system&&BDG_LADDER_OF.get(b.slug);
  if(l)l[0].slice(l[1]+1).forEach(s=>{const h=(S.badges||[]).find(x=>x.system&&x.slug===s);if(h)_bdgOwnHolders(h).forEach(id=>ids.add(id));});return ids;}
// Community > Badges: every badge with its holders, Give to a ride, Give to a rider, and for admins New / Edit / Retire.
// Who may give a badge by hand: every staffer, any badge that is not retired, to any rider (the owner,
// 2026-10-12: "make the staff able to give any badge for whoever they want"). Until then only an admin
// gave one earned by riding, and Squad Captain and Fuel Stop were never given by hand.
function _bdgCanGive(b){return !!b&&!b.retired&&!/^lr_(gold|silver|bronze)$/.test(String(b.slug||''));} // the distance podium moves by itself (_lr_podium_sync, 20261127180000)
