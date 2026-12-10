const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../checklist/app.js'), 'utf8');
function ambiente(storage = {}) {
  let copied = '';
  const elements = {};
  for (const id of ['atendimento','status','manual','texto-manual','copy-label','sinal','wan','lan','cliente','acesso','reclamacao','procedimento','dns-salvos']) {
    elements[id] = { value:'', textContent:'', hidden:true, selectionStart:0, selectionEnd:0, listeners:{}, children:[], replaceChildren(...items){this.children=items;}, addEventListener(name,fn){this.listeners[name]=fn;}, setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;}, focus(){}, select(){} };
  }
  elements.acesso.value = 'Sim';
  const context = { document:{getElementById:id=>elements[id],createElement:()=>({value:''})}, localStorage:{getItem:key=>storage[key]||null,setItem:(key,value)=>{storage[key]=value;}}, navigator:{clipboard:{writeText:async value=>{copied=value;}}}, window:{isSecureContext:true} };
  vm.runInNewContext(source, context);
  return { elements, copied:()=>copied, input(id,value){const el=elements[id];el.value=value;el.selectionStart=el.selectionEnd=value.length;el.listeners.input({isComposing:false});return el.value;} };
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
