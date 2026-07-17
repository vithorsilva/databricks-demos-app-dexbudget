

# Como criar o seu primeiro app?

1. Crie uma pasta em seu computador como `C:\apps\repos\app-demo-dex-budget`;
2. Abra o diretório no Visual Studio Code;
3. Instale o Databricks AI Tools

    ```bash
    databricks aitools install 
    ```
4. Acesse seu Databricks e crie um novo Lakebase com o nome `dex-demo-budget`, conforme imagens abaixo:
    - Adicione o nome do projeto (banco de dados):
        ![Criando um Lakebase](images/img001_lakebase_create.png)
    - Ao criá-lo, talvez o tamanho esteja superestimado, então reduza se necessário:
        ![Dimensione o Lakebase](images/img0002_lakebase_size1.png)
    - Reduza para o máximo, garantindo que o Scale to zero esteja ativado e com um tempo curto, por exemplo, 10 minutos:
        ![Dimensione o Lakebase](images/img003_lakebase_size2.png)

5. Vamos usar o AppKit da Databricks para acelerar o desenvolvimento, agora que o Lakebase já está criado;
6. Utilize o comando em seu terminal:
    ```bash
    databricks apps init
    ```
7. De um nome para sua aplicação, aqui faremos: 
    - app-budget
8. Marque apenas a opção do Lakebase;
9. Localize o Lakebase que acabou de criar, selecionando a branch e o database;
10. Adicione uma descrição como: Budget App by DEX
11. Seleciona sim para executar o deploy;
    ![App Init](images/img004_appinit.png)

12. Na próxima etapa `Run the app after creation?` marque `No, I'll run it later`, pois o npm run dev, gera problemas posteriormente com o lakebase de propriedade das tabelas;

13. A saída normalmente com Lakebase temos ainda um erro:
    ```text
    Validating project...
    ⏭️  Skipped Installing dependencies
    ✅ Generating types (1.7s)
    ✅ Running AST-grep lint (0.7s)
    ✅ Type checking (9.6s)
    ✅ Building (14.4s)
    ⏭️  Skipped Running tests
    ✅ All validation checks passed (26.4s)
    Deploying project...
    Error: no value assigned to required variable postgres_project. Variables are usually assigned in databricks.yml, and they can be overridden using "--var", the BUNDLE_VAR_postgres_project environment variable, or .databricks/bundle/<target>/variable-overrides.json

    ⚠ Deploy failed: exit status 1
    You can deploy manually with: databricks apps deploy
    ```

    A solução é abrir o arquivo app.yaml, neste caso, localizado em app-budget\databricks.yml, adicionando a linha:
    ```yaml
    postgres_project: projects/dex-demo-budget
    ```
    Ou seja, nesta seção do postgres, fica assim:
    ```yaml
    variables:
      postgres_project: projects/dex-demo-budget
      postgres_branch: projects/dex-demo-budget/branches/production
      postgres_database: projects/dex-demo-budget/branches/production/databases/databricks-postgres
    ```

14. Ajustado o arquivo, execute o deploy com o comando:

    ```bash
    cd .\app-budget\
    databricks apps deploy
    ```

15. Após deploy, teremos uma aplicação básica disponível, um _to-do_;

    ![alt text](images/img005_apponline.png)

    Teste a aplicação, isso é uma garantia que o lakebase está funcionando perfeitamente com a aplicação;

16. Agora vamos dar um upgrade neste projeto, com uma especificação completa para agora implementar e alcançar nosso objetivo;
17. Utilizarei o Claude Code, mas pode utilizar outra ferramenta de agente de inteligência artificial especializado em programação como Codex, Github Copilot ou outras;
18. Utilize o arquivo [spec_funcional_dex_budget](.sdd/spec_funcional_dex_budget.md) para isto;
19. Invoque o arquivo na ferramenta, por exemplo:
    ![Claude Code](images/img006_claudecode.png)
