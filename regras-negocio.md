# Regras de negócio — Estudos

> Plataforma (auth, roles, isolamento): `D:/Projetos/ehs_microservices/regras-negocio.md`.
> O produto usa dois serviços: `study` (projetos, notas, foco) e `tasks` (tarefas).

## Marca

- Nome exibido na web e no app: **Estudos**. O nome antigo "StudyFlow" não é mais usado
  em UI (só o pacote interno `com.studyflow.app` e chaves de config mantêm o identificador).
- Web (sidebar e landing) e app (drawer) exibem "Desenvolvido por EHS Solutions".

## Acesso

- Login com `app: STUDY` (role `STUDY`). Recursos adicionais já vinculados ao usuário
  usam o mesmo escopo.
- Cadastro exige **CPF válido** (11 dígitos, máscara `000.000.000-00` no web e no app) e
  único. O backend valida os dígitos e a unicidade: CPF inválido responde **400** e CPF já
  cadastrado responde **409** (`CPF já cadastrado`); os clientes normalizam para 11
  dígitos e exibem a `message` do backend. O cadastro responde **202** genérico (inclusive
  para e-mail já existente), sem `data`; os clientes não exigem `data` na resposta. No
  cadastro é opcional vincular uma conta Google enviando `tokenGmail` (ID token); conflitos
  respondem 400 (token inválido) ou 409 (conta Google já vinculada a outro usuário).
- Login, `/users/auth/me` e resposta de senha trazem `cpf`, `googleLinked` e `googleEmail`.
- Login com Google (ID token no lugar de e-mail/senha) **não cria conta**: sem vínculo
  responde **401** com `Conta Google não vinculada. Entre com e-mail e senha e vincule o
  Google no seu perfil.` Os clientes mostram essa orientação e **não** tratam esse 401 como
  sessão expirada (o `401` de login/cadastro não expira a sessão).
- Perfil/conta Google (web e app): exibe CPF (somente leitura), estado do vínculo
  (`googleEmail` quando houver) e permite vincular (`POST /users/auth/google/link`, body
  `{ "tokenGmail": "<ID token>" }`) e desvincular com confirmação
  (`DELETE /users/auth/google/unlink`). Após vincular/desvincular, o estado do usuário é
  atualizado a partir de `/users/auth/me`. Conflitos de vínculo respondem 409; o
  desvínculo sem senha definida responde 409 com `Defina uma senha antes de desvincular o
  Google: a conta ficaria sem método de acesso` — os clientes exibem a mensagem do backend.

## Tarefas

- Tipos: `UNIQUE` (data final), `DAILY` (todo dia), `WEEKLY` (dias fixos da semana),
  `MONTHLY` (dia fixo do mês) e `WEEKLY_GOAL` (meta de conclusões por semana).
- Status: `PENDING`, `WORKING`, `DONE`, `DELAYED`, `DELETED`.
- Toda tarefa nasce `PENDING`; `DELAYED` **não** é escolhido pelo usuário:
  - `UNIQUE` com data final vencida e status `PENDING` vira `DELAYED`;
  - `WORKING` e `DONE` nunca são sobrescritos;
  - tarefas recorrentes (`DAILY`, `WEEKLY`, `MONTHLY`, `WEEKLY_GOAL`) nunca atrasam.
  - Estender o prazo faz a tarefa voltar para `PENDING`.
- `UNIQUE` concluída guarda a data de conclusão; reabrir limpa essa data.
- Tarefas recorrentes não têm "concluída para sempre": cada dia concluído é um registro
  de conclusão (um por dia). Marcar `DONE` cria o registro do dia, `PENDING` remove,
  `WORKING` só limpa o dia; `DELAYED` é inválido.
- `WEEKLY` usa dias ISO (1 = segunda … 7 = domingo) e só pode ser concluída nos dias
  configurados.
- `MONTHLY` usa o dia do mês (1..31); em meses mais curtos vale o último dia
  (ex.: dia 31 em fevereiro ⇒ 28/29).
- `WEEKLY_GOAL` pode ser concluída em qualquer dia; a semana começa na segunda. Enquanto a
  meta não é atingida, a tarefa aparece pendente em todos os dias da semana; ao atingir,
  as pendências dos demais dias somem e só ficam visíveis os dias concluídos. Na semana
  seguinte o progresso zera.
- A data de conclusão não pode estar no futuro nem fora do intervalo início/fim.
- Os clientes **sempre** enviam `completionDate` explícito com o dia escolhido (mesmo em
  recorrente sem intervalo): sem ele o servidor usaria o "hoje" dele, que perto da
  meia-noite (UTC) pode ser o dia seguinte e jogar a conclusão de domingo na semana
  seguinte. A semana do calendário e das metas começa na segunda em todos os clientes.
- Data de início padrão = hoje. A listagem padrão cobre hoje até +7 dias.
- A tarefa pode referenciar projeto/etapa (opcional, por UUID entre serviços).
- Detalhes: texto livre (até 2000 caracteres) para anotações e links de aulas; a listagem
  mostra até 3 linhas e URLs `http(s)` viram links clicáveis no web e no app. Enviar texto
  vazio na edição limpa o campo; omitir o campo mantém o valor.
- "Prazo" na listagem/tela de tarefas só aparece quando existe `endDate`; sem ele (recorrentes sem
  fim) a tela mostra "Criado em" com `createdDate`.
- Exclusão é soft delete (`DELETED`).

## Estatísticas de tarefas recorrentes

- `DAILY`, `WEEKLY` e `MONTHLY`: conta apenas os dias agendados; falhas são os dias
  passados sem conclusão (o dia de hoje ainda não conta como falha). A adesão é
  `concluídos até hoje / dias agendados até hoje`.
- `WEEKLY_GOAL`: avalia semanas fechadas (meta atingida = semana ok, senão falha) e mostra
  o progresso da semana corrente separadamente.
- O painel considera os últimos 30 dias e respeita o filtro por projeto. Numa recorrente sem
  `endDate` a janela vai até hoje (o fim é aberto), então todos os dias desde o início contam.


## Projetos e cursos, etapas e versões

- O mesmo cadastro atende projetos e cursos; não há campo de tipo e os textos da UI dizem
  "projeto ou curso".
- Projeto ou curso tem título, status, orientador, link opcional, etapas e versões.
- O link é opcional e serve para a página do curso/projeto: o back aparara os espaços, limpa
  quando vazio e completa com `https://` quando o usuário digita sem esquema (máx. 500
  caracteres). Na edição, omitir o campo preserva o link; enviar vazio limpa.
- Ao cadastrar um curso, pode-se informar só a quantidade de módulos: os clientes criam
  etapas numeradas ("Módulo 1", "Módulo 2"…) em uma única chamada
  (`POST /project/stage/bulk`, até 50) e o usuário renomeia os títulos depois na tela do
  projeto. A numeração usa o idioma ativo no momento da criação.
- Toda etapa pode ser renomeada mantendo o estado de conclusão; a edição reenvia
  `done` junto com o novo título.
- Etapa tem nome e "concluída". O progresso do projeto considera etapas e tarefas: é o
  percentual inteiro de `(etapas concluídas + tarefas concluídas) / (etapas + tarefas)`, então
  uma tarefa pendente segura o percentual mesmo com a etapa já concluída. Recorrentes contam
  como concluídas quando o dia atual está concluído. Sem etapas nem tarefas, o progresso é 0.
- O progresso é calculado no serviço `study` (consulta as tarefas do usuário no serviço de
  tarefas); o web e o Android só exibem o valor devolvido pela API. A listagem, o detalhe e a
  criação/edição de etapa devolvem o percentual atualizado (`projectProgress` na etapa). Se o
  serviço de tarefas estiver indisponível, o progresso cai para as etapas concluídas.
- Versão tem título e prazo; no app Android o prazo é sinalizado como `OVERDUE` quando já
  passou e `SOON` até 3 dias.
- Ordenação de tarefas por status (aguardando → em andamento → concluída) e depois nome.

## Notas e foco

- Pastas contêm notas (excluir a pasta remove as notas) e podem ter subpastas em um único
  nível (subpastas não aceitam novas subpastas; `FolderRequestDTO.parentId` define a pasta
  pai na criação). Excluir uma pasta pai apaga em cascata as subpastas e todas as notas
  delas. `GET /notes/folders` retorna as pastas raiz com as subpastas aninhadas
  (`subfolders` e `parentId`).
- A nota pode mudar de pasta: `PUT /notes/{id}` aceita `folderId` opcional (validado como
  pasta do mesmo usuário); no web a troca é por arrastar a nota até a pasta, no Android por
  "Mover para…".
- Sessões de foco registram título, minutos e data de conclusão.
- O Pomodoro tem foco, intervalo e descanso longo configuráveis (minutos e ciclos). As
  preferências são salvas por aparelho (localStorage no web, SharedPreferences no Android)
  e valem a partir do próximo ciclo.
- O dashboard considera a semana de segunda a domingo e devolve até 10 tarefas e as 5
  notas mais recentes.

## Flashcards (repetição espaçada)

- Um deck tem nome e descrição opcional e pertence ao usuário; o cartão tem frente e verso
  e pertence a um deck (excluir o deck exclui os cartões).
- Todo cartão nasce para revisão imediata (`dueDate` = agora) com intervalo 0, fator de
  facilidade 2,5 e zero repetições.
- A revisão é feita no servidor (SM-2 simplificado): "errei" (`again`) zera as repetições,
  coloca o intervalo em 1 dia e reduz o fator de facilidade em 0,2 (mínimo 1,3); "acertei"
  (`good`) avança 1 dia na primeira repetição, 3 dias na segunda e depois
  `intervalo × fator` arredondado; o fator sobe 0,05 a cada acerto. O próximo vencimento é
  sempre calculado no servidor a partir de agora.
- `GET /flashcards/due` devolve os cartões vencidos do usuário (até um instante opcional);
  os decks expõem `dueCount` para a fila de estudo.
- Cada cartão pode ter no máximo um áudio, representado só pelos metadados de um arquivo do
  Google Drive do usuário (`provider`, `fileId`, nome, MIME e tamanho); os bytes continuam no
  Drive e o serviço não guarda token de terceiros. `PUT` sem `audio` preserva o áudio,
  `PUT` com `audio` troca os metadados e a remoção é explícita em
  `DELETE /flashcards/cards/{id}/audio`.
- O áudio precisa ser `GOOGLE_DRIVE`, ter MIME de áudio da whitelist e tamanho maior que zero
  e até 50 MB (limite configurável do serviço); violação responde 400.
- Todas as operações são limitadas ao usuário do token (`user_id`).

## Simulado por IA

- `POST /simulations/generate` recebe `folderIds` e/ou `noteIds`, `questionCount` (1–20) e
  `difficulty` (easy/medium/hard).
- O serviço carrega as notas do usuário nas pastas/notas indicadas (sem duplicar); marcar
  uma pasta pai inclui automaticamente as notas das subpastas dela, e subpastas também podem
  ser selecionadas individualmente. Monta um
  contexto de até ~12 mil caracteres e pede à Groq um JSON com título e questões de múltipla
  escolha (4 alternativas, índice correto, explicação e nota-fonte). Exige `GROQ_API_KEY`
  configurada no serviço `study`.
- O parsing descarta questões malformadas e limita o resultado a 20 questões. O simulado é
  gerado sob demanda e não é persistido (não há histórico de tentativas).

## Revisão ABNT

- `POST /review/analyze` recebe um PDF ou Word `.docx` (multipart `file`, até 20 MB) e
  `POST /review/analyze-url` recebe `{ "url": "..." }`; o texto é extraído e analisado na
  hora, sem persistir o documento.
- Links públicos em HTML e Google Docs são aceitos (o Google Docs é convertido para
  exportação `.docx`). `.doc` antigo, PDF protegido, documento sem texto extraível e links
  inacessíveis retornam erro 400 com mensagem amigável.
- A análise é determinística e observa elementos do texto: título, resumo, introdução,
  objetivos, conclusão/considerações finais, seção de referências, citações no padrão
  autor-ano, referências com ano e em ordem alfabética, numeração de seções, parágrafos
  identificáveis, uso moderado da primeira pessoa e volume mínimo de texto.
- A resposta traz título, contagem de palavras/caracteres, trecho inicial, verificações
  (com dica quando falham), referências classificadas como "Válida" ou "Atenção" e uma
  lista de sugestões. Não há comparação com base externa (não é detecção de plágio).

## Limites do plano gratuito e créditos avulsos

- Plano gratuito: **1 revisão ABNT por mês** (compartilhada entre `POST /review/analyze` e
  `POST /review/analyze-url`) e **1 simulado por mês** (`POST /simulations/generate`).
  A cota é mensal por usuário e o mês/fuso são os do backend (`GET /study/credits` expõe
  `month` e `timeZone`).
- Excedente: cada uso além da cota gratuita consome **1 crédito avulso** de **R$ 5,00**
  (`creditPriceCents: 500`), compartilhado entre revisão ABNT e simulado, sem expiração.
  O crédito só é consumido quando a ação é concluída com sucesso.
- `ADMIN` tem uso ilimitado e não consome cota nem crédito; os clientes não oferecem
  compra para `ADMIN`.
- `GET /study/credits` (envelope `DefaultResponse`, JWT normal) devolve
  `{ month, timeZone, admin, features: { abntReview: { used, limit }, simulation: { used, limit } }, creditsBalance, creditPriceCents }`.
  O web mostra cota/saldo na revisão ABNT, no simulado e no perfil; o Android mostra no
  perfil (com pull-to-refresh e erro amigável com tentativa novamente).
- Cota esgotada e sem créditos: a ação responde **HTTP 402** fora do envelope, com
  `{"code":"PLAN_LIMIT_EXCEEDED","feature":"abntReview"|"simulation","limit":<n>,"current":<n|null>,"message":"<pt-BR>"}`
  e **não é executada**. Os clientes preservam o status 402 e exibem modal/diálogo de
  limite com a `message` do backend (ou fallback amigável), sem mostrar o erro genérico da
  ação. No web, se houver crédito disponível o modal orienta tentar novamente e permite
  atualizar o status; se o saldo for 0, oferece **Comprar crédito (R$ 5,00)**. No Android
  o diálogo global abre o site no navegador externo (a compra não acontece no app).
- Compra: `POST /study/credits/purchase` (body opcional `{ returnUrl?: string }`) cria a
  sessão Stripe e devolve `{ paymentId, url, amountCents, currency, status }`; o cliente
  abre `url` no navegador. O endpoint nunca responde 402; indisponibilidade de
  `payments`/Stripe responde 503 e falha do Stripe 502, com `message` no corpo (o web
  mostra a mensagem ou fallback amigável). No web a compra também fica disponível fora do
  402 no painel de créditos para antecipação; o `returnUrl` é a URL atual com
  `?credits=return`.
- Retorno do pagamento no web: ao voltar para `?credits=return` (ou recarregar), o cliente
  limpa o parâmetro preservando o hash, revalida `GET /study/credits` e mostra sucesso se
  `creditsBalance > 0` (liberando refazer a ação). Se o saldo ainda estiver 0, mostra que a
  confirmação está pendente e oferece **Atualizar**; a revalidação seguinte troca para
  sucesso quando o crédito aparecer (o callback interno `payments` → `study` pode atrasar).
- No Android, `studyflow.siteBaseUrl` (`STUDYFLOW_SITE_BASE_URL`) define a base do site
  usada nos links externos (ex.: compra em `/app/study/#/profile`); sem configuração, cai
  para a mesma base da API como os demais links do app.

## Não implementado (não usar como regra)

- Notas/nota por disciplina, boletim ou cálculo de média: não existe entidade de
  disciplina nem nota no backend.
