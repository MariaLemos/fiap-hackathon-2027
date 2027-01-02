-- Manual activation, separate from migrations. Run ONLY in the authorized
-- target after the exact scheduler migration and CI have been verified.
-- The local-only test may execute it in the isolated disposable PG17 stack.
begin;
do $$
begin
 if current_user<>'postgres' or current_database()<>'postgres' then
   raise exception 'task generation Cron requires the reviewed postgres owner/database';
 end if;
 if pg_catalog.to_regprocedure('private.run_task_generation()') is null then
   raise exception 'task generation scheduler migration missing';
 end if;
end $$;
create extension if not exists pg_cron with schema pg_catalog;
do $$
declare target record;
begin
 if (select count(*) from cron.job where jobname='crescedia-task-generation-hourly')>1 then
  raise exception 'duplicate task generation Cron jobs';
 end if;
 select jobid,schedule,command,username,database,active into target
 from cron.job where jobname='crescedia-task-generation-hourly';
 if found then
  if target.username<>'postgres' or target.database<>'postgres'
    or target.schedule<>'0 * * * *' or target.command<>'select private.run_task_generation();'
    then raise exception 'task generation Cron differs from reviewed contract'; end if;
  if not target.active then perform cron.alter_job(target.jobid,active=>true); end if;
 else
  perform cron.schedule('crescedia-task-generation-hourly','0 * * * *','select private.run_task_generation();');
 end if;
 if (select count(*) from cron.job where jobname='crescedia-task-generation-hourly'
       and username='postgres' and database='postgres' and schedule='0 * * * *'
       and command='select private.run_task_generation();' and active)<>1 then
  raise exception 'task generation Cron readback failed';
 end if;
end $$;
commit;
