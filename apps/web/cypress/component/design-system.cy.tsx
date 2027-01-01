/// <reference types="cypress" />
import React from 'react';
import { mount } from 'cypress/react';
import 'cypress-axe';
import { UIProvider,ScreenFrame,Button,SegmentOption,Card,Heading,FormField,AccessAction,AccessChoiceGrid,ChoiceGroup,HomeAreaCard,RoutineCountCard } from '@hackathon/ui';

describe('CresceDia design system: native action semantics and approved variants',()=>{
 it('four variants, anchor-free commands, keyboard/focus and 48px targets',()=>{
  const press=cy.stub().as('press'),disabled=cy.stub().as('disabled');
  cy.viewport(320,640);
  mount(<UIProvider><main><ScreenFrame logo={<Heading>CresceDia</Heading>}>
   <Card>
    <Button testID="ds-primary" onPress={press}>Continuar</Button>
    <Button testID="ds-secondary" variant="secondary" onPress={press}>Cancelar</Button>
    <Button testID="ds-icon" variant="icon" label="Configurações" icon="settings" onPress={press}/>
    <Button testID="ds-link" variant="link" onPress={press}>Voltar</Button>
    <Button testID="ds-disabled" onPress={disabled} disabled>Indisponível</Button>
    <SegmentOption testID="ds-selected" label="Selecionado" selected onPress={press}/>
    <SegmentOption testID="ds-unselected" label="Outra opção" selected={false} onPress={press}/>
   </Card>
   <FormField label="Exemplo" testID="ds-field" field={{value:'',onChange:()=>{},error:'Preencha o campo'}} required/>
  </ScreenFrame></main></UIProvider>);
  cy.get('body').invoke('css','margin','0');
  cy.get('[role="heading"][aria-level="1"]').contains('CresceDia').should('exist');
  cy.get('[role="alert"][aria-live="polite"]').contains('Preencha o campo').should('exist');
  const el=(id:string)=>cy.get('[data-testid="ds-'+id+'"]');
  el('primary').should('have.css','background-color','rgb(80, 64, 176)');
  el('secondary').should('have.css','background-color','rgb(255, 255, 255)').and('have.css','border-top-color','rgb(80, 64, 176)');
  el('icon').should('have.attr','aria-label','Configurações').and('have.text','').and('have.css','background-color','rgba(0, 0, 0, 0)');
  el('link').contains('Voltar').should('have.css','text-decoration-line','underline');
  for(const id of ['primary','secondary','icon','link'])el(id).should(button=>{
   expect(button[0].tagName).to.eq('BUTTON');expect(button[0].getAttribute('type')).to.eq('button');
   expect(button[0].getBoundingClientRect().height).to.be.at.least(48);expect(button[0].getBoundingClientRect().width).to.be.at.least(48);
  });
  el('primary').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@press').should('have.been.calledOnce');
  el('disabled').should('be.disabled');cy.get('@disabled').should('not.have.been.called');
  el('selected').should('have.attr','aria-pressed','true');el('unselected').should('have.attr','aria-pressed','false');
  el('field').should('have.attr','aria-invalid','true').and('have.attr','aria-required','true');
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.injectAxe();cy.checkA11y('main');
 });
});

describe('B06 compatibility: outlined selections remain choices, not generic actions',()=>{
 it('keeps the outlined palette, composed label, role, focus ref and keyboard selection',()=>{
  const select=cy.stub().as('select');
  let optionRef:{focus?:()=>void}|null=null;
  function Fixture(){
   const [selected,setSelected]=React.useState(false);
   return <UIProvider><main><ScreenFrame logo={<Heading>CresceDia</Heading>}>
    <AccessChoiceGrid label="Dias da semana">
     <AccessAction selected={selected} secondary={!selected} testID="ds-outline-choice"
      focusRef={node=>{optionRef=node as typeof optionRef;}}
      onPress={()=>{select();setSelected(value=>!value);}}>{selected?'Selecionado: ':''}{'Quarta'}</AccessAction>
    </AccessChoiceGrid>
    <AccessAction testID="ds-ordinary-action" secondary onPress={()=>{}}>Cancelar</AccessAction>
   </ScreenFrame></main></UIProvider>;
  }
  mount(<Fixture/>);
  const option=()=>cy.get('[data-testid="ds-outline-choice"]');
  option().should('have.attr','aria-pressed','false').and('have.css','background-color','rgb(255, 255, 255)')
   .and('have.css','border-top-color','rgb(80, 64, 176)').and('have.css','border-top-width','2px');
  cy.get('[data-testid="ds-ordinary-action"]').should('not.have.attr','aria-pressed');
  cy.then(()=>{expect(typeof optionRef?.focus).to.eq('function');optionRef?.focus?.();});
  option().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@select').should('have.been.calledOnce');
  option().should('have.attr','aria-pressed','true').and('be.focused')
   .and('have.css','background-color','rgb(80, 64, 176)').and('contain.text','Selecionado: Quarta');
  cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@select').should('have.been.calledTwice');
  option().should('have.attr','aria-pressed','false').and('be.focused');
 });
});

describe('Shared form choice group preserves both established presentations',()=>{
 it('keeps group names, pressed state, labels, dimensions and disabled options',()=>{
  cy.viewport(320,640);
  const values=['a','b'] as const, labels={a:'Primeira',b:'Segunda'};
  const choose=cy.stub().as('choose');
  mount(<UIProvider><main><ScreenFrame logo={<Heading>CresceDia</Heading>}>
   <ChoiceGroup label="Tarefa" values={values} labels={labels} selected="a" onChange={choose} pending={false} compact/>
   <ChoiceGroup label="Grupo" values={values} labels={labels} selected="b" onChange={choose} pending={false} appearance="segment"/>
   <ChoiceGroup label="Indisponível" values={values} labels={labels} selected={undefined} onChange={choose} pending appearance="segment"/>
  </ScreenFrame></main></UIProvider>);
  const group=(name:string)=>cy.get('[role="group"][aria-label="'+name+'"]');
  group('Tarefa').contains('button','Primeira').should('have.attr','aria-pressed','true').and('have.css','border-top-width','2px');
  group('Tarefa').contains('button','Segunda').should('have.attr','aria-pressed','false').and('have.css','background-color','rgb(255, 255, 255)').focus();
  cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('@choose').should('have.been.calledOnce').and('have.been.calledWith','b');
  group('Grupo').contains('button','Primeira').should('have.attr','aria-pressed','false').and('have.css','background-color','rgb(244, 240, 255)').and('have.css','border-top-width','0px');
  group('Grupo').contains('button','Segunda').should('have.attr','aria-pressed','true');
  group('Indisponível').find('button').each(option=>{cy.wrap(option).should('be.disabled');});
  cy.get('[role="group"] button').each(option=>{const box=option[0].getBoundingClientRect();expect(box.height).to.be.at.least(48);expect(box.width).to.be.at.least(48);});
  cy.injectAxe();cy.checkA11y('main');
 });
});

describe('Card recipes retain distinct approved geometry',()=>{
 for(const width of [320,1280]){
  it('preserves card surface, border and spacing at '+width+'px',()=>{
   cy.viewport(width,640);
   mount(<UIProvider><main><ScreenFrame logo={<Heading>CresceDia</Heading>}>
    <Card testID="ds-card">Comum</Card>
    <HomeAreaCard area="guardian" title="Responsáveis" description="Organize a rotina" action={<Button onPress={()=>{}}>Entrar</Button>}/>
    <HomeAreaCard area="child" title="Crianças" description="Seu dia" action={<Button onPress={()=>{}}>Entrar</Button>}/>
    <RoutineCountCard value={2} label="Pendentes" testID="ds-count"/>
   </ScreenFrame></main></UIProvider>);
   const check=(id:string,background:string,radius:string,padding:string,gap:string)=>{
    cy.get('[data-testid="'+id+'"]').should(node=>{
     const style=getComputedStyle(node[0]);
     expect(style.backgroundColor).to.eq(background);
     expect(style.borderTopColor).to.eq('rgb(221, 215, 234)');
     expect(style.borderTopWidth).to.eq('1px');
     expect(style.borderTopLeftRadius).to.eq(radius);
     expect(style.paddingTop).to.eq(padding);
     expect(style.rowGap).to.eq(gap);
    });
   };
   check('ds-card','rgb(255, 255, 255)','20px','16px','12px');
   check('home-card-guardian','rgb(255, 255, 255)','24px',width===320?'16px':'24px',width===320?'12px':'16px');
   check('home-card-child','rgb(240, 235, 251)','24px',width===320?'16px':'24px',width===320?'12px':'16px');
   check('ds-count','rgb(255, 255, 255)','14px','12px','6px');
  });
 }
});
