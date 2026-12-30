// ── An incident in three taps, with the place on the circuit (31 December 2026; migration 20261231170200) ──
// Record incident opens four large buttons beside the drawn circuit: what happened, where, and it is recorded (staff_incident_save),
// with who and when from the database. A session that is not on the circuit has no map and is recorded by the first tap. The rest
// (the exact kind, how serious, who, when, a note, a photo) is written under Add details, then or later, by the one who recorded it
// or an admin, until it is closed; a wrong button or place is put right by tapping the right one. The place is two shares (0 to 1)
// of the drawing, always on the track. History > Incidents puts the listed incidents on the same map, and Follow up shows its
// place. A database without the two columns keeps the form of before (_incSheet).
const INCQ_K=['fall','injury','bike_damage','other'];
const INCQ_IC={fall:'warn',injury:'heart',bike_damage:'bike',other:'more'};
// The place is a share of the circuit drawing the riders see (JCC_TRACK, 40 by 158); the box around it leaves room for a thumb.
function _incPts(){return S._incPt||(S._incPt=(n=>{const p=[];for(let i=0;i<n.length;i+=2)p.push([n[i],n[i+1]]);p.push(p[0]);return p;})((JCC_TRACK.match(/[\d.]+/g)||[]).map(Number)));}
// The track's nearest point to (x,y) in the drawing's units, with how far round the lap it is (0 to 1).
function _incSnap(x,y){
  const P=_incPts();let L=0,b=null;const seg=[];
  for(let i=1;i<P.length;i++){const[a,c]=[P[i-1],P[i]],dx=c[0]-a[0],dy=c[1]-a[1],l=Math.hypot(dx,dy)||1e-6,k=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(l*l))),px=a[0]+dx*k,py=a[1]+dy*k,d=Math.hypot(px-x,py-y);if(!b||d<b.d)b={d,x:px,y:py,at:L+l*k};L+=l;seg.push(l);}
  return{x:b.x,y:b.y,k:b.at/L,L};
}
function _incAlong(k){const P=_incPts();let n=((k%1)+1)%1*_incSnap(0,0).L;for(let i=1;i<P.length;i++){const l=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);if(n<=l)return[P[i-1][0]+(P[i][0]-P[i-1][0])*n/l,P[i-1][1]+(P[i][1]-P[i-1][1])*n/l];n-=l;}return P[0];}
// o: x,y the place chosen (shares), tap / key the handlers of a map that takes one, dots [[x,y]] of a list. Never mirrored: it is a place.
function _incMap(o){
  const on=o.x!=null&&o.y!=null,cx=Number(o.x)*40,cy=Number(o.y)*158,c=[];
  (o.dots||[]).forEach(d=>{const x=d[0]*40,y=d[1]*158,g=c.find(z=>Math.hypot(z.x/z.n-x,z.y/z.n-y)<7);if(g){g.x+=x;g.y+=y;g.n++;}else c.push({x,y,n:1});});
  return`<svg class="incq-map" viewBox="-16 -4 72 166" focusable="${!!o.tap}"${o.tap?` id="incq-map" tabindex="0" role="slider" aria-label="${esc(t('incqPlace'))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${on?Math.round(_incSnap(cx,cy).k*100):0}"${on?'':` aria-valuetext="${esc(t('incqNoPlace'))}"`} data-on-click="${o.tap}" data-on-keydown="${o.key}"`:` role="img" aria-label="${esc(o.label||t('incqPlace'))}"`}><path d="${JCC_TRACK}"/><circle class="incq-start" cx="12.9" cy="71.4" r="2"/>${c.map(g=>`<circle class="incq-dot" cx="${(g.x/g.n).toFixed(1)}" cy="${(g.y/g.n).toFixed(1)}" r="${(3+Math.min(6,Math.sqrt(g.n-1)*2)).toFixed(1)}"/>${g.n>1?`<text font-size="6" x="${(g.x/g.n).toFixed(1)}" y="${(g.y/g.n+2.2).toFixed(1)}">${g.n}</text>`:''}`).join('')}${on?`<circle class="incq-pin" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5"/>`:''}</svg>`;
}
// A tap or an arrow key on a map that takes a place: the shares, or null for another key.
function _incMapAt(ev,el){const r=el.getBoundingClientRect(),s=Math.max(72/r.width,166/r.height),p=_incSnap((ev.clientX-r.left-r.width/2)*s+20,(ev.clientY-r.top-r.height/2)*s+79);return[p.x/40,p.y/158].map(v=>Math.round(v*1e4)/1e4);}
function _incMapKey(ev,x,y){
  const d={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[ev.key];if(!d)return null;ev.preventDefault();
  const p=_incAlong((x!=null?_incSnap(x*40,y*158).k:0)+(x!=null?d*.02:0));return[p[0]/40,p[1]/158].map(v=>Math.round(v*1e4)/1e4);
}
// The four buttons and the map, for the desk's sheet and the bike crew's pop-up. fn: the handlers (kind, map tap, map key, no place).
function _incqPick(Q,trk,fn){
  const k4=INCQ_K.includes(Q.kind)?Q.kind:Q.kind?'other':'';
  return`<div class="incq${trk?'':' incq-1'}"><div class="incq-ks" role="group" aria-label="${esc(t('incdKind'))}">${INCQ_K.map(k=>`<button type="button" class="incq-k" id="incq-k-${k}" aria-pressed="${k4===k}" data-on-click="${_on(fn[0],k)}">${_artIcon(INCQ_IC[k],22)}<span>${esc(t(BKI_K[k]))}</span></button>`).join('')}</div>
    ${trk?`<div class="incq-mw"><span class="incq-l" aria-hidden="true">${esc(t('incqPlace'))}</span>${_incMap({x:Q.x,y:Q.y,tap:_on(fn[1],_EV,_EL),key:_on(fn[2],_EV)})}<button type="button" class="incq-np" id="incq-np" aria-pressed="${!!Q.np}" data-on-click="${_on(fn[3])}">${esc(t('incqNoPlace'))}</button></div>`:''}</div>`;
}
// Whether a session is ridden on the circuit, as the riders' own page draws it.
function _incTrk(s){try{const r=s&&_rideRoute(s);return!!(r&&r.track);}catch(_){return false;}}
// Whether the database keeps a place (20261231170200): asked once, by its column.
async function _incqOk(){
  if(S._incQv===undefined){let r;try{r=await sb.from('booking_incidents').select('spot_x').limit(1);}catch(e){r={error:e};}
    if(r&&!r.error)S._incQv=true;else if(/42703|PGRST20[45]|42P01/.test(String(r&&r.error&&r.error.code||'')))S._incQv=false;}
  return S._incQv===true;
}
function _incqOpen(bid,sid,name){
  const s=_sessGet(sid);
  S._incQ={bid:bid||'',sid,name,trk:_incTrk(s),kind:'',x:null,y:null,np:false,id:null,want:{},busy:false,err:'',more:false,sev:'',who:'',note:'',at:'',at0:''};
  S._incPh='';S._incPhN=(S._incPhN||0)+1;S._incPhB=false;
  _dkSheet(t('incdMenu')+' · '+name,'<div id="incq-body"></div><ul class="inc-list" id="inc-list"></ul>');
  const l=document.getElementById('inc-list');if(l)l.innerHTML=_incItems(S._incBid);
  _incqDraw();
}
function _incqDraw(){
  const Q=S._incQ,b=document.getElementById('incq-body');if(!Q||!b)return;
  const fid=(document.activeElement||{}).id,now=new Date(Date.now()+108e5).toISOString().slice(0,16);
  const st=Q.err?`<div class="inc-err incq-st" role="alert">${esc(Q.err)} <button type="button" class="btn-sm btn-secondary" id="incq-again" data-on-click="${_on('_incqPut')}">${esc(t('retryBtn'))}</button></div>`
    :`<div class="incq-st${Q.id&&!Q.busy?' incq-ok':''}" role="status">${Q.busy?esc(t('pgSaving')):Q.id?_tk(14)+' '+esc(t('incqDone')):Q.kind?esc(t('incqNeedP')):Q.np||Q.x!=null?esc(t('incdPickKind')):''}</div>`; // nothing is recorded yet: what is still missing
  const more=!Q.id?'':!Q.more?`<button type="button" class="btn-secondary incq-more" id="incq-more" data-on-click="${_on('_incqMore')}">${esc(t('incqMore'))}</button>`:`<div class="inc-form">
      <label class="snt-lbl" for="inc-kd">${esc(t('incdKind'))}</label><select id="inc-kd" data-on-change="${_on('_incqKind',_P('value'))}">${Object.keys(BKI_K).map(k=>`<option value="${k}"${k===Q.kind?' selected':''}>${esc(t(BKI_K[k]))}</option>`).join('')}</select>
      <div class="snt-lbl" id="inc-s-l">${esc(t('sfsSev'))}</div><div class="inc-kinds" role="group" aria-labelledby="inc-s-l">${Object.keys(INC_SEV).map(k=>`<button type="button" class="inc-k" id="incq-s-${k}" aria-pressed="${Q.sev===k}" data-on-click="${_on('_incqSev',k)}">${esc(t(INC_SEV[k]))}</button>`).join('')}</div>
      ${Q.bid?'':`<label class="snt-lbl" for="inc-who">${esc(t('incdWho'))}</label><input id="inc-who" type="text" maxlength="120" autocomplete="off" value="${esc(Q.who)}">`}
      <label class="snt-lbl" for="inc-at">${esc(t('incdAt'))}</label><input id="inc-at" type="datetime-local" value="${esc(Q.at)}" max="${now}">
      <label class="snt-lbl" for="inc-note">${esc(t('incdNote'))}</label><textarea id="inc-note" rows="3" maxlength="1000">${esc(Q.note)}</textarea>
      <div class="snt-lbl" id="inc-ph-l">${esc(t('retPhotoLabel'))}</div><div class="flx-rt-prow" id="inc-ph">${_incPhHtml()}</div>
      <div id="inc-err" class="inc-err" role="alert">${esc(Q.er2||'')}</div><button type="button" class="btn-primary" id="inc-save" data-on-click="${_on('_incqSave')}">${esc(t('saveBtn'))}</button></div>`;
  b.innerHTML=_incqPick(Q,Q.trk,['_incqKind','_incqTap','_incqKey','_incqNp'])+st+more;
  const n=fid&&document.getElementById(fid);if(n&&n!==document.activeElement)try{n.focus({preventScroll:true});}catch(_){}
}
// What is typed under Add details is read back before a redraw.
function _incqKeep(){const Q=S._incQ;if(Q)['who','at','note'].forEach(k=>{const el=document.getElementById('inc-'+k);if(el)Q[k]=el.value;});return Q;}
function _incqKind(k){const Q=_incqKeep();if(!Q||!_own(BKI_K,k))return;Q.kind=k;_incqGo({kind:k});}
function _incqTap(ev,el){const Q=_incqKeep();if(!Q)return;[Q.x,Q.y]=_incMapAt(ev,el);Q.np=false;_incqGo({x:Q.x,y:Q.y});}
function _incqKey(ev){const Q=_incqKeep(),p=Q&&(ev.key==='Enter'?Q.x!=null&&[Q.x,Q.y]:_incMapKey(ev,Q.x,Q.y));if(!p)return;[Q.x,Q.y]=p;Q.np=false;if(ev.key==='Enter'){ev.preventDefault();_incqGo({x:Q.x,y:Q.y});}else _incqDraw();} // the arrows move the pin along the track, Enter takes it
function _incqNp(){const Q=_incqKeep();if(!Q)return;Q.np=true;Q.x=Q.y=null;_incqGo({x:null,y:null});}
function _incqSev(k){const Q=_incqKeep();if(!Q)return;Q.sev=Q.sev===k?'':k;_incqDraw();}
function _incqMore(){const Q=S._incQ;if(!Q)return;Q.more=true;if(!Q.at){const r=_inc().all.get(String(Q.id));Q.at=Q.at0=new Date((r?Date.parse(r.happened_at):Date.now())+108e5).toISOString().slice(0,16);}_incqDraw();const f=document.getElementById('inc-kd');if(f)f.focus();}
// Recorded once what happened and the place (or Place not known) are given; after that each tap is a correction.
function _incqGo(d){
  const Q=S._incQ;if(!Q)return;
  if(Q.id||Q.busy)Object.assign(Q.want,d);
  else if(Q.kind&&(!Q.trk||Q.np||Q.x!=null))Q.want={kind:Q.kind,...(Q.x!=null?{x:Q.x,y:Q.y}:{}),...(Q.bid?{booking:Q.bid}:{session:Q.sid})};
  else{_incqDraw();return;}
  return _incqPut();
}
// One write at a time; a tap meanwhile goes after it. Not saved: said, with Try again, and nothing chosen is lost.
async function _incqPut(){
  const Q=S._incQ;if(!Q||Q.busy)return false;
  Q.busy=true;Q.err='';_incqDraw();
  while(Object.keys(Q.want).length){
    const w=Q.want,first=!Q.id;Q.want={};
    let r;try{r=await sb.rpc('staff_incident_save',{p_id:Q.id,p_data:w});}catch(e){r={error:e||{message:'failed'}};}
    if(!r||r.error||!r.data||!r.data.ok){
      Q.want={...w,...Q.want};Q.busy=false;
      if(r&&r.error&&_rpcAbsent(r.error)&&S._incQ===Q){S._incQv=false;const k=Q.kind;S._incQ=null;_incSheet(Q.name,true);_incKind(k);return false;}
      Q.err=/INCIDENT_CLOSED/.test(String(r&&r.error&&r.error.message||''))?t('incqClosed'):r&&r.error?_errMessage(r.error):t('errSomethingWrong');
      if(S._incQ===Q){_incqKeep();_incqDraw();}
      return false;
    }
    Q.id=r.data.id;if(r.data.row)_inc().all.set(String(r.data.id),r.data.row);
    if(first){const s=_sessGet(Q.sid);logAction(_lgw(()=>`${t('incdMenu')}: ${Q.bid?(_qGet(Q.bid)||{}).name||'':s?_evName(s):''} · ${t(BKI_K[Q.kind])}`));S._incOpenAt=0;}
  }
  Q.busy=false;_incPaint();
  if(S._incQ===Q){_incqKeep();_incqDraw();}
  return true;
}
async function _incqSave(){
  const Q=_incqKeep();if(!Q||!Q.id||Q.busy||S._incPhB)return;
  const d={severity:Q.sev,note:Q.note.trim()};if(!Q.bid)d.who=Q.who.trim();if(S._incPh)d.photo=S._incPh;
  Q.er2='';
  if(Q.at&&Q.at!==Q.at0){const ms=Date.parse(Q.at+':00+03:00');if(!isFinite(ms)||ms>Date.now()+6e5){Q.er2=t('incdFuture');_incqDraw();return;}d.at=new Date(ms).toISOString();}
  Object.assign(Q.want,d);
  if(await _incqPut()&&S._incQ===Q){S._incQ=null;_dkClose();S._incBid=S._incSid=null;}
}
// An incident recorded before, opened again to write the rest (its recorder or an admin, until it is closed).
function _incqMine(r){return S._incQv===true&&!!document.getElementById('incq-body')&&_editOk('queue')&&r.status!=='closed'&&(isAdmin()||r.author_id===_scMe());}
function _incqEdit(id){
  const Q=S._incQ,r=_inc().all.get(String(id));if(!Q||!r||Q.busy)return;
  Object.assign(Q,{id:r.id,kind:r.kind,x:r.spot_x,y:r.spot_y,np:r.spot_x==null,sev:r.severity||'',who:r.booking_id?'':r.rider_name||'',note:r.note||'',at:'',at0:'',want:{},err:'',er2:'',bid:r.booking_id||''});
  S._incPh=r.photo||'';_incqMore();const b=document.querySelector('#desk-sheet .dk-sheet-body');if(b)b.scrollTop=0;
}
// The check-in's own button (both drawers, and the one of a rider in already).
function _incqCi(e){return _editOk('queue')&&!_inc().miss?`<button type="button" class="btn-sm btn-muted ci-inc" aria-haspopup="dialog" data-on-click="${_on('_incOpen',e.id)}">${_artIcon('warn',13)} ${esc(t('incqBtn'))}</button>`:'';}
// Where the listed incidents happened, over History > Incidents: a bigger mark, with its number, where several stand together.
function _incqWhere(L){const d=L.filter(x=>x.spot_x!=null).map(x=>[Number(x.spot_x),Number(x.spot_y)]);return d.length?`<div class="incq-hist">${_incMap({dots:d,label:t('incqMap')})}<div><h3 class="ck-h">${esc(t('incqMap'))}</h3><p class="am-meta">${esc(t('incqMapN').replace('{0}',d.length).replace('{1}',L.length))}</p></div></div>`:'';}
