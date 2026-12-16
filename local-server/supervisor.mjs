import {spawn} from 'node:child_process';
import {appendFile,stat,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const pasta=fileURLToPath(new URL('.',import.meta.url));
const registro=new URL('servico.log',import.meta.url);
async function registrar(mensagem){
  if((await stat(registro).catch(()=>({size:0}))).size>1048576)await writeFile(registro,'');
  await appendFile(registro,new Date().toISOString()+' '+mensagem+'\n').catch(()=>{});
}
async function ativo(){
  try{
    const r=await fetch('http://127.0.0.1:8791/api/status',{method:'POST',headers:{Origin:'http://127.0.0.1:8791','Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(2500)});
    return r.ok && (await r.json()).aplicativo==='zte-ipv6-local';
  }catch{return false;}
}
if(!await ativo()){
  let encerrando=false,filho;
  const parar=()=>{encerrando=true;filho?.kill();};
  process.on('SIGINT',parar);process.on('SIGTERM',parar);
  while(!encerrando){
    filho=spawn(process.execPath,['server.mjs'],{cwd:pasta,env:{...process.env,ZTE_HEADLESS:'1'},windowsHide:true,stdio:'ignore'});
    await registrar('Serviço iniciado.');
    await new Promise(resolve=>{filho.once('exit',resolve);filho.once('error',resolve);});
    if(encerrando)break;
    await registrar('Serviço interrompido; nova tentativa em 15 segundos.');
    await new Promise(resolve=>setTimeout(resolve,15000));
    if(await ativo())break;
  }
}
