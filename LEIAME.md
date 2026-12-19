# Ninho de Rato Player

Roda de escuta da Ninho de Rato Records. Qualquer pessoa entra só com um nome e o usuário do ListenBrainz, sem conta no Claude. O site mostra:

- **Roda:** o álbum da vez, com a capa vinda do Cover Art Archive. Cada um dá uma nota de 0 a 10 e aparece a média.
- **Quem está ouvindo:** o que cada um está tocando no Spotify agora.
- **Contador de reproduções:** as músicas mais ouvidas por você e pela turma (7 dias, 30 dias, 1 ano, sempre).
- **Conversa:** mensagens da turma. Cada mensagem leva junto o que a pessoa estava ouvindo.
- **Gestão transparente:** as 8 bandas mais ouvidas por cada pessoa nos últimos 7 dias, com a contagem de plays.
- **Histórico:** ranking dos álbuns que já passaram pela roda.

Antes de configurar, o site já abre em **modo demonstração**, com dados de exemplo.

---

## Como funciona por dentro

- **ListenBrainz:** lê o que cada pessoa ouve. É gratuito e aberto (da MetaBrainz, a mesma do MusicBrainz). Cada um conecta o Spotify ao ListenBrainz uma única vez, e ele registra tudo, com ou sem o site aberto. Ler esses dados não pede chave nem senha. O Last.fm ficou de fora porque, desde 1º de dezembro de 2026, chaves novas da API dele exigem assinatura Pro.
- **Firebase** (do Google, grátis): guarda as notas, os álbuns, a conversa e os perfis. Cada pessoa entra com um login anônimo automático. As regras do banco garantem que ninguém mexe na nota, na mensagem ou no perfil de outra pessoa.
- **GitHub Pages:** hospeda o site de graça. O blog mostra o site embutido numa página.

O login do Spotify direto no site ficou de fora de propósito. Desde 2026, apps de pessoa física no Spotify só aceitam 5 usuários, cadastrados à mão.

---

## Passo 1 · Firebase (10 min)

1. Abra **https://console.firebase.google.com**, clique em **Criar um projeto** e dê o nome `ninho-de-rato-player`. Pode desligar o Google Analytics.
2. No menu da esquerda, vá em **Criação › Authentication › Vamos começar**. Na aba **Método de login**, escolha **Anônimo**, ative e salve.
3. Ainda em Authentication, abra a aba **Configurações › Domínios autorizados**, clique em **Adicionar domínio** e coloque `SEUUSUARIO.github.io`.
4. Vá em **Criação › Firestore Database › Criar banco de dados**.
   - Local: **southamerica-east1 (São Paulo)**
   - Modo: **produção**
5. Na aba **Regras** do Firestore, apague tudo, cole o conteúdo do arquivo `firestore.rules` e clique em **Publicar**.
6. Clique na engrenagem **⚙ › Configurações do projeto**. Em **Seus apps**, clique no ícone **</>** (Web), dê um apelido e registre. Não precisa marcar o Hosting.
7. Vai aparecer um bloco `firebaseConfig`. Copie dele os valores de `apiKey`, `authDomain`, `projectId` e `appId`.

## Passo 2 · Preencher o `config.js`

Abra o `config.js` e cole a apiKey:

```js
window.NINHO_CONFIG = {
  firebase: {
    apiKey: "…",
    authDomain: "ninho-de-rato-player.firebaseapp.com",
    projectId: "ninho-de-rato-player",
    appId: "…"
  }
};
```

Essa chave pode ficar pública: quem protege o banco são as regras do Firebase.

## Passo 3 · Colocar no ar com o GitHub Pages (5 min)

1. No GitHub, crie um repositório **público** chamado `ninho-de-rato-player`.
2. Clique em **Add file › Upload files** e envie todos os arquivos desta pasta (`index.html`, `app.js`, `config.js`, `style.css`, `logo.png`, `espinhos.svg`). O `LEIAME.md`, o `firestore.rules` e o `blogger.html` podem ir junto, não atrapalham.
3. Vá em **Settings › Pages**. Em *Build and deployment*, escolha **Deploy from a branch**, depois **main** e **/ (root)**, e salve.
4. Em um ou dois minutos, o site fica em **https://SEUUSUARIO.github.io/ninho-de-rato-player/**.

## Passo 4 · Colocar no blog

1. No Blogger, vá em **Páginas › Nova página** e dê o título `PLAYER`.
2. Troque o editor para **Visualização em HTML** (o ícone `< >`).
3. Cole o conteúdo do arquivo `blogger.html`, trocando `SEUUSUARIO` pelo seu usuário do GitHub (aparece 3 vezes). Publique.
4. Para a página aparecer no menu preto (BLOG, SOBRE, EQUIPE…), vá em **Layout**, edite o gadget **Páginas** e marque a página PLAYER.

Dentro do blog, o player esconde o próprio cabeçalho e o fundo de espinhos, porque o blog já tem os dois, e a altura se ajusta sozinha.

---

## Para a turma entrar

1. Criar uma conta grátis no MusicBrainz: **https://musicbrainz.org/register**
2. Entrar em **https://listenbrainz.org** com essa conta e, em **Configurações › Serviços de música**, conectar o Spotify.
3. Abrir o player, colocar o nome e o usuário do ListenBrainz e pronto.

## Bom saber

- **Cada pessoa fica guardada no navegador em que entrou.** Num celular novo, ou depois de limpar os dados do navegador, é só entrar de novo com o mesmo ListenBrainz. As notas antigas continuam no histórico, mas ficam com o perfil anterior.
- **Use sempre o mesmo endereço.** O site direto e a página do blog guardam o login separado. Quem alternar entre os dois vai precisar entrar nos dois.
- **Capas:** vêm do Cover Art Archive, pelo ListenBrainz. Discos muito pequenos podem não ter capa cadastrada, e aí aparece a arte desenhada no lugar.
- **Contador:** 7 e 30 dias são contados na hora a partir das escutas; 1 ano e sempre vêm das estatísticas do ListenBrainz, recalculadas por ele uma vez por dia. Conta tudo desde que a pessoa conectou o Spotify.
- **Tocando agora:** a importação do Spotify no ListenBrainz registra a música depois que ela toca, então o "ouvindo agora" pode ter alguns minutos de atraso.
- **Custo:** o plano grátis do Firebase (Spark) aguenta com folga uma turma desse tamanho.
