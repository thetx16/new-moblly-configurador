'use strict';
(function(){
if(sharedMode)return;
const byId=id=>document.getElementById(id);
const open=byId('floorplanOpen'),dialog=byId('floorplanDialog'),form=byId('floorplanForm'),file=byId('floorplanFile'),code=byId('floorplanCode'),status=byId('floorplanStatus'),result=byId('floorplanResult'),preview=byId('floorplanPreview'),analyze=byId('floorplanAnalyze'),apply=byId('floorplanApply'),sample=byId('floorplanSample'),width=byId('floorplanWidth'),depth=byId('floorplanDepth');
let data=null,busy=false,previewUrl=null,sourceImage=null;
try{code.value=sessionStorage.getItem('nm_floorplan_test_code')||''}catch{}
function message(text){status.textContent=text}
function reset(){data=null;sourceImage=null;result.hidden=true;apply.disabled=true;message('')}
function setBusy(value){busy=value;analyze.disabled=value;sample.disabled=value;file.disabled=value;code.disabled=value;byId('floorplanClose').disabled=value;analyze.textContent=value?'Analisando planta…':'Analisar com IA'}
function setPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;preview.hidden=true;if(file.files[0]){previewUrl=URL.createObjectURL(file.files[0]);preview.src=previewUrl;preview.hidden=false}}
open.addEventListener('click',()=>{setPreview();dialog.showModal()});
byId('floorplanClose').addEventListener('click',()=>{if(!busy)dialog.close()});
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
file.addEventListener('change',()=>{reset();setPreview();if(file.files[0]&&code.value.trim()&&!busy)form.requestSubmit()});
function localVision(c){
 return new Promise(resolve=>{let worker,timer,done=false;
 const finish=value=>{if(done)return;done=true;clearTimeout(timer);if(worker)worker.terminate();resolve(Array.isArray(value)?value:[])};
 try{worker=new Worker('/js/plantas/visao-worker.js?v=2');worker.onmessage=e=>finish(e.data?.candidates);worker.onerror=()=>finish([]);timer=setTimeout(()=>finish([]),12000);
 const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;worker.postMessage({pixels:pixels.buffer,width:c.width,height:c.height},[pixels.buffer]);
 }catch{finish([])}
 });
}
async function compress(f){
 if(!f||!['image/jpeg','image/png','image/webp'].includes(f.type))throw Error('Selecione uma imagem JPG, PNG ou WebP.');
 if(f.size>15*1024*1024)throw Error('A imagem original deve ter até 15 MB.');
 const url=URL.createObjectURL(f);const img=new Image();
 try{
  img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error('Imagem inválida.');
  const c=document.createElement('canvas'),ratio=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*ratio));c.height=Math.max(1,Math.round(img.naturalHeight*ratio));
  const ctx=c.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
  let out=c.toDataURL('image/png');
  if(out.length>2100000)out=c.toDataURL('image/jpeg',.94);
  if(out.length>2100000)out=c.toDataURL('image/jpeg',.82);
  if(out.length>2100000)throw Error('Imagem muito grande. Reduza a resolução e tente novamente.');
  message('Detectando paredes diretamente na imagem…');
  const candidates=await localVision(c);return {image:out,width:c.width,height:c.height,candidates};
 }finally{URL.revokeObjectURL(url)}
}
function showResult(scene,description){
 if(!scene||!Array.isArray(scene.objects)||scene.version!==2)throw Error('Resposta de planta incompatível.');
 const geometry=FloorplanGeometry.normalize(scene);scene={...scene,...geometry};
 data=scene;width.value=scene.width_m??'';depth.value=scene.depth_m??'';
 const warnings=byId('floorplanWarnings');warnings.replaceChildren();
 const notes=[scene.scale_source==='dimensionada'?'Escala informada pela leitura da planta.':'Escala estimada automaticamente.',...(scene.warnings||[])];
 for(const text of notes){const li=document.createElement('li');li.textContent=text;warnings.append(li)}
 byId('floorplanCount').textContent=scene.objects.length+' peças · '+scene.walls.length+' segmentos de parede · '+scene.zones.length+' ambientes · '+description;
 result.hidden=false;apply.disabled=false;drawMap();
}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;reset();
 if(!code.value.trim()){message('Informe o código de acesso do teste.');return}
 setBusy(true);
 try{
  const payload=await compress(file.files[0]);
  sourceImage=payload.image;message('Interpretando a planta e refinando '+payload.candidates.length+' segmentos candidatos…');
  const response=await fetch('/api/analisar-planta',{method:'POST',headers:{'Content-Type':'application/json','x-floorplan-code':code.value.trim()},body:JSON.stringify(payload),cache:'no-store'});
  const body=await response.json();if(!response.ok)throw Error(body.error||'Falha na análise.');
  showResult({...body.scene,usage:body.usage},body.cached?'Resultado em cache':'IA · '+(body.usage?.input_tokens??0)+' tokens de entrada / '+(body.usage?.output_tokens??0)+' de saída');
  try{sessionStorage.setItem('nm_floorplan_test_code',code.value.trim())}catch{}
  applyScene();
 }catch(e){message(e.message||'Não foi possível concluir a análise.')}finally{setBusy(false)}
});
function drawMap(){
 if(!data)return;
 const canvas=byId('floorplanMap'),ctx=canvas.getContext('2d'),w=width.valueAsNumber||data.width_m||10,d=depth.valueAsNumber||data.depth_m||10;
 const scale=Math.min((canvas.width-36)/w,(canvas.height-36)/d),ox=(canvas.width-w*scale)/2,oy=(canvas.height-d*scale)/2,P=p=>[ox+p.u*w*scale,oy+p.v*d*scale];
 ctx.clearRect(0,0,canvas.width,canvas.height);ctx.beginPath();data.outline.forEach((p,i)=>i?ctx.lineTo(...P(p)):ctx.moveTo(...P(p)));ctx.closePath();ctx.fillStyle='#ece1d4';ctx.fill();ctx.strokeStyle='#8c8277';ctx.lineWidth=1;ctx.stroke();
 ctx.strokeStyle='#45463f';ctx.lineCap='square';for(const wall of data.walls){ctx.lineWidth=Math.max(2,wall.thickness_m*scale);ctx.beginPath();ctx.moveTo(...P(wall.from));ctx.lineTo(...P(wall.to));ctx.stroke()}
 for(const o of data.objects){if(!models[o.model_id])continue;const m=models[o.model_id],a=P(o);ctx.save();ctx.translate(...a);ctx.rotate(-rad(o.rotation_deg));ctx.fillStyle='#a76d4b99';ctx.fillRect(-m.w*scale/2,-m.d*scale/2,m.w*scale,m.d*scale);ctx.restore()}
 ctx.fillStyle='#292b26';ctx.font='10px Arial';ctx.textAlign='center';for(const z of data.zones){const a=P(z.center);ctx.fillText(z.label,...a,90)}
}
width.addEventListener('input',drawMap);depth.addEventListener('input',drawMap);
sample.addEventListener('click',()=>{
 const q=(u,v)=>({u,v}),outline=[q(0,0),q(.64,0),q(1,.3),q(1,1),q(.4,1),q(.4,.72),q(0,.72)];
 const wall=(a,b,kind='interior')=>({from:a,to:b,kind,thickness_m:.15});
 const walls=outline.map((p,i)=>wall(p,outline[(i+1)%outline.length],'exterior'));
 walls.push(wall(q(.4,0),q(.4,.30)),wall(q(.4,.43),q(.4,.72)),wall(q(.4,.6),q(.75,.6)),wall(q(.86,.6),q(1,.6)));
 reset();showResult({version:2,width_m:12,depth_m:10,scale_source:'estimada',outline,walls,zones:[{label:'Reservado',center:q(.2,.35)},{label:'Salão',center:q(.74,.33)},{label:'Bar',center:q(.73,.83)}],objects:[{model_id:0,u:.18,v:.14,rotation_deg:0},{model_id:4,u:.65,v:.39,rotation_deg:0},{model_id:6,u:.72,v:.84,rotation_deg:0}],warnings:['Exemplo fictício: contorno diagonal, divisórias e vãos. Nenhum crédito consumido.']},'Demonstração sem IA');
 applyScene();
});
function applyScene(){
 if(!data)return;
 const w=data.width_m,d=data.depth_m;
 if(!Number.isFinite(w)||!Number.isFinite(d)||w<3||w>40||d<3||d>40){throw Error('Não foi possível calcular uma escala válida. Tente uma imagem mais legível.');}
 const plan={...FloorplanGeometry.normalize(data),scale_source:data.scale_source,warnings:[...(data.warnings||[])],usage: data.usage||null,vision:data.vision||null,image_bounds:data.image_bounds||null},r={w,d,plan},pieces=[];let omitted=0,adjusted=0;
 for(const o of data.objects.slice(0,80)){
  if(!Number.isInteger(o.model_id)||!models[o.model_id]||!Number.isFinite(o.u)||!Number.isFinite(o.v)||!Number.isFinite(o.rotation_deg)||o.u<0||o.u>1||o.v<0||o.v>1){omitted++;continue}
  const m=models[o.model_id],a=rad(o.rotation_deg),x=(o.u-.5)*w,z=(o.v-.5)*d;
  const pos=nearestPlanPosition(r,m,x,z,a);
  if(!pos){omitted++;continue}
  if(Math.hypot(pos.x-x,pos.z-z)>.01)adjusted++;
  pieces.push({m:o.model_id,c:4,x:pos.x,z:pos.z,a});
 }
 if(omitted)plan.warnings.push(omitted+' peças incompatíveis ou sem espaço foram omitidas.');if(adjusted)plan.warnings.push(adjusted+' peças reposicionadas para evitar paredes.');
 historyAction(()=>{
  closeObjectControls();const r=rooms[room];r.w=round2(w);r.d=round2(d);r.decor=false;r.window=false;r.plan=plan;r.planTall=false;if(sourceImage&&plan.image_bounds)planReferenceImages.set(plan,sourceImage);
  items=pieces.map(o=>makeItem(o.m,o.c,o.x,o.z,o.a));selected=0;cachedRoom=-1;setView('iso',true);syncRoomControls();refresh();
 });
 dialog.close();notify('Planta importada · '+plan.walls.length+' paredes · '+pieces.length+' peças');
}
apply.addEventListener('click',()=>{if(!busy)try{applyScene()}catch(e){message(e.message)}});
dialog.addEventListener('close',()=>{if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;preview.hidden=true}});
})();
