import { reportSafeAxe } from '../support/assert-safe-axe';
describe('B06 — definição real, atribuição múltipla e recorrência',()=>{
 const email='b04-ui-b06-web-'+Date.now()+'@example.com',password='FixtureOnly-2027!';
 const button=label=>cy.contains('button, [role="button"]',label);
 const taskAction=(action,title)=>cy.get('[data-testid="task-definition-'+(action==='Editar'?'edit':'archive')+'"][aria-label="'+action+' '+title+'"]');
 const input=label=>cy.get('input[aria-label="'+label+'"]');
 it('cria, edita, filtra e arquiva tarefa com backend local',()=>{
  cy.task('b04Fixture',{action:'prepare',email,password,familyName:'Família B06',guardianName:'Responsável B06',children:['Lia','Noah']},{log:false,timeout:60000});
  const assertLoginGeometry=(wide,comfortable)=>{
   cy.document().should(doc=>{
    const html=doc.documentElement,width=html.clientWidth,height=html.clientHeight;
    const fields=Array.from(doc.querySelectorAll('input[aria-label="E-mail"],input[aria-label="Senha"]'));
    const links=['Criar uma conta','Recebi um convite','Voltar ao início'].map(label=>Array.from(doc.querySelectorAll('button')).find(el=>el.textContent.trim()===label));
    expect(fields).to.have.length(2);links.forEach(link=>expect(link).to.exist);
    const ancestors=new Set([html,doc.body]);
    for(const el of [...fields,...links]){
     const rect=el.getBoundingClientRect();expect(rect.left).to.be.at.least(0);expect(rect.right).to.be.at.most(width+1);expect(rect.height).to.be.at.least(48);
     for(let ancestor=el.parentElement;ancestor;ancestor=ancestor.parentElement)ancestors.add(ancestor);
    }
    const horizontal=Array.from(ancestors).filter(el=>el===html||el===doc.body||['auto','scroll'].includes(doc.defaultView.getComputedStyle(el).overflowX));
    const vertical=Array.from(ancestors).filter(el=>el===html||el===doc.body||['auto','scroll'].includes(doc.defaultView.getComputedStyle(el).overflowY));
    horizontal.forEach(el=>expect(el.scrollWidth,'horizontal overflow').to.be.at.most(el.clientWidth+1));
    const [create,invite,back]=links.map(el=>el.getBoundingClientRect());
    if(wide){
     expect(Math.abs(create.top-invite.top)).to.be.at.most(2);expect(invite.left).to.be.greaterThan(create.right);
     expect(back.top).to.be.at.least(Math.max(create.bottom,invite.bottom));expect(Math.abs((back.left+back.right-create.left-invite.right)/2)).to.be.at.most(2);
    }else{expect(invite.top).to.be.at.least(create.bottom);expect(back.top).to.be.at.least(invite.bottom);}
    if(comfortable){
     vertical.forEach(el=>expect(el.scrollHeight,'vertical overflow').to.be.at.most(el.clientHeight+1));
     expect(back.bottom).to.be.at.most(height+1);
    }else if(wide){expect(vertical.some(el=>el.scrollHeight>el.clientHeight+1),'short desktop remains scrollable').to.equal(true);}
   });
  };
  const revealLastLoginLink=()=>{
   cy.contains('button',/^Voltar ao início$/).then(link=>link[0].scrollIntoView({block:'end',behavior:'instant'}));
   cy.contains('button',/^Voltar ao início$/).should(link=>{const rect=link[0].getBoundingClientRect();expect(rect.top).to.be.at.least(0);expect(rect.bottom).to.be.at.most(link[0].ownerDocument.documentElement.clientHeight+1);});
  };
  cy.viewport(320,640);cy.visit('/entrar');input('E-mail').should('be.visible').should('have.value','');input('Senha').should('have.value','');
  cy.document().then(doc=>doc.fonts.ready);assertLoginGeometry(false,false);cy.screenshot('b03-login-320',{capture:'viewport'});revealLastLoginLink();
  cy.viewport(1280,720);input('E-mail').then(field=>field[0].scrollIntoView({block:'center',behavior:'instant'}));assertLoginGeometry(true,true);cy.screenshot('b03-login-1280',{capture:'viewport'});
  cy.viewport(1280,400);assertLoginGeometry(true,false);revealLastLoginLink();
  cy.viewport(1280,720);
  input('E-mail').type(email);input('Senha').type(password,{log:false});button('Entrar').click();
  cy.location('pathname',{timeout:20000}).should('eq','/adulto/familia');
  cy.contains('a,button','Painel semanal').click();cy.location('pathname').should('eq','/adulto/semana');
  cy.get('[data-testid="routine-week-new-task"]').click();cy.location('pathname').should('eq','/adulto/tarefas');cy.viewport(360,640);
  cy.get('[data-testid="task-category-selector"]').should(category=>{
   const a=category[0].getBoundingClientRect(),b=category[0].ownerDocument.querySelector('[data-testid="task-difficulty-selector"]').getBoundingClientRect();
   expect(Math.abs(a.top-b.top)).to.be.at.most(2);expect(b.left).to.be.greaterThan(a.right);expect(a.height).to.be.at.least(48);expect(b.height).to.be.at.least(48);
  });
  cy.get('[data-testid="task-customize"]').should('have.attr','aria-expanded','false');
  cy.get('[data-testid="task-repeat-toggle"]').should('have.attr','aria-expanded','false');
  cy.get('[data-testid="task-date-toggle"]').should('have.attr','aria-expanded','false');
  input('Instruções (opcional)').should('not.exist');input('Data inicial').should('not.exist');
  cy.get('[role=group][aria-label="Crianças atribuídas"]').within(()=>{
   cy.contains('button',/^Lia$/).should('be.visible');cy.contains('button',/^Noah$/).should('be.visible');
  });
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(360));
  const captureFormBottom=width=>{
   button('Cancelar').then(cancel=>cancel[0].scrollIntoView({block:'end',behavior:'instant'}));
   button('Cancelar').should(cancel=>{
    const doc=cancel[0].ownerDocument,save=doc.querySelector('[data-testid="task-save-submit"]');
    for(const item of [save,cancel[0]]){const rect=item.getBoundingClientRect();expect(rect.height).to.be.at.least(48);expect(rect.top).to.be.at.least(0);expect(rect.bottom).to.be.at.most(doc.defaultView.innerHeight+1);}
   });
   cy.screenshot('b06-quick-form-'+width+'-bottom',{capture:'viewport'});
  };
  cy.screenshot('b06-quick-form-360',{capture:'viewport'});captureFormBottom(360);
  cy.viewport(320,640);input('Título').then(title=>title[0].scrollIntoView({block:'center',behavior:'instant'}));
  cy.get('[data-testid="task-category-selector"]').should(category=>{const a=category[0].getBoundingClientRect(),b=category[0].ownerDocument.querySelector('[data-testid="task-difficulty-selector"]').getBoundingClientRect();expect(b.left).to.be.greaterThan(a.right);expect(b.right).to.be.at.most(320);});
  cy.contains('button',/^Manhã$/).should(morning=>{
   const doc=morning[0].ownerDocument;
   const periods=Array.from(doc.querySelectorAll('button')).filter(el=>['Manhã','Tarde','Noite'].includes(el.textContent.trim())).map(el=>el.getBoundingClientRect());
   expect(periods).to.have.length(3);
   for(const rect of periods){expect(rect.width).to.be.at.least(48);expect(rect.height).to.be.within(48,54);expect(Math.abs(rect.top-periods[0].top)).to.be.at.most(2);expect(Math.abs(rect.height-periods[0].height)).to.be.at.most(2);}
  });
  cy.screenshot('b06-quick-form-320',{capture:'viewport'});captureFormBottom(320);
  button('Salvar tarefa').click();cy.contains('Informe o título.').should('be.visible');
  input('Título').should('have.attr','aria-invalid','true').should('be.focused');
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  input('Título').type('Preparar mochila');cy.get('[data-testid="task-difficulty-selector"]').should('have.attr','aria-label','Dificuldade: Simples 2 pontos');
  cy.get('[data-testid="task-category-selector"]').click();button('Escola').click();cy.get('[data-testid="task-difficulty-selector"]').click();button('Intermediária · 5').click();cy.get('[data-testid="task-difficulty-selector"]').should('have.attr','aria-label','Dificuldade: Intermediária 5 pontos');button('Lia').click();button('Noah').click();
  cy.get('[data-testid="task-repeat-toggle"]').click();cy.contains('button',/^Dias da semana$/).click();cy.contains('button',/^Dias da semana$/).should('have.attr','aria-pressed','true');
  button('Seg').click();button('Seg').should('have.attr','aria-pressed','true');button('Qua').click();button('Qua').should('have.attr','aria-pressed','true');
  cy.contains('button','Lia').should('have.attr','aria-pressed','true');
  cy.get('[role=group][aria-label="Dias da semana"]').then(group=>expect(group[0].scrollWidth).to.be.at.most(group[0].clientWidth+1));
  cy.get('[data-testid="task-time-toggle"]').click();input('Horário local').type('07:30');
  input('Instruções (opcional)').should('not.exist');cy.get('[data-testid="task-customize"]').click();input('Instruções (opcional)').type('Organizar o material escolar');input('Duração estimada (minutos, opcional)').type('10');button('Autoconfirmação').click();button('Adicionar etapa').click();input('Instrução da etapa 1').type('Separar cadernos');input('Minutos da etapa 1 (opcional)').type('5');
  let offline=true;
  cy.intercept('POST','**/rest/v1/rpc/save_task_definition',req=>{if(offline)req.destroy();else req.continue();}).as('saveTask');
  button('Salvar tarefa').click();cy.wait('@saveTask');
  cy.contains('Não foi possível concluir agora.',{timeout:20000}).should('be.visible');
  input('Título').should('have.value','Preparar mochila');
  taskAction('Editar','Preparar mochila').should('not.exist');
  cy.injectAxe();cy.checkA11y('main',undefined,reportSafeAxe);cy.screenshot('b06-editor-erro-320');
  cy.then(()=>{offline=false;});
  button('Salvar tarefa').click();cy.wait('@saveTask');
  cy.viewport(1280,900);cy.location('pathname',{timeout:20000}).should('eq','/adulto/semana');
  // Saving a known-origin quick editor must also pop; browser Back goes to the family.
  cy.go('back');cy.location('pathname').should('eq','/adulto/familia');
  cy.contains('a,button','Painel semanal').click();cy.location('pathname').should('eq','/adulto/semana');
  cy.get('[data-testid="routine-week-manage-tasks"]').click();
  taskAction('Editar','Preparar mochila').should('be.visible');cy.contains(/Lia, Noah|Noah, Lia/).should('be.visible');
  cy.injectAxe();cy.checkA11y('main',undefined,reportSafeAxe);cy.screenshot('b06-lista-1280');
  cy.viewport(320,640);
  taskAction('Editar','Preparar mochila').then(edit=>edit[0].scrollIntoView({block:'center',behavior:'instant'}));
  taskAction('Editar','Preparar mochila').should(edit=>{
   const doc=edit[0].ownerDocument,archive=doc.querySelector('[data-testid="task-definition-archive"][aria-label="Arquivar Preparar mochila"]');
   expect(edit.text().trim()).to.equal('Editar');expect(archive.textContent.trim()).to.equal('Arquivar');
   const a=edit[0].getBoundingClientRect(),b=archive.getBoundingClientRect();
   expect(b.left).to.be.greaterThan(a.right);expect(Math.abs(a.top-b.top)).to.be.at.most(2);expect(Math.abs(a.height-b.height)).to.be.at.most(2);
   for(const rect of [a,b]){expect(rect.width).to.be.at.least(48);expect(rect.height).to.be.within(48,54);expect(rect.top).to.be.at.least(0);expect(rect.bottom).to.be.at.most(doc.defaultView.innerHeight+1);expect(rect.right).to.be.at.most(320);}
  });
  cy.screenshot('b06-lista-320',{capture:'viewport'});cy.viewport(1280,900);
  taskAction('Editar','Preparar mochila').click();input('Título').should('have.value','Preparar mochila').clear().type('Mochila revisada');
  cy.get('[data-testid="task-time-toggle"]').click();input('Horário local').should('have.value','07:30');cy.get('[data-testid="task-difficulty-selector"]').should('have.attr','aria-label','Dificuldade: Intermediária 5 pontos').click();button('Complexa · 10').click();
  cy.get('[data-testid="task-customize"]').click();input('Instrução da etapa 1').should('have.value','Separar cadernos');
  button('Salvar alterações').click();taskAction('Editar','Mochila revisada').should('be.visible');
  button('Noah').click();taskAction('Editar','Mochila revisada').should('be.visible');
  button('Atualizar programação').click();cy.contains('Programação atualizada pelo servidor.').should('be.visible');
  taskAction('Arquivar','Mochila revisada').click();button('Confirmar arquivamento').click();
  taskAction('Editar','Mochila revisada').should('not.exist');cy.contains('Nenhuma tarefa para Noah.').should('be.visible');
 });
});
