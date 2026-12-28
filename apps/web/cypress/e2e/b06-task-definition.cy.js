describe('B06 — definição real, atribuição múltipla e recorrência',()=>{
 const email='b04-ui-b06-web-'+Date.now()+'@example.com',password='FixtureOnly-2027!';
 const button=label=>cy.contains('button, [role="button"]',label);
 const input=label=>cy.get('input[aria-label="'+label+'"]');
 it('cria, edita, filtra e arquiva tarefa com backend local',()=>{
  cy.task('b04Fixture',{action:'prepare',email,password,familyName:'Família B06',guardianName:'Responsável B06',children:['Criança B06 A','Criança B06 B']},{log:false,timeout:60000});
  cy.viewport(1280,900);cy.visit('/entrar');input('E-mail').type(email);input('Senha').type(password,{log:false});button('Entrar').click();
  cy.location('pathname',{timeout:20000}).should('eq','/adulto/familia');button('Configurações').click();
  cy.get('a[aria-label="Gerenciar tarefas"]').click();cy.location('pathname').should('eq','/adulto/tarefas');
  button('Nova tarefa').click();button('Salvar tarefa').click();cy.contains('Informe o título.').should('be.visible');
  input('Título').type('Preparar mochila');input('Instruções (opcional)').type('Organizar o material escolar');
  input('Duração estimada (minutos, opcional)').type('10');input('Pontos previstos').clear().type('4');
  button('Escola').click();button('Livros').click();button('Criança B06 A').click();button('Criança B06 B').click();
  button('Dias da semana').click();button('Seg').click();button('Qua').click();
  button('Horário específico').click();input('Horário local').type('07:30');
  button('Autoconfirmação').click();button('Adicionar etapa').click();input('Instrução da etapa 1').type('Separar cadernos');input('Minutos da etapa 1 (opcional)').type('5');
  button('Salvar tarefa').click();
  button('Editar Preparar mochila').should('be.visible');cy.contains(/Criança B06 A, Criança B06 B|Criança B06 B, Criança B06 A/).should('be.visible');
  cy.injectAxe();cy.checkA11y('main');cy.screenshot('b06-lista-1280');
  button('Editar Preparar mochila').click();input('Título').should('have.value','Preparar mochila').clear().type('Mochila revisada');
  input('Horário local').should('have.value','07:30');input('Pontos previstos').should('have.value','4').clear().type('9');
  input('Instrução da etapa 1').should('have.value','Separar cadernos');
  button('Salvar tarefa').click();button('Editar Mochila revisada').should('be.visible');
  button('Criança B06 B').click();button('Editar Mochila revisada').should('be.visible');
  button('Atualizar programação').click();cy.contains('Programação atualizada pelo servidor.').should('be.visible');
  button('Arquivar Mochila revisada').click();button('Confirmar arquivamento').click();
  button('Editar Mochila revisada').should('not.exist');cy.contains('Nada por aqui ainda').should('be.visible');
 });
});
