'use strict';
// Lightweight raster vision: thick, continuous line bands, no remote dependencies.
(function(root){
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), round=v=>Math.round(v*10000)/10000;
function detectPass(rgba,w,h,soft=false){
 const limit=1400,ratio=Math.min(1,limit/Math.max(w,h)),W=Math.max(1,Math.round(w*ratio)),H=Math.max(1,Math.round(h*ratio));
 const mask=new Uint8Array(W*H),short=Math.min(W,H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(Math.min(h-1,Math.floor(y/ratio))*w+Math.min(w-1,Math.floor(x/ratio)))*4;const R=rgba[i],G=rgba[i+1],B=rgba[i+2];mask[y*W+x]=(rgba[i+3]>120&&.299*R+.587*G+.114*B<(soft?160:113))?1:0}
 const minRun=Math.max(22,Math.round(short*(soft?.035:.045))),minBand=Math.max(soft?2:3,Math.round(short*(soft?.003:.004))),maxBand=Math.max(12,short*.045),out=[];
 // Sweep in rotated coordinates. Long runs across consecutive scanlines form wall candidates.
 for(const degrees of (soft?[0,90,40,-40,45,-45,50,-50,30,-30,60,-60]:[0,90,45,-45,30,-30,60,-60])){
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a),corners=[[0,0],[W,0],[0,H],[W,H]].map(([x,y])=>[x*c+y*s,-x*s+y*c]),loX=Math.floor(Math.min(...corners.map(p=>p[0]))),hiX=Math.ceil(Math.max(...corners.map(p=>p[0]))),loY=Math.floor(Math.min(...corners.map(p=>p[1]))),hiY=Math.ceil(Math.max(...corners.map(p=>p[1])));
  let active=[];
  const finish=g=>{
   const thickness=g.last-g.first+1;if(thickness<minBand||thickness>maxBand)return;
   const med=arr=>{const q=arr.slice().sort((a,b)=>a-b);return q[Math.floor(q.length/2)]};
   const x1=med(g.starts),x2=med(g.ends),y=(g.first+g.last)/2,len=x2-x1;
   if(len<minRun||len/thickness<4)return;
   const un=(u,v)=>({u:round(clamp((u*c-v*s)/W)),v:round(clamp((u*s+v*c)/H))});
   const p=un(x1,y),q=un(x2,y);
   const consistency=1-(Math.max(...g.starts)-Math.min(...g.starts)+Math.max(...g.ends)-Math.min(...g.ends))/(2*Math.max(1,len));
   const score=clamp(.35+.23*Math.min(1,thickness/(minBand*1.8))+.24*Math.min(1,len/(short*.14))+.18*clamp(consistency));
   if(score<.64)return;
   out.push({from:p,to:q,t:round(thickness/short),score:round(score),len:len/short});
  };
  for(let y=loY;y<=hiY;y++){
   let runs=[],start=null;
   for(let x=loX;x<=hiX+1;x++){let ix=Math.round(x*c-y*s),iy=Math.round(x*s+y*c),black=x<=hiX&&ix>=0&&iy>=0&&ix<W&&iy<H&&mask[iy*W+ix];if(black&&start===null)start=x;if(!black&&start!==null){if(x-start>=minRun)runs.push([start,x-1]);start=null}}
   let next=[],used=new Set();
   for(const [a1,b1] of runs){let best=-1,score=0;for(let j=0;j<active.length;j++){if(used.has(j))continue;let g=active[j],overlap=Math.max(0,Math.min(b1,g.b)-Math.max(a1,g.a)),l=Math.min(b1-a1,g.b-g.a),delta=Math.abs(a1-g.a)+Math.abs(b1-g.b);if(overlap/l>.72&&delta<Math.max(minRun,(b1-a1)*.3)&&overlap>score){best=j;score=overlap}}
    if(best>=0){let g=active[best];used.add(best);g.last=y;g.a=a1;g.b=b1;g.starts.push(a1);g.ends.push(b1);next.push(g)}else next.push({first:y,last:y,a:a1,b:b1,starts:[a1],ends:[b1]});
   }for(let j=0;j<active.length;j++)if(!used.has(j))finish(active[j]);active=next;
  }active.forEach(finish);
 }
 const P=p=>[p.u*W/short,p.v*H/short],len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const dup=(a,b)=>{const p=P(a.from),q=P(a.to),r=P(b.from),s=P(b.to);let l=len(p,q),m=len(r,s);if(!l||!m)return false;const dx=(q[0]-p[0])/l,dy=(q[1]-p[1])/l,angle=Math.abs(dx*(s[1]-r[1])-dy*(s[0]-r[0]))/m;if(angle>.12)return false;const d1=Math.abs(dx*(r[1]-p[1])-dy*(r[0]-p[0])),d2=Math.abs(dx*(s[1]-p[1])-dy*(s[0]-p[0]));let x=(r[0]-p[0])*dx+(r[1]-p[1])*dy,y=(s[0]-p[0])*dx+(s[1]-p[1])*dy;return Math.max(d1,d2)<Math.max(.006,Math.min(a.t,b.t)*.85)&&Math.max(0,Math.min(l,Math.max(x,y))-Math.max(0,Math.min(x,y)))>.75*Math.min(l,m)};
 const selected=[];for(const c of out.sort((a,b)=>b.score*b.len-a.score*a.len)){if(!selected.some(p=>dup(p,c)))selected.push(c);if(selected.length===100)break}
 return selected.map((c,i)=>({id:i+1,from:c.from,to:c.to,t:c.t,score:c.score,tier:soft?'soft':'strong'}));
}
function detect(rgba,w,h){const first=detectPass(rgba,w,h);return first.length>=20?first:detectPass(rgba,w,h,true)}
function validCandidates(raw){
 const p=v=>v&&Number.isFinite(v.u)&&Number.isFinite(v.v)&&v.u>=0&&v.u<=1&&v.v>=0&&v.v<=1;
 const seen=new Set();return (Array.isArray(raw)?raw:[]).slice(0,100).filter(c=>c&&Number.isInteger(c.id)&&c.id>0&&c.id<=100&&!seen.has(c.id)&&p(c.from)&&p(c.to)&&Number.isFinite(c.t)&&c.t>=.001&&c.t<=.08&&Number.isFinite(c.score)&&c.score>=.6&&c.score<=1&&Math.hypot(c.from.u-c.to.u,c.from.v-c.to.v)>.01&&(seen.add(c.id),true)).map(c=>({id:c.id,from:c.from,to:c.to,t:c.t,score:c.score,tier:c.tier==='strong'?'strong':'soft'}));
}
function bounds(v){return v&&['left','top','right','bottom'].every(k=>Number.isFinite(v[k])&&v[k]>=0&&v[k]<=1)&&v.right-v.left>.04&&v.bottom-v.top>.04?{left:v.left,top:v.top,right:v.right,bottom:v.bottom}:null}
function fuse(scene,candidates,w,h,geometry){
 const b=bounds(scene.image_bounds);const stats={pixel_candidates:candidates.length,ai_walls:Array.isArray(scene.walls)?scene.walls.length:0,snapped:0,added:0};
 if(!b||!candidates.length)return {...scene,vision:stats,image_bounds:b};
 const map=p=>({u:(p.u-b.left)/(b.right-b.left),v:(p.v-b.top)/(b.bottom-b.top)}),world=p=>[p.u*w,p.v*h],dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),valid=p=>p&&Number.isFinite(p.u)&&Number.isFinite(p.v);
 const local=candidates.map(c=>({...c,from:map(c.from),to:map(c.to)})).filter(c=>[c.from,c.to].every(p=>p.u>=-.035&&p.u<=1.035&&p.v>=-.035&&p.v<=1.035));
 const outline=geometry.normalize({outline:scene.outline,walls:scene.walls}).outline;
 const walls=(Array.isArray(scene.walls)?scene.walls:[]).filter(x=>valid(x.from)&&valid(x.to)).map(x=>({...x}));
 const info=(a,b)=>{const p=world(a.from),q=world(a.to),r=world(b.from),s=world(b.to),l=dist(p,q),m=dist(r,s);if(l<.03||m<.03)return null;const dx=(q[0]-p[0])/l,dy=(q[1]-p[1])/l,angle=Math.abs(dx*(s[1]-r[1])-dy*(s[0]-r[0]))/m;const x=(r[0]-p[0])*dx+(r[1]-p[1])*dy,y=(s[0]-p[0])*dx+(s[1]-p[1])*dy;const offset=(Math.abs(dx*(r[1]-p[1])-dy*(r[0]-p[0]))+Math.abs(dx*(s[1]-p[1])-dy*(s[0]-p[0])))/2;const overlap=Math.max(0,Math.min(l,Math.max(x,y))-Math.max(0,Math.min(x,y)));return {l,m,angle,offset,overlap}};
 const used=new Set();
 for(const wall of walls){
  let best=null;for(const c of local){const z=info(wall,c);if(!z||z.angle>.15||z.offset>Math.max(wall.candidate_id===c.id?.45:.28,Math.min(w,h)*.025)||z.overlap<.58*Math.min(z.l,z.m))continue;
   // Do not replace a short wall with a long line that could close a door.
   if(z.m/z.l>1.5||z.m/z.l<.55)continue;const score=z.offset+z.angle*2+Math.abs(z.l-z.m)*.2-(wall.candidate_id===c.id?.12:0);if(!best||score<best.score)best={c,score}}
  if(best){const c=best.c;const cf=world(c.from),ct=world(c.to),p=world(wall.from),q=world(wall.to);
   // Pixel alignment fixes drift; retain AI endpoints projected onto candidate line to preserve openings.
   const L=dist(cf,ct),dx=(ct[0]-cf[0])/L,dy=(ct[1]-cf[1])/L,proj=a=>{let t=(a[0]-cf[0])*dx+(a[1]-cf[1])*dy;return {u:clamp((cf[0]+dx*t)/w),v:clamp((cf[1]+dy*t)/h)}};
   const match=info(wall,c),exact=wall.candidate_id===c.id&&c.score>=.82&&match&&match.m/match.l>=.75&&match.m/match.l<=1.3;const reverse=dist(p,cf)>dist(p,ct);const f=exact?(reverse?c.to:c.from):proj(p),t=exact?(reverse?c.from:c.to):proj(q);if(geometry.contains(outline,f)&&geometry.contains(outline,t)){wall.from=f;wall.to=t;wall.thickness_m=clamp(c.t*Math.min(w/(b.right-b.left),h/(b.bottom-b.top)),.08,.45);stats.snapped++;used.add(c.id)}
  }
 }
 // Add only strong missing wall candidates confirmed by the model, or connected to existing walls at both ends.
 const pointSeg=(p,a,b)=>{let x=world(p),y=world(a),z=world(b),dx=z[0]-y[0],dy=z[1]-y[1],t=clamp(((x[0]-y[0])*dx+(x[1]-y[1])*dy)/Math.max(1e-9,dx*dx+dy*dy));return dist(x,[y[0]+t*dx,y[1]+t*dy])};
 const confirmed=new Set(Array.isArray(scene.confirmed_wall_candidates)?scene.confirmed_wall_candidates:[]);
 for(const c of local){if(used.has(c.id)||walls.length>=200)continue;const len=dist(world(c.from),world(c.to)),mid={u:(c.from.u+c.to.u)/2,v:(c.from.v+c.to.v)/2};
  if(![c.from,c.to,mid].every(p=>geometry.contains(outline,p)))continue;
  if(walls.some(a=>{const z=info(a,c);return z&&z.angle<.18&&z.offset<.35&&z.overlap>.3*Math.min(z.l,z.m)}))continue;
  const connected=p=>walls.some(a=>pointSeg(p,a.from,a.to)<.32);
  if(!confirmed.has(c.id)&&!(c.tier==='strong'&&c.score>=.94&&len>=1.5&&connected(c.from)&&connected(c.to)))continue;
  const onOuter=p=>outline.some((a,i)=>pointSeg(p,a,outline[(i+1)%outline.length])<.22);
  walls.push({from:c.from,to:c.to,kind:onOuter(c.from)&&onOuter(c.to)&&onOuter(mid)?'exterior':'interior',thickness_m:clamp(c.t*Math.min(w/(b.right-b.left),h/(b.bottom-b.top)),.08,.45)});stats.added++;
 }
 return {...scene,walls,vision:stats,image_bounds:b};
}
root.FloorplanVision={detect,validCandidates,bounds,fuse};
})(globalThis);
