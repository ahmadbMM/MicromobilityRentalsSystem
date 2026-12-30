function _igTileHtml(tot,sec){const ts=_igTiles(tot,sec);return ts.length?`<div class="totals">${ts.map(([n,l],i)=>`<div class="total-item${i?'':' dark'}"><span class="total-num">${esc(n)}</span><span class="total-lbl">${esc(l)}</span></div>`).join('')}</div>`:'';}
function _igCsvRows(tot,sec){
  if(!S.igRows||(!sec.ig&&!sec.igAvg))return[];
  const out=[[]];
  if(sec.ig)out.push([t('igTitle'),tot.sum,_igOfTxt(tot)]);
  if(sec.igAvg){const c=_igAvg();out.push([t('igSectAvg'),_igAvgOf(tot)??'',_tnk('igAvgOf',tot.counted).replace('{0}',String(tot.counted)),...(c?[t('igCommAvg').replace('{0}',String(Math.round(c.avg)))]:[])]);}
  return out;
}
function _igCellTxt(cid){const n=_igNum(cid);return n==null?'':_igFmt(n);}
// The customers a session's sheet carries: the roster's riders on a Saturday ride, else the report's rows.
function _repIgIds(sessId){
  const sess=_sessDisp(sessId);if(!sess)return [];
  return (_isApprovalRide(sess)?_rosterRiders(sess):_repRows(sessId)).map(e=>e.customerId);
}
function _repIgPaint(){const el=document.getElementById('rep-ig');if(el)el.innerHTML=_igLineHtml(_igTotal(_repIgIds(S.sfSession)));}
// One report per distance of Run for Her (the owner, 2026-10-05: "add the ability in report builder to
// print a report for each distance in separate"). km: 3 | 5, or 'none' for runners with no distance
// on record; null keeps every runner.
function _repKmArg(k){return k==null?null:String(k)==='none'?'none':_runKmOk(k)?Number(k):null;}
function _repKmRows(list,km){return km==null?list:list.filter(e=>km==='none'?!_runKmOk(e.runKm):Number(e.runKm)===km);}
function _repKmName(km){return km==='none'?t('runKmNone'):_runKmTxt(km);}
// The distances the builder offers a sheet for: 3 km and 5 km always, "No distance" only while a
// live runner has none (one booked before the distance was asked, or added without one).
function _repKmList(sessId){return[...(_isBu(_sessGet(sessId))?[BU_KM]:RUN_KMS),...(_repKmRows(getQueue().filter(e=>e.sessionId===sessId&&['waiting','active','done','noshow'].includes(e.status)),'none').length?['none']:[])];}
// The runners' emergency contacts for the run's report (the owner, 2026-10-06: "fix them", the contacts on
// paper for race day). The sync does not carry them (_runEmShow reads one when asked), so they are read
// in one go for the session's accounts when the column is ticked or the builder opens with it ticked,
// and kept for that session until the builder opens again. Personal data: the column starts off.
// The first contact only, never the second (customers.emergency2_*, 2026-10-07): this sheet goes to Sela and JYC,
// and a runner agrees to share one emergency contact.
function _repEmLoad(sessId){
  const ids=[...new Set(getQueue().filter(e=>e.sessionId===sessId&&e.customerId).map(e=>e.customerId))];
  const c={sess:sessId,map:new Map(),ok:false,err:false};
  c.p=(async()=>{
    if(ids.length&&sb){
      for(let i=0;i<ids.length;i+=150){ // in slices: a few hundred ids in one GET outgrow the gateway's URL limit
        let r;try{r=await sb.from('customers').select('id,emergency_name,emergency_phone,emergency_relation').in('id',ids.slice(i,i+150));}catch(e){r={error:e};}
        if(!r||r.error){c.err=true;return c;}
        (r.data||[]).forEach(x=>c.map.set(x.id,x));
      }
    }
    c.ok=true;return c;
  })();
  S._repEm=c;return c.p;
}
function _repEmReady(sessId){const c=S._repEm;return !!c&&c.sess===sessId&&c.ok;}
// The contacts a sheet needs before it is drawn: null when they are in hand (or not asked for), else a
// promise of the read, after which the caller draws it. A report opened after the wait may be kept from
// opening by the browser (it is no longer the tap's): the caller says so, and the next tap opens at once.
function _repEmWait(sess){
  const id=sess&&sess.id;
  if(!_isRun(sess)||!_repOpts().cols.em||_repEmReady(id))return null;
  const c=S._repEm;
  const q=!!S._rxPrev; // a preview says nothing
  return (c&&c.sess===id&&!c.err?c.p:_repEmLoad(id)).then(r=>{if(r.err&&!q)toast(t('errConnection'),'error');return r.ok;});
}
function _repEmText(e){
  const c=S._repEm,x=c&&e&&e.customerId?c.map.get(e.customerId):null;
  if(!x||!x.emergency_phone)return null;
  return{name:x.emergency_name||'',rel:EM_RELS.includes(x.emergency_relation)?t('emRel_'+x.emergency_relation):'',phone:x.emergency_phone};
}
// Each distance's count follows the builder's filters, and an empty one cannot be printed.
function _repKmPaint(){
  const box=document.getElementById('rep-km');if(!box)return;
  const rows=_repRows(S.sfSession);
  box.querySelectorAll('[data-rep-km]').forEach(r=>{
    const n=_repKmRows(rows,_repKmArg(r.getAttribute('data-rep-km'))).length;
    const c=r.querySelector('.rpt-km-n');if(c)c.textContent=`${t('repRunners')}: ${n}`;
    r.querySelectorAll('button').forEach(b=>{b.disabled=!n;});
  });
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_showPrintReportOptions_1(event,el){if(event.target===el)_closePrintOpts()}
function _on_showPrintReportOptions_2(event,el){_closePrintOpts();printSessionReport()}
function _on_showPrintReportOptions_3(event,el){_closePrintOpts();printDaySheet()}
function _on_showPrintReportOptions_4(event,el){_closePrintOpts();exportSessionExcel()}
function _on_showPrintReportOptions_5(event,el){_closePrintOpts();printBreakfastReport()}
function _on_showPrintReportOptions_6(event,el){_closePrintOpts();printShirtReport()}
function showPrintReportOptions(){
  const m=document.getElementById('print-opts-modal');
  const o=_repPtnSync(S.sfSession);
  const chk=(on)=>on?_artIcon('boxOn',15):_artIcon('boxOff',15);
  const row=(kind,k,label)=>`<button type="button" data-rep="${kind}:${k}" aria-pressed="${o[kind][k]?'true':'false'}" data-on-click="${_on("_repToggle",kind,k)}" class="rpt-row">${chk(o[kind][k])}<span>${esc(label)}</span></button>`;
  const _types=CAT_RIDE_TYPES; // every bike type a rider can be on, the one list the catalogue keeps (Kids was missing, 2026-10-05)
  const sel=(id,val,opts,onchg,lbl)=>{const on=_selOnce(val);return `<select class="filter-select rpt-w100" aria-label="${esc(lbl||id)}" data-on-change="${_on(...onchg)}">${opts.map(op=>`<option value="${esc(op[0])}"${on(op[0])?' selected':''}>${esc(op[1])}</option>`).join('')}</select>`;};
  const _sess=_sessDisp(S.sfSession);
  const _run=_isRun(_sess);
  // Run for Her: a line per distance, each printing (or exporting) that distance's runners alone. The
  // dialog stays open behind the report, so the next distance is one tap away.
  const kmRow=k=>`<div class="rpt-km-row" data-rep-km="${k}">
          <span class="run-km-chip${k==='none'?'':' rk-'+k}">${esc(_repKmName(k))}</span>
          <span class="rpt-km-n"></span>
          <span class="rpt-km-acts">
            <button type="button" class="btn-sm btn-muted" data-on-click="${_on("printSessionReport",k)}">${ICON_PRINT} ${t('repPrintNow')}</button>
            <button type="button" class="btn-sm btn-muted" data-on-click="${_on("exportSessionExcel",k)}">${ICON_EXPORT} CSV</button>
          </span></div>`;
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_showPrintReportOptions_1",_EV,_EL)}">
    <div class="modal-box rpt-w520" role="dialog" aria-modal="true" aria-labelledby="dlgt-expTitle">
      <div class="modal-title" id="dlgt-expTitle">${t('expTitle')}</div>
      ${_rbBar('session',{get:()=>_repOpts(),set:o=>{const d=_repDefaults();S._repOpts={...d,...o,cols:{...d.cols,...(o.cols||{})},sections:{...d.sections,...(o.sections||{})}};_repSave();showPrintReportOptions();},print:()=>printSessionReport(),reopen:()=>showPrintReportOptions()})}
      <div class="rpt-sub">${t('expChoose')}</div>

      <div class="rpt-lbl4">${t('repOptCols')}</div>
      <div class="rpt-grid2">
        ${_REP_COLS.filter(c=>_repColFits(_sess,c.k)).map(c=>row('cols',c.k,t(c.key))).join('')}
      </div>

      <div class="rpt-lbl4">${t('repOptSections')}</div>
      <div class="rpt-grid2">
        ${_REP_SECTIONS.map(c=>row('sections',c.k,t(c.key))).join('')}
      </div>

      <div class="rpt-lbl6">${t('repOptFilters')}</div>
      <div class="rpt-grid2f">
        <label class="rpt-fld">${t('filterStatus')}
          ${sel('rep-f-status',o.fStatus,[['all',t('filterAll')],...['waiting','active','done','noshow'].map(x=>[x,t(STATUS_KEY[x])])],['_repSetFilter','fStatus',_P('value')],t('filterStatus'))}</label>
        ${_repColFits(_sess,'bike')?`<label class="rpt-fld">${t('bikeTypeLabel')}
          ${sel('rep-f-type',o.fType,[['all',t('filterAll')],..._types.map(x=>[x,typeLabel(x)])],['_repSetFilter','fType',_P('value')],t('bikeTypeLabel'))}</label>`:''}
      </div>
      ${_fAdv('rep',`
        ${_isBlood(_sess)?`<label class="rpt-fld">${t('bldColRole')}
          ${sel('rep-f-role',o.fRole||'all',[['all',t('filterAll')],['donor',t('bldRoleDonor')],['visitor',t('bldColVisitor')]],['_repSetFilter','fRole',_P('value')],t('bldColRole'))}</label>
        <label class="rpt-fld">${t('bldColDonated')}
          ${sel('rep-f-don',o.fDon||'all',[['all',t('filterAll')],['yes',t('repYes')],['no',t('repNo')]],['_repSetFilter','fDon',_P('value')],t('bldColDonated'))}</label>
        <label class="rpt-fld">${t('btTitle')}
          ${sel('rep-f-bt',o.fBt||'all',[['all',t('filterAll')],..._btFilterOpts(),['unknown',t('bldBtNotKnown')],['unset',t('acrGenderUnset')]],['_repSetFilter','fBt',_P('value')],t('btTitle'))}</label>`:`<label class="rpt-fld">${t('filterPay')}
          ${sel('rep-f-pay',o.fPay,[['all',t('filterAll')],['paid',t('filterPaid')],['pending',t('pendingLabel')]],['_repSetFilter','fPay',_P('value')],t('filterPay'))}</label>`}
        <label class="rpt-fld">${t('colMember')}
          ${sel('rep-f-member',o.fMember,[['all',t('filterAll')],['member',t('memberYes')],['nonmember',t('memberNo')]],['_repSetFilter','fMember',_P('value')],t('colMember'))}</label>
`,'rpt-grid2f',_fS(o,_isBlood(_sess)?'fRole fDon fBt':'fPay fMember'))}
      <div id="rep-ig" class="rpt-count" role="status"></div>
      ${_run?`
      <div class="rpt-lbl2">${t('repKmEach')}</div>
      <div class="rpt-hint">${t('repKmEachHint')}</div>
      <div class="rpt-km" id="rep-km">
        ${_repKmList(S.sfSession).map(kmRow).join('')}
      </div>
      <div class="rpt-lbl2">${t('selaRepBtn')}</div>
      <div class="rpt-hint">${t('selaRepHint')}</div>
      <div class="rpt-km"><div class="rpt-sela-row">
        <span class="rpt-km-acts">
          <button type="button" class="btn-sm btn-muted" data-on-click="${_on("printSelaReport")}">${ICON_PRINT} ${t('repPrintNow')}</button>
          <button type="button" class="btn-sm btn-muted" data-on-click="${_on("exportSelaXlsx")}">${ICON_EXPORT} Excel</button>
        </span></div></div>`:''}
      ${(S.sfSession&&S.sfSession!=='all'&&(_qBySession().get(S.sfSession)||[]).some(e=>e.partner))?`
      <div class="rpt-lbl2">${esc(_prbTitle(S.sfSession))}</div>
      <div class="rpt-hint">${t('prbHint')}</div>
      <div class="rpt-km"><div class="rpt-sela-row">
        <span class="rpt-km-acts">
          <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_prbOpen",S.sfSession)}">${ICON_PRINT} ${t('vrbBtn')}</button>
        </span></div></div>`:''}
      ${(S.sfSession&&_isRace(_sessGet(S.sfSession)))?`
      <div class="rpt-lbl2">${t(_isArena(_sessGet(S.sfSession))?'vrbSetOrg':'vlKaminBtn')}</div>
      <div class="rpt-hint">${t(_isArena(_sessGet(S.sfSession))?'arOrgHint':'vlKaminHint')}</div>
      <div class="rpt-km"><div class="rpt-sela-row">
        <span class="rpt-km-acts">
          <button type="button" class="btn-sm btn-muted" data-on-click="${_on("printKaminReport",S.sfSession)}">${ICON_PRINT} ${t('repPrintNow')}</button>
          <button type="button" class="btn-sm btn-muted" data-on-click="${_on("exportKaminXlsx",S.sfSession)}">${ICON_EXPORT} Excel</button>
          <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_vrbOpen",S.sfSession)}">${t('vrbBtn')}</button>
        </span></div></div>`:''}

      <div class="rpt-acts">
        <button class="btn-primary rpt-w100" data-on-click="${_on("_on_showPrintReportOptions_2",_EV,_EL)}">${ICON_PRINT} ${t('expPdf')}</button>
        <button class="btn-secondary rpt-w100" data-on-click="${_on("_on_showPrintReportOptions_3",_EV,_EL)}">${ICON_PRINT} ${t('daySheetBtn')}</button>
        ${_bfRepOn()?`<button class="btn-secondary rpt-w100 rpt-bf" data-on-click="${_on("_on_showPrintReportOptions_5",_EV,_EL)}">${ICON_PRINT} ${t('bfRepBtn')}</button>`:''}
        ${_tszRepOn()?`<button class="btn-secondary rpt-w100 rpt-tsz" data-on-click="${_on("_on_showPrintReportOptions_6",_EV,_EL)}">${ICON_PRINT} ${t('tszRepBtn')}</button>`:''}
        <button class="btn-secondary rpt-w100" data-on-click="${_on("_on_showPrintReportOptions_4",_EV,_EL)}">${ICON_EXPORT} ${t('expExcel')}</button>
        <div class="rpt-pair">
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_repReset")}">${t('repOptReset')}</button>
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_closePrintOpts")}">${t('closeBtn')}</button>
        </div>
      </div>
    </div>
  </div>`;
  _repKmPaint();_repIgPaint();_igForReport(_repIgPaint);
  // re-read each time the builder opens (a runner may have changed theirs), but not again while one for this ride reads
  if(_run&&o.cols.em&&!(S._repEm&&S._repEm.sess===S.sfSession&&!S._repEm.ok&&!S._repEm.err))_repEmLoad(S.sfSession);
}
