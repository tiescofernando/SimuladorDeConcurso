import {isIP} from 'node:net';
import {credenciais,ErroConfiguracao} from './plano.mjs';

let navegador, pagina;
export function paginaAtual(){return pagina;}
export async function localizarCamposLogin(tela){
  // Este firmware tem um segundo password invisível atrás do formulário
  // (FakePasPassword), que ainda é considerado :visible pelo Playwright.
  let senha=tela.locator('#Frm_Password:visible'),usuario=tela.locator('#Frm_Username:visible');
  if(await senha.count()!==1 || await usuario.count()!==1){
    senha=tela.locator('input[type="password"]:visible');
    usuario=tela.locator('input[type="text"]:visible,input:not([type]):visible');
  }
  if(await senha.count()!==1 || await usuario.count()!==1)throw new ErroConfiguracao('Os campos de login não são únicos. Use Coletar tela para mapear este firmware.');
  return {senha,usuario};
}
export async function sairDaSessao(tela){
  if(!tela || tela.isClosed())return;
  const logout=tela.getByText('Logout',{exact:true});
  if(await logout.count()===1 && await logout.isVisible()){
    await logout.click({timeout:5000});
    await tela.locator('#Frm_Username').waitFor({state:'visible',timeout:6000});
  }
}
export async function encerrarNavegador(){
  if(navegador){await sairDaSessao(pagina).catch(()=>{});await navegador.close().catch(()=>{});}
  navegador=pagina=null;
}
export async function verificarAcesso({codigo,ipCliente}){
  codigo=String(codigo??'').trim();ipCliente=String(ipCliente??'').trim();
  if(isIP(ipCliente)!==4)throw new ErroConfiguracao('Informe o IPv4 do roteador, sem porta ou caminho.');
  const login=credenciais(codigo);
  let chromium;
  try{({chromium}=await import('playwright'));}catch{throw new ErroConfiguracao('Execute instalar.cmd antes de iniciar.');}
  await encerrarNavegador();
  try{
    // Instância isolada: não usa o perfil nem as senhas salvas do navegador do operador.
    navegador=await chromium.launch({headless:process.env.ZTE_HEADLESS==='1',channel:process.env.ZTE_BROWSER||'chrome'});
    const contexto=await navegador.newContext({acceptDownloads:false});
    pagina=await contexto.newPage();pagina.setDefaultTimeout(12000);
  }catch{throw new ErroConfiguracao('Não foi possível iniciar o Chrome. Instale o Google Chrome neste computador e execute novamente.');}
  try{await pagina.goto(`http://${ipCliente}:8291/`,{waitUntil:'domcontentloaded',timeout:20000});}
  catch{return {status:'sem_conexao',mensagem:'Confirma a senha',detalhe:'O roteador não respondeu na porta 8291. A senha não foi testada. Confira a rede ou VPN.'};}
  const marca=await pagina.locator('body').innerText();
  const titulo=await pagina.title();
  const imagem=await pagina.locator('img[alt*="ZTE" i],img[src*="zte" i]').count();
  if(!/zte|zxhn/i.test(marca+' '+titulo) && !imagem)throw new ErroConfiguracao('A página não foi identificada como ZTE. Nenhum login foi enviado.');
  if(await pagina.locator('input[id*="captcha" i]:visible,input[name*="captcha" i]:visible').count())throw new ErroConfiguracao('A tela exige CAPTCHA. Não foi feita tentativa automática de resolvê-lo.');
  const {senha,usuario}=await localizarCamposLogin(pagina);
  let botao=pagina.getByRole('button',{name:/^(login|log in|entrar|iniciar sessão|acessar)$/i});
  if(await botao.count()!==1)botao=pagina.locator('input[type="submit"]:visible');
  if(await botao.count()!==1)throw new ErroConfiguracao('O botão de login não foi identificado de forma única. Use Coletar tela.');
  await usuario.fill(login.usuario);await senha.fill(login.senha);await botao.click();
  await Promise.race([
    pagina.locator('#internet').waitFor({state:'visible',timeout:12000}),
    pagina.getByText(/Cuidado! Outro usuário está configurando/).waitFor({state:'visible',timeout:12000})
  ]).catch(()=>{});
  if(await pagina.getByText(/Cuidado! Outro usuário está configurando/).isVisible())return {status:'sessao_ocupada',mensagem:'Outro usuário está usando o roteador.',detalhe:'Encerre a outra sessão e tente novamente. A automação não força logout.'};
  if(!await pagina.locator('#internet').isVisible())return {status:'login_nao_confirmado',mensagem:'Confirma a senha',detalhe:'Não foi possível confirmar o login. Confira a senha ou eventuais mensagens no roteador.'};
  const aviso=pagina.locator('#sercurityNoticeOK');
  if(await aviso.isVisible())await aviso.click();
  return {status:'acesso_confirmado',mensagem:'Acesso confirmado',detalhe:'Login concluído. Nenhuma configuração foi aplicada.'};
}

export async function coletarTela(){
  if(!pagina || pagina.isClosed())throw new ErroConfiguracao('Primeiro clique em Verificar acesso para abrir o navegador.');
  const telas=[];
  for(const frame of pagina.frames()){
    try{
      const controles=await frame.locator('input,select,button,a[id]').evaluateAll(elementos=>{
        const nomesPermitidos=['Versão IP','Modo de aquisição','GUA','Gateway','PD','DNS1','DNS2','DNS3','Endereço IP','Máscara de sub-rede','Aplicar','Cancelar','Login','Entrar','Internet','WAN','Ethernet'];
        const visivel=e=>!!(e.getClientRects().length) && getComputedStyle(e).visibility!=='hidden';
        return elementos.filter(e=>e.type!=='hidden' && visivel(e)).map(e=>{
          const rotulo=[...(e.labels||[])].map(x=>x.textContent).join(' ')+' '+(e.closest('tr')?.innerText||'');
          return {tag:e.tagName.toLowerCase(),id:e.id||'',name:e.name||'',tipo:e.type||'',desabilitado:!!e.disabled,
            rotulos:nomesPermitidos.filter(nome=>rotulo.toLowerCase().includes(nome.toLowerCase())),
            opcoes:e.tagName==='SELECT'?[...e.options].map(o=>/^(IPv4|IPv6|IPv4\/v6|IPv4\/IPv6|Manual|Auto|Automático|Estático|DHCP|PPPoE)$/i.test(o.text.trim())?o.text.trim():'[opção omitida]'):undefined};
        });
      });
      const texto=await frame.locator('body').innerText();
      const modelo=texto.match(/ZXHN\s+H19[89]A(?:\s+V[\w.-]+)?/i)?.[0]||null;
      const firmware=texto.match(/\bV\d+(?:\.\d+)+(?:[A-Z0-9_.-]*)\b/i)?.[0]||null;
      // Nenhum valor digitado, cookie, token, HTML completo ou senha é exportado.
      telas.push({modelo,firmware,controles});
    }catch{/* Frames sem acesso ou sem formulário são ignorados. */}
  }
  if(!telas.some(t=>t.controles.length))throw new ErroConfiguracao('Nenhum controle visível foi encontrado. Abra a tela WAN antes de coletar.');
  return {formato:'zte-interface-v1',observacao:'Mapeamento somente de leitura, sem valores dos campos.',telas};
}
