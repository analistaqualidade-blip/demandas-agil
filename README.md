# Controle de Demandas — Padrão IEP (PWA + Cloud Firestore)

Aplicação Web Progressiva (**PWA**) para gestão ágil de solicitações e demandas, evoluída a partir do arquivo único original para uma arquitetura modular pronta para instalação em computador e celular, sincronização em tempo real com **Cloud Firestore** e funcionamento **offline**.

## Principais Melhorias Implementadas

- **PWA Instalável (Botão "Baixar / Instalar App")**:
  - `manifest.webmanifest`, `sw.js` (Service Worker com suporte offline e cache de assets), ícones próprios (`192x192`, `512x512` e maskable) e atalho rápido para "Nova Demanda".
  - Botão dedicado no cabeçalho que aciona o prompt nativo de instalação no Chrome/Edge/Android ou exibe instruções passo a passo no iOS (Safari).
- **Migração para Cloud Firestore (`public/js/db.js`)**:
  - Persistência offline nativa (`persistentLocalCache`) para continuar trabalhando mesmo sem internet e sincronizar automaticamente ao reconectar.
  - Tela no próprio app (**Firebase**) para colar o `firebaseConfig` do Console do Firebase, além de suporte a edição direta em `public/js/firebase-config.js`.
  - Fallback automático para `localStorage` caso o app seja aberto antes de configurar o Firebase.
- **Prioridades e Alertas de Prazo**:
  - Níveis de prioridade (`Baixa`, `Média`, `Alta`, `Urgente`), indicador de `% Concluído`, contador clicável de **Atrasadas** e badges automáticos (`Atrasada (Xd)`, `Vence hoje`, `Vence em Xd`).
- **Visão em Cards + Quadro Kanban**:
  - Alternância instantânea entre grade de **Cards** e quadro **Kanban** com arrastar e soltar (drag-and-drop) entre colunas.
- **Histórico de Andamentos**:
  - Timeline por demanda registrando criação, mudanças de status e comentários/retornos da equipe.
- **Link Compartilhável de Solicitações (`public/solicitar.html`)**:
  - Botão **Link Solicitação** no cabeçalho gera/copia um link para que qualquer colaborador da organização envie pedidos com **Nome**, **Setor** e **Descrição da alteração**.
  - Cada envio cria um card automaticamente com a data de criação e status **A solicitar**, permitindo definir a prioridade diretamente no card do painel.
- **Relatórios e Backup**:
  - Exportação da visualização filtrada em **CSV (compatível com Excel)**, layout de **Impressão / PDF** e **Backup/Restauração em JSON**.
- **Tema Escuro (Dark Mode) e Atalhos**:
  - Alternador de tema claro/escuro, filtro por setor e ordenação, atalhos `N` (nova demanda) e `/` (buscar), além de botão flutuante (FAB) no mobile.

---

## Como Testar Localmente

> **Importante:** Navegadores só habilitam **PWA / Service Worker** e módulos ES quando acessados via `http://localhost` ou `https://` (não via duplo clique `file://`).

Na pasta raiz do projeto (`Demandas Ágil`), execute:

```bash
python -m http.server 8080 --directory public
```

Depois abra no navegador: **http://localhost:8080**

---

## Como Conectar ao Cloud Firestore

1. Acesse o [Console do Firebase](https://console.firebase.google.com/) e abra seu projeto (ou crie um novo).
2. No menu lateral, vá em **Build > Firestore Database** e clique em **Criar banco de dados** (Modo de produção).
3. Na aba **Regras** do Firestore, cole o conteúdo do arquivo [`firestore.rules`](./firestore.rules) deste projeto e clique em **Publicar**.
4. Em **Configurações do Projeto > Seus apps**, crie/selecione um app **Web (`</>`)** e copie o objeto `firebaseConfig`.
5. No aplicativo, clique no botão **Firebase** no cabeçalho, cole o `firebaseConfig` e clique em **Salvar e Conectar** (ou preencha os campos diretamente em `public/js/firebase-config.js` para toda a equipe já abrir conectado).

---

## Como Publicar Online no GitHub Pages (HTTPS Grátis)

O projeto já inclui o workflow [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) configurado para publicar a pasta `public/` automaticamente:

1. Antes do primeiro envio, preencha o `DEFAULT_FIREBASE_CONFIG` em `public/js/firebase-config.js` (para que todos da organização acessem o mesmo banco Cloud Firestore).
2. Crie um repositório no GitHub (por exemplo, `demandas-agil`) e envie os arquivos na branch `main`:
   ```bash
   git add .
   git commit -m "Versao inicial Controle de Demandas PWA"
   git remote add origin https://github.com/SEU_USUARIO/demandas-agil.git
   git push -u origin main
   ```
3. No repositório no GitHub, acesse **Settings > Pages**, em **Build and deployment > Source** selecione **GitHub Actions**.
4. Após o workflow finalizar (~30s), os links públicos estarão no ar:
   - **Painel de Gestão:** `https://SEU_USUARIO.github.io/demandas-agil/`
   - **Link Compartilhável de Solicitação:** `https://SEU_USUARIO.github.io/demandas-agil/solicitar.html`

> Alternativamente, também é possível publicar via Firebase Hosting (`npx -y firebase-tools@latest deploy`) ou Netlify/Vercel apontando para `public/`.
