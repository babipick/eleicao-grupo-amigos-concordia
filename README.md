# Eleição Grupo Amigos de Concórdia — versão final

98 participantes/candidatos: unidades 01–25 e 27–99.
Unidades 26 e 100 foram excluídas. Protocolo, Tufão e Tramontina (sec.) não votam.

## O que esta versão resolve
- banco PostgreSQL persistente (não usa SQLite);
- 1 voto por unidade;
- identificação do eleitor por nome/apelido + unidade;
- lista com os 98 candidatos;
- painel administrativo protegido por senha;
- acompanhamento de participação e apuração;
- voto armazenado sem nome/unidade na tabela de votos.

## Variáveis de ambiente
DATABASE_URL = URL do PostgreSQL
ADMIN_PASSWORD = senha do painel
PORT = opcional; a hospedagem normalmente fornece.

## Atenção sobre sigilo
O banco mantém separadas a tabela de participantes e a tabela de votos. O servidor não grava nome/unidade no registro do voto. Ainda assim, isto não é uma eleição criptograficamente anônima: o administrador da infraestrutura deve ser considerado capaz de ver logs/horários. Para uma eleição formal com exigência jurídica de anonimato, é necessária arquitetura criptográfica/auditoria específica.

## Publicação
A aplicação pode ser publicada em um serviço Node/Express conectado a um PostgreSQL. Não coloque a senha administrativa nem a DATABASE_URL no código do GitHub.
