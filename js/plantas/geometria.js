'use strict';
// Coordinates normalized to the entire plan bounding box. Independent of the renderer.
(function(root){
const eps=1e-7, cross=(a,b,c)=>(b.u-a.u)*(c.v-a.v)-(b.v-a.v)*(c.u-a.u);
const point=p=>p&&Number.isFinite(p.u)&&Number.isFinite(p.v)&&p.u>=0&&p.u<=1&&p.v>=0&&p.v<=1;
const dist=(a,b)=>Math.hypot(a.u-b.u,a.v-b.v);
const area=p=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a.u*b.v-b.u*a.v},0)/2;
function segmentsIntersect(a,b,c,d){
 const on=(p,q,r)=>Math.abs(cross(p,q,r))<eps&&r.u>=Math.min(p.u,q.u)-eps&&r.u<=Math.max(p.u,q.u)+eps&&r.v>=Math.min(p.v,q.v)-eps&&r.v<=Math.max(p.v,q.v)+eps;
 const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);
 return (x*y<0&&z*w<0)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
}
function polygon(raw){
 if(!Array.isArray(raw)||raw.length<3||raw.length>100||!raw.every(point))return null;
 let p=[];for(const a of raw)if(!p.length||dist(a,p.at(-1))>eps)p.push({u:a.u,v:a.v});
 if(p.length>1&&dist(p[0],p.at(-1))<eps)p.pop();
 let changed=true;while(changed&&p.length>3){changed=false;for(let i=0;i<p.length;i++){if(Math.abs(cross(p[(i+p.length-1)%p.length],p[i],p[(i+1)%p.length]))<eps){p.splice(i,1);changed=true;break}}}
 if(p.length<3||Math.abs(area(p))<.0001)return null;
 for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){if(j===i+1||(i===0&&j===p.length-1))continue;if(segmentsIntersect(p[i],p[(i+1)%p.length],p[j],p[(j+1)%p.length]))return null}
 return area(p)<0?p.reverse():p;
}
function triangulate(raw){
 const p=polygon(raw);if(!p)return null;
 const indices=p.map((_,i)=>i),out=[];
 const inside=(a,b,c,d)=>cross(a,b,d)>=-eps&&cross(b,c,d)>=-eps&&cross(c,a,d)>=-eps;
 while(indices.length>3){let found=false;
 for(let i=0;i<indices.length;i++){const a=indices[(i+indices.length-1)%indices.length],b=indices[i],c=indices[(i+1)%indices.length];if(cross(p[a],p[b],p[c])<=eps)continue;if(indices.some(j=>j!==a&&j!==b&&j!==c&&inside(p[a],p[b],p[c],p[j])))continue;out.push([p[a],p[b],p[c]]);indices.splice(i,1);found=true;break}
 if(!found)return null;
 }out.push(indices.map(i=>p[i]));return out;
}
function contains(p,q){let inside=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if(Math.abs(cross(a,b,q))<eps&&q.u>=Math.min(a.u,b.u)-eps&&q.u<=Math.max(a.u,b.u)+eps&&q.v>=Math.min(a.v,b.v)-eps&&q.v<=Math.max(a.v,b.v)+eps)return true;if((a.v>q.v)!==(b.v>q.v)&&q.u<(b.u-a.u)*(q.v-a.v)/(b.v-a.v)+a.u)inside=!inside}return inside}
function normalize(raw){
 const outline=polygon(raw?.outline);if(!outline||!triangulate(outline))throw Error('O contorno identificado está incompleto ou cruzado. Não é seguro criar a cena.');
 const walls=(Array.isArray(raw.walls)?raw.walls:[]).slice(0,200).filter(w=>point(w?.from)&&point(w?.to)&&dist(w.from,w.to)>.003&&contains(outline,w.from)&&contains(outline,w.to)&&contains(outline,{u:(w.from.u+w.to.u)/2,v:(w.from.v+w.to.v)/2})).map(w=>({from:{u:w.from.u,v:w.from.v},to:{u:w.to.u,v:w.to.v},kind:w.kind==='exterior'?'exterior':'interior',thickness_m:Math.min(.45,Math.max(.08,Number.isFinite(w.thickness_m)?w.thickness_m:.15))}));
 const zones=(Array.isArray(raw.zones)?raw.zones:[]).slice(0,40).filter(z=>point(z?.center)&&contains(outline,z.center)&&typeof z.label==='string').map(z=>({label:z.label.slice(0,80),center:{u:z.center.u,v:z.center.v}}));
 return {outline,walls,zones};
}
const world=(p,r)=>[(p.u-.5)*r.w,(p.v-.5)*r.d];
function fits(plan,r,m,x,z,a){
 if(!plan)return true;
 const co=Math.cos(a),si=Math.sin(a),corners=[];
 for(const i of [-1,1])for(const j of [-1,1]){const dx=i*m.w/2,dz=j*m.d/2;corners.push({u:(x+dx*co+dz*si)/r.w+.5,v:(z-dx*si+dz*co)/r.d+.5})}
 const hull=[corners[0],corners[1],corners[3],corners[2]];
 if(!hull.every(q=>contains(plan.outline,q))||!contains(plan.outline,{u:x/r.w+.5,v:z/r.d+.5}))return false;
 for(let i=0;i<plan.outline.length;i++){const p=plan.outline[i],q=plan.outline[(i+1)%plan.outline.length];if(hull.some((a,j)=>segmentsIntersect(a,hull[(j+1)%4],p,q)))return false}
 for(const wall of plan.walls){const p=wall.from,q=wall.to;if(contains(hull,p)||contains(hull,q)||hull.some((a,j)=>segmentsIntersect(a,hull[(j+1)%4],p,q)))return false}
 return true;
}
root.FloorplanGeometry={polygon,triangulate,contains,normalize,world,fits,area};
})(globalThis);
