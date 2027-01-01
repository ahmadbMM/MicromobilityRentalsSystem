// ── Settings > Shown now: everything riders are being shown at this moment ──
// One list from the places staff already switch each thing on: what, to whom, since when, until when, and the button to the
// place that changes it. Read only: nothing is switched from here. A list this account may not open is left out; one that
// could not be read is named, so a short list never passes for the whole.
function _shwCan(){return S.staffRole!=='volunteer'&&_deskTabOk('sessions');}
function _shw(){return S._shw||(S._shw={d:null,at:0,busy:false,bad:[]});}
const SHW_SC=['t100.on','t100.countdown','testimonials.on'];
async function _shwLoad(force){
  const W=_shw();if(!sb||W.busy||(W.at&&!force&&Date.now()-W.at<6e4))return;
  W.busy=true;const d={},bad=[],td=todayStr(),nowIso=new Date().toISOString();
  const get=async(k,ok,l,q)=>{if(!ok)return;let r;try{r=await q();}catch(e){r={error:e};}if(r&&!r.error)d[k]=r.data;else if(!(r&&r.error&&(_rpcAbsent(r.error)||/PGRST205|42P01/.test(String(r.error.code||'')))))bad.push(l);};
  await Promise.all([
    get('sv',_deskTabOk('surveys'),'svsTitle',()=>sb.rpc('staff_survey_list')),
    get('rs',_deskTabOk('results'),'rsxTitle',()=>sb.rpc('staff_results')),
    get('mc',true,'shwMerch',()=>sb.rpc('merch_public')),
    get('sc',true,'anRsSite',()=>sb.from('site_content').select('key,value,updated_at').in('key',SHW_SC)),
    get('gl',_deskTabOk('community'),'acTab',()=>sb.from('hub_goals').select('id,name,name_ar,starts_on,ends_on').lte('starts_on',td).gte('ends_on',td)),
    get('vt',_deskTabOk('community'),'acTab',()=>sb.from('rotm_rounds').select('id,label,label_ar,opens_on,closes_on').lte('opens_on',td).gte('closes_on',td)),
    get('po',_deskTabOk('community'),'acTab',()=>sb.from('hub_posts').select('id,line,line_ar,session_id,shows_from,shows_until,hidden').lte('shows_from',nowIso)),
  ]);
  W.busy=false;W.at=Date.now();W.d=d;W.bad=[...new Set(bad)];
  if(S.view==='staff'&&S.staffTab==='settings'&&S.setView==='shown')renderSettings();
}
// The rows: {k: the kind's word, n: its name, w: to whom, f and u: moments (ms) or 0 when nothing records them, go}.
function _shwRows(){
  const d=_shw().d||{},now=Date.now(),td=todayStr(),out=[],ms=v=>{const x=v?Date.parse(v):NaN;return isFinite(x)?x:0;},pick=(a,b)=>String((S.lang==='ar'&&b)||a||b||'').trim();
  const dEnd=v=>v?ms(String(v).slice(0,10)+'T23:59:00+03:00'):0,dAt=v=>v?ms(String(v).slice(0,10)+'T00:00:00+03:00'):0;
  allSessions().forEach(s=>{
    if(!s||s.status==='deleted'||s.cancelled_at)return;
    const nm=_evName(s)+' '+shortDate(_ssDay(s)),w=_rainWin(s),go=['_shwSess',s.id];
    if(w&&now>=w.f&&now<w.u)out.push({k:'shwRain',n:nm,w:'shwAll',f:w.f,u:w.u,go});
    if(_ssDay(s)<td||_sessEnded(s)||!_sessLive(s))return;
    if(_featured(s))out.push({k:'shwFeat',n:nm,w:s.required_tag_id?'shwTag':s.open_to_all===false||_isApprovalRide(s)?'shwMem':'shwAll',f:0,u:dEnd(_ssDay(s)),go});
    if((parseSlots(s.bike_slots)||{})._few)out.push({k:'shwFew',n:nm,w:'shwBook',f:0,u:dEnd(_ssDay(s)),go});
    if(_mfAt(s))out.push({k:'mfStatus',n:nm,w:'shwAll',f:_mfH(s)?_mfAt(s)-_mfH(s)*36e5:0,u:_mfAt(s),go});
  });
  (Array.isArray(d.sv)?d.sv:[]).filter(x=>x&&x.live&&x.featured).forEach(x=>{const st=x.settings||{},ti=(x.def&&x.def.title)||{};
    out.push({k:st.popup===false||st.popup==='false'?'shwSurvey':'shwSurveyPop',n:pick(ti.en,ti.ar),w:x.audience==='members'?'shwMem':x.audience==='others'?'shwNonMem':'shwAcc',f:ms(x.opens_at),u:ms(x.closes_at),go:['_shwTab','surveys']});});
  (Array.isArray(d.rs)?d.rs:[]).filter(x=>x&&x.status==='published'&&x.popup&&ms(x.published_at)+30*864e5>now).forEach(x=>out.push({k:'shwRace',n:pick(x.title||x.event,x.title_ar||x.event_ar),w:x.members_only?'shwMem':x.to_all?'shwAcc':'shwRacers',f:ms(x.published_at),u:ms(x.published_at)+30*864e5,go:['_shwTab','results']}));
  if(d.mc&&d.mc.open&&(d.mc.items||[]).length){const sh=(d.mc.look&&d.mc.look.show)||{};if(sh.home_card!==false)out.push({k:'shwMerch',n:'MMC x KAUST',w:'shwAcc',f:0,u:0,go:['_shwTab','merch']});}
  const sc=k=>(Array.isArray(d.sc)?d.sc:[]).find(x=>x&&x.key===k&&x.value===true),t1=sc('t100.countdown')||sc('t100.on');
  if(t1&&_t1At()>now)out.push({k:'shwT100',n:'T100',w:'shwAcc',f:ms(t1.updated_at),u:_t1At(),go:isAdmin()?['_t1SwOpen']:null});
  const ts=sc('testimonials.on');if(ts)out.push({k:'shwTst',n:'',w:'shwAll',f:ms(ts.updated_at),u:0,go:['_shwTab','testimonials']});
  const ac=['_on_goCommunity','activities'],ls=x=>Array.isArray(x)?x:[];
  ls(d.gl).forEach(x=>out.push({k:'shwGoal',n:pick(x.name,x.name_ar),w:'shwMem',f:dAt(x.starts_on),u:dEnd(x.ends_on),go:ac}));
  ls(d.vt).forEach(x=>out.push({k:'shwVote',n:pick(x.label,x.label_ar),w:'shwMem',f:dAt(x.opens_on),u:dEnd(x.closes_on),go:ac}));
  ls(d.po).filter(x=>!x.hidden&&(!x.shows_until||ms(x.shows_until)>now)).forEach(x=>out.push({k:'shwPost',n:pick(x.line,x.line_ar)||shortDate(String(x.session_id||'').slice(0,10)),w:'shwMem',f:ms(x.shows_from),u:ms(x.shows_until),go:ac}));
  const tabOk=g=>!g||g[0]==='_shwSess'||g[0]==='_t1SwOpen'||_deskTabOk(g[0]==='_shwTab'?g[1]:'community');
  return out.map(x=>tabOk(x.go)?x:{...x,go:null});
}
function _shwWhen(m){return m?_revealWhen({reveal_at:new Date(m).toISOString()}):'—';}
function _shwTab(tab){if(_deskTabOk(tab))setStaffTab(tab);}
function _shwSess(id){setStaffTab('sessions');S.sessView='list';selectSessionDetail(id);}
function _shwHtml(){
  _shwLoad();const W=_shw();if(!W.d)return skeletonList(5);
  const rows=_shwRows();
  return`${W.bad.length?`<div class="tm-note" role="status">${esc(t('shwBad').replace('{0}',W.bad.map(k=>t(k)).join(', ')))} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_shwLoad',true)}">${t('retryBtn')}</button></div>`:''}
    ${rows.length?`<ul class="shw-list">${rows.map(x=>`<li class="shw-row"><div class="shw-main"><strong>${esc(t(x.k))}</strong>${x.n?`<span dir="auto">${esc(x.n)}</span>`:''}</div>
      <dl class="shw-dl"><div><dt>${t('shwWho')}</dt><dd>${esc(t(x.w))}</dd></div><div><dt>${t('shwSince')}</dt><dd><bdi>${esc(_shwWhen(x.f))}</bdi></dd></div><div><dt>${t('shwUntil')}</dt><dd><bdi>${esc(x.u?_shwWhen(x.u):t('shwOff'))}</bdi></dd></div></dl>
      ${x.go?`<button type="button" class="btn-sm btn-secondary shw-go" aria-label="${esc(t('shwChange')+': '+t(x.k)+' '+x.n)}" data-on-click="${_on(...x.go)}">${t('shwChange')}</button>`:''}</li>`).join('')}</ul>`:_emptyState(t('shwNone'))}`;
}
// ── Settings > Links: every address of ours, with Copy, WhatsApp and a QR code to print ──
// The website's own pages follow their switch in Website: one that is off is named so, with nothing to share.
const LNK_SITE=[['riders',''],['experiences','experiences'],['learn','experiences/learn','experiences'],['saturday','saturday'],['member','community/registration'],['petromin','petromin'],['lockers','lockers'],['live','live'],['results','results'],['leaderboard','leaderboard'],
  ['survey','survey'],['feedback','feedback'],['testimonials','testimonials'],['privacy','privacy']];
const LNK_NM={riders:['Website','الموقع'],experiences:['Experiences','التجارب'],learn:['Learning to ride','تعلّم ركوب الدراجة'],saturday:['Saturday Social Ride','جولة السبت الاجتماعية'],member:['Community membership','عضوية المجتمع'],petromin:['Petromin registration','تسجيل بترومين'],
  lockers:['Lockers','الخزائن'],live:['Live map','الخريطة المباشرة'],results:['Results','النتائج'],leaderboard:['Leaderboard','لوحة المتصدرين'],survey:['Survey','الاستبيان'],feedback:['Feedback','الآراء والملاحظات'],testimonials:['Testimonials','آراء المشاركين'],privacy:['Privacy notice','إشعار الخصوصية'],
  app:['Booking','الحجز'],vol:['Volunteers portal','بوابة المتطوعين'],vend:['Vendors portal','بوابة الموردين'],staff:['Staff site','موقع الفريق'],tv:['TV screens','الشاشات']};
function _lnkList(){
  const O=S._lnkOn,on=k=>!O||O['page.'+k+'.visible']===true,u=p=>SITE_URL+(p?'/'+p:'/'),row=(k,url,x)=>({k,en:LNK_NM[k][0],ar:LNK_NM[k][1],url,...x});
  const site=LNK_SITE.map(([k,p,sw])=>row(k,u(p),{off:k==='testimonials'?!!O&&O['testimonials.on']!==true:(sw||k==='experiences')?!on('experiences'):false}));
  const more=SITE_PAGES.filter(p=>p.built&&!['home','experiences'].includes(p.key)).map(p=>({k:'p_'+p.key,en:p.en,ar:p.ar,url:u(p.key),off:!on(p.key)}));
  const o=_isStaffHost()?'__SITE_ORIGIN__':location.origin;
  return[['lnkRiders',[row('app',o+'/'),...site,...more]],['lnkTeam',[row('vol',VOL_PORTAL+'/'),row('vend',VENDOR_PORTAL_URL+'/'),row('staff',STAFF_ORIGIN+'/'),row('tv',STAFF_ORIGIN+'/display')]]];
}
function _lnkAll(){return _lnkList().flatMap(g=>g[1]);}
function _lnkOf(k){return _lnkAll().find(x=>x.k===k);}
function _lnkNm(x){return S.lang==='ar'?x.ar:x.en;}
function _lnkLoad(){
  if(S._lnkOn||S._lnkBusy||!sb||(S._lnkAt&&Date.now()-S._lnkAt<3e4))return;
  S._lnkBusy=true;S._lnkAt=Date.now();
  Promise.resolve(sb.from('site_content').select('key,value').in('key',[...SITE_PAGES.map(p=>'page.'+p.key+'.visible'),'testimonials.on'])).then(r=>{
    S._lnkBusy=false;if(!r||r.error||!Array.isArray(r.data))return;
    S._lnkOn=Object.fromEntries(r.data.map(x=>[x.key,x.value]));if(S.view==='staff'&&S.staffTab==='settings'&&S.setView==='links')renderSettings();},()=>{S._lnkBusy=false;});
}
function _lnkHtml(){
  _lnkLoad();
  return`<div class="lnk"><button type="button" class="btn-primary" data-on-click="${_on('_lnkPrint','')}">${t('lnkPrintAll')}</button>
    ${_lnkList().map(([g,l])=>`<section class="form-section" aria-labelledby="lnk-${g}"><h2 class="form-title" id="lnk-${g}">${t(g)}</h2><ul class="lnk-list">${l.map(x=>`<li class="lnk-row${x.off?' lnk-off':''}"><div class="lnk-t"><strong dir="ltr">${esc(x.en)}</strong><strong dir="rtl" lang="ar">${esc(x.ar)}</strong><span class="lnk-u" dir="ltr">${esc(x.url.replace(/^https?:\/\//,'').replace(/\/$/,''))}</span></div>
      ${x.off?`<span class="lnk-offl">${t('lnkOff')}</span>`:`<div class="lnk-acts"><button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('n6rCopy')+': '+_lnkNm(x))}" data-on-click="${_on('_lnkCopy',x.k)}">${t('n6rCopy')}</button><a class="btn-sm btn-secondary" href="${esc('https://wa.me/?text='+encodeURIComponent(_lnkWa(x)))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(t('caWaBtn')+': '+_lnkNm(x)+t('opensNewTab'))}">${t('caWaBtn')}</a><button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('lnkQr')+': '+_lnkNm(x))}" data-on-click="${_on('_lnkQr',x.k)}">${t('lnkQr')}</button></div>`}</li>`).join('')}</ul></section>`).join('')}</div>`;
}
function _lnkWa(x){return`${x.en} | ${x.ar}\n${x.url}`;}
async function _lnkCopy(k){const x=_lnkOf(k);if(!x)return;try{await navigator.clipboard.writeText(x.url);toast(t('n6rCopied'),'success');}catch(_){toast(x.url,'info');}}
async function _lnkQr(k){
  const x=_lnkOf(k);if(!x)return;
  await _loadQrcode();if(!window.qrcode){toast(t('errSomethingWrong'),'error');return;}
  _n6rDlg('lnk-qr',esc(_lnkNm(x)),`<div class="lnk-qr"><div class="qr-tap"${_qrTap(x.url,t('lnkQr')+': '+_lnkNm(x))}>${QR.svg(x.url,{size:240,margin:2})}</div><strong dir="ltr">${esc(x.en)}</strong><strong dir="rtl" lang="ar">${esc(x.ar)}</strong><span dir="ltr">${esc(x.url.replace(/^https?:\/\//,'').replace(/\/$/,''))}</span></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('closeBtn')}</button><button type="button" class="btn-secondary" data-on-click="${_on('_lnkSave',k)}">${t('lnkSave')}</button><button type="button" class="btn-primary" data-on-click="${_on('_lnkPrint',k)}">${t('repPrintNow')}</button>`);
}
function _lnkSave(k){
  const x=_lnkOf(k);if(!x||!window.qrcode)return;
  const W=768,tx=(y,s,v,ar)=>`<text x="${W/2}" y="${y}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${s}" fill="#0b2018"${ar?' direction="rtl"':''}>${esc(v)}</text>`;
  const a=document.createElement('a'),svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${W+190}" viewBox="0 0 ${W} ${W+190}"><rect width="100%" height="100%" fill="#fff"/>${QR.svg(x.url,{size:W,margin:4})}${tx(W+40,40,x.en)}${tx(W+96,40,x.ar,1)}${tx(W+150,26,x.url.replace(/^https?:\/\//,'').replace(/\/$/,''))}</svg>`;
  a.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));a.download='qr-'+k.replace(/^p_/,'')+'.svg';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000);
}
// The sheet: one code large, or every address that is on, both names under each.
async function _lnkPrint(k){
  await _loadQrcode();if(!window.qrcode){toast(t('errSomethingWrong'),'error');return;}
  const l=(k?[_lnkOf(k)]:_lnkAll()).filter(x=>x&&!x.off);if(!l.length)return;
  if(k)closeConfirm();
  _openReport(_reportShell({rid:'links',kind:t('lnkSheet'),title:k?esc(_lnkNm(l[0])):'',body:`<div class="lnk-sheet${k?' lnk-one':''}">${l.map(x=>`<div class="lnk-c">${QR.svg(x.url,{size:k?420:170,margin:2})}<strong dir="ltr">${esc(x.en)}</strong><strong dir="rtl" lang="ar">${esc(x.ar)}</strong><span dir="ltr">${esc(x.url.replace(/^https?:\/\//,'').replace(/\/$/,''))}</span></div>`).join('')}</div>`}),1100,760);
}
