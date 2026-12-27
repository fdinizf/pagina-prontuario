# pagina-prontuario

Aplicação web para explorar o catálogo de episódios e reproduzir os áudios da release `1.0`.

## Desenvolvimento

Sirva este diretório com um servidor HTTP estático e abra a raiz do projeto. O catálogo fica em `episodes.json`; os áudios são carregados da release deste repositório.

Execute os testes com:

```sh
node --test tests/*.test.js
```

Os testes também são executados automaticamente em pull requests e em atualizações de `main`.

A navegação do catálogo usa hash para funcionar também no caminho de subdiretório do GitHub Pages.
