import {isIP} from 'node:net';
import {ErroConfiguracao} from './plano.mjs';
import {verificarAcesso,paginaAtual} from './inspecao.mjs';

const seletor=id=>'[id="'+id+'"]';
// IDs observados no H198A V3.0, firmware V3.0.0C5_MUL.
export class AdaptadorZte {
  constructor(){this.pagina=null;this.indice=null;this.salvou=false;}
  campo(nome){return this.pagina.locator(seletor(nome+':'+this.indice));}
  async entrar(url,login){
    const codigo=login.senha.slice(5,-1);
    const r=await verificarAcesso({codigo,ipCliente:new URL(url).hostname});
    if(r.status!=='acesso_confirmado')throw Object.assign(new ErroConfiguracao(r.detalhe),{status:r.status});
    this.pagina=paginaAtual();
    await this.validarFirmware();
    await this.abrirWan();
  }
  async validarFirmware(){
    const titulo=await this.pagina.title();
    const texto=await this.pagina.locator('body').innerText();
    if(!/^ZXHN H198A V3\.0$/.test(titulo.trim()) || !texto.includes('V3.0.0C5_MUL'))throw new ErroConfiguracao('Firmware ainda não validado para aplicação automática. Use Verificar acesso e Coletar tela. Nenhuma alteração foi enviada.');
  }
  async abrirWan(){
    await this.pagina.locator('#internet').click();
    await this.pagina.locator('#internetConfig').waitFor({state:'visible'});
    await this.pagina.locator('#internetConfig').click();
    const conexoes=this.pagina.locator('[id^="topLine_Internet:"]');
    await conexoes.first().waitFor({state:'visible'});
    if(await conexoes.count()!==1)throw new ErroConfiguracao('Há mais de uma conexão WAN. Aplicação automática cancelada para evitar alterar a conexão errada.');
    this.indice=(await conexoes.getAttribute('id')).split(':')[1];
    const nome=this.campo('WANCName');
    if(!await nome.isVisible())await this.pagina.locator(seletor('instName_Internet:'+this.indice)).click();
    await nome.waitFor({state:'visible'});
    const modo=await this.campo('mode').evaluate(e=>e.value);
    const link=await this.campo('linkMode').evaluate(e=>e.value);
    if(modo!=='route' || link!=='IP')throw new ErroConfiguracao('Esta automação exige uma conexão IP em modo Roteamento.');
  }
  async lerWan(){
    const versao=await this.campo('IpMode').evaluate(e=>e.value);
    const ipv4=await this.pagina.locator(seletor('template_Internet_'+this.indice)).evaluate(root=>{
      const nomes=/^(WANCName|mode|Servlist_.*|MTU|linkMode|Addressingtype|IPAddress[0-3]|SubnetMask[0-3]|GateWay[0-3]|DNS[123][0-3]|Vlan.*|VLAN.*):/;
      return Array.from(root.querySelectorAll('input,select')).filter(e=>nomes.test(e.id)).map(e=>({id:e.id,valor:e.value,marcado:['radio','checkbox'].includes(e.type)?e.checked:undefined})).sort((a,b)=>a.id.localeCompare(b.id));
    });
    const ler=async nome=>await this.campo(nome).count()?this.campo(nome).evaluate(e=>e.value):'';
    return {modelo:'ZXHN H198A',ipv6Ativo:versao==='Both'||versao==='IPv6',gua:await ler('Gua1'),pd:await ler('Pd'),ipv4};
  }
  async ajustarPlano(p){
    if(p.mascaraGua!==64)throw new ErroConfiguracao('Neste firmware informe GUA com a rede /64 para calcular o gateway; a máscara WAN fixa será /128.');
    return {...p,mascaraGua:128};
  }
  async preencherIpv6(p){
    await this.campo('IpMode').selectOption('Both');
    await this.campo('IPv6AcquireMode').selectOption('Manual');
    await this.campo('Gua1').waitFor({state:'visible'});
    const mascara=await this.campo('Gua1PrefixLen').evaluate(e=>({valor:e.value,somenteLeitura:e.readOnly}));
    if(!mascara.somenteLeitura || Number(mascara.valor)!==p.mascaraGua)throw new ErroConfiguracao('Máscara GUA diverge do firmware validado. Aplicação cancelada.');
    for(const [nome,valor] of Object.entries({Gua1:p.gua,Gateway6:p.gateway,Pd:p.pd,PdLen:String(p.mascaraPd),Dns1v6:p.dns[0],Dns2v6:p.dns[1],Dns3v6:p.dns[2]}))await this.campo(nome).fill(valor);
  }
  async confereIpv6(p){
    const ler=nome=>this.campo(nome).evaluate(e=>e.value);
    if(await ler('IpMode')!=='Both'||await ler('IPv6AcquireMode')!=='Manual')return false;
    for(const [nome,valor] of Object.entries({Gua1:p.gua,Gateway6:p.gateway,Pd:p.pd,Dns1v6:p.dns[0],Dns2v6:p.dns[1],Dns3v6:p.dns[2]})){
      const atual=await ler(nome);
      if(isIP(atual)!==6 || new URL('http://['+atual+']/').hostname!==new URL('http://['+valor+']/').hostname)return false;
    }
    return Number(await ler('Gua1PrefixLen'))===p.mascaraGua && Number(await ler('PdLen'))===p.mascaraPd;
  }
  async aplicar(){
    this.salvou=true; // Não repete Aplicar, mesmo se houver timeout após o clique.
    const resposta=this.pagina.waitForResponse(r=>r.request().method()==='POST' && new URL(r.url()).origin===new URL(this.pagina.url()).origin,{timeout:20000});
    await this.campo('Btn_apply_internet').click();
    if((await resposta).status()>=400)throw new ErroConfiguracao('O roteador retornou erro ao salvar. Confira a tela antes de tentar novamente.');
  }
  async recarregar(){
    // Alguns firmwares recolhem o formulário após salvar; releia a página.
    await this.pagina.waitForLoadState('networkidle',{timeout:20000});
    await this.pagina.reload({waitUntil:'domcontentloaded',timeout:20000});
    await this.validarFirmware();
    await this.abrirWan();
  }
  async cancelar(){
    if(!this.salvou && this.pagina && this.indice!==null)await this.campo('Btn_cancel_internet').click().catch(()=>{});
  }
}
