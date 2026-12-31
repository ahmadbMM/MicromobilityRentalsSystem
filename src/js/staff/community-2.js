function _accLiveTags(c,o){
  const tm=_tagsById();
  const rows=_accTagRows(c.id).filter(ct=>tm[ct.tag_id]&&_tagActive(ct));
  const pick=o&&o.fTag&&!['all','any','none'].includes(o.fTag)?o.fTag:null;
  return rows.sort((a,b)=>(b.tag_id===pick?1:0)-(a.tag_id===pick?1:0)||String(tm[a.tag_id].name).localeCompare(String(tm[b.tag_id].name)))
             .map(ct=>({...ct,tag:tm[ct.tag_id]}));
}
function _accGender(g){return g==='male'?t('genderMale'):g==='female'?t('genderFemale'):(g||'');}
function _accPay(c){
  const _tr=_houseTier(c); // the tag outranks default_pay: VVIP everything, VIP bike rentals only (2026-12-06)
  if(_tr==='bbg')return t('acrPayHouse')+' · BBG';
  if(_tr==='vvip')return t('acrPayHouse')+' · VVIP';
  if(_tr==='vip')return t('acrPayBikes')+' · '+(_tierTid(c)===TAG_STAFF?_tierTag(TAG_STAFF).name:'VIP');
  const p=String(c.default_pay||'');
  if(!p||p==='normal')return t('defPayNormal');
  if(p==='house')return t('acrPayHouse');
  if(p.startsWith('house:'))return t('acrPayHouse')+' · '+p.slice(6).split(',').map(x=>typeLabel(x.trim())).join(', ');
  return p;
}
// Every cell as plain text — one source for the printed table and the CSV.
function _accCells(c,st,o){
  const tags=_accLiveTags(c,o).filter(x=>_tgShow(x.tag,'rep'));
  const lead=tags[0]||null;
  const age=_accAge(c);
  return {
    name:c.name||'',email:c.email||'',phone:c.phone||'',
    tags:tags.map(x=>_tgName(x.tag)).join(', '), // the name the tags chart and table use (app54-6)
    tagSince:lead&&lead.added_at?_tagDateFmt(lead.added_at):'',
    tagUntil:lead&&lead.expires_at?_tagDateFmt(lead.expires_at):'',
    gender:_accGender(c.gender),heard:heardLabel(c.heard_from),age:age==null?'':String(age),birth:c.birth_date||'',
    country:c.country||'',nationality:c.nationality||'',city:c.city||'',
    instagram:(c.socials&&c.socials.instagram)||'',igFollowers:(n=>n==null?'':String(n))(_igNum(c.id)),x:(c.socials&&c.socials.x)||'',tiktok:(c.socials&&c.socials.tiktok)||'',linkedin:(c.socials&&c.socials.linkedin)||'',
    height:c.height?String(c.height)+' '+t('cmUnit'):'',
    type:c.type_preference?typeLabel(c.type_preference):'',
    joined:c.created_at?shortDate(_ksaDayOf(c.created_at)):'',
    bookings:String(st.bookings),rides:String(st.rides),commRides:String(st.commRides),upcoming:String(st.upcoming),
    noshows:String(st.noshows),cancelled:String(st.cancelled),
    lastRide:st.lastRide?shortDate(st.lastRide):'',
    lastSeen:_lsText(c.id,'seen'),lastSignin:_lsText(c.id,'signin'),lastLogin:_lsDay(c.id),
    active14:st.active14?t('acrYes'):t('acrNo'),
    active30:st.active30?t('acrYes'):t('acrNo'),
    minutes:String(st.minutes),spent:String(Math.round(st.spent*100)/100),
    rideNews:c.ride_news===true?t('acrYes'):t('acrNo'),
    sneeds:_snCid(c.id)?t('acrYes'):'',
    infl:_infCid(c.id)?t('acrYes'):'',
    fblog:_foodCid(c.id)?t('acrYes'):'',
    fwork:_fwkCid(c.id)?t('acrYes'):'',
    ...Object.fromEntries((_proSync(),PRO_TAGS).map(p=>[p.rk,_proCid(p,c.id)?(p.cos&&_proCo(p,c.id))||t('acrYes'):''])),
    sports:(r=>!r?'':r.sport_competes===true?_acrSpOf(r).map(x=>x.label).join(', '):t('waNo'))(_acrSp(c.id)),
    sportN:(r=>r?String(_acrSpOf(r).length):'')(_acrSp(c.id)),
    pay:_accPay(c),hidden:String(c.hidden_types||'').split(',').filter(Boolean).map(x=>typeLabel(x.trim())).join(', '),
  };
}
// The rows the report carries, after every filter, in the chosen order.
function _accRows(){
  const o=_accOpts();
  const stats=_accStatsM();
  const sinceIso=_ksaDaysAgo; // KSA days, like the session dates they are compared with
  // The pickers list trimmed values (see distinct() in the builder), so the match is on the
  // trimmed value too: "Jeddah " picked as "Jeddah" used to match nobody.
  const tv=v=>String(v||'').trim();
  // Only 1 or 2 of their nationality: among every customer, or a community member among the
  // community's members. Counted over everyone (_accNatTally), not over what the other filters leave.
  const few=o.fNatFew==='accounts'?_accNatTallyNow().acc:o.fNatFew==='community'?_accNatTallyNow().comm:null; // the report counts afresh: an edit made a moment ago shows
  // The list's filters (x_), built only when one is picked.
  const xOn=_accXKeys().filter(k=>o['x_'+k]&&o['x_'+k]!=='all');
  const xt=xOn.length?(ad=>xOn.map(k=>{const d=ad.find(x=>x[0]===k);return d?[d[3],o['x_'+k]]:null;}).filter(Boolean))(_amDefs(true)):[];
  const list=getCustomers().filter(c=>{
    const st=stats[c.id]||_ACC_EMPTY;
    if(xt.length&&!xt.every(([f,v])=>f(c,v,st)))return false;
    if(few){const a=few.get(tv(c.nationality));if(!a||a.length>_ACC_NAT_FEW||!a.includes(c))return false;}
    const live=_accLiveTags(c,o);
    if(o.fTag==='any'&&!live.length)return false;
    if(o.fTag==='none'&&live.length)return false;
    if(!['all','any','none'].includes(o.fTag)&&!live.some(x=>x.tag_id===o.fTag))return false;
    if(o.fGender==='unset'){if(c.gender)return false;}else if(o.fGender!=='all'&&String(c.gender||'')!==o.fGender)return false;
    if(o.fCountry!=='all'&&tv(c.country)!==o.fCountry)return false;
    if(o.fNationality==='unset'){if(tv(c.nationality))return false;}else if(o.fNationality!=='all'&&tv(c.nationality)!==o.fNationality)return false;
    if(o.fCity!=='all'&&tv(c.city)!==o.fCity)return false;
    if(o.fType!=='all'&&String(c.type_preference||'')!==o.fType)return false;
    if(o.fJoined==='old'){if(!(_ksaDayOf(c.created_at)<sinceIso(365)))return false;}
    else if(o.fJoined!=='all'&&_ksaDayOf(c.created_at)<sinceIso(Number(o.fJoined)))return false;
    if(o.fRides==='rode'&&st.rides<1)return false;
    if(o.fRides==='never'&&st.rides>0)return false;
    if(o.fRides==='5plus'&&st.rides<5)return false;
    if(o.fRides==='nobook'&&st.bookings>0)return false;
    if(o.fRides==='1'&&st.rides!==1)return false;
    if(o.fRides==='2-4'&&(st.rides<2||st.rides>4))return false;
    if(o.fRides==='5-9'&&(st.rides<5||st.rides>9))return false;
    if(o.fRides==='10'&&st.rides<10)return false;
    if(o.fSpent&&o.fSpent!=='all'&&!_spIn(o.fSpent,st.spent))return false;
    if(o.fActive==='90'&&!(st.lastRide&&st.lastRide>=sinceIso(90)))return false;
    if(o.fActive==='365'&&!(st.lastRide&&st.lastRide>=sinceIso(365)))return false;
    if(o.fActive==='inactive'&&st.lastRide&&st.lastRide>=sinceIso(365))return false;
    if(o.fActive==='14'&&!st.active14)return false;
    if(o.fActive==='14no'&&st.active14)return false;
    if(o.fActive==='30'&&!st.active30)return false;
    if(o.fActive==='30no'&&st.active30)return false;
    if(o.fAge!=='all'){const a=_accAge(c);if(a==null)return false;
      if(o.fAge==='u18'&&a>=18)return false;if(o.fAge==='18-29'&&(a<18||a>29))return false;
      if(o.fAge==='30-44'&&(a<30||a>44))return false;if(o.fAge==='45'&&a<45)return false;}
    // A VIP rides on the house whatever default_pay says (the Pay column reads it so): the filter agrees.
    const _house=!!_houseTier(c)||String(c.default_pay||'').startsWith('house');
    if(o.fPay==='house'&&!_house)return false;
    if(o.fPay==='normal'&&_house)return false;
    if(o.fUpcoming==='yes'&&st.upcoming<1)return false;
    if(o.fUpcoming==='no'&&st.upcoming>0)return false;
    // Ride news: 'yes' is the list a promotional broadcast may go to - nobody else may get one.
    if(o.fRideNews==='yes'&&c.ride_news!==true)return false;
    if(o.fRideNews==='no'&&c.ride_news===true)return false;
    // Sports (2026-11-11): the answer, a sport, how many sports
    if(o.fSportAns&&o.fSportAns!=='all'){const a=_acrSp(c.id);if(o.fSportAns==='unset'?a:!a||(o.fSportAns==='yes')!==(a.sport_competes===true))return false;}
    if(o.fSport&&o.fSport!=='all'&&!_acrSports(c.id).some(x=>x.key===o.fSport))return false;
    if(o.fSportN&&o.fSportN!=='all'){const n=_acrSports(c.id).length;if(o.fSportN==='3'?n<3:n!==Number(o.fSportN))return false;}
    return true;
  });
  const srt={
    name:(a,b)=>String(a.name||'').localeCompare(String(b.name||'')),
    joined:(a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')),
    rides:(a,b)=>((stats[b.id]||_ACC_EMPTY).rides-(stats[a.id]||_ACC_EMPTY).rides)||String(a.name||'').localeCompare(String(b.name||'')),
    last:(a,b)=>String((stats[b.id]||_ACC_EMPTY).lastRide).localeCompare(String((stats[a.id]||_ACC_EMPTY).lastRide))||String(a.name||'').localeCompare(String(b.name||'')),
    spent:(a,b)=>((stats[b.id]||_ACC_EMPTY).spent-(stats[a.id]||_ACC_EMPTY).spent)||String(a.name||'').localeCompare(String(b.name||'')),
    spentLo:(a,b)=>((stats[a.id]||_ACC_EMPTY).spent-(stats[b.id]||_ACC_EMPTY).spent)||String(a.name||'').localeCompare(String(b.name||'')),
    sportN:(a,b)=>(_acrSports(b.id).length-_acrSports(a.id).length)||String(a.name||'').localeCompare(String(b.name||'')),
  };
  const xs=/^x_/.test(o.sort||'')?_amSorts().find(x=>x[0]===o.sort.slice(2)):null;
  const sorted=xs?_amSortBy(list,xs):list.sort(srt[o.sort]||srt.name);
  // The cells (every column formatted as text) are only needed by the printed sheet and the
  // CSV; the builder itself needs the count and the summaries. Formatted on first read.
  return sorted.map(c=>{const st=stats[c.id]||_ACC_EMPTY;const r={c,st,_cells:null};Object.defineProperty(r,'cells',{get(){return this._cells||(this._cells=_accCells(c,st,o));}});return r;});
}
