'use strict';
(function(){
if(sharedMode)return;
const byId=id=>document.getElementById(id);
const open=byId('floorplanOpen'),dialog=byId('floorplanDialog'),form=byId('floorplanForm'),file=byId('floorplanFile'),code=byId('floorplanCode'),status=byId('floorplanStatus'),result=byId('floorplanResult'),preview=byId('floorplanPreview'),analyze=byId('floorplanAnalyze'),apply=byId('floorplanApply'),sample=byId('floorplanSample'),width=byId('floorplanWidth'),depth=byId('floorplanDepth');
let data=null,busy=false,previewUrl=null;
function message(text){status.textContent=text}
function reset(){data=null;result.hidden=true;apply.disabled=true;message('')}
function setBusy(value){busy=value;analyze.disabled=value;sample.disabled=value;file.disabled=value;code.disabled=value;byId('floorplanClose').disabled=value;analyze.textContent=value?'Analisando planta…':'Analisar com IA'}
function setPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;preview.hidden=true;if(file.files[0]){previewUrl=URL.createObjectURL(file.files[0]);preview.src=previewUrl;preview.hidden=false}}
open.addEventListener('click',()=>dialog.showModal());
byId('floorplanClose').addEventListener('click',()=>{if(!busy)dialog.close()});
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
file.addEventListener('change',()=>{reset();setPreview()});
async function compress(f){
 if(!f||!['image/jpeg','image/png','image/webp'].includes(f.type))throw Error('Selecione uma imagem JPG, PNG ou WebP.');
 if(f.size>15*1024*1024)throw Error('A imagem original deve ter até 15 MB.');
 const url=URL.createObjectURL(f);const img=new Image();
 try{
  img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error('Imagem inválida.');
  const c=document.createElement('canvas'),ratio=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*ratio));c.height=Math.max(1,Math.round(img.naturalHeight*ratio));
  const ctx=c.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
  let out=c.toDataURL('image/jpeg',.92);
  if(out.length>2100000)out=c.toDataURL('image/jpeg',.75);
  if(out.length>2100000)throw Error('Imagem muito grande. Reduza a resolução e tente novamente.');
  return out;
 }finally{URL.revokeObjectURL(url)}
}
function showResult(scene,description){
 if(!scene||!Array.isArray(scene.objects))throw Error('Resposta inválida.');
 data=scene;width.value=scene.width_m??'';depth.value=scene.depth_m??'';
 const warnings=byId('floorplanWarnings');warnings.replaceChildren();
 const notes=[scene.scale_source==='dimensionada'?'Medidas lidas na planta; confirme antes de aplicar.':'Escala não confirmada. Informe ou revise as dimensões reais.',...(scene.warnings||[])];
 for(const text of notes){const li=document.createElement('li');li.textContent=text;warnings.append(li)}
 byId('floorplanCount').textContent=scene.objects.length+' peças identificadas · '+description;
 result.hidden=false;apply.disabled=false;
}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;reset();
 if(!code.value.trim()){message('Informe o código de acesso do teste.');return}
 setBusy(true);
 try{
  const image=await compress(file.files[0]);
  message('Interpretando a planta. A cena atual será preservada até você confirmar.');
  const response=await fetch('/api/analisar-planta',{method:'POST',headers:{'Content-Type':'application/json','x-floorplan-code':code.value.trim()},body:JSON.stringify({image}),cache:'no-store'});
  const body=await response.json();if(!response.ok)throw Error(body.error||'Falha na análise.');
  showResult(body.scene,body.cached?'Resultado em cache':'IA · '+(body.usage?.input_tokens??0)+' tokens de entrada / '+(body.usage?.output_tokens??0)+' de saída');
  message('Revise as medidas e aplique o ambiente quando estiver pronto.');
 }catch(e){message(e.message||'Não foi possível concluir a análise.')}finally{setBusy(false)}
});
sample.addEventListener('click',()=>{
 reset();showResult({width_m:8,depth_m:6,scale_source:'estimada',objects:[{model_id:0,u:.2,v:.2,rotation_deg:0},{model_id:4,u:.55,v:.45,rotation_deg:0},{model_id:5,u:.76,v:.77,rotation_deg:0},{model_id:6,u:.72,v:.14,rotation_deg:0}],warnings:['Exemplo fictício. Nenhuma imagem foi interpretada e nenhum crédito foi consumido.']},'Demonstração sem IA');
 message('Exemplo local: confira a integração do JSON com a cena.');
});
apply.addEventListener('click',()=>{
 if(busy||!data)return;
 const w=width.valueAsNumber,d=depth.valueAsNumber;
 if(!Number.isFinite(w)||!Number.isFinite(d)||w<3||w>20||d<3||d>20){message('Informe largura e comprimento entre 3 e 20 metros.');return}
 const pieces=[];let omitted=0,adjusted=0;
 for(const o of data.objects.slice(0,80)){
  if(!Number.isInteger(o.model_id)||!models[o.model_id]||!Number.isFinite(o.u)||!Number.isFinite(o.v)||!Number.isFinite(o.rotation_deg)||o.u<0||o.u>1||o.v<0||o.v>1){omitted++;continue}
  const m=models[o.model_id],a=rad(o.rotation_deg),ex=(Math.abs(Math.cos(a))*m.w+Math.abs(Math.sin(a))*m.d)/2,ez=(Math.abs(Math.sin(a))*m.w+Math.abs(Math.cos(a))*m.d)/2;
  if(ex+.12>w/2||ez+.12>d/2){omitted++;continue}
  let x=(o.u-.5)*w,z=(o.v-.5)*d,xx=clamp(x,-w/2+ex+.12,w/2-ex-.12),zz=clamp(z,-d/2+ez+.12,d/2-ez-.12);
  if(Math.abs(xx-x)>.001||Math.abs(zz-z)>.001)adjusted++;
  pieces.push({m:o.model_id,c:4,x:xx,z:zz,a});
 }
 if(!confirm('Substituir o ambiente atual por '+pieces.length+' peças?'+(omitted?' '+omitted+' peças não cabem ou são inválidas.':'')+(adjusted?' '+adjusted+' peças foram ajustadas aos limites.':'')+' Você poderá desfazer com Ctrl+Z.'))return;
 historyAction(()=>{
  closeObjectControls();const r=rooms[room];r.w=round2(w);r.d=round2(d);r.decor=false;r.window=false;
  items=pieces.map(o=>makeItem(o.m,o.c,o.x,o.z,o.a));selected=0;cachedRoom=-1;setView('iso',true);syncRoomControls();refresh();
 });
 dialog.close();notify('Planta importada · '+pieces.length+' peças');
});
dialog.addEventListener('close',()=>{if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;preview.hidden=true}});
})();
