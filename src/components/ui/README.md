# CareUI primitives

Verbatim copies of `care_fe/src/components/ui/*` (CareUI, Base UI based), taken
from `ohcnetwork/care_fe@fb76adc88` (develop, 2026-12-03). care_fe does not
share its components with plugins, so we vendor them to look identical.

Do not restyle these files. To refresh one, copy it again from care_fe:

```bash
git -C ../care_fe show develop:src/components/ui/button.tsx > src/components/ui/button.tsx
```

Plugin-specific building blocks live in `src/components/` instead.
