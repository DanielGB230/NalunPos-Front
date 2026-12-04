import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function read(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), 'utf8');
}

function tag(html: string, opening: RegExp): string {
  const match = html.match(opening);
  if (!match) {
    throw new Error(`No se encontro el elemento esperado: ${opening}`);
  }
  return match[0];
}

describe('BaseLoginComponent - contrato accesible de la plantilla', () => {
  const html = read('./base-login.component.html');

  it('identifica el proposito de los campos con autocomplete username/current-password', () => {
    const email = tag(html, /<input[^>]*id="email-input"[^>]*>/);
    const password = tag(html, /<input[^>]*id="password-input"[^>]*>/);

    expect(email).toContain('autocomplete="username"');
    expect(password).toContain('autocomplete="current-password"');
  });

  it('marca los campos obligatorios y expone su estado invalido y su descripcion', () => {
    const email = tag(html, /<input[^>]*id="email-input"[^>]*>/);
    const password = tag(html, /<input[^>]*id="password-input"[^>]*>/);

    for (const input of [email, password]) {
      expect(input).toContain('aria-required="true"');
      expect(input).toContain('[attr.aria-invalid]');
      expect(input).toContain('[attr.aria-describedby]');
    }

    expect(html).toContain('id="email-error"');
    expect(html).toContain('id="password-error"');
  });

  it('publica el error del servidor en una region viva enfocable', () => {
    const alert = tag(html, /<div[^>]*id="login-error"[^>]*>/);

    expect(alert).toContain('role="alert"');
    expect(alert).toContain('aria-live="assertive"');
    expect(alert).toContain('aria-atomic="true"');
    expect(alert).toContain('tabindex="-1"');
  });

  it('anuncia el estado de carga y evita el doble envio visual', () => {
    const submit = tag(html, /<button[^>]*type="submit"[^>]*>/);

    expect(submit).toContain('[disabled]="isSubmitDisabled()"');
    expect(submit).toContain('[attr.aria-busy]="isLoading()"');
  });

  it('expone el estado del boton mostrar/ocultar contrasena y su foco visible', () => {
    const toggle = tag(html, /<button[^>]*togglePasswordVisibility\(\)[^>]*>/);

    expect(toggle).toContain('aria-controls="password-input"');
    expect(toggle).toContain('[attr.aria-pressed]="showPassword()"');
    expect(toggle).toContain('focus-visible:ring-2');
  });

  it('garantiza un anillo de foco de 2px en los contenedores de campo', () => {
    const rings = html.match(/focus-within:ring-2/g) ?? [];

    expect(rings.length).toBeGreaterThanOrEqual(2);
  });

  it('oculta los iconos decorativos a las tecnologias de asistencia', () => {
    const symbols = html.match(/<span[^>]*material-symbols-outlined[^>]*>/g) ?? [];

    expect(symbols.length).toBeGreaterThan(0);
    for (const symbol of symbols) {
      expect(symbol).toContain('aria-hidden="true"');
    }
  });

  it('usa un placeholder con contraste suficiente', () => {
    expect(html).not.toContain('placeholder:text-zinc-600');
    expect(html).toContain('placeholder:text-zinc-400');
  });

  it('declara el idioma espanol del documento en ambas aplicaciones', () => {
    const web = read('../../../../../apps/NalunPos-Web/src/index.html');
    const admin = read('../../../../../apps/NalunPos-Admin-Web/src/index.html');

    expect(web).toContain('<html lang="es">');
    expect(admin).toContain('<html lang="es">');
  });
});
