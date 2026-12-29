/// <reference types="cypress" />
import React from 'react';
import { mount } from 'cypress/react';
import 'cypress-axe';
import { UIProvider, ScreenFrame, BrandText } from '@hackathon/ui';
import { DayContent, WeekContent } from '@hackathon/presentation';
type ChildDay=React.ComponentProps<typeof DayContent>['day'];
type ChildWeek=React.ComponentProps<typeof WeekContent>['week'];
type OccurrenceSummary=ChildDay['occurrences'][number];
const first:OccurrenceSummary={id:'00000000-0000-4000-8000-000000000001',title:'Leitura de exemplo',scheduledDate:'2026-12-28',scheduledTime:'08:00',dayPeriod:null,category:'school',iconKey:'book',status:'pending'};
const day:ChildDay={localDate:'2026-12-28',timezone:'America/Sao_Paulo',occurrences:[
 first,{...first,id:'00000000-0000-4000-8000-000000000002',title:'Exemplo aguardando',scheduledTime:null,dayPeriod:'afternoon',status:'awaiting_approval'},
 {...first,id:'00000000-0000-4000-8000-000000000003',title:'Exemplo concluído',scheduledTime:null,dayPeriod:'evening',status:'completed'},
 {...first,id:'00000000-0000-4000-8000-000000000004',title:'Exemplo cancelado',status:'cancelled'}
]};
const week:ChildWeek={...day,weekStart:'2026-12-28',weekEnd:'2027-01-03'};
describe('B07 componentes universais com estados sintéticos explícitos',()=>{
 it('destaque único, três períodos, status e tecla Enter no tamanho compacto',()=>{
  cy.viewport(320,640);const refresh=cy.stub().as('refresh');
  mount(<UIProvider><main><ScreenFrame logo={<BrandText>Fixture CresceDia</BrandText>}><DayContent day={day} refresh={refresh}/></ScreenFrame></main></UIProvider>);
  cy.contains('Seu próximo passo').should('exist');cy.contains('Leitura de exemplo · Em destaque acima').should('exist');
  cy.contains('Exemplo aguardando').should('exist');cy.contains('Exemplo concluído').should('exist');cy.contains('Exemplo cancelado').should('not.exist');
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.injectAxe();cy.checkA11y('main');
  cy.contains('button','Atualizar Meu dia').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);cy.get('@refresh').should('have.been.calledOnce');
 });
 it('contagens e sete datas locais sem penalização por cancelamento',()=>{
  cy.viewport(320,640);
  mount(<UIProvider><main><ScreenFrame logo={<BrandText>Fixture CresceDia</BrandText>}><WeekContent week={week}/></ScreenFrame></main></UIProvider>);
  cy.get('[data-testid="routine-count-completed"]').within(()=>{cy.contains(/^1$/).should('exist');cy.contains(/^Concluídas$/).should('exist');});
  cy.get('[data-testid="routine-count-pending"]').within(()=>{cy.contains(/^1$/).should('exist');cy.contains(/^Pendentes$/).should('exist');});
  cy.get('[data-testid="routine-count-awaiting"]').within(()=>{cy.contains(/^1$/).should('exist');cy.contains(/^Aguardando confirmação$/).should('exist');});
  cy.contains('Segunda, 28/12/2026').should('exist');cy.contains('Domingo, 03/01/2027').should('exist');cy.contains('Exemplo cancelado').should('not.exist');
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.injectAxe();cy.checkA11y('main');
 });
});
