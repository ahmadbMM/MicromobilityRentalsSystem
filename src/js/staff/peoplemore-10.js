function _acField(id,label,attrs,val){return`<div class="form-group"><label for="${id}">${t(label)}</label><input id="${id}" ${attrs} value="${esc(val||'')}"></div>`;}
function _acVal(id){const e=document.getElementById(id);return e?String(e.value||'').trim():'';}
// ── the vote
function _acVoteHtml(){
  const can=_editOk('community'); // view-only accounts get no write buttons, as on Circuit and Suggestions (app72-6)
  const rows=S._ac.rounds.map(r=>{
    const open=S._acRound===r.id,tl=S._acTally&&S._acTally.id===r.id?S._acTally.rows:null,tlErr=!!(S._acTally&&S._acTally.id===r.id&&S._acTally.err);
    return`<div class="am-tag-row" data-round="${esc(r.id)}"><strong>${esc(r.label)}</strong><span class="am-meta">${esc(_acDate(r.opens_on))} – ${esc(_acDate(r.closes_on))}${r.winner_name?' · '+esc(t('acWinner').replace('{0}',r.winner_name)):''}</span>
      <div class="cmy-am-tacts"><button type="button" class="btn-sm ${open?'btn-primary':'btn-secondary'}" aria-expanded="${open}" data-on-click="${_on('_acRoundOpen',r.id)}">${t('acVotes')}</button>${can?_acSureBtn('rd'+r.id,t('deleteBtn'),'_acRoundDel',r.id):''}</div></div>
      ${open?`<div class="tg-holders">${tlErr?_loadErr(esc(t('errConnection')),_on('_acRoundOpen',r.id,true)):!tl?`<div class="am-meta">${t('mbLoading')}</div>`:tl.length?tl.map(x=>`<div class="tg-row"><span class="tg-who"><strong>${esc(x.name||'—')}</strong><small>${esc(_tnk('acVotesN',x.votes).replace('{0}',x.votes))}</small></span>${r.winner_id||!can?'':_acSureBtn('cr'+x.customer_id,t('acCrown'),'_acCrown',r.id,x.customer_id,x.name||'')}</div>`).join(''):_emptyState(t('acNoVotes'))}</div>`:''}`;
  }).join('')||_emptyState(t('acNone'));
  const titles=(S.titles||[]).filter(x=>!x.retired&&!x.auto_rides&&!x.path_step); // a path step is never a prize (app50-2): giving one takes the step held away
  return rows+(S._acRoundNew?`<div class="inline-form bdg-form"><div class="form-row">${_acField('ac-r-en','acLabelEn','type="text" maxlength="40"')}${_acField('ac-r-ar','acLabelAr','type="text" maxlength="40" dir="rtl"')}</div>
    <div class="form-row">${_acField('ac-r-open','acOpens','type="date"',todayStr())}${_acField('ac-r-close','acCloses','type="date"')}</div>
    <div class="form-group"><label for="ac-r-title">${t('acTitleGive')}</label><select id="ac-r-title"><option value="">${t('acNoTitle')}</option>${titles.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div>
    <div class="bdg-foot"><button type="button" class="btn-secondary" data-on-click="${_on('_acRoundForm',false)}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_acRoundSave')}">${t('saveBtn')}</button></div></div>`
    :can?`<button type="button" class="btn-secondary cmy-mt12" data-on-click="${_on('_acRoundForm',true)}">+ ${t('acNewRound')}</button>`:'');
}
function _acRoundForm(on){S._acRoundNew=!!on;renderCommunity();}
async function _acRoundSave(){
  const row={label:_acVal('ac-r-en'),label_ar:_acVal('ac-r-ar'),opens_on:_acVal('ac-r-open'),closes_on:_acVal('ac-r-close'),title_id:_acVal('ac-r-title')||null};
  if(!row.label||!row.label_ar||!row.opens_on||!row.closes_on||row.closes_on<row.opens_on){toast(t('acNeedAll'),'error');return;}
  row.id='rotm_'+uid();
  const r=await sb.from('rotm_rounds').insert(row);if(_writeErr(r,'save vote'))return;
  S._ac.rounds=[row,...S._ac.rounds];S._acRoundNew=false;logAction(_lgw(()=>`${t('acNewRound')}: ${row.label}`));renderCommunity();
}
async function _acRoundOpen(id,again){ // again: Try again after a failed read, which keeps the panel open
  if(!again||S._acRound!==id){S._acRound=S._acRound===id?null:id;}renderCommunity();if(!S._acRound)return;
  S._acTally=null;let r;try{r=await sb.rpc('staff_rotm_tally',{p_round:id});}catch(e){r={error:e};}
  if(S._acRound!==id)return;
  // A failed read says so with Try again: an empty list read as "nobody voted" (bug hunt 2026-12-09, app67-2).
  const bad=!r||!!r.error||!Array.isArray(r.data);S._acTally={id,rows:bad?[]:r.data,err:bad};if(_pplOn('activities'))renderCommunity();
}
async function _acRoundDel(id){
  if(!_acArm('rd'+id))return;
  const r=await sb.from('rotm_rounds').delete().eq('id',id);if(_writeErr(r,'delete vote'))return;
  S._ac.rounds=S._ac.rounds.filter(x=>x.id!==id);renderCommunity();
}
// The winner: named on the page, and given the round's title until the end of the month after it closes.
async function _acCrown(id,cid,name){
  if(!_acArm('cr'+cid))return;
  const x=S._ac.rounds.find(y=>y.id===id);if(!x)return;
  // The title is given first and the winner written after (full review 2026-12-22, app72-4): a winner written before a
  // title that then failed left the round with no Crown button and the member without the prize.
  // A round saved with a path step as its prize gives none (bug hunt 2026-11-18, app50-2): a time-limited step deleted the
  // winner's own, a higher one too (_title_path_one), and left them a plain rider when it ran out.
  if(x.title_id&&!(S.titles||[]).some(y=>y.id===x.title_id&&y.path_step)){
    const[y,m]=String(x.closes_on).split('-').map(Number),end=new Date(Date.UTC(y,m+1,0)).toISOString().slice(0,10);
    // The title held already for ever, or to a later day, stays as it is: the upsert wrote the round's end over it
    // and cut it short. One that ends sooner, or has ended, runs to the round's end.
    let had;try{had=await sb.from('customer_titles').select('expires_on').eq('customer_id',cid).eq('title_id',x.title_id).maybeSingle();}catch(e){had={error:e||{message:'failed'}};}
    if(_writeErr(had,'give title')){renderCommunity();return;}
    if(!(had.data&&(!had.data.expires_on||String(had.data.expires_on).slice(0,10)>=end))){
      const row={customer_id:cid,title_id:x.title_id,expires_on:end,given_by:(_opName()||'Staff').slice(0,60),given_at:new Date().toISOString()};
      const g=await sb.from('customer_titles').upsert(row,{onConflict:'customer_id,title_id'});if(_writeErr(g,'give title')){renderCommunity();return;}
      S.custTitles=[...(S.custTitles||[]).filter(ct=>!(ct.customer_id===cid&&ct.title_id===x.title_id)),row];
    }
  }
  const r=await sb.from('rotm_rounds').update({winner_id:cid,winner_name:name}).eq('id',id);if(_writeErr(r,'set winner')){renderCommunity();return;}
  x.winner_id=cid;x.winner_name=name;
  logAction(_lgw(()=>t('acWinner').replace('{0}',name)));renderCommunity();
}
// ── challenges and the goal
// Templates and suggestions (2026-11-04). A template only fills the form, so staff check it first. It can only ask for what
// _hub_count measures, finished sessions in a date range; targets come from October 2026's real numbers. Rewards stay
// empty because a reward is a promise. Dates are plain Y-M-D arithmetic, never Intl (the en-CA trap).
const AC_RAMADAN={2027:['02-08','03-09'],2028:['01-28','02-26']}; // Umm al-Qura's expected dates; the moon sighting decides
// A year's Ramadan as staff keep it in Community > Activities > Club goal (hub_ramadan, R21), else the expected dates above.
function _acRamWin(y){
  const r=(S._ac&&S._ac.ramadan||[]).find(x=>Number(x.year)===y);
  if(r&&r.starts_on&&r.ends_on)return{from:String(r.starts_on).slice(0,10),to:String(r.ends_on).slice(0,10)};
  return AC_RAMADAN[y]?{from:`${y}-${AC_RAMADAN[y][0]}`,to:`${y}-${AC_RAMADAN[y][1]}`}:null;
}
function _acDays(a,n){return new Date(Date.parse(a+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);}
function _acSats(from,to){let n=0;for(let d=from;d<=to;d=_acDays(d,1))if(new Date(d+'T00:00:00Z').getUTCDay()===6)n++;return n;}
function _acMonth(today){ // this month until the 10th, then the next one
  const y=+today.slice(0,4),m=+today.slice(5,7),late=+today.slice(8,10)>10,first=new Date(Date.UTC(y,m-1+(late?1:0),1)).toISOString().slice(0,10);
  return{from:late?first:today,to:_acDays(new Date(Date.UTC(+first.slice(0,4),+first.slice(5,7),1)).toISOString().slice(0,10),-1)};
}
function _acYearly(today,win){ // the next time a yearly window comes round: win(year) gives {from,to}, or null when its dates are unknown
  const y=+today.slice(0,4);for(const yr of[y-1,y,y+1]){const w=win(yr);if(w&&w.to>=today)return{...w,yr,from:w.from<today?today:w.from};}return null;
}
const AC_TEMPLATES=[
  {id:'cool',season:1,kind:'challenge',scope:'saturday',target:()=>8,en:()=>'Cool Season: 8 Saturdays',ar:()=>'موسم الأجواء الباردة: 8 رحلات سبت',why:'acTwCool',win:t=>_acYearly(t,y=>({from:`${y}-11-01`,to:`${y+1}-02-28`}))},
  {id:'ramadan',season:1,kind:'challenge',scope:'community',target:()=>2,en:()=>'Ramadan Rhythm: 2 Sessions',ar:()=>'إيقاع رمضان: مشاركتان',why:'acTwRamadan',win:t=>_acYearly(t,_acRamWin)},
  {id:'founding',season:1,kind:'goal',scope:'community',target:w=>w.yr-1727,en:w=>`Founding Day: ${w.yr-1727} Sessions`,ar:w=>`يوم التأسيس: ${w.yr-1727} مشاركة`,why:'acTwFounding',win:t=>_acYearly(t,y=>({from:`${y}-02-01`,to:`${y}-02-28`}))},
  {id:'bikeday',season:1,kind:'goal',scope:'saturday',target:()=>150,en:()=>'World Bicycle Day: 150 Saturday Rides',ar:()=>'اليوم العالمي للدراجات: 150 رحلة سبت',why:'acTwBike',win:t=>_acYearly(t,y=>{const d=new Date(Date.UTC(y,5,3)).getUTCDay(),o=`${y}-06-03`;return{from:_acDays(o,-((d+1)%7)),to:_acDays(o,(6-d+7)%7)};})},
  {id:'national',season:1,kind:'goal',scope:'saturday',target:w=>(w.yr-1930)*2,en:w=>`National Day ${w.yr-1930}: ${(w.yr-1930)*2} Saturday Rides`,ar:w=>`اليوم الوطني ${w.yr-1930}: ${(w.yr-1930)*2} رحلة سبت`,why:'acTwNational',win:t=>_acYearly(t,y=>({from:`${y}-09-18`,to:`${y}-09-28`}))},
  {id:'two',kind:'challenge',scope:'saturday',target:()=>2,en:()=>'Two Saturdays This Month',ar:()=>'رحلتا سبت هذا الشهر',why:'acTwTwo',win:_acMonth},
  {id:'five',kind:'challenge',scope:'community',target:()=>5,en:()=>'Five Community Sessions',ar:()=>'خمس مشاركات مجتمعية',why:'acTwFive',win:_acMonth},
  {id:'one',kind:'challenge',scope:'saturday',target:()=>1,en:()=>'One Saturday This Month',ar:()=>'رحلة سبت واحدة هذا الشهر',why:'acTwOne',win:_acMonth},
  {id:'three',kind:'challenge',scope:'saturday',target:()=>3,en:()=>'Three Saturdays This Month',ar:()=>'ثلاث رحلات سبت هذا الشهر',why:'acTwThree',win:_acMonth},
  {id:'every',kind:'challenge',scope:'saturday',target:w=>_acSats(w.from,w.to)||1,en:()=>'Every Saturday This Month',ar:()=>'كل سبت هذا الشهر',why:'acTwEvery',win:_acMonth},
];
const AC_IDEAS=['acIdCare','acIdSkills','acIdBreakfast','acIdNight','acIdWomen','acIdDay'];
function _acTplFill(x,today){
  const w=x.win(today);if(!w)return null;
  return{id:x.id,season:!!x.season,kind:x.kind,scope:x.scope,target:x.target(w),name:x.en(w),name_ar:x.ar(w),from:w.from,to:w.to,why:x.why};
}
// Suggested now: a date coming up within 60 days first, then the everyday ones; never one already running or waiting to start.
function _acTplList(today){
  const taken=new Set((S._ac&&S._ac.goals||[]).filter(g=>String(g.ends_on||'')>=today).map(g=>g.name));
  const soon=_acDays(today,60),all=AC_TEMPLATES.map(x=>_acTplFill(x,today)).filter(Boolean);
  return{all,now:all.filter(f=>!taken.has(f.name)&&(!f.season||f.from<=soon)).slice(0,3)};
}
function _acTplHtml(){
  const{all,now}=_acTplList(todayStr()),more=!!S._acTplAll,ar=S.lang==='ar';
  const row=f=>`<div class="am-tag-row" data-tpl="${esc(f.id)}"><strong><bdi>${esc(ar?f.name_ar:f.name)}</bdi></strong><span class="am-meta">${t(f.kind==='goal'?'acKindGo':'acKindCh')} · ${esc(String(f.target))} · ${esc(_acDate(f.from))} – ${esc(_acDate(f.to))}</span><span class="am-meta">${t(f.why)}</span>
    <div class="cmy-am-tacts"><button type="button" class="btn-sm btn-secondary" title="${esc(t('acTplHint'))}" data-on-click="${_on('_acTplUse',f.id)}">${t('acTplUse')}</button></div></div>`;
  return`<h2 class="form-title cmy-mt12">${t('acTplTitle')}</h2>
    ${now.length?`<div class="am-meta"><strong>${t('acTplNow')}</strong></div>${now.map(row).join('')}`:''}
    <button type="button" class="btn-secondary cmy-mt12" aria-expanded="${more}" data-on-click="${_on('_acTplMore')}">${t(more?'acTplLess':'acTplAll')}</button>
    ${more?`<div class="cmy-mt12">${all.map(row).join('')}</div>`:''}
    <div class="am-meta cmy-mt12">${t('acTplReward')}</div>
    <h2 class="form-title cmy-mt12">${t('acIdeasTitle')}</h2>${AC_IDEAS.map(k=>`<div class="am-tag-row"><span class="am-meta">${t(k)}</span></div>`).join('')}`;
}
function _acTplMore(){S._acTplAll=!S._acTplAll;renderCommunity();}
function _acTplUse(id){
  const f=_acTplList(todayStr()).all.find(x=>x.id===id);if(!f)return;
  S._acGoalNew=f;renderCommunity();
  const el=document.getElementById('ac-g-en');if(el)try{el.focus({preventScroll:true});el.scrollIntoView({block:'center'});}catch(_){}
}
function _acGoalsHtml(){
  const can=_editOk('community'); // app72-6
  const rows=S._ac.goals.map(g=>{
    const open=S._acGoal===g.id,pr=S._acProg&&S._acProg.id===g.id?S._acProg.rows:null,prErr=!!(S._acProg&&S._acProg.id===g.id&&S._acProg.err);
    return`<div class="am-tag-row" data-goal="${esc(g.id)}"><strong>${esc(g.name)}</strong><span class="am-meta">${t(g.kind==='goal'?'acKindGo':'acKindCh')} · ${esc(String(g.target))} · ${esc(_acDate(g.starts_on))} – ${esc(_acDate(g.ends_on))}${g.badge_id?' · '+esc(_acBadgeName(g.badge_id)):''}</span>
      <div class="cmy-am-tacts"><button type="button" class="btn-sm ${open?'btn-primary':'btn-secondary'}" aria-expanded="${open}" data-on-click="${_on('_acGoalOpen',g.id)}">${t('acWho')}</button>${can?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_acGoalEdit',g.id)}">${t('editBtn')}</button>${_acSureBtn('go'+g.id,t('deleteBtn'),'_acGoalDel',g.id)}`:''}</div></div>
      ${open?`<div class="tg-holders">${prErr?_loadErr(esc(t('errConnection')),_on('_acGoalOpen',g.id,true)):!pr?`<div class="am-meta">${t('mbLoading')}</div>`:pr.length?pr.map(x=>`<div class="tg-row"><span class="tg-who"><strong>${esc(x.name||'—')}</strong><small>${esc(t('acCountOf').replace('{0}',x.n).replace('{1}',g.target))}</small></span></div>`).join(''):_emptyState(t('acNone'))}</div>`:''}`;
  }).join('')||_emptyState(t('acNone'));
  const d=S._acGoalNew&&S._acGoalNew!==true?S._acGoalNew:{},sel=(on)=>on?' selected':'';
  return rows+(S._acGoalNew?`<div class="inline-form bdg-form"><div class="form-row">${_acField('ac-g-en','acLabelEn','type="text" maxlength="60"',d.name)}${_acField('ac-g-ar','acLabelAr','type="text" maxlength="60" dir="rtl"',d.name_ar)}</div>
    <div class="form-row"><div class="form-group"><label for="ac-g-kind">${t('acKind')}</label><select id="ac-g-kind"><option value="challenge"${sel(d.kind==='challenge')}>${t('acKindCh')}</option><option value="goal"${sel(d.kind==='goal')}>${t('acKindGo')}</option></select></div>
    <div class="form-group"><label for="ac-g-scope">${t('acCounts')}</label><select id="ac-g-scope"><option value="saturday"${sel(d.scope==='saturday')}>${t('acScopeSat')}</option><option value="community"${sel(d.scope==='community')}>${t('acScopeAll')}</option></select></div></div>
    <div class="form-row">${_acField('ac-g-target','acTarget','type="text" data-num inputmode="numeric" min="1" max="100000" step="1"',d.target==null?'':String(d.target))}${_acField('ac-g-from','acOpens','type="date"',d.from||todayStr())}${_acField('ac-g-to','acCloses','type="date"',d.to)}</div>
    <div class="form-row"><div class="form-group"><label for="ac-g-badge">${t('acBadgeFor')}</label><select id="ac-g-badge"><option value="">${t('acBadgeNone')}</option>${d.badge_id&&!(S._ac.badges||[]).some(b=>b.id===d.badge_id)?`<option value="${esc(d.badge_id)}" selected>${esc(_acBadgeName(d.badge_id))}</option>`:''}${(S._ac.badges||[]).map(b=>`<option value="${esc(b.id)}"${sel(d.badge_id===b.id)}>${esc((S.lang==='ar'&&b.name_ar)||b.name)}</option>`).join('')}</select></div></div>
    <div class="bdg-foot"><button type="button" class="btn-secondary" data-on-click="${_on('_acGoalForm',false)}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_acGoalSave')}">${t('saveBtn')}</button></div></div>`
    :can?`<button type="button" class="btn-secondary cmy-mt12" data-on-click="${_on('_acGoalForm',true)}">+ ${t('acNewGoal')}</button>`:'')+(can?_acTplHtml():'');
}
function _acGoalForm(on){S._acGoalNew=!!on;renderCommunity();}
// Edit a challenge or goal in the same form (2026-11-18, the Ramadan season: the seeded Ramadan and Eid challenges keep their
// dates when staff move hub_ramadan, so staff move them here). The row keeps its id and its Ramadan flag (ramadan_any is not
// on the form); a member's count follows the new dates at their next read.
// The badge it gives stays chosen when it is retired (the form lists the badges in use and the challenge's own beside them);
// with the badges unread the form would save it as No badge, so Edit waits for them (bug hunt 2026-11-18, cf-rentals0-2).
function _acGoalEdit(id){
  const g=(S._ac.goals||[]).find(x=>x.id===id);if(!g)return;
  if(!Array.isArray(S._ac.badges)){toast(t('errConnection'),'error');_acLoad(true);return;}
  S._acGoalNew={edit:id,kind:g.kind,scope:g.scope,name:g.name,name_ar:g.name_ar,target:g.target,from:String(g.starts_on||'').slice(0,10),to:String(g.ends_on||'').slice(0,10),badge_id:g.badge_id||''};renderCommunity();
  const el=document.getElementById('ac-g-en');if(el)try{el.focus({preventScroll:true});el.scrollIntoView({block:'center'});}catch(_){}
}
async function _acGoalSave(){
  const tg=Number(_acVal('ac-g-target')),ed=S._acGoalNew&&S._acGoalNew.edit;
  const row={kind:_acVal('ac-g-kind'),scope:_acVal('ac-g-scope'),name:_acVal('ac-g-en'),name_ar:_acVal('ac-g-ar'),target:tg,starts_on:_acVal('ac-g-from'),ends_on:_acVal('ac-g-to'),badge_id:_acVal('ac-g-badge')||null};
  if(!row.name||!row.name_ar||!row.starts_on||!row.ends_on||row.ends_on<row.starts_on||!Number.isInteger(tg)||tg<1||tg>100000){toast(t('acNeedAll'),'error');return;}
  if(ed){
    const r=await sb.from('hub_goals').update(row).eq('id',ed);if(_writeErr(r,'save goal'))return;
    S._ac.goals=S._ac.goals.map(x=>x.id===ed?{...x,...row}:x);S._acGoalNew=false;logAction(_lgw(()=>`${t('editBtn')}: ${row.name}`));renderCommunity();return;
  }
  row.id='goal_'+uid();
  const r=await sb.from('hub_goals').insert(row);if(_writeErr(r,'save goal'))return;
  S._ac.goals=[row,...S._ac.goals];S._acGoalNew=false;logAction(_lgw(()=>`${t('acNewGoal')}: ${row.name}`));renderCommunity();
}
async function _acGoalOpen(id,again){ // again: Try again after a failed read, which keeps the panel open
  if(!again||S._acGoal!==id){S._acGoal=S._acGoal===id?null:id;}renderCommunity();if(!S._acGoal)return;
  S._acProg=null;let r;try{r=await sb.rpc('staff_goal_progress',{p_goal:id});}catch(e){r={error:e};}
  if(S._acGoal!==id)return;
  const bad=!r||!!r.error||!Array.isArray(r.data);// app67-2: a failed read is not "None"
  S._acProg={id,rows:bad?[]:r.data,err:bad};if(_pplOn('activities'))renderCommunity();
}
async function _acGoalDel(id){
  if(!_acArm('go'+id))return;
  const r=await sb.from('hub_goals').delete().eq('id',id);if(_writeErr(r,'delete goal'))return;
  S._ac.goals=S._ac.goals.filter(x=>x.id!==id);renderCommunity();
}
function _acBadgeName(id){const b=(S._ac&&S._ac.badges||[]).find(x=>x.id===id)||(S.badges||[]).find(x=>x.id===id);return b?((S.lang==='ar'&&b.name_ar)||b.name):id;}
// ── circuit challenges (new features build F25, 2026-11-13; migration 20261114082500): a named lap target for a season.
// Riders scan its poster at the start line on every lap (the rider app at /?lap=<code>; a plain NFC tag can hold the same
// address) and see their own count against the target. The database counts a lap only for a rider checked in on a
// circuit session running then and not inside the challenge's seconds between laps, and gives the challenge's own badge
// at the target (it makes that badge with the challenge). Staff see counts only. Read when this tab opens, not with the
// rest of Activities, so a database from before the table keeps every other tab.
const AC_LAP_SITE='__SITE_ORIGIN__',AC_LAP_MORE=['fr','es','pt','ur','hi','tl','ne','bn','ms'];
function _acLapUrl(g){return AC_LAP_SITE+'/?lap='+encodeURIComponent(g.code);}
async function _acLapLoad(force){
  if(!sb||S._acLapBusy||(!force&&S._acLapAt&&Date.now()-S._acLapAt<6e4))return;
  S._acLapBusy=true;S._acLapAt=Date.now();let r,n;
  try{[r,n]=await Promise.all([sb.from('circuit_challenges').select('*').order('ends_on',{ascending:false}),sb.rpc('staff_circuit_totals'),_loadQrcode()]);}catch(e){r={error:e||{message:'failed'}};} // the QR library with them: a poster draws at once
  S._acLapBusy=false;
  const c=String(r&&r.error&&r.error.code||'');S._acLapMissing=c==='PGRST205'||c==='42P01';S._acLapErr=!!(r&&r.error)&&!S._acLapMissing;
  if(r&&!r.error){S._acLaps=Array.isArray(r.data)?r.data:[];S._acLapTot=new Map((n&&!n.error&&Array.isArray(n.data)?n.data:[]).map(x=>[x.id,x]));}
  if(S.view==='staff'&&_pplOn('activities')&&S._acTabV==='laps'&&!_deferWhileTyping('community'))renderCommunity();
}
function _acLapsHtml(){
  _acLapLoad(); // asks at most once a minute
  if(S._acLapMissing)return _emptyState(t('acMissing'));
  if(!S._acLaps)return S._acLapErr?_emptyState(t('acLoadErr')):`<div class="am-meta">${t('mbLoading')}</div>`;
  const can=_editOk('community'),ar=S.lang==='ar';
  const rows=S._acLaps.map(g=>{
    const open=S._acLapOpen===g.id,n=S._acLapTot&&S._acLapTot.get(g.id),u=_acLapUrl(g);
    return`<div class="am-tag-row" data-lap="${esc(g.id)}"><strong><bdi>${esc((ar&&g.name_ar)||g.name)}</bdi></strong><span class="am-meta">${esc(_tnk('acLapMeta',g.target).replace('{0}',g.target).replace('{1}',g.min_gap_s))} · ${esc(_acDate(g.starts_on))} – ${esc(_acDate(g.ends_on))}${n?' · '+esc(t('acLapTot').replace('{0}',_tn('cntRiders',n.riders)).replace('{1}',_tn('cntLaps',n.laps)).replace('{2}',n.done)):''}</span>
      <div class="cmy-am-tacts"><button type="button" class="btn-sm ${open?'btn-primary':'btn-secondary'}" aria-expanded="${open}" data-on-click="${_on('_acLapOpen',g.id)}">${t('acLapPoster')}</button>${can?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_acLapForm',g.id)}">${t('editBtn')}</button>${_acSureBtn('aclap-'.concat(g.id),t('deleteBtn'),'_acLapDel',g.id)}`:''}</div></div>
      ${open?`<div class="bk-page"><div class="bk-page-qr"${_qrTap(u,t('acLapPoster'))}>${window.qrcode?QR.svg(u,{size:112,margin:4,pad:6,label:t('acLapPoster')}):''}</div><div class="bk-page-info"><div class="bk-page-sub">${t('acLapPosterSub')}</div>
        <a class="bk-page-url" href="${esc(u)}" target="_blank" rel="noopener noreferrer" dir="ltr">${esc(u.replace(/^https?:\/\//,''))}</a>
        <div class="bk-page-btns"><button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_acLapDl',g.id)}">${t('acLapDl')}</button></div></div></div>`:''}`;
  }).join('')||_emptyState(t('acNone'));
  const d=S._acLapEdit,nm=l=>t('acLapNameIn').replace('{0}',_langOf(l).label);
  const fld=(id,label,attrs,val)=>`<div class="form-group"><label for="${id}">${esc(label)}</label><input id="${id}" ${attrs} value="${esc(val==null?'':val)}"></div>`;
  if(!d)return rows+(can?`<button type="button" class="btn-secondary cmy-mt12" data-on-click="${_on('_acLapForm',true)}">+ ${t('acLapNew')}</button>`:'');
  const more=AC_LAP_MORE.map(l=>fld('ac-l-n-'.concat(l),nm(l),`type="text" maxlength="40"${_langOf(l).rtl?' dir="rtl"':''}`,d.names&&d.names[l]));
  return rows+`<div class="inline-form bdg-form"><div class="form-row">${fld('ac-l-en',nm('en'),'type="text" maxlength="40"',d.name)}${fld('ac-l-ar',nm('ar'),'type="text" maxlength="40" dir="rtl"',d.name_ar)}</div>
    <div class="form-row">${fld('ac-l-target',t('acLapTarget'),'type="text" data-num inputmode="numeric" min="1" max="100000" step="1"',d.target)}${fld('ac-l-gap',t('acLapGap'),'type="text" data-num inputmode="numeric" min="10" max="86400" step="1"',d.min_gap_s==null?300:d.min_gap_s)}</div>
    <div class="form-row">${fld('ac-l-from',t('acOpens'),'type="date"',String(d.starts_on||todayStr()).slice(0,10))}${fld('ac-l-to',t('acCloses'),'type="date"',String(d.ends_on||'').slice(0,10))}</div>
    <div class="am-meta"><strong>${t('acLapMore')}</strong></div>${[0,2,4,6].map(i=>`<div class="form-row">${more[i]}${more[i+1]}</div>`).join('')}
    <div class="bdg-foot"><button type="button" class="btn-secondary" data-on-click="${_on('_acLapForm',false)}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_acLapSave')}">${t('saveBtn')}</button></div></div>`;
}
function _acLapOpen(id){S._acLapOpen=S._acLapOpen===id?null:id;renderCommunity();}
// true: a new one; an id: that challenge, to change; false: put the form away.
function _acLapForm(id){const g=typeof id==='string'?(S._acLaps||[]).find(x=>x.id===id):null;S._acLapEdit=id===false?null:g?{...g}:{};S._acSure=null;renderCommunity();}
async function _acLapSave(){
  const d=S._acLapEdit;if(!d)return;
  const tg=Number(_acVal('ac-l-target')),gap=Number(_acVal('ac-l-gap')),names={};
  AC_LAP_MORE.forEach(l=>{const v=_acVal('ac-l-n-'.concat(l)).slice(0,40);if(v)names[l]=v;});
  const row={name:_acVal('ac-l-en'),name_ar:_acVal('ac-l-ar'),names,target:tg,min_gap_s:gap,starts_on:_acVal('ac-l-from'),ends_on:_acVal('ac-l-to')};
  if(!row.name||!row.name_ar||!row.starts_on||row.ends_on<row.starts_on||!Number.isInteger(tg)||tg<1||!Number.isInteger(gap)||gap<10){toast(t('acLapNeed'),'error');return;} // the table's own checks hold the upper ends
  // A new one gets its id, the poster's code and its badge from the database, so the list is read again.
  let r;
  if(d.id)r=await sb.from('circuit_challenges').update(row).eq('id',d.id);
  else{row.created_by=(_opName()||'Staff').slice(0,60);r=await sb.from('circuit_challenges').insert(row);}
  if(_writeErr(r,'save circuit challenge'))return;
  S._acLapEdit=null;logAction(_lgw(()=>`${t('acLaps')}: ${row.name}`));renderCommunity();
  _acLapLoad(true);
}
async function _acLapDel(id){
  if(!_acArm('aclap-'.concat(id)))return;
  const r=await sb.from('circuit_challenges').delete().eq('id',id);if(_writeErr(r,'delete circuit challenge'))return;
  S._acLaps=(S._acLaps||[]).filter(x=>x.id!==id);if(S._acLapOpen===id)S._acLapOpen=null;renderCommunity();
}
// The code as a file to set into the poster: a large svg with its own white margin.
async function _acLapDl(id){
  const g=(S._acLaps||[]).find(x=>x.id===id);if(!g)return;
  await _loadQrcode();if(!window.qrcode){toast(t('errSomethingWrong'),'error');return;}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([QR.svg(_acLapUrl(g),{size:768,margin:4,pad:36,label:g.name})],{type:'image/svg+xml'}));a.download=`circuit-challenge-${g.code}.svg`;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000); // revoked at once, Safari cancelled the download
}
// ── the Saturday report (2026-11-11, M20/M30): one card on members' Community tab between two dates. The counts come from the
// ride's finished bookings; the photo is shrunk here and goes only with the photo rule ticked (no member who has not agreed,
// no child without a guardian's agreement, nothing from a pool or women-only session).
function _acRepSats(){
  const today=todayStr();
  return(S.sessions||[]).filter(s=>s&&_rideKind(s)==='saturday'&&String(s.session_date||s.id).slice(0,10)<=today)
    .sort((a,b)=>String(b.session_date||b.id).localeCompare(String(a.session_date||a.id))).slice(0,6);
}
function _acRepCount(sid){
  const es=getQueue().filter(e=>e.sessionId===sid&&e.status==='done');
  return{riders:new Set(es.map(e=>e.customerId)).size,rides:es.length};
}
// Each report says whether the server wrote it (automatic, R13) and is hidden; its numbers as stored (staff see the small ones too).
function _acRepNums(p){
  const out=[_tn('cntRiders',p.riders==null?'-':p.riders),_tn('cntRides',p.rides==null?'-':p.rides)];
  if(p.first_rides!=null)out.push(t('acRxFirst').replace('{0}',p.first_rides));
  if(p.leads!=null)out.push(t('acRxLeads').replace('{0}',p.leads));
  if(p.volunteers!=null)out.push(_tnk('acRxVols',p.volunteers).replace('{0}',p.volunteers));
  if(p.prev_riders!=null)out.push(_tnk('acRxPrev',p.prev_riders).replace('{0}',p.prev_riders));
  return out.join(' · ');
}
function _acRepHtml(){
  const ed=S._acRepEd,can=_editOk('community'); // app72-6
  const rows=(S._ac.posts||[]).map(p=>{const s=p.session_id?_sessGet(p.session_id):null;
    const chips=(p.auto?`<span class="badge-closed">${t('acRxAuto')}</span>`:'')+(p.hidden?`<span class="badge-closed">${t('acRxHidden')}</span>`:'');
    return`<div class="am-tag-row${p.hidden?' ac-po-hid':''}" data-post="${esc(p.id)}"><strong>${esc(s?_acDate(s.session_date||s.id):_acDate(p.shows_from))}</strong>${chips?`<span class="ac-po-chips">${chips}</span>`:''}<span class="am-meta">${esc(_acRepNums(p))} · ${esc(_acDate(p.shows_from))} – ${esc(_acDate(p.shows_until))}</span>${p.line?`<span class="am-meta"><bdi>${esc(p.line)}</bdi></span>`:''}${p.line_ar?`<span class="am-meta" dir="rtl" lang="ar">${esc(p.line_ar)}</span>`:''}
      ${can?`<div class="cmy-am-tacts"><button type="button" class="btn-sm ${ed===p.id?'btn-primary':'btn-secondary'}" aria-expanded="${ed===p.id}" data-on-click="${_on('_acRepEdit',p.id)}">${t('editBtn2')}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_acRepHide',p.id,!p.hidden)}">${t(p.hidden?'acRxShow':'acRxHide')}</button>${p.auto?'':_acSureBtn('po'+p.id,t('deleteBtn'),'_acRepDel',p.id)}</div>`:''}</div>
      ${can&&ed===p.id?_acRepEdHtml(p):''}`;}).join('')||_emptyState(t('acNone'));
  const wa=`<div class="ac-po-wa"><button type="button" class="btn-secondary" data-on-click="${_on('_acRepWa')}">${_artIcon('whatsapp',13)} ${t('acRxCopyWa')}</button></div>`;
  return wa+_acRepFormHtml(rows);
}
// The members' tab with its source tag, for staff to paste in the club's WhatsApp group each Saturday (R14): opens from it count as WhatsApp (R3).
function _acRepWa(){
  const url=CA_SITE+'/members?src=wa-recap';
  try{navigator.clipboard.writeText(url).then(()=>toast(t('acRxCopied')),()=>toast(url,'info'));}catch(e){toast(url,'info');}
}
// One report changed in place: its two lines, its one photo (no people in it), or the photo taken off. The photo it has is read alone.
function _acRepEdHtml(p){
  const f=S._acRepF||{},img=S._acRepImg,cur=S._acRepCur&&S._acRepCur.id===p.id?S._acRepCur.img:'',shown=img||(f.drop?'':cur);
  return`<div class="inline-form bdg-form" data-post-ed="${esc(p.id)}">
    <div class="form-row">${_acField('ac-e-en','acRepLineEn',`type="text" maxlength="200" data-on-input="${_on('_acRepSet','en',_P('value'))}"`,f.en)}${_acField('ac-e-ar','acRepLineAr',`type="text" maxlength="200" dir="rtl" data-on-input="${_on('_acRepSet','ar',_P('value'))}"`,f.ar)}</div>
    <div class="form-row"><div class="form-group"><label for="ac-e-photo">${t('acRepPhoto')}</label><input id="ac-e-photo" type="file" accept="image/*" data-on-change="${_on('_acRepPhoto',_EL)}">${shown?`<img class="ac-img" src="${esc(shown)}" alt=""><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_acRepDrop')}">${t('acRxPhotoOff')}</button>`:''}</div></div>
    ${img?`<label class="cmy-chk"><input type="checkbox" id="ac-e-rule"${f.rule?' checked':''} data-on-change="${_on('_acRepSet','rule',_P('checked'))}"> ${t('acRepRule')}</label>`:''}
    <div class="bdg-foot"><button type="button" class="btn-secondary" data-on-click="${_on('_acRepEdit','')}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_acRepEdSave',p.id)}">${t('saveBtn')}</button></div></div>`;
}
async function _acRepEdit(id){
  const p=id&&(S._ac.posts||[]).find(x=>x.id===id);
  S._acRepImg=null;S._acRepCur=null;
  if(!p||S._acRepEd===id){S._acRepEd=null;S._acRepF={};renderCommunity();return;}
  S._acRepNew=false;S._acRepEd=id;S._acRepF={en:p.line||'',ar:p.line_ar||''};renderCommunity();
  let r;try{r=await sb.from('hub_posts').select('img').eq('id',id).maybeSingle();}catch(e){r=null;}
  if(S._acRepEd!==id)return;
  const v=r&&!r.error&&r.data&&r.data.img;S._acRepCur={id,img:typeof v==='string'&&/^data:image\/jpeg;/.test(v)?v:''};
  if(S._acRepCur.img&&_pplOn('activities'))renderCommunity();
}
function _acRepDrop(){S._acRepImg=null;(S._acRepF=S._acRepF||{}).drop=true;S._acRepF.rule=false;renderCommunity();}
async function _acRepEdSave(id){
  const p=(S._ac.posts||[]).find(x=>x.id===id);if(!p)return;
  const f=S._acRepF||{},row={line:_acVal('ac-e-en').slice(0,200)||null,line_ar:_acVal('ac-e-ar').slice(0,200)||null};
  if(S._acRepImg){const rule=document.getElementById('ac-e-rule');if(!(rule&&rule.checked)){toast(t('acRepRuleNeed'),'error');return;}row.img=S._acRepImg;}
  else if(f.drop)row.img=null;
  const r=await sb.from('hub_posts').update(row).eq('id',id);if(_writeErr(r,'save report'))return;
  delete row.img;Object.assign(p,row);S._acRepEd=null;S._acRepImg=null;S._acRepCur=null;S._acRepF={};
  logAction(_lgw(()=>`${t('acReport')}: ${_acDate(p.shows_from)}`));renderCommunity();
}
async function _acRepHide(id,on){
  const p=(S._ac.posts||[]).find(x=>x.id===id);if(!p)return;
  const r=await sb.from('hub_posts').update({hidden:!!on}).eq('id',id);if(_writeErr(r,'hide report'))return;
  p.hidden=!!on;logAction(_lgw(()=>`${t('acReport')}: ${_acDate(p.shows_from)} · ${t(on?'acRxHidden':'acRxShow')}`));renderCommunity();
}
function _acRepFormHtml(rows){
  if(!_editOk('community'))return rows; // app72-6
  if(!S._acRepNew)return rows+`<button type="button" class="btn-secondary cmy-mt12" data-on-click="${_on('_acRepForm',true)}">+ ${t('acRepNew')}</button>`;
  const sats=_acRepSats(),sid=S._acRepSess&&sats.some(s=>s.id===S._acRepSess)?S._acRepSess:(sats[0]&&sats[0].id)||'',n=_acRepCount(sid),img=S._acRepImg,f=S._acRepF||{};
  return rows+`<div class="inline-form bdg-form"><div class="form-row"><div class="form-group"><label for="ac-r-sess">${t('acRepRide')}</label><select id="ac-r-sess" data-on-change="${_on('_acRepPick',_P('value'))}">${sats.map(s=>`<option value="${esc(s.id)}"${s.id===sid?' selected':''}>${esc(_acDate(s.session_date||s.id))}</option>`).join('')}</select></div>
      <div class="form-group"><span class="am-meta">${esc(_tn('cntRiders',n.riders)+' · '+_tn('cntRides',n.rides))}</span></div></div>
    <div class="form-row">${_acField('ac-r-en','acRepLineEn',`type="text" maxlength="200" data-on-input="${_on('_acRepSet','en',_P('value'))}"`,f.en)}${_acField('ac-r-ar','acRepLineAr',`type="text" maxlength="200" dir="rtl" data-on-input="${_on('_acRepSet','ar',_P('value'))}"`,f.ar)}</div>
    <div class="form-row"><div class="form-group"><label for="ac-r-photo">${t('acRepPhoto')}</label><input id="ac-r-photo" type="file" accept="image/*" data-on-change="${_on('_acRepPhoto',_EL)}">${img?`<img class="ac-img" src="${esc(img)}" alt="">`:''}</div>
      ${_acField('ac-r-to','acRepUntil',`type="date" data-on-input="${_on('_acRepSet','to',_P('value'))}" data-on-change="${_on('_acRepSet','to',_P('value'))}"`,f.to||_acDays(todayStr(),6))}</div>
    <label class="cmy-chk"><input type="checkbox" id="ac-r-rule"${f.rule?' checked':''} data-on-change="${_on('_acRepSet','rule',_P('checked'))}"> ${t('acRepRule')}</label>
    <div class="bdg-foot"><button type="button" class="btn-secondary" data-on-click="${_on('_acRepForm',false)}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_acRepSave')}">${t('saveBtn')}</button></div></div>`;
}
function _acRepForm(on){S._acRepNew=!!on;S._acRepEd=null;S._acRepCur=null;S._acRepImg=null;S._acRepSess=null;S._acRepF={};renderCommunity();}
// The typed lines, the last day and the photo-rule tick live in S, so a repaint (a photo picked, the ride changed,
// a realtime update) draws them back instead of wiping them.
function _acRepSet(k,v){(S._acRepF=S._acRepF||{})[k]=v;}
function _acRepPick(v){S._acRepSess=v;renderCommunity();}
function _acRepPhoto(el){
  const f=el&&el.files&&el.files[0];if(!f)return;
  const url=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{
    URL.revokeObjectURL(url);
    const k=Math.min(1,1280/Math.max(im.width,im.height)),cv=document.createElement('canvas');cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);
    cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
    let q=.78,u=cv.toDataURL('image/jpeg',q);while(u.length>390000&&q>.3){q-=.12;u=cv.toDataURL('image/jpeg',q);}
    if(u.length>390000){toast(t('acNeedAll'),'error');return;}
    S._acRepImg=u;if(S._acRepF){S._acRepF.rule=false;S._acRepF.drop=false;}renderCommunity();
  };
  im.onerror=()=>URL.revokeObjectURL(url);im.src=url;
}
async function _acRepSave(){
  const sid=(document.getElementById('ac-r-sess')||{}).value||'',to=_acVal('ac-r-to'),rule=document.getElementById('ac-r-rule');
  if(!sid||!to||to<todayStr()){toast(t('acNeedAll'),'error');return;}
  if(S._acRepImg&&!(rule&&rule.checked)){toast(t('acRepRuleNeed'),'error');return;}
  const n=_acRepCount(sid);
  const row={id:'post_'+uid(),session_id:sid,line:_acVal('ac-r-en')||null,line_ar:_acVal('ac-r-ar')||null,riders:n.riders,rides:n.rides,img:S._acRepImg||null,shows_from:todayStr(),shows_until:to,created_by:_opName()||null};
  const r=await sb.from('hub_posts').insert(row);if(_writeErr(r,'save report'))return;
  delete row.img;S._ac.posts=[row,...(S._ac.posts||[])];S._acRepNew=false;S._acRepImg=null;S._acRepF={};logAction(_lgw(()=>t('acRepNew')));renderCommunity();
}
async function _acRepDel(id){
  if(!_acArm('po'+id))return;
  const r=await sb.from('hub_posts').delete().eq('id',id);if(_writeErr(r,'delete report'))return;
  S._ac.posts=(S._ac.posts||[]).filter(x=>x.id!==id);renderCommunity();
}
// ── the numbers (M25): whether the tab brings first-time riders back, read for this month or the last.
function _acNumHtml(){
  const m=S._acNumM||'this',got=S._acNum&&S._acNum.m===m?S._acNum:null,x=got&&!got.err?got.d:null;
  if(!got&&!S._acNumBusy)setTimeout(()=>_acNumLoad(m),0);
  const pill=(k,l)=>`<button type="button" class="filter-pill${m===k?' active':''}" data-on-click="${_on('_acNumPick',k)}">${l}</button>`;
  const row=(l,v)=>`<div class="am-tag-row"><span class="am-meta">${esc(l)}</span><strong><bdi>${esc(v==null?'-':String(v))}</bdi></strong></div>`;
  return`<div class="filter-row">${pill('this',t('acNumThis'))}${pill('prev',t('acNumPrev'))}</div>`+(got&&got.err?_loadErr(esc(t('errConnection')),_on('_acNumLoad',m)):!x?`<div class="am-meta">${t('mbLoading')}</div>`:
    row(t('acNumFirst'),x.first)+row(t('acNumBack'),x.first?`${x.back} (${Math.round(x.back/x.first*100)}%)`:x.back)+row(t('acNumOpen'),x.openers==null||x.members==null?null:`${x.openers} / ${x.members}`)+row(t('acNumDays'),x.open_days)
    +row(t('acNumCh'),x.challenges)+row(t('acNumPicked'),x.picked)+row(t('acNumMet'),x.met)+row(t('acNumClub'),x.club_target?`${x.club_n} / ${x.club_target}`:null)
    +_acNumSrcHtml(x.src)+_acNumWeeksHtml(x.weeks));
}
// Where members opened the tab from (R3, staff_hub_numbers.src) and the weekly funnel read each week from 25 Nov (R22,
// staff_hub_numbers.weeks: the last six Saturday-to-Friday weeks, newest first). A database before 20261114000100 sends neither.
const AC_RX_SRC=[['tab','acRxSrcTab'],['dot','acRxSrcDot'],['rating','acRxSrcRating'],['booked','acRxSrcBooked'],['wa','acRxSrcWa'],['push','acRxSrcPush'],['badge','acRxSrcBadge'],['link','acRxSrcLink']];
function _acPct(n,of){return of>0?` (${Math.round(n/of*100)}%)`:'';}
function _acTbl(head,cols,rows,cards){ // cards: the wide weekly table becomes cards on a phone; three short columns fit as they are
  return`<h3 class="tg-sub">${esc(head)}</h3><table class="${cards?'t-cards ':''}analytics-trend-table ac-rx-t"><thead><tr>${cols.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>`<tr${r.cls?` class="${r.cls}"`:''}>${r.td.map((v,i)=>`<td data-label="${esc(cols[i])}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function _acNumSrcHtml(src){
  if(!src||typeof src!=='object')return'';
  const n=k=>Math.max(0,Number(src[k])||0),tot=AC_RX_SRC.reduce((a,[k])=>a+n(k),0),pc=v=>tot?`<bdi>${Math.round(v/tot*100)}%</bdi>`:'-';
  return _acTbl(t('acRxSrcT'),[t('acRxSrcCol'),t('acRxOpens'),t('acRxShare')],[...AC_RX_SRC.map(([k,l])=>({td:[esc(t(l)),`<bdi>${n(k)}</bdi>`,pc(n(k))]})),
    {cls:'ac-rx-tot',td:[esc(t('acRxTotal')),`<bdi>${tot}</bdi>`,pc(tot)]}],false);
}
function _acNumWeeksHtml(w){
  if(!Array.isArray(w)||!w.length)return'';
  const n=v=>Math.max(0,Number(v)||0);
  return _acTbl(t('acRxWeeksT'),[t('acRxWeek'),t('acRxOpeners'),t('acRxBooked'),t('acRxBookedOpen'),t('acRxBack')],w.map((r,i)=>{const prev=w[i+1];
    return{td:[`${esc(_acDate(r.from))} – ${esc(_acDate(r.to))}`,`<bdi>${n(r.openers)}</bdi>`,`<bdi>${n(r.booked)}</bdi>`,`<bdi>${n(r.booked_openers)}${_acPct(n(r.booked_openers),n(r.booked))}</bdi>`,
      `<bdi>${n(r.back)}${prev?_acPct(n(r.back),n(prev.openers)):''}</bdi>`]};}),true);
}
// ── the club goal by month (R20) and Ramadan's dates (R21). The server sizes a month on its first read (manual false) and lowers
// what members see when a Saturday is lost; staff may set a month by hand, this month or one ahead (February for Ramadan), and
// clearing a target set by hand lets the server size that month again. Ramadan is projected until staff confirm it after the
// moon sighting; the Cool Season counts any session inside it.
function _acMonthName(m){try{return _fmtD(new Date(String(m).slice(0,7)+'-15T12:00:00Z'),{month:'long',year:'numeric',timeZone:'UTC'});}catch(_){return String(m).slice(0,7);}}
function _acMonth0(){return todayStr().slice(0,7)+'-01';}
function _acClubHtml(){return _acCgHtml()+_acRamHtml();}
function _acCgHtml(){
  const L=S._ac.club,head=`<h2 class="form-title">${t('acRxGoalT')}</h2>`;
  if(!L)return head+_emptyState(t('acMissing'));
  const can=_editOk('community'); // app72-6
  const m0=_acMonth0(),y=+m0.slice(0,4),mo=+m0.slice(5,7),months=[...Array(15)].map((_,i)=>new Date(Date.UTC(y,mo-1+i,1)).toISOString().slice(0,10));
  const rows=L.slice().sort((a,b)=>String(b.month).localeCompare(String(a.month))).map(r=>{const m=String(r.month).slice(0,10),live=m>=m0;
    return`<div class="am-tag-row" data-cgoal="${esc(m)}"><strong>${esc(_acMonthName(m))}</strong><span class="am-meta">${esc(t('acRxStored').replace('{0}',r.target))} · ${t(r.manual?'acRxManual':'acRxSized')}</span>
      ${live&&can?`<div class="cmy-am-tacts"><button type="button" class="btn-sm btn-secondary" title="${esc(t('acRxGoalHelp'))}" data-on-click="${_on('_acCgPick',m)}">${t('acRxChange')}</button>${r.manual?_acSureBtn('cg'+m,t('acRxClear'),'_acCgClear',m):''}</div>`:''}</div>`;}).join('')||_emptyState(t('acNone'));
  const pick=S._acCgM&&months.includes(S._acCgM)?S._acCgM:m0;
  if(!can)return head+rows;
  return head+rows+`<h3 class="tg-sub">${t('acRxSetT')}</h3><div class="inline-form bdg-form" id="ac-cg-form"><div class="form-row">
    <div class="form-group"><label for="ac-cg-month">${t('acRxMonth')}</label><select id="ac-cg-month">${months.map(m=>`<option value="${m}"${m===pick?' selected':''}>${esc(_acMonthName(m))}</option>`).join('')}</select></div>
    ${_acField('ac-cg-target','acTarget','type="text" data-num min="1" max="100000" step="1" inputmode="numeric"',S._acCgT==null?'':String(S._acCgT))}</div>
    <div class="bdg-foot"><button type="button" class="btn-primary" data-on-click="${_on('_acCgSave')}">${t('saveBtn')}</button></div></div>`;
}
function _acCgPick(m){
  const r=(S._ac.club||[]).find(x=>String(x.month).slice(0,10)===m);S._acCgM=m;S._acCgT=r?r.target:null;renderCommunity();
  const el=document.getElementById('ac-cg-target');if(el)try{el.focus({preventScroll:true});el.scrollIntoView({block:'center'});}catch(_){}
}
async function _acCgSave(){
  const m=_acVal('ac-cg-month'),n=Number(_asciiDigits(_acVal('ac-cg-target')));
  if(!/^\d{4}-\d\d-01$/.test(m)||m<_acMonth0()||!Number.isInteger(n)||n<1||n>100000){toast(t('acRxGoalBad'),'error');return;}
  const row={month:m,target:n,manual:true};
  const r=await sb.from('hub_club_goals').upsert(row,{onConflict:'month'});if(_writeErr(r,'save club goal'))return;
  const was=(S._ac.club||[]).find(x=>String(x.month).slice(0,10)===m);
  S._ac.club=[...(S._ac.club||[]).filter(x=>x!==was),{...(was||{}),...row}];S._acCgM=null;S._acCgT=null;
  const msg=_lgw(()=>`${t('acNumClub')}: ${_acMonthName(m)} · ${n}`);toast(msg);logAction(msg);renderCommunity();
}
async function _acCgClear(m){
  if(!_acArm('cg'+m))return;
  const r=await sb.from('hub_club_goals').delete().eq('month',m).eq('manual',true);if(_writeErr(r,'clear club goal'))return;
  S._ac.club=(S._ac.club||[]).filter(x=>String(x.month).slice(0,10)!==m);logAction(_lgw(()=>`${t('acNumClub')}: ${_acMonthName(m)} · ${t('acRxClear')}`));renderCommunity();
}
function _acRamLen(a,b){const x=Date.parse(a+'T00:00:00Z'),y=Date.parse(b+'T00:00:00Z');return isFinite(x)&&isFinite(y)?Math.round((y-x)/864e5)+1:0;}
function _acRamHtml(){
  const L=S._ac.ramadan,can=_editOk('community'),ed=can?S._acRamEd:null,head=`<h2 class="form-title cmy-mt12">${t('acRxRamT')}</h2>`; // app72-6
  if(!L)return head+_emptyState(t('acMissing'));
  const rows=L.slice().sort((a,b)=>Number(a.year)-Number(b.year)).map(r=>{const y=Number(r.year),a=String(r.starts_on||'').slice(0,10),b=String(r.ends_on||'').slice(0,10);
    return`<div class="am-tag-row" data-ram="${y}"><strong><bdi>${y}</bdi></strong><span class="am-meta">${esc(_acDate(a))} – ${esc(_acDate(b))} · ${esc(_tn('cntDays',_acRamLen(a,b)))}</span>
      ${r.confirmed?`<span class="ac-ram-ok">${t('acRxRamConf')}</span>`:`<span class="badge-closed">${t('acRxRamProj')}</span>`}
      ${can?`<div class="cmy-am-tacts"><button type="button" class="btn-sm ${ed===y?'btn-primary':'btn-secondary'}" aria-expanded="${ed===y}" data-on-click="${_on('_acRamEdit',y)}">${t('editBtn2')}</button></div>`:''}</div>${ed===y?_acRamForm(r):''}`;}).join('')||_emptyState(t('acNone'));
  return head+rows+(ed===0?_acRamForm(null):can?`<button type="button" class="btn-secondary cmy-mt12" data-on-click="${_on('_acRamEdit',0)}">+ ${t('acRxRamAdd')}</button>`:'');
}
function _acRamForm(r){
  const y=r?Number(r.year):0;
  return`<div class="inline-form bdg-form" data-ram-ed="${y}"><div class="form-row">
    ${r?'':_acField('ac-rm-year','acRxRamYear','type="text" data-num min="2026" max="2100" step="1" inputmode="numeric"',String(+todayStr().slice(0,4)+1))}
    ${_acField('ac-rm-from','acRxRamFrom','type="date"',r?String(r.starts_on||'').slice(0,10):'')}${_acField('ac-rm-to','acRxRamTo','type="date"',r?String(r.ends_on||'').slice(0,10):'')}</div>
    <label class="cmy-chk"><input type="checkbox" id="ac-rm-ok"${r&&r.confirmed?' checked':''}> ${t('acRxRamOk')}</label>
    <div class="bdg-foot"><button type="button" class="btn-secondary" data-on-click="${_on('_acRamEdit',null)}">${t('cancelBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_acRamSave',y)}">${t('saveBtn')}</button></div></div>`;
}
function _acRamEdit(y){S._acRamEd=y==null||S._acRamEd===y?null:y;renderCommunity();}
async function _acRamSave(y0){
  const y=y0||Number(_asciiDigits(_acVal('ac-rm-year'))),a=_acVal('ac-rm-from'),b=_acVal('ac-rm-to'),ok=!!(document.getElementById('ac-rm-ok')||{}).checked,len=_acRamLen(a,b);
  if(!Number.isInteger(y)||y<2026||y>2100||!/^\d{4}-\d\d-\d\d$/.test(a)||!/^\d{4}-\d\d-\d\d$/.test(b)||+a.slice(0,4)!==y||len<29||len>30){toast(t('acRxRamBad'),'error');return;}
  const row={year:y,starts_on:a,ends_on:b,confirmed:ok};
  const r=await sb.from('hub_ramadan').upsert(row,{onConflict:'year'});if(_writeErr(r,'save ramadan'))return;
  S._ac.ramadan=[...(S._ac.ramadan||[]).filter(x=>Number(x.year)!==y),row];S._acRamEd=null;
  const msg=_lgw(()=>`${t('acRxRamT')} ${y}: ${_acDate(a)} – ${_acDate(b)} · ${t(ok?'acRxRamConf':'acRxRamProj')}`);toast(msg);logAction(msg);renderCommunity();
}
function _acNumPick(k){S._acNumM=k;renderCommunity();}
async function _acNumLoad(m){
  if(S._acNumBusy)return;S._acNumBusy=true;const d=new Date(todayStr().slice(0,7)+'-01T12:00:00Z');if(m==='prev')d.setUTCMonth(d.getUTCMonth()-1);
  let r;try{r=await sb.rpc('staff_hub_numbers',{p_month:d.toISOString().slice(0,7)+'-01'});}catch(e){r={error:e};}
  // A failed read is kept as failed with Try again, not as a month of empty figures (bug hunt 2026-12-09, app67-1).
  S._acNumBusy=false;S._acNum=r&&!r.error&&r.data&&typeof r.data==='object'?{m,d:r.data}:{m,err:true};if(S.view==='staff'&&_pplOn('activities'))renderCommunity();
}
// ── squads
function _acSquadsHtml(){
  const can=_editOk('community'); // app72-6
  return S._ac.squads.map(q=>{const n=S._ac.sqm.filter(m=>m.squad_id===q.id).length;
    return`<div class="am-tag-row" data-squad="${esc(q.id)}"><strong>${esc(q.name)}</strong><span class="am-meta">${esc(_tnk('acMembersN',n).replace('{0}',n).replace('{1}',q.code))}</span>${can?`<div class="cmy-am-tacts">${_acSureBtn('sq'+q.id,t('deleteBtn'),'_acSquadDel',q.id)}</div>`:''}</div>`;}).join('')||_emptyState(t('acNone'));
}
async function _acSquadDel(id){
  if(!_acArm('sq'+id))return;
  const r=await sb.from('squads').delete().eq('id',id);if(_writeErr(r,'delete squad'))return;
  S._ac.squads=S._ac.squads.filter(x=>x.id!==id);S._ac.sqm=S._ac.sqm.filter(x=>x.squad_id!==id);renderCommunity();
}
// ── photos
function _acPhotosHtml(){
  const can=_editOk('community'); // app72-6
  const card=p=>`<div class="tg-row ac-photo" data-photo="${esc(p.id)}"><img class="ac-img" data-acph="${esc(p.id)}"${p.status==='pending'?' data-acnow':''} alt="${esc(p.caption||'')}">
      <span class="tg-who"><strong>${esc(_acName(p.customer_id))}</strong><small>${esc(p.caption||'')}</small>${p.reported_at?`<small class="ac-rep">${t('acReported')}</small>`:''}</span>
      ${can&&p.status==='pending'?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on('_acPhotoOk',p.id)}">${t('acApprove')}</button>`:''}
      ${can?_acSureBtn('ph'+p.id,t('acReject'),'_acPhotoNo',p.id):''}</div>`;
  const wait=S._ac.photos.filter(p=>p.status==='pending'),live=S._ac.photos.filter(p=>p.status==='approved');
  setTimeout(_acImgs,0);
  return`<div class="tg-sub">${t('acWaiting')} (${wait.length})</div>${wait.map(card).join('')||_emptyState(t('acNone'))}<div class="tg-sub">${t('acOnWall')} (${live.length})</div>${live.map(card).join('')||_emptyState(t('acNone'))}`;
}
