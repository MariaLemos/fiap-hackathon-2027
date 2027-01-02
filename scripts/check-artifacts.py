"""Project raw synthetic diagnostics into safe public evidence; never copy raw logs."""
import argparse
import json
import re
import struct
import tempfile
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path

SCREENSHOTS = {
    "maestro": {"b03-login-android", "b04-inicio", "b04-familia-android", "b04-crianca-android", "b04-revogado-android",
                "b05-aceito", "b06-quick-form-android", "b06-tarefa-android", "b06-arquivado-android", "b07-meu-dia-android", "b07-semana-android", "b08-guiada-android", "b08-foco-android", "b09-escolha-android", "b09-ordem-android", "b10-concluida-android", "b10-carteira-android", "b10-lote-android", "b11-catalogo-android", "b11-confirmar-resgate-android", "b11-historico-android", "b11-entrega-android"},
    "cypress": {"b04-modal-fixture-1280", "b04-modal-fixture-320", "b04-configuracoes-fixture-1280", "b04-configuracoes-fixture-320", "b05-coordenacao-fixture-1280", "b05-coordenacao-fixture-320", "b03-login-320", "b03-login-1280", "b03-home-320", "b03-home-1280", "b03-entrada-crianca-320", "b04-familia-1280", "b04-familia-320", "b04-crianca-320",
                "b04-revogado-320", "b06-quick-form-360", "b06-quick-form-360-bottom", "b06-quick-form-320", "b06-quick-form-320-bottom", "b06-lista-1280", "b06-lista-320", "b07-semana-1280", "b07-semana-320",
                "b07-meu-dia-320", "b07-meu-dia-1280", "b08-guiada-320", "b08-guiada-1280", "b08-foco-320", "b08-foco-1280", "b09-grupos-1280", "b09-escolhas-320", "b09-escolhas-1280", "b10-concluida-320", "b10-aguardando-320", "b10-carteira-1280", "b10-devolvida-320", "b10-retomadas-anteriores-320", "b10-lote-1280", "b11-catalogo-1280", "b11-confirmar-resgate-320", "b11-historico-320", "b11-irmaos-isolados-360", "b11-entregue-arquivada-360"},
}
FLOWS = {"foundation", "b04-revoked", "b05-issue", "b05-accept", "b06-task-definition", "b07-routine", "b08-guided", "b09-choices", "b10-completion", "b11-rewards"}
FLOW_DIRS = {"revoked": "b04-revoked", "b06": "b06-task-definition", "b07": "b07-routine", "b08": "b08-guided", "b09": "b09-choices", "b10": "b10-completion", "b11": "b11-rewards"}
IDS = {"guardian-email", "guardian-password", "child-code", "invite-email", "accept-email",
       "accept-password", "accept-name", "accept-code", "invite-accept-submit", "task-title",
       "task-durationMinutes", "task-points", "task-scheduledTime",
       "task-definition-edit", "task-definition-archive", "task-category-selector", "task-difficulty-selector", "task-date-toggle", "task-time-toggle", "task-repeat-toggle", "task-customize", "task-save-submit", "routine-week-new-task", "routine-week-manage-tasks", "task-steps-0-instruction",
       "task-steps-0-durationMinutes", "task-save-edit-shortcut",
       "family-profile-access-0", "family-profile-access-1", "family-settings", "family-signout",
       "routine-open-featured", "guided-start", "guided-timer-start", "guided-timer-pause",
       "guided-timer-resume", "guided-focus-enter", "guided-focus-exit", "guided-step-done", "guided-clock-value", "guided-submit", "guided-resume", "guardian-batch-approval", "batch-review", "batch-confirm", "new-reward", "reward-editor", "reward-title", "reward-cost", "reward-editor-save", "family-rewards", "confirm-reward-redemption", "points-history-toggle", "confirm-reward-fulfillment-submit", "confirm-reward-archive-submit"}
COMMANDS = {"defineVariablesCommand", "applyConfigurationCommand", "launchAppCommand",
            "assertConditionCommand", "tapOnElement", "inputTextCommand", "hideKeyboardCommand", "hideKeyboard",
            "scrollUntilVisibleCommand", "scrollUntilVisible", "extendedWaitUntilCommand", "extendedWaitUntil", "takeScreenshotCommand",
            "openLinkCommand", "stopAppCommand", "swipeCommand", "eraseTextCommand",
            "waitForAnimationToEndCommand", "waitForAnimationToEnd", "scrollCommand", "scroll", "runFlowCommand", "backPressCommand",
            "pressKeyCommand", "copyTextFromCommand", "copyTextFrom", "evalScriptCommand", "evalScript", "assertTrueCommand", "assertTrue"}
STATUSES = {"COMPLETED", "FAILED", "SKIPPED", "PENDING", "RUNNING", "WARNED", "CANCELLED", "ERROR", "SUCCESS"}
REASONS = {"adb-device-offline": r"device offline",
           "android-transport-unavailable": r"DeviceServerDiedException|StatusRuntimeException: UNAVAILABLE",
           "app-launch-failed": r"unable to launch app|failed to launch app",
           "assertion-failed": r"assertion failed|element not found",
           "android-timeout": r"TimeoutException|timed out"}


# Static, reviewed source labels used by flows. No regex expansion: even a
# dynamic label containing email, UUID, code or token becomes withheld.
LABELS = {"Selecionar atividades (2)", "Selecionar até 50", "2 de 2 confirmações verificadas.", "Fechar aprovação em lote", "Retomar atividade","Hackathon 2027", "Aguardando interação.", "Testar interação",
          "Interação confirmada.", "Pequenos passos, grandes conquistas",
          "Sou responsável", "Sou criança", "Bem-vindo de volta", "Acesso",
          "Entrar", "Vamos começar?", "Entrar no meu perfil", "Meu dia",
          "Agenda escolar", "Voltar à área principal", "Voltar ao início",
          "Configurações", "Gerenciar responsáveis", "Enviar convite",
          "Painel semanal", "Pendentes", "Manhã", "Tarde", "Noite", "Seu próximo passo",
          "Semana anterior", "Semana atual", "Nenhuma atividade nesta semana.", "Voltar para família", "Em destaque acima",
          "Salvar tarefa", "Confirmar arquivamento", "Nada por aqui ainda", "Voltar para Meu dia",
          "Recebi um convite", "Aceitar convite", "Confirmar aceite",
          "Gerenciar tarefas", "Escolhas e grupos", "Nova tarefa", "Salvar", "Salvar alterações",
          "Editar", "Arquivar", "Arquivar tarefa", "Entendi", "Informar novo código",
          "Sair da conta", "Sair do meu perfil", "Você só pode acessar seu perfil.",
          "O acesso deste aparelho terminou", "Não foi possível carregar",
          "Voltar para configurações", "Dias da semana", "Horário específico",
          "Autoconfirmação", "Adicionar etapa", "Escola", "📚 Livros", "Seg", "Qua",
          "Personalizar tarefa", "Sem pontos · 0", "Simples · 2", "Intermediária · 5", "Complexa · 10", "Repetir · Uma vez", "Repetir · Todos os dias", "Repetir · Dias da semana",
          "Detalhes da atividade", "Verificar conexão", "Convite enviado.*",
          "Convite enviado. O acesso só será liberado quando aceito.",
          "Começar atividade", "ETAPA 1 DE 3", "ETAPA 2 DE 3", "Em andamento", "Pausado",
          "Modo foco", "Etapas da atividade", "Precisa de ajuda?", "Peça ajuda a um responsável por perto.",
          "Concluída", "Iniciar relógio", "Pausar relógio", "Retomar relógio", "Entrar no foco",
          "Sair do foco", "Marcar etapa como feita", "Eu escolho", "Sua escolha", "ETAPA 1 DE 1",
          "Tudo pronto?", "Atividade concluída!", "Aguardando confirmação", "Confirmar aprovação?", "Confirmar conclusão?", "Confirmar", "Gerenciar recompensas", "Catálogo da família", "Recompensas", "Meus pontos", "Confirmar resgate", "Resgatado por você", "Aguardando entrega", "Resgates", "Confirmar entrega", "Entregue", "Faltam 6 pontos.", "Nenhuma recompensa resgatada ainda.", "Catálogo", "Arquivar recompensa?", "Nenhuma recompensa cadastrada.", "Histórico de pontos"}
CLASSES = {"android.view.View", "android.view.ViewGroup", "android.widget.TextView",
           "android.widget.EditText", "android.widget.Button", "android.widget.ImageView",
           "android.widget.ScrollView", "android.widget.HorizontalScrollView",
           "android.widget.FrameLayout", "android.widget.LinearLayout",
           "android.widget.RelativeLayout", "android.widget.CheckBox", "android.widget.Switch",
           "android.widget.RadioButton", "android.widget.ProgressBar",
           "androidx.recyclerview.widget.RecyclerView", "android.webkit.WebView",
           "TextView", "EditText", "View", "ViewGroup", "Button", "ScrollView"}
BUTTON_IDS = {"family-profile-access-0", "family-profile-access-1", "family-settings", "family-signout", "invite-accept-submit", "task-save-edit-shortcut", "routine-open-featured", "guided-start", "guided-timer-start",
              "guided-timer-pause", "guided-timer-resume", "guided-focus-enter", "guided-focus-exit", "guided-step-done", "guided-submit",
              "task-definition-edit", "task-definition-archive", "task-category-selector", "task-difficulty-selector", "task-date-toggle", "task-time-toggle", "task-repeat-toggle", "task-customize", "task-save-submit", "routine-week-new-task", "routine-week-manage-tasks", "new-reward", "reward-editor-save", "family-rewards", "confirm-reward-redemption", "points-history-toggle", "confirm-reward-fulfillment-submit", "confirm-reward-archive-submit"}
DYNAMIC_LABELS = {"Família Android": "[família fixture]",
                  "Tarefas de Família Android": "Tarefas de [família fixture]",
                  "Responsáveis de Família Android": "Responsáveis de [família fixture]",
                  "Criança Android A": "[criança fixture A]", "Criança Android B": "[criança fixture B]",
                  "Olá, Criança Android A!": "Olá, [criança fixture A]!",
                  "Acesso de Criança Android A": "Acesso de [criança fixture A]",
                  "Acesso de Criança Android B": "Acesso de [criança fixture B]",
                  "Editar Rotina Android": "Editar [tarefa fixture original]",
                  "Editar Rotina revisada": "Editar [tarefa fixture revisada]",
                  "Arquivar Rotina revisada": "Arquivar [tarefa fixture revisada]",
                  "Leitura da manhã": "[atividade fixture A1]",
                  "Leitura da manhã · Em destaque acima": "[atividade fixture A1] · Em destaque acima",
                  "Organizar mochila": "[atividade fixture A2]", "Rotina do irmão": "[atividade fixture B]",
                  "Semana de Criança Android A": "Semana de [criança fixture A]",
                  "Semana de Criança Android B": "Semana de [criança fixture B]",
                  "Leitura guiada": "[atividade guiada fixture A]", "Preparar o espaço": "[etapa fixture 1]",
                  "Ler o capítulo": "[etapa fixture 2]", "Guardar o livro": "[etapa fixture 3]",
                  "Escolher Desenho livre": "Escolher [atividade opção fixture 2]",
                  "Desenho livre": "[atividade opção fixture 2]", "Subir Guardar livros": "Subir [atividade flexível fixture 2]",
                  "1. Guardar livros": "1. [atividade flexível fixture 2]", "2. Organizar materiais": "2. [atividade flexível fixture 1]",
                  "Escolha do irmão": "[grupo fixture B]",
                  "Leitura autônoma": "[atividade autoconfirmação fixture]",
                  "Organizar materiais": "[atividade fixture]", "Guardar mochila": "[atividade assistida fixture]",
                  "Leitura em grupo": "[atividade lote fixture]", "Revisão sem pontos": "[atividade zero fixture]",
                  "Aprovar Organizar materiais de Criança Android A": "Aprovar [atividade aprovação fixture] de [criança fixture A]",
                  "Concluir pela criança Guardar mochila de Criança Android A": "Concluir pela criança [atividade assistida fixture] de [criança fixture A]",
                  "0 pontos": "[saldo fixture 0]", "3 pontos": "[saldo fixture 3]",
                  "8 pontos": "[saldo fixture 8]", "15 pontos": "[saldo fixture 15]", "17 pontos": "[saldo fixture 17]", "Cinema em familia": "[recompensa fixture]", "Resgatar Cinema em familia": "Resgatar [recompensa fixture]", "Registrar entrega de Cinema em familia": "Registrar entrega de [recompensa fixture]", "Arquivar Cinema em familia": "Arquivar [recompensa fixture]", "6 pontos · Criança Android A": "[custo fixture] · [criança fixture A]", "6 pontos": "[custo fixture 6]", "11 pontos": "[saldo fixture 11]", "-6 pontos": "[débito fixture 6]", "+2 pontos": "[crédito fixture 2]"}


# The bare synthetic title Organizar materiais is shared by B09 and B10;
# retain a neutral redaction, and use role-specific redaction only for explicit numbered/action labels.
def safe_label(value):
    if not isinstance(value, str):
        return None
    return value if value in LABELS else DYNAMIC_LABELS.get(value)


def safe_id(value):
    if not isinstance(value, str):
        return None
    prefix = "com.hackathon2027.app:id/"
    value = value[len(prefix):] if value.startswith(prefix) else value
    return value if value in IDS else None


def boolean(value):
    if isinstance(value, bool):
        return value
    if value in ("true", "false"):
        return value == "true"
    return None


def coordinate(value):
    if isinstance(value, (str, int)) and not isinstance(value, bool) and re.fullmatch(r"-?\d{1,5}", str(value)):
        return int(value)
    return None


def safe_bounds(value):
    if isinstance(value, str):
        match = re.fullmatch(r"\[(-?\d{1,5}),(-?\d{1,5})\]\[(-?\d{1,5}),(-?\d{1,5})\]", value)
        if match:
            return [int(v) for v in match.groups()]
    if isinstance(value, list) and len(value) == 4 and all(coordinate(v) is not None for v in value):
        return [coordinate(v) for v in value]
    if isinstance(value, dict):
        keys = next((ks for ks in (("left","top","right","bottom"), ("x","y","width","height"))
                     if all(k in value and coordinate(value[k]) is not None for k in ks)), None)
        if keys:
            return {key: coordinate(value[key]) for key in keys}
    return None


def selector_labels(value):
    found = set()
    if isinstance(value, list):
        for item in value:
            found.update(selector_labels(item))
    elif isinstance(value, dict):
        for key, item in value.items():
            if key in {"text", "textRegex", "label", "contentDescription"} and (label := safe_label(item)):
                found.add(label)
            elif key not in {"env", "variables", "inputText", "value", "hierarchy", "error", "evaluatedCommand"}:
                found.update(selector_labels(item))
    return found


def hierarchy(value, depth=0):
    """Project known Maestro/Android tree shapes; discard all raw attributes."""
    if depth > 128:
        raise ValueError("Diagnostic hierarchy too deep")
    if isinstance(value, list):
        return [node for item in value if (node := hierarchy(item, depth + 1)) is not None]
    if not isinstance(value, dict):
        return None
    node = {}
    attributes = value.get("attributes")
    attrs = {**value, **attributes} if isinstance(attributes, dict) else value
    cls = attrs.get("class", attrs.get("className"))
    if isinstance(cls, str):
        node["class"] = cls if cls in CLASSES else "other"
    node_id = next((candidate for key in ("id","resource-id","resourceId","testId")
                    if (candidate := safe_id(attrs.get(key))) is not None), None)
    if node_id:
        node["id"] = node_id
    if (bounds := safe_bounds(attrs.get("bounds"))) is not None:
        node["bounds"] = bounds
    for key in ("scrollable","enabled","focused","selected","clickable","focusable"):
        if (flag := boolean(attrs.get(key))) is not None:
            node[key] = flag
    editable = ((isinstance(cls, str) and ("EditText" in cls or "TextInput" in cls))
                or boolean(attrs.get("editable")) is True or boolean(attrs.get("password")) is True
                or node_id is not None and node_id not in BUTTON_IDS)
    if editable:
        node["editable"] = True
    else:
        # No dynamic text is copied, including unknown safe-looking values.
        for key in ("text","content-desc","contentDescription","label"):
            if label := safe_label(attrs.get(key)):
                node["label"] = label
                break
    for key in ("width","height"):
        if (dimension := coordinate(attrs.get(key))) is not None:
            node[key] = dimension
    children = []
    for key in ("children","nodes","root","hierarchy","viewHierarchy","elements"):
        if key in value:
            child = hierarchy(value[key], depth + 1)
            if isinstance(child, list):
                children.extend(child)
            elif child is not None:
                children.append(child)
    if children:
        node["children"] = children
    return node or None


def status(value):
    return value if isinstance(value, str) and value in STATUSES else "UNKNOWN"


def number(value):
    value = str(value)
    return value if re.fullmatch(r"\d{1,8}(?:\.\d{1,8})?", value) else None


def flow_for(path):
    for part in reversed(path.parts):
        if part in FLOWS:
            return part
        if part in FLOW_DIRS:
            return FLOW_DIRS[part]
    return "foundation"


def ids(value):
    found = set()
    if isinstance(value, dict):
        for key, item in value.items():
            if key in {"id", "idRegex", "resourceId", "resource-id"} and safe_id(item):
                found.add(safe_id(item))
            elif key not in {"env", "variables", "text", "value", "hierarchy", "inputText"}:
                found.update(ids(item))
    elif isinstance(value, list):
        for item in value:
            found.update(ids(item))
    return found


def categories(text):
    return sorted(label for label, pattern in REASONS.items() if re.search(pattern, text, re.I))


def trace(raw):
    if not isinstance(raw, list):
        raise ValueError("Unexpected commands format")
    output = []
    for entry in raw:
        command, metadata = entry["command"], entry["metadata"]
        if not isinstance(command, dict) or not isinstance(metadata, dict):
            raise ValueError("Malformed command")
        names = sorted(set(command) & COMMANDS)
        item = {"command": names[0] if len(names) == 1 else "other",
                "status": status(metadata.get("status")), "selectorIds": sorted(ids(command)),
                "selectorLabels": sorted(selector_labels(command))}
        for key in ("duration", "sequenceNumber", "depth"):
            if (value := number(metadata.get(key))) is not None:
                item[key] = value
        if metadata.get("error"):
            item["diagnosticCategories"] = categories(str(metadata["error"]))
            item["failedSelectorIds"] = sorted(ids(metadata["error"]) | ids(command))
            item["failedSelectorLabels"] = sorted(selector_labels(command))
        for key in ("viewHierarchy", "hierarchy"):
            if key in metadata and (projected := hierarchy(metadata[key])):
                item["hierarchy"] = projected
        output.append(item)
    return output


def junit(raw, flow):
    src = ET.fromstring(raw)
    if src.tag not in {"testsuites", "testsuite"}:
        raise ValueError("Unexpected JUnit")
    out = ET.Element("testsuites")
    suites = list(src.iter("testsuite"))
    if not suites:
        raise ValueError("Missing suite")
    for suite in suites:
        dst = ET.SubElement(out, "testsuite", {"name": flow})
        for key in ("tests", "failures", "errors", "skipped", "time"):
            if (value := number(suite.get(key))) is not None:
                dst.set(key, value)
        for index, case in enumerate(suite.findall("testcase"), 1):
            attrs = {"name": flow + "-" + str(index), "classname": flow}
            if (value := number(case.get("time"))) is not None:
                attrs["time"] = value
            if case.get("status") is not None:
                attrs["status"] = status(case.get("status"))
            target = ET.SubElement(dst, "testcase", attrs)
            for tag in ("failure", "error", "skipped"):
                if case.find(tag) is not None:
                    failure = case.find(tag)
                    diagnostic = categories((failure.text or "") + " " + (failure.get("message") or ""))
                    ET.SubElement(target, tag).text = ", ".join(diagnostic) if diagnostic else "Details withheld; see structural trace."
    return ET.tostring(out, encoding="utf-8", xml_declaration=True)


def png(raw):
    # Strip all ancillary metadata except standard transparency. Keep the
    # already reviewed visible state; this is not OCR or pixel redaction.
    sig = b"\x89PNG\r\n\x1a\n"
    if not raw.startswith(sig):
        raise ValueError("Not a PNG")
    pos, seen, out = len(sig), [], bytearray(sig)
    while pos < len(raw):
        if len(raw) - pos < 12:
            raise ValueError("Truncated PNG")
        size = struct.unpack(">I", raw[pos:pos+4])[0]
        end = pos + 12 + size
        if end > len(raw):
            raise ValueError("Truncated chunk")
        kind, value = raw[pos+4:pos+8], raw[pos+8:end-4]
        if zlib.crc32(kind + value) != struct.unpack(">I", raw[end-4:end])[0]:
            raise ValueError("Invalid checksum")
        if not seen and (kind != b"IHDR" or size != 13):
            raise ValueError("Missing header")
        if kind in {b"IHDR", b"PLTE", b"IDAT", b"IEND", b"tRNS"}:
            out.extend(raw[pos:end]); seen.append(kind)
        elif kind[:1].isupper():
            raise ValueError("Unknown critical chunk")
        pos = end
        if kind == b"IEND":
            if size or b"IDAT" not in seen or pos != len(raw):
                raise ValueError("Malformed ending")
            return bytes(out)
    raise ValueError("Missing end")


def sanitize(source, destination, kind):
    source, destination = Path(source), Path(destination)
    if source.is_symlink() or destination.exists() or destination.is_symlink():
        raise ValueError("Unsafe source or destination")
    if source.resolve() == destination.resolve() or source.resolve() in destination.resolve().parents:
        raise ValueError("Destination must be separate")
    destination.mkdir(parents=True)
    if not source.exists():
        return
    if not source.is_dir():
        raise ValueError("Invalid source")
    diagnostics = {}
    hierarchies = {}
    def write(name, raw):
        path = destination / name
        if path.exists():
            raise ValueError("Duplicate safe evidence")
        path.write_bytes(raw)
    for path in sorted(source.rglob("*")):
        if path.is_symlink():
            raise ValueError("Symlink rejected")
        if not path.is_file():
            continue
        if path.name.startswith(".") or path.suffix.lower() not in {".png", ".jpg", ".jpeg", ".xml", ".json", ".txt", ".log"}:
            raise ValueError("Unexpected raw type")
        if path.suffix.lower() == ".png" and path.stem in SCREENSHOTS[kind]:
            write(path.stem + ".png", png(path.read_bytes()))
        elif kind == "maestro":
            flow = flow_for(path.relative_to(source))
            if path.name == "report.xml":
                write(flow + ".report.xml", junit(path.read_bytes(), flow))
            elif path.name == "commands.json":
                write(flow + ".commands.json", json.dumps(trace(json.loads(path.read_text(encoding="utf-8"))), indent=2).encode())
            elif path.suffix.lower() == ".json" and (
                "screen-hierarchy" in path.relative_to(source).parts[:-1]
                or path.name.lower() in {"hierarchy.json", "viewhierarchy.json", "screen-hierarchy.json"}
            ):
                projected = hierarchy(json.loads(path.read_text(encoding="utf-8")))
                if projected:
                    entry = {"tree": projected}
                    # Retain only the step number, not the filename selector text.
                    if match := re.match(r"step-(\d{1,5})-", path.stem):
                        entry["step"] = int(match.group(1))
                    hierarchies.setdefault(flow, []).append(entry)
            elif path.name in {"maestro.log", "device-logcat.txt", "maestro-console.log"}:
                diagnostics.setdefault(flow, set()).update(categories(path.read_text(encoding="utf-8", errors="replace")))
        # No raw manifest/log/hierarchy, input values or arbitrary image.
    for flow, trees in sorted(hierarchies.items()):
        write(flow + ".hierarchies.json", json.dumps(trees, ensure_ascii=False, indent=2).encode())
    if diagnostics:
        write("diagnostic-categories.json", json.dumps({f: sorted(v) for f,v in sorted(diagnostics.items())}, indent=2).encode())
    print(f"Prepared {len(list(destination.iterdir()))} sanitized evidence files.")


def self_test():
    assert safe_label("Em destaque acima") == "Em destaque acima"
    assert safe_label("Em destaque acima: user@example.com") is None
    assert safe_label("ETAPA 2 DE 3") == "ETAPA 2 DE 3"
    assert safe_label("Leitura guiada") == "[atividade guiada fixture A]"
    assert safe_label("Leitura guiada: user@example.com") is None
    assert safe_id("guided-step-done") == "guided-step-done"
    assert safe_id("guided-step-done-01234567") is None
    values = ["fixture@example.com", "FixturePassword-Example!", "01234567", "f"*64]
    def chunk(kind, value):
        return struct.pack(">I", len(value)) + kind + value + struct.pack(">I", zlib.crc32(kind+value))
    image = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB",1,1,8,2,0,0,0))
             + chunk(b"tEXt", values[0].encode()) + chunk(b"IDAT",zlib.compress(b"\x00\x00\x00\x00")) + chunk(b"IEND",b""))
    with tempfile.TemporaryDirectory() as temp:
        base = Path(temp); raw = base/"raw"; safe = base/"safe"; raw.mkdir()
        (raw/"commands.json").write_text(json.dumps([
            {"command":{"defineVariablesCommand":{"env":dict(zip(("EMAIL","PASSWORD","CODE","TOKEN"),values))}},
             "metadata":{"status":"COMPLETED","evaluatedCommand":{"token":values[3]}}},
            {"command":{"inputTextCommand":{"text":values[3]}},"metadata":{"status":"COMPLETED"}},
            {"command":{"tapOnElement":{"selector":{"idRegex":"guardian-email","text":values[0]}}},
             "metadata":{"status":"FAILED","error":{"message":"device offline "+values[1]}}},
            {"command":{"scrollUntilVisible":{"selector":{"textRegex":"Confirmar aceite"}}},
             "metadata":{"status":"FAILED","error":{"message":"element not found "+values[3]}}}]))
        (raw/"report.xml").write_text('<testsuites><testsuite tests="1" failures="1"><testcase name="'+values[0]+'"><failure>'+values[1]+'</failure></testcase><system-out>'+values[3]+'</system-out></testsuite></testsuites>')
        (raw/"device-logcat.txt").write_text("device offline "+" ".join(values))
        (raw/"maestro-console.log").write_text("element not found "+" ".join(values))
        (raw/"manifest.json").write_text(json.dumps(values))
        nested = raw/"b05-accept"/"2026-12-28_203318"/"b05-accept"/"screen-hierarchy"
        nested.mkdir(parents=True)
        (nested/"step-021-scrollUntilVisible-Confirmar_aceite.json").write_text(json.dumps({"root": {"attributes": {"class":"android.widget.ScrollView", "bounds":"[0,0][320,640]", "scrollable":"true", "unknown":values[3]}, "children":[{"attributes":{"class":"android.widget.TextView","text":"Confirmar aceite","bounds":"[20,540][300,600]","enabled":True}}, {"attributes":{"class":"android.widget.EditText","resource-id":"com.hackathon2027.app:id/accept-code","text":values[3],"content-desc":"Confirmar aceite","focused":True,"password":"true", "bounds":"[20,420][300,480]"}}, {"attributes":{"class":"android.widget.TextView","text":values[0], "content-desc":values[1], "unknown":values[2]}}]}}))
        b07 = raw/"b07"; b07.mkdir()
        (b07/"report.xml").write_text('<testsuites><testsuite tests="1" failures="0"><testcase name="secret-test-name" status="SUCCESS"/></testsuite></testsuites>')
        (b07/"commands.json").write_text(json.dumps([{"command":{"assertConditionCommand":{"condition":{"visible":{"textRegex":"Leitura da manhã"}}}},"metadata":{"status":"COMPLETED"}}]))
        (b07/"b07-meu-dia-android.png").write_bytes(image)
        (b07/"b07-semana-android.png").write_bytes(image)
        b08 = raw/"b08"; b08.mkdir()
        (b08/"report.xml").write_text('<testsuites><testsuite tests="1" failures="0"><testcase name="secret-test-name" status="SUCCESS"/></testsuite></testsuites>')
        (b08/"commands.json").write_text(json.dumps([{"command":{"assertConditionCommand":{"condition":{"visible":{"textRegex":"ETAPA 2 DE 3"}}}},"metadata":{"status":"COMPLETED"}}]))
        (b08/"b08-guiada-android.png").write_bytes(image)
        (b08/"b08-foco-android.png").write_bytes(image)
        b09 = raw/"b09"; b09.mkdir()
        (b09/"report.xml").write_text('<testsuites><testsuite tests="1" failures="0"><testcase name="secret-test-name" status="SUCCESS"/></testsuite></testsuites>')
        (b09/"commands.json").write_text(json.dumps([{"command":{"assertConditionCommand":{"condition":{"visible":{"textRegex":"1. Guardar livros"}}}},"metadata":{"status":"COMPLETED"}}]))
        (b09/"b09-escolha-android.png").write_bytes(image)
        (b09/"b09-ordem-android.png").write_bytes(image)
        b10 = raw/"b10"; b10.mkdir()
        (b10/"report.xml").write_text('<testsuites><testsuite tests="1" failures="0"><testcase name="secret-test-name" status="SUCCESS"/></testsuite></testsuites>')
        (b10/"commands.json").write_text(json.dumps([{"command":{"assertConditionCommand":{"condition":{"visible":{"textRegex":"15 pontos"}}}},"metadata":{"status":"COMPLETED"}}]))
        (b10/"b10-concluida-android.png").write_bytes(image)
        (b10/"b10-carteira-android.png").write_bytes(image)
        (b10/"b10-lote-android.png").write_bytes(image)
        b11 = raw/"b11"; b11.mkdir()
        (b11/"report.xml").write_text('<testsuites><testsuite tests="1" failures="0"><testcase name="secret-test-name" status="SUCCESS"/></testsuite></testsuites>')
        (b11/"commands.json").write_text(json.dumps([
            {"command":{"assertConditionCommand":{"condition":{"visible":{"textRegex":"-6 pontos"}}}},"metadata":{"status":"COMPLETED"}},
            {"command":{"tapOnElement":{"selector":{"idRegex":"confirm-reward-fulfillment-submit","text":values[0]}}},"metadata":{"status":"COMPLETED"}},
            {"command":{"inputTextCommand":{"text":values[3]}},"metadata":{"status":"COMPLETED"}}]))
        for name in ("b11-catalogo-android.png", "b11-confirmar-resgate-android.png", "b11-historico-android.png", "b11-entrega-android.png", "b11-unapproved-secret.png"):
            (b11/name).write_bytes(image)
        for name in ("b03-login-android.png","b04-familia-android.png","b06-quick-form-android.png","step-003-inputText-failed.png","b05-convite.png"):
            (raw/name).write_bytes(image)
        sanitize(raw,safe,"maestro")
        assert {p.name for p in safe.iterdir()} == {"foundation.commands.json","foundation.report.xml","diagnostic-categories.json","b03-login-android.png","b04-familia-android.png","b06-quick-form-android.png","b05-accept.hierarchies.json", "b07-routine.report.xml", "b07-routine.commands.json", "b07-meu-dia-android.png", "b07-semana-android.png", "b08-guided.report.xml", "b08-guided.commands.json", "b08-guiada-android.png", "b08-foco-android.png", "b09-choices.report.xml", "b09-choices.commands.json", "b09-escolha-android.png", "b09-ordem-android.png", "b10-completion.report.xml", "b10-completion.commands.json", "b10-concluida-android.png", "b10-carteira-android.png", "b10-lote-android.png", "b11-rewards.report.xml", "b11-rewards.commands.json", "b11-catalogo-android.png", "b11-confirmar-resgate-android.png", "b11-historico-android.png", "b11-entrega-android.png"}
        for path in safe.iterdir():
            assert all(value.encode() not in path.read_bytes() for value in values)
        result = json.loads((safe/"foundation.commands.json").read_bytes())
        assert result[2]["selectorIds"] == ["guardian-email"] and result[2]["status"] == "FAILED"
        assert "adb-device-offline" in (safe/"diagnostic-categories.json").read_text()
        assert "assertion-failed" in (safe/"diagnostic-categories.json").read_text()
        trees = json.loads((safe/"b05-accept.hierarchies.json").read_text())
        assert trees[0]["step"] == 21
        scroll = trees[0]["tree"]["children"][0]
        assert scroll["bounds"] == [0,0,320,640] and scroll["scrollable"] is True
        assert scroll["children"][0]["label"] == "Confirmar aceite"
        assert scroll["children"][1]["editable"] is True and scroll["children"][1]["id"] == "accept-code" and "label" not in scroll["children"][1]
        assert "unknown" not in scroll and "label" not in scroll["children"][2]
        # The nine new compact-form/navigation controls are not editable fields.
        for button_id in ("task-definition-edit", "task-definition-archive", "task-category-selector","task-difficulty-selector","task-date-toggle","task-time-toggle","task-repeat-toggle","task-customize","task-save-submit","routine-week-new-task","routine-week-manage-tasks"):
            control = hierarchy({"class":"android.widget.Button","resourceId":button_id,"text":"Personalizar tarefa"})
            assert control["id"] == button_id and control["label"] == "Personalizar tarefa" and "editable" not in control
            unknown = hierarchy({"class":"android.widget.Button","resourceId":button_id,"text":values[3]})
            assert "label" not in unknown
        assert hierarchy({"class":"android.widget.EditText","resourceId":"task-title","text":values[3]})["editable"] is True
        assert result[2]["failedSelectorIds"] == ["guardian-email"]
        assert result[3]["command"] == "scrollUntilVisible" and result[3]["failedSelectorLabels"] == ["Confirmar aceite"]
        b07_trace = json.loads((safe/"b07-routine.commands.json").read_bytes())
        assert b07_trace[0]["selectorLabels"] == ["[atividade fixture A1]"]
        assert b07_trace[0]["status"] == "COMPLETED"
        b08_trace = json.loads((safe/"b08-guided.commands.json").read_bytes())
        assert b08_trace[0]["selectorLabels"] == ["ETAPA 2 DE 3"]
        assert b08_trace[0]["status"] == "COMPLETED"
        b09_trace = json.loads((safe/"b09-choices.commands.json").read_bytes())
        assert b09_trace[0]["selectorLabels"] == ["1. [atividade flexível fixture 2]"]
        assert b09_trace[0]["status"] == "COMPLETED"
        b10_trace = json.loads((safe/"b10-completion.commands.json").read_bytes())
        assert b10_trace[0]["selectorLabels"] == ["[saldo fixture 15]"]
        assert b10_trace[0]["status"] == "COMPLETED"
        b11_trace = json.loads((safe/"b11-rewards.commands.json").read_bytes())
        assert b11_trace[0]["selectorLabels"] == ["[débito fixture 6]"]
        assert b11_trace[1]["selectorIds"] == ["confirm-reward-fulfillment-submit"]
        assert safe_label("Resgatar Cinema em familia") == "Resgatar [recompensa fixture]"
        assert safe_label("Resgatar "+values[0]) is None
        assert safe_id("redeem-reward-"+values[3]) is None
        assert hierarchy({"class":"android.widget.EditText","resourceId":"reward-title","text":values[3]})["editable"] is True
        assert "label" not in hierarchy({"class":"android.widget.EditText","resourceId":"reward-title","text":values[3]})
        assert safe_label("Organizar materiais") == "[atividade fixture]"
        assert safe_label("2. Organizar materiais") == "2. [atividade flexível fixture 1]"
        assert safe_label("Aprovar Organizar materiais de Criança Android A") == "Aprovar [atividade aprovação fixture] de [criança fixture A]"
        # Record only static command types and selectors for clock equality, never JS or copied content.
        clock_trace = trace([{"command":{"copyTextFromCommand":{"selector":{"idRegex":"guided-clock-value"},"value":"FixturePassword-Example!"}},"metadata":{"status":"COMPLETED"}}, {"command":{"evalScriptCommand":{"script":"FixturePassword-Example!"}},"metadata":{"status":"COMPLETED","output":"FixturePassword-Example!"}}, {"command":{"assertTrueCommand":{"condition":"FixturePassword-Example!"}},"metadata":{"status":"COMPLETED"}}])
        assert clock_trace[0]["command"] == "copyTextFromCommand" and clock_trace[0]["selectorIds"] == ["guided-clock-value"]
        assert clock_trace[1]["command"] == "evalScriptCommand" and clock_trace[2]["command"] == "assertTrueCommand"
        assert "FixturePassword-Example!" not in json.dumps(clock_trace)
        web = base/"web"; web.mkdir()
        for name in ("b04-modal-fixture-1280.png","b04-modal-fixture-320.png","b04-configuracoes-fixture-1280.png","b04-configuracoes-fixture-320.png","b05-coordenacao-fixture-1280.png","b05-coordenacao-fixture-320.png","b03-login-320.png","b03-login-1280.png","b04-familia-1280.png","b06-quick-form-360.png","b06-quick-form-360-bottom.png","b06-quick-form-320.png","b06-quick-form-320-bottom.png","b06-lista-320.png","b05-aceite-erro-320.png","b05-coordenacao-1280.png","failed (failed).png","b07-semana-320.png","b07-meu-dia-1280.png","b07-login.png","b08-guiada-320.png","b08-foco-1280.png","b09-grupos-1280.png","b09-escolhas-320.png","b09-escolhas-1280.png","b10-concluida-320.png","b10-aguardando-320.png","b10-carteira-1280.png","b10-devolvida-320.png","b10-retomadas-anteriores-320.png","b10-lote-1280.png", "b11-catalogo-1280.png", "b11-confirmar-resgate-320.png", "b11-historico-320.png", "b11-irmaos-isolados-360.png", "b11-entregue-arquivada-360.png", "b11-other-unapproved.png"):
            (web/name).write_bytes(image)
        sanitize(web,base/"web-safe","cypress")
        assert {p.name for p in (base/"web-safe").iterdir()} == {"b04-modal-fixture-1280.png","b04-modal-fixture-320.png","b04-configuracoes-fixture-1280.png","b04-configuracoes-fixture-320.png","b05-coordenacao-fixture-1280.png","b05-coordenacao-fixture-320.png","b03-login-320.png","b03-login-1280.png","b04-familia-1280.png","b06-quick-form-360.png","b06-quick-form-360-bottom.png","b06-quick-form-320.png","b06-quick-form-320-bottom.png","b06-lista-320.png","b07-semana-320.png","b07-meu-dia-1280.png","b08-guiada-320.png","b08-foco-1280.png","b09-grupos-1280.png","b09-escolhas-320.png","b09-escolhas-1280.png","b10-concluida-320.png","b10-aguardando-320.png","b10-carteira-1280.png","b10-devolvida-320.png","b10-retomadas-anteriores-320.png","b10-lote-1280.png", "b11-catalogo-1280.png", "b11-confirmar-resgate-320.png", "b11-historico-320.png", "b11-irmaos-isolados-360.png", "b11-entregue-arquivada-360.png"}
        (raw/"secret.env").write_text(values[1])
        try:
            sanitize(raw,base/"blocked","maestro")
        except ValueError:
            pass
        else:
            raise AssertionError("Unexpected raw type accepted")
    print("Diagnostic sanitization self-tests passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--kind", choices=SCREENSHOTS)
    parser.add_argument("source", nargs="?")
    parser.add_argument("destination", nargs="?")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    else:
        if not (args.kind and args.source and args.destination):
            parser.error("kind, source and destination required")
        try:
            sanitize(args.source,args.destination,args.kind)
        except Exception:
            raise SystemExit("Diagnostic sanitization failed; artifact upload blocked.") from None
