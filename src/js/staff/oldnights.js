// ── Old nights still open, one page (the owner's pick 21, 2026-12-30; migration 20261231170300) ──
// Every night before today that still has bookings waiting or on a bike (the Dashboard's and the bell's own count), each with
// three buttons: They rode, They did not come, Called off. Nothing is settled without a tap and its confirm, one night at a
// time; a settled night stays on the page with what was said, by whom and when, and Put back. staff_night_settle writes a
// night in calls of a hundred under one decision id; closing the session is not touched. Before the migration is in, a row
// opens that night's Bookings and its Close out, as the Dashboard's line does.
function _ong(){return S._ong||(S._ong={miss:false,done:[],busy:'',err:{}});}
function _ongNights(){
  const td=todayStr(),adm=isAdmin();
  return(S.sessions||[]).filter(s=>s&&s.status!=='deleted'&&String(s.session_date||s.id).slice(0,10)<td&&(adm||!_apprSessIds.has(s.id))).map(s=>[s,_coRows(s.id)]).filter(x=>x[1].length)
    .sort((a,b)=>String(b[0].session_date||b[0].id).localeCompare(String(a[0].session_date||a[0].id)));
}
function _ongOpen(){
  if(!_deskTabOk('queue'))return;
  S._dkFrom=document.activeElement;S._ckRet=null;S._ongErr='';
  _dkSheet(t('ongTitle'),'<div id="ong-body" class="ong-body"></div>','');
  _ongDraw();_ongLoad();
}
async function _ongLoad(){
  let r;try{r=await sb.from('night_settles').select('id,session_id,how,rows,by_name,at').is('undone_at',null).order('at',{ascending:false}).limit(60);}catch(e){r={error:e};}
  const o=_ong();if(!r||r.error){if(_s10Miss(r&&r.error))o.miss=true;}else{o.miss=false;o.done=r.data||[];}
  _ongDraw();
}
function _ongLbl(how,s){return t(how==='rode'?(s&&_noCycle(s)?'ongCame':'ongRode'):how==='noshow'?'ongNo':'ongOff');}
function _ongDraw(){
  const b=document.getElementById('ong-body');if(!b)return;
  const o=_ong(),w=_editOk('queue'),fid=(document.activeElement||{}).id,open=_ongNights(),nm=s=>`${_coXDay(String(s.session_date||s.id).slice(0,10))} · ${_evName(s)}`;
  const btn=(s,how)=>`<button type="button" class="btn-sm btn-secondary" id="ong-${how}-${esc(s.id)}" aria-label="${esc(_ongLbl(how,s)+' · '+nm(s))}"${o.busy?' disabled':''} data-on-click="${_on('_ongAsk',s.id,how)}">${esc(_ongLbl(how,s))}</button>`;
  const li=([s,rows])=>`<li class="ong-li" data-sid="${esc(s.id)}"${o.busy===s.id?' aria-busy="true"':''}><b><bdi>${esc(nm(s))}</bdi></b><span class="ong-n">${esc(t('ckCoOpen').replace('{0}',rows.length))}</span>${o.err[s.id]?`<span class="ong-err" role="alert">${esc(o.err[s.id])}</span>`:''}${w?`<div class="ong-b">${o.miss?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on(['_dkClose'],['_coXGo',s.id])}">${esc(t('closeOutBtn'))}</button>`:btn(s,'rode')+btn(s,'noshow')+(S._piiMin?'':btn(s,'off'))}</div>`:''}</li>`;
  const dn=o.done.map(x=>[x,_sessGet(x.session_id)]).filter(x=>x[1]);
  b.innerHTML=(open.length?`<ul class="ong-list">${open.map(li).join('')}</ul>`:_emptyState(t('ongNone')))
    +(dn.length?`<h3 class="ck-h">${esc(t('ckDoneSr'))}</h3><ul class="ong-list">${dn.map(([x,s])=>`<li class="ong-li ong-done"><b><bdi>${esc(nm(s))}</bdi></b><span class="ong-n">${esc([`${_ongLbl(x.how,s)} (${(x.rows||[]).length})`,x.by_name,fmtStamp(x.at)].filter(Boolean).join(' · '))}</span>${o.err[x.id]?`<span class="ong-err" role="alert">${esc(o.err[x.id])}</span>`:''}${w?`<div class="ong-b"><button type="button" class="btn-sm btn-muted" id="ong-back-${esc(x.id)}" aria-label="${esc(t('webPutBack')+' · '+nm(s))}"${o.busy?' disabled':''} data-on-click="${_on('_ongBack',x.id)}">${esc(t('webPutBack'))}</button></div>`:''}</li>`).join('')}</ul>`:'');
  const n=fid&&document.getElementById(fid);if(n)try{n.focus();}catch(_){}
}
// What the answer does to the night, said before it is written.
function _ongAsk(sid,how){
  const s=_sessGet(sid),rows=_coRows(sid);if(!s||!rows.length||!_editOk('queue')||_ong().busy)return;
  const inn=rows.filter(e=>e.status==='active'||e.checkedInAt),on=rows.filter(e=>e.status==='active'&&getAssignedBikeIds(e).length),l=(k,n)=>n?`<div>${esc(t(k).replace('{0}',n))}</div>`:'';
  confirmDialog({title:`${_ongLbl(how,s)} · ${_coXDay(String(s.session_date||s.id).slice(0,10))}`,confirmLabel:_ongLbl(how,s),confirmClass:how==='off'?'btn-red':'btn-primary',
    body:`<div class="co-x-body"><b><bdi>${esc(_evName(s))}</bdi></b>${how==='rode'?l('ongRodeQ',rows.length):how==='noshow'?l('ongNoQ',rows.length-inn.length)+l('ongInQ',inn.length):l('ongOffQ',rows.length-on.length)+(on.length?`<div>${esc(t('ckOnBike').replace('{0}',on.length).replace('{1}',on.slice(0,6).map(_ckWho).join(', ')))}</div>`:'')}</div>`,
    onConfirm:()=>_ongSettle(sid,how)});
}
async function _ongSettle(sid,how){
  const o=_ong();if(o.busy)return;
  if(_isOffline()){toast(t('syncOfflineToast'),'warning');return;}
  const s=_sessGet(sid),rows=_coRows(sid),was=new Map(rows.map(e=>[e.id,e])),id=_opId(),ids=rows.map(e=>e.id),got=[],bad=[];
  o.busy=sid;delete o.err[sid];_ongDraw();
  try{
    for(let i=0;i<ids.length;i+=100){
      let r;try{r=await sb.rpc('staff_night_settle',{p_id:id,p_session_id:sid,p_how:how,p_ids:ids.slice(i,i+100)});}catch(e){r={error:e};}
      if(r&&r.error&&_rpcAbsent(r.error)){o.miss=true;break;}
      if(_writeErr(r,'old night'))break;
      got.push(...((r.data&&r.data.rows)||[]));bad.push(...((r.data&&r.data.failed)||[]));
    }
    // a no-show and a cancelled booking hand their add-ons back, as a single one does
    await _addonStockRows(got.filter(x=>x.to!=='done').map(x=>was.get(x.id)).filter(Boolean),1);
    if(got.length)logAction(_lgw(()=>`${t('ongTitle')} · ${_evName(s)} ${shortDate(s.session_date||sid)} · ${_ongLbl(how,s)} · ${got.length}`),{k:'checklist',e:'session',id:sid});
    if(bad.length)o.err[sid]=t('ongLeft').replace('{0}',bad.length);
    await loadDataLight();
  }finally{o.busy='';}
  renderStaffQueue();if(S.staffTab==='dashboard')renderDashboard();
  await _ongLoad();
}
async function _ongBack(id){
  const o=_ong(),x=o.done.find(y=>y.id===id);if(!x||o.busy||!_editOk('queue'))return;
  if(_isOffline()){toast(t('syncOfflineToast'),'warning');return;}
  o.busy=x.session_id;delete o.err[id];_ongDraw();
  try{
    let r;try{r=await sb.rpc('staff_night_put_back',{p_id:id});}catch(e){r={error:e};}
    if(_writeErr(r,'old night put back'))return;
    const d=r.data||{},ok=d.rows||[],bad=(d.failed||[]).length;
    await loadDataLight();
    await _addonStockRows(ok.filter(y=>y.to!=='done').map(y=>_qGet(y.id)).filter(Boolean),-1);
    const s=_sessGet(x.session_id)||{};logAction(_lgw(()=>`${t('ongTitle')} · ${_evName(s)} ${shortDate(s.session_date||x.session_id)} · ${t('webPutBack')} · ${ok.length}`),{k:'checklist',e:'session',id:x.session_id});
    if(bad)o.err[x.session_id]=t('ongLeft').replace('{0}',bad);
  }finally{o.busy='';_ongDraw();}
  renderStaffQueue();if(S.staffTab==='dashboard')renderDashboard();
  await _ongLoad();
}
