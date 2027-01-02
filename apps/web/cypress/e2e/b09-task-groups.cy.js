describe('B09 — escolhas reais e ordem flexível',()=>{
 const email='b04-ui-b09-web-'+Date.now()+'@example.com',password='FixtureOnly-2027!',childA='Criança B09 A',childB='Criança B09 B';
 const button=label=>cy.get('button[aria-label="'+label+'"]');
 const input=label=>cy.get('input[aria-label="'+label+'"]');
 const choiceCard=title=>cy.contains('[data-testid^="choice-group-"]',title);
 function model(title){
  button('Novo modelo de atividade').click();input('Título').type(title);
  button('Salvar modelo').click();cy.wait('@saveModel').its('response.body.ok').should('eq',true);
  cy.contains(title,{timeout:20000}).should('exist');button('Novo modelo de atividade').should('exist');
 }
 function group(title,mode,titles){
  button('Novo grupo de escolhas').should('be.enabled').click();input('Título do grupo').type(title);
  if(mode==='reorder')button('Escolher a ordem').click();
  titles.forEach(task=>button(task).click());
  button(childA).click();input('Data inicial').invoke('val').should(value=>expect(value).to.eq(calendar.localDate));
  button('Salvar grupo').click();cy.wait('@saveGroup').its('response.body').should(result=>{expect(result.ok).to.eq(true);expect(result.data.startsOn).to.eq(calendar.localDate);});
  cy.contains(title,{timeout:20000}).should('exist');button('Novo grupo de escolhas').should('exist');
 }
 let calendar;
 const checkCalendar=()=>cy.then(()=>cy.task('b04Fixture',{action:'calendar-check',email,password,childName:childA,calendar},{log:false,timeout:60000})).then(result=>expect(result.calendar).to.deep.equal(calendar));
 it('responsável cria grupos; criança escolhe uma opção e reordena pendentes; reconsulta preserva',()=>{
  cy.task('b04Fixture',{action:'prepare',email,password,familyName:'Família B09',guardianName:'Responsável B09',children:[childA,childB],stableCalendar:true},{log:false,timeout:60000}).then(result=>{calendar=result.calendar;expect(calendar.localDate).to.match(/^\d{4}-\d{2}-\d{2}$/);});
  cy.viewport(1280,900);cy.visit('/entrar');input('E-mail').type(email,{log:false});input('Senha').type(password,{log:false});cy.contains('button','Entrar').click();
  cy.location('pathname',{timeout:20000}).should('eq','/adulto/familia');
  cy.visit('/adulto/grupos');cy.contains('Escolhas e atividades flexíveis',{timeout:20000}).should('exist');
  button('Permitir repetição').should('have.attr','aria-pressed','true');
  cy.intercept('POST','**/rest/v1/rpc/save_group_task_template').as('saveModel');
  cy.intercept('POST','**/rest/v1/rpc/save_task_group').as('saveGroup');
  ['Leitura livre','Desenho livre','Brincadeira livre','Organizar materiais','Guardar livros'].forEach(model);
  group('Escolha de lazer','choose_one',['Leitura livre','Desenho livre','Brincadeira livre']);
  group('Ordem de organização','reorder',['Organizar materiais','Guardar livros']);
  cy.contains('Escolhas e atividades flexíveis').scrollIntoView().should('be.visible');cy.document().then(doc=>doc.fonts.ready);
  cy.injectAxe();cy.checkA11y('main');cy.screenshot('b09-grupos-1280');
  cy.viewport(320,640);
  button('Editar grupo Ordem de organização').click();
  input('Título do grupo').should('have.value','Ordem de organização');
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.get('[data-testid="group-editor"]').should(editor=>{const {left,right}=editor[0].getBoundingClientRect();expect(left).to.be.at.least(0);expect(right).to.be.at.most(320);});
  button('Cancelar').click();button('Novo grupo de escolhas').should('exist');
  cy.viewport(1280,900);
  cy.visit('/adulto/familia');button('Sair da conta').click();cy.location('pathname',{timeout:20000}).should('eq','/entrar');
  cy.task('b04Fixture',{action:'issue',email,password,childName:childA},{log:false,timeout:60000}).then(({code})=>{
   cy.viewport(320,640);cy.visit('/parear');input('Código de acesso').type(code,{log:false});cy.contains('button','Entrar no meu perfil').click();
  });
  cy.location('pathname',{timeout:20000}).should('eq','/crianca');cy.contains('Eu escolho',{timeout:20000}).should('exist');
  choiceCard('Escolha de lazer').within(()=>{button('Abrir atividade Leitura livre').should('not.exist');button('Abrir atividade Desenho livre').should('not.exist');button('Abrir atividade Brincadeira livre').should('not.exist');});
  cy.intercept('POST','**/rest/v1/rpc/choose_my_group_item').as('choose');
  choiceCard('Escolha de lazer').within(()=>button('Escolher Desenho livre').click());cy.wait('@choose').its('response.body.ok').should('eq',true);
  choiceCard('Escolha de lazer').within(()=>{cy.contains('Sua escolha').should('exist');button('Abrir atividade Desenho livre').should('exist');button('Abrir atividade Leitura livre').should('not.exist');button('Abrir atividade Brincadeira livre').should('not.exist');});
  cy.get('[data-testid="routine-periods"]').within(()=>{cy.contains('Leitura livre').should('not.exist');cy.contains('Brincadeira livre').should('not.exist');});
  cy.intercept('POST','**/rest/v1/rpc/reorder_my_group').as('order');
  choiceCard('Ordem de organização').within(()=>button('Subir Guardar livros').click());cy.wait('@order').its('response.body.ok').should('eq',true);
  const verifyOrder=()=>choiceCard('Ordem de organização').within(()=>{cy.contains('1. Guardar livros').should('exist');cy.contains('2. Organizar materiais').should('exist');});
  verifyOrder();cy.reload();cy.contains('Eu escolho',{timeout:20000}).should('exist');verifyOrder();
  cy.get('[data-testid="routine-periods"]').should(periods=>{
   const tasks=periods[0].textContent;expect(tasks).to.contain('Guardar livros');expect(tasks).to.contain('Organizar materiais');
   expect(tasks.indexOf('Guardar livros')).to.be.lessThan(tasks.indexOf('Organizar materiais'));
  });
  choiceCard('Escolha de lazer').within(()=>{cy.contains('Sua escolha').should('exist');button('Abrir atividade Desenho livre').should('exist');});
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.contains('Eu escolho').scrollIntoView().should('be.visible');
  cy.injectAxe();cy.checkA11y('main');cy.screenshot('b09-escolhas-320');
  cy.viewport(1280,900);cy.document().then(doc=>doc.fonts.ready);cy.get('[data-testid="child-choices-section"]').should('exist');cy.contains('Eu escolho').scrollIntoView().should('be.visible');cy.screenshot('b09-escolhas-1280');
  checkCalendar();
 });
});
