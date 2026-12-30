function _vlLiveRows(sid){return getQueue().filter(e=>e.sessionId===sid&&['waiting','waitlist','active','done'].includes(e.status));}
function _vlName(e){return (e&&e.name)||'';}
function _vlGenderOf(e){const c=e&&e.customerId&&(S.customers||[]).find(x=>x.id===e.customerId);return c&&(c.gender==='male'||c.gender==='female')?c.gender:'';}
function _vlStTxt(st){return t({solo:'vlStSolo',team:'vlStTeam',wait:'vlStWait',pair:'vlStPair',noteam:'vlStPair',none:'vlStNoRace'}[st]||'vlStNoRace');}
// Athletes and teams.
function _vlStaffOpen(sid){
  const s=_sessGet(sid);if(!s||!_isRace(s))return;
  S._vlSt={sid,tab:(S._vlSt&&S._vlSt.sid===sid&&S._vlSt.tab)||'athletes',q:'',race:'all',div:'all'};_vlStaffPaint();
}
function _vlStTab(k){if(!S._vlSt)return;S._vlSt.tab=k;_vlStaffPaint();_tabFocus('vl-st-tab-'+k);}
function _vlStSet(k,v){if(!S._vlSt)return;S._vlSt[k]=v;_vlStaffPaint();}
function _on_vlStaff_q(event,el){if(!S._vlSt)return;S._vlSt.q=el.value;clearTimeout(S._vlStQT);S._vlStQT=setTimeout(()=>{_vlStaffPaint();const i=document.getElementById('vl-st-q');if(i){i.focus();try{i.setSelectionRange(i.value.length,i.value.length);}catch(_){}}},250);}
function _vlStaffPaint(){
  const st=S._vlSt;if(!st)return;
  const s=_sessGet(st.sid);if(!s){_vlClose();return;}
  const all=_vlLiveRows(st.sid),q=st.q.trim().toLowerCase(),K=_rk(s),ar=_isArena(s); // the Arena race: its two races and divisions, no T-shirt or 5 km time (2026-10-28)
  const rows=all.filter(e=>{const v=_vlOf(e)||{};return (st.race==='all'||v.race===st.race)&&(st.div==='all'||v.div===st.div)
    &&(!q||_sxHit([_vlName(e),e.phone,e.email,v.team,'#'+e.queueNum],q));})
    .sort((a,b)=>(a.queueNum||0)-(b.queueNum||0));
  const rowsT=_vlTeamOrder(rows.map(e=>[e])).flat(); // a team's partners on neighbouring rows
  const live=all;
  const count=k=>live.filter(e=>_vlMatch(e,k)).length;
  const shirts=VL_SHIRTS.map(x=>[x,live.filter(e=>(_vlOf(e)||{}).shirt===x).length]).filter(x=>x[1]);
  // the Pair tab counts what it lists (bug hunt 2026-11-11): finished athletes are not on it
  const pairN=all.filter(e=>e.status!=='done'&&['pair','noteam','wait'].includes(_vlStateOf(e))).length;
  const tabs=[['athletes',t('vlTabAthletes')+' '+all.length],['teams',t('vlTabTeams')],['pair',t('vlTabPair')+' '+pairN]];
  let body='';
  if(st.tab==='athletes'){
    body=`<div class="vl-st-tools">
      <input type="search" id="vl-st-q" class="filter-select" placeholder="${esc(t('searchPlaceholder'))}" aria-label="${esc(t('searchPlaceholder'))}" value="${esc(st.q)}" data-on-input="${_on("_on_vlStaff_q",_EV,_EL)}">
      <select class="filter-select" aria-label="${esc(t('vlRaceLabel'))}" data-on-change="${_on("_vlStSet","race",_P("value"))}">${[['all',t('filterAll')],...K.races.map(r=>[r,_vlRaceTxt(r)])].map(([v,l])=>`<option value="${v}"${st.race===v?' selected':''}>${esc(l)}</option>`).join('')}</select>
      <select class="filter-select" aria-label="${esc(t('vlDivLabel'))}" data-on-change="${_on("_vlStSet","div",_P("value"))}">${[['all',t('filterAll')],...K.divs.map(d=>[d,_vlDivTxt(d,s)])].map(([v,l])=>`<option value="${v}"${st.div===v?' selected':''}>${esc(l)}</option>`).join('')}</select>
    </div>
    <div class="vl-st-tiles">${K.races.map(r=>`<div class="vl-st-tile"><b>${count(r)}</b><span>${esc(_vlRaceTxt(r))}</span></div>`).join('')}
      ${shirts.length?`<div class="vl-st-tile vl-st-shirts"><span>${esc(t('vlShirtLabel'))}</span><b>${shirts.map(([x,n])=>`${esc(x)} ${n}`).join(' · ')}</b></div>`:''}</div>
    <div class="vl-st-scroll"><table class="vl-st-table"><thead><tr><th>#</th><th>${t('nameLabel')}</th><th>${t('vlRaceLabel')}</th><th>${t('vlDivLabel')}</th><th>${t('vlTeamCode')}</th><th>${t('vlPartnerLbl')}</th>${ar?`<th>${t('repColEmail')}</th><th>${t('vlShPhone')}</th>`:`<th>${t('vlShirtLabel')}</th><th>${t('vlT5Short')}</th>`}<th>${t('colStatus')}</th><th>${t('filterPay')}</th><th></th></tr></thead>
      <tbody>${rowsT.length?rowsT.map(e=>{const v=_vlOf(e)||{},mate=_vlMate(e),stt=_vlStateOf(e);
        return`<tr class="${_vlDblCls(e).trim()}"><td>#${e.queueNum||''}</td><td><bdi>${esc(_vlName(e))}</bdi></td><td>${esc(_vlRaceTxt(v.race)||'—')}</td><td>${esc(_vlDivTxt(v.div,e)||'—')}</td>
          <td>${v.team&&_vlIsDbl(v.race)?`<span class="vl-dbl-chip">${esc(t('vlDblTeam'))}</span> <span dir="ltr">${esc(v.team)}</span>`:''}</td><td>${mate?`<bdi>${esc(_vlName(mate))}</bdi>`:_vlIsDbl(v.race)?`<span class="vl-wait">${esc(_vlStTxt(stt))}</span>`:''}</td>
          ${ar?`<td><bdi>${esc(v.email||'')}</bdi></td><td dir="ltr">${esc(v.phone||'')}</td>`:`<td>${esc(v.shirt||'—')}</td><td>${esc(_vlT5Txt(v.t5k)||'')}</td>`}<td>${statusBadgeFor(e)}${_cxAtTxt(e)?`<div class="cx-at">${esc(_cxAtTxt(e))}</div>`:''}</td><td>${e.paid?t('paidLabel'):(Number(e.price)>0?esc(_sar(e.price)):'')}</td>
          <td class="vl-st-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vlAthleteEdit",e.id)}">${ICON_PENCIL} ${t('editBtn')}</button>${['pair','noteam','wait'].includes(stt)?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vlPairOpen",e.id)}">${t('vlPairBtn')}</button>`:''}</td></tr>`;}).join('')
        :`<tr><td colspan="11" class="vl-st-none">${t('vlNoAthletes')}</td></tr>`}</tbody></table></div>`;
  }else if(st.tab==='teams'){
    const tm=new Map();all.forEach(e=>{const v=_vlOf(e);if(v&&_vlIsDbl(v.race)&&v.team){if(!tm.has(v.team))tm.set(v.team,[]);tm.get(v.team).push(e);}});
    const teams=[...tm.entries()].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
    body=teams.length?`<div class="vl-st-scroll"><table class="vl-st-table"><thead><tr><th>${t('vlTeamCode')}</th><th>${t('vlRaceLabel')}</th><th>${t('vlDivLabel')}</th><th>${t('vlTabAthletes')}</th><th>${t('colStatus')}</th><th></th></tr></thead><tbody>
      ${teams.map(([code,m])=>{const v=_vlOf(m[0])||{},divs=[...new Set(m.map(x=>(_vlOf(x)||{}).div))];
        return`<tr><td dir="ltr"><b>${esc(code)}</b></td><td>${esc(_vlRaceTxt(v.race))}</td><td>${divs.length>1?`<span class="vl-warn">${esc(divs.map(x=>_vlDivTxt(x,m[0])).join(' / '))}</span>`:esc(_vlDivTxt(v.div,m[0]))}</td>
          <td>${m.map(x=>`<bdi>#${x.queueNum||''} ${esc(_vlName(x))}</bdi>`).join('<br>')}</td><td>${m.length>=2?t('vlStTeam'):`<span class="vl-wait">${t('vlStWait')}</span>`}</td>
          <td class="vl-st-acts">${m.length<2?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vlPairOpen",m[0].id)}">${t('vlPairBtn')}</button>`:''}${m.map(x=>`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vlAthleteEdit",x.id)}">${ICON_PENCIL} ${esc(String(_vlName(x)).split(' ')[0]||('#'+x.queueNum))}</button>`).join('')}</td></tr>`;}).join('')}
      </tbody></table></div>`:`<div class="vl-st-none">${t('vlNoTeams')}</div>`;
  }else{
    const wants=all.filter(e=>e.status!=='done'&&['pair','noteam','wait'].includes(_vlStateOf(e))).sort((a,b)=>String((_vlOf(a)||{}).race).localeCompare(String((_vlOf(b)||{}).race))||(a.queueNum||0)-(b.queueNum||0));
    body=wants.length?`<p class="vl-st-hint">${t('vlPairHint')}</p><div class="vl-st-scroll"><table class="vl-st-table"><thead><tr><th>#</th><th>${t('nameLabel')}</th><th>${t('vlRaceLabel')}</th><th>${t('vlDivLabel')}</th><th>${t('colStatus')}</th><th></th></tr></thead><tbody>
      ${wants.map(e=>{const v=_vlOf(e)||{};return`<tr><td>#${e.queueNum||''}</td><td><bdi>${esc(_vlName(e))}</bdi></td><td>${esc(_vlRaceTxt(v.race))}</td><td>${esc(_vlDivTxt(v.div,e))}</td><td><span class="vl-wait">${esc(_vlStTxt(_vlStateOf(e)))}</span>${v.team?` <span dir="ltr">${esc(v.team)}</span>`:''}</td>
        <td class="vl-st-acts"><button type="button" class="btn-sm btn-green" data-on-click="${_on("_vlPairOpen",e.id)}">${t('vlPairBtn')}</button></td></tr>`;}).join('')}</tbody></table></div>`:`<div class="vl-st-none">${t('vlNoPairs')}</div>`;
  }
  const h=_vlHost();h.style.display='block';
  h.innerHTML=`<div class="modal-backdrop vl-st-bd" data-on-click="${_on("_on_vlStaff_bd",_EV,_EL)}"><div class="confirm-box vl-st-box" role="dialog" aria-modal="true" aria-labelledby="vl-st-title">
    <div class="vl-st-head"><div class="cmy-minw0"><div id="vl-st-title" class="chrome-dt">${t('vlStaffBtn')}</div><div class="vl-st-sub">${esc(_evName(s))} · ${esc(shortDate(s.session_date||s.id))}</div></div>
      <div class="vl-st-head-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vlCfgOpen",st.sid)}">${_artIcon('cog',12)} ${t('vlCfgBtn')}</button>
        <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vrbOpen",st.sid)}">${ICON_PRINT} ${t('vrbBtn')}</button>
        <button data-on-click="${_on("_vlClose")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button></div></div>
    <div class="filter-row vl-st-tabs" role="tablist" aria-labelledby="vl-st-title">${tabs.map(([k,l])=>`<button type="button" role="tab" ${_tabAttrs('vl-st-tab-'+k,'vl-st-panel',st.tab===k)} class="filter-pill${st.tab===k?' active':''}" data-on-click="${_on("_vlStTab",k)}">${esc(l)}</button>`).join('')}</div>
    <div id="vl-st-panel" role="tabpanel" aria-labelledby="vl-st-tab-${esc(st.tab)}">${body}</div>
  </div></div>`;
}
// One athlete's race: any race, division, T-shirt, 5 km time, and the team - keep it, a new one, a code to
// join, or none (looking for a partner). On a team with both in, a division can go to the partner too.
function _vlAthleteEdit(id){
  const e=_qGet(id)||getQueue().find(x=>x.id===id);if(!e)return;
  const v=_vlOf(e)||{};
  S._vlAe={id,race:v.race||'',div:v.div||'',shirt:v.shirt||'',t5k:v.t5k||'',tk:e.vlTicket||'',reg:e.vlTicket==='have'?'have':'no',regBoth:true,team:v.team?'keep':(v.pair||_vlIsDbl(v.race)?'none':'new'),code:'',both:true,busy:false,
    first:v.first||'',last:v.last||'',email:v.email||'',phone:v.phone||''}; // the Arena race: the details as the athlete typed them (2026-10-28)
  _vlAePaint();
}
function _vlAeSet(k,v){const a=S._vlAe;if(!a||a.busy)return;a[k]=v;_vlAePaint();}
function _on_vlAe_code(event,el){if(S._vlAe)S._vlAe.code=el.value;}
function _on_vlAe_in(event,el,k){if(S._vlAe)S._vlAe[k]=el.value;}
function _vlAeBack(){S._vlAe=null;if(S._vlSt)_vlStaffPaint();else _vlClose();}
function _vlAePaint(){
  const a=S._vlAe;if(!a)return;
  const e=_qGet(a.id)||getQueue().find(x=>x.id===a.id);if(!e){_vlAeBack();return;}
  const v=_vlOf(e)||{},mate=_vlMate(e),dbl=_vlIsDbl(a.race),s=_sessGet(e.sessionId),K=_rk(s),ar=_isArena(s),kam=_vlKamin(s);
  const box=(k,lbl,ty)=>`<div class="form-group"><label for="vl-ae-${k}">${t(lbl)}</label><input type="${ty}" id="vl-ae-${k}" class="vl-ae-in" maxlength="120" value="${esc(a[k])}" data-on-input="${_on("_on_vlAe_in",_EV,_EL,k)}"></div>`;
  const sel=(id,k,opts)=>`<select id="${id}" class="filter-select" data-on-change="${_on("_vlAeSet",k,_P("value"))}">${opts.map(([x,l])=>`<option value="${esc(x)}"${a[k]===x?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
  const h=_vlHost();h.style.display='block';
  h.innerHTML=`<div class="modal-backdrop vl-st-bd" data-on-click="${_on("_on_vlStaff_bd",_EV,_EL)}"><div class="confirm-box vl-ae-box" role="dialog" aria-modal="true" aria-labelledby="vl-ae-title">
    <div class="cmy-rej-head"><div class="cmy-minw0"><div id="vl-ae-title" class="chrome-dt">${t('vlRaceDetails')}</div><div class="vl-st-sub"><bdi>#${e.queueNum||''} ${esc(_vlName(e))}</bdi></div></div>
      <button data-on-click="${_on("_vlAeBack")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button></div>
    <div class="form-row">
      <div class="form-group"><label for="vl-ae-race">${t('vlRaceLabel')}</label>${sel('vl-ae-race','race',[['',t('vlStNoRace')],...K.races.map(r=>[r,_vlRaceTxt(r)])])}</div>
      <div class="form-group"><label for="vl-ae-div">${t('vlDivLabel')}</label>${sel('vl-ae-div','div',[['','—'],...K.divs.map(d=>[d,_vlDivKm(d,s)])])}</div>
    </div>
    ${ar?`<div class="form-row">${box('first','firstName','text')}${box('last','lastName','text')}</div><div class="form-row">${box('email','emailAddr','email')}${box('phone','vlShPhone','tel')}</div>`:`<div class="form-row">
      <div class="form-group"><label for="vl-ae-shirt">${t('vlShirtLabel')}</label>${sel('vl-ae-shirt','shirt',[['','—'],...VL_SHIRTS.map(x=>[x,x])])}</div>
      <div class="form-group"><label for="vl-ae-t5">${t('vlT5Label')}</label>${sel('vl-ae-t5','t5k',[['','—'],...VL_T5K.map(x=>[x,_vlT5Txt(x)])])}</div>
    </div>
    ${kam?`<div class="form-group"><label for="vl-ae-reg">${t('vkStTitle')}</label>${sel('vl-ae-reg','reg',[['have',t('defeRegColYes')],['no',t('defeRegColNo')]])}
      ${mate?`<label class="vl-ae-both"><input type="checkbox"${a.regBoth?' checked':''} data-on-change="${_on("_vlAeSet","regBoth",_P("checked"))}"> ${esc(t('vkStBoth').replace('{0}',_vlName(mate)))}</label>`:''}</div>`
    :`<div class="form-row">
      <div class="form-group"><label for="vl-ae-tk">${t('vtColTicket')}</label>${sel('vl-ae-tk','tk',[['',t('vtColNone')],['have',t('vtColHave')],['buy',t({paid:'vtColPaid',sent:'vtColSent'}[_vtStaffKey(e)]||'vtColBuy')]])}</div>
      <div class="form-group vt-ae-rc">${e.vlReceiptAt||_editOk('queue')?`<button type="button" class="btn-secondary" data-on-click="${_on("_vtRcptOpen",e.id)}">${t(e.vlReceiptAt?'vtViewRcpt':'vtUpStaff')}</button>`:''}</div>
    </div>`}`}
    ${dbl?`<div class="form-group"><label id="vl-ae-team">${t('vlTeamLabel')}</label>
      <div class="toggle-group vl-modes" role="group" aria-labelledby="vl-ae-team">${[...(v.team?[['keep',t('vlAeKeep').replace('{0}',v.team)]]:[]),['new',t('vlTeamNew')],['join',t('vlTeamJoin')],['none',t('vlAeNone')]].map(([k,l])=>`<button type="button" class="toggle-btn${a.team===k?' active':''}" aria-pressed="${a.team===k?'true':'false'}" data-on-click="${_on("_vlAeSet","team",k)}">${esc(l)}</button>`).join('')}</div>
      ${a.team==='join'?`<label for="vl-ae-code" class="sr-only">${t('vlTeamCode')}</label><input type="text" id="vl-ae-code" dir="ltr" class="vl-ae-code" placeholder="${K.pfx}-XXXX" value="${esc(a.code)}" data-on-input="${_on("_on_vlAe_code",_EV,_EL)}">`:''}
      ${(mate&&a.team==='keep')?`<label class="vl-ae-both"><input type="checkbox"${a.both?' checked':''} data-on-change="${_on("_vlAeSet","both",_P("checked"))}"> ${esc(t('vlAeBoth').replace('{0}',_vlName(mate)))}</label>`:''}
    </div>`:''}
    <div class="cmy-rej-act"><button class="btn-secondary" data-on-click="${_on("_vlAeBack")}">${t('closeBtn')}</button>
      <button class="btn-primary cmy-mw110"${a.busy?' disabled':''} data-on-click="${_on("_vlAeSave")}">${a.busy?t('pgSaving'):t('saveBtn')}</button></div>
  </div></div>`;
}
async function _vlAeSave(){
  const a=S._vlAe;if(!a||a.busy)return;
  const e=_qGet(a.id)||getQueue().find(x=>x.id===a.id);if(!e){_vlAeBack();return;}
  const v=_vlOf(e)||{},dbl=_vlIsDbl(a.race),mate=_vlMate(e),ar=_isArena(_sessGet(e.sessionId)),kam=_vlKamin(_sessGet(e.sessionId));
  // paid on the organiser's website: registered there or not, written only when staff changed it (an unanswered place stays so)
  const tkP=x=>kam?_vkRegCols(x,a.reg==='have'):((a.tk||null)!==(e.vlTicket||null)?{vl_ticket:a.tk||null,vl_ticket_at:new Date().toISOString()}:{});
  const nv={...(a.race?{race:a.race}:{}),...(a.div?{div:a.div}:{}),...(a.shirt?{shirt:a.shirt}:{}),...(a.t5k?{t5k:a.t5k}:{})};
  if(ar)['first','last','email','phone'].forEach(k=>{const x=String(a[k]||'').trim();if(x)nv[k]=k==='phone'?x.replace(/[^\d+]/g,''):x;}); // the Arena race keeps the athlete's details
  if(dbl){
    if(a.team==='keep'&&v.team)nv.team=v.team;
    else if(a.team==='new')nv.team='*';
    else if(a.team==='join'){const c=_vlCode(a.code,ar?'AH':'VL');if(c.length<7){toast(t('vlCodeBad'),'error');return;}
      const m=getQueue().filter(x=>x.sessionId===e.sessionId&&x.id!==e.id&&(_vlOf(x)||{}).team===c&&!['cancelled','removed','noshow'].includes(x.status));
      if(!m.length){toast(t('vlErrNoTeam'),'error');return;}
      if(m.length>=2){toast(t('vlErrTeamFull'),'error');return;}
      nv.team=c;const mv=_vlOf(m[0])||{};if(mv.race)nv.race=mv.race;if(mv.div)nv.div=mv.div;}
    else nv.pair=true;
  }
  a.busy=true;_vlAePaint();
  const ids=[e.id];
  let bad=await _wr(sb.from('queue_entries').update({vl:nv,...tkP(e)}).eq('id',e.id),'Victory Lap race');
  // the partner takes the new division (and the race) when staff keep the team and ask for it
  if(!bad&&dbl&&a.team==='keep'&&mate&&a.both){const mv=_vlOf(mate)||{};if(mv.div!==nv.div||mv.race!==nv.race){ids.push(mate.id);bad=await _wr(sb.from('queue_entries').update({vl:{...mv,race:nv.race,div:nv.div}}).eq('id',mate.id),'Victory Lap partner');}}
  // one registration covers a Doubles team there: the partner's place says the same when staff ask for it
  if(!bad&&kam&&mate&&a.regBoth){const mp=_vkRegCols(mate,a.reg==='have');if(Object.keys(mp).length){if(!ids.includes(mate.id))ids.push(mate.id);bad=await _wr(sb.from('queue_entries').update(mp).eq('id',mate.id),'Victory Lap partner registration');}}
  a.busy=false;
  if(bad){_vlAePaint();return;}
  logAction(_lgw(()=>`${t('vlRaceDetails')}: #${e.queueNum||''} ${_vlName(e)}`));
  try{await _reloadRows(ids);}catch(_){}
  toast(t('vlEdSaved'),'success');renderStaffQueue();_vlAeBack();
}
// Registered on the organiser's website, or not (the user, 2026-12-30: "for victory lap allow me to edit if a customer is
// registered or not"): the one answer a date paid there keeps (vl_ticket 'have'), set from the roster's chip, the check-in
// panel and Race details. Not registered leaves 'buy', the athlete's "I'll do it later", so their ticket keeps the step;
// a place that never answered and is still not registered is left as it is. A Doubles team is one registration there,
// so the partner's place takes the same answer unless staff untick it.
function _vkRegCols(e,reg){return reg===(e.vlTicket==='have')?{}:{vl_ticket:reg?'have':'buy',vl_ticket_at:new Date().toISOString()};}
function _vkRegOpen(id){
  const e=_qGet(id)||getQueue().find(x=>x.id===id);if(!e||!_vlKamin(_sessGet(e.sessionId)))return;
  S._vkRg={id,reg:e.vlTicket==='have',both:true,busy:false};_vkRgPaint();
}
function _vkRgSet(k,v){const g=S._vkRg;if(!g||g.busy)return;g[k]=v;_vkRgPaint();}
function _vkRgBack(){S._vkRg=null;if(S._vlSt)_vlStaffPaint();else _vlClose();}
function _vkRgPaint(){
  const g=S._vkRg;if(!g)return;
  const e=_qGet(g.id)||getQueue().find(x=>x.id===g.id);if(!e){_vkRgBack();return;}
  const mate=_vlMate(e),can=_editOk('queue'),h=_vlHost();h.style.display='block';
  h.innerHTML=`<div class="modal-backdrop vl-st-bd" data-on-click="${_on("_on_vlStaff_bd",_EV,_EL)}"><div class="confirm-box vl-ae-box vk-rg-box" role="dialog" aria-modal="true" aria-labelledby="vk-rg-title">
    <div class="cmy-rej-head"><div class="cmy-minw0"><div id="vk-rg-title" class="chrome-dt">${t('vkStTitle')}</div><div class="vl-st-sub"><bdi>#${e.queueNum||''} ${esc(_vlName(e))}</bdi></div></div>
      <button data-on-click="${_on("_vkRgBack")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button></div>
    <div class="toggle-group vl-modes" role="group" aria-labelledby="vk-rg-title">${[[true,'defeRegColYes'],[false,'defeRegColNo']].map(([v,l])=>`<button type="button" class="toggle-btn${g.reg===v?' active':''}" aria-pressed="${g.reg===v?'true':'false'}"${can&&!g.busy?'':' disabled'} data-on-click="${_on("_vkRgSet","reg",v)}">${esc(t(l))}</button>`).join('')}</div>
    ${mate?`<label class="vl-ae-both"><input type="checkbox"${g.both?' checked':''}${can?'':' disabled'} data-on-change="${_on("_vkRgSet","both",_P("checked"))}"> ${esc(t('vkStBoth').replace('{0}',_vlName(mate)))}</label>`:''}
    <div class="cmy-rej-act"><button class="btn-secondary" data-on-click="${_on("_vkRgBack")}">${t('closeBtn')}</button>
      ${can?`<button class="btn-primary cmy-mw110"${g.busy?' disabled':''} data-on-click="${_on("_vkRgSave")}">${g.busy?t('pgSaving'):t('saveBtn')}</button>`:''}</div>
  </div></div>`;
}
async function _vkRgSave(){
  const g=S._vkRg;if(!g||g.busy||!_editOk('queue'))return;
  const e=_qGet(g.id)||getQueue().find(x=>x.id===g.id);if(!e){_vkRgBack();return;}
  const mate=g.both?_vlMate(e):null,todo=[e,mate].filter(Boolean).map(x=>[x,_vkRegCols(x,g.reg)]).filter(x=>Object.keys(x[1]).length);
  if(!todo.length){_vkRgBack();return;}
  g.busy=true;_vkRgPaint();
  let bad=false;
  for(const [x,p] of todo){bad=await _wr(sb.from('queue_entries').update(p).eq('id',x.id),'Victory Lap registration');if(bad)break;}
  g.busy=false;
  try{await _reloadRows(todo.map(x=>x[0].id));}catch(_){}
  if(bad){_vkRgPaint();return;}
  logAction(_lgw(()=>`${t('vkStTitle')}: ${t(g.reg?'defeRegColYes':'defeRegColNo')} · ${todo.map(x=>'#'+(x[0].queueNum||'')+' '+_vlName(x[0])).join(', ')}`));
  toast(t('vlEdSaved'),'success');renderStaffQueue();_vkRgBack();
}
// Pair an athlete with a partner: one team, one code, one division. The partner is an athlete on this date who has none
// yet (a Doubles place alone, or a booking with no race), or an account that holds no Doubles place here (the user,
// 2026-12-30: "allow me to add a partner to a group if he wasn't added"): that account is booked onto the date by this
// step, as a desk add, straight into the team. An account that holds a Singles place keeps it (one of each per account).
function _vlPairOpen(id){
  const e=_qGet(id)||getQueue().find(x=>x.id===id),v=_vlOf(e);if(!e||!v)return;
  S._vlPr={id,with:'',div:v.div||_rk(_sessGet(e.sessionId)).divs[0],busy:false,q:'',aq:''};_vlPrPaint(); // the select shows the first division when none is set; save what it shows, not the partner's (bug hunt 2026-10-28)
}
function _vlPrSet(k,val){const p=S._vlPr;if(!p||p.busy)return;p[k]=val;_vlPrPaint();}
function _vlPrBack(){S._vlPr=null;if(S._vlSt)_vlStaffPaint();else _vlClose();}
function _on_vlPr_q(event,el,k){
  const p=S._vlPr;if(!p||p.busy)return;p[k]=el.value;clearTimeout(S._vlPrQT);
  S._vlPrQT=setTimeout(()=>{if(S._vlPr!==p)return;_vlPrPaint();const i=document.getElementById(el.id);if(i){i.focus();try{i.setSelectionRange(i.value.length,i.value.length);}catch(_){}}},250);
}
function _vlPrCands(e){
  const v=_vlOf(e)||{},g=_vlGenderOf(e);
  return getQueue().filter(x=>x.sessionId===e.sessionId&&x.id!==e.id&&(!e.customerId||x.customerId!==e.customerId)&&['waiting','waitlist','active'].includes(x.status))
    .filter(x=>{const xv=_vlOf(x)||{};if(xv.race&&!_vlIsDbl(xv.race))return false;if(xv.race&&xv.race!==v.race&&_vlIsDbl(v.race))return false;if(_vlMate(x))return false;
      const xg=_vlGenderOf(x);if(v.race==='xd'&&g&&xg&&g===xg)return false;return true;})
    .sort((a,b)=>Number(_vlStateOf(b)==='pair')-Number(_vlStateOf(a)==='pair')||(a.queueNum||0)-(b.queueNum||0));
}
// The accounts the search finds for a partner not booked yet: none that already holds a Doubles place on the date (their
// row is in the list above, or their team is complete), nor the athlete's own.
function _vlPrAccts(e,q){
  q=String(q||'').trim();if(q.length<2)return[];
  const dbl=new Set(getQueue().filter(x=>x.sessionId===e.sessionId&&x.customerId&&!['cancelled','removed','noshow'].includes(x.status)&&(!(_vlOf(x)||{}).race||_vlIsDbl((_vlOf(x)||{}).race))).map(x=>String(x.customerId)));
  return (S.customers||[]).filter(c=>c&&c.id&&!c.merged_into&&String(c.id)!==String(e.customerId||'')&&!dbl.has(String(c.id))&&_sxHit([c.name,c.phone,c.email],q)).slice(0,8);
}
function _vlPrPaint(){
  const p=S._vlPr;if(!p)return;
  const e=_qGet(p.id)||getQueue().find(x=>x.id===p.id);if(!e){_vlPrBack();return;}
  const v=_vlOf(e)||{},all=_vlPrCands(e),q=String(p.q||'').trim(),c=q?all.filter(x=>_sxHit([_vlName(x),x.phone,x.email,(_vlOf(x)||{}).team,'#'+x.queueNum],q)):all;
  const acc=_vlPrAccts(e,p.aq),s=_sessGet(e.sessionId);
  const row=(key,head,sub)=>`<button type="button" role="radio" aria-checked="${p.with===key?'true':'false'}" class="vl-pr-row${p.with===key?' active':''}" data-on-click="${_on("_vlPrSet","with",key)}">${head}<span>${sub}</span></button>`;
  const h=_vlHost();h.style.display='block';
  h.innerHTML=`<div class="modal-backdrop vl-st-bd" data-on-click="${_on("_on_vlStaff_bd",_EV,_EL)}"><div class="confirm-box vl-ae-box" role="dialog" aria-modal="true" aria-labelledby="vl-pr-title">
    <div class="cmy-rej-head"><div class="cmy-minw0"><div id="vl-pr-title" class="chrome-dt">${t('vlPairTitle')}</div><div class="vl-st-sub"><bdi>#${e.queueNum||''} ${esc(_vlName(e))}</bdi> · ${esc(_vlRaceTxt(v.race))}</div></div>
      <button data-on-click="${_on("_vlPrBack")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button></div>
    <div class="vl-pr-sec" id="vl-pr-here-l">${t('vlPrHere')}</div>
    ${all.length>6?`<input type="search" id="vl-pr-q" class="filter-select vl-pr-q" placeholder="${esc(t('searchPlaceholder'))}" aria-label="${esc(t('searchPlaceholder'))}" value="${esc(p.q)}" data-on-input="${_on("_on_vlPr_q",_EV,_EL,"q")}">`:''}
    ${c.length?`<div class="vl-pr-list" role="radiogroup" aria-labelledby="vl-pr-here-l">${c.map(x=>{const xv=_vlOf(x)||{};return row(x.id,`<bdi>#${x.queueNum||''} ${esc(_vlName(x))}</bdi>`,`${xv.race?esc(_vlRaceTxt(xv.race))+(xv.div?' · '+esc(_vlDivTxt(xv.div,x)):'')+' · ':''}${esc(_vlStTxt(_vlStateOf(x)))}${xv.team?` <span dir="ltr">${esc(xv.team)}</span>`:''}`);}).join('')}</div>`
      :`<div class="vl-st-none">${t('vlPairNone')}</div>`}
    <div class="vl-pr-sec" id="vl-pr-new-l">${t('vlPrNew')}</div>
    <p class="vl-st-hint">${t('vlPrNewHint')}</p>
    <input type="search" id="vl-pr-aq" class="filter-select vl-pr-q" placeholder="${esc(t('vlPrFind'))}" aria-label="${esc(t('vlPrFind'))}" value="${esc(p.aq)}" data-on-input="${_on("_on_vlPr_q",_EV,_EL,"aq")}">
    ${acc.length?`<div class="vl-pr-list" role="radiogroup" aria-labelledby="vl-pr-new-l">${acc.map(x=>row('c:'+x.id,`<bdi>${esc(x.name||'')}</bdi>`,`<bdi dir="ltr">${esc(x.phone||'')}</bdi>${x.email?' · <bdi>'+esc(x.email)+'</bdi>':''}`)).join('')}</div>`
      :String(p.aq||'').trim().length>=2?`<div class="vl-st-none">${t('vlPrNoAcct')}</div>`:''}
    <div class="form-group"><label for="vl-pr-div">${t('vlPairDiv')}</label><select id="vl-pr-div" class="filter-select" data-on-change="${_on("_vlPrSet","div",_P("value"))}">${_rk(s).divs.map(d=>`<option value="${d}"${p.div===d?' selected':''}>${esc(_vlDivKm(d,s))}</option>`).join('')}</select></div>
    <div class="cmy-rej-act"><button class="btn-secondary" data-on-click="${_on("_vlPrBack")}">${t('closeBtn')}</button>
      <button class="btn-primary cmy-mw110"${(p.busy||!p.with)?' disabled':''} data-on-click="${_on("_vlPrSave")}">${p.busy?t('pgSaving'):t('vlPairBtn')}</button></div>
  </div></div>`;
}
async function _vlPrSave(){
  const p=S._vlPr;if(!p||p.busy||!p.with)return;
  const a=_qGet(p.id)||getQueue().find(x=>x.id===p.id);if(!a){_vlPrBack();return;}
  const acct=String(p.with).indexOf('c:')===0?_custById(String(p.with).slice(2)):null;
  let b=acct?null:(_qGet(p.with)||getQueue().find(x=>x.id===p.with));if(!acct&&!b){_vlPrBack();return;}
  const av=_vlOf(a)||{},s=_sessGet(a.sessionId),ar=_isArena(s);
  const race=_vlIsDbl(av.race)?av.race:(b&&(_vlOf(b)||{}).race)||'';
  if(!_vlIsDbl(race)){toast(t('vlPrNeedRace'),'error');return;}
  p.busy=true;_vlPrPaint();
  // a partner not booked yet takes a place on the date first, as a desk add does (its number, the price, a full date asked)
  if(acct){
    const made=await _wiInsertRiders(a.sessionId,[{name:acct.name||'',height:null,type:'None'}],acct.phone||'',acct.id,null);
    b=made&&made[0];
    if(!b){p.busy=false;if(S._vlPr===p)_vlPrPaint();return;}
    _qPut(b);
  }
  const bv0=_vlOf(b)||{},div=p.div||av.div||bv0.div;
  // the Arena race keeps each athlete's own details: a new place starts from the account's
  const bv=acct&&ar?{...bv0,first:String(acct.name||'').trim().split(/\s+/)[0]||'',last:String(acct.name||'').trim().split(/\s+/).slice(1).join(' '),email:acct.email||'',phone:String(acct.phone||'').replace(/[^\d+]/g,'')}:bv0;
  // the code one of them already holds (alone in it), else a new one, written on the first and copied to the second
  const code=(av.team&&!_vlMate(a)&&av.team)||(bv.team&&!_vlMate(b)&&bv.team)||'';
  let team=code;
  if(!team){
    let r;try{r=await sb.from('queue_entries').update({vl:{...av,race,div,team:'*',pair:undefined}}).eq('id',a.id).select('vl');}catch(x){r={error:x};}
    if(_writeErr(r,'Victory Lap team')){p.busy=false;_vlPrPaint();if(acct)renderStaffQueue();return;}
    team=r&&r.data&&r.data[0]&&r.data[0].vl&&r.data[0].vl.team;
    if(!team){p.busy=false;toast(t('errConnection'),'error');_vlPrPaint();return;}
  }else if(await _wr(sb.from('queue_entries').update({vl:{...av,race,div,team}}).eq('id',a.id),'Victory Lap team')){p.busy=false;_vlPrPaint();if(acct)renderStaffQueue();return;}
  const bad=await _wr(sb.from('queue_entries').update({vl:{...bv,race,div,team,pair:undefined}}).eq('id',b.id),'Victory Lap team');
  p.busy=false;
  try{await _reloadRows([a.id,b.id]);}catch(_){}
  if(bad){_vlPrPaint();renderStaffQueue();return;}
  logAction(_lgw(()=>`${t('vlPairBtn')}: ${_vlName(a)} + ${_vlName(b)} (${team})${acct?' · '+t('vlPrNew'):''}`));
  toast(t('vlPaired').replace('{0}',team),'success');renderStaffQueue();_vlPrBack();
}
// The race's settings: races and divisions taken, partner requests, the price per athlete, the payment
// line and what goes to Kamin Sports (English and Arabic; other languages read the English).
function _vlCfgOpen(sid){
  const s=_sessGet(sid);if(!s)return;const c=_vlCfg(s),v=(s.vl&&typeof s.vl==='object')?s.vl:{};
  S._vlCf={sid,races:c.races.slice(),divs:c.divs.slice(),pair:c.pair,price:String(s.price??_rk(s).price),payEn:(v.pay&&v.pay.en)||'',payAr:(v.pay&&v.pay.ar)||'',shEn:(v.share&&v.share.en)||'',shAr:(v.share&&v.share.ar)||'',busy:false};
  _vlCfPaint();
}
function _vlCfTog(k,x){const c=S._vlCf;if(!c||c.busy)return;const a=c[k];const i=a.indexOf(x);if(i>=0)a.splice(i,1);else a.push(x);_vlCfPaint();}
function _vlCfSet(k,v){const c=S._vlCf;if(!c||c.busy)return;c[k]=v;if(k==='pair')_vlCfPaint();}
function _vlCfBack(){S._vlCf=null;if(S._vlSt)_vlStaffPaint();else _vlClose();}
function _vlCfPaint(){
  const c=S._vlCf;if(!c)return;const s=_sessGet(c.sid);if(!s){_vlCfBack();return;}const K=_rk(s),ar=_isArena(s),kam=_vlKamin(s),pw=kam?'vkPay':ar?'arPayLater':'vlPayLater'; // kam: paid on the organiser's website, so no price of ours, and its own payment words
  const chk=(k,x,l)=>`<label class="vl-cf-chk"><input type="checkbox"${c[k].includes(x)?' checked':''}${c.busy?' disabled':''} data-on-change="${_on("_vlCfTog",k,x)}"> ${esc(l)}</label>`;
  const ta=(id,k,ph)=>`<textarea id="${id}" rows="3" maxlength="1500" placeholder="${esc(ph)}" data-on-input="${_on("_vlCfSet",k,_P("value"))}">${esc(c[k])}</textarea>`;
  const h=_vlHost();h.style.display='block';
  h.innerHTML=`<div class="modal-backdrop vl-st-bd" data-on-click="${_on("_on_vlStaff_bd",_EV,_EL)}"><div class="confirm-box vl-cf-box" role="dialog" aria-modal="true" aria-labelledby="vl-cf-title">
    <div class="cmy-rej-head"><div class="cmy-minw0"><div id="vl-cf-title" class="chrome-dt">${t('vlCfgBtn')}</div><div class="vl-st-sub">${esc(_evName(s))} · ${esc(shortDate(s.session_date||s.id))}</div></div>
      <button data-on-click="${_on("_vlCfBack")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button></div>
    <fieldset class="vl-cf-set"><legend>${t('vlCfRaces')}</legend>${K.races.map(r=>chk('races',r,_vlRaceTxt(r))).join('')}</fieldset>
    <fieldset class="vl-cf-set"><legend>${t('vlCfDivs')}</legend>${K.divs.map(d=>chk('divs',d,_vlDivKm(d,s))).join('')}</fieldset>
    <label class="vl-cf-chk vl-cf-one"><input type="checkbox"${c.pair?' checked':''} data-on-change="${_on("_vlCfSet","pair",_P("checked"))}"> ${t('vlCfPair')}</label>
    ${kam?'':`<div class="form-group"><label for="vl-cf-price">${t('sessPriceLabel')} <span class="label-hint">${t(ar?'arPerAthlete':'vlPerAthlete')}</span></label>
      <input type="text" data-num id="vl-cf-price" inputmode="decimal" min="0" max="5000" step="0.5" value="${esc(c.price)}" data-on-input="${_on("_vlCfSet","price",_P("value"))}"></div>`}
    <div class="form-group"><label for="vl-cf-pay-en">${t('vlCfPay')} · English</label>${ta('vl-cf-pay-en','payEn',LANG.en[pw]||'')}</div>
    <div class="form-group"><label for="vl-cf-pay-ar">${t('vlCfPay')} · العربية</label>${ta('vl-cf-pay-ar','payAr',(LANG.ar||{})[pw]||'')}</div>
    <p class="vl-st-hint">${t(ar?'arCfShareHint':'vlCfShareHint')}</p>
    <div class="form-group"><label for="vl-cf-sh-en">${t(ar?'arCfShare':'vlCfShare')} · English</label>${ta('vl-cf-sh-en','shEn','Full name\nEmail address\n…')}</div>
    <div class="form-group"><label for="vl-cf-sh-ar">${t(ar?'arCfShare':'vlCfShare')} · العربية</label>${ta('vl-cf-sh-ar','shAr','الاسم الكامل\nالبريد الإلكتروني\n…')}</div>
    <div class="cmy-rej-act"><button class="btn-secondary" data-on-click="${_on("_vlCfBack")}">${t('closeBtn')}</button>
      <button class="btn-primary cmy-mw110"${c.busy?' disabled':''} data-on-click="${_on("_vlCfSave")}">${c.busy?t('pgSaving'):t('saveBtn')}</button></div>
  </div></div>`;
}
async function _vlCfSave(){
  const c=S._vlCf;if(!c||c.busy)return;const s=_sessGet(c.sid);if(!s)return;
  if(!c.races.length||!c.divs.length){toast(t('vlCfNeedOne'),'error');return;}
  const price=_vlKamin(s)?0:Math.max(0,Math.min(5000,parseFloat(_asciiDigits(String(c.price||'0')).replace(',','.'))||0)); // paid on the organiser's website: no price of ours (2026-12-28)
  const w=(en,ar)=>{const o={};if(String(en).trim())o.en=String(en).trim();if(String(ar).trim())o.ar=String(ar).trim();return o;};
  const K=_rk(s),vl={races:K.races.filter(r=>c.races.includes(r)),divs:K.divs.filter(d=>c.divs.includes(d)),pair:!!c.pair,pay:w(c.payEn,c.payAr),share:w(c.shEn,c.shAr),...(s.vl&&s.vl.ed?{ed:s.vl.ed}:{}),...(s.vl&&s.vl.pay_url?{pay_url:s.vl.pay_url}:{})}; // the edition's mark and the organiser's payment link stay (2026-12-27, 2026-12-28)
  c.busy=true;_vlCfPaint();
  const bad=await _wr(sb.from('sessions').update({vl,price,paid_ride:price>0}).eq('id',c.sid),'Victory Lap settings');
  c.busy=false;
  if(bad){_vlCfPaint();return;}
  Object.assign(s,{vl,price,paid_ride:price>0});
  logAction(_lgw(()=>`${t('vlCfgBtn')}: ${_evName(s)} ${s.session_date||s.id}`));
  toast(t('vlEdSaved'),'success');renderStaffQueue();_vlCfBack();
}
// ── Victory Lap reports (the owner, 2026-10-23: "in victory lap make a report builder ... make sure to group
// doubles together in pdf and excel give the staff a lot of options sorts and filters") ── One builder for every
// Victory Lap sheet, drawn in #print-opts-modal like the other builders: the columns (five starting sets, Kamin
// Sports' among them), the sections, twelve filters, twelve sorts and seven groupings. Whatever is picked, a
// Doubles team is one unit: its partners sit together under the team's heading line in the PDF (the sheet's own
// live sort keeps them there, sorting inside the team) and on neighbouring rows in Excel, shaded per team, with a
// Teams sheet of one line per team. A filter that keeps one partner brings the other along unless staff untick it.
// Inside a group the Singles come first, then those wanting a partner, then the teams. The accounts' details are
// read fresh at each Print or Excel; the dialog's count reads them once when it opens. Choices stay on this
// device (cq_vl_rep_opts). printKaminReport / exportKaminXlsx are the Kamin Sports set with every other choice at
// its default.
const VRB_COLS=[
  {k:'seq',key:'repColSeq',w:6},{k:'num',key:'vlNumLabel',w:10},{k:'status',key:'colStatus',w:14},{k:'name',key:'nameLabel',w:28},
  {k:'first',key:'firstName',w:16},{k:'last',key:'lastName',w:18},{k:'gender',key:'genderLabel',w:10},{k:'dob',key:'birthDateLabel',w:12},{k:'age',key:'vlAgeCol',w:8},{k:'nat',key:'nationalityLabel',w:16},
  {k:'email',key:'repColEmail',w:32},{k:'phone',key:'phoneNum',w:18},{k:'race',key:'vlRaceLabel',w:18},{k:'div',key:'vlDivLabel',w:14},
  {k:'dist',key:'runKmLabel',w:9},{k:'team',key:'vlTeamCode',w:12},{k:'mate',key:'vlPartnerLbl',w:24},{k:'shirt',key:'vlShirtLabel',w:8},
  {k:'t5k',key:'vlT5Short',w:14},{k:'emName',key:'emTitle',w:24},{k:'emPhone',key:'emPhone',w:18},{k:'emRel',key:'selaColRel',w:14},
  {k:'share',key:'rshCol',w:12},{k:'pay',key:'colPayment',w:16},{k:'ticket',key:'vtColTicket',w:18},{k:'booked',key:'vrbColBooked',w:18},
  {k:'inAt',key:'vrbColIn',w:18},
];
const VRB_SETS={
  org:['seq','num','status','first','last','email','phone','gender','race','div','team','mate','share'], // the Arena race's organisers (2026-10-28)
  kamin:['seq','num','status','name','gender','dob','age','email','phone','race','div','team','mate','shirt','t5k','emName','emPhone','emRel','share','pay'],
  start:['seq','num','name','race','div','dist','team','mate'],
  shirts:['seq','num','name','gender','race','team','shirt'],
  contacts:['seq','num','name','phone','email','emName','emPhone','emRel'],
  pay:['seq','num','name','race','team','mate','pay','ticket','booked'],
};
// What each race kind offers in the builder: the Arena race has no T-shirts, 5 km times, tickets or receipts.
const VRB_AR_OFF=['shirt','t5k','dist','kamin','shirts','fShirt','fT5k'];
function _vrbAr(sid){const id=sid||(S._vrb&&S._vrb.sid);return !!id&&_isArena(_sessGet(id));} // sid: a print started outside the builder
const VRB_SETKEYS={org:'vrbSetOrg',kamin:'vlKaminBtn',start:'vrbSetStart',shirts:'vrbSetShirts',contacts:'vrbSetContacts',pay:'vrbSetPay'};
const VRB_SECS=[{k:'summary',key:'repOptSummary'},{k:'matrix',key:'vrbSecMatrix'},{k:'shirts',key:'vrbSecShirts'},{k:'teams',key:'vrbSecTeams'},{k:'pairs',key:'vrbSecPairs'},{k:'list',key:'vrbSecList'}];
const VRB_AGES=[[16,17],[18,24],[25,34],[35,44],[45,200]];
const VRB_SORTS=[['num','vlNumLabel'],['name','vrbSortName'],['nameZ','vrbSortNameZ'],['race','vlRaceLabel'],['div','vlDivLabel'],['young','vrbSortYoung'],
  ['old','vrbSortOld'],['t5k','vlT5Short'],['shirt','vlShirtLabel'],['early','vrbSortEarly'],['late','vrbSortLate'],['team','vlTeamCode']];
const VRB_GROUPS=[['none','vrbGNone'],['race','vlRaceLabel'],['div','vlDivLabel'],['racediv','vrbGRaceDiv'],['kind','vrbGKind'],['state','vrbFTeam'],['list','vrbGList']];
const VRB_TK={have:'vtColHave',paidtr:'vtColPaid',sent:'vtColSent',buy:'vtColBuy',none:'vtColNone'};
function _vrbDefaults(set){
  const s=VRB_SETS[set]?set:'kamin',cols={};VRB_COLS.forEach(c=>{cols[c.k]=VRB_SETS[s].includes(c.k)?1:0;});
  return{set:s,cols,secs:{summary:1,matrix:1,shirts:1,teams:1,pairs:1,list:1},flags:{withMate:1},
    fStatus:'all',fRace:'all',fDiv:'all',fGender:'all',fTeam:'all',fPay:'all',fTicket:'all',fShirt:'all',fT5k:'all',fShare:'all',fAge:'all',fMiss:'all',
    sort:'num',group:'none'};
}
function _vrbOpts(){
  if(!S._vrbO){
    let sv=null;try{sv=JSON.parse(localStorage.getItem('cq_vl_rep_opts')||'null');}catch(_){}
    const d=_vrbDefaults();
    S._vrbO=sv&&typeof sv==='object'?{...d,...sv,cols:{...d.cols,...(sv.cols||{})},secs:{...d.secs,...(sv.secs||{})},flags:{...d.flags,...(sv.flags||{})}}:d;
  }
  return S._vrbO;
}
function _vrbSave(){try{localStorage.setItem('cq_vl_rep_opts',JSON.stringify(_vrbOpts()));}catch(_){}}
function _vrbFilterDefs(sid){
  const ns=t('vrbNotSet'),all=['all',t('filterAll')],ar=_vrbAr(sid),s=_sessGet(sid),K=_rk(s);
  return[
    ['fStatus',t('filterStatus'),[all,['booked',t('vrbStBooked')],['notin',t('vrbStNotIn')],['in',t('tkStIn')],['done',t('vrbStDone')],['wl',t('statusWaitlist')]]],
    ['fRace',t('vlRaceLabel'),[all,...(ar?[]:[['singles',t('vrbAllSingles')],['doubles',t('vrbAllDoubles')]]),...K.races.map(r=>[r,_vlRaceTxt(r)]),['none',t('vlStNoRace')]]],
    ['fDiv',t('vlDivLabel'),[all,...(ar?[]:[['sprint',t('vrbSprint')],['full',t('vrbFull')]]),...K.divs.map(d=>[d,ar?_vlDivTxt(d):_vlDivTxt(d,s)+' · '+_vlKmTxt(d,s)]),['none',ns]]],
    ['fGender',t('genderLabel'),[all,['female',t('genderFemale')],['male',t('genderMale')],['none',ns]]],
    ['fTeam',t('vrbFTeam'),[all,['solo',t('vlStSolo')],['team',t('vlStTeam')],['wait',t('vlStWait')],['pair',t('vlStPair')],['none',t('vlStNoRace')]]],
    ['fPay',t('colPayment'),[all,['paid',t('paidLabel')],['unpaid',t('vrbUnpaid')],['transfer',t('vtColPaid')]]],
    ['fTicket',t(_vlKamin(s)?'vkStTitle':'vtColTicket'),_vlKamin(s)?[all,['have',t('defeRegColYes')],['none',t('defeRegColNo')]]:[all,...Object.keys(VRB_TK).map(k=>[k,t(VRB_TK[k])])]],
    ['fShirt',t('vlShirtLabel'),[all,...VL_SHIRTS.map(x=>[x,x]),['none',ns]]],
    ['fT5k',t('vlT5Short'),[all,...VL_T5K.map(x=>[x,_vlT5Txt(x)]),['none',ns]]],
    ['fShare',t('rshCol'),[all,['yes',t('repYes')],['no',t('rshNotYet')]]],
    ['fAge',t('vlAgeCol'),[all,...VRB_AGES.map(([a,b])=>[a+'-'+b,b>=200?a+'+':a+'–'+b]),['none',ns]]],
    ['fMiss',t('vrbFMiss'),[all,['any',t('vrbMissAny')],['em',t('emTitle')],['dob',t('birthDateLabel')],['gender',t('genderLabel')],...(ar?[]:[['shirt',t('vlShirtLabel')]]),['race',t('vlStNoRace')]]],
  ].filter(x=>!ar||!VRB_AR_OFF.includes(x[0]));
}
// The athletes of one Victory Lap session with their accounts' details, read from the server.
async function _vrbLoad(sid,quiet){
  const sess=_sessDisp(sid||S.sfSession);if(!sess||!_isRace(sess))return null;
  const hush=quiet||!!S._rxPrev; // the live preview says nothing, after its read too (_rxIn)
  const es=getQueue().filter(e=>e.sessionId===sess.id&&['waiting','active','done','waitlist'].includes(e.status));
  if(!es.length&&!quiet){toast(t('toastNoExport'),'warning');return null;}
  const ids=[...new Set(es.map(e=>e.customerId).filter(Boolean))],m=new Map();
  for(let i=0;i<ids.length;i+=150){
    let r;try{r=await sb.from('customers').select('id,name,email,phone,birth_date,gender,nationality,emergency_name,emergency_phone,emergency_relation').in('id',ids.slice(i,i+150));}catch(x){r={error:x};}
    if(!r||r.error){if(!hush)toast(t('errConnection'),'error');return null;}
    (r.data||[]).forEach(x=>m.set(x.id,x));
  }
  const day=String(sess.session_date||sess.id).slice(0,10);
  return{sess,rows:es.map(e=>{
    const c=m.get(e.customerId)||{},v=_vlOf(e)||{};
    return{e,c,v,age:_runAgeOn(c.birth_date,day),g:c.gender==='male'||c.gender==='female'?c.gender:'',state:_vlStateOf(e),
      st:e.status==='waitlist'?'wl':e.status==='done'?'done':e.status==='active'?'in':'notin',
      tk:{paid:'paidtr',sent:'sent',have:'have',buy:'buy'}[_vtStaffKey(e)]||'none'};
  })};
}
function _vrbOk(r,o){
  const v=r.v,e=r.e;
  if(o.fStatus!=='all'&&(o.fStatus==='booked'?r.st==='wl':o.fStatus!==r.st))return false;
  if(o.fRace!=='all'&&!(o.fRace==='singles'?VL_RACES.includes(v.race)&&!_vlIsDbl(v.race):o.fRace==='doubles'?_vlIsDbl(v.race):o.fRace==='none'?!VL_RACES.includes(v.race):v.race===o.fRace))return false;
  if(o.fDiv!=='all'&&!(o.fDiv==='sprint'?v.div==='so'||v.div==='se':o.fDiv==='full'?v.div==='op'||v.div==='el':o.fDiv==='none'?!VL_DIVS.includes(v.div):v.div===o.fDiv))return false;
  if(o.fGender!=='all'&&(o.fGender==='none'?!!r.g:r.g!==o.fGender))return false;
  if(o.fTeam!=='all'&&!(o.fTeam==='pair'?r.state==='pair'||r.state==='noteam':r.state===o.fTeam))return false;
  if(o.fPay!=='all'&&!(o.fPay==='paid'?!!e.paid:o.fPay==='unpaid'?!e.paid:!!e.paid&&e.pay_method==='transfer'))return false;
  if(o.fTicket!=='all'&&(_vlKamin(_sessGet(r.e.sessionId))?(r.tk==='have')!==(o.fTicket==='have'):r.tk!==o.fTicket))return false;
  if(o.fShirt!=='all'&&(o.fShirt==='none'?VL_SHIRTS.includes(v.shirt):v.shirt!==o.fShirt))return false;
  if(o.fT5k!=='all'&&(o.fT5k==='none'?VL_T5K.includes(v.t5k):v.t5k!==o.fT5k))return false;
  if(o.fShare!=='all'&&(o.fShare==='yes')!==!!e.shareAt)return false;
  if(o.fAge!=='all'){
    if(o.fAge==='none'){if(r.age!=null)return false;}
    else{const[a,b]=o.fAge.split('-').map(Number);if(r.age==null||r.age<a||r.age>b)return false;}
  }
  if(o.fMiss!=='all'){
    const miss={em:!r.c.emergency_phone,dob:!r.c.birth_date,gender:!r.g,shirt:!_isArena(_sessGet(e.sessionId))&&!VL_SHIRTS.includes(v.shirt),race:!VL_RACES.includes(v.race)};
    if(o.fMiss==='any'?!Object.values(miss).some(Boolean):!miss[o.fMiss])return false;
  }
  return true;
}
function _vrbIdx(a,x){const i=a.indexOf(x);return i<0?null:i;}
// The rows as units: a Doubles team (by its code) is one, every other athlete is one on their own.
function _vrbUnits(rows,o){
  const keep=new Set(rows.filter(r=>_vrbOk(r,o)).map(r=>r.e.id)),byTeam=new Map(),units=[];
  rows.forEach(r=>{
    const tm=_vlIsDbl(r.v.race)&&r.v.team;
    if(!tm){units.push({team:'',rows:[r]});return;}
    if(!byTeam.has(tm)){const u={team:tm,rows:[]};byTeam.set(tm,u);units.push(u);}
    byTeam.get(tm).rows.push(r);
  });
  return units.map(u=>{
    if(!u.rows.some(r=>keep.has(r.e.id)))return null;
    const rs=(o.flags.withMate?u.rows:u.rows.filter(r=>keep.has(r.e.id))).slice().sort((a,b)=>(a.e.queueNum||0)-(b.e.queueNum||0));
    const s=rs[0].state;
    return{team:u.team,full:u.rows.length>=2,rows:rs,kind:u.team?'team':(s==='pair'||s==='noteam')?'pair':'solo'};
  }).filter(Boolean);
}
function _vrbSortUnits(units,s){
  const dir=(s==='nameZ'||s==='old'||s==='late')?-1:1,coll=new Intl.Collator(S.lang||'en',{numeric:true,sensitivity:'base'});
  const key=r=>{const v=r.v;
    return s==='name'||s==='nameZ'?(r.c.name||r.e.name||''):s==='race'?_vrbIdx(VL_RACES,v.race):s==='div'?_vrbIdx(VL_DIVS,v.div)
      :s==='young'||s==='old'?r.age:s==='t5k'?_vrbIdx(VL_T5K,v.t5k):s==='shirt'?_vrbIdx(VL_SHIRTS,v.shirt)
      :s==='early'||s==='late'?(Date.parse(r.e.registeredAt||'')||null):s==='team'?(v.team||null):null;};
  const wl=u=>u.rows.every(r=>r.st==='wl')?1:0,nb=u=>wl(u)?(u.rows[0].e.waitlistNum||0):(u.rows[0].e.queueNum||0);
  return units.sort((a,b)=>{
    const x=key(a.rows[0]),y=key(b.rows[0]),bx=x==null||x==='',by=y==null||y==='';
    const c=bx||by?(bx===by?0:bx?1:-1):(typeof x==='string'?coll.compare(x,String(y)):x-y)*dir;
    return c||wl(a)-wl(b)||nb(a)-nb(b);
  });
}
function _vrbGroupOf(u,g){
  const v=u.rows[0].v,ri=_vrbIdx(VL_RACES,v.race),di=_vrbIdx(VL_DIVS,v.div);
  const race=_vlRaceTxt(v.race)||t('vlStNoRace'),div=di==null?t('vrbNotSet'):_vlDivKm(v.div,_sessGet(u.rows[0].e.sessionId));
  if(g==='race')return[ri??9,race];
  if(g==='div')return[di??9,div];
  if(g==='racediv')return[(ri??9)*10+(di??9),race+' · '+div];
  if(g==='kind')return u.team||_vlIsDbl(v.race)?[1,t('vrbDoubles')]:ri!=null?[0,t('vlStSolo')]:[2,t('vlStNoRace')];
  if(g==='state')return u.team?(u.full?[1,t('vlStTeam')]:[2,t('vlStWait')]):u.kind==='pair'?[3,t('vlStPair')]:ri!=null?[0,t('vlStSolo')]:[4,t('vlStNoRace')];
  if(g==='list')return u.rows.every(r=>r.st==='wl')?[1,t('statusWaitlist')]:[0,t('anFunnelBooked')];
  return[0,''];
}
// What goes on the sheet: the groups in order, each with its units (Singles, then those wanting a partner, then
// the teams, each block in the picked sort), the rows numbered 1..N down the whole sheet, and the columns.
function _vrbBuild(d,o){
  const units=_vrbSortUnits(_vrbUnits(d.rows,o),o.sort),gs=new Map();
  units.forEach(u=>{const[ord,lbl]=_vrbGroupOf(u,o.group),k=o.group==='none'?'':ord+'|'+lbl;if(!gs.has(k))gs.set(k,{ord,lbl:o.group==='none'?'':lbl,units:[]});gs.get(k).units.push(u);});
  const bo=u=>u.team?2:u.kind==='pair'?1:0;
  const groups=[...gs.values()].sort((a,b)=>a.ord-b.ord);
  groups.forEach(g=>{g.units=g.units.map((u,i)=>[u,i]).sort((a,b)=>bo(a[0])-bo(b[0])||a[1]-b[1]).map(x=>x[0]);});
  let n=0;const ord=[];groups.forEach(g=>g.units.forEach(u=>{ord.push(u);u.rows.forEach(r=>{r.seq=++n;});}));
  const ar=_isArena(d.sess),cols=VRB_COLS.filter(c=>o.cols[c.k]&&!(ar&&VRB_AR_OFF.includes(c.k)));
  return{groups,units:ord,rows:ord.flatMap(u=>u.rows),cols:cols.length?cols:VRB_COLS.filter(c=>c.k==='name')};
}
function _vrbMateTxt(r,u){
  if(!_vlIsDbl(r.v.race))return'';
  const m=u&&u.rows.find(x=>x!==r)||(_vlMate(r.e)&&{c:{},e:_vlMate(r.e)});
  return m?(m.c.name||_vlName(m.e)):t(r.state==='wait'?'vlStWait':'vlStPair');
}
function _vrbCell(k,r,u){
  const e=r.e,c=r.c,v=r.v;
  switch(k){
    case'seq':return r.seq;
    case'num':return'#'+(e.queueNum||'');
    case'status':return r.st==='wl'?(t('statusWaitlist')+(e.waitlistNum?' '+e.waitlistNum:'')):t({notin:'anFunnelBooked',in:'tkStIn',done:'vrbStDone'}[r.st]);
    case'name':return c.name||e.name||'';
    case'first':return v.first||_splitName(c.name||e.name||'').first; // the Arena race: as the athlete typed it
    case'last':return v.first?v.last||'':_splitName(c.name||e.name||'').last;
    case'gender':return r.g==='female'?t('genderFemale'):r.g==='male'?t('genderMale'):'';
    case'dob':return c.birth_date?String(c.birth_date).slice(0,10).split('-').reverse().join('/'):'';
    case'age':return r.age!=null?r.age:'';
    case'nat':return c.nationality?nationalityLabel(c.nationality):'';
    case'email':return v.email||c.email||e.email||'';
    case'phone':return v.phone||c.phone||e.phone||'';
    case'race':return _vlRaceTxt(v.race);
    case'div':return _vlDivTxt(v.div,r.e);
    case'dist':return _vlKmTxt(v.div,r.e);
    case'team':return v.team&&_vlIsDbl(v.race)?v.team:'';
    case'mate':return _vrbMateTxt(r,u);
    case'shirt':return v.shirt||'';
    case't5k':return _vlT5Txt(v.t5k);
    case'emName':return c.emergency_phone?c.emergency_name||'':'';
    case'emPhone':return c.emergency_phone||'';
    case'emRel':return c.emergency_phone&&EM_RELS.includes(c.emergency_relation)?t('emRel_'+c.emergency_relation):'';
    case'share':return e.shareAt?t('repYes'):t('rshNotYet');
    case'pay':return e.paid?t(e.pay_method==='transfer'?'vtColPaid':'paidLabel'):t('vrbUnpaid');
    case'ticket':return _vtStaffLbl({paidtr:'paid'}[r.tk]||r.tk,_sessGet(r.e.sessionId)); // a date paid on the organiser's website: Registered / Not registered (2026-12-30)
    case'booked':return e.registeredAt?fmtStamp(e.registeredAt):'';
    case'inAt':return e.checkedInAt?fmtStamp(e.checkedInAt):'';
  }
  return'';
}
// A team's heading line: its code, race, division and whether the partner has joined.
function _vrbTeamHead(u){
  const v=u.rows[0].v,divs=[...new Set(u.rows.map(r=>r.v.div).filter(Boolean))];
  return[t('vlDblTeam')+' '+u.team,_vlRaceTxt(v.race),divs.map(d=>_vlDivKm(d,_sessGet(u.rows[0].e.sessionId))).join(' / ')||t('vrbNotSet'),t(u.full?'vlStTeam':'vlStWait')].join(' · ');
}
// The counts the summary, the races-by-division table and the T-shirt table share (the rows on the sheet).
function _vrbTally(rows){
  const races=VL_RACES.filter(r=>rows.some(x=>x.v.race===r)),noRace=rows.some(x=>!VL_RACES.includes(x.v.race));
  const rc=[...races.map(r=>[r,_vlRaceTxt(r)]),...(noRace?[['',t('vlStNoRace')]]:[])];
  const inR=(x,r)=>r?x.v.race===r:!VL_RACES.includes(x.v.race);
  const divs=[...VL_DIVS.filter(d=>rows.some(x=>x.v.div===d)).map(d=>[d,_vlDivKm(d,rows[0]&&_sessGet(rows[0].e.sessionId))]),...(rows.some(x=>!VL_DIVS.includes(x.v.div))?[['',t('vrbNotSet')]]:[])];
  const inD=(x,d)=>d?x.v.div===d:!VL_DIVS.includes(x.v.div);
  const sizes=[...VL_SHIRTS.filter(s=>rows.some(x=>x.v.shirt===s)).map(s=>[s,s]),...(rows.some(x=>!VL_SHIRTS.includes(x.v.shirt))?[['',t('vrbNotSet')]]:[])];
  const inS=(x,s)=>s?x.v.shirt===s:!VL_SHIRTS.includes(x.v.shirt);
  const grid=(keys,inK)=>keys.map(([k,l])=>[l,...rc.map(([r])=>rows.filter(x=>inK(x,k)&&inR(x,r)).length),rows.filter(x=>inK(x,k)).length]);
  const total=[t('repTotal'),...rc.map(([r])=>rows.filter(x=>inR(x,r)).length),rows.length];
  return{head:rc.map(x=>x[1]),matrix:grid(divs,inD),shirts:grid(sizes,inS),total};
}
function _vrbTeams(units){return units.filter(u=>u.team);}
function _vrbPairs(units){return units.filter(u=>u.kind==='pair'||(u.team&&!u.full));}
function _vrbLabel(o,s){return o.set?t(VRB_SETKEYS[o.set]):_isArena(s)?_evName(s):t('vrbTitle');}
function _vrbHtml(d,o,b){
  const tile=(n,l)=>`<div class="total-item"><span class="total-num">${n}</span><span class="total-lbl">${esc(l)}</span></div>`;
  const cell=v=>`<bdi>${esc(String(v))||'—'}</bdi>`;
  const tbl=(head,rows,cls)=>`<table><thead><tr>${head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr${r.cls?` class="${r.cls}"`:''}>${r.cells.map((v,i)=>`<td${i===0&&cls?` class="${cls}"`:''}>${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const rows=b.rows,tm=_vrbTeams(b.units),T=_vrbTally(rows),out=[];
  if(o.secs.summary){
    const bk=rows.filter(r=>r.st!=='wl');
    out.push(`<div class="totals">${tile(bk.length,t('anFunnelBooked'))}${VL_RACES.filter(r=>bk.some(x=>x.v.race===r)).map(r=>tile(bk.filter(x=>x.v.race===r).length,_vlRaceTxt(r))).join('')}
      ${tm.length?tile(tm.filter(u=>u.full).length,t('vlStTeam'))+tile(tm.filter(u=>!u.full).length,t('vlStWait')):''}${tile(rows.length-bk.length,t('waitlistLabel'))}</div>`);
  }
  if(o.secs.matrix&&rows.length)out.push(`<h2>${t('vrbSecMatrix')}</h2>${tbl([t('vlDivLabel'),...T.head,t('repTotal')],[...T.matrix.map(c=>({cells:c})),{cls:'rp-b8',cells:T.total}],'rp-name')}`);
  if(o.secs.shirts&&rows.length&&!_isArena(d.sess))out.push(`<h2>${t('vrbSecShirts')}</h2>${tbl([t('vlShirtLabel'),...T.head,t('repTotal')],[...T.shirts.map(c=>({cells:c})),{cls:'rp-b8',cells:T.total}],'rp-name')}`);
  if(o.secs.teams&&tm.length)out.push(`<h2>${t('vrbSecTeams')} · ${tm.length}</h2>${tbl([t('vlTeamCode'),t('vlRaceLabel'),t('vlDivLabel'),t('vrbAth1'),t('vrbAth2'),t('colStatus')],
    tm.map(u=>({cells:[u.team,_vlRaceTxt(u.rows[0].v.race),[...new Set(u.rows.map(r=>_vlDivTxt(r.v.div,r.e)).filter(Boolean))].join(' / '),
      ...[0,1].map(i=>u.rows[i]?`#${u.rows[i].e.queueNum||''} ${u.rows[i].c.name||u.rows[i].e.name||''}`:''),t(u.full?'vlStTeam':'vlStWait')]})),'rp-b7')}`);
  const pr=_vrbPairs(b.units).flatMap(u=>u.rows);
  if(o.secs.pairs&&pr.length)out.push(`<h2>${t('vrbSecPairs')} · ${pr.length}</h2>${tbl([t('vlNumLabel'),t('nameLabel'),t('genderLabel'),t('vlRaceLabel'),t('vlDivLabel'),t('phoneNum'),t('colStatus')],
    pr.map(r=>({cells:['#'+(r.e.queueNum||''),r.c.name||r.e.name||'',_vrbCell('gender',r),_vlRaceTxt(r.v.race),_vlDivTxt(r.v.div,r.e),_vrbCell('phone',r),r.v.team?`${t('vlStWait')} · ${r.v.team}`:t('vlStPair')]})),'rp-b7')}`);
  if(o.secs.list){
    const ci=b.cols.map(c=>c.k),cls=k=>k==='seq'?' class="rp-seq"':k==='num'?' class="rp-b7"':k==='name'?' class="rp-name"':'';
    const tr=(r,u,mate)=>`<tr class="${[r.st==='wl'?'rp-wl':'',mate?'rp-mate':''].filter(Boolean).join(' ')}">${ci.map(k=>`<td${cls(k)}>${cell(_vrbCell(k,r,u))}</td>`).join('')}</tr>`;
    const head=(txt,team)=>`<tr class="rp-grp${team?' rp-team':''}"><td colspan="${ci.length}"><bdi>${esc(txt)}</bdi></td></tr>`;
    const anyWl=rows.some(r=>r.st==='wl');
    if(anyWl)out.push(`<div class="rp-salesline"><span class="rp-wl-key"></span> ${t('selaWlKey')}</div>`);
    b.groups.forEach(g=>{
      const n=g.units.reduce((a,u)=>a+u.rows.length,0),solo=g.units.filter(u=>u.kind==='solo'),pair=g.units.filter(u=>u.kind==='pair'),teams=_vrbTeams(g.units);
      const heads=teams.length>0||(solo.length&&pair.length);
      let body='';
      if(solo.length)body+=(heads?head(`${t('vlStSolo')} · ${solo.length}`):'')+solo.map(u=>tr(u.rows[0],u)).join('');
      if(pair.length)body+=(heads?head(`${t('vlStPair')} · ${pair.length}`):'')+pair.map(u=>tr(u.rows[0],u)).join('');
      body+=teams.map(u=>head(_vrbTeamHead(u),1)+u.rows.map(r=>tr(r,u,1)).join('')).join('');
      out.push(`${g.lbl?`<h2>${esc(g.lbl)} · ${n}</h2>`:(out.length?`<h2>${t('vrbSecList')} · ${n}</h2>`:'')}<table><thead><tr>${b.cols.map(c=>`<th>${esc(t(c.key))}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`);
    });
  }
  return out.join('\n')||`<div class="rp-none">${t('vrbNoRows')}</div>`;
}
// The workbook: one sheet per table, each a stored (uncompressed) zip part. Styles: 0 plain, 1 the heading row,
// 2 the waitlist, 3 and 4 a team's two tints (every other team), 5 a bold line (a total).
function _vrbXlsx(sheets,fname,ok){
  if(ok!==1&&_biz('reauth_on',false)===true&&(sheets||[]).some(x=>_piiCols(x&&x.head).length)){_reauth().then(y=>{if(y)_vrbXlsx(sheets,fname,1);});return;} // as _downloadCsv
  const X=v=>String(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F￾￿]/g,'').replace(/[<>&"]/g,c=>'&#'+c.charCodeAt(0)+';');
  const col=i=>(i>=26?String.fromCharCode(64+Math.floor(i/26)):'')+String.fromCharCode(65+i%26);
  const O='http://schemas.openxmlformats.org/',M=O+'spreadsheetml/2006/main',R=O+'officeDocument/2006/relationships',H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rel=(id,ty,to)=>`<Relationship Id="${id}" Type="${R}/${ty}" Target="${to}"/>`,ov=(p,ty)=>`<Override PartName="/${p}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${ty}+xml"/>`;
  const fill=c=>`<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/></patternFill></fill>`,xf=(f,fi)=>`<xf numFmtId="0" fontId="${f}" fillId="${fi}" borderId="0" applyFont="1" applyFill="1"/>`;
  const used=new Set(),nm=s=>{let n=String(s).replace(/[\[\]:*?\/\\]/g,' ').slice(0,31)||'Sheet';while(used.has(n))n=n.slice(0,28)+' '+used.size;used.add(n);return n;};
  const sheet=sh=>{const rows=[sh.head,...sh.rows],st=[1,...sh.st];
    return`${H}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"${_isRtl()?' rightToLeft="1"':''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${sh.widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r,i)=>`<row r="${i+1}">${r.map((v,j)=>typeof v==='number'?`<c r="${col(j)}${i+1}" s="${st[i]}"><v>${v}</v></c>`:`<c r="${col(j)}${i+1}" s="${st[i]}" t="inlineStr"><is><t>${X(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData>${sh.filter?`<autoFilter ref="A1:${col(sh.head.length-1)}${rows.length}"/>`:''}</worksheet>`;};
  const files=[
    ['[Content_Types].xml',`${H}<Types xmlns="${O}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${ov('xl/workbook.xml','sheet.main')}${sheets.map((_,i)=>ov(`xl/worksheets/sheet${i+1}.xml`,'worksheet')).join('')}${ov('xl/styles.xml','styles')}</Types>`],
    ['_rels/.rels',`${H}<Relationships xmlns="${O}package/2006/relationships">${rel('rId1','officeDocument','xl/workbook.xml')}</Relationships>`],
    ['xl/workbook.xml',`${H}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${sheets.map((sh,i)=>`<sheet name="${X(nm(sh.name))}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels',`${H}<Relationships xmlns="${O}package/2006/relationships">${sheets.map((_,i)=>rel('rId'+(i+1),'worksheet',`worksheets/sheet${i+1}.xml`)).join('')}${rel('rId'+(sheets.length+1),'styles','styles.xml')}</Relationships>`],
    ['xl/styles.xml',`${H}<styleSheet xmlns="${M}"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('0D0D0D')}${fill('FEF3C7')}${fill('E3EEE6')}${fill('CFE0D4')}</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>${xf(1,2)}${xf(0,3)}${xf(0,4)}${xf(0,5)}${xf(2,0)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((sh,i)=>[`xl/worksheets/sheet${i+1}.xml`,sheet(sh)]),
  ];
  const enc=new TextEncoder(),tb=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;tb[n]=c>>>0;}
  const le=f=>{const u=new Uint8Array(f.reduce((a,x)=>a+x[1],0)),v=new DataView(u.buffer);let o=0;for(const[x,z]of f){if(z===4)v.setUint32(o,x,true);else v.setUint16(o,x,true);o+=z;}return u;};
  const out=[],cd=[];let off=0,cds=0;
  for(const[nmf,txt]of files){
    const b=enc.encode(txt),n=enc.encode(nmf);let c=-1;for(const x of b)c=tb[(c^x)&255]^(c>>>8);c=(c^-1)>>>0;
    const lh=le([[0x04034b50,4],[20,2],[0,2],[0,2],[0,2],[33,2],[c,4],[b.length,4],[b.length,4],[n.length,2],[0,2]]);
    const ch=le([[0x02014b50,4],[20,2],[20,2],[0,2],[0,2],[0,2],[33,2],[c,4],[b.length,4],[b.length,4],[n.length,2],[0,2],[0,2],[0,2],[0,2],[0,4],[off,4]]);
    out.push(lh,n,b);cd.push(ch,n);off+=lh.length+n.length+b.length;cds+=ch.length+n.length;
  }
  const blob=new Blob([...out,...cd,le([[0x06054b50,4],[0,2],[0,2],[files.length,2],[files.length,2],[cds,4],[off,4],[0,2]])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=fname;a.rel='noopener';
  document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},4000);
}
async function printVlReport(sid,opts){
  const win=null; // the report opens in the viewer inside the site (2026-11-13): no window to open on the tap
  if(!opts)_vrbDropStale(sid||S.sfSession);
  const cx=_rxCtx(),o=opts||_vrbOpts(),d=await _vrbLoad(sid,cx.prev);
  return _rxIn(cx,()=>{ // a preview's own, or the staffer's (bug hunt 2026-11-18)
  if(!d){try{win&&win.close();}catch(_){}return;}
  const b=_vrbBuild(d,o),s=d.sess,what=_vrbLabel(o,s);
  const html=_reportShell({rid:'vl',kind:esc(what),title:`${shortDate(s.session_date||s.id)} &middot; ${esc(_evName(s))}`,
    refNo:'MM-RPT-'+String(s.session_date||s.id).slice(2,10).replace(/-/g,'')+'-VL',maxWidth:b.cols.length>12?'1500px':'1180px',body:_vrbHtml(d,o,b)});
  logAction(_lgw(()=>t('logPrintedReport')));_piiExport(what,b.rows.length,_vrbPii(o,b,0),'print');
  if(_openReport(html,1300,760,win)===null)toast(t('repPopupBlocked'),'info');
  });
}
// What personal data the sheet carries: the ticked columns, and the phone the Still need a partner table always writes (and in
// Excel the phone and email of the Teams sheet), so a Start list with them is recorded too (bug hunt 2026-11-18, app36-1).
function _vrbPii(o,b,xl){
  const f=_piiCols(b.cols.map(c=>t(c.key))),add=k=>{if(!f.includes(k))f.push(k);};
  if(xl&&o.secs.teams&&_vrbTeams(b.units).length){add('phone');add('email');}
  if(o.secs.pairs&&_vrbPairs(b.units).some(u=>u.rows.length))add('phone');
  return f;
}
async function exportVlXlsx(sid,opts){
  if(!_can('export')){toast(t('capNoExport'),'error');return;} // a file of athletes' contacts: export's gate and its access hours, as every other file (full review 2026-12-22, app55-1)
  if(!opts)_vrbDropStale(sid||S.sfSession);
  const o=opts||_vrbOpts(),d=await _vrbLoad(sid);if(!d)return;
  const b=_vrbBuild(d,o),what=_vrbLabel(o,d.sess),grp=o.group!=='none',sheets=[];
  if(o.secs.list||!(o.secs.teams||o.secs.matrix||o.secs.shirts||o.secs.pairs)){
    // the athletes in the sheet's order: a team's partners on neighbouring rows, every other team in a second tint
    const rows=[],st=[],dbl=b.units.some(u=>u.team);let ti=0; // dbl: a Doubles team column, so a team reads as one on any sort
    b.groups.forEach(g=>g.units.forEach(u=>{const tint=u.team?3+(ti++%2):0;
      u.rows.forEach(r=>{rows.push([...(grp?[g.lbl]:[]),...(dbl?[u.team?t('vlDblTeam')+' '+u.team:'']:[]),...b.cols.map(c=>_vrbCell(c.k,r,u))]);st.push(r.st==='wl'?2:tint);});}));
    sheets.push({name:t('vlTabAthletes'),head:[...(grp?[t('vrbGroup')]:[]),...(dbl?[t('vlDblTeam')]:[]),...b.cols.map(c=>t(c.key))],widths:[...(grp?[22]:[]),...(dbl?[20]:[]),...b.cols.map(c=>c.w)],rows,st,filter:1});
  }
  const tm=_vrbTeams(b.units);
  if(o.secs.teams&&tm.length){
    const one=(r,f)=>r?_vrbCell(f,r):'';
    sheets.push({name:t('vlTabTeams'),filter:1,widths:[12,18,16,16,10,28,16,30,8,10,28,16,30,8],
      head:[t('vlTeamCode'),t('vlRaceLabel'),t('vlDivLabel'),t('colStatus'),...[t('vrbAth1'),t('vrbAth2')].flatMap(a=>[`${a} · ${t('vlNumLabel')}`,`${a} · ${t('nameLabel')}`,`${a} · ${t('phoneNum')}`,`${a} · ${t('repColEmail')}`,`${a} · ${t('vlShirtLabel')}`])],
      rows:tm.map(u=>[u.team,_vlRaceTxt(u.rows[0].v.race),[...new Set(u.rows.map(r=>_vlDivTxt(r.v.div,r.e)).filter(Boolean))].join(' / '),t(u.full?'vlStTeam':'vlStWait'),
        ...[0,1].flatMap(i=>{const r=u.rows[i];return[r?'#'+(r.e.queueNum||''):'',one(r,'name'),one(r,'phone'),one(r,'email'),one(r,'shirt')];})]),
      st:tm.map(u=>u.full?0:2)});
  }
  const pr=_vrbPairs(b.units).flatMap(u=>u.rows);
  if(o.secs.pairs&&pr.length)sheets.push({name:t('vrbSecPairs'),filter:1,widths:[10,28,10,18,14,18,24],
    head:[t('vlNumLabel'),t('nameLabel'),t('genderLabel'),t('vlRaceLabel'),t('vlDivLabel'),t('phoneNum'),t('colStatus')],
    rows:pr.map(r=>['#'+(r.e.queueNum||''),_vrbCell('name',r),_vrbCell('gender',r),_vlRaceTxt(r.v.race),_vlDivTxt(r.v.div,r.e),_vrbCell('phone',r),r.v.team?`${t('vlStWait')} · ${r.v.team}`:t('vlStPair')]),st:pr.map(()=>0)});
  const sh=o.secs.shirts&&!_isArena(d.sess); // no T-shirts in the Arena race
  if((o.secs.matrix||sh)&&b.rows.length){
    const T=_vrbTally(b.rows),rows=[],st=[],add=(r,s)=>{rows.push(r);st.push(s);};
    if(o.secs.matrix){T.matrix.forEach(r=>add(r,0));add(T.total,5);}
    if(o.secs.matrix&&sh){add([],0);add([t('vlShirtLabel'),...T.head,t('repTotal')],5);}
    if(sh){T.shirts.forEach(r=>add(r,0));add(T.total,5);}
    sheets.push({name:t('vrbSheetSum'),head:[o.secs.matrix?t('vlDivLabel'):t('vlShirtLabel'),...T.head,t('repTotal')],widths:[24,...T.head.map(()=>16),10],rows,st});
  }
  if(!sheets.length){toast(t('vrbNoRows'),'warning');return;}
  _piiExport(what,b.rows.length,_vrbPii(o,b,1),'export');
  _vrbXlsx(sheets,`${_isArena(d.sess)?'arena-heros':'victory-lap'}_${String(d.sess.session_date||d.sess.id).slice(0,10)}_${o.set||'report'}.xlsx`);
  try{logAction(_lgw(()=>_tnk('logCsvExport',b.rows.length,1).replace('{0}',what).replace('{1}',String(b.rows.length))));}catch(_){}
}
// Payments with their receipts (the owner, 2026-10-25: "an option to print ... all payment attachments and names
// and details for victory lap participants"): the builder's filters, sort, grouping and columns, one card per
// athlete with the ticked details, the payment and the receipt picture (vl_receipts, read here, 20 at a time);
// a Doubles team is one block headed Doubles team with its code, the partners side by side.
async function printVlReceipts(sid){
  const win=null; // the report opens in the viewer inside the site (2026-11-13)
  _vrbDropStale(sid||S.sfSession); // the Bookings bar prints without opening the builder: a pick saved for the other race kind goes too
  const o=_vrbOpts(),d=await _vrbLoad(sid);
  if(!d){try{win&&win.close();}catch(_){}return;}
  const b=_vrbBuild(d,o),s=d.sess,have=b.rows.filter(r=>r.e.vlReceiptAt),img=new Map();
  // The pictures already read for this session stay in memory (full review 2026-12-22, app55-4): a print after a change of
  // sort or grouping read every picture from the database again. Only a receipt not held yet, or uploaded again since
  // (vlReceiptAt), is read; another session, or another staff account on this device, starts empty.
  let _ck=String(s.id)+'|';try{_ck+=localStorage.getItem('cq_role_uid')||'';}catch(_){}
  if(!S._vlRc||S._vlRc.k!==_ck)S._vlRc={k:_ck,m:new Map()};
  const _rc=S._vlRc.m,_at=new Map(have.map(r=>[String(r.e.id),String(r.e.vlReceiptAt)]));
  const ids=have.filter(r=>{const c=_rc.get(String(r.e.id));return !c||c.at!==String(r.e.vlReceiptAt);}).map(r=>r.e.id);
  for(let i=0;i<ids.length;i+=20){
    let r;try{r=await sb.from('vl_receipts').select('entry_id,img').in('entry_id',ids.slice(i,i+20));}catch(x){r={error:x};}
    if(!r||r.error){toast(t('errConnection'),'error');try{win&&win.close();}catch(_){}return;}
    (r.data||[]).forEach(x=>{if(/^data:image\/(jpeg|png|webp);base64,/.test(x.img||'')&&_at.has(String(x.entry_id)))_rc.set(String(x.entry_id),{at:_at.get(String(x.entry_id)),img:x.img});});
  }
  have.forEach(r=>{const c=_rc.get(String(r.e.id));if(c&&c.at===String(r.e.vlReceiptAt))img.set(r.e.id,c.img);});
  const cols=b.cols.filter(c=>!['seq','pay','ticket'].includes(c.k));
  const card=(r,u)=>{const e=r.e,pic=img.get(e.id);
    return`<div class="vrc-card"><div class="vrc-name"><bdi>${r.seq}. #${esc(String(e.queueNum||''))} ${esc(r.c.name||e.name||'')}</bdi></div>
      <dl class="vrc-dl">${cols.filter(c=>!['num','name'].includes(c.k)).map(c=>{const v=_vrbCell(c.k,r,u);return v===''||v==null?'':`<dt>${esc(t(c.key))}</dt><dd><bdi>${esc(String(v))}</bdi></dd>`;}).join('')}
        <dt>${esc(t('colPayment'))}</dt><dd>${esc(_vrbCell('pay',r,u))}</dd>
        <dt>${esc(t('vtColTicket'))}</dt><dd>${esc(_vrbCell('ticket',r,u))}</dd></dl>
      ${pic?`<img class="vrc-img" src="${esc(pic)}" alt="${esc(t('vtRcptLabel'))}">`:`<div class="vrc-none">${esc(t('vrbRcNone'))}</div>`}</div>`;};
  const n=b.rows.length,withPic=b.rows.filter(r=>img.has(r.e.id)).length,paid=b.rows.filter(r=>r.e.paid).length;
  const tile=(v,l)=>`<div class="total-item"><span class="total-num">${v}</span><span class="total-lbl">${esc(l)}</span></div>`;
  const body=`<div class="totals">${tile(n,t('vlTabAthletes'))}${tile(paid,t('paidLabel'))}${tile(n-paid,t('vrbUnpaid'))}${tile(withPic,t('vtRcptLabel'))}${tile(_vrbTeams(b.units).length,t('vlTabTeams'))}</div>
    ${b.groups.map(g=>`${g.lbl?`<h2>${esc(g.lbl)}</h2>`:''}${g.units.map(u=>u.team
      ?`<div class="vrc-team"><div class="vrc-team-h"><bdi>${esc(_vrbTeamHead(u))}</bdi></div><div class="vrc-pair">${u.rows.map(r=>card(r,u)).join('')}</div></div>`
      :`<div class="vrc-solo">${card(u.rows[0],u)}</div>`).join('')}`).join('')||`<div class="rp-none">${t('vrbNoRows')}</div>`}`;
  const html=_reportShell({rid:'vlrc',kind:esc(t('vrbRcTitle')),title:`${shortDate(s.session_date||s.id)} &middot; ${esc(_evName(s))}`,
    refNo:'MM-RPT-'+String(s.session_date||s.id).slice(2,10).replace(/-/g,'')+'-VLR',maxWidth:'1100px',body});
  logAction(_lgw(()=>t('logPrintedReport')));_piiExport(t('vrbRcTitle'),n,_piiCols(cols.map(c=>t(c.key))),'print');
  if(_openReport(html,1100,760,win)===null)toast(t('repPopupBlocked'),'info');
}
function printKaminReport(sid){return printVlReport(sid,_vrbDefaults(_isArena(_sessGet(sid||S.sfSession))?'org':'kamin'));} // the Arena race: the organisers' set
function exportKaminXlsx(sid){return exportVlXlsx(sid,_vrbDefaults(_isArena(_sessGet(sid||S.sfSession))?'org':'kamin'));}
// The builder's dialog.
function _vrbOpen(sid){
  sid=sid||S.sfSession;const s=_sessGet(sid);if(!s||!_isRace(s))return;
  _vlClose();S._vrb={sid,d:null};
  {const o=_vrbOpts(),ar=_isArena(s);if(ar?VRB_AR_OFF.includes(o.set):o.set==='org'){const d=_vrbDefaults(ar?'org':'kamin');o.set=d.set;o.cols=d.cols;}} // each kind opens on a set of its own
  _vrbDropStale();
  _vrbPaint();
  _vrbLoad(sid,true).then(d=>{if(S._vrb&&S._vrb.sid===sid){S._vrb.d=d;_vrbCount();}});
}
// The picks are shared by every race on this device. One this race kind does not offer (a T-shirt size, a 5 km
// time, a Victory Lap race or division, saved on a VL night and then the Arena race opened) is not on screen and
// its select reads "All", yet _vrbOk still applied it and emptied the report. It goes back to "All", the sort
// to the number (as _accDropStale does for the account builder).
function _vrbDropStale(sid){
  const o=_vrbOpts(),defs=_vrbFilterDefs(sid),ar=_vrbAr(sid);let drop=false;
  Object.keys(_vrbDefaults()).filter(k=>/^f[A-Z]/.test(k)).forEach(k=>{
    if(o[k]!=='all'&&!defs.some(([dk,,ops])=>dk===k&&ops.some(op=>op[0]===o[k]))){o[k]='all';drop=true;}
  });
  if(!VRB_SORTS.some(([v])=>v===o.sort&&(!ar||!VRB_AR_OFF.includes(v)))){o.sort='num';drop=true;}
  if(drop)_vrbSave();
}
function _on_vrb_bd(event,el){if(event.target===el)_closePrintOpts();}
function _vrbCountTxt(){
  const st=S._vrb;if(!st||!st.d)return`${t('vrbCountLbl')}: …`;
  const b=_vrbBuild(st.d,_vrbOpts());
  return`${t('vrbCountLbl')}: <span class="rpt-c-text">${b.rows.length}</span> / ${st.d.rows.length} · ${t('vlTabTeams')}: <span class="rpt-c-text">${_vrbTeams(b.units).length}</span>`;
}
function _vrbCount(){const el=document.getElementById('vrb-count');if(el)el.innerHTML=_vrbCountTxt();}
function _vrbToggle(kind,k){
  const o=_vrbOpts();o[kind][k]=o[kind][k]?0:1;
  if(kind==='cols'){o.set='';document.querySelectorAll('#print-opts-modal [data-vrb-set]').forEach(x=>{x.className='btn-sm btn-secondary';x.setAttribute('aria-pressed','false');});}
  _vrbSave();_repPaintRow(kind,k,o[kind][k],_vrbPaint);_vrbCount();
}
function _vrbSet(k,v){const o=_vrbOpts();o[k]=v;_vrbSave();_vrbCount();_rbAgain();}
function _vrbUseSet(k){const o=_vrbOpts(),d=_vrbDefaults(k);o.set=k;o.cols=d.cols;_vrbSave();_vrbPaint();}
function _vrbReset(){S._vrbO=_vrbDefaults(_vrbAr()?'org':'kamin');_vrbSave();_vrbPaint();} // the Arena race: back to the organisers' set, as _vrbOpen
function _vrbPaint(){
  const st=S._vrb;if(!st)return;const s=_sessGet(st.sid);if(!s)return;
  const m=document.getElementById('print-opts-modal'),o=_vrbOpts();
  const row=(kind,k,label)=>`<button type="button" data-rep="${kind}:${k}" aria-pressed="${o[kind][k]?'true':'false'}" data-on-click="${_on("_vrbToggle",kind,k)}" class="rpt-row-b">${_artIcon(o[kind][k]?'boxOn':'boxOff',15)}<span>${esc(label)}</span></button>`;
  const sel=(k,opts,lbl)=>`<select class="filter-select rpt-w100" aria-label="${esc(lbl)}" data-on-change="${_on("_vrbSet",k,_P("value"))}">${opts.map(([v,l])=>`<option value="${esc(v)}"${o[k]===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
  const fld=(lbl,html)=>`<label class="rpt-fld">${esc(lbl)}${html}</label>`;
  const keep=m.querySelector('.modal-box'),sc=keep?keep.scrollTop:0;
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_vrb_bd",_EV,_EL)}">
    <div class="modal-box rpt-w640" role="dialog" aria-modal="true" aria-labelledby="dlgt-vrb">
      <div class="modal-title" id="dlgt-vrb">${_vrbAr()?`${esc(_evName(s))} · ${t('vrbBtn')}`:t('vrbTitle')}</div>
      ${_rbBar('vl',{get:()=>_vrbOpts(),set:o=>{const d=_vrbDefaults();S._vrbO={...d,...o,cols:{...d.cols,...(o.cols||{})},secs:{...d.secs,...(o.secs||{})},flags:{...d.flags,...(o.flags||{})}};_vrbSave();_vrbPaint();},print:()=>printVlReport(st.sid),reopen:()=>_vrbPaint()})}
      <div class="rpt-sub">${esc(_evName(s))} · ${esc(shortDate(s.session_date||s.id))}. ${t('vrbSub')}</div>
      <div class="rpt-lbl4">${t('vrbStartFrom')}</div>
      <div class="rr-presets">${Object.keys(VRB_SETS).filter(k=>_vrbAr()?!VRB_AR_OFF.includes(k):k!=='org').map(k=>`<button type="button" data-vrb-set="${k}" class="btn-sm ${o.set===k?'btn-primary':'btn-secondary'}" aria-pressed="${o.set===k?'true':'false'}" data-on-click="${_on("_vrbUseSet",k)}">${esc(t(VRB_SETKEYS[k]))}</button>`).join('')}</div>
      <div class="rpt-lbl4">${t('repOptCols')}</div>
      <div class="rpt-gridf2">${VRB_COLS.filter(c=>!_vrbAr()||!VRB_AR_OFF.includes(c.k)).map(c=>row('cols',c.k,t(c.key))).join('')}</div>
      <div class="rpt-lbl4">${t('repOptSections')}</div>
      <div class="rpt-gridf2">${VRB_SECS.filter(c=>!_vrbAr()||!VRB_AR_OFF.includes(c.k)).map(c=>row('secs',c.k,t(c.key))).join('')}</div>
      <div class="rpt-lbl6">${t('repOptFilters')}</div>
      ${(fl=>`<div class="rpt-gridf8">${fl(_vrbFilterDefs().slice(0,4))}</div>${_fAdv('vrb',fl(_vrbFilterDefs().slice(4)),'rpt-gridf8',_vrbFilterDefs().slice(4).flatMap(d=>_fS(o,d[0])))}`)(l=>l.map(([k,l,opts])=>fld(l,sel(k,opts,l))).join(''))}
      <div class="rpt-gridf8">
        ${fld(t('acrSortLabel'),sel('sort',VRB_SORTS.filter(([v])=>!_vrbAr()||!VRB_AR_OFF.includes(v)).map(([v,k])=>[v,t(k)]),t('acrSortLabel')))}
        ${fld(t('vrbGroup'),sel('group',VRB_GROUPS.map(([v,k])=>[v,t(k)]),t('vrbGroup')))}
      </div>
      <div class="rpt-gridf2">${row('flags','withMate',t('vrbWithMate'))}</div>
      <div class="rpt-hint">${t('vrbTeamsNote')}</div>
      <div id="vrb-count" class="rpt-count" role="status">${_vrbCountTxt()}</div>
      <div class="rpt-acts">
        <button class="btn-primary rpt-w100" data-on-click="${_on("printVlReport",st.sid)}">${ICON_PRINT} ${t('expPdf')}</button>
        ${_can('export')?`<button class="btn-secondary rpt-w100" data-on-click="${_on("exportVlXlsx",st.sid)}">${ICON_EXPORT} Excel</button>`:''}
        ${_vrbAr()?'':`<button class="btn-secondary rpt-w100" data-on-click="${_on("printVlReceipts",st.sid)}">${ICON_PRINT} ${t('vrbRcBtn')}</button>
        <div class="rpt-hint">${t('vrbRcHint')}</div>`}
        <div class="rpt-pair">
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_vrbReset")}">${t('repOptReset')}</button>
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_closePrintOpts")}">${t('closeBtn')}</button>
        </div>
      </div>
    </div>
  </div>`;
  const nb=m.querySelector('.modal-box');if(nb&&sc)nb.scrollTop=sc;
}
// ── The partner report builder (the owner, 2026-10-23: "add report builder for defe in 24 oct session that prints
// a report for their bookings make staff choose what fields they want in it and what groups (different code
// bookings) they want and all types of sorts and filters") ── For a ride with partner places (Defe on the 24 Oct
// Saturday ride), from the Bookings partner panel and the export dialog. Staff tick the groups on the report: each
// of the ride's codes, the partner's bookings made without one, and our own members (off until ticked); then the
// columns (six starting sets), the sections, twelve filters, fifteen sorts and eleven groupings. PDF or Excel (the
// list, Codes and Shirts sheets). The accounts' details are read fresh at each Print or Excel; the dialog reads
// them once when it opens, for its count and the choices that come from the riders (nationalities, bike types,
// booking days). Choices stay on this device (cq_ptn_rep_opts); the groups are kept by what is left out, so a code
// added later starts ticked. Built on the Victory Lap builder's pieces (_vrbXlsx, the rpt-* dialog rows).
const PRB_COLS=[
  {k:'seq',key:'repColSeq',w:6},{k:'num',key:'colBookingNum',w:10},{k:'status',key:'colStatus',w:16},{k:'name',key:'nameLabel',w:28},
  {k:'who',key:'prbColWho',w:16},{k:'code',key:'ptnCode',w:14},{k:'gender',key:'genderLabel',w:10},{k:'dob',key:'birthDateLabel',w:12},
  {k:'age',key:'prbColAge',w:8},{k:'nat',key:'nationalityLabel',w:16},{k:'phone',key:'phoneNum',w:18},{k:'wa',key:'prbColWa',w:18},
  {k:'email',key:'repColEmail',w:32},{k:'ig',key:'prbColIg',w:20},{k:'igN',key:'prbColIgN',w:12},{k:'work',key:'prbColWork',w:20},
  {k:'shirtGot',key:'prbColShirtGot',w:12},{k:'shirt',key:'prbColShirt',w:12},{k:'bike',key:'bikeTypeLabel',w:14},{k:'bikeNo',key:'prbColBikeNo',w:16},
  {k:'rg',key:'prbColRg',w:14},{k:'height',key:'heightLabel',w:10},{k:'emName',key:'emTitle',w:24},{k:'emPhone',key:'emPhone',w:18},
  {k:'emRel',key:'selaColRel',w:14},{k:'em2',key:'prbColEm2',w:34},{k:'booked',key:'vrbColBooked',w:18},{k:'inAt',key:'vrbColIn',w:18},
  {k:'note',key:'prbColNote',w:24},{k:'sign',key:'prbColSign',w:18},
];
const PRB_SETS={
  full:['seq','num','status','name','who','code','gender','age','nat','phone','email','ig','shirtGot','shirt','bike','emName','emPhone'],
  signin:['seq','num','name','code','phone','shirt','sign'],
  shirts:['seq','num','name','code','shirtGot','shirt'],
  shirtreq:['seq','num','name','code','phone','shirt'],
  contacts:['seq','num','name','code','phone','wa','email','emName','emPhone','emRel','em2'],
  bikes:['seq','num','name','code','bike','bikeNo','height','rg'],
  social:['seq','name','code','gender','age','nat','ig','igN'],
};
// Shirt requests (the owner, 2026-10-23: "create a report with everyone who requested t shirts and the size they choose"):
// besides its columns, the set keeps only the riders who asked for a shirt, by size, with the shirts-by-code totals.
// Leaving it puts those choices back as they start.
const PRB_SETX={shirtreq:{fShirt:'give',group:'shirt',sort:'shirt',secs:{summary:0,codes:0,shirts:1,list:1}}};
const PRB_SETKEYS={shirtreq:'prbSetShirtReq',full:'prbSetFull',signin:'prbSetSignin',shirts:'vrbSetShirts',contacts:'vrbSetContacts',bikes:'prbSetBikes',social:'prbColIg'};
const PRB_SECS=[{k:'summary',key:'repOptSummary'},{k:'codes',key:'prbSecCodes'},{k:'shirts',key:'prbSecShirts'},{k:'list',key:'prbSecList'}];
const PRB_AGES=[[0,17],[18,24],[25,34],[35,44],[45,54],[55,200]];
const PRB_SIZES=['XS','S','M','L','XL','XXL'];
const PRB_IGN=[[0,999,'< 1K'],[1000,9999,'1K–10K'],[10000,99999,'10K–100K'],[100000,1e12,'100K+']];
const PRB_SORTS=[['num','colBookingNum'],['name','vrbSortName'],['nameZ','vrbSortNameZ'],['code','ptnCode'],['status','colStatus'],['young','vrbSortYoung'],
  ['old','vrbSortOld'],['early','vrbSortEarly'],['late','vrbSortLate'],['inAt','prbSortIn'],['shirt','prbColShirt'],['nat','nationalityLabel'],
  ['igN','prbSortIg'],['bike','bikeTypeLabel'],['rg','prbColRg']];
const PRB_GROUPS=[['none','vrbGNone'],['code','ptnCode'],['who','prbColWho'],['status','colStatus'],['shirt','prbFShirt'],['gender','genderLabel'],
  ['nat','nationalityLabel'],['bike','bikeTypeLabel'],['rg','prbColRg'],['age','prbColAge'],['day','prbFBooked']];
const PRB_ST=['notin','in','done','noshow','wl','cx'];
function _prbDefaults(set){
  const s=PRB_SETS[set]?set:'full',cols={};PRB_COLS.forEach(c=>{cols[c.k]=PRB_SETS[s].includes(c.k)?1:0;});
  return{set:s,cols,secs:{summary:1,codes:1,shirts:1,list:1},gOff:{mem:1},
    fStatus:'live',fGender:'all',fNat:'all',fAge:'all',fShirt:'all',fBike:'all',fBikeNo:'all',fRg:'all',fIg:'all',fIgN:'all',fMiss:'all',fDay:'all',
    sort:'num',group:'code'};
}
function _prbOpts(){
  if(!S._prbO){
    let sv=null;try{sv=JSON.parse(localStorage.getItem('cq_ptn_rep_opts')||'null');}catch(_){}
    const d=_prbDefaults();
    S._prbO=sv&&typeof sv==='object'?{...d,...sv,cols:{...d.cols,...(sv.cols||{})},secs:{...d.secs,...(sv.secs||{})},gOff:(sv.gOff&&typeof sv.gOff==='object')?sv.gOff:d.gOff}:d;
  }
  return S._prbO;
}
function _prbSave(){try{localStorage.setItem('cq_ptn_rep_opts',JSON.stringify(_prbOpts()));}catch(_){}}
function _prbPtn(sid){const e=(_qBySession().get(sid)||[]).find(x=>x.partner);return e?e.partner:'';}
function _prbCodeKey(c){return'c:'+String(c||'').trim().toLowerCase();}
// The groups a ride's report can carry: the partner's codes (the ride's code list, then any code a booking holds
// that the list lacks), its bookings without a code, and our members. [key, label, places or null]
function _prbGroupList(sid,rows){
  const out=[],seen=new Set(),p=_prbPtn(sid);
  ((S._spc&&Array.isArray(S._spc[sid]))?S._spc[sid]:[]).filter(c=>!p||c.partner===p).forEach(c=>{const k=_prbCodeKey(c.code),nm=String(c.name||'').trim();if(!seen.has(k)){seen.add(k);out.push([k,nm?nm+' · '+c.code:String(c.code),c.places??null]);}});
  (rows||[]).forEach(r=>{if(r.ptn&&r.code&&!seen.has(r.gk)){seen.add(r.gk);out.push([r.gk,r.code,null]);}});
  if((rows||[]).some(r=>r.ptn&&!r.code))out.push(['none',t('prbNoCode'),null]);
  out.push(['mem',t('prbMembers'),(_sessGet(sid)||{}).member_cap??null]);
  return out;
}
async function _prbLoad(sid,quiet){
  quiet=quiet||!!S._rxPrev; // the live preview says nothing, after its read too (_rxIn)
  const sess=_sessDisp(sid||S.sfSession);if(!sess)return null;
  const es=getQueue().filter(e=>e.sessionId===sess.id&&['waiting','waitlist','active','done','noshow','cancelled'].includes(e.status));
  if(!es.some(e=>e.partner)){if(!quiet)toast(t('prbNone'),'warning');return null;}
  const ids=[...new Set(es.map(e=>e.customerId).filter(Boolean))],m=new Map();
  for(let i=0;i<ids.length;i+=150){
    const part=ids.slice(i,i+150),ask=cols=>sb.from('customers').select(cols).in('id',part);
    let r=await _emFetch('id,name,email,phone,whatsapp_same,whatsapp,birth_date,gender,nationality,socials,workplace',ask);
    if(r.error)r=await _emFetch('id,name,email,phone,birth_date,gender,nationality,socials',ask); // a database before whatsapp / workplace
    if(r.error){if(!quiet)toast(t('errConnection'),'error');return null;}
    (r.data||[]).forEach(x=>m.set(x.id,x));
  }
  const day=String(sess.session_date||sess.id).slice(0,10);
  return{sess,rows:es.map(e=>{
    const c=m.get(e.customerId)||{},code=e.partner?String(e.partnerCodeUsed||'').trim():'',a=e.partnerAsk;
    const sh=e.partner&&a&&typeof a.shirt_got==='boolean'?(a.shirt_got?'has':'give'):'none';
    return{e,c,ptn:!!e.partner,code,gk:!e.partner?'mem':code?_prbCodeKey(code):'none',age:_runAgeOn(c.birth_date,day),
      g:c.gender==='male'||c.gender==='female'?c.gender:'',nat:String(c.nationality||''),ig:_igHandle(c),igN:_igNum(e.customerId),
      st:{waitlist:'wl',done:'done',active:'in',noshow:'noshow',cancelled:'cx'}[e.status]||'notin',
      sh,size:sh==='give'?String(a.shirt||'?'):'',ty:resolvedType(e),bikes:getAssignedBikes(e).map(b=>b.name).join(', '),
      bday:e.registeredAt?_prbDay(e.registeredAt):''};
  })};
}
function _prbDay(iso){try{return _ksaYmd(iso);}catch(_){return'';}}
function _prbOurs(ty){return ty!=='Own'&&ty!=='None';}
function _prbOk(r,o){
  const e=r.e,c=r.c;
  if(o.gOff[r.gk])return false;
  if(o.fStatus==='live'?r.st==='cx':o.fStatus==='came'?!(r.st==='in'||r.st==='done'):o.fStatus!=='all'&&r.st!==o.fStatus)return false;
  if(o.fGender!=='all'&&(o.fGender==='none'?!!r.g:r.g!==o.fGender))return false;
  if(o.fNat!=='all'){const sa=/^saudi/i.test(r.nat);if(o.fNat==='sa'?!sa:o.fNat==='nonsa'?(sa||!r.nat):o.fNat==='none'?!!r.nat:r.nat!==o.fNat)return false;}
  if(o.fAge!=='all'){
    if(o.fAge==='none'){if(r.age!=null)return false;}
    else{const[a,b]=o.fAge.split('-').map(Number);if(r.age==null||r.age<a||r.age>b)return false;}
  }
  if(o.fShirt!=='all'&&!(o.fShirt==='has'||o.fShirt==='give'||o.fShirt==='none'?r.sh===o.fShirt:r.sh==='give'&&r.size===o.fShirt))return false;
  if(o.fBike!=='all'&&!(o.fBike==='ours'?_prbOurs(r.ty):o.fBike==='own'?!_prbOurs(r.ty):r.ty===o.fBike))return false;
  if(o.fBikeNo!=='all'&&(o.fBikeNo==='yes')!==!!r.bikes)return false;
  if(o.fRg!=='all'&&(o.fRg==='none'?_rgOk(e.rideGroup):e.rideGroup!==o.fRg))return false;
  if(o.fIg!=='all'&&(o.fIg==='yes')!==!!r.ig)return false;
  if(o.fIgN!=='all'){
    if(o.fIgN==='none'){if(r.igN!=null)return false;}
    else{const[a,b]=o.fIgN.split('-').map(Number);if(r.igN==null||r.igN<a||r.igN>b)return false;}
  }
  if(o.fMiss!=='all'){
    const miss={em:!c.emergency_phone,dob:!c.birth_date,nat:!r.nat,ig:!r.ig,gender:!r.g,wa:!(c.whatsapp_same||c.whatsapp)};
    if(o.fMiss==='any'?!Object.values(miss).some(Boolean):!miss[o.fMiss])return false;
  }
  if(o.fDay!=='all'&&r.bday!==o.fDay)return false;
  return true;
}
function _prbNatTxt(r){return r.nat?nationalityLabel(r.nat):'';}
function _prbAgeBand(age){const i=age==null?-1:PRB_AGES.findIndex(([a,b])=>age>=a&&age<=b);return i<0?null:i;}
function _prbAgeTxt(i){const[a,b]=PRB_AGES[i];return a===0?'< '+(b+1):b>=200?a+'+':a+'–'+b;}
function _prbSort(rows,s,gl){
  const dir=(s==='nameZ'||s==='old'||s==='late'||s==='igN')?-1:1,coll=new Intl.Collator(S.lang||'en',{numeric:true,sensitivity:'base'});
  const gi=new Map(gl.map(([k],i)=>[k,i]));
  const key=r=>{const e=r.e;
    return s==='name'||s==='nameZ'?(r.c.name||e.name||''):s==='code'?gi.get(r.gk)??99:s==='status'?PRB_ST.indexOf(r.st)
      :s==='young'||s==='old'?r.age:s==='early'||s==='late'?(Date.parse(e.registeredAt||'')||null):s==='inAt'?(Date.parse(e.checkedInAt||'')||null)
      :s==='shirt'?(r.sh==='give'?(_vrbIdx(PRB_SIZES,r.size)??6):r.sh==='has'?7:null):s==='nat'?(r.nat?_prbNatTxt(r):null):s==='igN'?r.igN
      :s==='bike'?(r.ty?typeLabel(r.ty):null):s==='rg'?(_rgOk(e.rideGroup)?(e.rideGroup==='beg'?0:1):null):null;};
  const wl=r=>r.st==='wl'||r.st==='cx'?1:0,nb=r=>r.st==='wl'?(r.e.waitlistNum||0):(r.e.queueNum||0);
  return rows.sort((a,b)=>{
    const x=key(a),y=key(b),bx=x==null||x==='',by=y==null||y==='';
    const c=bx||by?(bx===by?0:bx?1:-1):(typeof x==='string'?coll.compare(x,String(y)):x-y)*dir;
    return c||wl(a)-wl(b)||nb(a)-nb(b);
  });
}
function _prbGroupOf(r,g,gl){
  const e=r.e;
  if(g==='code'){const i=gl.findIndex(x=>x[0]===r.gk);return[i<0?99:i,i<0?r.code:gl[i][1]];}
  if(g==='who')return r.ptn?[0,_ptnLabel(e.partner)]:[1,t('prbMembers')];
  if(g==='status')return[PRB_ST.indexOf(r.st),r.st==='wl'?t('statusWaitlist'):_prbCell('status',r)];
  if(g==='shirt')return r.sh==='give'?[_vrbIdx(PRB_SIZES,r.size)??6,t('prbGive').replace('{0}',r.size)]:r.sh==='has'?[7,t('prbShirtHas')]:[8,t('prbShirtNone')];
  if(g==='gender')return r.g==='female'?[0,t('genderFemale')]:r.g==='male'?[1,t('genderMale')]:[2,t('vrbNotSet')];
  if(g==='nat')return r.nat?[/^saudi/i.test(r.nat)?0:1,_prbNatTxt(r)]:[2,t('vrbNotSet')];
  if(g==='bike')return[_prbOurs(r.ty)?0:1,typeLabel(r.ty)];
  if(g==='rg')return _rgOk(e.rideGroup)?[e.rideGroup==='beg'?0:1,_rgName(e.rideGroup)]:[2,t('vrbNotSet')];
  if(g==='age'){const i=_prbAgeBand(r.age);return i==null?[99,t('vrbNotSet')]:[i,_prbAgeTxt(i)];}
  if(g==='day')return r.bday?[Number(r.bday.replace(/-/g,'')),shortDate(r.bday)]:[1e9,t('vrbNotSet')];
  return[0,''];
}
// What goes on the sheet: the groups in order (a nationality or bike group by name after its first key), the rows
// in the picked sort inside each, numbered 1..N down the whole sheet, and the columns.
function _prbBuild(d,o){
  const gl=_prbGroupList(d.sess.id,d.rows),rows=_prbSort(d.rows.filter(r=>_prbOk(r,o)),o.sort,gl),gs=new Map();
  rows.forEach(r=>{const[ord,lbl]=_prbGroupOf(r,o.group,gl),k=o.group==='none'?'':ord+'|'+lbl;if(!gs.has(k))gs.set(k,{ord,lbl:o.group==='none'?'':lbl,rows:[]});gs.get(k).rows.push(r);});
  const coll=new Intl.Collator(S.lang||'en',{sensitivity:'base'}),groups=[...gs.values()].sort((a,b)=>a.ord-b.ord||coll.compare(a.lbl,b.lbl));
  let n=0;groups.forEach(g=>g.rows.forEach(r=>{r.seq=++n;}));
  const cols=PRB_COLS.filter(c=>o.cols[c.k]);
  return{gl,groups,rows:groups.flatMap(g=>g.rows),cols:cols.length?cols:PRB_COLS.filter(c=>c.k==='name')};
}
function _prbCell(k,r){
  const e=r.e,c=r.c;
  switch(k){
    case'seq':return r.seq;
    case'num':return'#'+(e.queueNum||'');
    case'status':return r.st==='wl'?(t('statusWaitlist')+(e.waitlistNum?' '+e.waitlistNum:'')):t({notin:'vrbStNotIn',in:'tkStIn',done:'vrbStDone',noshow:'statusNoshow',cx:'statusCancelled'}[r.st]);
    case'name':return c.name||e.name||'';
    case'who':return r.ptn?_ptnLabel(e.partner):t('prbMembers');
    case'code':{if(!r.ptn)return'';if(!r.code)return t('prbNoCode');const nm=_ptnCodeName(e);return nm&&nm!==r.code?nm+' · '+r.code:r.code;}
    case'gender':return r.g==='female'?t('genderFemale'):r.g==='male'?t('genderMale'):'';
    case'dob':return c.birth_date?String(c.birth_date).slice(0,10).split('-').reverse().join('/'):'';
    case'age':return r.age!=null?r.age:'';
    case'nat':return _prbNatTxt(r);
    case'phone':return c.phone||e.phone||'';
    case'wa':return c.whatsapp_same?(c.phone||e.phone||''):(c.whatsapp||'');
    case'email':return c.email||e.email||'';
    case'ig':return r.ig?'@'+r.ig:'';
    case'igN':return r.igN!=null?r.igN:'';
    case'work':return c.workplace||'';
    case'shirtGot':return r.sh==='has'?t('repYes'):r.sh==='give'?t('repNo'):'';
    case'shirt':return r.sh==='give'?r.size:'';
    case'bike':return r.ty?typeLabel(r.ty):'';
    case'bikeNo':return r.bikes||(e.reservedBikeNo?String(e.reservedBikeNo):'');
    case'rg':return _rgName(e.rideGroup);
    case'height':return e.height?e.height+' '+t('cmUnit'):'';
    case'emName':return c.emergency_phone?c.emergency_name||'':'';
    case'emPhone':return c.emergency_phone||'';
    case'emRel':return c.emergency_phone&&EM_RELS.includes(c.emergency_relation)?t('emRel_'+c.emergency_relation):'';
    case'em2':return c.emergency2_phone?[c.emergency2_name||'',c.emergency2_phone,EM_RELS.includes(c.emergency2_relation)?t('emRel_'+c.emergency2_relation):''].filter(Boolean).join(' · '):'';
    case'booked':return e.registeredAt?fmtStamp(e.registeredAt):'';
    case'inAt':return e.checkedInAt?fmtStamp(e.checkedInAt):'';
    case'note':return e.deskNote||'';
    case'sign':return'';
  }
  return'';
}
// The counts the summary, the per-code table and the shirts table share: the groups on the sheet, in the
// dialog's order, each with its rows.
function _prbTally(b){
  const by=new Map(b.gl.map(([k,l,p])=>[k,{k,l,p,rows:[]}]));
  b.rows.forEach(r=>{if(by.has(r.gk))by.get(r.gk).rows.push(r);});
  const gs=[...by.values()].filter(g=>g.rows.length),n=(rs,f)=>rs.filter(f).length;
  const codes=gs.map(g=>[g.l,g.p??'',n(g.rows,r=>r.st!=='cx'&&r.st!=='wl'),n(g.rows,r=>r.st==='in'||r.st==='done'),n(g.rows,r=>r.st==='done'),n(g.rows,r=>r.st==='noshow'),n(g.rows,r=>r.st==='wl'),n(g.rows,r=>r.st==='cx')]);
  const sum=i=>codes.reduce((a,x)=>a+(Number(x[i])||0),0),pg=gs.filter(g=>g.k!=='mem');
  const sizes=[...PRB_SIZES,'?'].filter(z=>b.rows.some(r=>r.sh==='give'&&r.size===z));
  const shirts=[...sizes.map(z=>[t('prbGive').replace('{0}',z),...pg.map(g=>n(g.rows,r=>r.sh==='give'&&r.size===z)),n(b.rows,r=>r.sh==='give'&&r.size===z)]),
    [t('prbShirtHas'),...pg.map(g=>n(g.rows,r=>r.sh==='has')),n(b.rows,r=>r.sh==='has')],[t('prbShirtNone'),...pg.map(g=>n(g.rows,r=>r.ptn&&r.sh==='none')),n(b.rows,r=>r.ptn&&r.sh==='none')]];
  return{codes,codesTotal:[t('repTotal'),'',...[2,3,4,5,6,7].map(sum)],codesHead:[t('ptnCode'),t('ptnPlaces'),t('anFunnelBooked'),t('anFunnelCheckedIn'),t('vrbStDone'),t('statusNoshow'),t('waitlistLabel'),t('statusCancelled')],
    shirtsHead:[t('prbFShirt'),...pg.map(g=>g.l),t('repTotal')],shirts,anyShirt:b.rows.some(r=>r.ptn)};
}
function _prbTitle(sid){return t('prbTitle').replace('{0}',_ptnLabel(_prbPtn(sid))||t('colPartner'));}
function _prbHtml(d,o,b){
  const tile=(n,l)=>`<div class="total-item"><span class="total-num">${n}</span><span class="total-lbl">${esc(l)}</span></div>`;
  const cell=v=>`<bdi>${esc(String(v))||'—'}</bdi>`;
  const tbl=(head,rows)=>`<table><thead><tr>${head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr${r.cls?` class="${r.cls}"`:''}>${r.cells.map((v,i)=>`<td${i===0?' class="rp-name"':''}>${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const rows=b.rows,T=_prbTally(b),out=[];
  if(o.secs.summary){
    const bk=rows.filter(r=>r.st!=='cx'&&r.st!=='wl');
    out.push(`<div class="totals">${tile(bk.length,t('anFunnelBooked'))}${T.codes.length>1?T.codes.map(x=>tile(x[2],x[0])).join(''):''}${tile(rows.filter(r=>r.st==='in'||r.st==='done').length,t('anFunnelCheckedIn'))}
      ${tile(rows.filter(r=>r.st==='noshow').length,t('statusNoshow'))}${T.anyShirt?tile(rows.filter(r=>r.sh==='give').length,t('prbShirtGiveAll')):''}</div>`);
  }
  if(o.secs.codes&&T.codes.length)out.push(`<h2>${t('prbSecCodes')}</h2>${tbl(T.codesHead,[...T.codes.map(c=>({cells:c})),...(T.codes.length>1?[{cls:'rp-b8',cells:T.codesTotal}]:[])])}`);
  if(o.secs.shirts&&T.anyShirt)out.push(`<h2>${t('prbSecShirts')}</h2>${tbl(T.shirtsHead,T.shirts.map(c=>({cells:c})))}`);
  if(o.secs.list){
    const ci=b.cols.map(c=>c.k),cls=k=>k==='seq'?' class="rp-seq"':k==='num'?' class="rp-b7"':k==='name'?' class="rp-name"':k==='sign'?' class="rp-sign"':'';
    const tr=r=>`<tr${r.st==='wl'?' class="rp-wl"':''}>${ci.map(k=>`<td${cls(k)}>${k==='sign'?'':cell(_prbCell(k,r))}</td>`).join('')}</tr>`;
    if(rows.some(r=>r.st==='wl'))out.push(`<div class="rp-salesline"><span class="rp-wl-key"></span> ${t('selaWlKey')}</div>`);
    b.groups.forEach(g=>out.push(`${g.lbl?`<h2>${esc(g.lbl)} · ${g.rows.length}</h2>`:(out.length?`<h2>${t('prbSecList')} · ${g.rows.length}</h2>`:'')}<table><thead><tr>${b.cols.map(c=>`<th>${esc(t(c.key))}</th>`).join('')}</tr></thead><tbody>${g.rows.map(tr).join('')}</tbody></table>`));
  }
  return out.join('\n')||`<div class="rp-none">${t('vrbNoRows')}</div>`;
}
async function printPtnReport(sid){
  const win=null; // the report opens in the viewer inside the site (2026-11-13): no window to open on the tap
  const cx=_rxCtx(),o=_prbOpts(),d=await _prbLoad(sid,cx.prev);
  return _rxIn(cx,()=>{ // a preview's own, or the staffer's (bug hunt 2026-11-18)
  if(!d){try{win&&win.close();}catch(_){}return;}
  const b=_prbBuild(d,o),s=d.sess,what=_prbTitle(s.id);
  const html=_reportShell({rid:'ptn',kind:esc(what),title:`${shortDate(s.session_date||s.id)} &middot; ${esc(_evName(s))}`,
    refNo:'MM-RPT-'+String(s.session_date||s.id).slice(2,10).replace(/-/g,'')+'-PT',maxWidth:b.cols.length>12?'1500px':'1180px',body:_prbHtml(d,o,b)});
  logAction(_lgw(()=>t('logPrintedReport')));_piiExport(what,b.rows.length,_piiCols(b.cols.map(c=>t(c.key))),'print');
  if(_openReport(html,1300,760,win)===null)toast(t('repPopupBlocked'),'info');
  });
}
async function exportPtnXlsx(sid){
  if(!_can('export')){toast(t('capNoExport'),'error');return;} // as every other file of riders' contacts (full review 2026-12-22, app55-1)
  const o=_prbOpts(),d=await _prbLoad(sid);if(!d)return;
  const b=_prbBuild(d,o),what=_prbTitle(d.sess.id),grp=o.group!=='none',T=_prbTally(b),sheets=[];
  if(o.secs.list||!(o.secs.codes||o.secs.shirts)){
    const cols=b.cols.filter(c=>c.k!=='sign'),rows=[],st=[];
    b.groups.forEach(g=>g.rows.forEach(r=>{rows.push([...(grp?[g.lbl]:[]),...cols.map(c=>_prbCell(c.k,r))]);st.push(r.st==='wl'?2:0);}));
    sheets.push({name:t('prbSecList'),head:[...(grp?[t('vrbGroup')]:[]),...cols.map(c=>t(c.key))],widths:[...(grp?[22]:[]),...cols.map(c=>c.w)],rows,st,filter:1});
  }
  if(o.secs.codes&&T.codes.length){
    const rows=[...T.codes,...(T.codes.length>1?[T.codesTotal]:[])];
    sheets.push({name:t('prbSecCodes'),head:T.codesHead,widths:[22,10,10,12,10,10,10,12],rows,st:rows.map((_,i)=>i===T.codes.length?5:0)});
  }
  if(o.secs.shirts&&T.anyShirt)sheets.push({name:t('prbFShirt'),head:T.shirtsHead,widths:T.shirtsHead.map((_,i)=>i?14:22),rows:T.shirts,st:T.shirts.map(()=>0)});
  if(!b.rows.length||!sheets.length){toast(t('vrbNoRows'),'warning');return;}
  _piiExport(what,b.rows.length,_piiCols(b.cols.map(c=>t(c.key))),'export');
  _vrbXlsx(sheets,`${_prbPtn(d.sess.id)||'partner'}_${String(d.sess.session_date||d.sess.id).slice(0,10)}_${o.set||'report'}.xlsx`);
  try{logAction(_lgw(()=>_tnk('logCsvExport',b.rows.length,1).replace('{0}',what).replace('{1}',String(b.rows.length))));}catch(_){}
}
// The builder's dialog.
function _prbOpen(sid,set){
  sid=sid||S.sfSession;if(!sid||sid==='all'||!_sessGet(sid))return;
  if(set&&PRB_SETS[set]){_prbApplySet(_prbOpts(),set);_prbSave();}
  _ptnLoad(sid);S._prb={sid,d:null};_prbPaint();
  _prbLoad(sid,true).then(d=>{if(S._prb&&S._prb.sid===sid){S._prb.d=d;if(document.getElementById('prb-count'))_prbPaint();}}); // closed meanwhile: the read must not reopen it or paint over another dialog (bug hunt 2026-10-28)
}
function _prbCountTxt(){
  const st=S._prb;if(!st||!st.d)return`${t('vrbCountLbl')}: …`;
  const b=_prbBuild(st.d,_prbOpts());
  return`${t('vrbCountLbl')}: <span class="rpt-c-text">${b.rows.length}</span> / ${st.d.rows.length}`;
}
function _prbCount(){const el=document.getElementById('prb-count');if(el)el.innerHTML=_prbCountTxt();}
function _prbToggle(kind,k){
  const o=_prbOpts();
  if(kind==='gOff'){if(o.gOff[k])delete o.gOff[k];else o.gOff[k]=1;_prbSave();_prbPaint();return;}
  o[kind][k]=o[kind][k]?0:1;
  if(kind==='cols'){o.set='';document.querySelectorAll('#print-opts-modal [data-prb-set]').forEach(x=>{x.className='btn-sm btn-secondary';x.setAttribute('aria-pressed','false');});}
  _prbSave();_repPaintRow(kind,k,o[kind][k],_prbPaint);_prbCount();
}
function _prbSet(k,v){const o=_prbOpts();o[k]=v;_prbSave();_prbCount();_rbAgain();}
function _prbApplySet(o,k){
  const d=_prbDefaults(),cp=v=>v&&typeof v==='object'?{...v}:v;
  // every set's own choices go back as they start, not only the current set's: a column tweak empties
  // o.set, and T-shirt requests' filter, grouping and sections stayed on under Full (bug hunt 2026-10-28)
  Object.entries(PRB_SETX).forEach(([s,x])=>{if(s!==k)Object.keys(x).forEach(f=>{o[f]=cp(d[f]);});});
  o.set=k;o.cols=_prbDefaults(k).cols;
  Object.entries(PRB_SETX[k]||{}).forEach(([x,v])=>{o[x]=cp(v);});
}
function _prbUseSet(k){_prbApplySet(_prbOpts(),k);_prbSave();_prbPaint();}
function _prbReset(){S._prbO=_prbDefaults();_prbSave();_prbPaint();}
// The filters; the choices that come from the riders (nationalities, bike types, booking days) once they are read.
function _prbFilterDefs(rows){
  const ns=t('vrbNotSet'),all=['all',t('filterAll')],rs=rows||[],uniq=f=>[...new Set(rs.map(f).filter(Boolean))];
  const coll=new Intl.Collator(S.lang||'en',{sensitivity:'base'});
  const nats=uniq(r=>r.nat).sort((a,b)=>coll.compare(nationalityLabel(a),nationalityLabel(b))),tys=uniq(r=>r.ty),days=uniq(r=>r.bday).sort();
  return[
    ['fStatus',t('filterStatus'),[['live',t('prbStLive')],['all',t('prbStAll')],['came',t('prbStCame')],...PRB_ST.map(s=>[s,t({notin:'vrbStNotIn',in:'tkStIn',done:'vrbStDone',noshow:'statusNoshow',wl:'statusWaitlist',cx:'statusCancelled'}[s])])]],
    ['fShirt',t('prbFShirt'),[all,['has',t('prbShirtHas')],['give',t('prbShirtGiveAll')],...PRB_SIZES.map(z=>[z,t('prbGive').replace('{0}',z)]),['none',t('prbShirtNone')]]],
    ['fGender',t('genderLabel'),[all,['female',t('genderFemale')],['male',t('genderMale')],['none',ns]]],
    ['fNat',t('nationalityLabel'),[all,['sa',t('prbSaudi')],['nonsa',t('prbNonSaudi')],...nats.map(n=>[n,nationalityLabel(n)]),['none',ns]]],
    ['fAge',t('prbColAge'),[all,...PRB_AGES.map(([a,b],i)=>[a+'-'+b,_prbAgeTxt(i)]),['none',ns]]],
    ['fBike',t('bikeTypeLabel'),[all,['ours',t('prbOurs')],['own',t('typeOwn')],...tys.filter(_prbOurs).map(x=>[x,typeLabel(x)])]],
    ['fBikeNo',t('prbColBikeNo'),[all,['yes',t('prbGiven')],['no',t('prbNotGiven')]]],
    ['fRg',t('prbColRg'),[all,['beg',_rgName('beg')],['int',_rgName('int')],['none',ns]]],
    ['fIg',t('prbColIg'),[all,['yes',t('prbGiven')],['no',ns]]],
    ['fIgN',t('prbColIgN'),[all,...PRB_IGN.map(([a,b,l])=>[a+'-'+b,l]),['none',t('prbIgUnk')]]],
    ['fMiss',t('vrbFMiss'),[all,['any',t('vrbMissAny')],['em',t('emTitle')],['dob',t('birthDateLabel')],['nat',t('nationalityLabel')],['ig',t('prbColIg')],['wa',t('prbColWa')],['gender',t('genderLabel')]]],
    ['fDay',t('prbFBooked'),[all,...days.map(x=>[x,shortDate(x)])]],
  ];
}
function _prbPaint(){
  const st=S._prb;if(!st)return;const s=_sessGet(st.sid);if(!s)return;
  const m=document.getElementById('print-opts-modal'),o=_prbOpts(),rows=st.d?st.d.rows:null;
  const row=(kind,k,label,on)=>`<button type="button" data-rep="${kind}:${esc(k)}" aria-pressed="${on?'true':'false'}" data-on-click="${_on("_prbToggle",kind,k)}" class="rpt-row-b">${_artIcon(on?'boxOn':'boxOff',15)}<span>${esc(label)}</span></button>`;
  const sel=(k,opts,lbl)=>{if(rows&&!opts.some(([v])=>v===o[k]))o[k]=opts[0][0]; // once read, a pick the riders no longer have (a day, a nationality) falls back
    return`<select class="filter-select rpt-w100" aria-label="${esc(lbl)}" data-on-change="${_on("_prbSet",k,_P("value"))}">${opts.map(([v,l])=>`<option value="${esc(v)}"${o[k]===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;};
  const fld=(lbl,html)=>`<label class="rpt-fld">${esc(lbl)}${html}</label>`;
  const gl=_prbGroupList(st.sid,rows),cnt=k=>rows?rows.filter(r=>r.gk===k&&r.st!=='cx').length:null;
  const keep=m.querySelector('.modal-box'),sc=keep?keep.scrollTop:0;
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_vrb_bd",_EV,_EL)}">
    <div class="modal-box rpt-w640" role="dialog" aria-modal="true" aria-labelledby="dlgt-prb">
      <div class="modal-title" id="dlgt-prb">${esc(_prbTitle(st.sid))}</div>
      ${_rbBar('ptn',{get:()=>_prbOpts(),set:o=>{const d=_prbDefaults();S._prbO={...d,...o,cols:{...d.cols,...(o.cols||{})},secs:{...d.secs,...(o.secs||{})},gOff:(o.gOff&&typeof o.gOff==='object')?o.gOff:d.gOff};_prbSave();_prbPaint();},print:()=>printPtnReport(st.sid),reopen:()=>_prbPaint()})}
      <div class="rpt-sub">${esc(_evName(s))} · ${esc(shortDate(s.session_date||s.id))}. ${t('prbSub')}</div>
      <div class="rpt-lbl4">${t('prbGroups')}</div>
      <div class="rpt-gridf2">${gl.map(([k,l,p])=>{const n=cnt(k);return row('gOff',k,`${l}${n!=null?` · ${n}${p!=null&&k!=='mem'?' / '+p:''}`:''}`,!o.gOff[k]);}).join('')}</div>
      <div class="rpt-lbl4">${t('vrbStartFrom')}</div>
      <div class="rr-presets">${Object.keys(PRB_SETS).map(k=>`<button type="button" data-prb-set="${k}" class="btn-sm ${o.set===k?'btn-primary':'btn-secondary'}" aria-pressed="${o.set===k?'true':'false'}" data-on-click="${_on("_prbUseSet",k)}">${esc(t(PRB_SETKEYS[k]))}</button>`).join('')}</div>
      <div class="rpt-lbl4">${t('repOptCols')}</div>
      <div class="rpt-gridf2">${PRB_COLS.map(c=>row('cols',c.k,t(c.key),o.cols[c.k])).join('')}</div>
      <div class="rpt-lbl4">${t('repOptSections')}</div>
      <div class="rpt-gridf2">${PRB_SECS.map(c=>row('secs',c.k,t(c.key),o.secs[c.k])).join('')}</div>
      <div class="rpt-lbl6">${t('repOptFilters')}</div>
      ${(fl=>{const d=_prbFilterDefs(rows),m=['fStatus','fGender','fNat','fBike'];return`<div class="rpt-gridf8">${fl(d.filter(x=>m.includes(x[0])))}</div>${_fAdv('prb',fl(d.filter(x=>!m.includes(x[0]))),'rpt-gridf8',d.filter(x=>!m.includes(x[0])).flatMap(x=>_fS(o,x[0])))}`;})(l=>l.map(([k,l,opts])=>fld(l,sel(k,opts,l))).join(''))}
      <div class="rpt-gridf8">
        ${fld(t('acrSortLabel'),sel('sort',PRB_SORTS.map(([v,k])=>[v,t(k)]),t('acrSortLabel')))}
        ${fld(t('vrbGroup'),sel('group',PRB_GROUPS.map(([v,k])=>[v,t(k)]),t('vrbGroup')))}
      </div>
      <div id="prb-count" class="rpt-count" role="status">${_prbCountTxt()}</div>
      <div class="rpt-acts">
        <button class="btn-primary rpt-w100" data-on-click="${_on("printPtnReport",st.sid)}">${ICON_PRINT} ${t('expPdf')}</button>
        ${_can('export')?`<button class="btn-secondary rpt-w100" data-on-click="${_on("exportPtnXlsx",st.sid)}">${ICON_EXPORT} Excel</button>`:''}
        <div class="rpt-pair">
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_prbReset")}">${t('repOptReset')}</button>
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_closePrintOpts")}">${t('closeBtn')}</button>
        </div>
      </div>
    </div>
  </div>`;
  const nb=m.querySelector('.modal-box');if(nb&&sc)nb.scrollTop=sc;
}
