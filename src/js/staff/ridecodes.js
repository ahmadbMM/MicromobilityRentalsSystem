// The dialog keeps what staff typed in S._satcd (the list as it will be, this ride's own settings, the codes added), so a
// redraw - a view switched, a row added - loses nothing; Save writes the difference.
function _satcOpen(sid){
  const c=S._satc;if(!c||!c.ok||!_ptnCanEdit())return;
  const ae=document.activeElement;S._satcRet=ae&&ae!==document.body?ae:null;
  const ride={};
  for(const x of c.codes){
    const r=c.rides.find(y=>y.session_id===sid&&y.code===x.code);
    ride[x.code]={on:!r||r.active==null?'list':r.active?'on':'off',pm:!r||!r.own_places?'list':r.places==null?'none':'num',n:r&&r.own_places&&r.places!=null?String(r.places):'',fm:!r||!r.own_fee?'list':r.fee==null?'free':'paid',f:r&&r.own_fee&&r.fee!=null?String(r.fee):'',
      cm:!r||!r.own_close?'list':r.close_at==null?'never':'at',ca:r&&r.own_close?_satcLocal(r.close_at):''};
  }
  const list=c.codes.map(x=>({code:x.code,name:String(x.name||''),places:x.places==null?'':String(x.places),active:!!x.active,paid:x.fee!=null,fee:x.fee==null?'':String(x.fee),logo:_satcLogo(x.code),del:false,..._satcCutOf(x)}));
  // was, rwas: each code and its setting on this ride as the dialog opened on them; Save writes what differs from these.
  S._satcd={sid,view:'ride',busy:false,ride,newAll:[],newRide:[],list,
    was:Object.fromEntries(list.map(x=>[x.code,_satcRow(x)||{}])),rwas:Object.fromEntries(list.map(x=>[x.code,_satcRideRow(ride[x.code])]))};
  _satcPaint();
}
// A closing time both ways between the database (timestamptz) and a date-and-time field, which reads Saudi time (UTC+3).
function _satcLocal(iso){const ms=Date.parse(iso||'');return isNaN(ms)?'':new Date(ms+108e5).toISOString().slice(0,16);}
function _satcIso(v){const m=/^\d{4}-\d\d-\d\dT\d\d:\d\d/.exec(String(v||'')),ms=m?Date.parse(m[0]+':00+03:00'):NaN;return isNaN(ms)?null:new Date(ms).toISOString();}
// A code's closing rule as the dialog holds it: the kind (cm: '' never, weekly, before, at), the weekday and hour, the time
// before the ride as a number and its unit, the date, whether riders are told the time, and the two notes. A code with no
// rule yet starts on Thursday 23:59 and 24 hours, so picking a kind already shows a sensible one.
function _satcCutOf(x){
  const m=Number(x&&x.close_mins)||0,u=m&&m%1440===0?'d':m&&m%60===0?'h':'m';
  return{cm:x&&['weekly','before','at'].includes(x.close_mode)?x.close_mode:'',cd:x&&x.close_dow!=null?String(x.close_dow):'4',ct:String(x&&x.close_time||'23:59').slice(0,5),
    cn:m?String(u==='d'?m/1440:u==='h'?m/60:m):'24',cu:m?u:'h',ca:_satcLocal(x&&x.close_at),cs:!x||x.close_show!==false,cno:String(x&&x.close_note||''),cna:String(x&&x.close_note_ar||'')};
}
// The rule as the database keeps it (only the chosen kind's own fields), or null when what is typed is not one: no hour,
// nothing or more than 30 days before, no date.
function _satcCutRow(x){
  const note=v=>String(v||'').replace(/\s+/g,' ').trim().slice(0,200)||null;
  const o={close_mode:null,close_dow:null,close_time:null,close_mins:null,close_at:null,close_show:x.cs!==false,close_note:note(x.cno),close_note_ar:note(x.cna)};
  if(x.cm==='weekly'){const d=parseInt(x.cd,10);if(!(d>=0&&d<=6)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.ct||'')))return null;o.close_mode='weekly';o.close_dow=d;o.close_time=x.ct;}
  else if(x.cm==='before'){const n=parseInt(x.cn,10),m=n*(x.cu==='d'?1440:x.cu==='h'?60:1);if(!(n>0)||!(m<=43200))return null;o.close_mode='before';o.close_mins=m;}
  else if(x.cm==='at'){const v=_satcIso(x.ca);if(!v)return null;o.close_mode='at';o.close_at=v;}
  return o;
}
// Save writes only what staff changed in the dialog (full review 2026-12-25, app-09#1): it sent every column of a code it
// touched, so whatever this device's copy lacked or a colleague had saved meanwhile (a closing rule, a price) was wiped.
// Columns that make one choice go together: a rule's five, a ride's own places and their number.
const SATC_LIST=[['name'],['places'],['active'],['fee'],['logo'],['close_mode','close_dow','close_time','close_mins','close_at'],['close_show'],['close_note'],['close_note_ar']];
const SATC_RIDE=[['active'],['own_places','places'],['own_fee','fee'],['own_close','close_at']];
function _satcDiff(now,was,groups){const p={};groups.forEach(g=>{if(g.some(k=>now[k]!==was[k]))g.forEach(k=>{p[k]=now[k];});});return Object.keys(p).length?p:null;}
// A code's draft as the database keeps it (null when its closing rule is not one), and a code's draft on the dialog's ride.
function _satcRow(x){
  const cut=_satcCutRow(x);
  return cut&&{name:String(x.name||'').replace(/\s+/g,' ').trim().slice(0,60),places:_ptnNum(x.places,1000),active:!!x.active,fee:x.paid?_satcFeeNum(x.fee):null,logo:x.logo||null,...cut};
}
function _satcRideRow(r){
  const on=(r&&r.on)||'list',pm=(r&&r.pm)||'list',fm=(r&&r.fm)||'list',cm=(r&&r.cm)||'list';
  return{active:on==='list'?null:on==='on',own_places:pm!=='list',places:pm==='num'?_ptnNum(r.n,1000):null,own_fee:fm!=='list',fee:fm==='paid'?_satcFeeNum(r.f):null,
    own_close:cm!=='list',close_at:cm==='at'?_satcIso(r.ca):cm==='now'?new Date().toISOString():null};
}
// What the dialog's draft gives on its ride, in ms (null: the code stays open): this ride's own choice, else the list's
// rule as it is typed now.
function _satcCutDraft(x,r,sid){
  const cm=(r&&r.cm)||'list';
  if(cm==='never')return null;
  if(cm==='now')return Date.now();
  if(cm==='at'){const v=Date.parse(_satcIso(r.ca)||'');return isNaN(v)?null:v;}
  const o=_satcCutRow(x);
  return o&&o.close_mode?_satcCutRule(o.close_mode,o.close_dow,o.close_time,o.close_mins,o.close_at,_satcStart(sid)):null;
}
// Under a rule's fields: what it gives on the ride the dialog was opened from ("This ride: Closes Thu 24 Dec, 11:59 PM").
function _satcCutSay(x,sid){const ms=_satcCutDraft(x,null,sid);return ms==null?'':t('satcViewRide')+': '+_satcCutTxt(ms);}
function _satcCutSaid(id,x){const el=document.getElementById(id+'-csy'),d=S._satcd;if(el&&d)el.textContent=_satcCutSay(x,d.sid);}
// The rule's fields (All rides, and a code being added), on lines of their own in the code's row: the kind, then that
// kind's own fields, then, for a code that closes, the switch that tells riders the time and the notes they read once it
// has closed. on(field, property) is the row's own setter.
function _satcCutHtml(id,x,on,sid){
  const opt=(v,l,cur)=>`<option value="${v}"${String(cur)===String(v)?' selected':''}>${esc(l)}</option>`,cm=x.cm||'';
  let h=`<div class="satc-cut-box"><label for="${id}-cm">${t('satcCut')}<select id="${id}-cm" class="filter-select satc-cut-kind" data-on-change="${on('cm','value')}">${opt('',t('satcCutNever'),cm)}${opt('weekly',t('satcCutWeekly'),cm)}${opt('before',t('satcCutBefore'),cm)}${opt('at',t('satcCutDate'),cm)}</select></label>`;
  if(cm==='weekly')h+=`<label for="${id}-cd">${t('satcCutDay')}<select id="${id}-cd" class="filter-select" data-on-change="${on('cd','value')}">${[0,1,2,3,4,5,6].map(d=>opt(d,_fmtD(new Date(Date.UTC(2024,0,7+d,12)),{weekday:'long',timeZone:'UTC'}),x.cd)).join('')}</select></label>
        <label for="${id}-ct">${t('satcCutTime')}<input type="time" id="${id}-ct" value="${esc(x.ct||'')}" data-on-input="${on('ct','value')}"></label>`;
  if(cm==='before')h+=`<label for="${id}-cn">${t('satcCutN')}<input type="text" data-num id="${id}-cn" min="1" max="43200" inputmode="numeric" value="${esc(x.cn||'')}" data-on-input="${on('cn','value')}"></label>
        <label for="${id}-cu">${t('satcCutUnit')}<select id="${id}-cu" class="filter-select" data-on-change="${on('cu','value')}">${opt('m',t('satcCutMin'),x.cu)}${opt('h',t('satcCutHr'),x.cu)}${opt('d',t('satcCutDays'),x.cu)}</select></label>`;
  if(cm==='at')h+=`<label for="${id}-ca">${t('satcCutWhenL')}<input type="datetime-local" id="${id}-ca" value="${esc(x.ca||'')}" data-on-input="${on('ca','value')}"></label>`;
  if(cm)h+=`<label class="satc-sw" for="${id}-cs"><input type="checkbox" class="web-toggle" role="switch" id="${id}-cs"${x.cs!==false?' checked':''} data-on-change="${on('cs','checked')}"><span>${t('satcCutShow')}</span></label>
        <label class="satc-note" for="${id}-cno">${t('satcCutNote')}<input type="text" id="${id}-cno" maxlength="200" autocomplete="off" value="${esc(x.cno||'')}" data-on-input="${on('cno','value')}"></label>
        <label class="satc-note" for="${id}-cna">${t('satcCutNoteAr')}<input type="text" id="${id}-cna" dir="rtl" lang="ar" maxlength="200" autocomplete="off" value="${esc(x.cna||'')}" data-on-input="${on('cna','value')}"></label>
        <div class="satc-cut-say" id="${id}-csy">${esc(_satcCutSay(x,sid))}</div>`;
  return h+'</div>';
}
function _satcClose(){S._satcd=null;closeConfirm();const r=S._satcRet;S._satcRet=null;if(r&&document.contains(r))try{r.focus({preventScroll:true});}catch(_){}}
function _on_satc_bd(event,el){if(event.target===el&&!(S._satcd&&S._satcd.busy))_satcClose();}
function _satcView(v){const d=S._satcd;if(!d||d.busy)return;d.view=v==='all'?'all':'ride';_satcPaint();}
function _satcR(code,k,v){const d=S._satcd;if(!d)return;const r=d.ride[code]=d.ride[code]||{on:'list',pm:'list',n:'',fm:'list',f:'',cm:'list',ca:''};r[k]=String(v??'');if(k==='pm'||k==='fm'||k==='cm')_satcPaint();}
// A switch is kept as a boolean; a kind, a weekday or a unit redraws (other fields come and go with it); an hour, a number
// or a date typed only renews the line under the rule, so the field keeps its focus.
function _satcL(i,k,v){const x=S._satcd&&S._satcd.list[i];if(!x)return;x[k]=k==='active'||k==='paid'||k==='cs'?!!v:String(v??'');if(k==='paid'||k==='cm'||k==='cd'||k==='cu')_satcPaint();else if(k==='ct'||k==='cn'||k==='ca')_satcCutSaid('satc-l-'+i,x);}
function _satcN(k,i,f,v){const d=S._satcd,x=d&&(k==='a'?d.newAll:d.newRide)[i];if(!x)return;x[f]=f==='paid'||f==='cs'?!!v:String(v??'');if(f==='paid'||f==='cm'||f==='cd'||f==='cu')_satcPaint();else if(f==='ct'||f==='cn'||f==='ca')_satcCutSaid(`satc-${k}n-${i}`,x);}
function _satcAdd(k){
  const d=S._satcd;if(!d||d.busy)return;
  const arr=k==='a'?d.newAll:d.newRide;arr.push({code:'',name:'',places:'',paid:false,fee:'',logo:'',..._satcCutOf(null)});_satcPaint();
  const el=document.getElementById(`satc-${k}nc-${arr.length-1}`);if(el)el.focus();
}
function _satcDel(i){const d=S._satcd,x=d&&d.list[i];if(!x||d.busy)return;x.del=true;_satcPaint();}
function _satcNDel(k,i){const d=S._satcd;if(!d||d.busy)return;(k==='a'?d.newAll:d.newRide).splice(i,1);_satcPaint();}
// The tag: its picture with Change and Remove, or Add a tag image. k: 'l' (the list) or 'a'/'r' (a new code).
function _satcTagHtml(k,i,logo){
  const id=`satc-${k}t-${i}`,dis=S._satcd&&S._satcd.busy?' disabled':'';
  return`<div class="satc-tag"><span class="satc-tag-lbl">${t('satcTag')}</span>${logo?`<img class="satc-tag-img" src="${esc(logo)}" alt="${esc(t('satcTag'))}">`:''}<label class="btn-sm btn-secondary satc-tag-pick" for="${id}"><input type="file" id="${id}" accept="image/png,image/jpeg,image/webp" class="sr-only"${dis} data-on-change="${_on('_satcTagPick',k,i,_EL)}">${t(logo?'satcTagChange':'satcTagAdd')}</label>${logo?`<button type="button" class="btn-sm satc-tag-del"${dis} data-on-click="${_on('_satcTagSet',k,i,'')}">${t('satcTagDel')}</button>`:''}</div>`;
}
function _satcTagRow(k,i){const d=S._satcd;return d?(k==='l'?d.list:k==='a'?d.newAll:d.newRide)[i]:null;}
function _satcTagSet(k,i,v){const x=_satcTagRow(k,i);if(!x)return;x.logo=v;_satcPaint();}
// The picture is drawn again at most 64 px high (a wide logo keeps its shape, up to 480 px wide) as WebP, or PNG
// where the browser writes no WebP; one that is still over 60,000 characters is refused.
function _satcTagPick(k,i,el){
  const f=el&&el.files&&el.files[0];if(el)el.value='';if(!f)return;
  const bad=()=>toast(t('satcTagBad'),'error');
  if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>8e6){bad();return;}
  const rd=new FileReader();
  rd.onerror=bad;
  rd.onload=()=>{const im=new Image();im.onerror=bad;im.onload=()=>{
    const sc=Math.min(1,64/im.naturalHeight,480/im.naturalWidth),w=Math.max(1,Math.round(im.naturalWidth*sc)),h=Math.max(1,Math.round(im.naturalHeight*sc));
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    try{cv.getContext('2d').drawImage(im,0,0,w,h);}catch(_){bad();return;}
    let u='';try{u=cv.toDataURL('image/webp',.92);if(!/^data:image\/webp/.test(u))u=cv.toDataURL('image/png');}catch(_){u='';}
    if(!u||u.length>60000){bad();return;}
    _satcTagSet(k,i,u);
  };im.src=rd.result;};
  rd.readAsDataURL(f);
}
// The Paid code switch and, while it is on, the amount (a code's on every ride, or a new code's).
function _satcFeeHtml(id,paid,fee,onSw,onAmt){
  return`<label class="satc-sw" for="${id}-pd"><input type="checkbox" class="web-toggle" role="switch" id="${id}-pd"${paid?' checked':''} data-on-change="${onSw}"><span>${t('satcPaidSw')}</span></label>${paid?`<label for="${id}-fe">${t('payAmount')}<input type="text" data-num id="${id}-fe" class="satc-fee-in" min="0.01" max="5000" step="0.01" inputmode="decimal" value="${esc(fee)}" data-on-input="${onAmt}"></label>`:''}`;
}
function _satcNewRow(k,i,x){
  return`<div class="satc-row satc-new">
    <label for="satc-${k}nc-${i}">${t('ptnCode')}<input type="text" id="satc-${k}nc-${i}" class="satc-code-in" maxlength="40" autocomplete="off" spellcheck="false" value="${esc(x.code)}" data-on-input="${_on('_satcN',k,i,'code',_P('value'))}"></label>
    <label for="satc-${k}nm-${i}">${t('ptnCodeNameLbl')}<input type="text" id="satc-${k}nm-${i}" maxlength="60" autocomplete="off" placeholder="${esc(t('ptnCodeNamePh'))}" value="${esc(x.name)}" data-on-input="${_on('_satcN',k,i,'name',_P('value'))}"></label>
    <label for="satc-${k}np-${i}">${t(k==='a'?'satcPlacesEach':'satcPlacesRide')}<input type="text" data-num id="satc-${k}np-${i}" min="0" max="1000" inputmode="numeric" placeholder="${esc(t('ptnNoLimit'))}" value="${esc(x.places)}" data-on-input="${_on('_satcN',k,i,'places',_P('value'))}"></label>
    ${_satcFeeHtml(`satc-${k}n-${i}`,!!x.paid,x.fee||'',_on('_satcN',k,i,'paid',_P('checked')),_on('_satcN',k,i,'fee',_P('value')))}
    ${_satcCutHtml(`satc-${k}n-${i}`,x,(f,p)=>_on('_satcN',k,i,f,_P(p)),S._satcd?S._satcd.sid:'')}
    ${_satcTagHtml(k,i,x.logo||'')}
    <button type="button" class="btn-sm satc-del" data-on-click="${_on('_satcNDel',k,i)}">${t('ptnCodeRemove')}</button>
  </div>`;
}
function _satcPaint(){
  const d=S._satcd,m=document.getElementById('confirm-modal');if(!d||!m)return;
  const sess=_sessGet(d.sid);if(!sess){_satcClose();return;}
  const dis=d.busy?' disabled':'',used=code=>getQueue().some(e=>e.rideCode===code); // a booking on any ride keeps its code (the database refuses)
  const tabs=`<div class="satc-tabs" role="group" aria-label="${esc(t('satcDlgTitle'))}">${[['ride','satcViewRide'],['all','satcViewAll']].map(([v,k])=>`<button type="button" class="satc-tab${d.view===v?' active':''}" aria-pressed="${d.view===v}" data-on-click="${_on('_satcView',v)}"${dis}>${t(k)}</button>`).join('')}</div>`;
  let rows,adds,add;
  if(d.view==='ride'){
    rows=d.list.map((x,i)=>{
      if(x.del)return'';
      const r=d.ride[x.code]||{on:'list',pm:'list',n:'',fm:'list',f:'',cm:'list',ca:''},n=_satcLive(d.sid,x.code),opt=(v,l,cur)=>`<option value="${v}"${cur===v?' selected':''}>${esc(l)}</option>`;
      // When the code closes here (2026-12-24): what the choice below gives is said beside the bookings, and the list's own time in "As the list".
      const cm=r.cm||'list',cut=_satcCutDraft(x,r,d.sid),cutL=_satcCutDraft(x,null,d.sid);
      return`<div class="satc-row" data-code="${esc(x.code)}">
        <div class="satc-who">${x.logo?`<img class="code-logo" src="${esc(x.logo)}" alt="" aria-hidden="true">`:''}<b>${esc(String(x.name||'').trim()||x.code)}</b> <span class="ptn-sub">${_ltrH(esc(x.code))} · ${esc(t('satcBookedN').replace('{0}',String(n)))}${cut==null?'':` · <span class="satc-cut${cut<=Date.now()?' is-shut':''}">${esc(_satcCutTxt(cut))}</span>`}</span></div>
        <label for="satc-ro-${i}">${t('satcOnRide')}<select id="satc-ro-${i}" class="filter-select" data-on-change="${_on('_satcR',x.code,'on',_P('value'))}">${opt('list',t('satcAsList').replace('{0}',t(x.active?'amCodeOn':'amCodeOff')),r.on)}${opt('on',t('amCodeOn'),r.on)}${opt('off',t('amCodeOff'),r.on)}</select></label>
        <label for="satc-rm-${i}">${t('satcPlacesRide')}<select id="satc-rm-${i}" class="filter-select" data-on-change="${_on('_satcR',x.code,'pm',_P('value'))}">${opt('list',t('satcAsList').replace('{0}',x.places===''?t('ptnNoLimit'):x.places),r.pm)}${opt('none',t('ptnNoLimit'),r.pm)}${opt('num',t('satcPlNum'),r.pm)}</select></label>
        ${r.pm==='num'?`<label for="satc-rn-${i}">${t('ptnPlaces')}<input type="text" data-num id="satc-rn-${i}" min="0" max="1000" inputmode="numeric" value="${esc(r.n)}" data-on-input="${_on('_satcR',x.code,'n',_P('value'))}"></label>`:''}
        <label for="satc-rf-${i}">${t('satcFeeRide')}<select id="satc-rf-${i}" class="filter-select" data-on-change="${_on('_satcR',x.code,'fm',_P('value'))}">${opt('list',t('satcAsList').replace('{0}',_satcFeeTxt(x.paid?_satcFeeNum(x.fee):null)),r.fm)}${opt('free',t('freeLabel'),r.fm)}${opt('paid',t('satcPaidSw'),r.fm)}</select></label>
        ${r.fm==='paid'?`<label for="satc-rfa-${i}">${t('payAmount')}<input type="text" data-num id="satc-rfa-${i}" class="satc-fee-in" min="0.01" max="5000" step="0.01" inputmode="decimal" value="${esc(r.f||'')}" data-on-input="${_on('_satcR',x.code,'f',_P('value'))}"></label>`:''}
        <label for="satc-rc-${i}">${t('satcCutRide')}<select id="satc-rc-${i}" class="filter-select" data-on-change="${_on('_satcR',x.code,'cm',_P('value'))}">${opt('list',t('satcAsList').replace('{0}',cutL==null?t('satcCutNever'):_satcCutWhen(cutL)),cm)}${opt('never',t('satcCutNever'),cm)}${opt('at',t('satcCutOwn'),cm)}${opt('now',t('satcCutNow'),cm)}</select></label>
        ${cm==='at'?`<label for="satc-rca-${i}">${t('satcCutWhenL')}<input type="datetime-local" id="satc-rca-${i}" value="${esc(r.ca||'')}" data-on-input="${_on('_satcR',x.code,'ca',_P('value'))}"></label>`:''}
      </div>`;}).join('');
    adds=d.newRide.map((x,i)=>_satcNewRow('r',i,x)).join('');
    add=`<button type="button" class="btn-sm btn-secondary satc-add" data-on-click="${_on('_satcAdd','r')}"${dis}>${t('satcAddRide')}</button>`;
  }else{
    rows=d.list.map((x,i)=>x.del?'':`<div class="satc-row" data-code="${esc(x.code)}">
        <div class="satc-who"><b>${_ltrH(esc(x.code))}</b></div>
        <label for="satc-ln-${i}">${t('ptnCodeNameLbl')}<input type="text" id="satc-ln-${i}" maxlength="60" autocomplete="off" placeholder="${esc(t('ptnCodeNamePh'))}" value="${esc(x.name)}" data-on-input="${_on('_satcL',i,'name',_P('value'))}"></label>
        <label for="satc-lp-${i}">${t('satcPlacesEach')}<input type="text" data-num id="satc-lp-${i}" min="0" max="1000" inputmode="numeric" placeholder="${esc(t('ptnNoLimit'))}" value="${esc(x.places)}" data-on-input="${_on('_satcL',i,'places',_P('value'))}"></label>
        <label class="satc-sw" for="satc-la-${i}"><input type="checkbox" class="web-toggle" role="switch" id="satc-la-${i}"${x.active?' checked':''} data-on-change="${_on('_satcL',i,'active',_P('checked'))}"><span>${t('satcOnAll')}</span></label>
        ${_satcFeeHtml(`satc-l-${i}`,!!x.paid,x.fee||'',_on('_satcL',i,'paid',_P('checked')),_on('_satcL',i,'fee',_P('value')))}
        ${_satcCutHtml(`satc-l-${i}`,x,(f,p)=>_on('_satcL',i,f,_P(p)),d.sid)}
        ${_satcTagHtml('l',i,x.logo||'')}
        <button type="button" class="btn-sm satc-del"${used(x.code)?` aria-disabled="true" title="${esc(t('ptnCodeHasBookings'))}"`:''} data-on-click="${used(x.code)?_on('_whyLocked','ptnCodeHasBookings'):_on('_satcDel',i)}"${dis}>${t('ptnCodeRemove')}</button>
      </div>`).join('');
    adds=d.newAll.map((x,i)=>_satcNewRow('a',i,x)).join('');
    add=`<button type="button" class="btn-sm btn-secondary satc-add" data-on-click="${_on('_satcAdd','a')}"${dis}>${t('ptnCodeAdd')}</button>`;
  }
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_satc_bd',_EV,_EL)}"><div class="confirm-box seg-dlg satc-dlg" role="dialog" aria-modal="true" aria-labelledby="satc-title">
    <div class="bdg-head"><h2 class="bdg-title" id="satc-title">${esc(t('satcDlgTitle')+' · '+_evName(sess)+' '+shortDate(sess.session_date||sess.id))}</h2><button type="button" class="bdg-x x-close" data-on-click="${_on('_satcClose')}" aria-label="${esc(t('closeBtn'))}"${dis}>&times;</button></div>
    <div class="seg-body">${tabs}<div class="am-meta">${esc(t(d.view==='ride'?'satcRideHint':'satcAllHint'))}</div>
      <div class="satc-rows">${rows||adds?rows+adds:`<div class="am-meta">${t('ptnNoCodes')}</div>`}</div>${add}</div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_satcClose')}"${dis}>${t('closeBtn')}</button><button type="button" class="btn-primary satc-save" data-on-click="${_on('_satcSave')}"${dis}>${t('saveBtn')}</button></div>
  </div></div>`;
}
async function _satcSave(){
  const d=S._satcd,c=S._satc;if(!d||d.busy||!c||!c.ok||!_ptnCanEdit()||!sb)return;
  const RE=/^[A-Za-z0-9_-]{3,40}$/,num=v=>_ptnNum(v,1000),nm=v=>String(v||'').replace(/\s+/g,' ').trim().slice(0,60);
  // New codes: well formed, and no two alike in any case (the database holds that too).
  const seen=new Set(d.list.filter(x=>!x.del).map(x=>x.code.toLowerCase())),fresh=[];
  for(const [k,arr] of [['a',d.newAll],['r',d.newRide]])for(const x of arr){
    const code=String(x.code||'').trim();
    if(!code&&!nm(x.name)&&!String(x.places||'').trim()&&!x.paid&&!x.logo)continue; // a new row left empty
    if(!RE.test(code)){toast(t('ptnCodeBad'),'error');return;}
    if(seen.has(code.toLowerCase())){toast(t('ptnCodeTwice').replace('{0}',code),'error');return;}
    const fee=x.paid?_satcFeeNum(x.fee):null;if(x.paid&&fee==null){toast(t('satcFeeNeed'),'error');return;}
    const cut=_satcCutRow(x);if(!cut){toast(t('satcCutNeed'),'error');return;}
    seen.add(code.toLowerCase());fresh.push({k,x,code,name:nm(x.name),places:num(x.places),fee,logo:x.logo||null,cut});
  }
  // The list: removed codes, the changes made to the others, new ones (a code made for this ride only is off for the others).
  const del=d.list.filter(x=>x.del).map(x=>x.code),up=[];
  for(const x of d.list){
    if(x.del)continue;
    if(x.paid&&_satcFeeNum(x.fee)==null){toast(t('satcFeeNeed'),'error');return;}
    const row=_satcRow(x);if(!row){toast(t('satcCutNeed'),'error');return;}
    const p=_satcDiff(row,d.was[x.code]||{},SATC_LIST);if(p)up.push({x,p,name:row.name});
  }
  // This ride: each code's own setting where it was changed (back to the list: written as such, which reads as no setting),
  // and the codes made for it.
  const rUp=[];
  for(const x of d.list){
    const r=d.ride[x.code];if(x.del||!r)continue;
    if(r.pm==='num'&&num(r.n)==null){toast(t('satcPlNeed'),'error');return;}
    if(r.fm==='paid'&&_satcFeeNum(r.f)==null){toast(t('satcFeeNeed'),'error');return;}
    if(r.cm==='at'&&!_satcIso(r.ca)){toast(t('satcCutNeed'),'error');return;} // this ride's own closing time (2026-12-24)
    const p=_satcDiff(_satcRideRow(r),d.rwas[x.code]||_satcRideRow(null),SATC_RIDE);if(p)rUp.push({code:x.code,p});
  }
  // A code made for this ride only: its amount is this ride's own (the list's stays free, as it is off for the others).
  // Its closing rule is the code's own (the list's), which only this ride follows.
  for(const f of fresh)if(f.k==='r')rUp.push({code:f.code,p:{active:true,own_places:f.places!=null,places:f.places,own_fee:f.fee!=null,fee:f.fee,own_close:false,close_at:null}});
  if(!del.length&&!up.length&&!fresh.length&&!rUp.length){_satcClose();return;}
  d.busy=true;_satcPaint();
  const fail=()=>{if(S._satcd===d){d.busy=false;_satcPaint();}},ask=async q=>{try{return await q;}catch(e){return{error:e||{message:'failed'}};}};
  if(del.length){ // a code a booking names stays: the database refuses it, and staff switch it off instead
    let n=0;try{const h=await sb.from('queue_entries').select('id',{count:'exact',head:true}).in('ride_code',del);n=h&&!h.error?(h.count||0):0;}catch(e){}
    if(n){toast(t('satcInUse'),'error');fail();return;}
    if(await _wr(sb.from('saturday_codes').delete().in('code',del),'ride codes')){fail();return;}
  }
  // What a write saved becomes what the dialog opened on, so a Save again after a later refusal compares with what stands.
  for(const u of up){
    const r=await ask(sb.from('saturday_codes').update(u.p).eq('code',u.x.code).select('code'));
    if(_writeErr(r,'ride codes')){fail();return;}
    if(!(r.data||[]).length){
      // No row back: a write the database turned away (the edit right or the hours ended meanwhile), or a code that is gone. The
      // list says which: the code still in it, or none of the dialog's codes readable any more, is a refusal.
      const s=await ask(sb.from('saturday_codes').select('code')),L=(s&&s.data)||[];
      if(_writeErr(s,'ride codes')){fail();return;}
      if(L.some(y=>y.code===u.x.code)||!L.length&&d.list.filter(x=>!x.del).length>1){_writeErr({error:{code:'42501',message:'refused'}},'ride codes');fail();return;}
      // Removed on another device: it leaves the dialog, the rest stays as typed.
      const i=d.list.indexOf(u.x);if(i>=0)d.list.splice(i,1);delete d.ride[u.x.code];
      toast(t('lnfGone'),'error');_satcLoad(true);fail();return;
    }
    Object.assign(d.was[u.x.code]||(d.was[u.x.code]={}),u.p);
  }
  // A new code is added, never laid over one a colleague made with the same letters; one this dialog has already sent (its
  // answer was lost, or a later write was refused) is sent over itself.
  const rowOf=f=>({code:f.code,name:f.name,places:f.k==='a'?f.places:null,active:f.k==='a',fee:f.k==='a'?f.fee:null,logo:f.logo,...f.cut});
  const again=fresh.filter(f=>f.x.sent===f.code),add=fresh.filter(f=>f.x.sent!==f.code);
  if(again.length&&await _wr(sb.from('saturday_codes').upsert(again.map(rowOf),{onConflict:'code'}),'ride codes')){fail();return;}
  if(add.length){
    const r=await ask(sb.from('saturday_codes').insert(add.map(rowOf)));
    if(!(r&&r.error&&_errKind(r.error)==='dup'))add.forEach(f=>{f.x.sent=f.code;});
    if(_writeErr(r,'ride codes')){fail();return;}
  }
  // Rows of one write carry the same columns (a column one of them lacks would be written empty): one write for each set.
  const sets=new Map();
  rUp.forEach(u=>{const k=Object.keys(u.p).join();if(!sets.has(k))sets.set(k,[]);sets.get(k).push(u);});
  for(const L of sets.values()){
    if(await _wr(sb.from('saturday_code_rides').upsert(L.map(u=>({session_id:d.sid,code:u.code,...u.p})),{onConflict:'session_id,code'}),'ride codes')){fail();return;}
    L.forEach(u=>{if(d.rwas[u.code])Object.assign(d.rwas[u.code],u.p);});
  }
  const sess=_sessGet(d.sid);
  logAction(_lgw(()=>`${t('satcDlgTitle')}: ${sess?_evName(sess)+' '+shortDate(sess.session_date||sess.id):d.sid} · ${[...up.map(u=>({code:u.x.code,name:u.name})),...fresh].map(x=>x.code+(x.name?' ('+x.name+')':'')).concat(rUp.map(x=>x.code+' '+t('satcViewRide')),del.map(x=>x+' '+t('ptnCodeRemove'))).join(', ')}`));
  toast(t('satcSaved'),'success');
  _satcClose();
  _satcLoad(true);
}
