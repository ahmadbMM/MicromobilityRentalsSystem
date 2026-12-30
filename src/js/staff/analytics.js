// ── The chart kit (2026-11-13, the reports rework; the user: "enhance and improve the way all graphs and tables and
// visualizations are aligned and their design and how they look like") ──────────────────────────────────────────────
// One drawing for the staff site's charts and the printed reports' charts:
// - axis values are round (_ckNice), in full under 10,000 and short above it (_ckNum: 12.5K, 1.2M);
// - grid and baseline are solid hairlines; lines are 2px; one series gets a 10% wash under it; bars are thin, at most
//   24px, with a 4px rounded end and a square foot;
// - the end of each line is marked and the main one says its last value; nothing else is labelled point by point;
// - colours come by role from tokens (styles.css, body.view-staff): --ck-1..--ck-6 in a fixed order checked for
//   colour-blind and normal-vision separation in light and dark (series 1 is the brand green), --ck-cmp for a
//   comparison (last year, capacity, the total billed), --ck-st-ok/warn/bad for a status; text never wears a series
//   colour;
// - two series or more get a legend; hover, a tap or the arrow keys read a point out (_ckInit), and every chart has its
//   numbers in a table under it (ck-tv, closed until opened).
// The plot is SVG stretched to its card (preserveAspectRatio none, strokes that keep their width); the words and dots
// around it are HTML placed by percent (data-cssv), so text never stretches and a chart fills its card at any width.
// Time runs left to right in every language (the plot is dir="ltr"); the value axis sits on the reading side.
const CK_W=1000,CK_H=300;
function _ckNice(max,count){
  if(!(max>0))return{top:1,ticks:[0,1]};
  const raw=max/(count||4),mag=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/mag;
  const step=(f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*mag,top=Math.ceil(max/step-1e-9)*step,ticks=[];
  for(let i=0;i*step<=top+step/2;i++)ticks.push(Math.round(i*step*1e6)/1e6);
  return{top,ticks};
}
// an axis number: in full under 10,000, short above (one style per axis: the largest tick decides)
function _ckNum(v,unit,big){
  const n=Number(v)||0,a=Math.max(Math.abs(n),big||0);
  const s=!n?'0':a>=1e6?(Math.round(n/1e5)/10).toLocaleString('en-US')+'M':a>=1e4?(Math.round(n/100)/10).toLocaleString('en-US')+'K':(Math.round(n*100)/100).toLocaleString('en-US');
  return (unit||'')+s;
}
// a value read out in full (the tooltip, the end label, the table)
function _ckFull(v,unit,suf){return (unit||'')+(Math.round((Number(v)||0)*100)/100).toLocaleString('en-US')+(suf||'');}
// which x labels to print: about six, evenly, the last always; every other one goes on a narrow card (ck-xo)
function _ckXIdx(n,want){
  const step=Math.max(1,Math.ceil((n-1)/((want||6)-1))),out=[];
  for(let i=0;i<n;i+=step)out.push(i);
  if(out[out.length-1]!==n-1){if(out.length>1&&n-1-out[out.length-1]<step)out.pop();out.push(n-1);}
  return out;
}
function _ckPos(x,y){const o={};if(x!=null)o['--x']=(+x).toFixed(2)+'%';if(y!=null)o['--y']=(+y).toFixed(2)+'%';return _cssv(o);}
// the value axis: its labels in a gutter as wide as the longest one, each centred on its grid line
function _ckYAxis(nice,unit){
  const big=nice.top,lab=nice.ticks.map(v=>_ckNum(v,unit,big));
  const w=Math.max(...lab.map(s=>s.length));
  return{gutter:(w*0.62+0.9).toFixed(2)+'em',html:`<div class="ck-ya" aria-hidden="true">${nice.ticks.map((v,i)=>`<span class="ck-yl" data-cssv="${_ckPos(null,100-v/nice.top*100)}">${esc(lab[i])}</span>`).join('')}</div>`};
}
function _ckGrid(nice){
  return nice.ticks.map(v=>{const y=(CK_H-v/nice.top*CK_H).toFixed(1);return`<line class="${v?'ck-gl':'ck-base'}" x1="0" x2="${CK_W}" y1="${y}" y2="${y}" vector-effect="non-scaling-stroke"/>`;}).join('');
}
function _ckXAxis(labels,at){
  const n=labels.length,idx=_ckXIdx(n),yr=labels.map(l=>(String(l).match(/\s(\d{4})$/)||[])[1]);
  if(n>1&&yr[0]&&yr.every(y=>y===yr[0]))labels=labels.map(l=>String(l).slice(0,-5)); // one year on every label: said in the read-out and the table
  return`<div class="ck-x" dir="ltr" aria-hidden="true">${idx.map((i,j)=>{const x=at(i);return`<span class="ck-xl${x<=2?' ck-x0':x>=98?' ck-xn':''}${j%2&&i!==n-1?' ck-xo':''}" data-cssv="${_ckPos(x)}">${esc(labels[i])}</span>`;}).join('')}</div>`;
}
function _ckLegend(items){
  return items.length>1?`<ul class="ck-leg">${items.map(s=>`<li><i class="ck-sw ${s.k}"></i>${esc(s.n)}</li>`).join('')}</ul>`:'';
}
// the numbers under a chart, as a table (closed until opened): one row per x, one column per series
function _ckTable(labels,series,unit,suf){
  return`<details class="ck-tv"><summary>${esc(t('ckTable'))}</summary><div class="ck-tvw"><table data-noalign><thead><tr><th></th>${series.map(s=>`<th class="ck-num">${esc(s.n)}</th>`).join('')}</tr></thead><tbody>${
    labels.map((l,i)=>`<tr><td>${esc(l)}</td>${series.map(s=>`<td class="ck-num">${i<s.v.length?esc(_ckFull(s.v[i],unit,suf)):'&mdash;'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
// A line chart over time. series: [{vals,label,fill,dashed}] - a dashed series is a comparison and is drawn grey; the
// others take the series colours in order. labels: one per point. opts.unitPfx ('SAR '), opts.suf ('%'), opts.h (px).
function _areaChart(series,labels,opts={}){
  const n=labels.length;
  if(!n)return`<div class="an-nodata-chart">${t('anNoData2')}</div>`;
  _ckInit();
  const unit=opts.unitPfx||'',suf=opts.suf||'';
  let slot=0;
  const sv=series.map(s=>({n:String(s.label||''),v:(s.vals||[]).map(x=>Number(x)||0),cmp:!!s.dashed,fill:s.fill!==false&&!s.dashed,k:s.dashed?'ck-cmp':'ck-c'+(1+(slot++%6))}));
  const nice=_ckNice(Math.max(1,...sv.flatMap(s=>s.v)),4),ya=_ckYAxis(nice,unit);
  const X=i=>n===1?50:i/(n-1)*100,yp=v=>100-v/nice.top*100;
  const px=i=>(X(i)*CK_W/100).toFixed(1),py=v=>(yp(v)*CK_H/100).toFixed(1);
  const mains=sv.filter(s=>!s.cmp),wash=mains.length===1&&mains[0].fill?mains[0]:null;
  let svg=_ckGrid(nice);
  // A series may be shorter than the labels (this year's months so far): it ends at its own last point.
  const end=s=>Math.min(n,s.v.length)-1;
  if(wash&&wash.v.length)svg+=`<path class="ck-area ${wash.k}" d="M${px(0)},${CK_H} ${wash.v.map((v,i)=>`L${px(i)},${py(v)}`).join(' ')} L${px(end(wash))},${CK_H}Z"/>`;
  // comparisons first, so the main line runs over them
  [...sv.filter(s=>s.cmp),...mains].forEach(s=>{svg+=`<path class="ck-line ${s.k}" d="${s.v.map((v,i)=>(i?'L':'M')+px(i)+','+py(v)).join(' ')}" vector-effect="non-scaling-stroke"/>`;});
  const dots=mains.filter(s=>s.v.length).map(s=>`<i class="ck-dot ${s.k}" data-cssv="${_ckPos(X(end(s)),yp(s.v[end(s)]))}"></i>`).join('');
  const m0=mains.find(s=>s.v.length),endLbl=m0?`<span class="ck-end" data-cssv="${_ckPos(X(end(m0)),yp(m0.v[end(m0)]))}">${esc(_ckFull(m0.v[end(m0)],unit,suf))}</span>`:'';
  const name=sv.map(s=>s.n).filter(Boolean).join(', ');
  const data=_cssv({k:'line',l:labels.map(String),s:sv.map(s=>({n:s.n,v:s.v,k:s.k})),u:unit,f:suf});
  return`<figure class="ck ck-line" data-ck="${data}" data-cssv="${_cssv({'--ck-g':ya.gutter,'--ck-h':(opts.h||160)+'px'})}">${_ckLegend(sv)}
    <div class="ck-body">${ya.html}<div class="ck-plot" dir="ltr" tabindex="0" role="img" aria-label="${esc(name)}">
      <svg class="ck-svg" viewBox="0 0 ${CK_W} ${CK_H}" preserveAspectRatio="none" aria-hidden="true">${svg}</svg>${dots}${endLbl}<i class="ck-cross" hidden></i></div></div>
    ${_ckXAxis(labels,X)}${_ckTable(labels,sv,unit,suf)}</figure>`;
}
// Columns, one per label. data: [{label,v,st}] - st 'bad'/'warn'/'ok' paints a column as a status (with its key in the
// legend, opts.stKey); the rest are series 1. opts: unit, suf ('%'), refVal + refLabel (a reference line), h.
function _vbars(data,opts={}){
  const n=data.length;
  if(!n)return`<div class="an-nodata-bars">${t('anNoData2')}</div>`;
  _ckInit();
  const unit=opts.unit||'',suf=opts.suf||'';
  const vals=data.map(d=>Math.max(0,Number(d.v)||0)),nice=_ckNice(Math.max(1,opts.refVal||0,...vals),4),ya=_ckYAxis(nice,unit);
  const X=i=>(i+.5)/n*100;
  const cols=data.map((d,i)=>`<span class="ck-slot"><i class="ck-cb ${d.st?'ck-st-'+d.st:'ck-c1'}" data-cssv="${_cssv({'--h':(vals[i]/nice.top*100).toFixed(2)+'%'})}"></i></span>`).join('');
  const ref=opts.refVal!=null?`<i class="ck-ref" data-cssv="${_ckPos(null,100-opts.refVal/nice.top*100)}"><span>${esc(opts.refLabel||_ckFull(opts.refVal,unit,suf))}</span></i>`:'';
  const labels=data.map(d=>String(d.label||''));
  const key=opts.stKey&&data.some(d=>d.st)?`<ul class="ck-leg">${opts.stKey.map(k=>`<li><i class="ck-sw ck-st-${k[0]}"></i>${esc(k[1])}</li>`).join('')}</ul>`:'';
  const dataAttr=_cssv({k:'col',l:labels,s:[{n:opts.name||'',v:vals,k:'ck-c1'}],u:unit,f:suf});
  return`<figure class="ck ck-colc" data-ck="${dataAttr}" data-cssv="${_cssv({'--ck-g':ya.gutter,'--ck-h':(opts.h||150)+'px'})}">${key}
    <div class="ck-body">${ya.html}<div class="ck-plot" dir="ltr" tabindex="0" role="img" aria-label="${esc(opts.name||'')}">
      <svg class="ck-svg" viewBox="0 0 ${CK_W} ${CK_H}" preserveAspectRatio="none" aria-hidden="true">${_ckGrid(nice)}</svg><div class="ck-cols">${cols}</div>${ref}</div></div>
    ${_ckXAxis(labels,X)}${_ckTable(labels,[{n:opts.name||t('ckValue'),v:vals}],unit,suf)}</figure>`;
}
// One whole in parts (was a donut): a 28px bar, each part its share of the width with its share printed inside when
// there is room, and a legend in the bar's order with each part's count and share. segs: [{v,label,k}] - k a colour
// class (ck-c1..6, ck-st-*, ck-cmp); without one, parts take the series colours in order.
function _donut(segs){
  const parts=(segs||[]).filter(d=>Number(d.v)>0),total=parts.reduce((s,d)=>s+Number(d.v),0);
  if(!total)return`<div class="an-nodata-donut">${t('anNoData2')}</div>`;
  const pc=d=>Number(d.v)/total*100,k=(d,i)=>d.k||'ck-c'+(1+i%6);
  const lab=d=>String(d.label||'').replace(/<[^>]*>/g,'');
  return`<figure class="ck ck-seg"><div class="ck-segbar" role="img" aria-label="${esc(parts.map(d=>lab(d)+' '+Math.round(pc(d))+'%').join(', '))}">${
    parts.map((d,i)=>`<span class="ck-sp ${k(d,i)}" data-cssv="${_cssv({'--w':pc(d).toFixed(3)})}" title="${esc(lab(d)+': '+d.v+' ('+Math.round(pc(d))+'%)')}">${pc(d)>=12?`<b>${Math.round(pc(d))}%</b>`:''}</span>`).join('')}</div>
    <ul class="ck-leg ck-leg-v">${parts.map((d,i)=>`<li><i class="ck-sw ${k(d,i)}"></i><span class="ck-ln">${esc(lab(d))}</span><b>${esc(String(d.v))}</b><span class="ck-lp">${Math.round(pc(d))}%</span></li>`).join('')}</ul></figure>`;
}
// A meter: one share of a whole, its fill coloured by how it stands (ok / warn / bad), the track a light step of it.
function _ckMeter(pct,st,label){
  const p=Math.max(0,Math.min(100,Math.round(Number(pct)||0)));
  return`<div class="ck-meter ck-st-${st||'ok'}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" aria-label="${esc(label||'')}"><i data-cssv="${_cssv({'--w':p+'%'})}"></i></div>`;
}
// Tables line up one way everywhere (2026-11-13): a column of quantities - counts, money, shares, a "22 / 30" - sits at
// the end of its cells in figures of one width, its heading over it; words, dates, names and identifiers (a booking,
// badge or phone number, a code, a year) stay at the start. Each staff table is read once, when it is drawn: a column
// is a quantity when every sampled cell holding anything is a number with at most a unit beside it, and its heading
// does not name an identifier. A table that lays itself out says data-noalign.
const CK_ID_HEAD=/(^|[\s(])(no\.?|#|id|number|booking|badge|phone|mobile|code|ref|year|رقم|الرقم|هاتف|جوال|الجوال|كود|الكود|السنة)([\s).:]|$)/i;
function _ckIsNum(s){
  s=String(s||'').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/\s+/g,' ').trim();
  if(!s||/^[—–-]$/.test(s))return null;
  if(!/\d/.test(s))return false;
  // A phone number or a date is not a quantity, whatever its heading says (full review 2026-12-22, app65-5): the identifier
  // headings are English and Arabic words only, so under another language's heading the column went to the end of its cells.
  if(/^(\+|00)\d[\d\s-]{6,}$|^0\d[\d\s-]{7,}$|^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$|^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(s))return false;
  return s.replace(/SAR|ر\.س|ريال|excl\.?|incl\.?|km|cm|kg|min|[\d\s,.%٫٬/+\-−·×()]/gi,'')==='';
}
function _ckAlignTables(root,any){ // any: a report's own document (the viewer's frame), where there is no staff page
  if(!root||!root.querySelectorAll||!any&&!(document.body&&document.body.classList.contains('view-staff')))return;
  const tbs=root.tagName==='TABLE'?[root]:root.querySelectorAll('table');
  for(const tb of tbs){
    if(tb._ckA||tb.hasAttribute('data-noalign')||!tb.tHead||!tb.tBodies.length)continue;
    tb._ckA=1;
    const hr=tb.tHead.rows[tb.tHead.rows.length-1];if(!hr)continue;
    const ths=[...hr.cells];if(!ths.length||ths.some(c=>c.colSpan>1))continue;
    const all=[...tb.tBodies].flatMap(b=>[...b.rows]).concat(tb.tFoot?[...tb.tFoot.rows]:[]).filter(r=>r.cells.length===ths.length);
    const sample=all.slice(0,40);if(!sample.length)continue;
    ths.forEach((th,j)=>{
      if(th.classList.contains('ck-num')||CK_ID_HEAD.test(th.textContent.trim()))return;
      let num=0,txt=0;
      for(const r of sample){const c=r.cells[j];if(c.querySelector('button,select,input,textarea')){txt++;break;}const v=_ckIsNum(c.textContent);if(v)num++;else if(v===false){txt++;break;}}
      if(num&&!txt){th.classList.add('ck-num');all.forEach(r=>r.cells[j].classList.add('ck-num'));}
    });
  }
}
let _ckAlignMo=null;
function _ckAlignOn(){
  if(_ckAlignMo||!document.body)return;
  _ckAlignMo=new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1&&(n.tagName==='TABLE'||n.firstElementChild))_ckAlignTables(n);});
  _ckAlignMo.observe(document.body,{childList:true,subtree:true});
  _ckAlignTables(document.body);
}
// A ranked bar's colour: a status the caller meant (red, amber) stays one; any other colour (a green ladder, a hue per
// name) becomes series 1 - one measure, one colour; the rank is the bar's length.
function _ckBarC(c){c=String(c||'');return /red|#d90909|#a33b2e|#ff6f66/i.test(c)?'var(--ck-st-bad)':/orange|amber|#8a5c14|#e08828|#f2b43f/i.test(c)?'var(--ck-st-warn)':'var(--ck-1)';}
// A bike type's colour, the same in every chart whatever its rank (colour follows the thing, never its place).
const CK_TYPE_SLOT={Road:1,Hybrid:2,Mountain:3,Gravel:4,'Road Carbon':5,Kids:6};
function _ckTypeK(ty){const n=CK_TYPE_SLOT[ty];return n?'ck-c'+n:'ck-cmp';}
// Hover, tap and the arrow keys over a chart: the crosshair (lines) or the column (columns), the points of each series
// and a read-out of the x label and each series' value. Wired once, from the first chart drawn; no script runs in a
// chart's markup (the page's policy), so it listens on the document.
let _ckOn=false;
function _ckInit(){
  if(_ckOn||!document.body)return;_ckOn=true;
  const tip=document.createElement('div');tip.className='ck-tip';tip.hidden=true;tip.setAttribute('aria-hidden','true');document.body.appendChild(tip);
  let cur=null;
  const dat=fig=>{if(!fig)return null;if(fig._ck===undefined){try{fig._ck=JSON.parse(fig.getAttribute('data-ck')||'null');}catch(_){fig._ck=null;}}return fig._ck;};
  const hide=()=>{if(!cur)return;tip.hidden=true;const p=cur.p;p.querySelectorAll('.ck-hd').forEach(e=>e.remove());const c=p.querySelector('.ck-cross');if(c)c.hidden=true;p.querySelectorAll('.ck-on').forEach(e=>e.classList.remove('ck-on'));cur=null;};
  const show=(p,i,cx,cy)=>{
    const fig=p.closest('.ck'),d=dat(fig);if(!d||!d.l||!d.l.length)return;
    const n=d.l.length;i=Math.max(0,Math.min(n-1,i));
    if(cur&&cur.p!==p)hide();
    cur={p,i};
    p.querySelectorAll('.ck-hd').forEach(e=>e.remove());p.querySelectorAll('.ck-on').forEach(e=>e.classList.remove('ck-on'));
    const top=Math.max(1,...d.s.flatMap(s=>s.v)),nice=_ckNice(top,4);
    if(d.k==='line'){
      const x=n===1?50:i/(n-1)*100,c=p.querySelector('.ck-cross');if(c){c.hidden=false;c.style.setProperty('--x',x+'%');}
      d.s.forEach(s=>{if(i>=s.v.length)return;const e=document.createElement('i');e.className='ck-hd '+s.k;e.style.setProperty('--x',x+'%');e.style.setProperty('--y',(100-(Number(s.v[i])||0)/nice.top*100)+'%');p.appendChild(e);});
    }else{const cb=p.querySelectorAll('.ck-slot')[i];if(cb)cb.classList.add('ck-on');}
    tip.innerHTML=`<b class="ck-tl">${esc(d.l[i])}</b>${d.s.filter(s=>d.k!=='line'||i<s.v.length).map(s=>`<span class="ck-tr"><i class="ck-sw ${esc(s.k)}"></i><span>${esc(s.n)}</span><b>${esc(_ckFull(s.v[i],d.u,d.f))}</b></span>`).join('')}`;
    tip.hidden=false;
    const r=p.getBoundingClientRect(),tw=tip.offsetWidth,th=tip.offsetHeight;
    const ax=cx!=null?cx:r.left+(d.k==='line'?(n===1?.5:i/(n-1)):(i+.5)/n)*r.width,ay=cy!=null?cy:r.top;
    let lx=ax+14;if(lx+tw>innerWidth-8)lx=ax-14-tw;if(lx<8)lx=8;
    let ly=ay-th-12;if(ly<8)ly=Math.min(innerHeight-th-8,ay+16);
    tip.style.setProperty('--tx',Math.round(lx)+'px');tip.style.setProperty('--ty',Math.round(ly)+'px');
  };
  const at=(p,e)=>{const d=dat(p.closest('.ck'));if(!d)return 0;const r=p.getBoundingClientRect(),f=(e.clientX-r.left)/Math.max(1,r.width),n=d.l.length;return d.k==='line'?Math.round(f*(n-1)):Math.floor(f*n);};
  const move=e=>{const p=e.target&&e.target.closest&&e.target.closest('.ck-plot');if(!p){hide();return;}show(p,at(p,e),e.clientX,e.clientY);};
  document.addEventListener('pointermove',move,{passive:true});
  document.addEventListener('pointerdown',move,{passive:true});
  document.addEventListener('scroll',hide,{passive:true,capture:true});
  document.addEventListener('focusout',e=>{if(e.target&&e.target.classList&&e.target.classList.contains('ck-plot'))hide();});
  document.addEventListener('keydown',e=>{
    const p=e.target&&e.target.classList&&e.target.classList.contains('ck-plot')?e.target:null;if(!p)return;
    const d=dat(p.closest('.ck'));if(!d)return;
    const k=e.key,n=d.l.length;let i=cur&&cur.p===p?cur.i:(k==='ArrowLeft'||k==='End'?n:-1);
    if(k==='ArrowRight')i++;else if(k==='ArrowLeft')i--;else if(k==='Home')i=0;else if(k==='End')i=n-1;else if(k==='Escape'){hide();return;}else return;
    e.preventDefault();show(p,i);
  });
}


function setAnRange(v){S.analyticsRange=v;renderAnalytics();}
// Analytics sub-tab switching: sections are tagged with <div class="an-anchor" data-anview="..."> markers; show only those belonging to the active view (no re-render needed).
function setAnView(v){
  if(v==='reports'){S._rp2Want='auto';setStaffTab('reports');return;} // the automatic reports moved to the Reports section (2026-11-13)
  S.anView=v;S._anNav=false; // the list of views closes on a choice
  renderAnalytics(); // with nothing moved since the last build this only shows the view (drawn from the kept markup the first time)
  _pushNav(); // the address follows the view (/analytics/ratings...)
  try{const c=document.getElementById('tab-analytics');if(c)c.scrollIntoView({block:'start',behavior:_sb()});}catch(_){}}
function _applyAnView(v){
  const cont=document.getElementById('tab-analytics');if(!cont)return;
  S.anView=v;let cur=null;
  const c=_anCache; // a sub-view not drawn yet is drawn now, from the markup kept at the last build
  if(c&&c.el===cont&&c.first&&cont.firstElementChild===c.first&&!c.painted.has(v)&&c.parts.some(p=>p.view===v)){
    c.painted.add(v);
    const anchors=cont.querySelectorAll(':scope > .an-anchor');
    c.parts.forEach((p,i)=>{if(p.view===v&&anchors[i])anchors[i].insertAdjacentHTML('afterend',_anChunk(p));});
    _cssvApply(cont);
  }
  [...cont.children].forEach(ch=>{
    if(ch.classList&&ch.classList.contains('an-anchor')){cur=ch.dataset.anview;return;}
    if(cur===null)return; // header (title, range bar, sub-nav) stays visible for every view
    ch.style.display=(cur===v)?'':'none';
  });
  cont.querySelectorAll('.an-nav-btn').forEach(b=>{const on=b.dataset.anview===v;b.classList.toggle('active',on);b.setAttribute('aria-current',on?'page':'false');});
  _anNavSync();
  if(v==='leaderboard'||v==='community')_anBoardPaint();
  if(v==='distances')_dbdStaffMount(); // the distance leaderboards' own view (2026-11-28)
  else if(v==='months')_anXPaint(v);
  if(v==='week'){_anWkPaint();_cssvApply(cont);}
  {const rb=cont.querySelector('.an-range-bar');if(rb)rb.style.display=v==='week'||v==='waited'?'none':'';} // these two have dates of their own
  if(v==='waited')_anWtPaint();
  if(v==='team')renderTeamReport(); // per staff member (2026-10-09): drawn into its host on its own data
  if(v==='volunteers')_n6wAnPaint();
  if(v==='cx')_cxvPaint(); // Customer experience (Care S09, 2026-12-03): the weeks' numbers and the make-it-right list
  if(v==='nights')_ncsPaint(); // What each night cost and left (2026-12-31), admins
  if(v==='sources')_slkPaint(); // Where new riders come from (2026-12-31), admins
  cont.classList.toggle('an-own',v==='nights'||v==='sources'); // the two have dates of their own
  if(v==='sports')_spAnPaint(); // Sports we have (2026-11-10): drawn into its host on its own data
}
// ── Volunteers in Analytics (VL20, 2026-11-06): hours per month, who was active and new, who came back, no-shows ──
// Drawn into its host from the Volunteers section's rows when they are held, else from a read of its own (two narrow
// columns lists, kept ten minutes); a staff account that cannot open Volunteers has no button for it.
async function _n6wAnLoad(){
  const A=S._n6wAn||(S._n6wAn={at:0,busy:false,hours:null,shifts:null,err:false});
  if(A.busy||Date.now()-A.at<600000)return;
  A.busy=true;
  const get=q=>Promise.resolve(q).catch(e=>({error:e}));
  // Page by page (bug hunt 2026-11-11, app41-2): one request stops at PostgREST's 1000 rows whatever .limit says, and the
  // totals were worked out from whichever thousand came back.
  const[h,x]=await Promise.all([get(_pagedAll(()=>sb.from('volunteer_hours').select('id,customer_id,session_id,hours,worked_on,voided_at').is('voided_at',null).order('id'),'id')),
    get(_pagedAll(()=>sb.from('volunteer_shifts').select('id,customer_id,session_id,status,clock_in').order('id'),'id'))]);
  A.busy=false;A.err=!!(h.error||x.error);
  // A failed read may be tried again a minute on, or at once from its Retry: it was held for the full ten minutes
  // with nothing to press (bug hunt 2026-11-10).
  A.at=A.err?Date.now()-540000:Date.now();
  if(!A.err){A.hours=h.data||[];A.shifts=x.data||[];}
  if(S.view==='staff'&&S.staffTab==='analytics'&&S.anView==='volunteers')_n6wAnPaint();
}
function _n6wAnData(){
  // The Volunteers section's rows only once it has read every year's hours (hoursAll): it reads the last twelve
  // months, and the all-time totals, "came back" and each month's new volunteers changed with the order the tabs
  // were opened in (bug hunt 2026-11-10).
  const W=S.vm;
  if(W&&W.hoursAll&&Array.isArray(W.rows)&&Date.now()-(W.at||0)<600000)return{hours:(W.hours||[]).filter(h=>!h.voided_at),shifts:W.shifts||[]};
  const A=S._n6wAn;if(A&&A.hours)return{hours:A.hours,shifts:A.shifts||[]};
  return null;
}
function _n6wAnRetry(){const A=S._n6wAn;if(A){A.at=0;A.err=false;}_n6wAnPaint();}
function _n6wAnPaint(){
  const host=document.getElementById('an-vl-host');if(!host)return;
  const D=_n6wAnData();
  if(!D){const A=S._n6wAn;host.innerHTML=A&&A.err?_loadErr(esc(t('zwAnErr')),_on("_n6wAnRetry")):skeletonList();_n6wAnLoad();return;}
  // Its own read is read again once ten minutes old (bug hunt 2026-11-18, app45-3): once held it was never asked again.
  // _n6wAnLoad keeps to its ten minutes and paints again when the rows come.
  {const vw=S.vm;if(!(vw&&vw.hoursAll&&Array.isArray(vw.rows)&&Date.now()-(vw.at||0)<600000))_n6wAnLoad();}
  const ym=d=>String(d||'').slice(0,7),now=_ksaYmd(Date.now()),months=[];
  for(let i=11;i>=0;i--){const d=new Date(Date.UTC(+now.slice(0,4),+now.slice(5,7)-1-i,1));months.push(d.toISOString().slice(0,7));}
  const first=new Map(),days=new Map(),M=new Map(months.map(m=>[m,{h:0,who:new Set(),fresh:0}]));
  D.hours.forEach(h=>{const c=h.customer_id,d=String(h.worked_on||'');if(!d)return;if(!first.has(c)||d<first.get(c))first.set(c,d);(days.get(c)||days.set(c,new Set()).get(c)).add(h.session_id||d);const m=M.get(ym(d));if(m){m.h+=+h.hours||0;m.who.add(c);}});
  first.forEach(d=>{const m=M.get(ym(d));if(m)m.fresh++;});
  const people=days.size,back=[...days.values()].filter(x=>x.size>1).length;
  const came=D.shifts.filter(x=>x.clock_in||x.status==='done').length,ns=D.shifts.filter(x=>x.status==='no_show').length;
  const r1=v=>Math.round(v*10)/10,pct=(a,b)=>b?Math.round(a/b*100):0;
  const cur=M.get(ym(now)),tot=D.hours.reduce((a,h)=>a+(+h.hours||0),0),hmax=Math.max(1,...months.map(m=>M.get(m).h));
  const kpi=(v,l,sub)=>`<div class="analytics-kpi-card"><div class="analytics-kpi-value">${esc(String(v))}</div><div class="analytics-kpi-label">${esc(l)}</div>${sub?`<div class="an-c-muted">${esc(sub)}</div>`:''}</div>`;
  const mon=m=>{try{return _fmtD(new Date(m+'-15T12:00:00Z'),{month:'short',year:'2-digit',timeZone:'UTC'});}catch(_){return m;}};
  host.innerHTML=`<div class="analytics-section-title">${esc(t('zwAnTitle'))}</div>
    <div class="analytics-kpi-grid">${kpi(r1(tot),t('zwAnHours'))}${kpi(r1(cur?cur.h:0),t('zwAnHoursMonth'))}${kpi(people,t('zwAnPeople'),cur?t('zwAnActiveMonth').replace('{0}',String(cur.who.size)):'')}${kpi(pct(back,people)+'%',t('zwAnBack'),t('zwAnBackSub').replace('{0}',String(back)).replace('{1}',String(people)))}${kpi(pct(ns,ns+came)+'%',t('zwAnNoShow'),_tnk('zwAnNoShowSub',ns+came,1).replace('{0}',String(ns)).replace('{1}',String(ns+came)))}</div>
    <div class="chart-card"><div class="chart-card-title">${esc(t('zwAnByMonth'))}</div><div class="chart-card-sub">${esc(t('zwAnByMonthSub'))}</div>
    ${months.map(m=>{const x=M.get(m);return`<div class="analytics-bar-row an-vl-row"><div class="analytics-bar-label an-minw96">${esc(mon(m))}</div><div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':Math.round(x.h/hmax*100)+'%','--an-bg':'var(--green)'})}"></div></div><div class="analytics-bar-value">${esc(String(r1(x.h)))} · ${esc(t('zwAnActiveN').replace('{0}',String(x.who.size)))} · ${esc(t('zwAnNewN').replace('{0}',String(x.fresh)))}</div></div>`;}).join('')}</div>`;
  _cssvApply(host);
}
// ── Sports we have (Analytics, 2026-11-10) ───────────────────────────────────────────────────────────────────────
// The user: "add to reports as an option called sports we have and graphs and stats on it", then "add as much analytics
// options as you can for it". Every answer to the sport question (migration 20261110233000), read on its own (the
// answered rows' columns, kept ten minutes), against the accounts staff hold (S.customers) and their rides (getQueue):
// how many answered and compete, who is still to answer, accounts by group, by federation (each opens the names), sports
// per athlete, athletes by gender, age, nationality and bike type, athletes' riding against everyone else's, answers by
// week, and what riders wrote under Other with Add to the list (staff_sport_option_add: the sport joins the list and the
// accounts that wrote it move onto it). Filters: all accounts, Community members or the rest; everyone, men or women.
// Two CSVs: the answers, and the figures by federation.
async function _spAnLoad(force){
  const A=S._spAn||(S._spAn={at:0,busy:false,rows:null,err:false});
  if(!sb||A.busy||(!force&&Date.now()-A.at<600000))return;
  A.busy=true;
  // Paged (2026-11-11): one request stops at PostgREST's 1000 rows, and every account is asked the question.
  let r;try{[r]=await Promise.all([_pagedAll(()=>sb.from('customers').select('id,sport_competes,sport_federations,sport_other,sport_answered_at').not('sport_competes','is',null).order('id')),_spOptsLoad(true)]);}catch(e){r={error:e};}
  A.busy=false;A.err=!!(r&&r.error);if(!A.err)A.rows=r.data||[];
  // A failed read may be tried again a minute on, or at once from its Retry, as the Volunteers view (bug hunt 2026-11-11,
  // app41-3): it was held ten minutes with nothing to press.
  A.at=A.err?Date.now()-540000:Date.now();
  if(S.view==='staff'&&S.staffTab==='analytics'&&S.anView==='sports')_spAnPaint();
}
function _spAnRetry(){const A=S._spAn;if(A){A.at=0;A.err=false;}_spAnPaint();}
function _spAnF(){return S.spAnF||(S.spAnF={scope:'all',gender:'all',open:''});}
function _spAnSet(k,v){const F=_spAnF();F[k]=F[k]===v&&k==='open'?'':v;_spAnPaint();}
function _spAnRefresh(){_spAnLoad(true);_spAnPaint();}
// The group a code belongs to: the user's ten, then the added sports, then Other.
function _spGroupOf(k){const i=SPORT_GROUPS.findIndex(g=>g[2].some(f=>f[0]===k));return i>=0?i:k==='other'?SPORT_GROUPS.length+1:SPORT_GROUPS.length;}
function _spGroupName(i){const g=SPORT_GROUPS[i],ar=S.lang==='ar';return g?(ar?g[1]:g[0]):i===SPORT_GROUPS.length?t('spMore'):t('spOther');}
function _spAgeBand(dob,today){
  const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob||''));if(!m)return'';
  let a=+today.slice(0,4)-+m[1];if(today.slice(5)<m[2]+'-'+m[3])a--;
  return a<0||a>110?'':a<18?'u18':a<25?'18':a<35?'25':a<45?'35':a<55?'45':'55';
}
const SP_AGES=[['u18','spAnAgeU18'],['18','18–24'],['25','25–34'],['35','35–44'],['45','45–54'],['55','spAnAge55']];
function _spAnData(){
  const A=S._spAn;if(!A||!A.rows)return null;
  const F=_spAnF(),custs=_custLiveRows(S.customers),byId=new Map(custs.map(c=>[c.id,c]));
  const mem=id=>_hasTagNow(id,'tag_saturday');
  const inScope=c=>(F.scope==='all'||(F.scope==='comm')===mem(c.id))&&(F.gender==='all'||c.gender===F.gender);
  const pop=custs.filter(inScope),popIds=new Set(pop.map(c=>c.id));
  const ans=A.rows.filter(r=>popIds.has(r.id)),yes=ans.filter(r=>r.sport_competes===true),noIds=new Set(ans.filter(r=>r.sport_competes!==true).map(r=>r.id));
  const members=custs.filter(c=>mem(c.id)),memAns=new Set(A.rows.filter(r=>byId.has(r.id)&&mem(r.id)).map(r=>r.id));
  const byCode=new Map(),others=new Map(),byGroup=new Map(),per=[0,0,0,0];
  yes.forEach(r=>{
    const ks=r.sport_federations||[],gs=new Set();
    ks.forEach(k=>{(byCode.get(k)||byCode.set(k,[]).get(k)).push(r.id);gs.add(_spGroupOf(k));});
    gs.forEach(g=>byGroup.set(g,(byGroup.get(g)||0)+1));
    per[Math.min(4,Math.max(1,ks.length))-1]++;
    if(r.sport_other){const x=String(r.sport_other).replace(/\s+/g,' ').trim(),key=x.toLowerCase();let o=others.get(key);if(!o)others.set(key,o={text:x,ids:[]});o.ids.push(r.id);}
  });
  const today=_ksaYmd(Date.now()),athletes=yes.map(r=>byId.get(r.id)).filter(Boolean);
  const count=(list,f)=>{const m=new Map();list.forEach(c=>{const k=f(c);m.set(k,(m.get(k)||0)+1);});return m;};
  // Rides (_isRide) per account, and who rode in the last 90 days
  const rides=new Map(),last=new Map(),cut=_ksaYmd(Date.now()-90*864e5);
  getQueue().forEach(e=>{if(!e.customerId||!_isRide(e))return;rides.set(e.customerId,(rides.get(e.customerId)||0)+1);const d=String(e.sessionDate||e.sessionId||'').slice(0,10);if(d>(last.get(e.customerId)||''))last.set(e.customerId,d);});
  const ride=ids=>{const n=ids.length,rd=ids.reduce((a,id)=>a+(rides.get(id)||0),0),act=ids.filter(id=>(last.get(id)||'')>=cut).length;return{n,rd,per:n?Math.round(rd/n*10)/10:0,act:n?Math.round(act/n*100):0};};
  const yesIds=yes.map(r=>r.id),ansIds=new Set(ans.map(r=>r.id)),notIds=pop.filter(c=>!ansIds.has(c.id)).map(c=>c.id);
  // Answers by week: the last twelve weeks, Sunday to Saturday (KSA)
  const weeks=[];const d0=new Date(today+'T12:00:00Z');d0.setUTCDate(d0.getUTCDate()-d0.getUTCDay());
  for(let i=11;i>=0;i--){const d=new Date(d0);d.setUTCDate(d.getUTCDate()-7*i);weeks.push({from:d.toISOString().slice(0,10),n:0,yes:0});}
  ans.forEach(r=>{if(!r.sport_answered_at)return;const d=_ksaYmd(r.sport_answered_at);for(let i=weeks.length-1;i>=0;i--){if(d>=weeks[i].from){weeks[i].n++;if(r.sport_competes===true)weeks[i].yes++;break;}}});
  return{F,pop:pop.length,answered:ans.length,yes:yes.length,no:noIds.size,not:pop.length-ans.length,members:members.length,membersLeft:members.length-memAns.size,
    byCode,byGroup,others,per,byId,
    gender:count(athletes,c=>c.gender==='male'||c.gender==='female'?c.gender:''),
    genderAns:count(ans.map(r=>byId.get(r.id)).filter(Boolean),c=>c.gender==='male'||c.gender==='female'?c.gender:''),
    genderYes:count(athletes,c=>c.gender==='male'||c.gender==='female'?c.gender:''),
    age:count(athletes,c=>_spAgeBand(c.birth_date,today)),nat:count(athletes,c=>c.nationality||''),bike:count(athletes,c=>c.type_preference&&c.type_preference!=='Any'?c.type_preference:''),
    ride:{yes:ride(yesIds),no:ride([...noIds]),not:ride(notIds)},weeks,rows:ans};
}
function _spAnBars(rows,max,opts){
  const o=opts||{},m=Math.max(1,max||Math.max(0,...rows.map(r=>r.n)));
  return rows.map(r=>`<div class="analytics-bar-row sp-an-row"><div class="analytics-bar-label sp-an-lbl">${r.l}</div><div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':Math.round(r.n/m*100)+'%','--an-bg':r.c||'var(--green)'})}"></div></div><div class="analytics-bar-value">${esc(String(r.n))}${o.of?` · ${o.of?Math.round(r.n/o.of*100):0}%`:''}${r.x?` · ${r.x}`:''}</div></div>`).join('');
}
function _spAnCard(title,sub,body){return`<div class="chart-card sp-an-card"><div class="chart-card-title">${esc(title)}</div>${sub?`<div class="chart-card-sub">${esc(sub)}</div>`:''}${body}</div>`;}
function _spAnNames(ids,byId){
  const list=ids.map(id=>byId.get(id)).filter(Boolean).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),undefined,{numeric:true}));
  return`<ul class="sp-an-names">${list.map(c=>`<li><button type="button" class="sp-an-nm" data-on-click="${_on("openAccountHistory",c.id)}">${esc(c.name||c.id)}</button>${_hasTagNow(c.id,'tag_saturday')?` <span class="sp-an-tag">${esc(t('commTitle'))}</span>`:''}</li>`).join('')}</ul>`;
}
function _spAnPaint(){
  const host=document.getElementById('an-sp-host');if(!host)return;
  const D=_spAnData(),canAdd=_deskTabOk('community')&&_editOk('community'); // staff_sport_option_add asks the People edit right
  if(!D){const A=S._spAn;host.innerHTML=A&&A.err?_loadErr(esc(t('spAnErr')),_on("_spAnRetry")):skeletonList();_spAnLoad();return;}
  _spAnLoad(); // read again after ten minutes
  const F=D.F,pct=(a,b)=>b?Math.round(a/b*100):0,n=v=>esc(String(v));
  const kpi=(v,l,sub)=>`<div class="analytics-kpi-card"><div class="analytics-kpi-value">${esc(String(v))}</div><div class="analytics-kpi-label">${esc(l)}</div>${sub?`<div class="an-c-muted">${esc(sub)}</div>`:''}</div>`;
  const pill=(k,v,l)=>`<button type="button" class="filter-pill${F[k]===v?' active':''}" aria-pressed="${F[k]===v?'true':'false'}" data-on-click="${_on("_spAnSet",k,v)}">${esc(l)}</button>`;
  const codes=[...D.byCode.keys()].sort((a,b)=>D.byCode.get(b).length-D.byCode.get(a).length||_spName(a).localeCompare(_spName(b)));
  const multi=D.per[1]+D.per[2]+D.per[3];
  const gl=g=>g==='male'?t('genderMale'):g==='female'?t('genderFemale'):t('acrGenderUnset');
  const top=(m,lab,k)=>[...m.entries()].filter(([x])=>x).sort((a,b)=>b[1]-a[1]).slice(0,k||10).map(([x,c])=>({l:esc(lab(x)),n:c}));
  const unk=m=>m.get('')||0;
  const groups=[...D.byGroup.entries()].sort((a,b)=>b[1]-a[1]).map(([g,c])=>({l:esc(_spGroupName(g)),n:c}));
  const others=[...D.others.values()].sort((a,b)=>b.ids.length-a.ids.length||a.text.localeCompare(b.text));
  const rd=D.ride,rrow=(l,x)=>`<tr><td>${esc(l)}</td><td>${n(x.n)}</td><td>${n(x.rd)}</td><td>${n(x.per)}</td><td>${n(x.act)}%</td></tr>`;
  const wmax=Math.max(1,...D.weeks.map(w=>w.n)),wk=w=>{try{return _fmtD(new Date(w.from+'T12:00:00Z'),{day:'numeric',month:'short',timeZone:'UTC'});}catch(_){return w.from;}};
  host.innerHTML=`<div class="analytics-section-title sp-an-head"><span>${esc(t('anNavSports'))}</span><span class="sp-an-btns">
      <button type="button" class="btn-secondary an-btn-sm" data-on-click="${_on("_spAnRefresh")}">${_artIcon('cycle',12)} ${esc(t('spAnRefresh'))}</button>
      <button type="button" class="btn-secondary an-btn-sm" data-on-click="${_on("_spAnCsv","answers")}">${_artIcon('download',12)} ${esc(t('spAnCsvAnswers'))}</button>
      <button type="button" class="btn-secondary an-btn-sm" data-on-click="${_on("_spAnCsv","feds")}">${_artIcon('download',12)} ${esc(t('spAnCsvFeds'))}</button></span></div>
    <div class="sp-an-filters"><div class="sp-an-fg" role="group" aria-label="${esc(t('spAnWho'))}">${pill('scope','all',t('spAnScopeAll'))}${pill('scope','comm',t('spAnScopeComm'))}${pill('scope','non',t('spAnScopeNon'))}</div>
      <div class="sp-an-fg" role="group" aria-label="${esc(t('genderLabel'))}">${pill('gender','all',t('spAnEveryone'))}${pill('gender','male',t('genderMale'))}${pill('gender','female',t('genderFemale'))}</div></div>
    <div class="analytics-kpi-grid">${kpi(D.answered,t('spAnAnswered'),_tnk('spAnOfAccounts',D.pop,1).replace('{0}',pct(D.answered,D.pop)+'%').replace('{1}',String(D.pop)))}${kpi(D.yes,t('spAnCompete'),t('spAnOfAnswered').replace('{0}',pct(D.yes,D.answered)+'%'))}${kpi(D.no,t('spAnNoCompete'),t('spAnOfAnswered').replace('{0}',pct(D.no,D.answered)+'%'))}${kpi(D.not,t('spAnNotYet'))}${kpi(D.membersLeft,t('spAnMembersLeft'),_tnk('spAnOfMembers',D.members).replace('{0}',String(D.members)))}${kpi(codes.length,t('spAnInUse'))}${kpi(multi,t('spAnMulti'),t('spAnOfAthletes').replace('{0}',pct(multi,D.yes)+'%'))}${kpi(others.reduce((a,o)=>a+o.ids.length,0),t('spAnWritten'),t('spAnDifferent').replace('{0}',String(others.length)))}</div>
    ${!D.answered?_emptyState(esc(t('spAnNone'))):`
    <div class="sp-an-grid">
    ${_spAnCard(t('spAnSplit'),'',_spAnBars([{l:esc(t('waYes')),n:D.yes},{l:esc(t('waNo')),n:D.no,c:'var(--ink-4)'},{l:esc(t('spAnNotAnswered')),n:D.not,c:'var(--line-2)'}],D.pop,{of:D.pop}))}
    ${_spAnCard(t('spAnByGroup'),t('spAnByGroupSub'),_spAnBars(groups,D.yes,{of:D.yes}))}
    ${_spAnCard(t('spAnPer'),t('spAnPerSub'),_spAnBars([1,2,3,4].map((k,i)=>({l:esc(k===4?'4+':String(k)),n:D.per[i]})),D.yes,{of:D.yes}))}
    ${_spAnCard(t('spAnGender'),t('spAnGenderSub'),_spAnBars(['male','female',''].map(g=>({l:esc(gl(g)),n:D.gender.get(g)||0,x:esc(t('spAnRateYes').replace('{0}',pct(D.genderYes.get(g)||0,D.genderAns.get(g)||0)+'%'))})).filter(r=>r.n>0),D.yes,{of:D.yes}))}
    ${_spAnCard(t('spAnAge'),unk(D.age)?t('spAnUnknownN').replace('{0}',String(unk(D.age))):'',_spAnBars(SP_AGES.map(([k,l])=>({l:esc(/^\d/.test(l)?l:t(l)),n:D.age.get(k)||0})),D.yes,{of:D.yes}))}
    ${_spAnCard(t('spAnNat'),unk(D.nat)?t('spAnUnknownN').replace('{0}',String(unk(D.nat))):'',_spAnBars(top(D.nat,nationalityLabel),D.yes,{of:D.yes}))}
    ${_spAnCard(t('spAnBike'),unk(D.bike)?t('spAnUnknownN').replace('{0}',String(unk(D.bike))):'',_spAnBars(top(D.bike,typeLabel),D.yes,{of:D.yes}))}
    ${_spAnCard(t('spAnWeeks'),t('spAnWeeksSub'),D.weeks.map(w=>`<div class="analytics-bar-row sp-an-row"><div class="analytics-bar-label sp-an-lbl">${esc(wk(w))}</div><div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':Math.round(w.n/wmax*100)+'%','--an-bg':'var(--green)'})}"></div></div><div class="analytics-bar-value">${n(w.n)}${w.n?` · ${esc(t('waYes'))} ${n(w.yes)}`:''}</div></div>`).join(''))}
    </div>
    ${_spAnCard(t('spAnRiding'),t('spAnRidingSub'),`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="an-scroll-x"><table class="t-cards analytics-trend-table an-w100 sp-an-tbl" data-nosort><thead><tr><th>${esc(t('spAnWhoCol'))}</th><th>${esc(t('spAnAccounts'))}</th><th>${esc(t('spAnRides'))}</th><th>${esc(t('spAnRidesPer'))}</th><th>${esc(t('spAnActive90'))}</th></tr></thead>
      <tbody>${rrow(t('spAnCompete'),rd.yes)}${rrow(t('spAnNoCompete'),rd.no)}${rrow(t('spAnNotAnswered'),rd.not)}</tbody></table></div>`)}
    ${_spAnCard(t('spAnByFed'),t('spAnByFedSub'),codes.length?codes.map(k=>{const ids=D.byCode.get(k),on=F.open===k,mm=ids.filter(id=>_hasTagNow(id,'tag_saturday')).length;
      return`<div class="sp-an-fed${on?' on':''}"><button type="button" class="sp-an-fed-btn" aria-expanded="${on?'true':'false'}" data-on-click="${_on("_spAnSet","open",k)}"><span class="analytics-bar-label sp-an-lbl">${esc(_spName(k))}${k==="other"?"":`<span class="sp-an-grp">${esc(_spGroupName(_spGroupOf(k)))}</span>`}</span><span class="analytics-bar-track"><span class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':Math.round(ids.length/Math.max(1,D.byCode.get(codes[0]).length)*100)+'%','--an-bg':'var(--green)'})}"></span></span><span class="analytics-bar-value">${n(ids.length)} · ${pct(ids.length,D.yes)}%${F.scope==='all'?` · ${esc(_tnk('spAnMembersN',mm).replace('{0}',String(mm)))}`:''}</span></button>${on?_spAnNames(ids,D.byId):''}</div>`;}).join(''):_emptyState(esc(t('spAnNoAthletes'))))}
    ${_spAnCard(t('spAnOthers'),t('spAnOthersSub'),others.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="an-scroll-x"><table class="t-cards analytics-trend-table an-w100 sp-an-tbl" data-nosort><thead><tr><th>${esc(t('spOtherLabel'))}</th><th>${esc(t('spAnAccounts'))}</th><th></th></tr></thead><tbody>${others.map(o=>`<tr><td><bdi>${esc(o.text)}</bdi></td><td>${n(o.ids.length)}</td><td>${canAdd?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_spAnAddDlg",o.text)}">${esc(t('spAnAdd'))}</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:_emptyState(esc(t('spAnNoOthers'))))}`}`;
  _cssvApply(host);
}
// The answers as a CSV (one row an account in the filters' view), or the figures by federation.
async function _spAnCsv(kind){
  let D=_spAnData();if(!D)return;
  // Names, phones, emails and birth dates of every answering account: the export right and the operator's PIN, as the
  // Accounts export (bug hunt 2026-11-11, app41-1). The figures by federation hold no one's details.
  if(kind!=='feds'){
    if(!_can('export')){toast(t('capNoExport'),'error');return;}
    if(!await _pinApprove(t('anNavSports')))return;
    D=_spAnData();if(!D)return;
  }
  const yes=t('waYes'),no=t('waNo');
  if(kind==='feds'){
    const rows=[[t('spAnFedCol'),t('spAnGroupCol'),t('spAnAccounts'),t('spAnShareCol'),t('commTitle')]];
    [...D.byCode.entries()].sort((a,b)=>b[1].length-a[1].length).forEach(([k,ids])=>rows.push([_spName(k),_spGroupName(_spGroupOf(k)),ids.length,D.yes?Math.round(ids.length/D.yes*100)+'%':'0%',ids.filter(id=>_hasTagNow(id,'tag_saturday')).length]));
    _downloadCsv('sports-by-federation-'+todayStr()+'.csv',rows,t('anNavSports'));return;
  }
  const rows=[[t('nameLabel'),t('phoneNum'),t('emailAddr'),t('commTitle'),t('genderLabel'),t('birthDateLabel'),t('nationalityLabel'),t('spAsk'),t('spAnFedCol'),t('spOtherLabel'),t('spAnWhen')]];
  D.rows.forEach(r=>{const c=D.byId.get(r.id);if(!c)return;
    rows.push([c.name||'',c.phone||'',c.email||'',_hasTagNow(c.id,'tag_saturday')?yes:no,c.gender==='male'?t('genderMale'):c.gender==='female'?t('genderFemale'):'',c.birth_date||'',c.nationality?nationalityLabel(c.nationality):'',
      r.sport_competes?yes:no,(r.sport_federations||[]).filter(k=>k!=='other').map(k=>_spName(k)).join('; '),r.sport_other||'',r.sport_answered_at?_ksaYmd(r.sport_answered_at):'']);});
  _downloadCsv('sport-answers-'+todayStr()+'.csv',rows,t('anNavSports'));
}
// Add what riders wrote under Other to the list: its English name (as they wrote it, to correct) and Arabic name.
function _on__spAnDlg(event,el){if(event.target===el)closeConfirm();}
function _spAnAddDlg(text){
  const host=document.getElementById('confirm-modal');if(!host)return;
  S._spAnAdd={from:text,busy:false};
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__spAnDlg",_EV,_EL)}">
    <div class="modal-box sp-an-dlg" role="dialog" aria-modal="true" aria-labelledby="sp-an-dlg-t">
      <div class="ca-msg-head"><div class="modal-title" id="sp-an-dlg-t">${esc(t('spAnAdd'))}</div><button type="button" class="ca-x x-close" data-on-click="${_on("closeConfirm")}" aria-label="${t('closeBtn')}">&times;</button></div>
      <div class="ca-msg-sub">${esc(t('spAnAddSub').replace('{0}',text))}</div>
      <div class="form-group"><label for="sp-an-en">${esc(t('spAnNameEn'))}</label><input type="text" id="sp-an-en" maxlength="80" value="${esc(text)}"></div>
      <div class="form-group"><label for="sp-an-ar">${esc(t('spAnNameAr'))}</label><input type="text" id="sp-an-ar" maxlength="80" dir="rtl"></div>
      <div id="sp-an-dlg-err" class="ws-err" role="alert"></div>
      <div class="ws-dlg-actions"><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary" id="sp-an-dlg-go" data-on-click="${_on("_spAnAddGo")}">${esc(t('spAnAdd'))}</button></div>
    </div></div>`;
  setTimeout(()=>_focFirst('sp-an-en'),30);
}
async function _spAnAddGo(){
  const D=S._spAnAdd;if(!D||D.busy)return;
  const v=id=>String((document.getElementById(id)||{}).value||'').replace(/\s+/g,' ').trim(),en=v('sp-an-en'),ar=v('sp-an-ar');
  const say=k=>{const e=document.getElementById('sp-an-dlg-err');if(e)e.textContent=t(k);};
  if(en.length<2||en.length>80||/[<>"`{}\\]/.test(en)){say('spAnNameErr');return;}
  if(ar&&(ar.length<2||ar.length>80||/[<>"`{}\\]/.test(ar))){say('spAnNameErr');return;}
  D.busy=true;const b=document.getElementById('sp-an-dlg-go');if(b)b.disabled=true;
  try{
    const r=await sb.rpc('staff_sport_option_add',{p_name_en:en,p_name_ar:ar||null,p_from:D.from});
    if(r.error||typeof r.data!=='string')throw(r.error||new Error('denied'));
    try{logAction(_lgw(()=>t('spAnLogAdded').replace('{0}',en)));}catch(_){}
    S._spAnAdd=null;closeConfirm();toast(t('spAnAdded'));
    _spAnLoad(true); // the list too
  }catch(e){D.busy=false;if(b)b.disabled=false;const m=document.getElementById('sp-an-dlg-err');
    if(_rpcAbsent(e))say('dbPending');else if(_errKind(e)==='perm'){if(m)m.textContent=_rpcSay(e);}else say('errConnection');} // a refusal is not the network
}
// The riders' leaderboard and the community statistics (Community's until 2026-10-07): drawn fresh into their
// hosts each time, outside the kept markup, as their own controls (scope, window, search) change them.
function _anBoardPaint(){
  const v=S.anView,h=document.getElementById(v==='leaderboard'?'an-lb-host':v==='community'?'an-cs-host':'');if(!h)return;
  const b=_commBoard();h.innerHTML=v==='leaderboard'?b.leaderboardView:b.statsView;
  _cssvApply(h);
  if(S._lbSearchFocused){const si=document.getElementById('lb-search');if(si){si.focus();const x=si.value;si.value='';si.value=x;}}
}
// The distance leaderboards' staff section (distance-board.js): the boards with full names, the claims to approve, the
// distances staff enter. Filled into #an-dist-host after every paint of the Leaderboard view.
function _dbdStaffMount(){
  if(!document.getElementById('an-dist-host'))return;
  _dbdLoad(()=>{const h=document.getElementById('an-dist-host');if(h)window._dbdStaff(h,_dbdStaffDeps());});
}
