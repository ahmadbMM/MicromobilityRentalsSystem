// ── The report viewer (S1, 2026-11-13) ──────────────────────────────────────────────────────────────────────────────
// A report opens on a sheet over the staff site, not in a window of its own: nothing for a browser to block after a PIN
// or a slow read, and the same on a phone. The report is drawn in a frame (its own document under the page's policy:
// report.css, no script; its sort and filter are wired from here, _rpLive), with one bar over it: Print, PDF, Excel, CSV
// and, where the device can, Share. The first of those gives the report its number (_rxNumber -> report_log_add, S6),
// and a money report's page is kept as printed (F4). A table too wide for a portrait page turns the page (Q7, S11).
function _rxDoc(){const f=document.querySelector('#rx-modal .rx-frame');try{return f&&f.contentDocument;}catch(_){return null;}}
function _rxView(html,pre){
  const rid=(String(html).match(/data-rx="([^"]*)"/)||[])[1]||'';
  const A=S._rxAuto,auto=!!(A&&!pre&&Date.now()<A.until);if(A)S._rxAuto=null; // a Reports card's PDF button (_rp2Run): saved, not shown
  if(!_rxMoneyOk(rid)){toast(t('adminOnlyMsg'),'error');return;}
  let m=document.getElementById('rx-modal');
  if(!m){m=document.createElement('div');m.id='rx-modal';m.className='rx-modal';document.body.appendChild(m);}
  let kind='',sub='',title='';
  try{const d=new DOMParser().parseFromString(String(html),'text/html'),tl=d.querySelector('.rx-title');kind=(d.querySelector('.rx-k')||{}).textContent||'';sub=tl?[...tl.children].map(e=>e.textContent).join(' · '):'';title=d.title||kind;}catch(_){}
  kind=kind.replace(/\s+/g,' ').trim();sub=sub.replace(/\s+/g,' ').trim();
  let o0=null;try{o0=JSON.parse(_spkUnEsc((String(html).match(/data-rxo="([^"]*)"/)||[])[1]||'null'));}catch(_){}
  S._rxv={rid,html,no:(pre&&pre.no)||'',money:!!REPORT_MONEY[rid],prefix:REPORT_PREFIX[rid]||'RPT',title:String(title).replace(/\s+/g,' ').trim(),kind,opts:(pre&&pre.opts)||o0||null,back:document.activeElement,auto};
  const share=!!(navigator.share&&navigator.canShare);
  m.innerHTML=`<div class="rx-view" role="dialog" aria-modal="true" aria-labelledby="rx-vt">
    <div class="rx-bar">
      <button type="button" class="rx-btn rx-close" aria-label="${esc(t('closeBtn'))}">${_artIcon('close',16)}</button>
      <div class="rx-vt" id="rx-vt"><b>${esc(kind)}</b><span>${esc(sub)}</span></div>
      <span class="rx-vno" aria-live="polite">${S._rxv.no?esc(t('rxNo')+' '+S._rxv.no):''}</span>
      <div class="rx-acts">
        <button type="button" class="rx-btn rx-main-act" data-rx-act="print">${ICON_PRINT}<span>${esc(t('repPrintNow'))}</span></button>
        <button type="button" class="rx-btn" data-rx-act="pdf">${ICON_EXPORT}<span>PDF</span></button>
        <button type="button" class="rx-btn" data-rx-act="xlsx">${ICON_EXPORT}<span>Excel</span></button>
        <button type="button" class="rx-btn" data-rx-act="csv">${ICON_EXPORT}<span>CSV</span></button>
        ${share?`<button type="button" class="rx-btn" data-rx-act="share"><span>${esc(t('rxShare'))}</span></button>`:''}
      </div>
    </div>
    <div class="rx-stage"><iframe class="rx-frame" title="${esc(kind||title)}"></iframe></div>
  </div>`;
  // A sheet only for its PDF is drawn hidden (laid out as shown, so the PDF reads it the same) and goes once it is saved.
  m.hidden=false;m.classList.toggle('rx-bg',auto);if(auto)m.setAttribute('aria-hidden','true');else m.removeAttribute('aria-hidden');document.body.classList.toggle('rx-open',!auto);
  const fr=m.querySelector('.rx-frame'),V=S._rxv;
  fr.addEventListener('load',async()=>{const d=_rxDoc();if(!d)return;try{_cssvApply(d);}catch(_){}try{_ckAlignTables(d.body,true);}catch(_){}try{await _rxBiDoc(d);}catch(_){}try{_rpLive(d);}catch(_){}if(S._rxv&&S._rxv.no)_rxSetNo(S._rxv.no);_rxFit(d);if(V.auto&&S._rxv===V)_rxAutoPdf(V);},{once:true});
  fr.srcdoc=html;
  m.querySelector('.rx-close').addEventListener('click',_rxClose);
  m.querySelectorAll('[data-rx-act]').forEach(b=>b.addEventListener('click',()=>_rxAct(b.dataset.rxAct,b)));
  if(!_rxView._k){_rxView._k=1;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S._rxv&&!S._rxv.auto&&!document.getElementById('rx-modal').hidden){e.preventDefault();_rxClose();}});}
  if(!auto)try{m.querySelector('.rx-close').focus();}catch(_){}
}
async function _rxBiDoc(d){
  if(!d||!d.documentElement.classList.contains('rx-pt')||(S.lang||'en')==='ar')return;
  try{await loadLangPack('ar');}catch(_){}
  const SL=typeof LANG_STAFF!=='undefined'?LANG_STAFF:{},cur=S.lang||'en';
  const src=Object.assign({},LANG.en||{},SL.en||{},LANG[cur]||{},SL[cur]||{}),ar=Object.assign({},LANG.ar||{},SL.ar||{});
  const rev=new Map();for(const k in src){const v=String(src[k]||'').trim();if(v&&v.length<60&&ar[k]&&!rev.has(v))rev.set(v,ar[k]);}
  d.querySelectorAll('.rx-k,.rx-main th,.rx-main h2,.rx-main .total-lbl').forEach(el=>{
    if(el.querySelector('.rx-ar'))return;
    const tx=el.textContent.replace(/\s+/g,' ').trim(),a=rev.get(tx);
    if(a&&a!==tx){const sp=d.createElement('span');sp.className='rx-ar';sp.lang='ar';sp.dir='rtl';sp.textContent=a;el.appendChild(sp);}
  });
}
function _rxClose(){
  const m=document.getElementById('rx-modal');if(!m)return;
  m.hidden=true;m.innerHTML='';document.body.classList.remove('rx-open');
  const b=S._rxv&&!S._rxv.auto&&S._rxv.back;S._rxv=null;try{if(b&&b.focus)b.focus();}catch(_){} // a hidden sheet took no focus, so gives none back
}
// The hidden sheet's PDF, as the PDF button makes it; then the sheet goes. Urdu, Hindi, Nepali and Bengali save through
// the browser's own print (_rxPdfOut), which needs the sheet shown: there it opens as Open opens it.
async function _rxAutoPdf(V){
  if(/^(ur|hi|ne|bn)$/.test(S.lang||'')){_rxReveal(V);_rp2PdfIdle();return _rxAct('pdf');}
  try{await _rxAct('pdf');}finally{if(S._rxv===V)_rxClose();if(!(S._rxv&&S._rxv.auto))_rp2PdfIdle();}
}
function _rxReveal(V){
  const m=document.getElementById('rx-modal');if(!m||S._rxv!==V)return;
  V.auto=false;m.classList.remove('rx-bg');m.removeAttribute('aria-hidden');document.body.classList.add('rx-open');
  try{m.querySelector('.rx-close').focus();}catch(_){}
}
// A table wider than a portrait page turns the page to landscape (Q7: chosen for you); one wider still sets its type a
// step smaller. Measured at the printed page's width (A4 less the margins, about 718px), then put back.
function _rxFit(d){
  try{
    const b=d.body,w0=b.style.width,m0=b.style.maxWidth;b.style.width='718px';b.style.maxWidth='718px';
    let wide=false;d.querySelectorAll('.rx-main table').forEach(tb=>{if(tb.scrollWidth>722){wide=true;if(tb.scrollWidth>1050)tb.classList.add('rx-dense');}});
    b.style.width=w0;b.style.maxWidth=m0;
    const or=d.documentElement.getAttribute('data-or');if(or)wide=or==='l'; // a builder that names the page's way round (the merch report, 2026-12-03)
    if(wide){d.documentElement.classList.add('rx-land');const sh=[...d.styleSheets].find(x=>String(x.href||'').includes('report.css'));if(sh)sh.insertRule('@page{size:A4 landscape}',sh.cssRules.length);}
  }catch(_){}
}
function _rxSetNo(no){
  const d=_rxDoc();
  if(d){d.querySelectorAll('.rx-no').forEach(e=>{e.textContent=no;});
    try{const h=d.documentElement,cur=h.style.getPropertyValue('--rp-run');if(cur&&!cur.includes(no))h.style.setProperty('--rp-run',cur.replace(/"\s*$/,' · '+no.replace(/["\\]/g,'')+'"'));}catch(_){}}
  const v=document.querySelector('#rx-modal .rx-vno');if(v)v.textContent=t('rxNo')+' '+no;
}
// The report's number, asked once per report on the sheet: the first print, save, share or export.
function _rxNumber(via){
  const V=S._rxv;if(!V)return Promise.resolve('');
  if(V.no)return Promise.resolve(V.no);
  if(V.busy)return V.busy;
  V.busy=(async()=>{
    const d=_rxDoc(),rows=d?d.querySelectorAll('.rx-main tbody tr').length:null;
    const copy=V.money&&d?'<!DOCTYPE html>'+d.documentElement.outerHTML:null;
    let r;try{r=await sb.rpc('report_log_add',{p_report:/^[a-z][a-z0-9_]{0,39}$/.test(V.rid)?V.rid:'report',p_prefix:V.prefix,p_title:String(V.title||V.kind).slice(0,200),p_opts:V.opts||{},p_money:V.money,p_via:via,p_rows:rows,p_copy:copy});}catch(e){r={error:e};}
    if(r&&!r.error&&r.data&&r.data.no){V.no=r.data.no;if(S._rxv===V)_rxSetNo(V.no);} // only on its own report, still open (bug hunt 2026-11-18)
    // No number came back (full review 2026-12-22, app53-4): said in words; a money report then stays on the sheet (_rxAct),
    // its number and kept copy are the record. A database before report_log_add goes on as it did.
    V.noErr=!!(r&&r.error&&!_rpcAbsent(r.error));
    if(V.noErr&&S._rxv===V)_writeErr(r,'report number');
    V.busy=null;return V.no;
  })();
  return V.busy;
}
function _rxFile(ext){
  const V=S._rxv||{},base=[V.kind,V.no||_ksaYmd(new Date())].filter(Boolean).join(' ');
  return base.replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim().slice(0,90)+'.'+ext;
}
function _rxNoStop(V){return !!(V&&V.money&&!V.no&&V.noErr);} // a money report whose number was refused does not leave the device
async function _rxAct(act,btn){
  const V=S._rxv;if(!V)return;
  if(btn){btn.disabled=true;setTimeout(()=>{btn.disabled=false;},1200);}
  if(act==='print'){
    await _rxNumber('print');
    if(S._rxv!==V||_rxNoStop(V))return; // closed, or another report opened, while its number was asked (bug hunt 2026-11-18)
    const f=document.querySelector('#rx-modal .rx-frame');
    try{f.contentWindow.focus();f.contentWindow.print();}catch(e){toast(t('errSomethingWrong'),'error');}
    return;
  }
  if(act==='xlsx'){await _rxNumber('xlsx');if(S._rxv!==V||_rxNoStop(V))return;const d=_rxDoc();if(d)_vrbXlsx(_rxSheets(d),_rxFile('xlsx'));return;}
  if(act==='csv'){await _rxNumber('csv');if(S._rxv!==V||_rxNoStop(V))return;const d=_rxDoc();if(!d)return;const rows=_rxMainRows(d);if(!rows.length){toast(t('anNoData2'),'info');return;}_downloadCsv(_rxFile('csv'),_rxCsvRows(d,rows),V.kind,rows.length-1);return;}
  if(act==='pdf'||act==='share'){await _rxNumber(act==='share'?'share':'pdf');if(S._rxv!==V||_rxNoStop(V))return;return _rxPdfOut(act==='share');}
}
// ── The PDF (S10, F2: a real PDF with every page, its text searchable, made on the device) ────────────────────────────
// jsPDF (vendor/, 115 KB gzipped) and the IBM Plex Sans Arabic faces (its Latin is Plex Sans) are fetched the first time
// a PDF is asked for, never before. The PDF is drawn from the report as it is on the sheet - its head, figures, headings,
// tables (the heading row again on every page, quantities at the end of their column), lines and notes - with the
// report's name, number and "Page 2 of 3" at the foot of every page. Arabic is joined by jsPDF; Urdu's own letters,
// Hindi, Nepali and Bengali need shaping it does not do, so in those languages the button opens the browser's own Save
// as PDF instead, which draws them right.
let _rxPdfLib=null;
function _rxPdfLoad(){
  if(_rxPdfLib)return _rxPdfLib;
  _rxPdfLib=(async()=>{
    if(!window.jspdf)await new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='/vendor/jspdf-2.5.2.umd.min.js';sc.addEventListener('load',res);sc.addEventListener('error',rej);document.head.appendChild(sc);});
    const b64=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(u);const b=new Uint8Array(await r.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return btoa(s);};
    const [reg,semi,logo]=await Promise.all([b64('/vendor/pdf/IBMPlexSansArabic-Regular.ttf'),b64('/vendor/pdf/IBMPlexSansArabic-SemiBold.ttf'),b64('/logo-dark.png?v=2').catch(()=>null)]);
    return{reg,semi,logo:logo?'data:image/png;base64,'+logo:null};
  })();
  _rxPdfLib.catch(()=>{_rxPdfLib=null;});
  return _rxPdfLib;
}
async function _rxPdfOut(share){
  const V=S._rxv,d=_rxDoc();if(!V||!d)return;
  if(/^(ur|hi|ne|bn)$/.test(S.lang||'')){toast(t('rxPdfPrint'),'info');try{const f=document.querySelector('#rx-modal .rx-frame');f.contentWindow.focus();f.contentWindow.print();}catch(_){}return;}
  let lib;try{lib=await _rxPdfLoad();}catch(_){toast(t('errConnection'),'error');return;}
  if(S._rxv!==V)return; // closed while the library came
  let blob;try{blob=_rxPdfMake(d,lib);}catch(e){toast(t('errSomethingWrong'),'error');try{_writeLog(e,'rx pdf');}catch(_){}return;}
  const name=_rxFile('pdf');
  if(share&&typeof File==='function'){
    const file=new File([blob],name,{type:'application/pdf'});
    // A share sheet the browser refuses (the tap's permission ran out over the reads: NotAllowedError) saves the file below
    // instead; only the staffer's own cancel ends here (bug hunt 2026-11-18).
    if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:V.kind});return;}catch(e){if(e&&e.name==='AbortError')return;}}
  }
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';
  document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},4000);
}
function _rxPdfMake(d,lib){
  const land=d.documentElement.classList.contains('rx-land'),rtl=d.documentElement.dir==='rtl',look=(d.documentElement.className.match(/lk-([abc])/)||[])[1]||'a';
  const P=new window.jspdf.jsPDF({orientation:land?'landscape':'portrait',unit:'pt',format:'a4',compress:true});
  P.addFileToVFS('rxr.ttf',lib.reg);P.addFont('rxr.ttf','Plex','normal');P.addFileToVFS('rxb.ttf',lib.semi);P.addFont('rxb.ttf','Plex','bold');
  const W=P.internal.pageSize.getWidth(),H=P.internal.pageSize.getHeight(),M=40,FOOT=44,x0=M,x1=W-M,CW=x1-x0;
  const INK=[20,24,21],MUT=[90,99,92],LINE=[217,220,213],GRN=[12,122,61],SOFT=[233,245,238];
  let y=M;
  const tx=e=>e?_rpCellTxt(e):'';
  const font=(b,sz,c)=>{P.setFont('Plex',b?'bold':'normal');P.setFontSize(sz);P.setTextColor(...(c||INK));};
  // a logical x (from the reading start) to the page, and the alignment with it
  const X=lx=>rtl?W-lx:lx,AL=a=>rtl?(a==='left'?'right':a==='right'?'left':a):a;
  const put=(s,lx,yy,a)=>{if(s)P.text(String(s),X(lx),yy,{align:AL(a||'left')});};
  const need=h=>{if(y+h>H-FOOT){P.addPage();y=M;return true;}return false;};
  const wrap=(s,w)=>P.splitTextToSize(String(s||''),Math.max(10,w));
  const rule=(yy,c,wd)=>{P.setDrawColor(...(c||LINE));P.setLineWidth(wd||.6);P.line(x0,yy,x1,yy);};
  // the head
  const kind=tx(d.querySelector('.rx-k')),no=tx(d.querySelector('.rx-no')),noTxt=no&&no!=='—'?t('rxNo')+' '+no:'';
  if(look==='b'){
    if(lib.logo)try{P.addImage(lib.logo,'PNG',rtl?x1-33.5:x0,y,33.5,48);}catch(_){}
    const co=d.querySelectorAll('.rx-coi > *');let cy=y+10;
    [...co].forEach((e,i)=>{font(i===0,i===0?10:7.5,i===0?INK:MUT);put(tx(e),x0+46,cy);cy+=i===0?12:10;});
    font(true,17);put(kind,CW+M,y+14,'right');
    let fy=y+30;d.querySelectorAll('.rx-facts tr').forEach(r=>{font(false,7.5,MUT);put(tx(r.cells[0]),CW+M-90,fy,'right');font(true,7.5);put(tx(r.cells[1]),CW+M,fy,'right');fy+=10;});
    y=Math.max(cy,fy,y+52)+4;rule(y,INK,.8);y+=16;
  }else{
    if(lib.logo)try{P.addImage(lib.logo,'PNG',rtl?x1-21:x0,y-8,21,30);}catch(_){}
    font(true,10.5);put(kind,x0+32,y+14);
    if(noTxt){font(false,8,MUT);put(noTxt,CW+M,y+14,'right');}
    y+=24;rule(y,INK,1.4);y+=18;
  }
  const tl=d.querySelector('.rx-title');
  if(tl){const h=tl.querySelector('h1'),sp=tl.querySelector('span');font(true,15);wrap(tx(h),CW).forEach(l=>{need(18);put(l,x0,y);y+=18;});if(sp){font(false,9.5,MUT);put(tx(sp),x0,y-2);y+=12;}}
  const meta=[...d.querySelectorAll('.rx-meta > span')].map(tx).filter(Boolean).join('   ·   ');
  if(meta){font(false,7.5,MUT);wrap(meta,CW).forEach(l=>{put(l,x0,y);y+=10;});}
  y+=8;
  // the figures
  const tiles=el=>{
    const items=[...el.querySelectorAll('.total-item')].map(i=>({v:tx(i.querySelector('.total-num')),l:tx(i.querySelector('.total-lbl')),hero:i.classList.contains('dark')})).filter(i=>i.v||i.l);
    if(!items.length)return;
    if(look==='c'){const hi=items.findIndex(i=>i.hero),h=items.splice(hi>=0?hi:0,1)[0];need(52);P.setFillColor(...SOFT);P.rect(x0,y,CW,46,'F');P.setFillColor(...GRN);P.rect(rtl?x1-3:x0,y,3,46,'F');font(true,20,GRN);put(h.v,x0+14,y+24);font(false,8,MUT);put(h.l,x0+14,y+37);y+=56;}
    const per=Math.max(1,Math.min(items.length,Math.floor(CW/110))),w=CW/per;
    for(let i=0;i<items.length;i+=per){need(38);const row=items.slice(i,i+per);
      row.forEach((it,j)=>{const lx=x0+j*w+8;font(true,look==='b'?11:12.5);put(it.v,lx,y+16);font(false,7.5,MUT);put(it.l,lx,y+28);});
      P.setDrawColor(...(look==='b'?INK:LINE));P.setLineWidth(.6);if(look==='b')P.rect(x0,y,CW,36);else{P.line(x0,y,x1,y);P.line(x0,y+36,x1,y+36);}
      y+=44;}
    y+=4;
  };
  // A cell with links, line by line as it is on the sheet (its <br>s): each line's words and the address it opens.
  const parts=td=>{
    if(!td.querySelector('a.rx-lk[href]'))return null;
    const out=[{s:'',u:''}];
    for(const c of td.childNodes){const o=out[out.length-1];if(c.nodeName==='BR'){out.push({s:'',u:''});continue;}o.s+=c.textContent;if(c.nodeName!=='A'||!/^(https:\/\/|mailto:)/.test(c.href))continue;o.u=c.href;
      // beside Arabic words the PDF turned a number's groups round (8888 777 55 966+): there the number has a line of its own
      const b=rtl&&c.querySelector('bdi'),n=b?b.textContent:'';if(n&&n!==c.textContent){o.s=o.s.slice(0,-n.length);out.push({s:n,u:c.href});}}
    return out.map(o=>({s:o.s.replace(/\s+/g,' ').trim(),u:o.u})).filter(o=>o.s);
  };
  // a table, its heading row again on every page
  const table=tb=>{
    const hr=tb.tHead&&tb.tHead.rows[tb.tHead.rows.length-1];if(!hr)return;
    const n=hr.cells.length,head=[...hr.cells].map(tx),num=[...hr.cells].map(c=>c.classList.contains('ck-num')||c.classList.contains('rp-te'));
    const rows=[];[...tb.tBodies].concat(tb.tFoot?[tb.tFoot]:[]).forEach(b=>[...b.rows].forEach(r=>{if(r.classList.contains('rp-hide'))return;rows.push(r.cells.length===n?{c:[...r.cells].map(tx),p:[...r.cells].map(parts),tot:b===tb.tFoot||r.classList.contains('rp-b8')}:{g:tx(r)});}));
    const fs=n>9?6.8:n>6?7.4:8;font(false,fs);
    const wd=head.map((h,j)=>{let m=P.getTextWidth(h)+10;for(const r of rows.slice(0,300))if(r.c)m=Math.max(m,Math.min(Math.max(...(r.p[j]?r.p[j].map(o=>o.s):[r.c[j]]).map(x=>P.getTextWidth(x)))+10,CW*0.45));return Math.max(26,m);});
    const sum=wd.reduce((a,b)=>a+b,0),k=CW/sum,ws=wd.map(w=>w*k);
    const lh=fs*1.25,pad=4;
    const cellX=j=>x0+ws.slice(0,j).reduce((a,b)=>a+b,0);
    const drawHead=()=>{font(true,fs-.4,MUT);const lines=head.map((h,j)=>wrap(h,ws[j]-pad*2));const hh=Math.max(...lines.map(l=>l.length))*lh+pad*2;need(hh+lh*2);
      lines.forEach((ls,j)=>ls.forEach((l,i)=>put(l,num[j]?cellX(j)+ws[j]-pad:cellX(j)+pad,y+pad+lh*(i+.8),num[j]?'right':'left')));y+=hh;rule(y,INK,.9);};
    drawHead();
    for(const r of rows){
      if(r.g!=null){if(need(lh+pad*2+4))drawHead();P.setFillColor(238,243,239);P.rect(x0,y,CW,lh+pad*2,'F');font(true,fs);put(r.g,x0+pad,y+pad+lh*.8);y+=lh+pad*2;continue;}
      font(r.tot,fs);const at=[],lines=r.c.map((c,j)=>{if(!r.p[j])return wrap(c,ws[j]-pad*2);at[j]=[];return r.p[j].flatMap(o=>wrap(o.s,ws[j]-pad*2).map(l=>{at[j].push(o.u);return l;}));});const rh=Math.max(1,...lines.map(l=>l.length))*lh+pad*2;
      if(need(rh))drawHead();
      lines.forEach((ls,j)=>ls.forEach((l,i)=>{
        const u=at[j]&&at[j][i],by=y+pad+lh*(i+.8);if(u)P.setTextColor(...GRN);
        put(l,num[j]?cellX(j)+ws[j]-pad:cellX(j)+pad,by,num[j]?'right':'left');
        if(!u)return;
        const w=P.getTextWidth(l),lx=num[j]?cellX(j)+ws[j]-pad-w:cellX(j)+pad,px=rtl?W-lx-w:lx; // the line underlined, and a tap anywhere on it opens it
        P.setDrawColor(...GRN);P.setLineWidth(.4);P.line(px,by+1.2,px+w,by+1.2);P.link(px,by-lh*.85,w,lh,{url:u});P.setTextColor(...INK);
      }));
      y+=rh;if(r.tot&&look==='b'){rule(y,INK,.6);rule(y+2,INK,.6);y+=3;}else rule(y,[230,232,227],.4);
    }
    y+=10;
  };
  const para=(s,b,sz,c,a)=>{if(!s)return;font(b,sz,c);wrap(s,CW).forEach(l=>{need(sz*1.4);put(l,a==='right'?x1:x0,y+sz,a);y+=sz*1.4;});};
  const walk=el=>{
    for(const e of el.children){
      if(e.hidden||getComputedStyle(e).display==='none'||e.classList.contains('rp-tools'))continue;
      const tg=e.tagName;
      if(e.classList.contains('totals')){tiles(e);continue;}
      if(tg==='TABLE'){table(e);continue;}
      if(/^H[1-4]$/.test(tg)||e.classList.contains('rp-nath')){need(30);y+=6;para(tx(e),true,10.5);y+=2;continue;}
      if(e.classList.contains('rp-row')){const v=e.querySelector('strong,b');need(13);font(e.classList.contains('rp-sub'),8.5,e.classList.contains('rp-sub')?MUT:INK);put(tx(e).replace(v?tx(v):'','').trim(),x0+(e.classList.contains('rp-sub')?12:0),y+9);font(true,8.5);put(v?tx(v):'',x1-x0+M,y+9,'right');y+=13;continue;}
      if(tg==='svg'||tg==='IMG'||tg==='CANVAS'||tg==='SCRIPT')continue;
      if(tg==='UL'||tg==='OL'){[...e.children].forEach(li=>para('•  '+tx(li),false,8.5));y+=4;continue;}
      const blocks=[...e.children].some(c=>/^(DIV|TABLE|SECTION|UL|OL|H[1-4]|P)$/.test(c.tagName)||c.classList.contains('totals'));
      if(blocks){walk(e);continue;}
      const s=tx(e);if(s)para(s,false,8.5,INK);
    }
  };
  const main=d.querySelector('.rx-main');if(main)walk(main);
  d.querySelectorAll('.mm-chip,.mm-note').forEach(e=>para(tx(e),e.classList.contains('mm-chip'),9,INK,'right'));
  // the foot of every page
  const pages=P.getNumberOfPages(),foot='MicroMobility · '+kind+(noTxt?' · '+noTxt:''),by=tx(d.querySelector('.rx-by')); // who took it, when, how many rows (2026-12-31)
  for(let i=1;i<=pages;i++){P.setPage(i);rule(H-FOOT+6,LINE,.5);font(false,7,MUT);put(foot,x0,H-FOOT+18);put(t('repPageOf').replace('{0}',i).replace('{1}',pages),x1-x0+M,H-FOOT+18,'right');if(by)put(by,x0,H-FOOT+29);}
  return P.output('blob');
}
// ── A report as cells: the Excel workbook and the CSV read the drawn report, so every report exports the same way ──
function _rxVal(td){
  const tx=_rpCellTxt(td);
  if(!tx||/%/.test(tx))return tx;
  // A phone or a zero-padded code stays text (bug hunt 2026-12-09, app49-1): +966501234567 came out as 966501234567, 05... lost its 0.
  if(/^[^\p{L}\d+]*(\+\d{6,}|0\d)/u.test(tx)||/\d{10,}/.test(tx))return tx;
  const n=_rpNum(tx);return n!=null&&/^[^\p{L}]*(SAR|ر\.س)?[^\p{L}]*$/u.test(tx)?n:tx;
}
function _rxTableRows(tb){
  const hr=tb.tHead&&tb.tHead.rows[tb.tHead.rows.length-1];if(!hr)return null;
  const n=hr.cells.length,head=[...hr.cells].map(_rpCellTxt),rows=[],st=[];
  [...tb.tBodies].concat(tb.tFoot?[tb.tFoot]:[]).forEach(b=>[...b.rows].forEach(r=>{
    if(r.classList.contains('rp-hide'))return;
    if(r.cells.length===n){rows.push([...r.cells].map(_rxVal));st.push(b===tb.tFoot||r.classList.contains('rp-b8')||r.querySelector('.rp-tot')?5:0);}
    else{const tx=_rpCellTxt(r);if(tx){rows.push([tx,...Array(n-1).fill('')]);st.push(5);}}
  }));
  return{head,rows,st,n};
}
function _rxMainRows(d){
  let best=null;d.querySelectorAll('.rx-main table').forEach(tb=>{if(tb.closest('.rx-facts'))return;const x=_rxTableRows(tb);if(x&&(!best||x.rows.length>best.rows.length))best=x;});
  return best?[best.head,...best.rows]:[];
}
// The CSV carries the whole report, as Excel does (full review 2026-12-22, app53-5): the longest table first, as it always
// was, then the summary and every other table under its name. It kept only the longest table and said nothing.
function _rxCsvRows(d,main){
  const out=main.slice(),mh=JSON.stringify(main[0]),mn=main.length-1;let seen=false;
  _rxSheets(d).forEach((x,i)=>{
    if(i>0&&!seen&&x.rows.length===mn&&JSON.stringify(x.head)===mh){seen=true;return;} // the main table, already on top
    if(x.rows.length)out.push([],[x.name],x.head,...x.rows);
  });
  return out;
}
function _rxSheets(d){
  const V=S._rxv||{},sum=[],sumSt=[];
  const add=(a,b,st)=>{sum.push([a,b==null?'':b]);sumSt.push(st||0);};
  add(V.kind||'',V.no||'',5);
  const tl=d.querySelector('.rx-title');if(tl)add(_rpCellTxt(tl),'');
  d.querySelectorAll('.rx-meta > span').forEach(x=>{const b=x.querySelector('b');add(_rpCellTxt(x).replace(b?_rpCellTxt(b):'','').trim(),b?_rpCellTxt(b):'');});
  d.querySelectorAll('.rx-main .total-item').forEach(x=>{const l=x.querySelector('.total-lbl'),v=x.querySelector('.total-num');if(l&&v)add(_rpCellTxt(l),_rxVal(v));});
  d.querySelectorAll('.rx-main .rp-row').forEach(x=>{const v=x.querySelector('strong,b');if(v)add(_rpCellTxt(x).replace(_rpCellTxt(v),'').trim(),_rxVal(v),x.classList.contains('rp-sub')?0:0);});
  const sheets=[{name:t('rxSummary'),head:[t('rxItem'),t('ckValue')],rows:sum,st:sumSt,widths:[34,22]}];
  let i=0;
  d.querySelectorAll('.rx-main table').forEach(tb=>{
    if(tb.closest('.rx-facts'))return;const x=_rxTableRows(tb);if(!x||!x.rows.length)return;i++;
    let h=tb.previousElementSibling;while(h&&!/^H[1-4]$/.test(h.tagName)&&!h.classList.contains('rp-nath'))h=h.previousElementSibling;
    const widths=x.head.map((c,j)=>Math.max(8,Math.min(40,Math.max(String(c).length,...x.rows.slice(0,200).map(r=>String(r[j]==null?'':r[j]).length))+2)));
    sheets.push({name:(h?_rpCellTxt(h):'')||(t('rxTable')+' '+i),head:x.head,rows:x.rows,st:x.st,widths,filter:true});
  });
  return sheets;
}
// ── Sort and filter inside a report (the owner, 2026-10-11: "make me be able to sort and filter whats
// inside all reports") ──
// Every table of every report the shell draws: a heading sorts its column (up, down, back to the sheet's
// own order), and a table of five rows or more gets a filter line above it - words to look for, in every
// column or in one. Wired from here like the Print button, since no script runs in the window. What the
// screen shows is what prints: a filtered table says so on paper, and its totals still count every row.
// A group heading (rp-grp) keeps its rows under it, sorted among themselves and gone when none is left;
// a total line, an empty line or any row with a merged cell stays where it is, unfiltered.
const _RP_DIGITS={'٠':0,'١':1,'٢':2,'٣':3,'٤':4,'٥':5,'٦':6,'٧':7,'٨':8,'٩':9,'۰':0,'۱':1,'۲':2,'۳':3,'۴':4,'۵':5,'۶':6,'۷':7,'۸':8,'۹':9};
// a cell's words, a space between the pieces it is drawn in ("SAR 60.00 Card", not "SAR 60.00Card": 2026-11-13, the PDF and the workbook read it too)
function _rpCellTxt(td){if(!td)return'';let s='';const w=n=>{for(const c of n.childNodes){if(c.nodeType===3)s+=c.nodeValue;else if(c.nodeType===1&&!c.hasAttribute('data-lk')){s+=' ';w(c);s+=' ';}}};w(td);return s.replace(/\s+/g,' ').trim();}
function _rpBlank(v){return v===''||v==='—'||v==='-'||v==='–';}
// A cell as a number when it holds exactly one, beside nothing but a unit or a currency ("SAR 1,310.00",
// "12%", "3 km"); else null, and the column sorts as words. Two numbers (18:30, 12 / 600) are words too.
function _rpNum(v){
  const x=String(v).replace(/[٠-٩۰-۹]/g,d=>_RP_DIGITS[d]).replace(/(\d)[,٬](?=\d{3}\b)/g,'$1').replace(/٫/g,'.');
  const m=x.match(/-?\d+(?:\.\d+)?/g);
  if(!m||m.length!==1)return null;
  if(/\p{L}/u.test(x.replace(m[0],'').replace(/SAR|ر\.س|ريال|km|cm|kg|min|كم|سم|دقيقة/gi,'')))return null;
  return Number(m[0]);
}
function _rpLive(doc){
  doc.querySelectorAll('table').forEach((tb,ti)=>{
    const hr=tb.tHead&&tb.tHead.rows.length===1?tb.tHead.rows[0]:null;
    const body=tb.tBodies.length===1?tb.tBodies[0]:null;
    if(!hr||!body)return;
    const ths=[...hr.cells];
    if(ths.some(th=>th.colSpan>1))return;
    const segs=[];let seg={head:null,data:[],pinned:[]};segs.push(seg);
    [...body.rows].forEach(r=>{
      if(r.classList.contains('rp-grp')){seg={head:r,data:[],pinned:[]};segs.push(seg);return;}
      const fixed=r.classList.contains('rp-b8')||[...r.cells].some(c=>c.colSpan>1)||r.cells.length!==ths.length;
      (fixed?seg.pinned:seg.data).push(r);
    });
    const rows=segs.flatMap(g=>g.data);
    if(rows.length<2)return;
    rows.forEach((r,i)=>{r._rpAt=i;});
    tb.classList.add('rp-live');
    const st={col:-1,dir:0,q:'',in:-1};
    const draw=()=>{
      // the order: each segment's rows by the sorted column, blanks last whichever way
      if(st.dir){
        const k=st.col,nums=segs.flatMap(g=>g.data).map(r=>_rpCellTxt(r.cells[k])).filter(v=>!_rpBlank(v));
        const asNum=nums.length&&nums.every(v=>_rpNum(v)!=null);
        const coll=new Intl.Collator(S.lang||'en',{numeric:true,sensitivity:'base'});
        segs.forEach(g=>g.data.sort((a,b)=>{
          const va=_rpCellTxt(a.cells[k]),vb=_rpCellTxt(b.cells[k]),ea=_rpBlank(va),eb=_rpBlank(vb);
          if(ea||eb)return ea===eb?a._rpAt-b._rpAt:ea?1:-1;
          const c=asNum?_rpNum(va)-_rpNum(vb):coll.compare(va,vb);
          return (c||a._rpAt-b._rpAt)*(c?st.dir:1);
        }));
      }else segs.forEach(g=>g.data.sort((a,b)=>a._rpAt-b._rpAt));
      // the filter: words in the row (or in the one column), any case
      const q=st.q.trim().toLocaleLowerCase();
      let shown=0;const all=segs.reduce((n,g)=>n+g.data.length,0);
      segs.forEach(g=>{
        let n=0;
        g.data.forEach(r=>{const txt=(st.in<0?[...r.cells]:[r.cells[st.in]]).map(_rpCellTxt).join(' ').toLocaleLowerCase();
          const ok=!q||_sxHit(txt,q);r.classList.toggle('rp-hide',!ok);if(ok)n++;});
        shown+=n;
        if(g.head)g.head.classList.toggle('rp-hide',!!q&&!n);
        if(g.head)body.appendChild(g.head);
        g.data.forEach(r=>body.appendChild(r));g.pinned.forEach(r=>body.appendChild(r));
      });
      // the stripes follow the rows on show, not the rows in the table
      let odd=true;[...body.rows].forEach(r=>{if(r.classList.contains('rp-hide'))return;r.classList.toggle('rp-odd',odd);odd=!odd;});
      ths.forEach((th,i)=>{if(i===st.col&&st.dir)th.setAttribute('aria-sort',st.dir>0?'ascending':'descending');else th.removeAttribute('aria-sort');});
      if(cnt)cnt.textContent=q?_tnk('rpShown',all,1).replace('{0}',String(shown)).replace('{1}',String(all)):_tn('cntRows',all);
      if(pnote){pnote.textContent=q?_tnk('rpFiltered',all,2).replace('{0}',st.q.trim()).replace('{1}',String(shown)).replace('{2}',String(all)):'';pnote.hidden=!q;}
    };
    ths.forEach((th,i)=>{
      const b=doc.createElement('button'),w=doc.createElement('span');b.type='button';b.className='rp-sbtn';b.title=t('rpSortHint');
      while(th.firstChild)w.appendChild(th.firstChild);b.appendChild(w);th.appendChild(b); // one item in the button's row: a heading's Arabic stays under its English (report.css)
      b.addEventListener('click',()=>{if(st.col!==i){st.col=i;st.dir=1;}else st.dir=st.dir===1?-1:st.dir===-1?0:1;draw();});
    });
    let cnt=null,pnote=null;
    if(rows.length>=5){
      const bar=doc.createElement('div');bar.className='rp-tools';
      const inp=doc.createElement('input');inp.type='search';inp.className='rp-q';inp.placeholder=t('rpFilterPh');inp.setAttribute('aria-label',t('rpFilterPh'));inp.id='rp-q'+ti;
      const sel=doc.createElement('select');sel.className='rp-in';sel.setAttribute('aria-label',t('rpFilterIn'));
      [[-1,t('rpAllCols')],...ths.map((th,i)=>[i,_rpCellTxt(th)||String(i+1)])].forEach(([v,l])=>{const o=doc.createElement('option');o.value=String(v);o.textContent=l;sel.appendChild(o);});
      cnt=doc.createElement('span');cnt.className='rp-cnt';cnt.setAttribute('role','status');
      inp.addEventListener('input',()=>{st.q=inp.value;draw();});
      sel.addEventListener('change',()=>{st.in=Number(sel.value);draw();});
      bar.append(inp,sel,cnt);
      pnote=doc.createElement('div');pnote.className='rp-fnote';pnote.hidden=true;
      tb.parentNode.insertBefore(bar,tb);tb.parentNode.insertBefore(pnote,tb);
    }
    draw();
  });
}
