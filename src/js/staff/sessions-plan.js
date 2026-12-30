// ── Planning ahead: the usual sessions a week still misses ──
// Each day ahead in the week calendar shows, dashed, the session of last week (the nearest of the four weeks before) that it
// does not have yet. One tap makes it from that one, as Copy does: closed, a Draft, with the clash check and one Undo.
// Weekly kinds count from one week; anything else only when it was held in two of the four weeks before.
const SPL_WEEKLY=['jcc','community','petromin','swim','workshop','snd96','yoga','wed','fri'];
function _splPlain(){return !S.sessQ&&['sessStatusFilter','sessLocFilter','sessFill','sessDow','sessGen','sessFlag'].every(k=>!S[k]||S[k]==='all');}
function _splDays(){const m=new Map();allSessions().forEach(s=>{if(!s)return;const d=_ssDay(s);if(!m.has(d))m.set(d,[]);m.get(d).push(s);});return m;}
function _splMissing(iso,days){
  const today=todayStr();if(iso<today)return[];
  // a session taken off that day by hand still counts: staff have decided on it
  const have=days.get(iso)||[],kinds=new Map();
  for(let w=1;w<=4;w++){const d=_ssPlus(iso,-7*w);(days.get(d)||[]).forEach(s=>{
    if(s.status==='deleted'||(d<today&&_n6sDraft(s)))return; // a draft nobody opened was never held
    const k=_nsKindOf(s);if(!kinds.has(k))kinds.set(k,new Map());const x=kinds.get(k);if(!x.has(w))x.set(w,[]);x.get(w).push(s);});}
  const out=[];
  kinds.forEach((weeks,k)=>{
    if(weeks.size<2&&!(SPL_WEEKLY.includes(k)&&weeks.has(1)))return;
    const w=Math.min(...weeks.keys()),src=weeks.get(w),on=have.filter(s=>_nsKindOf(s)===k),miss=src.length-on.length;if(miss<=0)return;
    const at=new Set(on.map(_sessStart));
    src.filter(s=>!at.has(_sessStart(s))).slice(0,miss).forEach(s=>out.push({s,w}));
  });
  return out.sort((a,b)=>_sessStart(a.s).localeCompare(_sessStart(b.s)));
}
function _splGhosts(iso,days){
  if(!days)return'';
  return _splMissing(iso,days).filter(({s})=>!S.sessKind||S.sessKind==='all'||_rideKind(s)===S.sessKind).map(({s,w})=>{
    const as=w===1?t('splLastWeek'):t('splAsOn').replace('{0}',shortDate(_ssDay(s))),nm=_sessShortG(s),tm=fmt12h(_sessStart(s));
    return`<button type="button" class="cal-sess spl-ghost ev-${_evOf(s)}" data-on-click="${_on('_splMake',s.id,w*7)}" aria-label="${esc(t('splMakeLbl').replace('{0}',nm).replace('{1}',dayLabel(s.day)+' '+shortDate(iso)+' '+tm))}">${_sessMk(s,12)}<span class="spl-g-t">${esc(`${nm}, ${_dayShort(new Date(iso+'T12:00:00Z').getUTCDay())} ${tm}, ${as}`)}</span><span class="spl-g-add" aria-hidden="true">+</span></button>`;
  }).join('');
}
function _splMake(id,days){if(!_editOk('sessions'))return;return _busyRun('n6s-copy',()=>_n6sCopyDo(days,[id]));}
