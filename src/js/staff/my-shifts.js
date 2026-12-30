// ── Settings > My shifts and Days I cannot work (2026-12-30, migration 20261231170900) ──
// One read of the account's own page of the rota (staff_my_shifts: its coming shifts, the days it marked), one write
// (staff_away_set, a day on or off). Whoever plans the rota sees Away beside the name on those days (the core's _atw).
// A database without the function shows nothing here. The Owner only looks, so nothing to mark.
function _ats(){let u='';try{u=localStorage.getItem('cq_role_uid')||'';}catch(_){}return S._ats&&S._ats.u===u?S._ats:(S._ats={u,st:'new',d:null,ym:'',busy:0,err:''});} // one a sign-in
function _msfLoad(force){
  const A=_ats();if(A.st==='load'||(!force&&A.st!=='new'&&!(A.st==='ok'&&Date.now()-A.at>6e4)))return;
  if(A.st!=='ok')A.st='load';A.at=Date.now();
  Promise.resolve(sb.rpc('staff_my_shifts')).catch(e=>({error:e})).then(r=>{
    const d=r&&r.data;
    if(!r||r.error||!d||!d.ok){if(A.d)return;A.st=r&&r.error&&_rpcAbsent(r.error)?'none':'err';}
    else{A.st='ok';A.d=d;}
    _msfPaint();
  });
}
function _msfPaint(){
  const x=document.getElementById('set-atw');if(x)x.innerHTML=_atwCardHtml();
  const y=document.getElementById('set-ats');if(y)y.innerHTML=_msfCardHtml();
  if(document.querySelector('#ats-modal .ats-box'))_msfDraw();
}
function _atwSetHtml(){_msfLoad();return`<div id="set-ats" class="set-slot">${_msfCardHtml()}</div><div id="set-atw" class="set-slot">${_atwCardHtml()}</div>`;}
function _atwCardHtml(){
  const A=_ats();if(A.st!=='ok'||!A.d.can_mark)return'';
  return`<section class="form-section set-card" aria-labelledby="set-h-atw"><h2 class="form-title" id="set-h-atw">${t('atwTitle')}</h2>${_atwCalHtml()}</section>`;
}
// The month, Sunday first; a day is one press on, one press off. Days gone by cannot be marked.
function _atwCalHtml(){
  const A=_ats(),td=todayStr(),ym=A.ym||(A.ym=td.slice(0,7)),on=new Set(A.d.away||[]),first=new Date(ym+'-01T12:00:00Z'),pad=first.getUTCDay(),n=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  const L=_locale(),f=(o,d)=>_dtf(L,{timeZone:'UTC',...o}).format(d),wd=[...Array(7)].map((_,i)=>f({weekday:'short'},new Date(Date.UTC(2026,1,1+i,12)))); // 1 February 2026 is a Sunday
  const last=_atwMove(td.slice(0,7),11);
  return`<div class="atw-nav"><button type="button" class="btn-sm btn-muted" id="atw-prev" aria-label="${esc(t('calPrev'))}"${ym<=td.slice(0,7)?' disabled':''} data-on-click="${_on('_atwGo',-1)}"><span aria-hidden="true">‹</span></button>
      <strong aria-live="polite">${esc(f({month:'long',year:'numeric'},first))}</strong>
      <button type="button" class="btn-sm btn-muted" id="atw-next" aria-label="${esc(t('calNext'))}"${ym>=last?' disabled':''} data-on-click="${_on('_atwGo',1)}"><span aria-hidden="true">›</span></button></div>
    <div class="atw-cal" role="group" aria-labelledby="set-h-atw">${wd.map(x=>`<span class="atw-wd" aria-hidden="true">${esc(x)}</span>`).join('')}${'<i></i>'.repeat(pad)}${[...Array(n)].map((_,i)=>{const d=ym+'-'+String(i+1).padStart(2,'0');
      return`<button type="button" class="atw-d${d===td?' atw-td':''}" id="atw-${d}" aria-pressed="${on.has(d)}" aria-label="${esc(f({weekday:'long',day:'numeric',month:'long'},new Date(d+'T12:00:00Z')))}"${d<td?' disabled':''} data-on-click="${_on('_atwTap',d)}">${i+1}</button>`;}).join('')}</div>
    <div class="set-err" id="atw-err" role="alert">${esc(A.err)}</div>`;
}
function _atwMove(ym,n){const[y,m]=ym.split('-').map(Number);return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7);}
function _atwDraw(id){_msfPaint();const f=document.getElementById(id);if(f&&!f.disabled)try{f.focus();}catch(_){}}
function _atwGo(n){const A=_ats();A.ym=_atwMove(A.ym,n);A.err='';_atwDraw(n<0?'atw-prev':'atw-next');}
async function _atwTap(d){
  const A=_ats();if(A.busy||A.st!=='ok')return;
  const was=A.d.away||[],on=!was.includes(d);A.busy=1;A.err='';A.d.away=on?[...was,d]:was.filter(x=>x!==d);_atwDraw('atw-'+d);
  let r;try{r=await sb.rpc('staff_away_set',{p_day:d,p_on:on});}catch(e){r={error:e};}
  A.busy=0;
  if(r&&r.error){A.d.away=was;A.err=_rpcAbsent(r.error)?t('dbPending'):t('errConnection');}
  else if(r&&r.data&&Array.isArray(r.data.away))A.d.away=r.data.away;
  _atwDraw('atw-'+d);
}
// ── My shifts ──
// Every coming shift, soonest first: the day and hours, the place, the role, who else is on; the hours counted this month for a
// part-timer or a volunteer; and the lot into the phone's calendar. Settings holds it, and the same list opens from the page an
// account sees outside its access hours, from the Door screen and from the Bike crew screen, which have no Settings.
function _msfCardHtml(){
  const A=_ats();if(A.st!=='ok')return'';
  return`<section class="form-section set-card" aria-labelledby="set-h-ats"><h2 class="form-title" id="set-h-ats">${t('msfTitle')}</h2>${_msfListHtml()}</section>`;
}
function _msfHm(at){return fmt12h(_ksaHm(at));}
function _msfListHtml(){
  const A=_ats(),D=A.d,l=D.shifts||[];
  const li=l.map(x=>{const s=x.sess||{},url=_safeUrl(s.meet_url),pl=_venueName(s),wi=(x.with||[]).map(w=>`${w.n} (${t(CRW_K[w.role]||'crwRoleDesk')})`);
    return`<li class="ats-li"><div class="ats-top"><strong>${esc(_coXDay(s.session_date))}</strong><span>${x.timed?`${esc(_msfHm(x.starts_at))} – ${esc(_msfHm(x.ends_at))}`:esc(t('msfDay'))}</span></div>
      <div class="ats-row"><span>${esc(_evName(s))}</span><span class="rta-mk ok">${esc(t(CRW_K[x.role]||'crwRoleDesk'))}</span></div>
      ${url?`<div class="pt-dim"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(pl)}</a></div>`:pl!==_evName(s)?`<div class="pt-dim">${esc(pl)}</div>`:''}${wi.length?`<div class="pt-dim">${esc(t('msfWith').replace('{0}',()=>_commaJoin(wi)))}</div>`:''}</li>`;}).join('');
  return`${D.month_h!=null?`<div class="ats-month"><span>${esc(t('msfMonth'))}</span><strong>${esc(_pckH(D.month_h))}</strong></div>`:''}${li?`<ul class="ats-l">${li}</ul><button type="button" class="btn-secondary" data-on-click="${_on('_msfCal')}">${_artIcon('calendar',14)} ${esc(t('addToCalendarBtn'))}</button>`:`<p class="snt-none">${esc(t('msfNone'))}</p>`}`;
}
// One calendar file of them all. The same shift keeps its id, so a file added again changes the entry instead of doubling it.
function _msfIcs(){
  const q=s=>String(s).replace(/[\\,;]/g,x=>'\\'+x).replace(/\r?\n/g,'\\n'),z=at=>new Date(at).toISOString().replace(/[-:]|\.\d+/g,''),now=z(Date.now()),out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MicroMobility//Shifts//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  (_ats().d.shifts||[]).forEach(x=>{const s=x.sess||{},d=String(s.session_date),d2=new Date(Date.parse(d+'T12:00:00Z')+864e5).toISOString().slice(0,10),wi=(x.with||[]).map(w=>w.n);
    out.push('BEGIN:VEVENT','UID:shift-'+x.id+'@micromobility.sa','SEQUENCE:'+Math.floor(Date.now()/1000),'DTSTAMP:'+now,
      ...(x.timed?['DTSTART:'+z(x.starts_at),'DTEND:'+z(x.ends_at)]:['DTSTART;VALUE=DATE:'+d.replace(/-/g,''),'DTEND;VALUE=DATE:'+d2.replace(/-/g,'')]),
      'SUMMARY:'+q(t(CRW_K[x.role]||'crwRoleDesk')+' · '+_evName(s)),'LOCATION:'+q(_venueName(s)),...(wi.length||s.meet_url?['DESCRIPTION:'+q([wi.length?t('msfWith').replace('{0}',()=>_commaJoin(wi)):'',_safeUrl(s.meet_url)||''].filter(Boolean).join('\n'))]:[]),
      'BEGIN:VALARM','TRIGGER:-PT2H','ACTION:DISPLAY','DESCRIPTION:'+q(t('msfTitle')),'END:VALARM','END:VEVENT');});
  const en=new TextEncoder(),fold=l=>{let o='',n=0;for(const c of l){const b=en.encode(c).length;if(n+b>75){o+='\r\n ';n=1;}o+=c;n+=b;}return o;}; // 75 bytes a line, never inside a letter
  return out.concat('END:VCALENDAR','').map(fold).join('\r\n');
}
async function _msfCal(){
  const txt=_msfIcs(),nm='micromobility-shifts.ics';
  // an iPhone's Home Screen app saves no file: its share sheet takes one
  if(_isAppleTouch()&&navigator.canShare)try{const f=new File([txt],nm,{type:'text/calendar'});if(navigator.canShare({files:[f]})){await navigator.share({files:[f]});return;}}catch(e){if(e&&e.name==='AbortError')return;}
  const url=URL.createObjectURL(new Blob([txt],{type:'text/calendar;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=nm;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function _msfOpen(){
  let m=document.getElementById('ats-modal');if(!m){m=document.createElement('div');m.id='ats-modal';document.body.appendChild(m);}
  S._msfFrom=document.activeElement;m.style.display='block';m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_msfBg',_EV,_EL)}"><div class="confirm-box ats-box" role="dialog" aria-modal="true" aria-labelledby="ats-h"><div class="chrome-dh10"><h2 class="chrome-dt" id="ats-h">${esc(t('msfTitle'))}</h2></div><div id="ats-body" class="ats-body"></div>
    <div class="chrome-dact"><button type="button" class="btn-primary" id="ats-x" data-on-click="${_on('_msfClose')}">${esc(t('closeBtn'))}</button></div></div></div>`;
  if(_ats().st==='err'||_ats().st==='none')_ats().st='new';
  _msfDraw();_msfLoad(true);document.getElementById('ats-x').focus();
}
function _msfDraw(){
  const b=document.getElementById('ats-body'),A=_ats();if(!b)return;
  b.innerHTML=A.st==='ok'?_msfListHtml():A.st==='none'?`<p class="snt-none">${esc(t('dbPending'))}</p>`:A.st==='err'?`<p class="snt-none" role="alert">${esc(t('errConnection'))}</p>`:_ldg();
}
function _msfClose(){const m=document.getElementById('ats-modal');if(m){m.style.display='none';m.innerHTML='';}const f=S._msfFrom;S._msfFrom=null;if(f&&f.isConnected)try{f.focus();}catch(_){}}
function _msfBg(event,el){if(event.target===el)_msfClose();}
