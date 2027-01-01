const $=id=>document.getElementById(id);
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const key='fraseiro.collection.v1';
const samples=['Cada dia é uma nova oportunidade de recomeçar.','A calma também é uma forma de força.','Pequenos passos constroem grandes caminhos.'];
let storageOK=true, phrases=[];
try{
 const saved=localStorage.getItem(key);
 phrases=saved===null?samples.map((text,i)=>({id:'sample-'+i,text})):JSON.parse(saved);
 if(!Array.isArray(phrases)||!phrases.every(p=>p&&typeof p.id==='string'&&typeof p.text==='string')) throw Error('Dados inválidos');
 if(saved===null)localStorage.setItem(key,JSON.stringify(phrases));
}catch(e){storageOK=false;phrases=samples.map((text,i)=>({id:'sample-'+i,text}));}
let editing=null, pendingDelete=null, toastTimer;
function tell(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2500)}
function persist(){try{localStorage.setItem(key,JSON.stringify(phrases));storageOK=true;}catch(e){storageOK=false; tell('Não foi possível salvar neste navegador.');}
 document.querySelector('.local').lastChild.textContent=storageOK?' Salvo neste navegador':' Armazenamento indisponível';
}
function normalize(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR')}
function categoryOf(p){return typeof p.category==='string'?p.category:''}
function render(){
 const q=normalize($('query').value.trim());
 const visible=phrases.filter(p=>normalize(p.text).includes(q)||normalize(categoryOf(p)).includes(q));
 $('clear').hidden=!$('query').value;
 $('listtitle').textContent=q?'Resultados da busca':'Todas as frases';
 $('count').textContent=visible.length+(visible.length===1?' frase':' frases');
 $('list').replaceChildren();
 for(const p of visible){
  const card=document.createElement('article');card.className='card';card.dataset.id=p.id;
  const mark=document.createElement('button');mark.type='button';mark.className='copy-left';mark.innerHTML=icon('copy');mark.title='Copiar frase';mark.setAttribute('aria-label','Copiar frase');mark.onclick=()=>copyPhrase(p.text);
  const body=document.createElement('p');body.className='phrase';body.textContent=p.text;
  const content=document.createElement('div');content.className='phrase-content';
  if(categoryOf(p)){const tag=document.createElement('span');tag.className='category-tag';tag.textContent=categoryOf(p);content.append(tag);}
  content.append(body);
  const actions=document.createElement('div');actions.className='actions';
  for(const [symbol,label,fn] of [['edit','Editar frase',()=>openEditor(p.id)],['trash','Excluir frase',()=>askDelete(p.id)]]){
   const b=document.createElement('button');b.className='icon'+(symbol==='trash'?' delete-icon':'');b.innerHTML=icon(symbol);b.title=label;b.setAttribute('aria-label',label);b.addEventListener('click',fn);actions.append(b);
  }
  const handle=document.createElement('button');handle.type='button';handle.className='icon drag-handle';handle.innerHTML=icon('grip');handle.title='Arraste para mover ou use as setas para cima e para baixo';handle.setAttribute('aria-label','Mover frase. Use as setas para cima e para baixo');actions.append(handle);
  card.append(mark,content,actions);$('list').append(card);
 }
 $('empty').hidden=visible.length>0;
 $('empty').replaceChildren();
 if(!visible.length){const strong=document.createElement('strong');strong.textContent=q?'Nenhuma frase encontrada':'Sua lista está vazia';$('empty').append(strong,document.createTextNode(q?'Tente buscar outra palavra.':'Clique em Adicionar frase para começar.'))}
}
// Reorder visible cards while keeping filtered-out phrases in their positions.
function saveVisibleOrder(){
 const ids=Array.from($('list').children,card=>card.dataset.id);
 const visible=new Set(ids), byId=new Map(phrases.map(p=>[p.id,p]));
 let i=0;
 phrases=phrases.map(p=>visible.has(p.id)?byId.get(ids[i++]):p);
 persist();
}
let drag=null;
const list=$('list');
function positionDrag(y){
 if(!drag)return;
 const others=Array.from(list.children).filter(card=>card!==drag.card);
 const next=others.find(card=>{const r=card.getBoundingClientRect();return y<r.top+r.height/2});
 if(next){if(drag.card.nextElementSibling!==next)list.insertBefore(drag.card,next);}
 else if(list.lastElementChild!==drag.card)list.append(drag.card);
}
function scrollDuringDrag(){
 if(!drag)return;
 const edge=65, y=drag.y;
 const speed=y<edge?-Math.ceil((edge-y)/5):y>innerHeight-edge?Math.ceil((y-innerHeight+edge)/5):0;
 if(speed){window.scrollBy(0,speed);positionDrag(y);}
 drag.frame=requestAnimationFrame(scrollDuringDrag);
}
list.addEventListener('pointerdown',e=>{
 const handle=e.target.closest('.drag-handle');
 if(!handle||e.button!==0||drag)return;
 e.preventDefault();
 drag={card:handle.closest('.card'),pointer:e.pointerId,y:e.clientY,frame:0};
 drag.card.classList.add('dragging');
 list.setPointerCapture(e.pointerId);
 drag.frame=requestAnimationFrame(scrollDuringDrag);
});
list.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.pointer)return;
 drag.y=e.clientY;positionDrag(drag.y);
});
function finishDrag(commit){
 if(!drag)return;
 const current=drag;drag=null;cancelAnimationFrame(current.frame);
 current.card.classList.remove('dragging');
 if(list.hasPointerCapture(current.pointer))list.releasePointerCapture(current.pointer);
 if(commit){saveVisibleOrder();$('orderstatus').textContent='Ordem das frases salva.';}
 else render();
}
list.addEventListener('pointerup',e=>{if(drag&&e.pointerId===drag.pointer)finishDrag(true)});
list.addEventListener('pointercancel',e=>{if(drag&&e.pointerId===drag.pointer)finishDrag(false)});
list.addEventListener('lostpointercapture',()=>{if(drag)finishDrag(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drag)finishDrag(false)});
list.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&drag){finishDrag(false);return;}
 const handle=e.target.closest('.drag-handle');
 if(!handle||!['ArrowUp','ArrowDown'].includes(e.key))return;
 e.preventDefault();
 const card=handle.closest('.card'), neighbor=e.key==='ArrowUp'?card.previousElementSibling:card.nextElementSibling;
 if(!neighbor)return;
 if(e.key==='ArrowUp')list.insertBefore(card,neighbor);
 else list.insertBefore(neighbor,card);
 saveVisibleOrder();handle.focus();card.scrollIntoView({block:'nearest'});
 $('orderstatus').textContent='Ordem das frases salva.';
});
function openEditor(id=null){
 editing=id;const p=phrases.find(x=>x.id===id);
 $('dialogtitle').textContent=p?'Editar frase':'Adicionar frase';$('text').value=p?p.text:'';
 $('category').value=p?categoryOf(p):'';
 $('delete').hidden=!p;$('error').hidden=true;$('editor').showModal();$('text').focus();
}
async function copyPhrase(text){
 try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(text);tell('Frase copiada!');}
 catch(e){const field=document.createElement('textarea');field.value=text;field.style.position='fixed';field.style.opacity='0';document.body.append(field);field.select();let ok=false;try{ok=document.execCommand('copy')}catch(_){}field.remove();tell(ok?'Frase copiada!':'Não foi possível copiar. Selecione a frase manualmente.');}
}
$('add').onclick=()=>openEditor();
$('close').onclick=$('cancel').onclick=()=>$('editor').close();
$('query').addEventListener('input',render);
$('searchbutton').onclick=()=>$('query').focus();
$('clear').onclick=()=>{$('query').value='';render();$('query').focus()};
// Backups stay on the user's device and can be transferred as JSON files.
$('export').onclick=()=>{
 const backup={format:'frase-pronta',version:1,phrases:phrases.map(p=>({id:p.id,text:p.text,category:categoryOf(p)}))};
 const url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download='frases-prontas-'+new Date().toISOString().slice(0,10)+'.json';
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 tell('Arquivo de frases preparado.');
};
let pendingImport=null;
$('import').onclick=()=>$('importfile').click();
$('importfile').onchange=async()=>{
 const file=$('importfile').files[0];$('importfile').value='';if(!file)return;
 try{
  const data=JSON.parse(await file.text());
  if(data.format!=='frase-pronta'||data.version!==1||!Array.isArray(data.phrases)||!data.phrases.length||
     !data.phrases.every(p=>p&&typeof p.text==='string'&&p.text.trim()))throw Error('Arquivo inválido');
  pendingImport=data.phrases.map(p=>({id:typeof p.id==='string'?p.id:'',text:p.text.trim(),category:categoryOf(p).trim().slice(0,48)}));
  $('importsummary').textContent='O arquivo contém '+pendingImport.length+(pendingImport.length===1?' frase.':' frases.');
  $('importdialog').showModal();
 }catch(e){pendingImport=null;tell('Arquivo inválido. Selecione um backup exportado pelo Frase Pronta.');}
};
function applyImport(replace){
 if(!pendingImport)return;
 const signature=p=>JSON.stringify([p.text,categoryOf(p)]);
 const result=replace?[]:phrases.slice(), ids=new Set(result.map(p=>p.id)), texts=new Set(result.map(signature));
 let added=0;
 for(const p of pendingImport){
  if(!replace&&texts.has(signature(p)))continue;
  let id=p.id;
  while(!id||ids.has(id))id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  result.push({id,text:p.text,category:categoryOf(p)});ids.add(id);texts.add(signature(p));added++;
 }
 phrases=result;persist();$('query').value='';$('importdialog').close();render();
 if(storageOK)tell(added+(added===1?' frase importada.':' frases importadas.'));
}
$('importcancel').onclick=()=>$('importdialog').close();
$('importdialog').addEventListener('close',()=>{pendingImport=null});
$('importmerge').onclick=()=>applyImport(false);
$('importreplace').onclick=()=>applyImport(true);
$('form').onsubmit=e=>{
 e.preventDefault();const text=$('text').value.trim(), category=$('category').value.trim();
 if(!text){$('error').hidden=false;$('text').focus();return;}
 if(editing!==null){const p=phrases.find(x=>x.id===editing);if(p){p.text=text;p.category=category;}}
 else{phrases.unshift({id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),text,category});$('query').value='';}
 persist();$('editor').close();render();if(storageOK)tell('Frase salva!');
};
function askDelete(id){pendingDelete=id;$('confirmdialog').showModal();$('keep').focus()}
$('delete').onclick=()=>{if(editing!==null)askDelete(editing)};
$('keep').onclick=()=>$('confirmdialog').close();
$('confirmdialog').addEventListener('close',()=>{pendingDelete=null});
$('confirmdelete').onclick=()=>{if(pendingDelete===null)return;phrases=phrases.filter(p=>p.id!==pendingDelete);persist();$('confirmdialog').close();if($('editor').open)$('editor').close();render();if(storageOK)tell('Frase excluída.')};
if(!storageOK)document.querySelector('.local').lastChild.textContent=' Armazenamento indisponível';
render();
