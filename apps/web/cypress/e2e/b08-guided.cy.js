describe('B08 — execução real, relógio local e foco sem concluir atividade',()=>{
 const email='b04-ui-b08-web-'+Date.now()+'@example.com',password='FixtureOnly-2027!',childA='Criança B08 A',childB='Criança B08 B';
 const button=label=>cy.get('button[aria-label="'+label+'"]');
 const input=label=>cy.get('input[aria-label="'+label+'"]');
 let calendar;
 const checkCalendar=()=>cy.then(()=>cy.task('b04Fixture',{action:'calendar-check',email,password,childName:childA,calendar},{log:false,timeout:60000})).then(result=>expect(result.calendar).to.deep.equal(calendar));
 it('pareia criança, executa etapa real e restaura relógio pausado sem compartilhar dados',()=>{
  cy.task('b04Fixture',{action:'prepare',email,password,familyName:'Família B08',guardianName:'Responsável B08',children:[childA,childB],stableCalendar:true},{log:false,timeout:60000}).then(result=>{calendar=result.calendar;expect(calendar.localDate).to.match(/^\d{4}-\d{2}-\d{2}$/);});
  checkCalendar();
  cy.task('b08GuidedFixture',{email,password,childA,childB},{log:false,timeout:60000}).then(({occurrenceId,otherOccurrenceId})=>{
   checkCalendar();
   cy.task('b04Fixture',{action:'issue',email,password,childName:childA},{log:false,timeout:60000}).then(({code})=>{
    cy.viewport(320,640);cy.visit('/parear');input('Código de acesso').type(code,{log:false});cy.contains('button','Entrar no meu perfil').click();
   });
   cy.location('pathname',{timeout:20000}).should('eq','/crianca');
   cy.get('[data-testid="routine-open-featured"]').should('have.attr','aria-label','Abrir atividade Leitura guiada').click();
   cy.location('pathname').should('eq','/crianca/tarefas/'+occurrenceId);
   cy.contains('Pendente').should('exist');button('Começar atividade').click();
   cy.contains('ETAPA 1 DE 3').should('exist');cy.contains('Em andamento').should('exist');
   button('Iniciar relógio').click();button('Pausar relógio').should('exist').click();
   cy.contains('Pausado').should('exist');cy.injectAxe();cy.checkA11y('main');cy.screenshot('b08-guiada-320');
   button('Entrar no foco').click();cy.contains('Modo foco').should('exist');cy.get('[data-testid="guided-step-list"]').should('not.exist');cy.contains('Precisa de ajuda?').should('exist');
   cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.checkA11y('main');cy.screenshot('b08-foco-320');
   cy.get('[data-testid="guided-clock-value"]').invoke('text').then(value=>{
    expect(value).to.match(/^\d{2}:\d{2}$/);cy.reload();cy.contains('Pausado',{timeout:20000}).should('exist');cy.get('[data-testid="guided-clock-value"]').should('have.text',value);
   });
   cy.viewport(1280,900);cy.reload();cy.contains('Pausado',{timeout:20000}).should('exist');cy.document().then(doc=>doc.fonts.ready);cy.get('[data-testid="guided-step-list"]').should('exist');cy.get('[data-testid="guided-active-step"]').should(step=>{const a=step[0].getBoundingClientRect(),b=step[0].ownerDocument.querySelector('[data-testid="guided-clock"]').getBoundingClientRect();expect(Math.abs(a.top-b.top)).to.be.at.most(2);expect(b.left).to.be.greaterThan(a.left);});cy.screenshot('b08-guiada-1280');
   button('Entrar no foco').click();cy.get('[data-testid="guided-step-list"]').should('not.exist');cy.screenshot('b08-foco-1280');button('Sair do foco').click();
   button('Retomar relógio').click();button('Pausar relógio').should('exist');
   cy.intercept('POST','**/rest/v1/rpc/complete_my_task_step').as('completeStep');
   button('Marcar etapa como feita').click();cy.wait('@completeStep').its('response.body.ok').should('eq',true);
   cy.contains('ETAPA 2 DE 3').should('exist');cy.get('[data-testid="guided-step-list"]').contains('Feita').should('exist');cy.contains('Em andamento').should('exist');cy.contains('Concluída').should('not.exist');
   cy.visit('/crianca/tarefas/'+otherOccurrenceId);cy.contains('Não foi possível carregar',{timeout:20000}).should('exist');cy.contains('Rotina do irmão').should('not.exist');button('Marcar etapa como feita').should('not.exist');
   checkCalendar();
  });
 });
});
