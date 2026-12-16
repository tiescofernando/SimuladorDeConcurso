import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {chromium} from 'playwright';
import {AdaptadorZte} from './adaptador.mjs';
import {prepararPlano,executarPlano} from './plano.mjs';
import {localizarCamposLogin,sairDaSessao} from './inspecao.mjs';

const entrada={codigo:'12345',ipCliente:'192.0.2.20',ipv6:'2804:32dc:7000:1963::35/64',prefixo:'2804:32dc:c641:7356::/64'};
const escapar=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function formulario(valores,extra={}){
  const h198=extra.modelo==='H198A';
  const input=(nome,valor='',atrib='')=>`<input id="${nome}:0" name="${nome}" value="${escapar(valores[nome]??valor)}" ${atrib}>`;
  const select=(nome,opcoes,padrao)=>`<select id="${nome}:0" name="${nome}">${opcoes.map(v=>`<option value="${v}" ${v===(valores[nome]??padrao)?'selected':''}>${v}</option>`).join('')}</select>`;
  return `<!doctype html><title>${h198?'ZXHN H198A V3.0':'ZXHN H199A'}</title><a id="internet">Internet</a><a id="internetConfig">WAN</a><p>${extra.firmware||(h198?'V3.0.0C5_MUL':'V9.1.0P2_MUL')}</p>
  <div id="topLine_Internet:0"><span id="instName_Internet:0" onclick="document.getElementById('template_Internet_0').style.display='block'">Internet_DHCP</span></div>${extra.duas?'<div id="topLine_Internet:1">Outra WAN</div>':''}
  <form id="template_Internet_0" style="display:none" method="POST" action="/save">
  ${input('WANCName','Internet_DHCP')}${select('mode',['route','bridge'],'route')}${select('linkMode',['IP','PPP'],'IP')}
  ${input('MTU','1500')}${select('Addressingtype',['Static','DHCP'],'Static')}
  ${input('Servlist_INTERNET','1','type="checkbox" checked')}${input('VlanEnable0','0','type="radio" checked')}
  ${['IPAddress','SubnetMask','GateWay','DNS1','DNS2','DNS3'].map((n,i)=>Array.from({length:4},(_,j)=>input(n+j,String(i*10+j+1))).join('')).join('')}
  ${select('IpMode',['IPv4','Both','IPv6'],'IPv4')}${select('IPv6AcquireMode',['Auto','Manual'],'Auto')}
  ${input('Gua1')}${input('Gua1PrefixLen',extra.mascara||(h198?'128':''),h198||extra.somenteLeitura?'readonly':'')}${input('Gateway6')}${input('Pd')}${input('PdLen')}
  ${input('Dns1v6')}${input('Dns2v6')}${input('Dns3v6')}
  <button id="Btn_cancel_internet:0" type="reset">Cancelar</button><button id="Btn_apply_internet:0">Aplicar</button></form>`;
}

test('adaptador em navegador: gravação, releitura e bloqueios antes de salvar',async t=>{
  let valores={},extra={},gravacoes=0;
  const servidor=http.createServer(async(req,res)=>{
    if(req.method==='POST'){
      let corpo='';for await(const parte of req)corpo+=parte;
      valores=Object.fromEntries(new URLSearchParams(corpo));gravacoes++;
      res.writeHead(303,{Location:'/'});return res.end();
    }
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end(formulario(valores,extra));
  });
  await new Promise(resolve=>servidor.listen(0,'127.0.0.1',resolve));
  const navegador=await chromium.launch({headless:true,channel:'chrome'});
  try{
    const pagina=await navegador.newPage();pagina.setDefaultTimeout(4000);
    await t.test('login usa o campo real e ignora o password auxiliar do firmware',async()=>{
      await pagina.setContent('<input id="Frm_Username"><input type="password" id="Frm_Password"><input type="password" id="FakePasPassword" style="position:absolute;z-index:-100">');
      const campos=await localizarCamposLogin(pagina);
      assert.equal(await campos.senha.getAttribute('id'),'Frm_Password');
      assert.equal(await campos.usuario.getAttribute('id'),'Frm_Username');
    });
    await t.test('encerra a própria sessão pelo logout normal',async()=>{
      await pagina.setContent(`<button onclick="document.body.innerHTML='<input id=Frm_Username>'">Logout</button>`);
      await sairDaSessao(pagina);
      assert.equal(await pagina.locator('#Frm_Username').isVisible(),true);
    });
    const url=`http://127.0.0.1:${servidor.address().port}/`;
    const novo=()=>{
      const a=new AdaptadorZte();
      // A fixture local não recebe credenciais nem acessa IP de cliente.
      a.entrar=async()=>{a.pagina=pagina;await pagina.goto(url);await a.validarFirmware();await a.abrirWan();};
      return a;
    };
    await t.test('salva somente IPv6 e confirma em novo carregamento',async()=>{
      const r=await executarPlano(prepararPlano(entrada),novo());
      assert.equal(r.mensagem,'IPV6 configurado com sucesso.');assert.equal(gravacoes,1);
      assert.equal(valores.Gua1PrefixLen,'64');assert.equal(valores.PdLen,'64');assert.equal(valores.Gateway6,'2804:32dc:7000:1963::1');
      assert.equal(valores.IPAddress0,'1');assert.equal(valores.DNS33,'54');assert.equal(valores.MTU,'1500');
    });
    await t.test('IPv6 já ativo mesmo sem GUA estático não é sobrescrito',async()=>{
      valores={IpMode:'Both'};
      const r=await executarPlano(prepararPlano(entrada),novo());assert.equal(r.status,'ja_configurado');assert.equal(gravacoes,1);
    });
    await t.test('firmware diferente é bloqueado',async()=>{
      valores={};extra={firmware:'V9.0.0'};
      const r=await executarPlano(prepararPlano(entrada),novo());assert.equal(r.status,'firmware_nao_validado');assert.match(r.detalhe,/Firmware/);assert.equal(gravacoes,1);
    });
    await t.test('mais de uma WAN é bloqueada',async()=>{
      extra={duas:true};const r=await executarPlano(prepararPlano(entrada),novo());assert.equal(r.status,'acesso_falhou');assert.match(r.detalhe,/mais de uma/);assert.equal(gravacoes,1);
    });
    await t.test('máscara inesperada impede a gravação',async()=>{
      extra={modelo:'H198A',mascara:'64'};await assert.rejects(()=>executarPlano(prepararPlano(entrada),novo()),/Máscara GUA/);assert.equal(gravacoes,1);
    });
    await t.test('H199A com GUA travado não é forçado nem salvo',async()=>{
      extra={somenteLeitura:true,mascara:'128'};await assert.rejects(()=>executarPlano(prepararPlano(entrada),novo()),/não está editável/);assert.equal(gravacoes,1);
    });
    await t.test('mantém o GUA /128 fixo no H198A já validado',async()=>{
      valores={};extra={modelo:'H198A'};
      assert.equal((await executarPlano(prepararPlano(entrada),novo())).status,'configurado');
      assert.equal(valores.Gua1PrefixLen,'128');assert.equal(gravacoes,2);
    });
    await t.test('H199A P3N2 aplica GUA /64 e relê os valores gravados',async()=>{
      valores={};extra={firmware:'V9.1.0P3N2_MUL'};
      const r=await executarPlano(prepararPlano(entrada),novo());
      assert.equal(r.status,'configurado');assert.equal(gravacoes,3);
      assert.equal(valores.Gua1PrefixLen,'64');assert.equal(valores.PdLen,'64');
    });
    await t.test('IPv6 manual incompleto é preenchido em vez de retornar já configurado',async()=>{
      valores={IpMode:'Both',IPv6AcquireMode:'Manual'};extra={firmware:'V9.1.0P3N2_MUL'};
      const r=await executarPlano(prepararPlano(entrada),novo());
      assert.equal(r.status,'configurado');assert.equal(gravacoes,4);assert.equal(valores.Gua1,prepararPlano(entrada).ipv6.gua);
    });
  }finally{await navegador.close();await new Promise(resolve=>servidor.close(resolve));}
});
