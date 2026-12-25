// The number as the rider knows it: an invitee's I-001, a Petromin registration's PM-001 / PL-001 / D-001, else #23.
function _qclNum(e){const r=(S.riders||[]).find(x=>x&&x.matched_entry_id===e.id&&x.booking_no);return String(e.inviteNo||(r&&r.booking_no)||'#'+(e.queueNum??'')).slice(0,16);}
// The night's calls kept on the device for the Saudi day (review 2026-12-22): a desk tab or the screen that reloaded started
// empty, and its Call next called again a number another desk had just called. Booking numbers only, as the broadcast.
function _qclKey(){return'cq_qcl_'+_ksaDayOf(Date.now());}
function _qclSave(){try{const k=_qclKey();localStorage.setItem(k,JSON.stringify(S._qclL||[]));Object.keys(localStorage).forEach(x=>{if(/^cq_qcl_\d{4}-/.test(x)&&x!==k)localStorage.removeItem(x);});}catch(_){}}
function _qclRestore(){
  if(S._qclLd)return;S._qclLd=1;
  let a=null;try{a=JSON.parse(localStorage.getItem(_qclKey())||'null');}catch(_){}
  if(Array.isArray(a))a.forEach(p=>_qclRx(p,2));
}
// A call, this desk's own (own) or another's from the channel (own 2: one kept from before a reload): kept, then whatever
// shows it is drawn again.
function _qclRx(p,own){
  if(own!==2)_qclRestore();
  if(!p||typeof p!=='object')return;
  const c={sid:String(p.sid||'').slice(0,40),id:String(p.id||'').slice(0,64),num:String(p.num||'').slice(0,16),desk:Math.trunc(Number(p.desk)),at:String(p.at||'')};
  if(!c.sid||!c.id||!c.num||!(c.desk>=1&&c.desk<=9)||isNaN(Date.parse(c.at)))return;
  const L=S._qclL||(S._qclL=[]),M=S._qcl||(S._qcl=new Map());
  if(L.some(x=>x.id===c.id&&x.at===c.at&&x.desk===c.desk))return; // the same call heard twice
  L.push(c);if(L.length>400)L.splice(0,L.length-400);
  const was=M.get(c.id);if(!was||was.at<=c.at)M.set(c.id,c);
  if(own===2)return;
  _qclSave();
  // Another desk took the booking this desk just took through Call next: the later call (the higher desk on a tie) calls
  // the next number, so each desk has its own rider. Both desks compare the same two calls, so only one moves on.
  const nx=S._qclNx;
  if(!own&&nx&&nx.id===c.id&&c.desk!==nx.desk&&Date.now()-nx.t<15000&&(c.at<nx.at||c.at===nx.at&&c.desk<nx.desk)){S._qclNx=null;setTimeout(()=>_qclNext(nx.sid),0);}
  if(S.view!=='staff'||S.staffTab!=='queue')return;
  if(S.queueView==='screen'){_qclScreen();if(c.sid===S._qclSid)_qclChime();}
  else if(own)renderStaffQueue();else _qPaintSoon();
}
async function _qclSend(c){
  const ch=_n6bPresCh;let r='';
  try{if(ch)r=await ch.send({type:'broadcast',event:'qcl',payload:c});}catch(_){}
  if(r!=='ok')toast(t('qclNotSent'),'error'); // the screens did not hear it: the desk calls again
}
function _qclCall(id){
  const e=_qGet(id);if(!_qclOk(e))return;
  const c={sid:String(e.sessionId),id:String(e.id),num:_qclNum(e),desk:_qclDesk(),at:new Date().toISOString()};
  _qclRx(c,1);
  return _qclSend(c);
}
function _qclNext(sid){
  _qclRestore();
  const M=S._qcl||new Map();
  const e=(_qBySession().get(sid)||[]).filter(x=>_qclOk(x)&&!M.has(x.id)).sort((a,b)=>(a.queueNum||1e9)-(b.queueNum||1e9))[0];
  if(!e){toast(t('qclNone'),'info');return;}
  const p=_qclCall(e.id),c=S._qcl&&S._qcl.get(e.id);
  if(c)S._qclNx={sid,id:c.id,at:c.at,desk:c.desk,t:Date.now()}; // held for the check in _qclRx
  return p;
}
// The screen in a window of its own; a browser that keeps it from opening shows it here instead.
function _qclOpen(sid){
  const u='/bookings/screen?s='+encodeURIComponent(sid);let w=null;
  try{w=window.open(u,'_blank');}catch(_){}
  if(w){try{w.opener=null;}catch(_){}return;}
  S._qclSid=sid;S.queueView='screen';
  try{history.replaceState(history.state,'',location.pathname+'?s='+encodeURIComponent(sid));}catch(_){}
  renderStaffQueue();_pushNav();
}
// Its headings in English and Arabic together, whatever the device's language: the crowd reads both.
function _qclBi(k,n){return({now:['Now calling','النداء الحالي'],prev:['Called','الأرقام السابقة'],desk:['Desk {0}','المكتب {0}']})[k].map((x,i)=>`<span lang="${i?'ar':'en'}" dir="${i?'rtl':'ltr'}">${esc(n==null?x:x.replace('{0}',String(n)))}</span>`).join('');}
function _qclSndOn(){try{return localStorage.getItem('cq_qcl_snd')!=='0';}catch(_){return true;}}
function _qclScreen(){
  _qclRestore();
  let q='';try{q=new URLSearchParams(location.search).get('s')||'';}catch(_){}
  if(q&&_SESSION_ID.test(q))S._qclSid=q;
  if(!S._qclSid)S._qclSid=S.sfSession&&S.sfSession!=='all'?S.sfSession:_currentSessId();
  const b=document.body.classList,first=!b.contains('qcl-mode');b.add('qcl-mode');
  let h=document.getElementById('qcl-page');
  if(!h){
    h=document.createElement('main');h.id='qcl-page';h.setAttribute('aria-labelledby','qcl-title');S._qclSig=''; // a new page is empty: it is filled whatever was drawn last time
    const v=document.getElementById('view-staff');if(v)v.after(h);else document.body.appendChild(h);
    h.addEventListener('pointerdown',()=>{const c=S._qclAc;if(c&&c.state==='suspended')c.resume().catch(()=>{});},{passive:true}); // a browser lets sound start after a tap
  }
  const s=_sessGet(S._qclSid),L=(S._qclL||[]).filter(c=>c.sid===S._qclSid),last=new Map();
  L.forEach(c=>{const w=last.get(c.desk);if(!w||w.at<=c.at)last.set(c.desk,c);});
  const D=[...last.values()],now=D.filter(c=>!D.some(x=>x!==c&&x.id===c.id&&(x.at>c.at||x.at===c.at&&x.desk>c.desk))).sort((a,b)=>a.desk-b.desk),top=now.reduce((m,c)=>!m||c.at>=m.at?c:m,null);
  const on=new Set(now.map(c=>c.id)),prev=[];
  L.slice().sort((a,b)=>a.at<b.at?1:a.at>b.at?-1:0).forEach(c=>{if(prev.length<8&&!on.has(c.id)&&!prev.some(x=>x.id===c.id))prev.push(c);});
  const snd=_qclSndOn();
  const html=`<div class="qcl-wrap"><header class="qcl-top"><div><h1 id="qcl-title" class="qcl-title">${esc(s?_sessShortG(s):t('qclScreen'))}</h1>${s?`<div class="qcl-when">${esc([_sessDayWord(s),_sessAt(s)].filter(Boolean).join(' · '))}</div>`:''}</div>
<div class="qcl-ctl"><button type="button" class="btn-sm btn-muted qcl-snd" aria-pressed="${snd}" data-on-click="${_on('_qclSndTog')}">${_artIcon('bell',14)} ${esc(t('qclSound'))}</button><button type="button" class="btn-sm btn-muted qcl-exit" data-on-click="${_on('_qclExit')}">${_artIcon('close',14)} ${esc(t('qclExit'))}</button></div></header>
<section class="qcl-now" aria-labelledby="qcl-h-now"><h2 id="qcl-h-now" class="qcl-h">${_qclBi('now')}</h2><ul class="qcl-desks" aria-live="polite">${now.length?now.map(c=>`<li class="qcl-desk${c===top?' qcl-new':''}" data-desk="${c.desk}"><bdi dir="ltr" class="qcl-num${c.num.length>4?' qcl-long':''}">${esc(c.num)}</bdi><span class="qcl-dk">${_qclBi('desk',c.desk)}</span></li>`).join(''):'<li class="qcl-desk qcl-none" aria-hidden="true">&ndash;</li>'}</ul></section>
<section class="qcl-prev" aria-labelledby="qcl-h-prev"><h2 id="qcl-h-prev" class="qcl-h">${_qclBi('prev')}</h2><ol class="qcl-list">${prev.map(c=>`<li><bdi dir="ltr">${esc(c.num)}</bdi></li>`).join('')}</ol></section></div>`;
  if(S._qclSig!==html){S._qclSig=html;h.innerHTML=html;} // a repaint that changes nothing leaves the newest call's pulse alone
  if(first)_wakeSync();
}
function _qclSndTog(){const on=!_qclSndOn();try{localStorage.setItem('cq_qcl_snd',on?'1':'0');}catch(_){}if(on)_qclChime(1);_qclScreen();}
// A soft two-note chime, drawn by WebAudio (no file).
function _qclChime(force){
  if(!force&&!_qclSndOn())return;
  try{
    const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
    const c=S._qclAc||(S._qclAc=new A());if(c.state==='suspended')c.resume().catch(()=>{});
    [[784,0],[1047,.24]].forEach(([f,d])=>{
      const o=c.createOscillator(),g=c.createGain(),t0=c.currentTime+.02+d;
      o.type='sine';o.frequency.value=f;
      g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(.28,t0+.03);g.gain.exponentialRampToValueAtTime(.0001,t0+.9);
      o.connect(g);g.connect(c.destination);o.start(t0);o.stop(t0+.95);
    });
  }catch(_){}
}
function _qclExit(){
  const sid=S._qclSid;S.queueView='bookings';S._qclSid=null;S._qclSig='';_qclOff();
  try{const u=new URLSearchParams(location.search);u.delete('s');const qs=u.toString();history.replaceState(history.state,'',location.pathname+(qs?'?'+qs:'')+location.hash);}catch(_){}
  setStaffTab('queue',sid&&_sessGet(sid)?{sid}:undefined);_pushNav();
}
