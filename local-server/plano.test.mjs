import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepararPlano,executarPlano} from './plano.mjs';
const entrada={codigo:'12345',ipCliente:'192.0.2.20',ipv6:'2804:32dc:7000:1963::35/64',prefixo:'2804:32dc:c641:7356::/64'};
test('prepara gateway ::1 e DNS confirmados pelo operador',()=>{
  const p=prepararPlano(entrada);
  assert.equal(p.ipv6.gateway,'2804:32dc:7000:1963::1');
  assert.deepEqual(p.ipv6.dns,['2001:4860:4860::8888','2804:32dc:7000:1963::1','2001:4860:4860::8844']);
  assert.equal(p.url,'http://192.0.2.20:8291/');
  assert.equal(JSON.stringify(p).includes('Senha'),false);
});
test('rejeita IP, máscaras e prefixos inválidos antes do acesso',()=>{
  for(const dados of [{ipCliente:'192.0.2.20/abc'},{ipv6:'::1'},{prefixo:'2804:32dc:c641:7356::2/64'},{ipv6:'2804:32dc:7000:1963::35/129'}])assert.throws(()=>prepararPlano({...entrada,...dados}));
});
test('completa prefixo de quatro blocos com ::/64, sem duplicar sufixo',()=>{
  for(const prefixo of ['2804:32dc:c641:7356','2804:32dc:c641:7356/64','2804:32dc:c641:7356::/64']){
    const p=prepararPlano({...entrada,prefixo});assert.equal(p.ipv6.pd,'2804:32dc:c641:7356::');assert.equal(p.ipv6.mascaraPd,64);assert.match(p.url,/:8291\/$/);
  }
});
function adaptador({ativo=false,ipv4Alterado=false,confirmar=true}={}){
  let lidos=0,aplicou=false;
  return {get aplicou(){return aplicou;},async entrar(){},async lerWan(){lidos++;return {modelo:'ZXHN H199A',ipv6Ativo:ativo,gua:ativo?'2001:db8::2':'',pd:ativo?'2001:db8:1::':'',ipv4:{ip:ipv4Alterado && lidos>1?'192.0.2.99':'192.0.2.20'}};},async preencherIpv6(){},async confereIpv6(){return confirmar;},async aplicar(){aplicou=true;},async recarregar(){}};
}
test('não altera um roteador que já tem IPv6 configurado',async()=>{
  const a=adaptador({ativo:true});assert.equal((await executarPlano(prepararPlano(entrada),a)).mensagem,'IPV6 configurado');assert.equal(a.aplicou,false);
});
test('preserva IPv4 e confirma o salvamento antes de informar sucesso',async()=>{
  const a=adaptador();assert.equal((await executarPlano(prepararPlano(entrada),a)).mensagem,'IPV6 configurado com sucesso.');assert.equal(a.aplicou,true);
});
test('não aplica se o formulário tiver alterado IPv4 ou não refletir o plano',async()=>{
  for(const a of [adaptador({ipv4Alterado:true}),adaptador({confirmar:false})]){await assert.rejects(()=>executarPlano(prepararPlano(entrada),a));assert.equal(a.aplicou,false);}
});
test('falha de conexão não é tratada como senha comprovadamente incorreta',async()=>{
  const a=adaptador();a.entrar=async()=>{throw Object.assign(new Error('timeout'),{code:'ETIMEDOUT'});};
  const r=await executarPlano(prepararPlano(entrada),a);assert.equal(r.mensagem,'Confirma a senha');assert.match(r.detalhe,/não respondeu/);
});
