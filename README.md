# sruta-tools

Marketplace pluginów do [Claude Code](https://claude.com/claude-code).

| Plugin | Co robi |
| --- | --- |
| [security-audit](plugins/security-audit) | Skill, który sprawdza kod aplikacji według OWASP Top 10:2025 i zapisuje raport po polsku w `audit/<data>/` (Markdown i PDF). Przerwany audyt można dokończyć w kolejnej sesji. |
| [usage-5h](plugins/usage-5h) | Mod, który nad polem wpisywania pokazuje zużycie limitu 5-godzinnego i 7-dniowego, czas do ich odnowienia oraz odliczanie na żywo do wygaśnięcia cache promptu (rozpoznaje, czy to cache na 5 minut, czy na godzinę). |

## Instalacja

```bash
claude plugin marketplace add WieslawSruta/sruta-tools
claude plugin install security-audit@sruta-tools
claude plugin install usage-5h@sruta-tools
```

Pluginy działają od następnej sesji Claude Code.

## Użycie

- **security-audit**: poproś o audyt bezpieczeństwa projektu albo wpisz `/security-audit:security-vulnerability-audit`. PDF wymaga Pythona oraz przeglądarki Edge, Chrome lub Chromium.
- **usage-5h**: działa sam po instalacji.

## Aktualizacja

```bash
claude plugin marketplace update sruta-tools
claude plugin update security-audit@sruta-tools
claude plugin update usage-5h@sruta-tools
```

## Licencja

Kod jest na licencji [MIT](LICENSE).

Wyjątkiem są pliki w `plugins/security-audit/skills/security-vulnerability-audit/references/owasp-top10-2025/`. Pochodzą z [OWASP Top 10:2025](https://top10.owasp.org/2025/), © 2003-2025 The OWASP Foundation, Inc., i są objęte licencją [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Zmieniono w nich tylko formatowanie.
