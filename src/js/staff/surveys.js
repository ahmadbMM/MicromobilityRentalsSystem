// ── Surveys, the staff section (2026-12-08, migration 20261208100000) ─────────────────────────────────────────────
// The user: "create a new survey section in the staff website to ask customers and all accounts to fill them ... i want
// you to visualize the results as much as possible and make me able to edit and customize and control the survey and its
// settings as much as possible". /surveys, in People after Results on the rail (the part staff-parts/surveys.js).
//   The list: every survey as a card (staff_survey_list): its state, Featured, dates, answers, a line of answers per day;
//     New (blank or a starter), Duplicate, Delete (second tap; refused while it holds answers), Copy link, Preview.
//   The editor: Questions (one list, or two versions: Community members / Everyone else), Texts, Settings, Results, with
//     a phone preview beside it that repaints as staff type. The draft is S._svsS.cur.d; Save writes the one row over
//     the updated_at it was read with (a peer's save meanwhile is said, never overwritten); leaving with unsaved work
//     asks (_draftReg). The database keeps one survey featured (a trigger), stamps updated_at and created_by itself.
//   Results (staff_survey_results): tiles, the funnel, answers per day, every question drawn by its type, the drop-off,
//     Split by (small multiples), filters behind the Filters button, each answer sheet, CSV / Excel / a printable sheet.
//     The numbers are small pure functions (_svsStat, _svsGroups, _svsDrop, ...) so tests/staff-surveys.spec.ts reads
//     them exactly. Nothing is drawn with a library: bars are CSS widths (data-cssv), each chart has its table.
// The database's right is _staff_mod('surveys'): the section's own id. Names _svs*, keys svs*, classes .svs-*.
const SVS_TYPES=['single','multi','dropdown','yesno','scale','nps','stars','text','long','number','rank','note'];
const SVS_TY={single:'svsTySingle',multi:'svsTyMulti',dropdown:'svsTyDropdown',yesno:'svsTyYesno',scale:'svsTyScale',nps:'svsTyNps',stars:'svsTyStars',text:'svsTyText',long:'svsTyLong',number:'svsTyNumber',rank:'svsTyRank',note:'svsTyNote'};
const SVS_OPTED=['single','multi','dropdown','rank'],SVS_PICK=['single','multi','dropdown','yesno'],SVS_NUM=['scale','nps','stars','number'];
const SVS_ST={draft:'svsStDraft',open:'svsStOpen',sched:'svsStSched',closed:'svsStClosed'},SVS_TONE={draft:'muted',open:'success',sched:'info',closed:'neutral'};
const SVS_AUD={all:'svsAudAll',members:'svsAudMembers',others:'svsAudOthers'};
const SVS_BY={'':'svsByAuto',none:'svsByNone',version:'svsByVersion',g:'svsByGender',nat:'svsByNat',age:'svsByAge',lang:'svsByLang',since:'svsBySince'};
const SVS_AGES=['<18','18-24','25-34','35-44','45-54','55+'],SVS_ACCENTS=['green','black','orange','blue','red','purple'];
const SVS_SET={popup:true,pop_when:'home',pop_again_days:0,card_after:false,signed_out:true,layout:'steps',progress:'count',back:true,est_min:null,anonymous:false,allow_edit:false,autosave:true,goal:null,min_n:5,warn_n:30,accent:null,outcome_card:false};
const SVS_CHK={many:'svsCkMany',long:'svsCkLong',req:'svsCkReq',textlast:'svsCkTextLast',opts:'svsCkOpts',labels:'svsCkLabels',and:'svsCkAnd',ar:'svsCkAr',npswhy:'svsCkNpsWhy',cond:'svsCkCond'};
const SVS_MISS={title:'svsMissTitle',none:'svsMissNone',member:'svsMissMember',other:'svsMissOther',opts:'svsMissOpts'};
// What the rider's card and pop-up say when staff leave a text empty (the Texts tab's placeholders; English and Arabic,
// the two languages staff write).
const SVS_PH={title:['Survey','استبيان'],intro:['',''],thanks:['Your answers are in. Thank you for helping us improve.','وصلتنا إجاباتك. شكرًا لمساعدتنا على التحسّن.'],
  'card.kick':['Survey','استبيان'],'card.title':['Tell us what you think','شاركنا رأيك'],'card.meta':['{0} questions · about {1} min','{0} أسئلة · نحو {1} د'],
  'pop.title':['Tell us what you think','شاركنا رأيك'],'pop.text':['We would like to hear from you. It is short, and your answers help us improve.','نودّ أن نسمع منك. الاستبيان قصير، وإجاباتك تساعدنا على التحسّن.'],outcome:['','']};
function _svsStop(){return S._svsStopS||(S._svsStopS=new Set(('the and for are but not you your with this that was were have has had from they them their what when where which who will would can could should about into than then there here very just also more most some any all our out its it is in on at to of a an as be by or if so we i me my do did does no yes too one two get got been being am us he she his her'
  +' في من على إلى الى عن مع هذا هذه ذلك التي الذي ما لا لم لن إن ان أن كان كانت هو هي هم نحن أنا انا انت أنت كل قد بعد قبل عند حتى ثم أو او بل لكن ليس غير بين لي له لها لنا كما إذا اذا جدا جداً فقط أي اي هل يا').split(' ')));}
function _svs(){return S._svsS||(S._svsS={list:null,err:false,busy:false,cur:null,res:{},sure:'',f:'',q:''});}
function _svsRo(){return!_editOk('surveys');}
function _svsTx(o,l){return o&&typeof o==='object'?String(o[l||'en']||o.en||o.ar||'').trim():'';}
function _svsL(){return S.lang==='ar'?'ar':'en';}
function _svsInt(v,d){const n=Math.round(Number(v));return v==null||v===''||!isFinite(n)?d:n;}
function _svsHas(v){return v!=null&&v!==''&&!(Array.isArray(v)&&!v.length);}
function _svsPct(a,b){return b>0?Math.round(a/b*1000)/10:0;}
function _svsR(v,d){const m=Math.pow(10,d==null?1:d);return Math.round(v*m)/m;}
function _svsMedian(xs){if(!xs.length)return null;const a=xs.slice().sort((x,y)=>x-y),m=a.length>>1;return a.length%2?a[m]:_svsR((a[m-1]+a[m])/2,2);}
function _svsMean(xs){return xs.length?_svsR(xs.reduce((s,x)=>s+x,0)/xs.length,2):null;}
function _svsAns(q){return!!q&&!!q.id&&q.type!=='note';}
// The minutes the riders are told (the database's own sum): a minute for every four taps and one for each written answer.
function _svsEst(qs){const a=(qs||[]).filter(_svsAns),w=a.filter(q=>q.type==='text'||q.type==='long').length;return Math.max(1,Math.ceil((a.length-w)/4+w));}
function _svsVerQs(d,ver){const V=(d.def&&d.def.versions)||{};return((V[d.split?ver:'other']||{}).questions)||[];}
// A question is shown when its show_if holds on the answers (every rule written must hold; an unanswered source hides it).
function _svsShown(q,ans){
  const c=q&&q.show_if;if(!c||!c.q)return true;const v=(ans||{})[c.q];if(!_svsHas(v))return false;
  if(Array.isArray(c.any)&&c.any.length&&!(Array.isArray(v)?v:[v]).some(x=>c.any.includes(String(x))))return false;
  if(c.gte!=null&&!(Number(v)>=Number(c.gte)))return false;
  if(c.lte!=null&&!(Number(v)<=Number(c.lte)))return false;
  return true;
}
// The questions the results draw: one line per id. With two versions an id in both is one question (its versions
// compare); with one questionnaire every answer, a member's or not, is to the same list.
function _svsQList(row){
  const V=((row&&row.def)||{}).versions||{},o=((V.other||{}).questions||[]).filter(_svsAns);
  if(!row||!row.split)return o.map(q=>({q,vers:['member','other'],one:true}));
  const out=[],at={};
  (((V.member||{}).questions)||[]).filter(_svsAns).forEach(q=>{at[q.id]=out.push({q,vers:['member']})-1;});
  o.forEach(q=>{if(at[q.id]!=null){const it=out[at[q.id]];it.vers.push('other');it.q2=q;}else out.push({q,vers:['other']});});
  return out;
}
function _svsOpts(q,q2){
  if(q.type==='yesno')return[{id:'yes'},{id:'no'}];
  const o=(q.options||[]).filter(x=>x&&x.id&&x.id!=='other'&&x.id!=='pnts').slice();
  ((q2&&q2.options)||[]).forEach(x=>{if(x&&x.id&&x.id!=='other'&&x.id!=='pnts'&&!o.some(y=>y.id===x.id))o.push(x);});
  if(q.other||(q2&&q2.other))o.push({id:'other'});
  return o;
}
function _svsWords(texts){
  const c={};
  (texts||[]).forEach(s=>{const seen={};String(s).toLowerCase().replace(/[ً-ْـ]/g,'').split(/[^\p{L}\p{N}]+/u).forEach(w=>{if(w.length<3||_svsStop().has(w)||/^\d+$/.test(w)||seen[w])return;seen[w]=1;c[w]=(c[w]||0)+1;});});
  return Object.keys(c).filter(w=>c[w]>=2).map(w=>({w,n:c[w]})).sort((a,b)=>b.n-a.n||(a.w<b.w?-1:1)).slice(0,12);
}
// A number question's bars: whole numbers over a short range get a bar each, anything else six equal bins.
function _svsHist(xs){
  if(!xs.length)return[];const lo=Math.min(...xs),hi=Math.max(...xs);
  if(xs.every(Number.isInteger)&&hi-lo<=11){const o=[];for(let v=lo;v<=hi;v++)o.push({lo:v,hi:v,n:xs.filter(x=>x===v).length});return o;}
  const k=6,w=(hi-lo)/k||1,o=[];for(let i=0;i<k;i++)o.push({lo:_svsR(lo+i*w,2),hi:_svsR(lo+(i+1)*w,2),n:0});
  xs.forEach(x=>{o[Math.min(k-1,Math.floor((x-lo)/w))].n++;});return o;
}
// One question's numbers from the answer sheets given (each {answers}); q2: the same id in the other version.
//   choice: base = who answered other than Prefer not to say (pnts, its own line, out of every percentage); opts by count.
//   scale / stars / nps: the distribution, mean, median, top and bottom two boxes; nps the three groups and the score.
//   number: min, median, mean, max and the bars; rank: the average place (1 = first), best first; text: newest first.
function _svsStat(q,rows,q2){
  const ty=q.type,vals=[];(rows||[]).forEach(r=>{const v=(r.answers||{})[q.id];if(_svsHas(v))vals.push([v,r]);});
  const o={type:ty,n:vals.length};
  if(SVS_PICK.includes(ty)){
    const c={},other=[],otherR=[];let pnts=0,base=0;
    vals.forEach(([v,r])=>{const a=(Array.isArray(v)?v:[v]).map(String),real=a.filter(x=>x!=='pnts');if(!real.length){pnts++;return;}base++;[...new Set(real)].forEach(x=>{c[x]=(c[x]||0)+1;});
      if(real.includes('other')){const tx=String((r.answers||{})[q.id+':o']||'').trim();if(tx){other.push(tx);otherR.push(r);}}});
    o.base=base;o.pnts=pnts;o.other=other;o.otherR=otherR;
    o.opts=_svsOpts(q,q2).map((x,i)=>({id:x.id,o:x,i,n:c[x.id]||0,pct:_svsPct(c[x.id]||0,base)})).sort((a,b)=>b.n-a.n||a.i-b.i);
    return o;
  }
  if(ty==='scale'||ty==='stars'||ty==='nps'){
    const lo=ty==='nps'?0:ty==='stars'?1:Math.max(0,Math.min(10,_svsInt(q.min,1))),hi=ty==='nps'?10:ty==='stars'?5:Math.max(lo+1,Math.min(10,_svsInt(q.max,5)));
    const xs=vals.map(x=>Number(x[0])).filter(x=>Number.isInteger(x)&&x>=lo&&x<=hi),m=xs.length,cnt=f=>xs.filter(f).length;
    o.n=m;o.lo=lo;o.hi=hi;o.dist=[];for(let v=lo;v<=hi;v++){const k=cnt(x=>x===v);o.dist.push({v,n:k,pct:_svsPct(k,m)});}
    o.mean=_svsMean(xs);o.median=_svsMedian(xs);o.top2=_svsPct(cnt(x=>x>=hi-1),m);o.bot2=_svsPct(cnt(x=>x<=lo+1),m);
    const mid=(lo+hi)/2;o.neg=_svsPct(cnt(x=>x<mid),m);o.neu=_svsPct(cnt(x=>x===mid),m);o.pos=_svsPct(cnt(x=>x>mid),m);
    if(ty==='nps'){const p=cnt(x=>x>=9),d=cnt(x=>x<=6);o.prom=p;o.pass=m-p-d;o.det=d;o.score=m?Math.round((p-d)/m*100):null;}
    return o;
  }
  if(ty==='number'){const xs=vals.map(x=>Number(x[0])).filter(isFinite);o.n=xs.length;o.min=xs.length?Math.min(...xs):null;o.max=xs.length?Math.max(...xs):null;o.mean=_svsMean(xs);o.median=_svsMedian(xs);o.hist=_svsHist(xs);return o;}
  if(ty==='rank'){
    const s={},k={};let m=0;vals.forEach(([v])=>{if(!Array.isArray(v))return;m++;v.forEach((id,i)=>{s[id]=(s[id]||0)+i+1;k[id]=(k[id]||0)+1;});});
    o.n=m;o.opts=_svsOpts(q,q2).filter(x=>x.id!=='other').map((x,i)=>({id:x.id,o:x,i,n:k[x.id]||0,avg:k[x.id]?_svsR(s[x.id]/k[x.id],2):null})).sort((a,b)=>(a.avg==null)-(b.avg==null)||a.avg-b.avg||a.i-b.i);
    return o;
  }
  o.list=vals.map(([v,r])=>({txt:String(v),at:r.submitted_at||r.updated_at||r.started_at||'',r})).sort((a,b)=>a.at<b.at?1:a.at>b.at?-1:0);
  o.words=_svsWords(o.list.map(x=>x.txt));
  return o;
}
function _svsSegKey(r,by){const s=r.seg||{};const v=by==='version'?r.version:by==='g'?s.g:by==='nat'?s.nat:by==='age'?s.age:by==='lang'?r.lang:by==='since'?s.since:null;return v==null?'':String(v);}
// The groups a comparison draws: largest first (versions and age bands in their own order), a nationality past the top
// eight and any group under minN folded into one "too few" group (few:true, last).
function _svsGroups(rows,by,minN){
  const m=new Map();(rows||[]).forEach(r=>{const k=_svsSegKey(r,by);if(!m.has(k))m.set(k,[]);m.get(k).push(r);});
  let g=[...m.entries()].map(([k,rs])=>({k,n:rs.length,rows:rs}));
  const ord=by==='version'?['member','other']:by==='age'?SVS_AGES:null;
  g.sort((a,b)=>ord?(ord.indexOf(a.k)<0?99:ord.indexOf(a.k))-(ord.indexOf(b.k)<0?99:ord.indexOf(b.k)):by==='since'?(a.k<b.k?-1:1):b.n-a.n||(a.k<b.k?-1:1));
  const keep=[],fold=[];let top=0;
  g.forEach(x=>{if(x.n<(minN||1)||(by==='nat'&&top>=8))fold.push(x);else{keep.push(x);top++;}});
  if(fold.length)keep.push({k:'~few',few:true,n:fold.reduce((s,x)=>s+x.n,0),rows:fold.flatMap(x=>x.rows),of:fold.length});
  return keep;
}
// f: {ver, st, from, to (Riyadh days), g, nat, age, lang, ans: {question id: the option id or number picked}}; an answer's day is the day it was sent, else last touched.
function _svsRowDay(r){return _ksaDayOf(r.submitted_at||r.updated_at||r.started_at||'');}
function _svsFilter(rows,f){
  f=f||{};const A=f.ans?Object.keys(f.ans):[];return(rows||[]).filter(r=>{const s=r.seg||{},d=(f.from||f.to)?_svsRowDay(r):'';
    return(!f.ver||r.version===f.ver)&&(!f.st||r.status===f.st)&&(!f.from||d>=f.from)&&(!f.to||d<=f.to)&&(!f.g||s.g===f.g)&&(!f.nat||s.nat===f.nat)&&(!f.age||s.age===f.age)&&(!f.lang||r.lang===f.lang)
      &&A.every(k=>{const v=(r.answers||{})[k];return Array.isArray(v)?v.map(String).includes(f.ans[k]):_svsHas(v)&&String(v)===f.ans[k];});});
}
// How far each sheet went, per question in a version's order: reached = sent, or it answered up to the one before;
// answered = it holds an answer. One entry per result question (its versions summed).
function _svsDrop(row,rows){
  const V=((row&&row.def)||{}).versions||{},out={};
  ['member','other'].forEach(ver=>{
    const qs=(((V[row.split?ver:'other']||{}).questions)||[]).filter(_svsAns),rs=(rows||[]).filter(r=>r.version===ver);
    rs.forEach(r=>{const a=r.answers||{};let last=-1;qs.forEach((q,i)=>{if(_svsHas(a[q.id]))last=i;});
      qs.forEach((q,i)=>{const e=out[q.id]||(out[q.id]={reached:0,answered:0});if(r.status==='done'?_svsShown(q,a):i<=last+1)e.reached++;if(_svsHas(a[q.id]))e.answered++;});});
  });
  return out;
}
function _svsSecs(s){s=Math.round(Number(s)||0);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
// The tiles' numbers. elig: {member, other}; rate = sent answers of the accounts that could answer.
function _svsTiles(rows,elig,goal,ver){
  const done=(rows||[]).filter(r=>r.status==='done'),e=elig||{},pool=ver==='member'?e.member|0:ver==='other'?e.other|0:(e.member|0)+(e.other|0);
  const secs=done.map(r=>Number(r.secs)).filter(x=>isFinite(x)&&x>0),m=done.filter(r=>r.version==='member').length;
  return{done:done.length,started:(rows||[]).length,pool,rate:pool?_svsPct(done.length,pool):null,completion:(rows||[]).length?_svsPct(done.length,rows.length):null,median:_svsMedian(secs),member:m,other:done.length-m,goal:goal>0?goal:null,goalPct:goal>0?Math.min(100,_svsPct(done.length,goal)):null};
}
// Saw it > opened it > started > sent. Each step is at least the one after it (an answer with no reach row still counts).
function _svsFunnel(reach,rows){
  const r=reach||{},started=(rows||[]).length,done=(rows||[]).filter(x=>x.status==='done').length,opened=Math.max(r.opened|0,started),seen=Math.max(r.seen|0,r.pop|0,opened);
  return{seen,opened,started,done,pop:r.pop|0,later:r.skip|0,start:r.pop_opened!=null?r.pop_opened|0:Math.max(0,(r.pop|0)-(r.skip|0))};
}
// Sent answers per Riyadh day, every day from the first to the last (the last 60 at most), with the opening and closing days.
function _svsDays(rows,row){
  const c={};(rows||[]).forEach(r=>{if(r.status!=='done')return;const d=_ksaDayOf(r.submitted_at||'');if(d)c[d]=(c[d]||0)+1;});
  const ks=Object.keys(c).sort();if(!ks.length)return[];
  const op=row&&row.opens_at?_ksaDayOf(row.opens_at):'',cl=row&&(row.closed_at||row.closes_at)?_ksaDayOf(row.closed_at||row.closes_at):'';
  const out=[];let t0=Date.parse(ks[0]+'T00:00:00Z');const t1=Date.parse(ks[ks.length-1]+'T00:00:00Z');if((t1-t0)/864e5>59)t0=t1-59*864e5;
  for(let x=t0;x<=t1;x+=864e5){const d=new Date(x).toISOString().slice(0,10);out.push({d,n:c[d]||0,open:d===op,close:d===cl});}
  return out;
}
function _svsState(x){
  if(!x||x.status==='draft'||!x.status)return'draft';if(x.status==='closed')return'closed';
  const now=Date.now();if(x.opens_at&&Date.parse(x.opens_at)>now)return'sched';if(x.closes_at&&Date.parse(x.closes_at)<=now)return'closed';return'open';
}
// What stops a survey from opening (Settings lists them): no title, no questions, an empty version, a choice with under two options.
// A show_if as _svsClean keeps it: its question is earlier in the same list and the rule names an answer or a number.
function _svsIfOk(q,L){
  const c=q&&q.show_if;if(!c)return false;const s=L.find(x=>x.id===c.q),j=L.indexOf(s),i=L.indexOf(q);
  if(!s||j>=i)return false;
  if(SVS_PICK.includes(s.type))return Array.isArray(c.any)&&c.any.length>0;
  return SVS_NUM.includes(s.type)&&['gte','lte'].some(k=>c[k]!=null&&c[k]!==''&&isFinite(Number(c[k])));
}
function _svsIfList(d,q){const V=(d&&d.def&&d.def.versions)||{};return['member','other'].map(v=>(V[v]||{}).questions||[]).find(Q=>Q.includes(q))||[];}
function _svsMissing(d){
  const out=[],V=(d.def&&d.def.versions)||{},qs=v=>(((V[v]||{}).questions)||[]),a=v=>qs(v).filter(_svsAns);
  if(!_svsTx(d.def&&d.def.title,'en')&&!_svsTx(d.def&&d.def.title,'ar'))out.push({k:'title'});
  if(d.split){if(!a('member').length&&!a('other').length)out.push({k:'none'});else{if(!a('member').length&&d.audience!=='others')out.push({k:'member'});if(!a('other').length&&d.audience!=='members')out.push({k:'other'});}}
  else if(!a('other').length)out.push({k:'none'});
  (d.split?['member','other']:['other']).forEach(v=>qs(v).forEach((q,i)=>{if(SVS_OPTED.includes(q.type)&&(q.options||[]).filter(o=>_svsTx(o.label,'en')||_svsTx(o.label,'ar')).length<2)out.push({k:'opts',ver:v,q:q.id,i:i+1});}));
  return out;
}
// The editor's advice, never a refusal (research round, section 5 of the brief): each names its version and question.
function _svsChecks(d){
  const out=[];
  (d.split?['member','other']:['other']).forEach(ver=>{
    const all=_svsVerQs(d,ver),qs=all.filter(_svsAns),add=(k,q)=>out.push({k,ver,q:q?q.id:'',i:q?all.indexOf(q)+1:0});
    if(qs.length>7)add('many');
    if(!(d.settings&&d.settings.est_min>0)&&_svsEst(qs)>2)add('long');
    if(qs.filter(q=>q.required).length>1)add('req');
    const open=q=>q.type==='text'||q.type==='long';
    qs.forEach((q,i)=>{
      if(open(q)&&i<qs.length-1&&!(i>0&&qs[i-1].type==='nps'))add('textlast',q);
      if(SVS_OPTED.includes(q.type)&&q.type!=='rank'&&(q.options||[]).length>7&&!q.shuffle)add('opts',q);
      if(q.type==='scale'&&!(_svsTx(q.lo,'en')&&_svsTx(q.hi,'en'))&&!((q.labels||[]).some(l=>_svsTx(l,'en'))))add('labels',q);
      if(/ and | و /i.test(' '+_svsTx(q.label,'en')+' ')||/ و /.test(' '+String((q.label||{}).ar||'')+' '))add('and',q);
      if(q.type==='nps'&&!(qs[i+1]&&open(qs[i+1])))add('npswhy',q);
    });
    all.forEach(q=>{const noAr=o=>_svsTx(o,'en')&&!String((o||{}).ar||'').trim();if(noAr(q.label)||(q.options||[]).some(o=>noAr(o.label)))add('ar',q);});
    all.forEach(q=>{if(q.show_if&&!_svsIfOk(q,all))add('cond',q);}); // a condition the save would drop without a word (full review 2026-12-22)
  });
  return out;
}
// ── Surveys: the list, the draft and the editor ──
function _svsPaint(){if(S.view==='staff'&&S.staffTab==='surveys')renderSurveys();}
async function _svsLoad(force){
  const A=_svs();if(!sb||A.busy||(A.list&&!force&&Date.now()-(A.at||0)<6e4))return;
  A.busy=true;let r;try{r=await sb.rpc('staff_survey_list');}catch(e){r={error:e};}
  A.busy=false;A.at=Date.now();
  if(r&&!r.error&&Array.isArray(r.data)){A.list=r.data;A.err=false;}else A.err=true;
  if(A.want!=null&&A.list){const w=A.want;A.want=null;const x=A.list.find(y=>String(y.id)===String(w.id));if(x)_svsOpenGo(x.id,w.tab,true);}
  if(!A.cur)_svsPaint();else if(A.cur.id!=null){const x=A.list&&A.list.find(y=>y.id===A.cur.id);if(x){A.cur.cnt=x;_svsStale(x);}}
}
// The open survey against a fresh copy of its row: a peer saved it since this one was read. Nothing typed: the fresh one
// opens in its place. Something typed: the peer line shows now, not after more work (full review 2026-12-22).
function _svsStale(x){
  const C=_svs().cur;if(!C||C.busy||C.id==null||!x||x.id!==C.id||!C.row||!(Date.parse(x.updated_at)>Date.parse(C.row.updated_at)))return;
  if(_svsDirty()){if(!C.peer){C.peer=true;_svsPaint();}return;}
  const n=_svsCur({...C.row,...x},C.tab);n.cnt={...(C.cnt||{}),...x};n.openQ=C.openQ;n.rv=C.rv;if(C.ver===n.ver||n.d.split)n.ver=C.ver;_svsPaint();
}
async function _svsFresh(id){let r;try{r=await sb.from('surveys').select('*').eq('id',id).maybeSingle();}catch(e){r=null;}if(r&&!r.error&&r.data)_svsStale(r.data);}
function _svsReload(){const A=_svs();A.err=false;_svsLoad(true);_svsPaint();}
function _svsGet(id){return((_svs().list)||[]).find(x=>String(x.id)===String(id))||null;}
function _svsTitle(x){const d=(x&&x.def)||{};return _svsTx(d.title,_svsL())||t('svsUntitled');}
function _svsUrl(id){return SITE_URL+'/survey/'+id;}
function _svsLocal(iso){const ms=Date.parse(iso||'');return isNaN(ms)?'':new Date(ms+108e5).toISOString().slice(0,16);}
function _svsIso(v){const m=/^\d{4}-\d\d-\d\dT\d\d:\d\d/.exec(String(v||'')),ms=m?Date.parse(m[0]+':00+03:00'):NaN;return isNaN(ms)?null:new Date(ms).toISOString();}
function _svsLang2(o){o=o&&typeof o==='object'?o:{};return{en:String(o.en||''),ar:String(o.ar||'')};}
function _svsIdsOf(d){const s=new Set();['member','other'].forEach(v=>(((d.def.versions[v]||{}).questions)||[]).forEach(q=>{s.add(q.id);(q.options||[]).forEach(o=>s.add(o.id));}));return s;}
// A new id for a question (q...) or an option (o...): never one this survey holds or has held while it was open here.
function _svsId(p){const C=_svs().cur,used=C?C.ids:new Set();let id;do{id=p+Math.random().toString(36).slice(2,8);}while(used.has(id)||id==='other');used.add(id);return id;}
function _svsQNorm(q){const o={...q,id:String(q.id||''),type:SVS_TYPES.includes(q.type)?q.type:'text',label:_svsLang2(q.label),help:_svsLang2(q.help),required:!!q.required};
  if(Array.isArray(q.options))o.options=q.options.filter(x=>x&&x.id).map(x=>({id:String(x.id),label:_svsLang2(x.label)}));
  if(q.lo||q.hi||o.type==='scale'){o.lo=_svsLang2(q.lo);o.hi=_svsLang2(q.hi);}
  if(Array.isArray(q.labels))o.labels=q.labels.map(_svsLang2);
  return o;}
function _svsDraft(row){
  const df=JSON.parse(JSON.stringify((row&&row.def)||{})),V=df.versions||{},c=df.card||{},p=df.pop||{},qs=v=>(((V[v]||{}).questions)||[]).filter(q=>q&&q.id).map(_svsQNorm),st={...SVS_SET,...((row&&row.settings)||{})};
  if(st.progress===false)st.progress='off';else if(st.progress===true||!['count','bar','off'].includes(st.progress))st.progress='count';
  return{status:(row&&row.status)||'draft',featured:!!(row&&row.featured),opens_at:(row&&row.opens_at)||null,closes_at:(row&&row.closes_at)||null,audience:SVS_AUD[row&&row.audience]?row.audience:'all',split:!row||row.split!==false,
    def:{title:_svsLang2(df.title),intro:_svsLang2(df.intro),thanks:_svsLang2(df.thanks),outcome:_svsLang2(df.outcome),card:{kick:_svsLang2(c.kick),title:_svsLang2(c.title),meta:_svsLang2(c.meta)},pop:{title:_svsLang2(p.title),text:_svsLang2(p.text)},versions:{member:{questions:qs('member')},other:{questions:qs('other')}}},settings:st};
}
function _svsQNew(type){
  const q={id:_svsId('q'),type,label:{en:'',ar:''},help:{en:'',ar:''},required:false},op=()=>({id:_svsId('o'),label:{en:'',ar:''}});
  if(SVS_OPTED.includes(type)){q.options=[op(),op()];if(type!=='rank'){q.other=false;q.shuffle=false;}if(type!=='rank')q.pnts=false;}
  if(type==='yesno')q.pnts=false;
  if(type==='scale'){q.min=1;q.max=5;q.lo={en:'',ar:''};q.hi={en:'',ar:''};}
  return q;
}
// The draft as the database keeps it: words trimmed, each question with its own type's fields only, an option with no
// words dropped, a show_if kept only while it names an earlier question that can carry it.
function _svsClean(d){
  const L=o=>{const x=_svsLang2(o);return{en:x.en.trim(),ar:x.ar.trim()};},int=(v,lo,hi,dv)=>{const n=_svsInt(v,null);return n==null?dv:Math.max(lo,Math.min(hi,n));};
  const qs=ver=>{const out=[];
    (d.def.versions[ver].questions||[]).forEach(q=>{
      const o={id:q.id,type:q.type,label:L(q.label),help:L(q.help),required:q.type==='note'?false:!!q.required};
      if(SVS_OPTED.includes(q.type)){o.options=(q.options||[]).map(x=>({id:x.id,label:L(x.label)})).filter(x=>x.label.en||x.label.ar);if(q.type!=='rank'){o.other=!!q.other;o.shuffle=!!q.shuffle;}if(q.type==='multi'||q.type==='rank'){const m=int(q.max,0,99,0);if(m)o.max=m;}}
      if(SVS_PICK.includes(q.type))o.pnts=!!q.pnts;
      if(q.type==='scale'){o.min=int(q.min,0,9,1);o.max=Math.max(o.min+1,int(q.max,1,10,5));o.lo=L(q.lo);o.hi=L(q.hi);const lb=(q.labels||[]).slice(0,o.max-o.min+1).map(L);if(lb.some(x=>x.en||x.ar))o.labels=lb;}
      if(q.type==='text'||q.type==='long'){const m=int(q.maxlen,1,q.type==='text'?200:2000,0);if(m)o.maxlen=m;}
      if(q.type==='number'){['min','max'].forEach(k=>{const n=Number(q[k]);if(q[k]!=null&&q[k]!==''&&isFinite(n))o[k]=n;});}
      const c=q.show_if,src=c&&out.find(x=>x.id===c.q);
      if(src&&SVS_PICK.includes(src.type)&&Array.isArray(c.any)&&c.any.length)o.show_if={q:c.q,any:c.any.map(String)};
      else if(src&&SVS_NUM.includes(src.type)){const s={q:c.q};['gte','lte'].forEach(k=>{const n=Number(c[k]);if(c[k]!=null&&c[k]!==''&&isFinite(n))s[k]=n;});if(s.gte!=null||s.lte!=null)o.show_if=s;}
      out.push(o);});
    return out;};
  const s=d.settings||{},st={popup:!!s.popup,pop_when:s.pop_when==='after_booking'?'after_booking':'home',pop_again_days:int(s.pop_again_days,0,999,0),card_after:!!s.card_after,signed_out:!!s.signed_out,layout:s.layout==='page'?'page':'steps',progress:['bar','off'].includes(s.progress)?s.progress:'count',back:!!s.back,
    est_min:int(s.est_min,1,60,null),anonymous:!!s.anonymous,allow_edit:!!s.allow_edit,autosave:!!s.autosave,goal:int(s.goal,1,1e6,null),min_n:int(s.min_n,1,1000,5),warn_n:int(s.warn_n,1,10000,30),accent:SVS_ACCENTS.includes(s.accent)?s.accent:null,outcome_card:!!s.outcome_card};
  const f=d.def;
  return{status:['open','closed'].includes(d.status)?d.status:'draft',featured:!!d.featured,opens_at:d.opens_at||null,closes_at:d.closes_at||null,audience:SVS_AUD[d.audience]?d.audience:'all',split:!!d.split,settings:st,
    def:{title:L(f.title),intro:L(f.intro),thanks:L(f.thanks),outcome:L(f.outcome),card:{kick:L(f.card.kick),title:L(f.card.title),meta:L(f.card.meta)},pop:{title:L(f.pop.title),text:L(f.pop.text)},versions:{member:{questions:qs('member')},other:{questions:qs('other')}}}};
}
function _svsCur(row,tab,d){
  const A=_svs(),C={id:row?row.id:null,row:row||null,cnt:row||null,tab:tab||'questions',ver:'other',openQ:'',sure:'',busy:false,peer:false,miss:false,ids:new Set(),pv:{ver:'other',lang:_svsL(),mode:'page',step:0},
    rv:{by:'',inc:true,full:false,f:{ver:'',st:'',from:'',to:'',g:'',nat:'',age:'',lang:''},tq:{},open:null,n:30,view:'sum',ans:{},qk:'',qs:'',tx:{q:'',s:'',sort:'',grp:'q',n:60},pp:{s:'',sort:'',w:false}}};
  A.cur=C;C.d=d||_svsDraft(row);C.ids=_svsIdsOf(C.d);if(C.d.split&&C.d.audience!=='others'){C.ver='member';C.pv.ver='member';}
  C.d0=row?JSON.stringify(C.d):'';
  _draftReg('svs','surveys',_svsDirty,()=>{_svs().cur=null;});
  return C;
}
function _svsDirty(){const C=_svs().cur;return!!(C&&C.d&&JSON.stringify(C.d)!==C.d0);}
function _svsAnsN(){const C=_svs().cur,x=C&&C.cnt;return x?(x.n_done|0)+(x.n_partial|0):0;}
function _svsTop(){try{const m=document.getElementById('staff-main');if(m)m.scrollTop=0;window.scrollTo(0,0);}catch(_){}}
function _svsAddr(){
  try{const u=new URL(location.href),A=S._svsS,on=S.view==='staff'&&S.staffTab==='surveys';if(on&&A&&A.want!=null)return;
    const C=on&&A&&A.cur,v=C&&C.id!=null?String(C.id)+(C.tab!=='questions'?'.'+C.tab:''):'';
    if((u.searchParams.get('survey')||'')===v)return;if(v)u.searchParams.set('survey',v);else u.searchParams.delete('survey');
    history.replaceState(history.state,'',u.pathname+u.search+u.hash);}catch(_){}
}
function _svsOpenGo(id,tab,isNew){const x=_svsGet(id);if(!x)return;const C=_svsCur(x,['texts','settings','results'].includes(tab)?tab:'questions');if(C.tab==='results')_svsResLoad();_svsTop();_svsPaint();if(!isNew)_svsFresh(id);} // opened from the list's copy, which may be old: its row is read again (isNew: the list was read this moment)
function _svsOpen(id,tab){if(_svsDirty()&&_draftAsk('surveys',()=>_svsOpenGo(id,tab)))return;_svsOpenGo(id,tab);}
function _svsBackGo(){_svs().cur=null;_svsTop();_svsLoad(true);_svsPaint();}
function _svsBack(){if(_svsDirty()&&_draftAsk('surveys',_svsBackGo))return;_svsBackGo();}
function _svsTab(k){const C=_svs().cur;if(!C)return;C.tab=k;C.sure='';if(k==='results')_svsResLoad();_svsPaint();}
// ── The starters ──
function _svsTpl(k){
  const o=(...l)=>l.map(x=>({id:_svsId('o'),label:{en:x[0],ar:x[1]}})),q=(type,en,ar,x)=>({..._svsQNew(type),label:{en,ar},...(x||{})});
  if(k==='nps')return{title:{en:'How are we doing?',ar:'ما رأيك بنا؟'},qs:[q('nps','How likely are you to recommend MicroMobility to a friend?','ما مدى احتمال أن توصي صديقاً بمايكروموبيليتي؟'),q('long','What is the main reason for your score?','ما السبب الرئيسي لتقييمك؟'),
    q('multi','What should we improve first?','ما الذي ينبغي أن نحسّنه أولاً؟',{options:o(['The bikes','الدراجات'],['Booking','الحجز'],['The routes','المسارات'],['Prices','الأسعار'],['Our team','فريقنا']),other:true,max:2})]};
  if(k==='ride')return{title:{en:'After your ride',ar:'بعد جولتك'},qs:[q('stars','How was your ride?','كيف كانت جولتك؟'),q('single','How was the bike?','كيف كانت الدراجة؟',{options:o(['Great','ممتازة'],['Fine','جيدة'],['It had a problem','كانت بها مشكلة'])}),
    q('yesno','Did you feel safe on the route?','هل شعرت بالأمان على المسار؟'),q('long','Anything we should know?','هل من شيء آخر لإخبارنا به؟')]};
  return{title:{en:'Community pulse',ar:'نبض المجتمع'},qs:[q('scale','I feel part of the Community.','أشعر أنني جزء من المجتمع.',{min:1,max:5,lo:{en:'Strongly disagree',ar:'لا أوافق بشدة'},hi:{en:'Strongly agree',ar:'أوافق بشدة'}}),
    q('multi','Which rides do you want more of?','ما الجولات التي نزيد منها؟',{options:o(['Saturday Social Ride','جولة السبت الاجتماعية'],['Weekday evening rides','جولات مساء أيام الأسبوع'],['Long rides','الجولات الطويلة'],['Beginner rides','جولات المبتدئين']),other:true}),
    q('long','One thing that would make the Community better','شيء واحد يجعل المجتمع أفضل')]};
}
function _svsNew(){if(_svsRo()){_roRefusal();return;}
  const b=(k,nm,sub)=>`<button type="button" class="svs-tpl" data-tpl="${k}" data-on-click="${_on('_svsNewGo',k)}"><b>${esc(t(nm))}</b><span class="am-meta">${esc(t(sub))}</span></button>`;
  _svsPop('new',t('svsNew'),`<div class="svs-tpls">${b('','svsTplBlank','svsTplBlankSub')}${b('nps','svsTplNps','svsTplNpsSub')}${b('ride','svsTplRide','svsTplRideSub')}${b('pulse','svsTplPulse','svsTplPulseSub')}</div>`);}
function _svsNewGo(k){
  _svsPopClose();const C=_svsCur(null,'questions');C.d.split=false;C.ver=C.pv.ver='other';
  if(k){const T=_svsTpl(k);C.d.def.title=T.title;C.d.def.versions.other.questions=T.qs;}
  _svsTop();_svsPaint();
}
async function _svsDup(id){
  if(_svsRo()){_roRefusal();return;}const x=_svsGet(id),A=_svs();if(!x||A.wr)return;
  const d=_svsClean(_svsDraft(x));d.status='draft';d.featured=false;d.opens_at=d.closes_at=null;const cp=t('svsCopyOf');['en','ar'].forEach(l=>{if(d.def.title[l])d.def.title[l]=cp.replace('{0}',d.def.title[l]);});
  A.wr=true;let w;try{w=await sb.from('surveys').insert(d).select('*');}catch(e){w={error:e};}A.wr=false;if(_writeErr(w,'survey copy'))return;
  const msg=_lgw(()=>t('svsDuped').replace('{0}',_svsTitle(x)));logAction(msg,{k:'surveys',e:'surveys',id:String(((w.data||[])[0]||{}).id||'')});toast(msg,'success');_svsLoad(true);
}
async function _svsDel(id){
  if(_svsRo()){_roRefusal();return;}const x=_svsGet(id),A=_svs();if(!x||A.wr)return;
  if((x.n_done|0)+(x.n_partial|0)>0){toast(t('svsDelHas'),'error');return;}
  if(A.sure!=='del|'+id){A.sure='del|'+id;_svsPaint();return;}
  // answers that came in since the list was read: the counts are read again first (bug hunt 2026-12-09), and the
  // database's own refusal (SURVEY_HAS_ANSWERS) is said in the same words
  A.sure='';A.wr=true;let w;try{
    const c=await sb.rpc('staff_survey_list'),y=c&&!c.error&&Array.isArray(c.data)?c.data.find(z=>String(z.id)===String(id)):null;
    if(c&&!c.error&&Array.isArray(c.data)){A.list=c.data;A.at=Date.now();}
    if(y&&(y.n_done|0)+(y.n_partial|0)>0)w={has:true};else if(c&&!c.error&&Array.isArray(c.data)&&!y)w={gone:true};else w=await sb.from('surveys').delete().eq('id',id).select('id');
  }catch(e){w={error:e};}A.wr=false;
  if(w&&w.gone){_svsPaint();return;} // a peer deleted it meanwhile: the fresh list says so
  if(w&&(w.has||(w.error&&/SURVEY_HAS_ANSWERS/.test(String(w.error.message||''))))){toast(t('svsDelHas'),'error');_svsLoad(true);_svsPaint();return;}
  if(_writeErr(w,'survey delete'))return;
  if(!w||!w.data||!w.data.length){_roRefusal();_svsLoad(true);_svsPaint();return;} // no row was deleted: never Deleted (full review 2026-12-22)
  const msg=_lgw(()=>t('svsDeleted').replace('{0}',_svsTitle(x)));logAction(msg,{k:'surveys',e:'surveys',id:String(id)});toast(msg,'success');_svsLoad(true);
}
async function _svsCopyLink(id){const u=_svsUrl(id);try{await navigator.clipboard.writeText(u);toast(t('svsLinkCopied'),'success');}catch(e){toast(u,'info');}}
function _svsSetF(v){_svs().f=String(v||'');_svsPaint();}
function _svsQIn(v){_svs().q=String(v||'');const l=document.getElementById('svs-list');if(l)l.innerHTML=_svsListHtml();}
// A line of the sent answers per day (the last 30): the list's small picture, its numbers in the name.
function _svsSpark(days){
  const ks=Object.keys(days||{}).sort();if(!ks.length)return'';
  const t1=Date.parse(ks[ks.length-1]+'T00:00:00Z'),v=[];for(let i=29;i>=0;i--)v.push(days[new Date(t1-i*864e5).toISOString().slice(0,10)]|0);
  const mx=Math.max(1,...v),pts=v.map((n,i)=>`${_svsR(2+i*96/29,1)},${_svsR(26-n/mx*22,1)}`).join(' ');
  return`<svg class="svs-spark" viewBox="0 0 100 30" width="100" height="30" role="img" aria-label="${esc(t('svsSparkL').replace('{0}',v.reduce((s,n)=>s+n,0)).replace('{1}',mx))}"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function _svsDates(x){const a=x.opens_at?fmtStamp(x.opens_at):'',b=x.closes_at?fmtStamp(x.closes_at):'';return a||b?`${a||t('svsNoStart')} – ${b||t('svsNoEnd')}`:'';}
function _svsListHtml(){
  const A=_svs(),ro=_svsRo(),q=A.q.trim().toLowerCase();
  const rows=(A.list||[]).filter(x=>(!A.f||_svsState(x)===A.f)&&(!q||_sxHit([_svsTx((x.def||{}).title,'en'),_svsTx((x.def||{}).title,'ar')],q)));
  if(!rows.length)return _emptyState(esc(t((A.list||[]).length?'svsNoMatch':'svsEmpty')),{icon:'clip'});
  return rows.map(x=>{const st=_svsState(x),id=x.id,done=x.n_done|0,part=x.n_partial|0,seen=x.n_seen|0?Math.max(x.n_seen|0,x.n_opened|0,done+part):0,del=A.sure==='del|'+id,dt=_svsDates(x);
    return`<div class="ca-row svs-row" data-sid="${esc(String(id))}"><div class="svs-row-top"><div class="svs-grow"><button type="button" class="svs-name" data-on-click="${_on('_svsOpen',id,done+part?'results':'questions')}"><bdi>${esc(_svsTitle(x))}</bdi></button>
        <div class="svs-marks">${_pill(SVS_TONE[st],esc(t(SVS_ST[st])),'svs-st')}${x.featured?_pill('warning',esc(t('svsFeatured')),'svs-feat'):''}<span class="am-meta">${esc(t(SVS_AUD[x.audience]||'svsAudAll'))}${x.split?' · '+esc(t('svsTwoVer')):''}</span></div>
        ${dt?`<div class="am-meta svs-dates">${esc(dt)}</div>`:''}</div>${_svsSpark(x.days)}</div>
      <div class="svs-nums"><span><b class="num">${done}</b> ${esc(t('svsNDone'))}</span><span><b class="num">${part}</b> ${esc(t('svsNPartial'))}</span>${seen?`<span><b class="num">${Math.round(_svsPct(done,seen))}%</b> ${esc(t('svsRateSeen').replace('{0}',seen))}</span>`:''}</div>
      <div class="ca-actions"><button type="button" class="btn-sm btn-primary svs-open" data-on-click="${_on('_svsOpen',id,'questions')}">${esc(t(ro?'svsView':'svsEdit'))}</button><button type="button" class="btn-sm btn-secondary svs-res" data-on-click="${_on('_svsOpen',id,'results')}">${esc(t('svsTabResults'))}</button>
        <button type="button" class="btn-sm btn-secondary svs-prev" data-on-click="${_on('_svsPrevOpen',id)}">${esc(t('svsPreview'))}</button><button type="button" class="btn-sm btn-secondary svs-link" data-on-click="${_on('_svsCopyLink',id)}">${esc(t('svsCopyLink'))}</button>
        ${ro?'':`<button type="button" class="btn-sm btn-secondary svs-dup" data-on-click="${_on('_svsDup',id)}">${esc(t('svsDup'))}</button><button type="button" class="btn-sm ${del?'btn-red':'btn-muted'} svs-del" data-on-click="${_on('_svsDel',id)}">${esc(t(del?'svsSure':'deleteBtn'))}</button>`}</div></div>`;}).join('');
}
function _svsListBody(){
  const A=_svs();if(!A.list)return A.err?_loadErr(esc(t('svsLoadErr')),_on('_svsReload')):skeletonList();
  const n=k=>(A.list||[]).filter(x=>!k||_svsState(x)===k).length,pill=(f,l)=>`<button type="button" class="filter-pill${A.f===f?' active':''}" aria-pressed="${A.f===f}" data-on-click="${_on('_svsSetF',f)}">${esc(l)}${_cnt(n(f))}</button>`;
  return`<div class="filter-bar">${listToolbar({key:'svs',q:{v:A.q,fn:_on('_svsQIn',_P('value')),ph:t('svsSearch')},pills:pill('',t('filterAll'))+pill('open',t('svsStOpen'))+pill('sched',t('svsStSched'))+pill('draft',t('svsStDraft'))+pill('closed',t('svsStClosed')),
    extra:_svsRo()?'':`<button type="button" class="btn-sm btn-primary svs-new" data-on-click="${_on('_svsNew')}">${esc(t('svsNew'))}</button>`})}</div><div class="ca-list" id="svs-list">${_svsListHtml()}</div>`;
}
// ── A centred pop-up of the section's own (the type picker, an answer sheet, Clear all, the list's preview) ──
const SVS_POPC={new:'svs-pop-new',types:'svs-pop-types',prev:'svs-pop-prev',sheet:'svs-pop-sheet',clear:'svs-pop-clear'};
function _on_svsPop_1(event,el){if(event.target===el)_svsPopClose();}
function _svsPop(kind,title,body){
  const m=document.getElementById('confirm-modal');if(!m)return;m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_svsPop_1',_EV,_EL)}"><div class="confirm-box svs-pop ${SVS_POPC[kind]||''}" role="dialog" aria-modal="true" aria-labelledby="svs-pop-t">
    <div class="svs-pop-h"><div id="svs-pop-t" class="chrome-dt">${esc(title)}</div><button type="button" data-on-click="${_on('_svsPopClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-x x-close">&times;</button></div>${body}</div></div>`;
}
function _svsPopClose(){const A=_svs();A.pop=null;if(A.cur)A.cur.rv.open=null;closeConfirm();}
// ── The editor's fields ──
function _svsFid(path){return'svs-'+path.replace(/[^a-z0-9]+/gi,'-');}
function _svsQGet(ver,id){const C=_svs().cur;return C?(C.d.def.versions[ver].questions||[]).find(q=>q.id===id)||null:null;}
function _svsRef(path){
  const p=path.split('.');let o=_svs().cur.d;
  if(p[0]==='q'){o=_svsQGet(p[1],p[2]);if(!o)return null;p.splice(0,3);
    if(p[0]==='o'){const op=(o.options||[]).find(x=>x.id===p[1]);return op?[op.label||(op.label={}),p[2]]:null;}
    if(p[0]==='pl'){const L=o.labels||(o.labels=[]),i=+p[1];while(L.length<=i)L.push({en:'',ar:''});return[L[i],p[2]];}}
  for(let i=0;i<p.length-1;i++)o=o[p[i]]&&typeof o[p[i]]==='object'?o[p[i]]:(o[p[i]]={});
  return[o,p[p.length-1]];
}
// kind: t text (the preview and the advice repaint, the form stays), n number, c checkbox, s select (the form repaints).
// Anonymous is locked on by the database once anyone has answered, so it is here too.
function _svsIn(path,el,kind){
  if(_svsRo())return;const C0=_svs().cur;if(path==='settings.anonymous'&&C0.row&&(C0.row.settings||{}).anonymous&&_svsAnsN()>0)return;const r=_svsRef(path);if(!r)return;let v=kind==='c'?!!el.checked:el.value;
  if(kind==='n'){v=String(v).trim()===''?null:Number(_asciiDigits(String(v)));if(v!=null&&!isFinite(v))v=null;}
  if(kind==='d')v=_svsIso(v);
  if(kind==='b')v=v==='1';
  r[0][r[1]]=v;if(kind==='t'||kind==='n'||kind==='d')_svsSoft();else _svsPaint();
}
function _svsSoft(){
  const C=_svs().cur;if(!C)return;const set=(id,h)=>{const n=document.getElementById(id);if(n)n.innerHTML=h;};
  set('svs-pv',_svsPvHtml());set('svs-checks',_svsChecksHtml());
  const m=document.getElementById('svs-dirty');if(m)m.hidden=!_svsDirty();
  if(C.openQ){const[ver,id]=C.openQ.split('|'),q=_svsQGet(ver,id),n=document.querySelector(`#tab-surveys .svs-q[data-qid="${CSS.escape(id)}"] .svs-q-lbl`);if(n&&q)n.textContent=_svsTx(q.label,_svsL())||t('svsNoLabel');}
}
function _svsOff(){return _svsRo()?' disabled':'';}
function _svsF2(path,lbl,o,x){
  x=x||{};const id=_svsFid(path),off=_svsOff(),one=l=>{const v=esc(String((o||{})[l]||'')),a=`id="${id}-${l}" maxlength="${x.max||200}"${l==='ar'?' dir="rtl" lang="ar"':' dir="ltr" lang="en"'}${x.ph?` placeholder="${esc(x.ph[l==='ar'?1:0]||'')}"`:''}${off} data-on-input="${_on('_svsIn',path+'.'+l,_EL,'t')}"`;
    const nm=esc(lbl+(l==='ar'?' AR':' EN'));return`<div class="form-group"><label for="${id}-${l}">${esc(lbl)} <span class="label-hint">${l==='ar'?'AR':'EN'}</span></label>${x.area?`<textarea rows="${x.area}" aria-label="${nm}" ${a}>${v}</textarea>`:`<input type="text" aria-label="${nm}" value="${v}" ${a}>`}</div>`;};
  return`<div class="svs-f2">${one('en')}${one('ar')}</div>`;
}
function _svsSw(path,lbl,on,hint,lock){const id=_svsFid(path);return`<label class="vm-switch svs-sw" for="${id}"><input type="checkbox" class="web-toggle" role="switch" id="${id}"${on?' checked':''}${lock?' disabled':_svsOff()} data-on-change="${_on('_svsIn',path,_EL,'c')}"><span><b>${esc(lbl)}</b>${hint?`<span class="am-meta vm-block">${esc(hint)}</span>`:''}</span></label>`;}
function _svsSel(path,lbl,val,opts,kind){const id=_svsFid(path);return`<div class="form-group"><label for="${id}">${esc(lbl)}</label><select id="${id}"${_svsOff()} data-on-change="${_on('_svsIn',path,_EL,kind||'s')}">${opts.map(([v,l])=>`<option value="${esc(String(v))}"${String(val==null?'':val)===String(v)?' selected':''}>${esc(l)}</option>`).join('')}</select></div>`;}
function _svsNumF(path,lbl,val,x){x=x||{};const id=_svsFid(path);return`<div class="form-group"><label for="${id}">${esc(lbl)}</label><input id="${id}" type="text" data-num inputmode="numeric" min="${x.min==null?0:x.min}" max="${x.max||9999}" step="1" value="${val==null?'':esc(String(val))}"${x.ph!=null?` placeholder="${esc(String(x.ph))}"`:''}${_svsOff()} data-on-input="${_on('_svsIn',path,_EL,'n')}"></div>`;}
// ── Questions ──
function _svsVer(v){const C=_svs().cur;if(!C)return;C.ver=v;C.pv.ver=v;C.pv.step=0;C.openQ='';C.sure='';_svsPaint();}
function _svsSplit(el){
  const C=_svs().cur;if(!C||_svsRo())return;const on=!!el.checked,V=C.d.def.versions;
  // one list becomes Everyone else's; turning two back into one keeps Everyone else's (the members' list stays stored)
  C.d.split=on;if(on&&!V.member.questions.length&&V.other.questions.length)V.member.questions=JSON.parse(JSON.stringify(V.other.questions));
  C.ver=C.pv.ver=on?'member':'other';C.openQ='';_svsPaint();
}
function _svsQList2(){const C=_svs().cur;return C.d.def.versions[C.d.split?C.ver:'other'].questions;}
function _svsVerNow(){const C=_svs().cur;return C.d.split?C.ver:'other';}
function _svsAddOpen(){
  if(_svsRo()){_roRefusal();return;}
  _svsPop('types',t('svsAddQ'),`<div class="svs-types">${SVS_TYPES.map(k=>`<button type="button" class="svs-type" data-type="${k}" data-on-click="${_on('_svsAdd',k)}">${_svsMini(k)}<b>${esc(t(SVS_TY[k]))}</b></button>`).join('')}</div>`);
}
function _svsAdd(type){const C=_svs().cur;if(!C||!SVS_TYPES.includes(type))return;_svsPopClose();const q=_svsQNew(type);_svsQList2().push(q);C.openQ=_svsVerNow()+'|'+q.id;C.pv.step=_svsQList2().length;_svsPaint();const f=document.getElementById(_svsFid(`q.${_svsVerNow()}.${q.id}.label`)+'-en');if(f)try{f.focus();}catch(_){}}
function _svsWarn(go){if(_svsAnsN()>0)confirmDialog({title:t('svsWarnT'),body:esc(_tnk('svsWarnB',_svsAnsN()).replace('{0}',_svsAnsN())),confirmLabel:esc(t('svsWarnGo')),confirmClass:'btn-red',onConfirm:go});else go();}
function _svsQAct(act,id){
  const C=_svs().cur;if(!C)return;const ver=_svsVerNow(),L=_svsQList2(),i=L.findIndex(q=>q.id===id);if(i<0)return;
  if(act==='open'){C.openQ=C.openQ===ver+'|'+id?'':ver+'|'+id;C.sure='';C.pv.step=i+1;_svsPaint();return;}
  if(_svsRo()){_roRefusal();return;}
  if(act==='up'||act==='down'){const j=i+(act==='up'?-1:1);if(j<0||j>=L.length)return;
    // the lower of the two goes above the other: a condition it hangs on that one cannot stay, and is asked about first (full review 2026-12-22: it was dropped at Save without a word)
    const lo=L[Math.max(i,j)],brk=!!lo.show_if&&lo.show_if.q===L[Math.min(i,j)].id,go=()=>{if(brk)delete lo.show_if;[L[i],L[j]]=[L[j],L[i]];};
    if(brk){confirmDialog({title:t('svsIfMoveT'),body:esc(t('svsIfMoveB')),confirmLabel:esc(t('svsWarnGo')),confirmClass:'btn-red',onConfirm:()=>{go();_svsPaint();}});return;}
    go();}
  else if(act==='dup'){const c=JSON.parse(JSON.stringify(L[i]));c.id=_svsId('q');(c.options||[]).forEach(o=>{o.id=_svsId('o');});delete c.show_if;L.splice(i+1,0,c);C.openQ=ver+'|'+c.id;}
  else if(act==='copy'){const o=ver==='member'?'other':'member',T=C.d.def.versions[o].questions,c=JSON.parse(JSON.stringify(L[i])),k=T.findIndex(q=>q.id===id);if(k>=0)T[k]=c;else T.push(c);toast(t('svsCopied1'),'success');}
  else if(act==='del'){if(C.sure!=='del|'+id){C.sure='del|'+id;_svsPaint();return;}C.sure='';_svsWarn(()=>{const k=L.findIndex(q=>q.id===id);if(k>=0)L.splice(k,1);if(C.openQ===ver+'|'+id)C.openQ='';_svsPaint();});return;}
  _svsPaint();
  const b=document.querySelector(`#tab-surveys .svs-q[data-qid="${CSS.escape(id)}"] [data-act="${act}"]`);if(b&&!b.disabled)try{b.focus({preventScroll:true});}catch(_){}
}
function _svsCopyAll(){
  const C=_svs().cur;if(!C||_svsRo())return;const ver=_svsVerNow(),o=ver==='member'?'other':'member',go=()=>{C.d.def.versions[ver].questions=JSON.parse(JSON.stringify(C.d.def.versions[o].questions));C.sure='';C.openQ='';_svsPaint();};
  if(_svsQList2().length&&C.sure!=='copyall'){C.sure='copyall';_svsPaint();return;}
  go();
}
function _svsQType(id,type){
  const q=_svsQGet(_svsVerNow(),id);if(!q||!SVS_TYPES.includes(type)||q.type===type)return;
  const el=document.getElementById(_svsFid(`q.${_svsVerNow()}.${id}.type`));
  if(_svsAnsN()>0&&el)el.value=q.type; // stays as it was until the warning is answered
  _svsWarn(()=>{const n=_svsQNew(type),keep={id:q.id,label:q.label,help:q.help,required:type==='note'?false:q.required,show_if:q.show_if};if(SVS_OPTED.includes(type)&&Array.isArray(q.options))keep.options=q.options;
    Object.keys(q).forEach(k=>delete q[k]);Object.assign(q,n,keep);if(!q.show_if)delete q.show_if;_svsPaint();});
}
function _svsOpt(id,act,oid){
  const C=_svs().cur,q=_svsQGet(_svsVerNow(),id);if(!C||!q||_svsRo())return;const L=q.options||(q.options=[]),i=L.findIndex(o=>o.id===oid);
  if(act==='add'){const o={id:_svsId('o'),label:{en:'',ar:''}};L.push(o);_svsPaint();const f=document.getElementById(_svsFid(`q.${_svsVerNow()}.${id}.o.${o.id}`)+'-en');if(f)try{f.focus();}catch(_){}return;}
  if(i<0)return;
  if(act==='up'||act==='down'){const j=i+(act==='up'?-1:1);if(j<0||j>=L.length)return;[L[i],L[j]]=[L[j],L[i]];_svsPaint();return;}
  if(act==='del')_svsWarn(()=>{const k=L.findIndex(o=>o.id===oid);if(k>=0)L.splice(k,1);_svsPaint();});
}
function _svsPreset(id,lo,hi){const q=_svsQGet(_svsVerNow(),id);if(!q||_svsRo())return;_svsWarn(()=>{q.min=lo;q.max=hi;_svsPaint();});}
function _svsPl(id,el){const q=_svsQGet(_svsVerNow(),id);if(!q||_svsRo())return;if(el.checked)q.labels=q.labels&&q.labels.length?q.labels:[{en:'',ar:''}];else delete q.labels;_svsPaint();}
// show_if: the earlier question, then its answers (a choice) or a number at least / at most.
function _svsIf(id,k,v,el){
  const q=_svsQGet(_svsVerNow(),id);if(!q||_svsRo())return;
  if(k==='q'){if(!v)delete q.show_if;else q.show_if={q:v};}
  else if(!q.show_if)return;
  else if(k==='any'){const a=new Set(q.show_if.any||[]);if(el.checked)a.add(v);else a.delete(v);q.show_if.any=[...a];}
  else if(k==='op'){const n=q.show_if.gte!=null?q.show_if.gte:q.show_if.lte;delete q.show_if.gte;delete q.show_if.lte;q.show_if[v==='lte'?'lte':'gte']=n==null?0:n;}
  else if(k==='n'){const op=q.show_if.lte!=null?'lte':'gte',n=Number(_asciiDigits(String(el.value)));q.show_if[op]=isFinite(n)?n:0;_svsSoft();return;}
  _svsPaint();
}
function _svsIc(k){return`<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="svs-ic">${{up:'<path d="M6 14l6-6 6 6"/>',down:'<path d="M6 10l6 6 6-6"/>',dup:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',copy:'<path d="M4 12h14M13 6l6 6-6 6"/>',del:'<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>'}[k]||''}</svg>`;}
// A drawn miniature of each question type, for the type picker.
function _svsMini(k){
  const ln=(x,y,w)=>`<path d="M${x} ${y}h${w}"/>`,dot=(x,y,on)=>`<circle cx="${x}" cy="${y}" r="3.2"${on?' fill="currentColor"':''}/>`,box=(x,y,on)=>`<rect x="${x-3}" y="${y-3}" width="6.4" height="6.4" rx="1.4"${on?' fill="currentColor"':''}/>`;
  const star=(x,on)=>`<path d="M${x} 11l2 4.2 4.6.6-3.4 3.2.9 4.5-4.1-2.3-4.1 2.3.9-4.5-3.4-3.2 4.6-.6Z"${on?' fill="currentColor"':''}/>`;
  const g={single:dot(8,9,1)+ln(15,9,34)+dot(8,18)+ln(15,18,26)+dot(8,27)+ln(15,27,30),multi:box(8,9,1)+ln(15,9,34)+box(8,18,1)+ln(15,18,26)+box(8,27)+ln(15,27,30),
    dropdown:'<rect x="5" y="11" width="54" height="14" rx="4"/><path d="M47 16l4 4 4-4"/>'+ln(11,18,22),yesno:'<rect x="5" y="11" width="25" height="14" rx="7" fill="currentColor" fill-opacity=".25"/><rect x="34" y="11" width="25" height="14" rx="7"/>'+ln(13,18,9)+ln(42,18,9),
    scale:[0,1,2,3,4].map(i=>`<circle cx="${10+i*11}" cy="16" r="4.2"${i===3?' fill="currentColor"':''}/>`).join('')+ln(6,28,10)+ln(48,28,10),nps:[0,1,2,3,4,5,6,7,8,9,10].map(i=>`<rect x="${4+i*5.2}" y="13" width="4" height="10" rx="1"${i>8?' fill="currentColor"':''}/>`).join(''),
    stars:[0,1,2,3,4].map(i=>`<g transform="translate(${i*11.5-2} 1) scale(.62)">${star(14,i<4)}</g>`).join(''),text:'<rect x="5" y="11" width="54" height="14" rx="4"/>'+ln(11,18,18),long:'<rect x="5" y="5" width="54" height="26" rx="4"/>'+ln(11,12,40)+ln(11,18,34)+ln(11,24,22),
    number:'<rect x="5" y="11" width="54" height="14" rx="4"/><path d="M13 15v6M19 15h3v3h-3v3h3M27 15h3v6h-3M27 18h3"/>',rank:ln(18,9,30)+ln(18,18,30)+ln(18,27,30)+'<path d="M8 7v4M7 16h2v2H7v2h2M7 25h2v4H7M7 27h2M54 12l3-4 3 4M54 24l3 4 3-4"/>',note:ln(8,10,48)+ln(8,16,48)+ln(8,22,48)+ln(8,28,28)};
  return`<svg aria-hidden="true" class="svs-mini" viewBox="0 0 64 36" width="64" height="36" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${g[k]||''}</svg>`;
}
function _svsQBody(q,i,L){
  const ver=_svsVerNow(),p=`q.${ver}.${q.id}`,off=_svsOff(),ty=q.type,ro=_svsRo();let x='';
  if(SVS_OPTED.includes(ty)){
    x+=`<fieldset class="svs-opts"><legend>${esc(t('svsOptions'))}</legend>${(q.options||[]).map((o,k)=>{const id=_svsFid(`${p}.o.${o.id}`),nm=t('svsOptN').replace('{0}',k+1),b=(a,ic,dis)=>`<button type="button" class="svs-ib"${dis||ro?' disabled':''} aria-label="${esc(t(a==='up'?'svsUp':a==='down'?'svsDown':'svsRemove')+' '+nm)}" data-on-click="${_on('_svsOpt',q.id,a,o.id)}">${_svsIc(ic)}</button>`;
      return`<div class="svs-opt" data-oid="${esc(o.id)}"><input type="text" id="${id}-en" maxlength="120" dir="ltr" lang="en" aria-label="${esc(nm)} EN" placeholder="${esc(nm)} EN" value="${esc(o.label.en||'')}"${off} data-on-input="${_on('_svsIn',`${p}.o.${o.id}.en`,_EL,'t')}"><input type="text" id="${id}-ar" maxlength="120" dir="rtl" lang="ar" aria-label="${esc(nm)} AR" placeholder="${esc(nm)} AR" value="${esc(o.label.ar||'')}"${off} data-on-input="${_on('_svsIn',`${p}.o.${o.id}.ar`,_EL,'t')}">${b('up','up',!k)}${b('down','down',k===q.options.length-1)}${b('del','x')}</div>`;}).join('')}
      ${ro?'':`<button type="button" class="btn-sm btn-secondary svs-opt-add" data-on-click="${_on('_svsOpt',q.id,'add','')}">${esc(t('svsAddOpt'))}</button>`}</fieldset><div class="svs-sws">`;
    if(ty!=='rank')x+=_svsSw(p+'.other',t('svsOther'),q.other)+_svsSw(p+'.shuffle',t('svsShuffle'),q.shuffle);
    if(ty!=='rank')x+=_svsSw(p+'.pnts',t('svsPnts'),q.pnts);
    x+='</div>';if(ty==='multi'||ty==='rank')x+=`<div class="svs-f2">${_svsNumF(p+'.max',t('svsMaxPicks'),q.max||null,{min:0,max:99,ph:t('svsNoLimit')})}</div>`;
  }
  if(ty==='yesno')x+=`<div class="svs-sws">${_svsSw(p+'.pnts',t('svsPnts'),q.pnts)}</div>`;
  if(ty==='scale'){
    const lo=_svsInt(q.min,1),hi=_svsInt(q.max,5),pre=(a,b)=>`<button type="button" class="filter-pill${lo===a&&hi===b?' active':''}" aria-pressed="${lo===a&&hi===b}"${off} data-on-click="${_on('_svsPreset',q.id,a,b)}"><span dir="ltr">${a}–${b}</span></button>`;
    x+=`<div class="svs-seg" role="group" aria-label="${esc(t('svsRange'))}"><span class="am-meta">${esc(t('svsRange'))}</span>${pre(1,5)}${pre(1,7)}${pre(0,10)}</div>${_svsF2(p+'.lo',t('svsLo'),q.lo,{max:60})}${_svsF2(p+'.hi',t('svsHi'),q.hi,{max:60})}
      <label class="vm-switch svs-sw"><input type="checkbox" class="web-toggle" role="switch" id="${_svsFid(p+'.pl')}"${q.labels?' checked':''}${off} data-on-change="${_on('_svsPl',q.id,_EL)}"><span><b>${esc(t('svsPointLabels'))}</b></span></label>`;
    if(q.labels)for(let v=lo;v<=hi;v++)x+=_svsF2(`${p}.pl.${v-lo}`,String(v),q.labels[v-lo],{max:40});
  }
  if(ty==='text'||ty==='long')x+=`<div class="svs-f2">${_svsNumF(p+'.maxlen',t('svsMaxLen'),q.maxlen||null,{min:1,max:ty==='text'?200:2000,ph:ty==='text'?200:2000})}</div>`;
  if(ty==='number')x+=`<div class="svs-f2">${_svsNumF(p+'.min',t('svsNumMin'),q.min,{min:-1e9,max:1e9})}${_svsNumF(p+'.max',t('svsNumMax'),q.max,{min:-1e9,max:1e9})}</div>`;
  // shown only if: an earlier question that takes a pick or a number
  const src=L.slice(0,i).filter(s=>SVS_PICK.includes(s.type)||SVS_NUM.includes(s.type)),c=q.show_if,sq=c&&src.find(s=>s.id===c.q),sid=_svsFid(p+'.if');
  let cond='';
  if(src.length||c){
    cond=`<div class="svs-if"><div class="form-group"><label for="${sid}">${esc(t('svsShowIf'))}</label><select id="${sid}"${off} data-on-change="${_on('_svsIf',q.id,'q',_P('value'))}"><option value="">${esc(t('svsAlways'))}</option>${src.map(s=>`<option value="${esc(s.id)}"${c&&c.q===s.id?' selected':''}>${esc((L.indexOf(s)+1)+'. '+(_svsTx(s.label,_svsL())||t(SVS_TY[s.type])))}</option>`).join('')}</select></div>`;
    if(sq&&SVS_PICK.includes(sq.type)){const os=[..._svsOpts(sq),...(sq.pnts?[{id:'pnts'}]:[])];cond+=`<fieldset class="svs-any"><legend>${esc(t('svsIfAny'))}</legend>${os.map(o=>`<label class="svs-chk"><input type="checkbox" value="${esc(o.id)}"${(c.any||[]).includes(o.id)?' checked':''}${off} data-on-change="${_on('_svsIf',q.id,'any',o.id,_EL)}"><span>${esc(_svsOptLbl(sq,o,_svsL()))}</span></label>`).join('')}</fieldset>`;}
    else if(sq){const op=c.lte!=null?'lte':'gte';cond+=`<div class="svs-ifn"><select aria-label="${esc(t('svsIfOp'))}"${off} data-on-change="${_on('_svsIf',q.id,'op',_P('value'))}"><option value="gte"${op==='gte'?' selected':''}>${esc(t('svsIfGte'))}</option><option value="lte"${op==='lte'?' selected':''}>${esc(t('svsIfLte'))}</option></select><input type="text" data-num inputmode="numeric" id="${sid}-n" aria-label="${esc(t('svsIfNum'))}" step="1" value="${esc(String(c[op]==null?'':c[op]))}"${off} data-on-input="${_on('_svsIf',q.id,'n','',_EL)}"></div>`;}
    cond+='</div>';
  }
  return`<div class="svs-q-body">${_svsSel(p+'.type',t('svsType'),ty,SVS_TYPES.map(k=>[k,t(SVS_TY[k])])).replace(/data-on-change="[^"]*"/,`data-on-change="${_on('_svsQType',q.id,_P('value'))}"`)}
    ${_svsF2(p+'.label',t(ty==='note'?'svsNoteText':'svsQLabel'),q.label,{max:300,area:ty==='note'?3:0})}${ty==='note'?'':_svsF2(p+'.help',t('svsHelp'),q.help,{max:300})}
    ${ty==='note'?'':`<div class="svs-sws">${_svsSw(p+'.required',t('svsRequired'),q.required)}</div>`}${x}${cond}</div>`;
}
function _svsOptLbl(q,o,l){return o.id==='yes'?t('svsYes'):o.id==='no'?t('svsNo'):o.id==='other'?t('svsOtherL'):o.id==='pnts'?t('svsPntsL'):_svsTx(o.label,l)||o.id;}
function _svsChecksHtml(){
  const C=_svs().cur,ck=_svsChecks(C.d);if(!ck.length)return'';
  return`<h3 class="svs-h3">${esc(t('svsChecksT'))}</h3><ul class="svs-cks">${ck.map(c=>`<li class="svs-ck" data-ck="${c.k}">${C.d.split?`<span class="svs-ck-v">${esc(t(c.ver==='member'?'svsVerMember':'svsVerOther'))}</span> `:''}${c.i?`<b>${esc(t('svsQn').replace('{0}',c.i))}</b> `:''}${esc(t(SVS_CHK[c.k]))}</li>`).join('')}</ul>`;
}
function _svsQuestionsHtml(){
  const C=_svs().cur,d=C.d,ro=_svsRo(),ver=_svsVerNow(),L=_svsQList2(),sid=_svsFid('split');
  const vt=k=>`<button type="button" class="filter-pill${C.ver===k?' active':''}" aria-pressed="${C.ver===k}" data-ver="${k}" data-on-click="${_on('_svsVer',k)}">${esc(t(k==='member'?'svsVerMember':'svsVerOther'))}${_cnt(d.def.versions[k].questions.length)}</button>`;
  const rows=L.map((q,i)=>{const open=C.openQ===ver+'|'+q.id,del=C.sure==='del|'+q.id,nm=t('svsQn').replace('{0}',i+1),b=(a,ic,lbl,dis)=>`<button type="button" class="svs-ib${a==='del'&&del?' svs-ib-sure':''}" data-act="${a}"${dis?' disabled':''} aria-label="${esc(lbl+' '+nm)}" title="${esc(lbl)}" data-on-click="${_on('_svsQAct',a,q.id)}">${a==='del'&&del?esc(t('svsSure')):_svsIc(ic)}</button>`;
    const both=d.split&&d.def.versions[ver==='member'?'other':'member'].questions.some(x=>x.id===q.id);
    return`<li class="svs-q${open?' open':''}" data-qid="${esc(q.id)}"><div class="svs-q-h"><button type="button" class="svs-q-t" aria-expanded="${open}" data-on-click="${_on('_svsQAct','open',q.id)}"><span class="svs-q-n num">${i+1}</span><span class="svs-q-main"><span class="svs-q-lbl">${esc(_svsTx(q.label,_svsL())||t('svsNoLabel'))}</span>
        <span class="am-meta">${esc(t(SVS_TY[q.type]))}${q.required?' · '+esc(t('svsRequired')):''}${_svsIfOk(q,L)?' · '+esc(t('svsCond')):''}${both?' · '+esc(t('svsBoth')):''}</span></span></button>
      ${ro?'':`<span class="svs-q-acts">${b('up','up',t('svsUp'),!i)}${b('down','down',t('svsDown'),i===L.length-1)}${b('dup','dup',t('svsDup'))}${d.split?b('copy','copy',t('svsCopyTo')):''}${b('del','del',t('deleteBtn'))}</span>`}</div>${open?_svsQBody(q,i,L):''}</li>`;}).join('');
  return`<label class="vm-switch svs-sw svs-split" for="${sid}"><input type="checkbox" class="web-toggle" role="switch" id="${sid}"${d.split?' checked':''}${_svsOff()} data-on-change="${_on('_svsSplit',_EL)}"><span><b>${esc(t('svsSplit'))}</b></span></label>
    ${d.split?`<div class="svs-seg svs-vers" role="group" aria-label="${esc(t('svsSplit'))}">${vt('member')}${vt('other')}${ro?'':`<button type="button" class="btn-sm ${C.sure==='copyall'?'btn-red':'btn-muted'} svs-copyall" data-on-click="${_on('_svsCopyAll')}">${esc(t(C.sure==='copyall'?'svsSure':'svsCopyAll'))}</button>`}</div>`:''}
    ${L.length?`<ol class="svs-qs">${rows}</ol>`:_emptyState(esc(t('svsNoQ')),{icon:'clip'})}
    ${ro?'':`<div class="ca-actions"><button type="button" class="btn-sm btn-primary svs-addq" data-on-click="${_on('_svsAddOpen')}">${esc(t('svsAddQ'))}</button></div>`}
    <div id="svs-checks" class="svs-checks">${_svsChecksHtml()}</div>`;
}
// ── Texts ──
function _svsTextsHtml(){
  const C=_svs().cur,f=C.d.def,qs=_svsVerQs(C.d,C.pv.ver).filter(_svsAns),est=C.d.settings.est_min>0?C.d.settings.est_min:_svsEst(qs),g=(path,lbl,o,area,max)=>_svsF2('def.'+path,t(lbl),o,{area,max,ph:SVS_PH[path].map(x=>x.replace('{0}',qs.length).replace('{1}',est))});
  return`<h3 class="svs-h3">${esc(t('svsTxPage'))}</h3>${g('title','svsTxTitle',f.title,0,120)}${g('intro','svsTxIntro',f.intro,3,1000)}${g('thanks','svsTxThanks',f.thanks,3,1000)}
    <h3 class="svs-h3">${esc(t('svsTxCard'))}</h3>${g('card.kick','svsTxKick',f.card.kick,0,40)}${g('card.title','svsTxCardTitle',f.card.title,0,80)}${g('card.meta','svsTxMeta',f.card.meta,0,80)}
    <h3 class="svs-h3">${esc(t('svsTxPop'))}</h3>${g('pop.title','svsTxPopTitle',f.pop.title,0,80)}${g('pop.text','svsTxPopText',f.pop.text,3,300)}
    <h3 class="svs-h3">${esc(t('svsTxOutcome'))}</h3><p class="am-meta">${esc(t('svsTxOutcomeSub'))}</p>${g('outcome','svsTxOutcomeL',f.outcome,4,1500)}`;
}
// ── Settings ──
function _svsStatus(k){
  const C=_svs().cur;if(!C||_svsRo())return;const d=C.d;
  if(k==='open'&&d.status!=='open'){const miss=_svsMissing(d);C.miss=true;if(miss.length){C.sure='';_svsPaint();return;}if(C.sure!=='open'){C.sure='open';_svsPaint();return;}}
  C.sure='';d.status=k;_svsPaint();
}
function _svsSettingsHtml(){
  const C=_svs().cur,d=C.d,s=d.settings,A=_svs(),miss=_svsMissing(d),est=Math.max(...(d.split?['member','other']:['other']).map(v=>_svsEst(_svsVerQs(d,v))));
  const stb=k=>{const sure=k==='open'&&C.sure==='open';return`<button type="button" class="filter-pill${d.status===k?' active':''}${sure?' svs-sure':''}" aria-pressed="${d.status===k}" data-st="${k}"${_svsOff()} data-on-click="${_on('_svsStatus',k)}">${esc(sure?t('svsOpenSure'):t(SVS_ST[k]))}</button>`;};
  const other=(A.list||[]).find(x=>x.featured&&x.id!==C.id),dt=(k,lbl)=>{const id=_svsFid(k);return`<div class="form-group"><label for="${id}">${esc(t(lbl))}</label><input type="datetime-local" id="${id}" value="${esc(_svsLocal(d[k]))}"${_svsOff()} data-on-input="${_on('_svsIn',k,_EL,'d')}"></div>`;};
  return`<h3 class="svs-h3">${esc(t('colStatus'))}</h3><div class="svs-seg svs-status" role="group" aria-label="${esc(t('colStatus'))}">${stb('draft')}${stb('open')}${stb('closed')}</div>
    ${C.miss&&miss.length?`<div class="svs-miss" role="alert"><b>${esc(t('svsMissT'))}</b><ul>${miss.map(m=>`<li data-miss="${m.k}">${esc(t(SVS_MISS[m.k]).replace('{0}',m.i||''))}${m.ver&&d.split?' ('+esc(t(m.ver==='member'?'svsVerMember':'svsVerOther'))+')':''}</li>`).join('')}</ul></div>`:''}
    ${_svsSw('featured',t('svsFeatL'),d.featured,d.featured&&other?t('svsFeatReplace').replace('{0}',_svsTitle(other)):t('svsFeatHint'))}
    <div class="svs-f2">${dt('opens_at','svsOpens')}${dt('closes_at','svsCloses')}</div><p class="am-meta">${esc(t('svsRiyadh'))}</p>
    <div class="svs-f2">${_svsSel('audience',t('svsAudience'),d.audience,Object.keys(SVS_AUD).map(k=>[k,t(SVS_AUD[k])]))}</div>
    <h3 class="svs-h3">${esc(t('svsSetReach'))}</h3><div class="svs-sws">${_svsSw('settings.popup',t('svsSPopup'),s.popup)}${_svsSw('settings.card_after',t('svsSCardAfter'),s.card_after)}${_svsSw('settings.outcome_card',t('svsSOutcome'),s.outcome_card)}</div>
    <div class="svs-f2">${_svsSel('settings.pop_when',t('svsSPopWhen'),s.pop_when,[['home',t('svsPopHome')],['after_booking',t('svsPopBooked')]])}${_svsNumF('settings.pop_again_days',t('svsSPopAgain'),s.pop_again_days,{min:0,max:999})}
      ${_svsSel('settings.accent',t('svsSAccent'),s.accent||'',[['',t('svsAccDefault')],...SVS_ACCENTS.map(k=>[k,t(SVS_ACC[k])])])}</div>
    <h3 class="svs-h3">${esc(t('svsSetPage'))}</h3><div class="svs-f2">${_svsSel('settings.layout',t('svsSLayout'),s.layout,[['steps',t('svsLaySteps')],['page',t('svsLayPage')]])}${_svsSel('settings.progress',t('svsSProgress'),s.progress,[['count',t('svsProgCount')],['bar',t('svsProgBar')],['off',t('svsProgOff')]])}
      ${_svsNumF('settings.est_min',t('svsSEst'),s.est_min,{min:1,max:60,ph:est})}</div>
    <div class="svs-sws">${_svsSw('settings.back',t('svsSBack'),s.back)}${_svsSw('settings.autosave',t('svsSAutosave'),s.autosave)}${_svsSw('settings.allow_edit',t('svsSAllowEdit'),s.allow_edit)}${(lk=>_svsSw('settings.anonymous',t('svsSAnon'),lk||s.anonymous,t(lk?'svsSAnonLocked':'svsSAnonHint'),lk))(!!(C.row&&(C.row.settings||{}).anonymous)&&_svsAnsN()>0)}</div>
    <h3 class="svs-h3">${esc(t('svsSetResults'))}</h3><div class="svs-f2">${_svsNumF('settings.goal',t('svsSGoal'),s.goal,{min:1,max:1e6})}${_svsNumF('settings.min_n',t('svsSMinN'),s.min_n,{min:1,max:1000})}${_svsNumF('settings.warn_n',t('svsSWarnN'),s.warn_n,{min:1,max:10000})}</div>`;
}
const SVS_ACC={green:'svsAccGreen',black:'svsAccBlack',orange:'svsAccOrange',blue:'svsAccBlue',red:'svsAccRed',purple:'svsAccPurple'};
// ── Save: the one row, over the updated_at it was read with ──
async function _svsSave(){
  if(_svsRo()){_roRefusal();return;}const A=_svs(),C=A.cur;if(!C||C.busy)return;
  const up=_svsClean(C.d);
  if(up.status==='open'&&_svsMissing(up).length){C.miss=true;C.tab='settings';toast(t('svsMissT'),'error');_svsPaint();return;} // the status stays as staff set it: a failed check never unpublishes (bug hunt 2026-12-09)
  if(up.opens_at&&up.closes_at&&up.closes_at<=up.opens_at){toast(t('svsDatesBad'),'error');return;}
  if(_jsonbLen(up.def)>190000||_jsonbLen(up.settings)>19000){toast(t('svsTooBig'),'error');return;}
  C.busy=true;_svsPaint();
  let res;try{if(C.id==null)res=await sb.from('surveys').insert(up).select('*');else res=await sb.from('surveys').update(up).eq('id',C.id).eq('updated_at',C.row.updated_at).select('*');}catch(e){res={error:e};}
  C.busy=false;
  if(_writeErr(res,'survey save')){_svsPaint();return;}
  const w=Array.isArray(res.data)?res.data:[];
  if(!w.length){C.peer=true;toast(t('svsPeer'),'error');_svsPaint();return;} // a peer saved meanwhile: nothing was written
  const row=w[0],was=C.row;C.id=row.id;C.row=row;C.cnt={...(C.cnt||{}),...row};C.peer=false;C.miss=false;C.d=_svsDraft(row);C.d0=JSON.stringify(C.d);
  const msg=_lgw(()=>t(was?'svsSaved':'svsCreated').replace('{0}',_svsTitle(row)));logAction(msg,{k:'surveys',e:'surveys',id:String(row.id)});toast(msg,'success');
  delete A.res[row.id];A.at=0;_svsLoad(true);_svsPaint();
}
// A peer's save: read the row again (the draft here is dropped, said first by the banner's button).
async function _svsPeerReload(){
  const A=_svs(),C=A.cur;if(!C||C.id==null)return;let r;try{r=await sb.from('surveys').select('*').eq('id',C.id).maybeSingle();}catch(e){r={error:e};}
  if(!r||r.error||!r.data){toast(t('svsLoadErr'),'error');return;}
  const tab=C.tab,n=_svsCur(r.data,tab);n.cnt={...(C.cnt||{}),...r.data};_svsPaint();
}
// ── The phone preview: the questionnaire as a rider meets it, drawn here (the rider's module is never loaded by this
// part), with the rider page's markup and classes (.svy-*; its rules in styles.css carry no rider scope, the home card's do). English and Arabic, the two languages staff write. ──
const SVS_PVW={en:{title:'Survey',close:'Close',start:'Start',next:'Next',back:'Back',skip:'Skip',send:'Send',done:'Done',later:'Not now',of:'{0} of {1}',meta:'{0} questions · about {1} min',req:'Required',other:'Other',pnts:'Prefer not to say',yes:'Yes',no:'No',pick:'Choose…',
    anon:'Your answers reach our team without your name. Answering is optional, and you can skip any question.',linked:'Your answers are linked to your account and seen by our team. Answering is optional, and you can skip any question.',notice:'Privacy Notice',cond:'Shown only after an answer above',up:'Move up',down:'Move down',remove:'Remove',thanks:'Thank you'},
  ar:{title:'استبيان',close:'إغلاق',start:'بدء',next:'التالي',back:'السابق',skip:'تخطٍّ',send:'إرسال',done:'تم',later:'ليس الآن',of:'{0} من {1}',meta:'{0} أسئلة · نحو {1} د',req:'مطلوب',other:'أخرى',pnts:'أفضّل عدم الإجابة',yes:'نعم',no:'لا',pick:'اختيار…',
    anon:'تصل إجاباتك إلى فريقنا بدون اسمك. الإجابة اختيارية، ويمكنك تخطي أي سؤال.',linked:'إجاباتك مرتبطة بحسابك ويراها فريقنا. الإجابة اختيارية، ويمكنك تخطي أي سؤال.',notice:'إشعار الخصوصية',cond:'يظهر فقط بعد إجابة أعلاه',up:'تحريك لأعلى',down:'تحريك لأسفل',remove:'إزالة',thanks:'شكرًا لك'}};
function _svsPvCtx(){const A=_svs();return A.pop&&A.pop.d?A.pop:A.cur?A.cur:null;}
function _svsPvSet(k,v){const X=_svsPvCtx();if(!X)return;X.pv[k]=v;if(k!=='step')X.pv.step=0;_svsPvPaint();}
function _svsPvStep(dir){const X=_svsPvCtx();if(!X)return;const n=_svsVerQs(X.d,X.pv.ver).length;X.pv.step=Math.max(0,Math.min(n+1,(X.pv.step|0)+dir));_svsPvPaint();}
function _svsPvPaint(){const set=(id,h)=>{const n=document.getElementById(id);if(n)n.innerHTML=h;};set('svs-pvbar',_svsPvBar());set('svs-pv',_svsPvHtml());}
function _svsPvBar(){
  const X=_svsPvCtx();if(!X)return'';const pv=X.pv,d=X.d,b=(k,v,l)=>`<button type="button" class="filter-pill${pv[k]===v?' active':''}" aria-pressed="${pv[k]===v}" data-pv="${k}-${v}" data-on-click="${_on('_svsPvSet',k,v)}">${esc(l)}</button>`;
  const n=_svsVerQs(d,pv.ver).length,steps=pv.mode==='page'&&d.settings.layout!=='page';
  return`${d.split?`<div class="svs-seg" role="group" aria-label="${esc(t('svsPvAs'))}">${b('ver','member',t('svsVerMember'))}${b('ver','other',t('svsVerOther'))}</div>`:''}
    <div class="svs-seg" role="group" aria-label="${esc(t('svsPvLang'))}">${b('lang','en','EN')}${b('lang','ar','AR')}</div>
    <div class="svs-seg" role="group" aria-label="${esc(t('svsPvShow'))}">${b('mode','page',t('svsPvPage'))}${b('mode','card',t('svsPvCard'))}${b('mode','pop',t('svsPvPop'))}</div>
    ${steps?`<div class="svs-seg svs-pvnav"><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('svsPvPrev'))}"${pv.step<=0?' disabled':''} data-on-click="${_on('_svsPvStep',-1)}">${_svsIc('up')}</button><span class="am-meta num" dir="ltr">${pv.step|0} / ${n+1}</span><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('svsPvNext'))}"${pv.step>=n+1?' disabled':''} data-on-click="${_on('_svsPvStep',1)}">${_svsIc('down')}</button></div>`:''}`;
}
// One question as rider-survey.js draws it (_svpQHtml / _svpCtlHtml): the same elements and classes, nothing picked, no handlers.
function _svsPvQ(q,l,i,d){
  const W=SVS_PVW[l],ty=q.type,lbl=_svsTx(q.label,l),help=_svsTx(q.help,l),hid='svy-q-'+esc(q.id),by=`aria-labelledby="${hid}"`;let x='';
  const opt=(label,role)=>`<button type="button" class="svy-opt"${role?` role="${role}" aria-checked="false"`:''} tabindex="-1">${role?'<span class="svy-opt-m" aria-hidden="true"></span>':''}<span class="svy-opt-l" dir="auto">${esc(label)}</span></button>`;
  const os=()=>{const o=_svsOpts(q).filter(x=>x.id!=='other').map(x=>x.id==='yes'?W.yes:x.id==='no'?W.no:_svsTx(x.label,l)||x.id);if(ty!=='yesno'&&q.other)o.push(W.other);if(q.pnts)o.push(W.pnts);return o;};
  if(ty==='note')return`<div class="svy-q svy-note" data-type="note"><h3 class="svy-q-l" id="${hid}" dir="auto">${esc(lbl)}</h3>${help?`<p class="svy-q-h" dir="auto">${esc(help)}</p>`:''}</div>`;
  if(ty==='single'||ty==='yesno'||ty==='multi'){const multi=ty==='multi';x=`<div class="svy-opts${ty==='yesno'?' svy-yn':''}" role="${multi?'group':'radiogroup'}" ${by}>${os().map(o=>opt(o,multi?'checkbox':'radio')).join('')}</div>`;}
  else if(ty==='dropdown')x=`<select class="svy-sel" aria-label="${esc(lbl||W.pick)}" tabindex="-1"><option value="">${esc(W.pick)}</option>${os().map(o=>`<option>${esc(o)}</option>`).join('')}</select>`;
  else if(ty==='scale'||ty==='nps'){const lo=ty==='nps'?0:Math.max(0,Math.min(10,_svsInt(q.min,1))),hi=ty==='nps'?10:Math.max(lo+1,Math.min(10,_svsInt(q.max,5))),n=hi-lo+1,page=d.settings.layout==='page';let h='';
    for(let v=lo;v<=hi;v++){const pl=ty==='scale'?_svsTx((q.labels||[])[v-lo],l):'';h+=`<button type="button" class="svy-pt" role="radio" aria-checked="false" aria-label="${esc(pl?v+' · '+pl:String(v))}" tabindex="-1"><span class="svy-pt-n">${v}</span>${page&&pl?`<span class="svy-pt-l" dir="auto">${esc(pl)}</span>`:''}</button>`;}
    const a=ty==='scale'?_svsTx(q.lo,l):'',b=ty==='scale'?_svsTx(q.hi,l):'';
    x=`<div class="svy-scale ${SVS_SC[n]||''}${n>7?' svy-scale-w':''}" role="radiogroup" ${by}>${h}</div>${a||b?`<div class="svy-ends"><span class="svy-lo" dir="auto">${esc(a)}</span><span class="svy-hi" dir="auto">${esc(b)}</span></div>`:''}`;}
  else if(ty==='stars')x=`<div class="svy-stars" role="radiogroup" ${by}>${[1,2,3,4,5].map(v=>`<button type="button" class="svy-star" role="radio" aria-checked="false" aria-label="${esc(W.of.replace('{0}',v).replace('{1}',5))}" tabindex="-1"><svg aria-hidden="true" class="svy-star-i" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17.1l-5.4 2.9 1.1-6.1-4.5-4.3 6.1-.8L12 3.2Z"/></svg></button>`).join('')}</div>`;
  else if(ty==='text')x=`<input type="text" class="svy-in" aria-label="${esc(lbl||W.title)}" tabindex="-1" readonly>`;
  else if(ty==='long')x=`<textarea class="svy-ta" rows="5" aria-label="${esc(lbl||W.title)}" tabindex="-1" readonly></textarea>`;
  else if(ty==='number')x=`<input type="text" data-num class="svy-in svy-num" inputmode="decimal" aria-label="${esc(lbl||W.title)}" tabindex="-1" readonly>`;
  else if(ty==='rank')x=`<div class="svy-opts svy-rank-pool" role="group" ${by}>${os().map(o=>opt(o,'')).join('')}</div>`; // nothing ranked yet: every option waits in the pool
  return`<div class="svy-q" data-q="${esc(q.id)}" data-type="${esc(ty)}">${_svsIfOk(q,_svsIfList(d,q))?`<div class="svs-pv-cond">${esc(W.cond)}</div>`:''}<h3 class="svy-q-l" id="${hid}"><span dir="auto">${esc(lbl||'…')}</span>${q.required?` <span class="svy-req">${esc(W.req)}</span>`:''}</h3>${help?`<p class="svy-q-h" dir="auto">${esc(help)}</p>`:''}${x}</div>`;
}
const SVS_SC={2:'svy-sc-2',3:'svy-sc-3',4:'svy-sc-4',5:'svy-sc-5',6:'svy-sc-6',7:'svy-sc-7',8:'svy-sc-8',9:'svy-sc-9',10:'svy-sc-10',11:'svy-sc-11'};
// The phone: the home card, the pop-up, or the page's box (.svy-box: head, progress, body, foot) at the screen staff stepped to.
function _svsPvHtml(){
  const X=_svsPvCtx();if(!X)return'';const d=X.d,pv=X.pv,l=pv.lang==='ar'?'ar':'en',W=SVS_PVW[l],f=d.def,s=d.settings,all=_svsVerQs(d,pv.ver),qs=all.filter(_svsAns),est=s.est_min>0?s.est_min:_svsEst(qs);
  const meta=W.meta.replace('{0}',qs.length).replace('{1}',est),ph=k=>SVS_PH[k][l==='ar'?1:0],acc=SVS_ACCC[s.accent]||'',title=_svsTx(f.title,l)||W.title,ctitle=_svsTx(f.card.title,l)||_svsTx(f.title,l)||ph('card.title');
  const btn=(c,w)=>`<button type="button" class="${c}" tabindex="-1">${esc(w)}</button>`;
  let h;
  if(pv.mode==='card')h=`<button type="button" class="svy-card svy-card-new${acc}" tabindex="-1"><span class="svy-card-pic">${_svyMarkSvg(34)}</span><span class="svy-card-copy"><span class="svy-card-kick">${esc(_svsTx(f.card.kick,l)||ph('card.kick'))}</span><span class="svy-card-title">${esc(ctitle)}</span><span class="svy-card-meta">${esc(_svsTx(f.card.meta,l)||meta)}</span></span><span class="svy-card-go">${_svsIc('copy')}</span></button>`;
  else if(pv.mode==='pop')h=`<div class="confirm-box svy-pop${acc}" role="group" aria-label="${esc(t('svsPvPop'))}"><div class="svy-pop-pic">${_svyMarkSvg(44)}</div><h2 class="svy-pop-t">${esc(_svsTx(f.pop.title,l)||ctitle)}</h2><p class="svy-pop-p">${esc(_svsTx(f.pop.text,l)||ph('pop.text'))}</p><p class="svy-pop-m">${esc(meta)}</p><div class="svy-pop-act">${btn('btn-primary svy-pop-go',W.start)}${btn('btn-secondary svy-pop-no',W.later)}</div></div>`;
  else{
    const page=s.layout==='page',st=page?1:Math.max(0,Math.min(all.length+1,pv.step|0)),mode=!all.length||st===0?'intro':st>all.length?'thanks':'q',q=all[st-1];
    let prog='',body,foot='';
    if(mode==='intro')body=`<div class="svy-intro">${_svsTx(f.intro,l)?`<p class="svy-intro-t" dir="auto">${esc(_svsTx(f.intro,l))}</p>`:''}<p class="svy-meta">${esc(meta)}</p><p class="svy-consent">${esc(s.anonymous?W.anon:W.linked)} <button type="button" class="svy-pv" tabindex="-1">${esc(W.notice)}</button></p>${btn('btn-primary svy-start',W.start)}</div>`;
    else if(mode==='thanks')body=`<div class="svy-thanks"><svg aria-hidden="true" class="svy-tick" width="56" height="56" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="20"/><path d="m15 24.5 6 6 12-13"/></svg><h3 class="svy-thanks-t">${esc(W.thanks)}</h3><p class="svy-thanks-p" dir="auto">${esc(_svsTx(f.thanks,l)||ph('thanks'))}</p>${btn('btn-primary svy-done',W.done)}</div>`;
    else if(page){body=`<div class="svy-qs svy-qs-page">${all.map((x,i)=>_svsPvQ(x,l,i,d)).join('')}</div>`;foot=`<div class="svy-foot"><div class="svy-foot-row"><span class="svy-foot-sp"></span>${btn('btn-primary svy-send',W.send)}</div></div>`;}
    else{
      const at=Math.max(1,_svsAns(q)?qs.indexOf(q)+1:qs.filter(x=>all.indexOf(x)<st-1).length),txt=W.of.replace('{0}',at).replace('{1}',qs.length),last=st>=all.length;
      if(qs.length&&s.progress!=='off')prog=s.progress==='bar'?`<div class="svy-prog"><progress class="svy-bar" max="${qs.length}" value="${at}" aria-label="${esc(txt)}"></progress></div>`:`<div class="svy-prog"><span class="svy-count">${esc(txt)}</span></div>`;
      body=`<div class="svy-qs">${_svsPvQ(q,l,st-1,d)}</div>`;
      foot=`<div class="svy-foot"><div class="svy-foot-row">${st>1&&s.back!==false?btn('btn-secondary svy-back',W.back):''}<span class="svy-foot-sp"></span>${_svsAns(q)&&!q.required&&!last?btn('svy-skip',W.skip):''}${btn(last?'btn-primary svy-send':'btn-primary svy-next',last?W.send:W.next)}</div></div>`;
    }
    h=`<div class="svy-box${acc}" data-mode="${mode}"><div class="svy-head"><h2 class="svy-title" dir="auto">${esc(title)}</h2><button type="button" class="chrome-x x-close svy-x" aria-label="${esc(W.close)}" tabindex="-1">&times;</button></div>${prog}<div class="svy-body">${body}</div>${foot}</div>`;
  }
  return`<div class="svs-phone" data-mode="${pv.mode}" data-ver="${pv.ver}" lang="${l}" dir="${l==='ar'?'rtl':'ltr'}">${h}</div>`;
}
const SVS_ACCC={green:' svy-acc svy-acc-green',black:' svy-acc svy-acc-black',orange:' svy-acc svy-acc-orange',blue:' svy-acc svy-acc-blue',red:' svy-acc svy-acc-red',purple:' svy-acc svy-acc-purple'};
function _svsPvPane(){return`<aside class="svs-aside" aria-label="${esc(t('svsPreview'))}"><h3 class="svs-h3">${esc(t('svsPreview'))}</h3><div id="svs-pvbar" class="svs-pvbar">${_svsPvBar()}</div><div id="svs-pv">${_svsPvHtml()}</div></aside>`;}
// The list's Preview: the saved survey in the same phone, in a centred pop-up.
function _svsPrevOpen(id){
  const x=_svsGet(id),A=_svs();if(!x)return;const d=_svsDraft(x);
  A.pop={d,pv:{ver:d.split&&d.audience!=='others'?'member':'other',lang:_svsL(),mode:'page',step:0}};
  _svsPop('prev',_svsTitle(x),`<div id="svs-pvbar" class="svs-pvbar">${_svsPvBar()}</div><div id="svs-pv">${_svsPvHtml()}</div>`);
}
// ── The editor's page ──
function _svsEdHtml(){
  const A=_svs(),C=A.cur,d=C.d,ro=_svsRo(),st=C.row?_svsState({...C.row,status:d.status,opens_at:d.opens_at,closes_at:d.closes_at}):'draft';
  const tab=(k,l)=>`<button type="button" class="filter-pill${C.tab===k?' active':''}" aria-pressed="${C.tab===k}" data-tab="${k}" data-on-click="${_on('_svsTab',k)}">${esc(t(l))}</button>`;
  const side=C.tab==='questions'||C.tab==='texts'||C.tab==='settings';
  const body=C.tab==='results'?_svsResHtml():C.tab==='texts'?_svsTextsHtml():C.tab==='settings'?_svsSettingsHtml():_svsQuestionsHtml();
  return`<div class="svs-ed-h"><button type="button" class="btn-sm btn-secondary svs-back" data-on-click="${_on('_svsBack')}">‹ ${esc(t('svsAll'))}</button>
      <h2 class="svs-ed-t"><bdi>${esc(_svsTx(d.def.title,_svsL())||t('svsUntitled'))}</bdi></h2>${_pill(SVS_TONE[st],esc(t(SVS_ST[st])),'svs-st')}${d.featured?_pill('warning',esc(t('svsFeatured')),'svs-feat'):''}
      <span id="svs-dirty" class="svs-dirty"${_svsDirty()?'':' hidden'}>${esc(t('svsUnsaved'))}</span>
      <span class="svs-grow"></span>${C.id!=null?`<button type="button" class="btn-sm btn-secondary svs-link" data-on-click="${_on('_svsCopyLink',C.id)}">${esc(t('svsCopyLink'))}</button>`:''}
      ${ro?'':`<button type="button" class="btn-sm btn-primary svs-save"${C.busy?' disabled':''} data-on-click="${_on('_svsSave')}">${esc(t('saveBtn'))}</button>`}</div>
    ${C.peer?`<div class="svs-miss svs-peer" role="alert"><b>${esc(t('svsPeer'))}</b> <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_svsPeerReload')}">${esc(t('svsPeerReload'))}</button></div>`:''}
    <div class="svs-seg svs-tabs" role="group" aria-label="${esc(t('svsTitle'))}">${tab('questions','svsTabQuestions')}${tab('texts','svsTabTexts')}${tab('settings','svsTabSettings')}${C.id!=null?tab('results','svsTabResults'):''}</div>
    <div class="svs-ed${side?' svs-ed-2':''}" data-tab="${C.tab}"><div class="svs-main">${body}</div>${side?_svsPvPane():''}</div>`;
}
function renderSurveys(){
  const el=document.getElementById('tab-surveys');if(!el)return;const A=_svs();
  if(!A.booted){A.booted=1;try{const v=new URL(location.href).searchParams.get('survey');if(v){const p=v.split('.');A.want={id:p[0],tab:p[1]||''};}}catch(_){}}
  _svsLoad();
  const a=document.activeElement,fid=a&&a.id&&el.contains(a)?a.id:'';let pos=null;try{pos=fid&&/^(text|search)$/.test(a.type||'')||fid&&a.tagName==='TEXTAREA'?[a.selectionStart,a.selectionEnd]:null;}catch(_){}
  el.innerHTML=`${_secHead(esc(t('svsTitle')))}${_pplDeskHead('surveys')}<div class="form-section svs-sec">${A.cur?_svsEdHtml():_svsListBody()}</div>`;
  const f=fid&&document.getElementById(fid);if(f){try{f.focus({preventScroll:true});if(pos!=null)f.setSelectionRange(pos[0],pos[1]);}catch(_){}}
  _svsAddr();
}
// ── Results ──
async function _svsResLoad(force){
  const A=_svs(),C=A.cur;if(!sb||!C||C.id==null)return;const id=C.id,R=A.res[id]||(A.res[id]={});
  if(R.busy||(R.data&&!force&&Date.now()-R.at<6e4))return;
  R.busy=true;let r;try{r=await sb.rpc('staff_survey_results',{p_survey:id});}catch(e){r={error:e};}
  R.busy=false;R.at=Date.now();
  if(r&&!r.error&&r.data&&Array.isArray(r.data.responses)){R.data=r.data;R.err=false;if(A.cur&&A.cur.id===id){const rs=r.data.responses;A.cur.cnt={...(A.cur.cnt||{}),n_done:rs.filter(x=>x.status==='done').length,n_partial:rs.filter(x=>x.status!=='done').length};}}
  else R.err=true;
  if(A.cur&&A.cur.id===id&&A.cur.tab==='results')_svsPaint();
}
function _svsResReload(){const A=_svs(),C=A.cur;if(!C)return;const R=A.res[C.id];if(R)R.err=false;_svsResLoad(true);_svsPaint();}
function _svsRes(){const A=_svs(),C=A.cur;return C&&A.res[C.id]&&A.res[C.id].data||null;}
// The sheets on screen: the filters, then Include unfinished answers for everything a question draws.
function _svsRows(){const C=_svs().cur,R=_svsRes(),all=_svsFilter(R?R.responses:[],{...C.rv.f,ans:C.rv.ans});return{all,q:C.rv.inc?all:all.filter(r=>r.status==='done')};}
function _svsRv(k,v){const C=_svs().cur;if(!C)return;if(k==='inc'||k==='full')C.rv[k]=!!v;else if(k==='by'||k==='qk'||k==='qs')C.rv[k]=String(v||'');else if(k==='n')C.rv.n+=30;else C.rv.f[k]=String(v||'');_svsPaint();}
// The four views of the results, the Written answers' and the Answer sheets' own controls (g: tx | pp), and an answer
// picked on a chart: only the people who gave it (a second tap lets everyone back).
function _svsView(k){const C=_svs().cur;if(!C)return;C.rv.view=k;C.sure='';_svsTop();_svsPaint();}
function _svsRv2(g,k,v){const C=_svs().cur,X=C&&C.rv[g];if(!X)return;if(k==='n')X.n+=60;else{X[k]=k==='w'?!!v:String(v||'');if(g==='tx')X.n=60;}_svsPaint();}
function _svsPick(qid,v){const C=_svs().cur;if(!C)return;v=String(v);if(C.rv.ans[qid]===v)delete C.rv.ans[qid];else C.rv.ans[qid]=v;_svsPaint();}
function _svsTxWord(w){const C=_svs().cur;if(!C)return;C.rv.tx.s=C.rv.tx.s===w?'':w;C.rv.tx.n=60;_svsPaint();}
function _svsAnsChips(){
  const C=_svs().cur,ks=Object.keys(C.rv.ans);if(!ks.length)return'';const l=_svsL(),items=_svsQList(C.row);
  return`<div class="svs-ansf" role="group" aria-label="${esc(t('svsOnlyWho'))}"><span class="am-meta">${esc(t('svsOnlyWho'))}</span>${ks.map(k=>{const i=items.findIndex(x=>x.q.id===k),it=items[i],v=C.rv.ans[k],o=it&&_svsOpts(it.q,it.q2).find(x=>x.id===v);
    return`<button type="button" class="filter-pill active svs-ansf-x" data-q="${esc(k)}" data-on-click="${_on('_svsPick',k,v)}"><bdi>${esc((it?(i+1)+'. ':'')+(o?_svsOptLbl(it.q,o,l):v))}</bdi> &times;</button>`;}).join('')}</div>`;
}
// Who gave an answer: the name (and mobile) opens that person's whole sheet; "Response #n" on an anonymous survey.
function _svsWhoB(r){return`<button type="button" class="svs-who svs-by-who" data-on-click="${_on('_svsSheet',r.id)}"><bdi>${esc(r.customer_id?(r.name||'—'):t('svsRespN').replace('{0}',r.id))}</bdi>${r.customer_id&&r.phone?` <bdi dir="ltr" class="am-meta">${esc(r.phone)}</bdi>`:''}</button>`;}
// Every written answer on the sheets given: the text and long questions, and what "Other" said on a choice.
function _svsTxItems(row,rows){
  const out=[];
  _svsQList(row).forEach((it,i)=>{const q=it.q,tx=q.type==='text'||q.type==='long',ot=SVS_PICK.includes(q.type)&&!!(q.other||(it.q2&&it.q2.other));if(!tx&&!ot)return;
    (rows||[]).forEach(r=>{if(!it.vers.includes(r.version))return;const a=r.answers||{},v=tx?a[q.id]:a[q.id+':o'];
      if(!_svsHas(v)||!String(v).trim())return;if(!tx){const p=a[q.id];if(!(Array.isArray(p)?p:[p]).map(String).includes('other'))return;}
      out.push({qid:q.id,qi:i,q,o:!tx,txt:String(v).trim(),r,at:r.submitted_at||r.updated_at||r.started_at||''});});});
  return out;
}
// k: '' newest first | old | long | short | name; ties keep the survey's question order.
function _svsTxSort(L,k){
  const c=(a,b)=>a<b?-1:a>b?1:0,nm=x=>String(x.r.name||''),f=k==='old'?(a,b)=>c(a.at,b.at):k==='long'?(a,b)=>b.txt.length-a.txt.length:k==='short'?(a,b)=>a.txt.length-b.txt.length:k==='name'?(a,b)=>nm(a).localeCompare(nm(b))||a.r.id-b.r.id:(a,b)=>c(b.at,a.at);
  return L.map((x,i)=>[x,i]).sort((a,b)=>f(a[0],b[0])||a[0].qi-b[0].qi||a[1]-b[1]).map(x=>x[0]);
}
function _svsTxList(){
  const C=_svs().cur,X=C.rv.tx,all=_svsTxItems(C.row,_svsRows().q),inQ=all.filter(x=>!X.q||x.qid===X.q),s=String(X.s||'').trim();
  return{all,inQ,L:_svsTxSort(inQ.filter(x=>!s||_sxHit(x.txt+' '+(x.r.name||'')+' '+(x.r.phone||''),s)),X.sort)};
}
function _svsTxRow(x,grp){
  const C=_svs().cur,l=_svsL();
  return`<li class="svs-tx" data-rid="${esc(String(x.r.id))}" data-q="${esc(x.qid)}">${grp==='q'?'':`<span class="am-meta svs-tx-q"><bdi>${esc((x.qi+1)+'. '+(_svsTx(x.q.label,l)||t('svsNoLabel')))}</bdi></span>`}<span class="svs-tx-b">${x.o?_pill('neutral',esc(t('svsOtherL')))+' ':''}<bdi class="svs-tx-t">${esc(x.txt)}</bdi></span>
    <span class="am-meta svs-tx-m">${grp==='p'?'':_svsWhoB(x.r)+' · '}${C.row.split?esc(t(x.r.version==='member'?'svsVerMember':'svsVerOther'))+' · ':''}${esc(x.at?fmtStamp(x.at):'')}${x.r.status==='done'?'':' · '+esc(t('svsStPartial'))}</span></li>`;
}
function _svsTxHtml(){
  const C=_svs().cur,X=C.rv.tx,l=_svsL(),{all,inQ,L}=_svsTxList(),items=_svsQList(C.row),qn={};all.forEach(x=>{qn[x.qid]=(qn[x.qid]||0)+1;});
  const sel=(k,lbl,os)=>_fField(esc(lbl),`<select id="svs-tx-${k}" aria-label="${esc(lbl)}" data-on-change="${_on('_svsRv2','tx',k,_P('value'))}">${os.map(([v,x])=>`<option value="${esc(v)}"${X[k]===v?' selected':''}>${esc(x)}</option>`).join('')}</select>`);
  const words=_svsWords(inQ.map(x=>x.txt));
  const bar=`<div class="svs-tbar"><input type="search" class="search-input svs-tx-s" id="svs-tx-s" aria-label="${esc(t('svsTxSearch'))}" placeholder="${esc(t('svsTxSearch'))}" value="${esc(X.s)}" data-on-input="${_on('_svsRv2','tx','s',_P('value'))}">
    ${sel('q',t('svsQLabel'),[['',t('svsTxAllQ')+' ('+all.length+')'],...items.map((it,i)=>[it.q.id,(i+1)+'. '+(_svsTx(it.q.label,l)||t('svsNoLabel')).slice(0,60)+' ('+(qn[it.q.id]||0)+')']).filter(o=>qn[o[0]]||o[0]===X.q)])}
    ${sel('sort',t('svsSortL'),[['',t('svsSoNew')],['old',t('svsSoOld')],['long',t('svsSoLong')],['short',t('svsSoShort')],...(_svsAnon()?[]:[['name',t('svsSoName')]])])}
    ${sel('grp',t('svsGrpL'),[['q',t('svsQLabel')],['p',t('svsGrpP')],['',t('svsGrpNone')]])}<span class="svs-grow"></span>
    ${_can('export')&&L.length?`<button type="button" class="btn-sm btn-secondary svs-tx-csv" data-on-click="${_on('_svsTxCsv')}">CSV</button>`:''}</div>
    ${words.length?`<div class="svs-words" role="group" aria-label="${esc(t('svsWordsL'))}">${words.map(w=>`<button type="button" class="filter-pill${X.s===w.w?' active':''}" aria-pressed="${X.s===w.w}" data-on-click="${_on('_svsTxWord',w.w)}"><bdi>${esc(w.w)}</bdi>${_cnt(w.n)}</button>`).join('')}</div>`:''}`;
  if(!L.length)return`<div class="svs-txv">${bar}<p class="am-meta svs-none">${esc(t(all.length?'svsNoMatch':'svsNoAns'))}</p></div>`;
  const shown=L.slice(0,X.n),G=new Map(),tot=new Map();
  L.forEach(x=>{const k=X.grp==='q'?x.qid:x.r.id;tot.set(k,(tot.get(k)||0)+1);});
  shown.forEach(x=>{const k=X.grp==='q'?x.qid:X.grp==='p'?x.r.id:0;if(!G.has(k))G.set(k,[]);G.get(k).push(x);});
  const gs=[...G.entries()];if(X.grp==='q')gs.sort((a,b)=>a[1][0].qi-b[1][0].qi);
  const head=(k,xs)=>{const x=xs[0];return X.grp==='q'?`<h4 class="svs-txg-h"><span class="num">${x.qi+1}.</span> <bdi>${esc(_svsTx(x.q.label,l)||t('svsNoLabel'))}</bdi> <span class="am-meta num">${tot.get(k)}</span></h4>`:X.grp==='p'?`<h4 class="svs-txg-h">${_svsWhoB(x.r)} <span class="am-meta num">${tot.get(k)}</span></h4>`:'';};
  return`<div class="svs-txv">${bar}<div class="am-meta svs-tx-n">${esc(_tnk('svsNAns',L.length).replace('{0}',L.length))}</div>${gs.map(([k,xs])=>`<section class="svs-txg" data-g="${esc(String(k))}">${head(k,xs)}<ul class="svs-texts svs-txl">${xs.map(x=>_svsTxRow(x,X.grp)).join('')}</ul></section>`).join('')}
    ${L.length>shown.length?`<button type="button" class="btn-sm btn-secondary svs-more svs-tx-more" data-on-click="${_on('_svsRv2','tx','n',1)}">${esc(t('svsMore').replace('{0}',L.length-shown.length))}</button>`:''}</div>`;
}
function _svsAnon(){const R=_svsRes();return!!(R&&R.survey&&(R.survey.settings||{}).anonymous);}
// The written answers on screen, a row each with its owner (no names when anonymous).
function _svsTxCsv(){
  if(!_can('export'))return;
  const C=_svs().cur,l=_svsL(),anon=_svsAnon(),{L}=_svsTxList();if(!L.length){toast(t('svsNoResp'),'warning');return;}
  const head=[t('svsQLabel'),t('svsAnswer'),...(anon?[]:[t('svsXName'),t('svsXPhone')]),t('svsFVer'),t('colStatus'),t('svsXSent'),t('svsXId')];
  const body=L.map(x=>[(x.qi+1)+'. '+(_svsTx(x.q.label,l)||x.qid)+(x.o?' ('+t('svsOtherL')+')':''),x.txt,...(anon?[]:[x.r.name||'',x.r.phone||'']),t(x.r.version==='member'?'svsVerMember':'svsVerOther'),t(x.r.status==='done'?'svsStDone':'svsStPartial'),x.at?fmtStamp(x.at):'',x.r.id]);
  const csv=[head,...body,[_takenBy(body.length)]].map(r=>r.map(_csvCell).join(',')).join('\n'),url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));S._svsCsvLast=csv;
  const a=document.createElement('a');a.href=url;a.download=`survey-${C.id}-written_${_ksaDayOf(Date.now())}.csv`;a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},4000);
  _svsExpDone({body,anon},'export');
}
// How much of its questionnaire a sheet answered (questions a show_if hides are not asked of it).
function _svsAnsCount(row,r){const a=r.answers||{},qs=_svsVerQs(row,r.version).filter(q=>_svsAns(q)&&_svsShown(q,a));return{n:qs.filter(q=>_svsHas(a[q.id])).length,of:qs.length};}
// The answer sheets on screen: the filters, then the list's own search (name, mobile, anything written), "Wrote an
// answer" and its order ('' = as the server sends them, newest first).
function _svsPplList(){
  const C=_svs().cur,P=C.rv.pp,s=String(P.s||'').trim(),{all}=_svsRows(),W=new Map();
  if(s||P.w)_svsTxItems(C.row,all).forEach(x=>{W.set(x.r.id,(W.get(x.r.id)||'')+' '+x.txt);});
  const L=all.filter(r=>(!P.w||W.has(r.id))&&(!s||_sxHit((r.name||'')+' '+(r.phone||'')+(W.get(r.id)||''),s))),k=P.sort;
  if(!k)return L;
  const c=(a,b)=>a<b?-1:a>b?1:0,at=r=>r.submitted_at||r.updated_at||r.started_at||'',n=new Map();if(k==='most'||k==='few')L.forEach(r=>n.set(r.id,_svsAnsCount(C.row,r).n));
  const f=k==='old'?(a,b)=>c(at(a),at(b)):k==='name'?(a,b)=>String(a.name||'').localeCompare(String(b.name||'')):k==='most'?(a,b)=>n.get(b.id)-n.get(a.id):k==='few'?(a,b)=>n.get(a.id)-n.get(b.id):k==='slow'?(a,b)=>(Number(b.secs)||0)-(Number(a.secs)||0):()=>0;
  return L.map((x,i)=>[x,i]).sort((a,b)=>f(a[0],b[0])||a[1]-b[1]).map(x=>x[0]);
}
// Who answered, by what the sheet kept about the account; a group's name filters the results to it.
function _svsWhoCard(all){
  if(!all.length)return'';const f=_svs().cur.rv.f;
  const col=(by,lbl)=>{const gs=_svsGroups(all,by,1);return`<div class="svs-sm" data-by="${by}"><h4>${esc(lbl)}</h4>${_svsBars(gs.map(g=>{const p=_svsPct(g.n,all.length);return{l:_svsGLabel(by,g.k),w:p,v:_svsPv(p,g.n),...(g.few||g.k===''?{}:{on:_on('_svsRv',by,f[by]===g.k?'':g.k),act:f[by]===g.k})};}))}</div>`;};
  return`<section class="svs-card svs-whoc" aria-labelledby="svs-h-who"><h3 id="svs-h-who" class="svs-h3">${esc(t('svsWhoT'))}</h3><div class="svs-sms">${col('g',t('svsByGender'))}${col('age',t('svsByAge'))}${col('nat',t('svsByNat'))}${col('lang',t('svsByLang'))}</div></section>`;
}
function _svsAcct(cid){_svsPopClose();openAccountHistory(cid);}
function _svsRvF(){const C=_svs().cur;return C?C.rv.f:{};}
function _svsGLabel(by,k){
  if(k==='~few')return t('svsFew');if(k==='')return t('svsNotGiven');
  if(by==='version')return t(k==='member'?'svsVerMember':'svsVerOther');
  if(by==='g')return/^m/i.test(k)?t('genderMale'):/^f/i.test(k)?t('genderFemale'):k;
  if(by==='nat')return nationalityLabel(k)||k;
  if(by==='lang'){const L=LANGS.find(x=>x.code===k);return L?L.label:k;}
  return k;
}
function _svsN(v){return v==null?'—':String(v);}
function _svsSmall(n){const C=_svs().cur,w=_svsInt(C&&C.d.settings.warn_n,30);return n>0&&n<w?` <span class="svs-small" title="${esc(_tnk('svsSmallTip',w).replace('{0}',w))}">${esc(t('svsSmall'))}</span>`:'';}
function _svsNumT(head,rows){return`<details class="svs-numt"><summary>${esc(t('svsShowNum'))}</summary><div class="svs-tblwrap"><table class="svs-tbl"><thead><tr>${head.map(h=>`<th scope="col">${esc(String(h))}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>i?`<td class="num">${esc(_svsN(v))}</td>`:`<th scope="row"><bdi>${esc(_svsN(v))}</bdi></th>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;}
// Horizontal bars from zero. items: [{l, w (0..100 of the track), v (the words at the bar's end), cls}].
function _svsBars(items,cls){return`<div class="svs-bars${cls?' '+cls:''}">${items.map(x=>`<div class="svs-bar${x.cls?' '+x.cls:''}" title="${esc(x.l+': '+x.v)}">${x.on?`<button type="button" class="svs-bar-l svs-pick${x.act?' active':''}" aria-pressed="${!!x.act}" data-on-click="${x.on}"><bdi>${esc(x.l)}</bdi></button>`:`<span class="svs-bar-l"><bdi>${esc(x.l)}</bdi></span>`}<span class="svs-bar-t"><i data-cssv="${_cssv({'--w':Math.max(0,Math.min(100,x.w))+'%'})}"></i></span><span class="svs-bar-v num">${esc(x.v)}</span></div>`).join('')}</div>`;}
function _svsPv(p,n){return`${Math.round(p)}% · ${n}`;}
// A stacked bar. segs: [{k: neg|neu|pos|a|b|c, l, pct, n, o (strength 0..1)}]. div: centred on the midpoint (the
// neutral share straddles the centre line; every width is halved so both sides fit), else a 100% bar.
function _svsStack(segs,div){
  const neg=segs.filter(s=>s.k==='neg').reduce((a,s)=>a+s.pct,0),neu=segs.filter(s=>s.k==='neu').reduce((a,s)=>a+s.pct,0),f=div?.5:1,pad=div?Math.max(0,50-(neg+neu/2)*f):0;
  return`<div class="svs-stack${div?' svs-div':''}">${pad?`<span class="svs-stack-pad" data-cssv="${_cssv({'--w':_svsR(pad,2)+'%'})}"></span>`:''}${segs.filter(s=>s.pct>0).map(s=>`<span class="${SVS_SEGC[s.k]}${s.o!=null&&s.o<.8?' svs-pale':''}" title="${esc(s.l+': '+_svsPv(s.pct,s.n))}" data-cssv="${_cssv({'--w':_svsR(s.pct*f,2)+'%','--o':s.o==null?1:s.o})}">${s.pct*f>=6?`<b class="num">${Math.round(s.pct)}%</b>`:''}</span>`).join('')}</div>`;
}
const SVS_SEGC={neg:'svs-seg-neg',neu:'svs-seg-neu',pos:'svs-seg-pos'};
function _svsLegend(segs){return`<ul class="svs-legend">${segs.map(s=>`<li><i class="${SVS_SEGC[s.k]}" data-cssv="${_cssv({'--o':s.o==null?1:s.o})}"></i><bdi>${esc(s.l)}</bdi> <span class="num">${esc(_svsPv(s.pct,s.n))}</span></li>`).join('')}</ul>`;}
function _svsScaleSegs(q,st,l){const mid=(st.lo+st.hi)/2,half=(st.hi-st.lo)/2||1;return st.dist.map(d=>{const pl=_svsTx((q.labels||[])[d.v-st.lo],l),end=d.v===st.lo?_svsTx(q.lo,l):d.v===st.hi?_svsTx(q.hi,l):'';return{k:d.v<mid?'neg':d.v>mid?'pos':'neu',l:String(d.v)+(pl||end?' '+(pl||end):''),pct:d.pct,n:d.n,o:d.v===mid?1:_svsR(.45+.55*Math.abs(d.v-mid)/half,2)};});}
function _svsNpsSegs(st){const m=st.n;return[{k:'neg',l:t('svsDetractors'),pct:_svsPct(st.det,m),n:st.det},{k:'neu',l:t('svsPassives'),pct:_svsPct(st.pass,m),n:st.pass},{k:'pos',l:t('svsPromoters'),pct:_svsPct(st.prom,m),n:st.prom}];}
function _svsFacts(pairs){return`<dl class="svs-facts">${pairs.filter(Boolean).map(([l,v])=>`<div><dt>${esc(l)}</dt><dd class="num">${esc(_svsN(v))}</dd></div>`).join('')}</dl>`;}
// One question's picture from its numbers; cmp: a compact copy inside a comparison (no table, no texts).
function _svsChart(q,st,l,cmp,order){
  const ty=q.type,full=_svs().cur.rv.full,ans=_svs().cur.rv.ans,pk=v=>cmp?{}:{on:_on('_svsPick',q.id,String(v)),act:ans[q.id]===String(v)};
  if(!st.n)return`<p class="am-meta svs-none">${esc(t('svsNoAns'))}</p>`;
  if(SVS_PICK.includes(ty)){
    const os=order?order.map(id=>st.opts.find(o=>o.id===id)).filter(Boolean):st.opts,items=os.map(o=>({l:_svsOptLbl(q,o.o,l),w:o.pct,v:_svsPv(o.pct,o.n),...pk(o.id)}));
    return _svsBars(items)+(st.pnts?`<p class="am-meta svs-pnts">${esc(t('svsPntsLine').replace('{0}',st.pnts))}</p>`:'')+(cmp?'':(ty==='multi'?`<p class="am-meta">${esc(t('svsMultiNote'))}</p>`:'')
      +_svsNumT([t('svsAnswer'),t('svsCount'),'%'],[...os.map(o=>[_svsOptLbl(q,o.o,l),o.n,o.pct+'%']),...(st.pnts?[[t('svsPntsL'),st.pnts,'']]:[])])
      +(st.other.length?`<details class="svs-others"><summary>${esc(t('svsOtherTexts').replace('{0}',st.other.length))}</summary><ul>${st.other.map((x,i)=>`<li><bdi>${esc(x)}</bdi> <span class="am-meta">${_svsWhoB(st.otherR[i])}</span></li>`).join('')}</ul></details>`:''));
  }
  if(ty==='scale'||ty==='stars'||ty==='nps'){
    const segs=ty==='nps'?_svsNpsSegs(st):_svsScaleSegs(q,st,l),div=ty==='scale'&&!full;
    const facts=_svsFacts([ty==='nps'?[t('svsNpsScore'),st.score]:null,[t('svsMean'),st.mean],[t('svsMedian'),st.median],ty==='nps'?null:[t('svsTop2'),st.top2+'%'],ty==='nps'?null:[t('svsBot2'),st.bot2+'%']]);
    if(cmp)return _svsStack(segs,div)+facts;
    return facts+(ty==='stars'?'':_svsStack(segs,div)+_svsLegend(segs))+`<div class="svs-sub">${esc(t('svsDist'))}</div>`+_svsBars(st.dist.map(d=>({l:String(d.v),w:d.pct,v:_svsPv(d.pct,d.n),...pk(d.v)})),'svs-bars-num')
      +_svsNumT([t('svsAnswer'),t('svsCount'),'%'],st.dist.map(d=>[String(d.v),d.n,d.pct+'%']));
  }
  if(ty==='number'){
    const mx=Math.max(1,...st.hist.map(h=>h.n)),facts=_svsFacts([[t('svsMin'),st.min],[t('svsMedian'),st.median],[t('svsMean'),st.mean],[t('svsMax'),st.max]]),lab=h=>h.lo===h.hi?String(h.lo):h.lo+' – '+h.hi;
    return facts+(cmp?'':_svsBars(st.hist.map(h=>({l:lab(h),w:h.n/mx*100,v:String(h.n)})),'svs-bars-num')+_svsNumT([t('svsAnswer'),t('svsCount')],st.hist.map(h=>[lab(h),h.n])));
  }
  if(ty==='rank'){
    const k=st.opts.length||1,os=order?order.map(id=>st.opts.find(o=>o.id===id)).filter(Boolean):st.opts;
    // the bar grows with a better place: first of k fills the track, last leaves 1/k
    return _svsBars(os.map(o=>({l:_svsOptLbl(q,o.o,l),w:o.avg==null?0:(k+1-o.avg)/k*100,v:o.avg==null?'—':t('svsAvgRank').replace('{0}',o.avg)+' · '+o.n})))+(cmp?'':`<p class="am-meta">${esc(t('svsRankNote'))}</p>`+_svsNumT([t('svsAnswer'),t('svsAvgRankH'),t('svsCount')],os.map(o=>[_svsOptLbl(q,o.o,l),o.avg,o.n])));
  }
  return'';
}
function _svsTq(qid,el){const C=_svs().cur;if(!C)return;C.rv.tq[qid]=String(el.value||'');const n=document.getElementById('svs-tl-'+qid);if(n)n.innerHTML=_svsTextList(qid);}
function _svsTqWord(qid,w){const C=_svs().cur;if(!C)return;C.rv.tq[qid]=C.rv.tq[qid]===w?'':w;_svsPaint();}
function _svsTextList(qid){
  const C=_svs().cur,it=_svsQList(C.row).find(x=>x.q.id===qid);if(!it)return'';
  const st=_svsStat(it.q,_svsRows().q.filter(r=>it.vers.includes(r.version))),s=String(C.rv.tq[qid]||'').trim().toLowerCase(),L=st.list.filter(x=>!s||_sxHit(x.txt,s));
  if(!L.length)return`<p class="am-meta">${esc(t('svsNoMatch'))}</p>`;
  return`<ul class="svs-texts">${L.slice(0,50).map(x=>`<li><bdi class="svs-tx-t">${esc(x.txt)}</bdi><span class="am-meta svs-tx-m">${_svsWhoB(x.r)} · ${esc(x.at?fmtStamp(x.at):'')}${C.row.split?' · '+esc(t(x.r.version==='member'?'svsVerMember':'svsVerOther')):''}</span></li>`).join('')}</ul>${L.length>50?`<p class="am-meta">${esc(t('svsMoreInExport').replace('{0}',L.length-50))}</p>`:''}`;
}
function _svsQCard(it,rows,i){
  const C=_svs().cur,q=it.q,l=_svsL(),R=_svsRes(),qr=rows.filter(r=>it.vers.includes(r.version)),st=_svsStat(q,qr,it.q2),minN=_svsInt(C.d.settings.min_n,5);
  const shared=C.row.split&&it.vers.length===2,by=C.rv.by===''?(shared&&!C.rv.f.ver?'version':'none'):C.rv.by;
  let body;
  if(q.type==='text'||q.type==='long'){
    const cur=C.rv.tq[q.id]||'';
    body=`${st.words.length?`<div class="svs-words" role="group" aria-label="${esc(t('svsWordsL'))}">${st.words.map(w=>`<button type="button" class="filter-pill${cur===w.w?' active':''}" aria-pressed="${cur===w.w}" data-on-click="${_on('_svsTqWord',q.id,w.w)}"><bdi>${esc(w.w)}</bdi>${_cnt(w.n)}</button>`).join('')}</div>`:''}
      ${st.n?`<div class="search-wrap svs-tqw">${_artIcon('search',13)}<input type="search" class="search-input svs-tq" id="svs-tq-${esc(q.id)}" aria-label="${esc(t('svsSearchAns'))}" placeholder="${esc(t('svsSearchAns'))}" value="${esc(cur)}" data-on-input="${_on('_svsTq',q.id,_EL)}"></div>`:''}<div id="svs-tl-${esc(q.id)}">${st.n?_svsTextList(q.id):`<p class="am-meta svs-none">${esc(t('svsNoAns'))}</p>`}</div>`;
  }else{
    body=_svsChart(q,st,l);
    if(by!=='none'&&st.n){
      const gs=_svsGroups(qr.filter(r=>_svsHas((r.answers||{})[q.id])),by,minN),real=gs.filter(g=>!g.few),few=gs.find(g=>g.few),draw=[...real,...(few&&few.n>=minN?[few]:[])];
      if(real.length>1||(real.length===1&&few)){
        const order=st.opts?st.opts.map(o=>o.id):null;
        body+=`<div class="svs-cmp" data-by="${by}"><div class="svs-sub">${esc(t('svsCmpBy').replace('{0}',t(SVS_BY[by])))}</div><div class="svs-sms">${draw.map(g=>{const gst=_svsStat(q,g.rows,it.q2);return`<section class="svs-sm" data-g="${esc(g.k)}"><h4><bdi>${esc(_svsGLabel(by,g.k))}</bdi> <span class="am-meta num">n=${gst.n}</span>${_svsSmall(gst.n)}</h4>${_svsChart(q,gst,l,true,order)}</section>`;}).join('')}</div>
          ${few&&few.n<minN?`<p class="am-meta svs-fewline">${esc(_tnk('svsFewLine',few.n).replace('{0}',few.n).replace('{1}',minN))}</p>`:''}${by==='lang'?`<p class="am-meta svs-langnote">${esc(t('svsLangNote'))}</p>`:''}</div>`;
      }
    }
  }
  const dr=(R&&C._drop||{})[q.id];
  return`<section class="svs-qc" data-q="${esc(q.id)}" data-type="${q.type}" aria-labelledby="svs-qc-${esc(q.id)}"><h3 id="svs-qc-${esc(q.id)}" class="svs-qc-h"><span class="num">${i+1}.</span> <bdi>${esc(_svsTx(q.label,l)||t('svsNoLabel'))}</bdi></h3>
    <div class="am-meta svs-qc-m">${esc(t(SVS_TY[q.type]))} · ${esc(_tnk('svsNAns',st.n).replace('{0}',st.n))}${C.row.split&&it.vers.length===1?' · '+esc(t(it.vers[0]==='member'?'svsVerMember':'svsVerOther')):''}${dr&&dr.reached?' · '+esc(t('svsReached').replace('{0}',dr.reached)):''}${_svsSmall(st.n)}</div>${body}</section>`;
}
function _svsCols(items,cls){const mx=Math.max(1,...items.map(x=>x.n));return`<div class="svs-cols${cls?' '+cls:''}">${items.map(x=>`<div class="svs-col${x.mark?' svs-col-mark':''}" title="${esc(x.l+': '+x.n+(x.mark?' · '+x.mark:''))}"><span class="svs-col-v num">${x.n||''}</span><i data-cssv="${_cssv({'--h':_svsR(x.n/mx*100,1)+'%'})}"></i><span class="svs-col-l num">${esc(x.s)}</span>${x.mark?`<span class="svs-col-m">${esc(x.mark)}</span>`:''}</div>`).join('')}</div>`;}
function _svsResHtml(){
  const A=_svs(),C=A.cur,Rr=A.res[C.id]||{},R=Rr.data;
  if(!R)return Rr.err?_loadErr(esc(t('svsLoadErr')),_on('_svsResReload')):skeletonList();
  const rv=C.rv,f=rv.f,S0=C.d.settings,{all,q:qrows}=_svsRows(),T=_svsTiles(all,R.eligible,_svsInt(S0.goal,0),f.ver),items=_svsQList(C.row),anon=!!(R.survey&&(R.survey.settings||{}).anonymous);
  C._drop=_svsDrop(C.row,all);
  const opt=(k,v,l)=>`<option value="${esc(v)}"${f[k]===v?' selected':''}>${esc(l)}</option>`,sel=(k,lbl,os)=>_fField(esc(lbl),`<select aria-label="${esc(lbl)}" data-on-change="${_on('_svsRv',k,_P('value'))}">${opt(k,'',t('filterAll'))+os.map(([v,l])=>opt(k,v,l)).join('')}</select>`);
  const uniq=fn=>[...new Set(R.responses.map(fn).filter(Boolean))].sort(),day=(k,lbl)=>_fField(esc(lbl),`<input type="date" aria-label="${esc(lbl)}" value="${esc(f[k])}" data-on-change="${_on('_svsRv',k,_P('value'))}">`);
  const main=sel('ver',t('svsFVer'),[['member',t('svsVerMember')],['other',t('svsVerOther')]])+sel('st',t('colStatus'),[['done',t('svsStDone')],['partial',t('svsStPartial')]])+day('from',t('svsFFrom'))+day('to',t('svsFTo'))
    +sel('g',t('svsByGender'),uniq(r=>(r.seg||{}).g).map(k=>[k,_svsGLabel('g',k)]))+sel('nat',t('svsByNat'),uniq(r=>(r.seg||{}).nat).map(k=>[k,_svsGLabel('nat',k)]))+sel('age',t('svsByAge'),SVS_AGES.map(k=>[k,k]))+sel('lang',t('svsByLang'),uniq(r=>r.lang).map(k=>[k,_svsGLabel('lang',k)]));
  const sw=(k,lbl)=>`<label class="vm-switch svs-sw svs-rsw"><input type="checkbox" class="web-toggle" role="switch" id="svs-rv-${k}"${rv[k]?' checked':''} data-on-change="${_on('_svsRv',k,_P('checked'))}"><span>${esc(lbl)}</span></label>`;
  const exp=_can('export')?`<button type="button" class="btn-sm btn-secondary svs-x-csv" data-on-click="${_on('_svsCsv')}">CSV</button><button type="button" class="btn-sm btn-secondary svs-x-xlsx" data-on-click="${_on('_svsXlsx')}">Excel</button><button type="button" class="btn-sm btn-secondary svs-x-pdf" data-on-click="${_on('_svsPrint')}">PDF</button>`:'';
  const V=['q','txt','ppl'].includes(rv.view)?rv.view:'sum',vb=(k,lbl,n)=>`<button type="button" class="filter-pill${V===k?' active':''}" aria-pressed="${V===k}" data-view="${k}" data-on-click="${_on('_svsView',k)}">${esc(lbl)}${n==null?'':_cnt(String(n))}</button>`;
  const views=`<div class="svs-seg svs-views" role="group" aria-label="${esc(t('svsTabResults'))}">${vb('sum',t('svsXSummary'))}${vb('q',t('svsTabQuestions'),items.length)}${vb('txt',t('svsVTx'),_svsTxItems(C.row,qrows).length)}${vb('ppl',t('svsRespT'),all.length)}</div>`;
  const bar=`<div class="filter-bar svs-rbar">${listToolbar({key:'svsr',f:[main,'',_fS(_svsRvF,'ver st from to g nat age lang'),_svsPaint],extra:`${V!=='q'?'':`<label class="filter-field svs-by"><span class="filter-field-lbl">${esc(t('svsSplitBy'))}</span><select id="svs-rv-by" data-on-change="${_on('_svsRv','by',_P('value'))}">${Object.keys(SVS_BY).map(k=>`<option value="${k}"${rv.by===k?' selected':''}>${esc(t(SVS_BY[k]))}</option>`).join('')}</select></label>`}
      ${sw('inc',t('svsIncPartial'))}${V==='q'?sw('full',t('svsFull100')):''}<span class="svs-grow"></span>${exp}<button type="button" class="btn-sm btn-muted svs-refresh" data-on-click="${_on('_svsResReload')}">${esc(t('svsRefresh'))}</button>`})}</div>`;
  const tile=(k,v,l,sub)=>`<div class="svs-tile" data-tile="${k}"><b class="num">${esc(_svsN(v))}</b><span>${esc(l)}</span>${sub?`<small class="am-meta">${sub}</small>`:''}</div>`;
  const tiles=`<div class="svs-tiles">${tile('done',T.done,t('svsTDone'),_svsSmall(T.done).trim())}${tile('rate',T.rate==null?null:T.rate+'%',t('svsTRate'),esc(_tnk('svsTRateSub',T.pool).replace('{0}',T.pool)))}${tile('completion',T.completion==null?null:T.completion+'%',t('svsTCompletion'),esc(t('svsTCompletionSub').replace('{0}',T.started)))}
    ${tile('median',T.median==null?null:_svsSecs(T.median),t('svsTMedian'))}${tile('split',T.member+' / '+T.other,t('svsTSplit'))}${T.goal?tile('goal',T.goalPct+'%',t('svsTGoal'),`<span class="svs-meter" role="img" aria-label="${esc(T.done+' / '+T.goal)}"><i data-cssv="${_cssv({'--w':T.goalPct+'%'})}"></i></span> <span class="num">${T.done} / ${T.goal}</span>`):''}</div><p class="am-meta svs-bench">${esc(t('svsBench'))}</p>`;
  const F=_svsFunnel(R.reach,R.responses),fx=F.seen||1,fb=(l,n)=>({l,w:n/fx*100,v:`${n} · ${Math.round(_svsPct(n,fx))}%`});
  const funnel=`<section class="svs-card svs-funnel" aria-labelledby="svs-h-fun"><h3 id="svs-h-fun" class="svs-h3">${esc(t('svsFunnel'))}</h3>${_svsBars([fb(t('svsFSeen'),F.seen),fb(t('svsFOpened'),F.opened),fb(t('svsFStarted'),F.started),fb(t('svsFDone'),F.done)])}
    ${F.pop?`<p class="am-meta svs-popline">${esc(t('svsPopLine').replace('{0}',F.pop).replace('{1}',F.start).replace('{2}',F.later))}</p>`:''}${_svsNumT([t('svsFunnel'),t('svsCount')],[[t('svsFSeen'),F.seen],[t('svsFOpened'),F.opened],[t('svsFStarted'),F.started],[t('svsFDone'),F.done],[t('svsFPop'),F.pop],[t('svsFStart'),F.start],[t('svsFLater'),F.later]])}</section>`;
  const D=_svsDays(all,C.row),days=D.length?`<section class="svs-card svs-days" aria-labelledby="svs-h-day"><h3 id="svs-h-day" class="svs-h3">${esc(t('svsPerDay'))}</h3>${_svsCols(D.map(x=>({l:x.d,s:x.d.slice(8),n:x.n,mark:x.open?t('svsOpened'):x.close?t('svsClosedOn'):''})))}
    <p class="am-meta" dir="ltr">${esc(D[0].d)} – ${esc(D[D.length-1].d)}</p>${_svsNumT([t('svsDay'),t('svsCount')],D.filter(x=>x.n||x.open||x.close).map(x=>[x.d+(x.open?' ('+t('svsOpened')+')':x.close?' ('+t('svsClosedOn')+')':''),x.n]))}</section>`:'';
  const drop=items.length?`<section class="svs-card svs-drop" aria-labelledby="svs-h-drop"><h3 id="svs-h-drop" class="svs-h3">${esc(t('svsDropT'))}</h3>${(()=>{const mx=Math.max(1,...items.map(it=>(C._drop[it.q.id]||{}).reached||0));return _svsBars(items.map((it,i)=>{const e=C._drop[it.q.id]||{reached:0,answered:0};return{l:(i+1)+'. '+(_svsTx(it.q.label,_svsL())||t('svsNoLabel')),w:e.answered/mx*100,v:t('svsDropV').replace('{0}',e.answered).replace('{1}',e.reached)};}));})()}
    ${_svsNumT([t('svsQLabel'),t('svsDropReached'),t('svsDropAnswered')],items.map((it,i)=>{const e=C._drop[it.q.id]||{reached:0,answered:0};return[(i+1)+'. '+_svsTx(it.q.label,_svsL()),e.reached,e.answered];}))}</section>`:'';
  const PL=V==='ppl'?_svsPplList():[],shown=PL.slice(0,rv.n),ro=_svsRo(),P=rv.pp;
  const popt=(v,lbl)=>`<option value="${v}"${P.sort===v?' selected':''}>${esc(lbl)}</option>`;
  const pbar=`<div class="svs-tbar"><input type="search" class="search-input svs-pp-s" id="svs-pp-s" aria-label="${esc(t(anon?'svsSearchAns':'svsPpSearch'))}" placeholder="${esc(t(anon?'svsSearchAns':'svsPpSearch'))}" value="${esc(P.s)}" data-on-input="${_on('_svsRv2','pp','s',_P('value'))}">
    ${_fField(esc(t('svsSortL')),`<select id="svs-pp-sort" aria-label="${esc(t('svsSortL'))}" data-on-change="${_on('_svsRv2','pp','sort',_P('value'))}">${popt('',t('svsSoNew'))+popt('old',t('svsSoOld'))+(anon?'':popt('name',t('svsSoName')))+popt('most',t('svsSoMost'))+popt('few',t('svsSoFew'))+popt('slow',t('svsSoSlow'))}</select>`)}
    <label class="vm-switch svs-sw svs-rsw"><input type="checkbox" class="web-toggle" role="switch" id="svs-pp-w"${P.w?' checked':''} data-on-change="${_on('_svsRv2','pp','w',_P('checked'))}"><span>${esc(t('svsPpWrote'))}</span></label></div>`;
  const resp=`<section class="svs-card svs-resp" aria-labelledby="svs-h-resp"><h3 id="svs-h-resp" class="svs-h3">${esc(t('svsRespT'))} <span class="am-meta num">${PL.length}</span></h3>${anon?`<p class="am-meta svs-anon">${esc(t('svsAnonLine'))}</p>`:''}${all.length?pbar:''}
    ${PL.length?`<ul class="svs-rl">${shown.map(r=>{const del=C.sure==='rdel|'+r.id,who=!anon&&r.customer_id?`<button type="button" class="svs-who" data-on-click="${_on('openAccountHistory',r.customer_id)}"><bdi>${esc(r.name||'—')}</bdi>${r.phone?` <bdi dir="ltr" class="am-meta">${esc(r.phone)}</bdi>`:''}</button>`:`<span class="svs-who-n">${esc(t('svsRespN').replace('{0}',r.id))}</span>`;
        return`<li class="svs-r" data-rid="${esc(String(r.id))}">${who}${_pill(r.status==='done'?'success':'warning',esc(t(r.status==='done'?'svsStDone':'svsStPartial')))}<span class="am-meta">${esc(t(r.version==='member'?'svsVerMember':'svsVerOther'))} · ${esc(fmtStamp(r.submitted_at||r.updated_at||r.started_at))}${r.secs?' · '+_svsSecs(r.secs):''}${(c=>c.of?' · '+esc(t('svsAnsOf').replace('{0}',c.n).replace('{1}',c.of)):'')(_svsAnsCount(C.row,r))}</span><span class="svs-grow"></span>
          <button type="button" class="btn-sm btn-secondary svs-r-open" data-on-click="${_on('_svsSheet',r.id)}">${esc(t('svsSheetBtn'))}</button>${ro?'':`<button type="button" class="btn-sm ${del?'btn-red':'btn-muted'} svs-r-del" data-on-click="${_on('_svsRespDel',r.id)}">${esc(t(del?'svsSure':'deleteBtn'))}</button>`}</li>`;}).join('')}</ul>
      ${PL.length>shown.length?`<button type="button" class="btn-sm btn-secondary svs-more" data-on-click="${_on('_svsRv','n',1)}">${esc(t('svsMore').replace('{0}',PL.length-shown.length))}</button>`:''}`:`<p class="am-meta svs-none">${esc(t(all.length?'svsNoMatch':'svsNoResp'))}</p>`}
    ${ro||!R.responses.length?'':`<div class="ca-actions"><button type="button" class="btn-sm btn-red svs-clear" data-on-click="${_on('_svsClearOpen')}">${esc(t('svsClearAll'))}</button></div>`}</section>`;
  // Questions: every kind, or the choices, the scores or the written ones; in the survey's order or by how many answered
  const kind=q=>q.type==='text'||q.type==='long'?'txt':SVS_NUM.includes(q.type)?'num':'pick',ansN=it=>(C._drop[it.q.id]||{}).answered||0;
  let QL=items.map((it,i)=>({it,i})).filter(x=>!rv.qk||kind(x.it.q)===rv.qk);if(rv.qs)QL=QL.slice().sort((a,b)=>(rv.qs==='few'?ansN(a.it)-ansN(b.it):ansN(b.it)-ansN(a.it))||a.i-b.i);
  const kp=(k,lbl)=>{const n=k?items.filter(it=>kind(it.q)===k).length:items.length;return n||!k?`<button type="button" class="filter-pill${rv.qk===k?' active':''}" aria-pressed="${rv.qk===k}" data-qk="${k}" data-on-click="${_on('_svsRv','qk',k)}">${esc(lbl)}${_cnt(String(n))}</button>`:'';};
  const qbar=items.length?`<div class="svs-tbar svs-qbar"><div class="svs-seg svs-qks" role="group" aria-label="${esc(t('svsType'))}">${kp('',t('filterAll'))}${kp('pick',t('svsQkPick'))}${kp('num',t('svsQkNum'))}${kp('txt',t('svsQkTxt'))}</div>
    ${_fField(esc(t('svsSortL')),`<select id="svs-rv-qs" aria-label="${esc(t('svsSortL'))}" data-on-change="${_on('_svsRv','qs',_P('value'))}">${[['',t('svsSoOrder')],['most',t('svsSoMost')],['few',t('svsSoFew')]].map(([v,x])=>`<option value="${v}"${rv.qs===v?' selected':''}>${esc(x)}</option>`).join('')}</select>`)}</div>`:'';
  const body=V==='q'?`${qbar}<div class="svs-qcs">${items.length?QL.map(x=>_svsQCard(x.it,qrows,x.i)).join(''):_emptyState(esc(t('svsNoQ')),{icon:'clip'})}</div>`
    :V==='txt'?_svsTxHtml():V==='ppl'?resp:`${tiles}<div class="svs-grid2">${funnel}${days}</div>${_svsWhoCard(all)}${drop}`;
  return`${views}${bar}${_svsAnsChips()}<div class="svs-view" data-view="${V}">${body}</div>`;
}
// ── One answer sheet, deleting one, clearing all ──
function _svsAnsTxt(q,a,l){
  const v=(a||{})[q.id];if(!_svsHas(v))return'';
  const one=x=>{const o=x==='other'?{id:'other'}:x==='pnts'?{id:'pnts'}:x==='yes'||x==='no'?{id:x}:(q.options||[]).find(y=>y.id===x);return o?_svsOptLbl(q,o,l)+(x==='other'&&a[q.id+':o']?': '+a[q.id+':o']:''):String(x);};
  if(Array.isArray(v))return v.map(one).join(q.type==='rank'?' > ':'; ');
  return SVS_PICK.includes(q.type)?one(String(v)):String(v);
}
function _svsSheet(rid){
  const C=_svs().cur,R=_svsRes(),r=R&&R.responses.find(x=>String(x.id)===String(rid));if(!C||!r)return;
  const qs=(((C.row.def||{}).versions||{})[C.row.split?r.version:'other']||{}).questions||[],l=_svsL(),anon=!r.customer_id;
  C.rv.open=rid;
  const L0=C.rv.view==='ppl'?_svsPplList():_svsRows().all,L=L0.some(x=>String(x.id)===String(rid))?L0:R.responses,i=L.findIndex(x=>String(x.id)===String(rid)),sg=r.seg||{};
  const nb=(cls,j,lbl)=>`<button type="button" class="btn-sm btn-secondary ${cls}"${L[j]?'':' disabled'} data-on-click="${_on('_svsSheet',L[j]?L[j].id:r.id)}">${lbl}</button>`;
  const nav=L.length>1?`<div class="svs-sheet-nav">${nb('svs-sheet-prev',i-1,'‹ '+esc(t('svsPrev')))}<span class="am-meta num">${esc(t('svsPosOf').replace('{0}',i+1).replace('{1}',L.length))}</span>${nb('svs-sheet-next',i+1,esc(t('svsNext'))+' ›')}</div>`:'';
  const about=[sg.g?_svsGLabel('g',sg.g):'',sg.nat?_svsGLabel('nat',sg.nat):'',sg.age||'',sg.since==null?'':t('svsBySince')+': '+sg.since].filter(Boolean).join(' · ');
  const who=anon?'':`<div class="svs-sheet-who">${r.phone?`<bdi dir="ltr">${esc(r.phone)}</bdi>`:''}<button type="button" class="btn-sm btn-secondary svs-sheet-acct" data-on-click="${_on('_svsAcct',r.customer_id)}">${esc(t('svsOpenAcct'))}</button></div>`;
  _svsPop('sheet',anon?t('svsRespN').replace('{0}',r.id):(r.name||t('svsRespN').replace('{0}',r.id)),`${who}<div class="am-meta svs-sheet-m">${esc(t(r.status==='done'?'svsStDone':'svsStPartial'))} · ${esc(t(r.version==='member'?'svsVerMember':'svsVerOther'))} · ${esc(fmtStamp(r.submitted_at||r.updated_at||r.started_at))}${r.lang?' · '+esc(_svsGLabel('lang',r.lang)):''}${r.secs?' · '+_svsSecs(r.secs):''}${about?'<br>'+esc(about):''}</div>
    <dl class="svs-sheet">${qs.filter(_svsAns).map((q,i)=>{const v=_svsAnsTxt(q,r.answers,l);return`<div><dt>${i+1}. ${esc(_svsTx(q.label,l)||t('svsNoLabel'))}</dt><dd>${v?`<bdi>${esc(v)}</bdi>`:`<span class="am-meta">${esc(t('svsSkipped'))}</span>`}</dd></div>`;}).join('')}</dl>${nav}`);
}
async function _svsRpc(fn,args){let r;try{r=await sb.rpc(fn,args);}catch(e){r={error:e};}if(_writeErr(r,'surveys '+fn))return null;if(r.data&&r.data.ok===false){toast(t('svsGone'),'error');return null;}return r.data||{ok:true};}
async function _svsRespDel(rid){
  if(_svsRo()){_roRefusal();return;}const C=_svs().cur;if(!C||C.busy)return;
  if(C.sure!=='rdel|'+rid){C.sure='rdel|'+rid;_svsPaint();return;}
  C.sure='';C.busy=true;const ok=await _svsRpc('staff_survey_response_delete',{p_id:Number(rid)});C.busy=false;if(!ok){_svsPaint();return;}
  const msg=_lgw(()=>t('svsRespDeleted').replace('{0}',rid).replace('{1}',_svsTitle(C.row)));logAction(msg,{k:'surveys',e:'survey_responses',id:String(rid)});toast(msg,'success');_svsResLoad(true);
}
function _svsClearOpen(){
  if(_svsRo()){_roRefusal();return;}const R=_svsRes();if(!R)return;
  _svsPop('clear',t('svsClearAll'),`<p>${esc(_tnk('svsClearBody',R.responses.length).replace('{0}',R.responses.length))}</p><div class="form-group"><label for="svs-clear-in">${esc(t('svsClearType').replace('{0}','DELETE'))}</label><input type="text" id="svs-clear-in" dir="ltr" autocomplete="off" autocapitalize="characters" maxlength="10"></div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_svsPopClose')}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-red svs-clear-go" data-on-click="${_on('_svsClearGo')}">${esc(t('svsClearAll'))}</button></div>`);
}
async function _svsClearGo(){
  const C=_svs().cur,el=document.getElementById('svs-clear-in');if(!C||!el||C.busy)return;
  if(String(el.value||'').trim().toUpperCase()!=='DELETE'){toast(t('svsClearType').replace('{0}','DELETE'),'error');try{el.focus();}catch(_){}return;}
  C.busy=true;const ok=await _svsRpc('staff_survey_clear',{p_survey:C.id});C.busy=false;if(!ok)return;
  _svsPopClose();const msg=_lgw(()=>t('svsCleared').replace('{0}',_svsTitle(C.row)));logAction(msg,{k:'surveys',e:'survey_responses',id:String(C.id)});toast(msg,'success');_svs().at=0;_svsLoad(true);_svsResLoad(true);
}
// ── Export: a row per answer sheet, a column per question (several picks as "a; b"); no names when anonymous ──
function _svsExp(){
  const C=_svs().cur,R=_svsRes(),l=_svsL(),items=_svsQList(C.row),anon=!!((R.survey||{}).settings||{}).anonymous,rows=_svsRows().q;
  const head=[t('svsXId'),t('colStatus'),t('svsFVer'),t('svsByLang'),t('svsXStarted'),t('svsXSent'),t('svsXSecs'),...(anon?[]:[t('svsXName'),t('svsXPhone')]),t('svsByGender'),t('svsByNat'),t('svsByAge'),t('svsBySince'),...items.map((it,i)=>(i+1)+'. '+(_svsTx(it.q.label,l)||it.q.id))];
  const body=rows.map(r=>{const s=r.seg||{};return[r.id,t(r.status==='done'?'svsStDone':'svsStPartial'),t(r.version==='member'?'svsVerMember':'svsVerOther'),r.lang||'',r.started_at?fmtStamp(r.started_at):'',r.submitted_at?fmtStamp(r.submitted_at):'',r.secs==null?'':r.secs,...(anon?[]:[r.name||'',r.phone||'']),s.g?_svsGLabel('g',s.g):'',s.nat?_svsGLabel('nat',s.nat):'',s.age||'',s.since==null?'':s.since,
    ...items.map(it=>{const q=it.vers.includes(r.version)?(it.q2&&r.version==='other'?it.q2:it.q):null;if(!q)return'';const v=(r.answers||{})[q.id];return SVS_NUM.includes(q.type)&&_svsHas(v)?Number(v):_svsAnsTxt(q,r.answers,l);})];});
  return{head,body,anon,items,rows};
}
function _svsFile(ext){const C=_svs().cur;return`survey-${C.id}_${_ksaDayOf(Date.now())}.${ext}`;}
function _svsExpDone(X,via){const what=_lgw(()=>t('svsTitle')+': '+_svsTitle(_svs().cur.row));_piiExport(what,X.body.length,X.anon?[]:['phone'],via);try{logAction(_lgw(()=>_tnk('logCsvExport',X.body.length,1).replace('{0}',_lgwV(what)).replace('{1}',String(X.body.length))));}catch(_){}}
function _svsCsv(){
  if(!_can('export'))return;
  const X=_svsExp();if(!X.body.length){toast(t('svsNoResp'),'warning');return;}
  const csv=[X.head,...X.body,[_takenBy(X.body.length)]].map(r=>r.map(_csvCell).join(',')).join('\n'),url=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'}));S._svsCsvLast=csv;
  const a=document.createElement('a');a.href=url;a.download=_svsFile('csv');a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},4000);
  _svsExpDone(X,'export');
}
// The per-question numbers as rows (Excel's second sheet, the printable sheet's tables).
function _svsSumRows(X){
  const l=_svsL(),out=[];
  X.items.forEach((it,i)=>{const q=it.q,st=_svsStat(q,X.rows.filter(r=>it.vers.includes(r.version)),it.q2),nm=(i+1)+'. '+(_svsTx(q.label,l)||q.id);
    if(st.opts&&q.type!=='rank')st.opts.forEach(o=>out.push([nm,_svsOptLbl(q,o.o,l),o.n,o.pct+'%']));
    else if(st.opts)st.opts.forEach(o=>out.push([nm,_svsOptLbl(q,o.o,l),o.n,o.avg==null?'':t('svsAvgRank').replace('{0}',o.avg)]));
    else if(st.dist){st.dist.forEach(d=>out.push([nm,String(d.v),d.n,d.pct+'%']));out.push([nm,t('svsMean'),st.n,_svsN(st.mean)]);if(st.score!=null)out.push([nm,t('svsNpsScore'),st.n,st.score]);}
    else if(st.hist){out.push([nm,t('svsMin')+' / '+t('svsMedian')+' / '+t('svsMean')+' / '+t('svsMax'),st.n,[st.min,st.median,st.mean,st.max].map(_svsN).join(' / ')]);}
    else out.push([nm,t(SVS_TY[q.type]),st.n,'']);
    if(st.pnts)out.push([nm,t('svsPntsL'),st.pnts,'']);});
  return out;
}
function _svsXlsx(){
  if(!_can('export'))return;
  const X=_svsExp();if(!X.body.length){toast(t('svsNoResp'),'warning');return;}const sum=_svsSumRows(X),l=_svsL();
  const wr=_svsTxSort(_svsTxItems(_svs().cur.row,X.rows),'').sort((a,b)=>a.qi-b.qi).map(x=>[(x.qi+1)+'. '+(_svsTx(x.q.label,l)||x.qid)+(x.o?' ('+t('svsOtherL')+')':''),x.txt,...(X.anon?[]:[x.r.name||'',x.r.phone||'']),t(x.r.version==='member'?'svsVerMember':'svsVerOther'),x.at?fmtStamp(x.at):'',x.r.id]);
  _vrbXlsx([{name:t('svsRespT'),head:X.head,widths:X.head.map((_,i)=>i<13?14:30),rows:X.body,st:X.body.map(()=>0),filter:1},{name:t('svsXSummary'),head:[t('svsQLabel'),t('svsAnswer'),t('svsCount'),'%'],widths:[44,34,10,14],rows:sum,st:sum.map(()=>0)},
    ...(wr.length?[{name:t('svsVTx'),head:[t('svsQLabel'),t('svsAnswer'),...(X.anon?[]:[t('svsXName'),t('svsXPhone')]),t('svsFVer'),t('svsXSent'),t('svsXId')],widths:[40,70,...(X.anon?[]:[24,16]),18,18,10],rows:wr,st:wr.map(()=>0),filter:1}]:[])],_svsFile('xlsx'));
  _svsExpDone(X,'export');
}
function _svsPrint(){
  if(!_can('export'))return;
  const C=_svs().cur,R=_svsRes(),X=_svsExp(),{all}=_svsRows(),T=_svsTiles(all,R.eligible,_svsInt(C.d.settings.goal,0),C.rv.f.ver),sum=_svsSumRows(X),what=t('svsTitle');
  const tl=(v,l)=>`<div class="total-item"><span class="total-num">${esc(_svsN(v))}</span><span class="total-lbl">${esc(l)}</span></div>`,by={};sum.forEach(r=>{(by[r[0]]=by[r[0]]||[]).push(r);});
  const body=`<div class="totals">${tl(T.done,t('svsTDone'))}${tl(T.rate==null?null:T.rate+'%',t('svsTRate'))}${tl(T.completion==null?null:T.completion+'%',t('svsTCompletion'))}${tl(T.median==null?null:_svsSecs(T.median),t('svsTMedian'))}${tl(T.member+' / '+T.other,t('svsTSplit'))}</div>
    ${Object.keys(by).map(k=>`<h2>${esc(k)}</h2><table><thead><tr><th>${esc(t('svsAnswer'))}</th><th>${esc(t('svsCount'))}</th><th>%</th></tr></thead><tbody>${by[k].map(r=>`<tr><td class="rp-name"><bdi>${esc(String(r[1]))}</bdi></td><td>${esc(String(r[2]))}</td><td>${esc(String(r[3]))}</td></tr>`).join('')}</tbody></table>`).join('')||`<div class="rp-none">${esc(t('svsNoResp'))}</div>`}`;
  const html=_reportShell({rid:'surveys',kind:esc(what),title:esc(_svsTitle(C.row)),subtitle:esc(_tnk('svsNAns',X.body.length).replace('{0}',X.body.length)),maxWidth:'900px',body});
  logAction(_lgw(()=>t('logPrintedReport')));
  if(_openReport(html,1000,760,null)===null)toast(t('repPopupBlocked'),'info');
}
