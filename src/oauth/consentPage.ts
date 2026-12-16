import type { OberonEnvName } from '../config/env.js';

export interface ConsentPageOptions {
    authReqToken: string;
    clientName: string;
    defaultEnv: OberonEnvName | 'default';
    selectedScopes: string[];
    defaultUsername?: string;
    defaultRepositoryId?: string;
    errorMessage?: string;
}

export interface OobCodePageOptions {
    clientName: string;
    code: string;
    oberonEnv: OberonEnvName | 'default';
    scopes: string[];
}

function escapeHtml(raw: string): string {
    return raw
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const SCOPE_DESCRIPTIONS: Array<{ id: string; title: string; desc: string }> = [
    {
        id: 'oberon:read',
        title: 'Lectura y Consultas (oberon:read)',
        desc: 'Consultar proyectos, arquitectura profunda, funcionalidades, registros, telemetría GPS/temperatura y exportar a Excel.',
    },
    {
        id: 'oberon:write',
        title: 'Operación y Escritura (oberon:write)',
        desc: 'Crear o actualizar registros dinámicos, gestionar usuarios y enviar notificaciones WhatsApp.',
    },
    {
        id: 'oberon:admin',
        title: 'Administración y Diseño (oberon:admin)',
        desc: 'Crear o modificar esquemas de funcionalidades, proyectos, segmentos y asignar permisos o módulos a roles.',
    },
];

const ENV_OPTIONS: Array<{ value: OberonEnvName; label: string }> = [
    { value: 'qa', label: 'QA — api-qa.oberon360.com (Pruebas y diseño)' },
    { value: 'prod', label: 'Producción — api.oberon360.com (Operación real)' },
    { value: 'dev', label: 'Desarrollo — api.dev.oberon360.com' },
];

function formatEnvLabel(env: OberonEnvName | 'default'): string {
    return ENV_OPTIONS.find((opt) => opt.value === env)?.label ?? 'Por defecto';
}

function renderOberonCardPage(title: string, bodyHtml: string): string {
    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      --ob-navy: #003057;
      --ob-cyan: #00b4d8;
      --ob-mint: #00d4aa;
      --ob-bg: #f1f5f9;
      --ob-card: #ffffff;
      --ob-text: #0f172a;
      --ob-muted: #475569;
      --ob-border: #cbd5e1;
      --ob-danger-bg: #fef2f2;
      --ob-danger-border: #fecaca;
      --ob-danger-text: #991b1b;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background: linear-gradient(145deg, #001f3a 0%, #003057 55%, #004e7c 100%);
      color: var(--ob-text);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 500px;
      background: var(--ob-card);
      border-radius: 16px;
      box-shadow: 0 24px 50px rgba(0, 0, 0, 0.35);
      overflow: hidden;
    }
    .header {
      background: var(--ob-navy);
      color: #fff;
      padding: 22px 26px;
      display: flex;
      align-items: center;
      gap: 14px;
      border-bottom: 3px solid var(--ob-cyan);
    }
    .badge-logo {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: rgba(0, 180, 216, 0.16);
      border: 1.5px solid var(--ob-cyan);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 16px;
      color: var(--ob-mint);
      flex-shrink: 0;
    }
    .header h1 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
    }
    .header p {
      margin: 3px 0 0;
      font-size: 13px;
      color: #cbd5e1;
    }
    .body {
      padding: 24px 26px 26px;
    }
    .client-banner {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
      margin-bottom: 18px;
      font-size: 13.5px;
      color: var(--ob-muted);
      line-height: 1.45;
    }
    .client-banner strong {
      color: var(--ob-navy);
    }
    .alert-error {
      background: var(--ob-danger-bg);
      border: 1px solid var(--ob-danger-border);
      color: var(--ob-danger-text);
      border-radius: 10px;
      padding: 11px 14px;
      font-size: 13px;
      margin-bottom: 16px;
      font-weight: 500;
    }
    .alert-success {
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      color: #065f46;
      border-radius: 10px;
      padding: 11px 14px;
      font-size: 13px;
      margin-bottom: 16px;
      font-weight: 600;
    }
    .field {
      margin-bottom: 14px;
    }
    .field label {
      display: block;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ob-navy);
      margin-bottom: 5px;
    }
    .field input,
    .field select,
    .field textarea {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid var(--ob-border);
      border-radius: 9px;
      font-size: 14px;
      color: var(--ob-text);
      background: #fff;
    }
    .field input:focus,
    .field select:focus,
    .field textarea:focus {
      outline: none;
      border-color: var(--ob-cyan);
      box-shadow: 0 0 0 3px rgba(0, 180, 216, 0.16);
    }
    .oob-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12.5px;
      line-height: 1.45;
      word-break: break-all;
      resize: vertical;
      background: #f8fafc !important;
      user-select: all;
    }
    .meta-list {
      margin: 0 0 14px;
      padding: 10px 12px;
      border-radius: 9px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      font-size: 12.5px;
      color: var(--ob-muted);
      line-height: 1.5;
    }
    .meta-list strong {
      color: var(--ob-navy);
    }
    .row-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    @media (max-width: 520px) {
      .row-2 { grid-template-columns: 1fr; }
    }
    .scopes-title {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ob-navy);
      margin: 16px 0 8px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .scope-item {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 10px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 9px;
      margin-bottom: 8px;
      cursor: pointer;
      background: #f8fafc;
    }
    .scope-item input {
      margin-top: 3px;
      accent-color: var(--ob-navy);
      width: 16px;
      height: 16px;
      flex-shrink: 0;
    }
    .scope-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .scope-text strong {
      font-size: 13px;
      color: var(--ob-text);
    }
    .scope-text small {
      font-size: 11.5px;
      color: var(--ob-muted);
      line-height: 1.35;
    }
    .actions {
      display: flex;
      gap: 10px;
      margin-top: 20px;
    }
    .btn {
      flex: 1;
      padding: 11px 16px;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      border: none;
    }
    .btn-primary {
      background: var(--ob-navy);
      color: #fff;
    }
    .btn-primary:hover {
      background: #004175;
    }
    .btn-secondary {
      background: #e2e8f0;
      color: #334155;
      flex: 0.45;
    }
    .btn-secondary:hover {
      background: #cbd5e1;
    }
    .footer-note {
      margin-top: 14px;
      font-size: 11.5px;
      color: #64748b;
      text-align: center;
    }
  </style>
</head>
<body>
  <main class="card">
    <header class="header">
      <div class="badge-logo">360</div>
      <div>
        <h1>Oberon 360 — Acceso MCP</h1>
        <p>TSI · Plataforma Digital de Inteligencia Operativa</p>
      </div>
    </header>
    <div class="body">
      ${bodyHtml}
    </div>
  </main>
</body>
</html>`;
}

export function renderConsentPage(opts: ConsentPageOptions): string {
    const selectedSet = new Set(opts.selectedScopes.length > 0 ? opts.selectedScopes : ['oberon:read', 'oberon:write', 'oberon:admin']);
    const normalizedEnv = opts.defaultEnv === 'default' ? 'qa' : opts.defaultEnv;

    const scopeCheckboxesHtml = SCOPE_DESCRIPTIONS.map((s) => {
        const checked = selectedSet.has(s.id) ? 'checked' : '';
        return `
        <label class="scope-item">
          <input type="checkbox" name="scopes" value="${escapeHtml(s.id)}" ${checked} />
          <span class="scope-text">
            <strong>${escapeHtml(s.title)}</strong>
            <small>${escapeHtml(s.desc)}</small>
          </span>
        </label>`;
    }).join('\n');

    const envOptionsHtml = ENV_OPTIONS
        .map((opt) => {
            const selected = opt.value === normalizedEnv ? 'selected' : '';
            return `<option value="${escapeHtml(opt.value)}" ${selected}>${escapeHtml(opt.label)}</option>`;
        })
        .join('\n');

    const errorBannerHtml = opts.errorMessage
        ? `<div class="alert-error" role="alert">${escapeHtml(opts.errorMessage)}</div>`
        : '';

    return renderOberonCardPage(
        'Autorizar Acceso — Oberon 360 MCP',
        `
      <div class="client-banner">
        La aplicación <strong>${escapeHtml(opts.clientName)}</strong> solicita acceso autorizado a tus herramientas de <strong>Oberon 360 MCP</strong>.
      </div>
      ${errorBannerHtml}
      <form method="POST" action="/oauth/decision" accept-charset="utf-8">
        <input type="hidden" name="auth_req" value="${escapeHtml(opts.authReqToken)}" />

        <div class="field">
          <label for="env">Ambiente Oberon 360</label>
          <select id="env" name="env">
            ${envOptionsHtml}
          </select>
        </div>

        <div class="row-2">
          <div class="field">
            <label for="username">Usuario Oberon 360</label>
            <input
              id="username"
              name="username"
              type="text"
              autocomplete="username"
              value="${escapeHtml(opts.defaultUsername ?? '')}"
              placeholder="Ej. JAndrés"
              required
            />
          </div>
          <div class="field">
            <label for="password">Contraseña</label>
            <input
              id="password"
              name="password"
              type="password"
              autocomplete="current-password"
              required
            />
          </div>
        </div>

        <div class="field">
          <label for="repositoryId">ID Repositorio Multi-Tenant (opcional)</label>
          <input
            id="repositoryId"
            name="repositoryId"
            type="text"
            value="${escapeHtml(opts.defaultRepositoryId ?? '')}"
            placeholder="Dejar vacío para usar el repositorio por defecto"
          />
        </div>

        <div class="scopes-title">Permisos a conceder</div>
        ${scopeCheckboxesHtml}

        <div class="actions">
          <button class="btn btn-secondary" type="submit" name="action" value="deny" formnovalidate>
            Cancelar
          </button>
          <button class="btn btn-primary" type="submit" name="action" value="approve">
            Autorizar y Conectar
          </button>
        </div>
      </form>
      <p class="footer-note">
        Tus credenciales se validan directamente contra Back_360 y nunca se almacenan en texto plano.
      </p>`
    );
}

export function renderOobCodePage(opts: OobCodePageOptions): string {
    const scopesText = opts.scopes.length > 0 ? opts.scopes.join(', ') : 'oberon:read';
    return renderOberonCardPage(
        'Código de Autorización — Oberon 360 MCP',
        `
      <div class="alert-success" role="status">
        Autorización aprobada para <strong>${escapeHtml(opts.clientName)}</strong>.
      </div>
      <div class="meta-list">
        <div><strong>Ambiente:</strong> ${escapeHtml(formatEnvLabel(opts.oberonEnv))}</div>
        <div><strong>Permisos:</strong> ${escapeHtml(scopesText)}</div>
      </div>
      <div class="field">
        <label for="oob-code">Código de autorización (copia y pégalo en el campo "Paste code" de tu cliente MCP)</label>
        <textarea id="oob-code" class="oob-code" rows="4" readonly>${escapeHtml(opts.code)}</textarea>
      </div>
      <p class="footer-note">
        Este código es de un solo uso y expira en 5 minutos. Después de pegarlo en tu cliente MCP puedes cerrar esta pestaña.
      </p>`
    );
}
