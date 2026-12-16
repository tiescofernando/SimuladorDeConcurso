# Servidor IPv6 deste computador

Código do serviço instalado em C:\xampp8.3\zte-ipv6, fora do htdocs.
A página pública /v6 chama a API de loopback 127.0.0.1:8791 pelo navegador.
O serviço não exige que o operador execute comandos a cada uso. Ele inicia
oculto no login do usuário do Windows por HKCU Run (SimuladorConcursoIPv6).
O supervisor reinicia o processo se ele terminar inesperadamente.

O computador deve estar ligado, com o usuário conectado e acesso à rede/VPN
dos clientes. O navegador pode pedir permissão para acessar o serviço local.
Outros computadores não usam este servidor pelo endereço 127.0.0.1.

Somente a origem https://simuladordeconcurso.vercel.app e a própria página
local podem chamar a API pelo navegador. A porta não é exposta na LAN.
As senhas são derivadas do código em memória; não se grava dados de clientes.
Após cada aplicação, a automação cancela edições não salvas e encerra a
própria sessão. Não força a saída de outro usuário conectado ao roteador.

Compatibilidade validada: H199A V9.1.0P2_MUL e V9.1.0P3N2_MUL (GUA /64) e H198A V3.0 / V3.0.0C5_MUL (GUA /128 fixo), WAN única IP
roteada, gateway calculado sobre a rede /64 informada. Porta 8291 fixa para todos.
Outros firmwares precisam de validação antes de habilitar gravações. O prefixo com quatro blocos recebe ::/64 automaticamente.

Esta pasta não é copiada para dist nem publicada pelo build do site.
Para manutenção: após mudar o código, atualize a pasta do serviço e reinicie
somente o processo server.mjs; o supervisor fará a recuperação automática.
Testes do núcleo e adaptador: node --test plano.test.mjs adaptador.test.mjs
O teste server.test.mjs usa uma porta temporária, sem interromper o serviço.

Desativação: remova somente o valor SimuladorConcursoIPv6 em HKCU Run e
encerre os processos node.exe cujo caminho é C:\xampp8.3\zte-ipv6\runtime\node.exe.
