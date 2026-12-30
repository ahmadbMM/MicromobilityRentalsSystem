// ── Booking card: a booking's ticket as its rider sees it, to look at or send (the user, 2026-11-10: "add an option on
// bookings to make staff able to preview it or share as a booking card the same way it appears on customers account add
// it to the 3 dots list on each booking") ──────────────────────────────────────────────────────────────────────────────
// Booking card in a booking's ⋯ menu opens the ticket My Bookings draws for the account (renderBookingTicket; the
// account's riders on that night on one card, as _myRideGroups puts them) and makes a picture of it to share, save or
// copy. The rider's look is written for a page without view-staff (body:not(.view-staff), #tab-myrides), so the card is
// drawn in a frame of its own: the page's stylesheets, a rider page's boxes around it, nothing moving (html.tc-still).
// The frame is the preview. The picture is the card's boxes copied with their computed styles into an svg
// foreignObject (_tcShot) and drawn on a canvas: no library, and nothing the page's policy refuses (the svg goes as a
// data: address; a blob: one taints the canvas in Chrome and Safari). The card leaves out what a rider presses
// (renderBookingTicket's opts.card): a picture cannot be pressed.
function _tcGroup(e){
  const k=_wlKey(e),pk=_partyKey(e),q=getQueue();
  const all=e.customerId?q.filter(x=>x.customerId===e.customerId&&_wlKey(x)===k):pk?q.filter(x=>x.sessionId===e.sessionId&&_partyKey(x)===pk):[e];
  const up=all.filter(_bookingAhead);if(up.some(x=>x.id===e.id))return{g:up,past:false};
  const done=all.filter(_rideCompleted);if(done.some(x=>x.id===e.id))return{g:done,past:true};
  return{g:[e],past:!_bookingAhead(e)}; // cancelled, a no-show, a night not ridden: this booking alone, as a record
}
// The lockers the card names, as customer_lockers hands them to the rider (from yesterday on, its code from lockers):
// the bookings' own, and the account's own on that day.
async function _tcLockers(g){
  const e=g[0],day=String(e.sessionDate||e.sessionId||'').slice(0,10);
  if(!sb||!day||day<_ksaYmd(Date.now()-864e5))return[];
  const cols='id,booking_id,day,period,status,price,receipt_id,lockers(code)',q=[sb.from('locker_rentals').select(cols).in('booking_id',g.map(x=>x.id)).neq('status','cancelled')];
  if(e.customerId)q.push(sb.from('locker_rentals').select(cols).eq('customer_id',e.customerId).is('booking_id',null).eq('day',day).neq('status','cancelled'));
  let rs;try{rs=await Promise.all(q);}catch(_){return[];}
  return rs.flatMap(r=>(r&&!r.error&&Array.isArray(r.data))?r.data:[]).map(x=>({id:x.id,booking_id:x.booking_id,day:x.day,period:x.period,status:x.status,price:x.price,paid:!!x.receipt_id,code:x.lockers&&x.lockers.code}));
}
// The frame's page: the stylesheets the panel has on (styles.css holds every rule app.css does), the language and
// direction on screen, a rider's page around the card.
function _tcDoc(card){
  const de=document.documentElement;
  const css=[...document.querySelectorAll('link[rel="stylesheet"]')].filter(l=>!l.disabled&&!(l.sheet&&l.sheet.disabled)&&/\/(fonts\/fonts|styles|app)\.css(\?|$)/.test(l.href)).map(l=>`<link rel="stylesheet" href="${esc(l.href)}">`).join('');
  return`<!DOCTYPE html><html lang="${esc(de.lang||'en')}" dir="${esc(de.dir||'ltr')}" data-theme="dark" class="notranslate tc-still"><head><meta charset="utf-8">${css}</head><body class="view-customer tc-body"><div id="view-customer" class="active"><div class="view-main"><div id="tab-myrides" class="tab-panel active"><div class="tc-pad">${card}</div></div></div></div></body></html>`;
}
async function _tcOpen(id){
  const e=_qGet(id);if(!e)return;
  document.querySelectorAll('.pay-menu-popup').forEach(m=>m.remove());
  _tcDrop();
  const r=S._tc={id:e.id,busy:true,err:false,blob:null,file:null,url:''};
  _tcPaint(e);
  const {g,past}=_tcGroup(e);
  const [lk]=await Promise.all([_tcLockers(g),_loadQrcode(),typeof _loadRiderParts==='function'?_loadRiderParts().catch(()=>{}):null]); // the code drawn now: the frame has no page code to fill it later; an event's ticket block is a rider part, here before the card is drawn
  const fr=document.querySelector('#confirm-modal .tc-frame');
  if(S._tc!==r||!fr)return;
  // the blank page a new frame starts with can say it has loaded after this (Firefox): only the card's page counts
  const on=()=>{const d=fr.contentDocument;if(!d||!d.querySelector('.tc-pad'))return;fr.removeEventListener('load',on);_tcReady(r,fr);};
  fr.addEventListener('load',on);
  fr.srcdoc=_tcDoc(renderBookingTicket(g,{bookAgain:past,card:true,lk}));
}
// The frame has loaded its stylesheets and pictures: what the page's observers do for a ticket on the page (the code's
// canvas, the data-cssv values) is done here, the frame takes the card's height, and the picture is made.
async function _tcReady(r,fr){
  const d=fr.contentDocument;if(S._tc!==r||!d||!d.body)return;
  _cssvApply(d.body);_qrPaint(d.body);
  try{await d.fonts.ready;}catch(_){}
  const pad=d.querySelector('.tc-pad');if(S._tc!==r||!pad)return;
  const fit=()=>{fr.style.height=Math.ceil(pad.getBoundingClientRect().height)+'px';};
  fit();await new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res)));fit();
  if(S._tc!==r)return;
  try{
    const b=await _tcShot(pad);
    if(S._tc!==r)return;
    const e=_qGet(r.id)||{},name=['MicroMobility-booking',String(e.sessionDate||'').slice(0,10),e.queueNum!=null?String(e.queueNum):''].filter(Boolean).join('-').replace(/[\\/:*?"<>|#\s]+/g,'-');
    r.blob=b;r.file=new File([b],name+'.png',{type:'image/png'});r.url=URL.createObjectURL(b);
  }catch(err){r.err=true;try{_logError('booking card picture: '+((err&&err.message)||err),'share',true);}catch(_){}}
  if(S._tc!==r)return;
  r.busy=false;_tcFoot();
}
function _tcPaint(e){
  const m=document.getElementById('confirm-modal');if(!m)return;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_tcBackdrop',_EV,_EL)}"><div class="confirm-box tc-dlg" role="dialog" aria-modal="true" aria-label="${esc(t('tcMenu'))}">
    <div class="bdg-head"><div class="bdg-title">${t('tcMenu')}</div><button type="button" class="bdg-x x-close" data-on-click="${_on('_tcClose')}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    <div class="tc-sub">${esc(_rowWho(e))}${e.sessionDate?' · '+esc(shortDate(e.sessionDate)):''}</div>
    <div class="tc-view"><iframe class="tc-frame" title="${esc(t('tcFrameLbl'))}"></iframe></div>
    <div class="tc-foot"></div>
  </div></div>`;
  _tcFoot();
}
// The buttons, drawn again when the picture is ready; the frame above is left alone.
function _tcFoot(){
  const r=S._tc,f=document.querySelector('#confirm-modal .tc-foot');if(!r||!f)return;
  const off=r.busy||r.err||!r.blob?' disabled':'',share=_rsCanShare(),copy=!!(navigator.clipboard&&navigator.clipboard.write&&window.ClipboardItem);
  f.innerHTML=`<div class="tc-state" role="status">${r.busy?esc(t('tcMaking')):r.err?esc(t('tcFail')):''}</div>
    <div class="bdg-foot">
      ${copy?`<button type="button" class="btn-secondary tc-copy" data-on-click="${_on('_tcCopy')}"${off}>${_artIcon('copy',14)} ${t('tcCopy')}</button>`:''}
      <button type="button" class="btn-secondary tc-save" data-on-click="${_on('_tcSave')}"${off}>${_artIcon('download',14)} ${t('rsSave')}</button>
      ${share?`<button type="button" class="btn-primary tc-share" data-on-click="${_on('_tcShare')}"${off}>${_artIcon('share',14)} ${t('tcShare')}</button>`:''}
    </div>`;
}
function _tcWho(){const r=S._tc,e=r&&_qGet(r.id);return e?_rowWho(e):'';}
function _tcLog(k){const r=S._tc,msg=_lgw(()=>t(k).replace('{0}',_tcWho()));if(r)logAction(msg,{k:'book',e:'booking',id:r.id});return msg;}
// Inside the tap, with the file already made: no await before navigator.share.
function _tcShare(){
  const r=S._tc;if(!r||!r.file)return;
  navigator.share({files:[r.file]}).then(()=>{_tcLog('tcShared');},err=>{if(err&&err.name==='AbortError')return;toast(t('tcShareFail'),'error');});
}
function _tcSave(){
  const r=S._tc;if(!r||!r.url||!r.file)return;
  const a=document.createElement('a');a.href=r.url;a.download=r.file.name;a.rel='noopener';document.body.appendChild(a);a.click();a.remove();
  toast(_tcLog('tcSaved'));
}
async function _tcCopy(){
  const r=S._tc;if(!r||!r.blob)return;
  try{await navigator.clipboard.write([new ClipboardItem({'image/png':r.blob})]);}catch(_){toast(t('tcCopyFail'),'error');return;}
  toast(_tcLog('tcCopied'));
}
// The picture's address goes a minute later, so a download still starting keeps its file.
function _tcDrop(){const r=S._tc;S._tc=null;if(r&&r.url){const u=r.url;setTimeout(()=>{try{URL.revokeObjectURL(u);}catch(_){}},60000);}}
function _tcClose(){_tcDrop();closeConfirm();}
function _tcBackdrop(event,el){if(event.target===el)_tcClose();}
// ── The picture ── Each box keeps the styles it was drawn with, less those a bare page gives it anyway and its parent
// already passes down (compared in a blank frame, .tc-sandbox); its ::before and ::after go as rules, its pictures and the
// fonts its words need as data: addresses, a canvas as its picture. Drawn at three times its size, less for a card so
// tall a phone's canvas could not hold it (iOS stops at about 16.7 million pixels). Nothing moves in the frame
// (html.tc-still), so no box is caught half way through an animation; an svg's shape stays in its attributes.
const TC_NO=/^(--|animation|transition|cursor|will-change|content-visibility|view-transition|-webkit-locale$)/,TC_GEO=/^(d|x|y|cx|cy|r|rx|ry|width|height)$/;
function _tcRangeHit(ur,cps){
  if(!ur||!String(ur).trim())return true;
  return String(ur).split(',').some(part=>{
    const m=part.trim().replace(/^u\+/i,''),ab=m.includes('-')?m.split('-'):[m.replace(/\?/g,'0'),m.replace(/\?/g,'F')];
    const lo=parseInt(ab[0],16),hi=parseInt(ab[1],16);
    for(const c of cps)if(c>=lo&&c<=hi)return true;
    return false;
  });
}
async function _tcShot(root){
  const doc=root.ownerDocument,win=doc.defaultView,XH='http://www.w3.org/1999/xhtml',SV='http://www.w3.org/2000/svg';
  const sbx=document.createElement('iframe');sbx.className='tc-sandbox';sbx.setAttribute('aria-hidden','true');sbx.tabIndex=-1;
  document.body.appendChild(sbx);
  try{
    const sd=sbx.contentDocument,defs=new Map(),data=new Map(),rules=[],fams=new Set(),text=[];let n=0;
    const defOf=el=>{
      const k=el.namespaceURI+' '+el.localName;let d=defs.get(k);
      if(!d){const x=sd.createElementNS(el.namespaceURI||XH,el.localName);sd.body.appendChild(x);const c=sd.defaultView.getComputedStyle(x);d={};for(let i=0;i<c.length;i++)d[c[i]]=c.getPropertyValue(c[i]);x.remove();defs.set(k,d);}
      return d;
    };
    const inline=u=>{
      if(!u||/^data:/i.test(u))return Promise.resolve(u||'');
      let p=data.get(u);
      if(!p){p=fetch(new URL(u,doc.baseURI).href).then(x=>x.ok?x.blob():null).then(b=>b?new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(String(f.result||''));f.onerror=()=>ok('');f.readAsDataURL(b);}):'').catch(()=>'');data.set(u,p);}
      return p;
    };
    const urls=async(v,base)=>{
      if(!/url\(/i.test(v))return v;
      for(const x of [...v.matchAll(/url\((['"]?)(.*?)\1\)/g)]){if(/^data:/i.test(x[2]))continue;const d=await inline(base?new URL(x[2],base).href:x[2]);v=v.split(x[0]).join(d?`url("${d}")`:'none');}
      return v;
    };
    // pcs: the parent's computed style (none for the picture's own box and the pseudo boxes: everything is written)
    // A ring drawn as a shadow (no offset, no blur, only spread: the code's tile) goes as the outline it looks like:
    // WebKit paints such a shadow in a scaled foreignObject as a pale filled box behind the tile. Written last, so the
    // outline's own computed values do not undo it.
    const decl=async(cs,pcs,def,geo)=>{
      let o='',ring='';
      for(let i=0;i<cs.length;i++){
        const p=cs[i];if(TC_NO.test(p)||(geo&&TC_GEO.test(p)))continue;
        let v=cs.getPropertyValue(p);
        if(pcs&&def&&v===def[p]&&v===pcs.getPropertyValue(p))continue;
        const rg=p==='box-shadow'&&v.match(/^(rgba?\([^)]*\)|#[0-9a-f]+)\s+0px\s+0px\s+0px\s+([\d.]+px)$/i);
        if(rg){ring=`box-shadow:none;outline:${rg[2]} solid ${rg[1]};outline-offset:0px;`;continue;}
        o+=`${p}:${await urls(v)};`;
      }
      return o+ring;
    };
    const walk=async(src,pcs)=>{
      if(src.nodeType===3){text.push(src.nodeValue);return doc.createTextNode(src.nodeValue);}
      if(src.nodeType!==1||/^(script|style|link|iframe|template|noscript)$/.test(src.localName))return null;
      const cs=win.getComputedStyle(src);if(cs.display==='none')return null;
      let dst;
      if(src.localName==='canvas'){
        // the ticket's code painted again at the picture's scale (the one on screen is at the screen's)
        const b=src.parentElement,qc=src.classList.contains('qr-cv')&&b?document.createElement('canvas'):null;
        let u='';try{u=(qc&&QR.paint(qc,b.getAttribute('data-qr')||'',{size:Number(b.getAttribute('data-px'))||112,margin:4,pad:6,k:3,dark:_qrInkOf(b)}))?qc.toDataURL('image/png'):src.toDataURL('image/png');}catch(_){return null;}
        dst=doc.createElementNS(XH,'img');dst.setAttribute('src',u);
      }
      else dst=src.cloneNode(false);
      if(src.localName==='img'){
        ['srcset','sizes','loading','decoding'].forEach(a=>dst.removeAttribute(a));
        const u=await inline(src.currentSrc||src.getAttribute('src')||'');if(!u)return null;dst.setAttribute('src',u);
      }
      String(cs.fontFamily||'').split(',').forEach(f=>fams.add(f.replace(/["']/g,'').trim().toLowerCase()));
      dst.style.cssText=await decl(cs,pcs,defOf(dst),src.namespaceURI===SV&&src.localName!=='svg');
      for(const ps of ['::before','::after']){
        const pc=win.getComputedStyle(src,ps),c=pc.getPropertyValue('content');
        if(!c||c==='none'||c==='normal'||pc.display==='none')continue;
        const k='tcp'+(++n);dst.classList.add(k);text.push(c);
        rules.push(`.${k}${ps}{${await decl(pc,null,null,false)}}`);
      }
      for(const ch of [...src.childNodes]){const c=await walk(ch,cs);if(c)dst.appendChild(c);}
      return dst;
    };
    const box=root.getBoundingClientRect(),w=Math.ceil(box.width),h=Math.ceil(box.height);
    if(!w||!h)throw new Error('empty card');
    const out=await walk(root,null);
    out.style.setProperty('margin','0');
    const cps=new Set([32]);for(const ch of text.join(''))cps.add(ch.codePointAt(0));
    const face=[];
    for(const sh of [...doc.styleSheets]){
      let rs;try{rs=sh.cssRules;}catch(_){continue;}
      for(const ru of [...rs]){
        if(ru.type!==5)continue; // @font-face
        const fam=String(ru.style.getPropertyValue('font-family')).replace(/["']/g,'').trim().toLowerCase();
        if(!fams.has(fam)||!_tcRangeHit(ru.style.getPropertyValue('unicode-range'),cps))continue;
        face.push(await urls(ru.cssText,sh.href||doc.baseURI));
      }
    }
    const st=doc.createElementNS(XH,'style');st.textContent=face.join('')+rules.join('');out.insertBefore(st,out.firstChild);
    // The card is scaled by its own transform, not by the svg's viewBox: WebKit draws a foreignObject at its own size
    // whatever the viewBox says, which left the card a third of the picture.
    const sc=Math.max(1,Math.min(3,Math.sqrt(16e6/(w*h)))),W=Math.round(w*sc),H=Math.round(h*sc);
    out.style.setProperty('transform',`scale(${sc})`);out.style.setProperty('transform-origin','0 0');
    const svg=`<svg xmlns="${SV}" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${new XMLSerializer().serializeToString(out)}</foreignObject></svg>`;
    const img=new Image();
    await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(new Error('card svg did not load'));img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);});
    const c=document.createElement('canvas');c.width=W;c.height=H;
    const x=c.getContext('2d');
    // On the page's own colour first: the last fraction of a pixel the height was rounded up by is not left transparent.
    // Safari can paint an svg's pictures and fonts a moment after it says it has loaded: drawn twice.
    const bg=win.getComputedStyle(root).backgroundColor,paint=()=>{x.clearRect(0,0,W,H);if(bg){x.fillStyle=bg;x.fillRect(0,0,W,H);}x.drawImage(img,0,0,W,H);};
    paint();await new Promise(res=>setTimeout(res,150));paint();
    const b=await new Promise(res=>c.toBlob(res,'image/png'));
    c.width=c.height=0; // its memory goes now (iOS counts every canvas still held)
    if(!b)throw new Error('toBlob');
    return b;
  }finally{sbx.remove();}
}
