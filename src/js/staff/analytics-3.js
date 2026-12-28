function shareLeaderboard(){
  const txt=S._lbShareTxt||'';if(!txt)return;
  if(navigator.share){navigator.share({title:t('commLeaderboard'),text:txt}).catch(()=>{});return;}
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(()=>toast(t('commCopied'),'success'),()=>toast(txt,'info'));return;}
  toast(txt,'info');
}

// When a rating was given (rated_at, stamped by the database since 2026-10-03), newest first. One given
// before that has no time: its ride's checkout stands in, marked as approximate.
function _ratedWhen(e){
  const at=e.ratedAt||e.checkedOutAt||e.registeredAt||null,ms=at?new Date(at).getTime():0;
  return{at,ms:isNaN(ms)?0:ms,approx:!e.ratedAt};
}
// The detailed post-ride rating (rating_detail, 2026-10-03): each question's score, and the reason a
// rider gave for an 8 or under, under the two headline scores.
// What the ride's headline score (rating_exp) is on this rating: its service once no experience was asked (2026-11-03).
function _rgHeadLabel(e){const d=e.ratingDetail;return t(d&&d.form==='rental'&&d.s&&d.s.experience==null?'rgQ_service':'rateExpLabel');}
function _anRgDetail(e){
  const d=e.ratingDetail;if(!d||!d.s||!RG_FORMS[d.form])return'';
  const bf=_bfName(_sessDisp(e.sessionId));
  const keys=RG_FORMS[d.form].flatMap(([k,sub])=>[k,...(sub||[])]).filter(k=>d.s[k]);
  return`<div class="an-rg">${keys.map(k=>`<div class="an-rg-row${k.includes('_')?' an-rg-sub':''}"><span>${esc(_rgLabel(k,bf))}</span><b class="${d.s[k]<=RG_LOW?'an-c-red':'an-c-green'}">${d.s[k]}${t('anOutOf10')}</b></div>${d.why&&d.why[k]?`<div class="an-rg-why">${esc(d.why[k])}</div>`:''}`).join('')}${d.skip_bf?`<div class="an-rg-why">${t('rgSkipBf')}</div>`:''}</div>`;
}
// Each question's average across the detailed ratings, one block per form, and how many were 8 or under. A Saturday
// part asked only after a low score (_rgAvgOk) shows how many answered it and how many were low, with no average.
function _anRgCatCard(rated,color){
  const acc={},ss={};
  rated.forEach(e=>{const d=e.ratingDetail;if(!d||!d.s||!RG_FORMS[d.form])return;const f=acc[d.form]||(acc[d.form]={});(ss[d.form]=ss[d.form]||[]).push(d.s);
    Object.keys(d.s).forEach(k=>{const v=d.s[k];if(!(v>=1&&v<=10))return;const r=f[k]||(f[k]={sum:0,n:0,low:0});r.sum+=v;r.n++;if(v<=RG_LOW)r.low++;});});
  const forms=Object.keys(RG_FORMS).filter(f=>acc[f]);if(!forms.length)return'';
  return`<div class="chart-card an-rgcat-card an-mt14"><div class="chart-card-title">${t('anCatTitle')}</div><div class="chart-card-sub">${t('anCatSub')}</div>
    ${forms.map(f=>RG_FORMS[f].flatMap(([k,sub])=>[k,...(sub||[])]).filter(k=>acc[f][k]).map(k=>{const r=acc[f][k],avg=_rgAvgOk(ss[f],k)?r.sum/r.n:null;
      return`<div class="analytics-bar-row${k.includes('_')?' an-rg-sub':''}" data-k="${k}"><div class="analytics-bar-label an-lbl-flex">${esc(_rgLabel(k))}<span class="an-chip">${r.n}</span>${r.low?`<span class="an-low">${esc(t('anLowN').replace('{0}',r.low))}</span>`:''}</div>
        <div class="analytics-bar-track">${avg==null?'':`<div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':Math.round(avg*10)+'%','--an-bg':color(avg)})}"></div>`}</div>
        <div class="analytics-bar-value">${avg==null?'&mdash;':avg.toFixed(1)+t('anOutOf10')}</div></div>`;}).join('')).join('<div class="an-rg-gap"></div>')}</div>`;
}
// ── Ratings as pictures to share (the owner, 2026-10-05: "add a share button on customers rating that shares
// a clear high quality of the rating and allow multiple ratings selection and to share them via whatsapp or
// save them in the device") ── Analytics > All ratings: every card has Share, and Select picks several. Each
// rating becomes one PNG drawn on a canvas at twice its 1080 px layout, carrying the whole rating as staff see
// it ("include everything in the rating literally"): the rider, the ride, the day and the bike, when it was
// rated, the two headline scores, the quick tags, every question's score with the reason written under it,
// and the closing comment. The name on it is chosen each time: full name (the owner's default), first name
// or none. Share hands the files to the device's share menu, where WhatsApp is; Save downloads them. The
// pictures are made when the dialog opens and again when the name choice changes, so Share runs inside the
// tap: Safari refuses a share that waited on drawing.
const RS_W=1080,RS_SC=2,RS_P=64,RS_FONT="Barlow,'IBM Plex Sans Arabic','Noto Sans Devanagari','Noto Sans Bengali',system-ui,sans-serif";
const RS_MAX_H=7700; // the tallest canvas drawn: 2160 x 7700 stays under iOS Safari's 16.7 million pixels (2026-10-05)
const RS_C={dark:'#123019',neon:'#03ff89',green:'#0c7a3d',ink:'#111512',muted:'#5a635c',sub:'#3d4540',soft:'#f2f6f2',line:'#e3e8e4',bar:'#cfd8d2',chip:'#e7f6ec',amber:'#b45309',red:'#b42318'};
function _rsF(w,px){return`${w} ${px}px ${RS_FONT}`;}
function _rsCol(v){return v>=7?RS_C.green:v>=5?RS_C.amber:RS_C.red;}
// A text's direction from its first strong letter: an Arabic comment reads right to left in any staff language.
function _rsDir(s){const m=String(s||'').match(/[A-Za-zÀ-ɏ֐-ࣿיִ-﷿ﹰ-﻿ऀ-৿]/);return m&&/[֐-ࣿיִ-﷿ﹰ-﻿]/.test(m[0])?'rtl':'ltr';}
let _rsMarkP=null;
// The ML mark (assets/tag-mm.svg, a vector, so it stays sharp at any size), painted brand green once.
function _rsMark(){
  if(!_rsMarkP)_rsMarkP=new Promise(res=>{
    const i=new Image();
    i.addEventListener('load',()=>{try{const c=document.createElement('canvas');c.width=982;c.height=870;const x=c.getContext('2d');x.drawImage(i,0,0,c.width,c.height);x.globalCompositeOperation='source-in';x.fillStyle=RS_C.neon;x.fillRect(0,0,c.width,c.height);res(c);}catch(e){res(null);}});
    i.addEventListener('error',()=>res(null));
    i.src='/assets/tag-mm.svg';
  });
  return _rsMarkP;
}
// Lines of at most w px; a word wider than the line breaks between its letters.
function _rsWrap(x,text,font,w){
  x.font=font;const out=[];
  String(text||'').split(/\r?\n/).forEach(par=>{
    let line='';
    par.split(/(\s+)/).filter(Boolean).forEach(tok=>{
      if(x.measureText(line+tok).width<=w){line+=tok;return;}
      if(line.trim())out.push(line.trim());
      line='';if(!tok.trim())return;
      let ch=Array.from(tok);
      while(x.measureText(ch.join('')).width>w&&ch.length>1){let i=1;while(i<ch.length&&x.measureText(ch.slice(0,i+1).join('')).width<=w)i++;out.push(ch.slice(0,i).join(''));ch=ch.slice(i);}
      line=ch.join('');
    });
    out.push(line.trim());
  });
  while(out.length>1&&!out[out.length-1])out.pop();
  return out;
}
async function _rsDraw(e,nm){
  const d=e.ratingDetail&&e.ratingDetail.s&&RG_FORMS[e.ratingDetail.form]?e.ratingDetail:null;
  const sess=_sessDisp(e.sessionId),full=String(e.name||'').trim();
  const name=nm==='none'||!full?t('rsAnon'):nm==='first'?full.split(/\s+/)[0]:full;
  const bf=_bfName(sess);
  const meta=[sess?_evName(sess):'',e.sessionDate?shortDate(e.sessionDate):'',getAssignedBikes(e).map(b=>b.name).join(', '),_bfAt(sess)].filter(Boolean).join(' · ');
  const rw=_ratedWhen(e),when=rw.at?t(rw.approx?'anRatedApprox':'anRatedAt').replace('{0}',fmtStamp(rw.at)):'';
  const tags=(Array.isArray(e.ratingTags)?e.ratingTags:[]).map(k=>RATE_TAGS.includes(k)?_rateTagLabel(k):String(k));
  const rows=[];
  if(d)RG_FORMS[d.form].forEach(([k,sub])=>{
    [k,...(sub||[])].forEach((q,i)=>{if(d.s[q]!=null)rows.push({k:q,v:d.s[q],why:String(d.why&&d.why[q]||'').trim(),sub:i>0});});
    if(k==='breakfast'&&d.skip_bf)rows.push({skip:true});
  });
  const note=String(e.feedback||'').trim(),R=_isRtl(),W=RS_W,P=RS_P,CW=W-2*P;
  const all=[name,meta,when,t('rsKind'),t('rsComment'),t('rateBikeLabel'),_rgHeadLabel(e),t('rgSkipBf'),...tags,...rows.map(r=>r.k?_rgLabel(r.k,bf)+' '+r.why:''),note,'MicroMobility micromobility.sa 0123456789/—'].join(' ');
  try{await Promise.all([500,600,700,800].map(w=>document.fonts.load(_rsF(w,32),all)));}catch(_){}
  const mark=await _rsMark(),c=document.createElement('canvas'),x=c.getContext('2d');
  // Text in the staff language sits on its start side and reads in its direction (a line made of an English ride
  // name and an Arabic date keeps the date whole); a reason or a comment sits on, and reads in, its own.
  const ui=(s,font,col,y,l,r)=>{x.font=font;x.fillStyle=col;x.direction=R?'rtl':'ltr';x.textAlign=R?'right':'left';x.fillText(s,R?(r==null?W-P:r):(l==null?P:l),y);};
  const para=(s,font,col,y,l,r,dir)=>{x.font=font;x.fillStyle=col;x.direction=dir;x.textAlign=dir==='rtl'?'right':'left';x.fillText(s,dir==='rtl'?r:l,y);};
  const score=(v,font,y)=>{x.font=font;x.fillStyle=v==null?RS_C.muted:_rsCol(v);x.direction='ltr';x.textAlign=R?'left':'right';x.fillText(v==null?'—':v+'/10',R?P:W-P,y);};
  const box=(l,top,w,h,r,col)=>{x.fillStyle=col;x.beginPath();if(x.roundRect)x.roundRect(l,top,w,h,r);else x.rect(l,top,w,h);x.fill();};
  const ops=[];let H=0;const add=(h,fn)=>{const y=H;ops.push(()=>fn(y));H+=h;};
  add(150,y=>{
    x.fillStyle=RS_C.dark;x.fillRect(0,y,W,150);
    const mh=64,mw=mark?mh*491/435:0,mx=R?W-P-mw:P;
    if(mark)x.drawImage(mark,mx,y+43,mw,mh);
    x.font=_rsF(800,40);x.fillStyle='#ffffff';x.direction='ltr';x.textAlign=R?'right':'left';x.fillText('MicroMobility',R?mx-18:mx+mw+18,y+90);
    x.font=_rsF(800,24);x.fillStyle=RS_C.neon;x.direction=R?'rtl':'ltr';x.textAlign=R?'left':'right';x.fillText(t('rsKind').toLocaleUpperCase(),R?P:W-P,y+88);
  });
  add(10,y=>{const g=x.createLinearGradient(0,0,W,0);g.addColorStop(0,R?RS_C.green:RS_C.neon);g.addColorStop(1,R?RS_C.neon:RS_C.green);x.fillStyle=g;x.fillRect(0,y,W,10);});
  H+=52;
  _rsWrap(x,name,_rsF(800,58),CW).forEach(l=>add(70,y=>ui(l,_rsF(800,58),RS_C.ink,y+56)));
  if(meta)_rsWrap(x,meta,_rsF(500,30),CW).forEach(l=>add(42,y=>ui(l,_rsF(500,30),RS_C.muted,y+32)));
  if(when)add(40,y=>ui(when,_rsF(500,26),RS_C.muted,y+30));
  H+=30;
  add(176,y=>{
    const tw=(CW-24)/2;
    [[t('rateBikeLabel'),e.ratingBike],[_rgHeadLabel(e),e.ratingExp]].forEach(([lbl,v],i)=>{
      const l=R?W-P-tw-i*(tw+24):P+i*(tw+24),s=v?String(v):'—';
      box(l,y,tw,176,22,RS_C.soft);
      ui(lbl.toLocaleUpperCase(),_rsF(700,24),RS_C.muted,y+52,l+28,l+tw-28);
      x.direction='ltr';x.textAlign='left';x.font=_rsF(800,84);const vw=x.measureText(s).width;x.font=_rsF(700,36);const sw=v?x.measureText('/10').width+6:0;
      const vx=R?l+tw-28-vw-sw:l+28;
      x.font=_rsF(800,84);x.fillStyle=v?_rsCol(v):RS_C.muted;x.fillText(s,vx,y+144);
      if(v){x.font=_rsF(700,36);x.fillStyle=RS_C.muted;x.fillText('/10',vx+vw+6,y+144);}
    });
  });
  if(tags.length){
    H+=26;x.font=_rsF(700,26);
    const lines=[];let cur=[],used=0;
    tags.forEach(s=>{const w=x.measureText(s).width+44;if(cur.length&&used+w>CW){lines.push(cur);cur=[];used=0;}cur.push([s,w]);used+=w+12;});
    if(cur.length)lines.push(cur);
    lines.forEach(ln=>add(64,y=>{let pos=0;ln.forEach(([s,w])=>{const l=R?W-P-pos-w:P+pos;box(l,y,w,52,26,RS_C.chip);x.font=_rsF(700,26);x.fillStyle=RS_C.green;x.direction=_rsDir(s);x.textAlign='center';x.fillText(s,l+w/2,y+35);pos+=w+12;});}));
  }
  if(rows.length){
    H+=24;
    rows.forEach(r=>{
      if(r.skip){_rsWrap(x,t('rgSkipBf'),_rsF(500,28),CW-40).forEach(l=>add(42,y=>ui(l,_rsF(500,28),RS_C.muted,y+30,P+40,W-P-40)));return;}
      const ind=r.sub?40:0,lf=r.sub?_rsF(600,30):_rsF(800,34),sf=r.sub?_rsF(800,32):_rsF(800,38),h=r.sub?54:68;
      add(h,y=>{
        if(!r.sub){x.fillStyle=RS_C.line;x.fillRect(P,y+4,CW,2);}
        ui(_rgLabel(r.k,bf),lf,r.sub?RS_C.sub:RS_C.ink,y+(r.sub?38:50),P+ind,W-P-ind);
        score(r.v,sf,y+(r.sub?38:50));
      });
      if(r.why){
        const dir=_rsDir(r.why),lines=_rsWrap(x,r.why,_rsF(500,28),CW-ind-40),bh=lines.length*40+16;
        add(bh+10,y=>{
          const l=R?P:P+ind,rt=R?W-P-ind:W-P;
          // the bar stands on the side the reason starts from, so an Arabic one in an English sheet keeps it
          x.fillStyle=RS_C.bar;x.fillRect(dir==='rtl'?rt-4:l,y+4,4,bh-8);
          lines.forEach((ln,i)=>para(ln,_rsF(500,28),RS_C.ink,y+38+i*40,l+22,rt-22,dir));
        });
      }
    });
  }
  if(note){
    H+=34;
    add(44,y=>ui(t('rsComment').toLocaleUpperCase(),_rsF(800,24),RS_C.muted,y+30));
    const dir=_rsDir(note),lines=_rsWrap(x,note,_rsF(500,32),CW-56),bh=lines.length*46+44;
    add(bh,y=>{box(P,y,CW,bh,20,RS_C.soft);lines.forEach((ln,i)=>para(ln,_rsF(500,32),RS_C.ink,y+56+i*46,P+28,W-P-28,dir));});
  }
  H+=40;
  add(70,y=>{x.fillStyle=RS_C.line;x.fillRect(P,y,CW,2);ui('micromobility.sa',_rsF(700,26),RS_C.green,y+48);});
  H+=20;
  // A long rating at twice the size made a canvas past what iOS Safari will hold (about 16.7 million
  // pixels): toBlob answered nothing and the pictures failed. A tall one is drawn smaller, never under
  // the 1080 px width (2026-10-05).
  const Hc=Math.ceil(H),sc=Math.max(1,Math.min(RS_SC,RS_MAX_H/Hc));
  c.width=Math.round(W*sc);c.height=Math.round(Hc*sc);
  x.scale(sc,sc);x.fillStyle='#ffffff';x.fillRect(0,0,c.width/sc,c.height/sc);
  ops.forEach(f=>f());
  return c;
}
function _rsFile(e,nm,i){
  const full=String(e.name||'').trim(),who=nm==='none'||!full?'':(nm==='first'?full.split(/\s+/)[0]:full);
  const base=['MicroMobility-rating',String(e.sessionDate||'').slice(0,10),who].filter(Boolean).join('-').replace(/[\\/:*?"<>|\s]+/g,'-');
  return`${base}-${i+1}.png`;
}
// ── The dialog ──
function _rsOne(id){_rsOpen([id]);}
function _rsOpen(ids){
  const list=ids.map(id=>_qGet(id)).filter(Boolean).sort((a,b)=>_ratedWhen(b).ms-_ratedWhen(a).ms);
  if(!list.length)return;
  _rsRevoke();
  S._rs={ids:list.map(e=>e.id),nm:'full',files:null,urls:[],busy:true,err:false,gen:0};
  _rsPaint(true);_rsMake();
}
async function _rsMake(){
  const r=S._rs;if(!r)return;
  const gen=++r.gen;r.busy=true;r.err=false;r.files=null;_rsRevoke();_rsPaint();
  const files=[];
  try{
    for(let i=0;i<r.ids.length;i++){
      const e=_qGet(r.ids[i]);if(!e)continue;
      const c=await _rsDraw(e,r.nm),b=await new Promise(res=>c.toBlob(res,'image/png'));
      c.width=c.height=0; // its memory goes now: iOS counts every canvas still held against one small total, and ten pictures in a row ran out (2026-10-05)
      if(S._rs!==r||r.gen!==gen)return;
      if(!b)throw new Error('toBlob');
      files.push(new File([b],_rsFile(e,r.nm,i),{type:'image/png'}));
    }
  }catch(err){r.err=true;try{_logError('rating pictures: '+((err&&err.message)||err),'share',true);}catch(_){}}
  if(S._rs!==r||r.gen!==gen)return;
  r.busy=false;
  if(!r.err){r.files=files;r.urls=files.map(f=>URL.createObjectURL(f));}
  _rsPaint();
}
// Object URLs go a minute later, so a download still starting keeps its file.
function _rsRevoke(){const r=S._rs;if(r&&r.urls&&r.urls.length){const u=r.urls;r.urls=[];setTimeout(()=>u.forEach(x=>{try{URL.revokeObjectURL(x);}catch(_){}}),60000);}}
function _rsSetName(v){const r=S._rs;if(!r||r.nm===v)return;r.nm=v;_rsMake();}
function _rsCanShare(){try{return !!(navigator.share&&navigator.canShare&&navigator.canShare({files:[new File([new Blob([''],{type:'image/png'})],'x.png',{type:'image/png'})]}));}catch(_){return false;}}
// Inside the tap, with the files already made: no await before navigator.share.
function _rsShare(){
  const r=S._rs;if(!r||!r.files||!r.files.length)return;
  const n=r.files.length;
  navigator.share({files:r.files}).then(()=>{logAction(t('rsShared').replace('{0}',n));},err=>{if(err&&err.name==='AbortError')return;toast(t('rsShareFail'),'error');});
}
function _rsSave(){
  const r=S._rs;if(!r||!r.files||!r.files.length)return;
  const files=r.files,urls=r.urls.slice();
  files.forEach((f,i)=>setTimeout(()=>{const a=document.createElement('a');a.href=urls[i];a.download=f.name;a.rel='noopener';document.body.appendChild(a);a.click();a.remove();},i*350));
  const msg=t('rsSaved').replace('{0}',files.length);toast(msg);logAction(msg);
}
function _rsClose(){_rsRevoke();S._rs=null;closeConfirm();}
function _rsBackdrop(event,el){if(event.target===el)_rsClose();}
function _rsPaint(open){
  const r=S._rs,m=document.getElementById('confirm-modal');if(!r||!m)return;
  if(!open&&!m.querySelector('.rs-dlg'))return;
  const n=r.ids.length,can=_rsCanShare(),off=r.busy||r.err||!r.files?' disabled':'';
  const nmBtn=(v,k)=>`<button type="button" class="filter-pill${r.nm===v?' active':''}" aria-pressed="${r.nm===v?'true':'false'}" data-on-click="${_on('_rsSetName',v)}">${t(k)}</button>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_rsBackdrop',_EV,_EL)}"><div class="confirm-box rs-dlg" role="dialog" aria-modal="true" aria-label="${esc(t('rsTitle'))}">
    <div class="bdg-head"><div class="bdg-title">${t('rsTitle')}</div><button type="button" class="bdg-x x-close" data-on-click="${_on('_rsClose')}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    <div class="rs-sub">${esc(t('rsSub').replace('{0}',n))}</div>
    <div class="rs-lbl">${t('rsNameLbl')}</div>
    <div class="filter-row rs-names">${nmBtn('full','rsNameFull')}${nmBtn('first','rsNameFirst')}${nmBtn('none','rsNameNone')}</div>
    <div class="rs-prev${n>1?' rs-many':''}" aria-busy="${r.busy?'true':'false'}">${r.busy?`<div class="rs-wait">${t('rsMaking')}</div>`:r.err?`<div class="rs-wait">${t('rsFail')}</div>`:r.urls.map((u,i)=>`<img src="${esc(u)}" alt="${esc(t('rsImgAlt').replace('{0}',i+1))}">`).join('')}</div>
    <div class="rs-hint">${t(can?'rsShareHint':'rsNoShare')}</div>
    <div class="bdg-foot">
      <button type="button" class="btn-secondary rs-save" data-on-click="${_on('_rsSave')}"${off}>${_artIcon('download',14)} ${t('rsSave')}</button>
      ${can?`<button type="button" class="btn-primary rs-share" data-on-click="${_on('_rsShare')}"${off}>${_artIcon('whatsapp',14)} ${t('rsShare')}</button>`:''}
    </div>
  </div></div>`;
}
// ── Picking several ── The boxes and the bar are in the markup all along; Select shows them (a class),
// so picking repaints one box and the count, never the whole Analytics page.
function _rsSet(){return S._rsSel||(S._rsSel=new Set());}
function _rsSelToggle(){
  S._rsSelOn=!S._rsSelOn;if(!S._rsSelOn)S._rsSel=new Set();
  const c=document.querySelector('#tab-analytics .rs-card');
  if(c){c.classList.toggle('rs-on',!!S._rsSelOn);c.querySelectorAll('[data-rs-pick]').forEach(b=>_rsPickPaint(b,false));}
  _rsBarPaint();
}
function _rsPick(id){
  const s=_rsSet();if(s.has(id))s.delete(id);else s.add(id);
  const b=document.querySelector(`#tab-analytics [data-rs-pick="${CSS.escape(String(id))}"]`);if(b)_rsPickPaint(b,s.has(id));
  _rsBarPaint();
}
function _rsPickPaint(b,on){b.setAttribute('aria-pressed',on?'true':'false');b.innerHTML=_artIcon(on?'boxOn':'boxOff',18);const card=b.closest('.an-rate-card');if(card)card.classList.toggle('rs-sel',on);}
// The picks whose card is on the list as drawn (2026-10-07): a pick kept from another range or ride counted
// in the bar after the next tap (the card said 3, one more tap said 5) and went into the pictures unseen.
function _rsShown(){const c=document.querySelector('#tab-analytics .rs-card');return c?[..._rsSet()].filter(id=>c.querySelector(`[data-rs-pick="${CSS.escape(String(id))}"]`)):[];}
function _rsBarPaint(){const n=_rsShown().length,el=document.querySelector('#tab-analytics .rs-n'),go=document.querySelector('#tab-analytics .rs-go');if(el)el.textContent=t('rsSelN').replace('{0}',n);if(go)go.disabled=!n;}
function _rsShareSel(){const ids=_rsShown().filter(id=>getQueue().some(e=>e.id===id));if(ids.length)_rsOpen(ids);}
// Show more on All ratings: the ratings view is drawn again, from the bookings of the range it was built for (the
// lazy part _anCache keeps), and only its All ratings card is swapped in, so the rest of the page stays as it is.
const AN_RATE_PAGE=100;
function _anRateMore(){
  S._anRateShow=Math.max(AN_RATE_PAGE,+S._anRateShow||0)+AN_RATE_PAGE;
  const c=_anCache,old=document.querySelector('#tab-analytics .rs-card');
  if(!c||!c.lazy||!c.lazy.ratings||!old){if(c)c.key=null;renderAnalytics();return;}
  const tp=document.createElement('template');tp.innerHTML=c.lazyHtml.ratings=_cashScope(c.lazy.ratings);
  const nu=tp.content.querySelector('.rs-card');if(!nu)return;
  old.replaceWith(nu);_cssvApply(nu);_rsBarPaint();
}
// Ratings summary + per-bike health (avg ratings, usage, service age -> "needs attention")
// rows: the bookings of the range and session picked above it, as every other view reads them
// (2026-10-05: this one read every booking, whatever the range bar said). Without them, every booking.
function bikeHealthSection(rows){
  const done=(rows||getQueue()).filter(e=>e.status==='done');
  const rated=done.filter(e=>e.ratingBike||e.ratingExp);
  const avgOf=(arr,k)=>{const v=arr.map(e=>e[k]).filter(Boolean);return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length*10)/10:0;};
  const avgBike=avgOf(rated,'ratingBike'),avgExp=avgOf(rated,'ratingExp');
  const bikes=getBikes().filter(b=>!_bkOut(b));
  // Completed rides per bike, in one pass (it filtered every completed ride once per bike).
  const ridesByBike=new Map();done.forEach(e=>{new Set(getAssignedBikeIds(e)).forEach(id=>{let a=ridesByBike.get(id);if(!a)ridesByBike.set(id,a=[]);a.push(e);});});
  const perBike=bikes.map(b=>{
    const rides=ridesByBike.get(b.id)||[];
    const br=rides.map(e=>e.ratingBike).filter(Boolean);
    const avgR=br.length?Math.round(br.reduce((a,c)=>a+c,0)/br.length*10)/10:0;
    const days=b.in_service_date?Math.max(0,Math.floor((Date.now()-Date.parse(b.in_service_date+'T00:00:00+03:00'))/86400000)):null;
    const lowRated=avgR>0&&avgR<5;
    const heavyUse=rides.length>=40;
    return{b,rides:rides.length,avgR,days,lowRated,heavyUse,attn:lowRated||heavyUse};
  });
  const attn=perBike.filter(x=>x.attn).sort((a,b)=>(a.avgR||99)-(b.avgR||99));
  // Bike rating aggregated by model (purchasing/retirement signal; uses all bikes so retired units' history still counts).
  const allBk=getBikes(),rbSumM={},rbCntM={};
  done.forEach(e=>{if(!e.ratingBike)return;getAssignedBikeIds(e).forEach(id=>{const bk=bikeById(id);if(!bk)return;const mk=bk.brand&&bk.model?`${bk.brand} - ${bk.model}`:bk.name;rbSumM[mk]=(rbSumM[mk]||0)+e.ratingBike;rbCntM[mk]=(rbCntM[mk]||0)+1;});});
  const modelRows=Object.keys(rbSumM).map(k=>({k,avg:rbSumM[k]/rbCntM[k],n:rbCntM[k]})).sort((a,b)=>b.avg-a.avg);
  const _ratingColor=v=>v>=7?_thc('--green','#03ff89'):v>=5?_thc('--orange','#e08828'):_thc('--red','#f87171');
  const modelCard=modelRows.length?`<div class="chart-card an-mt14">
    <div class="chart-card-title">${t('anRatingByModel')}</div>
    <div class="chart-card-sub">${t('anRatingByModelSub')}</div>
    ${modelRows.map(r=>`<div class="analytics-bar-row">
      <div class="analytics-bar-label an-lbl-flex">${esc(r.k)}<span class="an-chip">${r.n} ${t('anRatedRidesUnit')}</span></div>
      <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(r.avg/10*100))+'%','--an-bg':_ratingColor(r.avg)})}"></div></div>
      <div class="analytics-bar-value">${r.avg.toFixed(1)}${t('anOutOf10')}</div>
    </div>`).join('')}
  </div>`:'';
  const kpis=`<div class="analytics-kpi-grid">
    <div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-green">${avgBike?avgBike+t('anOutOf10'):'—'}</div><div class="analytics-kpi-label">${t('anAvgBikeRating')}</div><div class="analytics-kpi-sub">${rated.length} ${t('anRatedRidesUnit')}</div></div>
    <div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-green">${avgExp?avgExp+t('anOutOf10'):'—'}</div><div class="analytics-kpi-label">${t('custAvgRating')}</div><div class="analytics-kpi-sub">${rated.length} ${t('anRatedRidesUnit')}</div></div>
  </div>`;
  const attnHtml=!rated.length&&!attn.length
    ? _emptyState(t('noRatingsYet'))
    : (attn.length
        ? `<div class="an-stack8">${attn.map(x=>`
            <div class="an-attn">
              <span class="an-fs16"></span>
              <div class="an-grow"><div class="an-name13">${esc(x.b.name)}</div>
                <div class="an-attn-sub">${t('anRidesShortN').replace('{0}',x.rides)}${x.days!=null?` · ${t('anDaysInServiceShort').replace('{0}',x.days)}`:''}</div></div>
              <div class="an-tr">
                <div class="an-b900 ${x.lowRated?'an-c-red':'an-c-green'}">${x.avgR?x.avgR+t('anOutOf10'):'—'}</div>
                <div class="an-attn-why">${x.lowRated?t('anAttnLowRated'):t('anAttnHeavyUse')}</div>
              </div>
            </div>`).join('')}</div>`
        : _emptyState(t('anNoAttention')));
  // Full list of every rated ride: rider, bike + experience scores, and the reason/feedback text, newest first,
  // AN_RATE_PAGE cards at a time (Show more adds the next ones): every rated ride of a long range in one paint
  // froze a phone. The count of picks is the cards drawn, as _rsShown counts them.
  const ratedSorted=rated.slice().sort((a,b)=>_ratedWhen(b).ms-_ratedWhen(a).ms);
  const rateShown=ratedSorted.slice(0,Math.max(AN_RATE_PAGE,+S._anRateShow||0)),rateRest=ratedSorted.length-rateShown.length;
  const _rsN=[..._rsSet()].filter(id=>rateShown.some(e=>e.id===id)).length;
  const allRatingsCard=rated.length?`<div class="chart-card an-mt14 rs-card${S._rsSelOn?' rs-on':''}">
    <div class="rs-head">
      <div class="an-minw0"><div class="chart-card-title">${t('anAllRatings')}</div>
      <div class="chart-card-sub">${t('anAllRatingsSub').replace('{0}',rated.length)}</div></div>
      <div class="rs-bar">
        <button type="button" class="btn-sm btn-muted rs-idle" data-on-click="${_on('_rsSelToggle')}">${_artIcon('boxOn',13)} ${t('rsSelect')}</button>
        <span class="rs-n rs-act" aria-live="polite">${t('rsSelN').replace('{0}',_rsN)}</span>
        <button type="button" class="btn-sm btn-primary rs-go rs-act" data-on-click="${_on('_rsShareSel')}"${_rsN?'':' disabled'}>${_artIcon('share',13)} ${t('rsShareSel')}</button>
        <button type="button" class="btn-sm btn-muted rs-act" data-on-click="${_on('_rsSelToggle')}">${t('cancelBtn')}</button>
      </div>
    </div>
    <div class="an-rate-list">
      ${rateShown.map(e=>{
        const rw=_ratedWhen(e);
        const bk=getAssignedBikes(e).map(b=>b.name).join(', ');
        const cell=(lbl,v)=>`<div class="an-tc"><div class="an-rate-lbl">${lbl}</div><div class="an-b900 an-fg" data-cssv="${_cssv({'--an-fg':v?_ratingColor(v):'var(--muted)'})}">${v?v+t('anOutOf10'):'—'}</div></div>`;
        const _on1=_rsSet().has(e.id);
        return`<div class="an-rate-card${_on1?' rs-sel':''}" data-rs="${esc(e.id)}">
          <div class="an-row-between">
            <button type="button" class="rs-pick" data-rs-pick="${esc(e.id)}" aria-pressed="${_on1?'true':'false'}" aria-label="${esc(t('rsPick'))}" data-on-click="${_on('_rsPick',e.id)}">${_artIcon(_on1?'boxOn':'boxOff',18)}</button>
            <div class="an-minw0 rs-grow"><div class="an-name13">${esc(e.name||t('cashWalkup'))}</div>
              <div class="an-rate-meta">${[e.sessionDate?shortDate(e.sessionDate):'',bk,_bfAt(_sessDisp(e.sessionId))].filter(Boolean).map(x=>esc(x)).join(' · ')}</div>
              ${rw.at?`<div class="an-rate-when${rw.approx?' an-rate-approx':''}">${esc(t(rw.approx?'anRatedApprox':'anRatedAt').replace('{0}',fmtStamp(rw.at)))}</div>`:''}</div>
            <div class="an-rate-scores">${cell(t('rateBikeLabel'),e.ratingBike)}${cell(_rgHeadLabel(e),e.ratingExp)}</div>
            <button type="button" class="rs-one" aria-label="${esc(t('rsShareOne'))}" title="${esc(t('rsShareOne'))}" data-on-click="${_on('_rsOne',e.id)}">${_artIcon('share',16)}</button>
          </div>
          ${(Array.isArray(e.ratingTags)&&e.ratingTags.length)?`<div class="an-rate-tags an-rate-tagrow">${e.ratingTags.map(k=>`<span class="an-rate-tag">${esc(RATE_TAGS.includes(k)?_rateTagLabel(k):k)}</span>`).join('')}</div>`:''}
          ${_anRgDetail(e)}
          ${e.feedback?`<div class="an-rate-note">${esc(e.feedback)}</div>`:''}
        </div>`;
      }).join('')}
    </div>
    ${rateRest>0?`<div class="cmy-more"><button type="button" class="btn-secondary an-rate-more" data-on-click="${_on('_anRateMore')}">${t('amShowMore').replace('{0}',String(Math.min(rateRest,AN_RATE_PAGE)))}</button></div>`:''}
  </div>`:'';
  // What riders mention (2026-09-28): the quick tags, counted once per rating; and the ratings by ride night.
  const tagN={};rated.forEach(e=>(Array.isArray(e.ratingTags)?e.ratingTags:[]).forEach(k=>{tagN[k]=(tagN[k]||0)+1;}));
  const tagRows=Object.keys(tagN).sort((a,b)=>tagN[b]-tagN[a]);
  const tagMax=tagRows.length?tagN[tagRows[0]]:0;
  const tagsCard=tagRows.length?`<div class="chart-card an-tags-card an-mt14">
    <div class="chart-card-title">${t('anTagsTitle')}</div><div class="chart-card-sub">${t('anTagsSub')}</div>
    ${tagRows.map(k=>`<div class="analytics-bar-row"><div class="analytics-bar-label">${esc(RATE_TAGS.includes(k)?_rateTagLabel(k):k)}</div>
      <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(tagN[k]/tagMax*100))+'%','--an-bg':'var(--green)'})}"></div></div>
      <div class="analytics-bar-value">${tagN[k]}</div></div>`).join('')}</div>`:'';
  const bySess=new Map();
  done.forEach(e=>{const k=String(e.sessionDate||e.sessionId||'').slice(0,10);if(!k)return;let r=bySess.get(k);if(!r)bySess.set(k,r={k,n:0,rated:0,exp:0,expN:0,bike:0,bikeN:0,low:0});r.n++;
    if(e.ratingExp||e.ratingBike)r.rated++;if(e.ratingExp){r.exp+=e.ratingExp;r.expN++;if(_rgLowest(e)<=RG_LOW)r.low++;}if(e.ratingBike){r.bike+=e.ratingBike;r.bikeN++;}});
  const sessRows=[...bySess.values()].filter(r=>r.rated).sort((a,b)=>b.k.localeCompare(a.k)).slice(0,40);
  const bySessCard=sessRows.length?`<div class="chart-card an-bysess-card an-mt14">
    <div class="chart-card-title">${t('anBySessionTitle')}</div><div class="chart-card-sub">${t('anBySessionSub')}</div>
    <div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper an-mt8"><table class="t-cards queue-table an-fs12"><thead><tr><th>${t('colDate')}</th><th>${t('anRatedShort')}</th><th>${t('custAvgRating')}</th><th>${t('rateBikeLabel')}</th></tr></thead>
    <tbody>${sessRows.map(r=>{const ex=r.expN?Math.round(r.exp/r.expN*10)/10:null,bk=r.bikeN?Math.round(r.bike/r.bikeN*10)/10:null;
      return`<tr data-day="${esc(r.k)}"><td>${esc(shortDate(r.k))}</td><td>${r.rated}/${r.n}</td><td class="an-b800 an-fg" data-cssv="${_cssv({'--an-fg':ex==null?'var(--muted)':_ratingColor(ex)})}">${ex==null?'—':ex+t('anOutOf10')}${r.low?` <span class="an-low">▼${r.low}</span>`:''}</td><td class="an-b800 an-fg" data-cssv="${_cssv({'--an-fg':bk==null?'var(--muted)':_ratingColor(bk)})}">${bk==null?'—':bk+t('anOutOf10')}</td></tr>`;}).join('')}</tbody></table></div></div>`:'';
  // The ratings reports (2026-10-05): the restaurant's breakfast sheet and the builder, one dialog.
  const reports=`<div class="rr-launch"><button type="button" class="btn-secondary an-btn-sm rr-open-bf" data-on-click="${_on('showRatingsReport','bf')}">${_artIcon('cup',12)} ${t('rrBfBtn')}</button><button type="button" class="btn-secondary an-btn-sm rr-open" data-on-click="${_on('showRatingsReport','team')}">${_artIcon('filter',12)} ${t('rrBuilderBtn')}</button></div>`;
  return`<div class="analytics-section-title">${t('anRatingsSection')}</div>
    ${reports}
    ${kpis}
    ${_anRgCatCard(rated,_ratingColor)}
    ${tagsCard}
    ${bySessCard}
    <div class="an-attn-title">${t('anNeedsAttention')}</div>
    ${attnHtml}
    ${modelCard}
    ${allRatingsCard}`;
}

// ── Ratings reports (the owner, 2026-10-05: "i want to be able from the analytics section to import all the
// ratings in one report with anonymous names and only the breakfast part for the restaurants to see, in
// addition make a reports builder that includes a lot of customization for the ratings section") ──
// Analytics > Ratings opens one dialog in two modes, each keeping its own picks on the device.
//   For a restaurant: every Saturday social rating's breakfast part over the dates picked, for one
//   restaurant (the ride's breakfast_name, which a confirmed vendor booking writes) or for all of them.
//   It is anonymous and stays so, as the one-day sheet from Bookings does (printBreakfastReport): no name,
//   booking number, phone, bike, ride question, overall score, tag or closing comment can be put on it.
//   For our team: the builder. The dates (as on the Analytics page, a window, or two dates), the ride
//   and the restaurant; filters on the scores, on what riders wrote, on breakfast, the bike type and the
//   rider; which questions, columns and sections go on it, each chart's kind; how a name reads (full,
//   first, initials or none - none leaves the booking number off too) and the order.
// Both print through the house report shell or save a CSV. Both read the bookings the page holds (the
// last twelve months) and count as Analytics does: a rider who finished, and one rating per ride.
const RR_RANGES=['analytics','all','7','30','90','month','year','custom'];
// [key, label key, chart kinds offered (the first is the default)]
const RR_SECTIONS=[['summary','repOptSummary'],['perQ','anCatTitle'],['dist','rrSecDist','bar,hbar,donut,table'],['trend','rrSecTrend','line,bar,table'],
  ['byRide','anBySessionTitle'],['byVenue','rrSecVenue','hbar,bar,table'],['byType','rrSecType','bar,hbar,table'],['byBike','rrSecBike','hbar,table'],
  ['tags','anTagsTitle','hbar,bar,donut,table'],['why','bfRepWhy'],['comments','rrSecComments'],['all','bfRepAll']];
// The parts that compare rides: one ride's sheet leaves them out (a trend of one day, a table of one Saturday).
const RR_BF_MANY=['trend','byDay','byVenue'];
const RR_BF_SECTIONS=[['summary','repOptSummary'],['perQ','bfRepPerQ'],['trend','rrSecTrendBf','line,bar,table'],['dist','rrSecDistBf','bar,hbar,donut,table'],
  ['byDay','rrSecByDay'],['byVenue','rrSecVenue','hbar,bar,table'],['all','bfRepAll'],['why','bfRepWhy']];
const RR_COLS=[['seq','repColSeq'],['date','colDate'],['ride','rrRide'],['venue','rrFVenue'],['name','nameLabel'],['qnum','colBookingNum'],
  ['bike','colBike'],['type','bikeTypeLabel'],['rated','rrColRated'],['tags','rrColTags'],['why','rrColWhy'],['comment','rsComment']];
const RR_NAMES=[['full','rsNameFull'],['first','rsNameFirst'],['initials','rrNameInitials'],['none','rsNameNone']];
const RR_SORTS=[['new','rrSortNew'],['old','rrSortOld'],['low','rrSortLow'],['high','rrSortHigh'],['day','rrSortDay']];
const RR_PRESETS=[['all','rrPresetAll'],['low','rrPresetLow'],['bike','rrPresetBike'],['words','rrPresetWords']];
const RR_CH={bar:'acrChBar',hbar:'acrChHbar',donut:'acrChDonut',line:'acrChLine',table:'acrChTable'};
function _rrFormQs(f){return RG_FORMS[f].flatMap(([k,sub])=>[k,...(sub||[])]);}
function _rrAllQs(){return Object.keys(RG_FORMS).flatMap(_rrFormQs);}
function _rrParent(k){for(const f of Object.keys(RG_FORMS))for(const [p,sub] of RG_FORMS[f])if((sub||[]).includes(k))return p;return null;}
// A question's name on the report. A sub-question carries its part ("Breakfast · Food"): the two forms'
// Service and Bike read alike otherwise.
function _rrQLabel(k){const p=_rrParent(k);return p?_rgLabel(p)+' · '+_rgLabel(k):_rgLabel(k);}
function _rrSc(v){const n=Number(v);return n>=1&&n<=10&&Math.round(n)===n?n:null;}
function _rrHead(r){return r.q.overall!=null?r.q.overall:r.q.experience!=null?r.q.experience:r.q.service!=null?r.q.service:null;}
function _rrBike(r){return r.q.bike!=null?r.q.bike:r.q.ride_bike!=null?r.q.ride_bike:null;}
function _rr1(v){return Math.round(v*10)/10;}
function _rrVKey(v){return String(v||'').trim().toLowerCase();}
function _rrKindName(k){return t({blood:'evBloodName',saturday:'evSatName',petromin:'evPetroName',swim:'evSwimName',workshop:'evWorkshopName',snd96:'evSnd96Name',event:'evEventName',runher:'evRunHerName',vlap:'evVlapName',arena:'evArenaName',defe5k:'evDefeName',rm10k:'evBuName',yoga:'evYogaName',farm:'evFarmName',ktri:'evKtriName',t100r:'evT1Name',paint:'evPaintName',alula:'evAlName',wed:'evWedName',fri:'evFriName',tyouth:'evTyName'}[k]||'evJccName');}
function _rrRide(r){return r.s?_evName(r.s):_rrKindName(r.kind);}
function _rrTypeName(k){const m=typeLabel(k);return m===esc(k)?String(k||''):m;}
function _rrTagName(k){return RATE_TAGS.includes(k)?_rateTagLabel(k):k;}
// Every rated ride the page holds, as the reports read it: the scores by question (a quick score from before
// the detailed form counts as its bike and overall answers), the reasons, the comment, the ride and its
// restaurant, who rode and on what, and whether it was the rider's first finished ride.
function _rrRows(){
  const all=getQueue(),first=new Map(),rows=[];
  // The device holds a window of bookings (twelve months, two at a cold start): a rider whose earliest ride held falls in
  // its first month may have ridden before it, so that ride is neither First ride nor Returning (bug hunt 2026-12-09, app68-2).
  const edge=_qWindowCut((S._fullWindow?QUEUE_WINDOW_DAYS:QUEUE_BOOT_DAYS)-31);
  all.forEach(e=>{if(e.status!=='done'||!e.customerId)return;const d=String(e.sessionDate||e.sessionId||'').slice(0,10),f=first.get(e.customerId);if(!f||d<f)first.set(e.customerId,d);});
  all.forEach(e=>{
    if(e.status!=='done'||!(e.ratingDetail||e.ratingBike||e.ratingExp))return;
    const s=_sessGet(e.sessionId)||null,kind=s?_rideKind(s):'jcc';
    const d=e.ratingDetail&&e.ratingDetail.s&&RG_FORMS[e.ratingDetail.form]?e.ratingDetail:null;
    const form=d?d.form:kind==='saturday'?'social':'rental',q={},why={};
    if(d){
      Object.keys(d.s).forEach(k=>{const v=_rrSc(d.s[k]);if(v!=null)q[k]=v;});
      Object.keys(d.why||{}).forEach(k=>{const w=String(d.why[k]||'').trim();if(w)why[k]=w;});
    }else{
      const b=_rrSc(e.ratingBike),x=_rrSc(e.ratingExp);
      if(b!=null)q[form==='social'?'ride_bike':'bike']=b;
      if(x!=null)q[form==='social'?'overall':'experience']=x;
    }
    if(!Object.keys(q).length)return;
    const day=String(e.sessionDate||(s&&s.session_date)||e.sessionId||'').slice(0,10),c=e.customerId?_custById(e.customerId):null,bk=getAssignedBikes(e);
    rows.push({e,s,kind,form,day,q,why,venue:form==='social'&&s?String(s.breakfast_name||'').trim():'',skipBf:!!(d&&d.skip_bf),
      tags:(Array.isArray(e.ratingTags)?e.ratingTags:[]).map(String),note:String(e.feedback||'').trim(),when:_ratedWhen(e),
      name:String(e.name||'').trim(),qnum:e.queueNum,bikeList:bk,bikes:bk.map(b=>b.name).join(', '),type:resolvedType(e),
      gender:c&&c.gender?String(c.gender):'',first:!!e.customerId&&first.get(e.customerId)===day?(day<edge?null:true):false});
  });
  return rows;
}
// The restaurants the rows name, the most rated first: [{k, label, n}].
function _rrVenues(rows){
  const m=new Map();
  rows.forEach(r=>{if(!r.venue)return;const k=_rrVKey(r.venue),x=m.get(k);if(x)x.n++;else m.set(k,{k,label:r.venue,n:1});});
  return[...m.values()].sort((a,b)=>b.n-a.n||a.label.localeCompare(b.label));
}
function _rrRangeName(r){return r==='analytics'?t('rrRangeAn'):r==='all'?t('anAllTime'):r==='month'?t('anThisMonth'):r==='year'?t('anThisYear'):r==='custom'?t('anDateRange'):t('acrLastDays').replace('{0}',r);}
// The rides the Analytics range bar covers, with its one-ride focus when it has one.
function _rrAnIds(){let c=_anRangeSessions(allSessions());if(S.anSession&&S.anSession!=='all')c=c.filter(s=>s.id===S.anSession);return new Set(c.map(s=>s.id));}
function _rrInRange(r,o,anIds){
  const d=r.day,today=todayStr();
  if(o.range==='analytics')return!!anIds&&anIds.has(r.e.sessionId);
  if(o.range==='month')return d.slice(0,7)===today.slice(0,7);
  if(o.range==='year')return d.slice(0,4)===today.slice(0,4);
  if(o.range==='custom')return(!o.from||d>=o.from)&&(!o.to||d<=o.to);
  const n=Number(o.range);return n>0?d>=_ksaDaysAgo(n-1)&&d<=today:true;
}
function _rrSort(rows,how,score){
  const h=r=>{const v=score(r);return v==null?-1:v;},w=r=>r.when.ms,a=rows.slice();
  if(how==='old')a.sort((x,y)=>w(x)-w(y));
  else if(how==='low')a.sort((x,y)=>(h(x)<0?99:h(x))-(h(y)<0?99:h(y))||w(y)-w(x));
  else if(how==='high')a.sort((x,y)=>h(y)-h(x)||w(y)-w(x));
  else if(how==='day')a.sort((x,y)=>y.day.localeCompare(x.day)||h(y)-h(x)||w(y)-w(x));
  else a.sort((x,y)=>w(y)-w(x));
  return a;
}
function _rrName(r,mode){
  const w=r.name.split(/\s+/).filter(Boolean);if(!w.length)return t('cashWalkup');
  if(mode==='first')return w[0];
  if(mode==='initials')return w.map(x=>Array.from(x)[0].toUpperCase()+'.').join(' ');
  return r.name;
}
// ── The picks, per mode ──
function _rrDefaults(){
  return{range:'analytics',from:'',to:'',fKind:'all',fVenue:'all',fBand:'all',fLow:'all',fText:'all',fBf:'all',fType:'all',fGender:'all',fWho:'all',
    name:'full',sort:'new',qs:Object.fromEntries(_rrAllQs().map(k=>[k,1])),
    cols:{seq:1,date:1,ride:1,venue:0,name:1,qnum:0,bike:0,type:0,rated:0,tags:0,why:0,comment:1},
    sections:{summary:1,perQ:1,dist:1,trend:1,byRide:1,byVenue:0,byType:0,byBike:0,tags:0,why:1,comments:1,all:1},
    charts:{dist:'bar',trend:'line',byVenue:'hbar',byType:'bar',byBike:'hbar',tags:'hbar'}};
}
function _rrBfDefaults(){
  return{range:'all',from:'',to:'',sess:'',venue:'all',sort:'day',
    sections:{summary:1,perQ:1,trend:1,dist:0,byDay:1,byVenue:1,all:1,why:1},charts:{trend:'line',dist:'bar',byVenue:'hbar'}};
}
// What was saved, over the defaults; a pick the dialog no longer offers goes back to its default.
function _rrLoad(key,d,ranges){
  let v=null;try{v=JSON.parse(localStorage.getItem(key)||'null');}catch(e){}
  if(!v||typeof v!=='object')return d;
  const o={...d,...v};
  ['qs','cols','sections','charts'].forEach(k=>{if(d[k])o[k]={...d[k],...(v[k]&&typeof v[k]==='object'?v[k]:{})};});
  if(!ranges.includes(o.range))o.range=d.range;
  if(o.name&&!RR_NAMES.some(x=>x[0]===o.name))o.name=d.name;
  return o;
}
function _rrOpts(){return S._rrOpts||(S._rrOpts=_rrLoad('cq_rr_rep_opts',_rrDefaults(),RR_RANGES));}
function _rrBf(){return S._rrBfOpts||(S._rrBfOpts=_rrLoad('cq_rr_bf_opts',_rrBfDefaults(),RR_RANGES.filter(r=>r!=='analytics')));}
function _rrO(){return S._rrMode==='bf'?_rrBf():_rrOpts();}
// The restaurant's sheet is for one ride (the owner, 2026-10-06: "let the breakfast report make me choose the
// session not the date"): the Saturday rides with breakfast ratings, newest first, each named by its day and its
// restaurant. sess '' is the newest; 'all' is every ride, for one restaurant or all of them.
function _rrBfRides(){
  const m=new Map();
  _rrRows().forEach(r=>{
    if(r.form!=='social'||!r.e.sessionId||m.has(r.e.sessionId))return;
    const s=r.s,v=String((s&&s.breakfast_name)||r.venue||'').trim();
    m.set(r.e.sessionId,{id:r.e.sessionId,day:r.day,label:`${s&&s.day?dayLabel(s.day)+' ':''}${shortDate(r.day)}${v?' · '+v:''}`});
  });
  return[...m.values()].sort((a,b)=>b.day.localeCompare(a.day)||a.id.localeCompare(b.id));
}
function _rrBfSid(o){if(o.sess==='all')return'all';const rs=_rrBfRides();return rs.some(x=>x.id===o.sess)?o.sess:(rs[0]?rs[0].id:'all');}
function _rrSave(){const bf=S._rrMode==='bf';try{localStorage.setItem(bf?'cq_rr_bf_opts':'cq_rr_rep_opts',JSON.stringify(bf?_rrBf():_rrOpts()));}catch(e){}}
function _rrChart(defs,o,k){const d=defs.find(x=>x[0]===k),ok=d&&d[2]?d[2].split(','):['table'];return ok.includes(o.charts[k])?o.charts[k]:ok[0];}
function _rrQs(o){return _rrAllQs().filter(k=>o.qs[k]);}
// Every filter of the builder: the option it sets, its label and its choices; one list feeds the dialog,
// the printed filter line and the check that drops a saved pick nobody can see any more.
function _rrFilterDefs(rows){
  const all=['all',t('filterAll')];
  const kinds=[...new Set(rows.map(r=>r.kind))].sort((a,b)=>_rrKindName(a).localeCompare(_rrKindName(b)));
  const types=[...new Set(rows.map(r=>r.type).filter(Boolean))].sort();
  return[
    ['fKind',t('rrRide'),[all,...kinds.map(k=>[k,_rrKindName(k)])]],
    ['fVenue',t('rrFVenue'),[all,..._rrVenues(rows).map(v=>[v.k,v.label])]],
    ['fBand',t('rrFBand'),[all,['high',t('rrBandHigh')],['mid',t('rrBandMid')],['low',t('rrBandLow')]]],
    ['fLow',t('rrFLow'),[all,['any',t('rrLowAny')],['none',t('rrLowNone')]]],
    ['fText',t('rrFText'),[all,['with',t('rrTextWith')],['without',t('rrTextWithout')]]],
    ['fBf',t('rgQ_breakfast'),[all,['stayed',t('rrBfStayed')],['skipped',t('bfRepSkipped')]]],
    ['fType',t('bikeTypeLabel'),[all,...types.map(x=>[x,_rrTypeName(x)])]],
    ['fGender',t('genderLabel'),[all,['male',t('genderMale')],['female',t('genderFemale')]]],
    ['fWho',t('rrFWho'),[all,['first',t('rrWhoFirst')],['returning',t('rrWhoBack')]]],
  ];
}
function _rrDropStale(o,defs){
  if(!S.dataLoaded)return; // a pick that is merely not here YET is kept
  let drop=false;
  defs.forEach(([k,,opts])=>{if(!opts.some(op=>op[0]===o[k])){o[k]='all';drop=true;}});
  if(!RR_SORTS.some(x=>x[0]===o.sort)){o.sort='new';drop=true;}
  if(drop)_rrSave();
}
// The ratings the builder's picks put on the report, in its order.
function _rrPick(){
  const o=_rrOpts(),qs=_rrQs(o),an=o.range==='analytics'?_rrAnIds():null;
  const rows=_rrRows().filter(r=>{
    if(!_rrInRange(r,o,an))return false;
    if(o.fKind!=='all'&&r.kind!==o.fKind)return false;
    if(o.fVenue!=='all'&&_rrVKey(r.venue)!==o.fVenue)return false;
    const h=_rrHead(r);
    if(o.fBand==='high'&&!(h>=9))return false;
    if(o.fBand==='mid'&&!(h>=7&&h<=8))return false;
    if(o.fBand==='low'&&!(h!=null&&h<=6))return false;
    const ks=qs.length?qs:Object.keys(r.q),low=ks.some(k=>r.q[k]!=null&&r.q[k]<=RG_LOW),said=!!r.note||ks.some(k=>r.why[k]);
    if(o.fLow==='any'&&!low)return false;
    if(o.fLow==='none'&&low)return false;
    if(o.fText==='with'&&!said)return false;
    if(o.fText==='without'&&said)return false;
    if(o.fBf==='stayed'&&!(r.form==='social'&&!r.skipBf&&r.q.breakfast!=null))return false;
    if(o.fBf==='skipped'&&!r.skipBf)return false;
    if(o.fType!=='all'&&r.type!==o.fType)return false;
    if(o.fGender!=='all'&&r.gender!==o.fGender)return false;
    if(o.fWho==='first'&&!r.first)return false;
    if(o.fWho==='returning'&&r.first!==false)return false;
    return!qs.length||qs.some(k=>r.q[k]!=null); // a rating that answered none of the questions picked is not on it
  });
  return{o,qs,rows:_rrSort(rows,o.sort,_rrHead)};
}
// The restaurant's ratings: the Saturday social ride's, breakfast rated (not skipped); those who did not
// stay for it are counted apart.
function _rrBfPick(){
  const o=_rrBf(),sid=_rrBfSid(o),rows=[],skip=[];
  _rrRows().forEach(r=>{
    if(r.form!=='social')return;
    if(sid!=='all'){if(r.e.sessionId!==sid)return;}
    else if(o.venue!=='all'&&_rrVKey(r.venue)!==o.venue)return;
    if(r.skipBf)skip.push(r);else if(r.q.breakfast!=null)rows.push(r);
  });
  const bf=r=>r.q.breakfast;
  return{o,sid,keys:_bfKeys(),rows:_rrSort(rows,o.sort==='score'?'high':'day',bf),skip};
}
// ── The printed report ──
function _rrCell(v){return v==null?'<td class="rp-tc rp-grey">&mdash;</td>':`<td class="rp-tc rp-b8 ${_bfScoreCls(v)}"><bdi>${v}</bdi></td>`;}
function _rrAvgTd(v){return v==null?'<td class="rp-tc rp-grey">&mdash;</td>':`<td class="rp-tc rp-b8 ${_bfScoreCls(v)}"><bdi>${v.toFixed(1)}</bdi></td>`;}
function _rrStat(rows,k){
  let n=0,sum=0,lo=10,hi=1,low=0;
  rows.forEach(r=>{const v=r.q[k];if(v==null)return;n++;sum+=v;if(v<lo)lo=v;if(v>hi)hi=v;if(v<=RG_LOW)low++;});
  return n?{n,avg:_rgAvgOk(rows.map(r=>r.q),k)?sum/n:null,lo,hi,low}:null; // a part asked after a low score alone: no average
}
function _rrAvgOf(rows,f){let s=0,n=0;rows.forEach(r=>{const v=f(r);if(v!=null){s+=v;n++;}});return n?s/n:null;}
function _rrTiles(list){return`<div class="totals">${list.map(([n,l,c])=>`<div class="total-item${c||''}"><span class="total-num">${n}</span><span class="total-lbl">${esc(l)}</span></div>`).join('')}</div>`;}
function _rrAvgTile(v){return v==null?'&mdash;':`<bdi>${v.toFixed(1)}${t('anOutOf10')}</bdi>`;}
// A chart and the table that carries its exact values ('table' is the table alone). avg: the values are
// averages out of 10 (the scale is fixed at 10 and the table says how many ratings each holds); else
// they are counts, with each one's share. cap: how many the chart draws (the table keeps them all).
function _rrFig(title,items,type,avg,colLbl,cap){
  if(!items.length)return'';
  const tot=avg?1:items.reduce((s,x)=>s+x.value,0)||1,sw=type==='donut';
  const head=avg?`<th>${esc(colLbl)}</th><th class="rp-tc">${t('bfRepRatings')}</th><th class="rp-tc">${t('bfRepColAvg')}</th>`:`<th>${esc(colLbl)}</th><th class="rp-tc">#</th><th class="rp-tc">${t('acrShare')}</th>`;
  const body=items.map((x,i)=>`<tr><td>${sw?`<span class="rp-sw" data-cssv="${_cssv({'--rp-sw':_accHue(i)})}"></span>`:''}${esc(x.label)}</td>${avg?`<td class="rp-tc">${x.n}</td>${_rrAvgTd(x.value)}`:`<td class="rp-tc">${x.value}</td><td class="rp-tc">${Math.round(x.value/tot*100)}%</td>`}</tr>`).join('');
  const svg=type==='table'?'':_accSvg(type,cap?items.slice(0,cap):items,avg?10:0);
  return`<section class="rp-fig"><h2>${esc(title)}</h2><div class="rp-figrow">${svg?`<div class="rp-figsvg">${svg}</div>`:''}<div class="rp-figtbl"><table class="rp-figtable"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div></div></section>`;
}
// The average of a score per day, oldest first; over two dozen days it is per month.
function _rrTrend(rows,score){
  const days=new Map();
  rows.forEach(r=>{const v=score(r);if(v==null)return;const x=days.get(r.day)||{s:0,n:0};x.s+=v;x.n++;days.set(r.day,x);});
  const keys=[...days.keys()].sort();
  if(keys.length<=24)return keys.map(d=>{const x=days.get(d);return{label:shortDate(d),value:_rr1(x.s/x.n),n:x.n};});
  const m=new Map();keys.forEach(d=>{const k=d.slice(0,7),x=m.get(k)||{s:0,n:0},y=days.get(d);x.s+=y.s;x.n+=y.n;m.set(k,x);});
  return[...m.keys()].map(k=>{const x=m.get(k);return{label:_fmtD(new Date(Date.UTC(+k.slice(0,4),+k.slice(5,7)-1,1)),{month:'short',year:'2-digit',timeZone:'UTC'}),value:_rr1(x.s/x.n),n:x.n};});
}
function _rrDist(rows,score){const c=Array(10).fill(0);rows.forEach(r=>{const v=score(r);if(v!=null)c[v-1]++;});return c.some(Boolean)?c.map((v,i)=>({label:String(i+1),value:v})):[];}
// An average per group: [{label, value, n}], best first (worst first with low).
function _rrGroupAvg(rows,keyOf,labelOf,score,low){
  const m=new Map();
  rows.forEach(r=>{const v=score(r);if(v==null)return;[].concat(keyOf(r)).forEach(k=>{if(!k)return;const x=m.get(k)||{s:0,n:0,label:labelOf(r,k)};x.s+=v;x.n++;m.set(k,x);});});
  return[...m.values()].map(x=>({label:x.label,value:_rr1(x.s/x.n),n:x.n})).sort((a,b)=>low?a.value-b.value||b.n-a.n:b.value-a.value||b.n-a.n);
}
// One thing a rider wrote: the question (or name), its score, and where it came from.
function _rrSaid(k,v,text,meta){
  const m=(meta||[]).filter(Boolean).join(' · ');
  return`<div class="rp-said rp-said-wide"><span class="rp-said-k">${esc(k)}${m?`<span class="rp-said-m">${esc(m)}</span>`:''}</span><span class="rp-said-v ${v==null?'rp-grey':_bfScoreCls(v)}"><bdi>${v==null?'&mdash;':v+t('anOutOf10')}</bdi></span><span class="rp-said-t" dir="auto">${esc(text)}</span></div>`;
}
function _rrPerQTable(groups,cols){
  return`<table><thead><tr><th>${t('bfRepColQ')}</th><th class="rp-tc">${t('bfRepColAvg')}</th><th class="rp-tc">${t('bfRepColLow')}</th><th class="rp-tc">${t('bfRepColHigh')}</th>${cols.low?`<th class="rp-tc">${t('rrColLow')}</th>`:''}<th class="rp-tc">${t('bfRepRatings')}</th></tr></thead>
    <tbody>${groups.map(g=>(g.title?`<tr class="rp-grp"><td colspan="${cols.low?6:5}">${esc(g.title)}</td></tr>`:'')+g.keys.map(k=>{const st=_rrStat(g.rows,k);if(!st)return'';
      return`<tr><td class="${_rrParent(k)?'rp-bf-sub':'rp-b7'}">${esc(_rgLabel(k))}</td>${_rrAvgTd(st.avg)}${_rrCell(st.lo)}${_rrCell(st.hi)}${cols.low?`<td class="rp-tc">${st.low}</td>`:''}<td class="rp-tc">${st.n}</td></tr>`;}).join('')).join('')}</tbody></table>`;
}
function _rrSpan(days,fallback){return days.length?(days.length>1?`${shortDate(days[0])} – ${shortDate(days[days.length-1])}`:shortDate(days[0])):fallback;}
function _rrColCell(k,r,i,nm,qs){
  switch(k){
    case 'seq':return`<td class="rp-seq">${i+1}</td>`;
    case 'date':return`<td>${esc(shortDate(r.day))}</td>`;
    case 'ride':return`<td>${esc(_rrRide(r))}</td>`;
    case 'venue':return`<td>${esc(r.venue)||'&mdash;'}</td>`;
    case 'name':return`<td class="rp-name">${esc(_rrName(r,nm))}</td>`;
    case 'qnum':return`<td>${r.qnum!=null?'#'+esc(String(r.qnum)):'&mdash;'}</td>`;
    case 'bike':return`<td>${esc(r.bikes)||'&mdash;'}</td>`;
    case 'type':return`<td>${esc(_rrTypeName(r.type))||'&mdash;'}</td>`;
    case 'rated':return`<td>${r.when.at?esc(fmtStamp(r.when.at))+(r.when.approx?' *':''):'&mdash;'}</td>`;
    case 'tags':return`<td>${esc(r.tags.map(_rrTagName).join(', '))||'&mdash;'}</td>`;
    case 'why':return`<td dir="auto">${esc((qs.length?qs:_rrAllQs()).filter(x=>r.why[x]).map(x=>_rrQLabel(x)+': '+r.why[x]).join(' / '))||'&mdash;'}</td>`;
    case 'comment':return`<td dir="auto">${esc(r.note)||'&mdash;'}</td>`;
  }
  return'<td></td>';
}
function _rrReportHtml(){
  const{o,qs,rows}=_rrPick(),nm=o.name,anon=nm==='none',sec=o.sections,ch=k=>_rrChart(RR_SECTIONS,o,k),parts=[];
  const days=[...new Set(rows.map(r=>r.day))].sort(),ks=r=>qs.length?qs:Object.keys(r.q);
  if(sec.summary){
    const low=rows.filter(r=>ks(r).some(k=>r.q[k]!=null&&r.q[k]<=RG_LOW)).length,said=rows.filter(r=>r.note||ks(r).some(k=>r.why[k])).length;
    parts.push(_rrTiles([[rows.length,t('bfRepRatings')],[_rrAvgTile(_rrAvgOf(rows,_rrHead)),t('rrAvgOverall'),' dark'],[new Set(rows.map(r=>r.e.sessionId)).size,t('rrRides')],[low,t('rrLowTile')],[said,t('rrTextWith')]]));
  }
  // Each pick that narrows the list, in the dialog's words.
  const line=[t('rrDates')+': '+_rrRangeName(o.range)+(o.range==='custom'&&(o.from||o.to)?` (${o.from?shortDate(o.from):'…'} – ${o.to?shortDate(o.to):'…'})`:'')];
  _rrFilterDefs(_rrRows()).forEach(([k,lbl,opts])=>{if(o[k]==='all')return;const op=opts.find(x=>x[0]===o[k]);if(op)line.push(lbl+': '+op[1]);});
  if(qs.length&&qs.length<_rrAllQs().length)line.push(t('rrQuestions')+': '+qs.map(_rrQLabel).join(', '));
  if(nm!=='full')line.push(t('rrNameLbl')+': '+t((RR_NAMES.find(x=>x[0]===nm)||RR_NAMES[0])[1]));
  parts.push(`<div class="rp-filter">${esc(line.join(' · '))}</div>`);
  if(!rows.length)parts.push(`<div class="rp-none">${t('rrNone')}</div>`);
  else{
    if(sec.perQ&&qs.length){
      const groups=Object.keys(RG_FORMS).map(f=>{const fr=rows.filter(r=>r.form===f);return{f,rows:fr,keys:_rrFormQs(f).filter(k=>qs.includes(k)&&fr.some(r=>r.q[k]!=null))};}).filter(g=>g.keys.length);
      if(groups.length>1)groups.forEach(g=>{g.title=g.f==='social'?t('evSatName'):t('rrFormRental');});
      if(groups.length)parts.push(`<h2>${t('anCatTitle')}</h2>${_rrPerQTable(groups,{low:1})}`);
    }
    if(sec.dist)parts.push(_rrFig(t('rrSecDist'),_rrDist(rows,_rrHead),ch('dist'),false,t('rrColScore')));
    if(sec.trend)parts.push(_rrFig(t('rrSecTrend'),_rrTrend(rows,_rrHead),ch('trend'),true,t('colDate')));
    if(sec.byRide){
      const m=new Map();rows.forEach(r=>{const k=r.e.sessionId;let a=m.get(k);if(!a)m.set(k,a=[]);a.push(r);});
      const bySess=_qBySession(),list=[...m.values()].sort((a,b)=>b[0].day.localeCompare(a[0].day)),venue=rows.some(r=>r.venue);
      parts.push(`<h2>${t('anBySessionTitle')}<span class="rp-h2n">${list.length}</span></h2><table><thead><tr><th>${t('colDate')}</th><th>${t('rrRide')}</th>${venue?`<th>${t('rrFVenue')}</th>`:''}<th class="rp-tc">${t('bfRepRatings')}</th><th class="rp-tc">${t('rrColFinished')}</th><th class="rp-tc">${t('rrAvgOverall')}</th><th class="rp-tc">${t('rrColLow')}</th></tr></thead>
        <tbody>${list.map(rs=>{const r=rs[0],fin=(bySess.get(r.e.sessionId)||[]).filter(e=>e.status==='done').length;
          return`<tr><td>${esc(shortDate(r.day))}</td><td>${esc(_rrRide(r))}</td>${venue?`<td>${esc(r.venue)||'&mdash;'}</td>`:''}<td class="rp-tc">${rs.length}</td><td class="rp-tc">${fin}</td>${_rrAvgTd(_rrAvgOf(rs,_rrHead))}<td class="rp-tc">${rs.filter(x=>ks(x).some(k=>x.q[k]!=null&&x.q[k]<=RG_LOW)).length}</td></tr>`;}).join('')}</tbody></table>`);
    }
    if(sec.byVenue)parts.push(_rrFig(t('rrSecVenue'),_rrGroupAvg(rows.filter(r=>r.venue&&!r.skipBf),r=>_rrVKey(r.venue),r=>r.venue,r=>r.q.breakfast),ch('byVenue'),true,t('rrFVenue')));
    if(sec.byType)parts.push(_rrFig(t('rrSecType'),_rrGroupAvg(rows,r=>r.type,r=>_rrTypeName(r.type),_rrBike),ch('byType'),true,t('bikeTypeLabel')));
    if(sec.byBike)parts.push(_rrFig(t('rrSecBike'),_rrGroupAvg(rows,r=>r.bikeList.map(b=>b.id),(r,id)=>(r.bikeList.find(b=>b.id===id)||{}).name||id,_rrBike,true),ch('byBike'),true,t('colBike'),15));
    if(sec.tags){
      const n=new Map();rows.forEach(r=>r.tags.forEach(k=>n.set(k,(n.get(k)||0)+1)));
      parts.push(_rrFig(t('anTagsTitle'),[...n.entries()].sort((a,b)=>b[1]-a[1]).map(([k,v])=>({label:_rrTagName(k),value:v})),ch('tags'),false,t('rrColTags')));
    }
    if(sec.why){
      const order=_rrAllQs();
      const list=rows.flatMap(r=>(qs.length?qs:Object.keys(r.why)).filter(k=>r.why[k]).map(k=>({r,k,v:r.q[k],text:r.why[k]})))
        .sort((a,b)=>order.indexOf(a.k)-order.indexOf(b.k)||(a.v||0)-(b.v||0)||b.r.day.localeCompare(a.r.day));
      parts.push(`<h2>${t('bfRepWhy')}<span class="rp-h2n">${list.length}</span></h2>${list.length?list.map(c=>_rrSaid(_rrQLabel(c.k),c.v,c.text,[shortDate(c.r.day),anon?'':_rrName(c.r,nm)])).join(''):`<div class="rp-none">${t('rrNoWhy')}</div>`}`);
    }
    if(sec.comments){
      const list=rows.filter(r=>r.note);
      parts.push(`<h2>${t('rrSecComments')}<span class="rp-h2n">${list.length}</span></h2>${list.length?list.map(r=>_rrSaid(anon?shortDate(r.day):_rrName(r,nm),_rrHead(r),r.note,[anon?'':shortDate(r.day),_rrRide(r)])).join(''):`<div class="rp-none">${t('rrNoComments')}</div>`}`);
    }
    if(sec.all){
      // One table per form, each with its own questions (a circuit rating has none of the Saturday's eleven),
      // the scores before the columns of text.
      const cols=RR_COLS.filter(([k])=>o.cols[k]&&!(anon&&(k==='name'||k==='qnum'))),txt=k=>k==='why'||k==='comment';
      const lead=cols.filter(([k])=>!txt(k)),tail=cols.filter(([k])=>txt(k));
      const groups=Object.keys(RG_FORMS).map(f=>({f,rows:rows.filter(r=>r.form===f)})).filter(g=>g.rows.length);
      groups.forEach(g=>{
        const qc=qs.filter(k=>g.rows.some(r=>r.q[k]!=null)),th=([k,key])=>`<th${k==='seq'?' class="rp-seq"':''}>${t(key)}</th>`;
        parts.push(`<h2>${t('bfRepAll')}${groups.length>1?' · '+esc(g.f==='social'?t('evSatName'):t('rrFormRental')):''}<span class="rp-h2n">${g.rows.length}</span></h2><table><thead><tr>${lead.map(th).join('')}${qc.map(k=>`<th class="rp-tc${_rrParent(k)?' rp-thsub':''}">${esc(_rgLabel(k))}</th>`).join('')}${tail.map(th).join('')}</tr></thead>
          <tbody>${g.rows.map((r,i)=>`<tr>${lead.map(([k])=>_rrColCell(k,r,i,nm,qs)).join('')}${qc.map(k=>_rrCell(r.q[k])).join('')}${tail.map(([k])=>_rrColCell(k,r,i,nm,qs)).join('')}</tr>`).join('')}</tbody></table>`);
      });
    }
  }
  return _reportShell({rid:'rate',kind:t('rrKind'),title:esc(_rrSpan(days,_rrRangeName(o.range))),subtitle:esc(_rrRangeName(o.range)),docTitle:t('rrKind'),
    refNo:'MM-RTG-'+todayStr().slice(2).replace(/-/g,''),note:esc((anon?t('rrNoteAnon')+' ':'')+t('rrNote')),body:parts.join(''),maxWidth:'1200px'});
}
// The restaurant's sheet: anonymous, the breakfast part only. Every rating is a date and five scores, the
// reasons are by question, and nothing else about the rider or the ride is on it.
function _rrBfReportHtml(){
  const{o,sid,keys,rows,skip}=_rrBfPick(),sec=o.sections,ch=k=>_rrChart(RR_BF_SECTIONS,o,k),bf=r=>r.q.breakfast,parts=[];
  const one=sid!=='all',s1=one?_sessGet(sid):null;
  const days=[...new Set([...rows,...skip].map(r=>r.day))].sort(),vs=_rrVenues(rows),many=!one&&o.venue==='all'&&vs.length>1;
  const vName=one?(String(s1&&s1.breakfast_name||'').trim()||((rows[0]||skip[0]||{}).venue)||t('evSatName'))
    :o.venue==='all'?t('rrAllVenues'):((_rrVenues(_rrRows().filter(r=>r.form==='social')).find(v=>v.k===o.venue)||{}).label||o.venue);
  const rideDay=days[0]||String(s1&&(s1.session_date||s1.id)||'').slice(0,10);
  if(sec.summary){
    const tl=[[rows.length,t('bfRepRatings')],[_rrAvgTile(_rrAvgOf(rows,bf)),t('bfRepAvg'),' dark'],[skip.length,t('bfRepSkipped')],[days.length,t('rrSaturdays')]];
    if(many)tl.push([vs.length,t('rrVenuesN')]);
    parts.push(_rrTiles(tl));
  }
  if(!rows.length)parts.push(`<div class="rp-none">${t('vndRgNone')}</div>`);
  else{
    if(sec.perQ)parts.push(`<h2>${t('bfRepPerQ')}</h2>${_rrPerQTable([{rows,keys}],{low:0})}`);
    if(sec.trend&&!one)parts.push(_rrFig(t('rrSecTrendBf'),_rrTrend(rows,bf),ch('trend'),true,t('colDate')));
    if(sec.dist)parts.push(_rrFig(t('rrSecDistBf'),_rrDist(rows,bf),ch('dist'),false,t('rrColScore')));
    if(sec.byDay&&!one){
      const m=new Map();[...rows,...skip].forEach(r=>{const k=r.day+'|'+(many?_rrVKey(r.venue):'');let x=m.get(k);if(!x)m.set(k,x={day:r.day,venue:r.venue,rs:[],skip:0});if(r.skipBf)x.skip++;else x.rs.push(r);});
      const list=[...m.values()].sort((a,b)=>b.day.localeCompare(a.day)||a.venue.localeCompare(b.venue));
      parts.push(`<h2>${t('rrSecByDay')}<span class="rp-h2n">${list.length}</span></h2><table><thead><tr><th>${t('colDate')}</th>${many?`<th>${t('rrFVenue')}</th>`:''}<th class="rp-tc">${t('bfRepRatings')}</th><th class="rp-tc">${t('rrColSkipped')}</th>${keys.map(k=>`<th class="rp-tc">${esc(_rgLabel(k))}</th>`).join('')}</tr></thead>
        <tbody>${list.map(x=>`<tr><td>${esc(shortDate(x.day))}</td>${many?`<td>${esc(x.venue)||'&mdash;'}</td>`:''}<td class="rp-tc">${x.rs.length}</td><td class="rp-tc">${x.skip}</td>${keys.map(k=>_rrAvgTd(_rgAvgOk(x.rs.map(r=>r.q),k)?_rrAvgOf(x.rs,r=>r.q[k]):null)).join('')}</tr>`).join('')}</tbody></table>`);
    }
    if(sec.byVenue&&many)parts.push(_rrFig(t('rrSecVenue'),_rrGroupAvg(rows,r=>_rrVKey(r.venue),r=>r.venue,bf),ch('byVenue'),true,t('rrFVenue')));
    if(sec.all)parts.push(`<h2>${t('bfRepAll')}<span class="rp-h2n">${rows.length}</span></h2><table><thead><tr><th class="rp-seq">#</th><th>${t('colDate')}</th>${many?`<th>${t('rrFVenue')}</th>`:''}${keys.map(k=>`<th class="rp-tc">${esc(_rgLabel(k))}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r,i)=>`<tr><td class="rp-seq">${i+1}</td><td>${esc(shortDate(r.day))}</td>${many?`<td>${esc(r.venue)||'&mdash;'}</td>`:''}${keys.map(k=>_rrCell(r.q[k])).join('')}</tr>`).join('')}</tbody></table>`);
    if(sec.why){
      const list=rows.flatMap(r=>keys.filter(k=>r.why[k]).map(k=>({r,k,v:r.q[k],text:r.why[k]})))
        .sort((a,b)=>keys.indexOf(a.k)-keys.indexOf(b.k)||(a.v||0)-(b.v||0)||b.r.day.localeCompare(a.r.day)||a.text.localeCompare(b.text));
      parts.push(`<h2>${t('bfRepWhy')}<span class="rp-h2n">${list.length}</span></h2>${list.length?list.map(c=>_rrSaid(_rgLabel(c.k),c.v,c.text,[shortDate(c.r.day),many?c.r.venue:''])).join(''):`<div class="rp-none">${t('bfRepNoWhy')}</div>`}`);
    }
  }
  return _reportShell({rid:'bf',kind:t('bfRepKind'),title:esc(vName),
    subtitle:esc(one?`${s1&&s1.day?dayLabel(s1.day)+' · ':''}${rideDay?shortDate(rideDay):''}`:_rrSpan(days,t('rrAllRides'))),docTitle:t('bfRepKind'),
    refNo:'MM-BFR-'+((one&&rideDay)||todayStr()).slice(2).replace(/-/g,''),note:t('bfRepNote'),body:parts.join(''),maxWidth:'1000px'});
}
function _rrPrint(){
  const bf=S._rrMode==='bf',p=bf?_rrBfPick():_rrPick();
  if(!p.rows.length&&!(bf&&p.skip.length)){toast(t(bf?'vndRgNone':'rrNone'),'warning');return;}
  const html=bf?_rrBfReportHtml():_rrReportHtml();
  // The dialog stays up until the report has opened: a blocked window says "tap again", which the
  // dialog closed first left nothing to tap (2026-10-07).
  if(!_openReport(html,1200,800)){toast(t('repPopupBlocked'),'info');return;}
  _closePrintOpts();
  logAction(bf?t('rrBfLog').replace('{0}',p.sid!=='all'?((_rrBfRides().find(x=>x.id===p.sid)||{label:p.sid}).label)
    :(p.o.venue==='all'?t('rrAllVenues'):(_rrVenues(p.rows)[0]||{label:p.o.venue}).label)+', '+t('rrAllRides')):t('rrLog').replace('{0}',p.rows.length));
}
function _rrCsv(){
  const bf=S._rrMode==='bf',day=r=>r.day;
  if(bf){
    const{rows,keys}=_rrBfPick();
    if(!rows.length){toast(t('vndRgNone'),'warning');return;}
    const why=keys.filter(k=>rows.some(r=>r.why[k]));
    _closePrintOpts();
    _downloadCsv('breakfast-ratings_'+todayStr()+'.csv',[[t('colDate'),t('rrFVenue'),...keys.map(_rgLabel),...why.map(k=>_rgLabel(k)+' - '+t('rrWhyCsv'))],
      ...rows.map(r=>[day(r),r.venue,...keys.map(k=>r.q[k]!=null?r.q[k]:''),...why.map(k=>r.why[k]||'')])],t('bfRepKind'),rows.length);
    return;
  }
  const{o,qs,rows}=_rrPick(),nm=o.name,anon=nm==='none';
  if(!rows.length){toast(t('rrNone'),'warning');return;}
  const cols=RR_COLS.filter(([k])=>o.cols[k]&&k!=='seq'&&k!=='why'&&!(anon&&(k==='name'||k==='qnum')));
  const why=o.cols.why?qs.filter(k=>rows.some(r=>r.why[k])):[];
  const val=(k,r)=>k==='date'?day(r):k==='ride'?_rrRide(r):k==='venue'?r.venue:k==='name'?_rrName(r,nm):k==='qnum'?(r.qnum!=null?r.qnum:''):k==='bike'?r.bikes
    :k==='type'?_rrTypeName(r.type):k==='rated'?(r.when.at?fmtStamp(r.when.at):''):k==='tags'?r.tags.map(_rrTagName).join(', '):k==='comment'?r.note:'';
  _closePrintOpts();
  _downloadCsv('ratings_'+todayStr()+'.csv',[[...cols.map(([,key])=>t(key)),...qs.map(_rrQLabel),...why.map(k=>_rrQLabel(k)+' - '+t('rrWhyCsv'))],
    ...rows.map(r=>[...cols.map(([k])=>val(k,r)),...qs.map(k=>r.q[k]!=null?r.q[k]:''),...why.map(k=>r.why[k]||'')])],t('rrKind'),rows.length);
}
// ── The dialog ──
function _rrCountHtml(){
  const bf=S._rrMode==='bf',p=bf?_rrBfPick():_rrPick();
  return`${esc(t(bf?'rrBfOnReport':'rrOnReport'))}: <span class="rpt-c-text">${p.rows.length}</span>${bf?` · ${esc(t('bfRepSkipped'))}: ${p.skip.length}`:` / ${_rrRows().length}`}`;
}
function _rrPaintCount(){const el=document.getElementById('rr-count');if(el)el.innerHTML=_rrCountHtml();}
function _rrSet(k,v){const o=_rrO();o[k]=v;_rrSave();if(k==='range'||k==='name'||k==='sess')showRatingsReport();else{_rrPaintCount();_rbAgain();}}
function _rrToggle(kind,k){const o=_rrO();if(!o[kind])return;o[kind][k]=o[kind][k]?0:1;_rrSave();_repPaintRow(kind,k,o[kind][k],showRatingsReport);if(kind==='qs')_rrPaintCount();}
function _rrSetChart(k,v){_rrO().charts[k]=v;_rrSave();_rbAgain();}
function _rrReset(){if(S._rrMode==='bf')S._rrBfOpts=_rrBfDefaults();else S._rrOpts=_rrDefaults();_rrSave();showRatingsReport();}
// A quick start sets the questions, sections, columns, order and the score filters; the dates, the ride,
// the restaurant and the name stay as picked.
function _rrPreset(k){
  const o=_rrOpts(),d=_rrDefaults(),pick=(all,ks)=>Object.fromEntries(Object.keys(all).map(x=>[x,ks.includes(x)?1:0]));
  Object.assign(o,{qs:{...d.qs},fBand:'all',fLow:'all',fText:'all',sections:{...d.sections},cols:{...d.cols},sort:'new'});
  if(k==='low'){o.fLow='any';o.sort='low';o.sections=pick(d.sections,['summary','perQ','why','comments','all']);o.cols=pick(d.cols,['seq','date','ride','name','qnum','bike','why','comment']);}
  else if(k==='bike'){o.qs=pick(d.qs,['bike','ride_bike']);o.sort='low';o.sections=pick(d.sections,['summary','perQ','byType','byBike','why','all']);o.cols=pick(d.cols,['seq','date','ride','bike','type','why']);}
  else if(k==='words'){o.fText='with';o.sections=pick(d.sections,['summary','why','comments']);}
  _rrSave();showRatingsReport();
}
function _on_showRatingsReport_1(event,el){if(event.target===el)_closePrintOpts();}
function _on_showRatingsReport_2(event,el){_rrPrint();}
function _on_showRatingsReport_3(event,el){_rrCsv();}
function showRatingsReport(mode){
  if(mode==='bf'||mode==='team')S._rrMode=mode;
  if(S._rrMode!=='bf')S._rrMode='team';
  const m=document.getElementById('print-opts-modal');if(!m)return;
  const bf=S._rrMode==='bf',o=_rrO(),rows=_rrRows();
  const chk=on=>on?_artIcon('boxOn',15):_artIcon('boxOff',15);
  const row=(kind,k,label,off)=>`<button type="button" data-rep="${kind}:${k}" aria-pressed="${o[kind][k]&&!off?'true':'false'}" data-on-click="${_on('_rrToggle',kind,k)}" class="rpt-row-b"${off?' disabled':''}>${chk(o[kind][k]&&!off)}<span>${esc(label)}</span></button>`;
  const sel=(val,opts,onchg,lbl)=>`<select class="filter-select rpt-w100" aria-label="${esc(lbl)}" data-on-change="${_on(...onchg)}">${opts.map(op=>`<option value="${esc(op[0])}"${String(val)===String(op[0])?' selected':''}>${esc(op[1])}</option>`).join('')}</select>`;
  const fld=(lbl,html)=>`<label class="rpt-fld">${esc(lbl)}${html}</label>`;
  const secs=defs=>defs.map(([k,key,types])=>`<div class="rpt-crow">
      <button type="button" data-rep="sections:${k}" aria-pressed="${o.sections[k]?'true':'false'}" data-on-click="${_on('_rrToggle','sections',k)}" class="rpt-row-c">${chk(o.sections[k])}<span class="rpt-ell">${esc(t(key))}</span></button>
      ${types?`<select class="filter-select rpt-csel" aria-label="${esc(t(key))}" data-on-change="${_on('_rrSetChart',k,_P('value'))}"${o.sections[k]?'':' disabled'}>${types.split(',').map(v=>`<option value="${v}"${_rrChart(defs,o,k)===v?' selected':''}>${t(RR_CH[v])}</option>`).join('')}</select>`:''}
    </div>`).join('');
  const dates=`<div class="rpt-gridf8">
      ${fld(t('rrDates'),sel(o.range,RR_RANGES.filter(r=>!bf||r!=='analytics').map(r=>[r,_rrRangeName(r)]),['_rrSet','range',_P('value')],t('rrDates')))}
      ${o.range==='custom'?`<label class="rpt-fld">${esc(t('anFromDate'))}<input type="date" class="filter-select rpt-w100" value="${esc(o.from||'')}" data-on-change="${_on('_rrSet','from',_P('value'))}"></label>
      <label class="rpt-fld">${esc(t('anToDate'))}<input type="date" class="filter-select rpt-w100" value="${esc(o.to||'')}" data-on-change="${_on('_rrSet','to',_P('value'))}"></label>`:''}
    </div>`;
  let body;
  if(bf){
    const vs=_rrVenues(rows.filter(r=>r.form==='social'));
    if(S.dataLoaded&&o.venue!=='all'&&!vs.some(v=>v.k===o.venue)){o.venue='all';_rrSave();}
    const rides=_rrBfRides(),sid=_rrBfSid(o);
    body=`<div class="rpt-sub">${t('rrBfSub')}</div>
      <div class="rr-lock">${_artIcon('lock',13)}<span>${t('rrBfLock')}</span></div>
      <div class="rpt-gridf8">
        ${fld(t('rrRide'),sel(sid,[...rides.map(x=>[x.id,x.label]),['all',t('rrAllRides')]],['_rrSet','sess',_P('value')],t('rrRide')))}
        ${sid==='all'?fld(t('rrFVenue'),sel(o.venue,[['all',t('rrAllVenues')],...vs.map(v=>[v.k,v.label])],['_rrSet','venue',_P('value')],t('rrFVenue'))):''}
        ${fld(t('acrSortLabel'),sel(o.sort,[['day',t('rrSortDay')],['score',t('rrSortBest')]],['_rrSet','sort',_P('value')],t('acrSortLabel')))}
      </div>
      <div class="rpt-lbl2">${t('repOptSections')}</div>
      <div class="rpt-gridc rr-secs">${secs(sid==='all'?RR_BF_SECTIONS:RR_BF_SECTIONS.filter(([k])=>!RR_BF_MANY.includes(k)))}</div>`;
  }else{
    const defs=_rrFilterDefs(rows);_rrDropStale(o,defs);
    body=`<div class="rpt-sub">${t('rrTeamSub')}</div>
      <div class="rpt-lbl4">${t('rrPresets')}</div>
      <div class="rr-presets">${RR_PRESETS.map(([k,key])=>`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_rrPreset',k)}">${t(key)}</button>`).join('')}</div>
      ${dates}
      <div class="rpt-lbl6">${t('repOptFilters')}</div>
      ${(fl=>`<div class="rpt-gridf8">${fl(defs.slice(0,4))}</div>${_fAdv('rr',fl(defs.slice(4)),'rpt-gridf8',defs.slice(4).flatMap(d=>_fS(o,d[0])))}`)(l=>l.map(([k,lbl,opts])=>fld(lbl,sel(o[k],opts,['_rrSet',k,_P('value')],lbl))).join(''))}
      <div class="rpt-lbl4">${t('rrNameLbl')}</div>
      <div class="rr-pills" role="group" aria-label="${esc(t('rrNameLbl'))}">${RR_NAMES.map(([k,key])=>`<button type="button" class="filter-pill${o.name===k?' active':''}" aria-pressed="${o.name===k?'true':'false'}" data-on-click="${_on('_rrSet','name',k)}">${t(key)}</button>`).join('')}</div>
      <div class="rpt-lbl4">${t('rrQuestions')}</div>
      ${Object.keys(RG_FORMS).map(f=>`<div class="rr-qhead">${esc(f==='social'?t('evSatName'):t('rrFormRental'))}</div><div class="rpt-gridf2">${_rrFormQs(f).map(k=>row('qs',k,_rrQLabel(k))).join('')}</div>`).join('')}
      <div class="rpt-lbl2">${t('repOptSections')}</div>
      <div class="rpt-gridc rr-secs">${secs(RR_SECTIONS)}</div>
      <div class="rpt-lbl4">${t('rrColsLbl')}</div>
      <div class="rpt-gridf2">${RR_COLS.map(([k,key])=>row('cols',k,t(key),o.name==='none'&&(k==='name'||k==='qnum'))).join('')}</div>
      <div class="rpt-gridf8">${fld(t('acrSortLabel'),sel(o.sort,RR_SORTS.map(([k,key])=>[k,t(key)]),['_rrSet','sort',_P('value')],t('acrSortLabel')))}</div>`;
  }
  const _box=m.querySelector('.rr-dlg'),_top=_box&&_box.dataset.mode===S._rrMode?_box.scrollTop:0;
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_showRatingsReport_1',_EV,_EL)}">
    <div class="modal-box rpt-w640 rr-dlg" data-mode="${S._rrMode}" role="dialog" aria-modal="true" aria-labelledby="dlgt-rr">
      <div class="modal-title" id="dlgt-rr">${t(bf?'rrBfTitle':'rrTitle')}</div>
      ${_rbBar(bf?'bf':'rate',{get:()=>_rrO(),set:o=>{const d=S._rrMode==='bf'?_rrBfDefaults():_rrDefaults(),m={...d,...o};['qs','cols','sections','charts'].forEach(k=>{if(d[k])m[k]={...d[k],...(o[k]&&typeof o[k]==='object'?o[k]:{})};});if(S._rrMode==='bf')S._rrBfOpts=m;else S._rrOpts=m;_rrSave();showRatingsReport();},print:()=>{_openReport(S._rrMode==='bf'?_rrBfReportHtml():_rrReportHtml(),1200,800);},reopen:()=>showRatingsReport()})}
      <div class="rr-pills rr-modes" role="group" aria-label="${esc(t('rrFor'))}">
        <button type="button" class="filter-pill${bf?'':' active'}" aria-pressed="${bf?'false':'true'}" data-on-click="${_on('showRatingsReport','team')}">${t('rrForTeam')}</button>
        <button type="button" class="filter-pill${bf?' active':''}" aria-pressed="${bf?'true':'false'}" data-on-click="${_on('showRatingsReport','bf')}">${t('rrForBf')}</button>
      </div>
      ${body}
      <div id="rr-count" class="rpt-count">${_rrCountHtml()}</div>
      <div class="rpt-acts">
        <button class="btn-primary rpt-w100 rr-print" data-on-click="${_on('_on_showRatingsReport_2',_EV,_EL)}">${ICON_PRINT} ${t('expPdf')}</button>
        <button class="btn-secondary rpt-w100 rr-csv" data-on-click="${_on('_on_showRatingsReport_3',_EV,_EL)}">${ICON_EXPORT} ${t('expExcel')}</button>
        <div class="rpt-pair">
          <button class="btn-secondary rpt-flex1" data-on-click="${_on('_rrReset')}">${t('repOptReset')}</button>
          <button class="btn-secondary rpt-flex1" data-on-click="${_on('_closePrintOpts')}">${t('cancelBtn')}</button>
        </div>
      </div>
    </div>
  </div>`;
  if(_top){const b=m.querySelector('.rr-dlg');if(b)b.scrollTop=_top;}
}

// Theme-aware chart color: resolves a CSS variable so charts stay readable in light/hc themes
let _thcM=null; // one computed-style read per colour per paint: kept until the paint's task ends
function _thc(varName,fb){
  const k=varName+'|'+fb;if(_thcM&&_thcM.has(k))return _thcM.get(k);
  let out;try{const v=getComputedStyle(document.documentElement).getPropertyValue(varName).trim();out=v||fb;}catch(e){out=fb;}
  if(!_thcM){_thcM=new Map();queueMicrotask(()=>{_thcM=null;});}
  _thcM.set(k,out);return out;
}
// ── Analytics "Growth" view: pure helpers (unit-tested in nutrition/analytics specs) ──
// Booked is the places taken (the staff review, 2026-10-28, S08-analytics-04): waiting, on a bike, done or no-show.
// Waitlisted, cancelled and removed rows held no place; the caller counts cancellations as a step of their own.
function _anFunnelCounts(entries){
  entries=entries.filter(e=>e.status==='waiting'||e.status==='active'||e.status==='done'||e.status==='noshow');
  const booked=entries.length;
  const checkedIn=entries.filter(e=>e.checkedInAt||e.status==='done'||e.status==='active').length;
  const completed=entries.filter(e=>e.status==='done').length;
  return{booked,checkedIn,completed};
}
// A moment as the business clock reads it. Riyadh keeps UTC+3 all year (no daylight saving), so
// shifting by three hours and reading the UTC fields gives KSA's date, weekday and hour on any
// device - the Date getters answered in the viewer's own zone, so an admin abroad (or a phone
// left on UTC) saw rides land on the wrong hour, weekday and month.
// A 'YYYY-MM-DD' date moved by n days, as a date string (calendar arithmetic, no timezone involved).
function _isoAddDays(iso,n){const t=Date.parse(String(iso||'')+'T00:00:00Z');return isNaN(t)?'':new Date(t+n*864e5).toISOString().slice(0,10);}
function _ksaParts(ts){const t=new Date(ts).getTime();if(isNaN(t))return null;const d=new Date(t+3*3600000);return{y:d.getUTCFullYear(),m:d.getUTCMonth()+1,d:d.getUTCDate(),dow:d.getUTCDay(),h:d.getUTCHours()};}
// Demand grid: day-of-week (0=Sun) × 2-hour slot, from the ride time (check-in, else booking time), in KSA time.
function _anHeatGrid(entries){
  const grid={};let max=0;const hours=new Set();
  entries.forEach(e=>{const ts=e.checkedInAt||e.registeredAt;if(!ts)return;const k=_ksaParts(ts);if(!k)return;const day=k.dow,hb=Math.floor(k.h/2)*2;hours.add(hb);(grid[day]=grid[day]||{})[hb]=(grid[day][hb]||0)+1;if(grid[day][hb]>max)max=grid[day][hb];});
  return{grid,max,hours:[...hours].sort((a,b)=>a-b)};
}
// Retail attach: share of rides that also bought a product add-on, and add-on revenue per ride.
function _anAttachStats(entries){
  let withAddon=0,addonRev=0;
  entries.forEach(e=>{let ad=[];try{ad=entryAddons(e);}catch(_){}if(ad.length){withAddon++;try{addonRev+=addonsCost(ad);}catch(_){}}});
  const n=entries.length;
  return{attachPct:n?Math.round(withAddon/n*100):0,addonRevPerRide:n?Math.round(addonRev/n*10)/10:0,withAddon,addonRev:Math.round(addonRev)};
}
// The month's forecast (KSA calendar month), from what is already known rather than the pace alone
// (2026-10-09, M14): the rides done so far, plus the places already booked on the month's rides still to
// come (their amounts), plus the walk-ins those rides can expect at the pace of the month's past rides (walk-in
// rides per ride held, at their average fare). Also the capacity of the rides to come and how full they are
// now, and with the walk-ins. Sessions match on their date string, as the range filter does; deleted and
// cancelled ones stay out.
// The staff review, 2026-10-28: rides are _isRide (S08-analytics-18); the rides to come are the month's sessions not
// held yet on the forecast's own clock (_anYHeld's rule: today's counts until it is closed, S08-analytics-04); the
// money booked or expected leaves out the organiser's (_anYOurs, S08-analytics-02); a session's places booked are
// _placesTaken over the rows given.
function _anMonthForecast(allSess,allQ,now){
  const k=_ksaParts(now||Date.now());const y=k.y,m=k.m;const days=new Date(Date.UTC(y,m,0)).getUTCDate();const elapsed=Math.min(days,Math.max(1,k.d));
  const ym=y+'-'+String(m).padStart(2,'0'),td=y+'-'+String(m).padStart(2,'0')+'-'+String(k.d).padStart(2,'0');
  const ds=s=>String(s.session_date||s.id||'').slice(0,10);
  const ms=(allSess||[]).filter(s=>s.status!=='deleted'&&ds(s).slice(0,7)===ym);
  const ids=new Set(ms.map(s=>s.id));
  const up=ms.filter(s=>s.status!=='cancelled'&&!s.cancelled_at&&(ds(s)>td||(ds(s)===td&&s.status!=='closed'))),upIds=new Set(up.map(s=>s.id));
  const mq=(allQ||[]).filter(e=>ids.has(e.sessionId));
  const md=mq.filter(_isRide);
  const rides=md.length,rev=_revenueOf(md);
  // Collected so far, as the Collected tile and its target pill count it: every paid row of the month's sessions to today.
  const soFar=new Set(ms.filter(s=>ds(s)<=td).map(s=>s.id)),coll=_revenueOf(mq.filter(e=>soFar.has(e.sessionId)));
  const booked=mq.filter(e=>upIds.has(e.sessionId)&&(e.status==='waiting'||e.status==='active')&&!_isRide(e));
  const bookedRev=_amountOf(booked.filter(_anYOurs));
  // Money already collected that is neither a ride ridden nor a place still to come (a paid no-show, a paid row never checked
  // in): in coll, so in the projection too, which read under what was collected (full review 2026-12-25, app-16#2).
  const bk=new Set(booked),keptRev=_revenueOf(mq.filter(e=>soFar.has(e.sessionId)&&!_isRide(e)&&!bk.has(e)));
  const held=new Set(md.filter(e=>!upIds.has(e.sessionId)).map(e=>e.sessionId)).size;
  const wd=md.filter(e=>e.walkIn&&!upIds.has(e.sessionId)),wo=wd.filter(_anYOurs);
  const walkins=held?Math.round(wd.length/held*up.length):0;
  const walkRev=held?Math.round(_amountOf(wo)/held*up.length):0; // our walk-in money a ride held, times the rides to come: the organiser's walk-ins are counted in walkins, not at our fare
  const byS=new Map();mq.forEach(e=>{if(upIds.has(e.sessionId)){let a=byS.get(e.sessionId);if(!a)byS.set(e.sessionId,a=[]);a.push(e);}});
  const upCap=up.reduce((a,s)=>a+_placesCap(s),0),upTaken=up.reduce((a,s)=>a+_placesTaken(s,byS.get(s.id)||[]),0);
  const upBooked=booked.length;
  return{rides,rev:Math.round(rev),coll:Math.round(coll),projRides:rides+upBooked+walkins,projRev:Math.round(rev+keptRev+bookedRev+walkRev),elapsed,days,
    booked:upBooked,bookedRev:Math.round(bookedRev),walkins,walkRev,upSess:up.length,upCap,
    upFill:upCap?Math.round(Math.min(upTaken,upCap)/upCap*100):0,upFillProj:upCap?Math.round(Math.min(upTaken+walkins,upCap)/upCap*100):0};
}
// ── Analytics past twelve months (2026-10-09, M14) ──────────────────────────────────────────────────
// staff_monthly_totals (migration 20261009180000) adds the bookings and the till up on the server, one row a
// month and a 'total' row, so "All" is all time, the Months view goes back years, and a window can be set
// against the same dates a year earlier without downloading them. Each window's answer is kept by its dates
// (S._anSrv); a new answer repaints Analytics (S._anSrvV is in _anModelKey). With no function yet, or one that
// refuses, the page reads as before: the twelve months this device holds, and no year-on-year pills.
const AN_EPOCH='2024-01-01'; // before the first ride on record
const AN_SRV_FRESH=300000; // five minutes: a window that runs to today is asked again once its answer is this old
function _anSrv(from,to){
  if(S._anSrvOff||!sb||!from||!to||to<from)return null;
  const m=S._anSrv||(S._anSrv=new Map()),k=from+'|'+to,old=m.get(k);
  // A window that runs to today keeps moving all day: its answer stays on screen while a fresh one is read behind
  // it (it was kept until the page was reloaded, so the All strip, Months and the y/y pills fell behind the live
  // cards beside them). A failed refresh keeps the answer and tries again five minutes later.
  if(m.has(k)&&!(old&&!old.busy&&to>=todayStr()&&Date.now()-old.at>AN_SRV_FRESH))return old;
  if(old)old.busy=true;else m.set(k,null);
  // A failed read is forgotten after thirty seconds, so a later paint asks again (a network blip at the
  // first paint left Months on "Loading" until the page was reloaded); nothing repaints on a failure,
  // so this is no loop.
  // Months is repainted once with the outcome (no function: anMoNoDb; a failure: errConnection) - it said
  // "Loading" until staff left the view and came back (bug hunt 2026-10-28). That repaint reads the null
  // still held for k, so it asks nothing again: no read-repaint loop.
  const moPaint=()=>{if(S.view==='staff'&&S.staffTab==='analytics'&&S.anView==='months')_anXPaint('months');};
  const retry=()=>{if(old){old.busy=false;old.at=Date.now();return;}S._anSrvErr=k;moPaint();setTimeout(()=>{if(m.get(k)===null){m.delete(k);if(S._anSrvErr===k)S._anSrvErr=null;}},30000);};
  Promise.resolve(sb.rpc('staff_monthly_totals',{p_from:from,p_to:to})).then(r=>{
    if(!r||r.error){if(r&&_rpcAbsent(r.error)){S._anSrvOff=true;S._anSrvV=(S._anSrvV||0)+1;moPaint();}else retry();return;} // a refusal stays unanswered: no read-repaint loop
    if(S._anSrvErr===k)S._anSrvErr=null;
    const rows=(Array.isArray(r.data)?r.data:[]).map(x=>{const o={month:String(x.month||'')};Object.keys(x).forEach(c=>{if(c!=='month')o[c]=Number(x[c])||0;});return o;});
    m.set(k,{at:Date.now(),rows:rows.filter(x=>x.month!=='total'),total:rows.find(x=>x.month==='total')||null});
    S._anSrvV=(S._anSrvV||0)+1;if(rows.some(x=>x.month==='total'))S._anSrvHas=true;
    if(S.view==='staff'&&S.staffTab==='analytics')renderAnalytics();
  },retry);
  return old||null;
}
// One window's totals in the KPI tiles' terms (_anMetricsFor's keys).
function _anSrvMetrics(r){
  if(!r)return null;const n=k=>Number(r[k])||0,att=n('rides')+n('noshows'),all=att+n('cancellations');
  return{revCollected:n('rev_rides'),rides:n('rides'),uniq:n('riders'),sales:n('rev_sales'),occ:n('seats')?Math.round(n('rides')/n('seats')*100):0,
    comp:att?Math.round(n('rides')/att*100):0,nsr:att?Math.round(n('noshows')/att*100):0,cr:all?Math.round(n('cancellations')/all*100):0,
    avgSess:n('sessions_held')?Math.round((n('rev_rides')+n('pending'))/n('sessions_held')):0};
}
// A date one year earlier (29 Feb reads 28 Feb).
function _anYearBack(iso){const[y,mo,d]=String(iso).split('-').map(Number);const dim=new Date(Date.UTC(y-1,mo,0)).getUTCDate();return`${y-1}-${String(mo).padStart(2,'0')}-${String(Math.min(d,dim)).padStart(2,'0')}`;}
// This window and the same dates a year earlier, both as the server counts them; null until both are in.
function _anYoy(win){
  if(!win)return null;
  const a=_anSrv(win[0],win[1]),b=_anSrv(_anYearBack(win[0]),_anYearBack(win[1]));
  return a&&b&&a.total&&b.total?{cur:_anSrvMetrics(a.total),ly:_anSrvMetrics(b.total)}:null;
}
function _anPill(cur,base,invert,title,tag){
  if((base||0)===0&&(cur||0)===0)return'';
  const lbl=tag?' '+esc(tag):'';
  if((base||0)===0)return`<span class="an-delta ${invert?'an-c-red':'an-c-green'}" title="${esc(title)}">▲ ${t('lbNewLabel')}${lbl}</span>`;
  const pct=Math.round((cur-base)/Math.abs(base)*100),flat=cur===base,up=cur>base,good=invert?!up:up;
  const col=flat?'var(--muted)':good?'var(--green)':'var(--red)';
  return`<span class="an-delta an-fg" data-cssv="${_cssv({'--an-fg':col})}" title="${esc(title)}">${flat?'•':up?'▲':'▼'} ${pct>0?'+':''}${pct}%${lbl}</span>`;
}
// The target a tile is held against, over the window on show: the shared monthly KPI targets admins set
// (_biz('kpi_targets'), when that setting exists), else for the ride fares this device's own monthly target
// (Set target, Growth). Each tile has its own (the staff review, 2026-10-28, S08-analytics-01): Collected the ride
// fares (revenue), the till's Sales value the till sales (till, never the money in: bug hunt 2026-10-28), Rides
// the rides, occupancy the occupancy; money in (sales, fares and till together) is the Dashboard's. A tile with no
// target of its own shows no pill. A rate is the same over any span; an amount is the month's target times the
// share of each month the window covers (_anYMonths), with no one-month floor: a week on pace read 23%.
function _anTargetOf(key,win){
  if(!win)return 0;
  let tg=null;try{const f=globalThis['_biz'];tg=typeof f==='function'?f('kpi_targets'):null;}catch(_){tg=null;}
  const src={revCollected:'revenue',sales:'till',rides:'rides',occ:'occupancy'}[key];if(!src)return 0;
  let v=tg&&typeof tg==='object'?Number(tg[src])||0:0;
  if(!v&&key==='revCollected')v=Number(S.anRevTarget)||0;
  if(!v)return 0;
  if(key==='occ')return v;
  return v*_anYMonths(win[0],win[1]);
}
// How many months a window spans, day by day: 1 to 7 October is 7/31 of a month, a whole year 12.
function _anYMonths(f,to){
  let m=0,d=String(f||'');to=String(to||'');
  for(let i=0;i<600&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d<=to;i++){
    const dim=new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7),0)).getUTCDate(),end=d.slice(0,8)+String(dim).padStart(2,'0'),last=end<to?end:to;
    m+=(Math.round((Date.parse(last+'T00:00:00Z')-Date.parse(d+'T00:00:00Z'))/864e5)+1)/dim;d=_isoAddDays(end,1);
  }
  return m;
}
// A tile's target pills (S08-analytics-01). This Month: the share of the whole month's target done so far, and the
// pace (the target for the days gone, elapsed / days in the month), for an amount; any other window: its share of the
// target prorated to its dates. No target, no pill.
function _anYTgtPills(key,v,win,month){
  if(!win)return'';
  const amt=key!=='occ',full=month&&amt?[win[0],win[0].slice(0,8)+String(new Date(Date.UTC(+win[0].slice(0,4),+win[0].slice(5,7),0)).getUTCDate()).padStart(2,'0')]:win;
  const tg=_anTargetOf(key,full);if(!(tg>0))return'';
  let out=`<span class="an-delta an-tgt" title="${esc(t('anVsTarget'))}">${Math.round((v||0)/tg*100)}% ${esc(t('anOfTarget'))}</span>`;
  const p=month&&amt?_anTargetOf(key,win):0;
  if(p>0){const pc=Math.round((v||0)/p*100);out+=`<span class="an-delta an-pace ${pc>=100?'an-c-green':'an-c-orange'}" title="${esc(t('anVsPace'))}">${pc}% ${esc(t('anOfPace'))}</span>`;}
  return out;
}
// "All" on the server: every month on record, above the cards (which still read the device's twelve months).
function _anAllStrip(){
  const a=_anSrv(AN_EPOCH,todayStr()),r=a&&a.total;
  if(!r)return'';
  const first=(a.rows.find(x=>x.rides||x.bookings)||a.rows[0]||{}).month||'';
  const tile=(v,l)=>`<div class="analytics-kpi-card"><div class="analytics-kpi-value">${v}</div><div class="analytics-kpi-label">${esc(l)}</div></div>`;
  return`<div class="analytics-section-title">${t('anAllTimeReal')}${first?` <span class="an-muted-600">· ${esc(t('anSince').replace('{0}',_anMonthLbl(first)))}</span>`:''}</div>
    <div class="analytics-kpi-grid">${tile(r.rides,t('anTotalRides'))}${tile(r.riders,t('anRiders'))}${tile(_money(r.rev_rides),t('anCollected'))}${tile(_money(r.rev_sales),t('anMoTill'))}${tile(r.noshows,t('statusNoshow'))}${tile(r.cancellations,t('anCancellations'))}</div>
    <div class="an-fc-note">${t('anAllLocalNote')}</div>`;
}
function _anMonthLbl(ym){try{return _fmtD(new Date(ym+'-15T12:00:00Z'),{month:'short',year:'numeric',timeZone:'UTC'});}catch(_){return ym;}}
// Analytics > Months: every month on record, newest first, each against the same month a year earlier, and
// this year's revenue by month over last year's. Drawn into its host whenever the view is shown (_anXPaint).
function _anMonthsView(){
  if(S._anSrvOff)return`<div class="empty-state">${t('anMoNoDb')}</div>`;
  const a=_anSrv(AN_EPOCH,todayStr());
  if(!a)return`<div class="empty-state">${t(S._anSrvErr===AN_EPOCH+'|'+todayStr()?'errConnection':'loadingLabel')}</div>`;
  const by=new Map(a.rows.map(r=>[r.month,r]));
  const prevYm=ym=>{const[y,m]=ym.split('-');return(Number(y)-1)+'-'+m;};
  const yo=(cur,base)=>base?_anPill(cur,base,false,t('anVsLy'),''):'';
  const rows=a.rows.filter(r=>r.bookings||r.rides||r.rev_sales).slice().reverse().map(r=>{const ly=by.get(prevYm(r.month));const occ=r.seats?Math.round(r.rides/r.seats*100):0;
    return`<tr><td class="an-td-date">${esc(_anMonthLbl(r.month))}</td><td>${r.rides} ${ly?yo(r.rides,ly.rides):''}</td><td>${r.riders}</td><td>${_money(r.rev_rides)} ${ly?yo(r.rev_rides,ly.rev_rides):''}</td><td>${_money(r.rev_sales)}</td><td>${r.noshows}</td><td>${r.cancellations}</td><td>${occ}%</td></tr>`;}).join('');
  const ty=todayStr().slice(0,4),mo=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
  const val=(y,m)=>{const r=by.get(y+'-'+m);return r?Math.round(r.rev_rides+r.rev_sales):0;};
  const tm=todayStr().slice(0,7); // this year's line stops at the running month: the months to come were drawn as 0 SAR
  const chart=_areaChart([{vals:mo.filter(m=>ty+'-'+m<=tm).map(m=>val(ty,m)),color:_thc('--green','#03ff89'),label:ty,fill:true},{vals:mo.map(m=>val(String(ty-1),m)),color:'rgba(var(--tint-rgb),.35)',label:String(ty-1),fill:false,dashed:true}],
    mo.map(m=>{try{return _fmtD(new Date(ty+'-'+m+'-15T12:00:00Z'),{month:'short',timeZone:'UTC'});}catch(_){return m;}}),{unitPfx:'SAR '}); // the month alone: cutting the year off left "out. de" in Portuguese
  return`<div class="analytics-section-title">${t('anNavMonths')}</div><div class="page-sub">${t('anMoSub')}</div>${_anYKindOn()?`<div class="an-fc-note an-kind-note">${t('anKindSrvNote')}</div>`:''}
    <div class="chart-card"><div class="chart-card-title">${t('anMoChart').replace('{0}',ty).replace('{1}',String(ty-1))}</div>${chart}</div>
    <div class="chart-card"><div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="an-scroll-x"><table class="t-cards analytics-trend-table an-w100" data-nosort><thead><tr><th>${t('anMoMonth')}</th><th>${t('anTotalRides')}</th><th>${t('anRiders')}</th><th>${t('anCollected')}</th><th>${t('anMoTill')}</th><th>${t('statusNoshow')}</th><th>${t('anCancellations')}</th><th>${t('anAvgOccupancy')}</th></tr></thead><tbody>${rows||`<tr><td colspan="8" class="an-c-muted">${t('anNoData2')}</td></tr>`}</tbody></table></div></div>`;
}
