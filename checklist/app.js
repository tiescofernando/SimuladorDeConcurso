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

  const formPortas=document.getElementById('portas');
  const statusPortas=document.getElementById('portas-status');
  const manualPortas=document.getElementById('portas-manual');
  const textoManualPortas=document.getElementById('portas-texto-manual');
  const labelPortas=document.getElementById('portas-copy-label');
  const camposNumericosPortas=['portas-cpf','portas-cto','portas-porta','portas-ip','portas-metragem'];
  function normalizarNumeroPortas(id){
    const campo=document.getElementById(id);
    const antes=campo.value;
    const invalidos=id==='portas-ip'?/[^0-9.]/g:/[^0-9]/g;
    const inicio=campo.selectionStart,fim=campo.selectionEnd;
    let depois=antes.replace(invalidos,'');
    if(id==='portas-cpf')depois=depois.slice(0,11);
    if(antes===depois)return;
    campo.value=depois;
    if(inicio!==null && fim!==null){
      campo.setSelectionRange(Math.min(antes.slice(0,inicio).replace(invalidos,'').length,depois.length),Math.min(antes.slice(0,fim).replace(invalidos,'').length,depois.length));
    }
  }
  camposNumericosPortas.forEach(id=>{
    const campo=document.getElementById(id);
    campo.addEventListener('input',event=>{if(!event.isComposing)normalizarNumeroPortas(id);});
    campo.addEventListener('compositionend',()=>normalizarNumeroPortas(id));
  });
  const periodoOutro=document.getElementById('portas-periodo-outro');
  const opcoesPeriodo=Array.from(formPortas.querySelectorAll('input[name="periodo"]'));
  let ultimoPeriodo=opcoesPeriodo.find(opcao=>opcao.checked).value;
  periodoOutro.addEventListener('input',()=>{
    if(periodoOutro.value.trim())opcoesPeriodo.forEach(opcao=>{opcao.checked=false;});
    else opcoesPeriodo.find(opcao=>opcao.value===ultimoPeriodo).checked=true;
  });
  opcoesPeriodo.forEach(opcao=>opcao.addEventListener('change',()=>{
    if(opcao.checked){ultimoPeriodo=opcao.value;periodoOutro.value='';limparMensagemPortas();}
  }));
  function textoPortas(){
    camposNumericosPortas.forEach(normalizarNumeroPortas);
    const valor=id=>document.getElementById(id).value.trim();
    const escolha=nome=>formPortas.querySelector('input[name="'+nome+'"]:checked').value;
    return [
      '▶️ Reserva realizada? '+escolha('reserva'),
      '▶️ CPF: '+valor('portas-cpf'),
      '▶️ Qual cto e porta utilizar: Cto -> '+valor('portas-cto')+'  Porta: '+valor('portas-porta'),
      '▶️ IP reservado: '+valor('portas-ip'),
      '▶️ Fibra existente? -> '+escolha('fibra'),
      '▶️ Qual metragem da fibra: '+(valor('portas-metragem')?valor('portas-metragem')+' Metros':''),
      '▶️ Período e técnicos: '+(periodoOutro.value.trim()||escolha('periodo'))
    ].join('\n');
  }
  formPortas.addEventListener('submit',async event=>{
    event.preventDefault();const texto=textoPortas();
    if(await copiar(texto)){manualPortas.hidden=true;statusPortas.textContent='Checklist de portas copiado!';labelPortas.textContent='Copiado!';}
    else{statusPortas.textContent='';manualPortas.hidden=false;textoManualPortas.value=texto;textoManualPortas.focus();textoManualPortas.select();}
  });
  function limparMensagemPortas(){statusPortas.textContent='';labelPortas.textContent='Copiar portas';manualPortas.hidden=true;}
  formPortas.addEventListener('input',limparMensagemPortas);
  formPortas.addEventListener('reset',()=>{ultimoPeriodo=opcoesPeriodo[0].value;limparMensagemPortas();textoManualPortas.value='';document.getElementById('portas-cpf').focus();});

  const tiposChecklist=['atendimento','portas'];
  function selecionarChecklist(tipo){
    tiposChecklist.forEach(nome=>{
      const ativo=nome===tipo;
      const aba=document.getElementById('tab-'+nome);
      aba.setAttribute('aria-selected',String(ativo));
      aba.tabIndex=ativo?0:-1;
      document.getElementById('painel-'+nome).hidden=!ativo;
    });
    const titulo=tipo==='portas'?'Checklist de portas':'Checklist de atendimento';
    document.getElementById('checklist-titulo').textContent=titulo;document.title=titulo;
  }
  tiposChecklist.forEach((tipo,index)=>{
    const aba=document.getElementById('tab-'+tipo);
    aba.addEventListener('click',()=>selecionarChecklist(tipo));
    aba.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      const proximo=event.key==='Home'?0:event.key==='End'?tiposChecklist.length-1:(index+(event.key==='ArrowRight'?1:-1)+tiposChecklist.length)%tiposChecklist.length;
      selecionarChecklist(tiposChecklist[proximo]);document.getElementById('tab-'+tiposChecklist[proximo]).focus();
    });
  });
