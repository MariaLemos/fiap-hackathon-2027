const phase=name=>cy.task('b05Phase',name,{log:false,timeout:10000});

describe('B05 — fragmento de convite e histórico do navegador (tokens sintéticos, sem envio)',()=>{
  const tokenA='a'.repeat(64),tokenB='b'.repeat(64),tokenC='c'.repeat(64);
  const code=()=>cy.get('input[aria-label="Código do convite"]',{timeout:15000,log:false});
  const expectCode=value=>code().should(field=>expect(field.val()===value,'rascunho corresponde ao estado esperado').to.eq(true));
  const clean=()=>{
    cy.location('pathname',{timeout:10000}).should('eq','/convite');
    cy.location('hash',{timeout:10000,log:false}).should('eq','');
  };
  const openFragment=value=>{
    cy.window({log:false}).then(win=>{win.location.hash='invite='+value;});
    clean();expectCode(value);
  };
  // Simulate a real initial URL before the application bundle/hydration starts,
  // without asking Cypress's cy.visit load tracker to follow a URL fragment
  // that the application removes immediately with replaceState.
  const seedInitialFragment=(win,value)=>{
    win.history.replaceState(win.history.state,'','/convite#invite='+value);
  };
  it('captura fragmento presente antes da hidratação e limpa endereço',{pageLoadTimeout:30000},()=>{
    cy.viewport(320,640);
    phase('synthetic-initial-visit');
    cy.visit('/convite',{log:false,timeout:30000,onBeforeLoad(win){seedInitialFragment(win,tokenA);}});
    phase('synthetic-initial-loaded');
    cy.get('meta[name=referrer]').should('have.attr','content','no-referrer');
    clean();expectCode(tokenA);
    phase('synthetic-initial-clean');
  });
  it('substitui fragmentos na mesma página e descarta ao voltar pelo histórico real',{pageLoadTimeout:30000},()=>{
    cy.viewport(320,640);
    phase('synthetic-history-visit');
    cy.visit('/convite',{timeout:30000});
    phase('synthetic-history-loaded');
    clean();expectCode('');
    let documentBefore;
    cy.window({log:false}).then(win=>{documentBefore=win.document;});
    openFragment(tokenA);openFragment(tokenB);openFragment(tokenC);
    phase('synthetic-history-fragments');
    // Same-document History API traversal does not emit a new document load.
    cy.window({log:false}).then(win=>{win.history.back();});
    clean();expectCode('');
    phase('synthetic-history-back');
    cy.window({log:false}).should(win=>expect(win.document===documentBefore,'mesmo documento após retorno').to.eq(true));
    openFragment(tokenA);
    phase('synthetic-history-done');
  });
  it('fallback sem Navigation API descarta rascunho ao voltar e aceita novo fragmento',{pageLoadTimeout:30000},()=>{
    cy.viewport(320,640);
    phase('synthetic-fallback-visit');
    cy.visit('/convite',{timeout:30000,onBeforeLoad(win){Object.defineProperty(win,'navigation',{value:undefined,configurable:true});}});
    phase('synthetic-fallback-loaded');
    cy.window({log:false}).should(win=>expect(win.navigation===undefined,'fallback ativo').to.eq(true));
    expectCode('');let documentBefore;
    cy.window({log:false}).then(win=>{documentBefore=win.document;});
    openFragment(tokenC);

    cy.window({log:false}).then(win=>{win.history.back();});
    clean();expectCode('');
    phase('synthetic-fallback-back');
    cy.window({log:false}).should(win=>expect(win.document===documentBefore,'mesmo documento no fallback').to.eq(true));
    openFragment(tokenA);
    phase('synthetic-fallback-done');
  });

  const preventScrub=(win,state,ineffective=false)=>{
    const original=win.history.replaceState;
    win.history.replaceState=function(historyState,title,url){
      if(state.block&&win.location.pathname==='/convite'&&(win.location.hash||win.location.search)&&url==='/convite'){
        // The same-document fallback also runs Next's history maintenance.
        // Model an ineffective scrub there rather than throwing outside the
        // parser's try/catch. The initial case still covers a throwing failure.
        if(ineffective)return;
        throw new win.DOMException('synthetic history failure','SecurityError');
      }
      return original.call(this,historyState,title,url);
    };
  };
  const expectBlocked=(value,checkFocus=true)=>{
    cy.contains('Não foi possível abrir o convite com segurança.',{timeout:15000}).should('be.visible');
    cy.get('[role="alert"]').should('contain.text','Não conseguimos remover o código do endereço.');
    cy.get('input[aria-label="Código do convite"]').should('not.exist');
    cy.get('[data-testid="invite-accept-submit"]').should('not.exist');
    cy.location('hash',{log:false}).should(hash=>expect(hash==='#invite='+value,'fragmento sintético ainda não removido').to.eq(true));
    cy.get('[data-testid="invite-capture-retry"]').should('be.visible');
    if(checkFocus)cy.get('[data-testid="invite-capture-retry"]').should('be.focused');
  };
  it('falha ao remover fragmento inicial bloqueia aceite; nova tentativa só libera após limpar URL',{pageLoadTimeout:30000},()=>{
    const state={block:true};
    cy.viewport(320,640);
    phase('synthetic-blocked-visit');
    cy.visit('/convite',{log:false,timeout:30000,onBeforeLoad(win){seedInitialFragment(win,tokenA);preventScrub(win,state);}});
    phase('synthetic-blocked-loaded');
    expectBlocked(tokenA);
    cy.injectAxe();cy.checkA11y('main');
    cy.press(Cypress.Keyboard.Keys.ENTER);
    expectBlocked(tokenA);
    phase('synthetic-blocked-retry');
    cy.then(()=>{state.block=false;});
    cy.press(Cypress.Keyboard.Keys.ENTER);
    clean();expectCode(tokenA);
    cy.get('[data-testid="invite-capture-retry"]').should('not.exist');
    cy.get('input[aria-label="E-mail do convite"]').should('be.visible');
    phase('synthetic-blocked-done');
  });
  it('falha no fallback retira rascunho já aberto e retry captura somente o fragmento atual',{pageLoadTimeout:30000},()=>{
    const state={block:false};
    cy.viewport(320,640);
    phase('synthetic-blocked-fallback-visit');
    cy.visit('/convite',{timeout:30000,onBeforeLoad(win){Object.defineProperty(win,'navigation',{value:undefined,configurable:true});}});
    phase('synthetic-blocked-fallback-loaded');
    cy.window({log:false}).should(win=>expect(win.navigation===undefined,'fallback ativo').to.eq(true));
    expectCode('');openFragment(tokenA);
    phase('synthetic-blocked-fallback-token-a');
    // Install after the real form and first capture prove hydration completed.
    cy.window({log:false}).then(win=>{preventScrub(win,state,true);state.block=true;win.location.hash='invite='+tokenB;});
    expectBlocked(tokenB);
    phase('synthetic-blocked-fallback-token-b');
    cy.window({log:false}).then(win=>{win.location.hash='invite='+tokenC;});
    expectBlocked(tokenC,false);
    phase('synthetic-blocked-fallback-token-c');
    phase('synthetic-blocked-fallback-retry');
    cy.then(()=>{state.block=false;});
    cy.get('[data-testid="invite-capture-retry"]').click();
    clean();expectCode(tokenC);
    cy.get('[data-testid="invite-capture-retry"]').should('not.exist');
    cy.get('input[aria-label="E-mail do convite"]').should('be.visible');
    phase('synthetic-blocked-fallback-done');
  });
});

describe('B05 — convite real local e responsáveis equivalentes',()=>{
  const run=Date.now(), owner='b04-ui-b05-owner-'+run+'@example.com',guest='b04-ui-b05-guest-'+run+'@example.com';
  const password='Synthetic-B05-password-1!';
  const button=text=>text.startsWith('Acesso de ')?cy.get('button[aria-label="'+text+'"]'):cy.contains('button, [role="button"]',text);
  const input=label=>cy.get('input[aria-label="'+label+'"]');
  const signup=email=>{
    cy.visit('/cadastro',{timeout:30000});input('E-mail').type(email);input('Senha').type(password,{log:false});
    button('Criar conta').click();cy.contains('Confirme seu e-mail',{timeout:20000}).should('be.visible');
    cy.task('b04Fixture',{action:'confirm',email},{log:false,timeout:60000});
  };
  // Failure screenshots of this journey could expose an invitation. Keep only
  // the explicit safe snapshots below; the token never enters a Cypress visit URL.
  it('cria convite, confirma destinatário, aceita e compartilha família real',{screenshotOnRunFailure:false,pageLoadTimeout:30000},()=>{
    cy.viewport(1280,900);
    phase('real-accounts');
    signup(guest);
    signup(owner);
    button('Voltar para entrar').click();input('E-mail').type(owner);input('Senha').type(password,{log:false});button('Entrar').click();
    cy.contains('Vamos começar sua família',{timeout:20000}).should('be.visible');
    input('Nome da família').type('Família B05');input('Seu nome').type('Responsável principal');button('Criar família').click();
    cy.contains('Perfis das crianças',{timeout:20000}).should('be.visible');
    button('Adicionar criança').click();input('Nome da criança').type('Criança B05');button('Cadastrar criança').click();button('Acesso de Criança B05').should('be.visible');
    phase('real-invite');
    cy.get('[data-testid="family-settings"]').click();
    for(const width of [1280,360,320]){
      cy.viewport(width,width===1280?900:640);
      cy.get('[data-testid="settings-actions"]').should(group=>{
        const doc=group[0].ownerDocument;
        const rect=selector=>{const node=doc.querySelector(selector);if(!node)throw Error('Missing '+selector);return node.getBoundingClientRect();};
        const actions=group[0].getBoundingClientRect(),footer=rect('[data-testid="settings-footer"]'),manage=rect('a[aria-label="Gerenciar responsáveis"]'),invite=rect('a[aria-label="Aceitar convite"]'),back=rect('a[aria-label="Voltar à área principal"]');
        expect(footer.top).to.be.greaterThan(actions.bottom);expect(manage.height).to.be.at.least(48);expect(invite.height).to.be.at.least(48);expect(back.height).to.be.at.least(48);
        for(const r of [manage,invite,back]){expect(r.left).to.be.at.least(0);expect(r.right).to.be.at.most(width);}
        if(width>=768){expect(Math.abs(manage.top-invite.top)).to.be.at.most(2);expect(manage.right).to.be.lessThan(invite.left);expect(Math.abs(manage.width-invite.width)).to.be.at.most(2);expect(back.width/footer.width).to.be.within(.45,.52);}
        else{expect(invite.top).to.be.greaterThan(manage.bottom);expect(Math.abs(manage.width-invite.width)).to.be.at.most(2);expect(Math.abs(back.width-footer.width)).to.be.at.most(2);}
      });
      cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(width));
    }
    cy.viewport(1280,900);cy.get('a[aria-label="Gerenciar responsáveis"]').click();
    cy.contains('Responsáveis de Família B05',{timeout:20000}).should('be.visible');
    const checkInviteLayout=width=>{
      cy.get('[data-testid="invite-email"]').should(field=>{
        const node=field[0],doc=node.ownerDocument,send=doc.querySelector('[data-testid="invite-send"]');
        if(!send)throw Error('Enviar convite ausente');
        const a=node.getBoundingClientRect(),b=send.getBoundingClientRect();
        expect(a.left).to.be.at.least(0);expect(a.right).to.be.at.most(width);expect(b.left).to.be.at.least(0);expect(b.right).to.be.at.most(width);
        expect(a.height).to.be.at.least(48);expect(b.height).to.be.at.least(48);expect(b.width).to.be.at.least(48);
        if(width>=768){expect(a.width).to.be.at.most(561);expect(b.width).to.be.at.most(220);expect(a.right).to.be.lessThan(b.left);expect(Math.abs((a.top+a.bottom-b.top-b.bottom)/2)).to.be.at.most(2);}
        else{expect(b.top).to.be.greaterThan(a.bottom);expect(Math.abs(b.left-a.left)).to.be.at.most(2);expect(Math.abs(b.right-a.right)).to.be.at.most(2);}
        if(node.getAttribute('aria-invalid')==='true'){
          const error=doc.getElementById(node.getAttribute('aria-describedby'));
          expect(error?.textContent).to.contain('Informe um e-mail válido.');
          expect(error?.getBoundingClientRect().top).to.be.at.least(Math.max(a.bottom,b.bottom)-1);
        }
      });
      cy.get('[data-testid="coordination-lists"]').should(lists=>{
        const doc=lists[0].ownerDocument;
        const rect=id=>{const node=doc.querySelector('[data-testid="'+id+'"]');if(!node)throw Error('Missing '+id);return node.getBoundingClientRect();};
        const cards=lists[0].getBoundingClientRect(),footer=rect('coordination-footer-actions'),refresh=rect('coordination-refresh'),back=rect('coordination-back');
        expect(footer.top).to.be.at.least(cards.bottom-1);
        expect(refresh.height).to.be.at.least(48);expect(back.height).to.be.at.least(48);
        expect(refresh.left).to.be.at.least(footer.left-1);expect(back.right).to.be.at.most(footer.right+1);
        if(width>=768){expect(Math.abs(refresh.top-back.top)).to.be.at.most(2);expect(refresh.right).to.be.lessThan(back.left);expect(Math.abs(refresh.width-back.width)).to.be.at.most(2);expect(Math.abs(refresh.width*2+(back.left-refresh.right)-footer.width)).to.be.at.most(3);}
        else{expect(back.top).to.be.greaterThan(refresh.bottom);expect(Math.abs(refresh.width-back.width)).to.be.at.most(2);expect(Math.abs(refresh.left-back.left)).to.be.at.most(2);}
      });
      cy.get('body').should(body=>expect(body[0].scrollWidth).to.be.at.most(width));
    };
    checkInviteLayout(1280);
    // Local validation only: no invitation RPC is sent for an empty address.
    button('Enviar convite').click();input('E-mail do novo responsável').should('have.attr','aria-invalid','true');
    for(const width of [1280,360,320]){cy.viewport(width,width===1280?900:640);checkInviteLayout(width);}
    cy.viewport(1280,900);
    button('Voltar para configurações').click();
    cy.location('pathname').should('eq','/adulto/configuracoes');
    cy.get('a[aria-label="Gerenciar responsáveis"]').click();
    cy.contains('Responsáveis de Família B05',{timeout:20000}).should('be.visible');
    input('E-mail do novo responsável').type(guest);button('Enviar convite').click();
    cy.contains('Convite enviado.',{timeout:20000}).should('be.visible');
    cy.contains(guest).should('be.visible');cy.contains('Aguardando aceite').should('be.visible');
    cy.injectAxe();cy.checkA11y('main');cy.screenshot('b05-coordenacao-1280',{capture:'fullPage'});
    phase('real-wrong-account');
    cy.task('b05InviteFixture',{action:'capture',email:guest},{log:false,timeout:60000}).then(result=>{
      // The issuer is still signed in and must not consume the recipient's invite.
      const openRealInvite=(initial=false)=>{
        if(initial){
          // The real local issuer has a persisted session. Seed the invitation
          // before hydration/foreground verification, never in the visit URL.
          cy.visit('/convite',{log:false,timeout:30000,onBeforeLoad(win){
            win.history.replaceState(win.history.state,'','/convite#invite='+result.token);
          }});
        }else{
          cy.visit('/convite',{timeout:30000});
          input('Código do convite').should('be.visible');
          cy.window({log:false}).then(win=>{win.location.hash='invite='+result.token;});
        }
        cy.location('hash',{timeout:10000,log:false}).should(hash=>expect(hash==='','fragmento removido').to.eq(true));
        cy.get('input[aria-label="Código do convite"]',{timeout:15000,log:false}).should(field=>expect(field.val()===result.token,'código capturado sem expor valor').to.eq(true));
      };
      openRealInvite(true);
      cy.get('meta[name=referrer]').should('have.attr','content','no-referrer');
      cy.contains('Conta conectada: Responsável principal',{timeout:20000}).should('be.visible');
      input('E-mail do convite').should('not.exist');
      input('Seu nome').type('Responsável convidado');button('Confirmar aceite').click();
      cy.contains('Não foi possível aceitar este convite.',{timeout:20000}).should('be.visible');
      cy.contains('Conta conectada: Responsável principal').should('be.visible');
      button('Usar outra conta').click();
      input('E-mail do convite').should('be.visible');
      input('Código do convite').should(field=>expect(field.val()===result.token).to.eq(true));
      phase('real-invalid-form');
      cy.visit('/convite',{timeout:30000});cy.viewport(320,640);
      cy.contains('Aceitar convite').should('be.visible');
      input('Código do convite').should('have.value','');
      button('Confirmar aceite').click();
      input('Código do convite').should('have.attr','aria-invalid','true');
      cy.contains('Informe o código completo do convite.').should('be.visible');
      input('Seu nome').type('Responsável convidado');
      input('Código do convite').type('0'.repeat(64),{log:false});
      button('Confirmar aceite').click();
      input('E-mail do convite').should('have.attr','aria-invalid','true').should('be.focused');
      input('Senha').should('have.attr','aria-invalid','true');
      input('E-mail do convite').type(guest);input('Senha').type('synthetic-wrong-password',{log:false});
      button('Confirmar aceite').click();
      cy.contains('E-mail ou senha incorretos.',{timeout:20000}).should('be.visible');
      input('Senha').should('have.attr','aria-invalid','true').should('be.focused').clear().type(password,{log:false});
      button('Confirmar aceite').click();
      cy.contains('Não foi possível aceitar este convite.',{timeout:20000}).should('be.visible');
      input('Código do convite').should('have.attr','aria-invalid','true').should('be.focused').then(field=>{
        expect(field.attr('aria-describedby')).to.be.a('string').and.not.be.empty;
      });
      cy.location('pathname').should('not.eq','/adulto/familia');
      cy.get('body').then(body=>expect(body[0].scrollWidth).to.be.at.most(320));
      cy.injectAxe();cy.checkA11y('main');
      cy.screenshot('b05-aceite-erro-320',{capture:'fullPage'});
      phase('real-accept');
      openRealInvite();
      cy.location('pathname').should('eq','/convite');
      input('E-mail do convite').type(guest);input('Senha').type(password,{log:false});input('Seu nome').type('Responsável convidado');
      input('Código do convite').focus();cy.press(Cypress.Keyboard.Keys.ENTER);
    });
    phase('real-permissions');
    cy.location('pathname',{timeout:20000}).should('eq','/adulto/familia');
    cy.contains('Responsável convidado').should('be.visible');button('Acesso de Criança B05').should('be.visible');
    button('Adicionar criança').click();input('Nome da criança').type('Irmão B05');button('Cadastrar criança').click();button('Acesso de Irmão B05').should('be.visible');
    cy.get('[data-testid="family-settings"]').click();cy.get('a[aria-label="Gerenciar responsáveis"]').click();
    // Compact coordination content can extend beyond its scroll viewport.
    cy.contains('Responsável principal').scrollIntoView();
    cy.contains('Responsável principal').should('be.visible');
    cy.contains('Responsável convidado (você)').scrollIntoView();
    cy.contains('Responsável convidado (você)').should('be.visible');
    cy.get('main').should('be.visible');cy.injectAxe();cy.checkA11y('main');
    cy.get('[data-testid="brand-home-link"]').should('have.attr','href','/adulto/familia');
    cy.get('[data-testid="brand-home-link"]').click();cy.location('pathname').should('eq','/adulto/familia');
    button('Acesso de Irmão B05').should('be.visible');
    phase('real-done');
  });
});
