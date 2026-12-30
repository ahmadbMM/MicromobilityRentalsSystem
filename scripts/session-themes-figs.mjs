// The drawings of the owner's second round of session themes (the session themes page of 2026-12-30; Saturday's of its own page the same evening, "Good talk"), one a kind, each in a
// 200 x 84 box that ends on its lower edge. session-themes-art.mjs sets them at the end of a band and paints the kind's own
// two colours behind them, so a drawing holds no ground of its own past a strip along its foot, and no word.
const n=x=>Math.round(x*10)/10;
const c=(x,y,r,f,o=1)=>`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}" opacity="${o}"/>`;
const ring=(x,y,r,s,w,o=1)=>`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${s}" stroke-width="${w}" opacity="${o}"/>`;
const p=(d,f,o=1)=>`<path d="${d}" fill="${f}" opacity="${o}"/>`;
const l=(d,s,w,o=1)=>`<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
const r=(x,y,w,h,f,q=0,o=1)=>`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${q}" fill="${f}" opacity="${o}"/>`;
const g=(t,s)=>`<g transform="${t}">${s}</g>`;
const at=(x,y,s,q)=>g(`translate(${x} ${y}) scale(${s})`,q);
const gnd=(y,f)=>r(-1000,y,1400,100,f);
const rep=(k,f)=>Array.from({length:k},(_,i)=>f(i)).join('');
const bike=(x,y,s,a,w=3)=>at(x,y,s,ring(-20,0,14,a,w)+ring(20,0,14,a,w)+l('M-20 0L-9-21H11L20 0M-9-21L0 0L11-21M0 0H-20M-13-26H-5M11-21L9-28H17',a,w));
const biker=(x,y,s,a,b)=>at(x,y,s,ring(-20,0,14,a,3)+ring(20,0,14,a,3)+l('M-20 0L-9-21H11L20 0M-9-21L0 0L11-21M11-21L10-26',a,3)+l('M-10-27L4-44L13-26M-9-26L5-15L0 1',b,6.5)+c(11,-52,6.5,b)+p('M3-54a8 8 0 0 1 16 0Z',a));
const runner=(x,y,s,a)=>at(x,y,s,c(6,-52,6,a)+l('M2-42L-3-22L8-10L4 4M-3-22L-12-10L-23-13M1-40L-10-34L-13-25M2-40L12-32L20-36',a,6));
const star=(x,y,R,f)=>p('M'+rep(10,i=>{const a=-Math.PI/2+i*Math.PI/5,q=i%2?R*.42:R;return (i?'L':'')+n(x+Math.cos(a)*q)+' '+n(y+Math.sin(a)*q)})+'Z',f);
export const FIGS = {
  fount:()=>`<path d="M0 62V56H14V50H24V57H40V46H48V56H66V52H80V60H96V54H108V62ZM166 62V52H176V45H184V55H200V62Z" fill="#527896"/><rect x="-400" y="62" width="1000" height="40" fill="#1d3850"/><path d="M134 62C133 36 134 16 137 3C141-1 147 3 153 14C163 32 168 48 170 62Z" fill="#fff" opacity=".22"/><path d="M135 62C134 36 135 16 138 4C143 8 149 26 153 62Z" fill="#fff" opacity=".45"/><path d="M135.500 62C135 38 136 18 138 5C141 20 142 40 142 62Z" fill="#fff"/><ellipse cx="148" cy="62" rx="30" ry="4" fill="#ffe2a3"/><path d="M128 68H168M134 73H160M124 78H150M156 79H172" stroke="#ffe2a3" stroke-width="1.8" stroke-linecap="round" opacity=".75"/>`,
  satChat:()=>p('M82 6H146Q156 6 156 16V44Q156 54 146 54H104L90 66V54H82Q72 54 72 44V16Q72 6 82 6Z','#fff')+bike(114,38,.72,'#077a4b',3.8)+p('M158 34H190Q198 34 198 42V62Q198 70 190 70H184V80L172 70H158Q150 70 150 62V42Q150 34 158 34Z','#ffd166')+p('M164 45H181V54a7 7 0 0 1-7 7H171a7 7 0 0 1-7-7Z','#0b3d2c')+l('M181 48h3a3.5 3.5 0 0 1 0 7h-3','#0b3d2c',2.5),
  friDawn:()=>c(138,64,34,'#ffc48a')+rep(4,i=>r(100,50+i*8,80,2+i*.9,'#9a3412'))+gnd(70,'#6d230a')+biker(138,58,.86,'#2b0d03','#2b0d03'),
  prepRings:()=>[[98,'#38bdf8'],[136,'#fbbf24'],[174,'#fb7185']].map(([x,f])=>ring(x,42,25,f,8)).join('')+l('M88 43q5-5 10 0t10 0','#fff',3)+bike(136,48,.42,'#fff',4)+runner(173,57,.52,'#fff'),
  yogaStone:()=>gnd(74,'#cdb3d9')+[[142,66,38,11,'#7e3f98'],[138,48,29,9.500,'#a56cc1'],[143,32,21,8,'#5d2c74'],[140,18,13,6.500,'#c08ad6']].map(([x,y,a,b,f])=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"/>`).join('')+[58,72,88].map(w=>l(`M${142-w/2} ${74+(w-58)/6}H${142+w/2}`,'#fff',1.500,.5)).join(''),
  bloodBag:()=>l('M142 8V-6q0-8 8-8t6 8','#9f1239',3.500)+r(112,8,60,62,'#fff',10)+p('M112 32q15-7 30 0t30 0V60a10 10 0 0 1-10 10H122a10 10 0 0 1-10-10Z','#be123c')+`<rect x="112" y="8" width="60" height="62" rx="10" fill="none" stroke="#9f1239" stroke-width="3"/>`+l('M142 70V90','#be123c',4)+p('M142 58C131 50 129 44 134 40q5-3 8 3q3-6 8-3c5 4 3 10-8 18Z','#fff'),
  evHorn:()=>g('rotate(-12 130 44)',p('M92 34H112L158 10V78L112 54H92Z','#7c3aed')+r(84,32,12,24,'#4c1d95',4)+p('M100 55H114L118 76H106Z','#4c1d95'))+l('M176 22L192 12M180 38H200M176 54L192 62','#f59e0b',5),
  trCones:()=>gnd(74,'#27272a')+l('M44 78C70 60 86 92 108 74S146 60 170 76S196 74 214 62','#fff',2.500)+[[78,.8],[124,1],[176,1.250]].map(([x,s])=>at(x,74,s,p('M-10 0L-3-30H3L10 0Z','#f97316')+p('M-6.700-14L-5-22H5L6.700-14Z','#fff')+r(-14,-2,28,4,'#c2570c',1))).join(''),
  tySteps:()=>rep(4,i=>r(66+i*35,64-i*14,33,60,['#0f8a4a','#2fae68','#7fd3a1','#fff'][i],3))+star(188,10,10,'#ffd34d')+runner(118,34,.52,'#fff'),
  kFlags:()=>gnd(72,'#e8cf9b')+[['#1565b4',78],['#16a34a',116],['#f59e0b',154]].map(([f,x],i)=>l(`M${x} 78V2`,'#0b2f57',2.500)+p(`M${x+1} 2C${x+26} 4 ${x+27} 30 ${x+21} 56L${x+1} 60Z`,f)).join('')+l('M84 24q5-5 9 0t8 0','#fff',2.600)+bike(127,34,.27,'#fff',7)+runner(165,40,.42,'#fff'),
  busSign:()=>l('M78 90V8M194 90V8M78 14H194','#8fb0d0',5)+r(88,8,96,42,'#0a7a4a',5)+`<rect x="91" y="11" width="90" height="36" rx="3" fill="none" stroke="#fff" stroke-width="1.500"/>`+l('M106 40V20M99 27L106 19L113 27','#fff',4)+bike(150,35,.52,'#fff',4)+p('M110 90L128 58H146L170 90Z','#0b2f57')+l('M137 62V66M138 74V82','#fff',2.500),
  dScarf:()=>p('M96 14Q142-2 188 14V36Q142 20 96 36Z','#a22b63')+g('rotate(6 122 50)',r(108,24,26,54,'#c24a80')+rep(3,i=>r(108,34+i*13,26,5,'#ffd0e4'))+rep(5,i=>l(`M${111+i*5.500} 78V86`,'#c24a80',3)))+rep(5,i=>r(140+i*9,17+i*1.300,4,20,'#ffd0e4')),
  ahBar:()=>gnd(76,'#1a0406')+l('M44 44H214','#d4d4d4',5)+[[70,1],[186,-1]].map(([x,d])=>r(x-5,14,10,60,'#e3262f',3)+r(x-5+d*12,22,9,44,'#ff8a8f',3)+r(x-5+d*23,30,7,28,'#fff',2)).join(''),
  buPosts:()=>gnd(74,'#8f1a0c')+rep(10,i=>r(60+i*14.500,66-i*6,10,24+i*6,i===9?'#fff':'#ffb81c',2,.45+i*.055)),
};
