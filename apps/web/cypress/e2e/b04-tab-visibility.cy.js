describe('Web — revalidação de acesso ao retornar à mesma aba', () => {
  const password = 'FixtureOnly-2027!';
  const input = label => cy.get('input[aria-label="' + label + '"]');
  const button = label => cy.contains('button, [role="button"]', label);
  const contextRpc = '**/rest/v1/rpc/access_context';
  const fixture = (email, action, extra = {}) => cy.task('b04Fixture',{action,email,...extra},{log:false,timeout:60000});
  const prepare = (suffix) => {
    const email = 'b04-ui-visibility-'+suffix+'-'+Date.now()+'@example.com';
    return fixture(email,'prepare',{password,familyName:'Família visibilidade '+suffix,guardianName:'Responsável visibilidade',children:['Criança visibilidade']}).then(()=>email);
  };
  function login(email) {
    cy.visit('/entrar');
    input('E-mail').type(email);
    input('Senha').type(password,{log:false});
    button('Entrar').click();
    cy.location('pathname',{timeout:20000}).should('eq','/adulto/familia');
    cy.contains('Perfis das crianças',{timeout:20000}).should('be.visible');
  }
  // Synthetic browser event, real app provider and actual Supabase requests.
  function visibility(win, state) {
    Object.defineProperty(win.document,'visibilityState',{configurable:true,get:()=>state});
    Object.defineProperty(win.document,'hidden',{configurable:true,get:()=>state==='hidden'});
    win.document.dispatchEvent(new win.Event('visibilitychange',{bubbles:true}));
  }
  const setVisibility = state => cy.window().then(win=>{visibility(win,state);});
  function holdContext(ms=1600) {
    cy.intercept('POST',contextRpc,req=>{req.continue(res=>res.setDelay(ms));}).as('foregroundContext');
  }

  it('retorno curto mantém DOM e rascunho; retorno stale protege sem desmontar e revalida; pagehide retira acesso', () => {
    prepare('stable').then(login);
    const draft='Rascunho preservado';
    let node;
    button('Adicionar criança').click();
    input('Nome da criança').type(draft).should('be.focused').then(elements=>{node=elements[0];});
    holdContext();
    setVisibility('hidden');
    input('Nome da criança').then(elements=>{expect(elements[0]).to.eq(node);});
    setVisibility('visible');
    input('Nome da criança').then(elements=>{
      expect(elements[0]).to.eq(node);
      expect(elements).to.be.visible;
      expect(elements.val()).to.eq(draft);
    });
    cy.contains('Carregando…').should('not.exist');
    cy.wait('@foregroundContext').its('response.statusCode').should('eq',200);
    input('Nome da criança').should('have.value',draft).should('be.focused');

    setVisibility('hidden');
    // Age of the last server authorization exceeds the existing five-second freshness budget.
    cy.wait(5300);
    setVisibility('visible');
    cy.contains('Verificando acesso…').should('be.visible');
    input('Nome da criança').then(elements=>{
      expect(elements[0]).to.eq(node);
      expect(elements).not.to.be.visible;
      expect(elements.val()).to.eq(draft);
    });
    cy.wait('@foregroundContext').its('response.statusCode').should('eq',200);
    input('Nome da criança').should('be.visible').then(elements=>{
      expect(elements[0]).to.eq(node);expect(elements.val()).to.eq(draft);
    });
    cy.contains('Verificando acesso…').should('not.exist');
    // A real document-lifecycle event (unlike ordinary tab hide) must still retire access.
    cy.window().then(win=>win.dispatchEvent(new win.PageTransitionEvent('pagehide',{persisted:true})));
    cy.contains('Perfis das crianças').should('not.exist');
    input('Nome da criança').should('not.exist');
  });

  it('falha na revalidação stale não restaura conteúdo privado', () => {
    prepare('error').then(login);
    setVisibility('hidden');
    cy.wait(5300);
    cy.intercept('POST',contextRpc,{statusCode:503,body:{message:'fixture unavailable'},delay:1200}).as('foregroundError');
    setVisibility('visible');
    cy.contains('Verificando acesso…').should('be.visible');
    cy.contains('Perfis das crianças').should('not.be.visible');
    cy.wait('@foregroundError');
    cy.contains('Não foi possível verificar o acesso com segurança.').should('be.visible');
    cy.contains('Perfis das crianças').should('not.exist');
  });

  // This test deliberately holds a real response across the local revocation RPC.
  // Cypress applies defaultCommandTimeout to the interceptor's returned promise too.
  for (const releaseBeforeReturn of [false,true]) it(
    'sessão infantil revogada remotamente: resposta antiga '+(releaseBeforeReturn?'chega ainda na aba oculta':'chega após retornar'),
    { defaultCommandTimeout: 20000 }, () => {
    let email;
    prepare(releaseBeforeReturn?'revoked-hidden':'revoked-return').then(value=>{
      email=value;
      fixture(email,'issue',{password,childName:'Criança visibilidade'}).then(result=>{
        cy.visit('/parear');
        input('Código de acesso').type(result.code,{log:false});
        button('Entrar no meu perfil').click();
      });
    });
    cy.location('pathname',{timeout:20000}).should('eq','/crianca');
    cy.contains('Olá, Criança visibilidade!',{timeout:20000}).should('be.visible');
    let holdOld=false, holdRevoked=false, requestNumber=0;
    const oldResponses=[], revokedResponses=[];
    cy.intercept('POST',contextRpc,req=>{
      const old=holdOld, alias=old?'heldChildContext'+(++requestNumber):null;
      if(alias)req.alias=alias;
      req.continue(res=>{
        const kind=res.body?.data?.kind;
        if(old && kind==='child'){
          expect(res.statusCode).to.eq(200);
          expect(res.body?.ok).to.eq(true);
          return new Cypress.Promise(resolve=>{oldResponses.push({alias,release:resolve});});
        }
        if(holdRevoked && kind==='revoked'){
          return new Cypress.Promise(resolve=>{revokedResponses.push(resolve);});
        }
        res.setDelay(1600);
      });
    }).as('childContext');
    // Freeze the AUT clock before any old request starts so its recorded
    // start and cached authorization age use the same clock.
    cy.window().then(win=>{cy.clock(win.Date.now(),['Date']);});
    cy.then(()=>{holdOld=true;});
    setVisibility('hidden');
    setVisibility('visible');
    cy.wrap(null,{timeout:5000}).should(()=>expect(oldResponses.length).to.be.greaterThan(0));
    // Advance only Date; real networking/timeouts stay live. The captured old
    // successful response remains pending while the freshness window expires.
    setVisibility('hidden');
    cy.tick(5300);
    cy.then(()=>{holdOld=false;holdRevoked=true;});
    cy.then(()=>fixture(email,'revoke',{password,childName:'Criança visibilidade',deviceLabel:'Navegador'}));
    if (releaseBeforeReturn) {
      // Authorization was evaluated before revocation, but the response is
      // delivered at the advanced clock time while hidden. Wait for its
      // actual network completion and React paint before returning.
      cy.then(()=>{
        const latest=oldResponses[oldResponses.length-1];
        oldResponses.forEach(response=>response.release());
        cy.wait('@'+latest.alias).its('response.body.data.kind').should('eq','child');
      });
      cy.window().then(win=>new Cypress.Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve))));
      cy.contains('Olá, Criança visibilidade!').should('exist');
    }
    // The protected route may retain its old DOM behind the fence, or
    // authorization cancellation may already have removed that DOM. Both
    // are fail-closed, but a retained snapshot requires the visible fence.
    const assertNoPrivate = win => {
      const exact = value => Array.from(win.document.querySelectorAll('main *, [role="status"]'))
        .filter(el=>el.textContent.trim()===value);
      const shown = el => el.getClientRects().length>0 &&
        win.getComputedStyle(el).visibility!=='hidden' && win.getComputedStyle(el).display!=='none';
      const privateGreeting=exact('Olá, Criança visibilidade!');
      const privateHeading=exact('Meu dia');
      expect(privateGreeting.some(shown),'private greeting visible').to.eq(false);
      expect(privateHeading.some(shown),'private heading visible').to.eq(false);
      if(privateGreeting.length||privateHeading.length){
        expect(exact('Verificando acesso…').some(shown),'retained snapshot must be fenced').to.eq(true);
      }else{
        const safeState=['Carregando…','Verificando acesso…','Não foi possível verificar o acesso com segurança.','O acesso deste aparelho terminou'];
        expect(safeState.some(value=>exact(value).some(shown)),'visible fail-closed feedback').to.eq(true);
      }
    };
    // Check synchronously after the visibility handler, not only after a
    // network wait; this catches an old snapshot becoming visible on return.
    cy.window().then(win=>{visibility(win,'visible');assertNoPrivate(win);});
    cy.wrap(null,{timeout:10000}).should(()=>expect(revokedResponses.length).to.be.greaterThan(0));
    cy.window().then(assertNoPrivate);
    if (!releaseBeforeReturn) {
      cy.then(()=>oldResponses.forEach(response=>response.release()));
      cy.window().then(win=>new Cypress.Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve))));
      cy.window().then(assertNoPrivate);
    }
    cy.then(()=>{holdRevoked=false;revokedResponses.forEach(release=>release());});
    cy.contains('O acesso deste aparelho terminou',{timeout:20000}).should('be.visible');
    cy.contains('Olá, Criança visibilidade!').should('not.exist');
    cy.contains('Meu dia').should('not.exist');
    cy.location('pathname').should('eq','/parear');
  });

  it('retorno durante verificação inicial sem cache cancela a resposta anterior e solicita nova autorização', { defaultCommandTimeout: 20000 }, () => {
    let email;
    prepare('initial-pending').then(value=>{
      email=value;
      fixture(email,'issue',{password,childName:'Criança visibilidade'}).then(result=>{
        cy.visit('/parear');
        input('Código de acesso').type(result.code,{log:false});
        button('Entrar no meu perfil').click();
      });
    });
    cy.location('pathname',{timeout:20000}).should('eq','/crianca');
    cy.contains('Olá, Criança visibilidade!',{timeout:20000}).should('be.visible');
    let captureOld=false, captureRevoked=false;
    const oldResponses=[], revokedResponses=[];
    cy.intercept('POST',contextRpc,req=>{
      const old=captureOld;
      req.continue(res=>{
        const kind=res.body?.data?.kind;
        if(old&&kind==='child'){
          expect(res.statusCode).to.eq(200);
          return new Cypress.Promise(resolve=>oldResponses.push(resolve));
        }
        if(captureRevoked&&kind==='revoked'){
          return new Cypress.Promise(resolve=>revokedResponses.push(resolve));
        }
      });
    });
    // Reload restores the local session but creates a fresh QueryClient.
    // Its first authorization has no cached context and is held in transport.
    cy.visit('/crianca',{onBeforeLoad:()=>{captureOld=true;}});
    cy.wrap(null,{timeout:10000}).should(()=>expect(oldResponses.length).to.be.greaterThan(0));
    cy.contains('Olá, Criança visibilidade!').should('not.exist');
    setVisibility('hidden');
    cy.then(()=>{captureOld=false;captureRevoked=true;});
    cy.then(()=>fixture(email,'revoke',{password,childName:'Criança visibilidade',deviceLabel:'Navegador'}));
    setVisibility('visible');
    // A distinct authorization must reach the real server while the
    // previous successful response is still pending, not after it resolves.
    cy.wrap(null,{timeout:10000}).should(()=>expect(revokedResponses.length).to.be.greaterThan(0));
    cy.contains('Olá, Criança visibilidade!').should('not.exist');
    cy.then(()=>oldResponses.forEach(release=>release()));
    cy.window().then(win=>new Cypress.Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve))));
    cy.contains('Olá, Criança visibilidade!').should('not.exist');
    cy.contains('Meu dia').should('not.exist');
    cy.then(()=>{captureRevoked=false;revokedResponses.forEach(release=>release());});
    cy.contains('O acesso deste aparelho terminou',{timeout:20000}).should('be.visible');
    cy.contains('Olá, Criança visibilidade!').should('not.exist');
    cy.location('pathname').should('eq','/parear');
  });

  for(const initialSlow of [false,true]) it(
    'autorização '+(initialSlow?'inicial sem cache':'iniciada após retornar')+' entregue após cinco segundos não revela dados',
    {defaultCommandTimeout:20000},()=>{
    let email;
    prepare(initialSlow?'slow-initial':'slow-foreground').then(value=>{
      email=value;
      fixture(email,'issue',{password,childName:'Criança visibilidade'}).then(result=>{
        cy.visit('/parear');
        input('Código de acesso').type(result.code,{log:false});
        button('Entrar no meu perfil').click();
      });
    });
    cy.location('pathname',{timeout:20000}).should('eq','/crianca');
    cy.contains('Olá, Criança visibilidade!',{timeout:20000}).should('be.visible');
    let captureSlow=false, captureRevoked=false, serial=0;
    const slowResponses=[], revokedResponses=[];
    cy.intercept('POST',contextRpc,req=>{
      const slow=captureSlow, alias=slow?'slowAuthorization'+(++serial):null;
      if(alias)req.alias=alias;
      req.continue(res=>{
        const kind=res.body?.data?.kind;
        if(slow&&kind==='child'){
          expect(res.statusCode).to.eq(200);
          return new Cypress.Promise(resolve=>slowResponses.push({alias,release:resolve}));
        }
        if(captureRevoked&&kind==='revoked'){
          return new Cypress.Promise(resolve=>revokedResponses.push(resolve));
        }
      });
    });
    cy.window().then(win=>{cy.clock(win.Date.now(),['Date']);});
    if(initialSlow){
      // Fresh document, restored session, no cached authorization.
      cy.visit('/crianca',{onBeforeLoad:()=>{captureSlow=true;}});
    }else{
      setVisibility('hidden');cy.tick(5300);
      cy.then(()=>{captureSlow=true;});
      setVisibility('visible');
    }
    // The server has already evaluated this child authorization successfully.
    // For the foreground case it was initiated AFTER returning to the tab.
    cy.wrap(null,{timeout:10000}).should(()=>expect(slowResponses.length).to.be.greaterThan(0));
    const assertPrivateHidden = win=>{
      const exact=value=>Array.from(win.document.querySelectorAll('main *')).filter(el=>el.textContent.trim()===value);
      for(const value of ['Olá, Criança visibilidade!','Meu dia']){
        expect(exact(value).some(el=>el.getClientRects().length>0&&win.getComputedStyle(el).visibility!=='hidden'),'private '+value).to.eq(false);
      }
    };
    cy.window().then(assertPrivateHidden);
    cy.then(()=>{captureSlow=false;captureRevoked=true;});
    cy.then(()=>fixture(email,'revoke',{password,childName:'Criança visibilidade',deviceLabel:'Navegador'}));
    // Deliver the previously authorized response after its own freshness
    // budget expired, while network timers remain real.
    cy.tick(5300);
    cy.then(()=>{
      const latest=slowResponses[slowResponses.length-1];
      slowResponses.forEach(response=>response.release());
      cy.wait('@'+latest.alias).its('response.body.data.kind').should('eq','child');
    });
    cy.window().then(win=>new Cypress.Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve))));
    cy.window().then(assertPrivateHidden);
    cy.contains('Não foi possível verificar o acesso com segurança.',{timeout:4000}).should('be.visible');
    if(initialSlow)cy.contains('Olá, Criança visibilidade!').should('not.exist');
    // A user can explicitly request a new verification. Keep the real revoked
    // response pending until the hidden/private invariant has been checked.
    button('Tentar novamente').click();
    cy.wrap(null,{timeout:10000}).should(()=>expect(revokedResponses.length).to.be.greaterThan(0));
    cy.window().then(assertPrivateHidden);
    cy.then(()=>{captureRevoked=false;revokedResponses.forEach(release=>release());});
    cy.contains('O acesso deste aparelho terminou',{timeout:20000}).should('be.visible');
    cy.contains('Olá, Criança visibilidade!').should('not.exist');
    cy.contains('Meu dia').should('not.exist');
    cy.location('pathname').should('eq','/parear');
  });
});
