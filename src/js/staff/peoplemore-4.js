// ── People > Recognition > Company challenges (new features build F26, 2026-11-13) ────────────────────────────────
// A company's people ride towards one number. Staff make the challenge (the company, a join code, its first and last
// day, the minimum team size from which riders see the totals), see each one's totals and the riders who joined, and
// can take a rider out. All of it goes through functions (staff_company_challenges and its three writes, migration
// 20261114082600, People's right); a database without them says it is waiting for the update. The company's name is
// typed, with the corporate nights' companies (RIDER_COMPANIES) offered. In the peoplemore part.
function _cochs(){return S._cochsS||(S._cochsS={rows:null,busy:false,err:false,at:0,gone:false});}
function _cochsLink(code){return'__SITE_ORIGIN__/?company='+encodeURIComponent(code);}
async function _cochsLoad(force){
  const A=_cochs();
  if(!sb||A.busy||A.gone||(!force&&A.at&&Date.now()-A.at<(A.err?8000:60000)))return;
  A.busy=true;A.at=Date.now();
  let r;try{r=await _roFree(()=>sb.rpc('staff_company_challenges'));}catch(e){r={error:e};}
  A.busy=false;
  if(r&&!r.error&&Array.isArray(r.data)){A.rows=r.data;A.err=false;}
  else if(r&&r.error&&_rpcAbsent(r.error))A.gone=true;
  else A.err=true;
  if(S.staffTab==='community'&&S.communityTab==='companies')renderCommunity();
  if(S._cochsR!=null&&document.getElementById('cochs-r-t'))_cochsRiders(S._cochsR); // the riders' dialog still up: its list as it is now
}
function _cochsReload(){const A=_cochs();A.err=false;A.at=0;_cochsLoad(true);if(S.staffTab==='community')renderCommunity();}
function _commCompanies(){
  const A=_cochs();_cochsLoad();
  if(A.gone)return`<div class="mny-empty">${t('dbPending')}</div>`;
  if(!A.rows)return A.err&&!A.busy?_loadErr(esc(t('errConnection')),_on('_cochsReload')):_ldg();
  const ed=_editOk('community'),today=todayStr();
  const st=c=>t(today<c.starts_on?'ahUpcoming':today>c.ends_on?'cochsStEnded':'cochsStOn');
  const row=c=>`<div class="cw-row cochs-row" data-cochs="${esc(String(c.id))}"><div class="cw-row-m"><strong><bdi>${esc(c.company)}</bdi></strong>
      <span class="am-meta">${esc(st(c))} · <bdi>${esc(shortDate(c.starts_on))} – ${esc(shortDate(c.ends_on))}</bdi> · ${esc(t('cochsMin'))} <bdi>${c.min_team|0}</bdi></span>
      <span class="am-meta">${esc(t('cochsCode'))} <bdi dir="ltr">${esc(c.code)}</bdi> · <bdi dir="ltr">${esc(_cochsLink(c.code).replace(/^https?:\/\//,''))}</bdi></span>
      <span class="am-meta cochs-tot">${esc(t('cochsTeam'))} <bdi>${c.team|0}</bdi> · ${esc(t('cochsSessions'))} <bdi>${c.sessions|0}</bdi></span></div>
      <span class="rp-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_cochsCopy',c.code)}">${t('refCopy')}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_cochsRiders',c.id)}">${t('cochsRiders')}</button>${ed?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_cochsEdit',c.id)}">${t('editBtn')}</button>`:''}</span></div>`;
  return`${ed?`<div class="cochs-top"><button type="button" class="btn-sm btn-primary" id="cochs-new" data-on-click="${_on('_cochsEdit',null)}">${t('cochsNew')}</button></div>`:''}
    ${A.rows.length?`<div class="cw-rows" id="cochs-list">${A.rows.map(row).join('')}</div>`:`<div class="mny-empty">${t('cochsNone')}</div>`}`;
}
async function _cochsCopy(code){const u=_cochsLink(code);try{await navigator.clipboard.writeText(u);toast(t('refCopied'));}catch(e){toast(u,'info');}}
function _cochsAcct(id){S._cochsR=null;_mnyClose();openAccountHistory(id);}
// Who joined one challenge, with its totals. Names and numbers in full, as on every staff list.
function _cochsRiders(id){
  const c=(_cochs().rows||[]).find(x=>x.id===id);if(!c)return;
  S._cochsR=id;
  const ed=_editOk('community'),rs=c.riders||[];
  // a row per rider, as the list of challenges is: on a phone Remove sits under the rider's lines, with nothing to scroll sideways for
  const row=r=>`<div class="cw-row cochs-row" data-cochs-r="${esc(String(r.id))}"><div class="cw-row-m"><strong><button type="button" class="ca-link" data-on-click="${_on('_cochsAcct',r.id)}"><bdi>${esc(r.name||r.id)}</bdi></button></strong>
      <span class="am-meta"><bdi dir="ltr">${_piiTxt('phone',r.phone,r.id)||''}</bdi></span>
      <span class="am-meta">${esc(t('acrColJoined'))} <bdi>${esc(shortDate(_ksaYmd(r.joined_at)))}</bdi> · ${esc(t('cochsSessions'))} <bdi>${r.n|0}</bdi>${r.badge?` · ${esc(t('bdgCompanyChallenge'))}`:''}</span></div>
      ${ed?`<span class="rp-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_cochsRemove',c.id,r.id)}">${t('removeBtn')}</button></span>`:''}</div>`;
  _mnyOpen(_mnyFrame('cochs-r-t',`${esc(t('cochsRiders'))} · <bdi>${esc(c.company)}</bdi>`,
    `<div class="dash-kpis rp-kpis">${_pplKpi(c.team|0,t('cochsTeam'))}${_pplKpi(c.sessions|0,t('cochsSessions'))}${_pplKpi(rs.filter(r=>r.badge).length,t('cochsBadges'))}</div>
     ${rs.length?`<div class="cw-rows" id="cochs-r-list">${rs.map(row).join('')}</div>`:`<div class="mny-empty">${t('cochsNoRiders')}</div>`}`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_mnyClose')}">${t('closeBtn')}</button>`,true));
}
// The question is the app's own confirm, which sits under this part's dialogs: the list closes for it, and comes back
// with the rider gone once the write is done, or as it was when the question is cancelled (closeConfirm runs
// S._afterConfirm; went says the answer was yes).
function _cochsRemove(cid,rid){
  const c=(_cochs().rows||[]).find(x=>x.id===cid),r=c&&(c.riders||[]).find(x=>x.id===rid);if(!r||!_editOk('community'))return;
  S._cochsR=null;_mnyClose();let went=false;
  confirmDialog({title:t('cochsRemoveAsk').replace('{0}',r.name||rid),body:'',confirmLabel:t('removeBtn'),confirmClass:'btn-red',onConfirm:async()=>{
    went=true;
    if(_roNow()){_roRefusal();return;}
    if(await _wr(sb.rpc('staff_company_challenge_remove',{p_challenge:cid,p_customer:rid}),'company challenge remove'))return;
    logAction(_lgw(()=>`${t('removeBtn')}: ${r.name||rid} · ${t('cochsTab')} · ${c.company}`));
    haptic();await _cochsLoad(true);
    if(S.staffTab==='community'&&S.communityTab==='companies')_cochsRiders(cid);
  }});
  S._afterConfirm=()=>{if(!went&&S.staffTab==='community'&&S.communityTab==='companies')_cochsRiders(cid);};
}
// A code nobody can guess at a glance and nobody misreads: six of the letters and digits that do not look alike.
function _cochsNewCode(){const a='ABCDEFGHJKMNPQRSTUVWXYZ23456789',b=new Uint8Array(6);let s='';try{crypto.getRandomValues(b);}catch(_){}b.forEach((x,i)=>{s+=a[(x||Math.floor(Math.random()*251)+i)%a.length];});return s;}
function _cochsEdit(id){
  if(!_editOk('community'))return;
  const c=id==null?null:(_cochs().rows||[]).find(x=>x.id===id);if(id!=null&&!c)return;
  S._cochsD=c?{id:c.id,was:c.company,company:c.company,code:c.code,from:c.starts_on,to:c.ends_on,min:String(c.min_team),err:'',busy:false}
    :{id:null,company:'',code:_cochsNewCode(),from:todayStr(),to:'',min:'10',err:'',busy:false};
  _cochsDraw();
}
function _cochsIn(k,v){const d=S._cochsD;if(d)d[k]=String(v==null?'':v);}
function _cochsDraw(){
  const d=S._cochsD;if(!d)return;
  const inp=(k,label,type,more)=>`<label class="mny-lbl" for="cochs-f-${k}">${esc(t(label))}</label><input id="cochs-f-${k}" class="mny-in" type="${type}" value="${esc(d[k])}"${more} data-on-input="${_on('_cochsIn',k,_P('value'))}">`;
  _mnyOpen(_mnyFrame('cochs-d-t',d.id==null?esc(t('cochsNew')):`${esc(t('editBtn'))} · <bdi>${esc(d.was)}</bdi>`,
    `${inp('company','ridersCompany','text',' maxlength="80" list="cochs-cos" autocomplete="off"')}<datalist id="cochs-cos">${RIDER_COMPANIES.map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist>
     ${inp('code','cochsCode','text',' maxlength="12" dir="ltr" autocapitalize="characters" autocomplete="off" spellcheck="false"')}
     ${inp('from','tagStartDate','date','')}${inp('to','tagEndDate','date','')}
     ${inp('min','cochsMin','number',' min="10" max="500" step="1" inputmode="numeric" dir="ltr"')}
     ${d.err?`<div class="mny-over" role="alert">${esc(d.err)}</div>`:''}`,
    `${d.id!=null?`<button type="button" class="btn-red cochs-del" data-on-click="${_on('_cochsDel')}">${t('deleteBtn')}</button>`:''}<button type="button" class="btn-secondary" data-on-click="${_on('_mnyClose')}">${t('cancelBtn')}</button><button type="button" class="btn-primary mny-go" id="cochs-save"${d.busy?' disabled':''} data-on-click="${_on('_cochsSave')}">${t('saveBtn')}</button>`),'#cochs-f-company');
}
async function _cochsSave(){
  const d=S._cochsD;if(!d||d.busy)return;
  if(_roNow()){_roRefusal();return;}
  const co=d.company.trim().replace(/\s+/g,' '),code=d.code.trim().toUpperCase(),min=Number(d.min),day=/^\d{4}-\d\d-\d\d$/;
  if(!co||co.length>80||!/^[A-Z0-9]{4,12}$/.test(code)||!day.test(d.from)||!day.test(d.to)||d.to<d.from||!Number.isInteger(min)||min<10||min>500){d.err=t('cochsErrFields');_cochsDraw();return;}
  d.busy=true;d.err='';_cochsDraw();
  let r;try{r=await sb.rpc('staff_company_challenge_save',{p_id:d.id,p_company:co,p_code:code,p_starts:d.from,p_ends:d.to,p_min:min});}catch(e){r={error:e};}
  d.busy=false;
  const up=S._cochsD===d&&!!document.getElementById('cochs-d-t'); // drawn again only while it is still the dialog on screen
  if(r&&!r.error&&r.data&&r.data.error==='gone'){toast(t('cochsErrGone'),'error');if(S._cochsD===d){S._cochsD=null;if(up)_mnyClose();}_cochsLoad(true);return;} // deleted on another device meanwhile (bug hunt 2026-11-18)
  if(r&&!r.error&&(!r.data||r.data.ok!==true)){d.err=t(r.data&&r.data.error==='taken'?'cochsErrTaken':'cochsErrFields');if(up)_cochsDraw();else toast(d.err,'error');return;}
  if(_writeErr(r,'company challenge save')){if(up)_cochsDraw();return;}
  logAction(_lgw(()=>`${t('cochsTab')}: ${co} · ${code} · ${d.from} – ${d.to}`));
  S._cochsD=null;if(up)_mnyClose();haptic();
  _cochsLoad(true);
}
function _cochsDel(){
  const d=S._cochsD;if(!d||d.id==null||!_editOk('community'))return;
  S._cochsD=null;_mnyClose();let went=false; // the question sits under this dialog, which closes for it
  confirmDialog({title:t('cochsDelAsk'),body:'',confirmLabel:t('deleteBtn'),confirmClass:'btn-red',onConfirm:async()=>{
    went=true;
    if(_roNow()){_roRefusal();return;}
    if(await _wr(sb.rpc('staff_company_challenge_delete',{p_id:d.id}),'company challenge delete'))return;
    logAction(_lgw(()=>`${t('deleteBtn')}: ${t('cochsTab')} · ${d.company}`));
    haptic();_cochsLoad(true);
  }});
  S._afterConfirm=()=>{if(!went&&S.staffTab==='community'&&S.communityTab==='companies'){S._cochsD=d;_cochsDraw();}}; // cancelled: the dialog is back, as it was typed
}
