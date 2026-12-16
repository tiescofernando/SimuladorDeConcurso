import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';

test('página local e API validam origem e dados antes de acessar roteadores',async()=>{
  const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),env:{...process.env,ZTE_PORT:'0'},stdio:['pipe','pipe','pipe']});
  let navegador;
  try{
    const [inicio]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Servidor encerrou antes de iniciar.');})]);
    const origem=String(inicio).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    const get=await fetch(origem,{signal:AbortSignal.timeout(5000)});
    assert.equal(get.status,200);assert.match(await get.text(),/Aplicar IPv6/);
    const body=JSON.stringify({codigo:'12345',ipCliente:'192.0.2.20',ipv6:'2804:32dc:7000:1963::35',prefixo:'2804:32dc:c641:7356::/64'});
    const post=(rota,origin,body)=>fetch(origem+'/api/'+rota,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body,signal:AbortSignal.timeout(5000)});
    const r=await post('plano',origem,body);assert.equal(r.status,200);
    assert.equal((await r.json()).ipv6.gateway,'2804:32dc:7000:1963::1');
    assert.equal((await post('plano','https://externo.example',body)).status,403);
    const status=await post('status','https://simuladordeconcurso.vercel.app','{}');assert.equal(status.status,200);
    assert.equal(status.headers.get('access-control-allow-origin'),'https://simuladordeconcurso.vercel.app');
    const preflight=await fetch(origem+'/api/status',{method:'OPTIONS',headers:{Origin:'https://simuladordeconcurso.vercel.app','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'Content-Type'}});
    assert.equal(preflight.status,204);
    assert.equal((await fetch(origem+'/api/status',{method:'OPTIONS',headers:{Origin:'https://externo.example','Access-Control-Request-Method':'POST'}})).status,403);
    assert.equal((await post('aplicar',origem,'{}')).status,400);
    navegador=await chromium.launch({headless:true,channel:'chrome'});
    const pagina=await navegador.newPage({viewport:{width:390,height:844}});
    await pagina.goto(origem);
    await pagina.locator('[name="codigo"]').fill('12abc345');
    assert.equal(await pagina.locator('[name="codigo"]').inputValue(),'12345');
    await pagina.locator('[name="ipCliente"]').fill('192.0.2.20');
    await pagina.locator('[name="ipv6"]').fill('2804:32dc:7000:1963::35');
    await pagina.locator('[name="prefixo"]').fill('2804:32dc:c641:7356::/64');
    await pagina.getByRole('button',{name:'Conferir valores',exact:true}).click();
    await pagina.locator('#plano').waitFor({state:'visible'});
    assert.match(await pagina.locator('#plano').innerText(),/"mascaraGua": 64/);
    assert.equal(await pagina.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }finally{if(navegador)await navegador.close();child.kill();if(child.exitCode===null && child.signalCode===null)await once(child,'exit').catch(()=>{});}
});
