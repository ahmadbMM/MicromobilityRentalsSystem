// ── Bike prep: who will come, what stands outside, and the riders behind a number (31 December 2026) ──
// How many of the booked will really come (_prpEst): the last six finished nights of the same kind, at least three of them with
// twenty booked riders between them, or nothing is said. A rider came when their booking went onto a bike or was completed; walk-ins,
// the waitlist, cancelled bookings and requests never approved are left out, and so is a night never closed out (over a tenth of
// it still Waiting). A type has its own share from twenty booked riders of it, else the night's. Whoever is in already is counted
// as here. all: every booking (the rota); else the bikes to bring (Bike prep). Kept until the bookings the device holds change.
function _prpEst(sid,all){
  const q=S.queue,C=S._prpC&&S._prpC.q===q&&S._prpC.n===(q||[]).length?S._prpC:(S._prpC={q,n:(q||[]).length,m:new Map()}),key=(all?'a:':'b:')+sid;
  const s=_sessGet(sid),by=_qBySession();if(!s||s.status==='closed'||s.cancelled_at||_sessEnded(s))return null;
  const ty=e=>resolvedType(e)||'Any',bk=e=>all||(!_isOwnBike(e)&&ty(e)!=='None');
  let R=C.m.get(key);
  if(R===undefined){
    const kind=_nsKindOf(s),day=_ssDay(s),td=todayStr(),T={n:0,came:0,nights:0,ty:{}};
    allSessions().filter(p=>String(p.id)!==String(sid)&&!p.cancelled_at&&_nsKindOf(p)===kind&&_ssDay(p)<day&&_ssDay(p)<=td&&(p.status==='closed'||_sessEnded(p))).sort((a,b)=>_ssDay(b).localeCompare(_ssDay(a))).some(p=>{
      const ap=_apprSessIds.has(p.id),l=(by.get(p.id)||[]).filter(e=>['waiting','active','done','noshow'].includes(e.status)&&!e.walkIn&&bk(e)&&(!ap||_apprOf(e)==='approved'));
      if(!l.length||l.filter(e=>e.status==='waiting').length>l.length/10)return false;
      T.nights++;l.forEach(e=>{const c=e.status==='done'||e.status==='active'?1:0,k=T.ty[ty(e)]||(T.ty[ty(e)]={n:0,came:0});T.n++;T.came+=c;k.n++;k.came+=c;});
      return T.nights>=6;
    });
    R=T.nights>=3&&T.n>=20?T:null;C.m.set(key,R);
  }
  if(!R)return null;
  const rows=(by.get(s.id)||[]).filter(e=>(e.status==='waiting'||e.status==='active')&&bk(e)),o={n:rows.length,will:0,ty:{}};
  let sum=0;
  rows.forEach(e=>{const k=ty(e),h=R.ty[k],p=e.status==='active'||e.checkedInAt||e.walkIn?1:h&&h.n>=20?h.came/h.n:R.came/R.n,x=o.ty[k]||(o.ty[k]={n:0,s:0});x.n++;x.s+=p;sum+=p;});
  Object.values(o.ty).forEach(x=>{x.will=Math.round(x.s);});o.will=Math.round(sum);
  return o;
}
// The line on a rota card: booked first, then who will come.
function _prpLine(sid){const o=_prpEst(sid,true);return o&&o.n?`<div class="prp-ln"><b>${esc(t('prpBooked').replace('{0}',o.n))}</b> · ${esc(t('prpWill').replace('{0}',o.will))}</div>`:'';}
// What stands outside: the night's session_checks rows (list 'open', keys prep:<type>|<size>:<how many when ticked>), so bookings
// made after a tick show as still to bring. The night checklist's own store, its live channel and its rights.
function _prpTicks(rows){
  const m=new Map();
  rows.forEach(x=>{const g=/^prep:(.+):(\d+)$/.exec(String(x&&x.item_key||''));if(!g)return;const o=m.get(g[1])||{n:0,ids:[],by:'',at:''},n=Number(g[2]);
    o.ids.push(x.id);if(n>=o.n){o.n=n;o.by=x.done_by_name||'';o.at=x.done_at||'';}m.set(g[1],o);});
  return m;
}
function _prpOf(sid){return _prpTicks([..._ckOf(sid).values()].filter(x=>x.list==='open'));}
function _prpStart(sid){
  S._prp={sid,open:'',h:{},err:{},busy:''};_ckLoad([sid],true);
  clearInterval(S._prpT);S._prpT=setInterval(()=>{const P=S._prp;if(!P||!document.querySelector('.n6c-prep-dlg')){clearInterval(S._prpT);S._prp=null;return;}
    if(document.visibilityState!=='visible')return;if(!_rtLive())_ckLoad([P.sid],true);else _prpDraw();},15000); // a booking made meanwhile, and another phone's tick where the live channel is down
}
// Drawn again in place: the scroll, the focus and what is being typed stay where they are.
function _prpDraw(){
  const P=S._prp,b=document.getElementById('prp-body');if(!P||!b)return;
  const h=_prpHtml(P.sid);if(P.last===h)return;P.last=h;
  const f=document.activeElement,id=b.contains(f)?f.id:'',at=id&&f.tagName==='INPUT'?f.selectionStart:null,top=b.scrollTop;
  b.innerHTML=h;b.scrollTop=top;
  const n=id&&document.getElementById(id);if(n)try{n.focus({preventScroll:true});if(at!=null)n.setSelectionRange(at,at);}catch(_){}
}
function _prpHtml(sid){
  const P=S._prp,D=_n6cPrepData(sid),E=_prpEst(sid),T=_prpOf(sid),w=_editOk('queue');
  if(!D.n)return _emptyState(esc(t('n6cPrepNone')));
  const rows=[];
  D.types.forEach(ty=>{if(D.noH[ty])rows.push({k:ty+'|',ty,z:'',n:D.noH[ty]});N6C_PREP_SIZES.forEach(z=>{const k=ty+'|'+z,n=D.need[k];if(!n)return;const h=D.have[k]||0;
    // The Road Carbon riders take Road bikes too: the Road bikes of a size must cover both rows.
    rows.push({k,ty,z,n,h,short:D.fleet&&ty!=='Any'&&h<n+(ty===PREMIUM_TIERS['Road Carbon']?(D.need['Road Carbon|'+z]||0):0),fl:D.fleet&&ty!=='Any',t:T.get(k)});});});
  const out=rows.filter(r=>r.t&&r.t.n>=r.n),left=rows.filter(r=>!out.includes(r)).sort((a,b)=>(a.z?1:0)-(b.z?1:0)),nOut=rows.reduce((a,r)=>a+(r.t?Math.min(r.t.n,r.n):0),0);
  const tn=ty=>N6C_PREP_SIZES.reduce((a,z)=>a+(D.need[ty+'|'+z]||0),0)+(D.noH[ty]||0);
  const li=r=>{const on=out.includes(r),nm=typeLabel(r.ty)+' · '+(r.z?sizeName(r.z):t('n6cPrepNoH')),op=P.open===r.k,id='prp-'+r.k.replace(/[^a-z0-9]/gi,'_');
    return`<li class="prp-li${on?' prp-out':''}${r.z?'':' prp-noh'}" data-k="${esc(r.k)}"><div class="prp-row">${r.z?`<button type="button" class="prp-tick" role="checkbox" aria-checked="${on}" id="${id}-t" aria-label="${esc(t('prpOutA').replace('{0}',nm))}"${w?` data-on-click="${_on('_prpTick',r.k,r.n)}"`:' disabled'}>${_artIcon(on?'boxOn':'boxOff',24)}</button>`:`<span class="prp-tick">${_artIcon('warn',20)}</span>`}
      <span class="prp-nm"><b>${esc(nm)}</b>${r.fl?`<small class="${r.short?'n6c-short':''}">${esc(t('prpFleet').replace('{0}',r.h))}</small>`:''}${r.t&&r.t.n?`<small>${on?'':esc(t('prpOutN').replace('{0}',r.t.n))+' · '}${esc([r.t.by,_tkHm(r.t.at)].filter(Boolean).join(' · '))}</small>`:''}</span>
      <button type="button" class="prp-n" id="${id}-n" aria-expanded="${op}" aria-label="${esc(nm+': '+r.n+' · '+t('prpRiders'))}" data-on-click="${_on('_prpTog',r.k)}"><b class="num">${r.n}</b>${_artIcon(op?'minus':'plus',12)}</button></div>${op?`<ul class="prp-rs">${(D.list[r.k]||[]).map(e=>_prpRider(e,w)).join('')}</ul>`:''}</li>`;};
  return`<div class="prp-top"><b>${esc(t('prpBooked').replace('{0}',D.n))}</b>${E?` <span>· ${esc(t('prpWill').replace('{0}',E.will))}</span>`:''}</div>
    <table class="n6c-prep"><caption class="sr-only">${esc(t('n6cPrepBtn'))}</caption><thead><tr><th scope="col">${esc(t('filterType'))}</th><th scope="col" class="num">${esc(t('prpBookedH'))}</th>${E?`<th scope="col" class="num">${esc(t('prpWillH'))}</th>`:''}</tr></thead><tbody>${_prpTypes(D,E,tn)}</tbody></table>
    <h3 class="ck-h">${esc(t('prpLeft'))} <span class="ah-n">${D.n-nOut}</span></h3>${left.length?`<ul class="prp-list" id="prp-left">${left.map(li).join('')}</ul>`:`<p class="prp-all">${_tk(14)} ${esc(t('prpAll'))}</p>`}
    ${out.length?`<h3 class="ck-h">${esc(t('prpOut'))} <span class="ah-n">${nOut}</span></h3><ul class="prp-list" id="prp-out">${out.map(li).join('')}</ul>`:''}
    ${_ck().miss?`<p class="am-meta">${esc(t('dbPending'))}</p>`:''}${D.wl?`<div class="am-meta">${esc(t('n6cPrepWl').replace('{0}',String(D.wl)))}</div>`:''}`;
}
// A type's row: a booked rider of the kids' height stands under Kids here and under the type they booked in the shares, so the
// share is read by the riders the row holds.
function _prpTypes(D,E,tn){return D.types.map(ty=>{const n=tn(ty);let will='';if(E){let s=0;Object.keys(D.list).filter(k=>k.split('|')[0]===ty).forEach(k=>D.list[k].forEach(e=>{const x=E.ty[resolvedType(e)||'Any'];s+=e.status==='active'||e.checkedInAt||e.walkIn?1:x?x.s/x.n:0;}));will=`<td class="num">${esc(t('prpAbout').replace('{0}',Math.min(n,Math.round(s))))}</td>`;}
  return`<tr><th scope="row">${esc(typeLabel(ty))}</th><td class="num"><b>${n}</b></td>${will}</tr>`;}).join('');}
function _prpRider(e,w){
  const P=S._prp,h=Number(e.height)>0,id='prp-h-'+e.id,er=P.err[e.id];
  return`<li class="prp-r" data-r="${esc(e.id)}"><div class="prp-who"><b><bdi dir="ltr">#${esc(String(e.queueNum??''))}</bdi> <bdi>${esc(e.name||'')}</bdi></b>${h?`<small><bdi>${esc(e.height+' '+t('cmUnit'))}</bdi></small>`:''}</div>${S._piiMin||!e.phone?'':_contactCell(e.phone,e)}
    ${h||!w?'':`<div class="prp-hf"><label for="${esc(id)}">${esc(t('colHeight'))} (${esc(t('cmUnit'))})</label><span><input id="${esc(id)}" type="text" inputmode="numeric" maxlength="3" autocomplete="off" dir="ltr" value="${esc(P.h[e.id]||'')}"${er?' aria-invalid="true"':''} data-on-input="${_on('_prpHIn',e.id,_P('value'))}" data-on-keydown="${_on('_prpHKey',_EV,e.id)}"><button type="button" class="btn-sm btn-primary" id="${esc(id)}-s" data-on-click="${_on('_prpHSave',e.id)}"${P.busy===e.id?' disabled':''}>${esc(t('saveBtn'))}</button></span>${er?`<div class="inc-err" role="alert">${esc(er)}</div>`:''}</div>`}</li>`;
}
function _prpTog(k){const P=S._prp;if(!P)return;P.open=P.open===k?'':k;_prpDraw();}
function _prpHIn(id,v){const P=S._prp;if(P)P.h[id]=String(v||'');}
function _prpHKey(ev,id){if(ev&&ev.key==='Enter'){ev.preventDefault();_prpHSave(id);}}
async function _prpHSave(id){
  const P=S._prp,e=_qGet(id);if(!P||!e||P.busy||!_editOk('queue'))return;
  const h=parseInt(_asciiDigits(String(P.h[id]||'')).replace(/\D/g,''),10);
  if(!(h>=80&&h<=230)){P.err[id]=t('sr3kHeightErr');_prpDraw();const i=document.getElementById('prp-h-'+id);if(i)i.focus();return;}
  P.busy=id;delete P.err[id];_prpDraw();
  const patch={height:h,size:heightToSize(h,resolvedType(e)||'Any')};
  let r;try{r=await sb.from('queue_entries').update(patch).eq('id',id);}catch(x){r={error:x||{message:'failed'}};}
  P.busy='';
  if(_writeErr(r,'height')){_prpDraw();return;}
  Object.assign(e,patch);S.queue=(S.queue||[]).slice(); // the sheet and the roster read the height from the bookings held
  logAction(`${t('n6cPrepBtn')}: #${e.queueNum??''} ${e.name||''} · ${h} ${t('cmUnit')}`,{k:'height',e:'booking',id});
  delete P.h[id];_prpDraw();renderStaffQueue();
}
// A number ticked: these bikes stand outside. Tapped again it is taken back (every tick of that type and size).
async function _prpTick(k,n){
  const P=S._prp,o=_ck();if(!P||P.busy||!_editOk('queue'))return;
  const sid=String(P.sid),T=_prpOf(sid).get(k),off=!!T&&T.n>=n,item='prep:'+k+':'+n;P.busy='tick';
  let r;try{r=o.miss?{}:off?await sb.from('session_checks').delete().in('id',T.ids).select('id'):await sb.from('session_checks').insert({session_id:sid,list:'open',item_key:item}).select();}catch(e){r={error:e||{message:'failed'}};}
  P.busy='';
  if(r.error&&_s10Miss(r.error)){o.miss=true;r={};}
  if(r.error&&r.error.code==='23505')return _ckLoad([sid],true); // another phone ticked it first
  if(_writeErr(r,'bike prep'))return;
  if(off){
    if(r.data&&!r.data.length){await _ckLoad([sid],true);if(_prpOf(sid).has(k))_writeErr({error:{code:'42501',message:'refused'}},'bike prep');return;}
    const m=_ckOf(sid);[...m.keys()].forEach(x=>{if(x.startsWith('open:prep:'+k+':'))m.delete(x);});
  }else _ckPut({id:'tmp'+Date.now(),session_id:sid,list:'open',item_key:item,done_by_name:S._meName||_opName(),done_at:new Date().toISOString(),...(r.data||[])[0]});
  _ckPaint();
}
