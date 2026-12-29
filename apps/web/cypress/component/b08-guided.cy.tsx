/// <reference types="cypress" />
import React from 'react';
import {mount} from 'cypress/react';
import 'cypress-axe';
import {UIProvider,BrandText,RoutineBox,RoutineClockFace,RoutineAction,RoutineText} from '@hackathon/ui';
import {GuidedTaskView} from '@hackathon/presentation';
type Task=React.ComponentProps<typeof GuidedTaskView>['task'];
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const task:Task={id:id(1),title:'Leitura guiada com um título longo de exemplo',description:null,category:'school',iconKey:'book',status:'in_progress',durationMinutes:10,steps:[
 {id:id(2),position:1,instruction:'Preparar o espaço',durationMinutes:2,done:true},
 {id:id(3),position:2,instruction:'Ler o capítulo combinado com calma e organizar as ideias principais',durationMinutes:5,done:false},
 {id:id(4),position:3,instruction:'Guardar o livro',durationMinutes:2,done:false}
]};
describe('B08 componentes de execução com fixture explícita',()=>{
 it('normal e foco mantêm texto, relógio e controles acessíveis em 320/1280',()=>{
  const done=cy.stub().as('done'),focus=cy.stub().as('focus');
  const clock=<RoutineBox testID="guided-clock"><RoutineText bold>Relógio da etapa</RoutineText><RoutineClockFace label="04:32" remainingRatio={0.66}/><RoutineAction kind="soft" label="Retomar relógio" onPress={()=>{}}/></RoutineBox>;
  const view=(focused:boolean)=><UIProvider><main><GuidedTaskView task={task} logo={<BrandText>Fixture CresceDia</BrandText>} focused={focused} busy={false} clock={clock} onStart={()=>{}} onStep={done} onFocus={focus} onBack={()=>{}}/></main></UIProvider>;
  cy.viewport(320,640);mount(view(false));cy.get('body').invoke('css','margin','0');
  cy.get('[data-testid="guided-active-step"]').contains('ETAPA 2 DE 3').should('exist');cy.get('[data-testid="guided-active-step"]').contains('1 de 3 etapas feitas').should('exist');
  cy.get('[data-testid="guided-step-list"]').should('exist');
  cy.get('[data-testid="guided-clock-value"]').should('have.text','04:32');
  cy.get('[data-testid="guided-step-done"]').should(b=>{const target=b[0].getBoundingClientRect(),label=b.find('[data-testid="guided-step-done-label"]')[0].getBoundingClientRect();expect(target.height).to.be.at.least(48);expect(Math.abs((target.top+target.bottom-label.top-label.bottom)/2)).to.be.at.most(2);});
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.injectAxe();cy.checkA11y('main');
  cy.get('[data-testid="guided-step-done"]').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);cy.get('@done').should('have.been.calledOnceWith',id(3));
  mount(view(true));cy.contains('Modo foco').should('exist');cy.get('[data-testid="guided-step-list"]').should('not.exist');cy.contains('Precisa de ajuda?').should('exist');
  cy.get('[data-testid="guided-focus-exit"]').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);cy.get('@focus').should('have.been.calledOnce');
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.checkA11y('main');
  cy.viewport(1280,900);cy.get('[data-testid="guided-active-step"]').should(step=>{
   const a=step[0].getBoundingClientRect(),b=step[0].ownerDocument.querySelector('[data-testid="guided-clock"]')?.getBoundingClientRect();
   expect(b).to.exist;if(!b)throw Error('Relógio ausente');expect(Math.abs(a.top-b.top)).to.be.at.most(2);expect(b.left).to.be.greaterThan(a.left);
  });cy.checkA11y('main');
 });
});
