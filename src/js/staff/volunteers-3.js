function _vdW(sid){return(_vm().sess||[]).find(w=>w.session_id===sid)||null;}
function _vdAll(sid){return(_vm().shifts||[]).filter(x=>x.session_id===sid);}
function _vdOne(sid,cid){return(_vm().shifts||[]).find(x=>x.session_id===sid&&x.customer_id===cid)||null;}
function _vdSessIds(){
  const has=new Set((_vm().sess||[]).map(w=>w.session_id));
  return(S.sessions||[]).filter(s=>has.has(s.id)&&_vmSessLive(s)).sort((a,b)=>String(a.session_date||a.id).localeCompare(String(b.session_date||b.id))||String(a.id).localeCompare(String(b.id))).map(s=>s.id);
}
// The session it opens on: today's, else the next one, else the last one.
function _vdSid(){
  const D=_vd();if(S._n6tVdSid){D.sid=S._n6tVdSid;D.sel=null;D.role='';S._n6tVdSid=null;} // a link or another section named the session (2026-11-06)
  if(D.sid&&_vmSess(D.sid))return D.sid;
  const ids=_vdSessIds(),today=_ksaYmd(Date.now()),day=id=>String(_vmSess(id)?.session_date||id).slice(0,10);
  D.sid=ids.find(id=>day(id)===today)||ids.find(id=>day(id)>today)||ids[ids.length-1]||'';
  return D.sid;
}
function _vdGo(id){if(!id)return;const D=_vd();D.sid=id;D.sel=null;D.role='';D.conf='';D.wait='';renderVolunteers();if(S.view==='staff'&&S.staffTab==='volunteers')_pushNav();} // the address names the session (/volunteers?session=)
function _vdOpenSess(sid){_vdGo(sid);_vmView('shift');}
// in: on duty; out: finished; wait: on the team, not here yet; asked: interested; off: not coming.
function _vdState(x){
  if(x.clock_in&&!x.clock_out)return'in';
  if(x.clock_in||x.status==='done')return'out';
  if(x.status==='accepted')return'wait';
  if(x.status==='interested'||x.status==='reserve')return x.status==='reserve'?'reserve':'asked';
  return'off';
}
// The figures' filters: the team (with the offers waiting for an answer on top), each state, everyone.
const VD_PILLS={team:s=>s!=='off',reserve:s=>s==='reserve',wait:s=>s==='wait',in:s=>s==='in',out:s=>s==='out',asked:s=>s==='asked',off:s=>s==='off',all:()=>true};
function _vdStateLabel(x){const s=_vdState(x);return s==='off'?_vmShiftLabel(x.status):t({in:'zdFigIn',out:'zdFigOut',wait:'zdFigWait',asked:'zdFigAsked',reserve:'zvShReserve'}[s]);}
function _vdGiven(sid,cid){return _vmHoursRowsOf(cid).filter(h=>h.session_id===sid&&!h.voided_at).reduce((a,h)=>a+(+h.hours||0),0);}
function _vdAwarded(sid,cid){return _vmHoursRowsOf(cid).some(h=>h.session_id===sid&&h.source==='session'&&!h.voided_at);}
// Who can be given the session's hours now: on the team, clocked (or fixed hours), not given them yet.
function _vdToGive(sid){const w=_vdW(sid);return _vdAll(sid).filter(x=>['in','out'].includes(_vdState(x))&&!_vdAwarded(sid,x.customer_id)&&_vrSuggest(w,x));}
function _vdRows(sid){
  const D=_vd(),q=String(D.q||'').trim().toLowerCase(),ok=VD_PILLS[D.pill]||VD_PILLS.team;
  const rows=_vdAll(sid).filter(x=>{
    const st=_vdState(x);
    if(!ok(st))return false;
    if(D.role&&(D.role==='-'?x.role:x.role!==D.role))return false;
    if(D.hrs==='given'&&!_vdAwarded(sid,x.customer_id))return false;
    if(D.hrs==='due'&&!(['in','out'].includes(st)&&!_vdAwarded(sid,x.customer_id)))return false;
    if(D.brief==='yes'&&!x.briefed_at)return false;
    if(D.brief==='no'&&(x.briefed_at||!['accepted','done'].includes(x.status)))return false;
    if(D.conf==='no'&&!(x.status==='accepted'&&!x.clock_in&&!x.coming_at))return false;
    if(D.conf==='yes'&&!(x.status==='accepted'&&x.coming_at))return false;
    if(D.wait==='48'&&!(st==='asked'&&_vxWaitMs(x.created_at)>VX_LATE))return false;
    if(q){const c=_vmCust(x.customer_id);if(!_sxHit([c.name,c.phone,c.email,x.role,x.note,x.message],q))return false;}
    return true;
  });
  const name=x=>_vmName(x.customer_id).toLowerCase(),ord={in:0,wait:1,out:2,asked:3,reserve:4,off:5};
  const by={in:(a,b)=>String(a.clock_in||'~').localeCompare(String(b.clock_in||'~')),role:(a,b)=>String(a.role||'~').localeCompare(String(b.role||'~')),state:(a,b)=>ord[_vdState(a)]-ord[_vdState(b)],hours:(a,b)=>_vdGiven(sid,b.customer_id)-_vdGiven(sid,a.customer_id)}[D.sort];
  return rows.sort((a,b)=>(by?by(a,b):0)||name(a).localeCompare(name(b)));
}
function _vdPicker(sid){
  const ids=_vdSessIds(),has=new Set(ids),today=_ksaYmd(Date.now()),pend=_vdPendBy();
  const other=(S.sessions||[]).filter(s=>!s.cancelled_at&&(s.status!=='deleted'||s.id===sid)&&!has.has(s.id)&&(String(s.session_date||'')>=today||s.id===sid)).sort((a,b)=>String(a.session_date).localeCompare(String(b.session_date))).slice(0,60);
  const o=id=>`<option value="${esc(id)}"${id===sid?' selected':''}>${esc(_vmSessLabel(id))}${pend.get(id)?` · ${esc(t('zvAskedN').replace('{0}',String(pend.get(id))))}`:''}</option>`,i=ids.indexOf(sid);
  const arr=(k,to,g)=>`<button type="button" class="btn-sm btn-secondary vd-arr" aria-label="${esc(t(k))}"${to?'':' disabled'} data-on-click="${_on("_vdGo",to||'')}">${g}</button>`;
  return`<div class="filter-row vd-pick">${arr('zdPrev',i>0?ids[i-1]:'','&lsaquo;')}
    <select class="filter-select vd-sel" aria-label="${esc(t('zvHoursSession'))}" data-on-change="${_on("_vdGo",_P("value"))}">${sid?'':`<option value="">${esc(t('zvHoursSession'))}</option>`}${ids.length?`<optgroup label="${esc(t('zvSessOn'))}">${ids.map(o).join('')}</optgroup>`:''}${other.length?`<optgroup label="${esc(t('zdGrpOther'))}">${other.map(s=>o(s.id)).join('')}</optgroup>`:''}</select>
    ${arr('zdNext',i>=0&&i<ids.length-1?ids[i+1]:'','&rsaquo;')}</div>`;
}
// The offers waiting for an answer on each open opportunity (the old Interested page's list): the picker names them, and
// Shifts says which other opportunities have some, one tap away.
function _vdPendBy(){const m=new Map();_vmInterested().forEach(x=>m.set(x.session_id,(m.get(x.session_id)||0)+1));return m;}
function _vdOtherPend(sid){
  const L=[..._vdPendBy()].filter(([id])=>id!==sid&&_vmSess(id));if(!L.length)return'';
  const late=new Set(_vmInterested().filter(x=>_vxWaitMs(x.created_at)>VX_LATE).map(x=>x.session_id)); // someone there has waited over 48 h
  return`<div class="vx-other" role="note"><span class="vx-other-t">${esc(t('zdPendElse'))}</span>${L.map(([id,n])=>`<button type="button" class="vx-chip vx-c-ask vx-chip-btn" data-on-click="${_on("_vdGo",id)}">${late.has(id)?_artIcon('clock',12)+' ':''}${esc(_vmSessLabel(id))} · ${n}</button>`).join('')}</div>`;
}
function _vdShiftHtml(){
  _n6wDqApply();
  const sid=_vdSid(),D=_vd(),w=sid?_vdW(sid):null;
  const pick=_vdPicker(sid);
  if(!sid)return`${pick}${_vdOtherPend('')}<div class="vx-card vx-pad">${_emptyState(esc(t('zdNoSess')))}</div>`;
  if(!w)return`${pick}${_vdSessHead(sid,null)}<div class="vx-card vx-pad">${_emptyState(esc(t('zdOffHere')))}<div class="ss-form-acts"><button type="button" class="btn-primary" data-on-click="${_on("_vsOpen",sid)}">${esc(t('zvSessOnBtn'))}</button></div></div>`;
  _vmMinRead(sid,w);
  const all=_vdAll(sid),n=k=>all.filter(x=>_vdState(x)===k).length,team=n('wait')+n('in')+n('out');
  const given=(_vm().hours||[]).filter(h=>h.session_id===sid&&!h.voided_at).reduce((a,h)=>a+(+h.hours||0),0),give=_vdToGive(sid).length,on=_vmSwitchOn(w);
  const ended=w.closes_at&&Date.now()>=+new Date(w.closes_at)&&(n('in')||n('wait'));
  const doneN=all.filter(x=>x.status==='done').length,past=String(_vmSess(sid)?.session_date||sid).slice(0,10)<=_ksaYmd(Date.now()),rtDue=_vrtDue(sid).length;
  const lbl=_vmSessLabel(sid);
  const more=_rowMenu('vdsess:'+sid,[{label:esc(t('zvAddAll')),act:()=>_vdAddAll(sid)},on?{label:esc(t('zvCopyLink')),act:()=>_vmCopyLink(sid)}:null,on&&_vm26(w)?{label:esc(t('zdArr')),act:()=>_vmArr(sid)}:null,
    {label:esc(t('zdView')),act:()=>_vdViewOpen()},{label:esc(t('zvRefresh')),act:()=>_vdRefresh()}],lbl,lbl);
  return`${pick}${_vdSessHead(sid,w,given)}
  <div class="filter-row vd-acts vx-hacts">
    ${ended?_vxBtn('btn-primary','_n6vEndOpen',[sid],t('zdEndShift')):''}
    ${_vxBtn('btn-primary','_vdAddOpen',[sid],t('zvAdd'))}
    ${give?_vxBtn('btn-green','_vdGiveOpen',[sid],t('zdGiveAll').replace('{0}',String(give))):''}
    ${rtDue?_vxBtn('btn-primary vrt-team','_vrtOpen',[sid,''],t('zvRtTeam').replace('{0}',String(rtDue)),'star'):''}
    ${team?_vxBtn('btn-secondary','_n6wMsgOpen',[sid],t('zwMsgTeam'),'whatsapp'):''}
    ${on?_vxBtn('btn-secondary','_n6wInviteOpen',[sid],t('zwInvite'),'people'):''}
    ${doneN?_vxBtn('btn-secondary','_vxThxOpen',[sid],t(w.thanks_at?'zvThxAgain':'zvThx'),'chat'):''}
    ${doneN||past?_vxBtn('btn-secondary','_vxFbOpen',[sid],t('zvFb'),'star'):''}
    ${_vxBtn('btn-secondary','_vsOpen',[sid],t('zvSessEdit'),'cog')}
    ${_can('export')?_vxBtn('btn-secondary','_vbOpen',[sid],t('rrBuilderBtn'),'print'):''}
    ${more}
    ${_DQ.some(o=>o.kind==='vtimes')?_dqChipHtml():''}
  </div>
  ${_vdOtherPend(sid)}${_vrtOtherHtml(sid)}
  ${_vxFigs([['team',team+(w.needed?` / ${w.needed}`:''),t('zdFigTeam'),'vx-k-team'],['wait',n('wait'),t('zdFigWait'),'vx-k-wait'],['in',n('in'),t('zdFigIn'),'vx-k-in'],['out',n('out'),t('zdFigOut'),'vx-k-out'],['asked',n('asked'),t('zdFigAsked'),'vx-k-ask'],...(n('reserve')?[['reserve',n('reserve'),t('zvShReserve'),'vx-k-ask']]:[]),['off',n('off'),t('zdPOff'),'vx-k-off'],['all',all.length,t('zdPAll')]],D.pill,'_vdFig')}
  <div class="vx-card vx-list-card">
    ${_vdToolsHtml(sid,w,all)}
    <div class="vd-list${_vdPrefs().compact?' vd-compact':''}" id="vd-list">${_vdListHtml(sid)}</div>
  </div>`;
}
// The opportunity on screen: its name and day, whether it is open, its lead, what each role still needs, and the ways to its
// riders and its page.
function _vdSessHead(sid,w,given){
  const s=_vmSess(sid);if(!s)return'';
  const on=_vmSwitchOn(w),k=!w||!w.enabled?'off':!on?'ended':_vmOpenNow(w)?'open':'soon',tm=_n6wSessTime(sid),lead=w?_vdAll(sid).find(x=>x.lead):null;
  const st=k==='off'?t('zvSwOff'):k==='ended'?t('zvSwEnded'):k==='open'?t('zvSwOpen').replace('{0}',_vmWhen(w.closes_at)):t('zvSwSoon').replace('{0}',_vmWhen(w.opens_at));
  return`<div class="vx-sess"><div class="vx-sess-main"><h2 class="vx-sess-t">${esc(_evName(s))} <span class="vx-sess-d">${esc(shortDate(s.session_date||s.id))}${tm?` · <bdi>${esc(tm)}</bdi>`:''}</span></h2>
    <div class="vx-sess-meta vd-state"><span class="vx-pill vx-o-${k}">${esc(st)}</span>${lead?`<span class="vx-lead">${_vxLeadIc(13)} ${esc(t('zdLeadIs').replace('{0}',_vmName(lead.customer_id)))}</span>`:''}${given?`<span class="vx-chip"><b>${esc(_vmH(given))}</b> ${esc(t('zdFigHours'))}</span>`:''}${_vxWhoHtml(w)}${w&&w.arrival_code?`<button type="button" class="vx-chip vx-chip-btn vd-arrc" data-on-click="${_on('_vmArr',sid)}">${esc(t('zdArr'))} <b dir="ltr">${esc(w.arrival_code)}</b></button>`:''}${w&&w.thanks_at?`<span class="vx-chip vx-c-yes vx-thx">${_artIcon('chat',12)} ${esc(t('zvThxSent').replace('{0}',_vmWhen(w.thanks_at)).replace('{1}',String(_vxThxN(sid))))}</span>`:''}${_n6vNeedsHtml(sid)}</div></div>
    <div class="vx-sess-links">${_n6tVdLinks(sid)}</div></div>`;
}
function _vdFig(k){const D=_vd();D.pill=D.pill===k&&k!=='team'?'team':k;renderVolunteers();}
// The list's toolbar row, as Bookings': search, Select, saved views and the Filters button (the role and the order in it,
// the hours and the briefing under Advanced). Selecting puts the bulk actions in its place.
function _vdToolsHtml(sid,w,all){
  const D=_vd();
  if(D.sel)return`<div class="filter-row vx-bar vx-bulk" id="vd-sel-bar">${_vdBulkInner()}</div>`;
  const roles=[...new Set([...(w.roles||[]),...all.map(x=>x.role).filter(Boolean)])];
  const sel=(k,lbl,opts,cls)=>_fField(esc(lbl),`<select class="filter-select${cls?' '+cls:''}" aria-label="${esc(lbl)}" data-on-change="${_on("_vdF",k,_P("value"))}">${opts.map(([v,l])=>`<option value="${esc(v)}"${String(D[k]||'')===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`);
  const main=(roles.length?sel('role',t('zvRole'),[['',t('zdRoleAny')],...roles.map(r=>[r,r]),['-',t('zdNoRole')]]):'')
    // Not confirmed (20261111140000): the accepted who have not said on the portal that they are coming, offered while the
    // opportunity starts within 48 hours (each row keeps its WhatsApp link to ask them by hand).
    +(_vxSoon(sid)||D.conf?sel('conf',t('zvFConf'),[['',t('zpAny')],['no',t('zvNotConf')],['yes',t('zvComing')]]):'')
    +sel('sort',t('zvFSort'),[['name',t('zvSortName')],['in',t('zdSortIn')],['state',t('zdSortState')],['role',t('zvRole')],['hours',t('zvSortHours')]],'vx-sort');
  const adv=sel('hrs',t('zdFHrs'),[['',t('zpAny')],['given',t('zdFHrsGiven')],['due',t('zdFHrsDue')]])+sel('brief',t('zdFBrief'),[['',t('zpAny')],['yes',t('zwBriefed')],['no',t('zdFBriefNo')]])
    +sel('wait',t('zvFWait'),[['',t('zpAny')],['48',t('zvOver48')]]);
  return listToolbar({key:'vd',id:'vd-bar',cls:'vx-bar',q:{v:D.q,fn:_on('_vdSearch',_P('value')),ph:t('zvSearch')},f:[main,adv,[..._fS(D,'role conf'),..._fS(D,'hrs brief wait',1)]],views:'volunteers',selFn:_on('_vdSelMode'),csv:all.length?_on('_vdExport',sid):''});
}
function _vdListHtml(sid){
  _n6wDqApply();
  const rows=_vdRows(sid),w=_vdW(sid),C=_vdPrefs().cols;
  if(!rows.length)return _emptyState(esc(t(_vdAll(sid).length?'zdNoneMatch':'zvNoTeam')));
  const asked=rows.filter(x=>_vdState(x)==='asked'),res=rows.filter(x=>_vdState(x)==='reserve'),rest=rows.filter(x=>!['asked','reserve'].includes(_vdState(x)));
  // Every row draws every cell, empty when its column is off, so the table's shared columns stay in line.
  const head=`<div class="vd-row vd-head" aria-hidden="true"><span class="vd-who">${esc(t('zdColWho'))}</span><span class="vd-st">${esc(t('zvFStatus'))}</span><span class="vd-times">${C.times?esc(t('zdColTimes')):''}</span><span class="vd-hrs">${C.hours?esc(t('zrTabHours')):''}</span><span class="vd-act"></span></div>`;
  return(asked.length?_vdPendHtml(sid,w,asked):'')+(res.length?_vdPendHtml(sid,w,res,1):'')+(rest.length?`<div class="vx-tbl vd-tbl">${head}${rest.map(x=>_vdRowHtml(sid,w,x)).join('')}</div>`:'');
}
function _vdSelBtn(id,nm,on){return`<button type="button" class="am-sel vd-selc" aria-pressed="${on}" aria-label="${esc(t('amSelBtn'))} · ${esc(nm)}" data-on-click="${_on("_vdSelToggle",id)}">${on?'&#10003;':''}</button>`;}
// The offers waiting for an answer (the old Interested page, 2026-11-09): first, with Accept and Decline on each and Accept all.
// res: the reserve (portals-5), offers made when the team was full; each is accepted on its own as a place comes free.
function _vdPendHtml(sid,w,L,res){
  const hid='vx-pend-h'+(res?'r':'');
  return`<section class="vx-pend" aria-labelledby="${hid}"><div class="vx-pend-h"><h3 class="vx-h" id="${hid}">${esc(t(res?'zvShReserve':'zdPendT'))} <span class="vx-n">${L.length}</span></h3>${L.length>1&&!res?`<button type="button" class="btn-sm btn-green" data-on-click="${_on("_vrAcceptAll",sid)}">${esc(t('zvAcceptAll').replace('{0}',String(L.length)))}</button>`:''}</div>
    <div class="vx-tbl vd-tbl">${L.slice().sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))).map(x=>_vdPendRow(sid,w,x)).join('')}</div></section>`;
}
function _vdPendRow(sid,w,x){
  const D=_vd(),C=_vdPrefs().cols,id=x.customer_id,c=_vmCust(id),v=_n6wVol(id),wa=C.phone?_vmWa(id,sid):'',on=!!(D.sel&&D.sel.has(id)),nm=c.name||String(id);
  const facts=[x.pref_role?`${esc(t('zvPrefRole'))}: ${esc(x.pref_role)}`:'',v&&Array.isArray(v.days)&&v.days.length?esc(v.days.map(_n6wDay).join(' ')):'',v&&v.skills?`<bdi>${esc(v.skills)}</bdi>`:'',_vrtOn()?_vrtAvgHtml(id):''].filter(Boolean); // their staff rating so far, to decide on the offer
  const b=(cls,fn,lbl)=>`<button type="button" class="btn-sm ${cls}" aria-label="${esc(lbl+' · '+nm)}" data-on-click="${_on(fn,sid,id)}">${esc(lbl)}</button>`;
  return`<div class="vd-row vd-asked" data-cust="${esc(id)}">
    <div class="vd-who"><div class="vx-name">${D.sel?_vdSelBtn(id,nm,on):''}<b>${esc(nm)}</b></div>${C.phone&&c.phone?`<div class="am-meta"><bdi>${_pii('phone',c.phone,id)}</bdi>${_vmWaIc(wa)}</div>`:''}${_vxMinorHtml(sid,id)}${facts.length?`<div class="am-meta">${facts.join(' · ')}</div>`:''}${x.message?`<div class="vx-msg"><bdi>${esc(x.message)}</bdi></div>`:''}</div>
    <div class="vd-st"><span class="vx-pill vx-p-asked">${esc(_vdStateLabel(x))}</span>${_vxSlotsHtml(w,x)}${_n6wChips(sid,w,x,v)}</div>
    <div class="vd-times am-meta">${esc(t('zdAskedOn').replace('{0}',_bdgDay(x.created_at)))}<div>${_vxWaitHtml(x.created_at)}</div></div>
    <div class="vd-hrs"></div>
    <div class="vd-act">${b('btn-green vd-main','_vdAccept',t('zvAccept'))}${b('btn-muted','_vdDecline',t('zvDecline'))}</div>
  </div>`;
}
// One volunteer on the opportunity: the status edge and pill, the lead mark, the times (and who marked them), the hours given
// with what they brought (the free ride's code, the certificate's number), one action for their state and the ⋯ menu.
function _vdRowHtml(sid,w,x){
  const C=_vdPrefs().cols,D=_vd(),id=x.customer_id,c=_vmCust(id),st=_vdState(x),wa=C.phone?_vmWa(id,sid):'',v=_n6wVol(id),on=!!(D.sel&&D.sel.has(id)),nm=c.name||String(id);
  const given=_vdGiven(sid,id),sug=st==='in'||st==='out'?_vrSuggest(w,x):'',done=_vdAwarded(sid,id),ru=_vdRuOn(sid,id),team=['accepted','done'].includes(x.status);
  const b=(cls,fn,lbl)=>`<button type="button" class="btn-sm ${cls}" aria-label="${esc(lbl+' · '+nm)}" data-on-click="${_on(fn,sid,id)}">${esc(lbl)}</button>`;
  const rated=_vrtOn()?_vrtOf(sid,id):null,rtAsk=_vrtOn()&&_vrtOver(x)&&!rated; // a rating asked for once their part is over (20261115230000)
  const main=st==='wait'?b('btn-green vd-main','_vdIn',t('zdCheckIn')):st==='in'?b('btn-secondary vd-main','_vdOut',t('zdCheckOut')):st==='off'?b('btn-secondary vd-main','_vdAccept',t('zdAddBack')):st==='out'&&!done&&sug?b('btn-green vd-main','_vdGive',t('zdGive').replace('{0}',sug)):rtAsk?b('btn-primary vd-main vrt-rate','_vrtOpen',t('zvRt')):'';
  const undo=ru?b('btn-muted vx-undo','_vdRuGo',t(ru==='in'?'zdUndoIn':'zdUndoOut')):'';
  const mi=(lbl,act,danger)=>({label:esc(lbl),act,danger:!!danger}),rw=_n6vRwOf(sid,id);
  const menu=_rowMenu('vd:'+sid+':'+id,[
    mi(t('zvManage'),()=>_vdManage(sid,id)),
    mi(t('zvAddHours'),()=>_vdHoursOpen(sid,id)),
    _vrtOn()&&_vrtWorked(x)?mi(t(rated?'zvRtEdit':'zvRt'),()=>_vrtOpen(sid,id)):null,
    team&&(x.lead||!_vmMinor(sid,id))?mi(t(x.lead?'zdLeadOff':'zdLeadOn'),()=>_vdLead(sid,id,!x.lead)):null,
    st==='in'&&!ru?mi(t('zdUndoIn'),()=>_vdUndoIn(sid,id)):null,
    st==='out'&&x.clock_out&&!ru?mi(t('zdUndoOut'),()=>_vdUndoOut(sid,id)):null,
    st==='wait'?mi(t('zvShNoShow'),()=>_vdNoShow(sid,id)):null,
    rw.cert?mi(t('zdCertPrint'),()=>_vmRwPrint(rw.cert.id)):null,
    mi(t('zdProfile'),()=>_vmOpen(id)),
    !x.clock_in&&!given?mi(t('zdRemove'),()=>_vdRemove(sid,id),true):null],nm,nm);
  const by=k=>k==='lead'?` <span class="vx-by">${esc(t('zdByLead'))}</span>`:'';
  const times=C.times?`${x.clock_in?`<div>${esc(t('zdInAt').replace('{0}',_vmHm(x.clock_in)))}${by(x.clock_in_by)}</div>`:''}${x.clock_out?`<div>${esc(t('zdOutAt').replace('{0}',_vmHm(x.clock_out)))}${by(x.clock_out_by)}</div>`:''}${_vxLeaveHtml(x)}`:'';
  const hrs=C.hours?`${given?`<div><b>${esc(_vmH(given))}</b> <span class="am-meta">${esc(t('zdGiven'))}</span></div>`:''}${sug&&!done?`<div class="am-meta">${esc(t(st==='in'?'zdSoFar':'zdToGive').replace('{0}',sug))}</div>`:''}`:'';
  return`<div class="vd-row vd-${st}${x.status==='no_show'?' vd-ns':''}" data-cust="${esc(id)}">
    <div class="vd-who"><div class="vx-name">${D.sel?_vdSelBtn(id,nm,on):''}<b>${esc(nm)}</b>${x.lead?`<span class="vx-lead" title="${esc(t('zdLead'))}">${_vxLeadIc(13)} ${esc(t('zdLead'))}</span>`:''}</div>${C.phone&&c.phone?`<div class="am-meta"><bdi>${_pii('phone',c.phone,id)}</bdi>${_vmWaIc(wa)}</div>`:''}${_vxMinorHtml(sid,id)}${C.tags&&v&&(v.tags||[]).length?`<div class="vx-tags">${v.tags.map(g=>`<span class="vx-chip vm-tag">${esc(g)}</span>`).join('')}</div>`:''}${C.note&&x.note?`<div class="am-meta"><bdi>${esc(x.note)}</bdi></div>`:''}</div>
    <div class="vd-st"><span class="vx-pill vx-p-${x.status==='no_show'?'ns':st}">${esc(_vdStateLabel(x))}</span>${C.role&&x.role&&!_vxSlotsHtml(w,x)?`<span class="vx-role">${esc(x.role)}</span>`:''}${C.role?_vxSlotsHtml(w,x):''}${C.role&&!x.role&&x.pref_role?`<span class="am-meta">${esc(t('zvPrefRole'))}: ${esc(x.pref_role)}</span>`:''}${_vxWhyHtml(x)}${_n6wChips(sid,w,x,v)}</div>
    <div class="vd-times am-meta">${times}</div>
    <div class="vd-hrs">${hrs}${_n6vRwChips(sid,id)}${_vrtRowHtml(sid,id)}${_n6vReachedHtml(id)}</div>
    <div class="vd-act">${undo}${main}${menu}</div>
  </div>`;
}
// What an event worked gave this person (20261109120000): the VL- free ride, with used or until when, and the certificate.
function _n6vRwOf(sid,cid){const W=_vm();return{code:(W.codes||[]).find(c=>c.volunteer_session_id===sid&&c.customer_id===cid)||null,cert:(W.certs||[]).find(c=>c.session_id===sid&&c.customer_id===cid&&c.kind==='session'&&!c.revoked_at)||null};}
function _n6vRwChips(sid,cid){
  const r=_n6vRwOf(sid,cid),out=[];
  if(r.code&&r.code.active!==false){const s=_vmRwSt({k:'code',c:r.code});out.push(`<span class="vx-rw">${_codeTag({k:'vl',code:r.code.code,txt:r.code.code})}<span class="vx-rw-st vx-r-${s[0]}">${esc(s[1])}</span></span>`);}
  if(r.cert)out.push(`<span class="vx-cert" title="${esc(t('zvCert')+(r.cert.issued_by==='auto'?' · '+t('zrAuto'):''))}">${_artIcon('medal',12)} <bdi dir="ltr">${esc(r.cert.serial)}</bdi></span>`);
  return out.length?`<div class="vx-rws">${out.join('')}</div>`:'';
}
// The team lead (20261109120000): one per opportunity, someone on its team. Marking another moves it; the database says so to
// the volunteer.
async function _vdLead(sid,cid,on){
  if(!await _vmRpc('staff_volunteer_lead',{p_session:sid,p_customer:cid,p_on:!!on},on?'zdLeadSet':'zdLeadGone',true))return;
  _vdAll(sid).forEach(x=>{if(on)x.lead=x.customer_id===cid;else if(x.customer_id===cid)x.lead=false;});
  _vm().rev++;renderVolunteers();
}
function _vdLeadOn(sid,cid){closeConfirm();_vdLead(sid,cid,true);}
function _vdLeadOff(sid,cid){closeConfirm();_vdLead(sid,cid,false);}
async function _vdNoShow(sid,cid){
  if(!await _vmRpc('staff_volunteer_shift_save',{p_session:sid,p_customer:cid,p_status:'no_show'},'zvSaved',true))return;
  const x=_vdOne(sid,cid);if(x){x.status='no_show';_vm().rev++;}renderVolunteers();
}
// A check-in or check-out made on this device leaves Undo on its row for 10 s (round two, d_undo = row), beside the next action.
const VD_RU_MS=10000;
function _vdRuMark(sid,cid,kind){(S._vdRu||(S._vdRu=new Map())).set(sid+'|'+cid,{kind,until:Date.now()+VD_RU_MS});_vdRuTick(true);}
function _vdRuOn(sid,cid){const r=S._vdRu&&S._vdRu.get(sid+'|'+cid);return r&&r.until>Date.now()?r.kind:'';}
function _vdRuTick(quiet){
  const m=S._vdRu;if(!m)return;
  const now=Date.now();let next=Infinity,gone=false;
  for(const[k,v]of m){if(v.until<=now){m.delete(k);gone=true;}else next=Math.min(next,v.until);}
  if(gone&&!quiet&&S.view==='staff'&&S.staffTab==='volunteers')renderVolunteers(true);
  clearTimeout(S._vdRuTm);if(next<Infinity)S._vdRuTm=setTimeout(()=>_vdRuTick(false),next-now+30);
}
function _vdRuGo(sid,cid){const k=_vdRuOn(sid,cid);if(S._vdRu)S._vdRu.delete(sid+'|'+cid);if(k==='in')_vdUndoIn(sid,cid);else if(k==='out')_vdUndoOut(sid,cid);}
function _vdF(k,v){const D=_vd();D[k]=String(v||'');renderVolunteers();}
function _vdSearch(v){_vd().q=String(v||'');_debRender('vdQ',()=>renderVolunteers(true),150);} // one redraw for a run of keys
function _vdRefresh(){_vmLoad(true);}
// ─ check in and out ─
// award: the hours to give once a check-out kept in the outbox has been sent ("give the hours at check-out").
async function _vdTimes(sid,cid,a,b,okKey,award){
  // ST14: no network, or the network lost the call: the desk's outbox keeps it and sends it when it is back.
  if(_isOffline()||_n6wPending(sid,cid))return _n6wTimesQueue(sid,cid,a,b,okKey,false,award);
  let q;try{q=await sb.rpc('staff_volunteer_shift_times',{p_session:sid,p_customer:cid,p_in:a,p_out:b});}catch(e){q={error:e};}
  if(q&&q.error&&_n6wNetErr(q.error))return _n6wTimesQueue(sid,cid,a,b,okKey,false,award);
  if(q&&q.error){_n6wSay('staff_volunteer_shift_times',q.error);return false;}
  if(okKey)toast(t(okKey));
  const x=_vdOne(sid,cid);if(x){x.clock_in=a;x.clock_out=b;}
  return true;
}
// Someone not on the team yet (interested, or not coming) is accepted first.
async function _vdEnsure(sid,cid){
  const x=_vdOne(sid,cid);if(x&&['accepted','done'].includes(x.status))return true;
  const r=await _vrDecide(sid,[cid],'accepted',()=>{},_n6vPrefRole(sid,cid)); // on the role they asked for, as Accept
  return !!(r&&!r.skipped);
}
async function _vdIn(sid,cid){if(await _vdEnsure(sid,cid)&&await _vdTimes(sid,cid,new Date().toISOString(),null,'zdCheckedIn')){_vdRuMark(sid,cid,'in');renderVolunteers();}}
function _vdOut(sid,cid){
  if(!_vdPrefs().ask){_vdOutGo(sid,cid);return;}
  confirmDialog({title:t('zdAskQ').replace('{0}',_vmName(cid)),confirmLabel:esc(t('zdCheckOut')),confirmClass:'btn-primary',onConfirm:()=>_vdOutGo(sid,cid)});
}
async function _vdOutGo(sid,cid){
  const x=_vdOne(sid,cid);if(!x||!x.clock_in)return;
  const out=new Date().toISOString(),auto=_vdPrefs().auto&&!_vdAwarded(sid,cid);
  // A check-out the outbox keeps (no network) takes its hours along: they are given when it is sent, not asked of a
  // network that is not there (full review 2026-12-22: a connection error followed, and nobody got the hours).
  if(!await _vdTimes(sid,cid,x.clock_in,out,'zdCheckedOut',auto?Number(_vrSuggest(_vdW(sid),{...x,clock_out:out}))||0:0))return;
  _vdRuMark(sid,cid,'out');
  if(auto&&!_n6wPending(sid,cid)){const h=_vrSuggest(_vdW(sid),_vdOne(sid,cid)||x);if(h){await _vdGive(sid,cid);return;}}
  renderVolunteers();
}
async function _vdUndoIn(sid,cid){if(!_n6vUndoAsk(sid,cid,'in'))await _n6vUndoDo(sid,cid,'in');}
async function _vdUndoOut(sid,cid){if(!_n6vUndoAsk(sid,cid,'out'))await _n6vUndoDo(sid,cid,'out');}
function _vdAccept(sid,cid){_vrDecide(sid,[cid],'accepted',()=>renderVolunteers(),_n6vPrefRole(sid,cid));}
// Decline asks for an optional reason first (D9, 20261111140000), which the volunteer sees: _vxDecOpen, then back here.
async function _vdDecline(sid,cid,why){
  if(why===undefined){_vxDecOpen('o',sid,[cid]);return;}
  const r=await _vrDecide(sid,[cid],'declined',()=>{});
  if(r&&why)await _vxReason(sid,[cid],why);
  renderVolunteers();
}
// The session's hours, from the clock or the session's fixed hours: one award per person.
async function _vdGive(sid,cid){
  const h=Number(_vrSuggest(_vdW(sid),_vdOne(sid,cid)||{}));if(!(h>0))return;
  const r=await _vmRpc('staff_volunteer_award',{p_session:sid,p_rows:[{customer_id:cid,hours:h}]});
  if(r){toast(t('zrAwardDone').replace('{0}',String(r.added||0)));_n6vReached(r.reached);}
  renderVolunteers();
}
function _vdGiveOpen(sid,ids){
  const w=_vdW(sid),L=_vdToGive(sid).filter(x=>!ids||ids.includes(x.customer_id)).sort((a,b)=>_vmName(a.customer_id).localeCompare(_vmName(b.customer_id)));
  if(!L.length){toast(t('zvAwardNone'),'error');return;}
  _vmDlg(`${t('zvAward')} · ${_vmSessLabel(sid)}`,`<p class="am-meta">${esc(t('zrAwardHint'))}</p>
    <div class="filter-row vm-bulk"><input id="vd-give-all" class="vm-in-tag" type="text" data-num inputmode="decimal" step="0.25" min="0.25" max="24" aria-label="${esc(t('zdSetAll'))}" placeholder="${esc(t('zdSetAll'))}"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vdGiveSetAll")}">${esc(t('zdApply'))}</button></div>
    <div class="vm-led">${L.map(x=>`<div class="vm-res-row" data-cust="${esc(x.customer_id)}"><span><b>${esc(_vmName(x.customer_id))}</b><span class="am-meta">${x.clock_in?` · ${esc(_vmHm(x.clock_in))}${x.clock_out?`–${esc(_vmHm(x.clock_out))}`:''}`:''}</span></span><label class="vm-inl">${esc(t('zvHoursUnit'))}<input class="vr-hours vd-give-h" type="text" data-num inputmode="decimal" step="0.25" min="0" max="24" value="${esc(_vrSuggest(w,x))}" data-cust="${esc(x.customer_id)}"></label></div>`).join('')}</div>
    <div class="ss-form-acts"><button type="button" class="btn-primary" data-on-click="${_on("_vdGiveSave",sid)}">${esc(t('zvAward'))}</button></div>`);
}
function _vdGiveSetAll(){const v=document.getElementById('vd-give-all')?.value;if(v)document.querySelectorAll('#confirm-modal .vd-give-h').forEach(i=>{i.value=v;});}
async function _vdGiveSave(sid){
  const rows=[...document.querySelectorAll('#confirm-modal .vd-give-h')].map(i=>({customer_id:i.dataset.cust,hours:Number(i.value)})).filter(x=>x.hours>0);
  if(!rows.length){toast(t('zvAwardNone'),'error');return;}
  const r=await _vmRpc('staff_volunteer_award',{p_session:sid,p_rows:rows});
  if(r){toast(t('zrAwardDone').replace('{0}',String(r.added||0)));_n6vReached(r.reached);closeConfirm();renderVolunteers();}
}
// ─ adding by hand: any account, found by name, mobile or email ─
function _vdAddOpen(sid){const roles=(_vdW(sid)||{}).roles||[];_vmDlg(`${t('zvAdd')} · ${_vmSessLabel(sid)}`,`${roles.length?`<label class="vm-inl">${esc(t('zvRole'))}<select id="vd-add-role"><option value="">${esc(t('zdNoRole'))}</option>${roles.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label>`:''}<input id="vd-add-q" class="vm-in" type="text" autocomplete="off" aria-label="${esc(t('zvAddSearch'))}" placeholder="${esc(t('zvAddSearch'))}" data-on-input="${_on("_vdAddSearch",sid,_P("value"))}"><div id="vd-add-res" class="vm-res"></div>`);setTimeout(()=>document.getElementById('vd-add-q')?.focus(),40);}
function _vdAddSearch(sid,q){
  const h=document.getElementById('vd-add-res');if(!h)return;const rows=_vmFindCusts(q);
  h.innerHTML=rows.length?rows.map(c=>{const x=_vdOne(sid,c.id),here=x&&['accepted','done'].includes(x.status);return`<div class="vm-res-row"><span class="vm-who"><b>${esc(c.name||'')}</b><span class="am-meta"> <bdi>${esc(c.phone||c.email||'')}</bdi></span></span>${here?`<span class="am-meta">${esc(_vdStateLabel(x))}</span>`:`<span class="vd-res-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vdAddOne",sid,c.id,false)}">${esc(t('zvAddBtn'))}</button><button type="button" class="btn-sm btn-primary" data-on-click="${_on("_vdAddOne",sid,c.id,true)}">${esc(t('zdAddIn'))}</button></span>`}</div>`;}).join(''):String(q||'').trim().length>=2?`<div class="am-meta">${esc(t('zvAddNone'))}</div>`:'';
}
async function _vdAddOne(sid,cid,checkin){
  const r=await _vrDecide(sid,[cid],'accepted',()=>{},document.getElementById('vd-add-role')?.value||_n6vPrefRole(sid,cid));
  if(!r||r.skipped)return;
  if(checkin)await _vdTimes(sid,cid,new Date().toISOString(),null,'zdCheckedIn');else toast(t('zvAdded'));
  closeConfirm();renderVolunteers();
}
function _vdAddAll(sid){
  const W=_vm(),cfg=_vmCfg(),w=_vdW(sid);
  if(!(W.rows||[]).some(v=>v.status==='active'&&!_vdOne(sid,v.customer_id))){toast(t('zdAllAdded'));return;}
  const tags=[...new Set([...(cfg.tags||[]),...(W.rows||[]).flatMap(v=>v.tags||[])])].sort(),roles=(w&&w.roles)||[];
  S._n6vAll={sid,tag:'',role:'',agreed:false};
  _vmDlg(`${t('zvAddAll')} · ${_vmSessLabel(sid)}`,`<div class="vm-form">
    ${tags.length?`<label>${esc(t('zvFTag'))}<select id="vd-all-tag" data-on-change="${_on("_n6vAllSet","tag",_P("value"))}"><option value="">${esc(t('zvFTagAny'))}</option>${tags.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label>`:''}
    ${roles.length?`<label>${esc(t('zvRole'))}<select id="vd-all-role" data-on-change="${_on("_n6vAllSet","role",_P("value"))}"><option value="">${esc(t('zdNoRole'))}</option>${roles.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label>`:''}
  </div>
  <label class="vm-tick"><input type="checkbox" id="vd-all-agreed" data-on-change="${_on("_n6vAllSet","agreed",_P("checked"))}"><span>${esc(t('zvAllAgreedOnly'))}</span></label>
  <p class="am-meta" id="vd-all-n" role="status"></p>
  <div class="ss-form-acts"><button type="button" class="btn-primary" id="vd-all-go" data-on-click="${_on("_n6vAllGo")}"></button></div>`);
  _n6vAllPaint();
}
// ─ one person on this session: status, role, times, note, hours ─
function _vdManage(sid,cid){
  const W=_vm(),w=_vdW(sid),x=_vdOne(sid,cid);if(!x)return;
  const c=_vmCust(cid),roles=(w&&w.roles)||[],st=_vdState(x),wa=_vmWa(cid,sid),led=(W.hours||[]).filter(h=>h.session_id===sid&&h.customer_id===cid);
  const stOpts=['interested',...(_vm26(w)||x.status==='reserve'?['reserve']:[]),'accepted','done','no_show','declined','withdrawn','blocked',...(x.status==='ended'?['ended']:[])].map(s=>`<option value="${s}"${x.status===s?' selected':''}>${esc(_vmShiftLabel(s))}</option>`).join('');
  const role=roles.length?`<select id="vd-role" aria-label="${esc(t('zvRole'))}"><option value="">${esc(t('zdNoRole'))}</option>${[...new Set([...roles,...(x.role?[x.role]:[])])].map(r=>`<option value="${esc(r)}"${x.role===r?' selected':''}>${esc(r)}</option>`).join('')}</select>`:`<input id="vd-role" type="text" maxlength="40" aria-label="${esc(t('zvRole'))}" value="${esc(x.role||'')}">`;
  const b=(cls,fn,lbl)=>`<button type="button" class="${cls}" data-on-click="${_on(fn,sid,cid)}">${esc(lbl)}</button>`;
  const by=k=>k==='lead'?` · ${esc(t('zdByLead'))}`:'';
  _vmDlg(`${c.name||cid} · ${_vmSessLabel(sid)}`,`<div class="am-meta"><bdi>${esc(c.phone||'')}</bdi>${c.email?` · <bdi>${esc(c.email)}</bdi>`:''}${_vmWaIc(wa)}</div>
    <div class="vx-chips vm-mb"><span class="vx-pill vx-p-${x.status==='no_show'?'ns':st}">${esc(_vdStateLabel(x))}</span>${x.lead?`<span class="vx-lead">${_vxLeadIc(13)} ${esc(t('zdLead'))}</span>`:''}${x.clock_in?`<span class="am-meta">${esc(t('zdInAt').replace('{0}',_vmHm(x.clock_in)))}${by(x.clock_in_by)}${x.clock_out?` · ${esc(t('zdOutAt').replace('{0}',_vmHm(x.clock_out)))}${by(x.clock_out_by)}`:''}</span>`:''}</div>
    ${x.message||x.pref_role?`<p class="am-meta">${x.pref_role?`${esc(t('zvPrefRole'))}: ${esc(x.pref_role)}`:''}${x.message?` <bdi>${esc(x.message)}</bdi>`:''}</p>`:''}
    <div class="vm-form">
      <label>${esc(t('zvFStatus'))}<select id="vd-st">${stOpts}</select></label>
      <label>${esc(t('zvRole'))}${role}</label>
      <label>${esc(t('zvClockIn'))}<input id="vd-in" type="datetime-local" value="${esc(_vsfLocal(x.clock_in))}"></label>
      <label>${esc(t('zvClockOut'))}<input id="vd-out" type="datetime-local" value="${esc(_vsfLocal(x.clock_out))}"></label>
      <label class="vm-full">${esc(t('zdNote'))}<input id="vd-note" type="text" maxlength="300" value="${esc(x.note||'')}"></label>
    </div>${_vmSlots(w).length?`<div class="vm-ticks" id="vd-slots" role="group" aria-label="${esc(t('zfSlots'))}"><span class="vm-ticks-h">${esc(t('zfSlots'))}</span>${_vmSlots(w).map(n=>`<label class="vm-tick"><input type="checkbox" value="${esc(n.slot)}"${(x.slots||[]).includes(n.slot)?' checked':''}><span>${_vmSlotTxt(n)}</span></label>`).join('')}</div>`:''}
    <div class="ss-form-acts">
      ${b('btn-primary','_vdSave',t('saveBtn'))}
      ${st==='wait'||st==='asked'||st==='reserve'||st==='off'?b('btn-green','_vdInDlg',t('zdCheckIn')):''}
      ${st==='in'?b('btn-secondary','_vdOutDlg',t('zdCheckOut')):''}
      ${st==='in'?b('btn-secondary','_vdUndoIn',t('zdUndoIn')):''}
      ${st==='out'&&x.clock_out?b('btn-secondary','_vdUndoOut',t('zdUndoOut')):''}
      ${['accepted','done'].includes(x.status)&&(x.lead||!_vmMinor(sid,cid))?b('btn-secondary',x.lead?'_vdLeadOff':'_vdLeadOn',t(x.lead?'zdLeadOff':'zdLeadOn')):''}
      ${x.clock_in||led.some(h=>!h.voided_at)?'':b('btn-red','_vdRemove',t('zdRemove'))}
      <button type="button" class="btn-secondary" data-on-click="${_on("_vmOpen",cid)}">${esc(t('zdProfile'))}</button>
    </div>
    <h3 class="vm-h">${esc(t('zdHoursHere'))}: ${esc(_vmH(_vdGiven(sid,cid)))}</h3>
    ${_n6vRwChips(sid,cid)}
    <div class="vm-led">${led.map(h=>{const off=!!h.voided_at;return`<div class="vm-res-row${off?' vm-off':''}"><span><b dir="ltr">${(+h.hours>0?'+':'')+esc(_vmH(h.hours))}</b> · ${esc(shortDate(h.worked_on))}${h.note?` · <bdi>${esc(h.note)}</bdi>`:''}<span class="am-meta">${h.added_by?` · ${esc(h.added_by)}`:''}${off?` · ${esc(t('zvVoidedBy').replace('{0}',h.voided_by||''))}`:''}</span></span>${off?'':`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vdVoid",h.id,sid,cid)}">${esc(t('zvVoid'))}</button>`}</div>`;}).join('')||`<div class="am-meta">${esc(t('zvNoHours'))}</div>`}</div>
    <div class="vm-form">
      <label>${esc(t('zvHoursUnit'))}<input id="vd-h" type="text" data-num step="0.25" min="-24" max="24" inputmode="decimal"></label>
      <label>${esc(t('zvHoursNote'))}<input id="vd-hn" type="text" maxlength="300"></label>
    </div>
    <div class="ss-form-acts">${b('btn-secondary','_vdHoursAdd',t('zvAddHours'))}</div>
    <p class="am-meta">${esc(t('zvHoursHint'))}</p>`,true);
}
async function _vdSave(sid,cid){
  const x=_vdOne(sid,cid);if(!x)return;
  const g=k=>document.getElementById(k)?.value||'',st=g('vd-st'),role=g('vd-role').trim(),note=g('vd-note').trim(),a=g('vd-in'),o=g('vd-out');
  if(o&&!a){toast(t('zdErrOutNoIn'),'error');return;}
  if(a&&o&&o<=a){toast(t('zvErrTimes'),'error');return;}
  // The database keeps a clocked-in person on the team when told Declined (staff_volunteer_decide): say so, never Saved.
  if(st==='declined'&&st!==x.status&&x.clock_in){toast(t('zvErrAlreadyIn'),'error');return;}
  let ok=true;
  // A person the database left out (paused, removed, access ended) is not saved as on the team by the next call either (as _vdEnsure).
  if(st!==x.status&&(st==='accepted'||st==='declined')){const r=await _vrDecide(sid,[cid],st,()=>{});ok=!!(r&&!r.skipped);}
  if(ok&&(st!==x.status&&st!=='accepted'&&st!=='declined'||role!==(x.role||'')||note!==(x.note||'')))ok=!!await _vmRpc('staff_volunteer_shift_save',{p_session:sid,p_customer:cid,p_status:st,p_role:role,p_note:note},null,true);
  if(ok&&(a!==_vsfLocal(x.clock_in)||o!==_vsfLocal(x.clock_out)))ok=await _vdTimes(sid,cid,_vsfIso(a),_vsfIso(o));
  const sl=document.getElementById('vd-slots')?[...document.querySelectorAll('#vd-slots input:checked')].map(e=>e.value):null;
  if(ok&&sl&&sl.slice().sort().join()!==(x.slots||[]).slice().sort().join())ok=!!await _vmRpc('staff_volunteer_shift_slots',{p_session:sid,p_customer:cid,p_slots:sl});
  if(!ok)return;
  toast(t('zvSaved'));closeConfirm();
  if(st!==x.status||role!==(x.role||'')||note!==(x.note||'')){x.status=st;x.role=role||null;x.note=note||null;_vm().rev++;}
  renderVolunteers();
}
async function _vdInDlg(sid,cid){closeConfirm();await _vdIn(sid,cid);}
function _vdOutDlg(sid,cid){closeConfirm();_vdOutGo(sid,cid);}
async function _vdRemove(sid,cid){if(await _vmRpc('staff_volunteer_shift_save',{p_session:sid,p_customer:cid,p_status:null},'zdRemoved',true)){const W=_vm();W.shifts=(W.shifts||[]).filter(x=>!(x.session_id===sid&&x.customer_id===cid));W.rev++;closeConfirm();renderVolunteers();}}
function _vdHoursDay(sid){const d=String(_vmSess(sid)?.session_date||'').slice(0,10),today=_ksaYmd(Date.now());return d&&d<today?d:today;}
// One add at a time (_busyRun): a second tap while the first was on the wire added the hours twice.
async function _vdHoursAdd(sid,cid){return _busyRun('vdHoursAdd',async()=>{
  const h=Number(document.getElementById('vd-h')?.value||0),note=document.getElementById('vd-hn')?.value||null;
  const r=await _vmRpc('staff_volunteer_hours_add',{p_customer:cid,p_hours:h,p_on:_vdHoursDay(sid),p_session:sid,p_note:note},'zvHoursAdded');
  if(r){if(+r.reached>0)_n6vReached([{customer_id:cid,hours:r.reached}]);_vdManage(sid,cid);} // a level reached is said, as Give hours does
});}
async function _vdVoid(hid,sid,cid){if(!await _vmVoidAsk(true)){_vdManage(sid,cid);return;}await _vmRpc('staff_volunteer_hours_void',{p_id:hid},'zvVoided');_vdManage(sid,cid);}
// Hours straight from the row: the session and its day filled in.
function _vdHoursOpen(sid,cid){
  _vmDlg(`${t('zvAddHours')} · ${_vmName(cid)}`,_vmHoursForm('_vdHoursSave',[sid,cid]));
  const s=document.getElementById('vm-h-s'),d=document.getElementById('vm-h-on'),h=document.getElementById('vm-h');
  if(s){if(![...s.options].some(o=>o.value===sid))s.insertAdjacentHTML('beforeend',`<option value="${esc(sid)}">${esc(_vmSessLabel(sid))}</option>`);s.value=sid;}
  if(d)d.value=_vdHoursDay(sid);
  setTimeout(()=>h?.focus(),40);
}
async function _vdHoursSave(sid,cid){return _busyRun('vdHoursSave',async()=>{const r=await _vmRpc('staff_volunteer_hours_add',{p_customer:cid,..._vmHoursVals()},'zvHoursAdded');if(r){if(+r.reached>0)_n6vReached([{customer_id:cid,hours:r.reached}]);closeConfirm();renderVolunteers();}});}
// ─ many at once ─
function _vdSelMode(){const D=_vd();D.sel=D.sel?null:new Set();renderVolunteers();}
function _vdSelToggle(id){
  const D=_vd();if(!D.sel)return;const on=!D.sel.has(id);if(on)D.sel.add(id);else D.sel.delete(id);
  // Only the ticked row's box and the count change: the whole team was drawn again at each tick.
  const b=[...document.querySelectorAll('#vd-list .vd-selc')].filter(x=>x.closest('[data-cust]')?.getAttribute('data-cust')===String(id));
  if(!b.length){renderVolunteers(true);return;}
  b.forEach(x=>{x.setAttribute('aria-pressed',String(on));x.innerHTML=on?'&#10003;':'';});_vdSelPaint();
}
// Select all takes the team as shown; the offers waiting for an answer keep their own Accept all (only their own filter selects them).
function _vdSelAll(){const D=_vd();D.sel=new Set(_vdRows(_vdSid()).filter(x=>D.pill==='asked'||D.pill==='reserve'||!['asked','reserve'].includes(_vdState(x))).map(x=>x.customer_id));renderVolunteers(true);}
function _vdBulkInner(){
  const D=_vd(),n=D.sel?D.sel.size:0,b=(k,fn,args,cls)=>`<button type="button" class="btn-sm ${cls||'btn-secondary'}" data-needs-sel${n?'':' disabled'} data-on-click="${_on(fn,...args)}">${esc(t(k))}</button>`;
  return`<span class="vx-bulk-n" role="status">${esc(t('zvSelected').replace('{0}',String(n)))}</span>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_vdSelAll")}">${esc(t('zvSelAll'))}</button>
    ${b('zdCheckIn','_vdBulk',['in'],'btn-green')}${b('zdCheckOut','_vdBulk',['out'])}${b('zvAward','_vdBulkGive',[])}${b('zvShNoShow','_vdBulk',['no_show'])}${b('zdRemove','_vdBulk',['remove'])}
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_vdSelMode")}">${esc(t('zvSelStop'))}</button>`;
}
function _vdSelPaint(){_vxSelPaint('vd-sel-bar',_vd().sel);}
function _vdBulkGive(){const D=_vd();_vdGiveOpen(_vdSid(),[...(D.sel||[])]);}
async function _vdBulk(kind){
  const D=_vd(),sid=_vdSid(),now=new Date().toISOString();let ids=[...(D.sel||[])];if(!ids.length)return;
  let bad=0,queued=0;
  const call=async(fn,args)=>{let r;try{r=await sb.rpc(fn,args);}catch(e){r={error:e};}if(r.error)bad++;};
  const team=id=>{const x=_vdOne(sid,id);return !!x&&['accepted','done'].includes(x.status);};
  if(kind==='in'){
    // Who is not on the team yet is accepted first, as for one person (_vdEnsure). Who could not be (no network: an
    // acceptance cannot wait in the outbox; paused, removed, access ended) is not checked in, and is counted.
    const join=ids.filter(id=>!team(id));
    if(join.length&&!_isOffline())await _vrAcceptAsked(sid,join); // each on the role they asked for
    const left=new Set(join.filter(id=>!team(id)));bad+=left.size;ids=ids.filter(id=>!left.has(id));
  }
  if(kind==='in'||kind==='out'){
    const rows=[];
    // Whoever is passed over is counted with the failures (bug hunt 2026-12-09): a Check in of someone already finished, a Check out
    // of someone never checked in. Already in (for in) or already out (for out) is done, not a failure.
    for(const id of ids){const x=_vdOne(sid,id);if(kind==='in'&&!(x&&x.clock_in))rows.push({customer_id:id,in:now,out:null});else if(kind==='out'&&x&&x.clock_in&&!x.clock_out)rows.push({customer_id:id,in:x.clock_in,out:now});else if(kind==='in'?!!(x&&x.clock_out):!(x&&x.clock_in))bad++;}
    // ST14, as for one person (_vdTimes): no network, the network lost the call, or a change of theirs still waiting -
    // the desk's outbox keeps it and sends it when the connection is back (it used to be dropped and called Saved).
    const off=_isOffline(),wait=rows.filter(r=>off||_n6wPending(sid,r.customer_id));let send=rows.filter(r=>!wait.includes(r));
    // VL16: everyone in one call, when the database has it; else one by one.
    if(send.length){
      const r=await _n6wCall('staff_volunteer_shift_times_many',{p_session:sid,p_rows:send});
      if(!r.error){bad+=Array.isArray(r.data&&r.data.failed)?r.data.failed.length:0;send=[];}
      else if(_n6wNetErr(r.error)){wait.push(...send);send=[];}
      else if(!_n6wAbsent(r.error)){_n6wSay('staff_volunteer_shift_times_many',r.error);bad+=send.length;send=[];}
    }
    for(const x of send){let r;try{r=await sb.rpc('staff_volunteer_shift_times',{p_session:sid,p_customer:x.customer_id,p_in:x.in,p_out:x.out});}catch(e){r={error:e};}if(r&&r.error){if(_n6wNetErr(r.error))wait.push(x);else bad++;}}
    for(const x of wait){if(await _n6wTimesQueue(sid,x.customer_id,x.in,x.out,null,true))queued++;else bad++;}
  }else for(const id of ids){
    const x=_vdOne(sid,id);
    // No show only for who is on the team and not here (the row menu's 'wait'): never an interested, declined, withdrawn or
    // finished one. Whoever a bulk action passes over is counted with the failures, not called Saved (bug hunt 2026-11-18).
    if(kind==='no_show'){if(x&&_vdState(x)==='wait')await call('staff_volunteer_shift_save',{p_session:sid,p_customer:id,p_status:'no_show'});else bad++;}
    else if(kind==='remove'){if(x&&!x.clock_in&&!_vdGiven(sid,id))await call('staff_volunteer_shift_save',{p_session:sid,p_customer:id,p_status:null});else bad++;}
  }
  D.sel=new Set();await _n6vSessRead(sid,false);renderVolunteers(); // this session's team alone, as a change to one row reads (it read the whole section again)
  if(bad)toast(t('zvSomeFailed').replace('{0}',String(bad)),'error');
  if(queued)toast(t('zwQueued'));else if(!bad)toast(t('zvSaved'));
}
// ─ the view: what each row shows, kept on this device ─
function _vdViewOpen(){
  const P=_vdPrefs(),tick=(k,lbl,on)=>`<label class="vm-tick"><input type="checkbox"${on?' checked':''} data-on-change="${_on("_vdPref",k,_P("checked"))}"><span>${esc(lbl)}</span></label>`;
  _vmDlg(t('zdViewTitle'),`<div class="vm-ticks"><span class="vm-ticks-h">${esc(t('zdColsH'))}</span>
      ${tick('phone',t('zdColPhone'),P.cols.phone)}${tick('role',t('zvRole'),P.cols.role)}${tick('times',t('zdColTimes'),P.cols.times)}${tick('hours',t('zvHoursUnit'),P.cols.hours)}${tick('note',t('zdColNote'),P.cols.note)}${tick('tags',t('zdColTags'),P.cols.tags)}${tick('compact',t('zdCompact'),P.compact)}</div>
    <div class="vm-ticks"><span class="vm-ticks-h">${esc(t('zdHowH'))}</span>
      ${tick('auto',t('zdAuto'),P.auto)}<span class="am-meta vm-block">${esc(t('zdAutoHint'))}</span>${tick('ask',t('zdAsk'),P.ask)}</div>
    <p class="am-meta">${esc(t('zdViewHint'))}</p>`);
}
function _vdExport(sid){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const rows=_vdRows(sid);
  _downloadCsv('volunteer-shift.csv',[[t('nameLabel'),t('phoneNum'),t('zvFStatus'),t('zvRole'),t('zvClockIn'),t('zvClockOut'),t('zvAwarded'),t('zdNote')],...rows.map(x=>{const c=_vmCust(x.customer_id);return[c.name||'',c.phone||'',_vdStateLabel(x),x.role||'',_vsfLocal(x.clock_in).replace('T',' '),_vsfLocal(x.clock_out).replace('T',' '),_vdGiven(sid,x.customer_id),x.note||''];})],'volunteer team',rows.length);
}
// ── The volunteer report builder (the user, 2026-11-12: "create me a report builder for volunteers in the volunteering
// sessions") ── The volunteers of one opportunity or several, on a PDF or an Excel workbook: from Shifts (the opportunity on
// screen), Opportunities (the ones in its view) and an opportunity's ⋯ menu. Staff tick the opportunities, start from a set
// of columns (team list, sign-in sheet, contacts, hours and rewards, T-shirts, profiles, feedback), pick the columns (44)
// and the sections (summary, each opportunity, each role, T-shirt sizes, feedback, the list), filter (14), sort (16) and
// group (8). The summary, Each opportunity and Each role count every status the other filters keep (who came, who did not,
// who withdrew); T-shirt sizes, Feedback and the list follow the Status filter too. The team with its hours, rewards and
// feedback, and the accounts with both emergency contacts, are read fresh at each tap (_vbLoad); the dialog reads them once
// when it opens and again when the opportunities change, for its count and the choices that come from the people (roles,
// sizes, nationalities, tags). Choices stay on this device (cq_vol_rep_opts); the opportunities do not. Built on the other
// builders' pieces: the rpt-* dialog rows, _reportShell and _vrbXlsx. Keys zb*.
const VB_COLS=[
  {k:'seq',key:'repColSeq',w:6},{k:'sess',key:'zsOpp',w:30},{k:'name',key:'nameLabel',w:26},{k:'state',key:'zvFStatus',w:16},
  {k:'role',key:'zvRole',w:16},{k:'lead',key:'zdLead',w:8},{k:'phone',key:'phoneNum',w:18},{k:'wa',key:'zbColWa',w:18},
  {k:'email',key:'repColEmail',w:30},{k:'gender',key:'genderLabel',w:10},{k:'age',key:'zaAge',w:8},{k:'dob',key:'birthDateLabel',w:12},
  {k:'nat',key:'nationalityLabel',w:16},{k:'emName',key:'emTitle',w:24},{k:'emPhone',key:'emPhone',w:18},{k:'emRel',key:'selaColRel',w:14},
  {k:'em2',key:'em2Title',w:34},{k:'shirt',key:'zvShirt',w:10},{k:'skills',key:'zwSkills',w:24},{k:'days',key:'zpFreeOn',w:18},
  {k:'motive',key:'zvMotive',w:26},{k:'tags',key:'zvFTag',w:18},{k:'asked',key:'zbColAsked',w:18},{k:'pref',key:'zvPrefRole',w:16},
  {k:'msg',key:'zbColMsg',w:30},{k:'coming',key:'zvComing',w:12},{k:'brief',key:'zwBriefed',w:10},{k:'leave',key:'zbColLeave',w:10},
  {k:'inAt',key:'zvClockIn',w:10},{k:'outAt',key:'zvClockOut',w:10},{k:'worked',key:'zbColWorked',w:10},{k:'given',key:'zvAwarded',w:10},
  {k:'total',key:'zbColTotal',w:10},{k:'events',key:'zpEvents',w:10},{k:'noshows',key:'zvColNoShows',w:10},{k:'came',key:'zvColCame',w:10},
  {k:'code',key:'zbColCode',w:24},{k:'cert',key:'zvCert',w:20},{k:'rating',key:'zbColRating',w:8},{k:'again',key:'zvFbAgain',w:12},
  {k:'comment',key:'zbColComment',w:34},{k:'srate',key:'zbColSRate',w:10},{k:'scomm',key:'zbColSComm',w:34},{k:'savg',key:'zbColSAvg',w:10},{k:'why',key:'zbColWhy',w:28},{k:'note',key:'zdNote',w:28},{k:'sign',key:'zbColSign',w:18},
];
const VB_SETS={
  team:['seq','name','state','role','lead','phone','inAt','outAt','given'],
  signin:['seq','name','role','phone','inAt','outAt','sign'],
  contacts:['seq','name','phone','wa','email','emName','emPhone','emRel','em2'],
  hours:['seq','name','role','inAt','outAt','worked','given','total','code','cert'],
  shirts:['seq','name','role','shirt'],
  profile:['seq','name','gender','age','nat','skills','days','motive','events','total','noshows','came'],
  feedback:['seq','name','role','rating','again','comment'],
  staffrt:['seq','name','role','srate','scomm','savg'], // staff's ratings of the team (20261115230000)
};
// The opportunity column is in no set: the list is grouped under each opportunity's heading by default, and Excel carries the
// group as its first column.
const VB_SETKEYS={team:'zbSetTeam',signin:'zbSetSignin',contacts:'vrbSetContacts',hours:'zbSetHours',shirts:'vrbSetShirts',profile:'zbSetProfile',feedback:'zvFb',staffrt:'zbSetSRate'};
// A set's own choices besides its columns; leaving the set puts them back as they start (as _prbApplySet does).
const VB_SETX={shirts:{group:'shirt',sort:'shirt',secs:{summary:0,sess:0,roles:0,shirts:1,fb:0,list:1}},feedback:{fRated:'yes',sort:'rating',secs:{summary:0,sess:0,roles:0,shirts:0,fb:1,list:1}},staffrt:{sort:'srate',secs:{summary:0,sess:0,roles:0,shirts:0,fb:0,list:1}}};
const VB_SECS=[{k:'summary',key:'repOptSummary'},{k:'sess',key:'zbSecSess'},{k:'roles',key:'zbSecRoles'},{k:'shirts',key:'zbSecShirts'},{k:'fb',key:'zvFb'},{k:'list',key:'zbSecList'}];
// The states, in the order they sort and group: not here yet, on duty, finished, interested, did not come, not coming.
const VB_ST=['wait','in','out','asked','reserve','ns','off'];
const VB_STK={wait:'zdFigWait',in:'zdFigIn',out:'zdFigOut',asked:'zdFigAsked',reserve:'zvShReserve',ns:'zvShNoShow',off:'zdPOff'};
const VB_AGAIN={yes:'zvFbYes',maybe:'zvFbMaybe',no:'zvFbNo'};
const VB_AGES=[[0,17],[18,24],[25,34],[35,44],[45,200]];
const VB_SIZES=['XS','S','M','L','XL','XXL'];
const VB_SORTS=[['name','vrbSortName'],['nameZ','vrbSortNameZ'],['sess','zsOpp'],['state','zdSortState'],['role','zvRole'],['inAt','zdSortIn'],
  ['outAt','zbSortOut'],['worked','zbSortWorked'],['given','zbSortGiven'],['total','zvSortHours'],['events','zbSortEvents'],['young','vrbSortYoung'],
  ['old','vrbSortOld'],['shirt','zvShirt'],['asked','zbSortAsked'],['rating','zbSortRating'],['srate','zbSortSRate']];
const VB_GROUPS=[['none','vrbGNone'],['sess','zsOpp'],['state','zvFStatus'],['role','zvRole'],['shirt','zvShirt'],['gender','genderLabel'],['nat','nationalityLabel'],['age','zaAge']];
function _vbDefaults(set){
  const s=VB_SETS[set]?set:'team',cols={};VB_COLS.forEach(c=>{cols[c.k]=VB_SETS[s].includes(c.k)?1:0;});
  return{set:s,cols,secs:{summary:1,sess:1,roles:1,shirts:0,fb:0,list:1},
    fState:'team',fRole:'all',fGender:'all',fShirt:'all',fLead:'all',fHrs:'all',fBrief:'all',fConf:'all',fNat:'all',fAge:'all',fReward:'all',fRated:'all',fMiss:'all',fTag:'all',
    sort:'name',group:'sess'};
}
function _vbOpts(){
  if(!S._vbO){
    let sv=null;try{sv=JSON.parse(localStorage.getItem('cq_vol_rep_opts')||'null');}catch(_){}
    const d=_vbDefaults();
    S._vbO=sv&&typeof sv==='object'?{...d,...sv,cols:{...d.cols,...(sv.cols||{})},secs:{...d.secs,...(sv.secs||{})}}:d;
  }
  return S._vbO;
}
function _vbSave(){try{localStorage.setItem('cq_vol_rep_opts',JSON.stringify(_vbOpts()));}catch(_){}}
function _vbDay(sid){return String(_vmSess(sid)?.session_date||sid||'').slice(0,10);}
// The opportunities in the order of their day.
function _vbSids(ids){return[...ids].sort((a,b)=>_vbDay(a).localeCompare(_vbDay(b))||String(a).localeCompare(String(b)));}
function _vbWorked(x){if(!x.clock_in||!x.clock_out)return null;const h=(+new Date(x.clock_out)-+new Date(x.clock_in))/36e5;return isFinite(h)&&h>0?Math.round(h*100)/100:null;}
function _vbIdx(z){const i=VB_SIZES.indexOf(String(z||'').toUpperCase());return i<0?VB_SIZES.length:i;}
function _vbAgeBand(age){const i=age==null?-1:VB_AGES.findIndex(([a,b])=>age>=a&&age<=b);return i<0?null:i;}
function _vbAgeTxt(i){const[a,b]=VB_AGES[i];return a===0?'< '+(b+1):b>=200?a+'+':a+'–'+b;}
function _vbR2(n){return Math.round((+n||0)*100)/100;}
// Everyone who registered on the opportunities (every status), with their account, profile, hours, rewards and rating.
// A read the database refuses ends it (said unless quiet); the free rides, certificates and ratings are extras, and a
// database without one (before 20261109120000 / 20261111140000) leaves its columns empty.
async function _vbLoad(sids,quiet){
  quiet=quiet||!!S._rxPrev; // the live preview says nothing, after its read too (_rxIn)
  const has=new Set((sids||[]).filter(Boolean)),ids0=[...has];if(!ids0.length)return null;
  const mine=(r,k)=>r.error?[]:(r.data||[]).filter(x=>x&&has.has(x[k]));
  // Every row of the opportunities picked (bug hunt 2026-11-18): one request stops at PostgREST's 1,000 rows, and a report
  // over many opportunities came out short with no word. 100 opportunities a request, each read a page at a time by a
  // unique column; a page refused refuses the whole read.
  const each=async(mk,key)=>{const out=[];for(let i=0;i<ids0.length;i+=100){const part=ids0.slice(i,i+100),r=await _pagedAll(()=>mk(part).order(key),key);if(r.error)return r;out.push(...(r.data||[]));}return{data:out,error:null};};
  const[a,b,c,d,f,g]=await Promise.all([_vmShQ(q=>each(p=>sb.from('volunteer_shifts').select(q).in('session_id',p),'id')),
    _n6vGet(each(p=>sb.from('volunteer_hours').select(VM_H_COLS).in('session_id',p),'id')),
    _n6vGet(each(p=>sb.from('promo_codes').select(VM_PC_COLS).in('volunteer_session_id',p),'id')),
    _vmVcQ(q=>each(p=>sb.from('volunteer_certs').select(q).in('session_id',p),'id')),
    _n6vGet(each(p=>sb.from('volunteer_feedback').select('shift_id,session_id,customer_id,rating,again,comment').in('session_id',p),'shift_id')),
    _n6vGet(each(p=>sb.from('volunteer_ratings').select(VM_RT_COLS).in('session_id',p),'id'))]);
  if(a.error||b.error){if(!quiet)toast(t('errConnection'),'error');return null;}
  const sh=mine(a,'session_id'),hrs=mine(b,'session_id').filter(h=>!h.voided_at),codes=mine(c,'volunteer_session_id').filter(p=>p.active!==false);
  const certs=mine(d,'session_id').filter(q=>q.kind==='session'&&!q.revoked_at),fb=mine(f,'session_id'),rts=mine(g,'session_id');
  const ids=[...new Set(sh.map(x=>x.customer_id).filter(Boolean))],m=new Map();
  for(let i=0;i<ids.length;i+=150){
    const part=ids.slice(i,i+150),r=await _emFetch('id,name,email,phone,whatsapp_same,whatsapp,birth_date,gender,nationality,volunteer_hours',cols=>sb.from('customers').select(cols).in('id',part));
    if(r.error){if(!quiet)toast(t('errConnection'),'error');return null;}
    (r.data||[]).forEach(x=>m.set(String(x.id),x));
  }
  const of=(L,x,k)=>L.find(y=>y[k||'session_id']===x.session_id&&y.customer_id===x.customer_id)||null;
  return{sids:_vbSids(ids0),rows:sh.map(x=>{
    const id=x.customer_id,c={..._vmCust(id),...(m.get(String(id))||{})},v=_n6wVol(id)||{},hs=hrs.filter(h=>h.session_id===x.session_id&&h.customer_id===id);
    const st=x.status==='no_show'&&!x.clock_in?'ns':_vdState(x);
    return{x,c,v,sid:x.session_id,st,team:st==='wait'||st==='in'||st==='out',came:st==='in'||st==='out',
      age:_n6wAge(c.birth_date,_vbDay(x.session_id)),g:c.gender==='male'||c.gender==='female'?c.gender:'',nat:String(c.nationality||''),shirt:String(v.shirt||'').trim(),
      given:_vbR2(hs.reduce((s,h)=>s+(+h.hours||0),0)),awarded:hs.some(h=>h.source==='session'),worked:_vbWorked(x),
      tot:c.volunteer_hours!=null?_vbR2(c.volunteer_hours):_vbR2(_vmHoursOf(id)),
      code:of(codes,x,'volunteer_session_id'),cert:of(certs,x),fb:of(fb,x),rt:of(rts,x)};
  })};
}
// noState: every filter but Status (what the summary, Each opportunity and Each role count).
function _vbOk(r,o,noState){
  const x=r.x,c=r.c;
  if(!noState&&o.fState!=='all'&&!(o.fState==='team'?r.team:o.fState==='came'?r.came:r.st===o.fState))return false;
  if(o.fRole!=='all'&&(o.fRole==='-'?!!x.role:x.role!==o.fRole))return false;
  if(o.fGender!=='all'&&(o.fGender==='none'?!!r.g:r.g!==o.fGender))return false;
  if(o.fShirt!=='all'&&(o.fShirt==='none'?!!r.shirt:r.shirt!==o.fShirt))return false;
  if(o.fLead!=='all'&&(o.fLead==='yes')!==!!x.lead)return false;
  if(o.fHrs==='given'?!(r.given>0):o.fHrs==='due'?!(r.came&&!r.awarded):o.fHrs==='none'?r.given>0:false)return false;
  if(o.fBrief!=='all'&&(o.fBrief==='yes')!==!!x.briefed_at)return false;
  if(o.fConf==='yes'?!x.coming_at:o.fConf==='no'?!(x.status==='accepted'&&!x.clock_in&&!x.coming_at):false)return false;
  if(o.fNat!=='all'){const sa=/^saudi/i.test(r.nat);if(o.fNat==='sa'?!sa:o.fNat==='nonsa'?(sa||!r.nat):o.fNat==='none'?!!r.nat:r.nat!==o.fNat)return false;}
  if(o.fAge!=='all'){
    if(o.fAge==='none'){if(r.age!=null)return false;}
    else{const[a,b]=o.fAge.split('-').map(Number);if(r.age==null||r.age<a||r.age>b)return false;}
  }
  if(o.fReward==='code'?!r.code:o.fReward==='cert'?!r.cert:o.fReward==='none'?!!(r.code||r.cert):false)return false;
  if(o.fRated!=='all'&&(o.fRated==='yes')!==!!r.fb)return false;
  if(o.fMiss!=='all'){
    const miss={em:!c.emergency_phone,dob:!c.birth_date,nat:!r.nat,gender:!r.g,shirt:!r.shirt};
    if(o.fMiss==='any'?!Object.values(miss).some(Boolean):!miss[o.fMiss])return false;
  }
  if(o.fTag!=='all'&&!(r.v.tags||[]).includes(o.fTag))return false;
  return true;
}
function _vbSort(rows,s,sids){
  const dir=['nameZ','old','worked','given','total','events','rating','srate'].includes(s)?-1:1,coll=new Intl.Collator(S.lang||'en',{numeric:true,sensitivity:'base'});
  const si=new Map(sids.map((id,i)=>[id,i])),nm=r=>r.c.name||'',ms=v=>Date.parse(v||'')||null;
  const key=r=>{const x=r.x;
    return s==='name'||s==='nameZ'?nm(r):s==='sess'?si.get(r.sid):s==='state'?VB_ST.indexOf(r.st):s==='role'?(x.role||null)
      :s==='inAt'?ms(x.clock_in):s==='outAt'?ms(x.clock_out):s==='worked'?r.worked:s==='given'?(r.given||null):s==='total'?r.tot
      :s==='events'?_vmEventsN(x.customer_id):s==='young'||s==='old'?r.age:s==='shirt'?(r.shirt?_vbIdx(r.shirt):null)
      :s==='asked'?ms(x.created_at):s==='rating'?(r.fb?+r.fb.rating:null):s==='srate'?(r.rt?+r.rt.rating:null):null;};
  return rows.sort((a,b)=>{
    const x=key(a),y=key(b),bx=x==null||x==='',by=y==null||y==='';
    const c=bx||by?(bx===by?0:bx?1:-1):(typeof x==='string'?coll.compare(x,String(y)):x-y)*dir;
    return c||(si.get(a.sid)-si.get(b.sid))||coll.compare(nm(a),nm(b));
  });
}
function _vbGroupOf(r,g,sids){
  if(g==='sess')return[sids.indexOf(r.sid),_vmSessLabel(r.sid)];
  if(g==='state')return[VB_ST.indexOf(r.st),t(VB_STK[r.st])];
  if(g==='role')return r.x.role?[0,r.x.role]:[1,t('zdNoRole')];
  if(g==='shirt')return r.shirt?[_vbIdx(r.shirt),r.shirt]:[99,t('vrbNotSet')];
  if(g==='gender')return r.g==='female'?[0,t('genderFemale')]:r.g==='male'?[1,t('genderMale')]:[2,t('vrbNotSet')];
  if(g==='nat')return r.nat?[/^saudi/i.test(r.nat)?0:1,nationalityLabel(r.nat)]:[2,t('vrbNotSet')];
  if(g==='age'){const i=_vbAgeBand(r.age);return i==null?[99,t('vrbNotSet')]:[i,_vbAgeTxt(i)];}
  return[0,''];
}
// What goes on the sheet: the groups in order (a role or nationality by name after its first key), the rows in the picked
// sort inside each, numbered 1..N down the whole sheet, and the columns. all: the rows every filter but Status keeps.
function _vbBuild(d,o){
  const sids=d.sids,all=d.rows.filter(r=>_vbOk(r,o,true)),rows=_vbSort(all.filter(r=>_vbOk(r,o)),o.sort,sids),gs=new Map();
  rows.forEach(r=>{const[ord,lbl]=_vbGroupOf(r,o.group,sids),k=o.group==='none'?'':ord+'|'+lbl;if(!gs.has(k))gs.set(k,{ord,lbl:o.group==='none'?'':lbl,rows:[]});gs.get(k).rows.push(r);});
  const coll=new Intl.Collator(S.lang||'en',{sensitivity:'base'}),groups=[...gs.values()].sort((a,b)=>a.ord-b.ord||coll.compare(a.lbl,b.lbl));
  let n=0;groups.forEach(g=>g.rows.forEach(r=>{r.seq=++n;}));
  const cols=VB_COLS.filter(c=>o.cols[c.k]);
  return{sids,all,groups,rows:groups.flatMap(g=>g.rows),cols:cols.length?cols:VB_COLS.filter(c=>c.k==='name')};
}
function _vbCell(k,r){
  const x=r.x,c=r.c,v=r.v;
  switch(k){
    case'seq':return r.seq;
    case'sess':return _vmSessLabel(r.sid);
    case'name':return c.name||'';
    case'state':return _vdStateLabel(x);
    case'role':return x.role||'';
    case'lead':return x.lead?t('repYes'):'';
    case'phone':return c.phone||'';
    case'wa':return v.whatsapp||(c.whatsapp_same?c.phone:c.whatsapp)||'';
    case'email':return c.email||'';
    case'gender':return r.g==='female'?t('genderFemale'):r.g==='male'?t('genderMale'):'';
    case'age':return r.age!=null?r.age:'';
    case'dob':return c.birth_date?String(c.birth_date).slice(0,10).split('-').reverse().join('/'):'';
    case'nat':return r.nat?nationalityLabel(r.nat):'';
    case'emName':return c.emergency_phone?c.emergency_name||'':'';
    case'emPhone':return c.emergency_phone||'';
    case'emRel':return c.emergency_phone&&EM_RELS.includes(c.emergency_relation)?t('emRel_'+c.emergency_relation):'';
    case'em2':return c.emergency2_phone?[c.emergency2_name||'',c.emergency2_phone,EM_RELS.includes(c.emergency2_relation)?t('emRel_'+c.emergency2_relation):''].filter(Boolean).join(' · '):'';
    case'shirt':return r.shirt;
    case'skills':return v.skills||'';
    case'days':return Array.isArray(v.days)&&v.days.length?v.days.map(_n6wDay).join(' '):'';
    case'motive':return _vxMot(v);
    case'tags':return(v.tags||[]).join(', ');
    case'asked':return x.created_at?fmtStamp(x.created_at):'';
    case'pref':return x.pref_role||'';
    case'msg':return x.message||'';
    case'coming':return x.coming_at?t('repYes'):x.status==='accepted'&&!x.clock_in?t('repNo'):'';
    case'brief':return x.briefed_at?t('repYes'):r.team?t('repNo'):'';
    case'leave':return x.plan_leave?String(x.plan_leave).slice(0,5):'';
    case'inAt':return _vmHm(x.clock_in);
    case'outAt':return _vmHm(x.clock_out);
    case'worked':return r.worked!=null?r.worked:'';
    case'given':return r.given||'';
    case'total':return r.tot;
    case'events':return _vmEventsN(x.customer_id);
    case'noshows':return _n6vRel(x.customer_id).ns;
    case'came':{const p=_n6vRel(x.customer_id).pct;return p!=null?p+'%':'';}
    case'code':return r.code?`${r.code.code} · ${_vmRwSt({k:'code',c:r.code})[1]}`:'';
    case'cert':return r.cert?r.cert.serial||'':'';
    case'rating':return r.fb?+r.fb.rating||'':'';
    case'again':return r.fb&&VB_AGAIN[r.fb.again]?t(VB_AGAIN[r.fb.again]):'';
    case'comment':return r.fb&&r.fb.comment||'';
    case'srate':return r.rt?+r.rt.rating||'':'';
    case'scomm':return r.rt&&r.rt.comment||'';
    case'savg':{const a=_vrtAvg(x.customer_id);return a.avg!=null?+_vrtTxt(a.avg):'';}
    case'why':return _vxWhy(x);
    case'note':return x.note||'';
    case'sign':return'';
  }
  return'';
}
function _vbAvg(rs){const L=rs.filter(r=>r.fb&&+r.fb.rating>0);return L.length?(L.reduce((a,r)=>a+(+r.fb.rating),0)/L.length).toFixed(1):'';}
// The tables the sections and the Excel sheets share. Each opportunity and Each role count b.all (every status); the
// T-shirt sizes and the feedback count the people on the list.
function _vbTally(b){
  const n=(rs,f)=>rs.filter(f).length,hrs=rs=>_vbR2(rs.reduce((a,r)=>a+(+r.given||0),0));
  const line=rs=>[n(rs,r=>r.team),n(rs,r=>r.came),n(rs,r=>r.st==='ns'),n(rs,r=>r.st==='off'),n(rs,r=>r.st==='asked'),hrs(rs),n(rs,r=>r.code),n(rs,r=>r.cert),_vbAvg(rs)];
  const need=id=>+((_vdW(id)||{}).needed)||0;
  const sess=b.sids.map(id=>[_vmSessLabel(id),need(id)||'',...line(b.all.filter(r=>r.sid===id))]);
  const needs=new Map();b.sids.forEach(id=>((_vdW(id)||{}).role_needs||[]).forEach(x=>{if(x&&x.name&&+x.needed>0)needs.set(x.name,(needs.get(x.name)||0)+(+x.needed));}));
  const roleLine=(l,rs,nd)=>[l,nd||'',n(rs,r=>r.team),n(rs,r=>r.came),n(rs,r=>r.st==='ns'),hrs(rs)];
  const named=[...new Set([...needs.keys(),...b.all.map(r=>r.x.role).filter(Boolean)])],none=b.all.filter(r=>!r.x.role);
  const roles=[...named.map(nm=>roleLine(nm,b.all.filter(r=>r.x.role===nm),needs.get(nm))),...(none.some(r=>r.team||r.st==='ns')?[roleLine(t('zdNoRole'),none,'')]:[])];
  const many=b.sids.length>1,sizes=[...new Set(b.rows.map(r=>r.shirt).filter(Boolean))].sort((a,z)=>_vbIdx(a)-_vbIdx(z)||a.localeCompare(z));
  const sizeLine=(l,f)=>[l,...(many?b.sids.map(id=>n(b.rows,r=>r.sid===id&&f(r))):[]),n(b.rows,f)];
  const shirts=[...sizes.map(z=>sizeLine(z,r=>r.shirt===z)),...(b.rows.some(r=>!r.shirt)?[sizeLine(t('vrbNotSet'),r=>!r.shirt)]:[])];
  const rated=b.rows.filter(r=>r.fb);
  return{tiles:[[n(b.all,r=>r.team)+(b.sids.length===1&&need(b.sids[0])?' / '+need(b.sids[0]):''),t('zdFigTeam')],[n(b.all,r=>r.came),t('zbStCame')],[n(b.all,r=>r.st==='ns'),t('zvShNoShow')],
      [hrs(b.all),t('zvAwarded')],[n(b.all,r=>r.code),t('zbColCodes')],[n(b.all,r=>r.cert),t('zbColCerts')],...(b.all.some(r=>r.fb)?[[_vbAvg(b.all),t('zbAvg')]]:[])],
    sess,sessTotal:[t('repTotal'),b.sids.reduce((a,id)=>a+need(id),0)||'',...line(b.all)],
    sessHead:[t('zsOpp'),t('zbColNeeded'),t('zdFigTeam'),t('zbStCame'),t('zvShNoShow'),t('zdPOff'),t('zdFigAsked'),t('zvAwarded'),t('zbColCodes'),t('zbColCerts'),t('zbColRating')],
    roles,rolesHead:[t('zvRole'),t('zbColNeeded'),t('zdFigTeam'),t('zbStCame'),t('zvShNoShow'),t('zvAwarded')],
    shirts,shirtsTotal:sizeLine(t('repTotal'),()=>true),shirtsHead:[t('zvShirt'),...(many?b.sids.map(_vmSessLabel):[]),t('repTotal')],
    fbTiles:rated.length?[[_vbAvg(rated),t('zbAvg')],...Object.keys(VB_AGAIN).map(k=>[n(rated,r=>r.fb.again===k),`${t('zvFbAgain')}: ${t(VB_AGAIN[k])}`])]:[],
    fb:rated.map(r=>[r.c.name||'',+r.fb.rating||'',VB_AGAIN[r.fb.again]?t(VB_AGAIN[r.fb.again]):'',r.fb.comment||'']),fbHead:[t('nameLabel'),t('zbColRating'),t('zvFbAgain'),t('zbColComment')]};
}
function _vbHtml(b,o){
  const tile=(n,l)=>`<div class="total-item"><span class="total-num">${esc(String(n))}</span><span class="total-lbl">${esc(l)}</span></div>`;
  const cell=v=>`<bdi>${esc(String(v))||'—'}</bdi>`;
  const tbl=(head,rows)=>`<table><thead><tr>${head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr${r.cls?` class="${r.cls}"`:''}>${r.cells.map((v,i)=>`<td${i===0?' class="rp-name"':''}>${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const T=_vbTally(b),out=[];
  if(o.secs.summary)out.push(`<div class="totals">${T.tiles.map(([n,l])=>tile(n,l)).join('')}</div>`);
  if(o.secs.sess&&T.sess.length)out.push(`<h2>${esc(t('zbSecSess'))}</h2>${tbl(T.sessHead,[...T.sess.map(c=>({cells:c})),...(T.sess.length>1?[{cls:'rp-b8',cells:T.sessTotal}]:[])])}`);
  if(o.secs.roles&&T.roles.length)out.push(`<h2>${esc(t('zbSecRoles'))}</h2>${tbl(T.rolesHead,T.roles.map(c=>({cells:c})))}`);
  if(o.secs.shirts&&T.shirts.length)out.push(`<h2>${esc(t('zbSecShirts'))}</h2>${tbl(T.shirtsHead,[...T.shirts.map(c=>({cells:c})),{cls:'rp-b8',cells:T.shirtsTotal}])}`);
  if(o.secs.fb&&T.fb.length)out.push(`<h2>${esc(t('zvFb'))} · ${T.fb.length}</h2><div class="totals">${T.fbTiles.map(([n,l])=>tile(n,l)).join('')}</div>${tbl(T.fbHead,T.fb.map(c=>({cells:c})))}`);
  if(o.secs.list){
    const ci=b.cols.map(c=>c.k),cls=k=>k==='seq'?' class="rp-seq"':k==='name'?' class="rp-name"':k==='sign'?' class="rp-sign"':'';
    const tr=r=>`<tr>${ci.map(k=>`<td${cls(k)}>${k==='sign'?'':cell(_vbCell(k,r))}</td>`).join('')}</tr>`;
    b.groups.forEach(g=>out.push(`${g.lbl?`<h2>${esc(g.lbl)} · ${g.rows.length}</h2>`:(out.length?`<h2>${esc(t('zbSecList'))} · ${g.rows.length}</h2>`:'')}<table><thead><tr>${b.cols.map(c=>`<th>${esc(t(c.key))}</th>`).join('')}</tr></thead><tbody>${g.rows.map(tr).join('')}</tbody></table>`));
  }
  return out.join('\n')||`<div class="rp-none">${esc(t('vrbNoRows'))}</div>`;
}
// The sheet's title line: the one opportunity's day and name, or how many and from which day to which.
function _vbWhat(sids){
  if(sids.length===1){const s=_vmSess(sids[0]);return s?`${shortDate(s.session_date||s.id)} &middot; ${esc(_evName(s))}`:esc(sids[0]);}
  const a=_vbDay(sids[0]),z=_vbDay(sids[sids.length-1]);
  return`${esc(_tnk('zbNOpps',sids.length).replace('{0}',String(sids.length)))} &middot; ${shortDate(a)}${a!==z?' – '+shortDate(z):''}`;
}
async function printVolReport(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const st=S._vb;if(!st||!st.sids.size){toast(t('zbPickOpp'),'warning');return;}
  const win=null; // the report opens in the viewer inside the site (2026-11-13): no window to open on the tap
  const cx=_rxCtx(),o=_vbOpts(),d=_vbHeld(st)||await _vbLoad([...st.sids],cx.prev);
  return _rxIn(cx,()=>{ // a preview's own, or the staffer's (bug hunt 2026-11-18)
  if(!d){try{win&&win.close();}catch(_){}return;}
  const b=_vbBuild(d,o),what=t('zbTitle');
  const html=_reportShell({rid:'vol',kind:esc(what),title:_vbWhat(b.sids),refNo:'MM-RPT-'+_vbDay(b.sids[0]).slice(2,10).replace(/-/g,'')+'-VOL',
    maxWidth:b.cols.length>12?'1500px':'1180px',body:_vbHtml(b,o)});
  logAction(_lgw(()=>t('logPrintedReport')));_piiExport(what,b.rows.length,_piiCols(b.cols.map(c=>t(c.key))),'print');
  if(_openReport(html,1300,760,win)===null)toast(t('repPopupBlocked'),'info');
  });
}
async function exportVolXlsx(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const st=S._vb;if(!st||!st.sids.size){toast(t('zbPickOpp'),'warning');return;}
  const o=_vbOpts(),d=_vbHeld(st)||await _vbLoad([...st.sids]);if(!d)return;
  const b=_vbBuild(d,o),T=_vbTally(b),what=_lgw(()=>t('zbTitle')),grp=o.group!=='none',sheets=[],z=a=>a.map(()=>0),tot=(a,i)=>a.map((_,j)=>j===i?5:0);
  if(o.secs.list||!(o.secs.sess||o.secs.roles||o.secs.shirts||o.secs.fb)){
    const cols=b.cols.filter(c=>c.k!=='sign'),rows=[];
    b.groups.forEach(g=>g.rows.forEach(r=>rows.push([...(grp?[g.lbl]:[]),...cols.map(c=>_vbCell(c.k,r))])));
    sheets.push({name:t('zbSecList'),head:[...(grp?[t('vrbGroup')]:[]),...cols.map(c=>t(c.key))],widths:[...(grp?[28]:[]),...cols.map(c=>c.w)],rows,st:z(rows),filter:1});
  }
  if(o.secs.sess&&T.sess.length){const rows=[...T.sess,...(T.sess.length>1?[T.sessTotal]:[])];sheets.push({name:t('zbSecSess'),head:T.sessHead,widths:T.sessHead.map((_,i)=>i?12:32),rows,st:tot(rows,T.sess.length)});}
  if(o.secs.roles&&T.roles.length)sheets.push({name:t('zbSecRoles'),head:T.rolesHead,widths:T.rolesHead.map((_,i)=>i?12:24),rows:T.roles,st:z(T.roles)});
  if(o.secs.shirts&&T.shirts.length){const rows=[...T.shirts,T.shirtsTotal];sheets.push({name:t('zbSecShirts'),head:T.shirtsHead,widths:T.shirtsHead.map((_,i)=>i?16:14),rows,st:tot(rows,T.shirts.length)});}
  if(o.secs.fb&&T.fb.length)sheets.push({name:t('zvFb'),head:T.fbHead,widths:[26,10,16,60],rows:T.fb,st:z(T.fb)});
  if(!b.rows.length&&!sheets.some(s=>s.rows.length)){toast(t('vrbNoRows'),'warning');return;}
  _piiExport(what,b.rows.length,_piiCols(b.cols.map(c=>t(c.key))),'export');
  const a=_vbDay(b.sids[0]),e=_vbDay(b.sids[b.sids.length-1]);
  _vrbXlsx(sheets,`volunteers_${a}${e!==a?'_'+e:''}_${o.set||'report'}.xlsx`);
  try{logAction(_lgw(()=>_tnk('logCsvExport',b.rows.length,1).replace('{0}',_lgwV(what)).replace('{1}',String(b.rows.length))));}catch(_){}
}
// The builder's dialog. sid: the opportunity it opens on (Shifts' one when none); many: several (Opportunities' view).
function _vbOpen(sid,many){
  if(!_can('export')){toast(t('capNoExport'),'error');return;} // as the other report builders: only with the export right
  const L=(Array.isArray(many)&&many.length?many:[sid||_vdSid()]).filter(id=>id&&_vmSess(id));
  S._vb={sids:new Set(L),d:null,tok:0};_vbPaint();_vbRead(true);
}
// The opportunities in Opportunities' view (upcoming, open or past) that have volunteers switched on.
function _vbOpenView(){const{map,rows}=_vmSessRows();_vbOpen('',rows.filter(s=>map.has(s.id)).map(s=>s.id));}
// Read again for the opportunities ticked; a later read wins, and a dialog closed meanwhile is not painted again.
// now: the dialog opening. A run of ticks makes one read, a moment after the last (full review 2026-12-22: each tick read
// six tables and the accounts for every ticked opportunity again, all at once).
function _vbRead(now){
  const st=S._vb;if(!st)return;const tok=++st.tok;st.d=null;st.dk='';_vbCount();
  clearTimeout(st.tm);if(!st.sids.size)return;
  const go=()=>{const ids=[...st.sids],k=ids.join('|');_vbLoad(ids,true).then(d=>{if(S._vb===st&&st.tok===tok&&document.getElementById('vb-count')){st.d=d;st.dk=d?k:'';st.dAt=Date.now();_vbPaint();}});};
  if(now)go();else st.tm=setTimeout(go,400);
}
// What the dialog read under a minute ago for exactly the ticked opportunities serves the PDF and the Excel: no second read.
function _vbHeld(st){return st&&st.d&&st.dk===[...st.sids].join('|')&&Date.now()-(st.dAt||0)<60000?st.d:null;}
function _vbBd(event,el){if(event.target===el)_closePrintOpts();}
function _vbCountTxt(){
  const st=S._vb;if(!st)return'';
  if(!st.sids.size)return esc(t('zbPickOpp'));
  if(!st.d)return`${t('vrbCountLbl')}: …`;
  const b=_vbBuild(st.d,_vbOpts());
  return`${t('vrbCountLbl')}: <span class="rpt-c-text">${b.rows.length}</span> / ${st.d.rows.length}`;
}
function _vbCount(){const el=document.getElementById('vb-count');if(el)el.innerHTML=_vbCountTxt();}
function _vbOpp(id){const st=S._vb;if(!st)return;if(st.sids.has(id))st.sids.delete(id);else st.sids.add(id);_repPaintRow('opp',id,st.sids.has(id),_vbPaint);_vbRead();}
function _vbOppAll(on){const st=S._vb;if(!st)return;st.sids=new Set(on?_vdSessIds():[]);_vbPaint();_vbRead();}
function _vbToggle(kind,k){
  const o=_vbOpts();o[kind][k]=o[kind][k]?0:1;
  if(kind==='cols'){o.set='';document.querySelectorAll('#print-opts-modal [data-vb-set]').forEach(x=>{x.className='btn-sm btn-secondary';x.setAttribute('aria-pressed','false');});}
  _vbSave();_repPaintRow(kind,k,o[kind][k],_vbPaint);_vbCount();
}
function _vbSet(k,v){const o=_vbOpts();o[k]=v;_vbSave();_vbCount();_rbAgain();}
function _vbApplySet(o,k){
  const d=_vbDefaults(),cp=v=>v&&typeof v==='object'?{...v}:v;
  Object.entries(VB_SETX).forEach(([s,x])=>{if(s!==k)Object.keys(x).forEach(f=>{o[f]=cp(d[f]);});});
  o.set=k;o.cols=_vbDefaults(k).cols;
  Object.entries(VB_SETX[k]||{}).forEach(([x,v])=>{o[x]=cp(v);});
}
function _vbUseSet(k){_vbApplySet(_vbOpts(),k);_vbSave();_vbPaint();}
function _vbReset(){S._vbO=_vbDefaults();_vbSave();_vbPaint();}
// The filters; the roles, sizes, nationalities and tags come from the people once they are read.
function _vbFilterDefs(rows){
  const ns=t('vrbNotSet'),all=['all',t('filterAll')],rs=rows||[],coll=new Intl.Collator(S.lang||'en',{sensitivity:'base'});
  const uniq=f=>[...new Set(rs.flatMap(f).filter(Boolean))];
  const roles=uniq(r=>[r.x.role]).sort(coll.compare),tags=uniq(r=>r.v.tags||[]).sort(coll.compare);
  const sizes=uniq(r=>[r.shirt]).sort((a,b)=>_vbIdx(a)-_vbIdx(b)||coll.compare(a,b)),nats=uniq(r=>[r.nat]).sort((a,b)=>coll.compare(nationalityLabel(a),nationalityLabel(b)));
  return[
    ['fState',t('zvFStatus'),[['team',t('zdFigTeam')],['came',t('zbStCame')],...VB_ST.map(s=>[s,t(VB_STK[s])]),['all',t('zdPAll')]]],
    ['fRole',t('zvRole'),[all,...roles.map(x=>[x,x]),['-',t('zdNoRole')]]],
    ['fGender',t('genderLabel'),[all,['female',t('genderFemale')],['male',t('genderMale')],['none',ns]]],
    ['fShirt',t('zvShirt'),[all,...sizes.map(z=>[z,z]),['none',ns]]],
    ['fLead',t('zdLead'),[all,['yes',t('repYes')],['no',t('repNo')]]],
    ['fHrs',t('zvAwarded'),[all,['given',t('zdFHrsGiven')],['due',t('zdFHrsDue')],['none',t('zbHrsNone')]]],
    ['fBrief',t('zwBriefed'),[all,['yes',t('zwBriefed')],['no',t('zdFBriefNo')]]],
    ['fConf',t('zvComing'),[all,['yes',t('zvComing')],['no',t('zvNotConf')]]],
    ['fNat',t('nationalityLabel'),[all,['sa',t('zbSaudi')],['nonsa',t('zbNonSaudi')],...nats.map(x=>[x,nationalityLabel(x)]),['none',ns]]],
    ['fAge',t('zaAge'),[all,...VB_AGES.map(([a,b],i)=>[a+'-'+b,_vbAgeTxt(i)]),['none',ns]]],
    ['fReward',t('zrTitle'),[all,['code',t('zbColCode')],['cert',t('zvCert')],['none',t('zbRwNone')]]],
    ['fRated',t('zvFb'),[all,['yes',t('zbRatedYes')],['no',t('zbRatedNo')]]],
    ['fMiss',t('vrbFMiss'),[all,['any',t('vrbMissAny')],['em',t('emTitle')],['dob',t('birthDateLabel')],['nat',t('nationalityLabel')],['gender',t('genderLabel')],['shirt',t('zvShirt')]]],
    ['fTag',t('zvFTag'),[all,...tags.map(x=>[x,x])]],
  ];
}
function _vbPaint(){
  const st=S._vb;if(!st)return;
  const m=document.getElementById('print-opts-modal'),o=_vbOpts(),rows=st.d?st.d.rows:null,W=_vm();
  const box=(on,label)=>`${_artIcon(on?'boxOn':'boxOff',15)}<span>${esc(label)}</span>`;
  const row=(kind,k,label)=>`<button type="button" data-rep="${kind}:${esc(k)}" aria-pressed="${o[kind][k]?'true':'false'}" data-on-click="${_on("_vbToggle",kind,k)}" class="rpt-row-b">${box(o[kind][k],label)}</button>`;
  const opp=id=>{const on=st.sids.has(id),n=(W.shifts||[]).filter(x=>x.session_id===id&&(x.status==='accepted'||x.status==='done')).length;
    return`<button type="button" data-rep="opp:${esc(id)}" aria-pressed="${on?'true':'false'}" data-on-click="${_on("_vbOpp",id)}" class="rpt-row-b">${box(on,`${_vmSessLabel(id)} · ${n}`)}</button>`;};
  const sel=(k,opts,lbl)=>{if(rows&&!opts.some(([v])=>v===o[k]))o[k]=opts[0][0]; // once read, a pick the people no longer have (a role, a tag) falls back
    return`<select class="filter-select rpt-w100" aria-label="${esc(lbl)}" data-on-change="${_on("_vbSet",k,_P("value"))}">${opts.map(([v,l])=>`<option value="${esc(v)}"${o[k]===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;};
  const fld=(lbl,html)=>`<label class="rpt-fld">${esc(lbl)}${html}</label>`;
  const defs=_vbFilterDefs(rows),main=['fState','fRole','fGender','fShirt'],adv=defs.filter(x=>!main.includes(x[0])),fl=l=>l.map(([k,l,opts])=>fld(l,sel(k,opts,l))).join('');
  const opps=_vdSessIds().slice().reverse(); // the latest first
  st.sids.forEach(id=>{if(!opps.includes(id))opps.unshift(id);});
  const keep=m.querySelector('.modal-box'),sc=keep?keep.scrollTop:0;
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_vbBd",_EV,_EL)}">
    <div class="modal-box rpt-w640" role="dialog" aria-modal="true" aria-labelledby="dlgt-vb">
      <div class="modal-title" id="dlgt-vb">${esc(t('zbTitle'))}</div>
      ${_rbBar('vol',{get:()=>_vbOpts(),set:o=>{const d=_vbDefaults();S._vbO={...d,...o,cols:{...d.cols,...(o.cols||{})},secs:{...d.secs,...(o.secs||{})}};_vbSave();_vbPaint();},print:()=>printVolReport(),reopen:()=>_vbPaint()})}
      <div class="rpt-sub">${esc(t('zbSub'))}</div>
      <div class="rpt-lbl4">${esc(t('zvTabSessions'))}</div>
      <div class="rr-presets"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vbOppAll",1)}">${esc(t('zdPAll'))}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vbOppAll",0)}">${esc(t('zbNone'))}</button></div>
      <div class="rpt-gridf2">${opps.map(opp).join('')}</div>
      <div class="rpt-lbl4">${t('vrbStartFrom')}</div>
      <div class="rr-presets">${Object.keys(VB_SETS).map(k=>`<button type="button" data-vb-set="${k}" class="btn-sm ${o.set===k?'btn-primary':'btn-secondary'}" aria-pressed="${o.set===k?'true':'false'}" data-on-click="${_on("_vbUseSet",k)}">${esc(t(VB_SETKEYS[k]))}</button>`).join('')}</div>
      <div class="rpt-lbl4">${t('repOptCols')}</div>
      <div class="rpt-gridf2">${VB_COLS.map(c=>row('cols',c.k,t(c.key))).join('')}</div>
      <div class="rpt-lbl4">${t('repOptSections')}</div>
      <div class="rpt-gridf2">${VB_SECS.map(c=>row('secs',c.k,t(c.key))).join('')}</div>
      <div class="rpt-lbl6">${t('repOptFilters')}</div>
      <div class="rpt-gridf8">${fl(defs.filter(x=>main.includes(x[0])))}</div>${_fAdv('vb',fl(adv),'rpt-gridf8',adv.flatMap(x=>_fS(o,x[0])))}
      <div class="rpt-gridf8">
        ${fld(t('acrSortLabel'),sel('sort',VB_SORTS.map(([v,k])=>[v,t(k)]),t('acrSortLabel')))}
        ${fld(t('vrbGroup'),sel('group',VB_GROUPS.map(([v,k])=>[v,t(k)]),t('vrbGroup')))}
      </div>
      <div class="rpt-hint">${esc(t('zbTallyNote'))}</div>
      <div id="vb-count" class="rpt-count" role="status">${_vbCountTxt()}</div>
      <div class="rpt-acts">
        <button class="btn-primary rpt-w100" data-on-click="${_on("printVolReport")}">${ICON_PRINT} ${t('expPdf')}</button>
        <button class="btn-secondary rpt-w100" data-on-click="${_on("exportVolXlsx")}">${ICON_EXPORT} Excel</button>
        <div class="rpt-pair">
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_vbReset")}">${t('repOptReset')}</button>
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_closePrintOpts")}">${t('closeBtn')}</button>
        </div>
      </div>
    </div>
  </div>`;
  const nb=m.querySelector('.modal-box');if(nb&&sc)nb.scrollTop=sc;
}
// ─ hours ─
function _vmHoursRows(){
  const W=_vm(),f=W.hf,q=f.q.trim().toLowerCase();
  return(W.hours||[]).filter(h=>{
    if(f.from&&String(h.worked_on)<f.from)return false;
    if(f.to&&String(h.worked_on)>f.to)return false;
    if(f.src&&h.source!==f.src)return false;
    if(q&&!_sxHit([_vmName(h.customer_id),_vmSessLabel(h.session_id),h.note],q))return false;
    return true;
  });
}
function _vmHoursHtml(){
  const W=_vm(),f=W.hf,mode=f.mode||'list';
  const seg=_vxSeg([['list',t('zvHmList')],['people',t('zvHmPeople')],['rewards',t('zrTitle')]],mode,'_vmHMode');
  if(mode==='rewards')return _vmRwHtml(seg);
  const rows=_vmHoursRows(),live=rows.filter(h=>!h.voided_at),tot=live.reduce((a,h)=>a+(+h.hours||0),0),ppl=mode==='people';
  const per=(k,l)=>`<option value="${k}"${(f.per||'')===k?' selected':''}>${esc(l)}</option>`;
  const P=ppl?_n6vPeopleRows():null;
  const main=_fField(esc(t('zvPeriod')),`<select class="filter-select" id="vmh-per" aria-label="${esc(t('zvPeriod'))}" data-on-change="${_on("_n6vPer",_P("value"))}">${per('',t('zvPerAll'))}${per('month',t('zvPerMonth'))}${per('last',t('zvPerLast'))}${per('quarter',t('zvPerQuarter'))}${per('year',t('zvPerYear'))}${per('custom',t('zvPerCustom'))}</select>`)
    +`<label class="vm-inl">${esc(t('zvFrom'))}<input type="date" value="${esc(f.from)}" data-on-change="${_on("_vmHF","from",_P("value"))}"></label><label class="vm-inl">${esc(t('zvTo'))}<input type="date" value="${esc(f.to)}" data-on-change="${_on("_vmHF","to",_P("value"))}"></label>`;
  const adv=_fField(esc(t('zvSource')),`<select class="filter-select" aria-label="${esc(t('zvSource'))}" data-on-change="${_on("_vmHF","src",_P("value"))}"><option value="">${esc(t('zvSourceAny'))}</option><option value="session"${f.src==='session'?' selected':''}>${esc(t('zvSourceSession'))}</option><option value="staff"${f.src==='staff'?' selected':''}>${esc(t('zvSourceStaff'))}</option></select>`);
  const head=`<div class="vx-row vx-th" aria-hidden="true"><span>${esc(t('zdColWho'))}</span><span>${esc(t('zvHoursUnit'))}</span><span>${esc(t('zvHoursOn'))}</span><span>${esc(t('zvHoursSession'))}</span><span>${esc(t('zvHoursNote'))}</span><span>${esc(t('zvAddedBy'))}</span><span></span></div>`;
  return`<div class="filter-row vx-hacts">${seg}${_vxBtn('btn-primary','_vmHoursPick',[],t('zvAddHours'))}</div>
  ${_vxFigs([[null,_vmH(tot),t('zvFigHours')],[null,new Set(live.map(h=>h.customer_id)).size,t('zvFigPeople')],[null,live.length,t('zvFigEntries')]],'','')}
  <div class="vx-card vx-list-card">
    ${listToolbar({key:'vmh',cls:'vx-bar',q:{v:f.q,fn:_on('_vmHF','q',_P('value')),chg:1,ph:t('zvSearch')},f:[main,adv,[{key:'per',kind:'radio',isOn:()=>!!(f.per||f.from||f.to),clear:()=>{f.per=f.from=f.to='';}},..._fS(f,'src',1)]],csv:_on('_vmHoursExport')})}
  ${W.hoursAll?'':`<p class="am-meta vx-note">${esc(t('zvHoursWindow'))} <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_n6vOlder")}">${esc(t('zvHoursOlder'))}</button></p>`}
  ${ppl?`<div class="vm-led vx-tbl vp-tbl" id="vmh-people">${P.length?P.map(r=>`<div class="vm-res-row vx-row" data-cust="${esc(r.id)}"><span class="vm-who"><b>${esc(_vmName(r.id))}</b></span><span class="am-meta">${esc(t('zvPplLine').replace('{0}',_tnk('cntHours',r.h).replace('{0}',_vmH(r.h))).replace('{1}',_tn('cntSess',r.ss.size)).replace('{2}',String(r.ns||0)))}${r.last?` · ${esc(shortDate(r.last))}`:''}</span></div>`).join(''):_emptyState(t('zvNoHours'))}</div>`
  :`<div class="vm-led">${rows.length?`<div class="vx-tbl vh-tbl">${head}${rows.slice(0,_vmLim('h')).map(_vmHoursRow).join('')}</div>${_vmMore('h',rows.length)}`:_emptyState(t('zvNoHours'))}</div>`}</div>`;
}
function _vmHMode(k){_vm().hf.mode=String(k||'list');renderVolunteers();}
function _vmHoursRow(x){
  const off=!!x.voided_at;
  return`<div class="vx-row vm-hline${off?' vm-off':''}" data-cust="${esc(x.customer_id)}"><span class="vm-who"><b>${esc(_vmName(x.customer_id))}</b></span><span><b dir="ltr">${(+x.hours>0?'+':'')+esc(_vmH(x.hours))}</b></span><span>${esc(shortDate(x.worked_on))}</span><span>${x.session_id?esc(_vmSessLabel(x.session_id)):''}</span><span class="am-meta">${x.note?`<bdi>${esc(x.note)}</bdi>`:''}</span><span class="am-meta">${x.added_by?esc(x.added_by):''}${off?` · ${esc(t('zvVoidedBy').replace('{0}',x.voided_by||''))}`:''}</span><span class="vx-act">${off?'':`<button type="button" class="btn-sm btn-muted" aria-label="${esc(t('zvVoid')+' · '+_vmName(x.customer_id))}" data-on-click="${_on("_vmHoursVoid",x.id,'')}">${esc(t('zvVoid'))}</button>`}</span></div>`;
}
// Rewards (2026-11-09): every VL- free ride given (live, used, expired, taken back) and every certificate, the automatic ones
// said so, each certificate printable again and withdrawable as before.
function _vmRwRows(){
  const W=_vm(),f=W.hf,q=String(f.q||'').trim().toLowerCase();
  const all=[...(W.codes||[]).map(c=>({k:'code',id:`code-${c.id}`,cid:c.customer_id,sid:c.volunteer_session_id,at:c.created_at,st:_n6vCodeSt(c),c})),
    ...(W.certs||[]).map(c=>({k:'cert',id:`cert-${c.id}`,cid:c.customer_id,sid:c.session_id,at:c.issued_at,st:c.revoked_at?'off':c.issued_by==='auto'?'auto':'live',c}))];
  return all.filter(r=>{
    if(f.kind&&r.k!==f.kind)return false;
    if(f.st&&r.st!==f.st)return false;
    const d=r.at?_ksaYmd(r.at):'';if(f.from&&d<f.from)return false;if(f.to&&d>f.to)return false; // the KSA day, as From/To and the row's date (a UTC stamp put 00:00-02:59 on the day before)
    if(q&&!_sxHit([r.cid?_vmName(r.cid):r.c.name,r.c.code,r.c.serial,r.sid?_vmSessLabel(r.sid):r.c.initiative],q))return false;
    return true;
  }).sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
}
function _vmRwHtml(seg){
  const W=_vm(),f=W.hf,rows=_vmRwRows(),codes=W.codes||[],certs=W.certs||[];
  const sel=(k,lbl,opts)=>_fField(esc(lbl),`<select class="filter-select" aria-label="${esc(lbl)}" data-on-change="${_on("_vmHF",k,_P("value"))}">${opts.map(([v,l])=>`<option value="${esc(v)}"${String(f[k]||'')===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`);
  // The period (shared with the Hours list) is shown, counted and cleared here too: it filtered this list unseen (bug hunt 2026-11-18).
  const per=(k,l)=>`<option value="${k}"${(f.per||'')===k?' selected':''}>${esc(l)}</option>`;
  const main=_fField(esc(t('zvPeriod')),`<select class="filter-select" id="vmr-per" aria-label="${esc(t('zvPeriod'))}" data-on-change="${_on("_n6vPer",_P("value"))}">${per('',t('zvPerAll'))}${per('month',t('zvPerMonth'))}${per('last',t('zvPerLast'))}${per('quarter',t('zvPerQuarter'))}${per('year',t('zvPerYear'))}${per('custom',t('zvPerCustom'))}</select>`)
    +`<label class="vm-inl">${esc(t('zvFrom'))}<input type="date" value="${esc(f.from)}" data-on-change="${_on("_vmHF","from",_P("value"))}"></label><label class="vm-inl">${esc(t('zvTo'))}<input type="date" value="${esc(f.to)}" data-on-change="${_on("_vmHF","to",_P("value"))}"></label>`
    +sel('kind',t('zrKind'),[['',t('zpAny')],['code',t('codeKindVl')],['cert',t('zvCert')]])+sel('st',t('zvFStatus'),[['',t('zpAny')],['live',t('zrLive')],['used',t('zrUsed')],['expired',t('zrExpired')],['off',t('zrTakenBack')],['auto',t('zrAuto')]]);
  const head=`<div class="vx-row vx-th" aria-hidden="true"><span>${esc(t('zdColWho'))}</span><span>${esc(t('zrKind'))}</span><span>${esc(t('zsOpp'))}</span><span>${esc(t('zrGivenOn'))}</span><span>${esc(t('zvFStatus'))}</span><span></span></div>`;
  return`<div class="filter-row vx-hacts">${seg}</div>
  ${_vxFigs([[null,codes.length,t('zrFigCodes')],[null,codes.filter(c=>+c.uses>0).length,t('zrUsed')],[null,certs.filter(c=>!c.revoked_at).length,t('zrFigCerts')],[null,certs.filter(c=>c.issued_by==='auto'&&!c.revoked_at).length,t('zrAuto')]],'','')}
  <div class="vx-card vx-list-card">
    ${listToolbar({key:'vmr',cls:'vx-bar',q:{v:f.q,fn:_on('_vmHF','q',_P('value')),chg:1,ph:t('zvSearch')},f:[main,'',[{key:'per',kind:'radio',isOn:()=>!!(f.per||f.from||f.to),clear:()=>{f.per=f.from=f.to='';}},..._fS(f,'kind st')]]})}
  <div class="vm-led" id="vmr-list">${rows.length?`<div class="vx-tbl vr-tbl">${head}${rows.slice(0,_vmLim('r')).map(_vmRwRow).join('')}</div>${_vmMore('r',rows.length)}`:_emptyState(t('zrNone'))}</div></div>`;
}
function _vmRwRow(r){
  const c=r.c,nm=r.cid?_vmName(r.cid):(c.name||''),s=_vmRwSt(r);
  const what=r.k==='code'?_codeTag({k:'vl',code:c.code,txt:c.code}):`<span class="vx-cert">${_artIcon('medal',13)} <bdi dir="ltr">${esc(c.serial)}</bdi></span>`;
  const where=r.sid?esc(_vmSessLabel(r.sid)):c.period_from?`${esc(shortDate(c.period_from))} – ${esc(shortDate(c.period_to))}`:esc(c.initiative||'');
  const acts=r.k==='cert'&&!c.revoked_at?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vmRwPrint",c.id)}">${esc(t('repPrintNow'))}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on("_vmRwRevoke",c.id)}">${esc(t('zwRevoke'))}</button>`:'';
  return`<div class="vx-row vr-row${r.st==='off'?' vm-off':''}" data-rw="${esc(r.id)}"><span class="vm-who"><b>${esc(nm)}</b></span><span>${what}</span><span>${where}</span><span class="am-meta">${esc(_bdgDay(r.at))}</span><span><span class="vx-pill vx-r-${s[0]}">${esc(s[1])}</span></span><span class="vx-act">${acts}</span></div>`;
}
async function _vmRwPrint(id){S._n6wCerts=_vm().certs||[];const c=S._n6wCerts.find(x=>x.id===id);if(c)await _n6wCertPrintRow(c.customer_id||'',id);}
async function _vmRwRevoke(id){
  if(!await askConfirm({title:t('zwRevoke'),body:esc(t('zwRevokeQ')),confirmLabel:t('zwRevoke'),confirmClass:'btn-red'}))return;
  const r=await _n6wCall('staff_volunteer_cert_revoke',{p_id:id});
  if(r.error){_n6wSay('staff_volunteer_cert_revoke',r.error);return;}
  const c=(_vm().certs||[]).find(x=>x.id===id);if(c){c.revoked_at=new Date().toISOString();_vm().rev++;}
  toast(t('zvSaved'));renderVolunteers();
}
// Hours per volunteer for a period (VL08): one row each with hours, sessions, no-shows and the last date.
function _n6vPeopleRows(){
  const W=_vm(),f=W.hf,q=f.q.trim().toLowerCase(),by=new Map(),one=id=>{let r=by.get(id);if(!r){r={id,h:0,ss:new Set(),last:'',ns:0};by.set(id,r);}return r;};
  _vmHoursRows().filter(h=>!h.voided_at).forEach(h=>{const r=one(h.customer_id);r.h+=+h.hours||0;if(h.session_id)r.ss.add(h.session_id);if(String(h.worked_on)>r.last)r.last=String(h.worked_on);});
  (W.shifts||[]).forEach(x=>{
    if(x.status!=='no_show'||x.clock_in)return;
    const d=String(_vmSess(x.session_id)?.session_date||'').slice(0,10);
    if(!d||(f.from&&d<f.from)||(f.to&&d>f.to)||(q&&!_sxHit(_vmName(x.customer_id),q)))return;
    one(x.customer_id).ns++;
  });
  return[...by.values()].sort((a,b)=>b.h-a.h||_vmName(a.id).localeCompare(_vmName(b.id)));
}
function _vmHF(k,v){
  const W=_vm();W.hf[k]=String(v||'');
  if(k==='from'||k==='to')W.hf.per='custom';
  _n6vNeedOlder();renderVolunteers();
}
// The period picker fills From and To (Saudi dates).
function _n6vPer(k){
  const W=_vm(),f=W.hf,today=_ksaYmd(Date.now()),y=+today.slice(0,4),m=+today.slice(5,7),pad=n=>String(n).padStart(2,'0');
  f.per=String(k||'');
  if(k==='month'){f.from=today.slice(0,8)+'01';f.to=today;}
  else if(k==='last'){const ly=m===1?y-1:y,lm=m===1?12:m-1,end=new Date(Date.UTC(ly,lm,0)).getUTCDate();f.from=`${ly}-${pad(lm)}-01`;f.to=`${ly}-${pad(lm)}-${pad(end)}`;}
  else if(k==='quarter'){f.from=`${y}-${pad(Math.floor((m-1)/3)*3+1)}-01`;f.to=today;}
  else if(k==='year'){f.from=`${y}-01-01`;f.to=today;}
  else if(!k){f.from='';f.to='';}
  _n6vNeedOlder();renderVolunteers();
}
// A period that starts before the twelve months held reads every hour (once).
function _n6vNeedOlder(){const W=_vm(),f=W.hf;if(!W.hoursAll&&f.from&&f.from<_n6vSince())_n6vOlder();}
function _n6vOlder(){const W=_vm();if(W.hoursAll)return;W.hoursAll=true;_vmLoad(true);}
function _vmHoursPick(){_vmDlg(t('zvAddHours'),`<input id="vmp-q" class="vm-in" type="text" autocomplete="off" aria-label="${esc(t('zvAddSearch'))}" placeholder="${esc(t('zvAddSearch'))}" data-on-input="${_on("_vmHoursPickQ",_P("value"))}"><div id="vmp-res" class="vm-res"></div>`);setTimeout(()=>document.getElementById('vmp-q')?.focus(),40);}
function _vmHoursPickQ(q){const h=document.getElementById('vmp-res');if(!h)return;const rows=_vmFindCusts(q);h.innerHTML=rows.map(c=>`<div class="vm-res-row"><span class="vm-who"><b>${esc(c.name||'')}</b><span class="am-meta"> <bdi>${esc(c.phone||c.email||'')}</bdi></span></span><button type="button" class="btn-sm btn-primary" data-on-click="${_on("_vmHoursOpen",c.id)}">${esc(t('zvPick'))}</button></div>`).join('')||(String(q||'').trim().length>=2?`<div class="am-meta">${esc(t('zvAddNone'))}</div>`:'');}
function _vmHoursExport(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  if(_vm().hf.mode==='people'){const P=_n6vPeopleRows();_downloadCsv('volunteer-hours-by-person.csv',[[t('nameLabel'),t('phoneNum'),t('zvHoursUnit'),t('zvSessionsUnit'),t('zvColNoShows'),t('zvSortLast')],...P.map(r=>{const c=_vmCust(r.id);return[c.name||'',c.phone||'',Math.round(r.h*100)/100,r.ss.size,r.ns||0,r.last];})],'volunteer hours',P.length);return;}
  const rows=_vmHoursRows();
  _downloadCsv('volunteer-hours.csv',[[t('nameLabel'),t('phoneNum'),t('zvHoursUnit'),t('zvHoursOn'),t('zvHoursSession'),t('zvHoursNote'),t('zvSource'),t('zvAddedBy'),t('zvVoid')],...rows.map(h=>{const c=_vmCust(h.customer_id);return[c.name||'',c.phone||'',+h.hours,h.worked_on,h.session_id?_vmSessLabel(h.session_id):'',h.note||'',h.source,h.added_by||'',h.voided_at?(h.voided_by||'x'):''];})],'volunteer hours',rows.length);
}
// ─ applications: a profile filled in on the portal, waiting for staff's yes (2026-11-09) ─
// Name, age, the days usually free, the T-shirt, skills, rides with us and no-shows (as a rider and as a volunteer); Approve,
// Approve and trust (accepted automatically from then on), Decline; many at once. Someone who applied before the profile
// existed is listed after, as "no profile yet": the portal asks them for it before their first opportunity.
function _vaRowsData(){
  const W=_vm(),af=W.af||(W.af={q:''}),q=String(af.q||'').trim().toLowerCase(),at=v=>String(v.profile_at||v.applied_at||v.created_at||'');
  const L=(W.rows||[]).filter(v=>{
    if(v.status!=='applied')return false;
    if(af.day&&!(Array.isArray(v.days)&&v.days.map(Number).includes(Number(af.day))))return false;
    if(af.shirt&&(v.shirt||'')!==af.shirt)return false;
    if(af.wait==='48'&&!(_vxWaitMs(at(v))>VX_LATE))return false;
    if(q){const c=_vmCust(v.customer_id);if(!_sxHit([c.name,c.phone,c.email,v.skills],q))return false;}
    return true;
  });
  return L.sort(af.sort==='new'?(a,b)=>at(b).localeCompare(at(a)):af.sort==='name'?(a,b)=>_vmName(a.customer_id).localeCompare(_vmName(b.customer_id)):(a,b)=>at(a).localeCompare(at(b)));
}
function _vaRows(){
  const L=_vaRowsData(),ready=L.filter(_vaHasProfile),later=L.filter(v=>!_vaHasProfile(v));
  if(!L.length)return _emptyState(esc(t('zaNone')));
  return(ready.length?ready.map(_vaRow).join(''):_emptyState(esc(t('zaNone'))))
    +(later.length?`<h3 class="vx-h vx-h-sub">${esc(t('zaNoProfile'))} <span class="vx-n">${later.length}</span></h3>${later.map(_vaRow).join('')}`:'');
}
function _vaRow(v){
  const W=_vm(),id=v.customer_id,c=_vmCust(id),wa=_vmWa(id),on=!!(W.asel&&W.asel.has(id)),nm=c.name||String(id);
  const age=_n6wAge(c.birth_date,_ksaYmd(Date.now())),bk=_ahByCust().get(String(id))||[],rides=bk.filter(e=>e.status==='done').length,ns=bk.filter(e=>e.status==='noshow').length+_n6vRel(id).ns;
  const f=(k,val)=>`<div class="vx-fact"><span class="vx-fact-k">${esc(t(k))}</span><span class="vx-fact-v">${val}</span></div>`;
  const b=(cls,st,trust,lbl)=>`<button type="button" class="btn-sm ${cls}" aria-label="${esc(lbl+' · '+nm)}" data-on-click="${_on("_vaDecide",id,st,trust)}">${esc(lbl)}</button>`;
  return`<div class="vx-app${_vaHasProfile(v)?'':' vx-app-later'}" data-cust="${esc(id)}">
    <div class="vx-app-who"><div class="vx-name">${W.asel?`<button type="button" class="am-sel vx-selc" aria-pressed="${on}" aria-label="${esc(t('amSelBtn'))} · ${esc(nm)}" data-on-click="${_on("_vaSelToggle",id)}">${on?'&#10003;':''}</button>`:''}<b>${esc(nm)}</b></div><div class="am-meta"><bdi>${c.phone?_pii('phone',c.phone,id):''}</bdi>${_vmWaIc(wa)}</div><div class="am-meta">${esc(t('zaAppliedOn').replace('{0}',_bdgDay(v.profile_at||v.applied_at||v.created_at)))}</div><div>${_vxWaitHtml(v.profile_at||v.applied_at||v.created_at)}</div></div>
    <div class="vx-facts">${f('zaAge',age!=null?esc(String(age)):'–')}${f('zwDays',Array.isArray(v.days)&&v.days.length?esc(v.days.map(_n6wDay).join(' ')):'–')}${f('zvShirt',esc(v.shirt||'–'))}${f('zaRides',esc(String(rides)))}${f('zaNoShows',esc(String(ns)))}${v.skills?f('zwSkills',`<bdi>${esc(v.skills)}</bdi>`):''}${_vxMot(v)?f('zvMotive',esc(_vxMot(v))):''}</div>
    <div class="vx-app-acts">${b('btn-green','active',false,t('zaApprove'))}${b('btn-secondary','active',true,t('zaTrust'))}${b('btn-muted','removed',false,t('zvDecline'))}${_appCustBtn(id)}</div>
  </div>`;
}
function _vaHtml(){
  const W=_vm(),af=W.af||(W.af={q:''});
  const sel=(k,lbl,opts,cls)=>_fField(esc(lbl),`<select class="filter-select${cls?' '+cls:''}" aria-label="${esc(lbl)}" data-on-change="${_on("_vaF",k,_P("value"))}">${opts.map(([v,l])=>`<option value="${esc(v)}"${String(af[k]||'')===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`);
  const main=sel('day',t('zpFreeOn'),[['',t('zpAnyDay')],...[0,1,2,3,4,5,6].map(i=>[String(i),_n6wDay(i)])])+sel('shirt',t('zvShirt'),[['',t('zpAny')],...['XS','S','M','L','XL','XXL'].map(x=>[x,x])])
    +sel('wait',t('zvFWait'),[['',t('zpAny')],['48',t('zvOver48')]])
    +sel('sort',t('zvFSort'),[['',t('zvSortWait')],['new',t('zaSortNew')],['name',t('zvSortName')]],'vx-sort');
  const tools=W.asel?`<div class="filter-row vx-bar vx-bulk" id="va-sel-bar">${_vaBulkInner()}</div>`
    :listToolbar({key:'va',id:'va-bar',cls:'vx-bar',q:{v:af.q,fn:_on("_vaSearch",_P("value")),ph:t('zvSearch')},f:[main,'',_fS(()=>_vm().af,'day shirt wait')],selFn:_on('_vaSelMode'),csv:_on('_vaCsv')});
  return`<div class="vx-card vx-list-card">${tools}<div class="va-list" id="va-list">${_vaRows()}</div></div>`;
}
// People > Applications > Volunteers (the user, 2026-12-17): this list in place, its filters and actions as here (each
// action's renderVolunteers() repaints it there, _vaAppsPaint), with CSV of the list as filtered. An entry point of this part
// (scripts/split-staff.mjs): People draws it through _pplPartHtml until the part has come, and no volunteer code goes to the
// desk's core.
function _vaAppsOn(){return S.view==='staff'&&S.staffTab==='community'&&S.communityTab==='volapps';}
function _vaAppsView(){
  const W=_vm(),vt=document.getElementById('tab-volunteers');
  if(vt&&vt.querySelector('#va-list'))vt.innerHTML=''; // the section's own list, drawn again when it is opened
  let body;
  if(!W.rows){
    if(W.missing)body=_emptyState(t('zvNotSetUp'));
    else if(W.err&&!W.busy)body=_loadErr(t('zvLoadErr'),_on("_vmRetry"));
    else{Promise.resolve(_vmLoad()).then(()=>_vaAppsPaint(),()=>{});body=skeletonList();}
  }else{
    if(!W.busy&&Date.now()-(W.fullAt||W.at)>600000)Promise.resolve(_vmLoad()).then(()=>_vaAppsPaint(true),()=>{}); // as the section: a whole read at most every ten minutes
    body=_vaHtml();
  }
  return`<div class="form-section cmy-mt0" id="vapps-host"><h2 class="form-title">${esc(t('tabVolunteers'))}</h2>${body}</div>`;
}
// listOnly: the list and the pill's count; else the whole view (its filters, Select).
function _vaAppsPaint(listOnly){
  if(!_vaAppsOn())return;
  const k=document.querySelector('#tab-community .apps-kinds');if(k)k.outerHTML=_appsKinds('volapps');
  const l=listOnly&&_vm().rows&&document.querySelector('#vapps-host #va-list');
  if(l)l.innerHTML=_vaRows();
  else{const h=document.getElementById('vapps-host');if(h)h.outerHTML=_vaAppsView();}
  _vaSelPaint();
}
function _vaCsv(){
  if(!_can('export'))return;
  const L=_vaRowsData();if(!L.length){toast(t('catNoMatch'),'warning');return;}
  const yn=v=>t(v?'caYes':'caNo');
  _downloadCsv(`applications-volunteers-${_ksaYmd(Date.now())}.csv`,[[t('colDate'),t('nameLabel'),t('caLblPhone'),t('caLblEmail'),t('colStatus'),t('zpProfile'),t('zaAge'),t('zwDays'),t('zvShirt'),t('zwSkills'),t('zvMotive'),t('zaRides'),t('zaNoShows'),t('aprColAcct')],
    ...L.map(v=>{const id=v.customer_id,c=_vmCust(id),bk=_ahByCust().get(String(id))||[],age=_n6wAge(c.birth_date,_ksaYmd(Date.now()));
      return[fmtStamp(v.profile_at||v.applied_at||v.created_at),c.name||'',c.phone||'',c.email||'',_vmStatusLabel(v.status),yn(_vaHasProfile(v)),age!=null?age:'',Array.isArray(v.days)?v.days.map(_n6wDay).join(' '):'',v.shirt||'',v.skills||'',_vxMot(v),bk.filter(e=>e.status==='done').length,bk.filter(e=>e.status==='noshow').length+_n6vRel(id).ns,id];})],t('tabVolunteers'),L.length);
}
function _vaF(k,v){const W=_vm();(W.af||(W.af={q:''}))[k]=String(v||'');renderVolunteers();}
function _vaSearch(v){const W=_vm();(W.af||(W.af={q:''})).q=String(v||'');_debRender('vol',()=>renderVolunteers(true));}
async function _vaDecide(cid,st,trust,why){
  if(st==='removed'&&why===undefined){_vxDecOpen('a','',[cid]);return;} // an optional reason first (D9)
  const args={p_customer:cid,p_status:st};if(trust)args.p_auto_accept=true;
  if(!await _vmRpc('staff_volunteer_save',args,st!=='active'?'zaDeclined':trust?'zaTrusted':'zaApproved',true))return;
  const v=_n6wVol(cid);if(v){v.status=st;if(trust)v.auto_accept=true;v.decided_at=new Date().toISOString();}
  if(st==='removed'&&why)await _vxReason('',[cid],why);
  _vm().rev++;renderVolunteers();
}
function _vaSelMode(){const W=_vm();W.asel=W.asel?null:new Set();renderVolunteers();}
function _vaSelToggle(id){const W=_vm();if(!W.asel)return;if(W.asel.has(id))W.asel.delete(id);else W.asel.add(id);renderVolunteers(true);}
function _vaSelAll(){const W=_vm();W.asel=new Set(_vaRowsData().map(v=>v.customer_id));renderVolunteers(true);}
function _vaBulkInner(){
  const W=_vm(),n=W.asel?W.asel.size:0,b=(cls,st,trust,k)=>`<button type="button" class="btn-sm ${cls}" data-needs-sel${n?'':' disabled'} data-on-click="${_on("_vaBulk",st,trust)}">${esc(t(k))}</button>`;
  return`<span class="vx-bulk-n" role="status">${esc(t('zvSelected').replace('{0}',String(n)))}</span>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_vaSelAll")}">${esc(t('zvSelAll'))}</button>
    ${b('btn-green','active',false,'zaApprove')}${b('btn-secondary','active',true,'zaTrust')}${b('btn-muted','removed',false,'zvDecline')}
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_vaSelMode")}">${esc(t('zvSelStop'))}</button>`;
}
function _vaSelPaint(){_vxSelPaint('va-sel-bar',_vm().asel);}
// Many at once: one call for Approve and Decline; Approve and trust goes person by person (the bulk call sets no trust).
async function _vaBulk(st,trust,why){
  const W=_vm(),ids=[...(W.asel||[])];if(!ids.length)return;
  if(st==='removed'&&why===undefined){_vxDecOpen('ab','',ids);return;} // one optional reason for all of them (D9)
  if(trust){
    let bad=0;
    for(const id of ids){let r;try{r=await sb.rpc('staff_volunteer_save',{p_customer:id,p_status:st,p_auto_accept:true});}catch(e){r={error:e};}if(r.error)bad++;}
    await _n6vAfter('staff_volunteer_save',{});
    if(bad)toast(t('zvSomeFailed').replace('{0}',String(bad)),'error');else toast(t('zvSaved'));
  }else if(!await _vmRpc('staff_volunteers_bulk',{p_ids:ids,p_status:st},'zvSaved'))return;
  if(st==='removed'&&why)await _vxReason('',ids,why);
  W.asel=null;renderVolunteers();
}
// ─ activity ─
const VM_ACTS=['interest','withdraw','agree','profile','enter','arrive','scan','search','list','team','checkin','uncheckin','donated','undonated','role','clock_in','clock_out','lead_in','lead_out','lead_undo',
  'staff_accept','staff_decline','staff_in','staff_out','staff_times','staff_status','staff_noshow','staff_remove','staff_award','staff_hours','staff_void','staff_save','staff_session','staff_end','staff_lead','reward','ended','plan','coming','feedback','motive','thanks','reason','details','staff_rate'];
function _vmActLabel(a){return t({arrive:'zvActArrive',staff_accept:'zvActSAccept',staff_decline:'zvActSDecline',staff_in:'zvActSIn',staff_out:'zvActSOut',staff_times:'zvActSTimes',staff_status:'zvActSStatus',staff_noshow:'zvActSNoShow',staff_remove:'zvActSRemove',staff_award:'zvActSAward',staff_hours:'zvActSHours',staff_void:'zvActSVoid',staff_save:'zvActSSave',staff_session:'zvActSSession',staff_end:'zvActSEnd',enter:'zvActEnter',scan:'zvActScan',search:'zvActSearch',list:'zvActList',checkin:'zvActCheckin',uncheckin:'zvActUncheckin',donated:'zvActDonated',undonated:'zvActUndonated',role:'zvActRole',clock_in:'zvActClockIn',clock_out:'zvActClockOut',agree:'zvActAgree',interest:'zvActInterest',withdraw:'zvActWithdraw',
  profile:'zlProfile',team:'zlTeam',lead_in:'zlLeadIn',lead_out:'zlLeadOut',lead_undo:'zlLeadUndo',staff_lead:'zlSLead',reward:'zlReward',ended:'zlEnded',
  plan:'zvActPlan',coming:'zvActComing',feedback:'zvActFeedback',motive:'zvActMotive',thanks:'zvActThanks',reason:'zvActReason',details:'zvActDetails',staff_rate:'zvActSRate'}[a]||'zvActEnter');} // plan to details: 20261111140000; staff_rate: 20261115230000
// Who did it: a staff name, the system (the timer that ends unanswered offers, the rewards' back-fill), or the volunteer.
function _vmActBy(l){return l.actor==='auto'?t('zlAuto'):l.actor?t('zvActBy').replace('{0}',l.actor):'';}
// The lead's marks name the teammate (their shift is the entry); the portal's booking marks name the booking.
function _vmActWho2(l){
  if(/^lead_/.test(l.action||'')){const x=(_vm().shifts||[]).find(s=>String(s.id)===String(l.entry_id));return x?_vmName(x.customer_id):'';}
  return l.entry_id?_vmEntryName(l.entry_id):'';
}
function _vmLogRows(){
  const W=_vm(),f=W.lf,q=f.q.trim().toLowerCase();
  return(W.log||[]).filter(l=>_n6wLogKeep(l,f)&&(!f.act||l.action===f.act)&&(!f.sess||l.session_id===f.sess)&&(!f.by||f.by===(l.actor==='auto'?'auto':l.actor?'staff':'vol'))&&(!q||_sxHit(_vmName(l.customer_id),q)||_sxHit(l.actor,q)));
}
function _vmEntryName(id){if(!id)return'';try{const e=_qGet(id);return e?(e.name||''):'';}catch(_){return'';}}
function _vmActivityHtml(){
  const W=_vm(),f=W.lf;
  if(!W.log){_vmLogLoad();return`<div class="vx-card vx-pad">${skeletonList()}</div>`;}
  _n6wLogInit();
  const rows=_vmLogRows(),ss=[...new Set((W.log||[]).map(l=>l.session_id).filter(Boolean))];
  const main=_fField(esc(t('zwLogShow')),`<select class="filter-select" aria-label="${esc(t('zwLogShow'))}" data-on-change="${_on("_vmLF","chg",_P("value"))}"><option value="chg"${f.chg!=='all'?' selected':''}>${esc(t('zwLogChanges'))}</option><option value="all"${f.chg==='all'?' selected':''}>${esc(t('zwLogAll'))}</option></select>`)
    +_fField(esc(t('zvFAction')),`<select class="filter-select" aria-label="${esc(t('zvFAction'))}" data-on-change="${_on("_vmLF","act",_P("value"))}"><option value="">${esc(t('zvFActionAny'))}</option>${VM_ACTS.map(a=>`<option value="${a}"${f.act===a?' selected':''}>${esc(_vmActLabel(a))}</option>`).join('')}</select>`)
    +_fField(esc(t('zvHoursSession')),`<select class="filter-select" aria-label="${esc(t('zvHoursSession'))}" data-on-change="${_on("_vmLF","sess",_P("value"))}"><option value="">${esc(t('zvFSessAny'))}</option>${ss.map(s=>`<option value="${esc(s)}"${f.sess===s?' selected':''}>${esc(_vmSessLabel(s))}</option>`).join('')}</select>`)
    +_fField(esc(t('zvFBy')),`<select class="filter-select" aria-label="${esc(t('zvFBy'))}" data-on-change="${_on("_vmLF","by",_P("value"))}"><option value="">${esc(t('zvFByAny'))}</option><option value="staff"${f.by==='staff'?' selected':''}>${esc(t('zvFByStaff'))}</option><option value="vol"${f.by==='vol'?' selected':''}>${esc(t('zvFByVol'))}</option></select>`);
  const head=`<div class="vx-row vx-th" aria-hidden="true"><span>${esc(t('zvWhen'))}</span><span>${esc(t('zdColWho'))}</span><span>${esc(t('zvFAction'))}</span><span>${esc(t('zvHoursSession'))}</span><span>${esc(t('zvFBy'))}</span></div>`;
  return`<div class="filter-row vx-hacts">${_vxBtn('btn-secondary','_vmLogRefresh',[],t('zvRefresh'))}${W.logCut?_vxBtn('btn-secondary','_vmLogOlder',[],t('zvLogOlder')):''}</div>
  <div class="vx-card vx-list-card">
    ${listToolbar({key:'vml',cls:'vx-bar',q:{v:f.q,fn:_on('_vmLF','q',_P('value')),chg:1,ph:t('zvSearch')},f:[main,'',_fS(()=>_vm().lf,'act by chg sess')],csv:_on('_vmLogExport')})}
  <div class="vm-led">${rows.length?`<div class="vx-tbl vl-tbl">${head}${rows.slice(0,_vmLim('l')).map(l=>{const who2=_vmActWho2(l);return`<div class="vm-res-row vx-row"><span class="am-meta">${esc(_vmWhen(l.at))}</span><span>${l.customer_id?`<b>${esc(_vmName(l.customer_id))}</b>`:''}</span><span>${esc(_vmActLabel(l.action))}${l.hours!=null&&l.hours!==''?` · <b dir="ltr">${esc(_vmH(l.hours))}</b> ${esc(t('zvHoursUnit'))}`:''}${who2?` · ${esc(who2)}`:''}</span><span class="am-meta">${l.session_id?esc(_vmSessLabel(l.session_id)):''}</span><span class="am-meta">${esc(_vmActBy(l))}</span></div>`;}).join('')}</div>${_vmMore('l',rows.length)}`:_emptyState(t('zvNoLog'))}</div></div>`;
}
// A long list is drawn a page at a time (bug hunt 2026-12-09): it stopped at 300 or 400 rows with nothing to reach the rest.
function _vmLim(k){const L=_vm().lim;return(L&&L[k])||(k==='h'?300:400);}
function _vmMore(k,n){return n>_vmLim(k)?`<div class="vm-more"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_vmMoreGo',k)}">${esc(t('mkMore'))}</button></div>`:'';}
function _vmMoreGo(k){const W=_vm();W.lim=W.lim||{};W.lim[k]=_vmLim(k)+(k==='h'?300:400);renderVolunteers();}
function _vmLF(k,v){_vm().lf[k]=String(v||'');renderVolunteers();}
function _vmLogRefresh(){_vm().log=null;renderVolunteers();}
function _vmLogOlder(){return _busyRun('vmLogOlder',()=>_vmLogLoad(true));}
async function _vmLogExport(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  if(_vm().logCut){await _vmLogLoad(true);if(_vm().logCut)return;} // the file carries the whole log, not only the newest rows read; not read whole: said there, and no file
  const rows=_vmLogRows();
  _downloadCsv('volunteer-activity.csv',[[t('nameLabel'),t('zvFAction'),t('zvHoursSession'),t('zvBooking'),t('zvWhen')],...rows.map(l=>[l.customer_id?_vmName(l.customer_id):'',_vmActLabel(l.action)+(_vmActBy(l)?' · '+_vmActBy(l):''),l.session_id?_vmSessLabel(l.session_id):'',_vmActWho2(l),_vsfLocal(l.at).replace('T',' ')])],'volunteer activity',rows.length);
}
// ─ settings ─
function _vmSettingsHtml(){
  const c=_vmCfg(),W=_vm(),agreed=(W.rows||[]).filter(v=>v.status==='active'&&_vmAgreed(v)).length,act=(W.rows||[]).filter(v=>v.status==='active').length;
  const tick=(k,lbl)=>`<label class="vm-tick"><input type="checkbox"${c.caps[k]?' checked':''} data-on-change="${_on("_vmCfgCap",k,_P("checked"))}"><span>${esc(lbl)}</span></label>`;
  const inp=(k,lbl,type,val,extra)=>`<label>${esc(lbl)}<input type="${type}" value="${esc(String(val==null?'':val))}"${extra||''} data-on-change="${_on("_vmCfgSet",k,_P("value"))}"></label>`;
  return`<div class="vx-set">
  <section class="vx-card vx-pad"><h3 class="vx-h">${esc(t('zvCfgPortal'))}</h3>
    <div class="vx-set-row"><bdi class="vx-url">${esc(VOL_PORTAL)}</bdi><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vmCopyLink",'')}">${esc(t('zvCopyLink'))}</button></div>
    <label class="vm-switch"><input type="checkbox" class="web-toggle"${c.promote?' checked':''} data-on-change="${_on("_vmCfgSet","promote",_P("checked"))}"><span><b>${esc(t('zvPromote'))}</b><span class="am-meta vm-block">${esc(t('zvPromoteHint'))}</span></span></label></section>
  <section class="vx-card vx-pad"><h3 class="vx-h">${esc(t('zvCfgAgree'))}</h3>
    <div class="vx-set-row"><span class="am-meta">${esc(t('zvCfgAgreeStat').replace('{0}',String(agreed)).replace('{1}',String(act)))}</span><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vmAskAgain")}">${esc(t('zvCfgAgreeAgain'))}</button></div></section>
  <section class="vx-card vx-pad"><h3 class="vx-h">${esc(t('zvCfgWho'))}</h3>
    <div class="vm-form">${inp('min_age',t('zvCfgMinAge'),'number',c.min_age,' min="0" max="99"')}</div><p class="am-meta">${esc(t('zvCfgMinAgeHint'))}</p>
    <label class="vm-switch"><input type="checkbox" class="web-toggle"${c.auto_returning!==false?' checked':''} data-on-change="${_on("_vmCfgSet","auto_returning",_P("checked"))}"><span><b>${esc(t('zvCfgReturning'))}</b><span class="am-meta vm-block">${esc(t('zvCfgReturningHint'))}</span></span></label>${S.staffRole==='admin'&&_vm26Any()?[['conduct','zvCfgConduct'],['guardian','zvCfgGuardian']].map(([k,l])=>`<label class="vm-switch"><input type="checkbox" class="web-toggle" id="vm-cfg-${k}"${c[k]===true?' checked':''} data-on-change="${_on('_vmCfg26',k,_P('checked'))}"><span><b>${esc(t(l))}</b></span></label>`).join(''):''}</section>
  <section class="vx-card vx-pad"><h3 class="vx-h">${esc(t('zvCfgDefaults'))}</h3><p class="am-meta">${esc(t('zvCfgDefaultsHint'))}</p>
    <div class="vm-form">
      ${inp('cut_after_min',t('zvCfgCutAfter'),'number',c.cut_after_min,' min="0" max="1440"')}
      ${inp('needed',t('zfNeeded'),'number',c.needed,' min="1" max="1000"')}
      <label>${esc(t('zfHours'))}<select data-on-change="${_on("_vmCfgSet","hours_mode",_P("value"))}"><option value="clock"${c.hours_mode==='clock'?' selected':''}>${esc(t('zfHoursClock'))}</option><option value="fixed"${c.hours_mode==='fixed'?' selected':''}>${esc(t('zfHoursFixed'))}</option><option value="none"${c.hours_mode==='none'?' selected':''}>${esc(t('zfHoursNone'))}</option></select></label>
      ${inp('fixed_hours',t('zfFixed'),'number',c.fixed_hours,' step="0.25" min="0.25" max="24"')}
      ${inp('noshow_stop',t('zvCfgNoShowStop'),'number',c.noshow_stop,' min="0" max="20"')}
    </div><p class="am-meta">${esc(t('zvCfgNoShowStopHint'))}</p>
    <div class="vm-ticks"><span class="vm-ticks-h">${esc(t('zfCan'))}</span>${tick('checkin',t('zfCanCheckin'))}${tick('undo',t('zfCanUndo'))}${tick('donated',t('zfCanDonated'))}${tick('list',t('zfCanList'))}${tick('phone',t('zfCanPhone'))}${tick('details',t('zfCanDetails'))}${tick('counts',t('zfCanCounts'))}</div></section>
  <section class="vx-card vx-pad"><h3 class="vx-h">${esc(t('zvCfgLists'))}</h3>
    <div class="vm-form">
      <label class="vm-full">${esc(t('zfRoles'))}<input type="text" maxlength="400" value="${esc((c.roles||[]).join(', '))}" data-on-change="${_on("_vmCfgList","roles",_P("value"))}"></label>
      <label class="vm-full">${esc(t('zvTags'))}<input type="text" maxlength="400" value="${esc((c.tags||[]).join(', '))}" data-on-change="${_on("_vmCfgList","tags",_P("value"))}"></label>
      <label class="vm-full">${esc(t('zvCfgMilestones'))}<input type="text" maxlength="80" value="${esc((c.milestones||[]).join(', '))}" data-on-change="${_on("_vmCfgList","milestones",_P("value"))}"></label>
    </div></section>
  ${_vmDayHtml(c)}
  <section class="vx-card vx-pad"><h3 class="vx-h">WhatsApp</h3><p class="am-meta">${esc(t('zvCfgWaHint'))}</p>
    <div class="vm-form"><label class="vm-full">${esc(t('zvCfgWa'))}<textarea rows="4" maxlength="600" data-on-change="${_on("_vmCfgSet","wa_tpl",_P("value"))}">${esc(c.wa_tpl||t('zvWaDefault'))}</textarea></label></div></section>
  </div>`;
}
// A save that did not land puts the settings back (unless a read replaced them meanwhile): an unsaved value looked saved,
// and a failed "ask everyone to agree again" showed every volunteer without an agreement until a reload.
// A field being typed in when an earlier field's save comes back is left alone (full review 2026-12-22): the page was drawn
// again from what is stored, and the words typed went with it, unsaved. Its own save draws the page.
async function _vmCfgSave(patch){
  const W=_vm(),prev=W.cfg,mine=W.cfg={...(prev||{}),...patch};
  const ok=await _vmRpc('staff_volunteer_settings_save',{p_data:patch},'zvSaved');
  if(!ok&&W.cfg===mine){W.cfg=prev;W.rev++;}
  const a=document.activeElement,typing=!!a&&!!a.closest&&!!a.closest('#tab-volunteers .vx-set')&&(a.tagName==='TEXTAREA'||a.tagName==='INPUT'&&a.type!=='checkbox');
  if(ok&&typing)return;
  renderVolunteers();
}
function _vmCfgSet(k,v){
  const num=['cut_after_min','needed','fixed_hours','noshow_stop','min_age'].includes(k);
  return _vmCfgSave({[k]:num?(v===''?null:Number(v)):v}); // a blank youngest age is the default, 18 (D3); 0 is no limit
}
// The two steps the owner approves first (portals-1, portals-7), both off until then. The conduct lines are part of the
// agreement, so everyone accepts it again: asked before it goes on, and the settings are read again after.
function _vmCfg26(k,v){
  const go=async()=>{await _vmCfgSave({[k]:!!v});if(k==='conduct')await _vmLoad(true);};
  if(k!=='conduct'||!v)return go();
  renderVolunteers();confirmDialog({title:t('zvCfgConduct'),body:t('zvCfgAgreeAgainQ'),confirmLabel:t('zvCfgAgreeAgain'),confirmClass:'btn-primary',onConfirm:go});
}
function _vmCfgCap(k,v){return _vmCfgSave({caps:{..._vmCfg().caps,[k]:!!v}});}
function _vmCfgList(k,v){const L=String(v||'').split(',').map(x=>x.trim()).filter(Boolean);return _vmCfgSave({[k]:k==='milestones'?L.map(Number).filter(n=>n>0):L});}
function _vmAskAgain(){confirmDialog({title:t('zvCfgAgreeAgain'),body:t('zvCfgAgreeAgainQ'),confirmLabel:t('zvCfgAgreeAgain'),confirmClass:'btn-primary',onConfirm:()=>_vmCfgSave({agreement_v:_ksaYmd(Date.now())+'-'+Date.now().toString(36)})});}
// ─ what the portal says at each place and under each role (20261231171800): staff's words, nothing shows until they are written ─
async function _vmPlLoad(force){
  const W=_vm();if(W.plBusy||(W.pl&&!force))return;
  W.plBusy=true;
  const[r,p]=await Promise.all([_n6vGet(sb.from('volunteer_places').select('place_id,say,say_ar,aid,aid_ar,asks')),_n6vGet(sb.from('places').select('id,name,name_ar').order('name'))]);
  W.plBusy=false;
  if(r.error||p.error){W.pl={off:_vmMissing(r.error||p.error),err:true,rows:[],list:[]};if(!W.pl.off)setTimeout(()=>{if(W.pl&&W.pl.err)W.pl=null;},15000);} // asked again by the next look
  else W.pl={rows:r.data||[],list:p.data||[]};
  _vmSetDraw();
}
// Drawn again, unless a field of the page is being typed in (as _vmCfgSave).
function _vmSetDraw(){
  const a=document.activeElement;
  if(a&&a.closest&&a.closest('#tab-volunteers .vx-set')&&(a.tagName==='TEXTAREA'||a.tagName==='INPUT'&&a.type!=='checkbox'))return;
  if(S.view==='staff'&&S.staffTab==='volunteers')renderVolunteers();
}
function _vmSayOf(role){const m=_vm().cfg&&_vm().cfg.role_says;return(m&&typeof m==='object'&&m[String(role||'').trim().toLowerCase()])||{};}
function _vmDayHtml(c){
  const P=_vm().pl;if(!P){_vmPlLoad();return'';}
  if(P.err)return'';
  const say=(c.roles||[]).map((r,i)=>{const v=_vmSayOf(r),f=(l,dir)=>`<label>${esc(r)} · ${dir==='rtl'?'العربية':'English'}<input type="text" id="vm-say-${l}-${i}" dir="${dir}" maxlength="160" value="${esc(v[l]||'')}" data-on-change="${_on('_vmSaySave',r,i)}"></label>`;return f('en','ltr')+f('ar','rtl');}).join('');
  const rows=P.list.map(p=>{const v=P.rows.find(x=>x.place_id===p.id)||{},n=(v.asks||[]).length;
    return`<div class="vx-set-row"><b>${esc(_plName(p))}</b><span class="am-meta">${esc(t('zvPlCount').replace('{0}',String(n)))}</span><button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('editBtn')+': '+_plName(p))}" data-on-click="${_on('_vmPlOpen',p.id)}">${esc(t('editBtn'))}</button></div>`;}).join('');
  return(say?`<section class="vx-card vx-pad"><h3 class="vx-h">${esc(t('zvCfgSays'))}</h3><div class="vm-form">${say}</div></section>`:'')
    +(rows?`<section class="vx-card vx-pad"><h3 class="vx-h">${esc(t('zvCfgPlaces'))}</h3>${rows}</section>`:'');
}
async function _vmSaySave(role,i){
  const v=l=>document.getElementById('vm-say-'+l+'-'+i)?.value||'',r=await _vmRpc('staff_volunteer_role_say',{p_role:role,p_en:v('en'),p_ar:v('ar')},'zvSaved',true);
  if(!r)return; // the words stay in the field, to be saved again
  const W=_vm();W.cfg={...(W.cfg||{}),role_says:r.role_says||{}};W.rev++;
}
const VM_ASK_MAX=10;
function _vmAskRow(x){
  const f=(k,lbl,ar,max)=>`<label>${esc(t(lbl))} · ${ar?'العربية':'English'}<input type="text" data-k="${k}" dir="${ar?'rtl':'ltr'}" maxlength="${max}" value="${esc(x[k]||'')}"></label>`;
  return`<div class="vm-form vm-ask">${f('q','zvPlQ',0,80)}${f('q_ar','zvPlQ',1,80)}${f('a','zvPlA',0,240)}${f('a_ar','zvPlA',1,240)}</div>`;
}
function _vmPlOpen(id){
  const P=_vm().pl,p=P&&P.list.find(x=>x.id===id);if(!p)return;
  const v=P.rows.find(x=>x.place_id===id)||{},asks=v.asks||[];
  const f=(k,lbl,ar,max)=>`<label>${esc(t(lbl))} · ${ar?'العربية':'English'}<input type="text" id="vm-pl-${k}" dir="${ar?'rtl':'ltr'}" maxlength="${max}" value="${esc(v[k]||'')}"></label>`;
  _vmDlg(_plName(p),`<div class="vm-form">${f('say','zvPlSay',0,160)}${f('say_ar','zvPlSay',1,160)}${f('aid','zvPlAid',0,200)}${f('aid_ar','zvPlAid',1,200)}</div>
    <h3 class="vx-h">${esc(t('zvPlAsks'))}</h3><div id="vm-pl-asks">${(asks.length?asks:[{}]).map(_vmAskRow).join('')}</div>
    <button type="button" class="btn-sm btn-secondary" id="vm-pl-add" data-on-click="${_on('_vmAskAdd')}"${asks.length>=VM_ASK_MAX?' hidden':''}>${esc(t('zvPlAdd'))}</button>
    <div class="ss-form-acts"><button type="button" class="btn-primary" data-on-click="${_on('_vmPlSave',id)}">${esc(t('saveBtn'))}</button><button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${esc(t('cancelBtn'))}</button></div>`,true);
}
function _vmAskAdd(){
  const h=document.getElementById('vm-pl-asks');if(!h||h.children.length>=VM_ASK_MAX)return;
  h.insertAdjacentHTML('beforeend',_vmAskRow({}));h.lastElementChild.querySelector('input').focus();
  const b=document.getElementById('vm-pl-add');if(b)b.hidden=h.children.length>=VM_ASK_MAX;
}
// A question needs its answer: one without the other is said and nothing is saved. An emptied row goes.
async function _vmPlSave(id){return _busyRun('vmPlSave',async()=>{
  const val=k=>(document.getElementById('vm-pl-'+k)?.value||'').trim(),asks=[];
  for(const r of document.querySelectorAll('#vm-pl-asks .vm-ask')){
    const o={};r.querySelectorAll('input').forEach(i=>{o[i.dataset.k]=i.value.trim();});
    const q=o.q||o.q_ar,a=o.a||o.a_ar;if(!q&&!a)continue;
    if(!q||!a){toast(t('zvPlPair'),'error');(r.querySelector(q?'[data-k=a]':'[data-k=q]')).focus();return;}
    asks.push(o);
  }
  if(!await _vmRpc('staff_volunteer_place_save',{p_place:id,p_data:{say:val('say'),say_ar:val('say_ar'),aid:val('aid'),aid_ar:val('aid_ar'),asks}},'zvSaved',true))return;
  closeConfirm();await _vmPlLoad(true);
});}
// ─ the account editor: an account's hours, whichever section it was opened from ─
function _cfVolMount(id){const h=document.getElementById('cf-vol-host');if(h)_cfVolPaint(id);}
async function _cfVolPaint(id,force){
  const h=document.getElementById('cf-vol-host');if(!h)return;
  const W=_vm();if(!W.rows&&!W.missing)await _vmLoad();
  if(W.err||W.missing){h.innerHTML='';return;}
  if(force)await _vmLoad(true);
  const hh=document.getElementById('cf-vol-host');if(!hh)return;
  const v=(W.rows||[]).find(x=>x.customer_id===id);
  hh.innerHTML=`<div class="form-group cmy-mt8"><label>${esc(t('zvAcctTitle'))}</label><div class="vm-acct"><span><b>${esc(_vmH(_vmHoursOf(id)))}</b> ${esc(t('zvHoursUnit'))}${v?` · ${_vmStatusChip(v.status)}`:''}</span>
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vmHoursInline",id)}">${esc(t('zvAddHours'))}</button>
    ${v?'':`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_vmAcctAdd",id)}">${esc(t('zvMakeVolunteer'))}</button>`}</div><div id="cf-vol-form"></div></div>`;
}
function _vmHoursInline(id){const h=document.getElementById('cf-vol-form');if(h)h.innerHTML=_vmHoursForm('_vmHoursInlineSave',[id]);}
async function _vmHoursInlineSave(id){return _busyRun('vmHoursInline',async()=>{const r=await _vmRpc('staff_volunteer_hours_add',{p_customer:id,..._vmHoursVals()},'zvHoursAdded');if(r){if(+r.reached>0)_n6vReached([{customer_id:id,hours:r.reached}]);_cfVolPaint(id);}});}
async function _vmAcctAdd(id){if(await _vmRpc('staff_volunteer_save',{p_customer:id,p_status:'active'},'zvAdded'))_cfVolPaint(id);}
// ── Volunteer enhancements (2026-11-11, migration 20261111140000) ──
// Why a volunteer withdrew (the portal's "I can no longer help") or was declined (staff's optional reason, which the volunteer
// sees), why they volunteer, how long an offer or application has waited (flagged after 48 h, D10), when they plan to leave,
// and the close-out: one thank-you note to everyone who worked it, and what they said afterwards (volunteer_feedback).
const VX_DR={full:'zvDrFull',age:'zvDrAge',timing:'zvDrTiming',profile:'zvDrProfile',other:'zvDrOther'};
const VX_WD={sick:'zvWdSick',clash:'zvWdClash',travel:'zvWdTravel',transport:'zvWdTransport',other:'zvDrOther'};
const VX_MOT={community:'zvMotCommunity',learn:'zvMotLearn',cv:'zvMotCv',people:'zvMotPeople',active:'zvMotActive'};
const VX_LATE=1728e5; // 48 hours
function _vxDr(k){return t(VX_DR[k]||'zvDrOther');}
function _vxMot(v){const k=v&&v.motive;return k&&VX_MOT[k]?t(VX_MOT[k]):'';}
function _vxWhy(x){
  if(x.status==='withdrawn'&&x.withdraw_reason)return t('zvWdWas').replace('{0}',t(VX_WD[x.withdraw_reason]||'zvDrOther'));
  if((x.status==='declined'||x.status==='ended')&&x.decline_reason)return t('zvDrWas').replace('{0}',_vxDr(x.decline_reason));
  return'';
}
function _vxWhyHtml(x){const w=_vxWhy(x);return w?`<span class="am-meta vx-why">${esc(w)}</span>`:'';}
function _vxWhoHtml(w){return(w&&(w.gender==='female'||w.gender==='male')?`<span class="vx-chip vx-who">${esc(t(w.gender==='female'?'zfWhoF':'zfWhoM'))}</span>`:'')+(w&&w.children?`<span class="vx-chip vx-kids">${esc(t('zfKidsChip'))}</span>`:'');}
function _vxLeaveHtml(x){return x.plan_leave&&!x.clock_out&&['accepted','done'].includes(x.status)?`<div class="vx-leave">${esc(t('zvLeaves').replace('{0}',String(x.plan_leave).slice(0,5)))}</div>`:'';}
function _vxWaitMs(at){const ms=Date.parse(at||'');return isFinite(ms)?Math.max(0,Date.now()-ms):0;}
function _vxWaitTxt(ms){const h=Math.floor(ms/36e5);return h<1?t('zvWaitMin').replace('{0}',String(Math.max(1,Math.floor(ms/6e4)))):h<48?t('zvWaitH').replace('{0}',String(h)):_tn('cntDays',Math.floor(h/24));}
function _vxWaitHtml(at){
  const ms=_vxWaitMs(at);if(!ms)return'';
  const txt=esc(t('zvWaiting').replace('{0}',_vxWaitTxt(ms)));
  return ms>VX_LATE?`<span class="vx-chip vx-c-no vx-wait vx-late">${_artIcon('clock',12)} ${txt}</span>`:`<span class="vx-wait">${txt}</span>`;
}
// When the opportunity starts (its date and the first time in its slot, KSA; midnight without one), and whether that is
// within 48 hours and it has not ended.
function _vxStartMs(sid){
  const s=_vmSess(sid);if(!s)return NaN;
  const m=_n6wSessTime(sid).match(/(\d{1,2}):(\d\d)/),hm=m?`${m[1].padStart(2,'0')}:${m[2]}`:'00:00';
  return Date.parse(`${String(s.session_date||sid).slice(0,10)}T${hm}:00+03:00`);
}
function _vxSoon(sid){
  const st=_vxStartMs(sid),w=_vdW(sid),now=Date.now();if(!isFinite(st))return false;
  const end=w&&w.closes_at?+new Date(w.closes_at):st+864e5;
  return st-now<=VX_LATE&&now<end;
}
// Decline with an optional reason, from a fixed list (D9): one offer ('o'), one application ('a') or several ('ab').
function _vxDecOpen(kind,sid,ids){
  const L=(ids||[]).filter(Boolean);if(!L.length)return;
  const who=L.length===1?_vmName(L[0]):t('zvSelected').replace('{0}',String(L.length));
  _vmDlg(t('zvDecT').replace('{0}',who),`<div class="vm-form"><label class="vm-full">${esc(t('zvDrQ'))}<select id="vx-dr">${[['','zvDrNone'],...Object.entries(VX_DR)].map(([v,k])=>`<option value="${v}">${esc(t(k))}</option>`).join('')}</select></label></div>
    <div class="ss-form-acts"><button type="button" class="btn-primary" id="vx-dec-go" data-on-click="${_on("_vxDecGo",kind,sid||'',L.join(','))}">${esc(t('zvDecline'))}</button><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${esc(t('cancelBtn'))}</button></div>`);
}
function _vxDecGo(kind,sid,ids){
  const why=document.getElementById('vx-dr')?.value||'',L=String(ids||'').split(',').filter(Boolean);
  closeConfirm();if(!L.length)return;
  if(kind==='o')return _vdDecline(sid,L[0],why);
  if(kind==='a')return _vaDecide(L[0],'removed',false,why);
  return _vaBulk('removed',false,why);
}
// The reason, after the decline itself: on the shift with a session, else on the application; the volunteer's latest update
// carries it (staff_volunteer_reason).
async function _vxReason(sid,ids,why){
  let bad=0;
  for(const cid of ids){
    const a={p_customer:cid,p_reason:why};if(sid)a.p_session=sid;
    const r=await _n6wCall('staff_volunteer_reason',a);
    if(r.error){if(_n6wAbsent(r.error)){toast(t('zwNeedsDb'),'info');break;}bad++;try{_logError('staff_volunteer_reason: '+(r.error.message||''),'volunteers',true);}catch(_){}continue;}
    const x=sid?_vdOne(sid,cid):_n6wVol(cid);if(x)x.decline_reason=why;
  }
  if(bad)toast(t('zvSomeFailed').replace('{0}',String(bad)),'error');
  _vm().rev++;
}
// Thank the team: one note to everyone with a done shift (an update on the portal each); sent again, it replaces the note.
function _vxThxN(sid){const m=_vm().thxN||{};return m[sid]!=null?m[sid]:_vdAll(sid).filter(x=>x.status==='done').length;}
function _vxThxOpen(sid){
  const w=_vdW(sid),s=_vmSess(sid),n=_vdAll(sid).filter(x=>x.status==='done').length;
  const note=(w&&w.thanks_note)||t('zvThxDefault').replace('{0}',s?_evName(s):'');
  _vmDlg(`${t('zvThx')} · ${_vmSessLabel(sid)}`,`${w&&w.thanks_at?`<p class="am-meta vx-thx-sent">${esc(t('zvThxSent').replace('{0}',_vmWhen(w.thanks_at)).replace('{1}',String(_vxThxN(sid))))}${w.thanks_by?` · ${esc(w.thanks_by)}`:''}</p>`:''}
    <div class="vm-form"><label class="vm-full">${esc(t('zvThxNote'))}<textarea id="vx-thx" rows="4" maxlength="300">${esc(note)}</textarea></label></div>
    <div class="ss-form-acts"><button type="button" class="btn-primary" id="vx-thx-go" data-on-click="${_on("_vxThxSend",sid)}">${esc(t(w&&w.thanks_at?'zvThxUpdate':'zvThxSend').replace('{0}',String(n)))}</button></div>`);
}
async function _vxThxSend(sid){
  const note=String(document.getElementById('vx-thx')?.value||'').trim();
  if(!note){toast(t('zvThxEmpty'),'error');return;}
  const r=await _n6wCall('staff_volunteer_thanks',{p_session:sid,p_note:note});
  if(r.error){if(_n6wAbsent(r.error)){toast(t('zwNeedsDb'),'info');return;}_n6wSay('staff_volunteer_thanks',r.error);return;}
  const W=_vm(),w=_vdW(sid),sent=+(r.data&&r.data.sent)||0;
  if(w){w.thanks_note=note;w.thanks_at=new Date().toISOString();}
  (W.thxN||(W.thxN={}))[sid]=sent;W.rev++;
  toast(t('zvThxDone').replace('{0}',String(sent)));
  closeConfirm();renderVolunteers();
}
// What the team said afterwards (optional for them, D6): the average, would they come again, and every comment by name.
async function _vxFbOpen(sid){
  _vmDlg(`${t('zvFb')} · ${_vmSessLabel(sid)}`,`<div id="vx-fb" data-sess="${esc(sid)}"><div class="am-meta">…</div></div>`,true);
  const r=await _n6vGet(sb.from('volunteer_feedback').select('id,shift_id,session_id,customer_id,rating,again,comment,created_at,updated_at').eq('session_id',sid).order('updated_at',{ascending:false}).limit(1000));
  const h=document.getElementById('vx-fb');if(!h||h.getAttribute('data-sess')!==sid)return;
  if(r.error){h.innerHTML=`<div class="am-meta">${esc(t(_vmMissing(r.error)?'zwNeedsDb':'zvFbErr'))}</div>`;return;}
  h.innerHTML=_vxFbHtml((r.data||[]).filter(x=>x&&x.session_id===sid));
}
function _vxStars(r){const v=Math.round((+r||0)*10)/10,n=Math.round(v);return`<span class="vx-stars" role="img" aria-label="${esc(t('zvFbOf').replace('{0}',String(v)))}">${[1,2,3,4,5].map(i=>`<span class="vx-star${i<=n?' on':''}">${_artIcon('star',13)}</span>`).join('')}</span>`;}
function _vxFbHtml(L){
  if(!L.length)return _emptyState(esc(t('zvFbNone')));
  const avg=L.reduce((a,x)=>a+(+x.rating||0),0)/L.length,n={yes:0,maybe:0,no:0};
  L.forEach(x=>{if(x.again in n)n[x.again]++;});
  const ag={yes:['vx-c-yes','zvFbYes'],maybe:['vx-c-ask','zvFbMaybe'],no:['vx-c-no','zvFbNo']};
  const rows=L.slice().sort((a,b)=>(b.comment?1:0)-(a.comment?1:0)||String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||'')));
  return`<div class="vx-fb-sum"><div class="vx-fb-avg"><b class="num" dir="ltr">${esc((Math.round(avg*10)/10).toFixed(1))}</b>${_vxStars(avg)}<span class="am-meta">${esc(t('zvFbFrom').replace('{0}',String(L.length)))}</span></div>
    <div class="vx-chips"><span class="am-meta">${esc(t('zvFbAgain'))}</span>${Object.keys(ag).map(k=>`<span class="vx-chip ${ag[k][0]}">${esc(t(ag[k][1]))} <b dir="ltr">${n[k]}</b></span>`).join('')}</div></div>
    <div class="vm-led">${rows.map(x=>`<div class="vm-res-row vx-fb-row" data-cust="${esc(x.customer_id)}"><span class="vx-fb-who"><b>${esc(_vmName(x.customer_id))}</b> ${_vxStars(x.rating)}${x.again&&ag[x.again]?` <span class="vx-chip ${ag[x.again][0]}">${esc(t('zvFbAgain'))}: ${esc(t(ag[x.again][1]))}</span>`:''}${x.comment?`<span class="vx-msg vm-block"><bdi>${esc(x.comment)}</bdi></span>`:''}</span><span class="am-meta">${esc(_bdgDay(x.updated_at||x.created_at))}</span></div>`).join('')}</div>`;
}
// ── Staff rate volunteers (2026-11-15, migration 20261115230000) ──
// The user: "add a feature that allows staff to rate volunteers and for them to have an average rating and add comments with
// the rating, request a rating for each volunteer after each volunteering experience". One rating for each shift worked (1 to
// 10 and an optional comment, staff_volunteer_rate), read with the section (W.rates); a volunteer's average is worked out
// from the rows held. Out of 10 since 2026-11-16 (20261116150000; the user: "let volunteers ratings be out of 10 not 5"):
// ten numbered buttons as on the rider's own rating, shown as a number over 10 (_vrtScore); the volunteers' own rating of
// an event (_vxStars) stays five stars. Staff are asked once a volunteer's part is over (done, checked out, or the day passed): Rate on the row
// and Rate the team on the opportunity, a line on Shifts naming the other opportunities of the last 30 days still waiting
// (_vrtOtherHtml), and the count on the Shifts tab. Volunteers never see any of it. A database without the table (W.rtOff)
// shows none of it.
const VM_RT_COLS='id,shift_id,session_id,customer_id,rating,comment,rated_by,created_at,updated_at',VRT_DAYS=30;
function _vrtOn(){return !_vm().rtOff;}
function _vrtOf(sid,cid){return(_vm().rates||[]).find(r=>r.session_id===sid&&r.customer_id===cid)||null;}
function _vrtAvg(cid){const L=(_vm().rates||[]).filter(r=>r.customer_id===cid&&+r.rating>0);return{n:L.length,avg:L.length?L.reduce((a,r)=>a+(+r.rating),0)/L.length:null};}
function _vrtTxt(avg){return(Math.round((+avg||0)*10)/10).toFixed(1);}
function _vrtWorked(x){return !!x&&(x.status==='done'||!!x.clock_in);}
function _vrtOver(x){return _vrtWorked(x)&&(x.status==='done'||!!x.clock_out||String(_vmSess(x.session_id)?.session_date||x.session_id).slice(0,10)<_ksaYmd(Date.now()));}
// Who on this opportunity is waiting for a rating.
function _vrtDue(sid){return _vrtOn()?_vdAll(sid).filter(x=>_vrtOver(x)&&!_vrtOf(sid,x.customer_id)):[];}
// The opportunities of the last 30 days with someone waiting for a rating, and how many; older ones are rated from their rows.
function _vrtDueBy(){
  const m=new Map();if(!_vrtOn())return m;
  const from=_ksaYmd(Date.now()-VRT_DAYS*864e5);
  (_vm().shifts||[]).forEach(x=>{const s=_vmSess(x.session_id);if(!s||s.cancelled_at||String(s.session_date||'')<from)return;if(_vrtOver(x)&&!_vrtOf(x.session_id,x.customer_id))m.set(x.session_id,(m.get(x.session_id)||0)+1);});
  return m;
}
function _vrtDueN(){let n=0;_vrtDueBy().forEach(v=>{n+=v;});return n;}
// A score out of 10: a star, then the number over 10 (an average with one decimal, as _vrtTxt gives it).
function _vrtScore(v){const s=String(v);return`<span class="vrt-sc" role="img" aria-label="${esc(t('zvRtOf').replace('{0}',s))}">${_artIcon('star',13)}<span dir="ltr"><b>${esc(s)}</b>/10</span></span>`;}
// A volunteer's average: the score and how many ratings it comes from.
function _vrtAvgHtml(cid){
  const a=_vrtAvg(cid);if(!a.n)return'';
  return`<span class="vrt-avg" title="${esc(t('zvRtN').replace('{0}',String(a.n)))}">${_vrtScore(_vrtTxt(a.avg))} <span class="am-meta" dir="ltr">(${a.n})</span></span>`;
}
// This opportunity's rating on the volunteer's row: the score (the comment on hover), a tap to change it.
function _vrtRowHtml(sid,cid){
  const r=_vrtOn()?_vrtOf(sid,cid):null;if(!r)return'';
  return`<div class="vx-rws"><button type="button" class="vrt-chip"${r.comment?` title="${esc(r.comment)}"`:''} aria-label="${esc(t('zvRtEdit')+' · '+_vmName(cid))}" data-on-click="${_on("_vrtOpen",sid,cid)}">${_vrtScore(+r.rating)}${r.comment?_artIcon('chat',12):''}</button></div>`;
}
// The request on Shifts: the other opportunities of the last 30 days with volunteers still waiting for a rating, newest first,
// each one tap from its rating window.
function _vrtOtherHtml(sid){
  const day=id=>String(_vmSess(id)?.session_date||id),L=[..._vrtDueBy()].filter(([id])=>id!==sid).sort((a,b)=>day(b[0]).localeCompare(day(a[0])));
  if(!L.length)return'';
  return`<div class="vx-other vrt-other" role="note"><span class="vx-other-t">${esc(t('zvRtDue'))}</span>${L.map(([id,n])=>`<button type="button" class="vx-chip vx-c-ask vx-chip-btn" data-on-click="${_on("_vrtGo",id)}">${_artIcon('star',12)} ${esc(_vmSessLabel(id))} · ${n}</button>`).join('')}</div>`;
}
function _vrtGo(sid){_vdGo(sid);_vrtOpen(sid,'');}
// The rating window: one volunteer (cid), or everyone on the opportunity waiting for a rating (cid ''), each with a score from
// 1 to 10 (a radio group of ten numbered buttons) and a comment. Only the people given stars are saved. back: the person's window it came from, to return to.
function _vrtOpen(sid,cid,back){
  const L=cid?[cid]:_vrtDue(sid).sort((a,b)=>_vmName(a.customer_id).localeCompare(_vmName(b.customer_id))).map(x=>x.customer_id);
  if(!L.length)return;
  const one=!!cid,r0=one?_vrtOf(sid,cid):null;
  const rows=L.map(id=>{
    const r=_vrtOf(sid,id),x=_vdOne(sid,id),v=r?+r.rating:0,nm=_vmName(id);
    return`<div class="vrt-row" data-cust="${esc(id)}" data-v="${v||''}">
      <div class="vrt-who"><b>${esc(nm)}</b>${x&&x.role?` <span class="vx-role">${esc(x.role)}</span>`:''}${one?'':_vrtAvgHtml(id)}</div>
      <div class="vrt-pick" role="radiogroup" aria-label="${esc(t('zvRtStars')+' · '+nm)}" data-on-keydown="${_on('_rgKey',_EV,_EL)}">${Array.from({length:10},(_,k)=>k+1).map(i=>`<button type="button" role="radio" class="vrt-s${i===v?' on':''}" aria-checked="${i===v}" tabindex="${(v?i===v:i===1)?0:-1}" aria-label="${esc(t('zvRtOf').replace('{0}',String(i)))}" data-on-click="${_on("_vrtPick",id,i)}">${i}</button>`).join('')}</div>
      <label class="vrt-cm">${esc(t('zvRtComment'))}<textarea rows="2" maxlength="500">${esc(r&&r.comment||'')}</textarea></label>
    </div>`;
  }).join('');
  const title=(one?t('zvRtT').replace('{0}',_vmName(cid)):t('zvRtTeamT'))+' · '+_vmSessLabel(sid);
  _vmDlg(title,`<div class="vrt-list" id="vrt-list" data-sess="${esc(sid)}">${rows}</div>
    <div class="ss-form-acts"><button type="button" class="btn-primary" id="vrt-go" data-on-click="${_on("_vrtSave",sid,back?cid:'')}">${esc(t(L.length>1?'zvRtSaveN':'zvRtSave'))}</button>${r0?`<button type="button" class="btn-secondary" data-on-click="${_on("_vrtRemove",sid,cid,back?1:0)}">${esc(t('zvRtRemove'))}</button>`:''}<button type="button" class="btn-secondary" data-on-click="${back?_on("_vmOpen",cid):_on("closeConfirm")}">${esc(t('cancelBtn'))}</button></div>`,L.length>1);
  setTimeout(()=>document.querySelector('#vrt-list .vrt-s[tabindex="0"]')?.focus(),40);
}
function _vrtPick(cid,n){
  const row=[...document.querySelectorAll('#vrt-list .vrt-row')].find(r=>r.getAttribute('data-cust')===String(cid));if(!row)return;
  row.setAttribute('data-v',String(n));
  row.querySelectorAll('.vrt-s').forEach((b,i)=>{const k=i+1;b.classList.toggle('on',k===n);b.setAttribute('aria-checked',String(k===n));b.tabIndex=k===n?0:-1;});
}
// What the database answered, laid over the ratings held (none: the rating is gone).
function _vrtKeep(sid,cid,d){
  const W=_vm(),L=(W.rates||[]).filter(r=>!(r.session_id===sid&&r.customer_id===cid));
  if(d&&d.rating!=null)L.unshift({id:d.id,shift_id:d.shift_id,session_id:sid,customer_id:cid,rating:+d.rating,comment:d.comment||null,rated_by:d.rated_by||'',created_at:d.created_at,updated_at:d.updated_at});
  W.rates=L;W.rev++;
}
function _vrtGone(e){return /NOT_FOUND/.test(String(e&&e.message||''))||String(e&&e.code||'')==='P0002';} // their shift was removed meanwhile
function _vrtWhy(e){const m=String(e&&e.message||''),k=_vrtGone(e)?[0,'zvRtGone']:[[/VOL_NOT_WORKED/,'zvRtNotWorked'],[/BAD_INPUT/,'zwBadInput'],[/FORBIDDEN/,'zvErrForbidden']].find(x=>x[0].test(m));return t(k?k[1]:'errConnection');}
function _vrtSay(fn,e,many){
  const m=String(e&&e.message||'');
  if(!many)toast(_vrtWhy(e),'error');
  try{_logError(fn+': '+m,'volunteers',true);}catch(_){}
}
function _vrtSave(sid,back){return _busyRun('vrtSave',()=>_vrtSaveGo(sid,back));} // one save per tap
async function _vrtSaveGo(sid,back){
  const rows=[...document.querySelectorAll('#vrt-list .vrt-row')].map(r=>({cid:r.getAttribute('data-cust'),v:+r.getAttribute('data-v')||0,c:String(r.querySelector('textarea')?.value||'').trim()}));
  const go=rows.filter(r=>r.v>=1&&r.v<=10);
  if(!go.length){toast(t('zvRtPick'),'error');return;}
  let ok=0,bad=0,gone=false;const why=new Map();
  for(const r of go){
    const q=await _n6wCall('staff_volunteer_rate',{p_session:sid,p_customer:r.cid,p_rating:r.v,p_comment:r.c||null});
    if(q.error||!q.data||q.data.ok!==true){bad++;if(_vrtGone(q.error))gone=true;why.set(r.cid,_vrtWhy(q.error));_vrtSay('staff_volunteer_rate',q.error,go.length>1);continue;}
    _vrtKeep(sid,r.cid,q.data);ok++;
  }
  if(bad&&go.length>1)toast(t('zvSomeFailed').replace('{0}',String(bad)),'error');
  if(gone){await _n6vSessRead(sid,false);if(!ok)renderVolunteers();} // a shift removed meanwhile: the team is read again
  // Some refused (bug hunt 2026-12-09): the window stays with only the rows not saved, each with its score, comment and reason.
  // All refused too (full review 2026-12-22): each row still gets its reason, where there was only "N could not be saved".
  if(bad&&go.length>1){
    document.querySelectorAll('#vrt-list .vrt-row').forEach(el=>{
      const id=el.getAttribute('data-cust'),w=why.get(id),r=go.find(x=>x.cid===id);
      if(r&&!w){el.remove();return;}
      el.querySelector('.vrt-err')?.remove();
      if(w){const p=document.createElement('p');p.className='vrt-err';p.setAttribute('role','alert');p.textContent=w;el.appendChild(p);}
    });
    if(ok)renderVolunteers();
    return;
  }
  if(!ok)return;
  if(!bad)toast(go.length>1?t('zvRtSavedN').replace('{0}',String(ok)):t('zvRtSaved'));
  if(back)_vmOpen(back);else closeConfirm();
  renderVolunteers();
}
async function _vrtRemove(sid,cid,back){
  if(!await askConfirm({title:t('zvRtRemoveQ'),confirmLabel:esc(t('zvRtRemove')),confirmClass:'btn-red',cancelLabel:t('zpNo')})){_vrtOpen(sid,cid,back);return;}
  const q=await _n6wCall('staff_volunteer_rate',{p_session:sid,p_customer:cid,p_rating:null});
  if(q.error||!q.data||q.data.ok!==true){_vrtSay('staff_volunteer_rate',q.error);_vrtOpen(sid,cid,back);return;}
  _vrtKeep(sid,cid,null);toast(t('zvRtRemoved'));
  if(back)_vmOpen(cid);else closeConfirm();
  renderVolunteers();
}
// A person's ratings in their window, newest opportunity first, with the opportunities they worked that are still waiting.
function _vrtPersonHtml(cid){
  const day=id=>String(_vmSess(id)?.session_date||id),W=_vm();
  const rated=(W.rates||[]).filter(r=>r.customer_id===cid),due=_vmShiftsOf(cid).filter(x=>_vrtOver(x)&&!_vrtOf(x.session_id,cid));
  const L=[...rated.map(r=>({sid:r.session_id,r})),...due.map(x=>({sid:x.session_id,r:null}))].sort((a,b)=>day(b.sid).localeCompare(day(a.sid)));
  if(!L.length)return`<div class="am-meta">${esc(t('zvRtNone'))}</div>`;
  return L.map(({sid,r})=>`<div class="vm-res-row vrt-p-row" data-sess="${esc(sid)}"><span class="vx-fb-who"><b>${esc(_vmSessLabel(sid))}</b> ${r?_vrtScore(+r.rating):`<span class="am-meta">${esc(t('zvRtNone'))}</span>`}${r&&r.comment?`<span class="vx-msg vm-block"><bdi>${esc(r.comment)}</bdi></span>`:''}</span>${r?`<span class="am-meta">${r.rated_by?esc(t('zvRtBy').replace('{0}',r.rated_by))+' · ':''}${esc(_bdgDay(r.updated_at||r.created_at))}</span>`:''}<button type="button" class="btn-sm ${r?'btn-secondary':'btn-primary'}" data-on-click="${_on("_vrtOpen",sid,cid,1)}">${esc(t(r?'zvRtEdit':'zvRt'))}</button></div>`).join('');
}
// ── Volunteers, the staff review of 2026-11-06 (part 2, migration 20261107131000) ──
// Each feature below waits quietly for its database change: a column a row does not carry reads as undefined, a function
// the database does not have yet answers PGRST202 (_rpcAbsent) and the older way is taken.
function _n6wAbsent(e){try{return _rpcAbsent(e);}catch(_){return false;}}
function _n6wSay(fn,e){
  const m=String(e&&e.message||'');
  const k=[[/VOL_CERT_EMPTY/,'zwCertEmpty'],[/BAD_DATE/,'zwCertBadDates'],[/BAD_TIMES/,'zvErrTimes'],[/VOL_NOT_VOLUNTEER/,'zvErrNotVol'],[/BAD_INPUT/,'zwBadInput'],[/FORBIDDEN/,'zvErrForbidden']].find(x=>x[0].test(m));
  toast(t(k?k[1]:'errConnection'),'error');
  try{_logError(fn+': '+m,'volunteers',true);}catch(_){}
}
async function _n6wCall(fn,args){let r;try{r=await sb.rpc(fn,args);}catch(e){r={error:e};}return r||{error:{message:'no answer'}};}
function _n6wDay(d){try{return _fmtD(new Date(Date.UTC(2026,0,4+Number(d))),{weekday:'short',timeZone:'UTC'});}catch(_){return String(d);}}
function _n6wDow(sid){const d=String(_vmSess(sid)?.session_date||sid||'').slice(0,10);const ms=Date.parse(d+'T12:00:00Z');return isFinite(ms)?new Date(ms).getUTCDay():-1;}
function _n6wVol(cid){return(_vm().rows||[]).find(v=>v.customer_id===cid)||null;}
// The number a volunteer's WhatsApp is on: the one they gave on the portal, else the account's.
// Read as every other WhatsApp link reads a number (_waDigits): a local 05..., 00966... or Arabic-Indic digits made a wa.me link that went nowhere.
function _n6wWaNum(cid){const v=_n6wVol(cid),c=_vmCust(cid);return _waDigits((v&&v.whatsapp)||c.whatsapp||c.phone||'');}
function _n6wWaUrl(cid,msg){const n=_n6wWaNum(cid);return n?`https://wa.me/${n}?text=${encodeURIComponent(msg)}`:'';}
function _n6wSessTime(sid){const s=_vmSess(sid);try{return String((parseSlots(s&&s.bike_slots)||{})._time||'');}catch(_){return'';}}

// ─ VL12 / VL13: what staff need to know on a shift row ─
function _n6wAge(bd,on){const b=String(bd||'').slice(0,10),d=String(on||'').slice(0,10);if(!/^\d{4}-\d\d-\d\d$/.test(b)||!/^\d{4}-\d\d-\d\d$/.test(d))return null;let a=+d.slice(0,4)-+b.slice(0,4);if(d.slice(5)<b.slice(5))a--;return a;}
function _n6wFirst(sid,cid){
  const W=_vm();
  if((W.hours||[]).some(h=>h.customer_id===cid&&!h.voided_at&&h.session_id!==sid))return false;
  return !(W.shifts||[]).some(x=>x.customer_id===cid&&x.session_id!==sid&&(x.clock_in||x.status==='done'));
}
function _n6wChips(sid,w,x,v){
  const day=String(_vmSess(sid)?.session_date||_ksaYmd(Date.now())).slice(0,10),c=_vmCust(x.customer_id),out=[];
  const no=k=>out.push(`<span class="vx-chip vx-c-no vd-n6w">${esc(t(k))}</span>`),yes=k=>out.push(`<span class="vx-chip vx-c-yes vd-n6w">${esc(t(k))}</span>`);
  if(['accepted','done','interested','reserve'].includes(x.status)){
    if(!v||!_vmAgreed(v))no('zvNoAgreement');
    if(v&&v.expires_on&&v.expires_on<day)no('zvExpired');
    if(w&&w.min_age){const a=_n6wAge(c.birth_date,day);if(a!=null&&a<w.min_age)no('zwUnderAge');}
    if(_n6wFirst(sid,x.customer_id))yes('zwFirstTime');
  }
  if(x.briefed_at&&w&&w.briefing)yes('zwBriefed');
  if(x.reminded_at||_n6wRemLocal(sid,x.customer_id))yes('zwReminded');
  // They said on the portal they are coming (volunteer_coming, 20261111140000): when, on hover.
  if(x.status==='accepted'&&!x.clock_in&&x.coming_at)out.push(`<span class="vx-chip vx-c-yes vd-n6w vx-coming" title="${esc(_vmWhen(x.coming_at))}">${esc(t('zvComing'))}</span>`);
  if(x.status==='accepted'&&!x.clock_in&&x.late_min)out.push(`<span class="vx-chip vx-c-no vd-n6w" title="${esc(_vmWhen(x.late_at))}">${esc(t('zvLateBy').replace('{0}',String(x.late_min)))}</span>`);
  // Their arrival was kept on the phone and came in later: when it came in, the time they tapped on hover. Edit times corrects it.
  if(x.clock_in&&x.kept_at)out.push(`<span class="vx-chip vd-n6w" title="${esc(_vmWhen(x.kept_in))}">${esc(t('zvKeptIn').replace('{0}',_ksaHm(x.kept_at)))}</span>`);
  if(_n6wPending(sid,x.customer_id))no('zwNotSent');
  return out.length?`<div class="vd-chips">${out.join('')}</div>`:'';
}

// ─ VL11: Message team, one by one on WhatsApp. Sent = volunteer_shifts.reminded_at, else kept on this device. ─
function _n6wRemLocal(sid,cid){return !!(S._n6wRem&&S._n6wRem.has(sid+'|'+cid));}
function _n6wTeam(sid){return _vdAll(sid).filter(x=>x.status==='accepted'&&!x.clock_out).sort((a,b)=>_vmName(a.customer_id).localeCompare(_vmName(b.customer_id)));}
function _n6wReminded(x){return !!(x.reminded_at||_n6wRemLocal(x.session_id,x.customer_id));}
function _n6wMsgText(sid,cid){
  const s=_vmSess(sid),w=_vdW(sid),tm=_n6wSessTime(sid);
  let m=t('zwRemindMsg').replace('{name}',_vmName(cid)).replace('{session}',s?_evName(s):'').replace('{date}',s?shortDate(s.session_date||s.id):'').replace('{time}',tm?' · '+tm:'').replace('{link}',VOL_PORTAL+'/#o/'+encodeURIComponent(sid));
  if(w&&w.briefing)m+='\n\n'+t('zwRemindBrief')+'\n'+w.briefing;
  return m;
}
function _n6wMsgOpen(sid){
  const L=_n6wTeam(sid),left=L.filter(x=>!_n6wReminded(x)&&_n6wWaNum(x.customer_id));
  _vmDlg(`${t('zwMsgTeam')} · ${_vmSessLabel(sid)}`,`<p class="am-meta">${esc(t('zwMsgHint'))}</p>
    <div class="ss-form-acts"><button type="button" class="btn-primary" id="n6w-next"${left.length?'':' disabled'} data-on-click="${_on("_n6wMsgNext",sid)}">${esc(t('zwMsgNext').replace('{0}',String(left.length)))}</button></div>
    <div class="vm-led">${L.map(x=>{const cid=x.customer_id,u=_n6wWaUrl(cid,_n6wMsgText(sid,cid)),done=_n6wReminded(x);
      return`<div class="vm-res-row" data-cust="${esc(cid)}"><span><b>${esc(_vmName(cid))}</b>${done?` <span class="vx-chip vx-c-yes">${esc(t('zwReminded'))}</span>`:''}</span>${u?`<a class="btn-sm btn-secondary" href="${esc(u)}" target="_blank" rel="noopener noreferrer" data-on-click="${_on("_n6wMsgSent",sid,cid)}">${esc(t(done?'zwSendAgain':'zwSend'))}</a>`:`<span class="am-meta">${esc(t('zwNoNumber'))}</span>`}</div>`;}).join('')||_emptyState(esc(t('zvNoTeam')))}</div>`,true);
}
// The next one not sent yet: opened from the tap itself, so the browser lets the new tab open.
function _n6wMsgNext(sid){
  const x=_n6wTeam(sid).find(y=>!_n6wReminded(y)&&_n6wWaNum(y.customer_id));if(!x)return;
  try{window.open(_n6wWaUrl(x.customer_id,_n6wMsgText(sid,x.customer_id)),'_blank','noopener');}catch(_){}
  _waLog(_n6wWaUrl(x.customer_id,''),{t:'zwMsgTeam',c:x.customer_id}); // the shared log's WhatsApp line (s10b)
  _n6wMsgSent(sid,x.customer_id);
}
async function _n6wMsgSent(sid,cid){
  (S._n6wRem||(S._n6wRem=new Set())).add(sid+'|'+cid);
  const x=_vdOne(sid,cid);
  if(x&&x.reminded_at!==undefined&&!S._n6wNoRem){
    const r=await _n6wCall('staff_volunteer_reminded',{p_session:sid,p_customers:[cid]});
    if(r.error){if(_n6wAbsent(r.error))S._n6wNoRem=true;else _n6wSay('staff_volunteer_reminded',r.error);}
    else x.reminded_at=new Date().toISOString();
  }
  if(document.querySelector('#confirm-modal .vm-dlg #n6w-next'))_n6wMsgOpen(sid);
  if(S.staffTab==='volunteers')renderVolunteers(true);
}

// ─ VL18: who is free that weekday, agreed, and not on the session yet: Invite sends the link on WhatsApp ─
function _n6wInviteList(sid){
  const W=_vm(),dow=_n6wDow(sid),day=String(_vmSess(sid)?.session_date||'').slice(0,10)||_ksaYmd(Date.now());
  const ok=(W.rows||[]).filter(v=>v.status==='active'&&_vmAgreed(v)&&!(v.expires_on&&v.expires_on<day)&&!_vdOne(sid,v.customer_id));
  const has=v=>Array.isArray(v.days)&&v.days.length;
  return{free:ok.filter(v=>has(v)&&v.days.map(Number).includes(dow)),unknown:ok.filter(v=>!has(v)),dow};
}
function _n6wInviteMsg(sid,cid){const s=_vmSess(sid);return t('zwInviteMsg').replace('{name}',_vmName(cid)).replace('{session}',s?_evName(s):'').replace('{date}',s?shortDate(s.session_date||s.id):'').replace('{link}',VOL_PORTAL+'/#o/'+encodeURIComponent(sid));}
function _n6wInviteOpen(sid){
  const L=_n6wInviteList(sid),sent=S._n6wInv||(S._n6wInv=new Set());
  const row=v=>{const cid=v.customer_id,u=_n6wWaUrl(cid,_n6wInviteMsg(sid,cid)),done=sent.has(sid+'|'+cid);
    return`<div class="vm-res-row" data-cust="${esc(cid)}"><span><b>${esc(_vmName(cid))}</b>${v.skills?`<span class="am-meta"> · <bdi>${esc(v.skills)}</bdi></span>`:''}${done?` <span class="vx-chip vx-c-yes">${esc(t('zwInvited'))}</span>`:''}</span>${u?`<a class="btn-sm btn-secondary" href="${esc(u)}" target="_blank" rel="noopener noreferrer" data-on-click="${_on("_n6wInvited",sid,cid)}">${esc(t('zwInvite'))}</a>`:`<span class="am-meta">${esc(t('zwNoNumber'))}</span>`}</div>`;};
  _vmDlg(`${t('zwInvite')} · ${_vmSessLabel(sid)}`,`<p class="am-meta">${esc(t('zwInviteHint').replace('{0}',L.dow>=0?_n6wDay(L.dow):''))}</p>
    <h3 class="vm-h">${esc(t('zwInviteFree'))} (${L.free.length})</h3><div class="vm-led">${L.free.map(row).join('')||`<div class="am-meta">${esc(t('zwInviteNone'))}</div>`}</div>
    ${L.unknown.length?`<h3 class="vm-h">${esc(t('zwInviteNoDays'))} (${L.unknown.length})</h3><div class="vm-led">${L.unknown.map(row).join('')}</div>`:''}`,true);
}
function _n6wInvited(sid,cid){(S._n6wInv||(S._n6wInv=new Set())).add(sid+'|'+cid);setTimeout(()=>{if(document.querySelector('#confirm-modal .vm-dlg'))_n6wInviteOpen(sid);},0);}

// ─ VL17 / VL18: the weekdays, skills and WhatsApp in the volunteer's dialog (the applications have their own page, _vaHtml) ─
function _n6wProfileHtml(v){
  if(!v||!('days' in v))return'';
  const d=new Set((v.days||[]).map(Number));
  return`<div class="vm-ticks"><span class="vm-ticks-h">${esc(t('zwDays'))}</span>${[0,1,2,3,4,5,6].map(i=>`<label class="vm-tick"><input type="checkbox" class="n6w-day" value="${i}"${d.has(i)?' checked':''}><span>${esc(_n6wDay(i))}</span></label>`).join('')}</div>
    <div class="vm-form"><label class="vm-full">${esc(t('zwSkills'))}<input id="n6w-skills" type="text" maxlength="300" value="${esc(v.skills||'')}"></label>
    <label>WhatsApp<input id="n6w-wa" type="tel" dir="ltr" maxlength="20" value="${esc(v.whatsapp||'')}"></label></div>
    <div class="ss-form-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_n6wProfileSave",v.customer_id)}">${esc(t('zwSaveAvail'))}</button></div>`;
}
async function _n6wProfileSave(cid){
  const days=[...document.querySelectorAll('#confirm-modal .n6w-day')].filter(i=>i.checked).map(i=>Number(i.value));
  // The number as the international one (+966... for a local 05...), the form every WhatsApp link needs; Arabic-Indic digits were stored as nothing.
  const wa=_staffPhoneE164(document.getElementById('n6w-wa')?.value||'');
  const r=await _n6wCall('staff_volunteer_profile_save',{p_customer:cid,p_days:days,p_skills:document.getElementById('n6w-skills')?.value||'',p_whatsapp:wa});
  if(r.error){if(_n6wAbsent(r.error))toast(t('zwNeedsDb'),'info');else _n6wSay('staff_volunteer_profile_save',r.error);return;}
  toast(t('zvSaved'));const v=_n6wVol(cid);if(v){v.days=days;v.skills=document.getElementById('n6w-skills')?.value||null;v.whatsapp=wa||null;}
  renderVolunteers();
}

// ─ VL15: a certificate for a period, with a serial and a code anyone can check on the portal ─
// Male / female / not said, for an account that has no gender on it (the owner, 2026-11-08: asked
// only when it is missing). What staff pick goes on that certificate, not on the account.
function _n6wCertGenderRow(id){
  if(_vmCust(id).gender)return'';
  return`<label>${esc(t('zwCertGender'))}<select id="n6w-cg">${_n6wGenderOpts('')}</select></label>`;
}
function _n6wGenderOpts(sel){
  return[['','zwGenderNone'],['male','zwGenderM'],['female','zwGenderF']]
    .map(([v,k])=>`<option value="${v}"${sel===v?' selected':''}>${esc(t(k))}</option>`).join('');
}
function _n6wCertGender(){return document.getElementById('n6w-cg')?.value||null;}
function _n6wCertOpen(id){
  const rows=(_vm().hours||[]).filter(h=>h.customer_id===id&&!h.voided_at).map(h=>String(h.worked_on||'')).filter(Boolean).sort(),today=_ksaYmd(Date.now());
  _vmDlg(`${t('zvCert')} · ${_vmName(id)}`,`<p class="am-meta">${esc(t('zwCertHint'))}</p><div class="vm-form">
    <label>${esc(t('zwCertSpan'))}<select id="n6w-cm" data-on-change="${_on("_n6wCertSpan")}">
      <option value="period">${esc(t('zwCertSpanPeriod'))}</option><option value="day">${esc(t('zwCertSpanDay'))}</option></select></label>
    <label id="n6w-cf-l">${esc(t('zvFrom'))}<input id="n6w-cf" type="date" value="${esc(rows[0]||today)}" max="${esc(today)}"></label>
    <label><span id="n6w-ct-t">${esc(t('zvTo'))}</span><input id="n6w-ct" type="date" value="${esc(today)}" max="${esc(today)}"></label>
    ${_n6wCertGenderRow(id)}</div>
    <div class="ss-form-acts"><button type="button" class="btn-primary" data-on-click="${_on("_n6wCertMake",id)}">${esc(t('zwCertMake'))}</button></div>
    <h3 class="vm-h">${esc(t('zwCertEvent'))}</h3><p class="am-meta">${esc(t('zwCertEventHint'))}</p>
    <div class="vm-led" id="n6w-cert-sess">${_n6wCertSessRows(id)}</div>
    <h3 class="vm-h">${esc(t('zwCertOwn'))}</h3><p class="am-meta">${esc(t('zwCertOwnHint'))}</p>
    <div class="ss-form-acts"><button type="button" class="btn-secondary" data-on-click="${_on("_n6wCertCustom",id)}">${esc(t('zwCertOwnBtn'))}</button></div>
    <h3 class="vm-h">${esc(t('zwCertIssued'))}</h3><div class="vm-led" id="n6w-certs"><div class="am-meta">…</div></div>`);
  _n6wCertList(id);
}
// The sessions this volunteer has hours on, newest first: one certificate each, on the design's
// own shape (one event, one day). A session they worked but nobody recorded hours for is not here;
// the server refuses it too, so the list and the refusal agree.
function _n6wCertSessRows(id){
  const by=new Map();
  for(const h of (_vm().hours||[])){
    if(h.customer_id!==id||h.voided_at||!h.session_id)continue;
    const cur=by.get(h.session_id)||{h:0,on:''};
    cur.h+=(+h.hours||0);
    if(!cur.on||String(h.worked_on||'')<cur.on)cur.on=String(h.worked_on||'');
    by.set(h.session_id,cur);
  }
  const rows=[...by.entries()].filter(([,v])=>v.h>0).sort((a,b)=>String(b[1].on).localeCompare(String(a[1].on)));
  return rows.map(([sid,v])=>`<div class="vm-res-row"><span>${esc(_vmSessLabel(sid))}<span class="am-meta"> · ${esc(_vmH(v.h))} ${esc(t('zvHoursUnit'))}</span></span><button type="button" class="btn-sm btn-primary" data-on-click="${_on("_n6wCertMakeSess",id,sid)}">${esc(t('zwCertMake'))}</button></div>`).join('')
    ||`<div class="am-meta">${esc(t('zvNoSessions'))}</div>`;
}
// One certificate per tap: a second tap while the first is on the wire made a second live certificate (bug hunt 2026-11-18).
function _n6wCertMakeSess(id,sid){return _busyRun('n6wCertS:'+id+':'+sid,()=>_n6wCertMakeSessGo(id,sid));}
async function _n6wCertMakeSessGo(id,sid){
  const sess=_vmSess(sid);
  const r=await _n6wCall('staff_volunteer_cert_issue_session',{p_customer:id,p_session:sid,p_initiative:sess?_evName(sess):null,p_gender:_n6wCertGender()});
  if(r.error){if(_n6wAbsent(r.error)){toast(t('zwNeedsDb'),'info');return;}_n6wSay('staff_volunteer_cert_issue_session',r.error);return;}
  _n6wCertPrint(r.data||{});_n6wCertList(id);
}
// One day or a stretch of them (the owner, 2026-11-08). One day is the same certificate with the
// two dates the same: the page then prints that day where it would print a period.
function _n6wCertDayOnly(){return (document.getElementById('n6w-cm')?.value||'period')==='day';}
function _n6wCertSpan(){
  const day=_n6wCertDayOnly(),fl=document.getElementById('n6w-cf-l'),tt=document.getElementById('n6w-ct-t');
  // display, not the hidden attribute: `.vm-form label` is the more specific rule and wins over it.
  if(fl)fl.style.display=day?'none':'';
  if(tt)tt.textContent=day?t('zwCertDayOne'):t('zvTo');
}
async function _n6wCertList(id){
  // kind/initiative/event_date arrived with 20261108220000: a database without it answers an error
  // for the whole select, so ask for them apart and fall back to the columns that were always there.
  let r=await _vmColsGet('_vmVcOld',[VM_VC_LIST,VM_VC_NEW],c=>sb.from('volunteer_certs').select(c).eq('customer_id',id).order('issued_at',{ascending:false}).limit(20));
  if(r&&r.error){try{r=await sb.from('volunteer_certs').select('id,serial,code,period_from,period_to,hours,issued_at,issued_by,revoked_at').eq('customer_id',id).order('issued_at',{ascending:false}).limit(20);}catch(e){r={error:e};}}
  const h=document.getElementById('n6w-certs');if(!h)return;
  const L=r&&!r.error&&Array.isArray(r.data)?r.data:[];
  h.innerHTML=_n6wCertRows(L,id);
  S._n6wCerts=L;
}
// A certificate staff wrote for somebody with no account belongs to nobody, so no person's dialog
// lists it. The form it was made from lists them instead, newest first, to print again or revoke.
const VM_VC_LIST='id,serial,code,kind,name,name_ar,gender,words,initiative,event_date,session_id,period_from,period_to,hours,issued_at,issued_by,revoked_at';
async function _n6wCertListNoAccount(){
  const r=await _vmColsGet('_vmVcOld',[VM_VC_LIST,VM_VC_NEW],c=>sb.from('volunteer_certs').select(c).is('customer_id',null).order('issued_at',{ascending:false}).limit(20));
  const h=document.getElementById('n6w-xcerts');if(!h)return;
  const L=r&&!r.error&&Array.isArray(r.data)?r.data:[];
  h.innerHTML=_n6wCertRows(L,'');
  S._n6wCerts=L;
}
// One row, for either list: the person's name is shown only where the list is not already theirs.
function _n6wCertRows(L,id){
  return L.map(c=>`<div class="vm-res-row${c.revoked_at?' vm-off':''}"><span><b dir="ltr">${esc(c.serial)}</b> · ${c.kind&&c.kind!=='period'?esc(c.initiative||_vmSessLabel(c.session_id)):`${esc(shortDate(c.period_from))} – ${esc(shortDate(c.period_to))}`}${c.name&&!id?` · <bdi>${esc(c.name)}</bdi>`:''} · ${esc(_vmH(c.hours))} ${esc(t('zvHoursUnit'))}<span class="am-meta"> · ${esc(_bdgDay(c.issued_at))}${c.issued_by?' · '+esc(c.issued_by):''}${c.revoked_at?' · '+esc(t('zwRevoked')):''}</span></span>${c.revoked_at?'':`<span class="vd-res-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_n6wCertPrintRow",id,c.id)}">${esc(t('repPrintNow'))}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_n6wCertRevoke",id,c.id)}">${esc(t('zwRevoke'))}</button></span>`}</div>`).join('')||`<div class="am-meta">${esc(t('zwCertNone'))}</div>`;
}
function _n6wCertMake(id){return _busyRun('n6wCert:'+id,()=>_n6wCertMakeGo(id));}
async function _n6wCertMakeGo(id){
  const to=document.getElementById('n6w-ct')?.value||'';
  const f=_n6wCertDayOnly()?to:(document.getElementById('n6w-cf')?.value||'');
  if(!f||!to||to<f){toast(t('zwCertBadDates'),'error');return;}
  const r=await _n6wCall('staff_volunteer_cert_issue',{p_customer:id,p_from:f,p_to:to,p_gender:_n6wCertGender()});
  if(r.error){if(_n6wAbsent(r.error)){closeConfirm();_vmCert(id);return;}_n6wSay('staff_volunteer_cert_issue',r.error);return;}
  _n6wCertPrint(r.data||{});_n6wCertList(id);
}
async function _n6wCertPrintRow(id,cid){
  const c=(S._n6wCerts||[]).find(x=>x.id===cid);if(!c)return;
  let r;try{r=await sb.rpc('volunteer_cert_check',{p_code:c.code});}catch(e){r={error:e};}
  // The check answers the row as it was issued, name in Arabic and all; the stand-in is for a
  // database that has no volunteer_cert_check yet, and reads what the desk holds.
  // A call the network lost prints nothing (full review 2026-12-22): the stand-in put the account's name, or none, and the
  // default wording under the certificate's real serial and code. Where it is used, the row's own name and words come first.
  if(r&&r.error&&!_n6wAbsent(r.error)){toast(t('errConnection'),'error');return;}
  const cust=_vmCust(id);
  const d=r&&!r.error&&r.data&&r.data.ok?r.data:{serial:c.serial,name:c.name||cust.name||'',name_ar:c.name_ar,gender:c.gender||cust.gender,words:c.words,
    kind:c.kind,initiative:c.initiative,event_date:c.event_date,from:c.period_from,to:c.period_to,hours:c.hours,sessions:[],issued_at:c.issued_at};
  // The public check answers the role and the partner only (20261111140000); the skills and the Arabic partner come off the row.
  _n6wCertPrint({...d,code:c.code,role:d.role||c.role||'',partner:d.partner||c.partner||'',partner_ar:d.partner_ar||c.partner_ar||'',skills:d.skills||c.skills||'',skills_ar:d.skills_ar||c.skills_ar||''});
}
// ── A certificate staff write themselves (the owner, 2026-11-08) ──────────────────────────────
// For anyone: the name is typed, and an account is optional - with one, the certificate shows up
// in that person's list like the others. The three lines are prefilled with the wording for the
// gender chosen and may each be rewritten; the titles, the signatory and the layout are the
// design's (certificate/SPEC.md).
function _n6wCertCustom(id){
  const c=id?_vmCust(id):null,g=(c&&c.gender)||'',w=_vcWords(g),today=_ksaYmd(Date.now());
  _vmDlg(t('zwCertOwnBtn'),`<p class="am-meta">${esc(t('zwCertOwnHint'))}</p><div class="vm-form">
    <label class="vm-full">${esc(t('zwCertWho'))}<input id="n6w-xn" type="text" maxlength="120" value="${esc(c?c.name||'':'')}" autocomplete="off"></label>
    <label class="vm-full">${esc(t('zwCertWhoAr'))}<input id="n6w-xa" type="text" maxlength="120" dir="rtl" lang="ar" value="" autocomplete="off"></label>
    <label>${esc(t('zwCertGender'))}<select id="n6w-xg" data-on-change="${_on("_n6wCertCustomWords")}">${_n6wGenderOpts(g)}</select></label>
    <label>${esc(t('zwCertOn'))}<input id="n6w-xd" type="date" value="${esc(today)}"></label>
    <label class="vm-full">${esc(t('zwCertFor'))}<input id="n6w-xi" type="text" maxlength="80" value="" autocomplete="off"></label>
    <label>${esc(t('zwCertHoursOpt'))}<input id="n6w-xh" type="text" data-num inputmode="decimal" min="0" max="9999" step="0.25" value=""></label>
    </div>
    <h3 class="vm-h">${esc(t('zwCertWords'))}</h3><p class="am-meta">${esc(t('zwCertWordsHint'))}</p><div class="vm-form">
    <label class="vm-full">${esc(t('zwCertLead'))}<input id="n6w-xl" type="text" maxlength="160" value="${esc(w.lead)}"></label>
    <label class="vm-full">${esc(t('zwCertRec'))}<input id="n6w-xr" type="text" maxlength="240" value="${esc(w.recognition)}"></label>
    <label class="vm-full">${esc(t('zwCertArLine'))}<input id="n6w-xt" type="text" maxlength="240" dir="rtl" lang="ar" value="${esc(w.arabic_line)}"></label>
    </div>
    <div class="ss-form-acts"><button type="button" class="btn-primary" data-on-click="${_on("_n6wCertCustomMake",id||'')}">${esc(t('zwCertMake'))}</button></div>
    ${id?'':`<h3 class="vm-h">${esc(t('zwCertNoAcct'))}</h3><div class="vm-led" id="n6w-xcerts"><div class="am-meta">…</div></div>`}`,true);
  setTimeout(()=>document.getElementById(id?'n6w-xi':'n6w-xn')?.focus(),40);
  if(!id)_n6wCertListNoAccount();
}
// Picking a gender refills the two lines that name one - unless staff have written their own, which
// is anything that is not one of the nine the app knows.
function _n6wCertCustomWords(){
  const g=document.getElementById('n6w-xg')?.value||'',w=_vcWords(g);
  const known=k=>['male','female',''].map(x=>VC_WORDS[x][k]);
  for(const[el,k]of[['n6w-xr','recognition'],['n6w-xt','arabic_line'],['n6w-xl','lead']]){
    const i=document.getElementById(el);
    if(i&&(!i.value.trim()||known(k).includes(i.value.trim())))i.value=w[k];
  }
}
function _n6wCertCustomMake(id){return _busyRun('n6wCertX:'+(id||''),()=>_n6wCertCustomMakeGo(id));}
async function _n6wCertCustomMakeGo(id){
  const g=x=>document.getElementById(x)?.value.trim()||'';
  const name=g('n6w-xn'),forWhat=g('n6w-xi');
  if(!name||!forWhat){toast(t('zwCertOwnNeeds'),'error');return;}
  const hours=Number(g('n6w-xh'));
  const r=await _n6wCall('staff_volunteer_cert_issue_custom',{p_name:name,p_initiative:forWhat,p_name_ar:g('n6w-xa')||null,
    p_gender:g('n6w-xg')||null,p_event_date:g('n6w-xd')||null,p_hours:hours>0?hours:null,
    p_lead:g('n6w-xl')||null,p_recognition:g('n6w-xr')||null,p_arabic_line:g('n6w-xt')||null,p_customer:id||null});
  if(r.error){if(_n6wAbsent(r.error)){toast(t('zwNeedsDb'),'info');return;}_n6wSay('staff_volunteer_cert_issue_custom',r.error);return;}
  _n6wCertPrint(r.data||{});
  if(id){closeConfirm();renderVolunteers();}
  else _n6wCertListNoAccount(); // the form stays open: the next one is usually the same shape
}
async function _n6wCertRevoke(id,cid){
  // The question takes the dialog's place: whatever the answer, the dialog comes back with what was typed in it.
  const kept=[...document.querySelectorAll('#confirm-modal :is(input,select,textarea)[id^="n6w-"]')].map(el=>[el.id,el.value]);
  const back=()=>{if(id)_n6wCertOpen(id);else _n6wCertCustom('');kept.forEach(([k,v])=>{const el=document.getElementById(k);if(el)el.value=v;});if(id)_n6wCertSpan();};
  if(!await askConfirm({title:t('zwRevoke'),body:esc(t('zwRevokeQ')),confirmLabel:t('zwRevoke'),confirmClass:'btn-red'})){back();return;}
  const r=await _n6wCall('staff_volunteer_cert_revoke',{p_id:cid});
  if(r.error){_n6wSay('staff_volunteer_cert_revoke',r.error);back();return;}
  // Hours > Rewards shows it taken back at once (as _vmRwRevoke), and the dialog the question replaced comes back with its list read again.
  const c=(_vm().certs||[]).find(x=>x.id===cid);if(c){c.revoked_at=new Date().toISOString();_vm().rev++;}
  toast(t('zvSaved'));renderVolunteers();
  back();
}
function _n6wCertDay(ymd,loc){try{return _fmtD(new Date(String(ymd).slice(0,10)+'T12:00:00+03:00'),{timeZone:'Asia/Riyadh',day:'numeric',month:'long',year:'numeric'},loc+'-u-ca-gregory-nu-latn');}catch(_){return String(ymd||'');}}
function _n6wCertPrint(c){
  // One template for every certificate (_vcPrint, certificate/README.md). The row carries what it
  // was issued with; a row read back from volunteer_certs before migration 20261108220000 has no
  // kind, and reads as a certificate for a period, which is what it is.
  _vcPrint({...c,kind:c.kind==='session'||c.kind==='custom'?c.kind:'period'});
}

// ─ VL16: many people in one call; null when the database has no such function yet (the caller goes one by one) ─
async function _n6wMany(fn,args){
  const r=await _n6wCall(fn,args);
  if(r.error){if(_n6wAbsent(r.error))return null;_n6wSay(fn,r.error);return{said:true,failed:(args.p_rows||args.p_customers||[]).map(()=>1)};}
  return{failed:Array.isArray(r.data&&r.data.failed)?r.data.failed:[],reached:r.data&&r.data.reached};
}

// ─ VL19: Opportunities shows each session's hours, no-shows and who still awaits hours ─
function _n6wSessNums(sid){
  const W=_vm(),given=(W.hours||[]).filter(h=>h.session_id===sid&&!h.voided_at).reduce((a,h)=>a+(+h.hours||0),0);
  const ns=(W.shifts||[]).filter(x=>x.session_id===sid&&x.status==='no_show').length,wait=_vdToGive(sid).length,out=[];
  if(given)out.push(_tnk('zwSessGiven',_vmH(given)).replace('{0}',_vmH(given)));
  if(ns)out.push(t('zwSessNoShow').replace('{0}',String(ns)));
  if(wait)out.push(t('zwSessAwait').replace('{0}',String(wait)));
  return out.map(x=>`<div class="am-meta">${esc(x)}</div>`).join('');
}
// Activity: changes only (not the searches and reads) unless Everything is picked; it opens on the current session.
const N6W_READS=['search','list','enter','scan','team'];
function _n6wLogKeep(l,f){return f.chg==='all'||!N6W_READS.includes(l.action);}
function _n6wLogInit(){
  const W=_vm(),f=W.lf;if(f.n6w)return;f.n6w=true;if(f.chg==null)f.chg='chg';
  const sid=_vdSid();if(!f.sess&&sid&&(W.log||[]).some(l=>l.session_id===sid))f.sess=sid;
}

// ─ ST14: a check-in or check-out that the network lost waits in the desk's outbox and is sent when it is back ─
function _n6wQKey(sid,cid){return'vol:'+sid+':'+cid;}
function _n6wPending(sid,cid){try{return(_DQ||[]).some(o=>o.kind==='vtimes'&&o.bid===_n6wQKey(sid,cid));}catch(_){return false;}}
function _n6wDqApply(){
  let L=[];try{L=(_DQ||[]).filter(o=>o.kind==='vtimes'&&o.st!=='attention');}catch(_){}
  L.forEach(o=>{const a=o.args||{},x=_vdOne(a.p_session,a.p_customer);if(x){x.clock_in=a.p_in||null;x.clock_out=a.p_out||null;}});
}
async function _n6wTimesQueue(sid,cid,a,b,okKey,quiet,award){ // quiet: many at once (_vdBulk) say it once; award: hours to give once it is sent
  // A check-out still waiting here was to give the hours, and its times are corrected: the hours of the new times (none
  // after an undo). _dqEnqueue takes them off the earlier one.
  if(b&&!(award>0)&&(_DQ||[]).some(o=>o.kind==='vtimes'&&o.bid===_n6wQKey(sid,cid)&&o.award>0))award=Number(_vrSuggest(_vdW(sid),{..._vdOne(sid,cid),clock_in:a,clock_out:b}))||0;
  const ok=await _dqEnqueue({kind:'vtimes',bid:_n6wQKey(sid,cid),sid,args:{p_session:sid,p_customer:cid,p_in:a,p_out:b},label:_vmName(cid),...(award>0?{award}:{})});
  if(!ok){if(!quiet)toast(t('errConnection'),'error');return false;}
  const x=_vdOne(sid,cid);if(x){x.clock_in=a;x.clock_out=b;}
  if(!quiet)toast(t('zwQueued'));
  return true;
}
function _n6wNetErr(e){try{return _isNetErr(e);}catch(_){return false;}}

// ─ ST15: the Shifts view and the roster's filters go with the account (state.volunteers) and into saved views;
// what this device kept before (mm_vd_prefs) is the start when the account has nothing yet ─
function _n6wPrefInit(){
  const W=_vm();if(S.vmf!==W.f)S.vmf=W.f;
  if(!S.vdv){
    S.vdv={...VD_DEF.cols,compact:VD_DEF.compact,auto:VD_DEF.auto,ask:VD_DEF.ask};
    _stLoad('volunteers');
    if(_pref('state.volunteers',null)==null){
      let p={};try{p=JSON.parse(localStorage.getItem(VD_PREF_KEY)||'{}')||{};}catch(_){}
      Object.keys(p.cols||{}).forEach(k=>{if(k in S.vdv)S.vdv[k]=!!p.cols[k];});['compact','auto','ask'].forEach(k=>{if(k in p)S.vdv[k]=!!p[k];});
    }
    S._vdp=null;
  }
}
