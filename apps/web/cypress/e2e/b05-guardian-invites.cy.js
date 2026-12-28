describe('B05 — convite real local e responsáveis equivalentes',()=>{
  const run=Date.now(), owner='b04-ui-b05-owner-'+run+'@example.com',guest='b04-ui-b05-guest-'+run+'@example.com';
  const password='Synthetic-B05-password-1!';
  const button=text=>cy.contains('button, [role="button"]',text);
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
    input('Nome da criança').type('Criança B05');button('Cadastrar criança').click();button('Acesso de Criança B05').should('be.visible');
    button('Configurações').click();cy.get('a[aria-label="Gerenciar responsáveis"]').click();
    cy.contains('Responsáveis de Família B05',{timeout:20000}).should('be.visible');
    input('E-mail do novo responsável').type(guest);button('Enviar convite').click();
    cy.contains('Convite enviado.',{timeout:20000}).should('be.visible');
    cy.contains(guest).should('be.visible');cy.contains('Aguardando aceite').should('be.visible');
    cy.injectAxe();cy.checkA11y('main');cy.screenshot('b05-coordenacao-1280');
    cy.task('b05InviteFixture',{action:'capture',email:guest},{log:false,timeout:60000}).then(result=>{
      button('Voltar para configurações').click();cy.get('a[aria-label="Voltar à área principal"]').click();
      button('Sair da conta').click();cy.location('pathname',{timeout:20000}).should('eq','/entrar');
      button('Recebi um convite').click();cy.viewport(320,640);
      cy.contains('Aceitar convite').should('be.visible');input('E-mail do convite').type(guest);input('Senha').type(password,{log:false});
      input('Seu nome').type('Responsável convidado');input('Código do convite').type(result.token,{log:false});
      button('Confirmar aceite').click();
    });
    cy.location('pathname',{timeout:20000}).should('eq','/adulto/familia');
    cy.contains('Responsável convidado').should('be.visible');button('Acesso de Criança B05').should('be.visible');
    input('Nome da criança').type('Irmão B05');button('Cadastrar criança').click();button('Acesso de Irmão B05').should('be.visible');
    button('Configurações').click();cy.get('a[aria-label="Gerenciar responsáveis"]').click();
    cy.contains('Responsável principal').should('be.visible');cy.contains('Responsável convidado (você)').should('be.visible');
    cy.get('main').should('be.visible');cy.injectAxe();cy.checkA11y('main');
  });
});
