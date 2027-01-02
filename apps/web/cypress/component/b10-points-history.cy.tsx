/// <reference types="cypress" />
import React from 'react';
import {mount} from 'cypress/react';
import 'cypress-axe';
import {UIProvider,BrandText} from '@hackathon/ui';
import {FamilyAccessProvider,NavigationProvider,ChildScreen} from '@hackathon/presentation';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const childId=id(1),familyId=id(2),guardianId=id(3);
const timezone='America/Sao_Paulo',createdAt='2026-12-28T12:30:00.123456+00:00';
const name='Atividade com um nome mais comprido para verificar a quebra de linha';
const entries=Array.from({length:20},(_,i)=>({id:id(50-i),occurrenceId:id(150-i),title:i===0?name:'Atividade '+i,
 actorId:i===1?guardianId:childId,createdAt,amount:i===0?'9007199254740993':'1'}));
const last={id:id(30),occurrenceId:id(130),title:'Crédito anterior',actorId:guardianId,createdAt,amount:'2'};
type Input={childId:string;limit:number;before?:{createdAt:string;id:string}};
describe('B10 — extrato de créditos: fixture explícita',()=>{
 it('histórico acessível no teclado e em 320px, valor exato e paginação pela chave recebida',()=>{
  cy.viewport(320,640);
  let fail=true;
  const history=cy.stub().as('history');
  history.callsFake(async (input:Input)=>input.before&&fail?{ok:false,error:'unavailable'}:{ok:true,data:{childId:input.childId,entries:input.before?[last]:entries}});
  const unavailable=async()=>({ok:false as const,error:'unavailable' as const});
  const port={
   subscribeIdentityChange:()=>()=>{},
   getContext:async()=>({ok:true as const,data:{kind:'child' as const,profile:{id:childId,displayName:'Criança exemplo',avatarKey:null},family:{id:familyId,name:'Família exemplo'}}}),
   signUpGuardian:unavailable,loginGuardian:unavailable,signOut:unavailable,createFamily:unavailable,createChild:unavailable,
   generatePairingCode:unavailable,pairChildDevice:unavailable,listChildDevices:unavailable,revokeProfileAccess:unavailable,revokePairingCode:unavailable,
   getMyDay:async()=>({ok:true as const,data:{localDate:'2026-12-28',timezone,occurrences:[]}}),getChildWeek:unavailable,
   submitMyTask:unavailable,approveTask:unavailable,completeForChild:unavailable,getPointsHistory:history,
   getPointsWallet:async()=>({ok:true as const,data:{childId,balance:'9007199254740993'}})
  };
  const logo=<BrandText>Fixture CresceDia</BrandText>,noop=()=>{};
  mount(<UIProvider><NavigationProvider navigation={{logo,push:noop,replace:noop,back:noop,Link:({label})=><span>{label}</span>}}><FamilyAccessProvider port={port} deviceLabel="Fixture"><main><ChildScreen/></main></FamilyAccessProvider></NavigationProvider></UIProvider>);
  const toggle='[data-testid="points-history-toggle"]',list='[data-testid="points-history-list"]';
  const first='[data-testid="points-history-entry-'+entries[0].id+'"]';
  const cursor={childId,limit:20,before:{createdAt,id:entries[19].id}};
  cy.get('[data-testid="points-wallet-balance"]').should('have.text','9.007.199.254.740.993 pontos');
  cy.get(toggle).should('have.attr','aria-expanded','false').focus().should('be.focused');
  cy.get('@history').should('not.have.been.called');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get(toggle).should('have.attr','aria-expanded','true');
  cy.get(first).scrollIntoView().should('be.visible').should('contain.text',name).and('contain.text','+9.007.199.254.740.993 pontos').and('contain.text','Confirmado por você');
  cy.get(first).contains(/28\/12\/2026.*09:30/).should('be.visible');
  cy.get('[data-testid="points-history-entry-'+entries[1].id+'"]').should('contain.text','Confirmado por responsável');
  cy.get('@history').should('have.been.calledOnceWith',{childId,limit:20});
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.get(first).should(card=>{const rect=card[0].getBoundingClientRect();expect(rect.left).to.be.at.least(0);expect(rect.right).to.be.at.most(320);expect(card[0].scrollWidth).to.be.at.most(card[0].clientWidth+1);});
  cy.get(list).contains('button','Ver mais movimentações').scrollIntoView().should('be.visible').click();
  cy.get(list).find('[role="alert"]').scrollIntoView().should('be.visible').and('contain.text','Não foi possível consultar o histórico de pontos.');
  cy.get(first).should('not.exist');cy.get('[data-testid="points-wallet-balance"]').should('have.text','9.007.199.254.740.993 pontos');
  cy.get('@history').should('have.been.calledWith',cursor);
  cy.then(()=>{fail=false;});
  cy.get(list).contains('button','Tentar histórico novamente').scrollIntoView().click();
  cy.get(list).contains('Crédito anterior').scrollIntoView().should('be.visible');
  cy.get(list).contains('button','Ver mais movimentações').should('not.exist');
  cy.then(()=>expect(history.lastCall.args[0]).to.deep.equal(cursor));
  cy.injectAxe();cy.checkA11y('main');
  cy.get(toggle).scrollIntoView().focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);
  cy.get(toggle).should('have.attr','aria-expanded','false');cy.get(list).should('not.exist');
 });
});
