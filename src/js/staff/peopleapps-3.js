function _caCfgWrite(change){const p=_caCfgQ.then(()=>_caCfgPut(change));_caCfgQ=p.catch(()=>{});return p;}
// Written over the row as it was read (bug hunt 2026-11-18, as _bdMarkDo): the plain upsert let a second admin's write, made from
// the same read, replace the first one's rule or tag. A row that moved on meanwhile is read again and the change applied to it.
async function _caCfgPut(change){
  if(!isAdmin())return false;
  let next=null;
  for(let tries=0;tries<3&&next===null;tries++){
    let r;try{r=await sb.from('staff_options').select('items,updated_at').eq('key',CA_RULES_KEY).maybeSingle();}catch(e){r={error:e};}
    if(_writeErr(r,'options')){renderCommunity();return false;}
    const fresh=r.data?r.data.items:null;
    if(r.data)S.staffOptions={...(S.staffOptions||{}),[CA_RULES_KEY]:fresh};
    const n=change(_caCfg(fresh)),at=new Date().toISOString();
    let w;try{w=r.data?await sb.from('staff_options').update({items:n,updated_at:at}).eq('key',CA_RULES_KEY).eq('updated_at',r.data.updated_at).select('key')
      :await sb.from('staff_options').insert({key:CA_RULES_KEY,items:n,updated_at:at}).select('key');}catch(e){w={error:e};}
    if(w.error&&!r.data&&String(w.error.code)==='23505')continue; // another admin made the row first: read theirs
    if(_writeErr(w,'options')){renderCommunity();return false;}
    if(Array.isArray(w.data)&&w.data.length)next=n; // no row answered: it moved on since the read
  }
  if(next===null){toast(t('errConnection'),'error');renderCommunity();return false;} // moved on every time: said, never dropped quietly
  S.staffOptions={...(S.staffOptions||{}),[CA_RULES_KEY]:next};
  logAction(t('apRulesSaved'));toast(t('apRulesSaved'),'success');
  renderCommunity();return true;
}
// The tap's meaning (on or off, as this screen showed it) goes onto the fresh row: a tag another admin set meanwhile is not flipped back.
function _caDefTagToggle(tid){const on=!_caCfg().defaultTags.includes(tid);_caCfgWrite(c=>({...c,defaultTags:on?(c.defaultTags.includes(tid)?c.defaultTags:[...c.defaultTags,tid]):c.defaultTags.filter(x=>x!==tid)}));}
function _caRuleDel(id){_caCfgWrite(c=>({...c,rules:c.rules.filter(r=>r.id!==id)}));}
function _caRuleDraft(k,v){S._caRd={field:'age',op:'lt',value:'',action:'reject',tag:'',...(S._caRd||{}),[k]:v};if(k==='field'){S._caRd.op=v==='age'?'lt':'is';S._caRd.value='';}renderCommunity();}
function _caRdVal(v){S._caRd={field:'age',op:'lt',action:'reject',tag:'',...(S._caRd||{}),value:String(v||'')};} // kept as typed: a redraw of the row must not lose it
function _caRuleAdd(){
  const d={field:'age',op:'lt',value:'',action:'reject',tag:'',...(S._caRd||{})};
  const vi=document.getElementById('ca-rd-val');if(vi)d.value=String(vi.value||'').trim();
  if(!d.value||(d.field==='age'&&!(Number(d.value)>0))){toast(t('caRuleNeedValue'),'error');return;}
  if(d.action==='tag'&&!(S.tags||[]).some(tg=>tg.id===d.tag)){toast(t('caRuleNeedTag'),'error');return;}
  S._caRd=null;
  const rule={id:'r'+Date.now().toString(36),field:d.field,op:d.op,value:d.value,action:d.action,tag:d.action==='tag'?d.tag:''};
  _caCfgWrite(c=>({...c,rules:[...c.rules,rule]}));
}
function _apSetToggle(){S._apSet=!S._apSet;renderCommunity();}
function _apSetTab(k){S._apSetTab=k;renderCommunity();}
function _apSettings(){
  const tab=['rules','messages','form'].includes(S._apSetTab)?S._apSetTab:'rules';
  const tb=(k,l)=>`<button type="button" class="filter-pill${tab===k?' active':''}" aria-pressed="${tab===k?'true':'false'}" data-on-click="${_on("_apSetTab",k)}">${t(l)}</button>`;
  let body='';
  if(tab==='rules'){
    const c=_caCfg(),d={field:'age',op:'lt',value:'',action:'reject',tag:'',...(S._caRd||{})};
    const defChips=_tagsShown().filter(tg=>tg.id!==TAG_BLACKLIST).map(tg=>{const on=c.defaultTags.includes(tg.id);return`<button type="button" class="am-pick${on?' on':''}" aria-pressed="${on?'true':'false'}" data-on-click="${_on("_caDefTagToggle",tg.id)}" data-cssv="${_cssv({'--tc':_tagColor(tg)})}" title="${esc(tg.name)}">${on?_tk()+' ':'+ '}${_tagFace(tg)}</button>`;}).join('');
    const opSel=d.field==='age'?[['lt','caRuleUnder'],['gte','caRuleAtLeast']]:[['is','caRuleIs'],['contains','caRuleContains']];
    const sel=(opts)=>`<select id="ca-rd-val" class="filter-select" aria-label="${esc(t('caRuleValue'))}" data-on-change="${_on("_caRdVal",_P("value"))}">${opts.map(([v,l])=>`<option value="${esc(v)}"${d.value===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
    const valIn=d.field==='gender'?sel([['male',_caGender('male')],['female',_caGender('female')]])
      :d.field==='own_bike'?sel([['yes',t('caYes')],['no',t('caNo')]])
      :d.field==='bike_type'?sel(['Road','Hybrid','Mountain','Own'].map(x=>[x,typeLabel(x)]))
      :d.field==='heard_from'?sel(HEARD_OPTS.map(x=>[x,heardLabel(x)]))
      :d.field==='nationality'&&d.op!=='contains'?`<select id="ca-rd-val" class="filter-select" aria-label="${esc(t('caRuleValue'))}" data-on-change="${_on("_caRdVal",_P("value"))}"><option value="">${esc(t('selectNationalityOpt'))}</option>${nationalityOpts(d.value)}</select>` // "is": the stored country name, picked (a name typed in the desk's language never matched)
      :`<input id="ca-rd-val" class="search-input ca-rd-in" type="${d.field==='age'?'number':'text'}" ${d.field==='age'?'min="1" max="120"':'maxlength="60"'} value="${esc(d.value||'')}" aria-label="${esc(t('caRuleValue'))}" placeholder="${esc(t('caRuleValue'))}" data-on-input="${_on("_caRdVal",_P("value"))}">`;
    body=`<div class="ap-k">${t('apDefTags')}</div><div class="ap-sub">${t('apDefTagsSub')}</div><div class="ca-ap-tags">${defChips||`<span class="am-meta">${t('amNoTags')}</span>`}</div>
      <div class="ap-k">${t('apRules')}</div><div class="ap-sub">${t('apRulesSub')}</div>
      ${c.rules.map(r=>`<div class="ap-rule"><span>${esc(_caRuleText(r))}</span><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_caRuleDel",r.id)}">${t('deleteBtn')}</button></div>`).join('')||`<div class="am-meta ap-none">${t('apNoRules')}</div>`}
      <div class="ap-rule-new">
        <select class="filter-select" aria-label="${esc(t('caRuleField'))}" data-on-change="${_on("_caRuleDraft","field",_P("value"))}">${CA_RULE_FIELDS.map(([k,l])=>`<option value="${k}"${d.field===k?' selected':''}>${esc(t(l))}</option>`).join('')}</select>
        <select class="filter-select" aria-label="${esc(t('caRuleOp'))}" data-on-change="${_on("_caRuleDraft","op",_P("value"))}">${opSel.map(([k,l])=>`<option value="${k}"${d.op===k?' selected':''}>${esc(t(l))}</option>`).join('')}</select>
        ${valIn}
        <select class="filter-select" aria-label="${esc(t('caRuleThen'))}" data-on-change="${_on("_caRuleDraft","action",_P("value"))}"><option value="reject"${d.action==='reject'?' selected':''}>${esc(t('caRuleReject'))}</option><option value="tag"${d.action==='tag'?' selected':''}>${esc(t('caRuleAddTag'))}</option></select>
        ${d.action==='tag'?`<select class="filter-select" aria-label="${esc(t('amTagsTitle'))}" data-on-change="${_on("_caRuleDraft","tag",_P("value"))}"><option value="">—</option>${_tagsShown().filter(tg=>tg.id!==TAG_BLACKLIST).map(tg=>`<option value="${esc(tg.id)}"${d.tag===tg.id?' selected':''}>${esc(tg.name)}</option>`).join('')}</select>`:''}
        <button type="button" class="btn-sm btn-primary" data-on-click="${_on("_caRuleAdd")}">${t('caRuleAddBtn')}</button>
      </div>`;
  }else if(tab==='messages'){
    if(S._tpl===undefined&&!_tplP)_tplLoad().then(()=>{if(S._tpl!==undefined&&(_pplOn('applications')||_pplOn('learning')))renderCommunity();}); // a refused read repaints nothing: the repaint would ask again, without end
    body=`<div class="ap-sub">${t('apMsgSub')}</div>${TPL.filter(([g])=>g==='tplgCa'||g==='tplgLa').map(([g,list])=>`<div class="tpl-grp"><div class="ap-k">${t(g)}</div>${list.map(([id,lbl])=>{const own=_tplOwnAny(id);
      return`<button type="button" class="tpl-row" data-tpl="${id}" data-on-click="${_on('_tplOpen',id)}"><span>${t(lbl)}</span>${own?`<span class="tpl-own">${t('tplCustom')}</span>`:''}<span class="tpl-edit">${t('tplEdit')}</span></button>`;}).join('')}</div>`).join('')}`;
  }else body=_apFormSettings();
  return`<div class="form-section ap-set"><h2 class="form-title">${t('apCustomize')}</h2><div class="filter-row cmy-mb8">${tb('rules','apTabRules')}${tb('messages','apTabMessages')}${tb('form','apTabForm')}</div>${body}</div>`;
}
// Form questions (2026-10-07): which of the membership form's questions are asked, which must be answered, and
// their wording in each language. Kept in site_content 'community.form' ({q:{key:{on,req,label:{lang:text}}}}):
// admins write it, the website's form reads it as it opens, and customer_community_apply reads it to know what
// may be left empty (20261007220000). The account's own questions (name, email, mobile, password, gender,
// height) are always asked: the account needs them.
const CF_KEY='community.form'; // held in S._cfq (+_cfqBusy/_cfqErr): S._cf/_cfBusy are the account editor's, and sharing them showed every question at its default once an account had been edited, and could overwrite an open editor's state
const CF_QS=[['birth_date','caLblBorn',true],['nationality','caLblNat',true],['profession','caLblProf',true],['workplace','caLblWork',true],['own_bike','caLblOwnBike',true],['bike_type','caLblBike',true],['heard_from','heardLabel',true],['instagram','',false],['linkedin','',false]];
function _cfName(k){const d=CF_QS.find(x=>x[0]===k);return d&&d[1]?t(d[1]):k==='instagram'?'Instagram':k==='linkedin'?'LinkedIn':k;}
function _cfQ(k){
  const q=(((S._cfq||{}).q)||{})[k]||{},d=CF_QS.find(x=>x[0]===k)||[k,'',false];
  const on=q.on!==false;
  return{on,req:on&&(typeof q.req==='boolean'?q.req:d[2]),label:q.label&&typeof q.label==='object'&&!Array.isArray(q.label)?q.label:{}};
}
async function _cfLoad(){
  if(S._cfqBusy)return;S._cfqBusy=true;
  let r;try{r=await sb.from('site_content').select('value').eq('key',CF_KEY).maybeSingle();}catch(e){r={error:e};}
  S._cfqBusy=false;
  if(r&&!r.error){const v=r.data&&r.data.value;S._cfq=v&&typeof v==='object'&&!Array.isArray(v)?v:{};S._cfqErr=false;}else S._cfqErr=true;
  if(_pplOn('applications')||_pplOn('learning'))renderCommunity();
}
// Written against what the server holds now, so two admins changing different questions both land.
// A change made while a save runs waits its turn: it was dropped and its tick flipped back without a word (bug hunt 2026-10-28).
async function _cfSave(k,patch){
  if(!isAdmin())return;
  if(S._cfSaving){(S._cfNext=S._cfNext||[]).push([k,patch]);return;}
  S._cfSaving=true;
  try{
    // Written only over the row as it was read (its updated_at), else read and merged again (bug hunt 2026-12-09, as _caCfgPut):
    // two admins whose reads both came before either write lost the first one's change to the second's whole value.
    let v=null;
    for(let n=0;n<3&&v===null;n++){
      const cur=await sb.from('site_content').select('value,updated_at').eq('key',CF_KEY).maybeSingle();
      if(_writeErr(cur,'form questions'))return;
      const nv=cur.data&&cur.data.value&&typeof cur.data.value==='object'&&!Array.isArray(cur.data.value)?{...cur.data.value}:{};
      const q={...(nv.q&&typeof nv.q==='object'?nv.q:{})};
      const base=q[k]&&typeof q[k]==='object'?q[k]:{};
      if(patch&&'labelLang' in patch){ // one language's wording into the server's label, so another admin's other languages stay (bug hunt 2026-10-28)
        const L={...(base.label&&typeof base.label==='object'&&!Array.isArray(base.label)?base.label:{})};
        if(patch.labelText)L[patch.labelLang]=patch.labelText;else delete L[patch.labelLang];
        q[k]={...base,label:L};
      }else q[k]={...base,...patch};
      nv.q=q;
      const row={value:nv,updated_by:_opName()||null};
      let w;try{w=cur.data?await sb.from('site_content').update(row).eq('key',CF_KEY).eq('updated_at',cur.data.updated_at).select('key')
        :await sb.from('site_content').insert({key:CF_KEY,...row}).select('key');}catch(e){w={error:e};}
      if(w&&w.error&&!cur.data&&_errKind(w.error)==='dup')continue; // another admin made the row first: read theirs
      if(_writeErr(w,'form questions'))return;
      if(Array.isArray(w.data)&&w.data.length)v=nv; // no row answered: it moved on since the read
    }
    if(v===null){toast(t('errConnection'),'error');return;} // overtaken every time: said, never dropped quietly
    S._cfq=v;logAction(t('cfSaved')+': '+_cfName(k));toast(t('cfSaved'),'success');
  }finally{S._cfSaving=false;const nx=S._cfNext&&S._cfNext.shift();if(nx)_cfSave(nx[0],nx[1]);else renderCommunity();}
}
function _cfOn(k,on){_cfSave(k,{on:!!on});}
function _cfReq(k,on){_cfSave(k,{req:!!on});}
function _cfEdOpen(k){S._cfEd=S._cfEd&&S._cfEd.k===k?null:{k,lang:'en'};renderCommunity();}
function _cfEdLang(g){if(S._cfEd)S._cfEd.lang=g;renderCommunity();}
function _cfEdSave(){
  const E=S._cfEd;if(!E)return;
  const i=document.getElementById('cf-lbl'),v=String(i&&i.value||'').replace(/\s+/g,' ').trim().slice(0,140);
  _cfSave(E.k,{labelLang:E.lang,labelText:v});
}
function _apFormSettings(){
  if(S._cfq===undefined&&!S._cfqBusy&&!S._cfqErr)_cfLoad();
  if(S._cfq===undefined)return S._cfqErr?_loadErr(t('cfLoadErr'),_on("_cfRetry")):skeletonList();
  const E=S._cfEd;
  const rows=CF_QS.map(([k])=>{
    const q=_cfQ(k),own=Object.keys(q.label).length;
    const ed=E&&E.k===k?`<div class="cf-ed">
        <select class="filter-select" aria-label="${esc(t('caMsgLang'))}" data-on-change="${_on("_cfEdLang",_P("value"))}">${LANGS_ST.map(l=>`<option value="${l.code}" lang="${l.code}"${l.code===E.lang?' selected':''}>${esc(l.label)}${q.label[l.code]?' ✓':''}</option>`).join('')}</select>
        <input id="cf-lbl" class="search-input cf-lbl" type="text" maxlength="140" dir="${_isRtl(E.lang)?'rtl':'ltr'}" value="${esc(q.label[E.lang]||'')}" placeholder="${esc(t('cfLblPh'))}" aria-label="${esc(t('cfWording'))}">
        <button type="button" class="btn-sm btn-primary" data-on-click="${_on("_cfEdSave")}">${t('saveBtn')}</button>
      </div>`:'';
    return`<div class="cf-row" data-cf="${k}">
      <span class="cf-name">${esc(_cfName(k))}${own?` <span class="tpl-own">${t('tplCustom')}</span>`:''}</span>
      <label class="ca-fld"><input type="checkbox"${q.on?' checked':''} data-on-change="${_on("_cfOn",k,_P("checked"))}">${t('cfAsked')}</label>
      <label class="ca-fld"><input type="checkbox"${q.req?' checked':''}${q.on?'':' disabled'} data-on-change="${_on("_cfReq",k,_P("checked"))}">${t('cfRequired')}</label>
      <button type="button" class="btn-sm btn-secondary" aria-expanded="${E&&E.k===k?'true':'false'}" data-on-click="${_on("_cfEdOpen",k)}">${t('cfWording')}</button>
    </div>${ed}`;
  }).join('');
  return`<div class="ap-sub">${t('cfSub')}</div>${rows}`;
}
function _cfRetry(){S._cfqErr=false;_cfLoad();}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__commApplications_1(event,el){S._caErr=false;_caLoad()}
function _on__commApplications_2(event,el,a0){S._caFilter=a0;renderCommunity()}
function _commApplications(){
  if(!S._caApps){
    if(S._caErr&&!S._caBusy)return _loadErr(t('caLoadErr'),_on("_on__commApplications_1",_EV,_EL),{btnCls:'ca-retry'});
    _caLoad();return skeletonList();
  }
  _scEnsure();
  if(!S._caBusy&&Date.now()-(S._caAt||0)>_apEvery())_caLoad(); // a minute old (five with the live channel): read what changed, the list stays meanwhile
  _loadPhoneRules();
  const f=S._caFilter||'pending';
  const pill=(k,label)=>`<button type="button" class="filter-pill${f===k?' active':''}" aria-pressed="${(f===k)?'true':'false'}" data-ca-filter="${k}" data-on-click="${_on("_on__commApplications_2",_EV,_EL,k)}">${label}${_cnt(_appN('ca',k))}</button>`;
  return`<div class="form-section cmy-mt0">
    <h2 class="form-title">${t('caTitle')}</h2>
    <div class="filter-row cmy-mb8">${_appSrch('ca')}${Object.keys(CA_STATUS).map(k=>pill(k,t(CA_STATUS[k].k))).join('')}${pill('hidden',t('apHidden'))}
    ${_apPanel('ca')}${_caPageMenu()}
    </div>
    ${S._apSet&&isAdmin()?_apSettings():''}
    ${f==='invited'?_caInvSubs():''}${_caToolbar(f)}
    <div class="ca-list" id="ca-list">${_appList('ca')}</div>
  </div>`;
}
// A search in both Applications lists (the owner, 2026-09-30: "add a search button for the
// applications sections"): a name, an email, a phone in any format, a company, a profession, an
// Instagram or LinkedIn handle, and a learn-to-ride sign-up's learners. It narrows the list the
// status pill picks, and each pill counts its matches, so one found under another status shows.
function _appHit(a,q){
  q=String(q||'').trim();if(!q)return true;
  const ql=q.toLowerCase(),h=ql.replace(/^@/,'');
  return[a.name,a.email,a.workplace,a.profession,a.learner_name,...(Array.isArray(a.learners)?a.learners.map(l=>l&&l.name):[])].some(v=>_sxHit(v,ql))
    ||[a.instagram,a.linkedin].some(v=>String(v||'').toLowerCase().includes(h))||_phoneHit(a.phone,q);
}
