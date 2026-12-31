/// <reference types="cypress" />
import React from 'react';
import { mount } from 'cypress/react';
import 'cypress-axe';
import { UIProvider } from '@hackathon/ui';
import { GroupEditor,GroupTemplateEditor } from '@hackathon/presentation';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const family={id:id(1),name:'Família exemplo',timezone:'America/Sao_Paulo',children:[{id:id(2),displayName:'Criança exemplo',avatarKey:null}]};
type Model=React.ComponentProps<typeof GroupEditor>['templates'][number];
const models:Model[]=['Leitura','Desenho','Organizar mochila'].map((title,i)=>({id:id(i+3),title,description:null,category:'routine',iconKey:'star',durationMinutes:null,points:0,confirmationMode:'guardian',steps:[],groupOnly:true}));
describe('B09 — grupos de escolha, fixtures explícitas',()=>{
 it('três alternativas exatas, teclado, formulário legível em 320px e sem sucesso inventado',()=>{
  cy.viewport(320,640);
  const execute=cy.stub().as('execute');execute.resolves({ok:false,error:'unavailable'});
  mount(<UIProvider><main><GroupEditor family={family} templates={models} execute={execute} onSaved={()=>{throw Error('unexpected success');}} onCancel={()=>{}}/></main></UIProvider>);
  cy.get('input[aria-label="Título do grupo"]').type('Escolha de tarefas');
  cy.get('input[aria-label="Data inicial"]').clear().type('2026-12-31');
  cy.get('button[aria-label="Criança exemplo"]').click();
  cy.get('button[aria-label="Leitura"]').focus();cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get('button[aria-label="Leitura"]').should('have.attr','aria-pressed','true');
  cy.get('button[aria-label="Desenho"]').click();
  cy.get('button[aria-label="Salvar grupo"]').click();
  cy.contains('Selecione exatamente três atividades.').should('be.visible');
  cy.get('@execute').should('not.have.been.called');
  cy.get('button[aria-label="Organizar mochila"]').click().should('have.attr','aria-pressed','true');
  cy.get('button[aria-label="Salvar grupo"]').click();
  cy.get('@execute').should('have.been.calledOnce');
  cy.contains('Não foi possível concluir agora.').should('be.visible');
  cy.get('button[aria-label="Organizar mochila"]').should('have.attr','aria-pressed','true');
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.get('[data-testid="group-editor"]').should(editor=>{const {left,right}=editor[0].getBoundingClientRect();expect(left).to.be.at.least(0);expect(right).to.be.at.most(320);});
  cy.injectAxe();cy.checkA11y('main');
 });
 it('modelo independente salva etapas e confirmação sem inventar programação',()=>{
  cy.viewport(320,640);
  const execute=cy.stub().as('save');execute.resolves({ok:false,error:'unavailable'});
  mount(<UIProvider><main><GroupTemplateEditor execute={execute} onSaved={()=>{throw Error('unexpected success');}} onCancel={()=>{}}/></main></UIProvider>);
  cy.get('input[aria-label="Título"]').type('Modelo exemplar');
  cy.get('button[aria-label="Adicionar etapa"]').click();
  cy.get('input[aria-label="Instrução da etapa 1"]').type('Preparar');
  cy.get('input[aria-label="Minutos da etapa 1 (opcional)"]').type('3');
  cy.get('button[aria-label="Salvar modelo"]').click();
  cy.get('@save').should('have.been.calledOnceWith',{title:'Modelo exemplar',description:null,category:'routine',iconKey:'star',durationMinutes:null,points:0,confirmationMode:'guardian',steps:[{instruction:'Preparar',durationMinutes:3}]});
  cy.contains('Não foi possível concluir agora.').should('be.visible');
  cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.get('[data-testid="group-template-editor"]').should(editor=>{const {left,right}=editor[0].getBoundingClientRect();expect(left).to.be.at.least(0);expect(right).to.be.at.most(320);});
  cy.injectAxe();cy.checkA11y('main');
 });
});
