/// <reference types="cypress" />
import React from 'react';
import { mount } from 'cypress/react';
import 'cypress-axe';
import { UIProvider, ScreenFrame, BrandText, RoutineAction, RoutineStatus } from '@hackathon/ui';
import { DayContent, WeekContent, FamilyAccessProvider, NavigationProvider, AccessRouteBoundary, WeeklyRoutineScreen } from '@hackathon/presentation';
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
 it('amarelo identifica atraso, nunca andamento ou espera de confirmação',()=>{
  const statuses:ChildWeek={...week,localDate:'2026-12-30',occurrences:[
   {...first,status:'pending',scheduledDate:'2026-12-29',title:'Atividade atrasada'},
   {...first,id:'00000000-0000-4000-8000-000000000008',status:'in_progress',scheduledDate:'2026-12-30',title:'Atividade em andamento'},
   {...first,id:'00000000-0000-4000-8000-000000000009',status:'awaiting_approval',scheduledDate:'2026-12-30',title:'Aguardando confirmação'}
  ]};
  cy.viewport(1280,900);
  mount(<UIProvider><main><ScreenFrame logo={<BrandText>Fixture CresceDia</BrandText>}><WeekContent week={statuses}/></ScreenFrame></main></UIProvider>);
  cy.get('[data-testid="routine-status-overdue"]').should('have.css','background-color','rgb(255, 243, 216)').and('contain.text','Atrasada');
  cy.get('[data-testid="routine-status-in_progress"]').should('have.css','background-color','rgb(228, 220, 250)');
  cy.get('[data-testid="routine-status-awaiting_approval"]').should('have.css','background-color','rgb(232, 240, 252)');
 });
 it('pendente tem selo branco contornado e cancelada cinza preenchido',()=>{
  mount(<UIProvider><main><RoutineStatus kind="pending" label="Pendente"/><RoutineStatus kind="cancelled" label="Cancelada"/></main></UIProvider>);
  cy.get('[data-testid="routine-status-pending"]').should('have.css','background-color','rgb(255, 255, 255)').and('have.css','border-top-width','1px').and('have.css','border-top-color','rgb(80, 64, 176)');
  cy.get('[data-testid="routine-status-cancelled"]').should('have.css','background-color','rgb(102, 106, 117)').and('have.css','border-top-width','0px');
  cy.injectAxe();cy.checkA11y('main');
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
  const varied:ChildWeek={...week,localDate:'2026-12-30',occurrences:[{...first,scheduledDate:'2026-12-30',title:'Uma atividade de leitura com título bastante longo para testar a quebra de linha'},{...first,id:'00000000-0000-4000-8000-000000000005',scheduledDate:'2027-01-02',title:'Atividade no sábado'}]};
  cy.viewport(320,640);
  mount(<UIProvider><main><ScreenFrame logo={<BrandText>Fixture CresceDia</BrandText>}><WeekContent week={varied}/></ScreenFrame></main></UIProvider>);
  cy.get('body').invoke('css','margin','0');
  const checkOrder=()=>cy.get('[data-testid^="routine-calendar-20"]').should(cards=>{
   expect(Array.from(cards,card=>card.getAttribute('data-testid'))).to.deep.eq(['routine-calendar-2026-12-28','routine-calendar-2026-12-29','routine-calendar-2026-12-30','routine-calendar-2026-12-31','routine-calendar-2027-01-01','routine-calendar-2027-01-02','routine-calendar-2027-01-03']);
   for(const card of Array.from(cards))expect(card.scrollWidth).to.be.at.most(card.clientWidth+1);
  });
  const firstVisible=(date:string,stage:string)=>cy.get('[data-testid="routine-calendar-scroll"]').should(scroll=>{
   const rect=scroll[0].getBoundingClientRect(),card=scroll.find('[data-testid="routine-calendar-'+date+'"]')[0].getBoundingClientRect();
   expect(Math.abs(rect.left-card.left),stage+' '+date+' viewport '+scroll[0].ownerDocument.defaultView?.innerWidth+'px; signed offset '+(card.left-rect.left)).to.be.at.most(2);
  });
  checkOrder();cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  firstVisible('2026-12-30','initial compact');
  cy.get('[data-testid="routine-calendar-prev"]').click();firstVisible('2026-12-29','previous');
  cy.get('[data-testid="routine-calendar-next"]').click();firstVisible('2026-12-30','next');
  // Two activations in the same event turn must each advance the real
  // scroll position, even before a throttled onScroll reaches React.
  cy.get('[data-testid="routine-calendar-next"]').should('have.attr','aria-disabled','false').then(button=>{
   button[0].click();button[0].click();
  });firstVisible('2027-01-01','rapid next twice');
  cy.get('[data-testid="routine-calendar-prev"]').click();firstVisible('2026-12-31','previous after rapid steps');
  cy.get('[data-testid="routine-calendar-prev"]').click();firstVisible('2026-12-30','return to Wednesday');
  cy.get('[data-testid="routine-calendar-2026-12-30"]').contains('Uma atividade de leitura com título bastante longo para testar a quebra de linha').should('exist');
  cy.get('[data-testid="routine-calendar-2027-01-02"]').contains('Atividade no sábado').should('exist');
  cy.viewport(1280,900);checkOrder();firstVisible('2026-12-30','resize desktop');cy.injectAxe();cy.checkA11y('main');
 });
});

describe('B07 seleção semanal mantém foco de teclado durante mudanças de escopo',()=>{
 it('Enter seleciona família inicial, troca criança e família sem remontar o controle focado',()=>{
  cy.viewport(320,640);
  const id=(n:number)=>'00000000-0000-4000-8000-00000000000'+n;
  const familyA={id:id(1),name:'Família A',timezone:'America/Sao_Paulo',children:[{id:id(2),displayName:'Criança A',avatarKey:null},{id:id(3),displayName:'Criança B',avatarKey:null}]};
  const familyB={id:id(4),name:'Família B',timezone:'America/Sao_Paulo',children:[{id:id(5),displayName:'Criança C',avatarKey:null},{id:id(6),displayName:'Criança D',avatarKey:null}]};
  type BasePort=NonNullable<React.ComponentProps<typeof FamilyAccessProvider>['port']>;
  const unavailable=async()=>({ok:false,error:'unavailable'} as const);
  const basePort:BasePort={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:{kind:'guardian',profile:{id:id(7),displayName:'Responsável'},families:[familyA,familyB]}}),
   signUpGuardian:unavailable,loginGuardian:unavailable,signOut:unavailable,createFamily:unavailable,createChild:unavailable,generatePairingCode:unavailable,pairChildDevice:unavailable,listChildDevices:unavailable,revokeProfileAccess:unavailable,revokePairingCode:unavailable};
  const readWeek=cy.stub().as('readWeek').callsFake(async(input:{familyId:string;childId:string;weekStart?:string})=>({ok:true,data:{...week,weekStart:input.weekStart??week.weekStart,weekEnd:input.weekStart?'2026-12-27':week.weekEnd,occurrences:[{...first,id:input.childId,scheduledDate:input.weekStart??first.scheduledDate,title:'Rotina de '+input.childId} ]}}));
  const port={...basePort,getMyDay:unavailable,getChildWeek:readWeek};
  const nav:React.ComponentProps<typeof NavigationProvider>['navigation']={logo:<BrandText>Fixture CresceDia</BrandText>,push:()=>{},replace:()=>{},back:()=>{},Link:({children})=><>{children}</>};
  mount(<UIProvider><main><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="guardian"><WeeklyRoutineScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></main></UIProvider>);
  const select=(label:string)=>{
   const selector='button[aria-label="'+label+'"]';
   cy.get(selector).focus().should('be.focused');
   cy.press(Cypress.Keyboard.Keys.ENTER);
   cy.get(selector).should('have.attr','aria-pressed','true').should('be.focused');
  };
  select('Família A');
  cy.get('button[aria-label="Criança A"]').should('exist');
  cy.get('button[aria-label="Toda a família"]').should('have.attr','aria-pressed','true');
  cy.contains('Rotina de '+id(2)).should('exist');cy.contains('Rotina de '+id(3)).should('exist');
  // Real rendered weekly header, not a CSS-only expectation. Keep controls
  // compact on desktop; wrap the link without crowding the child selector.
  cy.get('body').invoke('css','margin','0');
  for(const width of [1280,360,320]){
   cy.viewport(width,width===1280?900:640);
   cy.get('[data-testid="routine-week-date-control"]').should(group=>{
    const doc=group[0].ownerDocument;
    const rect=(id:string)=>{const node=doc.querySelector('[data-testid="'+id+'"]');if(!node)throw Error('Missing '+id);return node.getBoundingClientRect();};
    const date=rect('routine-week-date-control'),prev=rect('routine-week-prev'),range=rect('routine-week-range'),next=rect('routine-week-next');
    expect(date.left).to.be.at.least(0);expect(date.right).to.be.at.most(width);
    if(width===1280){expect(date.width).to.be.at.least(200);expect(date.width).to.be.at.most(260);}
    expect(prev.width).to.be.at.least(48);expect(prev.height).to.be.at.least(48);expect(next.width).to.be.at.least(48);expect(next.height).to.be.at.least(48);
    expect(prev.right).to.be.at.most(range.left);expect(range.right).to.be.at.most(next.left);
    expect(Math.abs((prev.top+prev.bottom-range.top-range.bottom)/2)).to.be.at.most(2);
    expect(Math.abs((next.top+next.bottom-range.top-range.bottom)/2)).to.be.at.most(2);
    const scope=rect('routine-week-scope-actions'),selector=rect('routine-week-child-selector'),manage=rect('routine-week-manage-tasks');
    expect(manage.height).to.be.at.least(48);expect(manage.left).to.be.at.least(scope.left-1);expect(manage.right).to.be.at.most(scope.right+1);
    if(width===1280){expect(manage.left).to.be.at.least(selector.right-1);expect(Math.abs(manage.right-scope.right)).to.be.at.most(2);expect(Math.abs((selector.top+selector.bottom-manage.top-manage.bottom)/2)).to.be.at.most(2);}
    else expect(manage.top).to.be.at.least(selector.bottom-1);
   });
   cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(width));
  }
  select('Criança A');
  cy.contains('Rotina de '+id(2)).should('exist');cy.get('button[aria-label="Criança A"]').should('be.focused');
  cy.get('[data-testid="routine-week-prev"]').click();
  cy.get('@readWeek').should('have.been.calledWith',{familyId:id(1),childId:id(2),weekStart:'2026-12-21'});
  select('Criança B');
  cy.get('@readWeek').should('have.been.calledWith',{familyId:id(1),childId:id(3),weekStart:'2026-12-21'});
  cy.contains('Rotina de '+id(3)).should('exist');cy.contains('Rotina de '+id(2)).should('not.exist');cy.get('button[aria-label="Criança B"]').should('be.focused');
  select('Família B');
  cy.get('button[aria-label="Criança C"]').should('exist');cy.get('button[aria-label="Família B"]').should('be.focused');
  cy.contains('Rotina de '+id(3)).should('not.exist');
  cy.contains('Rotina de '+id(5)).should('exist');cy.contains('Rotina de '+id(6)).should('exist');
  select('Criança C');
  cy.contains('Rotina de '+id(5)).should('exist');cy.get('button[aria-label="Criança C"]').should('be.focused');
  cy.get('@readWeek').should('have.been.calledWith',{familyId:id(4),childId:id(5),weekStart:undefined});
 });
});

describe('B07 painel semanal consolidado rejeita respostas incompletas ou divergentes',()=>{
 const id=(n:number)=>'00000000-0000-4000-8000-00000000000'+n;
 const family={id:id(1),name:'Família',timezone:week.timezone,children:[{id:id(2),displayName:'Criança A',avatarKey:null},{id:id(3),displayName:'Criança B',avatarKey:null}]};
 const scenarios:{name:string;divergence:Partial<ChildWeek>|null}[]=[
  {name:'falha na consulta',divergence:null},
  {name:'data local divergente',divergence:{localDate:'2026-12-29'}},
  {name:'início da semana divergente',divergence:{weekStart:'2026-12-21'}},
  {name:'fim da semana divergente',divergence:{weekEnd:'2026-12-27'}},
  {name:'fuso divergente',divergence:{timezone:'UTC'}}
 ];
 for(const {name,divergence} of scenarios)it(name+' e recuperação ao tentar novamente',()=>{
  let compatible=false;
  type BasePort=NonNullable<React.ComponentProps<typeof FamilyAccessProvider>['port']>;
  const unavailable=async()=>({ok:false,error:'unavailable'} as const);
  const basePort:BasePort={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:{kind:'guardian',profile:{id:id(4),displayName:'Responsável'},families:[family]}}),
   signUpGuardian:unavailable,loginGuardian:unavailable,signOut:unavailable,createFamily:unavailable,createChild:unavailable,generatePairingCode:unavailable,pairChildDevice:unavailable,listChildDevices:unavailable,revokeProfileAccess:unavailable,revokePairingCode:unavailable};
  const readWeek=cy.stub().as('readWeek').callsFake(async(input:{childId:string})=>{
   const second=input.childId===family.children[1].id;
   if(second&&!compatible&&!divergence)return {ok:false,error:'unavailable'} as const;
   return {ok:true,data:{...week,occurrences:[{...first,id:second?id(8):first.id,title:second?'Rotina exclusiva B':'Rotina exclusiva A',status:second?'awaiting_approval':'completed'}],
    ...(second&&!compatible?divergence:{})}} as const;
  });
  const port={...basePort,getMyDay:unavailable,getChildWeek:readWeek};
  const nav:React.ComponentProps<typeof NavigationProvider>['navigation']={logo:<BrandText>Fixture CresceDia</BrandText>,push:()=>{},replace:()=>{},back:()=>{},Link:({children})=><>{children}</>};
  mount(<UIProvider><main><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="guardian"><WeeklyRoutineScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></main></UIProvider>);
  cy.contains('Não foi possível carregar').should('exist');
  cy.get('@readWeek').should('have.been.calledTwice');
  cy.get('[data-testid^="routine-count-"]').should('not.exist');
  cy.contains('Rotina exclusiva A').should('not.exist');cy.contains('Rotina exclusiva B').should('not.exist');
  cy.contains('Nenhuma atividade nesta semana.').should('not.exist');
  cy.then(()=>{compatible=true;});
  cy.contains('button','Tentar novamente').click();
  cy.contains('Rotina exclusiva A').should('exist');cy.contains('Rotina exclusiva B').should('exist');
  cy.get('[data-testid="routine-count-completed"]').contains(/^1$/).should('exist');
  cy.get('[data-testid="routine-count-pending"]').contains(/^0$/).should('exist');
  cy.get('[data-testid="routine-count-awaiting"]').contains(/^1$/).should('exist');
  cy.contains('Não foi possível carregar').should('not.exist');
  cy.contains('Nenhuma atividade nesta semana.').should('not.exist');
  cy.get('@readWeek').should('have.callCount',4);
 });
});
