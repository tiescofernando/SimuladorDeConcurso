import { isIP } from 'node:net';

export class ErroConfiguracao extends Error {}

function ipv6Inteiro(endereco) {
  if (isIP(endereco) !== 6 || endereco.includes('.')) throw new ErroConfiguracao('Informe um IPv6 válido.');
  const partes = endereco.split('::');
  const esquerda = partes[0] ? partes[0].split(':') : [];
  const direita = partes[1] ? partes[1].split(':') : [];
  const grupos = partes.length === 2 ? [...esquerda, ...Array(8-esquerda.length-direita.length).fill('0'), ...direita] : esquerda;
  return grupos.reduce((n, grupo) => (n << 16n) | BigInt('0x' + grupo), 0n);
}

function formatarIpv6(numero) {
  const grupos = Array.from({length:8}, (_,i) => ((numero >> BigInt((7-i)*16)) & 65535n).toString(16));
  let inicio=-1, tamanho=0;
  for (let i=0;i<8;) {
    if (grupos[i] !== '0') { i++; continue; }
    let fim=i; while(fim<8 && grupos[fim]==='0')fim++;
    if(fim-i>tamanho){inicio=i;tamanho=fim-i;} i=fim;
  }
  if(tamanho<2)return grupos.join(':');
  return grupos.slice(0,inicio).join(':')+'::'+grupos.slice(inicio+tamanho).join(':');
}

function lerCidr(valor, nome) {
  if (typeof valor !== 'string') throw new ErroConfiguracao(`Informe ${nome}.`);
  const partes=valor.trim().toLowerCase().split('/');
  if(partes.length>2 || (partes[1] !== undefined && !/^\d{1,3}$/.test(partes[1])))throw new ErroConfiguracao(`${nome}: máscara inválida.`);
  const tamanho=partes[1]===undefined?64:Number(partes[1]);
  if(tamanho<1 || tamanho>128)throw new ErroConfiguracao(`${nome}: máscara deve estar entre 1 e 128.`);
  const numero=ipv6Inteiro(partes[0]);
  if((numero >> 125n)!==1n)throw new ErroConfiguracao(`${nome}: utilize um endereço global unicast (2000::/3).`);
  const mascara=((1n << 128n)-1n) ^ ((1n << BigInt(128-tamanho))-1n);
  return {endereco:formatarIpv6(numero),numero,tamanho,rede:numero & mascara};
}

export function prepararPlano(entrada) {
  if(!entrada || typeof entrada !== 'object')throw new ErroConfiguracao('Dados inválidos.');
  const codigo=String(entrada.codigo ?? '').trim();
  const ipCliente=String(entrada.ipCliente ?? '').trim();
  if(!/^\d{1,20}$/.test(codigo))throw new ErroConfiguracao('Informe o código numérico do cliente.');
  if(isIP(ipCliente)!==4)throw new ErroConfiguracao('Informe o IPv4 do roteador, sem porta ou caminho.');
  const gua=lerCidr(entrada.ipv6,'IPv6 (GUA)');
  let prefixo=typeof entrada.prefixo==='string'?entrada.prefixo.trim():entrada.prefixo;
  if(typeof prefixo==='string' && /^(?:[a-f0-9]{1,4}:){3}[a-f0-9]{1,4}(?:\/64)?$/i.test(prefixo))prefixo=prefixo.replace(/\/64$/,'')+'::/64';
  const pd=lerCidr(prefixo,'Prefixo delegado (PD)');
  if(gua.tamanho>126)throw new ErroConfiguracao('A regra de gateway ::1 exige uma rede IPv6 com máscara até /126.');
  if(pd.numero!==pd.rede)throw new ErroConfiguracao('Informe o endereço de rede do prefixo PD, com os bits de host zerados.');
  const gateway=formatarIpv6(gua.rede+1n);
  if(gua.numero===gua.rede+1n || gua.numero===gua.rede)throw new ErroConfiguracao('O IPv6 do cliente não pode ser o endereço da rede nem o gateway ::1.');
  return {
    codigo,ipCliente,url:`http://${ipCliente}:8291/`,modelo:'ZXHN H198A',modelosPermitidos:['ZXHN H198A','ZXHN H199A'],
    ipv6:{versao:'IPv4/v6',modo:'Manual',gua:gua.endereco,mascaraGua:gua.tamanho,gateway,pd:pd.endereco,mascaraPd:pd.tamanho,dns:['2001:4860:4860::8888',gateway,'2001:4860:4860::8844']}
  };
}

export function credenciais(codigo) {
  if(!/^\d{1,20}$/.test(codigo))throw new ErroConfiguracao('Código inválido.');
  return {usuario:'multipro',senha:'Senha'+codigo+'@'};
}

// Nunca retorna sucesso somente porque o botão Aplicar foi acionado.
export async function executarPlano(plano, adaptador) {
  try {
    await adaptador.entrar(plano.url,credenciais(plano.codigo));
  } catch (erro) {
    if(erro?.status==='sessao_ocupada')return {status:'sessao_ocupada',mensagem:'Outro usuário está usando o roteador.',detalhe:erro.message};
    if(erro?.status==='firmware_nao_validado')return {status:'firmware_nao_validado',mensagem:'Firmware ainda não suportado.',detalhe:erro.message};
    return {status:'acesso_falhou',mensagem:'Confirma a senha',detalhe:erro?.code==='ETIMEDOUT'?'O roteador não respondeu; a senha não pôde ser verificada.':erro instanceof ErroConfiguracao?erro.message:'Não foi possível concluir o acesso ao roteador.'};
  }
  const antes=await adaptador.lerWan();
  if(!(plano.modelosPermitidos||[plano.modelo]).includes(antes.modelo))throw new ErroConfiguracao('O modelo detectado não corresponde ao adaptador.');
  if(antes.ipv6Ativo && (antes.modoIpv6==='Auto' || (isIP(antes.gua)===6 && isIP(antes.pd)===6)))return {status:'ja_configurado',mensagem:'IPV6 configurado'};
  if(antes.ipv6Ativo && antes.modoIpv6!=='Manual')throw new ErroConfiguracao('Não foi possível confirmar o modo IPv6 existente. Nenhuma alteração foi aplicada.');
  const parametros=adaptador.ajustarPlano?await adaptador.ajustarPlano(plano.ipv6):plano.ipv6;
  await adaptador.preencherIpv6(parametros);
  const preparado=await adaptador.lerWan();
  if(JSON.stringify(antes.ipv4)!==JSON.stringify(preparado.ipv4))throw new ErroConfiguracao('IPv4 foi alterado no formulário. Aplicação cancelada.');
  if(!await adaptador.confereIpv6(parametros))throw new ErroConfiguracao('Os campos IPv6 não correspondem ao plano. Aplicação cancelada.');
  await adaptador.aplicar();
  await adaptador.recarregar();
  if(!await adaptador.confereIpv6(parametros))throw new ErroConfiguracao('Não foi possível confirmar que o IPv6 foi salvo.');
  const depois=await adaptador.lerWan();
  if(JSON.stringify(antes.ipv4)!==JSON.stringify(depois.ipv4))throw new ErroConfiguracao('A configuração IPv4 mudou após a aplicação. Verifique o roteador.');
  return {status:'configurado',mensagem:'IPV6 configurado com sucesso.',detalhe:`GUA /${parametros.mascaraGua} e PD /${parametros.mascaraPd} conferidos após salvar.`};
}
