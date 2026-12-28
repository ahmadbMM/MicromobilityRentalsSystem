// Builds the session themes' CSS (the owner's picks, 2026-12-10): tokens, drawings (360 x 72 bands) and motifs.
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(process.argv[2], 'utf8');
const TRACK = src.match(/const JCC_TRACK='([^']+)'/)[1];
const f = (n) => Math.round(n * 10) / 10;
function rng(s){let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h|=0;h=h+0x6D2B79F5|0;let t=Math.imul(h^h>>>15,1|h);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const lum = (hex) => { const c=[0,2,4].map(i=>parseInt(hex.slice(1+i,3+i),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4); return .2126*c[0]+.7152*c[1]+.0722*c[2]; };
const cr = (a,b) => { const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p); return (x+.05)/(y+.05); };
const darken = (hex, bg) => { let [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)); let h=hex; while(cr(h,bg)<4.6){ r=Math.floor(r*.96);g=Math.floor(g*.96);b=Math.floor(b*.96); h='#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase(); } return h; };
const bg = (a,b) => b ? `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient></defs><rect width='360' height='72' fill='url(#g)'/>` : `<rect width='360' height='72' fill='${a}'/>`;
const ART = {
  fri(){ const r=rng('fri'); const grp=[[4,.92,7],[2.2,.6,10],[1.2,.34,12]].map(([w,o,n])=>{let d='';for(let i=0;i<n;i++)d+=`M${f(20+r()*330)} ${f(4+r()*64)}h${f(30+r()*120)}`;return `<path d='${d}' stroke-width='${w}' opacity='${o}'/>`}).join('');
    return bg('#C2410C','#9A3412')+`<g transform='skewX(-22) translate(14 0)' fill='none' stroke='#fff' stroke-linecap='round'>${grp}</g>`; },
  sat(){ const c=(dy)=>`M-10 ${40+dy}C40 ${14+dy} 90 ${62+dy} 150 ${38+dy}S250 ${14+dy} 300 ${36+dy}S350 ${52+dy} 380 ${30+dy}`;
    return bg('#077A4B','#055C39')+`<g fill='none' stroke-linecap='round'><path d='${c(0)}' stroke='#fff' stroke-opacity='.16' stroke-width='22'/><path d='${c(-5)}' stroke='#fff' stroke-width='5.5' stroke-dasharray='0 11'/><path d='${c(4)}' stroke='#A7F3C5' stroke-width='4.6' stroke-dasharray='0 13' stroke-dashoffset='5'/><path d='${c(0)}' stroke='#fff' stroke-width='3.6' stroke-dasharray='0 17' stroke-dashoffset='9' stroke-opacity='.8'/></g>`; },
  wed(){ const r=rng('wed'); let d='M0 72',x=0,win='';while(x<360){const w=14+r()*20,h=16+r()*40;d+=`V${f(72-h)}h${f(w)}V72`;for(let wx=x+4;wx<x+w-3;wx+=6)if(r()<.75)win+=`M${f(wx)} ${f(72-h+5)}V70`;x+=w+2;d+=`h2`}
    return bg('#0B1F3F','#1F5FA8')+`<path d='${d}Z' fill='#08162D'/><path d='${win}' stroke='#FFD166' stroke-width='2.4' stroke-dasharray='3 ${5}' stroke-opacity='.85'/>`; },
  pool(){ let s='';for(const y of[12,36,60])s+=`<path d='M-4 ${y}H364' stroke='#fff' stroke-dasharray='0 9'/><path d='M-4 ${y}H364' stroke='#FF6B6B' stroke-dasharray='0 9 0 9 0 9 0 45'/>`;
    return bg('#22B8CF','#0D7D8F')+`<g fill='none' stroke-width='6.4' stroke-linecap='round'>${s}</g>`; },
  prep(){ let s='';[.08,.17,.34,1].forEach((o,i)=>{s+=`<text x='${303+i*17}' y='66' text-anchor='end' font-family='Arial Narrow,Helvetica Neue,Arial,sans-serif' font-weight='900' font-style='italic' font-size='74' fill='#5EEAD4' opacity='${o}'>T100</text>`});
    return bg('#134E4A','#115E59')+s; },
  yoga(){ const l=(cx,sc,o)=>{let s='';for(let i=0;i<12;i++)s+=`<ellipse cx='0' cy='-17' rx='7' ry='17' transform='rotate(${i*30})'/>`;return `<g transform='translate(${cx} 36) scale(${sc})' fill='#7E3F98' fill-opacity='.13' stroke='#7E3F98' stroke-width='1' opacity='${o}'>${s}<circle r='4' fill='#C084FC' fill-opacity='1' stroke='none'/></g>`};
    return bg('#F5ECF7','#E6D3EC')+l(292,1,1)+l(206,.62,.5)+l(146,.4,.3); },
  farm(){ const r=rng('farm'); let st='';for(let i=0;i<26;i++)st+=`<circle cx='${f(r()*360)}' cy='${f(r()*60)}' r='${f(.4+r()*.8)}'/>`;
    const sw=(y,sag,off)=>{let d=`M${-20+off} ${y}`;for(let x=-20+off;x<380;x+=100)d+=`q50 ${sag} 100 0`;return d};
    let s='';for(const[y,sag,off,dash]of[[6,26,0,21],[26,30,-50,23]]){const d=sw(y,sag,off);s+=`<path d='${d}' stroke='#7A5636' stroke-width='1.2'/><path d='${d}' stroke='#FFD27A' stroke-opacity='.2' stroke-width='15' stroke-dasharray='0 ${dash}' transform='translate(0 4)'/><path d='${d}' stroke='#FFD27A' stroke-width='5.4' stroke-dasharray='0 ${dash}' transform='translate(0 4)'/>`}
    return bg('#1C1410','#3B2414')+`<g fill='#FFD27A' opacity='.5'>${st}</g><g fill='none' stroke-linecap='round'>${s}</g>`; },
  paint(){ const r=rng('paint2'),cs=['#C7362B','#F59E0B','#2563EB','#16A34A','#DB2777']; let s='';for(let i=0;i<10;i++){const x=60+i*31+r()*14,y=12+r()*48,R=5+r()*9;let g=`<circle cx='${f(x)}' cy='${f(y)}' r='${f(R)}'/>`;for(let j=0;j<5;j++){const a=r()*6.28,d=R+2+r()*R*1.2;g+=`<circle cx='${f(x+Math.cos(a)*d)}' cy='${f(y+Math.sin(a)*d)}' r='${f(.7+r()*R*.26)}'/>`}s+=`<g fill='${cs[i%5]}'>${g}</g>`}
    return bg('#FFFFFF')+s; },
  blood(){ const d='M-10 54C60 70 96 8 160 22S236 66 296 40S340 14 376 26'; return bg('#FFFFFF','#FFF1F2')+`<g fill='none' stroke-linecap='round'><path d='${d}' stroke='#FDA4AF' stroke-opacity='.7' stroke-width='22'/><path d='${d}' stroke='#BE123C' stroke-width='10'/></g>`; },
  bus(){ const d='M40 54C90 54 104 22 150 24S214 52 250 36S300 16 324 16'; let grid='';for(let x=20;x<360;x+=40)grid+=`M${x} 0V72`;
    return bg('#EEF5FC','#DBEAFE')+`<path d='${grid}M0 24H360M0 50H360' stroke='#1565B4' stroke-opacity='.1'/><path d='${d}' fill='none' stroke='#1565B4' stroke-width='3' stroke-dasharray='0 7' stroke-linecap='round'/><circle cx='40' cy='54' r='5.5' fill='#1565B4'/><circle cx='324' cy='16' r='7' fill='#F59E0B'/><circle cx='324' cy='16' r='2.6' fill='#EEF5FC'/>`; },
  pm(){ return bg('#111111','#1C1C1C')+`<path d='M-10 44C90 44 190 34 370 6' fill='none' stroke='#C8372D' stroke-opacity='.65' stroke-width='1.8' stroke-dasharray='9 7'/><g transform='skewX(-24)'><path d='M0 64H420' stroke='#fff' stroke-width='16'/><path d='M0 64H420' stroke='#C8372D' stroke-width='16' stroke-dasharray='16 16'/></g>`; },
  snd(){ const cs=['#FFFFFF','#86EFAC','#FDE68A']; let s='';[[60,30,17],[150,40,26],[232,24,18],[300,42,24],[344,14,11]].forEach(([cx,cy,R],k)=>{let d='';for(let i=0;i<12;i++){const a=i*Math.PI/6+k;d+=`M${f(cx+Math.cos(a)*R*.38)} ${f(cy+Math.sin(a)*R*.38)}L${f(cx+Math.cos(a)*R)} ${f(cy+Math.sin(a)*R)}`}s+=`<path d='${d}' stroke='${cs[k%3]}'/>`});
    return bg('#03301C','#064E2E')+`<g fill='none' stroke-width='1.6' stroke-linecap='round'>${s}</g>`; },
  run(){ let d='';for(let k=0;k<6;k++)d+=`M-40 ${4+k*13}H460`;let t='';for(let k=0;k<5;k++)t+=`M${250+k*14} ${6+k*13}v9`;
    return bg('#C2416E','#A8325B')+`<g transform='skewX(-18)' fill='none' stroke='#fff'><path d='${d}' stroke-width='1.8' stroke-opacity='.9'/><path d='${t}' stroke-width='4'/></g>`; },
  vl(){ const r=rng('vl'); let t='';for(let i=0;i<7;i++)t+=`M${f(30+r()*120)} ${f(6+r()*60)}h${f(30+r()*60)}`;
    return `<defs><pattern id='c' width='20' height='20' patternUnits='userSpaceOnUse'><path d='M0 0h10v10H0zM10 10h10v10H10z' fill='#fff'/></pattern><linearGradient id='m' x1='0' x2='1'><stop offset='.25' stop-color='#0D0D0D'/><stop offset='.8' stop-color='#0D0D0D' stop-opacity='0'/></linearGradient></defs><rect width='360' height='72' fill='#0D0D0D'/><g transform='skewX(-24)'><rect x='120' y='-4' width='300' height='80' fill='url(#c)'/><rect x='100' y='-4' width='320' height='80' fill='url(#m)'/><path d='${t}' stroke='#5B3FD6' stroke-width='2.6' stroke-linecap='round' transform='translate(30 0)'/></g>`; },
  defe(){ return `<defs><pattern id='k' width='14' height='13' patternUnits='userSpaceOnUse'><path d='M1.5 2l5.5 8 5.5-8' fill='none' stroke='#A22B63' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/></pattern></defs><rect width='360' height='72' fill='#FBEAF2'/><rect width='360' height='72' fill='url(#k)' opacity='.3'/><rect y='13' width='360' height='13' fill='url(#k)'/><rect y='52' width='360' height='13' fill='url(#k)'/>`; },
  ktri(){ let s='',x=196;for(const c of['#1565B4','#16A34A','#F59E0B']){s+=`<path d='M${x+33} 0h28L${x+28} 72H${x}z' fill='${c}'/>`;x+=36}return bg('#F8FAFC','#EEF2F7')+s; },
  jcc(){ return bg('#0B1B3F','#13295C')+`<g transform='translate(52 68) rotate(-90) scale(1.62)' fill='none' stroke-linejoin='round'><path d='${TRACK}' stroke='#60A5FA' stroke-opacity='.35' stroke-width='5'/><path d='${TRACK}' stroke='#fff' stroke-width='1.5'/><circle cx='12.9' cy='71.4' r='2.4' fill='#FACC15'/></g>`; },
  // The Riyadh Marathon Build Up Race in Jeddah (2026-12-24): the runners going by, blurred. The heat of the race's poster under
  // them is a gradient of its own (HEAT) and the course over them never turns round for Arabic (COURSE), so neither is in here.
  rmb(){ const r=rng('rm10k'); let a='',b='';
    for(let i=0;i<9;i++)a+=`M${f(96+r()*150)} ${f(5+r()*62)}h${f(26+r()*84)}`;
    for(let i=0;i<7;i++)b+=`M${f(60+r()*200)} ${f(5+r()*62)}h${f(18+r()*60)}`;
    return `<g fill='none' stroke-linecap='round'><path d='${a}' stroke='#33312F' stroke-opacity='.22' stroke-width='5'/><path d='${b}' stroke='#fff' stroke-opacity='.28' stroke-width='1.6'/></g>`; },
  // The AlUla Trail Race Trip (2026-12-28, the user's pick B, "Sandstone"): the sandstone layers of AlUla under a pale sun and
  // Elephant Rock, where the 23 km race starts.
  alu(){ return bg('#F3DDBC','#E9C79C')+`<circle cx='206' cy='20' r='11' fill='#FBEBCB'/><path d='M0 50L46 44 92 49 150 40 214 46 270 38 360 44V72H0Z' fill='#D49A63'/><g transform='translate(196 3) scale(.5)'><path d='M92 122L96 70C100 46 126 34 156 34L214 36C240 38 252 54 254 74L256 122H232L230 92C228 78 214 72 204 80 196 88 196 104 196 122H176C176 100 170 84 156 84 140 84 134 100 132 122Z' fill='#8A4A22'/></g><path d='M0 64L360 58V72H0Z' fill='#B9713F'/>`; },
  race(){ const w=(y,a,ph)=>{let d=`M0 ${y}`;for(let x=0;x<360;x+=60)d+=`q15 ${-a} 30 0t30 0`;return d};
    return bg('#02162D','#05274F')+`<g fill='none' stroke='#00FFCA'><path d='${w(22,5)}' stroke-opacity='.3'/><path d='${w(34,7)}' stroke-opacity='.5'/><path d='${w(46,9)}' stroke-opacity='.75' stroke-width='1.4'/><path d='${w(58,11)}' stroke='#00FFFF' stroke-width='1.8'/></g><path d='M296 0h40l-30 72h-40z' fill='#00FFCA' opacity='.9'/>`; },
};
const uri = (svg) => `url("data:image/svg+xml,${svg.replace(/%/g,'%25').replace(/#/g,'%23').replace(/</g,'%3C').replace(/>/g,'%3E').replace(/"/g,"'")}")`;
const enc = (svg) => uri(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 72' preserveAspectRatio='xMaxYMid slice'>`+svg+'</svg>')+' center/cover no-repeat';
// The Build Up Race's course (the user, 2026-12-25: "put the exact route of the race instead of a random route"): the middle of
// the line on the organisers' own map ("Know your route!", instagram.com/saudi_sfa/p/DhTJFJcCmH_, 23 Dec 2026), read off the
// 3240 x 4050 picture, in steps of four of its pixels (7.4 m), north up. Laid over OpenStreetMap it keeps to Prince Faisal Bin
// Fahd Street and Prince Khaled Al-Faisal Road within about 2 m and measures 10.3 km. From the start: down the street, round
// by the mall, the link to the promenade and its southern end, up the water side, its northern end, down the inner road to the
// link again, and home by the street to the finish, a few steps north of the start. White on a dark edge, as the map draws it.
// --rt-rmb lies along a band (north to the left), --rt-rmb-n stands north up; both show the whole course, never cut.
const COURSE = { d: 'M76 138l-2 54 1 14 26 101 8 41-9 1 4-12-26 5 0 6 10 44 1 11-11-12-27-21-10-10-9-16-6-18-2-11-1-9 2-9 8-18 0-4-4-11-8-6-1-5 0-12 2-5 1-7 1-3 4-3 0-2 0-10-3-11-2-5-8-11-2-5-2-13 0-16-1-6-5-8-4-14-1-15 3-14 2-1 8 0 2-3 2-13 3-7 4-11 0-6-1-9-9-18-1-5 1-6 4-5 5-5 6-3 2 0 1-1 2 19 2 48-1 12-4 29 1 30-4 20 1 4 3 6 1 4 0 14 7 37 12 29 5 17 12 23 2 11 1 15 4 20 2 4', w: 109, h: 403, start: [76, 138], finish: [78, 129] };
const course = (up) => { const {d,w,h,start:[sx,sy],finish:[fx,fy]}=COURSE,p=9;
  const g=`<path d='${d}' stroke='#33312F' stroke-opacity='.6' stroke-width='11'/><path d='${d}' stroke='#fff' stroke-width='5.6'/><circle cx='${fx}' cy='${fy}' r='6' fill='#fff' stroke='#33312F' stroke-opacity='.6' stroke-width='2.4'/><circle cx='${sx}' cy='${sy}' r='5.6' fill='#33312F' stroke='#fff' stroke-width='3'/>`;
  return uri(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${-p} ${-p} ${(up?w:h)+2*p} ${(up?h:w)+2*p}'><g${up?'':` transform='translate(0 ${w})rotate(-90)'`} fill='none' stroke-linecap='round' stroke-linejoin='round'>${g}</g></svg>`); };
const HEAT = (deg) => `linear-gradient(${deg}deg,#B3200F,#FF5E00 52%,#FFB81C)`;
const dots=(c,r,w,base)=>`radial-gradient(circle,${c} 0 ${r}px,transparent ${r+.5}px) 0 0/${w}px 7px,${base}`;
// token name, ev class, accent, tint, motif
const K = [
  ['fri','fri','#C2410C','#FCEBE3','repeating-linear-gradient(110deg,#C2410C 0 14px,#F2B79C 14px 18px)'],
  ['sat','saturday',null,null,dots('#fff',2,10,'#077A4B')],
  ['wed','wed','#1F5FA8','#E6EEF8',dots('#FFD166',1.2,9,'linear-gradient(to right,#0B1F3F,#1F5FA8)')],
  ['pool','swim',null,null,dots('#fff',2.4,9,'#17A5BD')],
  ['prep','workshop','#0F766E','#E1F3F1','linear-gradient(to right,#134E4A,#0F766E 60%,#5EEAD4)'],
  ['yoga','yoga','#7E3F98','#F5ECF7','linear-gradient(to right,#E6D3EC,#7E3F98)'],
  ['farm','farm','#8A3F27','#F6E9E4',dots('#FFD27A',1.8,16,'#2A1A10')],
  ['paint','paint','#C7362B','#FBE9E7','linear-gradient(to right,#C7362B 0 20%,#F59E0B 20% 40%,#2563EB 40% 60%,#16A34A 60% 80%,#DB2777 80%)'],
  ['blood','blood','#BE123C','#FDE8EC','linear-gradient(to right,#FDA4AF,#BE123C)'],
  ['bus','ktbus','#1565B4','#E6F0FB',dots('#1565B4',1.4,8,'#E6F0FB')],
  ['pm','petromin',null,null,'repeating-linear-gradient(110deg,#C8372D 0 10px,#fff 10px 20px)'],
  ['snd','snd96','#00894A','#E3F4EB',dots('#FDE68A',1.2,11,'#064E2E')],
  ['run','runher','#C2416E','#FBE9F0','repeating-linear-gradient(to bottom,#C2416E 0 2.5px,#fff 2.5px 3.5px)'],
  ['vl','vlap','#0D0D0D','#EEEEEE','conic-gradient(#0D0D0D 25%,#fff 0 50%,#0D0D0D 0 75%,#fff 0) 0 0/7px 7px'],
  ['defe','defe5k','#A22B63','#FBEAF2','repeating-linear-gradient(45deg,#A22B63 0 2px,#FBEAF2 2px 6px)'],
  ['ktri','ktri','#1565B4','#E6F0FB','linear-gradient(to right,#1565B4 0 33.4%,#16A34A 33.4% 66.7%,#F59E0B 66.7%)'],
  ['jcc','jcc','#1E3A8A','#E8ECF7','linear-gradient(to right,#0B1B3F,#1E3A8A)'],
  ['race','t100r','#02162D','#E6FFFA','linear-gradient(to right,#02162D 0 70%,#00FFCA 70%)'],
  ['rmb','rm10k','#C54800','#FFF1D6','linear-gradient(to right,#B3200F,#FF5E00 55%,#FFB81C)'],
  ['alu','alula','#8A4A22','#F7E9D8','linear-gradient(to right,#E9C79C,#B9713F 60%,#8A4A22)'],
];
// the band on a card: the colour its name's veil fades from, the ink of the name on it, and how the name is set (it = leaning forward; the rider app sets no capitals, so up says nothing yet)
const ON = {'fri': ['#C2410C', '#FFFFFF', 'it'], 'sat': ['#077A4B', '#FFFFFF', ''], 'wed': ['#0B1F3F', '#FFFFFF', 'up'], 'pool': ['#0D7D8F', '#FFFFFF', 'up'], 'prep': ['#134E4A', '#FFFFFF', 'up'], 'yoga': ['#F5ECF7', '#40204F', ''], 'farm': ['#1C1410', '#FFFFFF', ''], 'paint': ['#FFFFFF', '#1F1F1F', 'up'], 'blood': ['#FFFFFF', '#4C0519', ''], 'bus': ['#EEF5FC', '#0B2F57', ''], 'pm': ['#111111', '#FFFFFF', 'up'], 'snd': ['#03301C', '#FFFFFF', 'up'], 'run': ['#C2416E', '#FFFFFF', 'up'], 'vl': ['#0D0D0D', '#FFFFFF', 'it'], 'defe': ['#FBEAF2', '#4A1230', ''], 'ktri': ['#F8FAFC', '#0B2F57', 'up'], 'jcc': ['#0B1B3F', '#FFFFFF', 'up'], 'race': ['#02162D', '#FFFFFF', 'up'], 'alu': ['#E9C79C', '#3A2416', ''], 'rmb': ['#B3200F', '#FFFFFF', '']};
let tok='',arts='',maps='',sizes=[];
for(const [n,cls,k,tint,motif] of K){
  if(k){const kk=darken(k,'#FFFFFF'),ink=darken(kk,tint);tok+=`  --k-${n}:${kk}; --k-${n}-tint:${tint}; --k-${n}-ink:${ink};\n`}
  const a=enc(ART[n]());sizes.push(n+':'+a.length);
  arts+=`  --art2-${n}:${a};\n  --motif2-${n}:${motif};\n`;
  if(n==='rmb')arts+=`  --rt-rmb:${course(false)};\n  --rt-rmb-n:${course(true)};\n`;
  const [kb,ko,st]=ON[n];
  maps+=`body:not(.view-staff) .ev-${cls}{--k:var(--k-${n});--k-tint:var(--k-${n}-tint);--k-ink:var(--k-${n}-ink);--k-art:var(--art2-${n})${n==='rmb'?',var(--bu-heat)':''};--k-motif:var(--motif2-${n});--kb:${kb};--ko:${ko};${st==='it'?'--k-lean:-9deg;':''}}\n`;
  if(n==='rmb')for(const [at,side,deg] of [['','right',90],['html[dir="rtl"] ','left',270]])maps+=`${at}body:not(.view-staff) .ev-rm10k{--bu-side:${side};--bu-turn:${deg}deg;--bu-heat:${HEAT(deg)};}\n`;
}
writeFileSync('tok.css',tok);writeFileSync('arts.css',arts);writeFileSync('maps.css',maps);
const prev=`<!DOCTYPE html><meta charset=utf8><style>body{font:13px sans-serif;background:#ddd;display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}:root{\n${tok}${arts}}div{background:#fff;border-radius:12px;overflow:hidden}i{display:block;height:72px}b{display:block;height:7px}</style>`+K.map(([n])=>`<div><i style="background:${n==='rmb'?`var(--rt-rmb) right 12px center/auto 62% no-repeat,var(--art2-rmb),${HEAT(90)}`:`var(--art2-${n})`}"></i><p style="margin:6px 10px;color:var(--k-${n},#000)">${n}</p><b style="background:var(--motif2-${n})"></b></div>`).join('');
if (process.argv[3]) writeFileSync(process.argv[3], prev);
console.log(sizes.join(' '),'total',arts.length);console.log(tok);
