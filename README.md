# Protheus Integration Lab — Monitor de Integrações REST

Projeto de portfólio que demonstra análise, diagnóstico e operação de integrações REST em um cenário empresarial inspirado no ecossistema TOTVS Protheus. A aplicação roda localmente, sem licença ERP, servidor externo, credenciais ou dependências de terceiros.

> **Transparência técnica:** este repositório é um laboratório independente. O adaptador Protheus é simulado; não existe conexão com uma instalação real do TOTVS Protheus, não são chamadas APIs oficiais e nenhum endpoint proprietário é presumido. Os registros são fictícios.

## O que demonstra

- Monitoramento de eventos de integração com filtros por status, entidade e texto.
- Diagnóstico do registro, payload JSON fictício e trilha de auditoria.
- Retentativa controlada de falhas recuperáveis, limite de tentativas e chave de idempotência.
- API HTTP local com validação, códigos de resposta e tratamento uniforme de erros.
- Separação entre domínio, armazenamento em memória e adaptador ERP simulado.
- Testes automatizados nativos do Node.js e workflow de CI no GitHub Actions.
- Interface responsiva, navegação por teclado e estados vazios/erro.

## Tecnologias

Node.js 20+, JavaScript ES Modules, HTTP nativo do Node.js, HTML5, CSS3, Fetch API e `node:test`. **Não há dependências npm de terceiros.**

## Executar localmente

Requisitos: Node.js 20 ou superior.

```bash
npm test
npm run check
npm start
```

Abra <http://localhost:4173>. O servidor escuta apenas em `127.0.0.1` por padrão. Para encerrar, use `Ctrl+C`.

## Cenário de demonstração

A base contém registros artificiais com combinações de sucesso, falha recuperável, processamento e fila de descarte. Selecione uma linha para ver seu contexto. Registros marcados como falha recuperável podem receber uma retentativa simulada; a resposta e a trilha de eventos ficam visíveis na interface.

A retentativa não transmite dados para um ERP. Ela executa uma transição determinística no adaptador local, apenas para demonstrar controle de fluxo e tratamento de falhas.

## API local

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/api/health` | Saúde do processo |
| GET | `/api/metrics` | Contagens por status |
| GET | `/api/integrations` | Lista; aceita `status` e `q` |
| GET | `/api/integrations/:id` | Detalhe, payload e eventos |
| POST | `/api/integrations/:id/retry` | Solicita retentativa; exige `Idempotency-Key` |

Exemplo:

```bash
curl http://127.0.0.1:4173/api/integrations
curl -X POST http://127.0.0.1:4173/api/integrations/INT-2026-0042/retry \
  -H "Idempotency-Key: demo-retry-0042-001"
```

A resposta POST informa que se trata de uma simulação. O servidor não implementa autenticação de usuário porque foi projetado apenas para loopback local; não o exponha publicamente sem implementar autenticação, autorização, TLS e controles operacionais adequados.

## Estrutura

```text
server/
  adapters/          adaptador Protheus simulado
  domain/            regras e transições de integração
  index.js           servidor HTTP e rotas
public/
  css/               identidade visual e responsividade
  js/                cliente HTTP e interface
  index.html         aplicação web
 tests/               testes de domínio e API
 docs/                arquitetura, limites e referências
```

## Limites conhecidos

- Não é produto oficial TOTVS, extensão ADVPL, conector homologado ou cliente Protheus.
- Não integra ambiente real, não implementa Basic/JWT/OAuth2 e não armazena credenciais.
- Dados e eventos ficam em memória e são reiniciados ao encerrar o processo.
- O projeto não certifica compatibilidade com versões ou configurações específicas de Protheus.
- As cargas JSON são inventadas para demonstração, não copiam tabelas, endpoints ou dados de clientes.

## Referências técnicas oficiais

- [TOTVS — APIs padrão disponíveis para uso no Protheus](https://centraldeatendimento.totvs.com/hc/pt-br/articles/56892099466771-Cross-Segmento-Backoffice-Linha-Protheus-SIGAATF-API-Como-consultar-as-APIs-disponiveis-para-uso)
- [TOTVS — Configuração básica REST do Protheus](https://centraldeatendimento.totvs.com/hc/pt-br/articles/56864133617683-Cross-Segmento-TOTVS-Backoffice-Linha-Protheus-ADVPL-Configura%C3%A7%C3%A3o-b%C3%A1sica-REST-do-protheus)
- [TOTVS — REST com segurança](https://centraldeatendimento.totvs.com/hc/pt-br/articles/56864958342675-Cross-Segmento-TOTVS-Backoffice-Linha-Protheus-ADVPL-REST-com-seguran%C3%A7a)
- [TOTVS — OAuth 2.0 no Protheus](https://centraldeatendimento.totvs.com/hc/pt-br/articles/56866760303379-Cross-Segmento-TOTVS-Backoffice-Linha-Protheus-ADVPL-oAuth-2-0)

---

# English overview

A self-contained Node.js lab for monitoring and diagnosing REST integration events in a fictional ERP scenario inspired by TOTVS Protheus. It includes a local HTTP API, a simulated adapter, retry/idempotency rules, audit events, a responsive operations interface and automated tests.

**This is not an official TOTVS product and does not connect to a real Protheus environment.** All records and adapter responses are synthetic. See the scope and limitations above before evaluating the project.
