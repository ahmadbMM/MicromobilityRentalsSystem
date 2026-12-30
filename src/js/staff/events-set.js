// ── Settings > Business: the usual tasks of a race and of a trip (option 58, 2026-12-30) ──
// staff_options 'event_plans' {race: [{t, d}], trip: [...]}: what, and how many days before the event it is due (empty: no
// date). Admins write it; nothing is in it until they do, and an event's Plan offers to start from it.
function _evsEd(){if(!S._evsEd){const o=(S.staffOptions||{}).event_plans||{},c=k=>(Array.isArray(o[k])?o[k]:[]).map(x=>({t:String(x.t||''),d:x.d==null?'':String(x.d)}));S._evsEd={race:c('race'),trip:c('trip'),src:(S.staffOptions||{}).event_plans};}return S._evsEd;}
function _evsHtml(ro){
  if(S._evsEd&&!S._evsEd.dirty&&S._evsEd.src!==(S.staffOptions||{}).event_plans)S._evsEd=null; // the lists arrived, or were saved elsewhere
  const E=_evsEd(),d=ro?' disabled':'';
  const li=(k,x,i)=>`<li class="ck-set-row evs-row"><input type="text" id="evs-t-${k}-${i}" dir="auto" maxlength="200" value="${esc(x.t)}" aria-label="${esc(t('evxTask')+' '+(i+1))}"${d} data-on-input="${_on('_evsSet',k,i,'t',_P('value'))}"><span class="evs-lb" aria-hidden="true">${esc(t('evsDays'))}</span><input type="number" id="evs-d-${k}-${i}" class="evs-d" inputmode="numeric" min="0" max="365" value="${esc(x.d)}" aria-label="${esc(t('evsDays')+' '+(i+1))}"${d} data-on-input="${_on('_evsSet',k,i,'d',_P('value'))}">${ro?'':`<button type="button" class="btn-sm btn-muted" aria-label="${esc(t('removeBtn')+' '+(i+1))}" data-on-click="${_on('_evsRow',k,i)}">${esc(t('removeBtn'))}</button>`}</li>`;
  return`<section class="form-section set-card set-wide" id="evs-set" aria-labelledby="evs-h"><h2 class="form-title" id="evs-h">${esc(t('evsTitle'))}</h2>
    <div class="evs-grid">${[['race','evsRace'],['trip','evsTrip']].map(([k,l])=>`<fieldset class="biz-pair"><legend>${esc(t(l))}</legend>${E[k].length?`<div class="evs-cols" aria-hidden="true"><span>${esc(t('evxTask'))}</span><span>${esc(t('evsDays'))}</span></div>`:''}<ol class="evs-ol">${E[k].map((x,i)=>li(k,x,i)).join('')}</ol>${ro?'':`<button type="button" class="btn-sm btn-muted" id="evs-add-${k}"${E[k].length>59?' disabled':''} data-on-click="${_on('_evsRow',k,-1)}">${esc(t('evxAdd'))}</button>`}</fieldset>`).join('')}</div>
    ${ro?'':`<div class="ck-set-foot"><button type="button" class="btn-primary" id="evs-save" data-on-click="${_on('_evsSave')}">${t('saveBtn')}</button><span id="evs-ok" class="set-hint" role="status">${E.said?esc(E.said):''}</span></div>`}</section>`;
}
function _evsAgain(f){const c=document.getElementById('evs-set');if(c)c.outerHTML=_evsHtml(!isAdmin());const el=f&&document.getElementById(f);if(el)el.focus();}
function _evsSet(k,i,p,v){const E=_evsEd();if(E[k][i]){E[k][i][p]=v;E.dirty=true;E.said='';}}
function _evsRow(k,i){const E=_evsEd();E.dirty=true;E.said='';if(i<0)E[k].push({t:'',d:''});else E[k].splice(i,1);_evsAgain(i<0?`evs-t-${k}-${E[k].length-1}`:`evs-add-${k}`);}
async function _evsSave(){
  if(!isAdmin()||S._evsBusy)return;
  const E=_evsEd(),c=k=>E[k].map(x=>({t:String(x.t).replace(/\s+/g,' ').trim(),d:/^\d{1,3}$/.test(String(x.d).trim())?Math.min(365,Number(x.d)):null})).filter(x=>x.t),items={race:c('race'),trip:c('trip')};
  S._evsBusy=true;const ok=await _optWrite('event_plans',items);S._evsBusy=false;if(!ok)return;
  logAction(_lgw(()=>t('evsTitle')),{k:'settings',e:'staff_options',id:'event_plans'});
  S._evsEd=null;_evsEd().said=t('setSaved');_evsAgain('evs-save');
}
