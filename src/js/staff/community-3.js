// ── The account window as a profile (staff review 2026-11-06, PP03, PP06, PP07, PP08) ──
// Reading someone no longer means opening the editor (three reads and a personal-data edit in the log): the window
// shows their details read-only, an action bar, the staff notes kept on the person and the stage they are at.
// Everything the window shows from outside its bookings is in its repaint signature, so a wallet change, a tag, a
// badge, a note or the community side repaints it at once.
function _n6pAhSig(c){
  const tg=_ctRowsFor(c.id).map(ct=>ct.tag_id+':'+(ct.expires_at||'')+(_tagActive(ct)?1:0)).join(',');
  const nl=_scOf('customer',String(c.id)),em=(S._n6pEm&&S._n6pEm.id===String(c.id)?(S._n6pEm.err?2:1):0)+(S._n6pInt&&S._n6pInt.id===String(c.id)?S._n6pInt.keys.join('+'):'');
  const scN=(kind,a)=>{const l=_scOf(kind,a.id);return l.length?':'+l.length+':'+l[l.length-1].id:'';}; // the application's comments (_ahCommHtml)
  const app=(S._caApps||[]).filter(a=>a&&String(a.customer_id)===String(c.id)).map(a=>a.status+(a.hidden_at?'h':'')+scN('community_app',a)).join(',');
  const la=(S._laApps||[]).filter(a=>a&&String(a.customer_id)===String(c.id)).map(a=>a.status+(a.hidden_at?'h':'')+scN('learn_app',a)).join(',');
  return[_cwOk()?_cwBal(c.id):'-',S._sgV||0,(S._fup||{}).v||0,(S._wal||{}).v||0,(S._prdO||{}).v||0,_prdWatching(c.id)?1:0,tg,_amBadgeN(c),nl.length+':'+(nl.length?nl[nl.length-1].id:''),em,S._n6pAhTags?1:0,Array.isArray(S._caApps)?1:0,app,la,S._n6pCsV||0,c.height,c.whatsapp,c.workplace,c.gender,c.birth_date].join('|');
}
function _n6pAhBar(c){
  const id=String(c.id),wa=_waNum(c),b=(on,icon,lbl,attrs)=>`<button type="button" class="btn-sm btn-secondary n6p-act${on?' on':''}" ${attrs}>${icon?_artIcon(icon,14)+' ':''}${esc(lbl)}</button>`;
  const ln=(href,icon,lbl,via,field)=>`<a class="btn-sm btn-secondary n6p-act" href="${esc(href)}" target="_blank" rel="noopener"${_piiAttrs(via,id,'',field)}>${_artIcon(icon,14)} ${esc(lbl)}</a>`;
  // One section header's shape (staff round s10): Call, WhatsApp and Edit in sight; everything else in More (_shTools).
  const vis=[
    c.phone?ln('tel:'+String(c.phone).replace(/[^\d+]/g,''),'phone',t('callLabel'),'call','phone'):'',
    wa?ln('https://wa.me/'+_waDigits(wa),'whatsapp','WhatsApp','whatsapp','whatsapp'):'',
    b(false,'pencil',t('naEditTitle'),`data-on-click="${_on('_ahEditAccount',id)}"`),
  ].join('');
  // One row in sight (people round 2026-12-17, item 16): Call, WhatsApp and Edit; the wallet, an invite, a distance and a
  // correction asked for are the first things under More.
  const grp=[
    ['rsGrpAccount',(_cwOk()?b(_cwBal(id)>0,'wallet',t('cwTitle')+' · '+_money(_cwBal(id),{isolate:false}),`data-on-click="${_on('_cwOpen',id)}"`):'')
      +b(false,'invite',t('ivtBtn'),`data-on-click="${_on('_ivtOpen',id,'')}"`) // invite them to a session, a ready message (2026-11-19): every account
      +(_editOk('community')?b(false,'',t('dbdAddDist'),`data-on-click="${_on('_dbdAddFor',id)}"`):'') // a ride's distance for the leaderboards (2026-11-28)
      +b(S._n6pAhTags,'',t('amEditTags'),`aria-pressed="${S._n6pAhTags?'true':'false'}" data-on-click="${_on('_n6pAhTagsTog')}"`)
      +(_editOk('community')&&(S.tags||[]).some(x=>x.id===TAG_NOCALL&&!_tagHidden(x))?b(_srmNoCall(id),'',t('srmNoCall')+(_srmNoCall(id)?' ✓':''),`aria-pressed="${_srmNoCall(id)?'true':'false'}" data-on-click="${_on('_srmNoCallTog',id)}"`):'') // the Saturday roster's Milestones list leaves this rider out (F4)
      +(_bdgOk()?b(false,'medal',t('mrBadgesTitle'),`data-on-click="${_on('_bdgOpen',id)}"`):'')
      +b(false,'ticket',t('n6pNewBooking'),`data-on-click="${_on('_n6pNewBooking',id)}"`)
      +(_editOk('community')?b(false,'calendar',t('afuBtn'),`data-on-click="${_on('_fupOpen',id)}"`):'') // a due date and a note (s10b)
      +(_deskTabOk('community')?b(_prdWatching(id),'bell',t('prdWatch')+(_prdWatching(id)?' ✓':''),`aria-pressed="${_prdWatching(id)?'true':'false'}" data-on-click="${_on('_prdWatchTog',id)}"`):'') // the bell tells this staffer when they book or arrive (people round, 2)
      +(_editOk('community')?b(!!_prdOwnerOf(id),'person',t('prdOwner'),`data-on-click="${_on('_prdOwnerOpen',id)}"`):'') // who looks after the account (8)
      +(_editOk('community')?b(false,'people',t('prdFamAdd'),`data-on-click="${_on('_prdFamOpen',id)}"`):'') // family links (3)
      +_cfFlagHtml(c)
      +(isAdmin()?b(false,'people',t('mgMergeBtn'),`data-on-click="${_on('_n6pMergeFrom',id)}"`):'')],
    ['shGrpRecord',b(false,'copy',t('ssCopyLink'),`data-on-click="${_on('_n6pCopyLink',id)}"`)+_auditBtn('customers',c.id,c.name||'')
      +(isAdmin()?b(false,'download',t('prdExport'),`data-on-click="${_on('_prdExport',id)}"`):'')], // everything held on them, for their own request (people round, 7)
  ];
  const myT=_ctRowsFor(id).filter(ct=>!_tagLapsed(ct)).map(ct=>ct.tag_id);
  const picker=S._n6pAhTags?`<div class="am-picker n6p-tags">${_tagsPickable(id).map(tg=>{const on=myT.includes(tg.id),sure=on&&S._scYTagSure===id+'|'+tg.id;return`<button type="button" class="am-pick${on?' on':''}${sure?' scy-sure':''}" aria-pressed="${on?'true':'false'}" data-on-click="${_on('_n6pAhTag',id,tg.id)}" data-cssv="${_cssv({'--tc':_tagColor(tg)})}" title="${esc(tg.name)}">${on?_tk()+' ':'+ '}${_tagFace(tg)}${sure?` <span class="scy-sure-t">${esc(t('scYTapRemove'))}</span>`:''}</button>`;}).join('')}</div>`:'';
  return`<div class="n6p-bar" role="group" aria-label="${esc(t('n6pActions'))}">${_shTools('sh:acct',{title:c.name||t('n6pActions'),vis,grp})}</div>${picker}`;
}
function _n6pAhTagsTog(){S._n6pAhTags=!S._n6pAhTags;_ahRender(true);}
// No call-out at the briefing (F4): one tap gives or takes the staff-only tag, for good; the Tags picker gives it for a time.
async function _srmNoCallTog(cid){
  if(S._srmBusy)return;S._srmBusy=true;
  try{
    if(_srmNoCall(cid)){
      if(await _wr(sb.from('customer_tags').delete().eq('customer_id',cid).eq('tag_id',TAG_NOCALL),'no call-out'))return;
      S.customerTags=(S.customerTags||[]).filter(ct=>!(ct.customer_id===cid&&ct.tag_id===TAG_NOCALL));
    }else{
      // on the table's key, so a grant that lapsed or has not started gives way to this one
      const row={customer_id:cid,tag_id:TAG_NOCALL,added_by:(_opName()||'staff').slice(0,60),added_at:Date.now(),starts_at:null,expires_at:null};
      if(await _wr(sb.from('customer_tags').upsert(row,{onConflict:'customer_id,tag_id'}),'no call-out'))return;
      _ctMerge([row]);
    }
    _satcRepaint(); // a Saturday roster under the window drops or regains the rider in its list
  }finally{S._srmBusy=false;_ahRender(true);}
}
async function _n6pAhTag(cid,tid){await toggleCustTag(cid,tid);_ahRender(true);}
async function _n6pCopyLink(cid){
  const u=location.origin+'/people?acct='+encodeURIComponent(String(cid)); // the address the open window writes (s10); /people/a/<id> still opens it
  // As _cochsCopy (full review 2026-12-22): with no clipboard (a webview) this said "copied" over whatever the clipboard held
  try{await navigator.clipboard.writeText(u);toast(t('n6pLinkCopied'),'success');}catch(e){toast(u,'info');}
}
function _n6pNewBooking(cid){
  const c=_custById(cid);if(!c)return;
  closeCustomerProfile();
  Promise.resolve(showWalkinModal()).then(()=>{if(document.getElementById('wi-name'))_wiPickCust(String(cid));});
}
function _n6pMergeFrom(cid){closeCustomerProfile();S._mgA=String(cid);S._mgB=null;S._mgQa='';_pplGo('community','duplicates');}
// The details, read-only. Emergency contacts and blood type are not in the device's copy: one small read per window.
function _n6pEmLoad(cid){
  cid=String(cid);if(!sb||(S._n6pEm&&S._n6pEm.id===cid)||S._n6pEmBusy===cid)return;
  S._n6pEmBusy=cid;
  Promise.resolve(_emFetch('blood_type',cols=>sb.from('customers').select(cols).eq('id',cid).maybeSingle())).then(r=>{
    S._n6pEmBusy=null;
    // A read that failed is said, with Try again (bug hunt 2026-11-18): kept as an empty one, the window read as a rider with no
    // emergency contact, and was never read again while it stayed open.
    const keep=x=>({id:cid,d:x&&!x.error?(x.data||{}):null,err:x&&!x.error?null:_errMessage(x&&x.error)});
    if(r&&r.error&&/blood_type/.test(String(r.error.message||'')))return _emFetch('',cols=>sb.from('customers').select(cols).eq('id',cid).maybeSingle()).then(r2=>{S._n6pEm=keep(r2);_ahRefresh();});
    S._n6pEm=keep(r);if(S._n6pEm.err){_ahRefresh();return;}
    if(_piiOn())_piiLog(cid,'',['emergency','emergency2'],'view');
    _ahRefresh();
  },()=>{S._n6pEmBusy=null;});
}
function _n6pEmRetry(cid){if(S._n6pEm&&S._n6pEm.id===String(cid))S._n6pEm=null;_n6pEmLoad(cid);_ahRefresh();}
// The interests a member picked (My interests, 20261118210300), read-only: one small read per window, under RLS; a database
// without the table shows no row.
function _n6pIntLoad(cid){
  cid=String(cid);if(!sb||S._n6pIntOff||(S._n6pInt&&S._n6pInt.id===cid)||S._n6pIntBusy===cid)return;
  S._n6pIntBusy=cid;
  Promise.resolve(sb.from('member_interests').select('keys').eq('customer_id',cid).maybeSingle()).then(r=>{
    if(S._n6pIntBusy===cid)S._n6pIntBusy=null;
    if(r&&r.error){if(/PGRST205|42P01/.test(String(r.error.code||'')))S._n6pIntOff=true;return;}
    S._n6pInt={id:cid,keys:(r&&r.data&&Array.isArray(r.data.keys)?r.data.keys:[]).filter(k=>INT_K[k])};
    _ahRefresh();
  },()=>{if(S._n6pIntBusy===cid)S._n6pIntBusy=null;});
}
function _n6pIntHtml(id){
  const x=S._n6pInt&&S._n6pInt.id===id?S._n6pInt.keys:[];
  return x.length?`<span class="n6p-ints">${x.map(k=>`<span class="n6p-int">${esc(_intName(k))}</span>`).join('')}</span>`:'';
}
function _n6pDetails(c){
  const id=String(c.id),em=S._n6pEm&&S._n6pEm.id===id?S._n6pEm.d:null,emErr=S._n6pEm&&S._n6pEm.id===id?S._n6pEm.err:null;
  const age=_accAge(c),ht=Number(c.height)||0,ty=c.type_preference||'Any';
  const fit=ht?_entryFitText({height:ht,typePreference:ty,type_preference:ty}):'';
  const ig=_igHandle(c),wa=_waNum(c);
  const emLine=(n,p,r)=>n||p?`${esc(n||'—')}${r?' ('+esc(EM_RELS.includes(r)?t('emRel_'+r):r)+')':''}${p?` · <bdi class="n6p-nw">${_pii('phone',p,id)}</bdi>`:''}`:'';
  const ls=_lsOf(id),seen=ls&&ls.seen?fmtStamp(ls.seen):'';
  const rows=[
    [t('nameLabel'),_ieOk()?_ieCell(c,'name',esc(c.name||'')):''], // edited in place (ui30)
    [t('ieMobile'),_ieOk()?_ieCell(c,'phone',c.phone?`<bdi class="n6p-nw">${_pii('phone',c.phone,id)}</bdi>`:''):''],
    [t('n6pAccSince'),c.created_at?esc(shortDate(String(c.created_at))):''],
    [t('n6pAge'),age!=null?esc(String(age)):''],
    [t('genderLabel'),c.gender?esc(t(c.gender==='female'?'genderFemale':'genderMale')):''],
    [t('nationalityLabel'),_ieCell(c,'nationality',c.nationality?esc(nationalityLabel(c.nationality)):'')],
    [t('heightLabel'),ht?esc(ht+' '+t('cmUnit'))+(fit?' · '+esc(fit):''):''],
    [t('bikeTypePref'),ty&&ty!=='Any'?esc(typeLabel(ty)):''],
    [t('waLabel'),wa?`<bdi class="n6p-nw">${_pii('phone',wa,id)}</bdi>`:''],
    [t('socInstagram'),ig?`<a href="https://instagram.com/${esc(encodeURIComponent(ig))}" target="_blank" rel="noopener">@${esc(ig)}</a>`:''],
    [t('accWorkplace'),c.workplace?esc(c.workplace):''],
    [t('accProfession'),c.profession?esc(c.profession):''],
    [t('emTitle'),em?emLine(em.emergency_name,em.emergency_phone,em.emergency_relation):emErr?`<button type="button" class="n6p-err" title="${esc(emErr)}" data-on-click="${_on('_n6pEmRetry',id)}">${esc(t('n6pNotLoaded'))} · <u>${esc(t('retryBtn'))}</u></button>`:esc(t('loadingLabel'))],
    [t('emTitle')+' 2',em?emLine(em.emergency2_name,em.emergency2_phone,em.emergency2_relation):''],
    [t('amfSignIn'),S._siMap?(_siHtml(S._siMap[id])||esc(t('amfSiEmail'))):''],
    [t('amfSeen'),seen?esc(seen):''],
    [t('amfVolHours'),S._amVolH&&_amVolOf(id)>0?esc(String(_amVolOf(id))):''],
    [t('intTitle'),_n6pIntHtml(id)],
  ].filter(([,v])=>v);
  // the long values take the whole row (item 15): an emergency contact, a sign-in, interests, a note being edited
  const N6P_WIDE=new Set([t('emTitle'),t('emTitle')+' 2',t('amfSignIn'),t('intTitle')]);
  return`<div class="bdg-strip-sec n6p-det"><div class="bdg-strip-h">${t('n6pDetails')}</div><dl class="n6p-dl">${rows.map(([k,v])=>`<div class="n6p-dr${N6P_WIDE.has(k)?' n6p-wide':''}"><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`;
}
// Staff notes on the person (kind 'customer' in staff_comments, migration 20261107120000): the newest leads, and it is
// what the Bookings row and the check-in drawer show (_n6pNote).
// One notes list on the person (people round 2026-12-17, item 16): the staff notes, the in-place note and the Comments
// pop-up were three ways into the same staff_comments thread; now every note shows here, newest first, with one field
// to add one (the Timeline's, with @mentions: _tlInput/_tlSave) and Delete on the writer's own.
const N6P_NOTES_N=5;
function _n6pNotesHtml(cid){
  _scEnsure();cid=String(cid);
  const l=_scOf('customer',cid).slice().reverse(),all=S._n6pNoteAll===cid,shown=all?l:l.slice(0,N6P_NOTES_N),me=_scMe();
  const men=!S._scNoMen&&!S._menOff;if(men)_menLoad('community');
  const li=x=>`<li class="n6p-note"><div class="sc-meta"><b>${esc(x.author_name||t('scStaff'))}</b> · ${esc(fmtStamp(x.created_at))}${(me&&x.author_id===me)||isAdmin()?`<button type="button" class="btn-sm btn-muted sc-del" data-on-click="${_on('_n6pNoteDel',cid,String(x.id))}">${esc(t('scDeleteBtn'))}</button>`:''}</div><div class="sc-body">${esc(x.body)}</div></li>`;
  return`<div class="bdg-strip-sec n6p-notes"><div class="bdg-strip-h">${t('n6pNotes')}${l.length?` <span class="ah-n">${l.length}</span>`:''}</div>
    ${l.length?`<ul class="n6p-note-list">${shown.map(li).join('')}</ul>${l.length>shown.length?`<button type="button" class="btn-sm btn-secondary n6p-note-more" data-on-click="${_on('_n6pNoteMore',cid)}">${esc(t('cactMore'))} (${l.length-shown.length})</button>`:''}`:`<div class="am-meta">${esc(t('n6pNoNotes'))}</div>`}
    <div class="tl-new n6p-note-new"><textarea id="tl-new" rows="2" maxlength="2000" aria-label="${esc(t('n6pNoteAdd'))}" placeholder="${esc(t(men?'tlNotePh':'n6pNoteAdd'))}" data-on-input="${_on('_tlInput',_EV,_EL)}" data-on-keydown="${_on('_tlKey',_EV,_EL)}">${esc(S._tlDraft&&S._tlDraft.cid===cid?S._tlDraft.v:'')}</textarea>
      <div id="tl-men" class="tl-men" hidden></div>
      <div class="tl-new-foot"><span class="tl-err" id="tl-err" role="alert"></span><button type="button" class="btn-sm btn-primary" data-on-click="${_on('_tlSave',cid)}">${_artIcon('note',12)} ${esc(t('n6pNoteAdd'))}</button></div></div></div>`;
}
function _n6pNoteMore(cid){S._n6pNoteAll=String(cid);_ahRender(true);}
function _n6pNoteDel(cid,id){_scDelete(id,'customer',cid);}
// Referrals on the account window (20261108160000): who referred this account and what came of it, the account's own
// code and the friends it brought. Staff link a referrer by their code or mobile (the desk's "my friend sent me"), or
// remove one whose free ride was not given (staff_set_referrer); People's edit right, which the server checks too.
const REF_AH_VIA={link:'refAhViaLink',code:'refAhViaCode',staff:'refAhViaStaff'};
const REF_AH_ERR={invalid:'refAhErrInvalid',self:'refAhErrSelf',already:'refAhErrAlready',not_new:'refAhErrNotNew',many:'refAhErrMany',rewarded:'refAhErrRewarded'};
function _refAhSec(cid){
  if(S._refAhOff)return'';
  cid=String(cid);const R=S._refAh;
  if((!R||R.cid!==cid||Date.now()-R.at>6e4)&&String(S._refAhErr||'')!==cid)_refAhLoad(cid); // a failed read waits for its Try again
  return`<div class="bdg-strip-sec ref-ah"><div class="bdg-strip-h">${t('refAhTitle')}</div><div id="ref-ah">${_refAhInner(cid)}</div></div>`;
}
async function _refAhLoad(cid){
  if(!sb||S._refAhBusy===cid)return;S._refAhBusy=cid;
  let a,b,c;
  try{[a,b,c]=await Promise.all([
    sb.from('referrals').select('*').or(`friend_id.eq.${cid},referrer_id.eq.${cid}`), // every column: held and device when the database has them
    sb.from('referral_codes').select('code').eq('customer_id',cid),
    sb.from('promo_codes').select('code,value,uses,active,expires_at,referral_welcome_of').eq('referral_welcome_of',cid)]);}catch(e){a={error:e};}
  if(S._refAhBusy===cid)S._refAhBusy=null; // a late answer for another account leaves this one's load marked
  if(!a||a.error){
    if(a&&/relation|does not exist|schema cache|PGRST2/i.test(String(a.error.message||a.error.code||''))){S._refAhOff=true;const x=document.querySelector('#cust-modal .ref-ah');if(x)x.remove();}
    // Said on the window, with Try again, as the emergency contact's row (full review 2026-12-22): it stayed on "Loading"
    else if(S._ah&&String(S._ah.custId)===String(cid)){S._refAhErr=String(cid);const h=document.getElementById('ref-ah');if(h)h.innerHTML=_refAhInner(cid);}
    return;
  }
  if(String(S._refAhErr||'')===String(cid))S._refAhErr=null;
  // Only into the window still open on this account (the bug hunt, 2026-11-10): an answer that came back after another
  // account's window opened painted this account's referrer and friends there, with its Remove and Link bound to this one.
  if(!S._ah||String(S._ah.custId)!==String(cid))return;
  const rows=a.data||[];
  S._refAh={cid,at:Date.now(),by:rows.find(r=>r.friend_id===cid)||null,brought:rows.filter(r=>r.referrer_id===cid),code:(b&&!b.error&&b.data&&b.data[0]&&b.data[0].code)||'',
    w:(c&&!c.error&&Array.isArray(c.data)&&c.data.find(x=>x.referral_welcome_of===cid))||null}; // the friend's own referral discount (20261108200000)
  const h=document.getElementById('ref-ah');if(h)h.innerHTML=_refAhInner(cid);
}
function _refAhRetry(cid){S._refAhErr=null;const h=document.getElementById('ref-ah');if(h)h.innerHTML=_refAhInner(cid);_refAhLoad(cid);}
function _refAhInner(cid){
  const R=S._refAh;
  if(!R||R.cid!==cid)return String(S._refAhErr||'')===String(cid)?`<button type="button" class="n6p-err" data-on-click="${_on('_refAhRetry',cid)}">${esc(t('n6pNotLoaded'))} · <u>${esc(t('retryBtn'))}</u></button>`:`<span class="am-meta">${t('loadingLabel')}</span>`;
  const nm=id=>`<bdi>${esc((_custById(id)||{}).name||id)}</bdi>`,day=x=>esc(shortDate(_ksaYmd(x))),by=R.by,ed=_editOk('community');
  const br=R.brought,rode=br.filter(r=>r.rode_at).length;
  let out='';
  if(by){
    out+=`<div class="ref-ah-line">${esc(t('refAhBy')).replace('{0}',nm(by.referrer_id))} · ${esc(t(REF_AH_VIA[by.via]||'refAhViaLink'))} · ${day(by.created_at)}</div>
      <div class="am-meta">${esc(by.reward_code?t('refAhRode').replace('{0}',shortDate(_ksaYmd(by.rode_at))).replace('{1}',by.reward_code):by.capped?t('refAhCapped').replace('{0}',shortDate(_ksaYmd(by.rode_at))):by.rode_at?t('refAhRodeOnly').replace('{0}',shortDate(_ksaYmd(by.rode_at))):t('refAhWait'))}</div>`;
    const w=R.w;
    if(w)out+=`<div class="am-meta ref-ah-w">${_codeIc('rw',13)} ${esc(t('refAhW').replace('{0}',String(Math.round(Number(w.value)||0))).replace('{1}',w.code))} · ${esc(Number(w.uses)>0?t('refAhWUsed'):!w.active?t('refAhWOff'):t('refAhWOpen').replace('{0}',shortDate(String(w.expires_at||''))))}</div>`;
    if(by.held)out+=`<div class="ref-ah-held">${esc(t('refAhHeld'))}</div>${ed?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_refReview",cid,true)}">${t('refRpAllow')}</button> `:''}`;
    if(ed&&!by.reward_code)out+=`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_refAhSet",cid,'')}">${t('refAhRemove')}</button>`;
  }else{
    out+=`<div class="am-meta">${t('refAhNone')}</div>`;
    if(ed)out+=`<div class="ref-ah-add"><input id="ref-ah-in" type="text" dir="ltr" autocomplete="off" aria-label="${esc(t('refAhLinkLbl'))}" placeholder="${esc(t('refAhLinkLbl'))}"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_refAhLink",cid)}">${t('refAhLinkBtn')}</button></div>`;
  }
  if(R.code)out+=`<div class="am-meta">${esc(t('refAhCode').replace('{0}',R.code))}</div>`;
  if(br.length)out+=`<div class="ref-ah-line">${esc(t('refAhBrought').replace('{0}',String(br.length)).replace('{1}',String(rode)))}</div>
    <ul class="ref-ah-list">${br.slice(0,20).map(r=>`<li>${nm(r.friend_id)} <span class="am-meta">${day(r.created_at)}${r.reward_code?' · '+esc(r.reward_code):r.capped?' · '+esc(t('refAhCappedShort')):''}</span></li>`).join('')}</ul>`;
  return out;
}
function _refAhLink(cid){const i=document.getElementById('ref-ah-in'),v=String((i&&i.value)||'').trim();if(!v){if(i)i.focus();return;}_refAhSet(cid,v);}
async function _refAhSet(cid,v){
  if(!sb||S._refAhWrite)return;S._refAhWrite=true;
  let r;try{r=await sb.rpc('staff_set_referrer',{p_friend:String(cid),p_ref:String(v||'')});}catch(e){r={error:e};}
  S._refAhWrite=false;
  if(_writeErr(r,'staff_set_referrer'))return;
  const d=r.data||{};
  if(d.ok!==true){toast(t(REF_AH_ERR[d.reason]||'refAhErrInvalid'),'error');return;}
  const who=(_custById(cid)||{}).name||String(cid);
  logAction(_lgw(()=>v?t('refAhLog').replace('{0}',who).replace('{1}',v):t('refAhLogOff').replace('{0}',who)));
  toast(t(v?'refAhLinked':'refAhRemoved'));
  S._refAh=null;if(S._ah&&String(S._ah.custId)===String(cid))_refAhLoad(String(cid)); // as _refReview: only while its window is open
}
// People > Referrals (the owner, 2026-11-08: a staff report): what referrals brought, from the referrals table, the free-ride
// codes (S.promoCodes) and the bookings this device holds. The referrals to check (held: one phone, three accounts, one
// code, one day) lead, each with Allow (its free ride follows a ride already done) and Remove (staff_referral_review).
// Money: what referred riders paid for done rides after joining, against the fares the free rides used would have cost.
async function _refRpLoad(force){
  const R=S._refRp;if(!sb||S._refRpBusy||(!force&&R&&Date.now()-R.at<12e4))return;
  S._refRpBusy=true;
  // Paged (the bug hunt, 2026-11-10): one request stops at PostgREST's 1000 rows whatever .limit says, and past that the
  // oldest referrals fell out of every figure and the held list. Ends on the key (friend_id) for a total order; a row
  // pushed across a page by one added meanwhile is kept once.
  let a;try{a=await _pagedAll(()=>sb.from('referrals').select('*').order('created_at',{ascending:false}).order('friend_id'));}catch(e){a={error:e};}
  S._refRpBusy=false;
  if(!a||a.error){if(a&&/relation|does not exist|schema cache|PGRST2/i.test(String(a.error.message||a.error.code||'')))S._refAhOff=true;return;}
  const _seen=new Set();
  S._refRp={at:Date.now(),rows:(a.data||[]).filter(r=>r&&!_seen.has(r.friend_id)&&_seen.add(r.friend_id))};
  S._refHeld=S._refRp.rows.filter(r=>r.held);
  if(S.staffTab==='community'&&S.communityTab==='referrals')renderCommunity();
}
