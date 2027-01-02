/// <reference types="cypress" />
import React from 'react';
import {mount} from 'cypress/react';
import 'cypress-axe';
import {UIProvider,BrandText,ScreenFrame,brand} from '@hackathon/ui';
import {GuidedTaskView,FamilyAccessProvider,NavigationProvider,WeeklyRoutineScreen,TaskDetailsScreen,DayContent} from '@hackathon/presentation';
type Task=React.ComponentProps<typeof GuidedTaskView>['task'];
const provenance={actorName:'Responsável dois',actorKind:'guardian' as const,confirmedAt:'2026-12-29T12:00:00Z',timezone:'America/Sao_Paulo'};
const task:Task={id:'00000000-0000-4000-8000-000000000001',title:'Atividade exemplo',description:null,category:'school',iconKey:'book',status:'in_progress',durationMinutes:3,steps:[]};
describe('B10 — conclusão guiada: fixture de apresentação',()=>{
 it('registro explícito por teclado, feedback apenas pelo status confirmado, sem overflow em 320px',()=>{
  cy.viewport(320,640);
  const submit=cy.stub().as('submit');
  const view=(status:Task['status'])=><UIProvider><main><GuidedTaskView task={{...task,status,...(status==='completed'?{confirmation:provenance}:{})}} logo={<BrandText>Fixture CresceDia</BrandText>} focused={false} busy={false} onStart={()=>{}} onStep={()=>{}} onFocus={()=>{}} onBack={()=>{}} onSubmit={submit}/></main></UIProvider>;
  mount(view('in_progress'));cy.get('[data-testid="guided-submit"]').should(button=>{expect(button[0].getBoundingClientRect().height).to.be.at.least(48);});
  cy.get('[data-testid="guided-submit"]').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);cy.get('@submit').should('have.been.calledOnce');
  cy.get('[data-testid="guided-completion-feedback"]').should('not.exist');
  mount(view('awaiting_approval'));cy.get('[data-testid="guided-completion-feedback"]').should('contain.text','Aguardando confirmação');cy.get('[data-testid="guided-submit"]').should('not.exist');
  mount(view('completed'));cy.get('[data-testid="guided-completion-feedback"]').should('contain.text','Atividade concluída!');
  cy.get('[data-testid="guided-confirmation-provenance"]').should('contain.text','Confirmado por Responsável dois (responsável)').and('contain.text','29/12/2026').and('contain.text','09:00');
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.injectAxe();cy.checkA11y('main');
 });
 it('aprovação no painel transfere foco por teclado e Cancelar devolve ao acionador sem mutação',()=>{
  cy.viewport(1280,900);
  let currentStatus:'awaiting_approval'|'completed'='awaiting_approval';
  const approve=cy.stub().as('approve');approve.resolves({ok:false,error:'unavailable'});
  const unavailable=async()=>({ok:false as const,error:'unavailable' as const});
  const childId='00000000-0000-4000-8000-000000000002',familyId='00000000-0000-4000-8000-000000000003',guardianId='00000000-0000-4000-8000-000000000004';
  const family={id:familyId,name:'Família exemplo',timezone:'America/Sao_Paulo',children:[{id:childId,displayName:'Criança exemplo',avatarKey:null}]};
  const port={
   subscribeIdentityChange:()=>()=>{},
   getContext:async()=>({ok:true as const,data:{kind:'guardian' as const,profile:{id:guardianId,displayName:'Responsável exemplo'},families:[family]}}),
   signUpGuardian:unavailable,loginGuardian:unavailable,signOut:unavailable,createFamily:unavailable,createChild:unavailable,
   generatePairingCode:unavailable,pairChildDevice:unavailable,listChildDevices:unavailable,revokeProfileAccess:unavailable,revokePairingCode:unavailable,
   getMyDay:unavailable,getChildWeek:async()=>({ok:true as const,data:{localDate:'2026-12-28',timezone:family.timezone,weekStart:'2026-12-28',weekEnd:'2027-01-03',
    occurrences:[{id:task.id,title:task.title,category:task.category,iconKey:task.iconKey,status:currentStatus,...(currentStatus==='completed'?{confirmation:provenance}:{}),scheduledDate:'2026-12-28',scheduledTime:null,dayPeriod:'morning' as const}]}}),
   submitMyTask:unavailable,approveTask:approve,completeForChild:unavailable,getPointsHistory:unavailable,
   getPointsWallet:async()=>({ok:true as const,data:{childId,balance:'0'}})
  };
  const logo=<BrandText>Fixture CresceDia</BrandText>,noop=()=>{};
  mount(<UIProvider><NavigationProvider navigation={{logo,push:noop,replace:noop,back:noop,Link:({label})=><span>{label}</span>}}><FamilyAccessProvider port={port} deviceLabel="Fixture"><main><WeeklyRoutineScreen/></main></FamilyAccessProvider></NavigationProvider></UIProvider>);
  const trigger='[data-testid="guardian-completion-'+task.id+'"]',panel='[data-testid="guardian-completion-confirm-'+task.id+'"]';
  cy.get(trigger).focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get(panel).should('contain.text','Confirmar aprovação?');
  cy.get(panel).contains('button',/^Confirmar$/).should('be.focused');
  cy.get('@approve').should('not.have.been.called');
  cy.press(Cypress.Keyboard.Keys.TAB);
  cy.get(panel).contains('button',/^Cancelar$/).should('be.focused');
  cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get(panel).should('not.exist');cy.get(trigger).should('be.focused');
  cy.get('@approve').should('not.have.been.called');
  cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get(panel).contains('button',/^Confirmar$/).should('be.focused');
  cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@approve').should('have.been.calledOnceWith',{occurrenceId:task.id});
  cy.get(panel).should('exist');
  cy.get(panel).contains('button',/^Confirmar$/).should('be.focused');
  cy.get(panel).find('[role="alert"]').should('contain.text','Não foi possível concluir agora.').should('be.visible');
  cy.get(panel).contains('Não foi possível concluir agora.').should('be.visible');
  cy.then(()=>{approve.callsFake(async()=>{currentStatus='completed';return {ok:true,data:{...task,status:'completed'}};});});
  cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@approve').should('have.been.calledTwice');
  cy.get(trigger).should('not.exist');cy.get(panel).should('not.exist');
  cy.get('[data-testid="routine-task-title-'+task.id+'"]').should('have.attr','role','heading').and('be.focused');
  cy.get('[data-testid="routine-confirmation-'+task.id+'"]').should('contain.text','Confirmado por Responsável dois (responsável)').and('contain.text','09:00');
 });
 for(const scenario of [{status:'completed',move:false},{status:'awaiting_approval',move:false},{status:'awaiting_approval',move:true}] as const)
 it('submissão por teclado: '+scenario.status+(scenario.move?' sem roubar foco deslocado':' foca confirmação real'),()=>{
  cy.viewport(320,640);
  const childId='00000000-0000-4000-8000-000000000002',familyId='00000000-0000-4000-8000-000000000003';
  const unavailable=async()=>({ok:false as const,error:'unavailable' as const});
  let current=task,release:()=>void=()=>{throw Error('submission not started');};
  const submit=cy.stub().as('submitReal');
  submit.callsFake(async()=>{
   if(scenario.move)await new Promise<void>(resolve=>{release=resolve;});
   current={...task,status:scenario.status};return {ok:true,data:current};
  });
  const port={
   subscribeIdentityChange:()=>()=>{},
   getContext:async()=>({ok:true as const,data:{kind:'child' as const,profile:{id:childId,displayName:'Criança exemplo',avatarKey:null},family:{id:familyId,name:'Família exemplo'}}}),
   signUpGuardian:unavailable,loginGuardian:unavailable,signOut:unavailable,createFamily:unavailable,createChild:unavailable,
   generatePairingCode:unavailable,pairChildDevice:unavailable,listChildDevices:unavailable,revokeProfileAccess:unavailable,revokePairingCode:unavailable,
   getMyTask:async()=>({ok:true as const,data:current}),startMyTask:unavailable,completeMyTaskStep:unavailable,
   submitMyTask:submit,approveTask:unavailable,completeForChild:unavailable,getPointsHistory:unavailable,getPointsWallet:unavailable,
  };
  const logo=<BrandText>Fixture CresceDia</BrandText>,noop=()=>{};
  mount(<UIProvider><NavigationProvider navigation={{logo,push:noop,replace:noop,back:noop,Link:({label})=><span>{label}</span>}}><FamilyAccessProvider port={port} deviceLabel="Fixture"><main><TaskDetailsScreen id={task.id}/></main></FamilyAccessProvider></NavigationProvider></UIProvider>);
  cy.get('[data-testid="guided-submit"]').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@submitReal').should('have.been.calledOnceWith',{occurrenceId:task.id});
  if(scenario.move){
   cy.get('button[aria-label="Voltar para Meu dia"]').focus().should('be.focused');
   cy.then(()=>release());
  }
  cy.get('[data-testid="guided-completion-heading"]').should('have.attr','role','heading').and('have.text',scenario.status==='completed'?'Atividade concluída!':'Aguardando confirmação');
  cy.get('[data-testid="guided-submit"]').should('not.exist');
  if(scenario.move)cy.get('button[aria-label="Voltar para Meu dia"]').should('be.focused');
  else cy.get('[data-testid="guided-completion-heading"]').should('be.focused').and('be.visible');
 });
});

describe('B10.2 — devolução, retomada e lote',()=>{
 const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const childId=id(20),familyId=id(21),guardianId=id(22);
 const family={id:familyId,name:'Família exemplo',timezone:'America/Sao_Paulo',children:[{id:childId,displayName:'Criança exemplo',avatarKey:null}]};
 const returnNote={feedback:'Revise com calma.',actorName:'Responsável exemplo',returnedAt:'2026-12-29T12:00:00Z'};
 const gone=async()=>({ok:false as const,error:'unavailable' as const});
 const common={subscribeIdentityChange:()=>()=>{},signUpGuardian:gone,loginGuardian:gone,signOut:gone,createFamily:gone,createChild:gone,
  generatePairingCode:gone,pairChildDevice:gone,listChildDevices:gone,revokeProfileAccess:gone,revokePairingCode:gone,
  submitMyTask:gone,approveTask:gone,completeForChild:gone,getPointsWallet:gone,getPointsHistory:gone};
 const logo=<BrandText>Fixture CresceDia</BrandText>,noop=()=>{};
 for(const state of ['returned','in_progress'] as const)
 it('Meu dia: orientação da atividade '+state+' tem contraste no destaque e no cartão claro',()=>{
  cy.viewport(320,640);
  type Occurrence=React.ComponentProps<typeof DayContent>['day']['occurrences'][number];
  const featured:Occurrence={id:id(41),title:'Em destaque',category:'school',iconKey:'book',status:state,scheduledDate:'2026-12-29',scheduledTime:'08:00',dayPeriod:null,attemptId:id(42),attemptNumber:state==='returned'?1:2,latestReturn:returnNote};
  const neutral:Occurrence={...featured,id:id(43),title:'Em outro período',scheduledTime:'14:00',attemptId:id(44),status:'returned',attemptNumber:1};
  mount(<UIProvider><main><ScreenFrame logo={logo}><DayContent day={{localDate:'2026-12-29',timezone:family.timezone,occurrences:[featured,neutral]}} refresh={noop} showRefresh={false} onOpenTask={noop}/></ScreenFrame></main></UIProvider>);
  const luminance=(hex:string)=>hex.slice(1).match(/../g)!.map(c=>parseInt(c,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
  const contrast=(a:string,b:string)=>{const [light,dark]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (light+0.05)/(dark+0.05);};
  expect(contrast(brand.surface,brand.primary)).to.be.at.least(4.5);
  expect(contrast(brand.ink,brand.surface)).to.be.at.least(4.5);
  expect(contrast(brand.muted,brand.surface)).to.be.at.least(4.5);
  const checkLabel=(caption:string,color:string)=>{
   cy.contains(caption).scrollIntoView().should('have.css','color',color).and('be.visible');
   // Re-query the actual element after assertions: Cypress's polymorphic
   // should/and chain may change the TypeScript subject.
   cy.contains<HTMLElement>(caption).then(label=>{
    const element=label[0];
    if(!element)throw new Error('Visible feedback label is missing.');
    const bounds=element.getBoundingClientRect();
    expect(bounds.left).to.be.at.least(-1);expect(bounds.right).to.be.at.most(321);
    expect(bounds.height).to.be.greaterThan(0);
   });
  };
  // ScreenFrame uses a scrolling viewport; the later period is deliberately below
  // the fold. Scroll to each actual label before requiring visibility, without
  // allowing horizontal overflow or replacing the real clipping check.
  cy.get('[data-testid="routine-hero"]').scrollIntoView().should('have.css','background-color','rgb(80, 64, 176)').within(()=>{
   cy.get('[data-testid="routine-return-feedback-'+featured.id+'"]').scrollIntoView().should('be.visible').within(()=>{
    for(const caption of ['Orientação do responsável',returnNote.feedback,returnNote.actorName,'Tentativa atual: '+featured.attemptNumber])
     checkLabel(caption,'rgb(255, 255, 255)');
   });
  });
  cy.get('[data-testid="routine-hero"]').scrollIntoView();cy.screenshot('b10-feedback-hero-'+state+'-320');
  cy.get('[data-testid="routine-return-feedback-'+neutral.id+'"]').scrollIntoView().should('be.visible').within(()=>{
   for(const caption of ['Orientação do responsável',returnNote.feedback])checkLabel(caption,'rgb(37, 35, 67)');
   for(const caption of [returnNote.actorName,'Tentativa atual: 1'])checkLabel(caption,'rgb(98, 92, 118)');
  });
  cy.get('[data-testid="routine-return-feedback-'+neutral.id+'"]').scrollIntoView();cy.screenshot('b10-feedback-neutral-'+state+'-320');
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.injectAxe();cy.checkA11y('main');
 });

 it('retomadas anteriores ficam numa seção própria, em ordem original, sem alterar a rotina de hoje',()=>{
  cy.viewport(320,640);
  type Occurrence=React.ComponentProps<typeof DayContent>['day']['occurrences'][number];
  const today:Occurrence={id:id(51),title:'Leitura de hoje',category:'school',iconKey:'book',status:'pending',scheduledDate:'2026-12-31',scheduledTime:'08:00',dayPeriod:null};
  const returned:Occurrence={...today,id:id(52),title:'Revisar caderno',scheduledDate:'2026-12-30',status:'returned',attemptId:id(54),attemptNumber:1,latestReturn:returnNote};
  const resumed:Occurrence={...today,id:id(53),title:'Organizar materiais',scheduledDate:'2026-12-29',status:'in_progress',attemptId:id(55),attemptNumber:2,latestReturn:returnNote};
  const open=cy.stub().as('openPrior');
  const view=(pastRetries?:Occurrence[])=><UIProvider><main><ScreenFrame logo={logo}><DayContent day={{localDate:'2026-12-31',timezone:family.timezone,occurrences:[today],...(pastRetries?{pastRetries}:{})}} refresh={noop} showRefresh={false} onOpenTask={open}/></ScreenFrame></main></UIProvider>;
  mount(view([returned,resumed]));
  cy.get('[data-testid="routine-hero"]').should('contain.text',today.title).and('not.contain.text',returned.title).and('not.contain.text',resumed.title);
  cy.get('[data-testid="routine-periods"]').should('not.contain.text',returned.title).and('not.contain.text',resumed.title);
  cy.get('[data-testid="routine-prior-retries"]').scrollIntoView().should('be.visible').within(()=>{
   cy.contains('Atividades de dias anteriores').should('exist');
   cy.get('[data-testid^="routine-prior-retry-"]').eq(0).should('contain.text',resumed.title).and('contain.text','Data original: 29 dez 2026').and('contain.text','Tentativa atual: 2');
   cy.get('[data-testid^="routine-prior-retry-"]').eq(1).should('contain.text',returned.title).and('contain.text','Data original: 30 dez 2026').and('contain.text',returnNote.feedback);
   cy.get('[data-testid="routine-open-'+returned.id+'"]').scrollIntoView().should('be.visible').click();
  });
  cy.get('@openPrior').should('have.been.calledOnceWith',returned.id);
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.injectAxe();cy.checkA11y('main');
  mount(view());cy.get('[data-testid="routine-prior-retries"]').should('not.exist');
 });

 const layout=(port:React.ComponentProps<typeof FamilyAccessProvider>['port'],content:React.ReactNode)=><UIProvider><NavigationProvider navigation={{logo,push:noop,replace:noop,back:noop,Link:({label})=><span>{label}</span>}}><FamilyAccessProvider port={port} deviceLabel="Fixture"><main>{content}</main></FamilyAccessProvider></NavigationProvider></UIProvider>;
 it('lote com sucesso, erro definitivo e resposta perdida reconciliada; não reenvia e cabe em 320px',()=>{
  cy.viewport(320,640);
  let tasks:Task[]=[{...task,id:id(23),title:'Leitura',status:'awaiting_approval',attemptId:id(33),attemptNumber:1},
   {...task,id:id(24),title:'Materiais',status:'awaiting_approval',attemptId:id(34),attemptNumber:1},
   {...task,id:id(25),title:'Mochila',status:'awaiting_approval',attemptId:id(35),attemptNumber:1}];
  const getChildWeek=cy.stub().callsFake(async()=>({ok:true,data:{localDate:'2026-12-28',timezone:family.timezone,weekStart:'2026-12-28',weekEnd:'2027-01-03',
    occurrences:tasks.map(t=>({...t,scheduledDate:'2026-12-28',scheduledTime:null,dayPeriod:'morning'}))}})).as('weekRead');
  let releaseFirst:()=>void=()=>{throw Error('first approval not started');};
  const approve=cy.stub().callsFake(async(input:{occurrenceId:string;attemptId:string})=>{
   const target=tasks.find(t=>t.id===input.occurrenceId)!;
   expect(input.attemptId).to.eq(target.attemptId);
   if(target.id===id(23))await new Promise<void>(resolve=>{releaseFirst=resolve;});
   if(target.id===id(24))return {ok:false,error:'validation_error'};
   const result={...target,status:'completed' as const,confirmation:provenance};tasks=tasks.map(t=>t.id===target.id?result:t);
   return target.id===id(25)?{ok:false,error:'unavailable'}:{ok:true,data:result};
  }).as('batchApprove');
  const port={...common,getContext:async()=>({ok:true as const,data:{kind:'guardian' as const,profile:{id:guardianId,displayName:'Responsável exemplo'},families:[family]}}),getMyDay:gone,getChildWeek,approveTask:approve,
   getPointsWallet:async()=>({ok:true as const,data:{childId,balance:'0'}})};
  mount(layout(port,<WeeklyRoutineScreen/>));
  cy.get('[data-testid="batch-open"]').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('[data-testid="batch-select-all"]').should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);cy.get('[data-testid="batch-selection-count"]').should('contain.text','3 selecionadas');
  cy.get('[data-testid="batch-review"]').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('[data-testid="batch-confirm"]').should('be.focused');cy.get('@batchApprove').should('not.have.been.called');
  cy.get('[data-testid="batch-back"]').focus();cy.press(Cypress.Keyboard.Keys.ENTER);cy.get('[data-testid="batch-review"]').should('be.focused');
  cy.press(Cypress.Keyboard.Keys.ENTER);cy.get('[data-testid="batch-confirm"]').should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('[data-testid="batch-progress-heading"]').should('be.focused');cy.get('[data-testid="batch-progress"]').should('contain.text','0 de 3 processadas');
  cy.then(()=>releaseFirst());
  cy.get('[data-testid="batch-approval-results"]').should('contain.text','2 de 3 confirmações verificadas.');
  cy.get('[data-testid="batch-results-heading"]').should('be.focused');
  cy.get('[data-testid="batch-result-'+id(24)+'"]').should('contain.text','Não confirmada');
  cy.get('[data-testid="batch-result-'+id(25)+'"]').should('contain.text','Confirmada');
  cy.get('@batchApprove').should('have.been.calledThrice');cy.get('@weekRead').its('callCount').should('be.greaterThan',1);
  cy.get('[data-testid="batch-close"]').focus();cy.press(Cypress.Keyboard.Keys.ENTER);cy.get('[data-testid="batch-open"]').should('be.focused');
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.injectAxe();cy.checkA11y('main');
 });
 it('devolução exige orientação e não permite concluir pela criança antes da retomada',()=>{
  cy.viewport(360,640);let current:Task={...task,id:id(26),status:'awaiting_approval',attemptId:id(36),attemptNumber:1};
  const giveBack=cy.stub().callsFake(async(input:{occurrenceId:string;attemptId:string;feedback:string})=>{
   expect(input).to.deep.eq({occurrenceId:current.id,attemptId:current.attemptId,feedback:returnNote.feedback});
   current={...current,status:'returned',latestReturn:returnNote};return {ok:true,data:current};
  }).as('returnTask');
  const port={...common,getContext:async()=>({ok:true as const,data:{kind:'guardian' as const,profile:{id:guardianId,displayName:'Responsável exemplo'},families:[family]}}),getMyDay:gone,
   getChildWeek:async()=>({ok:true as const,data:{localDate:'2026-12-28',timezone:family.timezone,weekStart:'2026-12-28',weekEnd:'2027-01-03',occurrences:[{...current,scheduledDate:'2026-12-28',scheduledTime:null,dayPeriod:'morning' as const}]}}),
   returnTask:giveBack};
  mount(layout(port,<WeeklyRoutineScreen/>));
  cy.get('[data-testid="guardian-return-'+current.id+'"]').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('[data-testid="guardian-return-feedback-'+current.id+'"]').should('be.focused');
  cy.get('[data-testid="guardian-completion-submit-'+current.id+'"]').should('be.disabled');
  cy.get('[data-testid="guardian-return-feedback-'+current.id+'"]').type(returnNote.feedback).should('have.value',returnNote.feedback);
  const submit='[data-testid="guardian-completion-submit-'+current.id+'"]';
  // This is the keyboard journey; do not switch to a pointer action that
  // auto-scrolls two nested viewports. Real HTTP E2E exercises pointer return.
  cy.get(submit).scrollIntoView({duration:0});
  cy.get(submit).should('be.visible').and('be.enabled').focus().should('be.focused');
  cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@returnTask').should('have.been.calledOnce');
  cy.get('[data-testid="routine-return-feedback-'+current.id+'"]').should('contain.text',returnNote.feedback);
  cy.get('[data-testid="guardian-completion-'+current.id+'"]').should('not.exist');
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(360));cy.injectAxe();cy.checkA11y('main');
 });
 it('retomada explícita troca tentativa, preserva etapa e feedback; não registra antes de novo clique',()=>{
  cy.viewport(320,640);let current:Task={...task,id:id(27),status:'returned',attemptId:id(37),attemptNumber:1,latestReturn:returnNote,steps:[{id:id(38),position:1,instruction:'Ler',durationMinutes:1,done:true}]};
  const resume=cy.stub().callsFake(async(input:{occurrenceId:string;attemptId:string})=>{expect(input).to.deep.eq({occurrenceId:current.id,attemptId:id(37)});current={...current,status:'in_progress',attemptId:id(39),attemptNumber:2};return {ok:true,data:current};}).as('resumeTask');
  const submit=cy.stub().callsFake(async(input:{occurrenceId:string;attemptId:string})=>{expect(input.attemptId).to.eq(id(39));current={...current,status:'awaiting_approval'};return {ok:true,data:current};}).as('submitAgain');
  const port={...common,getContext:async()=>({ok:true as const,data:{kind:'child' as const,profile:family.children[0],family:{id:familyId,name:family.name}}}),
   getMyTask:async()=>({ok:true as const,data:current}),startMyTask:gone,completeMyTaskStep:gone,resumeMyTask:resume,submitMyTask:submit};
  mount(layout(port,<TaskDetailsScreen id={current.id}/>));
  cy.get('[data-testid="guided-return-feedback"]').should('contain.text',returnNote.feedback);cy.get('[data-testid="guided-submit"]').should('not.exist');
  cy.get('[data-testid="guided-resume"]').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@resumeTask').should('have.been.calledOnce');cy.get('@submitAgain').should('not.have.been.called');
  cy.get('[data-testid="guided-completion-ready-heading"]').should('be.focused');cy.get('[data-testid="guided-return-history"]').should('contain.text','Tentativa atual: 2');
  cy.get('[data-testid="guided-step-done"]').should('not.exist');cy.get('[data-testid="guided-submit"]').click();
  cy.get('@submitAgain').should('have.been.calledOnce');cy.get('[data-testid="guided-completion-feedback"]').should('contain.text','Aguardando confirmação');
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.injectAxe();cy.checkA11y('main');
 });
 for(const scenario of [
  {mode:'approve',transport:'unavailable',move:false,invalid:'none'},
  {mode:'return',transport:'throw',move:false,invalid:'none'},
  {mode:'approve',transport:'throw',move:true,invalid:'none'},
  {mode:'return',transport:'unavailable',move:false,invalid:'feedback'},
  {mode:'approve',transport:'unavailable',move:false,invalid:'attempt'},
  {mode:'approve',transport:'unavailable',move:false,invalid:'read'}
 ] as const)
 it('responsável: resposta perdida '+scenario.mode+'/'+scenario.transport+'/'+scenario.invalid+(scenario.move?' sem roubar foco':''),()=>{
  cy.viewport(1280,900);
  let current:Task={...task,id:id(61),status:'awaiting_approval',attemptId:id(62),attemptNumber:1};
  const occurrenceId=current.id,attemptId=current.attemptId;
  let readFails=false,release:()=>void=()=>{throw Error('mutation not started');};
  const mutate=cy.stub().callsFake(async(input:{occurrenceId:string;attemptId?:string;feedback?:string})=>{
   expect(input.occurrenceId).to.eq(occurrenceId);expect(input.attemptId).to.eq(attemptId);
   if(scenario.mode==='return')expect(input.feedback).to.eq(returnNote.feedback);
   if(scenario.move)await new Promise<void>(resolve=>{release=resolve;});
   current=scenario.mode==='return'?{...current,status:'returned',latestReturn:{...returnNote,feedback:scenario.invalid==='feedback'?'Outra orientação':returnNote.feedback}}:
    {...current,status:'completed',confirmation:provenance,attemptId:scenario.invalid==='attempt'?id(63):attemptId};
   readFails=scenario.invalid==='read';
   if(scenario.transport==='throw')throw Error('transport lost');
   return {ok:false,error:'unavailable'};
  }).as('lostGuardianMutation');
  const port={...common,getContext:async()=>({ok:true as const,data:{kind:'guardian' as const,profile:{id:guardianId,displayName:'Responsável exemplo'},families:[family]}}),getMyDay:gone,
   getChildWeek:async()=>readFails?{ok:false as const,error:'unavailable' as const}:{ok:true as const,data:{localDate:'2026-12-28',timezone:family.timezone,weekStart:'2026-12-28',weekEnd:'2027-01-03',occurrences:[{...current,scheduledDate:'2026-12-28',scheduledTime:null,dayPeriod:'morning' as const}]}},
   approveTask:mutate,returnTask:mutate,getPointsWallet:async()=>({ok:true as const,data:{childId,balance:'0'}})};
  mount(layout(port,<WeeklyRoutineScreen/>));
  const trigger='[data-testid="guardian-'+(scenario.mode==='return'?'return':'completion')+'-'+occurrenceId+'"]';
  const submit='[data-testid="guardian-completion-submit-'+occurrenceId+'"]';
  cy.get(trigger).focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  if(scenario.mode==='return')cy.get('[data-testid="guardian-return-feedback-'+occurrenceId+'"]').should('be.focused').type(returnNote.feedback);
  cy.get(submit).focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@lostGuardianMutation').should('have.been.calledOnce');
  if(scenario.move){cy.get('[data-testid="routine-week-manage-tasks"]').focus().should('be.focused');cy.then(()=>release());}
  const title='[data-testid="routine-task-title-'+occurrenceId+'"]';
  if(scenario.invalid==='read'){cy.get(title).should('not.exist');}
  else{
   cy.get(trigger).should('not.exist');
   cy.get(title).should('have.attr','role','heading');
   if(scenario.mode==='return')cy.get('[data-testid="routine-return-feedback-'+occurrenceId+'"]').should('contain.text',scenario.invalid==='feedback'?'Outra orientação':returnNote.feedback);
   else cy.get('[data-testid="routine-confirmation-'+occurrenceId+'"]').should('exist');
   if(scenario.move)cy.get('[data-testid="routine-week-manage-tasks"]').should('be.focused');
   else if(scenario.invalid==='none')cy.get(title).should('be.focused');
   else cy.get(title).should('not.be.focused');
  }
  cy.get('@lostGuardianMutation').should('have.been.calledOnce'); // Never resend from recovery.
 });

 for(const scenario of [
  {mode:'submit',transport:'unavailable',move:false,invalid:'none'},
  {mode:'resume',transport:'throw',move:false,invalid:'none'},
  {mode:'submit',transport:'throw',move:true,invalid:'none'},
  {mode:'resume',transport:'unavailable',move:true,invalid:'none'},
  {mode:'submit',transport:'unavailable',move:false,invalid:'attempt'},
  {mode:'resume',transport:'unavailable',move:false,invalid:'steps'},
  {mode:'submit',transport:'unavailable',move:false,invalid:'read'}
 ] as const)
 it('criança: resposta perdida '+scenario.mode+'/'+scenario.transport+'/'+scenario.invalid+(scenario.move?' sem roubar foco':''),()=>{
  cy.viewport(320,640);
  let current:Task={...task,id:id(71),status:scenario.mode==='submit'?'in_progress':'returned',attemptId:id(72),attemptNumber:1,
   steps:[{id:id(73),position:1,instruction:'Ler',durationMinutes:1,done:true}],...(scenario.mode==='resume'?{latestReturn:returnNote}:{})};
  const occurrenceId=current.id,attemptId=current.attemptId;
  let readFails=false,release:()=>void=()=>{throw Error('mutation not started');};
  const mutate=cy.stub().callsFake(async(input:{occurrenceId:string;attemptId?:string})=>{
   expect(input.occurrenceId).to.eq(occurrenceId);expect(input.attemptId).to.eq(attemptId);
   if(scenario.move)await new Promise<void>(resolve=>{release=resolve;});
   current=scenario.mode==='resume'?{...current,status:'in_progress',attemptId:id(74),attemptNumber:2,
    steps:scenario.invalid==='steps'?current.steps.map(step=>({...step,done:false})):current.steps}:
    {...current,status:'awaiting_approval',attemptId:scenario.invalid==='attempt'?id(75):attemptId};
   readFails=scenario.invalid==='read';
   if(scenario.transport==='throw')throw Error('transport lost');
   return {ok:false,error:'unavailable'};
  }).as('lostChildMutation');
  const port={...common,getContext:async()=>({ok:true as const,data:{kind:'child' as const,profile:family.children[0],family:{id:familyId,name:family.name}}}),
   getMyTask:async()=>readFails?{ok:false as const,error:'unavailable' as const}:{ok:true as const,data:current},
   startMyTask:gone,completeMyTaskStep:gone,submitMyTask:mutate,resumeMyTask:mutate};
  mount(layout(port,<TaskDetailsScreen id={occurrenceId}/>));
  const trigger='[data-testid="guided-'+scenario.mode+'"]';
  cy.get(trigger).focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@lostChildMutation').should('have.been.calledOnce');
  if(scenario.move){cy.get('button[aria-label="Voltar para Meu dia"]').focus().should('be.focused');cy.then(()=>release());}
  const heading='[data-testid="guided-completion-'+(scenario.mode==='resume'?'ready-':'')+'heading"]';
  if(scenario.invalid==='read'){cy.get(heading).should('not.exist');cy.contains('Não foi possível carregar').should('exist');}
  else if(scenario.invalid==='steps'){cy.get(heading).should('not.exist');cy.get('[data-testid="guided-step-done"]').should('exist');}
  else{
   cy.get(heading).should('exist');
   if(scenario.mode==='resume')cy.get('[data-testid="guided-return-history"]').should('contain.text','Tentativa atual: 2');
   if(scenario.move)cy.get('button[aria-label="Voltar para Meu dia"]').should('be.focused');
   else if(scenario.invalid==='none')cy.get(heading).should('be.focused');
   else cy.get(heading).should('not.be.focused');
  }
  cy.get('@lostChildMutation').should('have.been.calledOnce');
 });

 it('limita a seleção a 50 e mantém resultado indeterminado até consulta positiva, sem reenviar',()=>{
  cy.viewport(320,640);
  const tasks:Task[]=Array.from({length:51},(_,i)=>({...task,id:id(100+i),title:'Atividade '+(i+1),status:'awaiting_approval',attemptId:id(200+i),attemptNumber:1}));
  let failReads=false,holdRead=false,releaseRead:()=>void=()=>{throw Error('verification not started');};
  const getChildWeek=cy.stub().callsFake(async()=>{
   if(holdRead){holdRead=false;await new Promise<void>(resolve=>{releaseRead=resolve;});}
   return failReads?{ok:false,error:'unavailable'}:{ok:true,data:{localDate:'2026-12-28',timezone:family.timezone,weekStart:'2026-12-28',weekEnd:'2027-01-03',
    occurrences:tasks.map(t=>({...t,scheduledDate:'2026-12-28',scheduledTime:null,dayPeriod:'morning'}))}};
  }).as('boundedWeek');
  const approve=cy.stub().callsFake(async()=>{failReads=true;return {ok:false,error:'unavailable'};}).as('unknownApprove');
  const port={...common,getContext:async()=>({ok:true as const,data:{kind:'guardian' as const,profile:{id:guardianId,displayName:'Responsável exemplo'},families:[family]}}),getMyDay:gone,getChildWeek,approveTask:approve};
  mount(layout(port,<WeeklyRoutineScreen/>));
  cy.contains('button','Selecionar atividades (51)').click();cy.contains('button','Selecionar até 50').click();
  cy.get('[data-testid="batch-selection-count"]').should('contain.text','50 selecionadas');
  cy.get('[data-testid="batch-select-'+id(100)+'"]').should('have.attr','aria-pressed','true').and('contain.text','Remover');
  cy.get('[data-testid="batch-select-'+id(150)+'"]').should('be.disabled');
  cy.get('[data-testid="batch-select-'+id(100)+'"]').click();cy.get('[data-testid="batch-select-'+id(150)+'"]').should('be.enabled');
  cy.contains('button','Limpar seleção').click();cy.get('[data-testid="batch-select-'+id(100)+'"]').click();
  cy.get('[data-testid="batch-review"]').click();cy.get('[data-testid="batch-confirm"]').click();
  cy.get('[data-testid="batch-approval-results"]').should('contain.text','Resultado não confirmado; consulte novamente');
  cy.get('@unknownApprove').should('have.been.calledOnce');
  cy.then(()=>{failReads=false;holdRead=true;});cy.get('[data-testid="batch-verify"]').focus();cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('[data-testid="batch-progress-heading"]').should('be.focused');cy.get('[data-testid="batch-panel-heading"]').focus().should('be.focused');cy.then(()=>releaseRead());
  cy.get('[data-testid="batch-approval-results"]').should('contain.text','Ainda aguardando; selecione novamente se desejar.');
  cy.get('[data-testid="batch-panel-heading"]').should('be.focused');
  cy.get('[data-testid="batch-select-'+id(100)+'"]').should('be.enabled');
  cy.get('@unknownApprove').should('have.been.calledOnce');
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));
 });

});
