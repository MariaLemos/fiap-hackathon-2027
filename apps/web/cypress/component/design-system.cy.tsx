/// <reference types="cypress" />
import React from 'react';
import { mount } from 'cypress/react';
import 'cypress-axe';
import { UIProvider,ScreenFrame,Button,SegmentOption,Card,Heading,FormField,AccessAction,AccessChoiceGrid } from '@hackathon/ui';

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
