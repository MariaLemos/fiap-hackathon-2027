/// <reference types="cypress" />
import React from 'react';
import { mount } from 'cypress/react';
import 'cypress-axe';
import { UIProvider, BrandText } from '@hackathon/ui';
import { useGuardianAccessForm, GuardianAccessView, FamilyOverviewView, PairingAuthorizationView, ChildPairingView, ChildSessionBlockedView } from '@hackathon/presentation';

const logo = <BrandText>CresceDia</BrandText>;
const noop = () => {};
function Fixture({ onSubmit }: { onSubmit: (email: string) => void }) {
  const fields = useGuardianAccessForm({
    execute: async input => { onSubmit(input.email); return { ok: false, error: 'unavailable' }; },
    onSuccess: () => { throw new Error('A fixture rejected submission cannot show success.'); },
  });
  return <GuardianAccessView logo={logo} mode="signup" {...fields} onSwitchMode={noop} />;
}
describe('B04 — componentes de acesso familiar com fixtures explícitas', () => {
  it('campo identificado, senha protegida, feedback e teclado em largura compacta', () => {
    cy.viewport(390, 844);
    const submit = cy.stub().as('submit');
    mount(<UIProvider><main><Fixture onSubmit={submit} /></main></UIProvider>);
    cy.contains('button, [role="button"]', 'Criar conta').click();
    cy.get('@submit').should('not.have.been.called');
    cy.get('input[aria-label="E-mail"]').should('have.attr', 'aria-invalid', 'true').should('be.focused');
    cy.contains('Informe um e-mail válido.').should('be.visible');
    cy.get('input[aria-label="E-mail"]').type('fixture@example.test').should('have.value', 'fixture@example.test');
    cy.get('input[aria-label="Senha"]').should('have.attr', 'type', 'password').type('fixture-password').should('have.value', 'fixture-password');
    cy.get('input[aria-label="E-mail"]').should('have.attr', 'aria-invalid', 'false');
    cy.get('input[aria-label="Senha"]').should('have.attr', 'aria-invalid', 'false');
    cy.injectAxe();
    cy.checkA11y('main');
    cy.contains('button[type="button"]', 'Criar conta').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.get('@submit').should('have.been.calledOnceWith', 'fixture@example.test');
    cy.contains('Não foi possível concluir agora.').should('be.visible');
    cy.contains('Confirme seu e-mail').should('not.exist');
    cy.screenshot('b04-fixture-cadastro');
    cy.get('input[aria-label="Senha"]').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.get('@submit').should('have.been.calledTwice');
    cy.contains('button[type="button"]', 'Criar conta').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get('@submit').should('have.been.calledThrice');
    cy.contains('button[type="button"]', 'Criar conta').click();
    cy.get('@submit').should('have.callCount', 4);
  });
  it('login sem cartão externo mantém foco, erro, ação principal e links compactos',()=>{
    cy.viewport(320,640);
    const onSwitch=cy.stub().as('switchMode'), invite=cy.stub().as('invite'), cancel=cy.stub().as('cancel');
    function LoginFixture(){
      const fields=useGuardianAccessForm({execute:async()=>({ok:false,error:'unavailable'} as const),onSuccess:noop});
      return <GuardianAccessView logo={logo} mode="login" {...fields} onSwitchMode={onSwitch} onInvite={invite} onCancel={cancel}/>;
    }
    mount(<UIProvider><main><LoginFixture/></main></UIProvider>);
    cy.get('body').invoke('css','margin','0');
    cy.contains('button','Entrar').should('have.css','background-color','rgb(80, 64, 176)').click();
    cy.get('input[aria-label="E-mail"]').should('have.attr','aria-invalid','true').should('be.focused');
    cy.contains('Informe um e-mail válido.').should('be.visible');
    for(const label of ['Criar uma conta','Recebi um convite','Voltar ao início']){
      cy.contains('button',label).should(button=>{
        const rect=button[0].getBoundingClientRect();expect(rect.height).to.be.at.least(48);expect(rect.width).to.be.at.least(48);
        const underlined=Array.from(button[0].querySelectorAll('*')).some(node=>getComputedStyle(node).textDecorationLine.includes('underline'));
        expect(underlined,label+' underline').to.eq(true);
      });
    }
    cy.contains('button','Criar uma conta').focus().should('be.focused');cy.press(Cypress.Keyboard.Keys.ENTER);cy.get('@switchMode').should('have.been.calledOnce');
    cy.contains('button','Recebi um convite').click();cy.get('@invite').should('have.been.calledOnce');
    cy.contains('button','Voltar ao início').click();cy.get('@cancel').should('have.been.calledOnce');
    cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));cy.injectAxe();cy.checkA11y('main');
  });
  it('adulto escolhe filho certo, código e revogação não são simulados', () => {
    cy.viewport(1280, 900);
    const open = cy.stub().as('open');
    function FamilyFixture({familyName='Família exemplo'}:{familyName?:string}){
      const [expanded,setExpanded]=React.useState(false);
      const [name,setName]=React.useState('');
      const [avatar,setAvatar]=React.useState<NonNullable<React.ComponentProps<typeof FamilyOverviewView>['avatarKey']>>('star');
      return <UIProvider><main><FamilyOverviewView logo={logo} familyName={familyName} guardianName="Responsável exemplo"
        children={[{id:'a',displayName:'Criança A'},{id:'b',displayName:'Criança B'},{id:'c',displayName:'Criança com nome mais comprido para validar a quebra de linha'}]}
        childName={{value:name,onChange:setName}} avatarKey={avatar} onAvatarChange={setAvatar} onSubmit={noop} onOpenPairing={open} onSignOut={noop}
        childFormOpen={expanded} onOpenChildForm={()=>setExpanded(true)} onCancelChildForm={()=>{setName('');setAvatar('star');setExpanded(false);}} onWeek={noop} onSettings={noop}/>
      </main></UIProvider>;
    }
    mount(<FamilyFixture/>);
    const geometry=(wide:boolean)=>{
      cy.get('[data-testid="family-overview-title"]').should('have.attr','role','heading').and('have.attr','aria-level','1');
      cy.contains('[role="heading"]','Perfis das crianças').should('have.attr','aria-level','2');
      cy.get('[data-testid="family-overview-columns"]').should(layout=>{
        const doc=layout[0].ownerDocument;
        const rect=(id:string)=>{const node=doc.querySelector('[data-testid="'+id+'"]');if(!node)throw Error('Missing '+id);return node.getBoundingClientRect();};
        const list=rect('family-profiles-column'),create=rect('family-create-column'),title=rect('family-overview-title'),settings=rect('family-settings'),exit=rect('family-signout'),banner=rect('family-banner'),photo=rect('family-polaroid');
        expect(banner.height).to.be.at.least(wide?158:170);
        expect(photo.left).to.be.at.least(banner.left);expect(photo.right).to.be.at.most(banner.right);
        if(wide){expect(photo.right).to.be.lessThan(title.left);expect(Math.abs(photo.top-title.top)).to.be.at.most(8);}
        else expect(photo.top).to.be.greaterThan(settings.bottom);expect(photo.bottom).to.be.at.most(banner.bottom);
        expect(banner.bottom).to.be.lessThan(list.top);const add=rect('family-add-child'),last=rect('family-profile-row-2');expect(add.top).to.be.greaterThan(last.bottom-1);expect(add.left).to.be.at.least(list.left);expect(add.right).to.be.at.most(list.right);
        expect(title.right).to.be.at.most(settings.left);expect(exit.left).to.be.greaterThan(settings.right);
        expect(Math.abs((title.top+title.bottom-settings.top-settings.bottom)/2)).to.be.at.most(wide?5:2);
        for(const control of [settings,exit]){expect(control.width).to.be.at.least(48);expect(control.height).to.be.at.least(48);}
        expect(exit.right).to.be.at.most(create.right+1);
        if(wide){expect(Math.abs(list.top-create.top)).to.be.at.most(2);expect(create.left).to.be.greaterThan(list.right);expect(create.width).to.be.greaterThan(list.width);}
        else expect(create.top).to.be.greaterThan(list.bottom);
        for(let n=0;n<3;n++){
          const row=rect('family-profile-row-'+n),identity=rect('family-profile-identity-'+n),button=rect('family-profile-access-'+n),avatar=rect('family-profile-avatar-'+n),name=rect('family-profile-name-'+n);
          expect(name.left).to.be.greaterThan(avatar.right);expect(button.left).to.be.greaterThan(identity.right-1);
          expect(Math.abs((identity.top+identity.bottom-button.top-button.bottom)/2)).to.be.at.most(2);
          expect(button.height).to.be.at.least(48);expect(button.right).to.be.at.most(row.right);
          if(n>0)expect(row.top).to.be.greaterThan(rect('family-profile-row-'+(n-1)).bottom);
        }
      });
    };
    geometry(true);
    cy.get('[data-testid="family-overview-title"]').should('have.text','Família exemplo');
    cy.get('button[aria-label="Acesso de Criança B"]').should('contain.text','Acesso').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.get('@open').should('have.been.calledOnceWith','b');
    cy.get('[data-testid="family-add-child"]').should('have.attr','aria-expanded','false');
    cy.get('input[aria-label="Nome da criança"]').should('not.exist');
    cy.get('[data-testid="family-profiles-panel"]').then(panel=>{
      const before=panel[0].getBoundingClientRect();
      cy.get('[data-testid="family-add-child"]').click().should('have.attr','aria-expanded','true');
      cy.get('[data-testid="family-profiles-panel"]').should(after=>expect(after[0].getBoundingClientRect().height).to.eq(before.height));
    });
    cy.get('[role="dialog"][aria-modal="true"]').should('have.attr','aria-label','Adicionar criança').should(dialog=>{
      const rect=dialog[0].getBoundingClientRect();
      expect(Math.abs(rect.left+rect.width/2-640)).to.be.at.most(2);
      expect(Math.abs(rect.top+rect.height/2-450)).to.be.at.most(2);
      expect(rect.width).to.be.at.most(440);
    });
    cy.get('[data-testid="family-add-child"]').closest('[inert]').should('exist');
    cy.get('[data-testid="child-avatar-selector"]').should('be.visible');cy.screenshot('b04-modal-fixture-1280');
    cy.get('input[aria-label="Nome da criança"]').should('be.focused').type('Rascunho de teste');
    cy.get('[data-testid="family-child-submit"]').focus().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.get('[data-testid="family-child-close"]').should('be.focused');
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get('input[aria-label="Nome da criança"]').should('not.exist');
    cy.get('[data-testid="family-add-child"]').should('be.focused').should('have.attr','aria-expanded','false');
    cy.get('[data-testid="family-add-child"]').click();
    cy.get('input[aria-label="Nome da criança"]').should('have.value','');
    cy.contains('button','Cancelar').click();
    cy.injectAxe();cy.checkA11y('main');cy.screenshot('b04-fixture-familia');
    cy.viewport(320,640);geometry(false);cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
    cy.checkA11y('main');cy.screenshot('b04-fixture-familia-320');
    for(const width of [320,360]){
      cy.viewport(width,640);
      cy.get('[data-testid="family-add-child"]').click();
      cy.get('[role="dialog"]').should(dialog=>{
        const rect=dialog[0].getBoundingClientRect();
        expect(rect.left).to.be.at.least(0);expect(rect.right).to.be.at.most(width);
        expect(rect.top).to.be.at.least(0);expect(Math.abs(rect.bottom-640)).to.be.at.most(2);
        expect(dialog[0].scrollWidth).to.be.at.most(dialog[0].clientWidth+1);
      });
      cy.get('input[aria-label="Nome da criança"]').should('be.focused');
      cy.get('[data-testid="family-child-close"]').should(close=>expect(close[0].getBoundingClientRect().height).to.be.at.least(48));
      cy.checkA11y('main');
      if(width===320){cy.get('[data-testid="child-avatar-selector"]').should('exist');cy.screenshot('b04-modal-fixture-320');}
      cy.get('[data-testid="family-child-close"]').click();
      cy.get('[role="dialog"]').should('not.exist');
      cy.get('[data-testid="family-add-child"]').should('be.focused');
    }
    cy.viewport(320,640);
    mount(<FamilyFixture familyName="silva e sobrenome bastante comprido para testar a quebra"/>);
    cy.get('[data-testid="family-overview-title"]').should('have.text','Família Silva e sobrenome bastante comprido para testar a quebra');
    geometry(false);cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
    cy.checkA11y('main');
    cy.viewport(1280,900);
    const revoke = cy.stub().as('revoke');
    mount(<UIProvider><main><PairingAuthorizationView logo={logo} childName="Criança A"
      code={{ id: 'fake-code', code: 'EXEMPLO', expiresAtLabel: '20:00 (exemplo)' }}
      devices={[{ id: 'fake-device', label: 'Aparelho exemplo', createdAtLabel: '27/12/2026', revokedAtLabel: null }]}
      selectedAccessId="fake-device" onGenerate={noop} onRevokeCode={noop} onSelectDevice={noop}
      onConfirmRevocation={revoke} onCancelRevocation={noop} onBack={noop} /></main></UIProvider>);
    cy.contains('EXEMPLO').should('be.visible');
    cy.contains('Revogar acesso deste aparelho?').should('be.visible');
    cy.get('@revoke').should('not.have.been.called');
    cy.contains('button, [role="button"]', 'Confirmar revogação').click();
    cy.get('@revoke').should('have.been.calledWith', 'fake-device');
  });
  it('pareamento infantil e revogação não exibem ações administrativas', () => {
    cy.viewport(320, 640);
    mount(<UIProvider><main><ChildPairingView logo={logo} code={{ value: '', onChange: noop }} onSubmit={noop} errorCode="invalid_code" /></main></UIProvider>);
    cy.get('input[aria-label="Código de acesso"]').should('be.visible');
    cy.contains('Esse código não permite entrar.').should('be.visible');
    cy.get('input[aria-label="E-mail"], input[aria-label="Senha"]').should('not.exist');
    cy.contains('button, [role="button"]', 'Criar família').should('not.exist');
    cy.injectAxe();
    cy.checkA11y('main');
    cy.screenshot('b04-fixture-parear');
    mount(<UIProvider><main><ChildSessionBlockedView logo={logo} reason="revoked" onPairAgain={noop} /></main></UIProvider>);
    cy.contains('O acesso deste aparelho terminou').should('be.visible');
    cy.contains('Sou responsável').should('not.exist');
    cy.contains('Meu dia').should('not.exist');
  });
});
