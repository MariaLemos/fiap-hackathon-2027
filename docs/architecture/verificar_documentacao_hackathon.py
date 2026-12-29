#!/usr/bin/env python3
"""Gate documental do Hackathon. Python >=3.10, sem dependências externas.

Uso: python3 verificar_documentacao_hackathon.py --root . --self-test
0 = verificação bem-sucedida; 1 = inconsistência; 2 = erro de uso/leitura.
Não altera documentos nem atualiza hashes. A revisão semântica é obrigatória.
"""
from __future__ import annotations
import argparse
import copy
import hashlib
import json
import re
import sys
from pathlib import Path, PurePosixPath

MANIFEST = "Registro-Consistencia-Hackathon.json"
INDEX = "Indice-Decisoes-e-Rastreabilidade-Hackathon.md"
MODEL = "Modelo-Relacional-Hackathon.md"
GUIDE = "Diretriz-Avaliacao-Decisoes-Tecnicas.md"
SELF = "verificar_documentacao_hackathon.py"
REQUIRED_SECTIONS = ("Contexto", "Alternativas consideradas", "Decisão", "Justificativa",
                     "Consequências", "Verificação da decisão", "Referências")
ADR_NAME = re.compile(r"^(ADR-\d{3})-.+\.md$")
ADR_REF = re.compile(r"\bADR-(\d{3}(?:(?:/|–| a )\d{3})*)\b")
ADR_STATUS = {"Aceito", "Proposto", "Substituído", "Rejeitado"}
REQ_STATUS = {"contemplado no planejamento", "decisão pendente", "execução pendente"}
REQ_ID = re.compile(r"^(?:CR|PA|AC|TC|ET)-\d{2}$")
# IDs da baseline auditada do PDF (pp. 3–6). Retirar um requisito exige revisão do enunciado.
PDF_BASELINE = {f"{prefix}-{i:02d}" for prefix,count in (("CR",8),("PA",9),("AC",6),("TC",4),("ET",2)) for i in range(1,count+1)}
REQUIRED_SENTINELS = {"UI-01","UI-02","UI-03","AUTH-01","TASK-01","SCHOOL-01","NOTIF-01","POINTS-01","STATE-01","TEST-01","CACHE-01","MODEL-01","GUIDE-01","CI-01","TIMER-01"}

def digest(data: str) -> str:
    # Usar texto UTF-8 e finais de linha normalizados torna o gate portável entre Windows e Linux.
    return hashlib.sha256(data.replace("\r\n", "\n").replace("\r", "\n").encode("utf-8")).hexdigest()

def check(m: dict, texts: dict[str, str]) -> list[str]:
    errors: list[str] = []
    def err(code: str, detail: str) -> None:
        errors.append(f"{code}: {detail}")
    if m.get("schema") != 1 or m.get("review_status") != "revisado_documentalmente":
        err("MANIFEST", "schema/status de revisão inválido")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(m.get("review_date",""))):
        err("MANIFEST", "data de revisão ausente/inválida")

    adrs=m["adr"]
    ids=[a["id"] for a in adrs]; names=[a["file"] for a in adrs]
    if len(ids)!=len(set(ids)) or len(names)!=len(set(names)):
        err("ADR_DUP", "ID ou arquivo duplicado no registro")
    real=[n for n in texts if n.startswith("ADR-") and n.endswith(".md")]
    actual_ids=[]
    for n in real:
        mt=ADR_NAME.fullmatch(n)
        if not mt: err("ADR_NAME", n)
        else: actual_ids.append(mt.group(1))
    if len(actual_ids)!=len(set(actual_ids)):
        err("ADR_DUP", "número duplicado em arquivos físicos")
    if set(real)!=set(names):
        err("INVENTORY", f"faltam {sorted(set(names)-set(real))}; não registrados {sorted(set(real)-set(names))}")
    known=set(ids); by_id={a["id"]:a for a in adrs}
    pending={p["id"] for p in m["pending_decisions"]}
    if known & pending: err("PENDING", "ADR existente ainda marcado como proposta não criada")
    if len(pending)!=len(m["pending_decisions"]): err("PENDING", "propostas duplicadas")
    index=texts.get(INDEX,"")
    for a in adrs:
        aid=a["id"]; n=a["file"]; status=a["status"]
        if not ADR_NAME.fullmatch(n) or not n.startswith(aid+"-") or status not in ADR_STATUS:
            err("ADR_META",f"{aid} nome ou status inválido")
        s=texts.get(n,"")
        if not re.search(r"^# "+re.escape(aid)+r"\b",s,re.M):
            err("ADR_META",f"{n}: título não corresponde ao ID")
        if re.findall(r"^- \*\*Status:\*\* (.+)$",s,re.M)!=[status]:
            err("ADR_STATUS",f"{n}: status diverge do registro")
        if not re.search(r"^- \*\*Data:\*\* .+$",s,re.M) or not re.search(r"^- \*\*Decisão:\*\* .+$",s,re.M):
            err("ADR_META",f"{n}: faltam data ou decisão resumida")
        for section in REQUIRED_SECTIONS:
            if not re.search(r"^## "+re.escape(section)+r"(?:\s|$)",s,re.M):
                err("ADR_SECTION",f"{aid}: falta {section}")
        for dep in a["depends_on"]+a["review_with"]:
            if dep not in known or dep==aid: err("ADR_DEP",f"{aid}: relação inválida {dep}")
        if status=="Aceito" and any(by_id.get(d,{}).get("status")!="Aceito" for d in a["depends_on"]):
            err("ADR_DEP",f"{aid}: dependência não aceita; revisar impacto")
        rows=[line for line in index.splitlines() if line.startswith(f"| {aid} |")]
        if len(rows)!=1 or f"[{n}]({n}) | {status} |" not in rows[0]:
            err("INDEX_ADR",f"{aid}: linha/arquivo/status diverge")
        elif any(x not in rows[0] for x in a["depends_on"]+a["review_with"]):
            err("INDEX_ADR",f"{aid}: relações não refletidas no índice")
    # O grafo de pré-requisitos deve ser acíclico. Relações de revisão podem ser recíprocas.
    visited=set(); active=set()
    def visit(aid):
        if aid in active: err("ADR_CYCLE",f"ciclo de pré-requisitos em {aid}"); return
        if aid in visited or aid not in by_id: return
        active.add(aid)
        for dep in by_id[aid]["depends_on"]: visit(dep)
        active.remove(aid); visited.add(aid)
    for aid in known: visit(aid)

    for n,s in texts.items():
        if not n.endswith(".md"): continue
        for mt in ADR_REF.finditer(s):
            raw=mt.group(1); nums=re.findall(r"\d{3}",raw)
            if len(nums)==2 and ("–" in raw or " a " in raw):
                nums=[f"{i:03d}" for i in range(int(nums[0]),int(nums[1])+1)]
            for num in nums:
                ref="ADR-"+num
                if ref not in known:
                    # Apenas propostas explicitamente identificadas no índice podem não existir.
                    if n!=INDEX or ref not in pending:
                        err("ADR_REF",f"{n}: referência inexistente {ref}")
        for link in re.findall(r"\[[^\]\n]+\]\(([^)\n]+)\)",s):
            if "://" in link or link.startswith(("#","mailto:")): continue
            dest=link.split("#")[0]
            if not dest: continue
            rel=PurePosixPath(dest)
            if rel.is_absolute() or ".." in rel.parts or (dest not in texts and dest!=MANIFEST):
                err("LOCAL_LINK",f"{n}: referência local inválida {dest}")
    reqs=m["requirements"]; reqids=[r["id"] for r in reqs]
    if len(reqids)!=len(set(reqids)): err("REQ_DUP","identificadores de requisitos duplicados")
    if not PDF_BASELINE.issubset(set(reqids)): err("REQ_PDF",f"requisitos da baseline do PDF removidos: {sorted(PDF_BASELINE-set(reqids))}")
    ir=[v for v in re.findall(r"^\| ((?:CR|PA|AC|TC|ET)-\d{2}) \|",index,re.M)]
    if set(ir)!=set(reqids) or len(ir)!=len(reqids): err("REQ_INDEX","inventário de requisitos diverge do índice")
    for r in reqs:
        rid=r["id"]
        if not REQ_ID.fullmatch(rid) or not all(r.get(f) for f in ("title","criterion","pages")) or (not r.get("adrs") and r.get("status")!="execução pendente") or r.get("status") not in REQ_STATUS:
            err("REQ_META",f"{rid}: título, páginas, critério, ADR ou status inválido")
        if any(x not in known for x in r["adrs"]): err("REQ_REF",f"{rid}: ADR inexistente")
        row=[x for x in index.splitlines() if x.startswith(f"| {rid} |")]
        if len(row)!=1 or any(x not in row[0] for x in [r["pages"],r["title"],r["criterion"],r["status"],*r["adrs"]]):
            err("REQ_INDEX",f"{rid}: rastreabilidade ou critério diverge")

    tables=re.findall(r"^### `([a-z_]+)`",texts.get(MODEL,""),re.M)
    if len(tables)!=m["model_table_count"] or len(tables)!=len(set(tables)):
        err("MODEL_TABLES",f"contagem de tabelas {len(tables)} (esperado {m['model_table_count']}) ou nomes duplicados")
    # Sentinelas são checagens concretas sobre regressões conhecidas, não prova de correção semântica.
    rule_ids=[]
    for r in m["sentinels"]:
        rule_ids.append(r["id"])
        if r["file"] not in texts: err("SENTINEL",f"{r['id']}: arquivo ausente"); continue
        s=texts[r["file"]]
        for marker in r["required"]:
            if marker not in s: err("SENTINEL",f"{r['id']}: faltou {marker!r}")
        for marker in r["forbidden"]:
            if marker in s: err("SENTINEL",f"{r['id']}: trecho obsoleto {marker!r}")
    if len(rule_ids)!=len(set(rule_ids)): err("SENTINEL","IDs duplicados")
    if not REQUIRED_SENTINELS.issubset(set(rule_ids)): err("SENTINEL","regras críticas da baseline removidas")
    expected=set(names)|{MODEL,GUIDE,INDEX,SELF}
    hashes=m["hashes"]
    if set(hashes)!=expected: err("HASH_INVENTORY","registro de hashes incompleto ou extrínseco")
    for n in expected:
        if n not in texts or digest(texts[n])!=hashes.get(n):
            err("HASH",f"{n}: divergência da revisão registrada; revisar diff e impactos, sem revalidar automaticamente")
    if any(n not in expected|{MANIFEST} for n in m["reviewed_changes"]):
        err("MANIFEST","histórico de alterações menciona documento desconhecido")
    return errors

def self_test(m, texts):
    # Simula regressões em memória, recalculando hash para isolar checagens estruturais/de conteúdo.
    def reseal(mm,tt,n): mm["hashes"][n]=digest(tt[n])
    first=m["adr"][0]["file"]
    def missing_section(mm,tt):
        tt[first]=tt[first].replace("## Contexto","## Ausente",1); reseal(mm,tt,first)
    def broken_ref(mm,tt):
        tt[first]+="\nADR-999\n"; reseal(mm,tt,first)
    def changed(mm,tt): tt[first]+="\nAlteração sem revisão."
    def duplicate(mm,tt): tt["ADR-001-Duplicado.md"]=tt[first]
    def orphan(mm,tt): tt["ADR-999-Orfao.md"]="# ADR-999"
    def wrong_status(mm,tt):
        tt[first]=tt[first].replace("**Status:** Aceito","**Status:** Proposto",1); reseal(mm,tt,first)
    def lost_req(mm,tt):
        rid=mm["requirements"][0]["id"]; tt[INDEX]="\n".join(x for x in tt[INDEX].splitlines() if not x.startswith("| "+rid+" |")); reseal(mm,tt,INDEX)
    def legacy(mm,tt):
        rule=next(r for r in mm["sentinels"] if r["forbidden"]); n=rule["file"]; tt[n]+="\n"+rule["forbidden"][0]; reseal(mm,tt,n)
    def missing_marker(mm,tt):
        rule=mm["sentinels"][0]; n=rule["file"]; tt[n]=tt[n].replace(rule["required"][0],"REMOVIDO"); reseal(mm,tt,n)
    def link(mm,tt):
        tt[INDEX]+="\n[Link quebrado](ArquivoInexistente.md)"; reseal(mm,tt,INDEX)
    def table(mm,tt):
        tt[MODEL]+="\n### `extraneous_table`\n"; reseal(mm,tt,MODEL)
    def cycle(mm,tt):
        mm["adr"][0]["depends_on"]=[mm["adr"][1]["id"]]
    def mismatch(mm,tt):
        r=mm["requirements"][0];r["criterion"]="critério divergente"
    def remove_req_both(mm,tt):
        rid=mm["requirements"].pop(0)["id"]; tt[INDEX]="\n".join(x for x in tt[INDEX].splitlines() if not x.startswith("| "+rid+" |")); reseal(mm,tt,INDEX)
    def remove_sentinel(mm,tt):
        mm["sentinels"].pop(0)
    def pending(mm,tt):
        mm["pending_decisions"].append({"id":mm["adr"][0]["id"],"status":"proposta não criada"})
    def remove_ci_sentinel(mm,tt):
        mm["sentinels"]=[r for r in mm["sentinels"] if r["id"]!="CI-01"]
    def remove_ci_gate(mm,tt):
        rule=next(r for r in mm["sentinels"] if r["id"]=="CI-01"); n=rule["file"]; tt[n]=tt[n].replace("ci-required","check-opcional"); reseal(mm,tt,n)
    def remove_timer_sentinel(mm,tt):
        mm["sentinels"]=[r for r in mm["sentinels"] if r["id"]!="TIMER-01"]
    def remove_timer_policy(mm,tt):
        rule=next(r for r in mm["sentinels"] if r["id"]=="TIMER-01"); n=rule["file"]; tt[n]=tt[n].replace("segundo plano não pausa automaticamente","segundo plano pausa automaticamente"); reseal(mm,tt,n)
    tests=[
        ("seção obrigatória ausente","ADR_SECTION",missing_section),
        ("referência ADR inexistente","ADR_REF",broken_ref),
        ("mudança não revisada","HASH",changed),
        ("número duplicado","ADR_DUP",duplicate),
        ("ADR fora do registro","INVENTORY",orphan),
        ("status divergente","ADR_STATUS",wrong_status),
        ("requisito removido do índice","REQ_INDEX",lost_req),
        ("trecho obsoleto reintroduzido","SENTINEL",legacy),
        ("regra crítica removida","SENTINEL",missing_marker),
        ("link local quebrado","LOCAL_LINK",link),
        ("tabela fora da revisão","MODEL_TABLES",table),
        ("ciclo de pré-requisitos","ADR_CYCLE",cycle),
        ("critério divergente","REQ_INDEX",mismatch),
        ("requisito removido do índice e registro","REQ_PDF",remove_req_both),
        ("regra sentinela removida do registro","SENTINEL",remove_sentinel),
        ("decisão existente marcada como pendente","PENDING",pending),
        ("sentinela CI removida do registro","SENTINEL",remove_ci_sentinel),
        ("gate obrigatório de CI removido","SENTINEL",remove_ci_gate),
        ("sentinela temporizador removida do registro","SENTINEL",remove_timer_sentinel),
        ("política aprovada de temporizador alterada","SENTINEL",remove_timer_policy)
    ]
    failures=[]
    for label,code,mutate in tests:
        mm=copy.deepcopy(m);tt=texts.copy();mutate(mm,tt)
        errors=check(mm,tt);ok=any(e.startswith(code+":") for e in errors)
        print(f"{'OK' if ok else 'FALHA'} autoteste: {label}")
        if not ok: failures.append(label)
    print(f"Autotestes negativos: {len(tests)-len(failures)}/{len(tests)}")
    return failures

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root",type=Path,default=Path("."))
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    try:
        root=args.root.resolve()
        m=json.loads((root/MANIFEST).read_text(encoding="utf-8"))
        texts={p.name:p.read_text(encoding="utf-8") for p in root.iterdir() if p.is_file() and (p.name in m["hashes"] or p.name.startswith("ADR-") and p.suffix==".md")}
        errors=check(m,texts)
        if errors:
            print("REPROVADO — regularização necessária",file=sys.stderr)
            for error in errors: print(error,file=sys.stderr)
            return 1
        print(f"APROVADO — {len(m['adr'])} ADRs, {len(m['requirements'])} requisitos, {m['model_table_count']} tabelas propostas, {len(m['sentinels'])} regras sentinela, {len(m['hashes'])} hashes.")
        if args.self_test and self_test(m,texts): return 1
        print("Verificação documental concluída; não comprova comportamento do aplicativo.")
        return 0
    except (ValueError, KeyError, TypeError, OSError) as exc:
        print(f"ERRO — registro/diretório inválido: {exc}",file=sys.stderr)
        return 2
if __name__=="__main__":
    sys.exit(main())
