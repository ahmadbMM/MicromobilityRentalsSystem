const TSM_PUBLIC='https://micromobility.sa/testimonials';
function _tsmV(){return S._tsmV||(S._tsmV={f:'pending',q:'',about:'',src:'',stars:'',ph:'',feat:'',sort:'new',n:40});}
async function _tsmLoad(force){
  // a forced read (after a write) while an older read is out waits for it, then reads again (bug hunt 2026-12-09)
  if(force&&S._tsmBusy&&S._tsmP){await S._tsmP;return _tsmLoad(true);}
  if(!sb||S._tsmBusy||(!force&&S._tsmAt&&Date.now()-S._tsmAt<6e4))return;
  S._tsmBusy=true;S._tsmAt=Date.now();
  S._tsmP=(async()=>{try{return await sb.rpc('staff_testimonials',{p_status:null});}catch(e){return{error:e};}})();
  const r=await S._tsmP;
  S._tsmBusy=false;S._tsmP=null;
  const was=S._tsmSig;
  if(r&&!r.error&&r.data&&Array.isArray(r.data.items)){S._tsm=r.data;S._tsmErr=false;S._tsmGone=false;S._tsmN=Math.max(0,Math.floor(Number((r.data.counts||{}).pending))||0);S._tsmCAt=Date.now();}
  else if(r&&r.error&&_rpcAbsent(r.error))S._tsmGone=true;
  else S._tsmErr=true;
  S._tsmSig=JSON.stringify([S._tsm||null,!!S._tsmErr,!!S._tsmGone]);
  _tsmRailSync();
  if(S.view==='staff'&&S.staffTab==='testimonials'&&(force||S._tsmSig!==was))renderTestimonials();
}
function _tsmGet(id){return((S._tsm&&S._tsm.items)||[]).find(x=>String(x.id)===String(id))||null;}
function _tsmPaint(){if(S.view==='staff'&&S.staffTab==='testimonials')renderTestimonials();}
function _tsmSet(k,v){const W=_tsmV();W[k]=String(v||'');W.n=40;S._tsmSure=null;renderTestimonials();}
function _tsmQ(v){const W=_tsmV();W.q=String(v||'');W.n=40;const h=document.getElementById('tsm-list');if(h)h.innerHTML=_tsmListHtml();else renderTestimonials();}
function _tsmMore(){_tsmV().n+=40;renderTestimonials();}
// a second tap: the first arms the button (Reject, Remove photo, Delete), any other choice disarms it
function _tsmArm(k){if(S._tsmSure===k)return true;S._tsmSure=k;return false;}
// Stars, drawn (never a glyph): filled up to n of five; staff may add one with none.
function _tsmStars(n){
  n=Math.max(0,Math.min(5,Number(n)||0));
  if(!n)return`<span class="tsm-nostar">${esc(t('qtNoStars'))}</span>`;
  const one=on=>`<svg aria-hidden="true" class="tsm-star${on?' on':''}" width="15" height="15" viewBox="0 0 24 24"><path d="M12 3.6l2.55 5.2 5.75.84-4.16 4.05.98 5.72L12 16.7l-5.12 2.7.98-5.72L3.7 9.64l5.75-.84z"/></svg>`;
  return`<span class="tsm-stars" role="img" aria-label="${esc(t('qtStarsOf').replace('{0}',n))}">${[1,2,3,4,5].map(i=>one(i<=n)).join('')}</span>`;
}
function _tsmSince(s){
  if(!s||!s.year)return'';const n=Number(s.rides)||0;
  return _tnk(n>0?'qtSinceN':'qtSince0',n,1).replace('{0}',String(s.year)).replace('{1}',String(n));
}
// The status pill a row sits under: Not published holds the rejected and the hidden.
function _tsmPill(x){return x.status==='rejected'||x.status==='hidden'?'not':x.status;}
// The published ones in the website's order: their place, then the newest published first.
function _tsmPubOrder(){
  return((S._tsm&&S._tsm.items)||[]).filter(x=>x.status==='published').slice().sort((a,b)=>(a.sort_order==null)-(b.sort_order==null)||(a.sort_order||0)-(b.sort_order||0)||String(b.published_at||'').localeCompare(String(a.published_at||''))||(Number(b.id)||0)-(Number(a.id)||0));
}
function _tsmHay(x){return[x.customer_name,x.customer_phone,x.display_name,x.body,x.staff_note,x.consent_note,x.reviewed_by,x.created_by,x.ride_title].filter(Boolean).join(' ').toLowerCase();}
function _tsmShown(){
  const W=_tsmV(),ws=W.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const L=(W.f==='published'?_tsmPubOrder():((S._tsm&&S._tsm.items)||[])).filter(x=>(W.f==='all'||_tsmPill(x)===W.f)
    &&(!W.about||x.about===W.about)&&(!W.src||x.source===W.src)&&(!W.stars||(W.stars==='none'?x.stars==null:String(x.stars)===W.stars))
    &&(!W.ph||(W.ph==='yes')===!!x.photo)&&(!W.feat||(W.feat==='yes')===!!x.featured)
    &&(!ws.length||(h=>_sxHit(h,ws))(_tsmHay(x))));
  return W.sort==='old'?L.slice().reverse():L; // they come newest first (Published: in the website's order)
}
// On top: the published average and how many, the old comments' answers, the switch and the public page.
function _tsmTopHtml(D){
  const pub=(D.items||[]).filter(x=>x.status==='published'),rated=pub.filter(x=>Number(x.stars)>0),n=Number((D.counts||{}).published)||pub.length;
  const avg=rated.length?(Math.round(rated.reduce((s,x)=>s+Number(x.stars),0)/rated.length*10)/10).toFixed(1):'';
  const asks=D.asks||{},on=D.on===true,adm=isAdmin()&&!_roNow();
  return`<div class="tsm-top">
    <div class="tsm-sum"><div class="tsm-avg">${n?(avg?`<b dir="ltr">${esc(avg)}</b>${_tsmStars(Math.round(Number(avg)))}<span>${esc(t('qtAvg').replace('{0}',n))}</span>`:`<span>${esc(t('qtAvgNoStars').replace('{0}',n))}</span>`):`<span>${esc(t('qtAvgNone'))}</span>`}</div>
      <div class="am-meta tsm-asks">${esc(t('qtAsks').replace('{0}',Number(asks.yes)||0).replace('{1}',Number(asks.no)||0))}</div></div>
    <div class="tsm-sw${on?' on':''}"><label class="tsm-sw-l"><input type="checkbox" class="web-toggle" role="switch" id="tsm-on"${on?' checked':''} ${adm?`data-on-change="${_on('_tsmOnSet',_P('checked'))}"`:'disabled'}><b>${esc(t('qtOnLbl'))}</b></label>
      <span class="am-meta">${esc(t(on?'qtOnNow':'qtOffNow'))}${adm?'':' · '+esc(t('qtOnAdmin'))}</span></div>
    <div class="tsm-top-acts"><a class="btn-sm btn-secondary tsm-open" href="${TSM_PUBLIC}" target="_blank" rel="noopener noreferrer">${esc(t('qtOpenPage'))}</a>${_editOk('testimonials')?`<button type="button" class="btn-sm btn-primary tsm-add-btn" data-on-click="${_on('_tsmAddOpen')}">${esc(t('qtAdd'))}</button>`:''}</div>
  </div>`;
}
function _tsmListHtml(){
  const W=_tsmV(),L=_tsmShown(),filt=!!(W.q.trim()||W.about||W.src||W.stars||W.ph||W.feat);
  if(!L.length)return`<div class="am-meta tsm-none">${esc(t(filt?'qtNoMatch':W.f==='pending'?'qtNoneWait':'qtNoneHere'))}</div>`;
  const P=W.f==='published'&&!filt&&W.sort!=='old'?_tsmPubOrder():null; // moving up and down: the website's whole order on screen
  return`<div class="am-meta tsm-count">${esc(t('qtShown').replace('{0}',Math.min(W.n,L.length)).replace('{1}',L.length))}</div>
    <div class="tsm-list-in">${L.slice(0,W.n).map(x=>_tsmRow(x,P)).join('')}</div>
    ${_nOfM(Math.min(W.n,L.length),L.length,_on('_tsmMore'),40,'tsm-more')}`;
}
function _tsmRow(x,P){
  const id=x.id,sid=esc(String(id)),ro=!_editOk('testimonials'),sure=S._tsmSure,st=x.status,ph=(S._tsmPh||{})[id];
  const b=(cls,fn,label,arg,on)=>`<button type="button" class="btn-sm ${cls}" data-on-click="${_on(fn,id,arg)}"${on===false?' disabled':''}>${esc(label)}</button>`;
  const who=x.customer_id?`<button type="button" class="tsm-who" data-on-click="${_on('openAccountHistory',x.customer_id)}">${esc(x.customer_name||'—')}</button>${x.customer_phone?` · <bdi dir="ltr">${esc(x.customer_phone)}</bdi>`:''}`:esc(t('qtNoAcct'));
  const shows=x.name_mode==='anon'?esc(t('qtAnonShows')):`<b><bdi>${esc(x.display_name||'')}</bdi></b>${x.since&&_tsmSince(x.since)?' · '+esc(_tsmSince(x.since)):''}`;
  const ride=x.ride_title||x.ride_date?' · '+esc([x.ride_title,x.ride_date?shortDate(String(x.ride_date).slice(0,10)):''].filter(Boolean).join(' · ')):'';
  const pos=P?P.findIndex(y=>String(y.id)===String(id)):-1;
  let acts='';
  if(!ro){
    const rej=sure==='rej|'+id,del=sure==='del|'+id,dph=sure==='ph|'+id;
    if(st!=='published')acts+=b('btn-primary','_tsmAct',t('qtPublish'),'publish');
    if(st==='published')acts+=b('btn-secondary','_tsmAct',t(x.featured?'qtUnfeature':'qtFeature'),x.featured?'unfeature':'feature');
    if(pos>=0)acts+=`<button type="button" class="btn-sm btn-secondary tsm-mv" aria-label="${esc(t('qtUp'))}" title="${esc(t('qtUp'))}" data-on-click="${_on('_tsmMove',id,-1)}"${pos>0?'':' disabled'}>${_tsmChev(1)}</button><button type="button" class="btn-sm btn-secondary tsm-mv" aria-label="${esc(t('qtDown'))}" title="${esc(t('qtDown'))}" data-on-click="${_on('_tsmMove',id,1)}"${pos<P.length-1?'':' disabled'}>${_tsmChev(0)}</button>`;
    if(st==='pending')acts+=b(rej?'btn-red':'btn-secondary','_tsmAct',t(rej?'qtRejectSure':'qtReject'),'reject');
    if(st==='pending'||st==='published')acts+=b('btn-secondary','_tsmAct',t('qtHide'),'hide');
    if(st!=='pending')acts+=b('btn-secondary','_tsmAct',t('qtBack'),'pending');
    if(x.photo)acts+=b(dph?'btn-red':'btn-secondary','_tsmAct',t(dph?'qtDropPhSure':'qtDropPh'),'drop_photo');
    acts+=b(del?'btn-red':'btn-secondary','_tsmDel',t(del?'qtDelSure':'qtDel'));
  }
  const rejNote=!ro&&sure==='rej|'+id?`<div class="form-group tsm-note"><label for="tsm-note-${sid}">${esc(t('qtRejNote'))} <span class="label-hint">(${esc(t('optionalLabel'))})</span></label><input id="tsm-note-${sid}" type="text" maxlength="500" value="${esc((S._tsmNote||{})[id]||'')}" data-on-input="${_on('_tsmNoteIn',id,_EL)}"></div>`:'';
  return`<div class="tsm-row tsm-${esc(st)}" data-tid="${sid}">
    <div class="tsm-h">${_tsmStars(x.stars)}<span class="tsm-chip tsm-c-${esc(st)}">${esc(t(TSM_ST[st]||'qtStWait'))}</span>${x.featured?`<span class="tsm-chip tsm-c-feat">${esc(t('qtFeatured'))}</span>`:''}<span class="tsm-chip">${esc(t(TSM_AB[x.about]||'qtAbOther'))}</span>${pos>=0?`<span class="am-meta tsm-pos" dir="ltr">#${pos+1}</span>`:''}</div>
    <p class="tsm-body" dir="auto">${esc(x.body||'')}</p>
    <div class="tsm-meta">
      <span>${esc(t('qtAccount'))}: ${who}</span>
      <span>${esc(t('qtShowsAs'))}: ${shows}</span>
      <span>${esc(t(TSM_SRC[x.source]||'qtSrcWeb'))}${ride} · ${esc(t('qtSent').replace('{0}',fmtStamp(x.created_at)))}${x.created_by?' · '+esc(t('qtBy').replace('{0}',x.created_by)):''}</span>
      <span>${esc(t('qtAgreed').replace('{0}',fmtStamp(x.consent_at)))}${x.consent_note?` · <bdi>${esc(x.consent_note)}</bdi>`:''}</span>
      ${x.reviewed_at?`<span>${esc(t('qtReviewed').replace('{0}',x.reviewed_by||'—').replace('{1}',fmtStamp(x.reviewed_at)))}</span>`:''}
      ${x.staff_note?`<span>${esc(t('qtNoteIs'))}: <bdi>${esc(x.staff_note)}</bdi></span>`:''}
    </div>
    ${x.photo?`<div class="tsm-ph">${ph&&ph!=='busy'?`<img class="tsm-img" src="${esc(ph)}" alt="${esc(t('qtPhotoOf').replace('{0}',x.display_name||t('qtAnon')))}">`:''}<button type="button" class="btn-sm btn-secondary tsm-ph-btn" data-on-click="${_on('_tsmPhoto',id)}"${ph==='busy'?' disabled aria-busy="true"':''}>${esc(t(ph&&ph!=='busy'?'qtHidePh':'qtShowPh'))}</button></div>`:''}
    ${rejNote}
    ${acts?`<div class="tsm-acts">${acts}</div>`:''}
  </div>`;
}
// Up and down, drawn here (staff code: the rider's page never carries them).
function _tsmChev(up){return`<svg aria-hidden="true" class="art-ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.03" stroke-linecap="round" stroke-linejoin="round"><path d="${up?'M6 15l6-6 6 6':'M6 9l6 6 6-6'}"/></svg>`;}
function _tsmCsv(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const L=_tsmShown();if(!L.length)return;
  _downloadCsv('testimonials.csv',[[t('colDate'),t('colStatus'),t('qtStarsL'),t('qtAbout'),t('qtSource'),t('qtAccount'),t('wsLblPhone'),t('qtShowsAs'),t('wsLblNotes'),t('qtFeatured'),t('qtNoteIs')],
    ...L.map(x=>[fmtStamp(x.created_at),t(TSM_ST[x.status]||'qtStWait'),x.stars??'',t(TSM_AB[x.about]||'qtAbOther'),t(TSM_SRC[x.source]||'qtSrcWeb'),x.customer_name,x.customer_phone,x.display_name||t('qtAnon'),x.body,x.featured?t('repYes'):'',x.staff_note])],t('qtTitle'));
}
function _tsmNoteIn(id,el){(S._tsmNote=S._tsmNote||{})[id]=el.value;}
function renderTestimonials(){
  const el=document.getElementById('tab-testimonials');if(!el)return;
  _tsmLoad();
  const D=S._tsm,W=_tsmV();
  const a=document.activeElement,fid=a&&a.id&&el.contains(a)&&/^(tsm-q|tsm-note-\d+)$/.test(a.id)?a.id:'',pos=fid?[a.selectionStart,a.selectionEnd]:null; // a search or a note in use
  let body;
  if(S._tsmGone)body=_emptyState(t('qtNoDb'));
  else if(!D)body=S._tsmErr?_loadErr(t('errConnection'),_on('_tsmLoad',true)):skeletonList();
  else{
    const c=D.counts||{},n=k=>k==='all'?(Number(c.pending)||0)+(Number(c.published)||0)+(Number(c.rejected)||0)+(Number(c.hidden)||0):k==='not'?(Number(c.rejected)||0)+(Number(c.hidden)||0):Number(c[k])||0;
    const pill=(k,l)=>`<button type="button" class="filter-pill${W.f===k?' active':''}" aria-pressed="${W.f===k}" data-on-click="${_on('_tsmSet','f',k)}">${esc(l)}${_cnt(n(k))}</button>`;
    const opt=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
    const sel=(k,label,opts,cls)=>_fField(esc(label),`<select${cls?` class="${cls}"`:''} aria-label="${esc(label)}" data-on-change="${_on('_tsmSet',k,_P('value'))}">${opts}</select>`);
    const main=sel('about',t('qtAbout'),opt('',t('filterAll'),!W.about)+Object.keys(TSM_AB).map(k=>opt(k,t(TSM_AB[k]),W.about===k)).join(''))
      +sel('src',t('qtSource'),opt('',t('filterAll'),!W.src)+Object.keys(TSM_SRC).map(k=>opt(k,t(TSM_SRC[k]),W.src===k)).join(''))
      +sel('stars',t('qtStarsL'),opt('',t('filterAll'),!W.stars)+[5,4,3,2,1].map(k=>opt(String(k),t('qtStarsOf').replace('{0}',k),W.stars===String(k))).join('')+opt('none',t('qtNoStars'),W.stars==='none'))
      +sel('sort',t('sortBy'),opt('new',t('caSortNew'),W.sort!=='old')+opt('old',t('caSortOld'),W.sort==='old'),'tsm-sort');
    const adv=sel('ph',t('qtPhoto'),opt('',t('filterAll'),!W.ph)+opt('yes',t('qtWithPh'),W.ph==='yes')+opt('no',t('qtNoPh'),W.ph==='no'))
      +sel('feat',t('qtFeatured'),opt('',t('filterAll'),!W.feat)+opt('yes',t('qtFeatured'),W.feat==='yes')+opt('no',t('qtNotFeat'),W.feat==='no'));
    body=`${_tsmTopHtml(D)}<div class="filter-bar">${listToolbar({key:'tsm',q:{v:W.q,fn:_on('_tsmQ',_P('value')),ph:t('qtSearch')},
        pills:pill('pending',t('qtFWait'))+pill('published',t('qtFPub'))+pill('not',t('qtFNot'))+pill('all',t('filterAll')),
        f:[main,adv,[..._fS(_tsmV,'about src stars'),..._fS(_tsmV,'ph feat',true)],renderTestimonials],csv:_tsmShown().length?_on('_tsmCsv'):''})}</div>
      <div id="tsm-list">${_tsmListHtml()}</div>`;
  }
  el.innerHTML=`${_secHead(esc(t('qtTitle')))}${_pplDeskHead('testimonials')}<div class="form-section ws-mt0">${body}</div>`;
  const f=fid&&document.getElementById(fid);if(f){try{f.focus({preventScroll:true});if(pos!=null)f.setSelectionRange(pos[0],pos[1]);}catch(_){}}
}
// The switch (admins): a question naming what it turns on or off, then site_content testimonials.on, logged with an Undo.
function _tsmOnSet(on){
  on=!!on;renderTestimonials(); // the switch shows what is saved until the question is answered
  if(!isAdmin()||!S._tsm||_roNow())return;
  confirmDialog({title:t(on?'qtOnQ':'qtOffQ'),body:esc(t(on?'qtOnBody':'qtOffBody')),confirmLabel:t(on?'qtOnBtn':'qtOffBtn'),confirmClass:on?'btn-primary':'btn-red',onConfirm:()=>_tsmOnGo(on)});
}
async function _tsmOnPut(on){
  if(await _wr(sb.from('site_content').upsert({key:TST_KEY,value:!!on,updated_by:_opName()||null}),'testimonials switch')){_tsmPaint();return false;}
  if(S._tsm)S._tsm={...S._tsm,on:!!on};
  _tstOnSet(!!on); // this device's own copy (its Account row, were it a rider's)
  if(S.web&&!S.web.busy)S.web.loaded=false; // the Website editor reads site_content again when next opened
  _tsmPaint();
  return true;
}
async function _tsmOnGo(on){
  const prev=!!(S._tsm&&S._tsm.on);if(prev===on)return;
  if(!(await _tsmOnPut(on)))return;
  const msg=_lgw(()=>t(on?'qtOnLog':'qtOffLog'));
  pushUndo(msg,()=>_tsmOnPut(prev),{k:'settings',e:'site_content',id:TST_KEY});
  toast(msg,'success');
}
// One action on one testimonial (staff_testimonial_set). Painted from the answer: the list is read again after.
const TSM_DONE={publish:'qtDonePub',reject:'qtDoneRej',hide:'qtDoneHid',pending:'qtDoneBack',feature:'qtDoneFeat',unfeature:'qtDoneUnfeat',drop_photo:'qtDonePh'};
const TSM_BACK={pending:'pending',published:'publish',rejected:'reject',hidden:'hide'};
function _tsmWho(x){return x?(x.name_mode==='anon'?t('qtAnon'):x.display_name)||x.customer_name||'':'';}
async function _tsmAct(id,act){
  const x=_tsmGet(id);if(!x||S._tsmWr)return;
  if(act==='reject'&&!_tsmArm('rej|'+id)){_tsmPaint();const n=document.getElementById('tsm-note-'+id);if(n)try{n.focus({preventScroll:true});}catch(_){}return;}
  if(act==='drop_photo'&&!_tsmArm('ph|'+id)){_tsmPaint();return;}
  S._tsmSure=null;S._tsmWr=true;
  const note=act==='reject'?String((S._tsmNote||{})[id]||'').trim().slice(0,500)||null:null,prev=x.status,feat=!!x.featured;
  let r;try{r=await sb.rpc('staff_testimonial_set',{p_ids:[Number(x.id)],p_action:act,p_note:note});}catch(e){r={error:e};}
  S._tsmWr=false;
  if(r&&r.error){
    if(/FEATURE_LIMIT/.test(String(r.error.message||'')))toast(t('qtFeatLimit'),'error');
    else _writeErr(r,'testimonial '+act);
    _tsmPaint();return;
  }
  if(!(Number(r.data)>0)){toast(t('qtNoChange'),'info');_tsmLoad(true);return;}
  if(S._tsmNote)delete S._tsmNote[id];
  const msg=_lgw(()=>t(TSM_DONE[act]).replace('{0}',_tsmWho(x)));
  if(act==='drop_photo'){logAction(msg,{k:'testimonial',e:'testimonials',id:String(x.id)});if(S._tsmPh)delete S._tsmPh[id];}
  // the database deletes a rejected testimonial's photo, and no Undo brings it back: logged like a photo removed, with no Undo (full review 2026-12-22, app31-6)
  else if(act==='reject'&&x.photo)logAction(msg,{k:'testimonial',e:'testimonials',id:String(x.id)});
  else{
    // one that was Featured loses that with the status (the database's own rule): Undo publishes it again and features it again
    const undo=act==='feature'||act==='unfeature'?(feat?'feature':'unfeature'):TSM_BACK[prev],refeat=feat&&prev==='published'&&undo==='publish';
    pushUndo(msg,async()=>{let u;try{u=await sb.rpc('staff_testimonial_set',{p_ids:[Number(x.id)],p_action:undo,p_note:null});}catch(e){u={error:e};}if(u&&u.error){_writeErr(u,'testimonial undo');return false;}
      if(refeat){let f;try{f=await sb.rpc('staff_testimonial_set',{p_ids:[Number(x.id)],p_action:'feature',p_note:null});}catch(e){f={error:e};}if(f&&f.error){if(/FEATURE_LIMIT/.test(String(f.error.message||'')))toast(t('qtFeatLimit'),'error');else _writeErr(f,'testimonial undo');}}
      _tsmLoad(true);},{k:'testimonial',e:'testimonials',id:String(x.id)});
  }
  toast(msg,'success');
  await _tsmLoad(true);
}
async function _tsmDel(id){
  const x=_tsmGet(id);if(!x||S._tsmWr)return;
  if(!_tsmArm('del|'+id)){_tsmPaint();return;}
  S._tsmSure=null;S._tsmWr=true;
  let r;try{r=await sb.rpc('staff_testimonial_delete',{p_tid:Number(x.id)});}catch(e){r={error:e};}
  S._tsmWr=false;
  if(r&&r.error){_writeErr(r,'testimonial delete');_tsmPaint();return;}
  const msg=_lgw(()=>t('qtDoneDel').replace('{0}',_tsmWho(x)));
  logAction(msg,{k:'testimonial',e:'testimonials',id:String(x.id)});
  if(S._tsm){const c={...(S._tsm.counts||{})};if(c[x.status]>0)c[x.status]--;S._tsm={...S._tsm,counts:c,items:S._tsm.items.filter(y=>String(y.id)!==String(id))};}
  toast(msg,'success');_tsmPaint();_tsmLoad(true);
}
// Up or down among the published (the website's order): the whole order goes, each one's place from 1.
async function _tsmMove(id,dir){
  const P=_tsmPubOrder(),i=P.findIndex(x=>String(x.id)===String(id)),j=i+(Number(dir)<0?-1:1);
  if(i<0||j<0||j>=P.length||S._tsmWr)return;
  const ids=P.map(x=>Number(x.id));[ids[i],ids[j]]=[ids[j],ids[i]];
  const was=P.map(x=>[x.id,x.sort_order]);
  ids.forEach((v,k)=>{const y=_tsmGet(v);if(y)y.sort_order=k+1;});
  S._tsmWr=true;_tsmPaint();
  const btn=document.querySelector(`#tab-testimonials .tsm-row[data-tid="${CSS.escape(String(id))}"] .tsm-mv${Number(dir)<0?'':'+.tsm-mv'}`);if(btn&&!btn.disabled)try{btn.focus({preventScroll:true});}catch(_){}
  let r;try{r=await sb.rpc('staff_testimonial_order',{p_ids:ids});}catch(e){r={error:e};}
  S._tsmWr=false;
  if(r&&r.error){was.forEach(([v,o])=>{const y=_tsmGet(v);if(y)y.sort_order=o;});_writeErr(r,'testimonial order');_tsmPaint();return;}
  logAction(_lgw(()=>t('qtDoneMove').replace('{0}',_tsmWho(_tsmGet(id)))),{k:'testimonial',e:'testimonials',id:String(id)});
}
// A photo, read when staff open it; Hide forgets it.
async function _tsmPhoto(id){
  const P=S._tsmPh=S._tsmPh||{};
  if(P[id]==='busy')return;
  if(P[id]){delete P[id];_tsmPaint();return;}
  P[id]='busy';_tsmPaint();
  let r;try{r=await sb.rpc('staff_testimonial_photo',{p_tid:Number(id)});}catch(e){r={error:e};}
  if(r&&!r.error&&typeof r.data==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(r.data))P[id]=r.data;
  else{delete P[id];if(r&&r.error)_writeErr(r,'testimonial photo');else toast(t('qtPhGone'),'info');}
  _tsmPaint();
}
// ── Add testimonial: one staff took down by hand ──────────────────────────────────────────────────────────────────
// An account (optional: its name, as the mode says, comes from it) or a typed name; how the name shows; the words; stars
// (optional); what it is about; where they agreed (required); a photo (optional); Publish now.
function _tsmAddOpen(){
  if(!_editOk('testimonials')){_roRefusal();return;}
  S._tsmAdd={cid:'',q:'',name:'',mode:'short',body:'',stars:'',about:'',where:'',photo:'',pub:false,busy:false,err:''};
  _tsmAddPaint(true);
}
function _tsmAddClose(){if(S._tsmAdd&&S._tsmAdd.busy)return;S._tsmAdd=null;closeConfirm();const b=document.querySelector('#tab-testimonials .tsm-add-btn');if(b)try{b.focus({preventScroll:true});}catch(_){}}
function _on_tsmAdd_1(event,el){if(event.target===el)_tsmAddClose();}
function _tsmShort(n){n=String(n||'').replace(/\s+/g,' ').trim();if(!n)return'';const w=n.split(' ');return(w.length<2?n:w[0]+' '+w[w.length-1].charAt(0)+'.').slice(0,80);}
// How the name will show, as the database will write it.
function _tsmAddShows(d){
  if(d.mode==='anon')return t('qtAnonShows');
  const c=d.cid&&_custById(d.cid),n=c?String(c.name||''):d.name;
  return(d.mode==='short'?_tsmShort(n):String(n||'').replace(/\s+/g,' ').trim().slice(0,80))||'—';
}
function _tsmAddPaint(open){
  const d=S._tsmAdd,m=document.getElementById('confirm-modal');if(!d||!m)return;
  if(!open&&!m.querySelector('.tsm-add')){S._tsmAdd=null;return;}
  const off=d.busy?' disabled':'',c=d.cid&&_custById(d.cid);
  const opt=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
  const mode=k=>`<label class="tsm-mode"><input type="radio" name="tsm-a-mode" value="${k}"${d.mode===k?' checked':''}${off} data-on-change="${_on('_tsmAddMode',k)}"><span>${esc(t(k==='full'?'qtMFull':k==='short'?'qtMShort':'qtMAnon'))}</span></label>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_tsmAdd_1',_EV,_EL)}">
    <div class="confirm-box tsm-add" role="dialog" aria-modal="true" aria-labelledby="tsm-add-t">
      <div class="cmy-rej-head"><div id="tsm-add-t" class="chrome-dt">${esc(t('qtAddT'))}</div>
        <button type="button" data-on-click="${_on('_tsmAddClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-x x-close"${off}>&times;</button></div>
      <div class="form-group"><label for="tsm-a-q">${esc(t('qtAAcct'))} <span class="label-hint">(${esc(t('optionalLabel'))})</span></label>
        ${c?`<div class="tsm-a-who"><b><bdi>${esc(c.name||'')}</bdi></b><bdi dir="ltr" class="am-meta">${esc(c.phone||c.email||'')}</bdi><button type="button" class="btn-sm btn-secondary"${off} data-on-click="${_on('_tsmAddPick','')}">${esc(t('qtAClear'))}</button></div>`
          :`<input id="tsm-a-q" type="text" enterkeyhint="search" maxlength="80" autocomplete="off" placeholder="${esc(t('qtAAcctPh'))}" value="${esc(d.q)}"${off} data-on-input="${_on('_tsmAddFind',_EL)}"><div id="tsm-a-res" class="tsm-a-res">${_tsmAddHits(d.q)}</div>`}</div>
      ${c?'':`<div class="form-group"><label for="tsm-a-name">${esc(t('qtAName'))}</label><input id="tsm-a-name" type="text" maxlength="80" value="${esc(d.name)}"${off} data-on-input="${_on('_tsmAddSet','name',_EL)}"></div>`}
      <fieldset class="form-group tsm-a-modes"><legend>${esc(t('qtAMode'))}</legend>${mode('full')}${mode('short')}${mode('anon')}
        <div class="am-meta tsm-a-shows" id="tsm-a-shows">${esc(t('qtShowsAs'))}: <bdi>${esc(_tsmAddShows(d))}</bdi></div></fieldset>
      <div class="form-group"><label for="tsm-a-body">${esc(t('qtAWords'))}</label><textarea id="tsm-a-body" rows="5" maxlength="800"${off} data-on-input="${_on('_tsmAddSet','body',_EL)}">${esc(d.body)}</textarea>
        <div class="am-meta tsm-a-n" id="tsm-a-n" dir="ltr">${String(d.body).trim().length} / 800</div></div>
      <div class="form-row tsm-a-two">
        <div class="form-group"><label for="tsm-a-about">${esc(t('qtAbout'))}</label><select id="tsm-a-about"${off} data-on-change="${_on('_tsmAddSet','about',_EL)}">${opt('',t('qtAPick'),!d.about)}${Object.keys(TSM_AB).map(k=>opt(k,t(TSM_AB[k]),d.about===k)).join('')}</select></div>
        <div class="form-group"><label for="tsm-a-stars">${esc(t('qtStarsL'))} <span class="label-hint">(${esc(t('optionalLabel'))})</span></label><select id="tsm-a-stars"${off} data-on-change="${_on('_tsmAddSet','stars',_EL)}">${opt('',t('qtNoStars'),!d.stars)}${[5,4,3,2,1].map(k=>opt(String(k),t('qtStarsOf').replace('{0}',k),d.stars===String(k))).join('')}</select></div>
      </div>
      <div class="form-group"><label for="tsm-a-where">${esc(t('qtAWhere'))}</label><input id="tsm-a-where" type="text" maxlength="300" placeholder="${esc(t('qtAWherePh'))}" value="${esc(d.where)}"${off} data-on-input="${_on('_tsmAddSet','where',_EL)}"></div>
      <div class="form-group tsm-a-ph"><label for="tsm-a-file">${esc(t('qtPhoto'))} <span class="label-hint">(${esc(t('optionalLabel'))})</span></label>
        ${d.photo?`<div class="tsm-a-file"><img class="tsm-a-thumb" src="${esc(d.photo)}" alt=""><button type="button" class="btn-sm btn-secondary"${off} data-on-click="${_on('_tsmAddPhotoDrop')}">${esc(t('qtDropPh'))}</button></div>`:''}
        <input type="file" id="tsm-a-file" accept="image/*"${off} data-on-change="${_on('_tsmAddPhoto',_EL)}"></div>
      <label class="tsm-a-pub"><input type="checkbox" id="tsm-a-pub"${d.pub?' checked':''}${off} data-on-change="${_on('_tsmAddSet','pub',_EL)}"><span>${esc(t('qtAPub'))}</span></label>
      ${d.err?`<div class="pg-net" role="alert">${esc(d.err)}</div>`:''}
      <div class="cmy-rej-act">
        <button type="button" class="btn-secondary"${off} data-on-click="${_on('_tsmAddClose')}">${esc(t('cancelBtn'))}</button>
        <button type="button" class="btn-primary" id="tsm-a-go"${off} data-on-click="${_on('_tsmAddSave')}">${esc(d.busy?t('pgSaving'):t('saveBtn'))}</button>
      </div></div></div>`;
}
function _tsmAddSet(k,el){
  const d=S._tsmAdd;if(!d||d.busy||!el)return;
  d[k]=k==='pub'?!!el.checked:String(el.value||'');
  if(k==='body'){const n=document.getElementById('tsm-a-n');if(n)n.textContent=d.body.trim().length+' / 800';}
  if(k==='name'){const s=document.getElementById('tsm-a-shows');if(s)s.innerHTML=`${esc(t('qtShowsAs'))}: <bdi>${esc(_tsmAddShows(d))}</bdi>`;}
  if(d.err){d.err='';const e=document.querySelector('#confirm-modal .tsm-add .pg-net');if(e)e.remove();}
}
function _tsmAddMode(k){const d=S._tsmAdd;if(!d||d.busy)return;d.mode=k;const s=document.getElementById('tsm-a-shows');if(s)s.innerHTML=`${esc(t('qtShowsAs'))}: <bdi>${esc(_tsmAddShows(d))}</bdi>`;}
function _tsmAddHits(q){
  q=String(q||'').trim();if(q.length<2)return'';
  const hits=_sxTop(_custLiveRows(S.customers||[]).filter(c=>_dkXAcctHit(c,q)),q,8);
  return hits.map(c=>`<button type="button" class="tsm-a-hit" data-on-click="${_on('_tsmAddPick',c.id)}"><b><bdi>${esc(c.name||'')}</bdi></b><span class="am-meta" dir="ltr">${esc(c.phone||c.email||'')}</span></button>`).join('')||`<div class="am-meta">${esc(t('gsNone'))}</div>`;
}
function _tsmAddFind(el){const d=S._tsmAdd;if(!d||!el)return;d.q=String(el.value||'');const b=document.getElementById('tsm-a-res');if(b)b.innerHTML=_tsmAddHits(d.q);}
function _tsmAddPick(cid){const d=S._tsmAdd;if(!d||d.busy)return;d.cid=cid||'';if(!cid)d.q='';d.err='';_tsmAddPaint();const f=document.getElementById(cid?'tsm-a-body':'tsm-a-q');if(f)try{f.focus({preventScroll:true});}catch(_){}}
async function _tsmAddPhoto(el){
  const d=S._tsmAdd,f=el&&el.files&&el.files[0];if(!d||!f||d.busy)return;
  const u=/^image\//.test(f.type||'')?await _tsmFit(f):'';
  if(S._tsmAdd!==d)return;
  if(!u){d.err=t('qtEPhoto');_tsmAddPaint();return;}
  d.photo=u;d.err='';_tsmAddPaint();
}
// A photo made small enough for the database (600,000 bytes as a data: URL), as the rider's page makes it
// (rider-testimonial.js _tstFitImg): the long side 1200 px, a JPEG from 0.82 down, smaller again when that is not enough.
async function _tsmFit(f){
  try{
    let im;try{im=await createImageBitmap(f);}catch(_){im=await new Promise((ok,no)=>{const u=URL.createObjectURL(f),x=new Image();x.onload=()=>{URL.revokeObjectURL(u);ok(x);};x.onerror=()=>{URL.revokeObjectURL(u);no(new Error('image'));};x.src=u;});}
    const W=im.width||im.naturalWidth,H=im.height||im.naturalHeight;
    for(let side=1200;side>=400;side=Math.round(side*.75)){
      const k=Math.min(1,side/Math.max(W,H,1)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(W*k));c.height=Math.max(1,Math.round(H*k));
      const cx=c.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,c.width,c.height);cx.drawImage(im,0,0,c.width,c.height);
      for(let q=.82;q>=.4;q-=.1){const u=c.toDataURL('image/jpeg',q);if(u.length<=TST_PHOTO_MAX&&/^data:image\/jpeg;base64,/.test(u))return u;}
    }
  }catch(_){}
  return'';
}
function _tsmAddPhotoDrop(){const d=S._tsmAdd;if(!d||d.busy)return;d.photo='';_tsmAddPaint();}
const TSM_ADD_ERR={BODY:'qtEBody',STARS:'qtEStars',ABOUT:'qtEAbout',NAME:'qtEName',CONSENT:'qtEWhere',PHOTO:'qtEPhoto',CUSTOMER:'qtECust'};
async function _tsmAddSave(){
  const d=S._tsmAdd;if(!d||d.busy)return;
  const body=d.body.trim(),where=d.where.trim(),name=d.name.replace(/\s+/g,' ').trim();
  const say=k=>{d.err=t(k);_tsmAddPaint();};
  if(body.length<20||body.length>800)return say('qtEBody');
  if(!d.about)return say('qtEAbout');
  if(d.mode!=='anon'&&!d.cid&&!name)return say('qtEName');
  if(where.length<3)return say('qtEWhere');
  d.busy=true;d.err='';_tsmAddPaint();
  let r;try{r=await sb.rpc('staff_testimonial_add',{p_customer:d.cid||null,p_name:d.cid?null:(name||null),p_name_mode:d.mode,p_body:body,p_stars:d.stars?Number(d.stars):null,
    p_about:d.about,p_consent_note:where,p_photo:d.photo||null,p_publish:!!d.pub});}catch(e){r={error:e};}
  if(S._tsmAdd!==d)return;
  d.busy=false;
  if(r&&r.error){const k=TSM_ADD_ERR[String(r.error.message||'').trim()];if(k)return say(k);_writeErr(r,'testimonial add');_tsmAddPaint();return;}
  S._tsmAdd=null;closeConfirm();
  const msg=_lgw(()=>t(d.pub?'qtDoneAddPub':'qtDoneAdd').replace('{0}',_tsmAddShows(d)));
  logAction(msg,{k:'testimonial',e:'testimonials',id:String(r&&r.data!=null?r.data:'')});
  toast(msg,'success');
  if(!d.pub&&_tsmV().f!=='pending'){_tsmV().f='pending';}else if(d.pub&&_tsmV().f==='pending')_tsmV().f='published';
  await _tsmLoad(true);
}
