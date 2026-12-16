import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {prepararPlano,executarPlano,ErroConfiguracao} from './plano.mjs';
import {AdaptadorZte} from './adaptador.mjs';
import {verificarAcesso,coletarTela,encerrarNavegador} from './inspecao.mjs';

const pasta=path.dirname(fileURLToPath(import.meta.url));
const porta=Number(process.env.ZTE_PORT??8791);
if(!Number.isInteger(porta)||porta<0||porta>65535)throw new Error('Porta local inválida.');
let ocupado=false;
const servidor=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const host=req.headers.host;
  const portaAtiva=servidor.address().port;
  if(![`127.0.0.1:${portaAtiva}`,`localhost:${portaAtiva}`].includes(host)){res.writeHead(403);return res.end();}
  const origem=req.headers.origin;
  const origemPermitida=origem===`http://${host}` || origem==='https://simuladordeconcurso.vercel.app';
  if(origem && origemPermitida){res.setHeader('Access-Control-Allow-Origin',origem);res.setHeader('Vary','Origin');}
  if(req.method==='OPTIONS'){
    if(!origemPermitida || req.headers['access-control-request-method']!=='POST'){res.writeHead(403);return res.end();}
    res.setHeader('Access-Control-Allow-Methods','POST');res.setHeader('Access-Control-Allow-Headers','Content-Type');res.writeHead(204);return res.end();
  }
  const url=new URL(req.url,`http://${host}`);
  try{
    if(req.method==='GET'){
      const arquivos={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
      if(!arquivos[url.pathname]){res.writeHead(404);return res.end();}
      const [nome,tipo]=arquivos[url.pathname];res.setHeader('Content-Type',tipo);return res.end(await readFile(path.join(pasta,'web',nome)));
    }
    if(req.method!=='POST'){res.writeHead(405);return res.end();}
    if(!origemPermitida || !/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')){res.writeHead(403);return res.end();}
    let corpo='';for await(const parte of req){corpo+=parte;if(Buffer.byteLength(corpo)>8192){res.writeHead(413);return res.end();}}
    let dados;try{dados=JSON.parse(corpo);}catch{throw new ErroConfiguracao('Dados inválidos.');}
    res.setHeader('Content-Type','application/json; charset=utf-8');
    if(url.pathname==='/api/status')return res.end(JSON.stringify({aplicativo:'zte-ipv6-local',status:'conectado',versao:'1.3.0',mensagem:'Servidor conectado',detalhe:'Pronto para aplicar IPv6 pela rede deste computador, sempre na porta 8291.'}));
    if(url.pathname==='/api/plano'){
      const plano=prepararPlano(dados);return res.end(JSON.stringify({modelos:plano.modelosPermitidos,porta:8291,ipv6:plano.ipv6,observacao:'H199A: GUA /64. O H198A V3.0.0C5_MUL fixa o GUA em /128.'}));
    }
    if(!['/api/acesso','/api/coletar','/api/aplicar'].includes(url.pathname)){res.writeHead(404);return res.end('{}');}
    if(ocupado){res.writeHead(409);return res.end(JSON.stringify({erro:'Aguarde a operação atual terminar.'}));}
    ocupado=true;
    try{
      if(url.pathname==='/api/aplicar'){
        const plano=prepararPlano(dados),adaptador=new AdaptadorZte();
        try{res.end(JSON.stringify(await executarPlano(plano,adaptador)));}
        finally{await adaptador.cancelar();await encerrarNavegador();}
      }else res.end(JSON.stringify(url.pathname==='/api/acesso'?await verificarAcesso(dados):await coletarTela()));
    }
    finally{ocupado=false;}
  }catch(erro){res.writeHead(erro instanceof ErroConfiguracao?400:500);res.end(JSON.stringify({erro:erro instanceof ErroConfiguracao?erro.message:'Não foi possível concluir a operação. Confira o navegador aberto e tente novamente.'}));}
});
servidor.on('error',erro=>{console.error(erro.code==='EADDRINUSE'?'A porta 8791 já está em uso. Feche a outra instância.':'Não foi possível iniciar a página local.');process.exitCode=1;});
servidor.listen(porta,'127.0.0.1',()=>console.log(`Abra http://127.0.0.1:${servidor.address().port}/ neste computador.`));
async function encerrar(){await encerrarNavegador();servidor.close(()=>process.exit(0));}
process.on('SIGINT',encerrar);process.on('SIGTERM',encerrar);
