const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../checklist/app.js'), 'utf8');
function ambiente(storage = {}) {
  let copied = '', failCopy = false;
  const elements = {};
  for (const id of ['atendimento','status','manual','texto-manual','copy-label','sinal','wan','lan','cliente','acesso','reclamacao','procedimento','dns-salvos','portas','portas-status','portas-manual','portas-texto-manual','portas-copy-label','portas-cpf','portas-cto','portas-porta','portas-ip','portas-metragem','portas-periodo-outro','tab-atendimento','tab-portas','painel-atendimento','painel-portas','checklist-titulo']) {
    elements[id] = { value:'', textContent:'', hidden:true, selectionStart:0, selectionEnd:0, listeners:{}, attributes:{}, children:[], setAttribute(key,value){this.attributes[key]=value;}, replaceChildren(...items){this.children=items;}, addEventListener(name,fn){this.listeners[name]=fn;}, setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;}, focus(){}, select(){} };
  }
  const choices={reserva:'Sim',fibra:'Sim',periodo:'2Hrs 1Tec'};
  const periodos=['2Hrs 1Tec','2hr 2Tec','1/2P 2Tec'].map(value=>({value,listeners:{},addEventListener(name,fn){this.listeners[name]=fn;},get checked(){return choices.periodo===value;},set checked(checked){if(checked)choices.periodo=value;else if(choices.periodo===value)choices.periodo=null;}}));
  elements.portas.querySelectorAll=()=>periodos;
  elements.portas.querySelector=selector=>({value:choices[selector.match(/name="([^"]+)"/)[1]]});
  elements.acesso.value = 'Sim';
  const context = { document:{getElementById:id=>elements[id],createElement:()=>({value:'',style:{},setAttribute(){},focus(){},select(){},remove(){}}),body:{appendChild(){}},execCommand:()=>false}, localStorage:{getItem:key=>storage[key]||null,setItem:(key,value)=>{storage[key]=value;}}, navigator:{clipboard:{writeText:async value=>{if(failCopy)throw Error('Clipboard indisponível');copied=value;}}}, window:{isSecureContext:true} };
  vm.runInNewContext(source, context);
  return { elements, choices, failCopy(){failCopy=true;}, copied:()=>copied, input(id,value){const el=elements[id];el.value=value;el.selectionStart=el.selectionEnd=value.length;if(el.listeners.input)el.listeners.input({isComposing:false});return el.value;} };
}
test('checklist usa script externo permitido pela política de segurança do site', () => {
  const html = fs.readFileSync(path.join(__dirname, '../checklist/index.html'), 'utf8');
  assert.match(html, /<script src="\/checklist\/app.js" defer><\/script>/);
  assert.doesNotMatch(html, /<script\s*>/);
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, '../vercel.json'), 'utf8'));
  assert.ok(config.rewrites.some(r=>r.source==='/checklist' && r.destination==='/checklist/index.html'));
});
test('sinal usa negativo, vírgula, duas casas e limite de quatro números', () => {
  const app = ambiente();
  for (const [value,expected] of [['2136','-21,36'],['23.89','-23,89'],['1','-0,01'],['12345','-12,34'],['','']]) assert.equal(app.input('sinal',value), expected);
  app.input('sinal','');
  for (const digit of '2136') app.input('sinal',app.elements.sinal.value+digit);
  assert.equal(app.elements.sinal.value,'-21,36');
});
test('WAN acompanha LAN até edição manual e opção Não usa o marcador nos dois campos', async () => {
  const app=ambiente(), e=app.elements;
  app.input('wan','8.8.8.8'); assert.equal(e.lan.value,'8.8.8.8');
  app.input('lan','1.1.1.1'); app.input('wan','9.9.9.9'); assert.equal(e.lan.value,'1.1.1.1');
  e.acesso.value='Não'; e.acesso.listeners.change();
  assert.equal(e.wan.value,'--------/-------'); assert.equal(e.lan.value,'--------/-------');
  await e.atendimento.listeners.submit({preventDefault(){}});
  assert.ok(app.copied().includes('Acesso remoto: Não\nDNS WAN: --------/-------\nDNS LAN: --------/-------\n'));
  e.acesso.value='Sim';e.acesso.listeners.change();
  assert.equal(e.wan.value,'9.9.9.9');assert.equal(e.lan.value,'1.1.1.1');
});
test('DNS salvos são recarregados sem duplicatas e Limpar mantém o histórico', () => {
  const storage={}, app=ambiente(storage), e=app.elements;
  app.input('wan','8.8.8.8');e.wan.listeners.change();e.wan.listeners.change();
  e.acesso.value='Não';e.acesso.listeners.change();e.wan.listeners.change();
  e.atendimento.listeners.reset();
  assert.deepEqual(JSON.parse(storage['checklist-atendimento.dns.v1']),['8.8.8.8']);
  const reload=ambiente(storage);
  assert.equal(reload.elements['dns-salvos'].children[0].value,'8.8.8.8');
});

test('portas copia todas as informações no formato solicitado sem persistir CPF ou IP', async () => {
  const storage={},app=ambiente(storage),e=app.elements;
  app.input('portas-cpf','123.456.789-00');app.input('portas-cto','CTO 12');app.input('portas-porta','8');app.input('portas-ip','192.0.2.10');app.input('portas-metragem','100 metros');
  await e.portas.listeners.submit({preventDefault(){}});
  assert.equal(app.copied(),[
    '▶️ Reserva realizada? Sim',
    '▶️ CPF: 12345678900',
    '▶️ Qual cto e porta utilizar: Cto -> 12  Porta: 8',
    '▶️ IP reservado: 192.0.2.10',
    '▶️ Fibra existente? -> Sim',
    '▶️ Qual metragem da fibra: 100 Metros',
    '▶️ Período e técnicos: 2Hrs 1Tec'
  ].join('\n'));
  assert.equal(e['portas-status'].textContent,'Checklist de portas copiado!');
  assert.deepEqual(storage,{});
});

test('portas aceita Não e as três opções de período e técnicos', async () => {
  const app=ambiente();app.choices.fibra='Não';app.choices.reserva='Não';
  for(const periodo of ['2Hrs 1Tec','2hr 2Tec','1/2P 2Tec']){
    app.choices.periodo=periodo;
    await app.elements.portas.listeners.submit({preventDefault(){}});
    assert.ok(app.copied().includes('▶️ Reserva realizada? Não'));
    assert.ok(app.copied().includes('▶️ Fibra existente? -> Não'));
    assert.ok(app.copied().endsWith('▶️ Período e técnicos: '+periodo));
  }
});

test('campos de portas removem letras e símbolos, preservam pontos do IP e acrescentam Metros na cópia', async () => {
  const app=ambiente(),e=app.elements;
  for(const [id,entrada,esperado] of [
    ['portas-cpf','abc123.456.789-00xyz99','12345678900'],
    ['portas-cto','CTO 0012','0012'],
    ['portas-porta','porta 2-abc','2'],
    ['portas-ip','IP: 10.19.25.63 abc','10.19.25.63'],
    ['portas-metragem','25 Metros','25']
  ])assert.equal(app.input(id,entrada),esperado);
  await e.portas.listeners.submit({preventDefault(){}});
  assert.ok(app.copied().includes('▶️ Qual metragem da fibra: 25 Metros\n'));
  e['portas-cto'].value='CTO 15';
  await e.portas.listeners.submit({preventDefault(){}});
  assert.ok(app.copied().includes('Cto -> 15'),'Normaliza também preenchimentos sem evento input');
  app.input('portas-metragem','');
  await e.portas.listeners.submit({preventDefault(){}});
  assert.ok(app.copied().includes('▶️ Qual metragem da fibra: \n'));
});

test('trocar de checklist preserva campos e permite navegar pelas abas com o teclado', () => {
  const app=ambiente(),e=app.elements;
  app.input('cliente','Teste');app.input('portas-cto','CTO 12');
  e['tab-portas'].listeners.click();
  assert.equal(e['painel-portas'].hidden,false);assert.equal(e['painel-atendimento'].hidden,true);
  assert.equal(e['checklist-titulo'].textContent,'Checklist de portas');
  e['tab-portas'].listeners.keydown({key:'ArrowLeft',preventDefault(){}});
  assert.equal(e['painel-atendimento'].hidden,false);assert.equal(e['painel-portas'].hidden,true);
  assert.equal(e.cliente.value,'Teste');assert.equal(e['portas-cto'].value,'12');
});

test('período personalizado é copiado e alterna corretamente com as opções prontas', async () => {
  const app=ambiente(),e=app.elements;
  app.input('portas-periodo-outro',' 3Hrs 1Tec ');
  assert.equal(app.choices.periodo,null);
  await e.portas.listeners.submit({preventDefault(){}});
  assert.ok(app.copied().endsWith('▶️ Período e técnicos: 3Hrs 1Tec'));
  app.input('portas-periodo-outro','');
  assert.equal(app.choices.periodo,'2Hrs 1Tec');
  app.input('portas-periodo-outro','4Hrs 2Tec');
  const segundaOpcao=e.portas.querySelectorAll()[1];segundaOpcao.checked=true;segundaOpcao.listeners.change();
  assert.equal(e['portas-periodo-outro'].value,'');
  await e.portas.listeners.submit({preventDefault(){}});
  assert.ok(app.copied().endsWith('▶️ Período e técnicos: 2hr 2Tec'));
});

test('portas oferece cópia manual se o navegador recusar a área de transferência', async () => {
  const app=ambiente(),e=app.elements;app.failCopy();app.input('portas-cto','CTO 12');
  await e.portas.listeners.submit({preventDefault(){}});
  assert.equal(e['portas-manual'].hidden,false);
  assert.ok(e['portas-texto-manual'].value.includes('Cto -> 12'));
  assert.equal(e['portas-status'].textContent,'');
  e.portas.listeners.reset();assert.equal(e['portas-manual'].hidden,true);
});
