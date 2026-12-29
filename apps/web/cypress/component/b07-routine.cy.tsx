/// <reference types="cypress" />
import React from 'react';
import { mount } from 'cypress/react';
import 'cypress-axe';
import { UIProvider, ScreenFrame, BrandText, RoutineAction } from '@hackathon/ui';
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
  cy.get('[data-testid="routine-hero"]').should('have.length',1).within(()=>{cy.contains('Seu próximo passo').should('exist');cy.contains('Leitura de exemplo').should('exist');});cy.get('[data-testid="routine-featured-reference"]').within(()=>{cy.contains(/^Leitura de exemplo$/).should('exist');cy.contains(/^Em destaque acima$/).should('exist');});
  cy.contains('Exemplo aguardando').should('exist');cy.contains('Exemplo concluído').should('exist');cy.contains('Exemplo cancelado').should('not.exist');
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  for(const period of ['morning','afternoon','evening']){
   cy.get('[data-testid="routine-period-'+period+'-header"]').should(header=>{
    const icon=header.find('[data-testid="routine-period-'+period+'-icon"]')[0].getBoundingClientRect();
    const label=header.find('[data-testid="routine-period-'+period+'-label"]')[0].getBoundingClientRect();
    expect(Math.abs((icon.top+icon.bottom-label.top-label.bottom)/2)).to.be.at.most(2);
   });
  }
  cy.injectAxe();cy.checkA11y('main');
  cy.contains('button','Atualizar Meu dia').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);cy.get('@refresh').should('have.been.calledOnce');
 });
 it('contagens e sete datas locais sem penalização por cancelamento',()=>{
  cy.viewport(320,640);
  mount(<UIProvider><main><ScreenFrame logo={<BrandText>Fixture CresceDia</BrandText>}><WeekContent week={week}/></ScreenFrame></main></UIProvider>);
  // Match the Next app body reset, which is not loaded by the CT fixture.
  cy.get("body").invoke("css","margin","0");
  cy.get('[data-testid="routine-count-completed"]').within(()=>{cy.contains(/^1$/).should('exist');cy.contains(/^Concluídas$/).should('exist');});
  cy.get('[data-testid="routine-count-pending"]').within(()=>{cy.contains(/^1$/).should('exist');cy.contains(/^Pendentes$/).should('exist');});
  cy.get('[data-testid="routine-count-awaiting"]').within(()=>{cy.contains(/^1$/).should('exist');cy.contains(/^Aguardando confirmação$/).should('exist');});
  // Measure rendered boxes, not just CSS: the compact row must fit two readable
  // cards, and the third card must wrap across the whole available width.
  cy.get('[data-testid^="routine-count-"]').should(cards=>{
   expect(cards).to.have.length(3);
   const [a,b,c]=Array.from(cards,card=>card.getBoundingClientRect());
   for(const card of Array.from(cards)){
    expect(card.getBoundingClientRect().width).to.be.at.least(128);
    expect(card.scrollWidth).to.be.at.most(card.clientWidth+1);
   }
   expect(Math.abs(a.top-b.top)).to.be.at.most(1);
   expect(c.top).to.be.at.least(Math.max(a.bottom,b.bottom)-1);
   expect(Math.abs(c.left-a.left)).to.be.at.most(1);
   expect(Math.abs(c.right-b.right)).to.be.at.most(1);
  });
  cy.get('[data-testid="routine-calendar-2026-12-28"]').within(()=>{cy.contains(/^Segunda$/).should('exist');cy.contains(/^28 dez 2026$/).should('exist');});cy.get('[data-testid="routine-calendar-2027-01-03"]').within(()=>{cy.contains(/^Domingo$/).should('exist');cy.contains(/^3 jan 2027$/).should('exist');});cy.contains('Exemplo cancelado').should('not.exist');
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.injectAxe();cy.checkA11y('main');
  cy.viewport(1280,900);
  cy.get('[data-testid^="routine-count-"]').should(cards=>{
   const [a,b,c]=Array.from(cards,card=>card.getBoundingClientRect());
   expect(Math.abs(a.top-b.top)).to.be.at.most(1);
   expect(Math.abs(a.top-c.top)).to.be.at.most(1);
  });
 });
 it('rótulo multilinha de ação mantém centro vertical e alvo mínimo',()=>{
  cy.viewport(320,640);
  mount(<UIProvider><main><ScreenFrame logo={<BrandText>Fixture CresceDia</BrandText>}><RoutineAction label="Um nome de criança com muitas palavras para testar alinhamento central" onPress={()=>{}} testID="routine-test-multiline"/></ScreenFrame></main></UIProvider>);
  cy.get('body').invoke('css','margin','0');
  cy.get('[data-testid="routine-test-multiline"]').should(button=>{
   const b=button[0].getBoundingClientRect(),label=button.find('[data-testid="routine-test-multiline-label"]')[0],l=label.getBoundingClientRect();
   expect(b.height).to.be.at.least(48);expect(l.height).to.be.greaterThan(24);
   expect(Math.abs((b.top+b.bottom-l.top-l.bottom)/2)).to.be.at.most(2);
   expect(label.scrollWidth).to.be.at.most(label.clientWidth+1);
  });
 });
 it('calendário preserva ordem de datas com tarefas em dias não consecutivos e nomes longos',()=>{
  const varied:ChildWeek={...week,occurrences:[{...first,scheduledDate:'2026-12-30',title:'Uma atividade de leitura com título bastante longo para testar a quebra de linha'},{...first,id:'00000000-0000-4000-8000-000000000005',scheduledDate:'2027-01-02',title:'Atividade no sábado'}]};
  cy.viewport(320,640);
  mount(<UIProvider><main><ScreenFrame logo={<BrandText>Fixture CresceDia</BrandText>}><WeekContent week={varied}/></ScreenFrame></main></UIProvider>);
  cy.get('body').invoke('css','margin','0');
  const checkOrder=()=>cy.get('[data-testid^="routine-calendar-"]').should(cards=>{
   expect(Array.from(cards,card=>card.getAttribute('data-testid'))).to.deep.eq(['routine-calendar-2026-12-28','routine-calendar-2026-12-29','routine-calendar-2026-12-30','routine-calendar-2026-12-31','routine-calendar-2027-01-01','routine-calendar-2027-01-02','routine-calendar-2027-01-03']);
   for(const card of Array.from(cards))expect(card.scrollWidth).to.be.at.most(card.clientWidth+1);
  });
  checkOrder();cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.get('[data-testid="routine-calendar-2026-12-30"]').contains('Uma atividade de leitura com título bastante longo para testar a quebra de linha').should('exist');
  cy.get('[data-testid="routine-calendar-2027-01-02"]').contains('Atividade no sábado').should('exist');
  cy.viewport(1280,900);checkOrder();cy.injectAxe();cy.checkA11y('main');
 });
});
