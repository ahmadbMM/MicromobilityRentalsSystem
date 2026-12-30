// ── The second step at sign-in, and who opened an account (2026-12-26, migration 20261226140000; staff-parts/access.js) ──
// A six-digit code from an authenticator app (Supabase Auth's TOTP). Asked after the password of an account that set it up;
// an admin the rule asks (staff.mfa_need) and who has none sets it up there. Settings holds the account's own switch, Team
// another admin's reset, Settings > Business the rule for admins. Supabase signs the account's other devices out when a code
// is accepted, so they are asked too.
async function _mfaList(){const r=await sb.auth.mfa.listFactors();if(r.error)throw r.error;const l=(r.data&&r.data.all)||[];return{ok:l.find(f=>f.status==='verified'&&f.factor_type==='totp'),old:l.filter(f=>f.status!=='verified')};}
// true once this session has passed the step. boot: the panel is already open on this device; refused, it is signed out.
async function _mfaGate(need,boot){
  try{
    const L=await _mfaList();
    if(!L.ok&&!need){if(boot)await sb.auth.refreshSession();return true;} // taken off since, on another device
    const ok=await _mfaOpen({id:L.ok&&L.ok.id,old:L.old,must:!L.ok,gate:true});
    if(boot){if(ok)location.reload();else lockStaff(true);}
    return ok;
  }catch(e){
    if(!boot)throw e;
    setTimeout(()=>{if(S._staffAuthed)_mfaGate(need,true);},30000);return false; // no network: asked again, the device keeps its work
  }
}
async function _mfaOpen(D){
  if(!D.id){
    for(const f of D.old||[])try{await sb.auth.mfa.unenroll({factorId:f.id});}catch(_){} // one begun and never finished
    const r=await sb.auth.mfa.enroll({factorType:'totp',issuer:'MicroMobility',friendlyName:'MicroMobility '+Date.now().toString(36)});
    if(r.error)throw r.error;
    D.id=r.data.id;D.nw=true;D.qr=r.data.totp.qr_code;D.key=r.data.totp.secret;
  }
  return new Promise(res=>{D.res=res;S._mfaD=D;_mfaPaint();});
}
function _on__mfa_1(event,el){if(event.key==='Enter')_mfaGo()}
function _mfaPaint(){
  const D=S._mfaD;let m=document.getElementById('mfa-modal');if(!m){m=document.createElement('div');m.id='mfa-modal';document.body.appendChild(m);}
  m.style.cssText=`position:fixed;inset:0;z-index:9600;display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto;background:${D.gate?'var(--bg)':'rgba(0,0,0,.6)'}`; // as the password dialog; at the sign-in nothing shows behind it
  m.innerHTML=`<div class="pin-box" role="dialog" aria-modal="true" aria-labelledby="mfa-ttl">
    <div class="pin-title" id="mfa-ttl">${t('acsTitle')}</div>
    <div class="pin-hint">${t(D.must?'acsMust':D.nw?'acsScan':'acsSub')}</div>
    ${D.nw?`<img class="mfa-qr" src="${esc(D.qr)}" alt="${esc(t('acsQr'))}" width="180" height="180"><div class="mfa-key"><span>${t('acsKey')}</span> <bdi dir="ltr" id="mfa-key">${esc(String(D.key||'').replace(/(.{4})(?=.)/g,'$1 '))}</bdi></div>`:''}
    <input id="mfa-code" class="pin-in10" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" dir="ltr" aria-label="${esc(t('acsCode'))}" aria-describedby="mfa-err" placeholder="${esc(t('acsCode'))}" data-on-keydown="${_on('_on__mfa_1',_EV,_EL)}">
    <div id="mfa-err" class="pin-err" role="alert"></div>
    <button type="button" class="btn-primary pin-w100" id="mfa-go" data-on-click="${_on('_mfaGo')}">${t('confirmBtn')}</button>
    <button type="button" class="pin-cancel" data-on-click="${_on('_mfaEnd',false)}">${t('cancelBtn')}</button>
  </div>`;
  setTimeout(()=>{const i=document.getElementById('mfa-code');if(i)i.focus();},50);
}
async function _mfaGo(){
  const D=S._mfaD,i=document.getElementById('mfa-code'),b=document.getElementById('mfa-go');if(!D||!i||b.disabled)return;
  const say=k=>{const e=document.getElementById('mfa-err');if(e)e.textContent=t(k);i.value='';i.focus();},code=_asciiDigits(i.value).replace(/\D/g,'');
  if(code.length!==6){say('acsBad');return;}
  b.disabled=true;let r;try{r=await _withTimeout(sb.auth.mfa.challengeAndVerify({factorId:D.id,code}),20000,'code');}catch(e){r={error:e};}
  b.disabled=false;if(S._mfaD!==D)return;
  if(r&&r.error){const c=String(r.error.code||'')+' '+String(r.error.message||'');say(r.error.status===429||/rate.?limit|too many/i.test(c)?'errTooManyTries':/mfa_|invalid.*code|totp/i.test(c)?'acsBad':'errConnection');return;}
  _mfaEnd(true);
}
function _mfaEnd(ok){
  const D=S._mfaD,m=document.getElementById('mfa-modal');if(m)m.remove();if(!D)return;S._mfaD=null;
  if(!ok&&D.nw)Promise.resolve(sb.auth.mfa.unenroll({factorId:D.id})).catch(()=>{});
  D.res(ok===true||ok==='true');
}
// Settings > My account
async function _mfaCard(){
  const h=document.getElementById('set-mfa');if(!h)return;
  let L=null;try{L=await _mfaList();}catch(_){}
  if(!h.isConnected)return;
  h.innerHTML=!L?_loadErr(t('errConnection'),_on('_mfaCard')):`<div class="acs-rule"><span><b>${t(L.ok?'acsOn':'acsOff')}</b></span>${L.ok?(S._mfaNeed?'':`<button type="button" class="btn-sm btn-muted" id="mfa-off" data-on-click="${_on('_mfaOff',L.ok.id)}">${t('acsTurnOff')}</button>`):`<button type="button" class="btn-sm btn-secondary" id="mfa-set" data-on-click="${_on('_mfaSet')}">${t('acsSetUp')}</button>`}</div>`;
}
async function _mfaSet(){
  const b=document.getElementById('mfa-set');if(b)b.disabled=true;
  let ok=false;try{ok=await _mfaOpen({old:(await _mfaList()).old});}catch(e){_logError('second step: '+String((e&&e.message)||e),'auth',true);toast(t('errConnection'),'error');}
  if(ok)logAction(_lgw(()=>t('acsLogOn')));
  _acsRead(true);_mfaCard();
}
async function _mfaOff(id){
  if(!await askConfirm({title:t('acsTurnOff'),body:esc(t('acsOffBody')),confirmLabel:t('acsTurnOff'),confirmClass:'btn-red'}))return;
  let r;try{r=await sb.auth.mfa.unenroll({factorId:id});}catch(e){r={error:e};}
  if(r&&r.error){_logError('second step: '+String(r.error.message||r.error),'auth',true);toast(t('errConnection'),'error');return;}
  logAction(_lgw(()=>t('acsLogOff')));try{await sb.auth.refreshSession();}catch(_){}
  _acsRead(true);_mfaCard();
}
// Settings > Business: the database asks every admin for it. It refuses until each has one (their names come back).
async function _acsRule(on){
  on=on===true||on==='true';
  if(!isAdmin()||!await askConfirm({title:t('acsRuleL'),body:esc(t(on?'acsRuleBody':'acsRuleOffBody')),confirmLabel:t(on?'acsRuleGo':'acsRuleStop'),confirmClass:on?'btn-primary':'btn-red'}))return;
  if(!await _pinApprove(t('acsRuleL')))return;
  let r;try{r=await sb.rpc('staff_mfa_rule',{p_on:on});}catch(e){r={error:e};}
  if(r&&r.error){
    const m=String(r.error.message||''),er=document.getElementById('biz-err-signins'),s=/MFA_NOT_READY/.test(m)?t('acsRuleNot').replace('{0}',String(r.error.details||'')):/MFA_FIRST/.test(m)?t('acsRuleFirst'):_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error);
    if(er)er.textContent=s;else toast(s,'error');return;
  }
  S._mfaNeed=on;await _acsRead(true);renderSettings();
}
// The account window's Seen by, for admins: who opened it, showed, called or changed its personal data (pii_reveals).
async function _ahSeenShow(cid,repaint){
  let A=S._ahSeen;if(!A||A.cid!==cid||!repaint)A=S._ahSeen={cid,rows:null};
  _ahSeenPaint();if(A.rows||A.busy||!sb)return;
  A.busy=true;let r;try{r=await sb.from('pii_reveals').select('id,at,who,via').eq('customer_id',cid).order('at',{ascending:false}).limit(50);}catch(e){r={error:e};}
  A.busy=false;A.err=!!(r&&r.error);A.rows=(r&&r.data)||[];if(S._ahSeen===A)_ahSeenPaint();
}
function _ahSeenPaint(){
  const A=S._ahSeen,h=document.getElementById('ah-seen');if(!A||!h)return;
  h.innerHTML=!A.rows?_ldg():A.err?_loadErr(t('errConnection'),_on('_ahSeenShow',A.cid))
    :A.rows.map(r=>`<div class="lg-row ca-row"><span class="lg-time">${esc(fmtStamp(r.at))}</span><span class="ca-text"><bdi>${esc(r.who||'—')}</bdi></span><span class="ca-src">${esc(t('piiVia_'+r.via))}</span></div>`).join('')||`<div class="ah-empty">${t('acsSeenNone')}</div>`;
}
