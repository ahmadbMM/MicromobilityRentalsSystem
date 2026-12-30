// ── Settings > Days I cannot work (2026-12-30, migration 20261231170900) ──
// One read of the account's own page of the rota (staff_my_shifts: its coming shifts, the days it marked), one write
// (staff_away_set, a day on or off). Whoever plans the rota sees Away beside the name on those days (the core's _atw).
// A database without the function shows nothing here. The Owner only looks, so nothing to mark.
function _ats(){let u='';try{u=localStorage.getItem('cq_role_uid')||'';}catch(_){}return S._ats&&S._ats.u===u?S._ats:(S._ats={u,st:'new',d:null,ym:'',busy:0,err:''});} // one a sign-in
function _atsLoad(force){
  const A=_ats();if(A.st==='load'||(!force&&A.st!=='new'&&!(A.st==='ok'&&Date.now()-A.at>6e4)))return;
  if(A.st!=='ok')A.st='load';A.at=Date.now();
  Promise.resolve(sb.rpc('staff_my_shifts')).catch(e=>({error:e})).then(r=>{
    const d=r&&r.data;
    if(!r||r.error||!d||!d.ok){if(A.d)return;A.st=r&&r.error&&_rpcAbsent(r.error)?'none':'err';}
    else{A.st='ok';A.d=d;}
    _atsPaint();
  });
}
function _atsPaint(){
  const x=document.getElementById('set-atw');if(x)x.innerHTML=_atwCardHtml();
}
function _atwSetHtml(){_atsLoad();return`<div id="set-atw" class="set-slot">${_atwCardHtml()}</div>`;}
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
function _atwDraw(id){_atsPaint();const f=document.getElementById(id);if(f&&!f.disabled)try{f.focus();}catch(_){}}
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
