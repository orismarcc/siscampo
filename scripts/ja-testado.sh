#!/usr/bin/env bash
# Diz se o conteúdo atual (a árvore do git, não o commit) já passou em TODAS as
# verificações. O registro é o artefato "testado-<árvore>", guardado no fim dos
# testes. Só vale se a rodada inteira terminou com sucesso.
# O repositório é público: registro vindo de cópia de outra pessoa não vale.
# Qualquer erro responde "nao": na dúvida, testa de novo. Nunca derruba a rodada.
set -u

arvore=$(git rev-parse 'HEAD^{tree}') || arvore=''
testado=nao

if [ -n "$arvore" ]; then
  rodadas=$(gh api "repos/$GITHUB_REPOSITORY/actions/artifacts?name=testado-$arvore&per_page=20" \
    --jq '.artifacts[] | select(.expired | not) | .workflow_run.id') || rodadas=''
  for id in $rodadas; do
    r=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$id" --jq '[.path, .status, .conclusion, .head_repository.full_name] | join(" ")') || r=''
    if [ "$r" = ".github/workflows/verificacoes.yml completed success $GITHUB_REPOSITORY" ]; then
      testado=sim
      echo "::notice::Este código já passou em todos os testes (rodada $id). Nada a repetir."
      break
    fi
  done
fi

[ "$testado" = sim ] || echo "::notice::Sem registro de teste para este código. Rodando todos os testes."
echo "testado=$testado" >> "$GITHUB_OUTPUT"
