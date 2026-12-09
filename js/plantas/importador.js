'use strict';
(function(){
if(sharedMode)return;
const byId=id=>document.getElementById(id);
const open=byId('floorplanOpen'),dialog=byId('floorplanDialog'),form=byId('floorplanForm'),file=byId('floorplanFile'),code=byId('floorplanCode'),status=byId('floorplanStatus'),preview=byId('floorplanPreview'),analyze=byId('floorplanAnalyze'),sample=byId('floorplanSample'),entry=byId('floorplanEntry'),experience=byId('floorplanExperience'),loadingMessage=byId('fpLoadingMessage'),stages=[...byId('fpLoadingStages').querySelectorAll('li')];
const taskTitle=byId('fpTaskTitle'),taskTag=byId('fpTaskTag'),taskTopics=byId('fpTaskTopics'),phaseRail=[...dialog.querySelectorAll('[data-progress-stage]')];
let data=null,busy=false,previewUrl=null,sourceImage=null,taskTimer=null,taskPhase=-1,taskIndex=0;
const narratives=[
 {tag:'LEITURA',topics:[['Preparando a imagem','Organizando a imagem para a leitura espacial.'],['Reconhecendo o desenho','Buscando linhas, contornos e proporções da planta.']]},
 {tag:'ANÁLISE IA',topics:[['Interpretando o ambiente','Nossa inteligência está analisando a planta enviada.'],['Estrutura arquitetônica','A análise considera o perímetro, as paredes e os recortes do espaço.'],['Dimensões e proporções','A escala e as referências visuais orientam as medidas do projeto.'],['Divisórias e passagens','A interpretação considera a distribuição das paredes e dos acessos.'],['Organização dos ambientes','A leitura espacial considera os cômodos e as áreas de circulação.'],['Mobiliário e composição','Os elementos reconhecidos são relacionados ao catálogo New Moblly.'],['Refinamento espacial','A análise integra as informações disponíveis para reconstruir o ambiente.']]},
 {tag:'CONSTRUÇÃO',topics:[['Organizando a geometria','Preparando as coordenadas e os elementos do ambiente.'],['Montando a cena 3D','Construindo paredes e posicionando os elementos identificados.'],['Revelando seu projeto','Preparando a visualização interativa do espaço.']]}
];
function stopNarrative(){if(taskTimer!==null){clearInterval(taskTimer);taskTimer=null}}
function renderTopic(index,detail){
 const group=narratives[taskPhase],topic=group.topics[index];taskIndex=index;
 for(const el of [taskTitle,loadingMessage])el.classList.remove('fp-task-enter');
 taskTitle.textContent=topic[0];loadingMessage.textContent=detail||topic[1];taskTag.textContent=group.tag;
 taskTopics.replaceChildren(...group.topics.map((_,i)=>{const dot=document.createElement('i');dot.classList.toggle('is-current',i===index);return dot}));
 // Restart the short entrance animation, without forcing layout on every frame.
 void taskTitle.offsetWidth;
 taskTitle.classList.add('fp-task-enter');loadingMessage.classList.add('fp-task-enter');
}
try{code.value=sessionStorage.getItem('nm_floorplan_test_code')||''}catch{}
function message(text){status.textContent=text}
function reset(){data=null;sourceImage=null;message('')}
function stage(index,text,topic=0){
 stopNarrative();taskPhase=index;
 stages.forEach((el,i)=>{el.classList.toggle('is-active',i===index);el.classList.toggle('is-done',i<index);if(i===index)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current')});
 phaseRail.forEach((el,i)=>{el.classList.toggle('is-active',i===index);el.classList.toggle('is-done',i<index)});
 renderTopic(topic,text);
 // The API exposes one response, not per-task progress. Rotate explanatory topics only while it is pending.
 if(index===1)taskTimer=setInterval(()=>{if(busy&&taskPhase===1&&!document.hidden)renderTopic((taskIndex+1)%narratives[1].topics.length)},4200);
}
function setBusy(value){
 busy=value;if(!value){stopNarrative();taskPhase=-1}analyze.disabled=value;sample.disabled=value;file.disabled=value;code.disabled=value;byId('floorplanClose').disabled=value;
 dialog.classList.toggle('fp-processing',value);dialog.classList.remove('fp-reveal');entry.hidden=value;experience.hidden=!value;
 dialog.setAttribute('aria-labelledby',value?'fpLoadingTitle':'floorplanTitle');
 if(value){stage(0,'Preparando sua planta para interpretação.');dialog.scrollTop=0;byId('fpLoadingTitle').focus({preventScroll:true})}
}
function nextPaint(){return new Promise(resolve=>{let done=false;const finish=()=>{if(!done){done=true;resolve()}};requestAnimationFrame(()=>requestAnimationFrame(finish));setTimeout(finish,180)})}
async function revealScene(){
 // Let the actual renderer paint before dismissing the overlay; no artificial progress or analysis delay.
 await nextPaint();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.hidden){dialog.classList.add('fp-reveal');await new Promise(resolve=>setTimeout(resolve,230))}
 dialog.close();open.focus({preventScroll:true});
}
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
  stage(0,'Lendo o desenho e reconhecendo linhas, paredes e proporções.',1);
  const candidates=await localVision(c);return {image:out,width:c.width,height:c.height,candidates};
 }finally{URL.revokeObjectURL(url)}
}
function acceptScene(scene){
 if(!scene||!Array.isArray(scene.objects)||scene.version!==2)throw Error('Resposta de planta incompatível.');
 const geometry=FloorplanGeometry.normalize(scene);data={...scene,...geometry};
}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;reset();
 if(!file.files[0]){message('Selecione uma imagem de planta baixa.');file.focus();return}
 if(!code.value.trim()){message('Informe o código de acesso do teste.');code.focus();return}
 setBusy(true);
 try{
  await nextPaint();const payload=await compress(file.files[0]);
  sourceImage=payload.image;stage(1,payload.candidates.length?'Nossa IA está interpretando o espaço a partir de '+payload.candidates.length+' segmentos candidatos.':'Nossa IA está interpretando a arquitetura, os ambientes e o mobiliário.');
  const response=await fetch('/api/analisar-planta',{method:'POST',headers:{'Content-Type':'application/json','x-floorplan-code':code.value.trim()},body:JSON.stringify(payload),cache:'no-store'});
  const body=await response.json();if(!response.ok)throw Error(body.error||'Falha na análise.');
  stage(2,'Organizando as dimensões, paredes e elementos recebidos.');await nextPaint();acceptScene({...body.scene,usage:body.usage});
  try{sessionStorage.setItem('nm_floorplan_test_code',code.value.trim())}catch{}
  renderTopic(1);await nextPaint();const notice=applyScene();renderTopic(2);await revealScene();notify(notice);
 }catch(e){message(e.message||'Não foi possível concluir a análise.')}finally{setBusy(false);if(dialog.open)analyze.focus({preventScroll:true})}
});
sample.addEventListener('click',async()=>{if(busy)return;reset();setBusy(true);stage(2,'Montando uma demonstração local, sem utilizar créditos de IA.');try{await nextPaint();
 const q=(u,v)=>({u,v}),outline=[q(0,0),q(.64,0),q(1,.3),q(1,1),q(.4,1),q(.4,.72),q(0,.72)];
 const wall=(a,b,kind='interior')=>({from:a,to:b,kind,thickness_m:.15});
 const walls=outline.map((p,i)=>wall(p,outline[(i+1)%outline.length],'exterior'));
 walls.push(wall(q(.4,0),q(.4,.30)),wall(q(.4,.43),q(.4,.72)),wall(q(.4,.6),q(.75,.6)),wall(q(.86,.6),q(1,.6)));
 acceptScene({version:2,width_m:12,depth_m:10,scale_source:'estimada',outline,walls,zones:[{label:'Reservado',center:q(.2,.35)},{label:'Salão',center:q(.74,.33)},{label:'Bar',center:q(.73,.83)}],objects:[{model_id:0,u:.18,v:.14,rotation_deg:0},{model_id:4,u:.65,v:.39,rotation_deg:0},{model_id:6,u:.72,v:.84,rotation_deg:0}],warnings:['Exemplo fictício: contorno diagonal, divisórias e vãos. Nenhum crédito consumido.']});
 renderTopic(1);await nextPaint();const notice=applyScene();renderTopic(2);await revealScene();notify(notice);
 }catch(e){message(e.message||'Não foi possível montar a demonstração.')}finally{setBusy(false);if(dialog.open)sample.focus({preventScroll:true})}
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
 return 'Ambiente criado · '+plan.walls.length+' paredes · '+pieces.length+' peças';
}
dialog.addEventListener('close',()=>{stopNarrative();if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;preview.hidden=true}});
})();
