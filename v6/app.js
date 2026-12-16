const form=document.getElementById('form'),status=document.getElementById('status'),detalhe=document.getElementById('detalhe');
const botoes=[...document.querySelectorAll('button')];
const apiBase=document.documentElement.dataset.apiBase||'';
let arquivo;
function dados(){
  const entrada=Object.fromEntries(new FormData(form));
  if(form.dataset.mascarasFixas==='64'){
    entrada.ipv6=entrada.ipv6.trim().replace(/\/64$/,'')+'/64';
    const prefixo=entrada.prefixo.trim().replace(/\/64$/,'');
    entrada.prefixo=/^(?:[a-f0-9]{1,4}:){3}[a-f0-9]{1,4}$/i.test(prefixo)?prefixo+'::/64':prefixo+'/64';
  }
  return entrada;
}
if(form.dataset.mascarasFixas==='64'){
  for(const nome of ['ipv6','prefixo']){
    const campo=form.elements[nome];
    campo.addEventListener('input',()=>campo.setCustomValidity(''));
    campo.addEventListener('blur',()=>{
      const valor=campo.value.trim();
      if(/\//.test(valor) && !/\/64$/.test(valor)){campo.setCustomValidity('A máscara deste campo é /64.');return;}
      campo.value=valor.replace(/\/64$/,'');
      if(nome==='prefixo' && /^(?:[a-f0-9]{1,4}:){3}[a-f0-9]{1,4}::$/i.test(campo.value))campo.value=campo.value.slice(0,-2);
    });
  }
}
async function chamar(rota){
  status.textContent='Aguarde…';detalhe.textContent='';botoes.forEach(b=>b.disabled=true);
  try{
    const r=await fetch(apiBase+'/api/'+rota,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados()),signal:AbortSignal.timeout(rota==='status'?5000:120000)});
    const resposta=await r.json();if(!r.ok)throw Error(resposta.erro||'Não foi possível concluir.');
    if(rota==='plano'){document.getElementById('plano').hidden=false;document.getElementById('plano').textContent=JSON.stringify(resposta.ipv6,null,2);status.textContent='Parâmetros IPv6 conferidos. Nenhuma configuração foi enviada ao roteador.';detalhe.textContent=resposta.observacao||'';}
    else if(rota==='coletar'){
      if(arquivo)URL.revokeObjectURL(arquivo);arquivo=URL.createObjectURL(new Blob([JSON.stringify(resposta,null,2)],{type:'application/json'}));
      const link=document.getElementById('download');link.href=arquivo;link.hidden=false;status.textContent='Relatório da interface pronto para baixar.';
    }else{status.textContent=resposta.mensagem;detalhe.textContent=resposta.detalhe||'';}
  }catch(e){status.textContent=e instanceof TypeError || e.name==='TimeoutError'?'O servidor deste computador não respondeu.':e.message;if(e instanceof TypeError || e.name==='TimeoutError')detalhe.textContent='Use o computador com XAMPP ligado à rede/VPN dos clientes e confira a permissão de acesso local do navegador. Se já clicou em Aplicar, confira o roteador antes de repetir.';}finally{botoes.forEach(b=>b.disabled=false);}
}
document.getElementById('acessar')?.addEventListener('click',()=>{if(form.elements.codigo.reportValidity() && form.elements.ipCliente.reportValidity())chamar('acesso');});
document.getElementById('coletar')?.addEventListener('click',()=>chamar('coletar'));
document.getElementById('conferir').addEventListener('click',()=>{if(form.reportValidity())chamar('plano');});
if(document.getElementById('aplicar').type!=='submit')document.getElementById('aplicar').addEventListener('click',()=>{if(form.reportValidity())chamar('aplicar');});
form.elements.codigo.addEventListener('input',e=>e.target.value=e.target.value.replace(/\D/g,'').slice(0,20));
form.addEventListener('submit',e=>{e.preventDefault();if(form.reportValidity())chamar('aplicar');});
document.getElementById('conectar')?.addEventListener('click',()=>chamar('status'));
