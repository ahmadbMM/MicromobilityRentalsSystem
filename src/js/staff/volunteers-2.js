function _vcNoScripts(html){return String(html||'').replace(_VC_SCRIPT_RE,'');}
async function _vcTemplate(){
  if(_vcTpl)return _vcTpl;
  const r=await fetch(location.origin+'/assets/certificate.html'+(CERT_HTML_V?'?v='+CERT_HTML_V:''));
  if(!r.ok)throw new Error('certificate template '+r.status);
  _vcTpl=_vcNoScripts(await r.text());
  return _vcTpl;
}
// The template's Mustache subset: {{key}} escaped, {{#key}}…{{/key}} kept while key is truthy.
function _vcFill(tpl,v){
  return tpl.replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g,(_,k,b)=>(v[k]?b:''))
            .replace(/\{\{(\w+)\}\}/g,(_,k)=>esc(v[k]==null?'':v[k]));
}
// The three lines the certificate prints, by gender (the owner, 2026-11-08: "make sure current
// certs be given and worded based on gender"). The database stamps these onto every certificate it
// issues (_vol_cert_words in migration 20261108220000) and the row is what a reprint uses; this
// copy prefills the custom form and prints a row issued before that migration. The two must say
// the same thing - tests/certificate-template.spec.ts holds them together.
const VC_WORDS={
  male:{lead:'This certificate is proudly presented to',recognition:'in recognition of his time, energy and commitment as a volunteer in',arabic_line:'تقديرًا لعطائه ومشاركته التطوعية في المبادرة'},
  female:{lead:'This certificate is proudly presented to',recognition:'in recognition of her time, energy and commitment as a volunteer in',arabic_line:'تقديرًا لعطائها ومشاركتها التطوعية في المبادرة'},
  '':{lead:'This certificate is proudly presented to',recognition:'in recognition of their time, energy and commitment as a volunteer in',arabic_line:'تقديرًا للعطاء والمشاركة التطوعية في المبادرة'}
};
function _vcWords(gender){return VC_WORDS[gender==='male'||gender==='female'?gender:''];}
// SPEC.md, "Name size": a size from the name's length, then 1px at a time down to 32 until it is
// on one line, and only then may it wrap. Run on the certificate's own window once its fonts are
// in, because nothing but measuring says whether a name fits. The same pass scales the sheet on a
// window narrower than the page (a phone), which the stylesheet reads as --fit.
function _vcFit(doc){
  try{
    const el=doc.querySelector('.name');
    if(el){
      const n=String(el.textContent||'').trim().length;
      let px=n<=16?66:n<=22?56:n<=28?48:40;
      el.style.fontSize=px+'px';
      while(el.scrollWidth>el.clientWidth&&px>32){px-=1;el.style.fontSize=px+'px';}
      if(el.scrollWidth>el.clientWidth)el.classList.add('wrap');
    }
    // Amendment 7: long skills get smaller type, half a pixel at a time down to 11, until the body ends 16px above the
    // footer (measured before --fit scales the sheet).
    const body=doc.querySelector('.body'),foot=doc.querySelector('.footer'),sk=[...doc.querySelectorAll('.skills')];
    let fs=14;
    while(sk.length&&body&&foot&&foot.getBoundingClientRect().top-body.getBoundingClientRect().bottom<16&&fs>11){fs-=.5;sk.forEach(e=>{e.style.fontSize=fs+'px';});}
    const w=doc.documentElement.clientWidth||1123;
    doc.documentElement.style.setProperty('--fit',w<1123?String(Math.max(.25,Math.round(w/1123*1000)/1000)):'1');
  }catch(e){}
}
// "3 October 2026 – 8 November 2026", or the one day when a certificate covers one.
function _vcPeriod(a,b){
  const f=_n6vCertDay(a,'en-GB'),t_=_n6vCertDay(b,'en-GB');
  return !f?t_:!t_||f===t_?f:`${f} – ${t_}`;
}
// The KSA day a certificate was issued: issued_at comes as a UTC stamp, whose first ten characters are the day before
// for one issued 00:00-03:00 KSA (and every reprint of it said that day).
function _vcIssuedDay(at){const ms=Date.parse(at);return isFinite(ms)?_ksaYmd(ms):String(at||_ksaYmd(Date.now())).slice(0,10);}
// What the page prints, from a certificate row. A session certificate names the event and the day
// it was held; a period one puts the period where the event's name goes (the owner, 2026-11-08).
function _vcView(c){
  const sess=c.kind==='session'||c.kind==='custom',W=_vcWords(c.gender),cw=(c.words&&typeof c.words==='object')?c.words:{};
  const w={lead:cw.lead||W.lead,recognition:cw.recognition||W.recognition,arabic_line:cw.arabic_line||W.arabic_line};
  return{
    css:location.origin+'/certificate.css?v='+CERT_CSS_V,
    fonts:location.origin+'/fonts/fonts.css',
    doc_title:'Certificate of Volunteering'+(c.serial?' '+c.serial:''),
    print_label:t('repPrintNow'),
    volunteer_name:c.name||'',
    volunteer_name_ar:c.name_ar||'',
    // What this certificate was issued with, never what the app says today: a reprint in two years
    // must read as it did. A row from before the words were stored falls back to its gender.
    lead:w.lead,recognition:w.recognition,arabic_line:w.arabic_line,
    initiative_name:sess?(c.initiative||''):_vcPeriod(c.from,c.to),
    event_date:_n6vCertDay(sess?c.event_date:_vcIssuedDay(c.issued_at),'en-GB'),
    hours:+c.hours>0?_vmH(c.hours):'',
    certificate_no:c.serial||'',
    check_code:c.code||'',
    // The Saudi field set (certificate/SPEC.md, amendment 7, migration 20261111140000): what the certificate was issued
    // with, empty on a period one and on any from before; the issue date only when it is not the footer's date already;
    // the QR code of the address the code is checked at, drawn here (a PNG, the brand's black on its off-white).
    role:c.role||'',skills:c.skills||'',skills_ar:c.skills_ar||'',partner:c.partner||'',partner_ar:c.partner_ar||'',
    issued:(()=>{const d=_n6vCertDay(_vcIssuedDay(c.issued_at),'en-GB'),ev=_n6vCertDay(sess?c.event_date:_vcIssuedDay(c.issued_at),'en-GB');return d&&d!==ev?d:'';})(),
    qr:_vcQr(c.code)
  };
}
// The check address (volunteer_cert_check answers it on the portal, signed out) as a QR code on a canvas, the way tickets
// and receipts draw theirs (QR.paint): a PNG data URL for {{qr}}. Empty without a code or the QR library (_vcWarm loads it).
function _vcQr(code){
  if(!code||typeof qrcode==='undefined')return'';
  try{const cv=document.createElement('canvas');return QR.paint(cv,VOL_PORTAL+'/#check/'+encodeURIComponent(String(code)),{size:120,margin:2,k:3,dark:'#1A1919',light:'#FBF9F4'})?cv.toDataURL('image/png'):'';}catch(_){return'';}
}
// The template is read once per device and held, so the window opens while the tap that asked for
// it still counts as one (a popup blocker turns down a window opened long after). _vcWarm reads it
// when a volunteer's Manage opens, which is where both ways to a certificate start.
function _vcWarm(){_vcTemplate().catch(()=>{});_loadQrcode().catch(()=>{});}
async function _vcPrint(c){
  let tpl;
  try{[tpl]=await Promise.all([_vcTemplate(),_loadQrcode().catch(()=>{})]);}catch(e){toast(t('zwCertTplErr'),'error');return;}
  if(!_openReport(_vcFill(tpl,_vcView(c)),1180,880,undefined,_vcFit))toast(t('errConnection'),'error');
}
// No certificate row: the hours as they stand today, with no serial and nothing to check against.
// A database without migration 20261107131000 has no other kind. No name in Arabic either: that
// column is the server's to read (customers keeps column grants, and the desk does not sync
// name_ar), so it reaches a certificate only through one that was issued - which is every
// certificate a volunteer is actually given.
function _vmCert(id){
  const c=_vmCust(id),rows=(_vm().hours||[]).filter(h=>h.customer_id===id&&!h.voided_at);
  const d=rows.map(x=>x.worked_on).filter(Boolean).sort(),today=_ksaYmd(Date.now());
  _vcPrint({kind:'period',name:c.name||'',gender:c.gender,hours:_vmHoursOf(id),
            from:d[0]||today,to:d[d.length-1]||today,issued_at:today});
}
// ─ sessions ─
// A deleted session stays in S.sessions (status 'deleted'): Volunteers lists it only where it already holds a team or
// hours, so those stay within reach, and never offers to open it for volunteers (full review 2026-12-22).
function _vmSessKept(id){const W=_vm();return(W.shifts||[]).some(x=>x.session_id===id)||(W.hours||[]).some(h=>h.session_id===id&&!h.voided_at);}
function _vmSessLive(s){return !!s&&!s.cancelled_at&&(s.status!=='deleted'||_vmSessKept(s.id));}
function _vmSessRows(){
  const W=_vm(),today=_ksaYmd(Date.now()),map=new Map((W.sess||[]).map(w=>[w.session_id,w]));
  const all=(S.sessions||[]).filter(s=>_vmSessLive(s));
  const next=all.filter(s=>String(s.session_date||'')>=today).sort((a,b)=>String(a.session_date).localeCompare(String(b.session_date)));
  const past=all.filter(s=>String(s.session_date||'')<today&&map.has(s.id)).sort((a,b)=>String(b.session_date).localeCompare(String(a.session_date)));
  const on=all.filter(s=>_vmSwitchOn(map.get(s.id))).sort((a,b)=>String(a.session_date).localeCompare(String(b.session_date)));
  return{map,rows:W.sv==='on'?on:W.sv==='past'?past:next};
}
function _vmSessionsHtml(){
  const W=_vm(),{map,rows}=_vmSessRows();
  return`<div class="filter-row vx-hacts">${_vxSeg([['next',t('zvSessNext')],['on',t('zvSessOn')],['past',t('zvSessPast')]],W.sv,'_vmSessView')}${_can('export')&&rows.some(s=>map.has(s.id))?_vxBtn('btn-secondary','_vbOpenView',[],t('rrBuilderBtn'),'print'):''}</div>
    <div class="vx-card vx-list-card"><div class="vm-list">${rows.length?`<div class="vx-tbl vs-tbl"><div class="vx-row vx-th" aria-hidden="true"><span>${esc(t('zsOpp'))}</span><span>${esc(t('zvFStatus'))}</span><span>${esc(t('zvTeamUnit'))}</span><span>${esc(t('zsSoFar'))}</span><span></span></div>${rows.map(s=>_vmSessRow(s,map.get(s.id))).join('')}</div>`:_emptyState(t('zvNoSess'))}</div></div>`;
}
// One opportunity: its state, the team against what it needs, what is waiting, and the way to its shifts.
function _vmSessRow(s,w){
  const W=_vm(),on=_vmSwitchOn(w),shifts=(W.shifts||[]).filter(x=>x.session_id===s.id),team=shifts.filter(x=>x.status==='accepted'||x.status==='done').length,asked=shifts.filter(x=>x.status==='interested').length,resv=shifts.filter(x=>x.status==='reserve').length,duty=shifts.filter(x=>x.clock_in&&!x.clock_out).length,lead=shifts.find(x=>x.lead);
  const k=!w||!w.enabled?'off':!on?'ended':_vmOpenNow(w)?'open':'soon',lbl=_vmSessLabel(s.id),tm=_n6wSessTime(s.id);
  const st=k==='off'?t('zvSwOff'):k==='ended'?t('zvSwEnded'):k==='open'?t('zvSwOpen').replace('{0}',_vmWhen(w.closes_at)):t('zvSwSoon').replace('{0}',_vmWhen(w.opens_at));
  const gone=s.status==='deleted';
  const main=w&&w.enabled||gone?`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('zvTeam')+' · '+lbl)}" data-on-click="${_on("_vdOpenSess",s.id)}">${esc(t('zvTeam'))}</button>`
    :`<button type="button" class="btn-sm btn-green" aria-label="${esc(t('zvSessOnBtn')+' · '+lbl)}" data-on-click="${_on("_vsOpen",s.id)}">${esc(t('zvSessOnBtn'))}</button>`;
  const menu=_rowMenu('vs:'+s.id,[w&&w.enabled?{label:esc(t('zvSessEdit')),act:()=>_vsOpen(s.id)}:null,w&&!w.enabled&&!gone?{label:esc(t('zvTeam')),act:()=>_vdOpenSess(s.id)}:null,on?{label:esc(t('zvCopyLink')),act:()=>_vmCopyLink(s.id)}:null,w&&_can('export')?{label:esc(t('rrBuilderBtn')),act:()=>_vbOpen(s.id)}:null],lbl,lbl);
  return`<div class="vm-row-s vx-row vs-${k}" data-sess="${esc(s.id)}">
    <div class="vm-who"><b>${esc(_evName(s))}</b><div class="am-meta">${esc(shortDate(s.session_date||s.id))}${tm?` · <bdi>${esc(tm)}</bdi>`:''}</div></div>
    <div class="vm-st"><span class="vx-pill vx-o-${k}">${esc(st)}</span>${_vxWhoHtml(w)}</div>
    <div class="vm-num"><b dir="ltr">${team}${w&&w.needed?` / ${w.needed}`:''}</b> ${esc(t('zvTeamUnit'))}${w?_n6vNeedsHtml(s.id):''}${lead?`<div class="am-meta"><span class="vx-lead">${_vxLeadIc(12)} ${esc(_vmName(lead.customer_id))}</span></div>`:''}</div>
    <div class="vm-num">${asked?`<div><span class="vx-chip vx-c-ask">${esc(t('zvAskedN').replace('{0}',String(asked)))}</span></div>`:''}${resv?`<div class="am-meta">${esc(t('zvShReserve'))}: ${resv}</div>`:''}${duty?`<div class="am-meta">${esc(t('zvDutyNow').replace('{0}',String(duty)))}</div>`:''}${_n6wSessNums(s.id)}</div>
    <div class="vm-acts">${main}${menu}</div>
  </div>`;
}
function _vmCopyLink(id){
  const url=VOL_PORTAL+(id?'/#o/'+encodeURIComponent(id):'');
  try{navigator.clipboard.writeText(url).then(()=>toast(t('zvLinkCopied')),()=>toast(url));}catch(e){toast(url);}
}
function _vmSessView(k){_vm().sv=k;renderVolunteers();}
// The switch and everything under it: the same block in the session form (_vsfMount) and here.
function _vsfLocal(at){return at?new Date(+new Date(at)+108e5).toISOString().slice(0,16):'';}
function _vsfIso(v){return v?v+':00+03:00':null;}
function _vsfBlank(){const c=_vmCfg();return{sid:'',on:false,had:false,dirty:false,closes:'',opens:'',needed:c.needed||'',about:'',signup_open:true,caps:{...c.caps},hours_mode:c.hours_mode||'clock',fixed_hours:c.fixed_hours||'',roles:(c.roles||[]).join(', '),min_age:'',briefing:'',loaded:false,det:_vsfDetOf(null),ddirty:false,slots:[],keep:{},children:false};}
function _vsfFromRow(w){const c=_vsfBlank();return w?{...c,on:!!w.enabled,had:true,closes:_vsfLocal(w.closes_at),opens:_vsfLocal(w.opens_at),needed:w.needed||'',about:w.about||'',signup_open:w.signup_open!==false,caps:{...c.caps,...(w.caps||{})},hours_mode:w.hours_mode||'clock',fixed_hours:w.fixed_hours||'',slots:(w.role_needs||[]).filter(n=>n&&n.from).map(n=>({slot:n.slot,name:n.name,needed:n.needed,from:_vsfLocal(n.from),to:_vsfLocal(n.to)})),keep:Object.fromEntries((w.role_needs||[]).filter(n=>n&&n.slot&&!n.from).map(n=>[n.name,n.slot])),children:!!w.children,roles:(w.roles||[]).filter(r=>!(w.role_needs||[]).some(n=>n&&n.from&&n.name===r)||(w.role_needs||[]).some(n=>n&&!n.from&&n.name===r)).map(r=>{const n=(w.role_needs||[]).find(x=>x&&x.name===r&&!x.from);return n&&+n.needed>0?`${r}: ${n.needed}`:r;}).join(', '),min_age:w.min_age||'',briefing:w.briefing||'',det:_vsfDetOf(w)}:c;}
// When a session ends, for the default cut-off: the date and end time as they stand in the form, else the row.
function _vsfDefaultCut(F){
  const form=F.form==='new'?[S.newSessDate,S.newSessEndTime,S.newSessStartTime]:F.form==='edit'?[S.editSessDate,S.editSessEndTime,S.editSessStartTime]:null;
  const s=F.sid?_vmSess(F.sid):null,date=(form&&form[0])||(s&&s.session_date)||_ksaYmd(Date.now());
  const tm=String(((s&&parseSlots(s.bike_slots))||{})._time||'').split(/\s*[-–]\s*/);
  const raw=(form&&form[1])||tm[1]||'',st=(form&&form[2])||tm[0]||'',hhmm=/^\d\d:\d\d$/;
  const hm=hhmm.test(raw)?raw:'23:00';
  // A session that ends at or before it starts runs past midnight and ends the next day (as the calendar export reads
  // it): the cut-off on its own date fell before it began, and the volunteers' sign-up showed as ended.
  const mins=x=>Number(x.slice(0,2))*60+Number(x.slice(3,5)),next=hhmm.test(raw)&&hhmm.test(st)&&mins(raw)<=mins(st)?864e5:0;
  const ms=Date.parse(`${String(date).slice(0,10)}T${hm}:00+03:00`)+next+(Number(_vmCfg().cut_after_min)||0)*6e4;
  return isFinite(ms)?_vsfLocal(ms):'';
}
function _vsfHtml(F){
  const blood=F.sid?_isBlood(_vmSess(F.sid)):F.form==='new'&&S.newSessEvent==='blood';
  const tick=(k,lbl)=>`<label class="vm-tick"><input type="checkbox"${F.caps[k]?' checked':''} data-on-change="${_on("_vsfCap",k,_P("checked"))}"><span>${esc(lbl)}</span></label>`;
  return`<label class="vm-switch"><input type="checkbox" class="web-toggle" id="vsf-on"${F.on?' checked':''} data-on-change="${_on("_vsfOn",_P("checked"))}"><span><b>${esc(t('zfSwitch'))}</b><span class="am-meta vm-block">${esc(t('zfSwitchHint'))}</span></span></label>
  ${F.on?`<div class="vm-form">
    <label class="vm-full">${esc(t('zfCut'))}<input id="vsf-closes" type="datetime-local" required value="${esc(F.closes)}" data-on-input="${_on("_vsfSet","closes",_P("value"))}"><span class="am-meta">${esc(t('zfCutHint'))}</span></label>
    <label>${esc(t('zfOpens'))}<input id="vsf-opens" type="datetime-local" value="${esc(F.opens)}" data-on-input="${_on("_vsfSet","opens",_P("value"))}"><span class="am-meta">${esc(t('zfOpensHint'))}</span></label>
    <label>${esc(t('zfNeeded'))}<input id="vsf-needed" type="text" data-num inputmode="numeric" min="1" max="1000" value="${esc(F.needed)}" data-on-input="${_on("_vsfSet","needed",_P("value"))}"></label>
    <label>${esc(t('zfMinAge'))}<input id="vsf-age" type="text" data-num inputmode="numeric" min="1" max="99" value="${esc(F.min_age)}" data-on-input="${_on("_vsfSet","min_age",_P("value"))}"></label>
    <label>${esc(t('zfHours'))}<select id="vsf-hours" data-on-change="${_on("_vsfHoursMode",_P("value"))}"><option value="clock"${F.hours_mode==='clock'?' selected':''}>${esc(t('zfHoursClock'))}</option><option value="fixed"${F.hours_mode==='fixed'?' selected':''}>${esc(t('zfHoursFixed'))}</option><option value="none"${F.hours_mode==='none'?' selected':''}>${esc(t('zfHoursNone'))}</option></select></label>
    ${F.hours_mode==='fixed'?`<label>${esc(t('zfFixed'))}<input id="vsf-fixed" type="text" data-num inputmode="decimal" step="0.25" min="0.25" max="24" value="${esc(F.fixed_hours)}" data-on-input="${_on("_vsfSet","fixed_hours",_P("value"))}"></label>`:''}
    <label class="vm-full">${esc(t('zfRoles'))}<input id="vsf-roles" type="text" maxlength="400" value="${esc(F.roles)}" data-on-input="${_on("_vsfSet","roles",_P("value"))}"><span class="am-meta">${esc(t('zfRolesHint'))}</span></label>
    ${_vsfSlotsHtml(F)}
    <label class="vm-full">${esc(t('zfAbout'))}<textarea id="vsf-about" rows="3" maxlength="2000" data-on-input="${_on("_vsfSet","about",_P("value"))}">${esc(F.about)}</textarea><span class="am-meta">${esc(t('zfAboutHint'))}</span></label>
    <label class="vm-full">${esc(t('zfBriefing'))}<textarea id="vsf-brief" rows="3" maxlength="2000" data-on-input="${_on("_vsfSet","briefing",_P("value"))}">${esc(F.briefing)}</textarea></label>
  </div>
  <div class="vm-ticks"><span class="vm-ticks-h">${esc(t('zfCan'))}</span>
    ${tick('checkin',t('zfCanCheckin'))}${tick('undo',t('zfCanUndo'))}${blood?tick('donated',t('zfCanDonated')):''}${tick('list',t('zfCanList'))}${tick('phone',t('zfCanPhone'))}${tick('details',t('zfCanDetails'))}${tick('counts',t('zfCanCounts'))}
    <label class="vm-tick"><input type="checkbox"${F.signup_open?' checked':''} data-on-change="${_on("_vsfSignup",_P("checked"))}"><span>${esc(t('zfSignup'))}</span></label>
  </div>${_vsfDetHtml(F)}`:''}`;
}
// What a volunteer needs before the day (the volunteer enhancements, 2026-11-11, migration 20261111140000): where to meet and
// its map, what to wear or bring, what we provide, the T-shirt pickup, how demanding it is, the staff contact on the day (never
// another volunteer, D7), the partner, the skills printed on certificates, and who may join (D12: women or men only). The
// portal shows them; saved through staff_volunteer_details_save once the session itself is (_vsfDetSave).
const VSF_DET=['meet_point','meet_map','bring','provided','shirt_pickup','demands','contact_name','contact_phone','partner','partner_ar','skills','skills_ar','gender'];
function _vsfDetOf(w){return Object.fromEntries(VSF_DET.map(k=>[k,w&&w[k]!=null?String(w[k]):'']));}
function _vsfDetHtml(F){
  const d=F.det||_vsfDetOf(null);
  const f=(k,lbl,max,o)=>{o=o||{};const a=`id="vsf-d-${k.replace(/_/g,'-')}" maxlength="${max}"${o.dir?` dir="${o.dir}"`:''}${o.lang?` lang="${o.lang}"`:''}${o.ph?` placeholder="${esc(o.ph)}"`:''} data-on-input="${_on("_vsfDet",k,_P("value"))}"`;
    return`<label${o.full?' class="vm-full"':''}>${esc(lbl)}${o.area?`<textarea ${a} rows="2">${esc(d[k])}</textarea>`:`<input type="${o.type||'text'}" ${a} value="${esc(d[k])}">`}</label>`;};
  return`<h3 class="vm-h">${esc(t('zfDetT'))}</h3><div class="vm-form vsf-det">
    ${f('meet_point',t('zfMeet'),200)}${f('meet_map',t('zfMap'),500,{type:'url',dir:'ltr',ph:'https://'})}
    ${f('bring',t('zfBring'),500,{full:1,area:1})}
    ${f('provided',t('zfProvided'),300)}${f('shirt_pickup',t('zfShirtPick'),200)}
    ${f('demands',t('zfDemands'),300,{full:1})}
    ${f('contact_name',t('zfContact'),80)}${f('contact_phone',t('zfContactPh'),20,{type:'tel',dir:'ltr'})}
    ${f('partner',t('zfPartner'),120)}${f('partner_ar',t('zfPartnerAr'),120,{dir:'rtl',lang:'ar'})}
    ${f('skills',t('zfSkills'),200,{full:1})}${f('skills_ar',t('zfSkillsAr'),200,{full:1,dir:'rtl',lang:'ar'})}
    <label>${esc(t('zfWho'))}<select id="vsf-d-gender" data-on-change="${_on("_vsfDet","gender",_P("value"))}">${[['','zfWhoAll'],['female','zfWhoF'],['male','zfWhoM']].map(([v,k])=>`<option value="${v}"${d.gender===v?' selected':''}>${esc(t(k))}</option>`).join('')}</select></label>
  </div>${_vm26Any()?`<label class="vm-tick"><input type="checkbox" id="vsf-kids"${F.children?' checked':''} data-on-change="${_on('_vsfKids',_P('checked'))}"><span>${esc(t('zfKids'))}</span></label>`:''}`;
}
function _vsfDet(k,v){const F=S._vsf;if(!F)return;(F.det||(F.det=_vsfDetOf(null)))[k]=String(v==null?'':v);F.ddirty=true;F.dirty=true;}
// A detail the save refused: said under its field (marked, focused), and in the error bar; '' clears the last one.
function _vsfDetErr(k){
  document.querySelectorAll('.vsf-det .vsf-err').forEach(e=>e.remove());
  document.querySelectorAll('.vsf-det [aria-invalid]').forEach(e=>e.removeAttribute('aria-invalid'));
  if(!k)return true;
  const msg=t(k==='meet_map'?'zfMapBad':k==='contact_phone'?'zfPhoneBad':'zfDetBad'),el=document.getElementById('vsf-d-'+String(k).replace(/_/g,'-'));
  if(el){el.setAttribute('aria-invalid','true');el.insertAdjacentHTML('afterend',`<span class="vsf-err" role="alert">${esc(msg)}</span>`);try{el.focus();}catch(_){}}
  toast(msg,'error');
  return false;
}
// All thirteen go together, trimmed ('' clears one); the answer is laid over the row the page holds.
async function _vsfDetSave(sid,F){
  const d={};VSF_DET.forEach(k=>{d[k]=String((F.det||{})[k]||'').trim();});
  if(_vm26Any())d.children=!!F.children;
  _vsfDetErr('');
  if(d.contact_phone)d.contact_phone=_staffPhoneE164(d.contact_phone)||d.contact_phone;
  if(d.meet_map&&!/^https:\/\/[^\s<>"]+$/.test(d.meet_map))return _vsfDetErr('meet_map');
  if(d.contact_phone&&(!/^[0-9+() -]+$/.test(d.contact_phone)||d.contact_phone.replace(/\D/g,'').length<7))return _vsfDetErr('contact_phone');
  const r=await _n6wCall('staff_volunteer_details_save',{p_session:sid,p_data:d});
  if(r.error){
    if(_n6wAbsent(r.error)){toast(t('zwNeedsDb'),'info');return true;}
    try{_logError('staff_volunteer_details_save: '+(r.error.message||''),'volunteers',true);}catch(_){}
    if(/BAD_INPUT/.test(String(r.error.message||'')))return _vsfDetErr(VSF_DET.includes(r.error.details)?r.error.details:'?');
    toast(t('errConnection'),'error');return false;
  }
  const got=(r.data&&r.data.details)||d,w=(_vm().sess||[]).find(x=>x.session_id===sid);
  if(w){VSF_DET.forEach(k=>{w[k]=got[k]==null||got[k]===''?null:got[k];});if('children' in got)w.children=!!got.children;_vm().rev++;}
  return true;
}
function _vsfPaint(){const h=document.getElementById('vsf-host'),F=S._vsf;if(h&&F)h.innerHTML=_vsfHtml(F);}
function _vsfSet(k,v){const F=S._vsf;if(!F)return;F[k]=v;F.dirty=true;(F.typed||(F.typed={}))[k]=true;if(k==='closes')F.cutAuto=false;}
function _vsfCap(k,v){const F=S._vsf;if(!F)return;F.caps[k]=!!v;F.dirty=true;}
function _vsfSignup(v){const F=S._vsf;if(!F)return;F.signup_open=!!v;F.dirty=true;}
function _vsfOn(v){const F=S._vsf;if(!F)return;F.on=!!v;F.dirty=true;if(F.on&&!F.closes){F.closes=_vsfDefaultCut(F);F.cutAuto=true;}_vsfPaint();}
// The cut-off goes with the session's day (bug hunt 2026-11-11). While it is still the default it is worked out again from the
// form's date and times: the switch often goes on before a date is picked, and the default was today's. In the edit form the
// cut-off and opening read from the row move with the date by as many days, as staff_move_session moves the saved ones (a save
// of this block wrote the old day's back over them). A time staff typed is theirs and stays.
function _vsfFollow(F){
  if(!F||F.form==='dlg')return;
  if(F.on&&F.cutAuto)F.closes=_vsfDefaultCut(F);
  const day=F.form==='edit'?String(S.editSessDate||'').slice(0,10):'';
  if(!F.day||!/^\d{4}-\d\d-\d\d$/.test(day)||day===F.day)return;
  const d=Date.parse(day)-Date.parse(F.day);F.day=day;
  const mv=k=>{if(F[k]&&!(F.typed||{})[k]&&!(k==='closes'&&F.cutAuto))F[k]=_vsfLocal(Date.parse(F[k]+':00+03:00')+d);};
  mv('closes');mv('opens');F.slots.forEach(n=>['from','to'].forEach(k=>{if(n[k])n[k]=_vsfLocal(Date.parse(n[k]+':00+03:00')+d);}));
}
// What the server or the details' save would refuse in the block, asked before a session form writes anything (bug hunt
// 2026-11-11): it was refused only after the session was made or changed, and the form closed with what was typed in it.
function _vsfCheck(F){
  if(!F||!F.on)return true;
  _vsfFollow(F);
  const no=(k,id)=>{toast(t(k),'error');const el=document.getElementById(id);if(el){el.setAttribute('aria-invalid','true');try{el.focus();}catch(_){}}return false;};
  if(!F.closes)return no('zfNeedCut','vsf-closes');
  if(F.opens&&F.opens>=F.closes)return no('zfCutBeforeOpen','vsf-opens');
  if(!_vsfSlotsOk(F))return false;
  const fh=Number(F.fixed_hours);
  if(F.hours_mode==='fixed'&&!(fh>0&&fh<=24))return no('zvErrHours','vsf-fixed');
  if(F.ddirty){
    const d=F.det||{},map=String(d.meet_map||'').trim(),p0=String(d.contact_phone||'').trim(),ph=p0&&(_staffPhoneE164(p0)||p0);
    if(map&&!/^https:\/\/[^\s<>"]+$/.test(map))return no('zfMapBad','vsf-d-meet-map');
    if(ph&&(!/^[0-9+() -]+$/.test(ph)||ph.replace(/\D/g,'').length<7))return no('zfPhoneBad','vsf-d-contact-phone');
  }
  return true;
}
function _vsfHoursMode(v){const F=S._vsf;if(!F)return;F.hours_mode=v;F.dirty=true;_vsfPaint();}
// The session forms ask for this block once they have drawn: an empty #vsf-host, filled from here. The form's other
// repaints keep what was typed (S._vsf). sid '' is a new session.
async function _vsfMount(sid,form){
  const W=_vm();
  if(!W.rows&&!W.missing)await _vmLoad();
  if(W.missing){S._vsf=null;return;}
  if(!S._vsf||S._vsf.sid!==(sid||'')||S._vsf.form!==form){
    const w=sid?(W.sess||[]).find(x=>x.session_id===sid):null;
    S._vsf={..._vsfFromRow(w),sid:sid||'',form,day:form==='edit'?String((_vmSess(sid)||{}).session_date||sid||'').slice(0,10):''}; // the day its times were read on (_vsfFollow)
  }
  _vsfFollow(S._vsf);
  _vsfPaint();
}
function _vsfForget(){S._vsf=null;}
// Saved after the session itself: the session id may be new, and a repeat makes several, each cut-off moved by its date.
async function _vsfSave(sid,form){
  const F=S._vsf;if(!F||F.form!==form||!F.dirty||(!F.on&&!F.had))return true;
  _vsfFollow(F);
  const base=form==='new'?String(S._vsfBase||S.newSessDate||''):'',d=form==='new'&&base?(Date.parse(String(_vmSess(sid)?.session_date||sid).slice(0,10))-Date.parse(base.slice(0,10))):0;
  const shift=v=>v?new Date(Date.parse(v+':00+03:00')+(d||0)).toISOString():null;
  const num=v=>v===''||v==null?null:Number(v);
  const r=await _vmRpc('staff_volunteer_session_save',{p_session:sid,p_enabled:F.on,p_closes:shift(F.closes),p_opens:shift(F.opens),p_needed:num(F.needed),p_about:F.about||null,p_briefing:F.briefing||null,p_signup_open:!!F.signup_open,p_caps:F.caps,p_hours_mode:F.hours_mode,p_fixed_hours:F.hours_mode==='fixed'?num(F.fixed_hours):null,p_roles:[...new Set([..._n6vRolesParse(F.roles).map(x=>x.name),...F.slots.map(n=>n.name.trim())])],p_min_age:num(F.min_age)});
  if(!r)return false;
  // How many each role needs (VL10), once the database has the column: "Check-in desk: 3".
  const needs=[...F.slots.map(n=>({slot:n.slot,name:n.name.trim(),needed:+n.needed,from:shift(n.from),to:shift(n.to)})),..._n6vRolesParse(F.roles).filter(x=>x.needed>0).map(x=>F.keep[x.name]?{...x,slot:F.keep[x.name]}:x)],had=((_vm().sess||[]).find(x=>x.session_id===sid)||{}).role_needs;
  if(_n6vV2()&&(needs.length||(had&&had.length))&&!await _vmRpc('staff_volunteer_roles_save',{p_session:sid,p_needs:needs}))return false;
  return F.on&&F.ddirty?_vsfDetSave(sid,F):true;
}
function _vsOpen(sid){
  const W=_vm(),w=(W.sess||[]).find(x=>x.session_id===sid);
  S._vsf={..._vsfFromRow(w),sid,form:'dlg'};
  if(!w){S._vsf.on=true;S._vsf.dirty=true;S._vsf.closes=_vsfDefaultCut(S._vsf);}
  _vmDlg(_vmSessLabel(sid),`<div id="vsf-host">${_vsfHtml(S._vsf)}</div><div class="ss-form-acts"><button type="button" class="btn-primary" data-on-click="${_on("_vsDlgSave",sid)}">${esc(t('saveBtn'))}</button></div>`,true);
}
async function _vsDlgSave(sid){
  const F=S._vsf;if(F&&F.on&&!F.closes){toast(t('zfNeedCut'),'error');return;}
  if(F&&F.on&&F.opens&&F.opens>=F.closes){toast(t('zfCutBeforeOpen'),'error');return;}
  if(F&&!_vsfSlotsOk(F))return;
  if(await _vsfSave(sid,'dlg')){toast(t('zvSaved'));S._vsf=null;closeConfirm();renderVolunteers();}
}
// ─ shifts: one session's volunteers, run like the Bookings page (the owner, 2026-11-06) ─
// Pick a session, see its team with their state, check them in and out, give hours, add anyone by hand.
function _vrSuggest(w,x){
  if(!w||!['accepted','done'].includes(x.status))return'';
  if(w.hours_mode==='none')return'';
  if(w.hours_mode==='fixed'){ // with time slots, the length of the ones taken
    const h=_vmSlots(w).filter(n=>n.from&&(x.slots||[]).includes(n.slot)).reduce((a,n)=>a+(Date.parse(n.to)-Date.parse(n.from))/36e5,0);
    return h>0?String(Math.min(24,Math.round(h*4)/4)):w.fixed_hours?String(w.fixed_hours):'';
  }
  if(!x.clock_in)return'';
  const end=Math.min(x.clock_out?+new Date(x.clock_out):Date.now(),+new Date(w.closes_at)); // still on shift: until now
  const h=(end-+new Date(x.clock_in))/36e5;
  return h>0?String(Math.max(.25,Math.round(h*4)/4)):'';
}
async function _vrDecide(sid,ids,st,done,role){
  const args={p_session:sid,p_customers:ids,p_status:st};if(role)args.p_role=role;
  const r=await _vmRpc('staff_volunteer_decide',args,null,true);
  if(!r)return r;
  // Who was left out, and why (VL05): paused or removed, access ended; the accepted who still have to accept the agreement.
  const exp=+r.expired||0,other=(+r.skipped||0)-exp;
  if(other>0)toast(t('zvSkipped').replace('{0}',String(other)),'error');
  if(exp>0)toast(t('zvSkippedExp').replace('{0}',String(exp)),'error');
  if(+r.unagreed>0)toast(t('zvUnagreed').replace('{0}',String(r.unagreed)),'info');
  // Nobody left out: the rows are put right here; otherwise the session's team is read again.
  if(!r.skipped)_n6vPatchDecide(sid,ids,st,role);else await _n6vSessRead(sid,false);
  done(r);
  return r;
}
function _n6vPatchDecide(sid,ids,st,role){
  const W=_vm(),now=new Date().toISOString();
  ids.forEach(cid=>{
    const x=_vdOne(sid,cid);
    if(!x)W.shifts=[...(W.shifts||[]),{id:'l-'+sid+'-'+cid,session_id:sid,customer_id:cid,status:st,role:role||null,decided_at:now,created_at:now,updated_at:now}];
    else if(st==='accepted'||!x.clock_in){if(x.status!==st){x.decline_reason=null;x.withdraw_reason=null;}x.status=st;if(role)x.role=role;x.decided_at=now;}
    if(st==='accepted'){const v=(W.rows||[]).find(r=>r.customer_id===cid);if(!v)W.rows=[...(W.rows||[]),{customer_id:cid,status:'active',tags:[],created_at:now}];else if(v.status==='applied')v.status='active';}
  });
  W.shifts=(W.shifts||[]).slice();W.rev++;
}
// The role someone asked for, when the session has it (VL10): accepting puts them on it.
function _n6vPrefRole(sid,cid){const w=_vdW(sid),x=_vdOne(sid,cid),r=x&&x.pref_role;return r&&w&&(w.roles||[]).includes(r)?r:null;}
// The staff half of the portal's newer parts (portals-1 to 7, migration 20261226130000): nothing of them shows before it.
function _vm26(w){return !!w&&'arrival_code' in w;}
function _vm26Any(){return(_vm().sess||[]).some(_vm26);}
function _vmSlots(w){return((w&&w.role_needs)||[]).filter(n=>n&&n.slot);}
function _vmSlotTxt(n){return esc(n.name)+(n.from?` <bdi>${esc(_bdgDay(n.from)===_bdgDay(n.to)?_vmWhen(n.from)+' - '+_tkHm(n.to):_vmWhen(n.from)+' - '+_vmWhen(n.to))}</bdi>`:'');}
function _vxSlotsHtml(w,x){const L=_vmSlots(w).filter(n=>(x.slots||[]).includes(n.slot));return L.map(n=>`<span class="vx-role vx-slot">${_vmSlotTxt(n)}</span>`).join('');}
// Who is under 18 on the day, with the parent or guardian who agreed (never on a desk that sees first names only).
function _vmMinRead(sid,w){
  const M=S._vmMin||(S._vmMin={}),m=M[sid];if(!_vm26(w)||S._piiMin||m&&Date.now()-m.at<6e4)return;
  M[sid]={at:Date.now(),L:(m&&m.L)||[]};
  _n6wCall('staff_volunteer_minors',{p_session:sid}).then(r=>{const L=Array.isArray(r.data)?r.data:null;if(!L||JSON.stringify(L)===JSON.stringify(M[sid].L))return;M[sid].L=L;_vm().rev++;if(S.view==='staff'&&S.staffTab==='volunteers')renderVolunteers();});
}
function _vmMinor(sid,cid){const m=(S._vmMin||{})[sid];return m&&m.L.find(x=>x.customer_id===cid)||null;}
function _vxMinorHtml(sid,cid){const g=_vmMinor(sid,cid);return g?`<div class="vx-minor"><span class="vx-chip vx-c-no">${esc(t('zvMinor'))}</span>${g.phone?` <span class="am-meta">${esc(t('zvGuardian'))}: <bdi>${esc(g.name)}</bdi> <a href="tel:${esc(g.phone)}"><bdi dir="ltr">${esc(g.phone)}</bdi></a></span>`:''}</div>`:'';}
// The arrival code: a QR and its letters to show at the desk; the portal checks nobody in without it while it is on.
function _vmArr(sid){
  const w=_vdW(sid);if(!w)return;
  const c=w.arrival_code,b=(cls,on,k)=>`<button type="button" class="${cls}" data-on-click="${_on('_vmArrGo',sid,on)}">${esc(t(k))}</button>`;
  _vmDlg(`${t('zdArr')} · ${_vmSessLabel(sid)}`,(c?`<div class="vm-arr"><canvas role="img" aria-label="${esc(t('zdArr'))}"></canvas><b dir="ltr">${esc(c)}</b></div>`:'')+`<div class="ss-form-acts">${c?b('btn-secondary',true,'zdArrNew')+b('btn-secondary',false,'zdArrOff'):b('btn-primary',true,'zdArrOn')}</div>`);
  if(c)_loadQrcode().then(()=>{const cv=document.querySelector('#confirm-modal .vm-arr canvas');if(cv&&window.qrcode)QR.paint(cv,'MMV-ARRIVE-'+c,{size:240,margin:2,pad:6});}).catch(()=>{});
}
async function _vmArrGo(sid,on){
  const r=await _vmRpc('staff_volunteer_arrival',{p_session:sid,p_on:on},null,true),w=_vdW(sid);if(!r||!w)return;
  w.arrival_code=r.arrival_code||null;_vm().rev++;renderVolunteers();_vmArr(sid);
}
// The time slots in the opportunity's settings: a role, from, to and how many (portals-6).
function _vsfSlotsHtml(F){
  if(!_vm26Any())return'';
  const f=(i,k,lbl,type,v,x)=>`<label>${esc(t(lbl))}<input type="${type}" id="vsf-sl-${i}-${k}" value="${esc(String(v||''))}"${x||''} data-on-input="${_on('_vsfSlot',i,k,_P('value'))}"></label>`;
  return`<div class="vm-full vsf-slots" role="group" aria-label="${esc(t('zfSlots'))}"><span class="vm-ticks-h">${esc(t('zfSlots'))}</span>${(F.slots||[]).map((n,i)=>`<div class="vsf-slot">${f(i,'name','zvRole','text',n.name,' maxlength="40"')}${f(i,'needed','zfNeeded','number',n.needed,' min="1" max="1000"')}${f(i,'from','zfSlotFrom','datetime-local',n.from)}${f(i,'to','zfSlotTo','datetime-local',n.to)}
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_vsfSlotDrop',i)}">${esc(t('zfSlotDrop'))}</button></div>`).join('')}
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_vsfSlotAdd')}">${esc(t('zfSlotAdd'))}</button></div>`;
}
function _vsfSlot(i,k,v){const F=S._vsf;if(!F||!F.slots[i])return;F.slots[i][k]=v;F.dirty=true;}
function _vsfSlotDrop(i){const F=S._vsf;if(!F)return;F.slots.splice(i,1);F.dirty=true;_vsfPaint();}
function _vsfSlotAdd(){
  const F=S._vsf;if(!F)return;const p=F.slots[F.slots.length-1];
  F.slots.push({slot:'',name:p?p.name:'',needed:p?p.needed:1,from:p?p.to:F.opens||'',to:''});F.dirty=true;_vsfPaint();
  document.getElementById(`vsf-sl-${F.slots.length-1}-name`)?.focus();
}
// Each slot whole and inside the opportunity's own times, before anything is saved.
function _vsfSlotsOk(F){
  const i=(F.slots||[]).findIndex(n=>!String(n.name).trim()||!(+n.needed>0)||!n.from||!n.to||n.to<=n.from||F.opens&&n.from<F.opens||n.to>F.closes);
  if(!F.on||i<0)return true;
  toast(t('zfSlotBad'),'error');document.getElementById(`vsf-sl-${i}-${String(F.slots[i].name).trim()?'from':'name'}`)?.focus();
  return false;
}
function _vsfKids(v){const F=S._vsf;if(!F)return;F.children=!!v;F.ddirty=true;F.dirty=true;}
// How many each role needs and how many are on it (VL10).
function _n6vNeeds(sid){const w=_vdW(sid),all=_vdAll(sid);return((w&&w.role_needs)||[]).filter(n=>n&&n.name&&+n.needed>0).map(n=>({name:n.name,needed:+n.needed,slot:n.slot,from:n.from,to:n.to,filled:all.filter(x=>['accepted','done'].includes(x.status)&&(n.slot?(x.slots||[]).includes(n.slot):x.role===n.name)).length}));}
function _n6vNeedsHtml(sid){const L=_n6vNeeds(sid);return L.length?`<div class="vx-tags n6v-needs">${L.map(n=>`<span class="vx-chip ${n.filled>=n.needed?'vx-c-yes':'vx-c-no'}">${_vmSlotTxt(n)} ${n.filled}/${n.needed}</span>`).join('')}</div>`:'';}
function _n6vV2(){return(_vm().sess||[]).some(w=>w&&'role_needs' in w);}
function _n6vRolesParse(v){return String(v||'').split(',').map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^(.*?)\s*:\s*(\d{1,4})$/);return m?{name:m[1].trim().slice(0,40),needed:+m[2]}:{name:x.slice(0,40),needed:0};}).filter(x=>x.name);}
// End the shift (VL07): after the cut-off, everyone on duty out at the cut-off, the accepted who never came marked, then the hours.
function _n6vEndOpen(sid){
  const all=_vdAll(sid),w=_vdW(sid),inN=all.filter(x=>_vdState(x)==='in').length,wait=all.filter(x=>_vdState(x)==='wait').length;
  confirmDialog({title:t('zdEndShift'),body:esc(t('zdEndQ').replace('{0}',String(inN)).replace('{1}',_vmWhen(w&&w.closes_at)).replace('{2}',String(wait))),confirmLabel:esc(t('zdEndShift')),confirmClass:'btn-primary',onConfirm:()=>_n6vEndGo(sid)});
}
async function _n6vEndGo(sid){
  const w=_vdW(sid);if(!w)return;
  const cut=+new Date(w.closes_at),all=_vdAll(sid),ins=all.filter(x=>_vdState(x)==='in'),waits=all.filter(x=>_vdState(x)==='wait');
  const outAt=x=>new Date(Math.max(cut,+new Date(x.clock_in)+6e4)).toISOString();
  let r;try{r=await sb.rpc('staff_volunteer_end',{p_session:sid});}catch(e){r={error:e};}
  const m=String(r.error&&r.error.message||'');
  if(r.error&&!(r.error.code==='PGRST202'||/schema cache|Could not find the function/.test(m))){toast(t(/VOL_NOT_ENDED/.test(m)?'zdErrNotEnded':/FORBIDDEN/.test(m)?'zvErrForbidden':'errConnection'),'error');try{_logError('staff_volunteer_end: '+m,'volunteers',true);}catch(_){}return;}
  if(r.error){ // a database from before the end-of-shift function: one person at a time
    for(const x of ins)if(!await _vmRpc('staff_volunteer_shift_times',{p_session:sid,p_customer:x.customer_id,p_in:x.clock_in,p_out:outAt(x)},null,true))return;
    for(const x of waits)if(!await _vmRpc('staff_volunteer_shift_save',{p_session:sid,p_customer:x.customer_id,p_status:'no_show'},null,true))return;
  }
  ins.forEach(x=>{x.clock_out=outAt(x);});waits.forEach(x=>{x.status='no_show';});
  const W=_vm();W.shifts=(W.shifts||[]).slice();W.rev++;
  if(!r.error)await _n6vSessRead(sid,false); // the times it filled in: the planned leave, the slot's end or the cut-off (portals-4)
  toast(t('zdEnded').replace('{0}',String(ins.length)).replace('{1}',String(waits.length)));
  if(_vdToGive(sid).length)_vdGiveOpen(sid);else renderVolunteers();
}
// "Accept every active volunteer" asks first (VL04): how many, which tag, which role, only those who accepted the agreement.
function _n6vAllIds(){
  const A=S._n6vAll,W=_vm(),today=_ksaYmd(Date.now());if(!A)return{ids:[],exp:0};let exp=0;
  const ids=(W.rows||[]).filter(v=>{
    if(v.status!=='active'||_vdOne(A.sid,v.customer_id))return false;
    if(A.tag&&!(v.tags||[]).includes(A.tag))return false;
    if(A.agreed&&!_vmAgreed(v))return false;
    if(v.expires_on&&v.expires_on<today){exp++;return false;}
    return true;
  }).map(v=>v.customer_id);
  return{ids,exp};
}
function _n6vAllSet(k,v){if(!S._n6vAll)return;S._n6vAll[k]=k==='agreed'?!!v:String(v||'');_n6vAllPaint();}
function _n6vAllPaint(){
  const{ids,exp}=_n6vAllIds(),n=document.getElementById('vd-all-n'),b=document.getElementById('vd-all-go');
  if(n)n.textContent=_tnk('zvAllCount',ids.length).replace('{0}',String(ids.length))+(exp?' '+t('zvAllExp').replace('{0}',String(exp)):'');
  if(b){b.textContent=t('zvAllGo').replace('{0}',String(ids.length));b.disabled=!ids.length;}
}
async function _n6vAllGo(){
  const A=S._n6vAll,{ids}=_n6vAllIds();if(!A||!ids.length)return;
  const r=await _vrDecide(A.sid,ids,'accepted',()=>{},A.role||null);
  if(r){toast(t('zvAdded'));S._n6vAll=null;closeConfirm();renderVolunteers();}
}
// Undoing a check-in or check-out of someone already given the session's hours offers to cancel those too (VL06).
function _n6vLiveAward(sid,cid){return(_vm().hours||[]).filter(h=>h.session_id===sid&&h.customer_id===cid&&h.source==='session'&&!h.voided_at);}
function _n6vUndoAsk(sid,cid,kind){
  const L=_n6vLiveAward(sid,cid);if(!L.length)return false;
  _vmDlg(t('zdUndoAwardT'),`<p>${esc(_tnk('zdUndoAwardQ',_vmH(L.reduce((a,h)=>a+(+h.hours||0),0)),1).replace('{0}',_vmName(cid)).replace('{1}',_vmH(L.reduce((a,h)=>a+(+h.hours||0),0))))}</p>
    <div class="ss-form-acts"><button type="button" class="btn-primary" data-on-click="${_on("_n6vUndoGo",sid,cid,kind,true)}">${esc(t('zdUndoAndCancel'))}</button><button type="button" class="btn-secondary" data-on-click="${_on("_n6vUndoGo",sid,cid,kind,false)}">${esc(t('zdUndoKeep'))}</button></div>`);
  return true;
}
async function _n6vUndoGo(sid,cid,kind,cancel){
  if(cancel){let tot=null;for(const h of _n6vLiveAward(sid,cid)){const r=await _vmRpc('staff_volunteer_hours_void',{p_id:h.id},null,true);if(!r)return;h.voided_at=new Date().toISOString();if(r.total!=null&&isFinite(+r.total))tot=+r.total;}
    // The account's total as the void left it (its answer): taking _vdGiven off after the rows were marked void took off
    // what was left on the session, usually nothing.
    const W=_vm();if(W.tot&&tot!=null)W.tot.set(String(cid),Math.max(0,tot));else await _n6vTotRead([String(cid)]);
    W.hours=(W.hours||[]).slice();W.rev++;await _n6vRwRead(sid);}
  await _n6vUndoDo(sid,cid,kind,cancel);
}
async function _n6vUndoDo(sid,cid,kind,back){const x=_vdOne(sid,cid);if(x&&await _vdTimes(sid,cid,kind==='in'?null:x.clock_in,null,'zdUndone')){
  // Check-in undone and its hours cancelled (bug hunt 2026-11-18): the award had made the shift 'done', which with no
  // clock-in still read as Finished, offered the fixed hours again and counted as came. It is back on the team, not here yet.
  if(back&&kind==='in'&&x.status==='done'&&!_n6vLiveAward(sid,cid).length){if(!await _vmRpc('staff_volunteer_shift_save',{p_session:sid,p_customer:cid,p_status:'accepted'},null,true))return;x.status='accepted';}
  closeConfirm();renderVolunteers();}}
// The certificate's dates, as the portal writes them: "5 November 2026", and the day it is issued.
function _n6vCertDay(ymd,lang){if(!ymd)return'';try{return _fmtD(new Date(`${String(ymd).slice(0,10)}T12:00:00+03:00`),{timeZone:'Asia/Riyadh',day:'numeric',month:'long',year:'numeric'},`${lang}-u-ca-gregory-nu-latn`);}catch(_){return String(ymd);}}
// Badges reached with an award (VL14): said by name.
function _n6vReached(L){const W=_vm();(Array.isArray(L)?L:[]).forEach(x=>{if(x&&+x.hours>0){(W.reached||(W.reached={}))[x.customer_id]=+x.hours;W.rev++;toast(t('zvReached').replace('{0}',_vmName(x.customer_id)).replace('{1}',String(x.hours)));}});}
// The level reached stays on the person's row until the page reloads (no bar: the owner's rule).
function _n6vReachedHtml(id){const L=(_vm().reached||{})[id];return L?`<div class="am-meta n6v-reached">${_artIcon('medal',12)} ${esc(t('zvReached').replace('{0}',_vmName(id)).replace('{1}',String(L)))}</div>`:'';}
// The offers on screen, under the search and the filters: the count on the button is who is accepted (full review 2026-12-22).
function _vrAcceptAll(sid){const ids=_vdRows(sid).filter(x=>_vdState(x)==='asked').map(x=>x.customer_id);if(ids.length)_vrAcceptAsked(sid,ids).then(()=>renderVolunteers());}
// Several accepted at once each go on the role they asked for, as one Accept does (VL10): one call per role asked.
async function _vrAcceptAsked(sid,ids){
  const by=new Map();for(const id of ids){const r=_n6vPrefRole(sid,id)||'';by.set(r,[...(by.get(r)||[]),id]);}
  for(const[role,g]of by)await _vrDecide(sid,g,'accepted',()=>{},role||null);
}
// What this page shows, kept on the device: columns, compact rows, hours at check-out, a question before checking out.
const VD_PREF_KEY='mm_vd_prefs',VD_DEF={cols:{phone:true,role:true,times:true,hours:true,note:true,tags:false},compact:false,auto:false,ask:false};
function _vdPrefs(){
  const V=S.vdv;if(!S._vdp&&V)S._vdp={cols:Object.fromEntries(Object.keys(VD_DEF.cols).map(k=>[k,!!V[k]])),compact:!!V.compact,auto:!!V.auto,ask:!!V.ask}; // ST15: the account's
  if(!S._vdp){let p={};try{p=JSON.parse(localStorage.getItem(VD_PREF_KEY)||'{}')||{};}catch(_){}S._vdp={...VD_DEF,...p,cols:{...VD_DEF.cols,...(p.cols||{})}};}
  return S._vdp;
}
function _vdPref(k,v){const P=_vdPrefs();if(k in P.cols)P.cols[k]=!!v;else P[k]=!!v;if(S.vdv){S.vdv[k]=!!v;_stSave('volunteers');}try{localStorage.setItem(VD_PREF_KEY,JSON.stringify(P));}catch(_){}renderVolunteers();}
