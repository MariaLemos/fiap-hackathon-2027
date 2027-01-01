describe('B05 — fragmento de convite e histórico do navegador (tokens sintéticos, sem envio)',()=>{
  const tokenA='a'.repeat(64),tokenB='b'.repeat(64),tokenC='c'.repeat(64);
  const code=()=>cy.get('input[aria-label="Código do convite"]',{timeout:15000,log:false});
  const expectCode=value=>code().should(field=>expect(field.val()===value,'rascunho corresponde ao estado esperado').to.eq(true));
  const clean=()=>{
    cy.location('pathname',{timeout:10000}).should('eq','/convite');
    cy.location('hash',{timeout:10000,log:false}).should('eq','');
  };
  const openFragment=value=>{
    cy.window({log:false}).then(win=>{win.location.hash='invite='+value;});
    clean();expectCode(value);
  };
  it('captura e substitui fragmentos na mesma página e descarta ao voltar pelo histórico real',{pageLoadTimeout:30000},()=>{
    cy.viewport(320,640);
    cy.visit('/convite#invite='+tokenA,{log:false,timeout:30000});
    cy.get('meta[name=referrer]').should('have.attr','content','no-referrer');
    clean();expectCode(tokenA);
    let documentBefore;
    cy.window({log:false}).then(win=>{documentBefore=win.document;});
    openFragment(tokenB);openFragment(tokenC);
    cy.log('Fragmentos sintéticos substituídos; testar retorno');
    // Same-document History API traversal does not emit a new document load.
    // Do not use cy.go(), which can wait for a load that never occurs.
    cy.window({log:false}).then(win=>{win.history.back();});
    clean();expectCode('');
    cy.window({log:false}).should(win=>expect(win.document===documentBefore,'mesmo documento após retorno').to.eq(true));
    openFragment(tokenA);
  });
  it('fallback sem Navigation API descarta rascunho ao voltar e aceita novo fragmento',{pageLoadTimeout:30000},()=>{
    cy.viewport(320,640);
    cy.visit('/convite',{timeout:30000,onBeforeLoad(win){Object.defineProperty(win,'navigation',{value:undefined,configurable:true});}});
    cy.window({log:false}).should(win=>expect(win.navigation===undefined,'fallback ativo').to.eq(true));
    expectCode('');let documentBefore;
    cy.window({log:false}).then(win=>{documentBefore=win.document;});
    openFragment(tokenC);
    cy.log('Fragmento sintético no fallback; testar retorno');
    cy.window({log:false}).then(win=>{win.history.back();});
    clean();expectCode('');
    cy.window({log:false}).should(win=>expect(win.document===documentBefore,'mesmo documento no fallback').to.eq(true));
    openFragment(tokenA);
  });
});

describe('B05 — convite real local e responsáveis equivalentes',()=>{
  const run=Date.now(), owner='b04-ui-b05-owner-'+run+'@example.com',guest='b04-ui-b05-guest-'+run+'@example.com';
  const password='Synthetic-B05-password-1!';
  const button=text=>text.startsWith('Acesso de ')?cy.get('button[aria-label="'+text+'"]'):cy.contains('button, [role="button"]',text);
  const input=label=>cy.get('input[aria-label="'+label+'"]');
  const signup=email=>{
    cy.visit('/cadastro',{timeout:30000});input('E-mail').type(email);input('Senha').type(password,{log:false});
    button('Criar conta').click();cy.contains('Confirme seu e-mail',{timeout:20000}).should('be.visible');
    cy.task('b04Fixture',{action:'confirm',email},{log:false,timeout:60000});
  };
  // Failure screenshots of this journey could expose an invitation. Keep only
  // the explicit safe snapshots below; the token never enters a Cypress visit URL.
  it('cria convite, confirma destinatário, aceita e compartilha família real',{screenshotOnRunFailure:false,pageLoadTimeout:30000},()=>{
    cy.viewport(1280,900);
    cy.log('B05 real: preparar dois responsáveis confirmados');
    signup(guest);
    signup(owner);
    button('Voltar para entrar').click();input('E-mail').type(owner);input('Senha').type(password,{log:false});button('Entrar').click();
    cy.contains('Vamos começar sua família',{timeout:20000}).should('be.visible');
    input('Nome da família').type('Família B05');input('Seu nome').type('Responsável principal');button('Criar família').click();
    cy.contains('Perfis das crianças',{timeout:20000}).should('be.visible');
    button('Adicionar criança').click();input('Nome da criança').type('Criança B05');button('Cadastrar criança').click();button('Acesso de Criança B05').should('be.visible');
    cy.log('B05 real: emitir convite para destinatário confirmado');
    cy.get('[data-testid="family-settings"]').click();cy.get('a[aria-label="Gerenciar responsáveis"]').click();
    cy.contains('Responsáveis de Família B05',{timeout:20000}).should('be.visible');
    input('E-mail do novo responsável').type(guest);button('Enviar convite').click();
    cy.contains('Convite enviado.',{timeout:20000}).should('be.visible');
    cy.contains(guest).should('be.visible');cy.contains('Aguardando aceite').should('be.visible');
    cy.injectAxe();cy.checkA11y('main');cy.screenshot('b05-coordenacao-1280',{capture:'fullPage'});
    cy.log('B05 real: validar isolamento do convite em conta incorreta');
    cy.task('b05InviteFixture',{action:'capture',email:guest},{log:false,timeout:60000}).then(result=>{
      // The issuer is still signed in and must not consume the recipient's invite.
      const openRealInvite=()=>{
        cy.visit('/convite',{timeout:30000});
        input('Código do convite').should('be.visible');
        cy.window({log:false}).then(win=>{win.location.hash='invite='+result.token;});
        cy.location('hash',{timeout:10000,log:false}).should(hash=>expect(hash==='','fragmento removido').to.eq(true));
        input('Código do convite').should(field=>expect(field.val()===result.token,'código capturado sem expor valor').to.eq(true));
      };
      openRealInvite();
      cy.get('meta[name=referrer]').should('have.attr','content','no-referrer');
      cy.contains('Conta conectada: Responsável principal',{timeout:20000}).should('be.visible');
      input('E-mail do convite').should('not.exist');
      input('Seu nome').type('Responsável convidado');button('Confirmar aceite').click();
      cy.contains('Não foi possível aceitar este convite.',{timeout:20000}).should('be.visible');
      cy.contains('Conta conectada: Responsável principal').should('be.visible');
      button('Usar outra conta').click();
      input('E-mail do convite').should('be.visible');
      input('Código do convite').should(field=>expect(field.val()===result.token).to.eq(true));
      cy.log('B05 real: validar formulário vazio, senha incorreta e código inválido');
      cy.visit('/convite',{timeout:30000});cy.viewport(320,640);
      cy.contains('Aceitar convite').should('be.visible');
      input('Código do convite').should('have.value','');
      button('Confirmar aceite').click();
      input('Código do convite').should('have.attr','aria-invalid','true');
      cy.contains('Informe o código completo do convite.').should('be.visible');
      input('Seu nome').type('Responsável convidado');
      input('Código do convite').type('0'.repeat(64),{log:false});
      button('Confirmar aceite').click();
      input('E-mail do convite').should('have.attr','aria-invalid','true').should('be.focused');
      input('Senha').should('have.attr','aria-invalid','true');
      input('E-mail do convite').type(guest);input('Senha').type('synthetic-wrong-password',{log:false});
      button('Confirmar aceite').click();
      cy.contains('E-mail ou senha incorretos.',{timeout:20000}).should('be.visible');
      input('Senha').should('have.attr','aria-invalid','true').should('be.focused').clear().type(password,{log:false});
      button('Confirmar aceite').click();
      cy.contains('Não foi possível aceitar este convite.',{timeout:20000}).should('be.visible');
      input('Código do convite').should('have.attr','aria-invalid','true').should('be.focused').then(field=>{
        expect(field.attr('aria-describedby')).to.be.a('string').and.not.be.empty;
      });
      cy.location('pathname').should('not.eq','/adulto/familia');
      cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
      cy.injectAxe();cy.checkA11y('main');
      cy.screenshot('b05-aceite-erro-320',{capture:'fullPage'});
      cy.log('B05 real: aceitar o convite válido na conta destinatária');
      openRealInvite();
      cy.location('pathname').should('eq','/convite');
      input('E-mail do convite').type(guest);input('Senha').type(password,{log:false});input('Seu nome').type('Responsável convidado');
      input('Código do convite').focus();cy.press(Cypress.Keyboard.Keys.ENTER);
    });
    cy.log('B05 real: confirmar família compartilhada e equivalência das permissões');
    cy.location('pathname',{timeout:20000}).should('eq','/adulto/familia');
    cy.contains('Responsável convidado').should('be.visible');button('Acesso de Criança B05').should('be.visible');
    button('Adicionar criança').click();input('Nome da criança').type('Irmão B05');button('Cadastrar criança').click();button('Acesso de Irmão B05').should('be.visible');
    cy.get('[data-testid="family-settings"]').click();cy.get('a[aria-label="Gerenciar responsáveis"]').click();
    // Compact coordination content can extend beyond its scroll viewport.
    cy.contains('Responsável principal').scrollIntoView();
    cy.contains('Responsável principal').should('be.visible');
    cy.contains('Responsável convidado (você)').scrollIntoView();
    cy.contains('Responsável convidado (você)').should('be.visible');
    cy.get('main').should('be.visible');cy.injectAxe();cy.checkA11y('main');
  });
});
