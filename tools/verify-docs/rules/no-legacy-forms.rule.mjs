// =============================================================================
// tools/verify-docs/rules/no-legacy-forms.rule.mjs — Regla j): Formularios legacy
// Prohíbe `(ngSubmit)` en plantillas e imports de `FormsModule` en componentes.
// Los Signal Forms son el único mecanismo admitido (ADR 0006).
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';

export const ID = 'no-legacy-forms';

/**
 * Deuda preexistente congelada: estos archivos ya usaban `(ngSubmit)` o
 * `FormsModule` antes de introducir la guarda. No se permite añadir rutas
 * nuevas a esta lista; su migración corresponde a un slice propio.
 */
const LEGACY_DEBT = new Set([
  'libs/shared/ui/src/auth/base-login.component.ts',
  'libs/shared/ui/src/auth/base-login.component.html',
  'apps/NalunPos-Admin-Web/src/app/features/tenants/components/tenant-create/tenant-create-form.component.ts',
  'apps/NalunPos-Admin-Web/src/app/features/tenants/components/tenant-create/tenant-create-form.component.html',
  'apps/NalunPos-Admin-Web/src/app/features/tenants/components/tenant-edit/tenant-edit-form.component.html',
  'apps/NalunPos-Web/src/app/features/inventario/components/stock-threshold-form/stock-threshold-form.component.html',
]);

const SOURCE_ROOTS = ['apps/', 'libs/'];
const HTML_PATTERN = /\(ngSubmit\)/;
const TS_PATTERN = /import\s*\{[^}]*\bFormsModule\b[^}]*\}\s*from\s*['"]@angular\/forms['"]/;

function isScannedSource(relPath) {
  if (!SOURCE_ROOTS.some((root) => relPath.startsWith(root))) return false;
  if (!relPath.endsWith('.ts') && !relPath.endsWith('.html')) return false;
  if (relPath.endsWith('.spec.ts') || relPath.endsWith('.test-d.ts')) return false;
  return true;
}

/**
 * Valida que ninguna plantilla/componente use `(ngSubmit)` ni importe
 * `FormsModule`, salvo la deuda preexistente declarada.
 */
export function check(sources) {
  const findings = [];

  for (const relPath of sources.repoFiles) {
    if (!isScannedSource(relPath) || LEGACY_DEBT.has(relPath)) continue;

    const content = fs.readFileSync(path.join(sources.rootDir, relPath), 'utf8');

    if (relPath.endsWith('.html')) {
      content.split(/\r?\n/).forEach((lineText, idx) => {
        if (HTML_PATTERN.test(lineText)) {
          findings.push({
            rule: ID,
            file: relPath,
            line: idx + 1,
            message:
              'Uso prohibido de "(ngSubmit)". El submit se maneja con "(submit)" y preventDefault dentro de ui-form-dialog (ADR 0006).',
          });
        }
      });
    }

    if (relPath.endsWith('.ts')) {
      const match = TS_PATTERN.exec(content);
      if (match) {
        const line = content.slice(0, match.index).split(/\r?\n/).length;
        findings.push({
          rule: ID,
          file: relPath,
          line,
          message:
            'Import prohibido de "FormsModule". Todo formulario debe usar exclusivamente Signal Forms (ADR 0006).',
        });
      }
    }
  }

  return findings;
}
