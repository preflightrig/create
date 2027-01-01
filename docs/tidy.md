# Tidy instructions where old decisions pile up

For a `CLAUDE.md` or `AGENTS.md` that has grown by adding at the end: "this replaces what we said in October". The agent reads it all in every session, the old and the new.

## What we saw

An invented project, 15 dictated messages that change decisions, each in a new session, with and without a rule (Claude Sonnet 5.6, 2027-01-01):

| The file at the start | Runs | Without the rule | With it |
|---|---|---|---|
| Tidy | 1 of each | no old decision left | no old decision left |
| A pile | 3 of each | **all 11 old decisions left**, and about 36% longer | none left, and about as long as before |

An agent copies the form that it finds. So tidy it once, and then keep the rule.

It is one invented project and one model. We did not measure whether the old decisions make an agent do something wrong, and we did not measure the tidying itself. Claude Code has its own review of instructions, `/doctor prompt-audit`: it can be enough for you.

## Ask your agent

```text
Tidy the file with the instructions of this project once. Work on a copy, and do not touch the original until I say yes.

1. Find the decisions that a later one replaces, whole or in part.
2. Leave only what holds. Move the old text to OLD-DECISIONS.md, with its date, what replaces it and why. Before you move an entry, keep here what still holds of it.
3. If it is not clear which one holds, do not choose: ask me.
4. Check that every word that leaves is in OLD-DECISIONS.md, and that git does not ignore that file (.gitignore).
5. If something copies or checks the instructions, such as a script or a skill, tell me: it may need the new file too.
6. Show me the list of what leaves, what you decided yourself, and how many words the file had and has.
7. When I say yes, replace the original and add these two lines to it:

- When a decision changes, correct its line here. Keep what still holds of it, and move the rest to OLD-DECISIONS.md, with the date, what replaces it and why. Never leave both. Say in one sentence what you changed.
- Before you propose something, look for it in OLD-DECISIONS.md: it may have been left out for a reason.
```

## Pídeselo a tu agente

```text
Ordena una sola vez el archivo con las instrucciones de este proyecto. Trabaja en una copia y no toques el original hasta que yo diga que sí.

1. Busca las decisiones que otra posterior sustituye, entera o en parte.
2. Deja solo lo vigente. Pasa el texto viejo a DECISIONES-ANTERIORES.md, con su fecha, qué lo sustituye y por qué. Antes de mover una entrada, deja aquí lo que todavía vale de ella.
3. Si no está claro cuál vale, no elijas: pregúntame.
4. Comprueba que cada palabra que sale está en DECISIONES-ANTERIORES.md, y que git no ignora ese archivo (.gitignore).
5. Si algo copia o comprueba las instrucciones, como un programa o una skill, dímelo: quizá necesite también el archivo nuevo.
6. Enséñame la lista de lo que sale, lo que has decidido tú y cuántas palabras tenía y tiene el archivo.
7. Cuando diga que sí, sustituye el original y añádele estas dos líneas:

- Cuando cambia una decisión, corrige su línea aquí. Deja lo que todavía vale de ella y pasa el resto a DECISIONES-ANTERIORES.md, con la fecha, qué lo sustituye y por qué. Nunca dejes los dos. Di en una frase qué has cambiado.
- Antes de proponer algo, búscalo en DECISIONES-ANTERIORES.md: quizá se descartó por algo.
```

## What it does not do

- Nothing stops an agent that forgets the rule.
- It removes what was replaced, not what is repeated.
- It does not find two decisions that contradict each other if nobody noticed.
