# Ping-Pong — 1 contra 1

Base do Play de Todas adaptada para ping-pong: todos contra todos, melhor de 3, 5
ou 7 (sets de 11), fila de partidas por mesa, ranking do dia (vitórias) e do mês
(pontos), força Elo com queda por falta, ficha de cada jogador com gráfico e
confrontos.

- Sem banco e sem login: tudo fica no celular de quem anota (localStorage). Na
  primeira abertura vem o histórico do play de 11/10/2026 (`src/historico.json`,
  copiado das antigas tabelas `pp_*` do Supabase do Play de Todas, que não são
  mais usadas). "💾 Cópia" salva um arquivo e abre a cópia em outro celular.
- `npm run dev` · `npm test` · `npm run build`. Push na `main` publica no GitHub Pages.
- Pontos do mês: sets do vencedor − sets do perdedor (mínimo 1); quem perde não pontua.
