# Controle Financeiro Pessoal

Projeto de uma aplicação para organizar ganhos, gastos, contas a pagar e valores a receber de outras pessoas. A proposta é começar com uma aplicação web em JavaScript, PostgreSQL e Docker e, futuramente, evoluir para um aplicativo para celular.

**Status em desenvolvimento.** A versão web já inclui painel responsivo, movimentações, contas a pagar e a receber e cadastro de pessoas. A lista de planejamento abaixo ainda inclui itens parcialmente implementados.

No painel, o período selecionado filtra receitas, despesas e resultado. O saldo acumulado considera o saldo inicial e todas as movimentações até a data final. Contas pendentes e últimas movimentações aparecem independentemente do filtro. Use o ícone de olho para ocultar os valores na tela.

## Objetivo

Centralizar o controle financeiro pessoal para responder a perguntas como:

- Quanto dinheiro recebi e quanto gastei neste mês?
- Qual é meu saldo registrado?
- Quem me deve, por qual motivo e quanto falta receber?
- Quais contas preciso pagar e quando vencem?
- Quais compromissos já estão atrasados?

## Tecnologias planejadas

| Camada | Tecnologias | Finalidade |
| --- | --- | --- |
| Interface web | HTML, CSS e JavaScript | Formulários, consultas e painel responsivo |
| Backend | Node.js e Express, com JavaScript | API e regras do sistema |
| Banco de dados | PostgreSQL | Armazenamento de registros e relacionamentos |
| Ambiente | Docker e Docker Compose | Executar aplicação e banco em containers |
| Versionamento | Git e GitHub | Histórico do desenvolvimento |
| Aplicativo futuro | Tecnologia a definir; React Native é uma possibilidade | Interface móvel consumindo a mesma API |

## Funcionalidades planejadas

### Ganhos e receitas

- [ ] Cadastrar entradas de dinheiro, como salário, trabalho eventual e vendas.
- [ ] Informar descrição, categoria, valor e data do recebimento.
- [ ] Consultar, editar e excluir lançamentos, com regras para preservar vínculos com contas liquidadas.
- [ ] Filtrar receitas por período e categoria.
- [ ] Mostrar o total recebido no período.

### Gastos e despesas

- [ ] Cadastrar saídas de dinheiro, como alimentação, transporte e lazer.
- [ ] Informar descrição, categoria, valor e data do pagamento.
- [ ] Consultar, editar e excluir lançamentos, com regras para preservar vínculos com contas liquidadas.
- [ ] Filtrar despesas por período e categoria.
- [ ] Mostrar o total gasto no período.

### Quem me deve — contas a receber

- [ ] Cadastrar a pessoa que deve um valor.
- [ ] Registrar motivo, valor e vencimento previsto, quando houver.
- [ ] Listar valores pendentes por pessoa.
- [ ] Marcar uma conta como recebida e registrar a data efetiva.
- [ ] Identificar contas vencidas e ainda não recebidas.
- [ ] Consultar o histórico de recebimentos por pessoa.

### O que preciso pagar — contas a pagar

- [ ] Cadastrar compromissos e a pessoa ou empresa que receberá o pagamento.
- [ ] Informar descrição, valor, categoria e vencimento.
- [ ] Mostrar contas pendentes, pagas e canceladas.
- [ ] Identificar contas vencidas e ainda não pagas.
- [ ] Marcar uma conta como paga e registrar a data efetiva.
- [ ] Consultar próximos vencimentos.

### Painel e consultas

- [ ] Exibir receitas, despesas e saldo registrado do período.
- [ ] Separar valores efetivamente movimentados dos valores previstos.
- [ ] Mostrar o total pendente a pagar e a receber.
- [ ] Aplicar filtros por mês, categoria, pessoa e situação.
- [ ] Apresentar mensagens para listas vazias, validações e falhas de operação.

## Regras financeiras da primeira versão

1. Receitas e despesas realizadas representam dinheiro que efetivamente entrou ou saiu.
2. Cadastrar uma conta pendente a pagar ou a receber não altera o saldo realizado.
3. Confirmar o pagamento de uma conta gera uma despesa vinculada. Confirmar um recebimento gera uma receita vinculada.
4. Uma conta já liquidada não pode gerar outro lançamento pela repetição da mesma confirmação.
5. A liquidação e a criação do lançamento devem ocorrer na mesma transação do banco: ambas são concluídas ou nenhuma é aplicada.
6. Na primeira versão, a liquidação será integral. Pagamentos parciais e parcelamentos ficam para uma etapa posterior.
7. Contas pendentes ou canceladas não entram no cálculo do saldo realizado. Atraso é calculado a partir do vencimento e da situação pendente.
8. Valores serão positivos; o tipo do lançamento indicará entrada ou saída. O banco utilizará `NUMERIC` com duas casas decimais, e os cálculos deverão preservar a precisão decimal, sem depender de operações monetárias com ponto flutuante binário do JavaScript.
9. Editar ou excluir um lançamento vinculado a uma conta liquidada exigirá uma operação consistente de correção ou estorno, sem deixar a conta marcada como paga ou recebida indevidamente.
10. A primeira versão considerará uma única moeda: real brasileiro (BRL).

### Exemplo ilustrativo

Se uma pessoa deve R$ 150,00, esse valor aparece em **a receber**, mas ainda não compõe o saldo realizado. Quando o recebimento for confirmado, a conta será liquidada e uma receita de R$ 150,00 será registrada uma única vez.

### Cálculos do painel

- **Resultado do período:** receitas realizadas no período menos despesas realizadas no período.
- **Saldo registrado acumulado:** saldo inicial informado mais todas as receitas realizadas, menos todas as despesas realizadas até a data consultada.
- **A pagar:** soma dos valores de contas pendentes de pagamento.
- **A receber:** soma dos valores de contas pendentes de recebimento.

O saldo registrado reflete somente os dados cadastrados. Não haverá integração bancária automática na primeira versão.

## Organização inicial dos dados

Modelo proposto, sujeito a ajustes durante a implementação:

| Entidade | Informações principais |
| --- | --- |
| Categorias | Nome, tipo de uso e identificação |
| Pessoas | Nome e observações opcionais; usadas como devedores e destinatários de pagamentos |
| Lançamentos | Tipo, descrição, valor, data efetiva, categoria e eventual vínculo com uma conta liquidada |
| Contas a pagar | Destinatário, descrição, valor, vencimento, categoria, situação e data de pagamento |
| Contas a receber | Devedor, descrição, valor, vencimento opcional, categoria, situação e data de recebimento |
| Configuração financeira | Saldo inicial e data de referência |

Os relacionamentos e as restrições deverão impedir lançamentos duplicados de uma mesma liquidação e proteger o histórico financeiro.

## Arquitetura proposta

A interface web fará requisições HTTP à API Node.js. A API validará os dados, aplicará as regras de negócio e consultará o PostgreSQL. O navegador não terá acesso direto ao banco nem às suas credenciais.

O desenvolvimento começará localmente, em etapas, para compreender cada parte do código. O banco será executado em Docker desde o início. Depois, a API também ganhará seu Dockerfile e será incluída no Docker Compose, com um volume para persistir os dados do PostgreSQL.

## Etapas de desenvolvimento

### Etapa 1 — Preparação e banco

- [ ] Criar a pasta e iniciar o projeto Node.js.
- [ ] Configurar variáveis de ambiente e `.gitignore`.
- [ ] Subir o PostgreSQL com Docker Compose.
- [ ] Criar o modelo inicial do banco e versionar as alterações de estrutura.
- [ ] Conectar a API ao PostgreSQL.

### Etapa 2 — Receitas, despesas e categorias

- [ ] Criar operações de cadastro, consulta, edição e exclusão.
- [ ] Validar datas, valores e campos obrigatórios.
- [ ] Implementar filtros e resumo dos valores realizados.
- [ ] Testar as rotas pelo Postman.

### Etapa 3 — Pessoas, contas a pagar e a receber

- [ ] Cadastrar pessoas e compromissos financeiros.
- [ ] Implementar liquidação integral com geração de lançamento vinculado.
- [ ] Evitar confirmações duplicadas.
- [ ] Consultar pendências, atrasos e próximos vencimentos.
- [ ] Testar saldo, liquidação, cancelamento e operações de correção.

### Etapa 4 — Interface web

- [ ] Criar telas responsivas em HTML, CSS e JavaScript.
- [ ] Integrar formulários e listagens à API.
- [ ] Construir o painel de resumo financeiro.
- [ ] Apresentar resultados e erros de forma clara.

### Etapa 5 — Organização e execução completa

- [ ] Organizar as regras de negócio separadamente das rotas HTTP.
- [ ] Adicionar testes das regras e da integração com o banco.
- [ ] Criar a imagem Docker da API e integrar os serviços no Compose.
- [ ] Documentar instalação, execução, backup e restauração.
- [ ] Usar dados fictícios em demonstrações e imagens do portfólio.

### Etapa 6 — Evolução para aplicativo

- [ ] Implementar autenticação e autorização antes do acesso remoto a dados pessoais.
- [ ] Separar os registros por usuário e testar esse isolamento.
- [ ] Disponibilizar a API por HTTPS em ambiente adequado.
- [ ] Criar uma interface móvel que reutilize a API e suas regras financeiras.
- [ ] Adicionar lembretes de vencimento, com permissão do usuário.
- [ ] Estudar uma versão instalável da interface web (PWA) e avaliar a necessidade de um aplicativo móvel dedicado.
- [ ] Avaliar sincronização e tratamento de conflitos caso seja incluído uso sem conexão.

## Melhorias futuras

- Pagamentos e recebimentos parciais, com histórico de cada baixa.
- Parcelamento de compromissos.
- Receitas e despesas recorrentes.
- Metas de economia e limites de gastos por categoria.
- Gráficos e comparações entre períodos.
- Exportação de relatórios em CSV ou PDF.
- Múltiplas contas financeiras e transferências internas, sem tratá-las como receitas ou despesas.

## Privacidade e dados

O projeto lidará com informações financeiras pessoais. As credenciais ficarão em variáveis de ambiente, com o arquivo `.env` fora do Git. Um `.env.example` documentará a configuração usando valores fictícios.

A primeira versão será para uso local. Acesso remoto exigirá autenticação, autorização, HTTPS e isolamento dos dados. Backups e testes de restauração deverão fazer parte da preparação para uso contínuo. Nenhum dado financeiro real será incluído no repositório ou nas demonstrações.

## Execução

As instruções e os comandos de execução serão adicionados conforme os arquivos e as etapas forem implementados e testados. Neste momento, este repositório documenta o planejamento do projeto.

## Autor

João Gabriel Ferreira Silva.

Projeto pessoal para estudar desenvolvimento web com JavaScript, modelagem de dados com PostgreSQL e execução de serviços com Docker, preparando uma futura evolução para aplicativo.
