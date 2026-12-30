function _bfDay(s){return String(s.session_date||s.id||'').slice(0,10);}
function _bfRepOn(){const s=S.sfSession&&S.sfSession!=='all'&&_sessDisp(S.sfSession);return !!s&&_rideKind(s)==='saturday';}
function _bfScoreCls(v){return v>=9?'rp-green':v>=6?'rp-amber':'rp-red';}
function printBreakfastReport(){
  const sess=S.sfSession&&_sessDisp(S.sfSession);if(!sess||_rideKind(sess)!=='saturday')return;
  const ds=_bfDay(sess);
  if(!S.dataLoaded||ds<_qWindowCut()){toast(t('vndRgNotHere'),'warning');return;}
  // The ride picked on the roster alone (the owner, 2026-10-06: "let the breakfast report make me choose the session
  // not the date"); it used to take every Saturday ride that day.
  const day=[sess];
  const ids=new Set(day.map(s=>s.id)),keys=_bfKeys(),sc=v=>{const n=Number(v);return n>=1&&n<=10&&Math.round(n)===n?n:null;};
  const rated=[];let skipped=0;
  getQueue().forEach(e=>{
    const d=e.ratingDetail;if(!ids.has(e.sessionId)||e.status!=='done'||!d||d.form!=='social'||!d.s)return;
    if(d.skip_bf){skipped++;return;}
    if(sc(d.s.breakfast)==null)return;
    rated.push({s:Object.fromEntries(keys.map(k=>[k,sc(d.s[k])])),why:Object.fromEntries(keys.map(k=>[k,String(d.why&&d.why[k]||'').trim()]))});
  });
  // A part asked only after a low breakfast (2026-11-18) has no average here: only its lowest, highest and count (_rgAvgOk).
  const stat=k=>{const v=rated.map(r=>r.s[k]).filter(x=>x!=null);return v.length?{n:v.length,avg:_rgAvgOk(rated.map(r=>r.s),k)?v.reduce((a,x)=>a+x,0)/v.length:null,lo:Math.min(...v),hi:Math.max(...v)}:null;};
  const cell=v=>v==null?'<td class="rp-tc rp-grey">&mdash;</td>':`<td class="rp-tc rp-b8 ${_bfScoreCls(v)}"><bdi>${v}</bdi></td>`;
  const all=rated.slice().sort((a,b)=>keys.reduce((r,k)=>r||((b.s[k]||0)-(a.s[k]||0)),0));
  const why=rated.flatMap(r=>keys.filter(k=>r.why[k]).map(k=>({k,v:r.s[k],text:r.why[k]})))
    .sort((a,b)=>keys.indexOf(a.k)-keys.indexOf(b.k)||(a.v||0)-(b.v||0)||a.text.localeCompare(b.text));
  const bfAvg=stat('breakfast');
  const body=`
    <div class="totals">
      <div class="total-item"><span class="total-num">${rated.length}</span><span class="total-lbl">${t('bfRepRatings')}</span></div>
      <div class="total-item dark"><span class="total-num">${bfAvg?`<bdi>${bfAvg.avg.toFixed(1)}${t('anOutOf10')}</bdi>`:'&mdash;'}</span><span class="total-lbl">${t('bfRepAvg')}</span></div>
      <div class="total-item"><span class="total-num">${skipped}</span><span class="total-lbl">${t('bfRepSkipped')}</span></div>
    </div>
    ${rated.length?`
    <h2>${t('bfRepPerQ')}</h2>
    <table>
      <thead><tr><th>${t('bfRepColQ')}</th><th class="rp-tc">${t('bfRepColAvg')}</th><th class="rp-tc">${t('bfRepColLow')}</th><th class="rp-tc">${t('bfRepColHigh')}</th><th class="rp-tc">${t('bfRepRatings')}</th></tr></thead>
      <tbody>${keys.map(k=>{const st=stat(k);return`<tr><td class="${k==='breakfast'?'rp-b7':'rp-bf-sub'}">${esc(_rgLabel(k))}</td>${st?`${st.avg==null?'<td class="rp-tc rp-grey">&mdash;</td>':`<td class="rp-tc rp-b8 ${_bfScoreCls(st.avg)}"><bdi>${st.avg.toFixed(1)}</bdi></td>`}${cell(st.lo)}${cell(st.hi)}<td class="rp-tc">${st.n}</td>`:'<td class="rp-tc rp-grey">&mdash;</td><td></td><td></td><td class="rp-tc">0</td>'}</tr>`;}).join('')}</tbody>
    </table>
    <h2>${t('bfRepAll')}<span class="rp-h2n">${rated.length}</span></h2>
    <table>
      <thead><tr><th class="rp-seq">#</th>${keys.map(k=>`<th class="rp-tc">${esc(_rgLabel(k))}</th>`).join('')}</tr></thead>
      <tbody>${all.map((r,i)=>`<tr><td class="rp-seq">${i+1}</td>${keys.map(k=>cell(r.s[k])).join('')}</tr>`).join('')}</tbody>
    </table>
    <h2>${t('bfRepWhy')}<span class="rp-h2n">${why.length}</span></h2>
    ${why.length?why.map(c=>`<div class="rp-said"><span class="rp-said-k">${esc(_rgLabel(c.k))}</span><span class="rp-said-v ${c.v==null?'rp-grey':_bfScoreCls(c.v)}"><bdi>${c.v==null?'&mdash;':c.v+t('anOutOf10')}</bdi></span><span class="rp-said-t" dir="auto">${esc(c.text)}</span></div>`).join('')
      :`<div class="rp-none">${t('bfRepNoWhy')}</div>`}`
    :`<div class="rp-none">${t('vndRgNone')}</div>`}`;
  const venues=[...new Set(day.map(_bfName).filter(Boolean))].join(', '); // in the reader's language, as every other report names it (2026-10-07)
  const html=_reportShell({rid:'bfo',
    kind:t('bfRepKind'),
    title:esc(_evName(sess)),
    subtitle:`${dayLabel(sess.day)} &middot; ${shortDate(ds)}${venues?` &middot; ${esc(t('bfRepVenue').replace('{0}',venues))}`:''}`,
    refNo:'MM-BFR-'+ds.slice(2).replace(/-/g,''),
    note:t('bfRepNote'),
    body});
  logAction(_lgw(()=>t('bfRepLog').replace('{0}',shortDate(ds))));
  _openReport(html,1000,760);
}

// The T-shirt report (the user, 2026-12-22: "create a report on the same ride for t shirts given and their sizes and a
// list of people who didnt receive yet but were checked in"): on a ride that asks the size (ask_shirt), read fresh from
// staff_shirt_sizes. Per size: riders booked, given (marked collected), not given yet; then who was given which size,
// and the riders checked in (active or done) with no T-shirt collected.
function _tszRepOn(){const s=S.sfSession&&S.sfSession!=='all'&&_sessDisp(S.sfSession);return !!s&&_tszAsk(s);}
async function printShirtReport(){
  const sess=S.sfSession&&S.sfSession!=='all'&&_sessDisp(S.sfSession);if(!sess||!_tszAsk(sess))return;
  const ds=String(sess.session_date||sess.id||'').slice(0,10);
  let data;try{const r=await sb.rpc('staff_shirt_sizes',{p_session:sess.id});if(r.error)throw r.error;data=Array.isArray(r.data)?r.data:[];}
  catch(err){toast(_errMessage(err),'error');return;}
  const by=new Map(data.map(r=>[String(r.c),TSZ.includes(r.s)?r.s:''])),got=new Set(data.filter(r=>r.g===true).map(r=>String(r.c)));
  const c=S._tszS&&S._tszS[sess.id];if(c){c.by=by;c.got=got;c.at=Date.now();}
  const seen=new Set(),L=[];
  getQueue().filter(e=>e.sessionId===sess.id&&e.customerId&&!['cancelled','removed'].includes(e.status))
    .sort((a,b)=>(a.queueNum||0)-(b.queueNum||0)).forEach((e,_i,all)=>{const k=String(e.customerId);if(seen.has(k)||!by.has(k))return;seen.add(k);
      // checked in on any of the account's bookings here, as the server counts the T-shirt given (that booking's number and time shown)
      const inn=o=>o.status==='active'||o.status==='done',c1=inn(e)?e:all.find(o=>String(o.customerId)===k&&inn(o));
      L.push({e:c1||e,v:by.get(k),g:got.has(k),ci:!!c1});});
  const given=L.filter(x=>x.g),miss=L.filter(x=>x.ci&&!x.g),ci=L.filter(x=>x.ci);
  const sz=v=>v?`<bdi dir="ltr">${esc(v)}</bdi>`:`<span class="rp-grey">${esc(t('tszNone'))}</span>`;
  const no=e=>e.queueNum?`<bdi>#${esc(String(e.queueNum))}</bdi>`:'';
  const sizes=[...TSZ,''].filter(v=>v||L.some(x=>!x.v));
  const list=(rows,ciCol)=>`<table><thead><tr><th class="rp-seq">#</th><th>${t('tszRepColNo')}</th><th>${t('tszRepColName')}</th><th class="rp-tc">${t('tszRepColSize')}</th>${ciCol?`<th class="rp-tc">${t('tszRepColCi')}</th>`:''}</tr></thead>
      <tbody>${rows.map((x,i)=>`<tr><td class="rp-seq">${i+1}</td><td>${no(x.e)}</td><td dir="auto">${esc(x.e.name||'—')}</td><td class="rp-tc rp-b7">${sz(x.v)}</td>${ciCol?`<td class="rp-tc"><bdi>${x.e.checkedInAt?esc(_ksaHm(x.e.checkedInAt)):'&mdash;'}</bdi></td>`:''}</tr>`).join('')}</tbody></table>`;
  const body=`
    <div class="totals">
      <div class="total-item dark"><span class="total-num">${given.length}</span><span class="total-lbl">${t('tszRepGiven')}</span></div>
      <div class="total-item"><span class="total-num">${ci.length}</span><span class="total-lbl">${t('tszRepCi')}</span></div>
      <div class="total-item"><span class="total-num">${miss.length}</span><span class="total-lbl">${t('tszRepCiNot')}</span></div>
      <div class="total-item"><span class="total-num">${L.length}</span><span class="total-lbl">${t('tszRepBooked')}</span></div>
    </div>
    <h2>${t('tszRepBySize')}</h2>
    <table>
      <thead><tr><th>${t('tszRepColSize')}</th><th class="rp-tc">${t('tszRepBooked')}</th><th class="rp-tc">${t('tszRepGiven')}</th><th class="rp-tc">${t('tszRepLeft')}</th></tr></thead>
      <tbody>${sizes.map(v=>{const a=L.filter(x=>x.v===v),g=a.filter(x=>x.g).length;return`<tr><td class="rp-b7">${sz(v)}</td><td class="rp-tc">${a.length}</td><td class="rp-tc rp-b8">${g}</td><td class="rp-tc">${a.length-g}</td></tr>`;}).join('')}
        <tr><td class="rp-b8">${t('tszRepTotal')}</td><td class="rp-tc rp-b8">${L.length}</td><td class="rp-tc rp-b8">${given.length}</td><td class="rp-tc rp-b8">${L.length-given.length}</td></tr></tbody>
    </table>
    <h2>${t('tszRepCiNot')}<span class="rp-h2n">${miss.length}</span></h2>
    ${miss.length?list(miss,true):`<div class="rp-none">${t('tszRepAllGot')}</div>`}
    <h2>${t('tszRepGivenList')}<span class="rp-h2n">${given.length}</span></h2>
    ${given.length?list(given,false):`<div class="rp-none">${t('tszRepNoneGiven')}</div>`}`;
  const html=_reportShell({rid:'tsz',kind:t('tszRepKind'),title:esc(_evName(sess)),
    subtitle:`${dayLabel(sess.day)} &middot; ${shortDate(ds)}`,refNo:'MM-TSZ-'+ds.slice(2).replace(/-/g,''),note:t('tszRepNote'),body});
  logAction(_lgw(()=>t('tszRepLog').replace('{0}',shortDate(ds))));
  _openReport(html,1000,760);
}
