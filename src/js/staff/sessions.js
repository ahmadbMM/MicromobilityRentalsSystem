// The Saturday ride's "announce at" box on the new-session form ('ns') and the editor ('es'), under the
// breakfast picker (the owner, 2026-10-06; see _spotHeld): a day and a time in Riyadh, kept in
// S.newSessReveal / S.editSessReveal as the input's own 'YYYY-MM-DDTHH:MM'. Empty, riders see where the
// ride meets and breakfasts as soon as staff set them, as before. Typing changes the line under it in
// place: a repaint of the form would take the box from under the cursor.
function _revealLocal(iso){const ms=iso?Date.parse(iso):NaN;if(!isFinite(ms))return'';
  try{return new Date(ms+108e5).toISOString().slice(0,16);}catch(_){return'';}}
function _revealIso(v){v=String(v||'').slice(0,16);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))return null;const ms=Date.parse(v+':00+03:00');return isFinite(ms)?new Date(ms).toISOString():null;}
function _revealNoteTxt(v){const iso=_revealIso(v);if(!iso)return'';return Date.parse(iso)>Date.now()?t('revealHeldNote').replace('{0}',_revealWhen({reveal_at:iso})):t('revealPastNote');}
// The meeting point by name, in English and Arabic, and as a coordinate (R11, 20261114000100), for the riders' map buttons
// and the Wallet pass. Staff type "lat, lng" or paste a Google Maps or Apple Maps link and the coordinate is read out of
// it: a place's pin (!3d..!4d..) first, then q=, query=, ll=, coordinate=, destination= or daddr=, then the map's
// centre (@lat,lng). A short link (maps.app.goo.gl) carries none. Both or neither; meet_url stays as it was.
const MEET_RE=[/!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/,/[?&](?:q|query|ll|coordinate|destination|daddr)=(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/i,/@(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/];
function _meetCoordParse(v){
  let x=_asciiDigits(String(v||'')).trim();if(!x)return null;
  try{x=decodeURIComponent(x.replace(/\+/g,' '));}catch(_){}
  let m=x.match(/^(-?\d{1,3}(?:\.\d+)?)\s*[,،\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if(!m)for(const re of MEET_RE){m=x.match(re);if(m)break;}
  if(!m)return false;
  const lat=+m[1],lng=+m[2];
  if(!isFinite(lat)||!isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||(lat===0&&lng===0))return false;
  return{lat:Math.round(lat*1e6)/1e6,lng:Math.round(lng*1e6)/1e6};
}
function _meetCoordTxt(s){return s&&s.meet_lat!=null&&s.meet_lng!=null&&isFinite(+s.meet_lat)&&isFinite(+s.meet_lng)?`${+s.meet_lat}, ${+s.meet_lng}`:'';}
function _esMeetShow(s){return _twoTimesSess(s)&&_rideKind(s)!=='snd96';} // the rides with a Map link box
function _esMeetOut(v){
  const c=_meetCoordParse(v);if(c===null)return'';
  if(!c)return esc(t('esMeetCoordBad'));
  return`${esc(t('esMeetCoordOk').replace('{0}',c.lat+', '+c.lng))} · <a href="https://www.google.com/maps/search/?api=1&amp;query=${c.lat}%2C${c.lng}" target="_blank" rel="noopener">${t('esMeetMap')}</a>`;
}
function _esMeetHtml(s){
  if(!_esMeetShow(s))return'';
  return`<div class="form-row ss-mb16 ss-meet">
    <div class="form-group"><label for="es-mname">${t('esMeetNameEn')}</label><input type="text" id="es-mname" maxlength="80" dir="ltr" value="${esc(S.editSessMeetName||'')}" data-on-input="${_on('_esMeetSet','editSessMeetName',_P('value'))}"></div>
    <div class="form-group"><label for="es-mname-ar">${t('esMeetNameAr')}</label><input type="text" id="es-mname-ar" maxlength="80" dir="rtl" lang="ar" value="${esc(S.editSessMeetNameAr||'')}" data-on-input="${_on('_esMeetSet','editSessMeetNameAr',_P('value'))}"></div>
    <div class="form-group"><label for="es-mcoord">${t('esMeetCoord')} <span class="label-hint">${t('esMeetCoordHint')}</span></label>
      <input type="text" id="es-mcoord" maxlength="2000" dir="ltr" autocomplete="off" spellcheck="false" aria-describedby="es-mcoord-out" value="${esc(S.editSessMeetCoord||'')}" data-on-input="${_on('_esMeetCoordIn',_P('value'))}">
      <div class="ss-reveal-note" id="es-mcoord-out" aria-live="polite">${_esMeetOut(S.editSessMeetCoord)}</div></div></div>`;
}
function _esMeetSet(k,v){if(k==='editSessMeetName'||k==='editSessMeetNameAr')S[k]=v;}
function _esMeetCoordIn(v){S.editSessMeetCoord=v;const o=document.getElementById('es-mcoord-out');if(o)o.innerHTML=_esMeetOut(v);}
// The ride's status for riders (R10): normal, start moved, shortened or cancelled, on a session not yet past (or one that has
// one). It changes no booking: Cancel session is what calls a ride off and gives the money and codes back.
const ES_RS=[['','esRsNormal'],['on','rsOn'],['moved','esRsMoved'],['shortened','esRsShort'],['cancelled','esRsCancel']];
function _esRsShow(s){return String(s.session_date||s.id).slice(0,10)>=todayStr()||(!!s.ride_status&&s.ride_status!=='on');} // 'on' (On as planned) says nothing once the night is over
function _esRsHtml(s){
  if(!_esRsShow(s))return'';
  const v=S.editSessRideStatus||'';
  return`<div class="form-group ss-mb16 ss-rs"><label id="es-rs-lbl">${t('esRs')}</label>
    <div class="toggle-group ss-mt4" role="group" aria-labelledby="es-rs-lbl">${ES_RS.map(([k,l])=>`<button type="button" class="toggle-btn${v===k?' active':''}" aria-pressed="${v===k}" data-rs="${k||'normal'}" data-on-click="${_on('_esRsSet',k)}">${t(l)}</button>`).join('')}</div>
    ${v==='cancelled'?`<div class="ss-reveal-note">${t('esRsCancelHint')}</div>${_offRow('es-off',S.editSessOff,'_esOffSet')}`:''}</div>`;
}
// Why a ride is called off (2026-12-25), one of six and never asked for: the riders read it in their own language in the pop-up and in
// Updates (sessions.off_reason; Other says nothing to them). A second tap takes it back.
const OFF_WHY=[['wind','offWind'],['dust','offDust'],['rain','offRain'],['heat','offHeat'],['venue','offVenue'],['other','cancelReason3']];
function _offRow(id,v,fn){return`<div class="form-group off-why"><label id="${id}-l">${t('offWhyLbl')}</label><div class="toggle-group ss-mt4" id="${id}" role="group" aria-labelledby="${id}-l">${OFF_WHY.map(([k,l])=>`<button type="button" class="toggle-btn${v===k?' active':''}" aria-pressed="${v===k}" data-off="${k}" data-on-click="${_on(fn,k)}">${t(l)}</button>`).join('')}</div></div>`;}
function _offPaint(id,v){document.querySelectorAll('#'+id+' [data-off]').forEach(b=>{const on=b.dataset.off===v;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});}
function _esOffSet(k){S.editSessOff=S.editSessOff===k?'':k;_offPaint('es-off',S.editSessOff);}
function _esRsSet(v){S.editSessRideStatus=ES_RS.some(x=>x[0]===v)?v:'';renderSessions();}
function _revealFieldHtml(p){
  const k=p==='ns'?'newSessReveal':'editSessReveal',man=!!S[k+'Man'],v=man?'':(S[k]||'');
  return`<div class="form-group ss-reveal"><label for="${p}-reveal">${t('revealLbl')} <span class="label-hint">${t('revealHint')}</span></label>
    <div class="ss-reveal-row"><input type="datetime-local" id="${p}-reveal" value="${esc(v)}"${man?' disabled':''} data-on-input="${_on('_revealSet',k,_P('value'))}" data-on-change="${_on('_revealSet',k,_P('value'))}">
    <button type="button" class="btn-sm btn-secondary" id="${p}-reveal-clr"${(v||man)?'':' hidden'} data-on-click="${_on('_revealClear',k)}">${t('revealNowBtn')}</button></div>
    <div class="toggle-group ss-mt4"><button type="button" class="toggle-btn${man?' active':''}" id="${p}-reveal-man" aria-pressed="${man?'true':'false'}" data-on-click="${_on('_revealManSet',k)}">${t('revealManualBtn')}</button></div>
    <div class="ss-reveal-note" id="${p}-reveal-note" aria-live="polite">${esc(man?t('revealManualNote'):_revealNoteTxt(v))}</div></div>`;
}
function _revealSet(k,v){S[k]=_revealIso(v)?String(v).slice(0,16):'';_revealNotePaint(k);}
function _revealClear(k){S[k]='';S[k+'Man']=false;const el=document.getElementById((k==='newSessReveal'?'ns':'es')+'-reveal');if(el)el.value='';_revealNotePaint(k);}
// Hidden until staff show it (the user, 2026-12-24): S.newSessRevealMan / S.editSessRevealMan, saved as reveal_at 'infinity'.
// It takes the time's place: the box is emptied and locked while it is on; Show now, or a second tap, takes it off.
function _revealManSet(k){
  if(k!=='newSessReveal'&&k!=='editSessReveal')return;
  S[k+'Man']=!S[k+'Man'];if(S[k+'Man'])S[k]='';
  const el=document.getElementById((k==='newSessReveal'?'ns':'es')+'-reveal');if(el&&S[k+'Man'])el.value='';
  _revealNotePaint(k);
}
function _revealNotePaint(k){const p=k==='newSessReveal'?'ns':'es',man=!!S[k+'Man'],n=document.getElementById(p+'-reveal-note'),b=document.getElementById(p+'-reveal-clr'),mb=document.getElementById(p+'-reveal-man'),el=document.getElementById(p+'-reveal');
  if(n)n.textContent=man?t('revealManualNote'):_revealNoteTxt(S[k]);if(b)b.hidden=!S[k]&&!man;
  if(mb){mb.classList.toggle('active',man);mb.setAttribute('aria-pressed',man?'true':'false');}if(el)el.disabled=man;}
// Who sees the breakfast spot, under the "announce at" box (the owner, 2026-11-13; see _bfOff): every booking, or
// community members' bookings only. S.newSessBfMem / S.editSessBfMem, saved as bike_slots._bfm. A tap sets the
// buttons in place, as typing the time does: a repaint of the form would cost what is typed elsewhere in it.
function _bfMemFieldHtml(p){
  const k=p==='ns'?'newSessBfMem':'editSessBfMem',on=!!S[k];
  return`<div class="form-group ss-bfmem" id="${p}-bfmem"><label id="${p}-bfmem-lbl">${t('bfMemLbl')}</label>
    <div class="toggle-group ss-mt4" role="group" aria-labelledby="${p}-bfmem-lbl">${[[0,'bfMemAll'],[1,'bfMemOnly']].map(([v,l])=>`<button type="button" class="toggle-btn${on===!!v?' active':''}" aria-pressed="${on===!!v}" data-bfm="${v}" data-on-click="${_on('_bfMemSet',k,v)}">${t(l)}</button>`).join('')}</div></div>`;
}
function _bfMemSet(k,v){
  if(k!=='newSessBfMem'&&k!=='editSessBfMem')return;
  S[k]=!!v;
  document.querySelectorAll(`#${k==='newSessBfMem'?'ns':'es'}-bfmem [data-bfm]`).forEach(b=>{const on=(b.dataset.bfm==='1')===S[k];b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
}
// What it stores: _bfm 1 for members only, nothing for every booking.
function _bfMemSlot(slots,on){if(on)slots._bfm=1;else delete slots._bfm;return slots;}
// When the Saturday ride's riders are asked about the restaurant (2026-12-15, BFR_DEF): a time on the ride's day.
function _bfrFieldHtml(p){
  const k=p==='ns'?'newSessBfRate':'editSessBfRate';
  return`<div class="form-group ss-bfrate"><label for="${p}-bfrate">${t('bfrLbl')}</label><input type="time" id="${p}-bfrate" class="ss-time2" value="${esc(S[k]||BFR_DEF)}" data-on-input="${_on('_bfrSet',k,_P('value'))}"></div>`;
}
// The ride's self check-in window in both session forms (2026-12-25): two times on the ride's day, showing the Self
// check-in setting's window until staff type their own. S.newSessCiwF / T and S.editSessCiwF / T, '' = not typed.
function _ciwKey(p){return p==='ns'?'newSessCiw':'editSessCiw';}
// A ride given another gathering time (the first of _time "06:00 - 06:30"; the second, when it sets off, moves nothing):
// a window of its own was for the old one.
function _ciwMoved(a,b){const h=x=>((/\d{1,2}:\d{2}/.exec(String(x||''))||[''])[0]).padStart(5,'0');return h(a)!==h(b);}
function _ciwDef(){
  const w=S._sr3mW;
  if(w===undefined||(w&&Date.now()-(S._ciwAt||0)>6e5)){S._ciwAt=Date.now();if(!w)S._sr3mW=null;_sr3mWinLoad().then(_ciwPaint);} // read again every ten minutes: a desk's page stays open for days
  return w&&w.f&&w.t?[w.f,w.t]:['05:30','06:45'];
}
function _ciwVal(p){const k=_ciwKey(p),d=_ciwDef();return[S[k+'F']||d[0],S[k+'T']||d[1]];}
// The setting read once the form is already drawn: a time nobody typed becomes the setting's.
function _ciwPaint(){
  ['ns','es'].forEach(p=>['F','T'].forEach((x,i)=>{
    const el=document.getElementById(p+(i?'-cito':'-cifrom'));
    if(el&&el.value&&!S[_ciwKey(p)+x])el.value=_ciwVal(p)[i];
  }));
}
function _ciwFieldHtml(p){
  const k=_ciwKey(p),v=_ciwVal(p);
  const f=(x,i,lbl)=>`<div class="form-group ss-ciw"><label for="${p}-ci${x}">${t(lbl)}</label><input type="time" id="${p}-ci${x}" class="ss-time2" value="${esc(v[i])}" data-on-input="${_on('_ciwSet',k+(i?'T':'F'),_P('value'))}"></div>`;
  return`<div class="form-row ss-ciw-row">${f('from',0,'ciwFrom')+f('to',1,'ciwTo')}</div>`;
}
function _ciwSet(k,v){
  if(!/^(newSess|editSess)Ciw[FT]$/.test(k))return;
  if(v)S[k]=String(v).slice(0,5); // an emptied box is refused on save (_ciwBad); a redraw brings back what it held
  const p=k[0]==='n'?'ns':'es',b=document.getElementById(p+'-cito');if(b&&b.value&&_ciwPair(p))_fieldOk(b); // the refusal under Closes goes when Opens puts it right
}
// The edit form's two times from the ride itself.
function _ciwOpen(sess){const o=_ciwOf(sess);S.editSessCiwF=o?o[0]:'';S.editSessCiwT=o?o[1]:'';}
// The pair as the form holds it, or null when it closes before it opens.
function _ciwPair(p){const v=_ciwVal(p),re=/^([01]\d|2[0-3]):[0-5]\d$/;return re.test(v[0])&&re.test(v[1])&&v[0]<v[1]?v:null;}
// Refused on save: a time left empty, and a window that closes before it opens.
function _ciwBad(p){
  const a=document.getElementById(p+'-cifrom'),b=document.getElementById(p+'-cito');
  for(const el of [a,b])if(el&&!el.value){_fieldErr(el,t('errFieldRequired'));el.focus();return true;}
  if(_ciwPair(p))return false;
  if(b){_fieldErr(b,t('errCiwOrder'));b.focus();}else toast(t('errCiwOrder'),'error');
  return true;
}
// Kept on the ride (bike_slots._ciw) only when staff set one and it is not the setting's own. A setting this device could
// not read is not compared with, and a window `o` the ride had already stays when neither box changed it (the setting may
// have been changed on another device since this one read it).
function _ciwSlot(slots,p,o){
  const k=_ciwKey(p),w=S._sr3mW,v=S[k+'F']||S[k+'T']?_ciwPair(p):null,same=v&&o&&v[0]===o[0]&&v[1]===o[1];
  if(v&&(same||!(w&&w.f===v[0]&&w.t===v[1])))slots._ciw=v[0]+'-'+v[1];else delete slots._ciw;
  return slots;
}
function _bfrSet(k,v){if(k==='newSessBfRate'||k==='editSessBfRate')S[k]=String(v||'').slice(0,5);}
// The announce time of a ride moved to another date moves with it (the owner, 2026-10-07: asked whether it should - a
// ride moved later kept its old time and showed the breakfast spot at once - "yes"): as many days on or back, at the
// same Riyadh time (no daylight saving there), exactly as _addSession's _rvFor tells each ride of a repeat. Null for none.
function _revealMove(iso,from,to){const ms=iso?Date.parse(iso):NaN;if(!isFinite(ms))return null;
  const d=Date.parse(to+'T00:00:00+03:00')-Date.parse(from+'T00:00:00+03:00');return new Date(ms+(isFinite(d)?d:0)).toISOString();}
// The editor's box follows its Date while it holds the ride's own time moved with it (computed from the ride's row each
// time, never from the box, so a date typed digit by digit lands right); a time typed or cleared in this edit stays.
function _esRevealFollow(was){
  const s=_sessGet(S.editSessionId);if(!s||!s.reveal_at||!_hasBreakfast(s))return;
  const d0=String(s.session_date||s.id).slice(0,10);
  if(S.editSessReveal!==_revealLocal(_revealMove(s.reveal_at,d0,was||d0)))return;
  S.editSessReveal=_revealLocal(_revealMove(s.reveal_at,d0,S.editSessDate||d0));
  const el=document.getElementById('es-reveal');if(el)el.value=S.editSessReveal;
  _revealNotePaint('editSessReveal');
}
// The mark on the Sessions card and its detail while riders cannot see where the ride meets yet.
function _revealStaffHtml(s,cls){
  // held until staff show it: the detail carries the button that shows it (the card is itself a button)
  if(_revealManual(s)&&_hasBreakfast(s))return`<div class="${cls}">${_artIcon('clock',12)}<bdi>${esc(t('revealManualNote'))}</bdi>${cls==='sess-detail-rv'&&_editOk('sessions')?` <button type="button" class="btn-sm btn-secondary sess-rv-now" data-on-click="${_on('_revealShowNow',s.id)}">${t('revealNowBtn')}</button>`:''}</div>`;
  return _revealMs(s)>Date.now()?`<div class="${cls}">${_artIcon('clock',12)}<bdi>${esc(t('revealHeldNote').replace('{0}',_revealWhen(s)))}</bdi></div>`:'';
}
// Show now: the stop held until staff show it is told to riders from this moment (reveal_at cleared; the next read carries it).
function _revealShowNow(id){
  const s=_sessGet(id);if(!s||!_revealManual(s)||!_editOk('sessions'))return;
  confirmDialog({title:t('revealNowAsk'),body:esc(_bfAt(s)||_evName(s)),confirmLabel:esc(t('revealNowBtn')),confirmClass:'btn-primary',onConfirm:async()=>{
    if(_writeErr(await _sessPatch(id,{reveal_at:null}),'show breakfast spot'))return;
    const x=_sessGet(id);if(x)x.reveal_at=null;
    toast(t('revealPastNote'));renderSessions();
  }});
}
// Breakfast-spot picker for the session forms: saved spots + "new spot" inline inputs.
// selVar/nameVar/urlVar are S-keys; picking a saved spot fills name+url from the list.
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__bfPickerHtml_1(event,el,a0,a1,a2,a3,a4,a5){S[a0]=el.value;const _s=(S.breakfastSpots||[]).find(x=>x.id===el.value);if(_s){S[a1]=_s.name||'';S[a2]=_s.url||'';}else if(el.value!=='__new'){S[a3]='';S[a4]='';}window[a5]();}
function _on__bfPickerHtml_2(event,el,a0){S[a0]=el.value}
function _on__bfPickerHtml_3(event,el,a0){S[a0]=el.value}
// orig: the breakfast the ride on the form already has (the edit form), so removing that spot from the
// list leaves the ride its breakfast.
function _bfPickerHtml(selVar,nameVar,urlVar,rerender,orig){
  const spots=(S.breakfastSpots||[]).slice().sort((x,y)=>String(x.name).localeCompare(String(y.name)));
  const sel=S[selVar]||'';
  const isNew=sel==='__new';
  const sp=!isNew&&sel?spots.find(x=>x.id===sel):null,ed=sp&&S._bfEd&&S._bfEd.sel===selVar&&S._bfEd.id===sp.id?S._bfEd:null;
  return `<div class="form-group"><label>${t('sessBfNameLabel')} &nbsp;<span class="label-hint">(${t('optionalLabel')})</span></label>
    <div class="ss-bf-row">
    <select aria-label="${esc(t('sessBfNameLabel'))}" data-on-change="${_on("_on__bfPickerHtml_1",_EV,_EL,selVar,nameVar,urlVar,nameVar,urlVar,rerender)}">
      <option value="">${t('bfNoneOpt')}</option>
      ${spots.map(sp=>`<option value="${esc(sp.id)}"${sel===sp.id?' selected':''}>${esc(sp.name)}</option>`).join('')}
      <option value="__new"${isNew?' selected':''}>${t('bfNewOpt')}</option>
    </select>
    ${sp&&!ed?`<button type="button" class="btn-sm btn-muted ss-bf-edit" data-on-click="${_on('_bfEdOpen',selVar,sp.id,rerender,orig||'')}">${_artIcon('pencil',13)} ${t('bfEditBtn')}</button>`:''}
    </div>
    ${ed?_bfEdHtml(ed,selVar,nameVar,urlVar,rerender):''}
    ${isNew?`<div class="ss-bf-new">
      <input aria-label="${esc(t('sessBfNamePh'))}" type="text" maxlength="80" value="${esc(S[nameVar]||'')}" placeholder="${esc(t('sessBfNamePh'))}" data-on-input="${_on("_on__bfPickerHtml_2",_EV,_EL,nameVar)}">
      <input aria-label="${esc(t('sessMapLabel'))}" type="url" inputmode="url" value="${esc(S[urlVar]||'')}" placeholder="${esc(t('sessMapPh'))}" data-on-input="${_on("_on__bfPickerHtml_3",_EV,_EL,urlVar)}">
    </div>`:''}
  </div>`;
}
// Persist a newly-typed spot so it appears in the dropdown next time (tolerant: table may not exist yet).
// orig: the ride's own breakfast as it was. Saving a ride with it unchanged, or with a name the list
// already has, adds nothing (2026-10-05): a spot staff removed from the list stayed on its rides and came
// back with the next save of one of them, and a name typed again was a second copy.
async function _bfSaveNew(selVar,nameVar,urlVar,orig){
  if(S[selVar]!=='__new')return;
  const nm=(S[nameVar]||'').trim().slice(0,80);if(!nm)return;
  const lc=nm.toLowerCase();
  if((orig&&String(orig).trim().toLowerCase()===lc)||(S.breakfastSpots||[]).some(x=>String(x.name||'').trim().toLowerCase()===lc))return;
  const url=_safeUrl(S[urlVar])||null;
  const row={id:uid(),name:nm,url,created_at:Date.now()};
  // Quiet only where the table is not on the database; any other refusal is said (the session
  // itself is saved either way, the spot just does not join the list).
  let r;try{r=await sb.from('breakfast_spots').insert(row);}catch(e){r={error:e};}
  if(r&&r.error){const c=String(r.error.code||'');if(c!=='42P01'&&c!=='PGRST205')_writeErr(r,'breakfast spot');return;}
  S.breakfastSpots=[...(S.breakfastSpots||[]),row];
}
// ── Editing a saved breakfast spot (the owner, 2026-10-05: "add the ability to edit breakfast spot
// selections") ── A spot picked in a ride form has Edit beside it: its name and map link change in the
// list (breakfast_spots), and, when ticked, on the rides from today on that have it (a ride keeps its own
// copy of the name and link, so a past ride, its ratings and its reports keep the name it was ridden
// under). Remove from the list takes it off the picker only: a ride already set to it keeps it, as its
// own; a form that had just picked it for a new ride goes back to none.
function _bfUpcoming(name){
  const k=String(name||'').trim().toLowerCase(),today=todayStr();if(!k)return[];
  return allSessions().filter(s=>s.status!=='deleted'&&String(s.session_date||s.id||'').slice(0,10)>=today&&String(s.breakfast_name||'').trim().toLowerCase()===k);
}
function _bfEdOpen(selVar,id,rerender,orig){
  const sp=(S.breakfastSpots||[]).find(x=>x.id===id);if(!sp)return;
  S._bfEd={sel:selVar,id,name:sp.name||'',url:sp.url||'',apply:true,orig:String(orig||''),err:'',busy:false};
  window[rerender]();
  setTimeout(()=>{const el=document.getElementById('bf-ed-name');if(el)try{el.focus();}catch(_){}},30);
}
function _bfEdIn(k,v){const ed=S._bfEd;if(ed)ed[k]=v;}
function _bfEdCancel(rerender){S._bfEd=null;window[rerender]();}
function _bfEdHtml(ed,selVar,nameVar,urlVar,rerender){
  const sp=(S.breakfastSpots||[]).find(x=>x.id===ed.id),n=sp?_bfUpcoming(sp.name).length:0;
  return`<div class="ss-bf-ed" role="group" aria-label="${esc(t('bfEditBtn'))}">
    <input id="bf-ed-name" aria-label="${esc(t('bfEdName'))}" type="text" maxlength="80" value="${esc(ed.name)}" placeholder="${esc(t('sessBfNamePh'))}" data-on-input="${_on('_bfEdIn','name',_P('value'))}">
    <input id="bf-ed-url" aria-label="${esc(t('bfEdUrl'))}" type="url" inputmode="url" value="${esc(ed.url)}" placeholder="${esc(t('sessMapPh'))}" data-on-input="${_on('_bfEdIn','url',_P('value'))}">
    ${n?`<label class="ss-bf-apply"><input type="checkbox"${ed.apply?' checked':''} data-on-change="${_on('_bfEdIn','apply',_P('checked'))}"><span>${esc(t('bfApplyN').replace('{0}',n))}</span></label>`:''}
    ${ed.err?`<div class="ss-bf-err" role="alert">${esc(ed.err)}</div>`:''}
    <div class="ss-bf-acts">
      <button type="button" class="btn-primary btn-sm ss-bf-save" data-on-click="${_on('_bfEdSave',selVar,nameVar,urlVar,rerender)}"${ed.busy?' disabled':''}>${t('bfSaveSpot')}</button>
      <button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_bfEdCancel',rerender)}">${t('cancelBtn')}</button>
      <button type="button" class="btn-secondary btn-sm ss-bf-del" data-on-click="${_on('_bfEdDel',selVar,nameVar,urlVar,rerender)}"${ed.busy?' disabled':''}>${t('bfDelSpot')}</button>
    </div>
  </div>`;
}
async function _bfEdSave(selVar,nameVar,urlVar,rerender){
  const ed=S._bfEd;if(!ed||ed.busy)return;
  const sp=(S.breakfastSpots||[]).find(x=>x.id===ed.id);if(!sp){S._bfEd=null;window[rerender]();return;}
  const nm=String(ed.name||'').trim().slice(0,80),url=_safeUrl(ed.url)||null;
  ed.err=!nm?t('bfNameReq'):(S.breakfastSpots||[]).some(x=>x.id!==sp.id&&String(x.name||'').trim().toLowerCase()===nm.toLowerCase())?t('bfNameTaken'):'';
  if(!ed.err&&String(ed.url||'').trim()&&!url)ed.err=t('vndErrMap'); // a typed link we cannot keep is said, never saved as no link (bug hunt 2026-10-28)
  if(ed.err){window[rerender]();return;}
  const oldName=sp.name,rides=ed.apply?_bfUpcoming(oldName):[];
  ed.busy=true;window[rerender]();
  let r;try{r=await sb.from('breakfast_spots').update({name:nm,url}).eq('id',sp.id).select('id');}catch(e){r={error:e};}
  if(_writeErr(r,'edit breakfast spot',()=>_bfEdSave(selVar,nameVar,urlVar,rerender))||!_landed(r)){
    ed.busy=false;if(!r.error)ed.err=t('bfNotSaved');window[rerender]();return;
  }
  sp.name=nm;sp.url=url;S.breakfastSpots=(S.breakfastSpots||[]).slice();
  // The form that has it shows the new name and link, and saves them with the ride.
  [['newSessBfSel','newSessBfName','newSessBfUrl'],['editSessBfSel','editSessBfName','editSessBfUrl']].forEach(([a,b,c])=>{if(S[a]===sp.id){S[b]=nm;S[c]=url||'';}});
  if(rides.length){
    const ids=rides.map(x=>x.id);
    let u;try{u=await sb.from('sessions').update({breakfast_name:nm,breakfast_url:url}).in('id',ids).select('id');}catch(e){u={error:e};}
    // allSessions() hands out copies: the rides the page holds are S.sessions' rows.
    if(!_writeErr(u,'breakfast spot on rides')){const done=new Set(_landedIds(u,ids));if(done.size)S.sessions=(S.sessions||[]).map(x=>done.has(x.id)?{...x,breakfast_name:nm,breakfast_url:url}:x);}
  }
  logAction(_lgw(()=>t('bfSavedLog').replace('{0}',oldName===nm?nm:oldName+' → '+nm)));
  S._bfEd=null;window[rerender]();
}
async function _bfEdDel(selVar,nameVar,urlVar,rerender){
  const ed=S._bfEd;if(!ed||ed.busy)return;
  const sp=(S.breakfastSpots||[]).find(x=>x.id===ed.id);if(!sp)return;
  const ok=await askConfirm({title:t('bfDelQ').replace('{0}',sp.name),body:esc(t('bfDelBody')),confirmLabel:t('bfDelSpot'),confirmClass:'btn-red'});
  if(!ok||S._bfEd!==ed)return;
  ed.busy=true;
  let r;try{r=await sb.from('breakfast_spots').delete().eq('id',sp.id).select('id');}catch(e){r={error:e};}
  ed.busy=false;
  // A refusal under RLS removes no row and says nothing: the spot is still on the list (2026-10-07).
  if(_writeErr(r,'remove breakfast spot')||!_landed(r)){if(!r.error)ed.err=t('errWritePerm');window[rerender]();return;}
  S.breakfastSpots=(S.breakfastSpots||[]).filter(x=>x.id!==sp.id);
  // The ride on the form keeps the spot it already had, as its own name and link; a form that had only
  // picked it goes back to none.
  [['newSessBfSel','newSessBfName','newSessBfUrl'],['editSessBfSel','editSessBfName','editSessBfUrl']].forEach(([a,b,c])=>{
    if(S[a]!==sp.id)return;
    const kept=a===selVar&&ed.orig&&ed.orig.trim().toLowerCase()===String(sp.name||'').trim().toLowerCase();
    if(kept){S[a]='__new';S[b]=sp.name||'';S[c]=sp.url||'';}else{S[a]='';S[b]='';S[c]='';}
  });
  logAction(_lgw(()=>t('bfDelLog').replace('{0}',sp.name)));
  S._bfEd=null;window[rerender]();
}
