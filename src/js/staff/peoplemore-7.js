// ── People > Tidy answers (the user, 2026-12-06: "add me a page that has all similarities in fields and allow me to name
// them in one name, for example if someones profession is student and another one is college or stdent show it to me and
// allow me to unify answers as much as possible and show me answers that may look wrong to correct them or for me to ask
// them to correct them"). The two answers riders type freely, profession and company or school (S.customers holds both):
// - Similar answers: answers that seem to mean the same, grouped (_dcGroups), each group named once (staff_answer_name).
// - May look wrong: no-answers, junk, a title, numbers, a link, a place given as a job and the reverse, the rider's own
//   name, the same answer in both fields (_dcWrong); Correct, Ask to correct (the usual flag dialog) or Looks right.
// - All answers: every answer with its count, any set picked by hand and named.
// - Saved names: what the database now gives later answers with the same letters (answer_names); Forget takes one off.
// The database (migration 20261206200000) also gives every word a capital first letter on every save, and tidied every
// account once. "Not the same" and "Looks right" are the whole team's (staff_options answers_tidy_ok).
const DC_OK_KEY='answers_tidy_ok',DC_FIELDS=['profession','workplace'];
const DC_WHY={Link:'ansWhyLink',None:'ansWhyNone',Title:'ansWhyTitle',Junk:'ansWhyJunk',Num:'ansWhyNum',Short:'ansWhyShort',Repeat:'ansWhyRepeat',Place:'ansWhyPlace',Job:'ansWhyJob',Long:'ansWhyLong',Name:'ansWhyName',Same:'ansWhySame',Abbr:'ansWhyAbbr'};
const DC_NONE=['none','non','nn','na','nil','no','nothing','notapplicable','dontknow','idontknow','donthave','idonthave','idonthaveone','dont','nothave','null','empty','nope','لايوجد','لاتوجد','لابوجد','لايجود','لا','ماعندي','مافي','لاشيء','بدون','غيرموجود','لاينطبق'];
const DC_JUNK=['abc','abcd','abcde','asd','asdf','asdfg','qwe','qwer','qwert','qwerty','test','testing','tester','xx','xxx','hello','hi','ok','okay','yes','idk','youknow','whatever','anything','something','lol','haha','private','secret','nome','name','profession','company','work','job','home','micro'];
const DC_TITLES=['mr','ms','mrs','miss','sir','madam','madame','mx'];
const DC_PLACE=/(^| )(company|co|ltd|llc|inc|corp|corporation|group|university|college|school|academy|hospital|clinic|bank|airlines?|ministry|authority|holding|est|شرك|جامع|مستشفي|مستشف|وزار|بنك|مؤسس|هيئ)( |$)/; // Arabic as _dcWords leaves it (feminine ending off)
const DC_JOBS=['student','engineer','doctor','teacher','nurse','accountant','employee','manager','designer','lawyer','pharmacist','consultant','architect','coach','trainer','pilot','sales','marketing','admin','photographer','programmer','developer','dentist','surgeon','physician','writer','artist','chef','barista','officer','specialist','director','analyst','intern','founder','ceo','professor','instructor','merchant'];
let _dcCache=null,_dcGen=0;
function _dcSt(){if(!S._dc)S._dc={field:'profession',view:'groups',q:'',sort:'n',why:'',sel:new Set(),off:new Set(),cap:30,rem:true,names:null};return S._dc;}
function _dcSp(v){return String(v==null?'':v).replace(/\s+/g,' ').trim();}
// Capitals as the database writes them (_cap_words): every word's first letter, short joining words typed small stay small
// unless they open the answer, a word opening with a digit is left alone; nothing else changes.
const DC_SMALL=['of','and','at','in','the','for','to','on','by','with','from','or','de','da','do','du','des','del','la','le','y','e','et','&'];
function _dcCap(v){return _dcSp(v).split(' ').map((w,i)=>{if(i&&DC_SMALL.includes(w))return w;const m=/^([("'[“‘«]*)(.*)$/u.exec(w);const r=m[2];return /^\p{L}/u.test(r)?m[1]+r.charAt(0).toLocaleUpperCase()+r.slice(1):w;}).join(' ');}
// One word for words that mean the same (after _dcFold has folded case, accents, Arabic letter forms, feminine endings
// and English plurals). Round two (the user, 2026-12-06: "refresh and look for other similarities and go beyond"): job
// words in Portuguese, Spanish and French riders typed, the field for the role (nursing, physical therapy), and the
// Arabic answers staff had already named one by one.
const DC_SAME={dr:'doctor',doc:'doctor',physician:'doctor',medico:'doctor',medecin:'doctor',eng:'engineer',engr:'engineer',enginner:'engineer',
  engenheiro:'engineer',ingeniero:'engineer',ingenieur:'engineer',med:'medical',mbbs:'medical',طب:'medical',mgr:'manager',mngr:'manager',prof:'professor',
  uni:'university',notemployee:'unemployed',notemployed:'unemployed',jobless:'unemployed',selfemployed:'freelancer',freelance:'freelancer',freelancing:'freelancer',
  autonoma:'freelancer',autonomo:'freelancer',etudiant:'student',etudiante:'student',estudiante:'student',estudante:'student',nursing:'nurse',
  administration:'admin',administrative:'admin',administrator:'admin',accounting:'accountant',architecture:'architect',pharmacy:'pharmacist',
  marketer:'marketing',marketeer:'marketing',financial:'finance',banking:'banker',designer:'design',physiotherapy:'physiotherapist',
  dolar:'housewife',homemaker:'housewife',housewife:'housewife',physicaltherapy:'physiotherapist',physicaltherapist:'physiotherapist',
  businessowner:'entrepreneur',businesswoman:'entrepreneur',businessman:'entrepreneur',fitnesscoach:'personaltrainer',fitnesstrainer:'personaltrainer',
  personaltrainer:'personaltrainer',medicaldoctor:'doctor',
  طالب:'student',مهندس:'engineer',دكتور:'doctor',طبيب:'doctor',محاسب:'accountant',ممرض:'nurse',تمريض:'nurse',معلم:'teacher',مدرس:'teacher',مصمم:'design',
  تصميم:'design',داخلي:'interior',محامي:'lawyer',مصور:'photographer',موظف:'employee',مدرب:'coach',طيار:'pilot',متقاعد:'retired',مبيعات:'sales',
  تسويق:'marketing',اداري:'admin',ادار:'admin',صيدلي:'pharmacist',مستشار:'consultant',مدير:'manager',تاجر:'merchant',عاطل:'unemployed',مبرمج:'programmer',
  كاتب:'writer',فنان:'artist',مترجم:'translator',طاهي:'chef',عسكري:'military',معماري:'architect',برستا:'barista',
  علاجطبيعي:'physiotherapist',لااعمل:'unemployed',غيرموظف:'unemployed',مااشتغل:'unemployed',عملحر:'freelancer',شغلحر:'freelancer',اعمالحر:'freelancer',
  ربهمنزل:'housewife',ربيمنزل:'housewife',رجلاعمال:'entrepreneur',تقنيمعلومات:'it',
  // organisations: the Arabic names riders gave beside the English ones staff named
  جامعالملكعبدالعزيز:'king abdulaziz university',مستشفيجامعالملكعبدالعزيز:'king abdulaziz university hospital',جامعجده:'university of jeddah',
  الخطوطالسعودي:'saudia',طيرانالسعودي:'saudia',وزارالصح:'ministry of health',ارامكو:'aramco',بترومين:'petromin',
  البنكالاهليالسعودي:'saudi national bank',جامعامالقري:'umm alqura university',وزارالحرسالوطني:'national guard',ايكيا:'ikea',جمجوم:'jamjoom',
  شركالجفالي:'juffali',مستشفيشرقجده:'east jeddah hospital',التعاوني:'tawuniya',
  saudiaairline:'saudia',saudiarabianairline:'saudia',johnsonjohnson:'j j',nestle:'nestle'};
const DC_STUDY=['college','university','uni','undergraduate','undergrad','جامع','جامعي']; // with "student", or alone in a profession: a student
// In a company or school: joining words and the company's legal form say nothing about which one it is.
const DC_ORG_DROP=['of','the','and','for','at','in','company','co','corp','corporation','inc','llc','ltd','pvt','private','limited','group','holding','holdings','est','شرك','مؤسس'];
// A shorter answer that is only one of these words never takes in the longer ones that start with it (King, Dar, Saudi ...).
const DC_GENERIC=['king','saudi','national','al','dar','ministry','university','hospital','school','company','bank','health','hotel','jeddah','makkah','private','home','free','life','international','global','arab','arabian','medical','center','centre','group','sport','sports','student','new','first','east','west','north','south','the','my','own','مستشفي','جامع','وزار','مركز','شرك'];
function _dcFold(v){
  const s=String(v||'').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/ـ/g,'').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[أإآٱ]/g,'ا').replace(/['’`]/g,'').replace(/&/g,' and ');
  return s.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(x=>{
    if(/^[؀-ۿ]+$/.test(x)&&x.length>=4&&x.endsWith('ه'))return x.slice(0,-1);
    if(/^[a-z]+$/.test(x)&&x.length>4&&x.endsWith('s')&&!/(ss|us|is)$/.test(x))return x.slice(0,-1);
    return x;});
}
// An answer's words, folded and with the words that mean the same as one (a whole answer first: "غير موظف" is unemployed,
// not "not" and "employee").
function _dcWords(v){
  let w=_dcFold(v);
  if(w.length>1&&['a','an','the'].includes(w[0]))w=w.slice(1);
  const raw=w.join('');if(DC_SAME[raw])return DC_SAME[raw].split(' ');
  w=w.map(x=>DC_SAME[x]||x).join(' ').split(' ');
  const join=w.join('');if(DC_SAME[join])w=DC_SAME[join].split(' ');
  if(w.includes('student'))w=w.filter(x=>!DC_STUDY.includes(x)&&x!=='at'&&x!=='in');
  return w;
}
function _dcKey(v){return _dcWords(v).join('');}
// What two answers must share to be one meaning: their words in any order (a company or school without its joining words
// and legal form).
function _dcGWords(v,field){let w=_dcWords(v);if(field==='workplace'){const x=w.filter(y=>!DC_ORG_DROP.includes(y));if(x.length)w=x;}else w=[...new Set(w)];return w;} // a profession says a word once (Doctor Physician)
function _dcOkList(){const o=S.staffOptions&&S.staffOptions[DC_OK_KEY];return Array.isArray(o)?o:_SX_NONE;}
// Every answer to the field, once each as typed (spaces folded), with who gave it.
function _dcVals(field){
  const m=new Map();
  _custLiveRows(S.customers).forEach(c=>{const v=_dcSp(c[field]);if(!v)return;let e=m.get(v);if(!e){e={v,ids:[]};m.set(v,e);}e.ids.push(c.id);});
  return [...m.values()];
}
function _dcIsNone(k){return DC_NONE.includes(k);}
// Groups of answers that seem to mean the same: the same words in any order (_dcGWords), or a letter or two apart (one in
// five letters or more, two in eight or more), or one the other plus "ing" (engineer, engineering). In a company or school
// also (round two, 2026-12-06): an abbreviation and the name it stands for (KAU, King Abdulaziz University; MOH, Ministry
// of Health; J&J, Johnson & Johnson), an answer that carries an abbreviation someone wrote in capitals as a word of its own
// (IMC, IMC College), and a shorter answer whose words start a longer one (Bupa, Bupa Arabia) unless it is one generic word
// (King, Dar, Saudi). A group with one answer in it is not a group; one staff called Not the same stays apart until
// another answer joins it.
function _dcGroups(field){
  const vals=_dcVals(field).filter(e=>{const k=_dcKey(e.v);return k&&!_dcIsNone(k)&&!DC_JUNK.includes(k);}),work=field==='workplace';
  const keys=new Map(),info=new Map();
  vals.forEach(e=>{
    const ws=_dcGWords(e.v,field);let k=ws.slice().sort().join(' ');if(!work&&DC_STUDY.includes(k.replace(/ /g,'')))k='student';
    let a=keys.get(k);if(!a){a=[];keys.set(k,a);const full=_dcWords(e.v);info.set(k,{ws,j:ws.join(''),ini:[full.map(x=>x[0]).join(''),ws.map(x=>x[0]).join('')],caps:false});}
    a.push(e);if(/^[A-Z&]{2,7}$/.test(e.v.replace(/[\s.]/g,'')))info.get(k).caps=true;
  });
  const ks=[...keys.keys()],I=ks.map(k=>info.get(k)),up=ks.map((_,i)=>i),find=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i;};
  const acr=I.map(x=>/^[a-z]{2,7}$/.test(x.j)&&(x.ws.length===1||x.ws.every(w=>w.length===1))?x.j:'');
  const abbr=(L,s,c)=>!!s&&L.ws.length>=2&&(L.ini.includes(s)||(c&&s.length>=3&&L.ws.includes(s)));
  for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++){
    const a=I[i].j,b=I[j].j,n=Math.min(a.length,b.length);
    let near=n>=5&&Math.abs(a.length-b.length)<=3&&((b.startsWith(a)&&b.slice(a.length)==='ing')||(a.startsWith(b)&&a.slice(b.length)==='ing')||(Math.abs(a.length-b.length)<=2&&_sxDist(a,b)<=(n>=8?2:1)));
    if(!near&&work){
      near=abbr(I[i],acr[j],I[j].caps)||abbr(I[j],acr[i],I[i].caps);
      if(!near){const [S0,L]=I[i].ws.length<=I[j].ws.length?[I[i],I[j]]:[I[j],I[i]];
        near=S0.ws.length<L.ws.length&&S0.j.length>=4&&!(S0.ws.length===1&&DC_GENERIC.includes(S0.ws[0]))&&S0.ws.every((w,x)=>L.ws[x]===w);}
    }
    if(near)up[find(i)]=find(j);
  }
  const by=new Map();ks.forEach((k,i)=>{const r=find(i);const a=by.get(r)||[];a.push(...keys.get(k));by.set(r,a);});
  const ok=new Set(_dcOkList()),gk=e=>_dcGWords(e.v,field).slice().sort().join(' ');
  return [...by.values()].filter(a=>a.length>1).map(a=>{
    a.sort((x,y)=>y.ids.length-x.ids.length||x.v.localeCompare(y.v));
    // The suggested name: an answer with the group's most common meaning, in Latin letters when there is one, spelled as
    // that meaning (Student before Students and Eng), most common, already tidy, shortest.
    const kn=new Map();a.forEach(e=>{const k=gk(e);kn.set(k,(kn.get(k)||0)+e.ids.length);});
    const top=[...kn.entries()].sort((x,y)=>y[1]-x[1])[0][0],lat=e=>/[a-z]/i.test(e.v)?0:1,sp=e=>_dcFold(e.v).join(' ')===top?0:1;
    const best=a.slice().sort((x,y)=>(gk(x)===top?0:1)-(gk(y)===top?0:1)||lat(x)-lat(y)||sp(x)-sp(y)
      ||y.ids.length-x.ids.length||(_dcCap(x.v)===x.v?0:1)-(_dcCap(y.v)===y.v?0:1)||x.v.length-y.v.length)[0],sug=_dcCap(best.v);
    return {key:a.map(e=>e.v).sort().join('\u001f'),vars:a,n:a.reduce((s,e)=>s+e.ids.length,0),sug};
  }).filter(g=>!ok.has('g|'+field+'|'+g.key)).sort((x,y)=>y.n-x.n||x.sug.localeCompare(y.sug));
}
// Answers that may be wrong, each with its reasons and the accounts that gave it (an account's own reasons - its name,
// the same answer in both fields - put only that account on the row).
function _dcWrong(field){
  const ok=new Set(_dcOkList()),rows=new Map(),other=field==='profession'?'workplace':'profession';
  const add=(v,why,id)=>{let r=rows.get(v);if(!r){r={v,why:new Set(),ids:new Set()};rows.set(v,r);}r.why.add(why);r.ids.add(id);};
  const memo=new Map();
  const whyOf=v=>{if(memo.has(v))return memo.get(v);const w=[],k=_dcKey(v),ws=_dcWords(v),low=v.toLowerCase();
    if(/@|https?:|www\./i.test(v))w.push('Link');
    else if(_dcIsNone(k))w.push('None');
    else if(DC_TITLES.includes(k))w.push('Title');
    else if(DC_JUNK.includes(k))w.push('Junk');
    else if(!/\p{L}/u.test(v))w.push('Num');
    else if(k.length<2||(k.length<3&&!/^\p{Lu}+$/u.test(v)&&!/[؀-ۿ]/.test(v)))w.push('Short');
    else{
      if((v.match(/\d/g)||[]).length>=5)w.push('Num');
      if(/(\p{L})\1\1/u.test(low))w.push('Repeat');
      if(field==='profession'&&DC_PLACE.test(_dcFold(v).join(' '))&&!ws.some(x=>DC_JOBS.includes(x)))w.push('Place'); // the answer's own words: its synonyms may hide them (Saudia Airlines)
      if(field==='workplace'&&ws.length===1&&DC_JOBS.includes(ws[0]))w.push('Job');
      if(v.length>=70)w.push('Long');
      if(/^[A-Za-z]{2,5}$/.test(v)&&v!==v.toUpperCase()&&!/[aeiouy]/i.test(v))w.push('Abbr'); // Nwc, Stc: an abbreviation written small (round two)
    }
    memo.set(v,w);return w;};
  _custLiveRows(S.customers).forEach(c=>{
    const v=_dcSp(c[field]);if(!v)return;
    whyOf(v).forEach(w=>add(v,w,c.id));
    const k=_dcKey(v),nk=_dcKey(c.name),first=_dcKey(String(c.name||'').split(/\s+/)[0]);
    if(k&&(k===nk||(first.length>=3&&k===first)))add(v,'Name',c.id);
    if(field==='workplace'&&k.length>=3&&k===_dcKey(c[other])&&!_dcIsNone(k))add(v,'Same',c.id);
  });
  return [...rows.values()].filter(r=>!ok.has('w|'+field+'|'+r.v)).map(r=>({v:r.v,why:[...r.why],ids:[...r.ids]})).sort((a,b)=>b.ids.length-a.ids.length||a.v.localeCompare(b.v));
}
function _dcData(){
  const d=_dcSt(),key=[S.customers,d.field,_dcOkList(),_dcGen];
  if(_dcCache&&_dcCache.key.every((x,i)=>x===key[i]))return _dcCache;
  _dcCache={key,groups:_dcGroups(d.field),wrong:_dcWrong(d.field),vals:_dcVals(d.field)};
  return _dcCache;
}
function _dcLabel(f){return t(f==='profession'?'accProfession':'accWorkplace');}
function _dcNamesLoad(){
  const d=_dcSt();if(d.names||d.namesBusy)return;d.namesBusy=true;
  // In pages (_pagedAll): one select answers 1,000 rows at most, and the names late in the alphabet went missing (app71-6).
  _pagedAll(()=>sb.from('answer_names').select('field,akey,variant,name,by_name,at').order('name').order('field').order('akey')).then(r=>{
    d.namesBusy=false;
    if(r&&r.error){d.namesGone=_rpcAbsent(r.error)||/answer_names/.test(String(r.error.message||''));d.names=d.namesGone?[]:null;if(!d.namesGone)d.namesErr=true;}
    else{d.names=r.data||[];d.namesErr=false;}
    if(_pplOpen()&&S.communityTab==='tidy')renderCommunity();
  },()=>{d.namesBusy=false;d.namesErr=true;if(_pplOpen()&&S.communityTab==='tidy')renderCommunity();});
}
function _commTidy(){
  const d=_dcSt(),D=_dcData(),ed=_editOk('community'),f=d.field;
  if(d.view==='saved')_dcNamesLoad();
  const pill=(on,label,fn)=>`<button type="button" class="filter-pill${on?' active':''}" aria-pressed="${on?'true':'false'}" data-on-click="${fn}">${label}</button>`;
  const fields=`<div class="filter-row dc-fields" role="group" aria-label="${esc(t('ansTab'))}">${DC_FIELDS.map(k=>pill(f===k,esc(_dcLabel(k)),_on('_dcSet','field',k))).join('')}</div>`;
  const nSaved=Array.isArray(d.names)?d.names.filter(x=>x.field===f).length:'';
  const views=`<div class="filter-row dc-views">${[['groups','ansVGroups',D.groups.length],['wrong','ansVWrong',D.wrong.length],['all','ansVAll',D.vals.length],['saved','ansVSaved',nSaved]].map(([k,l,n])=>pill(d.view===k,esc(t(l))+_cnt(String(n)),_on('_dcSet','view',k))).join('')}</div>`;
  let body='';
  if(d.view==='groups'){
    const gs=D.groups.slice(0,d.cap);
    body=gs.length?gs.map(g=>{const id='dc-to-'+_dcHash(g.key);return`<div class="dc-card">
      <div class="dc-vars">${g.vars.map(e=>{const off=d.off.has(f+'|'+e.v);return`<label class="dc-var${off?' off':''}"><input type="checkbox"${off?'':' checked'} data-on-change="${_on('_dcVarTick',e.v,_P('checked'),_EL)}"><bdi>${esc(e.v)}</bdi><em>${e.ids.length}</em></label>`;}).join('')}</div>
      ${ed?`<div class="dc-name-row"><input id="${id}" type="text" maxlength="${f==='profession'?80:120}" value="${esc(g.sug)}" aria-label="${esc(t('ansNameAria'))}"><button type="button" class="btn-sm btn-primary" data-on-click="${_on('_dcGroupGo',g.key,id)}">${esc(t('ansUseName'))}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_dcOkGo','g',g.key)}">${esc(t('ansNotSame'))}</button></div>`:''}
    </div>`;}).join('')+(D.groups.length>d.cap?`<button type="button" class="btn-sm btn-secondary dc-more" data-on-click="${_on('_dcSet','cap',d.cap+30)}">${esc(t('ansMore').replace('{0}',String(D.groups.length-d.cap)))}</button>`:''):_emptyState(esc(t('ansNoGroups')),{icon:'people'});
  }else if(d.view==='wrong'){
    // the reasons as filters, each with how many answers it has; Ask all shown asks every account of the answers shown
    const tally=new Map();D.wrong.forEach(r=>r.why.forEach(w=>tally.set(w,(tally.get(w)||0)+1)));
    if(d.why&&!tally.has(d.why))d.why='';
    const shown=d.why?D.wrong.filter(r=>r.why.includes(d.why)):D.wrong,rs=shown.slice(0,d.cap);
    const chips=tally.size>1?`<div class="filter-row dc-whys" role="group" aria-label="${esc(t('ansVWrong'))}">${pill(!d.why,esc(t('ansAllWhy'))+_cnt(String(D.wrong.length)),_on('_dcSet','why',''))}${Object.keys(DC_WHY).filter(w=>tally.has(w)).map(w=>pill(d.why===w,esc(t(DC_WHY[w]))+_cnt(String(tally.get(w))),_on('_dcSet','why',w))).join('')}</div>`:'';
    const nAsk=new Set(shown.flatMap(r=>r.ids)).size;
    body=chips+(ed&&shown.length>1?`<div class="dc-tools"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_dcAskAll')}">${_artIcon('flag',13)} ${esc(t('ansAskAll').replace('{0}',String(nAsk)))}</button></div>`:'');
    body+=rs.length?rs.map(r=>`<div class="dc-card dc-wrong">
      <div class="dc-w-head"><strong dir="auto"><bdi>${esc(r.v)}</bdi></strong>${r.why.map(w=>`<span class="dc-why">${esc(t(DC_WHY[w]))}</span>`).join('')}</div>
      <div class="dc-who">${r.ids.slice(0,6).map(id=>{const c=_custById(id);return`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('openAccountHistory',id)}"><bdi>${esc((c&&c.name)||'—')}</bdi></button>`;}).join('')}${r.ids.length>6?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_dcWho',r.v)}">+${r.ids.length-6}</button>`:''}</div>
      ${ed?`<div class="dc-acts">${r.why.includes('Abbr')?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on('_dcCaps',r.v)}">${esc(t('ansMakeCaps').replace('{0}',r.v.toUpperCase()))}</button>`:''}<button type="button" class="btn-sm ${r.why.includes('Abbr')?'btn-secondary':'btn-primary'}" data-on-click="${_on('_dcFix',r.v)}">${esc(t('ansFix'))}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_dcAsk',r.v)}">${_artIcon('flag',13)} ${esc(t('ansAsk'))}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_dcOkGo','w',r.v)}">${esc(t('ansRight'))}</button></div>`:''}
    </div>`).join('')+(shown.length>d.cap?`<button type="button" class="btn-sm btn-secondary dc-more" data-on-click="${_on('_dcSet','cap',d.cap+30)}">${esc(t('ansMore').replace('{0}',String(shown.length-d.cap)))}</button>`:''):_emptyState(esc(t('ansNoWrong')),{icon:'people'});
  }else if(d.view==='all'){
    const q=_dcKey(d.q),list=D.vals.filter(e=>!q||_dcKey(e.v).includes(q)||_sxHit(e.v,d.q))
      .sort(d.sort==='az'?(a,b)=>a.v.localeCompare(b.v):(a,b)=>b.ids.length-a.ids.length||a.v.localeCompare(b.v));
    const sel=[...d.sel].filter(v=>D.vals.some(e=>e.v===v));
    body=`<div class="dc-tools"><div class="search-wrap">${_artIcon('search',13)}<input id="dc-q" type="search" class="search-input" autocomplete="off" value="${esc(d.q)}" placeholder="${esc(t('ansSearch'))}" aria-label="${esc(t('ansSearch'))}" data-on-input="${_on('_dcFind',_P('value'))}"></div>
      <select id="dc-sort" aria-label="${esc(t('sortBy'))}" data-on-change="${_on('_dcSet','sort',_P('value'))}"><option value="n"${d.sort==='n'?' selected':''}>${esc(t('ansSortMost'))}</option><option value="az"${d.sort==='az'?' selected':''}>${esc(t('ansSortAz'))}</option></select>
      ${ed?`<button type="button" id="dc-pick-go" class="btn-sm btn-primary" data-on-click="${_on('_dcPickGo')}"${sel.length?'':' disabled'}>${esc(t('ansPickName').replace('{0}',String(sel.length)))}</button>`:''}</div>
      <div id="dc-all">${_dcAllRows(list,ed)}</div>`;
  }else{
    const ns=Array.isArray(d.names)?d.names.filter(x=>x.field===f):null;
    if(d.namesGone)body=`<div class="tm-note">${esc(t('dbPending'))}</div>`;
    else if(d.namesErr)body=`<div class="mny-empty" role="alert">${esc(t('errConnection'))}</div>`;
    else if(!ns)body=skeletonList();
    else if(!ns.length)body=_emptyState(esc(t('ansNoSaved')),{icon:'people'});
    else{const by=new Map();ns.forEach(x=>{const a=by.get(x.name)||[];a.push(x);by.set(x.name,a);});
      body=[...by.entries()].map(([nm,xs])=>`<div class="dc-card"><div class="dc-w-head"><strong dir="auto"><bdi>${esc(nm)}</bdi></strong></div><div class="dc-vars">${xs.map(x=>`<span class="dc-var dc-saved"><bdi>${esc(x.variant||x.akey)}</bdi>${ed?`<button type="button" class="dc-x" aria-label="${esc(t('ansForget')+': '+(x.variant||x.akey))}" data-on-click="${_on('_dcForget',x.akey)}">&times;</button>`:''}</span>`).join('')}</div></div>`).join('');}
  }
  return`<div class="form-section cmy-mt0 dc-page"><h2 class="form-title">${esc(t('ansTab'))}</h2>${fields}${views}<div class="dc-body">${body}</div></div>`;
}
function _dcAllRows(list,ed){
  const d=_dcSt(),lim=d.cap*10; // Show more as the twin views have (app71-1): the list stopped at 300 with nothing saying so
  return list.length?`<div class="dc-list">${list.slice(0,lim).map(e=>`<div class="dc-li">${ed?`<input type="checkbox" id="dc-c-${_dcHash(e.v)}"${d.sel.has(e.v)?' checked':''} aria-label="${esc(e.v)}" data-on-change="${_on('_dcPick',e.v,_P('checked'))}">`:''}<button type="button" class="dc-li-v" data-on-click="${_on('_dcWho',e.v)}"><bdi>${esc(e.v)}</bdi></button><em>${e.ids.length}</em></div>`).join('')}</div>${list.length>lim?`<button type="button" class="btn-sm btn-secondary dc-more" data-on-click="${_on('_dcSet','cap',d.cap+30)}">${esc(t('ansMore').replace('{0}',String(list.length-lim)))}</button>`:''}`:_emptyState(esc(t('ansNoAnswers')),{icon:'search'});
}
function _dcHash(s){let h=0;s=String(s);for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return (h>>>0).toString(36);}
function _dcSet(k,v){const d=_dcSt();if(k==='field'&&d.field!==v){d.sel=new Set();d.q='';d.why='';}if(k!=='cap')d.cap=k==='view'&&d.view===v?d.cap:30;d[k]=k==='cap'?Number(v)||30:v;renderCommunity();}
function _dcFind(v){const d=_dcSt();d.q=String(v||'');_debRender('dcq',_dcFindPaint);} // the list alone, once typing pauses
function _dcFindPaint(){const d=_dcSt(),D=_dcData(),q=_dcKey(d.q),w=document.getElementById('dc-all');
  if(!w){renderCommunity();return;}
  const list=D.vals.filter(e=>!q||_dcKey(e.v).includes(q)||_sxHit(e.v,d.q)).sort(d.sort==='az'?(a,b)=>a.v.localeCompare(b.v):(a,b)=>b.ids.length-a.ids.length||a.v.localeCompare(b.v));
  w.innerHTML=_dcAllRows(list,_editOk('community'));}
function _dcPick(v,on){const d=_dcSt();if(on)d.sel.add(v);else d.sel.delete(v);const b=document.getElementById('dc-pick-go');if(b){const n=[...d.sel].length;b.disabled=!n;b.textContent=t('ansPickName').replace('{0}',String(n));}}
function _dcVarTick(v,on,el){const d=_dcSt(),k=d.field+'|'+v;if(on)d.off.delete(k);else d.off.add(k);const w=el&&el.closest&&el.closest('.dc-var');if(w)w.classList.toggle('off',!on);}
function _dcWho(v){
  const d=_dcSt(),e=_dcVals(d.field).find(x=>x.v===v);if(!e)return;
  confirmDialog({title:t('ansWhoTitle').replace('{0}',v),body:`<div class="dc-who dc-who-all">${e.ids.map(id=>{const c=_custById(id);return`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_dcOpenAcct',id)}"><bdi>${esc((c&&c.name)||'—')}</bdi></button>`;}).join('')}</div>`,confirmLabel:esc(t('closeBtn')),confirmClass:'btn-primary',onConfirm:()=>{}});
}
function _dcOpenAcct(id){closeConfirm();openAccountHistory(id);}
// The naming dialog: what becomes what, and whether later answers with the same letters are given the name too.
function _dcNameDlg(from,to,rem){ // rem: this dialog's own Remember (Correct opens unticked), the page's choice untouched (app71-4)
  const d=_dcSt(),f=d.field,max=f==='profession'?80:120,own=rem!==undefined;
  d.dlg={from,to:_dcCap(to||''),rem:own?!!rem:d.rem,own};
  confirmDialog({title:t('ansDlgTitle'),body:`<div class="dc-dlg">
      <label for="dc-dlg-to">${esc(t('ansDlgTo'))}</label><input id="dc-dlg-to" type="text" maxlength="${max}" value="${esc(d.dlg.to)}" data-on-input="${_on('_dcDlgIn','to',_P('value'))}">
      <div class="dc-vars dc-dlg-from" aria-label="${esc(t('ansDlgFrom'))}">${from.map(v=>`<span class="dc-var"><bdi>${esc(v)}</bdi></span>`).join('')}</div>
      <label class="dc-rem"><input type="checkbox"${d.dlg.rem?' checked':''} data-on-change="${_on('_dcDlgIn','rem',_P('checked'))}"><span>${esc(t('ansRemember'))}</span></label></div>`,
    confirmLabel:esc(t('ansDlgGo')),confirmClass:'btn-primary',onConfirm:()=>{const g=d.dlg;d.dlg=null;if(g)_dcApply(f,g.from,g.to,g.rem);}});
  setTimeout(()=>{const i=document.getElementById('dc-dlg-to');if(i&&document.activeElement!==i){i.focus();i.select();}},30);
}
function _dcDlgIn(k,v){const d=_dcSt();if(!d.dlg)return;d.dlg[k]=v;if(k==='rem'&&!d.dlg.own)d.rem=!!v;}
function _dcGroupGo(key,inputId){
  const d=_dcSt(),g=_dcData().groups.find(x=>x.key===key);if(!g)return;
  const from=g.vars.map(e=>e.v).filter(v=>!d.off.has(d.field+'|'+v)),i=document.getElementById(inputId),to=i?i.value:g.sug;
  if(!from.length)return;
  _dcNameDlg(from,to);
}
function _dcPickGo(){
  const d=_dcSt(),vals=_dcVals(d.field),from=vals.filter(e=>d.sel.has(e.v)).sort((a,b)=>b.ids.length-a.ids.length);if(!from.length)return;
  _dcNameDlg(from.map(e=>e.v),from[0].v);
}
function _dcFix(v){_dcNameDlg([v],'',false);}
// An abbreviation written small (Nwc): in capitals at once, remembered, so later answers with it are written NWC too.
function _dcCaps(v){const d=_dcSt();_dcApply(d.field,[v],String(v).toUpperCase(),true);}
// Ask all shown to correct: the flag dialog with this field ticked, for every account of the answers the filter shows.
function _dcAskAll(){
  const d=_dcSt(),rows=_dcData().wrong.filter(r=>!d.why||r.why.includes(d.why));
  const ids=[...new Set(rows.flatMap(r=>r.ids))].filter(id=>_custById(id));if(!ids.length)return;
  if(ids.length===1){showFlagFieldsModal(ids[0],[d.field]);return;}
  S._flag={id:null,bulk:ids,sel:new Set([d.field]),had:ids.some(id=>_flagFieldsOf(_custById(id)).length),busy:false};
  _renderFlagModal();
}
async function _dcApply(field,from,to,rem){
  const d=_dcSt(),max=field==='profession'?80:120,nm=_dcCap(to);
  if(nm.length<2||nm.length>max||/[<>"`{}]/.test(nm)){toast(t('ansErrName').replace('{0}',String(max)),'error');return;}
  if(d.busy)return;d.busy=true;
  let r;try{r=await sb.rpc('staff_answer_name',{p_field:field,p_from:from,p_to:nm,p_remember:!!rem,p_by:_opName()||null});}catch(e){r={error:e||{message:'failed'}};}
  d.busy=false;
  if(r&&r.error&&_rpcAbsent(r.error)){toast(t('dbPending'),'error');return;}
  if(_writeErr(r,'tidy answers'))return;
  const set=new Set(from.map(_dcSp));
  (S.customers||[]).forEach(c=>{if(c&&set.has(_dcSp(c[field])))c[field]=nm;}); // as the server wrote them; the next sync brings the same
  from.forEach(v=>{d.sel.delete(v);d.off.delete(field+'|'+v);});
  if(rem)d.names=null;
  _dcGen++;
  logAction(_lgw(()=>`${t('ansTab')} (${_dcLabel(field)}): ${from.join(', ')} → ${nm}`));
  toast(_tnk('ansDone',Number(r&&r.data)||0).replace('{0}',String(Number(r&&r.data)||0)).replace('{1}',nm));
  renderCommunity();
}
// Ask to correct: the usual flag dialog with this field ticked, for the one account or every account on the row.
function _dcAsk(v){
  const d=_dcSt(),r=_dcData().wrong.find(x=>x.v===v);if(!r)return;
  const ids=r.ids.filter(id=>_custById(id));if(!ids.length)return;
  if(ids.length===1){showFlagFieldsModal(ids[0],[d.field]);return;}
  const had=ids.some(id=>_flagFieldsOf(_custById(id)).length);
  S._flag={id:null,bulk:ids,sel:new Set([d.field]),had,busy:false};
  _renderFlagModal();
}
async function _dcForget(akey){
  const d=_dcSt();
  let r;try{r=await sb.rpc('staff_answer_forget',{p_field:d.field,p_keys:[akey]});}catch(e){r={error:e||{message:'failed'}};}
  if(r&&r.error&&_rpcAbsent(r.error)){toast(t('dbPending'),'error');return;}
  if(_writeErr(r,'tidy answers forget'))return;
  const x=(d.names||[]).find(n=>n.field===d.field&&n.akey===akey);
  d.names=(d.names||[]).filter(n=>!(n.field===d.field&&n.akey===akey));
  logAction(_lgw(()=>`${t('ansTab')} (${_dcLabel(d.field)}): ${t('ansForget')} ${(x&&x.variant)||akey} → ${(x&&x.name)||''}`));
  toast(t('ansForgotToast').replace('{0}',(x&&x.variant)||akey));
  renderCommunity();
}
// Not the same (a group) and Looks right (an answer), for the whole team: staff_options answers_tidy_ok, written as Looks
// fine is (_sxLooksFine): read fresh, written against the row as read, once more when another desk moved it on.
function _dcOkGo(kind,v){
  const d=_dcSt();_dcOkAdd(kind+'|'+d.field+'|'+v).then(ok=>{if(!ok)return;logAction(_lgw(()=>`${t('ansTab')} (${_dcLabel(d.field)}): ${t(kind==='g'?'ansNotSame':'ansRight')}: ${String(v).split('\u001f').join(', ')}`));toast(t(kind==='g'?'ansNotSameToast':'ansOkToast'));renderCommunity();});
}
async function _dcOkAdd(entry){
  const db=sb.schema('public');let items=null;
  try{
    for(let tries=0;tries<2&&!items;tries++){
      const r=await db.from('staff_options').select('items,updated_at').eq('key',DC_OK_KEY).maybeSingle();
      if(r.error)throw r.error;
      const had=Array.isArray(r.data&&r.data.items)?r.data.items:[];
      const next=had.filter(e=>e!==entry).concat(entry),at=new Date().toISOString();
      const w=r.data?await db.from('staff_options').update({items:next,updated_at:at}).eq('key',DC_OK_KEY).eq('updated_at',r.data.updated_at).select('key')
        :await db.from('staff_options').insert({key:DC_OK_KEY,items:next,updated_at:at}).select('key');
      if(w.error&&!r.data&&String(w.error.code)==='23505')continue;
      if(_writeErr(w,'tidy answers ok'))return false;
      if(Array.isArray(w.data)&&w.data.length)items=next;
    }
  }catch(e){toast(t('errConnection'),'error');return false;}
  if(!items){toast(t('errConnection'),'error');return false;}
  S.staffOptions={...(S.staffOptions||{}),[DC_OK_KEY]:items};
  return true;
}
// ── People > Suggested tags (the user, 2026-12-08: "add me a new page in staff for suggested tags to be given to people
// do your deep research and implement it"). Who should probably hold a staff tag they do not hold yet, read from what
// riders told us and what we already know about them:
// - their profession and company or school (the job tags: Medical doctor, Banker, PIF, Lawyer, HR, Marketing, Senior,
//   Diplomat, Food worker, Food blogger, Influencer, IMC, Petromin), matched on whole words after _dcFold (case, accents,
//   Arabic letter forms and feminine ending, English plurals), Arabic words also behind ال / و / ب / لل;
// - their Instagram followers (Influencer: 10k and over likely, 5k and over maybe; the 72 holders' quarter mark was 9.8k
//   on prod that day, their middle 22k).
// Each suggestion is Likely or Maybe and says the answer it was read from. A suggestion never gives anything by itself:
// Give opens the usual grant dialog (PIF's company or the Banker's bank already picked when the answer names one); Give
// to all likely writes the likely ones of one tag at once (a second tap, as the group actions ask). Not a fit is the whole
// team's (staff_options tag_suggest_no, entries "<account>|<tag>"), written as Looks right is in Tidy answers; Suggest
// again takes one back. Left out on purpose: Community (approving an application gives it, and staff may untick it there:
// 185 approved accounts were left without it on purpose), VIP, VVIP, Staff and BBG (a decision with a PIN), Blacklist, Special needs,
// the event tags and the bike tags (nothing on file tells them). An account holding a rival tag (Community or Petromin
// / Victory Lap, never both) is not offered the other.
const SGT_NO_KEY='tag_suggest_no';
// Profession words that turn a job suggestion off: someone studying it does not work in it yet.
const SGT_P_NO=['student','طالب','undergraduate','trainee'];
let _sgtPNoF=null;
// PIF and its companies, as PIF_COS names them: [company, likely words, maybe words, likely only when the whole answer is it]
const SGT_PIF=[['PIF',['pif','public investment fund','صندوق الاستثمارات العامه'],[],[]],['NEOM',['neom','نيوم'],[],[]],['ROSHN',['roshn','روشن'],[],[]],
  ['Red Sea Global',['red sea global','red sea development','البحر الاحمر الدولي'],[],[]],['Qiddiya',['qiddiya','qiddiyah','القديه'],[],[]],
  ['Diriyah Company',['diriyah company','diriyah gate','dgda','شرك الدرعيه'],['diriyah'],[]],['New Murabba',['new murabba','المربع الجديد'],[],[]],
  ['Riyadh Air',['riyadh air','طيران الرياض'],[],[]],['Sela',[],[],['sela']],['Elm',['elm company','شرك علم'],[],['elm']],
  ['stc',['stc','saudi telecom','الاتصالات السعوديه'],[],[]],["Ma'aden",['maaden','ma aden','معادن'],[],[]],
  ['SAMI',['saudi arabian military industry','sami aerospace'],[],['sami']],['Savvy Games Group',['savvy game','savvy games group'],[],[]],
  ['Saudi Electricity',['saudi electricity','السعوديه للكهرباء'],[],['sec']],['Humain',['humain'],[],[]]];
// Saudi banks, as BANK_COS names them, with the words riders write for them.
// Saudi banks, as BANK_COS names them: [bank, likely words, maybe words, likely only when the whole answer is it].
const SGT_BANKS=[['Al Rajhi Bank',['al rajhi bank','alrajhi bank','rajhi bank','مصرف الراجحي','بنك الراجحي'],['al rajhi','alrajhi','الراجحي'],[]],
  ['Saudi National Bank (SNB)',['snb','saudi national bank','ncb','national commercial bank','البنك الاهلي','البنك الاهلي السعودي'],[],[]],
  ['Riyad Bank',['riyad bank','riyadbank','بنك الرياض'],[],[]],['SAB',['saudi awwal bank','saudi british bank','sabb','البنك السعودي الاول'],[],['sab']],
  ['Banque Saudi Fransi',['bsf','saudi fransi','banque saudi fransi','البنك السعودي الفرنسي'],[],[]],['Arab National Bank',['arab national bank','البنك العربي الوطني'],[],['anb']],
  ['Alinma Bank',['alinma','al inma','alinma bank','مصرف الانماء','بنك الانماء'],[],[]],['Bank Albilad',['albilad','bank albilad','بنك البلاد'],[],[]],
  ['Bank Aljazira',['aljazira bank','bank aljazira','بنك الجزيره'],['aljazira'],[]],['Saudi Investment Bank',['saib','saudi investment bank','البنك السعودي للاستثمار'],[],[]],
  ['Gulf International Bank',['gulf international bank','بنك الخليج الدولي'],[],['gib']],['Saudi Central Bank (SAMA)',['saudi central bank','البنك المركزي السعودي'],[],['sama']]];
// The rules, one per tag. p: the profession, w: the company or school. s: likely words, m: maybe words, no: words that
// turn it off, dn: words that make a likely one a maybe (an art director is not a senior role as a director is), x: a
// likely word only when it is the whole answer (Sela, Elm: short words other answers carry).
const SGT_RULES=[
  {tid:'tag_doctor',p:{s:['doctor','medical doctor','physician','surgeon','neurosurgeon','md','gp','general practitioner','family medicine','internal medicine','emergency medicine',
    'cardiologist','pediatrician','paediatrician','psychiatrist','psychiatry','dermatologist','radiologist','anesthesiologist','anaesthetist','anesthetist','ophthalmologist','orthopedic',
    'orthopaedic','gynecologist','obstetrician','oncologist','neurologist','urologist','endocrinologist','endocrinology','internist','cardiology','pediatric','dermatology','radiology',
    'oncology','neurology','medical resident','طبيب','جراح','طبيب اسنان'],m:['dentist','dental','dr','orthodontist','medical intern','intern doctor','دكتور','استشاري','طب','dds'],
    no:['pharmacy','pharmacist','academic','veterinarian','vet','veterinary','صيدلي','بيطري'],dn:['phd','doctorate']}},
  {tid:'tag_banker',p:{s:['banker','banking','bank','investment banker','مصرفي','بنك','مصرف'],m:['finance','financial','investment','auditor','audit','accountant','accounting','treasury','wealth','fund manager','asset management','credit analyst','محاسب','مالي','استثمار'],
    no:['blood bank','food bank']},w:{s:['bank','banque','بنك','مصرف'],m:['financial','finance'],no:['blood bank','food bank','data bank']},co:'bank'},
  {tid:'tag_pif',w:{},co:'pif'},
  {tid:'tag_lawyer',p:{s:['lawyer','attorney','advocate','legal counsel','legal counsellor','legal counselor','legal advisor','legal adviser','legal consultant','legal head','head of legal','solicitor','barrister','محامي','مستشار قانوني'],
    m:['legal','law','paralegal','قانوني','قانون']}},
  {tid:'tag_hr',p:{s:['hr','hrbp','human resource','human capital','recruiter','recruitment','talent acquisition','people and culture','موارد بشري','الموارد البشري','توظيف'],m:['talent','people partner','payroll']}},
  {tid:'tag_marketing',p:{s:['marketing','marketer','تسويق','مسوق'],m:['brand','branding','communication','comms','public relation','pr','social media','advertising','سوشيال ميديا','علاقات عامه','اعلان']}},
  {tid:'tag_senior',p:{s:['ceo','cfo','coo','cto','cmo','cio','chief','cheif','founder','cofounder','co founder','owner','business owner','chairman','president','vice president','vp','svp','evp',
    'managing director','general manager','gm','executive director','director','head','board member','رئيس تنفيذي','الرئيس التنفيذي','مؤسس','صاحب','مالك','مدير عام','مدير تنفيذي'],
    m:['partner','مدير','رئيس'],dn:['art director','creative director','associate','assistant','business partner','head coach','head chef','section head','team head']}},
  {tid:'tag_diplomat',p:{s:['diplomat','ambassador','consul','consul general','consulate','embassy','attache','دبلوماسي','سفير','قنصل']},
    w:{s:['embassy','consulate','ministry of foreign affair','mofa','سفار','قنصلي','وزار الخارجي'],m:['state department','foreign ministry']}},
  {tid:'tag_food_worker',p:{s:['chef','cook','baker','barista','pastry','pastry chef','culinary','sous chef','coffee roaster','roaster','طباخ','شيف','باريستا','حلواني'],no:['food blogger']},
    w:{m:['restaurant','cafe','coffee','bakery','catering','مطعم','مطاعم','مقهي','كافيه','مخبز']}},
  {tid:'tag_food_blogger',p:{s:['food blogger','food influencer','food content creator','food critic','food reviewer','foodie','مدون طعام']}},
  {tid:'tag_influencer',p:{s:['influencer','content creator','youtuber','tiktoker','blogger','vlogger','مؤثر','صانع محتوي','بلوقر','يوتيوبر'],m:['creator','مشهور'],no:['food blogger']},ig:1},
  {tid:'tag_imc',w:{s:['international medical center','international medical centre','المركز الطبي الدولي','imc hospital'],m:['imc'],no:['college','school','كلي']}},
  {tid:'tag_petromin',w:{s:['petromin','بترومين']}}];
// Folded once: words as _dcFold leaves them, so a rule and an answer meet on the same letters.
const _sgtF=v=>_dcFold(v).join(' ');
let _sgtRulesF=null;
function _sgtRules(){
  if(_sgtRulesF)return _sgtRulesF;
  const f=a=>(a||[]).map(_sgtF).filter(Boolean),one=o=>o?{s:f(o.s),m:f(o.m),no:f(o.no),dn:f(o.dn),x:f(o.x)}:null;
  _sgtRulesF=SGT_RULES.map(r=>{
    const R={tid:r.tid,p:one(r.p),w:one(r.w),co:r.co||'',ig:!!r.ig};
    const L=r.co==='pif'?SGT_PIF:r.co==='bank'?SGT_BANKS:null; // a company or bank by name, as well as the rule's own words
    if(L){const w=R.w||{s:[],m:[],no:[],dn:[],x:[]};R.w={...w,s:[...w.s,...f(L.flatMap(x=>x[1]))],m:[...w.m,...f(L.flatMap(x=>x[2]))],x:[...w.x,...f(L.flatMap(x=>x[3]))]};}
    return R;});
  return _sgtRulesF;
}
// A word or words in a folded answer: whole words, and an Arabic word also behind ال, و, ب or لل.
const SGT_AR_PRE=['','ال','و','وال','بال','لل','ب'];
function _sgtHas(txt,ph){return /[؀-ۿ]/.test(ph)?SGT_AR_PRE.some(p=>txt.includes(' '+p+ph+' ')):txt.includes(' '+ph+' ');}
// How sure an answer makes a rule's half: 2 likely, 1 maybe, 0 not at all.
function _sgtLevel(o,v,prof){
  if(!o||!v)return 0;
  const txt=' '+_sgtF(v)+' ';if(txt.trim()==='')return 0;
  if(o.no.some(ph=>_sgtHas(txt,ph)))return 0;
  if(prof&&(_sgtPNoF=_sgtPNoF||SGT_P_NO.map(_sgtF)).some(ph=>_sgtHas(txt,ph)))return 0;
  const bare=_dcFold(v).filter(w=>!DC_ORG_DROP.includes(w)).join(' ');
  let lv=o.s.some(ph=>_sgtHas(txt,ph))||o.x.includes(bare)?2:o.m.some(ph=>_sgtHas(txt,ph))?1:0;
  if(lv===2&&o.dn.some(ph=>_sgtHas(txt,ph)))lv=1;
  return lv;
}
// The company a PIF or Banker answer names, as the grant dialog's list spells it ('' when none is named).
function _sgtCo(kind,w){
  if(!w)return'';const txt=' '+_sgtF(w)+' ',bare=_dcFold(w).filter(x=>!DC_ORG_DROP.includes(x)).join(' ');
  const e=(kind==='pif'?SGT_PIF:SGT_BANKS).find(x=>[...x[1],...x[2]].some(ph=>_sgtHas(txt,_sgtF(ph)))||x[3].some(ph=>_sgtF(ph)===bare));
  if(e)return e[0];
  // another bank, by the name they gave (the dialog's Other), unless the answer is only the word bank
  return kind==='bank'&&_dcFold(w).some(x=>!['bank','banque','بنك','مصرف','البنك','al','the'].includes(x))?_dcCap(_dcSp(w)).slice(0,60):'';
}
function _sgtNoList(){const o=S.staffOptions&&S.staffOptions[SGT_NO_KEY];return Array.isArray(o)?o:_SX_NONE;}
function _sgtSt(){if(!S._sgt)S._sgt={q:'',tag:'',lvl:'',show:'sug',open:{},sure:'',busy:false};return S._sgt;}
// The tags on offer: the rules' tags that exist and are not hidden on the Tags page.
function _sgtTags(){return _sgtRules().map(r=>({r,tg:(S.tags||[]).find(x=>x.id===r.tid)})).filter(x=>x.tg&&!x.tg.hidden_at);}
let _sgtCache=null;
// Every suggestion: {cid, tid, lvl, why:[{f, v}], co}. Answers repeat, so each answer is read once per rule.
// Holds the tag, or will (a grant dated to start later): not offered, and never written over by Give to all likely, which put a
// scheduled grant's dates out and started it at once (bug hunt 2026-12-09, app66-1). Only a lapsed row is replaced.
function _sgtHeld(cid,tid){return _tagIn(cid,tid)||_ctRowsFor(cid).some(ct=>ct.tag_id===tid&&!_tagLapsed(ct));}
function _sgtAll(){
  const key=[S.customers,S.customerTags,S.tags,S.igRows,_sgtNoList()];
  if(_sgtCache&&_sgtCache.key.every((x,i)=>x===key[i]))return _sgtCache.list;
  const memo=new Map(),lev=(r,half,v)=>{const k=r.tid+half+'\u001f'+v;if(!memo.has(k))memo.set(k,_sgtLevel(r[half],v,half==='p'));return memo.get(k);};
  const no=new Set(_sgtNoList()),tags=_sgtTags(),out=[];
  _custLiveRows(S.customers).forEach(c=>{
    if(c.archived_at||c.deletion_requested_at)return;
    const p=_dcSp(c.profession),w=_dcSp(c.workplace);let ig=null;
    tags.forEach(({r})=>{
      const why=[];let lvl=0;
      const lp=lev(r,'p',p);if(lp){lvl=Math.max(lvl,lp);why.push({f:'p',v:p});}
      const lw=lev(r,'w',w);if(lw){lvl=Math.max(lvl,lw);why.push({f:'w',v:w});}
      if(r.ig){if(ig===null)ig=S.igRows?(_igNum(c.id)||0):0;const li=ig>=10000?2:ig>=5000?1:0;if(li){lvl=Math.max(lvl,li);why.push({f:'ig',v:ig});}}
      if(!lvl||no.has(c.id+'|'+r.tid)||_sgtHeld(c.id,r.tid)||_tagRivalHeld(c.id,r.tid))return;
      out.push({cid:c.id,tid:r.tid,lvl,why,co:r.co&&lw?_sgtCo(r.co,w):''});
    });
  });
  _sgtCache={key,list:out};
  return out;
}
// Those marked Not a fit, still without the tag, for Suggest again.
function _sgtNoRows(){
  return _sgtNoList().map(e=>{const i=String(e).lastIndexOf('|');return{cid:String(e).slice(0,i),tid:String(e).slice(i+1)};})
    .filter(x=>{const c=_custById(x.cid);return c&&!c.merged_into&&!_tagIn(x.cid,x.tid)&&(S.tags||[]).some(g=>g.id===x.tid);});
}
function _sgtWhy(x){return x.f==='ig'?_tnk('sgtWhyIg',_igFmt(x.v,1)).replace('{0}',_igFmt(x.v,1)):t(x.f==='p'?'accProfession':'accWorkplace')+': '+x.v;}
function _sgtName(cid){const c=_custById(cid);return(c&&c.name)||'—';}
function _sgtHit(cid,q){if(!q)return true;const c=_custById(cid);return !!c&&(_dkXAcctM(q)(c)||_sxHit([c.name_ar,c.profession,c.workplace],q));} // People's one account matcher, and the work answers
function _commSugTags(){
  const d=_sgtSt(),ed=_editOk('community');
  if(!S.igRows&&!d.igAsked){d.igAsked=true;Promise.resolve(_igLoad()).then(()=>{if(_pplOn('sugtags'))renderCommunity();},()=>{});}
  const tags=_sgtTags(),all=_sgtAll(),opt=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
  if(d.tag&&!tags.some(x=>x.r.tid===d.tag))d.tag='';
  const n=new Map();all.forEach(s=>n.set(s.tid,(n.get(s.tid)||0)+1));
  const sel=(id,label,k,opts)=>_fField(esc(label),`<select id="${id}" class="filter-select" data-on-change="${_on('_sgtSet',k,_P('value'))}">${opts}</select>`);
  const main=sel('sgt-tag',t('sgtTagF'),'tag',opt('',t('sgtAllTags'),!d.tag)+tags.filter(x=>n.get(x.r.tid)||d.tag===x.r.tid).map(x=>opt(x.r.tid,`${x.tg.name} (${n.get(x.r.tid)||0})`,d.tag===x.r.tid)).join(''))
    +sel('sgt-lvl',t('sgtLvlF'),'lvl',opt('',t('sgtLvlAll'),!d.lvl)+opt('2',t('sgtLvlLikely'),d.lvl==='2')+opt('1',t('sgtLvlMaybe'),d.lvl==='1'));
  const adv=sel('sgt-show',t('sgtShowF'),'show',opt('sug',t('sgtShowSug'),d.show!=='no')+opt('no',t('sgtShowNo'),d.show==='no'));
  const spec=[..._fS(_sgtSt,'tag lvl'),{key:'show',kind:'select',adv:true,isOn:()=>_sgtSt().show==='no',clear:()=>{_sgtSt().show='sug';}}];
  const bar=listToolbar({key:'sgt',q:{v:d.q,fn:_on('_sgtFind',_P('value')),ph:t('sgtQ'),id:'sgt-q'},f:[main,adv,spec,renderCommunity]});
  return`<div class="form-section cmy-mt0 dc-page sgt-page"><h2 class="form-title">${esc(t('sgtTab'))}</h2>${bar}<div class="dc-body" id="sgt-list">${_sgtBody(ed)}</div></div>`;
}
function _sgtBody(ed){
  const d=_sgtSt(),q=String(d.q||'').toLowerCase().trim(),tg=id=>(S.tags||[]).find(x=>x.id===id)||{id,name:id};
  if(d.show==='no'){
    const rows=_sgtNoRows().filter(x=>(!d.tag||x.tid===d.tag)&&_sgtHit(x.cid,q));
    return rows.length?`<div class="dc-card"><div class="sgt-rows">${rows.map(x=>`<div class="sgt-row"><div class="sgt-who">${_tagChip(tg(x.tid),null,1)}<button type="button" class="sgt-nm" data-on-click="${_on('openAccountHistory',x.cid)}"><bdi>${esc(_sgtName(x.cid))}</bdi></button></div>${ed?`<div class="dc-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_sgtAgain',x.cid,x.tid)}">${esc(t('sgtAgain'))}</button></div>`:''}</div>`).join('')}</div></div>`
      :_emptyState(esc(t('sgtNoneNo')),{icon:'people'});
  }
  const list=_sgtAll().filter(s=>(!d.tag||s.tid===d.tag)&&(!d.lvl||String(s.lvl)===d.lvl)&&_sgtHit(s.cid,q));
  if(!list.length)return _emptyState(esc(t('sgtNone')),{icon:'people'});
  const by=new Map();list.forEach(s=>{const a=by.get(s.tid)||[];a.push(s);by.set(s.tid,a);});
  return[...by.entries()].sort((a,b)=>b[1].filter(s=>s.lvl===2).length-a[1].filter(s=>s.lvl===2).length||b[1].length-a[1].length).map(([tid,a])=>{
    a.sort((x,y)=>y.lvl-x.lvl||_sgtName(x.cid).localeCompare(_sgtName(y.cid)));
    const likely=a.filter(s=>s.lvl===2).length,cap=d.open[tid]?a.length:8,sure=d.sure===tid,cp=_proCoTag(tid);
    return`<div class="dc-card sgt-card" data-tag="${esc(tid)}">
      <div class="dc-w-head sgt-head">${_tagChip(tg(tid),null)}<span class="sgt-n">${a.length}</span>${ed&&likely?`<button type="button" class="btn-sm ${sure?'btn-primary':'btn-secondary'} sgt-all" data-on-click="${_on('_sgtGiveAll',tid)}"${d.busy?' disabled':''}>${esc(sure?t('sgtSure').replace('{0}',String(likely)):t('sgtGiveAll').replace('{0}',String(likely)))}</button>`:''}</div>
      <div class="sgt-rows">${a.slice(0,cap).map(s=>`<div class="sgt-row" data-cust="${esc(s.cid)}">
        <div class="sgt-who"><button type="button" class="sgt-nm" data-on-click="${_on('openAccountHistory',s.cid)}"><bdi>${esc(_sgtName(s.cid))}</bdi></button><span class="sgt-lvl sgt-lvl${s.lvl}">${esc(t(s.lvl===2?'sgtLikely':'sgtMaybe'))}</span></div>
        <div class="sgt-why">${s.why.map(x=>`<span dir="auto"><bdi>${esc(_sgtWhy(x))}</bdi></span>`).join('')}${cp&&s.co?`<span class="sgt-co"><bdi>${esc(t(cp.ck+'CoLabel')+': '+s.co)}</bdi></span>`:''}</div>
        ${ed?`<div class="dc-acts"><button type="button" class="btn-sm btn-primary" data-on-click="${_on('_sgtGive',s.cid,tid)}">${esc(t('sgtGive'))}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_sgtNo',s.cid,tid)}">${esc(t('sgtNoFit'))}</button></div>`:''}
      </div>`).join('')}</div>
      ${a.length>cap?`<button type="button" class="btn-sm btn-secondary dc-more" data-on-click="${_on('_sgtMore',tid)}">${esc(t('ansMore').replace('{0}',String(a.length-cap)))}</button>`:''}
    </div>`;}).join('');
}
function _sgtSet(k,v){const d=_sgtSt();d[k]=String(v||'');if(k==='show'&&!d[k])d[k]='sug';d.sure='';renderCommunity();}
function _sgtMore(tid){_sgtSt().open[tid]=true;renderCommunity();}
// The search draws the list alone, so the box keeps its focus.
function _sgtFind(v){const d=_sgtSt();d.q=String(v||'');d.sure='';_debRender('sgtq',()=>{const w=document.getElementById('sgt-list');if(w)w.innerHTML=_sgtBody(_editOk('community'));else renderCommunity();});} // the list alone, once typing pauses
// Give: the usual grant dialog, with the company or bank the answer named already picked.
function _sgtGive(cid,tid){
  const s=_sgtAll().find(x=>x.cid===cid&&x.tid===tid);
  showTagGrantModal(cid,tid);
  const cp=_proCoTag(tid);
  if(cp&&s&&s.co&&S._tg&&!S._tg.co&&!S._tg.coOther){Object.assign(S._tg,_proCoState(cp,s.co));renderTagGrantModal();}
}
// Give to all likely (one tag): asked twice on the button itself, then written as the group grant writes (_segTag): a
// lapsed grant gives way, rows on the table's key, 200 at a time; PIF and Banker carry the company each answer named.
async function _sgtGiveAll(tid){
  const d=_sgtSt();if(d.busy)return;
  const tg=(S.tags||[]).find(x=>x.id===tid);if(!tg)return;
  const q=String(d.q||'').toLowerCase().trim(),todo=_sgtAll().filter(s=>s.tid===tid&&s.lvl===2&&_sgtHit(s.cid,q)&&!_sgtHeld(s.cid,tid)&&!_tagRivalHeld(s.cid,tid));
  if(!todo.length){toast(t('segNothing'),'info');return;}
  if(d.sure!==tid){d.sure=tid;renderCommunity();return;}
  d.sure='';d.busy=true;renderCommunity();
  const by=(_opName()||'staff').slice(0,60),now=Date.now(),cp=_proCoTag(tid);let done=0,failed=false;
  for(let i=0;i<todo.length&&!failed;i+=200){
    const part=todo.slice(i,i+200),ids=part.map(s=>s.cid);
    const lapsed=ids.filter(cid=>_ctRowsFor(cid).some(ct=>ct.tag_id===tid&&_tagLapsed(ct)));
    if(lapsed.length&&await _wr(sb.from('customer_tags').delete().eq('tag_id',tid).in('customer_id',lapsed),'suggested tags')){failed=true;break;}
    const rows=part.map(s=>({customer_id:s.cid,tag_id:tid,added_by:by,added_at:now,starts_at:null,expires_at:null,...(cp?{note:s.co||null}:{})}));
    if(await _wr(sb.from('customer_tags').upsert(rows,{onConflict:'customer_id,tag_id'}),'suggested tags')){failed=true;break;}
    _ctMerge(rows);done+=rows.length;
  }
  d.busy=false;
  if(done){const msg=_lgw(()=>_tnk('segTagAdded',done,1).replace('{0}',tg.name).replace('{1}',done));logAction(_lgw(()=>t('sgtTab')+': '+_lgwV(msg)));toast(msg,'success');}
  renderCommunity();
}
// Not a fit and Suggest again, for the whole team: staff_options tag_suggest_no, read fresh and written against the row
// as read, once more when another desk moved it on (as _dcOkAdd).
async function _sgtNoWrite(entry,add){
  const db=sb.schema('public');let items=null;
  try{
    for(let tries=0;tries<2&&!items;tries++){
      const r=await db.from('staff_options').select('items,updated_at').eq('key',SGT_NO_KEY).maybeSingle();
      if(r.error)throw r.error;
      const had=Array.isArray(r.data&&r.data.items)?r.data.items:[];
      const next=had.filter(e=>e!==entry).concat(add?[entry]:[]),at=new Date().toISOString();
      const w=r.data?await db.from('staff_options').update({items:next,updated_at:at}).eq('key',SGT_NO_KEY).eq('updated_at',r.data.updated_at).select('key')
        :await db.from('staff_options').insert({key:SGT_NO_KEY,items:next,updated_at:at}).select('key');
      if(w.error&&!r.data&&String(w.error.code)==='23505')continue;
      if(_writeErr(w,'suggested tags'))return false;
      if(Array.isArray(w.data)&&w.data.length)items=next;
    }
  }catch(e){toast(t('errConnection'),'error');return false;}
  if(!items){toast(t('errConnection'),'error');return false;}
  S.staffOptions={...(S.staffOptions||{}),[SGT_NO_KEY]:items};
  return true;
}
function _sgtLog(key,cid,tid){const tg=(S.tags||[]).find(x=>x.id===tid);logAction(_lgw(()=>`${t('sgtTab')}: ${t(key)}: ${_sgtName(cid)} (${(tg&&tg.name)||tid})`));}
async function _sgtNo(cid,tid){if(await _sgtNoWrite(cid+'|'+tid,true)){_sgtLog('sgtNoFit',cid,tid);toast(t('sgtNoFitToast'));renderCommunity();}}
async function _sgtAgain(cid,tid){if(await _sgtNoWrite(cid+'|'+tid,false)){_sgtLog('sgtAgain',cid,tid);toast(t('sgtAgainToast'));renderCommunity();}}
