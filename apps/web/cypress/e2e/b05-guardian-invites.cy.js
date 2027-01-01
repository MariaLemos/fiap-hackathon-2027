describe('B05 — convite real local e responsáveis equivalentes',()=>{
  const run=Date.now(), owner='b04-ui-b05-owner-'+run+'@example.com',guest='b04-ui-b05-guest-'+run+'@example.com';
  const password='Synthetic-B05-password-1!';
  const button=text=>text.startsWith('Acesso de ')?cy.get('button[aria-label="'+text+'"]'):cy.contains('button, [role="button"]',text);
  const input=label=>cy.get('input[aria-label="'+label+'"]');
  const signup=email=>{
    cy.visit('/cadastro');input('E-mail').type(email);input('Senha').type(password,{log:false});
    button('Criar conta').click();cy.contains('Confirme seu e-mail',{timeout:20000}).should('be.visible');
    cy.task('b04Fixture',{action:'confirm',email},{log:false,timeout:60000});
  };
  it('cria convite, confirma destinatário, aceita e compartilha família real',()=>{
    cy.viewport(1280,900);
    signup(guest);
    signup(owner);
    button('Voltar para entrar').click();input('E-mail').type(owner);input('Senha').type(password,{log:false});button('Entrar').click();
    cy.contains('Vamos começar sua família',{timeout:20000}).should('be.visible');
    input('Nome da família').type('Família B05');input('Seu nome').type('Responsável principal');button('Criar família').click();
    cy.contains('Perfis das crianças',{timeout:20000}).should('be.visible');
    button('Adicionar criança').click();input('Nome da criança').type('Criança B05');button('Cadastrar criança').click();button('Acesso de Criança B05').should('be.visible');
    cy.get('[data-testid="family-settings"]').click();cy.get('a[aria-label="Gerenciar responsáveis"]').click();
    cy.contains('Responsáveis de Família B05',{timeout:20000}).should('be.visible');
    input('E-mail do novo responsável').type(guest);button('Enviar convite').click();
    cy.contains('Convite enviado.',{timeout:20000}).should('be.visible');
    cy.contains(guest).should('be.visible');cy.contains('Aguardando aceite').should('be.visible');
    cy.injectAxe();cy.checkA11y('main');cy.screenshot('b05-coordenacao-1280');
    cy.task('b05InviteFixture',{action:'capture',email:guest},{log:false,timeout:60000}).then(result=>{
      // The issuer is still signed in and must not consume the recipient's invite.
      cy.request('/convite').its('headers').its('referrer-policy').should('eq','no-referrer');
      cy.visit('/convite#invite='+result.token,{log:false});
      cy.location('hash',{log:false}).should('eq','');
      cy.contains('Conta conectada: Responsável principal',{timeout:20000}).should('be.visible');
      input('E-mail do convite').should('not.exist');
      input('Código do convite').should(field=>expect(field.val()===result.token).to.eq(true));
      // A new link on the same page is scrubbed and must replace the previous draft.
      cy.window({log:false}).then(win=>{win.location.hash='invite='+('b'.repeat(64));});
      cy.location('hash',{log:false}).should('eq','');
      input('Código do convite').should(field=>expect(field.val()===('b'.repeat(64))).to.eq(true));
      cy.window({log:false}).then(win=>{win.location.hash='invite='+result.token;});
      cy.location('hash',{log:false}).should('eq','');
      input('Código do convite').should(field=>expect(field.val()===result.token).to.eq(true));
      // Browser without Navigation API must discard abandoned drafts on back.
      cy.visit('/convite',{onBeforeLoad(win){Object.defineProperty(win,'navigation',{value:undefined,configurable:true});}});
      input('Código do convite').should('have.value','');
      cy.window({log:false}).then(win=>{win.location.hash='invite='+('c'.repeat(64));});
      cy.location('hash',{log:false}).should('eq','');
      input('Código do convite').should(field=>expect(field.val()===('c'.repeat(64))).to.eq(true));
      cy.go('back');input('Código do convite').should('have.value','');
      cy.window({log:false}).then(win=>{win.location.hash='invite='+result.token;});
      cy.location('hash',{log:false}).should('eq','');
      input('Código do convite').should(field=>expect(field.val()===result.token).to.eq(true));
      input('Seu nome').type('Responsável convidado');button('Confirmar aceite').click();
      cy.contains('Não foi possível aceitar este convite.',{timeout:20000}).should('be.visible');
      cy.contains('Conta conectada: Responsável principal').should('be.visible');
      button('Usar outra conta').click();
      input('E-mail do convite').should('be.visible');
      input('Código do convite').should(field=>expect(field.val().length).to.eq(64));
      cy.visit('/convite');cy.viewport(320,640);
      cy.contains('Aceitar convite').should('be.visible');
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
      cy.screenshot('b05-aceite-erro-320');
      cy.visit('/convite#invite='+result.token,{log:false});
      cy.location('hash',{log:false}).should('eq','');
      cy.location('pathname').should('eq','/convite');
      input('Código do convite').should(field=>expect(field.val().length).to.eq(64));
      input('E-mail do convite').type(guest);input('Senha').type(password,{log:false});input('Seu nome').type('Responsável convidado');
      input('Código do convite').focus();cy.press(Cypress.Keyboard.Keys.ENTER);
    });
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
