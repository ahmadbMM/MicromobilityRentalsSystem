function _n6pSpentOf(cid){const r=_n6pCsOf(cid);return Math.max(_spentOf(cid),r?r.sp:0);}
// How many accounts carry each phone (its last nine digits): staff may put one number on a family's accounts.
let _amPhSrc=null,_amPh=null;
function _amPhKey(p){const d=String(p||'').replace(/\D/g,'');return d.length>=9?d.slice(-9):'';}
function _amPhN(c){
  if(_amPhSrc!==S.customers){_amPhSrc=S.customers;_amPh=new Map();(S.customers||[]).forEach(x=>{const k=_amPhKey(x.phone);if(k)_amPh.set(k,(_amPh.get(k)||0)+1);});}
  const k=_amPhKey(c.phone);return k?_amPh.get(k)||0:0;
}
function _amTv(v){return String(v||'').trim();}
function _amDistinct(f){return[...new Set((S.customers||[]).map(c=>_amTv(c[f])).filter(Boolean))].sort((x,y)=>x.localeCompare(y));}
function _amSocs(c){const v=c&&c.socials&&typeof c.socials==='object'?c.socials:{};return SOCIAL_NETS.map(n=>n[0]).filter(n=>_amTv(v[n]));}
function _amBday(c){return _bdNext(String(c.birth_date||'').slice(0,10),todayStr());}
function _amAppleRelay(c){return !!c.apple_email||/@privaterelay\.appleid\.com$/i.test(String(c.email||''));}
// Each counted account's place by followers, 1 the most (ties share the higher place). Kept while the counts,
// the accounts and the saves stay the same.
let _igRkKey=null,_igRk=null;
function _igRankOf(cid){
  if(!S.igRows)return null;
  const key=[S.igRows,S._igV||0,S.customers,S.igRows.size];
  if(!_igRkKey||key.some((x,i)=>x!==_igRkKey[i])){
    const l=(S.customers||[]).map(c=>[c.id,_igNum(c.id)]).filter(x=>x[1]!=null).sort((a,b)=>b[1]-a[1]);
    _igRk=new Map();l.forEach(([id,n],i)=>_igRk.set(id,i&&l[i-1][1]===n?_igRk.get(l[i-1][0]):i+1));_igRkKey=key;
  }
  return _igRk.get(cid)??null;
}
// The badges staff gave an account, each ladder level counting the levels under it (the owner, 2026-10-12: "give all
// the previous levels badges when a bigger or advanced level is earned"): Chief Marshal given is three badges.
function _amBadgeN(c){if(!_bdgOk())return 0;const o=new Set();_bdgHeld(c.id).forEach(x=>{const b=_bdgById(x.badge_id);if(b)o.add(b.system?b.slug:'#'+b.id);});return _bdgClimb(o).size;}
// The filters every account list offers; Members leaves out "Community member" (they all are).
// Volunteering hours on the Accounts and Members lists (2026-11-05): read once, only the accounts that have any.
// A read that failed is said once and asked again on a later draw, at most every 30 seconds; it was kept as nobody
// having any hours until the page was reloaded. Until an answer comes the filter holds nobody back (2026-11-10). The
// Blood Donation night's Bookings asks for them too (_bqData) and is drawn again when they come.
function _amVolOf(id){return(S._amVolH&&S._amVolH.get(String(id)))||0;}
// Read again once five minutes old (bug hunt 2026-11-18, app48-2: read once, hours added or cancelled in Volunteers never
// reached the filter); the Volunteers part's read hands its own over (_vmRead). Pages of 1000 (app48-3).
function _amVolLoad(){
  if((S._amVolH&&Date.now()-(S._amVolAt||0)<3e5)||S._amVolBusy||!sb||Date.now()-(S._amVolErrAt||0)<3e4)return;S._amVolBusy=true;
  const fail=e=>{S._amVolBusy=false;if(!S._amVolErrAt)_writeErr({error:e||{message:'failed'}},'volunteer hours');S._amVolErrAt=Date.now();};
  Promise.resolve(_pagedAll(()=>sb.from('customers').select('id,volunteer_hours').gt('volunteer_hours',0).order('id'),'id')).then(({data,error})=>{
    if(error){fail(error);return;}
    S._amVolBusy=false;S._amVolErrAt=0;S._amVolAt=Date.now();S._amVolH=new Map((data||[]).map(r=>[String(r.id),+r.volunteer_hours||0]));
    if(S.amVolH||/^volH/.test(S.amSort||'')){const w=document.getElementById('am-cust-rows');if(w)w.innerHTML=_amCustRows();}
    if(S.view==='staff'&&S.staffTab==='queue'&&S._bq&&/amVolH|bq:avolH/.test(_bqKeys().join()+','+String(S.sfSort||'')))try{renderStaffQueue();}catch(_){}
  },fail);
}
function _amDefs(all){
  const un=['unset',t('acrGenderUnset')],today=_ksaDaysAgo(0),days=n=>[String(n),_tn('cntLastDays',n)];
  const cm=n=>n+' '+t('cmUnit'),ig=n=>_igFmt(n);
  const txt=f=>(c,v)=>v==='unset'?!_amTv(c[f]):_amTv(c[f])===v;
  const band=(n,v)=>v==='0'?n===0:v==='1'?n>=1:v==='3'?n>=3:v==='5'?n>=5:true;
  const n013=[['0',t('acrNoUpcoming')],['1',t('amfOnePlus')],['3',t('amfThreePlus')]];
  const age=c=>{const a=_accAge(c);return a==null?'unset':a<18?'u18':a<30?'18-29':a<45?'30-44':'45';};
  const ht=c=>{const h=Number(c.height)||0;return !h?'unset':h<150?'u150':h<165?'150':h<180?'165':'180';};
  const mon=d=>d.slice(0,7),nextMon=(()=>{const[y,m]=today.split('-').map(Number);return m===12?`${y+1}-01`:`${y}-${String(m+1).padStart(2,'0')}`;})();
  if(S.amVolH||/^volH/.test(S.amSort||''))_amVolLoad(); // only once asked for: opening Accounts reads no customers
  const defs=[
    ['amStage',t('n6pStage'),N6P_STAGES.map(([k,l])=>[k,t(l)]),(c,v,s)=>_n6pStage(c,s)===v], // PP08
    ['amVolH',t('amfVolHours'),[['none',t('amfVolNone')],['any',t('amfVolAny')],['10',t('amfVol10')],['50',t('amfVol50')]],(c,v)=>{if(!S._amVolH)return true;const h=_amVolOf(c.id);return v==='none'?h<=0:v==='any'?h>0:h>=Number(v);}], // no answer yet holds nobody back
    ['amSpent',t('spLbl'),_spOpts(),(c,v)=>_spIn(v,_n6pSpentOf(c.id))],
    ['amGender',t('genderLabel'),[['male',t('genderMale')],['female',t('genderFemale')],un],(c,v)=>v==='unset'?!c.gender:c.gender===v],
    ['amAge',t('acrFilterAge'),[['u18',t('acrAgeU18')],['18-29',t('acrAge1829')],['30-44',t('acrAge3044')],['45',t('acrAge45')],un],(c,v)=>age(c)===v],
    ['amBday',t('bdColBirthday'),[['today',t('bdKpiToday')],['7',t('amfNext7')],['month',t('anThisMonth')],['next',t('amfNextMonth')],un],(c,v)=>{const b=_amBday(c);if(v==='unset')return !b;if(!b)return false;return v==='today'?b.days===0:v==='7'?b.days<7:v==='month'?mon(b.date)===mon(today)||mon(b.last)===mon(today):mon(b.date)===nextMon;}], // this month: one already passed this month too (b.date is the next one, a year away)
    ['amNat',t('nationalityLabel'),[un,..._saTwice(_amDistinct('nationality')).map(v=>[v,nationalityLabel(v)])],txt('nationality')],
    ['amCountry',t('countryLabel'),[un,..._saTwice(_amDistinct('country')).map(v=>[v,nationalityLabel(v)])],txt('country')],
    ['amCity',t('cityLabel'),[un,..._amDistinct('city').map(v=>[v,v])],txt('city')],
    ['amHeight',t('heightLabel'),[['u150',t('rngUnder').replace('{0}',cm(150))],['150',t('rngBetween').replace('{0}',cm(150)).replace('{1}',cm(164))],['165',t('rngBetween').replace('{0}',cm(165)).replace('{1}',cm(179))],['180',t('rngOver').replace('{0}',cm(180))],un],(c,v)=>ht(c)===v],
    ['amBike',t('bikeTypePref'),[..._amDistinct('type_preference').map(v=>[v,typeLabel(v)]),un],txt('type_preference')],
    ['amJoined',t('acrFilterJoined'),[['today',t('bdKpiToday')],days(7),days(30),days(90),days(365),['old',t('amfJoinedOld')]],(c,v)=>{const d=_ksaDayOf(c.created_at);return v==='today'?d===today:v==='old'?!!d&&d<_ksaDaysAgo(365):d>=_ksaDaysAgo(+v);}],
    ['amRides',t('acrFilterRides'),[['nobook',t('amfNeverBooked')],['0',t('acrRodeNever')],['1',t('amfRide1')],['2',t('amfRides24')],['5',t('amfRides59')],['10',t('amfRides10')]],(c,v,s)=>{const n=s.rides;return v==='nobook'?s.bookings===0:v==='0'?n===0:v==='1'?n===1:v==='2'?n>=2&&n<=4:v==='5'?n>=5&&n<=9:n>=10;}],
    ['amComm',t('acrColCommRides'),[['0',t('acrNoUpcoming')],['1',t('amfOnePlus')],['5',t('amfFivePlus')]],(c,v,s)=>band(s.commRides,v)],
    ['amLast',t('acrColLastRide'),[days(7),days(30),days(90),days(365),['over',t('amfNoRide90')],['never',t('acrRodeNever')]],(c,v,s)=>{const d=s.lastRide;return v==='never'?!d:v==='over'?!!d&&d<_ksaDaysAgo(90):!!d&&d>=_ksaDaysAgo(+v);}],
    ['amActive',t('acrFilterActive'),[['mau',t('amfMau30')],['14',t('acrActive14Yes')],['14no',t('acrActive14No')],['30',t('acrActive30Yes')],['30no',t('acrActive30No')]],(c,v,s)=>v==='mau'?_pplMauHit(c,s):v==='14'?s.active14:v==='14no'?!s.active14:v==='30'?s.active30:!s.active30], // mau: the Summary's Monthly active (_pplMauHit)
    ['amUp',t('acrFilterUpcoming'),[['yes',t('acrHasUpcoming')],['no',t('acrNoUpcoming')]],(c,v,s)=>(s.upcoming>0)===(v==='yes')],
    ['amNoShow',t('statusNoshow'),n013,(c,v,s)=>band(s.noshows,v)],
    ['amCancel',t('statusCancelled'),n013,(c,v,s)=>band(s.cancelled,v)],
    ['amPay',t('defaultPayLabel'),[['normal',t('acrPayNormal')],['house',t('acrPayHouse')]],(c,v)=>(!!_houseTier(c)||String(c.default_pay||'').startsWith('house'))===(v==='house')],
    ['amNews',t('rideNewsTitle'),[['yes',t('acrYes')],['no',t('acrNo')]],(c,v)=>(c.ride_news===true)===(v==='yes')],
    ['amTags',t('acrFilterTag'),[['any',t('acrTagAny')],['none',t('acrTagNone')]],(c,v)=>(_tagsForCust(c.id).length>0)===(v==='any')],
  ];
  defs.push(['amMember',t('amfMember'),[['yes',t('acrYes')],['no',t('acrNo')]],(c,v)=>_tagIn(c.id,TAG_COMMUNITY)===(v==='yes')]);
  // The special needs tag (2026-10-23): held now or not; offered once the tag exists.
  if((S.tags||[]).some(x=>x.id===TAG_SN))defs.push(['amSn',t('snLabel'),[['yes',t('acrYes')],['no',t('acrNo')]],(c,v)=>_tagIn(c.id,TAG_SN)===(v==='yes')]);
  if(_foodOn())defs.push(['amFood',t('foodLabel'),[['yes',t('acrYes')],['no',t('acrNo')]],(c,v)=>_tagIn(c.id,TAG_FOOD)===(v==='yes')]); // the food blogger tag (2026-11-14)
  if(_fwkOn())defs.push(['amFwk',t('fwkLabel'),[['yes',t('acrYes')],['no',t('acrNo')]],(c,v)=>_tagIn(c.id,TAG_FWK)===(v==='yes')]); // the food worker tag (2026-11-15)
  _proSync();PRO_TAGS.filter(p=>_proOn(p)&&_proShow(p,'filt')).forEach(p=>defs.push([p.am,t(p.key),[['yes',t('acrYes')],['no',t('acrNo')],...(p.cos?_proCoOpts(p):[])],(c,v)=>String(v).startsWith('co:')?_proCid(p,c.id)&&_proCo(p,c.id)===String(v).slice(3):_tagIn(c.id,p.id)===(v==='yes')])); // the work tags (2026-11-18); PIF also by company, or none (2026-11-19), and Banker by bank (2026-11-26)
  if(_infOn())defs.push(['amInf',t('infLabel'),[['yes',t('acrYes')],['no',t('acrNo')]],(c,v)=>_tagIn(c.id,TAG_INF)===(v==='yes')]); // the influencer tag (2026-11-12)
  if(_bdgOk())defs.push(['amBadges',t('mrBadgesTitle'),[['yes',t('amfHasBadge')],['no',t('amfNoBadge')]],(c,v)=>(_amBadgeN(c)>0)===(v==='yes')]);
  defs.push(
    ['amIg',t('socInstagram'),[['yes',t('apGiven')],['no',t('vndFbNoCount')]],(c,v)=>!!_igHandle(c)===(v==='yes')],
    ['amIgN',t('igTitle'),[['u500',t('rngUnder').replace('{0}',ig(500))],['500',t('rngBetween').replace('{0}',ig(500)).replace('{1}',ig(999))],['1k',t('rngBetween').replace('{0}',ig(1000)).replace('{1}',ig(4999))],['5k',t('rngBetween').replace('{0}',ig(5000)).replace('{1}',ig(9999))],['10k',t('rngBetween').replace('{0}',ig(10000)).replace('{1}',ig(49999))],['50k',t('rngBetween').replace('{0}',ig(50000)).replace('{1}',ig(99999))],['100k',t('rngOver').replace('{0}',ig(100000))],['none',t('amfIgNever')]],(c,v)=>{
      const n=_igNum(c.id);if(v==='none')return !!_igHandle(c)&&n==null;if(n==null)return false;
      const lo={u500:0,500:500,'1k':1000,'5k':5000,'10k':10000,'50k':50000,'100k':100000}[v],hi={u500:500,500:1000,'1k':5000,'5k':10000,'10k':50000,'50k':100000,'100k':Infinity}[v];
      return lo!=null&&n>=lo&&n<hi;}],
    // Against the community's average (_igAvg, the chip's yardstick): its ratio, as the chip's colour reads it.
    ['amIgAvg',t('amfIgVsAvg'),[['x2',t('amfIgX2')],['above',t('amfIgAbove')],['near',t('amfIgNear')],['below',t('amfIgBelow')],['half',t('amfIgHalf')]],(c,v)=>{
      const n=_igNum(c.id),a=_igAvg();if(n==null||!a||!(a.avg>0))return false;const r=n/a.avg;
      return v==='x2'?r>=2:v==='above'?r>1:v==='near'?r>=0.8&&r<=1.25:v==='below'?r<1:r<=0.5;}],
    ['amIgRank',t('amfIgRank'),[10,25,50,100].map(k=>[String(k),t('amfTopN').replace('{0}',String(k))]),(c,v)=>{const r=_igRankOf(c.id);return r!=null&&r<=+v;}],
    ['amIgFresh',t('amfIgCounted'),[days(7),days(30),['old',t('amfIgOld')],['never',t('amfIgNever')]],(c,v)=>{
      const r=_igRow(c),d=r&&r.followers!=null&&r.counted_at?_ksaDayOf(r.counted_at):'';
      if(v==='never')return !!_igHandle(c)&&!d;if(!d)return false;return v==='old'?d<_ksaDaysAgo(30):d>=_ksaDaysAgo(+v);}],
    ['amIgSrc',t('amfIgSrc'),[['auto',t('amfIgAuto')],['staff',t('amfIgStaff')]],(c,v)=>{const r=_igRow(c);return !!r&&r.followers!=null&&(r.source||'auto')===v;}],
    ['amIgStatus',t('amfIgStatus'),[['ok',t('amfIgOk')],['unavailable',t('amfIgUnavail')],['error',t('amfIgErr')],['untried',t('amfIgNever')]],(c,v)=>{
      if(!_igHandle(c))return false;const r=_igRow(c);return v==='untried'?!r:!!r&&(r.status||'ok')===v;}],
    // A handle on file that is not one Instagram allows (a link, spaces, a typo): nobody can count it.
    ['amIgBad',t('amfIgBad'),[['yes',t('acrYes')],['no',t('acrNo')]],(c,v)=>{const raw=_amTv(c.socials&&typeof c.socials==='object'?c.socials.instagram:'');return(!!raw&&!_igHandle(c))===(v==='yes');}],
    ['amSoc',t('amfSocials'),[['any',t('amfAtLeastOne')],['none',t('acrNoUpcoming')],...SOCIAL_NETS.map(n=>[n[0],t(n[1])])],(c,v)=>{const s=_amSocs(c);return v==='any'?s.length>0:v==='none'?!s.length:s.includes(v);}],
    ['amSignIn',t('amfSignIn'),[['google',t('siGoogle')],['apple',t('siApple')],['email',t('amfSiEmail')]],(c,v)=>{if(!S._siMap)return true;const m=String(S._siMap[c.id]||'').split(',');return v==='email'?!S._siMap[c.id]:m.includes(v);}],
    // Last opened the app or the website / last signed in (_lsEnsure). Until the answer comes, nobody is held back.
    ...[['amSeen','amfSeen','seen'],['amSignedIn','amfSignedIn','signin']].map(([key,lbl,k])=>[key,t(lbl),[['today',t('bdKpiToday')],days(7),days(30),days(90),['old',t('amfOver90')],['never',t('amfNotSeen')]],(c,v)=>{
      if(!S._lsMap)return true;const r=_lsOf(c.id),d=r&&r[k]?_ksaDayOf(r[k]):'';
      if(v==='never')return !d;if(!d)return false;return v==='today'?d===today:v==='old'?d<_ksaDaysAgo(90):d>=_ksaDaysAgo(+v);}]),
    ['amEmail',t('repColEmail'),[['yes',t('apGiven')],['no',t('vndFbNoCount')],['relay',t('amfAppleRelay')]],(c,v)=>v==='relay'?_amAppleRelay(c):!!_amTv(c.email)===(v==='yes')],
    ['amPhone',t('repColPhone'),[['sa',t('amfPhoneSa')],['intl',t('amfPhoneIntl')],['shared',t('amfPhoneShared')],['no',t('vndFbNoCount')]],(c,v)=>{
      const d=String(c.phone||'').replace(/\D/g,'');if(v==='no')return !d;if(!d)return false;
      if(v==='shared')return _amPhN(c)>1;const sa=/^(966|05|5\d{8}$)/.test(d);return v==='sa'?sa:!sa;}],
    ['amHeard',t('heardLabel'),[..._amDistinct('heard_from').map(v=>[v,heardLabel(v)]),un],txt('heard_from')],
    ['amWork',t('accWorkplace'),[..._amDistinct('workplace').map(v=>[v,v]),un],txt('workplace')],
    ['amProf',t('accProfession'),[..._amDistinct('profession').map(v=>[v,v]),un],txt('profession')],
    // Flagged (the owner, 2026-10-18): tick one field or several; an account shows when staff asked it to
    // correct any of them ("Any field" = flagged at all). Multi-select, so the value is the picks joined by commas.
    ['amFlag',t('commTabFlagged'),[['any',t('amfFlagAny')],...FIX_FIELDS.filter(f=>f.staff!==false).map(f=>[f.k,t(f.key)])],(c,v)=>{
      const f=_flagFieldsOf(c);if(!f.length)return false;const p=String(v).split(',');return p.includes('any')||p.some(k=>f.includes(k));},true]);
  defs.push(..._n6qDefs()); // last messaged, profile completeness, no-show strikes (2026-11-06)
  // The people round (2026-11-18): the owner (My people first), in a family, watched by this staffer. Until the owners
  // and families have been read, nobody is held back.
  if(_deskTabOk('community')){
    _prdLoad();
    const o=_prdO(),me=_prdMe(),ws=new Set(_prdWatchList().map(x=>String(x[0])));
    const owners=[...new Map([...o.own.values()].map(w=>[String(w.owner_id),w.owner_name||_prdName(w.owner_id)||'—'])).entries()].sort((a,b)=>a[1].localeCompare(b[1]));
    defs.push(['amOwner',t('prdOwner'),[['me',t('prdOwnerMine')],['any',t('prdOwnerAny')],['none',t('prdOwnerNone')],...owners],(c,v)=>{
      if(!o.got)return true;const w=o.own.get(String(c.id));
      return v==='none'?!w:v==='any'?!!w:v==='me'?!!w&&String(w.owner_id)===me:!!w&&String(w.owner_id)===v;}],
    ['amFamily',t('prdFamF'),[['yes',t('acrYes')],['no',t('acrNo')]],(c,v)=>!o.got||o.fam.has(String(c.id))===(v==='yes')],
    ['amWatch',t('prdWatchF'),[['yes',t('acrYes')],['no',t('acrNo')]],(c,v)=>ws.has(String(c.id))===(v==='yes')]);
  }
  return defs;
}
// Bookings on a Blood Donation night cuts and orders donors by everything known about them (the owner, 2026-11-05: "add all
// available sorts and filters to blood donation session"): blood type, donated and the free ride code, then the Accounts
// list's own filters and sorts (_amDefs, _amSorts), held apart in S.sfAm so the two pages do not share picks. Off the list:
// money, as this event never mentions a price, and what the Bookings panel already has. This code lives with _amDefs in its
// part, so the desk's core reaches it only through S._bq; a filter whose answer has not come yet holds nobody back.
const AM_MAIN=['amGender','amAge','amNat','amRides','amOwner'];
