# CresceDia — design system: estados das atividades

Decisão de 30/12/2026 (Maria): paleta B, superfícies estruturais brancas e lilás; amarelo exclusivamente para atraso no contexto de estados. Os ícones de atividades em Hoje em família são lilás; botão secundário branco com contorno roxo. A cor nunca substitui o rótulo.

| Estado | Fundo | Texto | Tratamento |
| --- | --- | --- | --- |
| Pendente | #FFFFFF | #5040B0 | Contorno roxo #5040B0 |
| Em andamento | #E4DCFA | #5040B0 | Lilás preenchido |
| Aguardando confirmação | #E8F0FC | #284D8A | Azul claro |
| Concluída | #E8F6F0 | #20604D | Verde menta |
| Atrasada | #FFF3D8 | #72500D | Amarelo, apenas atraso |
| Nova tentativa | #FCE7E8 | #A5324D | Rosé |
| Cancelada | #666A75 | #FFFFFF | Cinza preenchido |

Atraso é indicação adicional, não um novo estado persistido: quando a lógica existente identifica ocorrência atrasada, o amarelo prevalece e o texto preserva o estado original seguido de "Atrasada". Não inferir prazo sem dados. Componentes e novas telas devem reutilizar taskStatusColors e RoutineStatus do pacote UI. A paleta de decoração da marca é independente dos estados. Evite cores como único sinal e preserve os contrastes WCAG AA.

Painel familiar: visão consolidada padrão; filtro por criança preserva a semana, faixa horizontal inicia no dia atual. Colunas desktop 40%/60%, celulares empilhadas.
