# Ping-Pong — 1 contra 1

Base do Play de Todas adaptada para ping-pong: todos contra todos, melhor de 3, 5
ou 7 (sets de 11), fila de partidas por mesa, ranking do dia (vitórias) e do mês
(pontos), força Elo com queda por falta, ficha de cada jogador com gráfico e
confrontos.

- Sem login: quem tem o link anota (vários celulares ao mesmo tempo). Os dados
  ficam num arquivo só no Vercel Blob privado do projeto (`api/dados.js`): cada
  celular grava com a etiqueta (ETag) do arquivo em que se baseou e, se outro
  gravou no meio, refaz por cima. Placar lançado não é trocado por outro celular;
  só o "↩️ Desfazer este placar" tira. O banco começa pelo histórico de 11/10/2026
  (`src/historico.json`, das antigas tabelas `pp_*` do Supabase do Play de Todas,
  que não são mais usadas).
- `npm run dev` (sem servidor: tudo fica no navegador) · `npm test` · `npm run build`.
  Push na `main` publica em https://pingpong-casa.vercel.app.
- Pontos do mês: sets do vencedor − sets do perdedor (mínimo 1); quem perde não pontua.
