import React from 'react';
import {Text} from 'react-native';
import {render,screen,fireEvent,waitFor,within,act} from '@testing-library/react-native';
import {UIProvider} from '@hackathon/ui';
import {FamilyAccessProvider,NavigationProvider,AccessRouteBoundary,TaskDetailsScreen,ChildScreen,WeeklyRoutineScreen} from '@hackathon/presentation';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const kid={id:id(1),displayName:'Criança exemplo',avatarKey:null},family={id:id(2),name:'Família exemplo',timezone:'America/Sao_Paulo',children:[kid]};
const child={kind:'child',profile:kid,family:{id:family.id,name:family.name}},guardian={kind:'guardian',profile:{id:id(9),displayName:'Responsável exemplo'},families:[family]};
const taskId=id(3),stepId=id(4);
const base={id:taskId,title:'Leitura exemplo',description:null,category:'school',iconKey:'book',status:'in_progress',durationMinutes:2,steps:[{id:stepId,position:1,instruction:'Ler',durationMinutes:2,done:false}]};
const provenance={actorName:'Responsável dois',actorKind:'guardian',confirmedAt:'2026-12-29T12:00:00Z',timezone:'America/Sao_Paulo'};
const summary=task=>({id:task.id,title:task.title,category:task.category,iconKey:task.iconKey,status:task.status,confirmation:task.confirmation,attemptId:task.attemptId,attemptNumber:task.attemptNumber,latestReturn:task.latestReturn,scheduledDate:'2026-12-31',scheduledTime:null,dayPeriod:'morning'});
const day=tasks=>({localDate:'2026-12-31',timezone:family.timezone,occurrences:tasks.map(summary)});
const nav={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({label})=><Text>{label}</Text>};
const wrap=(port,route,content)=><UIProvider><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route={route}>{content}</AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>;
const unavailable=async()=>({ok:false,error:'unavailable'});
const common=context=>({subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:context}),submitMyTask:unavailable,approveTask:unavailable,completeForChild:unavailable,getPointsWallet:unavailable,getPointsHistory:unavailable});
const press=async label=>{const button=await screen.findByRole('button',{name:label});await waitFor(()=>expect(button).toBeEnabled());await fireEvent.press(button);};

test('a última etapa não registra a atividade; submissão com erro mantém estado, resultado real aguarda confirmação',async()=>{
 let task={...base},allow=false;
 const submitMyTask=jest.fn(async()=>{if(!allow)return {ok:false,error:'unavailable'};task={...task,status:'awaiting_approval'};return {ok:true,data:task};});
 const port={...common(child),getMyTask:async()=>({ok:true,data:task}),startMyTask:unavailable,completeMyTaskStep:jest.fn(async()=>{task={...task,steps:task.steps.map(s=>({...s,done:true}))};return {ok:true,data:task};}),submitMyTask};
 await render(wrap(port,'child',<TaskDetailsScreen id={taskId}/>));
 expect(await screen.findByRole('button',{name:'Marcar etapa como feita'})).toBeTruthy();
 expect(screen.queryByTestId('guided-submit')).toBeNull();await press('Marcar etapa como feita');
 expect(await screen.findByTestId('guided-submit')).toBeTruthy();expect(submitMyTask).not.toHaveBeenCalled();
 await press('Registrar atividade feita');
 expect(await screen.findByText('Não foi possível concluir agora. Confira sua conexão e tente novamente.')).toBeTruthy();
 expect(screen.queryByTestId('guided-completion-feedback')).toBeNull();
 allow=true;await press('Registrar atividade feita');
 expect(within(await screen.findByTestId('guided-completion-feedback')).getByText('Aguardando confirmação')).toBeTruthy();
 expect(screen.queryByTestId('guided-submit')).toBeNull();expect(submitMyTask).toHaveBeenLastCalledWith({occurrenceId:taskId});
});

test('atividade sem etapas é registrada explicitamente e saldo vem do servidor, não da tela',async()=>{
 let task={...base,steps:[]};
 const submitMyTask=jest.fn(async()=>{task={...task,status:'completed',confirmation:provenance};return {ok:true,data:task};});
 const getPointsWallet=jest.fn(async()=>({ok:true,data:{childId:kid.id,balance:'9007199254740993'}}));
 const port={...common(child),getMyTask:async()=>({ok:true,data:task}),startMyTask:unavailable,completeMyTaskStep:unavailable,submitMyTask,getMyDay:async()=>({ok:true,data:day([task])}),getPointsWallet};
 const view=await render(wrap(port,'child',<TaskDetailsScreen id={taskId}/>));
 expect(await screen.findByTestId('guided-submit')).toBeTruthy();expect(submitMyTask).not.toHaveBeenCalled();
 await press('Registrar atividade feita');expect(await screen.findByText('Atividade concluída!')).toBeTruthy();
 expect(within(await screen.findByTestId('guided-confirmation-provenance')).getByText('Confirmado por Responsável dois (responsável)')).toBeTruthy();
 await view.rerender(wrap(port,'child',<ChildScreen/>));
 expect(await screen.findByText('9.007.199.254.740.993 pontos')).toBeTruthy();expect(getPointsWallet).toHaveBeenCalledWith({childId:kid.id});
});

test('responsável confirma aprovação e conclusão direta de ocorrências corretas, sem mudança em cancelamento',async()=>{
 let tasks=[{...base,status:'awaiting_approval',steps:base.steps.map(s=>({...s,done:true}))},{...base,id:id(5),title:'Arrumar exemplo',status:'pending'}],balance='0';
 const getChildWeek=jest.fn(async()=>({ok:true,data:{...day(tasks),weekStart:'2026-12-28',weekEnd:'2027-01-03'}}));
 const finish=async input=>{const task=tasks.find(t=>t.id===input.occurrenceId);const result={...task,status:'completed',confirmation:provenance,steps:task.steps.map(s=>({...s,done:true}))};tasks=tasks.map(t=>t.id===result.id?result:t);balance=String(Number(balance)+3);return {ok:true,data:result};};
 const approveTask=jest.fn(finish),completeForChild=jest.fn(finish);
 const port={...common(guardian),getChildWeek,getMyDay:unavailable,approveTask,completeForChild,getPointsWallet:async()=>({ok:true,data:{childId:kid.id,balance}})};
 await render(wrap(port,'guardian',<WeeklyRoutineScreen/>));
 await press('Aprovar Leitura exemplo de Criança exemplo');await press('Cancelar');expect(approveTask).not.toHaveBeenCalled();
 await press('Aprovar Leitura exemplo de Criança exemplo');await press('Confirmar');await waitFor(()=>expect(approveTask).toHaveBeenCalledWith({occurrenceId:taskId}));
 expect(await screen.findByText('3 pontos')).toBeTruthy();
 expect(within(await screen.findByTestId('routine-confirmation-'+taskId)).getByText('Confirmado por Responsável dois (responsável)')).toBeTruthy();const directCard=await screen.findByTestId('routine-week-task-'+id(5));
 const direct=within(directCard).getByRole('button',{name:'Concluir pela criança Arrumar exemplo de Criança exemplo'});
 expect(within(directCard).queryByText('Concluir pela criança')).toBeNull();
 expect(direct).toBeEnabled();await fireEvent.press(direct);expect(completeForChild).not.toHaveBeenCalled();
 await press('Confirmar');
 await waitFor(()=>expect(completeForChild).toHaveBeenCalledWith({occurrenceId:id(5)}));expect(await screen.findByText('6 pontos')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'Aprovar Leitura exemplo de Criança exemplo'})).toBeNull();expect(screen.queryByRole('button',{name:'Concluir pela criança Arrumar exemplo de Criança exemplo'})).toBeNull();
});

test('criança retoma nova tentativa explicitamente e preserva etapas e orientação',async()=>{
 const note={feedback:'Tente com calma.',actorName:'Responsável exemplo',returnedAt:'2026-12-29T12:00:00Z'};
 let task={...base,status:'returned',attemptId:id(30),attemptNumber:1,latestReturn:note,steps:base.steps.map(s=>({...s,done:true}))};
 const resumeMyTask=jest.fn(async()=>{task={...task,status:'in_progress',attemptId:id(31),attemptNumber:2};return {ok:true,data:task};});
 const submitMyTask=jest.fn(async()=>{task={...task,status:'awaiting_approval'};return {ok:true,data:task};});
 const port={...common(child),getMyTask:async()=>({ok:true,data:task}),startMyTask:unavailable,completeMyTaskStep:unavailable,resumeMyTask,submitMyTask};
 await render(wrap(port,'child',<TaskDetailsScreen id={taskId}/>));
 expect(await screen.findByText(note.feedback)).toBeTruthy();expect(screen.queryByTestId('guided-submit')).toBeNull();
 await press('Retomar atividade');await waitFor(()=>expect(resumeMyTask).toHaveBeenCalledWith({occurrenceId:taskId,attemptId:id(30)}));
 expect(await screen.findByText('Tentativa atual: 2')).toBeTruthy();expect(screen.queryByTestId('guided-step-done')).toBeNull();expect(submitMyTask).not.toHaveBeenCalled();
 await press('Registrar atividade feita');await waitFor(()=>expect(submitMyTask).toHaveBeenCalledWith({occurrenceId:taskId,attemptId:id(31)}));
 expect(within(await screen.findByTestId('guided-completion-feedback')).getByText('Aguardando confirmação')).toBeTruthy();
});
test('lote de aprovações preserva resultado independente e reconcilia perda de resposta sem reenvio',async()=>{
 let tasks=[{...base,status:'awaiting_approval',attemptId:id(41),attemptNumber:1,steps:[]},{...base,id:id(42),title:'Outra tarefa',status:'awaiting_approval',attemptId:id(43),attemptNumber:1,steps:[]}];
 const getChildWeek=jest.fn(async()=>({ok:true,data:{...day(tasks),weekStart:'2026-12-28',weekEnd:'2027-01-03'}}));
 const approveTask=jest.fn(async input=>{const target=tasks.find(t=>t.id===input.occurrenceId);const result={...target,status:'completed',confirmation:provenance};tasks=tasks.map(t=>t.id===target.id?result:t);return target.id===id(42)?{ok:false,error:'unavailable'}:{ok:true,data:result};});
 await render(wrap({...common(guardian),getMyDay:unavailable,getChildWeek,approveTask},'guardian',<WeeklyRoutineScreen/>));
 await press('Selecionar atividades (2)');await press('Selecionar até 50');await press('Revisar aprovação');expect(approveTask).not.toHaveBeenCalled();
 await press('Confirmar aprovações');expect(await screen.findByText('2 de 2 confirmações verificadas.')).toBeTruthy();
 expect(approveTask).toHaveBeenCalledTimes(2);expect(approveTask).toHaveBeenCalledWith({occurrenceId:taskId,attemptId:id(41)});expect(approveTask).toHaveBeenCalledWith({occurrenceId:id(42),attemptId:id(43)});
});

test('troca de escopo durante um lote impede envio das demais ocorrências',async()=>{
 const kidB={id:id(50),displayName:'Outra criança',avatarKey:null},familyTwo={...family,children:[kid,kidB]};
 const twoGuardian={...guardian,families:[familyTwo]};
 const first={...base,status:'awaiting_approval',attemptId:id(51),attemptNumber:1,steps:[]};
 const second={...base,id:id(52),title:'Atividade irmã',status:'awaiting_approval',attemptId:id(53),attemptNumber:1,steps:[]};
 let release;
 const approveTask=jest.fn(async()=>{await new Promise(resolve=>{release=resolve;});return {ok:true,data:{...first,status:'completed',confirmation:provenance}};});
 const getChildWeek=jest.fn(async input=>({ok:true,data:{...day([input.childId===kid.id?first:second]),weekStart:'2026-12-28',weekEnd:'2027-01-03'}}));
 await render(wrap({...common(twoGuardian),getMyDay:unavailable,getChildWeek,approveTask},'guardian',<WeeklyRoutineScreen/>));
 await press('Selecionar atividades (2)');await press('Selecionar até 50');await press('Revisar aprovação');await press('Confirmar aprovações');
 await waitFor(()=>expect(approveTask).toHaveBeenCalledTimes(1));expect(await screen.findByText('0 de 2 processadas')).toBeTruthy();await press('Outra criança');
 await waitFor(()=>expect(screen.queryByText('Processando confirmações…')).toBeNull());
 await act(async()=>{release();});expect(approveTask).toHaveBeenCalledTimes(1);
 expect(screen.queryByTestId('batch-approval-results')).toBeNull();
});


test('Meu dia nativo mantém retomadas anteriores separadas e abre a ocorrência original',async()=>{
 const today={...summary(base),id:id(81),title:'Leitura de hoje',status:'pending',attemptId:undefined,attemptNumber:undefined};
 const note={feedback:'Confira os materiais com calma.',actorName:'Responsável exemplo',returnedAt:'2026-12-30T12:00:00Z'};
 const returned={...today,id:id(82),title:'Revisar caderno',scheduledDate:'2026-12-30',status:'returned',attemptId:id(83),attemptNumber:1,latestReturn:note};
 const resumed={...today,id:id(84),title:'Organizar materiais',scheduledDate:'2026-12-29',status:'in_progress',attemptId:id(85),attemptNumber:2,latestReturn:note};
 const port={...common(child),getMyDay:async()=>({ok:true,data:{localDate:'2026-12-31',timezone:family.timezone,occurrences:[today],pastRetries:[returned,resumed]}}),getChildWeek:unavailable};
 nav.push.mockClear();
 await render(wrap(port,'child',<ChildScreen/>));
 const prior=await screen.findByTestId('routine-prior-retries');
 expect(within(prior).getByText('Data original: 29 dez 2026')).toBeTruthy();
 expect(within(prior).getByText('Data original: 30 dez 2026')).toBeTruthy();
 expect(within(prior).getByText('Tentativa atual: 2')).toBeTruthy();
 expect(within(await screen.findByTestId('routine-periods')).queryByText(returned.title)).toBeNull();
 expect(within(await screen.findByTestId('routine-hero')).getByText(today.title)).toBeTruthy();
 await fireEvent.press(within(prior).getByTestId('routine-open-'+returned.id));
 expect(nav.push).toHaveBeenCalledWith('/crianca/tarefas/'+returned.id);
});
