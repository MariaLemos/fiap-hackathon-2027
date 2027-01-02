/// <reference types="cypress" />
import React from 'react';
import {mount} from 'cypress/react';
import 'cypress-axe';
import {UIProvider,BrandText} from '@hackathon/ui';
import {AccessRouteBoundary,FamilyAccessProvider,NavigationProvider,GuardianRewardsScreen} from '@hackathon/presentation';
import type {useFamilyAccess} from '@hackathon/presentation';

type RewardPort=NonNullable<ReturnType<typeof useFamilyAccess>['rewards']>;
type SaveRewardInput=Parameters<RewardPort['saveReward']>[0];
type SaveRewardResult=Awaited<ReturnType<RewardPort['saveReward']>>;
type Reward=Extract<SaveRewardResult,{ok:true}>['data'];

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const familyId=id(1),profileId=id(2),offerId=id(3);

describe('B11 — criação idempotente com resultado incerto (fixture explícita)',()=>{
 it('mantém a operação ao alternar abas; somente o mesmo UUID pode ser reenviado',()=>{
  cy.viewport(320,700);
  let visible:Reward[]=[],serverOffer:Reward|undefined,release:((value:SaveRewardResult)=>void)|undefined;
  const unavailable=async()=>({ok:false as const,error:'unavailable' as const});
  const createId=cy.stub().as('createId');createId.returns(offerId);
  const saveReward=cy.stub().as('saveReward').callsFake((input:SaveRewardInput)=>{
   if(!serverOffer){
    serverOffer={id:input.rewardId,familyId:input.familyId,title:input.title,description:input.description??null,
     iconKey:input.iconKey??null,cost:input.cost,version:'1',createdAt:'2027-01-01T03:00:00.123456Z',archivedAt:null};
    return new Promise<SaveRewardResult>(resolve=>{release=resolve;});
   }
   expect(input.rewardId).to.eq(serverOffer.id);
   expect(input.title).to.eq(serverOffer.title);
   visible=[serverOffer];
   return Promise.resolve({ok:true,data:serverOffer});
  });
  const port={
   subscribeIdentityChange:()=>()=>{},
   getContext:async()=>({ok:true as const,data:{kind:'guardian' as const,profile:{id:profileId,displayName:'Responsável'},
    families:[{id:familyId,name:'Exemplo',timezone:'America/Sao_Paulo',children:[]}]}}),
   signUpGuardian:unavailable,loginGuardian:unavailable,signOut:unavailable,createFamily:unavailable,createChild:unavailable,
   generatePairingCode:unavailable,pairChildDevice:unavailable,listChildDevices:unavailable,revokeProfileAccess:unavailable,revokePairingCode:unavailable,
   listRewards:async()=>({ok:true as const,data:{familyId,rewards:visible}}),saveReward,archiveReward:unavailable,
   listRewardRedemptions:unavailable,redeemReward:unavailable,fulfillReward:unavailable
  };
  const logo=<BrandText>CresceDia fixture</BrandText>,noop=()=>{};
  mount(<UIProvider><NavigationProvider navigation={{logo,push:noop,replace:noop,back:noop,Link:({label})=><span>{label}</span>}}>
   <FamilyAccessProvider port={port} deviceLabel="Fixture"><main><AccessRouteBoundary route="guardian">
    <GuardianRewardsScreen createOperationId={createId}/>
   </AccessRouteBoundary></main></FamilyAccessProvider>
  </NavigationProvider></UIProvider>);
  cy.get('[data-testid="new-reward"]').should('be.enabled').click();
  cy.get('[data-testid="reward-title"]').type('Passeio');
  cy.get('[data-testid="reward-cost"]').type('5');
  cy.get('[data-testid="reward-editor-save"]').click();
  cy.get('@saveReward').should('have.been.calledOnce');
  cy.contains('button','Resgates').click();
  cy.get('[data-testid="reward-create-pending"]').should('not.exist');
  cy.then(()=>{expect(release).to.be.a('function');release?.({ok:false,error:'unavailable'});});
  cy.contains('button','Catálogo').click();
  cy.get('[data-testid="reward-create-pending"]').should('contain.text','Passeio').and('contain.text','Não foi possível confirmar');
  cy.get('[data-testid="new-reward"]').should('be.disabled');
  cy.contains('button','Confirmar salvamento novamente').should('be.enabled').click();
  cy.get('@saveReward').should('have.been.calledTwice');
  cy.then(()=>expect(saveReward.firstCall.args[0]).to.deep.equal(saveReward.secondCall.args[0]));
  cy.get('@createId').should('have.been.calledOnce');
  cy.get('[data-testid="reward-create-pending"]').should('not.exist');
  cy.contains('Passeio').should('be.visible');
  cy.get('[data-testid="new-reward"]').should('be.enabled');
  cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(320));
  cy.injectAxe();cy.checkA11y('main');
 });
});
