function _segClose(){if(S._seg&&S._seg.run)_segMsgEnd();S._seg=null;closeConfirm();} // a run closed part way is logged (app48-4)
function _segSet(k,v){const g=S._seg;if(!g||g.busy)return;_segTextSync();g[k]=v;g.sure=null;if(k==='kind')g.texts={};_segPaint();}
function _on_seg_bd(event,el){const g=S._seg;if(event.target===el&&!(g&&(g.busy||(g.run&&g.run.i<g.run.list.length))))_segClose();} // not mid-run (app48-4)
function _on_seg_note(event,el){if(S._seg)S._seg.note=el.value;}
function _on_seg_text(event,el){const g=S._seg;if(g)g.texts[_segEdLang()]=el.value;}
function _segTextSync(){const g=S._seg,ta=document.getElementById('seg-text');if(g&&ta&&!g.run)g.texts[_segEdLang()]=ta.value;}
// Each rider's own language (2026-10-09): the one their community or learn-to-ride application was sent in
// (customers have no language of their own on file), else the staff member's. The message is written once per
// language among the riders; a language not edited takes the template's text in it (Settings > Messages).
function _segLang(c){
  const id=String(c&&c.id||''),ok=l=>!!l&&LANGS_ST.some(x=>x.code===l);
  const a=(S._caApps||[]).find(x=>x&&String(x.customer_id||'')===id&&ok(x.lang))||(S._laApps||[]).find(x=>x&&String(x.customer_id||'')===id&&ok(x.lang));
  return a?a.lang:(ok(S.lang)?S.lang:'en');
}
function _segLangs(list){const m={};(list||[]).forEach(x=>{const l=_segLang(x.c);m[l]=(m[l]||0)+1;});return m;}
function _segEdLang(){const g=S._seg;return(g&&g.edLang)||S.lang||'en';}
function _segCusts(){const g=S._seg,ids=new Set(g?g.ids:[]);return(S.customers||[]).filter(c=>ids.has(String(c.id)));}
// Who a message reaches: a number to write to, and for marketing the ride-news consent.
function _segReach(){
  const g=S._seg,out={to:[],noNum:0,noConsent:0};
  _segCusts().forEach(c=>{const ph=_waDigits(_waNum(c));if(!ph){out.noNum++;return;}if(g.kind==='news'&&c.ride_news!==true){out.noConsent++;return;}out.to.push({c,ph});});
  return out;
}
function _segTplId(){return S._seg&&S._seg.kind==='news'?'seg_news':'seg_ops';}
function _segText(lang){const g=S._seg,id=_segTplId();lang=lang||_segEdLang();if(g.texts[lang]==null)g.texts[lang]=_bkFirst(_tplOver(id,lang)??(lang!=='ar'?_tplOver(id,'en'):null)??_tplDefault(id,lang));return g.texts[lang];}
function _segPaint(){
  const g=S._seg,m=document.getElementById('confirm-modal');if(!g||!m)return;
  const n=g.ids.length,tab=(k,l)=>`<button type="button" class="toggle-btn${g.tab===k?' active':''}" aria-pressed="${g.tab===k}" data-on-click="${_on("_segSet","tab",k)}"${g.busy?' disabled':''}>${esc(l)}</button>`;
  let body='';
  if(g.run){
    const R=g.run,cur=R.list[R.i];
    body=cur?`<div class="seg-prog" aria-live="polite"><div class="seg-pn">${esc(t('segMsgProg').replace('{0}',R.i+1).replace('{1}',R.list.length))}</div>
      <div class="seg-who"><bdi>${esc(cur.c.name||'')}</bdi> · <bdi dir="ltr">${_pii('phone',cur.c.phone||cur.ph,cur.c.id)}</bdi> · <span class="seg-lang">${esc(_langOf(cur.lang).label)}</span></div>${_n6qCtLine(cur.c.id)}
      <div class="seg-acts"><button type="button" class="btn-green" data-on-click="${_on("_segMsgOpen")}">${_artIcon('share',13)} ${t('segMsgOpen')}</button><button type="button" class="btn-secondary" data-on-click="${_on("_segMsgSkip")}">${t('segMsgSkip')}</button><button type="button" class="btn-secondary" data-on-click="${_on("_segMsgStop")}">${t('segMsgStop')}</button></div>
      <div class="am-meta">${esc(t('segMsgDone').replace('{0}',R.sent).replace('{1}',R.skipped))}</div></div>`
      :`<div class="seg-prog" aria-live="polite"><b>${esc(t('segMsgFinished'))}</b><div class="am-meta">${esc(t('segMsgDone').replace('{0}',R.sent).replace('{1}',R.skipped))}</div></div>`;
  }else if(g.tab==='tags'){
    body=`<label class="rpt-fld">${t('segTagLbl')}<select class="filter-select rpt-w100" aria-label="${esc(t('segTagLbl'))}" data-on-change="${_on("_segSet","tag",_P("value"))}">${_tagsShown().filter(tg=>isAdmin()||!_tgAdminOnly(tg)).map(tg=>`<option value="${esc(tg.id)}"${g.tag===tg.id?' selected':''}>${esc(tg.name)}</option>`).join('')}</select></label>
      ${(_segTgSync(g),_proCoTag(g.tag))?_proCoPick(_proCoTag(g.tag),g,'_segSet','_segCoType'):''}
      <div class="cmy-tg-toggles" role="group" aria-label="${esc(t('tagDurationLabel'))}"><button type="button" class="toggle-btn${g.tk!=='temp'?' active':''} cmy-f1" aria-pressed="${g.tk!=='temp'}" data-on-click="${_on("_segSet","tk","perm")}"${g.busy?' disabled':''}>${t('tagPermLabel')}</button><button type="button" class="toggle-btn${g.tk==='temp'?' active':''} cmy-f1" aria-pressed="${g.tk==='temp'}" data-on-click="${_on("_segSet","tk","temp")}"${g.busy?' disabled':''}>${t('tagTempLabel')}</button></div>
      ${g.tk==='temp'?`<label class="rpt-fld">${t('tagDurationLabel')}<select id="seg-td" class="filter-select rpt-w100" aria-label="${esc(t('tagDurationLabel'))}" data-on-change="${_on("_segSet","td",_P("value"))}">${Object.keys(TG_DAYS).map(d=>`<option value="${d}"${g.td===d?' selected':''}>${t('tagDur'+d)}</option>`).join('')}</select></label>`:''}
      <div class="seg-acts"><button type="button" class="btn-primary" data-on-click="${_on("_segTag",true)}"${g.busy||!g.tag?' disabled':''}>${esc(t('segTagAdd').replace('{0}',n))}</button><button type="button" class="btn-secondary" data-on-click="${_on("_segTag",false)}"${g.busy||!g.tag?' disabled':''}>${esc(t('segTagTake').replace('{0}',n))}</button></div>`;
  }else if(g.tab==='badge'){
    const give=_bdgOk()?_bdgSorted().filter(_bdgCanGive):[];
    body=!_bdgOk()?(S._bdgErr&&!S._bdgBusy?_loadErr(t('errConnection'),_on("_bdgLoad",true)):`<div class="am-meta">${t(S._bdgBusy?'loadingLabel':'bdgNoDb')}</div>`)
      :`<div class="bdg-grid">${give.map(b=>`<div class="bdg-pickw"><button type="button" class="bdg-pick${g.badge===b.id?' on':''}" aria-pressed="${g.badge===b.id}" title="${esc(_bdgDesc(b))}" data-on-click="${_on("_segSet","badge",b.id)}">${_bdgMedal(b.icon,_bdgCol(b))}<span>${esc(_bdgName(b))}</span></button></div>`).join('')}</div>
      <div class="form-group"><label for="seg-note">${t('bdgNoteLabel')} <span class="label-hint">(${t('optionalLabel')})</span></label><input id="seg-note" type="text" maxlength="140" value="${esc(g.note)}" data-on-input="${_on("_on_seg_note",_EV,_EL)}"></div>
      <div class="am-meta">${t('segBadgeRule')}</div>
      <div class="seg-acts"><button type="button" class="btn-primary" data-on-click="${_on("_segBadge")}"${g.busy||!g.badge?' disabled':''}>${esc(t('segBadgeGive').replace('{0}',n))}</button></div>`;
  }else if(g.tab==='export'){
    body=_segCanExport()?`<div class="am-meta">${t('segExportSub')}</div><div class="seg-acts"><button type="button" class="btn-primary" data-on-click="${_on("_segExport")}"${g.busy?' disabled':''}>${ICON_EXPORT} ${esc(t('segExportBtn').replace('{0}',n))}</button></div>`
      :`<div class="am-meta">${t('adminOnlyMsg')}</div>`;
  }else if(/^n6q/.test(g.tab)){
    body=_n6qSegBody(g);
  }else{
    const rc=_segReach(),lm=_segLangs(rc.to),lk=Object.keys(lm);
    if(lk.length&&!lk.includes(_segEdLang()))g.edLang=lk.includes(S.lang)?S.lang:lk[0];
    const el=_segEdLang();
    const langRow=lk.length>1||(lk.length===1&&lk[0]!==S.lang)?`<div class="seg-langs" role="group" aria-label="${esc(t('segMsgLangs'))}"><span class="am-meta">${t('segMsgLangs')}</span>${lk.map(l=>`<button type="button" class="toggle-btn${l===el?' active':''}" aria-pressed="${l===el}" data-on-click="${_on("_segSet","edLang",l)}">${esc(_langOf(l).label)} · ${lm[l]}</button>`).join('')}</div><div class="am-meta">${t('segMsgLangsHint')}</div>`:'';
    body=`<div class="seg-kind" role="group" aria-label="${esc(t('segMsgKind'))}">${[['ops','segMsgOps'],['news','segMsgNews']].map(([k,l])=>`<button type="button" class="toggle-btn${g.kind===k?' active':''}" aria-pressed="${g.kind===k}" data-on-click="${_on("_segSet","kind",k)}">${t(l)}</button>`).join('')}</div>
      <div class="am-meta">${t(g.kind==='news'?'segMsgNewsHint':'segMsgOpsHint')}</div>
      ${langRow}
      <div class="form-group"><label for="seg-text">${t('segMsgText')}${langRow?` <span class="label-hint">(${esc(_langOf(el).label)})</span>`:''}</label><textarea id="seg-text" rows="5" dir="${_isRtl(el)?'rtl':'ltr'}" lang="${esc(el)}" data-qr-lang="${esc(el)}" data-qr-keep="1" data-on-input="${_on(["_on_seg_text",_EV,_EL],["_qrIn",_EL])}" data-on-keydown="${_on('_qrKey',_EV)}">${esc(_segText(el))}</textarea></div>
      <div class="am-meta">${esc(t('segMsgReach').replace('{0}',rc.to.length).replace('{1}',rc.noConsent).replace('{2}',rc.noNum))}</div>
      <div class="seg-acts"><button type="button" class="btn-primary" data-on-click="${_on("_segMsgStart")}"${rc.to.length?'':' disabled'}>${esc(_tnk('segMsgStart',rc.to.length).replace('{0}',rc.to.length))}</button></div>`;
  }
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_seg_bd",_EV,_EL)}"><div class="confirm-box seg-dlg" role="dialog" aria-modal="true" aria-labelledby="seg-title">
    <div class="bdg-head"><div class="bdg-title" id="seg-title">${esc(_tnk('segTitle',n).replace('{0}',n))}</div><button type="button" class="bdg-x x-close" data-on-click="${_on("_segClose")}" aria-label="${esc(t('closeBtn'))}"${g.busy?' disabled':''}>&times;</button></div>
    ${g.run?'':`<div class="seg-tabs" role="group">${tab('tags',t('segTabTags'))}${tab('badge',t('segTabBadge'))}${tab('export',t('segTabExport'))}${tab('msg',t('segTabMsg'))}${_n6qSegTabs(tab)}</div>`}
    <div class="seg-body">${body}</div>
    ${g.sure&&!g.run?`<div class="seg-sure" role="status">${esc(g.sureTxt||'')} ${esc(t('segTapAgain'))}</div>`:''}
  </div></div>`;
}
// Add follows the one-account dialog (full review 2026-12-22, app69-2): a tag with a default length opens on Temporary
// with that length, and PIF / Banker ask for the company. Every row used to go in permanent, with no company.
function _segTgSync(g){if(g.tgFor===g.tag)return;const dd=_tgCfg(_tgById(g.tag)).dur,dk=dd&&TG_DAYS[dd]?dd:'';g.tgFor=g.tag;g.tk=dk?'temp':'perm';g.td=dk||'1w';g.co='';g.coOther='';}
function _segCoType(v){if(S._seg)S._seg.coOther=v;}
async function _segTag(add){
  const g=S._seg;if(!g||g.busy||!g.tag)return;
  const tid=g.tag,tg=(S.tags||[]).find(x=>x.id===tid);if(!tg||(!isAdmin()&&_tgAdminOnly(tg)))return; // an admin's tag is not offered to others (app69-5)
  const ids=g.ids,now=Date.now();
  _segTgSync(g);
  const win=add&&g.tk==='temp'?{starts_at:now,expires_at:now+(TG_DAYS[g.td]||7)*864e5}:{starts_at:null,expires_at:null};
  const cp=add?_proCoTag(tid):null,co=cp?_pifCoVal(g):'';
  if(cp&&co===null){toast(t(cp.ck+'CoNeed'),'error');return;}
  const holds=cid=>(S.customerTags||[]).some(ct=>ct.customer_id===cid&&ct.tag_id===tid&&!_tagLapsed(ct));
  const todo=add?ids.filter(cid=>!holds(cid)):ids.filter(cid=>(S.customerTags||[]).some(ct=>ct.customer_id===cid&&ct.tag_id===tid));
  if(!todo.length){toast(t('segNothing'),'info');return;}
  // Community or Petromin, never both (2026-10-12): an account holding the other one stops the whole grant.
  const rivals=add?todo.filter(cid=>_tagRivalHeld(cid,tid)):[];
  if(rivals.length){const ot=(S.tags||[]).find(x=>x.id===_tagRivalHeld(rivals[0],tid));toast(t(ot&&ot.id===TAG_VLAP||tid===TAG_VLAP?'tagOneOfTwoVlN':'tagOneOfTwoN').replace('{0}',rivals.length).replace('{1}',ot?ot.name:''),'error');return;}
  const k=(add?'t+'+(win.expires_at?g.td:'')+'|'+(co||'')+'|':'t-')+tid+':'+todo.length;if(g.sure!==k){g.sure=k;g.sureTxt=_tnk(add?'segTagAddQ':'segTagTakeQ',todo.length,1).replace('{0}',tg.name).replace('{1}',todo.length);_segPaint();return;} // a second tap, on the line that says what it does
  g.sure=null;
  g.busy=true;_segPaint();
  const vipWas=_houseTid(tid)?new Map(todo.map(cid=>[cid,_houseTier({id:cid})])):null;
  let failed=false,viaDb=false;
  // VIP for many at once goes through the on-the-house approval too (the staff review, 2026-10-28, S07-community2-01):
  // one PIN, one call; the server writes every row (or takes every one back).
  if(_isVipTid(tid)){
    const got=await _scYVipSet(todo,add,win.expires_at?win:null,tid);
    if(got===null){g.busy=false;_segPaint();return;}
    if(got!=='absent'){
      viaDb=true;
      if(add)_ctMerge(Array.isArray(got.rows)?got.rows:[]);
      else S.customerTags=(S.customerTags||[]).filter(ct=>!(ct.tag_id===tid&&todo.includes(ct.customer_id)));
    }
  }
  for(let i=0;i<todo.length&&!failed&&!viaDb;i+=200){
    const part=todo.slice(i,i+200);
    if(add){
      const lapsed=part.filter(cid=>(S.customerTags||[]).some(ct=>ct.customer_id===cid&&ct.tag_id===tid));
      if(lapsed.length&&await _wr(sb.from('customer_tags').delete().eq('tag_id',tid).in('customer_id',lapsed),'bulk tag')){failed=true;break;}
      // On the table's key (2026-11-10): one account given the tag elsewhere a moment ago, which this device has not
      // heard of, made a plain insert refuse the whole 200 as a duplicate, and every retry the same way.
      const rows=part.map(cid=>({customer_id:cid,tag_id:tid,added_by:(_opName()||'staff').slice(0,60),added_at:now,...win,...(cp?{note:co||null}:{})}));
      if(await _wr(sb.from('customer_tags').upsert(rows,{onConflict:'customer_id,tag_id'}),'bulk tag')){failed=true;break;}
      _ctMerge(rows);
      if(tid===TAG_BLACKLIST){const comm=part.filter(cid=>_hasTagNow(cid,TAG_COMMUNITY));
        if(comm.length&&!await _wr(sb.from('customer_tags').delete().eq('tag_id',TAG_COMMUNITY).in('customer_id',comm),'bulk tag'))S.customerTags=(S.customerTags||[]).filter(ct=>!(ct.tag_id===TAG_COMMUNITY&&comm.includes(ct.customer_id)));}
    }else{
      if(await _wr(sb.from('customer_tags').delete().eq('tag_id',tid).in('customer_id',part),'bulk tag')){failed=true;break;}
      S.customerTags=(S.customerTags||[]).filter(ct=>!(ct.tag_id===tid&&part.includes(ct.customer_id)));
    }
  }
  if(vipWas)for(const cid of todo)await _vipChanged(cid,vipWas.get(cid));
  g.busy=false;
  if(!failed){const msg=_lgw(()=>_tnk(add?'segTagAdded':'segTagTaken',todo.length,1).replace('{0}',tg.name).replace('{1}',todo.length));logAction(msg);toast(msg,'success');}
  _segPaint();renderCommunity();
}
async function _segBadge(){
  const g=S._seg;if(!g||g.busy||!g.badge)return;
  const b=_bdgById(g.badge);if(!_bdgCanGive(b))return; // Squad Captain and Fuel Stop: earned by paying, never given
  const has=new Set(_bdgAllHolders(b));
  const todo=g.ids.filter(cid=>!has.has(cid));
  if(!todo.length){toast(t('segNothing'),'info');return;}
  const k='b'+b.id+':'+todo.length;if(g.sure!==k){g.sure=k;g.sureTxt=_tnk('segBadgeQ',todo.length,1).replace('{0}',_bdgName(b)).replace('{1}',todo.length);_segPaint();return;}
  g.sure=null;
  g.busy=true;_segPaint();
  const at=new Date().toISOString(),by=(_opName()||'Staff').slice(0,60),note=String(g.note||'').trim().slice(0,140)||null;
  let done=0;
  for(let i=0;i<todo.length;i+=200){
    const rows=_bdgWithLower(todo.slice(i,i+200).map(cid=>({customer_id:cid,badge_id:b.id,note,awarded_by:by,awarded_at:at})));
    const r=await sb.from('customer_badges').upsert(rows,{onConflict:'customer_id,badge_id',ignoreDuplicates:true}).select('customer_id,badge_id');
    if(_writeErr(r,'give badge'))break;
    const went=_bdgWentIn(rows,r);_bdgMerge(went);done+=went.filter(x=>x.badge_id===b.id).length;
  }
  g.busy=false;g.badge=null;g.note='';
  if(done){const msg=_lgw(()=>_tnk('segBadgeGiven',done,1).replace('{0}',_bdgName(b)).replace('{1}',done));logAction(msg);toast(msg,'success');}
  _segPaint();renderCommunity();
}
async function _segExport(){
  const g=S._seg;if(!g||g.busy)return;
  if(!_segCanExport()){toast(t('adminOnlyMsg'),'error');return;}
  if(!await _pinApprove(t('segTabExport')))return;
  const tm=_tagsById();
  const rows=_segCusts().map(c=>[c.name||'',c.phone||'',c.email||'',c.gender||'',c.nationality?nationalityLabel(c.nationality):'',c.city||'',c.ride_news===true?t('repYes'):t('repNo'),
    _ctRowsFor(c.id).filter(ct=>tm[ct.tag_id]&&_tagActive(ct)).map(ct=>tm[ct.tag_id].name).join('; ')]);
  _downloadCsv(`accounts_selected_${todayStr()}.csv`,[[t('nameLabel'),t('repColPhone'),t('repColEmail'),t('genderLabel'),t('nationalityLabel'),t('cityLabel'),t('segColNews'),t('acrFilterTag')],...rows],t('segTabExport'),rows.length);
}
function _segMsgStart(){
  const g=S._seg;if(!g)return;const rc=_segReach();if(!rc.to.length)return;
  _segTextSync();
  const list=rc.to.map(x=>({...x,lang:_segLang(x.c)})),texts={};
  list.forEach(x=>{if(texts[x.lang]==null)texts[x.lang]=_segText(x.lang);});
  g.run={list,i:0,sent:0,skipped:0,texts};_segPaint();
}
function _segMsgOpen(){
  const g=S._seg,R=g&&g.run,cur=R&&R.list[R.i];if(!cur)return;
  const first=String(cur.c.name||'').trim().split(/\s+/)[0]||'';
  try{window.open('https://wa.me/'+cur.ph+'?text='+encodeURIComponent(_tplFill(R.texts[cur.lang]??'',{first_name:first})),'_blank','noopener');}catch(_){}
  _waLog('https://wa.me/'+cur.ph,{c:cur.c.id,t:(S._qrPick||{})['seg-text']||(g.kind==='news'?'seg_news':'seg_ops')}); // the shared log's WhatsApp line (s10b); a "/" pick names its message (ui30)
  _piiLog(cur.c.id,'',['whatsapp'],'whatsapp');
  R.sent++;R.i++;if(R.i>=R.list.length)_segMsgEnd();_segPaint();
}
function _segMsgSkip(){const R=S._seg&&S._seg.run;if(!R)return;R.skipped++;R.i++;if(R.i>=R.list.length)_segMsgEnd();_segPaint();}
function _segMsgStop(){const R=S._seg&&S._seg.run;if(!R)return;R.skipped+=R.list.length-R.i;R.i=R.list.length;_segMsgEnd();_segPaint();}
function _segMsgEnd(){const g=S._seg,R=g&&g.run;if(!R||R.logged)return;R.logged=true;logAction(_lgw(()=>_tnk('segMsgLog',R.sent,1).replace('{0}',t(g.kind==='news'?'segMsgNews':'segMsgOps')).replace('{1}',R.sent)));}
// The list's social accounts cell (2026-10-11, the owner: "why is it cluttered and some info is hidden"): the first
// handle (Instagram when there is one) as plain text, the other networks as small icons beside it, and the follower
// count under it as text in the average's colour - every network shows, nothing goes behind +N, no pills.
function _amSocCell(c){
  const v=c&&c.socials&&typeof c.socials==='object'?c.socials:null;
  const nets=v?SOCIAL_NETS.filter(([n])=>v[n]):[];
  if(!nets.length)return'<span class="am-none">—</span>';
  const [[n0,l0],...rest]=nets;
  const icons=rest.map(([net,lbl])=>`<a class="am-soc-ic" href="${_socUrl(net,v[net])}" target="_blank" rel="noopener noreferrer" title="${esc(t(lbl))}: ${net==='linkedin'?'':'@'}${esc(v[net])}" aria-label="${esc(t(lbl))} ${esc(v[net])}${t('opensNewTab')}">${_SOC_SVG[net]}</a>`).join('');
  const ig=_igChipHtml(c); // the count, or Followers to take one (the user, 2026-12-22: "return the instagram followers button that was under the usernames in people page")
  return`<div class="am-soc-top">${_socLinkHtml(n0,l0,v[n0])}${icons}</div>${ig?`<div class="am-soc-ig">${ig}</div>`:''}`;
}
