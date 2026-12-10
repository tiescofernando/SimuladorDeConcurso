'use strict';
  const form=document.getElementById('atendimento');
  const status=document.getElementById('status');
  const manual=document.getElementById('manual');
  const output=document.getElementById('texto-manual');
  const copyLabel=document.getElementById('copy-label');
  const sinal=document.getElementById('sinal');
  const acesso=document.getElementById('acesso');
  const wan=document.getElementById('wan');
  const lan=document.getElementById('lan');
  const listaDns=document.getElementById('dns-salvos');
  const SEM_ACESSO='--------/-------';
  const CHAVE_DNS='checklist-atendimento.dns.v1';
  let lanEditada=false;
  let dnsAnteriores=null;
  let dnsSalvos=[];
  function dnsValido(valor){return typeof valor==='string' && valor.trim()!=='' && valor.trim()!==SEM_ACESSO && valor.length<=255;}
  try{
    const armazenados=JSON.parse(localStorage.getItem(CHAVE_DNS)||'[]');
    if(Array.isArray(armazenados))dnsSalvos=[...new Set(armazenados.filter(dnsValido).map(v=>v.trim()))].slice(0,20);
  }catch(e){/* O formulário também funciona sem armazenamento local. */}
  function mostrarDnsSalvos(){
    listaDns.replaceChildren(...dnsSalvos.map(valor=>{const opcao=document.createElement('option');opcao.value=valor;return opcao;}));
  }
  function salvarDns(valor){
    if(!dnsValido(valor))return;
    valor=valor.trim();
    dnsSalvos=[valor,...dnsSalvos.filter(v=>v!==valor)].slice(0,20);
    try{localStorage.setItem(CHAVE_DNS,JSON.stringify(dnsSalvos));}catch(e){/* Mantém as sugestões disponíveis nesta aba. */}
    mostrarDnsSalvos();
  }
  mostrarDnsSalvos();
  function normalizarSinal(){
    const antes=sinal.value;
    const digitos=antes.replace(/\D/g,'').replace(/^0+(?=\d)/,'').slice(0,4);
    const numero=digitos.padStart(3,'0');
    const depois=digitos ? '-'+numero.slice(0,-2)+','+numero.slice(-2) : '';
    if(antes===depois)return;
    const inicio=sinal.selectionStart,fim=sinal.selectionEnd;
    sinal.value=depois;
    if(inicio!==null && fim!==null){
      const diferenca=depois.length-antes.length;
      sinal.setSelectionRange(Math.max(0,inicio+diferenca),Math.max(0,fim+diferenca));
    }
  }
  sinal.addEventListener('input',(event)=>{if(!event.isComposing)normalizarSinal();});
  sinal.addEventListener('compositionend',normalizarSinal);
  wan.addEventListener('input',()=>{if(!lanEditada)lan.value=wan.value;});
  lan.addEventListener('input',()=>{lanEditada=true;});
  [wan,lan].forEach(campo=>campo.addEventListener('change',()=>salvarDns(campo.value)));
  acesso.addEventListener('change',()=>{
    if(acesso.value==='Não'){
      salvarDns(wan.value);salvarDns(lan.value);
      dnsAnteriores={wan:wan.value,lan:lan.value,lanEditada};
      wan.value=SEM_ACESSO;lan.value=SEM_ACESSO;lanEditada=false;
    }else if(dnsAnteriores){
      if(wan.value===SEM_ACESSO)wan.value=dnsAnteriores.wan;
      if(lan.value===SEM_ACESSO){lan.value=dnsAnteriores.lan;lanEditada=dnsAnteriores.lanEditada;}
      dnsAnteriores=null;
    }
    status.textContent='';copyLabel.textContent='Copiar atendimento';manual.hidden=true;
  });
  const campos=[['Cliente','cliente'],['Perca/Sinal','sinal'],['Acesso remoto','acesso'],['DNS WAN','wan'],['DNS LAN','lan'],['Reclamação','reclamacao'],['Procedimento realizado interno/sugestão','procedimento']];
  function textoAtendimento(){normalizarSinal();return campos.map(([label,id])=>label+': '+document.getElementById(id).value.trim()).join('\n');}
  async function copiar(texto){
    if(navigator.clipboard && window.isSecureContext){try{await navigator.clipboard.writeText(texto);return true;}catch(e){/* Usa a alternativa local. */}}
    const area=document.createElement('textarea');area.value=texto;area.style.cssText='position:fixed;left:-9999px;top:0';area.setAttribute('aria-hidden','true');document.body.appendChild(area);
    const anterior=document.activeElement;area.focus();area.select();let ok=false;
    try{ok=document.execCommand('copy');}catch(e){ok=false;}area.remove();if(anterior)anterior.focus();return ok;
  }
  form.addEventListener('submit',async(event)=>{
    event.preventDefault();salvarDns(wan.value);salvarDns(lan.value);const texto=textoAtendimento();
    if(await copiar(texto)){manual.hidden=true;status.textContent='Atendimento copiado!';copyLabel.textContent='Copiado!';}
    else{status.textContent='';manual.hidden=false;output.value=texto;output.focus();output.select();}
  });
  form.addEventListener('input',()=>{status.textContent='';copyLabel.textContent='Copiar atendimento';manual.hidden=true;});
  form.addEventListener('reset',()=>{lanEditada=false;dnsAnteriores=null;status.textContent='';copyLabel.textContent='Copiar atendimento';manual.hidden=true;output.value='';document.getElementById('cliente').focus();});
