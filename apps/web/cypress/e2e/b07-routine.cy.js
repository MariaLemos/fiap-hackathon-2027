describe('B07 — rotina diária e semana local por criança',()=>{
 const email='b04-ui-b07-web-'+Date.now()+'@example.com',password='FixtureOnly-2027!',childA='Criança B07 A',childB='Criança B07 B';
 const button=label=>cy.contains('button, [role="button"]',label);
 const input=label=>cy.get('input[aria-label="'+label+'"]');
 it('consulta ocorrências reais sem compartilhar perfil ou inventar conclusão',()=>{
  cy.task('b04Fixture',{action:'prepare',email,password,familyName:'Família B07',guardianName:'Responsável B07',children:[childA,childB]},{log:false,timeout:60000});
  cy.task('b07RoutineFixture',{email,password,childA,childB},{log:false,timeout:60000});
  cy.viewport(1280,900);cy.visit('/entrar');input('E-mail').type(email);input('Senha').type(password,{log:false});button('Entrar').click();
  cy.location('pathname',{timeout:20000}).should('eq','/adulto/familia');
  button('Painel semanal').click();cy.location('pathname').should('eq','/adulto/semana');
  button(childA).click();button(childA).should('have.attr','aria-pressed','true');
  cy.contains('Semana de '+childA).should('be.visible');
  cy.contains('Leitura da manhã').should('exist');cy.contains('Organizar mochila').should('exist');cy.contains('Rotina do irmão').should('not.exist');
  cy.get('[data-testid="routine-count-completed"]').within(()=>{cy.contains(/^0$/).should('exist');cy.contains(/^Concluídas$/).should('exist');});cy.get('[data-testid="routine-count-pending"]').within(()=>{cy.contains(/^2$/).should('exist');cy.contains(/^Pendentes$/).should('exist');});cy.get('[data-testid="routine-count-awaiting"]').within(()=>{cy.contains(/^0$/).should('exist');cy.contains(/^Aguardando confirmação$/).should('exist');});
  cy.injectAxe();cy.checkA11y('main');cy.screenshot('b07-semana-1280');
  cy.viewport(320,640);button(childB).click();button(childB).should('have.attr','aria-pressed','true');
  cy.contains('Rotina do irmão').should('exist');cy.contains('Leitura da manhã').should('not.exist');cy.get('[data-testid="routine-count-pending"]').within(()=>{cy.contains(/^1$/).should('exist');cy.contains(/^Pendentes$/).should('exist');});
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.get('button[aria-label="Semana anterior"]').click();cy.contains('Nenhuma atividade nesta semana.').should('exist');
  button('Semana atual').click();cy.contains('Rotina do irmão').should('exist');
  cy.checkA11y('main');cy.screenshot('b07-semana-320');
  button('Voltar para família').click();button('Sair da conta').click();
  cy.location('pathname',{timeout:20000}).should('eq','/entrar');
  cy.task('b04Fixture',{action:'issue',email,password,childName:childA},{log:false,timeout:60000}).then(({code})=>{
   cy.visit('/parear');input('Código de acesso').type(code,{log:false});button('Entrar no meu perfil').click();
  });
  cy.location('pathname',{timeout:20000}).should('eq','/crianca');
  cy.contains('Olá, '+childA+'!').should('be.visible');
  cy.contains('Seu próximo passo').should('exist');cy.get('[data-testid="routine-hero"]').within(()=>cy.contains('Leitura da manhã').should('exist'));cy.get('[data-testid="routine-featured-reference"]').within(()=>{cy.contains(/^Leitura da manhã$/).should('exist');cy.contains(/^Em destaque acima$/).should('exist');});
  cy.contains('Organizar mochila').should('exist');cy.contains('Rotina do irmão').should('not.exist');
  cy.contains('Manhã').should('exist');cy.contains('Tarde').should('exist');cy.contains('Noite').should('exist');
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.injectAxe();cy.checkA11y('main');cy.screenshot('b07-meu-dia-320');
  cy.viewport(1280,900);
  cy.document().then(doc=>doc.fonts.ready);
  cy.get('[data-testid="routine-day-top"]').should('have.length',1);
  cy.get('[data-testid="routine-hero"]').should('have.length',1);
  cy.get('button[aria-label="Sair do meu perfil"]').should('have.length',1);
  cy.get('[data-testid="routine-periods"] [data-testid^="routine-period-"]').filter('[data-testid="routine-period-morning"],[data-testid="routine-period-afternoon"],[data-testid="routine-period-evening"]').should(cards=>{
   expect(cards).to.have.length(3);const rects=Array.from(cards,card=>card.getBoundingClientRect());
   expect(Math.abs(rects[0].top-rects[1].top)).to.be.at.most(2);expect(Math.abs(rects[0].top-rects[2].top)).to.be.at.most(2);
   expect(rects[0].left).to.be.lessThan(rects[1].left);expect(rects[1].left).to.be.lessThan(rects[2].left);
  });
  cy.screenshot('b07-meu-dia-1280');
  cy.visit('/adulto/semana');cy.location('pathname',{timeout:20000}).should('eq','/crianca');
  cy.contains('Você só pode acessar seu perfil.').should('exist');cy.contains('Rotina do irmão').should('not.exist');
 });
});
