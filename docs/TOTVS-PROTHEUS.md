# Notas de integração — TOTVS Protheus

Este documento separa fatos da documentação pública daquilo que o laboratório simula.

## Referências oficiais consultadas em 11/12/2026

- A Central TOTVS orienta consultar as APIs padrão disponíveis pelo catálogo `https://api.totvs.com.br/`; quando o catálogo não atende à necessidade, a documentação aponta a possibilidade de desenvolver integração própria usando REST do Protheus e AdvPL.
- A orientação de configuração REST cita componentes como `HTTPJOB`, `HTTPREST`, `HTTPV11` e `HTTPURI`; a configuração concreta depende do ambiente e da versão.
- O material de segurança da TOTVS recomenda medidas como HTTPS, restrição de IP/CORS e controle das APIs disponíveis. A documentação consultada também descreve mecanismos de autenticação, que precisam ser avaliados conforme o cenário real.
- O artigo de OAuth 2.0 no Protheus descreve o fluxo baseado em JWT para autenticação de APIs REST.

## O que o laboratório implementa

A aplicação simula eventos, falhas, respostas e retentativas. Os nomes de campos dos fixtures são um contrato didático próprio. Não representam uma API oficial, tabela do ERP ou payload homologado.

## O que seria necessário para uma integração real

1. Confirmar produto, release, módulos e configuração do ambiente do cliente.
2. Descobrir no catálogo oficial qual API cobre o requisito e validar o contrato/versionamento.
3. Confirmar URL, empresa/filial/tenant, autenticação e permissões com a equipe responsável.
4. Definir mapeamento, validação, idempotência, timeout, limites de taxa e política de retentativa.
5. Implementar um adaptador real com credenciais gerenciadas fora do código e logs sem segredos/dados sensíveis.
6. Validar em ambiente de homologação autorizado antes de qualquer produção.

Nenhum desses passos foi executado contra um ERP neste projeto.
