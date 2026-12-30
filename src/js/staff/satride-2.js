// The admins' tools on the section's menu.
function _sr3wCxOk(s){return !!s&&_sr3wSat(s)&&!s.cancelled_at&&s.status!=='deleted'&&_sr2Day(s)>=todayStr();}
function _sr3wTools(s){
  if(!_sr2Ed()||!_sr3wSat(s))return'';
  const b=(fn,ic,lbl,cls)=>`<button type="button" class="btn-sm btn-muted rq-nw ${cls}" aria-haspopup="dialog" data-on-click="${_on(fn)}">${_artIcon(ic,13)} ${esc(t(lbl))}</button>`;
  const pr=b('_satRtEdit','flag','satRtPoster','sat-rt-ed');if(!isAdmin())return pr;
  return(_sr3wCxOk(s)?b('_sr3wCxOpen','cal','sr3wCx','sr3w-cx'):'')+b('_sr3wRtOpen','flag','sr3wRouteEdit','sr3w-rt-ed')+pr+(S._sr3wSetOff?'':b('_sr3wSetOpen','cog','sr3wSet','sr3w-set'));
}
function _sr3wPop(id,title,body,foot,close){
  const m=document.getElementById('confirm-modal');if(!m)return;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly',_EV,_EL,close)}"><div class="modal-box sr2-pop sr3w-pop" role="dialog" aria-modal="true" aria-labelledby="${id}-t">
    <div class="modal-title" id="${id}-t">${esc(title)}</div>${body}<div class="modal-footer">${foot}</div></div></div>`;
}
function _sr3wErr(e){
  const m=String((e&&(e.message||e.code))||'');
  return /URL/.test(m)?t('sr3wUrlBad'):/KM/.test(m)?t('sr3wKmBad'):/COORD/.test(m)?t('sr3wCoordBad'):/ADMIN_ONLY|42501/.test(m)?t('roMode'):t('sr3wFail');
}
// The poster's route (2026-12-15): one standing Google Maps link and GPX file for every Saturday, kept until changed.
// Anyone who may edit the section sets it (20261215120000), not admins alone as the website's other routes.
function _satRtEdit(){if(_sr2Ed())_rtLoad(()=>window._rtpEdit(SAT_RT,{wr:_wr,op:_opName,log:logAction,save:v=>sb.rpc('staff_sat_poster_route_save',{p:v,p_by:_opName()||null})}));}
// ── the route dialog (admins): the link, the km, the two notes and the meeting point's coordinates ──
function _sr3wRtOpen(){
  const s=_sr2Sess();if(!s||!_sr2Ed()||!isAdmin())return;
  S._sr3wRt={sid:s.id,url:s.route_url||'',km:s.route_km==null?'':String(s.route_km),note:s.route_note||'',ar:s.route_note_ar||'',ll:_meetCoordTxt(s),busy:false,err:''};
  _sr3wRtPaint();
}
function _sr3wRtClose(){S._sr3wRt=null;closeConfirm();}
function _sr3wRtSet(k,v){const r=S._sr3wRt;if(r)r[k]=v;}
function _sr3wRtPaint(){
  const r=S._sr3wRt;if(!r)return;
  const f=(id,k,lbl,type,x)=>`<div class="form-group"><label for="${id}">${esc(t(lbl))}</label><input id="${id}" type="${type}" ${x||''} value="${esc(r[k])}" data-on-input="${_on('_sr3wRtSet',k,_P('value'))}"></div>`;
  _sr3wPop('sr3w-rt',t('sr3wRouteEdit'),
    f('sr3w-rt-url','url','sr3wRouteUrl','url','inputmode="url" autocomplete="off" placeholder="https://"')
    +f('sr3w-rt-km','km','sr3wRouteKm','text','inputmode="decimal" autocomplete="off"')
    +f('sr3w-rt-note','note','sr3wRouteNote','text','maxlength="300" dir="auto"')
    +f('sr3w-rt-ar','ar','sr3wRouteNoteAr','text','maxlength="300" dir="rtl" lang="ar"')
    +`<div class="form-group"><label for="sr3w-rt-ll">${esc(t('sr3wCoord'))}</label><div class="sr3w-ll"><input id="sr3w-rt-ll" type="text" inputmode="decimal" autocomplete="off" dir="ltr" placeholder="${SR3W_JED.join(', ')}" value="${esc(r.ll)}" data-on-input="${_on('_sr3wRtSet','ll',_P('value'))}"><button type="button" class="btn-sm btn-muted sr3w-loc" data-on-click="${_on('_sr3wLoc')}">${_artIcon('pin',13)} ${esc(t('sr3wUseLoc'))}</button></div></div>`
    +`<div role="alert" class="sr2-pop-err" id="sr3w-rt-err">${esc(r.err)}</div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_sr3wRtClose')}">${esc(t('closeBtn'))}</button><button type="button" class="btn-primary sr3w-rt-save"${r.busy?' disabled aria-busy="true"':''} data-on-click="${_on('_sr3wRtSave')}">${esc(t('saveBtn'))}</button>`,'_sr3wRtClose');
}
function _sr3wLoc(){
  const r=S._sr3wRt;if(!r||!navigator.geolocation)return;
  navigator.geolocation.getCurrentPosition(p=>{if(S._sr3wRt!==r)return;r.ll=`${Math.round(p.coords.latitude*1e6)/1e6}, ${Math.round(p.coords.longitude*1e6)/1e6}`;r.err='';_sr3wRtPaint();},
    ()=>{if(S._sr3wRt!==r)return;r.err=t('sr3wCoordBad');_sr3wRtPaint();},{enableHighAccuracy:true,timeout:15000});
}
async function _sr3wRtSave(){
  const r=S._sr3wRt;if(!r||r.busy)return;
  const url=String(r.url||'').trim(),kmS=_asciiDigits(String(r.km||'')).trim().replace(/[,٫]/,'.'),km=kmS?Number(kmS):null,ll=_asciiDigits(String(r.ll||'')).trim().replace(/،/g,','); // Arabic-Indic digits and the Arabic comma and decimal mark are taken as typed
  const bad=e=>{r.err=e;_sr3wRtPaint();};
  if(url&&!/^https:\/\/\S+$/i.test(url))return bad(t('sr3wUrlBad'));
  if(kmS&&!(Number.isFinite(km)&&km>0&&km<=500))return bad(t('sr3wKmBad'));
  const p={url,km,note:String(r.note||'').trim(),note_ar:String(r.ar||'').trim()};
  if(ll){const m=ll.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/),a=m&&Number(m[1]),b=m&&Number(m[2]);if(!m||Math.abs(a)>90||Math.abs(b)>180)return bad(t('sr3wCoordBad'));p.lat=a;p.lng=b;}
  else{p.lat=null;p.lng=null;}
  r.busy=true;r.err='';_sr3wRtPaint();
  let x;try{x=await sb.rpc('staff_sat_route_save',{p_id:r.sid,p});}catch(e){x={error:e};}
  if(S._sr3wRt!==r)return;
  r.busy=false;
  if(x&&x.error){r.err=_rpcAbsent(x.error)?t('dbPending'):_sr3wErr(x.error);_sr3wRtPaint();return;}
  logAction(_lgw(()=>`${t('sr3wRouteEdit')} · ${r.sid}`));
  _sr3wRtClose();await _sessReload([r.sid]);_sr2Paint();
}
// ── the settings dialog (admins): the four warning limits and the skip dates ──
function _sr3wSetOpen(){
  if(!_sr2Ed()||!isAdmin())return;
  const L=_sr3wLim();S._sr3wSd={temp:String(L.temp),wind:String(L.wind),rain:String(L.rain),dust:String(L.dust),skip:_sr3wSkip().slice(),add:'',busy:false,err:''};
  _sr3wSetPaint();
}
function _sr3wSetClose(){S._sr3wSd=null;closeConfirm();}
function _sr3wSdSet(k,v){const d=S._sr3wSd;if(d)d[k]=v;}
function _sr3wSkipAdd(){
  const d=S._sr3wSd;if(!d)return;const v=String(d.add||'');
  if(!/^\d{4}-\d\d-\d\d$/.test(v)||new Date(v+'T12:00:00Z').getUTCDay()!==6){d.err=t('sr3wSkipBad');_sr3wSetPaint();return;}
  if(!d.skip.includes(v))d.skip=d.skip.concat(v).sort();d.add='';d.err='';_sr3wSetPaint();
}
function _sr3wSkipRm(v){const d=S._sr3wSd;if(!d)return;d.skip=d.skip.filter(x=>x!==v);_sr3wSetPaint();}
function _sr3wSetPaint(){
  const d=S._sr3wSd;if(!d)return;
  const f=(k,lbl)=>`<div class="form-group sr3w-lim"><label for="sr3w-l-${k}">${esc(t(lbl))}</label><input id="sr3w-l-${k}" type="text" inputmode="numeric" autocomplete="off" dir="ltr" value="${esc(d[k])}" data-on-input="${_on('_sr3wSdSet',k,_P('value'))}"></div>`;
  const td=todayStr();
  _sr3wPop('sr3w-set',t('sr3wSet'),`<div class="sr3w-lims">${f('temp','sr3wLimTemp')}${f('wind','sr3wLimWind')}${f('rain','sr3wLimRain')}${f('dust','sr3wLimDust')}</div>
    <div class="form-group"><label for="sr3w-sk-add">${esc(t('sr3wSkip'))}</label><div class="sr3w-ll"><input id="sr3w-sk-add" type="date" min="${td}" value="${esc(d.add)}" data-on-change="${_on('_sr3wSdSet','add',_P('value'))}"><button type="button" class="btn-sm btn-muted sr3w-sk-go" data-on-click="${_on('_sr3wSkipAdd')}">${esc(t('sr3wSkipAdd'))}</button></div></div>
    <ul class="sr3w-sk">${d.skip.map(v=>`<li><bdi>${esc(dayLabel('Saturday')+' '+shortDate(v))}</bdi><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('removeBtn')+' '+shortDate(v))}" data-on-click="${_on('_sr3wSkipRm',v)}">${esc(t('removeBtn'))}</button></li>`).join('')||`<li class="sr2-dim">${esc(t('sr3wSkipNone'))}</li>`}</ul>
    <div role="alert" class="sr2-pop-err">${esc(d.err)}</div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_sr3wSetClose')}">${esc(t('closeBtn'))}</button><button type="button" class="btn-primary sr3w-set-save"${d.busy?' disabled aria-busy="true"':''} data-on-click="${_on('_sr3wSetSave')}">${esc(t('saveBtn'))}</button>`,'_sr3wSetClose');
}
async function _sr3wSetSave(){
  const d=S._sr3wSd;if(!d||d.busy)return;
  const wx={};let bad=false;
  [['temp',20,60],['wind',1,150],['rain',1,100],['dust',1,5000]].forEach(([k,lo,hi])=>{const v=Number(_asciiDigits(String(d[k])).trim());if(!Number.isFinite(v)||v<lo||v>hi)bad=true;else wx[k]=Math.round(v);});
  if(bad){d.err=t('sr3wLimBad');_sr3wSetPaint();return;}
  d.busy=true;d.err='';_sr3wSetPaint();
  let x;try{x=await sb.rpc('staff_sat_settings_save',{p:{wx,skip:d.skip}});}catch(e){x={error:e};}
  if(S._sr3wSd!==d)return;
  d.busy=false;
  if(x&&x.error){d.err=_rpcAbsent(x.error)?t('dbPending'):_sr3wErr(x.error);_sr3wSetPaint();return;}
  if(x&&x.data&&typeof x.data==='object'&&!Array.isArray(x.data))S._sr3wSet=x.data;
  S._sr3wSetAt=Date.now();logAction(_lgw(()=>t('sr3wSet')));_sr3wSetClose();_sr2Paint();
}
// ── n8 cancel or move the ride in one step (admins) ──
function _sr3wCxOpen(){
  const s=_sr2Sess();if(!s||!_sr2Ed()||!isAdmin()||!_sr3wCxOk(s))return;
  S._sr3wCx={sid:s.id,k:'cancel',d:'',why:'',off:'',busy:false,err:''};_sr3wCxPaint();
}
function _sr3wCxClose(){if(S._sr3wCx&&S._sr3wCx.busy)return;S._sr3wCx=null;closeConfirm();}
function _sr3wCxSet(k,v){const c=S._sr3wCx;if(!c||c.busy)return;c[k]=v;c.err='';const ok=c.ok;if(k!=='why')c.ok='';if(k==='k'||(k==='d'&&ok))_sr3wCxPaint();} // c.ok: the date whose clash was said; another date is asked about again
function _sr3wOffSet(k){const c=S._sr3wCx;if(!c||c.busy)return;c.off=c.off===k?'':k;_offPaint('sr3w-off',c.off);}
function _sr3wCxPaint(){
  const c=S._sr3wCx,s=c&&_sessGet(c.sid);if(!c||!s)return;
  const n=_sr2Rows(s.id).filter(e=>['waiting','waitlist','active'].includes(e.status)).length;
  const opt=(v,l)=>`<button type="button" class="sr2-opt${c.k===v?' active':''}" aria-pressed="${c.k===v}" data-on-click="${_on('_sr3wCxSet','k',v)}">${esc(t(l))}</button>`;
  const min=new Date(Date.parse(todayStr()+'T12:00:00Z')+864e5).toISOString().slice(0,10);
  _sr3wPop('sr3w-cx',t('sr3wCx')+' · '+shortDate(_sr2Day(s)),
    `<div class="sr2-pop-f"><span class="sr2-seg sr3w-cx-k" role="group" aria-label="${esc(t('sr3wCx'))}">${opt('cancel','sr3wCxCancel')}${opt('move','sr3wCxMove')}</span></div>
    ${c.k==='move'?`<div class="form-group"><label for="sr3w-cx-d">${esc(t('sr3wCxDate'))}</label><input id="sr3w-cx-d" type="date" min="${min}" value="${esc(c.d)}" data-on-change="${_on('_sr3wCxSet','d',_P('value'))}"></div>`:''}
    ${c.k==='cancel'?_offRow('sr3w-off',c.off,'_sr3wOffSet'):''}
    <div class="form-group"><label for="sr3w-cx-why">${esc(t('sr3wCxWhy'))}</label><input id="sr3w-cx-why" type="text" maxlength="200" dir="auto" value="${esc(c.why)}" data-on-input="${_on('_sr3wCxSet','why',_P('value'))}"></div>
    <div class="sr2-dim">${esc(_tnk(c.k==='move'?'sr3wMvN':'sr3wCxN',n).replace('{0}',String(n)))}</div>
    <div role="alert" class="sr2-pop-err" id="sr3w-cx-err">${esc(c.err)}</div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_sr3wCxClose')}">${esc(t('closeBtn'))}</button><button type="button" class="${c.k==='move'?'btn-primary':'btn-red'} sr3w-cx-go"${c.busy?' disabled aria-busy="true"':''} data-on-click="${_on('_sr3wCxGo')}">${esc(t(c.k==='move'?(c.ok&&c.ok===c.d?'n6sAnywayOne':'sr3wMvGo'):'sr3wCxGo'))}</button>`,'_sr3wCxClose');
}
// The riders' message in English and Arabic (the Updates list shows the one of the page's language; WhatsApp takes either).
function _sr3wDate(d,ar){try{return _fmtD(d+'T12:00:00Z',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'},ar?'ar-u-ca-gregory-nu-latn':'en-GB');}catch(_){return d;}}
function _sr3wMsg(k,from,to,why){
  const w=String(why||'').trim(),tail=w?' '+w:'';
  return k==='move'?{en:`The Saturday ride on ${_sr3wDate(from)} is moved to ${_sr3wDate(to)}. Your place is kept.${tail}`,ar:`نُقلت جولة السبت من ${_sr3wDate(from,1)} إلى ${_sr3wDate(to,1)}. مكانك محفوظ.${tail}`}
    :{en:`The Saturday ride on ${_sr3wDate(from)} is cancelled.${tail}`,ar:`أُلغيت جولة السبت يوم ${_sr3wDate(from,1)}.${tail}`};
}
async function _sr3wCxGo(){
  const c=S._sr3wCx,s=c&&_sessGet(c.sid);if(!c||!s||c.busy||!isAdmin())return;
  const sid=s.id,from=_sr2Day(s),why=String(c.why||'').trim();
  if(c.k==='move'&&(!/^\d{4}-\d\d-\d\d$/.test(c.d)||c.d<=todayStr()||c.d===from)){c.err=t('sr3wDateBad');_sr3wCxPaint();return;}
  const live=_sr2Rows(sid).filter(e=>['waiting','waitlist','active'].includes(e.status)),who=live.map(e=>({id:e.id,name:e.name,phone:e.phone,cid:e.customerId}));
  c.busy=true;_sr3wCxPaint();
  let nid='';
  try{
    if(c.k==='move'){
      // A date that already holds a session it clashes with (another Saturday ride, next week's draft) is said first, as the
      // calendar's move says it (_n6sClashOf); the same button then goes ahead (full review 2026-12-22).
      if(c.ok!==c.d){
        let why=[];try{why=(await _sr2Far('sessions','_n6s'+'ClashOf',{...s,session_date:c.d},sid))||[];}catch(_){}
        if(S._sr3wCx!==c)return;
        if(why.length){c.busy=false;c.ok=c.d;c.err=t('n6sClashTitle')+': '+why.join(' · ');_sr3wCxPaint();return;}
      }
      // the calendar's move: staff_move_session, the ride's own moments, its Undo. The id is the one the server gave: with
      // another Saturday ride on the date the moved one is "<date>-sat-2", and the first Saturday ride found there was the other.
      const moved=await _sr2Far('sessions','_n6r'+'MoveDo',sid,c.d);
      if(moved)nid=moved;
    }else{
      S._cnSid=sid;S._cnWhy=why;S._cnOff=c.off;S._cnWal=new Set();
      if(live.length)await _sr2Far('sessions','exec'+'CancelNight'); // Cancel session's own run: the server, the PIN, the money, its Undo
      else{
        const r=await _gatedRpc(t('cnTitle'),a=>_cnRpc({p_id:sid,p_reason:why||null,p_wallet:[],...a},c.off));
        if(r&&!_writeErr(r,'cancel session')){logAction(_lgw(()=>`${t('cnTitle')} · ${sid}`));await _sessReload([sid]);}
      }
      if((_sessGet(sid)||{}).cancelled_at)nid=sid;
    }
  }catch(_){}
  c.busy=false;
  if(!nid){if(S._sr3wCx===c)_sr3wCxPaint();return;} // refused or backed out of: said by the desk's own path
  const msg=_sr3wMsg(c.k,from,c.d,why),st=_sr2S();
  if(c.k==='move'){st.sid=nid;S._sr2Sub='';}
  const nt={nid,k:c.k,en:msg.en,ar:msg.ar,from:c.k==='move'?from:null},sent=await _sr3wNotice(nt);
  S._sr3wCx=null;closeConfirm();_sr2Paint();
  _sr3wWaOpen(nid,who,msg,sent?null:nt);
}
// The riders' note in Updates and the ticket's "moved" mark (staff_sat_notice writes both, and may be asked again: it sets
// moved_from only when it differs and queues a note once a minute). false when it was refused or did not arrive: the
// WhatsApp sheet then says so and offers it again, as the ride is already moved or cancelled (full review 2026-12-22).
async function _sr3wNotice(nt){
  let r;try{r=await sb.rpc('staff_sat_notice',{p_id:nt.nid,p_kind:nt.k,p_en:nt.en,p_ar:nt.ar,p_from:nt.from});}catch(e){r={error:e};}
  if(!r||r.error)return false;
  try{await _sessReload([nt.nid]);}catch(_){}
  return true;
}
async function _sr3wWaRetry(){
  const w=S._sr3wWa;if(!w||!w.nt||w.busy)return;
  w.busy=true;_sr3wWaPaint();
  const ok=await _sr3wNotice(w.nt);
  w.busy=false;if(ok)w.nt=null;
  if(S._sr3wWa!==w)return;
  if(ok)_sr2Paint();
  _sr3wWaPaint();
}
// The prepared WhatsApp message, one tap per rider (the reminders sheet's way): staff send it, nothing goes by itself.
function _sr3wWaOpen(sid,who,msg,nt){S._sr3wWa={sid,who:who.filter(x=>x.phone),lang:S.lang==='ar'?'ar':'en',en:msg.en,ar:msg.ar,nt:nt||null,busy:false};_sr3wWaPaint();} // nt: the riders' note that did not save
function _sr3wWaClose(){S._sr3wWa=null;closeConfirm();}
function _sr3wWaLang(l){const w=S._sr3wWa;if(w){w.lang=l;_sr3wWaPaint();}}
function _sr3wWaText(v){const w=S._sr3wWa;if(!w)return;w[w.lang]=v;const q=encodeURIComponent(v);document.querySelectorAll('.sr3w-wa a[data-wa]').forEach(a=>{a.href='https://wa.me/'+a.getAttribute('data-wa')+'?text='+q;});}
function _sr3wWaPaint(){
  const w=S._sr3wWa;if(!w)return;
  const txt=w[w.lang],q=encodeURIComponent(txt),seen=new Set();
  const L=w.who.filter(x=>{const k=_waDigits(x.phone);if(!k||seen.has(k))return false;seen.add(k);return true;});
  _sr3wPop('sr3w-wa',t('sr3wWaTitle'),`${w.nt?`<div class="sr3w-ll sr3w-nt"><div role="alert" class="sr2-pop-err">${esc(t('sr3wNoteFail'))}</div><button type="button" class="btn-sm btn-muted sr3w-nt-go"${w.busy?' disabled aria-busy="true"':''} data-on-click="${_on('_sr3wWaRetry')}">${esc(t('retryBtn'))}</button></div>`:''}<div class="sr2-pop-f"><span class="sr2-seg" role="group" aria-label="${esc(t('sr3wWaMsg'))}">${[['en','English'],['ar','العربية']].map(([v,l])=>`<button type="button" class="sr2-opt${w.lang===v?' active':''}" aria-pressed="${w.lang===v}" lang="${v}" data-on-click="${_on('_sr3wWaLang',v)}">${l}</button>`).join('')}</span></div>
    <div class="form-group"><label for="sr3w-wa-t">${esc(t('sr3wWaMsg'))}</label><textarea id="sr3w-wa-t" rows="3" dir="auto" data-on-input="${_on('_sr3wWaText',_P('value'))}">${esc(txt)}</textarea></div>
    <div class="sr2-pop-list sr3w-wa" role="list">${L.map(x=>`<div class="sr3w-wa-row" role="listitem"><b dir="auto">${esc(x.name||'—')}</b><a class="btn-sm btn-green" target="_blank" rel="noopener" data-wa="${esc(_waDigits(x.phone))}" href="https://wa.me/${esc(_waDigits(x.phone))}?text=${esc(q)}">${_artIcon('whatsapp',13)} WhatsApp</a></div>`).join('')||`<div class="sr2-dim">${esc(t('sr3wWaNone'))}</div>`}</div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_sr3wWaClose')}">${esc(t('closeBtn'))}</button>`,'_sr3wWaClose');
}
// ── n24 next Saturday's ride, made by itself as a hidden draft (staff_sat_next_draft, idempotent on the server) ──
// Asked after Finish the ride closes the session, and, as a backstop, when the section opens with no Saturday ride ahead.
function _sr3wNext(force){
  if(!sb||S._sr3wNxOff||S._sr3wNxBusy||!(_editOk('satride')||_editOk('sessions')))return;
  if(!force&&S._sr3wNxAt&&Date.now()-S._sr3wNxAt<6e5)return;
  S._sr3wNxBusy=true;S._sr3wNxAt=Date.now();
  Promise.resolve(sb.rpc('staff_sat_next_draft')).then(async({data,error})=>{
    S._sr3wNxBusy=false;
    if(error){if(_rpcAbsent(error))S._sr3wNxOff=true;return;}
    if(data&&data.created&&data.id){await _sessReload([data.id]);logAction(_lgw(()=>`${t('sr3wMade').replace('{0}',shortDate(data.date||data.id))}`));toast(t('sr3wMade').replace('{0}',shortDate(data.date||data.id)),'success');_sr2Paint();}
  },()=>{S._sr3wNxBusy=false;});
}
// Every paint of the section: the settings, the forecast, and the backstop.
function _sr3wEnsure(rides,s){
  _sr3wSetLoad();
  if(s&&_sr3wSat(s))_sr3wWxLoad(s);
  const td=todayStr();
  if(!rides.some(x=>_sr2Day(x)>td))_sr3wNext();
}
function _sr3wDraftLbl(x){return _sr3wIsDraft(x)?' · '+t('n6sDraft'):'';}
function _sr3wOpenBtn(s){
  if(!_sr3wIsDraft(s)||!_sr2Ed()||!_editOk('sessions'))return'';
  return`<span class="sr3w-draft">${esc(t('n6sDraft'))}</span><button type="button" class="btn-sm btn-green sr2-stage-act sr3w-open" data-on-click="${_on('_sr3wOpenReq')}">${esc(t('sr3wOpenReq'))}</button>`;
}
async function _sr3wOpenReq(){
  const s=_sr2Sess();if(!s||!_sr3wIsDraft(s)||!_editOk('sessions'))return;
  await _sr2Far('sessions','toggle'+'Session',s.id,'open');_sr2Paint();
}
