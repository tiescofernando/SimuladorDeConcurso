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
function render(){
 const q=normalize($('query').value.trim());
 const visible=phrases.filter(p=>normalize(p.text).includes(q));
 $('clear').hidden=!$('query').value;
 $('listtitle').textContent=q?'Resultados da busca':'Todas as frases';
 $('count').textContent=visible.length+(visible.length===1?' frase':' frases');
 $('list').replaceChildren();
 for(const p of visible){
  const card=document.createElement('article');card.className='card';
  const mark=document.createElement('span');mark.className='quote';mark.innerHTML=icon('quote');mark.setAttribute('aria-hidden','true');
  const body=document.createElement('p');body.className='phrase';body.textContent=p.text;
  const actions=document.createElement('div');actions.className='actions';
  for(const [symbol,label,fn] of [['edit','Editar frase',()=>openEditor(p.id)],['copy','Copiar frase',()=>copyPhrase(p.text)],['trash','Excluir frase',()=>askDelete(p.id)]]){
   const b=document.createElement('button');b.className='icon'+(symbol==='trash'?' delete-icon':'');b.innerHTML=icon(symbol);b.title=label;b.setAttribute('aria-label',label);b.addEventListener('click',fn);actions.append(b);
  }
  card.append(mark,body,actions);$('list').append(card);
 }
 $('empty').hidden=visible.length>0;
 $('empty').replaceChildren();
 if(!visible.length){const strong=document.createElement('strong');strong.textContent=q?'Nenhuma frase encontrada':'Sua lista está vazia';$('empty').append(strong,document.createTextNode(q?'Tente buscar outra palavra.':'Clique em Adicionar frase para começar.'))}
}
function openEditor(id=null){
 editing=id;const p=phrases.find(x=>x.id===id);
 $('dialogtitle').textContent=p?'Editar frase':'Adicionar frase';$('text').value=p?p.text:'';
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
$('form').onsubmit=e=>{
 e.preventDefault();const text=$('text').value.trim();
 if(!text){$('error').hidden=false;$('text').focus();return;}
 if(editing!==null){const p=phrases.find(x=>x.id===editing);if(p)p.text=text;}
 else{phrases.unshift({id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),text});$('query').value='';}
 persist();$('editor').close();render();if(storageOK)tell('Frase salva!');
};
function askDelete(id){pendingDelete=id;$('confirmdialog').showModal();$('keep').focus()}
$('delete').onclick=()=>{if(editing!==null)askDelete(editing)};
$('keep').onclick=()=>$('confirmdialog').close();
$('confirmdialog').addEventListener('close',()=>{pendingDelete=null});
$('confirmdelete').onclick=()=>{if(pendingDelete===null)return;phrases=phrases.filter(p=>p.id!==pendingDelete);persist();$('confirmdialog').close();if($('editor').open)$('editor').close();render();if(storageOK)tell('Frase excluída.')};
if(!storageOK)document.querySelector('.local').lastChild.textContent=' Armazenamento indisponível';
render();
