# Arquitetura

## Fluxo

1. A interface consulta `/api/metrics` e `/api/integrations`.
2. O usuário seleciona um registro; o cliente consulta o detalhe com payload e eventos.
3. Quando permitido, a interface envia `POST /retry` com `Idempotency-Key`.
4. O serviço de domínio verifica o estado, a possibilidade de retentativa, o limite de tentativas e a chave idempotente.
5. O adaptador em memória simula o envio e devolve um resultado determinístico.
6. O serviço atualiza estado e trilha de auditoria; a interface recarrega os dados.

## Limites de confiança

O servidor liga em `127.0.0.1`, serve apenas os próprios arquivos estáticos e não habilita CORS. Não recebe credenciais, não faz chamadas de saída e não grava payload em disco. As respostas incluem cabeçalhos básicos de segurança. O corpo das requisições possui limite de tamanho.

## Estados

- `SUCCESS`: processamento concluído.
- `FAILED_RETRYABLE`: falha simulada com possibilidade de retentativa.
- `PROCESSING`: processamento em andamento (estado de demonstração).
- `DEAD_LETTER`: registro encerrado após falha/limite operacional.

Retentativa só é permitida para `FAILED_RETRYABLE` e abaixo do limite configurado. A mesma chave idempotente retorna a resposta anterior sem executar a operação novamente.

## Persistência

O estado vive em memória e é reconstruído a partir dos fixtures JSON em cada inicialização. Isso mantém o laboratório previsível e sem dependência de banco. Não é uma arquitetura de produção.
